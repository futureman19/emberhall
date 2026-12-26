#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const [baseUrl, outputDir] = process.argv.slice(2);
assert(baseUrl && outputDir, "usage: node scripts/neon-art-preview-capture.mjs <url> <new-output-dir>");
const origin = new URL(baseUrl).origin;
const hostname = new URL(baseUrl).hostname;
const loopback = ["127.0.0.1", "localhost", "::1"].includes(hostname);
const allowedPreview = process.env.EMBERHALL_PREVIEW_ORIGIN;
assert(
  loopback || (allowedPreview && origin === new URL(allowedPreview).origin),
  "refusing non-loopback capture; set EMBERHALL_PREVIEW_ORIGIN to the exact approved preview origin",
);
assert(!fs.existsSync(outputDir), `preserve prior evidence: ${outputDir} already exists`);
fs.mkdirSync(outputDir, { recursive: true });

const savePath = path.resolve("public/art/phase1-review-save.json");
const saveText = fs.readFileSync(savePath, "utf8");
const result = {
  scope: "Same-save Emberhall court captures at paused morning time. Emulated viewports, not physical-device performance evidence.",
  origin,
  sourceCommit: process.env.EMBERHALL_SOURCE_COMMIT ?? "unrecorded",
  fixture: {
    path: savePath,
    sha256: createHash("sha256").update(saveText).digest("hex"),
    player: [256, 290],
    hour: 10.5,
    weather: { kind: "clear", cloud: 0.06, wet: 0, wind: 0.12, untilHour: 99999, douseHour: 0 },
  },
  runs: [],
  failure: null,
};
const flush = () => fs.writeFileSync(path.join(outputDir, "results.json"), JSON.stringify(result, null, 2));
flush();

const browser = await chromium.launch({
  headless: true,
  args: ["--use-angle=d3d11", "--enable-webgl", "--ignore-gpu-blocklist"],
});
const watchdog = setTimeout(() => browser.close().catch(() => {}), 240_000);

async function settleCamera(page) {
  let previous = null;
  let stable = 0;
  for (let index = 0; index < 30; index += 1) {
    const pose = await page.evaluate(() => ({
      camera: window.__emberCamera?.getCamera() ?? null,
      target: window.__emberCamera?.getTarget() ?? null,
    }));
    if (pose.camera && pose.target && previous) {
      const delta = Math.hypot(
        pose.camera.x - previous.camera.x,
        pose.camera.y - previous.camera.y,
        pose.camera.z - previous.camera.z,
        pose.target.x - previous.target.x,
        pose.target.y - previous.target.y,
        pose.target.z - previous.target.z,
      );
      stable = delta < 0.002 ? stable + 1 : 0;
      if (stable >= 4) return { ...pose, stableSamples: stable };
    }
    previous = pose;
    await page.waitForTimeout(300);
  }
  throw new Error("camera did not settle to the same-state court pose");
}

async function settleRuntimeAssets(page) {
  let previous = null;
  let stable = 0;
  let lastSnapshot = null;
  const farTreeCounts = [];
  const heightSamples = [];
  const summary = (settled, snapshot) => ({
    stable: settled,
    stableSamples: stable,
    snapshot,
    farTreeRange: farTreeCounts.length ? [Math.min(...farTreeCounts), Math.max(...farTreeCounts)] : null,
    figureHeightRanges: Object.fromEntries(["player", "folkMin", "folkMax"].map((key) => {
      const values = heightSamples.map((heights) => heights[key]).filter(Number.isFinite);
      return [key, values.length ? [Math.min(...values), Math.max(...values)] : null];
    })),
  });
  for (let index = 0; index < 40; index += 1) {
    const snapshot = await page.evaluate(() => {
      const state = window.__emberGraphicsRuntime?.getState();
      return state ? {
        farTreeCount: state.farTreeCount,
        figureMounted: state.figureMounted,
        adventurerMounted: state.adventurerMounted,
        figureHeights: state.figureHeights,
      } : null;
    });
    lastSnapshot = snapshot;
    if (snapshot?.farTreeCount > 0) farTreeCounts.push(snapshot.farTreeCount);
    if (snapshot?.figureHeights) heightSamples.push(snapshot.figureHeights);
    // Mounted identity and loaded nonzero heights establish asset readiness.
    // Animated folk bounds can fluctuate slightly; retain their range instead
    // of requiring a paused scene's geometry measurements to be byte-frozen.
    const readyKey = snapshot ? {
      figureMounted: snapshot.figureMounted,
      adventurerMounted: snapshot.adventurerMounted,
    } : null;
    const serialized = JSON.stringify(readyKey);
    const ready = snapshot?.farTreeCount > 0 && snapshot.figureHeights?.player > 0
      && snapshot.figureHeights?.folkMin > 0 && snapshot.figureHeights?.folkMax > 0;
    stable = ready && serialized === previous ? stable + 1 : 0;
    if (stable >= 5) return summary(true, snapshot);
    previous = serialized;
    await page.waitForTimeout(250);
  }
  return summary(false, lastSnapshot);
}

async function sampleFrameCadence(page) {
  return page.evaluate(async () => {
    const intervals = [];
    let previous = await new Promise((resolve) => requestAnimationFrame(resolve));
    for (let index = 0; index < 90; index += 1) {
      const now = await new Promise((resolve) => requestAnimationFrame(resolve));
      intervals.push(now - previous);
      previous = now;
    }
    const sorted = intervals.slice().sort((a, b) => a - b);
    const canvas = document.querySelector("canvas");
    const gl = canvas?.getContext("webgl2");
    const debug = gl?.getExtension("WEBGL_debug_renderer_info");
    return {
      samples: intervals.length,
      medianMs: sorted[Math.floor(sorted.length * 0.5)],
      p95Ms: sorted[Math.floor(sorted.length * 0.95)],
      maxMs: sorted[sorted.length - 1],
      renderer: gl && debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : "unavailable",
      note: "Paused-scene RAF cadence only; not GPU elapsed time, moving-world performance, or physical-phone FPS.",
    };
  });
}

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
    const run = {
      viewport,
      consoleErrors: [],
      renderErrors: [],
      pageErrors: [],
      failedResponses: [],
      screenshot: `${viewport.name}.png`,
    };
    page.on("pageerror", (error) => run.pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") {
        run.consoleErrors.push(message.text());
        if (/WebGL|shader|GLSL|THREE/i.test(message.text())) run.renderErrors.push(message.text());
      }
    });
    page.on("response", (response) => {
      if (response.status() >= 400) run.failedResponses.push({ url: response.url(), status: response.status() });
    });
    await page.addInitScript((save) => {
      localStorage.setItem("emberhall-save-v4", save);
      localStorage.removeItem("emberhall-graphics-v1");
    }, saveText);
    await page.goto(`${origin}/?qa=1`, { waitUntil: "domcontentloaded", timeout: 60_000 });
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
      if (!player) throw new Error("court capture fixture has no player");
      player.x = 256;
      player.z = 290;
      player.path = [];
      world.hour = 10.5;
      Object.assign(world.weather, { kind: "clear", cloud: 0.06, wet: 0, wind: 0.12, untilHour: 99999, douseHour: 0 });
      store.speed(0);
      store.select(null);
      if (store.openCraft) store.closeCraft();
      if (store.panel !== "none") store.setPanel("none");
      store.tick(0);
    });
    await page.waitForFunction(() => (window.__emberGraphicsRuntime?.getState().farTreeCount ?? 0) > 0, null, {
      timeout: 60_000,
      polling: 100,
    });
    run.pose = await settleCamera(page);
    run.assets = await settleRuntimeAssets(page);
    if (!run.assets.stable) throw new Error(`${viewport.name}: runtime assets did not stabilize: ${JSON.stringify(run.assets)}`);
    run.pose = await settleCamera(page);
    await page.waitForTimeout(500);
    run.state = await page.evaluate(() => {
      const world = window.__ember.getWorld();
      const player = world.people.find((person) => person.isPlayer);
      const canvas = document.querySelector("canvas");
      const rect = canvas?.getBoundingClientRect();
      return {
        hour: world.hour,
        weather: structuredClone(world.weather),
        player: player ? { x: player.x, z: player.z, pathLength: player.path.length } : null,
        speed: window.__ember.useGame.getState().speed,
        panel: window.__ember.useGame.getState().panel,
        graphics: window.__emberGraphicsRuntime?.getState() ?? null,
        terrain: window.__emberTerrain
          ? { origin: window.__emberTerrain.getOrigin(), rebuildCount: window.__emberTerrain.getRebuildCount() }
          : null,
        viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
        canvas: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
        horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      };
    });
    assert.equal(run.state.horizontalOverflow, false, `${viewport.name}: horizontal overflow`);
    assert(run.state.canvas?.width > 0 && run.state.canvas?.height > 0, `${viewport.name}: canvas must be visible`);
    run.frameCadence = await sampleFrameCadence(page);
    run.state.graphics = await page.evaluate(() => window.__emberGraphicsRuntime?.getState() ?? null);
    const cdp = await context.newCDPSession(page);
    const screenshot = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
    fs.writeFileSync(path.join(outputDir, run.screenshot), Buffer.from(screenshot.data, "base64"));
    await cdp.detach();
    result.runs.push(run);
    flush();
    console.log(`${viewport.name}: captured ${run.screenshot}`);
    await context.close();
  }
  result.passed = result.runs.length === 2 && result.runs.every((run) =>
    run.assets?.stable && run.pageErrors.length === 0 && run.renderErrors.length === 0);
} catch (error) {
  result.passed = false;
  result.failure = error instanceof Error ? error.stack : String(error);
  process.exitCode = 1;
} finally {
  clearTimeout(watchdog);
  flush();
  await browser.close();
}

console.log(JSON.stringify({ passed: result.passed, runs: result.runs.length, failure: result.failure }));
