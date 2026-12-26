#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { PerspectiveCamera, Vector3 } from "three";

const [baseUrl, outputDir] = process.argv.slice(2);
assert(baseUrl && outputDir, "usage: node scripts/neon-art-interaction-qa.mjs <loopback-url> <new-output-dir>");
const origin = new URL(baseUrl).origin;
assert(["127.0.0.1", "localhost", "::1"].includes(new URL(baseUrl).hostname), "local dev-source QA is loopback only");
assert(!fs.existsSync(outputDir), `preserve prior evidence: ${outputDir} already exists`);
fs.mkdirSync(outputDir, { recursive: true });
const saveText = fs.readFileSync("public/art/phase1-review-save.json", "utf8");
const result = {
  scope: "Local dev, unchanged review-save terrain. Native mouse/touch walking; native desktop ghost-tree context click and Chop; tavern entry native attempt plus separately labelled handler fallback. Repositioned player and supplied hatchet/lumberjack 100 are fixtures. Production RNG and ticks are not replaced. Emulated mobile, not physical-phone evidence.",
  origin,
  checks: [],
  observations: [],
  consoleErrors: [],
  renderErrors: [],
  pageErrors: [],
  failure: null,
};
const flush = () => fs.writeFileSync(path.join(outputDir, "results.json"), JSON.stringify(result, null, 2));
const check = (name, ok, detail = {}) => {
  result.checks.push({ name, ok: Boolean(ok), ...detail });
  flush();
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
};
flush();

async function capture(context, page, file) {
  const cdp = await context.newCDPSession(page);
  try {
    const screenshot = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
    fs.writeFileSync(path.join(outputDir, file), Buffer.from(screenshot.data, "base64"));
  } finally {
    await cdp.detach();
  }
}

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
        pose.camera.x - previous.camera.x,
        pose.camera.y - previous.camera.y,
        pose.camera.z - previous.camera.z,
        pose.target.x - previous.target.x,
        pose.target.y - previous.target.y,
        pose.target.z - previous.target.z,
      );
      stable = delta < 0.002 ? stable + 1 : 0;
      if (stable >= 4) return pose;
    }
    previous = pose;
    await page.waitForTimeout(250);
  }
  throw new Error("camera did not settle");
}

async function resetAtCourt(page, x = 256, z = 298) {
  await page.evaluate(({ x, z }) => {
    const world = window.__ember.getWorld();
    const store = window.__ember.useGame.getState();
    const player = world.people.find((person) => person.isPlayer);
    if (!player) throw new Error("fixture has no player");
    player.x = x;
    player.z = z;
    player.path = [];
    world.hour = 10.5;
    Object.assign(world.weather, { kind: "clear", cloud: 0.06, wet: 0, wind: 0.12, untilHour: 99999, douseHour: 0 });
    world.player.intent = { kind: "none", tx: 0, ty: 0, targetId: null, spell: null };
    world.player.workT = 0;
    store.speed(0);
    store.select(null);
    store.closeCtx();
    if (store.openCraft) store.closeCraft();
    if (store.panel !== "none") store.setPanel("none");
    store.tick(0);
  }, { x, z });
  await page.waitForTimeout(500);
  await settleCamera(page);
}

async function state(page) {
  return page.evaluate(() => {
    const world = window.__ember.getWorld();
    const store = window.__ember.useGame.getState();
    const player = world.people.find((person) => person.isPlayer);
    return {
      x: player?.x,
      z: player?.z,
      path: structuredClone(player?.path ?? []),
      intent: structuredClone(world.player.intent),
      toast: store.toast,
      panel: store.panel,
      openCraft: store.openCraft,
      ctx: store.ctx ? structuredClone(store.ctx) : null,
      terrain: window.__emberTerrain ? {
        origin: window.__emberTerrain.getOrigin(),
        rebuildCount: window.__emberTerrain.getRebuildCount(),
      } : null,
    };
  });
}

async function project(page, tx, ty, yOffset = 0.08) {
  const data = await page.evaluate(async ({ tx, ty, yOffset }) => {
    const { groundY } = await import("/src/game/height.ts");
    const world = window.__ember.getWorld();
    const canvas = document.querySelector("canvas");
    const rect = canvas?.getBoundingClientRect();
    if (!rect) throw new Error("no canvas rect");
    return {
      p: window.__emberCamera.getCamera(),
      t: window.__emberCamera.getTarget(),
      y: groundY(world, tx, ty) + yOffset,
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
    };
  }, { tx, ty, yOffset });
  const camera = new PerspectiveCamera(48, data.rect.width / data.rect.height, 0.2, 480);
  camera.position.set(data.p.x, data.p.y, data.p.z);
  camera.lookAt(data.t.x, data.t.y, data.t.z);
  camera.updateMatrixWorld();
  const projected = new Vector3(tx, data.y, ty).project(camera);
  const point = {
    x: data.rect.x + ((projected.x + 1) * data.rect.width) / 2,
    y: data.rect.y + ((1 - projected.y) * data.rect.height) / 2,
  };
  const hit = await page.evaluate((point) => {
    const element = document.elementFromPoint(point.x, point.y);
    return { tag: element?.tagName ?? null, text: element?.textContent?.slice(0, 80) ?? "" };
  }, point);
  return { point, hit, target: [tx, ty], worldY: data.y };
}

async function advance(page, maxTicks = 400, stop = null) {
  return page.evaluate(({ maxTicks, stopSource }) => {
    const world = window.__ember.getWorld();
    const store = window.__ember.useGame.getState();
    const player = world.people.find((person) => person.isPlayer);
    const shouldStop = stopSource ? new Function("world", "player", `return (${stopSource})(world, player);`) : null;
    let ticks = 0;
    store.speed(1);
    try {
      for (; ticks < maxTicks; ticks += 1) {
        store.tick(0.05);
        if (shouldStop?.(world, player)) { ticks += 1; break; }
      }
    } finally {
      store.speed(0);
    }
    return { ticks, x: player.x, z: player.z, pathLength: player.path.length, intent: structuredClone(world.player.intent) };
  }, { maxTicks, stopSource: stop });
}

async function enterCourt(viewport) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
    isMobile: viewport.name === "mobile",
    hasTouch: viewport.name === "mobile",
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
  await resetAtCourt(page);
  return { context, page };
}

const browser = await chromium.launch({
  headless: true,
  args: ["--use-angle=d3d11", "--enable-webgl", "--ignore-gpu-blocklist"],
});
const watchdog = setTimeout(() => browser.close().catch(() => {}), 360_000);

try {
  for (const viewport of [
    { name: "desktop", width: 1440, height: 960 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    const { context, page } = await enterCourt(viewport);
    try {
      const beforeWalk = await state(page);
      const walkProjection = await project(page, 257, 300);
      if (viewport.name === "mobile") await page.touchscreen.tap(walkProjection.point.x, walkProjection.point.y);
      else await page.mouse.click(walkProjection.point.x, walkProjection.point.y);
      await page.waitForTimeout(350);
      const walkIntent = await state(page);
      const walkAdvance = await advance(page, 240, "(world, player) => player.path.length === 0");
      const afterWalk = await state(page);
      const walkDistance = Math.hypot(afterWalk.x - beforeWalk.x, afterWalk.z - beforeWalk.z);
      check(`${viewport.name}-native-walk`, walkIntent.intent.kind === "walk"
        && walkIntent.intent.tx === 257 && walkIntent.intent.ty === 300
        && walkIntent.path.length > 0 && walkDistance > 0.2,
      { projection: walkProjection, before: beforeWalk, immediate: walkIntent, advance: walkAdvance, after: afterWalk, walkDistance });
      await page.waitForTimeout(500);
      await capture(context, page, `${viewport.name}-walk-after.png`);

      if (viewport.name === "desktop") {
        await resetAtCourt(page);
        const entryProjection = await project(page, 262, 302);
        await page.mouse.click(entryProjection.point.x, entryProjection.point.y);
        await page.waitForTimeout(350);
        const nativeEntryIntent = await state(page);
        const nativeEntryDispatched = nativeEntryIntent.intent.kind === "walk"
          && nativeEntryIntent.intent.tx === 262 && nativeEntryIntent.intent.ty === 302
          && nativeEntryIntent.path.length > 0;
        result.observations.push({
          name: "desktop-native-tavern-target-attempt",
          ok: nativeEntryDispatched,
          projection: entryProjection,
          immediate: nativeEntryIntent,
          note: "A building hit may invoke its existing building interaction instead of a ground walk; this attempt is not silently counted as native entry.",
        });
        flush();

        let entryMethod = "native";
        if (!nativeEntryDispatched) {
          entryMethod = "handler-fallback";
          await resetAtCourt(page);
          await page.evaluate(() => window.__ember.useGame.getState().useTile(262, 302));
        }
        const entryIntent = await state(page);
        const entryAdvance = await advance(page, 400, "(world, player) => player.path.length === 0");
        const afterEntry = await state(page);
        const entryDistance = Math.hypot(afterEntry.x - 262, afterEntry.z - 302);
        check("desktop-tavern-entry", entryIntent.path.length > 0 && entryDistance < 0.25,
          { method: entryMethod, intent: entryIntent, advance: entryAdvance, after: afterEntry, entryDistance });
        await page.waitForTimeout(500);
        await capture(context, page, "desktop-tavern-entry.png");

        await resetAtCourt(page);
        const chopSetup = await page.evaluate(async () => {
          const world = window.__ember.getWorld();
          const store = window.__ember.useGame.getState();
          const { courtTreeSightline } = await import("/src/components/game/tree-readability.ts");
          world.player.wear.main = "hatchet";
          world.player.skills.lumberjack = 100;
          world.player.workT = 0;
          world.player.intent = { kind: "none", tx: 0, ty: 0, targetId: null, spell: null };
          store.tick(0);
          const candidates = [];
          for (let ty = 270; ty <= 316; ty += 1) {
            for (let tx = 232; tx <= 282; tx += 1) {
              if (world.tiles[ty]?.[tx]?.kind === "tree" && courtTreeSightline(tx, ty)) {
                candidates.push({ tx, ty, distance: Math.hypot(tx - 256, ty - 298) });
              }
            }
          }
          candidates.sort((a, b) => a.distance - b.distance || a.ty - b.ty || a.tx - b.tx);
          const target = candidates[0] ?? null;
          return {
            target,
            tile: target ? world.tiles[target.ty]?.[target.tx]?.kind : null,
            sightlineGhost: target ? courtTreeSightline(target.tx, target.ty) : false,
            resources: Object.values(world.player.resources.stacks).reduce((sum, amount) => sum + amount, 0),
            rebuildCount: window.__emberTerrain?.getRebuildCount() ?? null,
          };
        });
        check("desktop-chop-target-is-real-ghosted-tree", Boolean(chopSetup.target) && chopSetup.tile === "tree" && chopSetup.sightlineGhost, { setup: chopSetup });
        assert(chopSetup.target, "no live tree inside the court sightline zones");
        await page.waitForTimeout(750);
        await settleCamera(page);

        const pickAttempts = [];
        let chopContext = null;
        for (const yOffset of [1.5, 0.15, 4]) {
          const projection = await project(page, chopSetup.target.tx, chopSetup.target.ty, yOffset);
          await page.mouse.click(projection.point.x, projection.point.y, { button: "right" });
          await page.waitForTimeout(250);
          const current = await state(page);
          const exact = current.ctx?.target?.tx === chopSetup.target.tx && current.ctx?.target?.ty === chopSetup.target.ty;
          pickAttempts.push({ projection, exact, ctx: current.ctx });
          if (exact) { chopContext = current.ctx; break; }
          await page.evaluate(() => window.__ember.useGame.getState().closeCtx());
        }
        check("desktop-native-ghost-tree-context-target", Boolean(chopContext), { attempts: pickAttempts });

        let chopIntent = null;
        let chopOutcome = null;
        if (chopContext) {
          await page.getByRole("menuitem", { name: /^Chop/ }).click();
          await page.waitForTimeout(150);
          chopIntent = await state(page);
          check("desktop-native-chop-dispatch", chopIntent.intent.kind === "chop"
            && chopIntent.intent.tx === chopSetup.target.tx && chopIntent.intent.ty === chopSetup.target.ty,
          { immediate: chopIntent });
          chopOutcome = await page.evaluate(({ tx, ty }) => {
            const world = window.__ember.getWorld();
            const store = window.__ember.useGame.getState();
            let ticks = 0;
            store.speed(1);
            try {
              for (; ticks < 1200 && world.tiles[ty]?.[tx]?.kind === "tree"; ticks += 1) store.tick(0.05);
            } finally {
              store.speed(0);
            }
            return {
              ticks,
              tile: world.tiles[ty]?.[tx]?.kind,
              resources: Object.values(world.player.resources.stacks).reduce((sum, amount) => sum + amount, 0),
              intent: structuredClone(world.player.intent),
              toast: window.__ember.useGame.getState().toast,
            };
          }, { tx: chopSetup.target.tx, ty: chopSetup.target.ty });
        }
        await page.waitForTimeout(1000);
        const afterChop = await state(page);
        check("desktop-ghost-tree-chop-completes", Boolean(chopOutcome)
          && chopOutcome.tile === "dirt" && chopOutcome.resources > chopSetup.resources
          && (afterChop.terrain?.rebuildCount ?? 0) > chopSetup.rebuildCount,
        { before: chopSetup, immediate: chopIntent, outcome: chopOutcome, after: afterChop });
        await capture(context, page, "desktop-tree-chopped.png");
      }
    } finally {
      await context.close();
    }
  }
  result.passed = result.checks.length > 0 && result.checks.every((entry) => entry.ok)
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

console.log(JSON.stringify({
  passed: result.passed,
  checks: result.checks.map(({ name, ok }) => ({ name, ok })),
  observations: result.observations,
  pageErrors: result.pageErrors,
  renderErrors: result.renderErrors,
  failure: result.failure,
}));