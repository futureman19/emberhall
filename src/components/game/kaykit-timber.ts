// Loads KayKit's structured medieval tree GLTFs (tree_single_A conifer,
// tree_single_B broadleaf) normalized to Emberhall's harvestable-crown anchor
// (base at y = -2.95 so crown instances sit flush on groundY).

import { useEffect, useState } from "react";
import { Box3, BufferGeometry, Mesh, MeshStandardMaterial, type Texture, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { TimberId } from "./timber-renderer-policy.ts";

export type KayKitTimberPack = {
  conifer: BufferGeometry;
  broadleaf: BufferGeometry;
  map: Texture | null;
};

const CONIFER_IDS = new Set<TimberId>(["pine", "redwood", "yew", "ghostwood"]);

export function kayKitGeoForSpecies(pack: KayKitTimberPack, id: TimberId): BufferGeometry {
  return CONIFER_IDS.has(id) ? pack.conifer : pack.broadleaf;
}

let cachedPack: KayKitTimberPack | null = null;
let pendingPack: Promise<KayKitTimberPack> | null = null;

async function loadTreeGeo(file: string, targetHeight: number): Promise<{ geo: BufferGeometry; map: Texture | null }> {
  const { scene } = await new GLTFLoader().loadAsync(`/art/kaykit/medieval/${file}`);
  scene.updateMatrixWorld(true);
  let foundMesh: Mesh | null = null;
  scene.traverse((obj) => {
    if (!foundMesh && obj instanceof Mesh) foundMesh = obj;
  });
  if (!foundMesh) throw new Error(`No mesh in ${file}`);
  const mesh = foundMesh as Mesh;
  const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  const box = new Box3().setFromBufferAttribute(geo.getAttribute("position") as never);
  const size = box.getSize(new Vector3());
  const scale = targetHeight / Math.max(0.1, size.y);
  geo.scale(scale, scale, scale);
  const box2 = new Box3().setFromBufferAttribute(geo.getAttribute("position") as never);
  // Shift base to -2.95 to match terrain.tsx harvestable-crown anchor
  geo.translate(0, -box2.min.y - 2.95, 0);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  let map: Texture | null = null;
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (mat instanceof MeshStandardMaterial && mat.map) {
    map = mat.map;
  }
  return { geo, map };
}

function loadKayKitTimberPack(): Promise<KayKitTimberPack> {
  if (cachedPack) return Promise.resolve(cachedPack);
  if (!pendingPack) {
    pendingPack = Promise.all([
      loadTreeGeo("tree_single_A.gltf", 4.35),
      loadTreeGeo("tree_single_B.gltf", 4.15),
    ]).then(([a, b]) => {
      cachedPack = {
        conifer: a.geo,
        broadleaf: b.geo,
        map: a.map ?? b.map,
      };
      return cachedPack;
    });
  }
  return pendingPack;
}

export function useKayKitTimberPack(): KayKitTimberPack | null {
  const [pack, setPack] = useState<KayKitTimberPack | null>(() => cachedPack);
  useEffect(() => {
    if (cachedPack) {
      setPack(cachedPack);
      return;
    }
    let active = true;
    void loadKayKitTimberPack()
      .then((p) => {
        if (active) setPack(p);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return pack;
}
