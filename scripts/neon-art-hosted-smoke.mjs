#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { PerspectiveCamera, Vector3 } from "three";

const [baseUrl, outputDir, target = "preview"] = process.argv.slice(2);
assert(baseUrl && outputDir, "usage: node scripts/neon-art-hosted-smoke.mjs <deployment-url> <new-output-dir> [preview|production]");
assert(target === "preview" || target === "production", "target must be preview or production");
if (target === "production") assert(process.env.EMBERHALL_PRODUCTION_SMOKE === "1", "production smoke requires EMBERHALL_PRODUCTION_SMOKE=1");
const url = new URL(baseUrl);
assert(url.protocol === "https:" && url.hostname.endsWith(".vercel.app"), "hosted smoke requires an HTTPS Vercel preview");
assert(url.hostname.startsWith("emberhall-vale-"), "refuse non-Emberhall or production-alias hosts");
assert(!["emberhall-vale.vercel.app", "emberhall-vale-andrews-projects-ffe8a9fd.vercel.app"].includes(url.hostname));
assert(!fs.existsSync(outputDir), `preserve prior evidence: ${outputDir} already exists`);
fs.mkdirSync(outputDir, { recursive: true });
const saveText = fs.readFileSync("public/art/phase1-review-save.json", "utf8");
const result = {
  scope: `${target === "production" ? "Exact production deployment" : "Built isolated Vercel preview"}; unchanged disposable review save; native mouse/touch walk to (257,300), then bounded production ticks. Repositioned player is fixture setup. Emulated phone viewport on desktop GPU, not physical-device performance evidence.`,
  target,
  origin: url.origin,
  checks: [],
  consoleErrors: [],
  renderErrors: [],
  pageErrors: [],
  failedResponses: [],
  failure: null,
};
const flush = () => fs.writeFileSync(path.join(outputDir, "results.json"), JSON.stringify(result, null, 2));
flush();

async function settleCamera(page) {
  let previous = null;
  let stable = 0;
  for (let index = 0; index < 35; index += 1) {
    const pose = await page.evaluate(() => ({
      camera: window.__emberCamera?.getCamera() ?? null,
      target: window.__emberCamera?.getTarget() ?? null,
    }));
    if (pose.camera && pose.target && previous) {
      const delta = Math.hypot(
        pose.camera.x - previous.camera.x, pose.camera.y - previous.camera.y, pose.camera.z - previous.camera.z,
        pose.target.x - previous.target.x, pose.target.y - previous.target.y, pose.target.z - previous.target.z,
      );
      stable = delta < 0.002 ? stable + 1 : 0;
      if (stable >= 4) return pose;
    }
    previous = pose;
    await page.waitForTimeout(250);
  }
  throw new Error("hosted camera did not settle");
}

async function projectTarget(page) {
  const data = await page.evaluate(() => {
    const world = window.__ember.getWorld();
    const canvas = document.querySelector("canvas");
    const rect = canvas?.getBoundingClientRect();
    if (!rect) throw new Error("no hosted canvas rect");
    const tx = 257;
    const ty = 300;
    // Projection-only mirror of groundY at an integer, non-bridge court tile.
    // Raw tile h is not the rendered surface height: terrain smooths the four
    // neighbors and applies EH=0.2. Do not import dev source on a built host.
    const rawH = (x, y) => world.tiles[y]?.[x]?.h ?? 0;
    const smoothH = (x, y) => {
      const tile = world.tiles[y]?.[x];
      if (!tile) return 0;
      if (tile.kind === "water" || tile.kind === "pit" || tile.kind === "wall") return tile.h;
      return (tile.h * 4 + rawH(x - 1, y) + rawH(x + 1, y) + rawH(x, y - 1) + rawH(x, y + 1)) / 8;
    };
    return {
      tx, ty,
      y: smoothH(tx, ty) * 0.2 + 0.08,
      p: window.__emberCamera.getCamera(),
      t: window.__emberCamera.getTarget(),
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
    };
  });
  const camera = new PerspectiveCamera(48, data.rect.width / data.rect.height, 0.2, 480);
  camera.position.set(data.p.x, data.p.y, data.p.z);
  camera.lookAt(data.t.x, data.t.y, data.t.z);
  camera.updateMatrixWorld();
  const projected = new Vector3(data.tx, data.y, data.ty).project(camera);
  return {
    target: [data.tx, data.ty],
    worldY: data.y,
    point: {
      x: data.rect.x + ((projected.x + 1) * data.rect.width) / 2,
      y: data.rect.y + ((1 - projected.y) * data.rect.height) / 2,
    },
  };
}

const browser = await chromium.launch({
  headless: true,
  args: ["--use-angle=d3d11", "--enable-webgl", "--ignore-gpu-blocklist"],
});
const watchdog = setTimeout(() => browser.close().catch(() => {}), 240_000);
try {
  for (const viewport of [
    { name: "desktop", width: 1440, height: 960, mobile: false },
    { name: "mobile", width: 390, height: 844, mobile: true },
  ]) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
      isMobile: viewport.mobile,
      hasTouch: viewport.mobile,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    page.on("pageerror", (error) => result.pageErrors.push(`${viewport.name}: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      const text = `${viewport.name}: ${message.text()}`;
      result.consoleErrors.push(text);
      if (/WebGL|shader|GLSL|THREE/i.test(text)) result.renderErrors.push(text);
    });
    page.on("response", (response) => {
      if (response.status() >= 400) result.failedResponses.push({ viewport: viewport.name, url: response.url(), status: response.status() });
    });
    await page.addInitScript((save) => {
      localStorage.setItem("emberhall-save-v4", save);
      localStorage.removeItem("emberhall-graphics-v1");
    }, saveText);
    await page.goto(`${url.origin}/?qa=1`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.getByRole("button", { name: "Continue", exact: true }).click({ timeout: 60_000 });
    await page.waitForFunction(
      () => window.__ember?.useGame.getState().phase === "playing" && window.__emberCamera && window.__emberGraphicsRuntime,
      null,
      { timeout: 60_000, polling: 100 },
    );
    await page.waitForLoadState("networkidle", { timeout: 60_000 });
    await page.evaluate(() => {
      const world = window.__ember.getWorld();
      const store = window.__ember.useGame.getState();
      const player = world.people.find((person) => person.isPlayer);
      if (!player) throw new Error("hosted fixture has no player");
      player.x = 256;
      player.z = 298;
      player.path = [];
      world.hour = 10.5;
      Object.assign(world.weather, { kind: "clear", cloud: 0.06, wet: 0, wind: 0.12, untilHour: 99999, douseHour: 0 });
      world.player.intent = { kind: "none", tx: 0, ty: 0, targetId: null, spell: null };
      store.speed(0);
      store.select(null);
      if (store.panel !== "none") store.setPanel("none");
      store.tick(0);
    });
    await settleCamera(page);
    const projection = await projectTarget(page);
    if (viewport.mobile) await page.touchscreen.tap(projection.point.x, projection.point.y);
    else await page.mouse.click(projection.point.x, projection.point.y);
    await page.waitForTimeout(350);
    const immediate = await page.evaluate(() => {
      const world = window.__ember.getWorld();
      const player = world.people.find((person) => person.isPlayer);
      return { x: player.x, z: player.z, path: structuredClone(player.path), intent: structuredClone(world.player.intent) };
    });
    const after = await page.evaluate(() => {
      const world = window.__ember.getWorld();
      const store = window.__ember.useGame.getState();
      const player = world.people.find((person) => person.isPlayer);
      let ticks = 0;
      store.speed(1);
      try {
        for (; ticks < 240 && player.path.length > 0; ticks += 1) store.tick(0.05);
      } finally {
        store.speed(0);
      }
      return {
        ticks, x: player.x, z: player.z, path: structuredClone(player.path), intent: structuredClone(world.player.intent),
        graphics: window.__emberGraphicsRuntime.getState(),
        horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    const ok = immediate.intent.kind === "walk" && immediate.intent.tx === 257 && immediate.intent.ty === 300
      && immediate.path.length > 0 && Math.hypot(after.x - 257, after.z - 300) < 0.25
      && !after.horizontalOverflow;
    result.checks.push({ name: `${viewport.name}-hosted-native-walk`, ok, projection, immediate, after });
    flush();
    const cdp = await context.newCDPSession(page);
    const screenshot = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
    fs.writeFileSync(path.join(outputDir, `${viewport.name}.png`), Buffer.from(screenshot.data, "base64"));
    await cdp.detach();
    await context.close();
  }
  result.passed = result.checks.length === 2 && result.checks.every((check) => check.ok)
    && result.pageErrors.length === 0 && result.renderErrors.length === 0;
  if (!result.passed) process.exitCode = 1;
} catch (error) {
  result.passed = false;
  result.failure = error instanceof Error ? error.stack : String(error);
  process.exitCode = 1;
} finally {
  clearTimeout(watchdog);
  flush();
  await browser.close();
}
console.log(JSON.stringify({ passed: result.passed, checks: result.checks.map(({ name, ok }) => ({ name, ok })), failure: result.failure }));
