#!/usr/bin/env node
import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = process.env.EMBERHALL_URL || "http://127.0.0.1:4192/";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
page.setDefaultTimeout(30_000);
const errors = [];
const wave2Responses = new Map();
const wave2Finished = new Set();
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("response", (response) => {
  if (response.url().includes("/art/colab-master-qa-wave2-preview/glbs/")) {
    wave2Responses.set(response.url().split("/").pop(), response.status());
  }
});
page.on("requestfinished", (request) => {
  if (request.url().includes("/art/colab-master-qa-wave2-preview/glbs/")) {
    wave2Finished.add(request.url().split("/").pop());
  }
});

try {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.bringToFront();
  await page.getByRole("button", { name: /new hall/i }).waitFor();
  const deadline = Date.now() + 45_000;
  while (wave2Finished.size < 18 && Date.now() < deadline) await page.waitForTimeout(250);
  await page.waitForTimeout(1_000);
  assert.equal(wave2Finished.size, 18, "the title should finish downloading every Wave 2 template");
  assert.equal(wave2Responses.size, 18, "the title should request every Wave 2 template");
  assert.deepEqual([...wave2Responses.values()], Array(18).fill(200), "every Wave 2 GLB should return 200");
  assert.deepEqual(errors, [], "loading Wave 2 templates on the title must not crash the app");
  await page.getByRole("button", { name: /new hall/i }).click();
  await page.waitForFunction(
    () => ["intro", "looking", "playing"].includes(window.__ember?.useGame?.getState?.()?.phase),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForFunction(() => window.__ember?.getWorld?.().people.length > 0, undefined, { timeout: 30_000 });
  await page.waitForTimeout(2_000);
  assert.deepEqual(errors, [], "starting a hall with loaded Wave 2 templates must not crash the app");
  const result = await page.evaluate(() => ({
    phase: window.__ember.useGame.getState().phase,
    people: window.__ember.getWorld().people.length,
    canvases: document.querySelectorAll("canvas").length,
    errorScreen: document.body.innerText.includes("Something went wrong"),
  }));
  assert.equal(result.errorScreen, false);
  assert.ok(result.canvases > 0);
  if (process.env.WAVE2_SMOKE_SCREENSHOT) await page.screenshot({ path: process.env.WAVE2_SMOKE_SCREENSHOT, fullPage: true });
  console.log(JSON.stringify({ ok: true, titleAssets: wave2Responses.size, ...result, errors }, null, 2));
} finally {
  await browser.close();
}
