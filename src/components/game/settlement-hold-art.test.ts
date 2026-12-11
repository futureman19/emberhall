import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  SETTLEMENT_HOLD_BANK_MOUNTS,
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

async function loadBank() {
  const bytes = readFileSync(new URL("public/art/lanternwood/bank.glb", root));
  const gltf = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    "",
  );
  return gltf.scene;
}

function mounted(scene: THREE.Group, mount: { position: [number, number, number]; rotationY: number; scale: number }) {
  const model = scene.clone(true);
  model.position.set(...mount.position);
  model.rotation.y = mount.rotationY;
  model.scale.setScalar(mount.scale);
  model.updateMatrixWorld(true);
  return model;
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

test("polished bank attachments clear the solid wall, roof and each other", async () => {
  const [{ scene: lanternScene }, { scene: bannerScene }, bank] = await Promise.all([
    load("wall_lantern"),
    load("rust_banner"),
    loadBank(),
  ]);
  const materials = (scene: THREE.Group) => {
    const found = new Map<string, THREE.MeshStandardMaterial>();
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const material = Array.isArray(object.material) ? object.material[0] : object.material;
      if (material) found.set(material.name, material as THREE.MeshStandardMaterial);
    });
    return found;
  };
  const cloth = materials(bannerScene).get("EH_banner_rust");
  assert.ok(cloth, "lighter rust cloth survives GLB export");
  const luminance = (color: THREE.Color) => color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722;
  assert.ok(luminance(cloth.color) > luminance(new THREE.Color("#a85a42")) * 1.35);
  const glass = materials(lanternScene).get("EH_lantern_glass");
  assert.ok(glass, "dedicated warm lantern glass survives GLB export");
  assert.ok(glass.emissiveIntensity >= 0.5 && glass.emissiveIntensity <= 1.0, "warm glass stays amber without clipping to white");
  assert.ok(glass.emissive.r > glass.emissive.b * 1.5);

  const lantern = mounted(lanternScene, SETTLEMENT_HOLD_BANK_MOUNTS.lantern);
  const banner = mounted(bannerScene, SETTLEMENT_HOLD_BANK_MOUNTS.banner);
  bank.updateMatrixWorld(true);
  for (const [name, model, mount] of [
    ["lantern", lantern, SETTLEMENT_HOLD_BANK_MOUNTS.lantern],
    ["banner", banner, SETTLEMENT_HOLD_BANK_MOUNTS.banner],
  ] as const) {
    const bounds = new THREE.Box3().setFromObject(model);
    assert.ok(bounds.min.z >= 1.49 - 0.0001, `${name} does not penetrate the front plaster face`);
    assert.ok(bounds.max.x < -0.56, `${name} leaves the bank doorway clear`);
    assert.ok(bounds.min.y > 0.41, `${name} clears the stone footing`);
    assert.ok(bounds.max.y < 2.28, `${name} stays below the roof base`);
    // Corner-mounted props project beyond the roof; measure above their wall support instead.
    const roofOrigin = new THREE.Vector3(THREE.MathUtils.clamp(mount.position[0], -1.49, 1.49), 6, 1.495);
    const roofHits = new THREE.Raycaster(roofOrigin, new THREE.Vector3(0, -1, 0)).intersectObject(bank, true);
    assert.ok(
      roofHits.some((hit) => hit.point.y > bounds.max.y + 0.35),
      `${name} has measured clearance below the real bank roof`,
    );
  }
  const lanternBounds = new THREE.Box3().setFromObject(lantern);
  const bannerBounds = new THREE.Box3().setFromObject(banner);
  assert.ok(lanternBounds.max.x < bannerBounds.min.x, "corner lantern and adjacent banner have distinct front-left mounting bays");
  assert.ok(Math.abs(lanternBounds.min.z - 1.49) < 0.0002, "lantern wall plate meets the real front structural post");
  const clothBounds = new THREE.Box3();
  const standoffBounds = new THREE.Box3();
  banner.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const material = Array.isArray(object.material) ? object.material[0] : object.material;
    if (material?.name !== "EH_steel") clothBounds.expandByObject(object);
    else standoffBounds.expandByObject(object);
  });
  assert.ok(!clothBounds.isEmpty() && clothBounds.min.z > 1.67, "banner cloth and rail clear the real window sill's front face");
  assert.ok(!standoffBounds.isEmpty() && Math.abs(standoffBounds.min.z - 1.49) < 0.001, "scaled banner standoffs meet the front wall");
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
