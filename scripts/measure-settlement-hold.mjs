import { createHash } from "node:crypto";
import fs from "node:fs";
import { Box3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const root = new URL("../", import.meta.url);
const output = new URL("public/art/settlement-hold-v1/manifest.json", root);
const assets = {};

for (const id of ["wall_lantern", "rust_banner", "loom_workstation"]) {
  const path = new URL(`public/art/settlement-hold-v1/${id}.glb`, root);
  const bytes = fs.readFileSync(path);
  const gltf = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    "",
  );
  const bounds = new Box3().setFromObject(gltf.scene);
  let meshes = 0;
  let triangles = 0;
  gltf.scene.traverse((object) => {
    if (!object.isMesh) return;
    meshes += 1;
    triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
  });
  assets[id] = {
    url: `/art/settlement-hold-v1/${id}.glb`,
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    meshes,
    triangles,
    bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
  };
}

const manifest = {
  schemaVersion: 1,
  pack: "Emberhall Settlement & Hold v1",
  status: "Opt-in visual preview; not release acceptance",
  previewQuery: "?settlement-hold=v1",
  generator: "art/blender/settlement-hold-v1/build_settlement_hold.py",
  source: "art/blender/settlement-hold-v1/settlement_hold.blend",
  coordinates: "Y-up glTF; source fronts face -Z; pivots baked at authored anchors",
  assets,
};
fs.writeFileSync(output, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify(manifest, null, 2));
