import assert from "node:assert/strict";
import test from "node:test";
import { NearestFilter } from "three";
import { getToonGradientMap, interactivePulse } from "./stylized-shading.ts";

test("getToonGradientMap returns a cached 4-band NearestFilter DataTexture", () => {
  const a = getToonGradientMap();
  const b = getToonGradientMap();
  assert.equal(a, b);
  assert.equal(a.image.width, 4);
  assert.equal(a.image.height, 1);
  assert.equal(a.minFilter, NearestFilter);
  assert.equal(a.magFilter, NearestFilter);
});

test("interactivePulse stays bounded in [0, 1]", () => {
  for (let t = 0; t < 10; t += 0.37) {
    const v = interactivePulse(t, 1.2);
    assert.ok(v >= 0 && v <= 1, `expected pulse in [0,1], got ${v}`);
  }
});
