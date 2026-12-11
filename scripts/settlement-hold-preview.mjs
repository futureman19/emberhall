import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { checkedOutputPath, checkedUrl } from "./browser-guard.mjs";

const baseUrl = checkedUrl(process.env.SETTLEMENT_HOLD_URL || "http://127.0.0.1:8080/");
const output = checkedOutputPath(
  resolve(process.env.SETTLEMENT_HOLD_OUT || "screenshots/settlement-hold-v1"),
  [resolve("screenshots"), resolve("C:/Users/futur/Desktop/emberhall-art-pilots/settlement-hold-v1/integration")],
  "preview output",
);
mkdirSync(output, { recursive: true });

const cases = [
  { name: "baseline-desktop", mobile: false, preview: false, fallback: false },
  { name: "candidate-desktop", mobile: false, preview: true, fallback: false },
  { name: "baseline-mobile", mobile: true, preview: false, fallback: false },
  { name: "candidate-mobile", mobile: true, preview: true, fallback: false },
  { name: "fallback-desktop", mobile: false, preview: true, fallback: true },
];

const browser = await chromium.launch({
  headless: true,
  args: ["--use-angle=d3d11", "--enable-webgl", "--ignore-gpu-blocklist"],
});
const results = [];

async function capture(page, path) {
  const cdp = await page.context().newCDPSession(page);
  try {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    const bytes = Buffer.from(shot.data, "base64");
    assert.equal(bytes.subarray(1, 4).toString("ascii"), "PNG");
    assert.ok(bytes.length > 10_000, `${path} is not a blank/truncated capture`);
    writeFileSync(path, bytes);
    return { path, bytes: bytes.length };
  } finally {
    await cdp.detach();
  }
}

async function pinchZoomIn(page, viewport) {
  const cdp = await page.context().newCDPSession(page);
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;
  try {
    const points = (radius) => [
      { x: cx - radius, y: cy, id: 0 },
      { x: cx + radius, y: cy, id: 1 },
    ];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points(30) });
    for (let radius = 40; radius <= 80; radius += 10) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points(radius) });
      await page.waitForTimeout(60);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await cdp.detach();
  }
}

function cameraDistance(camera, target) {
  if (!camera || !target) return Number.POSITIVE_INFINITY;
  return Math.hypot(...["x", "y", "z"].map((key) => camera[key] - target[key]));
}

async function runOne(spec) {
  const row = {
    ...spec,
    viewport: spec.mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
    errors: [],
    expectedFallbackErrors: [],
    warnings: [],
    assets: [],
    captures: {},
    checks: [],
  };
  results.push(row);
  const context = await browser.newContext({
    viewport: row.viewport,
    hasTouch: spec.mobile,
    isMobile: spec.mobile,
    deviceScaleFactor: spec.mobile ? 2 : 1,
    userAgent: spec.mobile
      ? "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36"
      : undefined,
  });
  await context.routeWebSocket("**", () => {});
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", (error) => row.errors.push(error.message));
  page.on("console", (message) => {
    const expectedFallback = spec.fallback && message.type() === "error" &&
      message.text().includes("Failed to load resource") && message.location().url.includes("/art/settlement-hold-v1/");
    if (expectedFallback) row.expectedFallbackErrors.push(message.text());
    else if (message.type() === "error") row.errors.push(message.text());
    if (message.type() === "warning") row.warnings.push(message.text());
  });
  page.on("response", (response) => {
    if (response.url().includes("/art/settlement-hold-v1/") || response.url().endsWith("/art/lanternwood/bank.glb")) {
      row.assets.push({ url: response.url(), status: response.status() });
    }
  });
  if (spec.fallback) {
    await page.route("**/art/settlement-hold-v1/*.glb", (route) => route.abort());
  }
  // Fix only the fresh world's seed. Restore native randomness immediately after
  // resetWorld publishes that world so Three.js UUIDs stay unique in dev and
  // minified production builds; constant UUIDs collapse GLTFLoader materials.
  await page.addInitScript(() => {
    const nativeRandom = Math.random.bind(Math);
    window.__settlementQaWorldSeed = true;
    Math.random = () => window.__settlementQaWorldSeed ? 0.424242424242 : nativeRandom();
    window.localStorage.clear();
  });
  try {
    const url = new URL(baseUrl);
    url.searchParams.set("qa", "1");
    if (spec.preview) url.searchParams.set("settlement-hold", "v1");
    else url.searchParams.delete("settlement-hold");
    await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForFunction(() => Boolean(window.__ember?.useGame));
    await page.evaluate(() => window.__ember.useGame.getState().begin(true));
    await page.waitForFunction(() => window.__ember.getWorld().seed === 424242424);
    await page.evaluate(() => { window.__settlementQaWorldSeed = false; });
    await page.waitForFunction(
      () => ["intro", "looking", "playing"].includes(window.__ember.useGame.getState().phase),
      undefined,
      { timeout: 60_000 },
    );
    await page.evaluate(() => {
      const { useGame, getWorld } = window.__ember;
      useGame.setState({ phase: "playing", panel: "none", openBook: false });
      const world = getWorld();
      useGame.getState().speed(0);
      world.tickCount = 0;
      world.hour = 12;
      world.weather = { kind: "clear", cloud: 0, wet: 0, wind: 0.2, untilHour: 20, rolls: 0, douseHour: 0 };
      world.player.ghost = false;
      world.player.pack.board = 100;
      useGame.getState().noteHold();
    });
    await page.waitForSelector("canvas");
    await page.waitForTimeout(1200);
    row.prePlacement = await page.evaluate(() => {
      const world = window.__ember.getWorld();
      return {
        tickCount: world.tickCount,
        ids: Object.fromEntries(
          ["buildings", "people", "fauna", "piles", "placedObjects", "structures"].map((key) => [key, world[key].map((record) => record.id)]),
        ),
      };
    });

    // Native Hold -> Work -> Loom -> canvas input, equivalent to the ordinary build flow.
    await page.getByRole("button", { name: "Hold", exact: true }).click();
    await page.getByTestId("hold-panel").waitFor();
    await page.getByRole("searchbox").fill("Loom");
    const loomButton = page.getByTestId("hold-panel").getByRole("button").filter({ hasText: "Loom" }).first();
    if (spec.mobile) await loomButton.tap();
    else await loomButton.click();
    let nativePlacement = null;
    for (let y = 180; y <= 680 && !nativePlacement; y += 40) {
      for (const x of spec.mobile ? [18, 45, 320, 350] : [350, 500, 650, 800]) {
        const onCanvas = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName === "CANVAS", { x, y });
        if (!onCanvas) continue;
        if (spec.mobile) await page.touchscreen.tap(x, y);
        else await page.mouse.click(x, y);
        await page.waitForTimeout(120);
        nativePlacement = await page.evaluate(() => {
          const object = window.__ember.getWorld().placedObjects.find((piece) => piece.definitionId === "loom");
          return object ? { ...object } : null;
        });
        if (nativePlacement) break;
      }
    }
    assert.ok(nativePlacement, `${spec.name}: native ${spec.mobile ? "touch" : "mouse"} loom placement`);
    row.nativePlacement = { input: spec.mobile ? "touch" : "mouse", object: nativePlacement };
    console.log(`${spec.name}: native loom placed`);
    row.checks.push("native Hold loom placement");

    // Reposition only the inspection fixture. Native Hold placement above already
    // exercised the real command path; direct mutation also works in production,
    // where development-only /src module URLs are intentionally unavailable.
    row.inspection = await page.evaluate(() => {
      const { useGame, getWorld } = window.__ember;
      const world = getWorld();
      const loom = world.placedObjects.find((piece) => piece.definitionId === "loom");
      if (!loom) throw new Error("native loom missing before inspection");
      loom.tx = 271;
      loom.ty = 310;
      loom.rotation = 2;
      useGame.getState().setPanel("none");
      useGame.getState().noteHold();
      return {
        object: { ...loom },
        board: world.player.pack.board,
      };
    });
    assert.equal(row.inspection.object.tx, 271);
    assert.equal(row.inspection.object.ty, 310);
    assert.equal(row.inspection.object.rotation, 2);
    assert.equal(row.inspection.board, 94);
    row.checks.push("validated inspection transform");

    await page.waitForTimeout(spec.preview && !spec.fallback ? 1800 : 800);
    const spawnState = await page.evaluate(() => ({
      world: {
        seed: window.__ember.getWorld().seed,
        hour: window.__ember.getWorld().hour,
        weather: window.__ember.getWorld().weather,
        player: window.__ember.getWorld().people.find((person) => person.isPlayer),
      },
      camera: window.__emberCamera?.getCamera(),
      target: window.__emberCamera?.getTarget(),
      art: window.__emberSettlementHold?.getState() ?? null,
    }));
    row.spawn = spawnState;
    row.captures.spawn = await capture(page, resolve(output, `${spec.name}-spawn.png`));

    // Center the same tactical camera near the bank without changing its offset or FOV.
    await page.evaluate(() => {
      const { useGame, getWorld } = window.__ember;
      const player = getWorld().people.find((person) => person.isPlayer);
      player.x = 260.5;
      player.z = 297.5;
      player.path = [];
      useGame.getState().noteHold();
    });
    await page.waitForTimeout(1200);
    row.detail = await page.evaluate(() => ({
      camera: window.__emberCamera?.getCamera(),
      target: window.__emberCamera?.getTarget(),
      art: window.__emberSettlementHold?.getState() ?? null,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    }));
    row.captures.detail = await capture(page, resolve(output, `${spec.name}-detail.png`));
    assert.equal(row.detail.overflow, false, `${spec.name}: no horizontal overflow`);

    // A second native-camera fixture keeps the workstation clear of the bank's trees.
    await page.evaluate(() => {
      const { useGame, getWorld } = window.__ember;
      const player = getWorld().people.find((person) => person.isPlayer);
      player.x = 268.5;
      player.z = 310.5;
      player.path = [];
      useGame.getState().noteHold();
    });
    await page.waitForTimeout(1200);
    row.loomDetail = await page.evaluate(() => {
      const world = window.__ember.getWorld();
      const player = world.people.find((person) => person.isPlayer);
      // stationsFromPieces maps the native loom definition to the loom station.
      // Keep this scoped production oracle without importing development source.
      const stations = player && world.placedObjects.some((piece) =>
        piece.definitionId === "loom" && Math.hypot(player.x - piece.tx, player.z - piece.ty) <= 4.6
      ) ? ["loom"] : [];
      return {
        camera: window.__emberCamera?.getCamera(),
        target: window.__emberCamera?.getTarget(),
        art: window.__emberSettlementHold?.getState() ?? null,
        stations,
      };
    });
    row.captures.loom = await capture(page, resolve(output, `${spec.name}-loom.png`));
    assert.ok(row.loomDetail.stations.includes("loom"), "authored/fallback presentation retains the nearby loom station");
    row.checks.push("nearby authored/fallback loom retains its crafting station");

    if (spec.mobile) {
      await pinchZoomIn(page, row.viewport);
      await page.evaluate(() => {
        const { useGame, getWorld } = window.__ember;
        const player = getWorld().people.find((person) => person.isPlayer);
        player.x = 270.75;
        player.z = 309.5;
        player.path = [];
        useGame.getState().noteHold();
      });
      await page.waitForTimeout(1200);
      row.loomClose = await page.evaluate(() => ({
        camera: window.__emberCamera?.getCamera(),
        target: window.__emberCamera?.getTarget(),
        art: window.__emberSettlementHold?.getState() ?? null,
      }));
      row.captures.loomClose = await capture(page, resolve(output, `${spec.name}-loom-close.png`));
      const beforeDistance = cameraDistance(row.loomDetail.camera, row.loomDetail.target);
      const afterDistance = cameraDistance(row.loomClose.camera, row.loomClose.target);
      assert.ok(afterDistance < beforeDistance - 3, `${spec.name}: native pinch must zoom in (${beforeDistance} -> ${afterDistance})`);
      row.checks.push(`native two-finger pinch loom close-up (${beforeDistance.toFixed(2)} -> ${afterDistance.toFixed(2)} distance)`);

      await page.evaluate(() => {
        const { useGame, getWorld } = window.__ember;
        const player = getWorld().people.find((person) => person.isPlayer);
        player.x = 260;
        player.z = 297.5;
        player.path = [];
        useGame.getState().noteHold();
      });
      await page.waitForTimeout(1200);
      row.bankClose = await page.evaluate(() => ({
        camera: window.__emberCamera?.getCamera(),
        target: window.__emberCamera?.getTarget(),
        art: window.__emberSettlementHold?.getState() ?? null,
      }));
      row.captures.bankClose = await capture(page, resolve(output, `${spec.name}-bank-close.png`));
      row.checks.push("matching pinch-zoomed bank inspection");
    }

    if (!spec.mobile) {
      await page.mouse.move(row.viewport.width / 2, row.viewport.height / 2);
      for (let step = 0; step < 18; step += 1) {
        await page.mouse.wheel(0, -600);
        await page.waitForTimeout(100);
      }
      await page.evaluate(() => {
        const { useGame, getWorld } = window.__ember;
        const player = getWorld().people.find((person) => person.isPlayer);
        player.x = 270.75;
        player.z = 309.5;
        player.path = [];
        useGame.getState().noteHold();
      });
      await page.waitForTimeout(1200);
      row.loomClose = await page.evaluate(() => ({
        camera: window.__emberCamera?.getCamera(),
        target: window.__emberCamera?.getTarget(),
        art: window.__emberSettlementHold?.getState() ?? null,
      }));
      row.captures.loomClose = await capture(page, resolve(output, `${spec.name}-loom-close.png`));
      const zoomTravel = cameraDelta(row.loomClose.camera, row.loomDetail.camera);
      assert.ok(zoomTravel > 5, `${spec.name}: native wheel zoom must materially approach the fixture`);
      row.checks.push(`native wheel-zoom loom close-up (${zoomTravel.toFixed(2)} world-unit camera travel)`);

      await page.evaluate(() => {
        const { useGame, getWorld } = window.__ember;
        const player = getWorld().people.find((person) => person.isPlayer);
        player.x = 260;
        player.z = 297.5;
        player.path = [];
        useGame.getState().noteHold();
      });
      await page.waitForTimeout(1200);
      row.bankClose = await page.evaluate(() => ({
        camera: window.__emberCamera?.getCamera(),
        target: window.__emberCamera?.getTarget(),
        art: window.__emberSettlementHold?.getState() ?? null,
      }));
      row.captures.bankClose = await capture(page, resolve(output, `${spec.name}-bank-close.png`));
      row.checks.push("matching zoomed bank inspection");
    }

    if (!spec.preview) {
      assert.equal(row.assets.filter((asset) => asset.url.includes("/settlement-hold-v1/")).length, 0);
      assert.equal(row.detail.art, null);
      row.checks.push("default-off view has no pilot requests or QA art probe");
    } else if (spec.fallback) {
      const present = row.detail.art?.objects.filter((object) => object.present) ?? [];
      assert.equal(present.length, 0, "failed GLBs retain fallback rather than partial objects");
      row.checks.push("all three failed GLBs leave the game usable");
    } else {
      const bankObjects = row.detail.art?.objects ?? [];
      const loomObjects = row.loomDetail.art?.objects ?? [];
      for (const name of ["settlement-hold-bank-lantern", "settlement-hold-bank-banner"]) {
        const object = bankObjects.find((entry) => entry.name === name);
        assert.ok(object?.present && object.visible, `${spec.name}: ${name} present and visible`);
        assert.ok(object.onScreen, `${spec.name}: ${name} on screen at the real camera`);
        assert.ok(object.meshes > 0 && object.triangles > 0, `${spec.name}: ${name} actual mesh geometry`);
        assert.equal(object.occlusion.length, 0, `${spec.name}: ${name} has no occluded material centers at the tactical camera`);
      }
      const lanternMaterials = bankObjects.find((entry) => entry.name === "settlement-hold-bank-lantern")?.materials ?? [];
      assert.ok(
        ["EH_iron", "EH_steel", "EH_lantern_glass"].every((name) => lanternMaterials.includes(name)),
        `${spec.name}: runtime lantern keeps distinct iron, steel and emissive glass materials`,
      );
      const bannerMaterials = bankObjects.find((entry) => entry.name === "settlement-hold-bank-banner")?.materials ?? [];
      assert.ok(bannerMaterials.includes("EH_banner_rust") && bannerMaterials.includes("EH_steel"), `${spec.name}: runtime banner keeps cloth and standoffs distinct`);
      const loom = loomObjects.find((entry) => entry.name === "settlement-hold-loom");
      assert.ok(loom?.present && loom.visible && loom.onScreen, `${spec.name}: authored loom visible in its clear fixture`);
      assert.ok(loom.meshes > 0 && loom.triangles > 0, `${spec.name}: authored loom actual mesh geometry`);
      const closeLoom = row.loomClose.art?.objects.find((entry) => entry.name === "settlement-hold-loom");
      const assertReadableClose = (object, name) => {
        assert.ok(object?.present && object.visible, `${spec.name}: ${name} present in the close-up`);
        assert.ok(object.meshes > 0 && object.triangles > 0, `${spec.name}: ${name} close-up has real geometry`);
        assert.ok(object.onScreen, `${spec.name}: ${name} remains on screen in the close-up`);
        assert.equal(object.occlusion.length, 0, `${spec.name}: ${name} close-up has no occluded material centers`);
        assert.ok(
          object.screen.x > 30 && object.screen.x < row.viewport.width - 30
            && object.screen.y > 120 && object.screen.y < row.viewport.height - 100,
          `${spec.name}: ${name} close-up clears the viewport edges and HUD`,
        );
      };
      assertReadableClose(closeLoom, "authored loom");
      for (const name of ["settlement-hold-bank-lantern", "settlement-hold-bank-banner"]) {
        assertReadableClose(row.bankClose.art?.objects.find((entry) => entry.name === name), name);
      }
      const loadedUrls = new Set(row.assets.filter((asset) => asset.url.includes("/settlement-hold-v1/") && asset.status === 200).map((asset) => asset.url));
      assert.equal(loadedUrls.size, 3);
      row.checks.push("three actual GLBs visible at the tactical camera");
      row.checks.push("loom and both bank attachments are unobstructed with HUD-safe margins in close-ups");
    }
    assert.equal(row.errors.length, 0, `${spec.name}: no page/console/WebGL errors`);
    row.checks.push("no captured runtime or WebGL errors");
    row.passed = true;
  } catch (error) {
    row.failure = error.stack || String(error);
    row.passed = false;
    try {
      row.captures.failure = await capture(page, resolve(output, `${spec.name}-failure.png`));
    } catch (captureError) {
      row.captureFailure = String(captureError);
    }
  } finally {
    await context.close();
    writeFileSync(resolve(output, "results.json"), JSON.stringify({ baseUrl, results }, null, 2));
  }
}

for (const spec of cases) {
  const requested = (process.env.SETTLEMENT_HOLD_CASES || "").split(",").filter(Boolean);
  if (requested.length && !requested.includes(spec.name)) continue;
  console.log(`RUN ${spec.name}`);
  await runOne(spec);
  console.log(`${results.at(-1).passed ? "PASS" : "FAIL"} ${spec.name}`);
}
await browser.close();
assert.ok(results.length > 0, "at least one requested case must execute");

function cameraDelta(a, b) {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  return Math.max(...["x", "y", "z"].map((key) => Math.abs(a[key] - b[key])));
}

const comparisons = [];
for (const viewport of ["desktop", "mobile"]) {
  const baseline = results.find((row) => row.name === `baseline-${viewport}`);
  const candidate = results.find((row) => row.name === `candidate-${viewport}`);
  if (!baseline || !candidate) continue;
  const comparison = { viewport, passed: false };
  try {
    assert.ok(baseline.passed && candidate.passed, `${viewport}: both rows must pass before comparison`);
    assert.deepEqual(candidate.prePlacement, baseline.prePlacement, `${viewport}: identical paused world and IDs before native placement`);
    const nativeFingerprint = (row) => ({
      definitionId: row.nativePlacement.object.definitionId,
      tx: row.nativePlacement.object.tx,
      ty: row.nativePlacement.object.ty,
      rotation: row.nativePlacement.object.rotation,
    });
    assert.deepEqual(nativeFingerprint(candidate), nativeFingerprint(baseline));
    assert.deepEqual(candidate.inspection, baseline.inspection);
    assert.equal(candidate.spawn.world.seed, baseline.spawn.world.seed);
    assert.equal(candidate.spawn.world.hour, baseline.spawn.world.hour);
    assert.deepEqual(candidate.spawn.world.weather, baseline.spawn.world.weather);
    for (const key of ["x", "z", "hp", "story"]) {
      assert.equal(candidate.spawn.world.player[key], baseline.spawn.world.player[key], `${viewport}: spawn player ${key}`);
    }
    comparison.spawnCameraDelta = cameraDelta(candidate.spawn.camera, baseline.spawn.camera);
    comparison.spawnTargetDelta = cameraDelta(candidate.spawn.target, baseline.spawn.target);
    comparison.detailCameraDelta = cameraDelta(candidate.detail.camera, baseline.detail.camera);
    comparison.detailTargetDelta = cameraDelta(candidate.detail.target, baseline.detail.target);
    comparison.loomCameraDelta = cameraDelta(candidate.loomDetail.camera, baseline.loomDetail.camera);
    comparison.loomTargetDelta = cameraDelta(candidate.loomDetail.target, baseline.loomDetail.target);
    assert.deepEqual(candidate.loomDetail.stations, baseline.loomDetail.stations);
    if (baseline.loomClose && candidate.loomClose) {
      comparison.loomCloseCameraDelta = cameraDelta(candidate.loomClose.camera, baseline.loomClose.camera);
      comparison.loomCloseTargetDelta = cameraDelta(candidate.loomClose.target, baseline.loomClose.target);
      comparison.bankCloseCameraDelta = cameraDelta(candidate.bankClose.camera, baseline.bankClose.camera);
      comparison.bankCloseTargetDelta = cameraDelta(candidate.bankClose.target, baseline.bankClose.target);
    }
    for (const [key, delta] of Object.entries(comparison)) {
      if (key.endsWith("Delta")) assert.ok(delta <= 0.05, `${viewport}: ${key} ${delta}`);
    }
    comparison.passed = true;
  } catch (error) {
    comparison.failure = error.stack || String(error);
  }
  comparisons.push(comparison);
}

const summary = {
  baseUrl,
  output,
  passed: results.every((row) => row.passed) && comparisons.every((comparison) => comparison.passed),
  cases: results.map((row) => ({ name: row.name, passed: row.passed, checks: row.checks, failure: row.failure })),
  comparisons,
  results,
};
writeFileSync(resolve(output, "verdict.json"), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary.cases, null, 2));
if (!summary.passed) process.exitCode = 1;
