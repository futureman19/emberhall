import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const look = readFileSync(new URL("../src/components/game/look-gump.tsx", import.meta.url), "utf8");
const settings = readFileSync(new URL("../src/components/game/settings-gump.tsx", import.meta.url), "utf8");

test("looking glass bounds its card to the dynamic viewport with a scroll body", () => {
  // 6d2793b (Looking Glass creator studio) tightened the card margin to 1.5rem.
  assert.ok(look.includes("max-h-[calc(100dvh-1.5rem)]"));
  assert.ok(look.includes("overflow-y-auto overscroll-contain"));
});

test("the preview panel stays viewport-responsive without changing its art", () => {
  // 6d2793b/7daa005 replaced the decorative mirror with the live animated
  // KayKit preview: short viewports shrink via the 34dvh clamp, desktop
  // keeps a minimum studio height. The old mirror clamps
  // (h-[clamp(6rem,30dvh,12rem)] / sm:h-[clamp(6rem,55dvh,20rem)]) are gone
  // by design; the responsive-height invariant carries over.
  assert.ok(look.includes("h-[clamp(11rem,34dvh,16rem)]"));
  assert.ok(look.includes("sm:min-h-[28rem]"));
  assert.ok(look.includes("<LookPreview look={preview} parts={wornParts} cls={cls} />"));
});

test("settings dialog bounds its content to short viewports", () => {
  assert.ok(settings.includes("max-h-[calc(100dvh-1.5rem)]"));
  assert.ok(settings.includes("overflow-y-auto overscroll-contain"));
});
