#!/usr/bin/env node
// Player bodies: the native Settings chooser, scene readback, facing, walk, ghost and revert
// for every made figure — on a desktop and a phone-sized viewport.
//   EMBERHALL_URL=https://emberhall-vale.vercel.app/ npm run smoke:player-figure
// PLAYWRIGHT_CHANNEL=chrome drives the installed Google Chrome when Playwright's own build is absent.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const baseUrl = process.env.EMBERHALL_URL || "http://127.0.0.1:8080/";
const outDir = process.env.FIGURE_SMOKE_OUTPUT_DIR || "screenshots/player-figure";
mkdirSync(outDir, { recursive: true });
const viewports = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];
const SETTINGS = "Settings — sound, graphics and the Vault";
const BODIES = [
  { id: "skeleton", label: "Skeleton warrior" },
  { id: "hooded_skeleton", label: "Hooded skeleton" },
  { id: "dwarf", label: "Dwarf" },
  { id: "adventuress", label: "Adventuress" },
];

function qaUrl() {
  const url = new URL(baseUrl);
  url.searchParams.set("qa", "1");
  return url.toString();
}

async function dismissGuide(page) {
  const guide = page.getByRole("region", { name: "Guide, journal and roster" });
  await guide.waitFor({ timeout: 8_000 }).catch(() => {});
  if ((await guide.count()) === 0) return;
  await page.keyboard.press("Escape");
  await guide.waitFor({ state: "detached", timeout: 5_000 });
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

/** Pick a body through the Settings chooser (a native click on its chip). */
async function chooseBody(page, body) {
  await openSettings(page);
  const chip = page.getByRole("button", { name: `Body: ${body.label}`, exact: true });
  await chip.scrollIntoViewIfNeeded();
  await chip.click();
  assert.equal(await chip.getAttribute("aria-pressed"), "true", `${body.label}: the chip shows as chosen`);
  await page.locator(`[data-player-figure="${body.id}"]`).waitFor();
  const saved = JSON.parse(await page.evaluate(() => localStorage.getItem("emberhall-graphics-v1")));
  assert.equal(saved.figure, body.id, `${body.label}: the choice persists`);
  assert.ok(!("skeletonFigure" in saved), "the old switch is not written any more");
  await closeSettings(page);
  await page.waitForFunction((id) => window.__emberGraphicsRuntime.getState().figureMounted === id, body.id, { timeout: 30_000 });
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

/** Turn the body to look straight at the camera, so a capture shows whether the rig's front
 *  follows the simulation heading. */
async function faceTheCamera(page) {
  await page.evaluate(() => {
    const me = window.__ember.getWorld().people.find((person) => person.isPlayer);
    const c = window.__emberCamera.getCamera();
    me.facing = Math.atan2(c.x - me.x, c.z - me.z);
  });
  await page.waitForTimeout(800);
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
    const walks = tag === "desktop";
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

    await page.locator('[data-player-figure="adventurer"]').waitFor();
    let state = await probe(page);
    assert.equal(state.figureMounted, "adventurer", `${tag}: the adventurer is the default body`);
    assert.equal(state.adventurerMounted, true, `${tag}: the adventurer is the default body`);
    const adventurerHeight = state.figureHeights.player;
    await zoomIn(page, viewport.width, viewport.height);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${outDir}/${tag}-0-adventurer.png` });

    const bodies = [];
    for (const [index, body] of BODIES.entries()) {
      console.log(`[${tag}] ${body.label}`);
      await chooseBody(page, body);
      state = await probe(page);
      assert.equal(state.adventurerMounted, false, `${tag} ${body.id}: the adventurer body unmounts`);
      const heights = state.figureHeights;
      assert.ok(heights.player && heights.folkMin && heights.folkMax, `${tag} ${body.id}: body heights are observable`);
      const folkHeight = (heights.folkMin + heights.folkMax) / 2;
      const ratio = heights.player / folkHeight;
      assert.ok(ratio >= 0.8 && ratio <= 1.25, `${tag} ${body.id}: stands about as tall as the townsfolk (${ratio.toFixed(2)}x)`);
      assert.ok(Math.abs(heights.player - adventurerHeight) < 0.2, `${tag} ${body.id}: about the adventurer body's height`);
      await faceTheCamera(page);
      await page.screenshot({ path: `${outDir}/${tag}-${index + 1}-${body.id}-facing.png` });

      let walk = null;
      if (walks) {
        const away = await walkAway(page);
        assert.equal(away.ok, true, `${tag} ${body.id}: a walk starts next to spawn`);
        await page.waitForTimeout(450);
        const live = await page.evaluate(() => {
          const me = window.__ember.getWorld().people.find((person) => person.isPlayer);
          return { walking: (me?.path.length ?? 0) > 0, alive: !me?.ghost };
        });
        assert.deepEqual(live, { walking: true, alive: true }, `${tag} ${body.id}: mid-walk and alive for the capture`);
        await page.screenshot({ path: `${outDir}/${tag}-${index + 1}-${body.id}-walk.png` });
        await page.waitForTimeout(2_500);
        walk = away;
      }
      bodies.push({ id: body.id, height: heights.player, ratio: Number(ratio.toFixed(3)), folk: [heights.folkMin, heights.folkMax], walk });
    }

    const last = BODIES[BODIES.length - 1];
    console.log(`[${tag}] ghost flag on the live world (fixture, not a native death)`);
    assert.equal(await page.evaluate(() => Boolean(window.__ember.getWorld().people.find((person) => person.isPlayer)?.ghost)), false, `${tag}: alive before the fixture`);
    await page.evaluate(() => {
      window.__ember.getWorld().people.find((person) => person.isPlayer).ghost = true;
    });
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${outDir}/${tag}-5-${last.id}-ghost.png` });
    await page.evaluate(() => {
      window.__ember.getWorld().people.find((person) => person.isPlayer).ghost = false;
    });
    await page.waitForTimeout(600);

    console.log(`[${tag}] back to the adventurer`);
    await chooseBody(page, { id: "adventurer", label: "Adventurer" });
    state = await probe(page);
    assert.equal(state.adventurerMounted, true, `${tag}: the adventurer body returns`);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${outDir}/${tag}-6-adventurer-back.png` });

    console.log(`[${tag}] the choice survives a reload`);
    await chooseBody(page, BODIES[2]);
    await enterGame(page);
    await page.locator(`[data-player-figure="${BODIES[2].id}"]`).waitFor();
    await page.waitForFunction((id) => window.__emberGraphicsRuntime.getState().figureMounted === id, BODIES[2].id, { timeout: 30_000 });

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    assert.equal(overflow, false, `${tag}: no horizontal overflow`);
    assert.deepEqual(errors, [], `${tag}: console stays clean`);

    results.push({ viewport: tag, adventurerHeight, bodies, persisted: BODIES[2].id, consoleErrors: errors.length });
    await context.close();
  }
  console.log(JSON.stringify({ ok: true, results }, null, 2));
} finally {
  await browser.close();
}
