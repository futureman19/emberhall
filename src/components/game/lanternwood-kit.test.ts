import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { COURT } from "../../game/atlas.ts";
import { gardenTreeTransform, selectHallExterior, usesBlenderHall } from "./lanternwood-kit.ts";

const root = new URL("../../../", import.meta.url);
const source = (file: string) => readFileSync(new URL(file, root), "utf8");
const load = async (name: string) => {
  const bytes = readFileSync(new URL(`public/art/lanternwood/${name}.glb`, root));
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
};

test("editable Blender source accompanies bounded valid exported hall/tree meshes", async () => {
  const blend = readFileSync(new URL("art/blender/lanternwood-kit.blend", root));
  assert.equal(blend.toString("ascii", 0, 7), "BLENDER");
  for (const name of ["hall", "tree-0", "tree-1"]) {
    const { scene } = await load(name);
    const bounds = new THREE.Box3().setFromObject(scene);
    const size = bounds.getSize(new THREE.Vector3());
    assert.ok(size.x > 1 && size.x < 7);
    assert.ok(size.y > 3 && size.y < 6.7, `${name}: Y-up height ${size.y}`);
    assert.ok(size.z > 1 && size.z < 6);
    assert.ok(bounds.min.y > -.05 && bounds.min.y < .1, "grounded pivot");
    let meshes = 0, vertices = 0;
    scene.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      meshes++;
      const position = object.geometry.getAttribute("position");
      vertices += position.count;
      assert.ok(object.geometry.getAttribute("normal"));
      for (const v of position.array) assert.ok(Number.isFinite(v));
    });
    assert.ok(meshes <= 14, `material batching: ${meshes}`);
    assert.ok(vertices < 60000, `bounded vertex budget: ${vertices}`);
  }
});

test("hall export contains chestnut roofs, red cloth and emissive honey glass", async () => {
  const { scene } = await load("hall");
  const names: string[] = [];
  let glow = false;
  scene.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      names.push(material.name);
      if (material instanceof THREE.MeshStandardMaterial && material.emissiveIntensity > 0 && material.emissive.r > .1) glow = true;
    }
  });
  assert.ok(names.some(n => n.includes("chestnut")));
  assert.ok(names.some(n => n.includes("oxblood")));
  assert.ok(names.some(n => n.includes("lime plaster")));
  assert.ok(glow);
});

test("kit placement is deterministic and existing hall routing is worldwide", () => {
  assert.ok(usesBlenderHall("hall", COURT.tx, COURT.ty - 2));
  assert.equal(usesBlenderHall("bank", COURT.tx, COURT.ty), false);
  assert.equal(usesBlenderHall("hall", COURT.tx + 40, COURT.ty), true);
  for (let i = 0; i < 20; i++) {
    const value = gardenTreeTransform(i, i + 2);
    assert.deepEqual(value, gardenTreeTransform(i, i + 2));
    assert.ok(value.scale >= .68 && value.scale <= .84);
  }
});

test("hall exterior selection returns authored art only for an outside hall", () => {
  const authored = new THREE.Group();
  assert.equal(selectHallExterior("hall", false, authored), authored);
  assert.equal(selectHallExterior("hall", true, authored), null);
  assert.equal(selectHallExterior("hall", false, null), null);
  assert.equal(selectHallExterior("keep", false, authored), null);
  assert.equal(selectHallExterior("bank", false, authored), null);
});

test("authored hall exterior replaces KayKit only when loaded outside and preserves interior proxies", () => {
  const building = source("src/components/game/building-meshes.tsx");
  assert.match(building, /const hallExterior = selectHallExterior\(b\.kind, inside, authored\)/);
  assert.match(building, /\{!hallExterior && <KayKitBuilding kind=\{b\.kind\} x=\{b\.tx\} y=\{y0\} z=\{b\.ty\} inside=\{inside\} \/>\}/);
  assert.match(building, /\{hallExterior && <primitive name="blender-hall-exterior" object=\{authored\} position=\{\[b\.tx, y0, b\.ty\]\} dispose=\{null\} \/>\}/);
  assert.match(building, /name=\{`blender-interior-\$\{b\.kind\}`\}/);
  assert.match(building, /items=\{layers\.furnitureProxies\[k\]\} pickOnly/);
  assert.match(building, /items=\{layers\.solid\[k\]\}[\s\S]*?pickOnly=\{hasKayKitBuilding\(b\.kind\) && !inside\}/);
  assert.match(building, /items=\{layers\.cut\[k\]\}[\s\S]*?pickOnly=\{exterior\}/);
  assert.match(building, /onPointerDown=\{\(e\) => \{/);
});

test("original building pick layers and inside presentation remain; kit never raycasts or mutates world", () => {
  const building = source("src/components/game/building-meshes.tsx");
  const kit = source("src/components/game/lanternwood-kit.ts");
  const dressing = source("src/components/game/lanternwood-dressing.tsx");
  assert.match(building, /Boolean\(authored && !inside\)/);
  assert.equal((building.match(/pickOnly=\{exterior\}/g) ?? []).length, 2);
  assert.match(building, /colorWrite=\{!pickOnly\}/);
  assert.match(building, /depthWrite=\{!pickOnly && fade >= 1\}/);
  assert.match(building, /!inside &&\s*KINDS\.map/);
  assert.match(kit, /o\.raycast = noArtRaycast/);
  assert.doesNotMatch(kit, /getWorld|useGame|Math\.random/);
  assert.match(dressing, /kind !== "grass"/);
  assert.match(dressing, /slice\(0, 8\)/);
});

const hallRay = (scene: THREE.Object3D, origin: THREE.Vector3, direction: THREE.Vector3, far = 10) => {
  const raycaster = new THREE.Raycaster(origin, direction.clone().normalize(), 0, far);
  return raycaster.intersectObject(scene, true);
};

const hitMaterials = (hit: THREE.Intersection) => {
  const material = (hit.object as THREE.Mesh).material;
  return (Array.isArray(material) ? material : [material]).map(entry => entry.name);
};

const assertHoneyHit = (hits: THREE.Intersection[], label: string) => {
  assert.ok(hits.length > 0, `${label}: expected honey glass, found no surface`);
  const material = (hits[0].object as THREE.Mesh).material;
  const materials = Array.isArray(material) ? material : [material];
  assert.ok(
    materials.some(entry => entry.name.includes("honey") && entry instanceof THREE.MeshStandardMaterial && entry.emissiveIntensity > 0),
    `${label}: first surface was ${hitMaterials(hits[0]).join(", ")} at ${hits[0].point.toArray().map(v => v.toFixed(3)).join("/")}`,
  );
};

const HALL_TREADS = [
  { z: 2.70, top: 0.06 },
  { z: 2.57, top: 0.12 },
  { z: 2.44, top: 0.18 },
  { z: 2.31, top: 0.24 },
  { z: 2.18, top: 0.30 },
] as const;

test("neon hall remains grounded below the old towers and inside every old export ceiling", async () => {
  const { scene } = await load("hall");
  scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(scene);
  const size = bounds.getSize(new THREE.Vector3());
  let triangles = 0;
  let vertices = 0;
  let materialMeshes = 0;
  scene.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    materialMeshes++;
    const position = object.geometry.getAttribute("position");
    vertices += position.count;
    triangles += (object.geometry.index?.count ?? position.count) / 3;
    for (const value of position.array) assert.ok(Number.isFinite(value), "finite exported positions");
  });
  assert.ok(bounds.min.y >= -.05 && bounds.min.y <= .10, `grounded pivot: ${bounds.min.y}`);
  assert.ok(size.x <= 5.90 && size.z <= 5.42, `old footprint envelope: ${size.toArray()}`);
  assert.ok(
    bounds.min.x >= -2.694999933242798 - 1e-4 && bounds.max.x <= 3.194999933242798 + 1e-4,
    `legacy parent X bounds: ${bounds.min.x}…${bounds.max.x}`,
  );
  assert.ok(
    bounds.min.z >= -2.629999876022339 - 1e-4 && bounds.max.z <= 2.7799999713897705 + 1e-4,
    `legacy parent Z bounds: ${bounds.min.z}…${bounds.max.z}`,
  );
  assert.ok(bounds.max.y < 5.50, `new silhouette must sit below old 5.545 tower height: ${bounds.max.y}`);
  assert.ok(triangles <= 23200, `triangle ceiling: ${triangles}`);
  assert.ok(vertices <= 29067, `vertex ceiling: ${vertices}`);
  assert.ok(materialMeshes <= 11, `material mesh ceiling: ${materialMeshes}`);
  const bytes = readFileSync(new URL("public/art/lanternwood/hall.glb", root)).byteLength;
  assert.ok(bytes <= 1077572, `byte ceiling: ${bytes}`);
});

test("neon hall central gable lancet is emissive honey glass before roof or plaster", async () => {
  const { scene } = await load("hall");
  scene.updateMatrixWorld(true);
  const hits = hallRay(scene, new THREE.Vector3(.25, 3.35, 4), new THREE.Vector3(0, 0, -1));
  assertHoneyHit(hits, "central gable lancet");
});

test("neon hall five broad stone treads climb at their declared heights toward the doorway", async () => {
  const { scene } = await load("hall");
  scene.updateMatrixWorld(true);
  const actual = HALL_TREADS.map(({ z }) => {
    const hits = hallRay(scene, new THREE.Vector3(.25, 1, z), new THREE.Vector3(0, -1, 0), 1.2);
    if (hits.length === 0) return { z, top: null, materials: [] };
    return { z, top: Number(hits[0].point.y.toFixed(3)), materials: hitMaterials(hits[0]) };
  });
  assert.deepEqual(actual, HALL_TREADS.map(({ z, top }) => ({ z, top, materials: ["weathered limestone"] })));
  for (let index = 1; index < actual.length; index++) {
    assert.ok((actual[index].top ?? -Infinity) > (actual[index - 1].top ?? -Infinity), "front-to-door rise must be monotonic");
  }
});

test("neon hall central doorway remains unobstructed at body height", async () => {
  const { scene } = await load("hall");
  scene.updateMatrixWorld(true);
  for (const x of [-.35, .25, .85]) {
    for (const y of [.65, 1.2, 1.75]) {
      const hits = hallRay(scene, new THREE.Vector3(x, y, 3.15), new THREE.Vector3(0, 0, -1), 1.55);
      assert.equal(hits.length, 0, `doorway ray x=${x} y=${y} hit ${hits[0]?.object.name}`);
    }
  }
});

test("neon hall repeated side windows face both approaches with honey glass first", async () => {
  const { scene } = await load("hall");
  scene.updateMatrixWorld(true);
  for (const z of [-1.2, .15, 1.5]) {
    assertHoneyHit(hallRay(scene, new THREE.Vector3(4.2, 1.48, z), new THREE.Vector3(-1, 0, 0)), `+X side window z=${z}`);
    assertHoneyHit(hallRay(scene, new THREE.Vector3(-4.2, 1.48, z), new THREE.Vector3(1, 0, 0)), `-X side window z=${z}`);
  }
});
