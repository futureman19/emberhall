import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  settlementHoldLoomTransform,
  settlementHoldPreviewFromSearch,
  type SettlementHoldAsset,
} from "./settlement-hold-art.ts";
import type { Rotation } from "../../game/placeables/schema.ts";

const root = new URL("../../../", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("public/art/settlement-hold-v1/manifest.json", root), "utf8"));
const ids: SettlementHoldAsset[] = ["wall_lantern", "rust_banner", "loom_workstation"];

async function load(id: SettlementHoldAsset) {
  const bytes = readFileSync(new URL(`public/art/settlement-hold-v1/${id}.glb`, root));
  const gltf = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    "",
  );
  return { bytes, scene: gltf.scene };
}

test("Settlement & Hold art is an exact opt-in and never persists itself", () => {
  assert.equal(settlementHoldPreviewFromSearch(""), false);
  assert.equal(settlementHoldPreviewFromSearch("?qa=1"), false);
  assert.equal(settlementHoldPreviewFromSearch("?settlement-hold=0"), false);
  assert.equal(settlementHoldPreviewFromSearch("?settlement-hold=v2"), false);
  assert.equal(settlementHoldPreviewFromSearch("?settlement-hold=v1"), true);
  assert.equal(settlementHoldPreviewFromSearch("?qa=1&settlement-hold=v1"), true);
});

test("the three integrated GLBs match their audited hashes, geometry and anchors", async () => {
  for (const id of ids) {
    const { bytes, scene } = await load(id);
    assert.equal(bytes.toString("ascii", 0, 4), "glTF", id);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), manifest.assets[id].sha256, id);
    const bounds = new THREE.Box3().setFromObject(scene);
    let triangles = 0;
    let meshes = 0;
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      meshes += 1;
      triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
      const positions = object.geometry.attributes.position.array;
      assert.ok(positions.every(Number.isFinite), `${id} finite vertices`);
      const material = object.material as THREE.MeshStandardMaterial;
      assert.match(material.name, /^EH_/, `${id} palette material`);
    });
    assert.equal(triangles, manifest.assets[id].triangles, id);
    assert.equal(meshes, manifest.assets[id].meshes, id);
    assert.deepEqual(bounds.min.toArray(), manifest.assets[id].bounds.min, id);
    assert.deepEqual(bounds.max.toArray(), manifest.assets[id].bounds.max, id);
    assert.ok(triangles < 5000, `${id} pilot triangle budget`);
  }
  const lantern = new THREE.Box3().setFromObject((await load("wall_lantern")).scene);
  assert.ok(lantern.min.z < -0.7 && lantern.max.z <= 0.05, "lantern bracket leaves the -Z wall");
  const banner = new THREE.Box3().setFromObject((await load("rust_banner")).scene);
  assert.ok(banner.min.y < -1.8 && banner.max.y < 0.15, "banner hangs down from its top rail");
});

test("the authored loom stays inside the existing Hold footprint at every rotation", async () => {
  const { scene } = await load("loom_workstation");
  for (const rotation of [0, 1, 2, 3] as Rotation[]) {
    const pose = settlementHoldLoomTransform(265, 298, rotation);
    const placement = new THREE.Group();
    placement.position.set(pose.x, 3, pose.z);
    placement.rotation.y = pose.rotationY;
    const model = scene.clone(true);
    model.position.set(...pose.offset);
    model.scale.set(...pose.scale);
    placement.add(model);
    placement.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(placement);
    const footprint = pose.footprint;
    const epsilon = 0.0001;
    assert.ok(bounds.min.x >= footprint.x0 - epsilon, `rotation ${rotation} min X`);
    assert.ok(bounds.max.x <= footprint.x1 + epsilon, `rotation ${rotation} max X`);
    assert.ok(bounds.min.z >= footprint.z0 - epsilon, `rotation ${rotation} min Z`);
    assert.ok(bounds.max.z <= footprint.z1 + epsilon, `rotation ${rotation} max Z`);
    assert.ok(Math.abs(bounds.min.y - 3) < epsilon, `rotation ${rotation} ground contact`);
    assert.ok(bounds.max.y <= 4.44, `rotation ${rotation} composed height`);
  }
});

test("the editable Blender source and deterministic generator ship with the preview", () => {
  const source = readFileSync(new URL("art/blender/settlement-hold-v1/settlement_hold.blend", root));
  assert.equal(source.toString("ascii", 0, 7), "BLENDER");
  assert.ok(source.length > 100_000);
  const generator = readFileSync(new URL("art/blender/settlement-hold-v1/build_settlement_hold.py", root), "utf8");
  assert.match(generator, /def build_lantern/);
  assert.match(generator, /def build_banner/);
  assert.match(generator, /def build_loom/);
});
