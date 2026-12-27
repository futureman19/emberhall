import assert from "node:assert/strict";
import test from "node:test";
import { NearestFilter } from "three";
import {
  applyFresnelRimHighlight,
  duskNightWarmth,
  getChamferedBlockGeometry,
  getContactShadowTexture,
  getToonGradientMap,
  getWarmLightPoolTexture,
  interactivePulse,
  sampleVoxelTone,
} from "./stylized-shading.ts";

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

test("world-wide curved blade grass builds tapered multi-blade clusters and streams around player position", async () => {
  const {
    createCurvedTuftClusterGeometry,
    populateMeadowAroundPlayer,
    MAX_TUFT_CLUSTERS,
    MAX_MEADOW_FLOWERS,
    MEADOW_STREAM_RADIUS,
  } = await import("./meadow-tufts-data.ts");
  const { ConeGeometry, InstancedBufferAttribute, InstancedMesh, MeshBasicMaterial, Vector3 } = await import("three");
  const { createWorld } = await import("../../game/world.ts");

  const geo = createCurvedTuftClusterGeometry();
  const pos = geo.getAttribute("position");
  const norm = geo.getAttribute("normal");
  const col = geo.getAttribute("color");
  assert.equal(pos.count, 48, "4-blade meadow fescue cluster x 4 curve levels x 3 vertices (81e37e1 species pass)");
  assert.ok(norm && col);
  // Base normals tilt upward so grass roots melt into terrain normals
  assert.ok(norm.getY(0) > 0.45, "root normal tilts upward toward terrain normal");

  const w = createWorld(7);
  const phases = new InstancedBufferAttribute(new Float32Array(MAX_TUFT_CLUSTERS), 1);
  const tufts = new InstancedMesh(geo, new MeshBasicMaterial(), MAX_TUFT_CLUSTERS);
  const flowers = new InstancedMesh(new ConeGeometry(0.08, 0.2, 5), new MeshBasicMaterial(), MAX_MEADOW_FLOWERS);

  // Stream at starter court
  const r1 = populateMeadowAroundPlayer(w, 256, 256, tufts, phases, flowers);
  assert.ok(r1.tuftCount > 200, `expected >200 tuft clusters near starter court, got ${r1.tuftCount}`);

  // Stream far outside starter court (e.g. grass meadow 80 tiles away) — proves world-wide streaming!
  const farX = 320;
  const farZ = 280;
  for (let z = farZ - 12; z <= farZ + 12; z++) {
    for (let x = farX - 12; x <= farX + 12; x++) {
      w.tiles[z]![x] = { kind: "grass", h: 1.2 };
    }
  }
  const r2 = populateMeadowAroundPlayer(w, farX, farZ, tufts, phases, flowers);
  assert.ok(r2.tuftCount > 150, `expected streamed grass far outside COURT, got ${r2.tuftCount}`);
  const p = new Vector3();
  const m = tufts.matrixWorld.clone();
  tufts.getMatrixAt(0, m);
  p.setFromMatrixPosition(m);
  assert.ok(Math.hypot(p.x - farX, p.z - farZ) <= MEADOW_STREAM_RADIUS + 2, "streamed instances anchor around live player position");

  tufts.dispose();
  flowers.dispose();
  geo.dispose();
});

test("chamfered block cache and per-voxel tonal variation preserve exact outer bounds and deterministic tint", async () => {
  const { Box3, Color, Vector3 } = await import("three");
  const g1 = getChamferedBlockGeometry(0.52, 0.065);
  const g2 = getChamferedBlockGeometry(0.52, 0.065);
  assert.equal(g1, g2, "shared geometry cache returns identical instance");
  g1.computeBoundingBox();
  const size = g1.boundingBox!.getSize(new Box3().getSize(new Vector3()));
  assert.ok(Math.abs(size.x - 0.52) < 1e-4 && Math.abs(size.y - 0.52) < 1e-4 && Math.abs(size.z - 0.52) < 1e-4);

  const cA = sampleVoxelTone(new Vector3(256.25, 1.25, 290.75), new Color(), 0.075);
  const cB = sampleVoxelTone(new Vector3(256.25, 1.25, 290.75), new Color(), 0.075);
  const cC = sampleVoxelTone(new Vector3(256.75, 1.25, 290.75), new Color(), 0.075);
  assert.deepEqual(cA.toArray(), cB.toArray(), "deterministic tone per voxel coordinate");
  assert.notDeepEqual(cA.toArray(), cC.toArray(), "adjacent blocks vary subtly in warm/cool tone");
});

test("contact shadow & warm light-pool textures have radial falloff and duskNightWarmth follows day/night clock", () => {
  const shadow = getContactShadowTexture();
  const pool = getWarmLightPoolTexture();
  assert.equal(shadow, getContactShadowTexture());
  assert.equal(pool, getWarmLightPoolTexture());
  assert.equal(shadow.image.width, 64);
  assert.equal(pool.image.width, 64);
  // Center pixel alpha > outer corner pixel alpha
  const centerIdx = (32 * 64 + 32) * 4 + 3;
  const cornerIdx = 3;
  const shadowData = shadow.image.data!;
  const poolData = pool.image.data!;
  assert.ok(shadowData[centerIdx]! > 150 && shadowData[cornerIdx] === 0);
  assert.ok(poolData[centerIdx]! > 170 && poolData[cornerIdx] === 0);

  assert.equal(duskNightWarmth(12), 0, "midday has zero warm light-pool spill");
  assert.ok(duskNightWarmth(18.25) > 0.3 && duskNightWarmth(18.25) < 0.7, "dusk smoothly ramps up");
  assert.equal(duskNightWarmth(22), 1, "night reaches full warmth");
  assert.equal(duskNightWarmth(3), 1, "pre-dawn night retains full warmth");
});

test("applyFresnelRimHighlight idempotently patches character toon/standard shader with warm rim highlight", async () => {
  const { MeshToonMaterial, ShaderLib } = await import("three");
  const mat = new MeshToonMaterial({ color: "#a85a42" });
  applyFresnelRimHighlight(mat, "#ffe8b6", 0.34);
  applyFresnelRimHighlight(mat, "#ffe8b6", 0.34);
  assert.equal(mat.userData.fresnelRimApplied, true);
  const shader = { uniforms: {}, vertexShader: ShaderLib.toon.vertexShader, fragmentShader: ShaderLib.toon.fragmentShader };
  mat.onBeforeCompile(shader as never, {} as never);
  assert.ok("uRimColor" in shader.uniforms && "uRimStrength" in shader.uniforms);
  assert.match(shader.fragmentShader, /float fresnel = pow/);
  mat.dispose();
});
