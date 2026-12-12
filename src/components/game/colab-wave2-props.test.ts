import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { cloneDecorativeGroup, noArtRaycast } from "./colab-prop-clone.ts";
import {
  WAVE2_ASSET_IDS,
  WAVE2_PLACEMENTS,
  wave2GlbUrl,
} from "./colab-wave2-props-data.ts";

const PUBLIC_ROOT = new URL("../../../public/", import.meta.url);

describe("colab-wave2-props", () => {
  it("wires all 18 Wave 2 assets with existing GLBs and valid placements", () => {
    assert.equal(WAVE2_ASSET_IDS.length, 18);
    const placedIds = new Set(WAVE2_PLACEMENTS.map((p) => p.id));
    for (const id of WAVE2_ASSET_IDS) {
      assert.equal(placedIds.has(id), true);
      const glbPath = fileURLToPath(new URL(`.${wave2GlbUrl(id)}`, PUBLIC_ROOT));
      assert.equal(existsSync(glbPath), true, `Missing GLB on disk: ${glbPath}`);
    }
    for (const p of WAVE2_PLACEMENTS) {
      assert.equal(Number.isFinite(p.x) && Number.isFinite(p.z), true);
      assert.equal((p.scale ?? 1) > 0, true);
    }
  });

  it("reads the live world instead of a nonexistent UI-store world field", () => {
    const source = readFileSync(new URL("./colab-wave2-props.tsx", import.meta.url), "utf8");
    assert.doesNotMatch(source, /useGame\(\(s\)\s*=>\s*s\.world\)/);
    assert.match(source, /getWorld\(\)/);
  });

  it("keeps every object in a cloned decorative hierarchy non-pickable", () => {
    const template = new THREE.Group();
    const nested = new THREE.Group();
    nested.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()));
    template.add(nested);
    const clone = cloneDecorativeGroup(template);
    assert.notEqual(clone, template);
    let meshes = 0;
    clone.traverse((part) => {
      assert.equal(part.raycast, noArtRaycast);
      if (part instanceof THREE.Mesh) meshes += 1;
    });
    assert.equal(meshes, 1);
  });
});
