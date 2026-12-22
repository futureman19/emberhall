#!/usr/bin/env node
// Skeleton-warrior player figure: native Settings toggle, scene readback, walk, ghost, revert.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const baseUrl = process.env.EMBERHALL_URL || "http://127.0.0.1:8080/";
const outDir = process.env.SKELETON_SMOKE_OUTPUT_DIR || "screenshots/skeleton-figure";
mkdirSync(outDir, { recursive: true });
const viewports = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];
const SETTINGS = "Settings — sound, graphics and the Vault";

function qaUrl() {
  const url = new URL(baseUrl);
  url.searchParams.set("qa", "1");
  return url.toString();
}

async function enterGame(page) {
  await page.goto(qaUrl(), { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForFunction(() => Boolean(window.__ember?.useGame && window.__emberGraphicsRuntime));
  await page.evaluate(() => window.__ember.useGame.getState().begin(true));
  await page.waitForFunction(() => window.__ember.getWorld().people.length > 0, undefined, { timeout: 30_000 });
  await page.waitForFunction(
    () => ["intro", "looking", "playing"].includes(window.__ember.useGame.getState().phase),
    undefined,
    { timeout: 30_000 },
  );
  await page.evaluate(() => window.__ember.useGame.setState({ phase: "playing" }));
  await page.waitForFunction(() => (window.__emberGraphicsRuntime?.getState().farTreeCount ?? 0) > 0);
  // The opening guide is a nonmodal drawer whose backdrop swallows wheel and clicks; let it
  // arrive, then close it natively (Escape) so it cannot cover the figure.
  await dismissGuide(page);
  // Let the "landmark discovered" banner clear the middle of the view.
  await page.waitForTimeout(4500);
}

async function dismissGuide(page) {
  const guide = page.getByRole("region", { name: "Guide, journal and roster" });
  await guide.waitFor({ timeout: 8_000 }).catch(() => {});
  if ((await guide.count()) === 0) return;
  await page.keyboard.press("Escape");
  await guide.waitFor({ state: "detached", timeout: 5_000 });
}

const probe = (page) => page.evaluate(() => window.__emberGraphicsRuntime.getState());

async function zoomIn(page, width, height) {
  await page.mouse.move(width / 2, height / 2);
  // MapControls dollies a fixed fraction per notch (min distance 8 from a start near 34).
  for (let i = 0; i < 26; i += 1) {
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(90);
  }
  await page.waitForTimeout(900);
  const distance = await page.evaluate(() => {
    const c = window.__emberCamera.getCamera();
    const t = window.__emberCamera.getTarget();
    return Math.hypot(c.x - t.x, c.y - t.y, c.z - t.z);
  });
  assert.ok(distance < 12, `camera should be close to the player (distance ${distance.toFixed(1)})`);
  return distance;
}

async function openSettings(page) {
  await dismissGuide(page);
  await page.getByRole("button", { name: SETTINGS }).click();
  await page.getByRole("dialog", { name: SETTINGS }).waitFor();
}

async function closeSettings(page) {
  await page.keyboard.press("Escape");
  const dialog = page.getByRole("dialog", { name: SETTINGS });
  try {
    await dialog.waitFor({ state: "detached", timeout: 3_000 });
  } catch {
    await page.getByRole("button", { name: SETTINGS }).click();
    await dialog.waitFor({ state: "detached", timeout: 3_000 });
  }
}

/** Left-click walk through the store action (works on the dev server and the built site);
 *  tries the dry tiles next to spawn — due east of the court is water. */
async function walkAway(page) {
  const { from, tiles } = await page.evaluate(() => {
    const world = window.__ember.getWorld();
    const me = world.people.find((person) => person.isPlayer);
    const dry = [];
    for (const [dx, dz] of [[-4, 0], [0, 4], [0, -4], [4, 0], [-6, 0], [6, 0], [-4, 4], [-4, -4]]) {
      const tx = Math.round(me.x) + dx;
      const ty = Math.round(me.z) + dz;
      const kind = world.tiles[ty]?.[tx]?.kind;
      if (kind !== "water" && kind !== "pit") dry.push({ tx, ty, dx, dz, kind });
    }
    return { from: [me.x, me.z], tiles: dry };
  });
  for (const tile of tiles) {
    await page.evaluate(({ tx, ty }) => window.__ember.useGame.getState().useTile(tx, ty), tile);
    const walking = await page
      .waitForFunction(
        () => (window.__ember.getWorld().people.find((person) => person.isPlayer)?.path.length ?? 0) > 0,
        undefined,
        { timeout: 700 },
      )
      .then(() => true, () => false);
    if (walking) return { ok: true, ...tile, from };
  }
  return { ok: false, from };
}

// PLAYWRIGHT_CHANNEL=chrome drives the installed Google Chrome when Playwright's own build is absent.
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}),
  args: ["--use-angle=d3d11", "--enable-webgl", "--ignore-gpu-blocklist"],
});
const results = [];

try {
  for (const viewport of viewports) {
    const tag = viewport.name;
    console.log(`[${tag}] entering the vale`);
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    const errors = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    await enterGame(page);

    await page.locator('[data-skeleton-figure="off"]').waitFor();
    let state = await probe(page);
    assert.equal(state.adventurerMounted, true, `${tag}: the adventurer is the default body`);
    assert.equal(state.skeletonFigureMounted, false, `${tag}: no skeleton until asked`);
    const adventurerHeights = state.figureHeights;
    await zoomIn(page, viewport.width, viewport.height);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${outDir}/${tag}-1-adventurer.png` });

    console.log(`[${tag}] turning the skeleton warrior on through Settings`);
    await openSettings(page);
    await page.getByRole("button", { name: "Skeleton warrior: off" }).click();
    await page.locator('[data-skeleton-figure="on"]').waitFor();
    const saved = JSON.parse(await page.evaluate(() => localStorage.getItem("emberhall-graphics-v1")));
    assert.equal(saved.skeletonFigure, true, `${tag}: the choice persists`);
    await closeSettings(page);
    await page.waitForFunction(() => window.__emberGraphicsRuntime.getState().skeletonFigureMounted, undefined, { timeout: 30_000 });
    state = await probe(page);
    assert.equal(state.adventurerMounted, false, `${tag}: the adventurer body unmounts`);
    const skeletonHeights = state.figureHeights;
    assert.ok(skeletonHeights.player && skeletonHeights.folkMin && skeletonHeights.folkMax, `${tag}: body heights are observable`);
    console.log(`[${tag}] heights: adventurer ${JSON.stringify(adventurerHeights)} skeleton ${JSON.stringify(skeletonHeights)}`);
    const folkHeight = (skeletonHeights.folkMin + skeletonHeights.folkMax) / 2;
    const ratio = skeletonHeights.player / folkHeight;
    assert.ok(ratio >= 0.8 && ratio <= 1.25, `${tag}: the risen body stands about as tall as the townsfolk (${ratio.toFixed(2)}x)`);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${outDir}/${tag}-2-skeleton-idle.png` });

    console.log(`[${tag}] walking`);
    const walk = await walkAway(page);
    assert.equal(walk.ok, true, `${tag}: a walk command should be accepted near spawn`);
    await page.waitForTimeout(450);
    const walking = await page.evaluate(() => (window.__ember.getWorld().people.find((person) => person.isPlayer)?.path.length ?? 0) > 0);
    assert.equal(walking, true, `${tag}: the player is mid-walk for the capture`);
    const alive = await page.evaluate(() => !window.__ember.getWorld().people.find((person) => person.isPlayer)?.ghost);
    assert.equal(alive, true, `${tag}: the dry route keeps the player alive`);
    for (const [index, delay] of [[1, 0], [2, 260], [3, 260]]) {
      await page.waitForTimeout(delay);
      await page.screenshot({ path: `${outDir}/${tag}-3-skeleton-walk-${index}.png` });
    }
    await page.waitForTimeout(2_500);

    console.log(`[${tag}] ghost flag on the live world (fixture, not a native death)`);
    assert.equal(await page.evaluate(() => Boolean(window.__ember.getWorld().people.find((person) => person.isPlayer)?.ghost)), false, `${tag}: alive before the fixture`);
    await page.evaluate(() => {
      const world = window.__ember.getWorld();
      world.people.find((person) => person.isPlayer).ghost = true;
    });
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${outDir}/${tag}-4-skeleton-ghost.png` });
    await page.evaluate(() => {
      const world = window.__ember.getWorld();
      world.people.find((person) => person.isPlayer).ghost = false;
    });
    await page.waitForTimeout(600);

    console.log(`[${tag}] turning it back off`);
    await openSettings(page);
    await page.getByRole("button", { name: "Skeleton warrior: on" }).click();
    await page.locator('[data-skeleton-figure="off"]').waitFor();
    await closeSettings(page);
    await page.waitForFunction(() => {
      const s = window.__emberGraphicsRuntime.getState();
      return s.adventurerMounted && !s.skeletonFigureMounted;
    });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${outDir}/${tag}-5-adventurer-back.png` });

    console.log(`[${tag}] the choice survives a reload`);
    await openSettings(page);
    await page.getByRole("button", { name: "Skeleton warrior: off" }).click();
    await page.locator('[data-skeleton-figure="on"]').waitFor();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => Boolean(window.__ember?.useGame && window.__emberGraphicsRuntime));
    await page.locator('[data-skeleton-figure="on"]').waitFor();
    await enterGame(page);
    await page.waitForFunction(() => window.__emberGraphicsRuntime.getState().skeletonFigureMounted, undefined, { timeout: 30_000 });

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    assert.equal(overflow, false, `${tag}: no horizontal overflow`);
    assert.deepEqual(errors, [], `${tag}: console stays clean`);

    results.push({ viewport: tag, walk, persisted: true, consoleErrors: errors.length, adventurerHeights, skeletonHeights });
    await context.close();
  }
  console.log(JSON.stringify({ ok: true, results }, null, 2));
} finally {
  await browser.close();
}
