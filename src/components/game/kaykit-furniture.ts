import { useEffect, useState } from "react";
import { Group, Mesh, MeshStandardMaterial } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

function furniturePathFor(definitionId: string): string | null {
  const id = definitionId.toLowerCase();
  if (id.includes("bed") || id.includes("cot")) return "/art/kaykit/furniture/bed_single_A.gltf";
  if (id.includes("armchair") || id.includes("throne")) return "/art/kaykit/furniture/armchair.gltf";
  if (id.includes("stool")) return "/art/kaykit/furniture/chair_stool_wood.gltf";
  if (id.includes("chair") || id.includes("seat")) return "/art/kaykit/furniture/chair_A_wood.gltf";
  if (id.includes("cabinet") || id.includes("cupboard") || id.includes("wardrobe") || id.includes("shelf")) {
    return "/art/kaykit/furniture/cabinet_medium.gltf";
  }
  if (id.includes("lamp") || id.includes("lantern") || id.includes("candelabra")) {
    return "/art/kaykit/furniture/lamp_standing.gltf";
  }
  if (id.includes("book") || id.includes("lectern") || id.includes("study")) {
    return "/art/kaykit/furniture/book_set.gltf";
  }
  if (id.includes("table") || id.includes("desk")) return "/art/kaykit/props/table_medium.gltf.glb";
  if (id.includes("barrel")) return "/art/kaykit/props/barrel_large.gltf.glb";
  if (id.includes("crate") || id.includes("box")) return "/art/kaykit/props/box_stacked.gltf.glb";
  if (id.includes("keg")) return "/art/kaykit/props/keg.gltf.glb";
  return null;
}

const cache = new Map<string, Group>();
const pending = new Map<string, Promise<Group>>();

function loadFurniture(url: string): Promise<Group> {
  const hit = cache.get(url);
  if (hit) return Promise.resolve(hit);
  let req = pending.get(url);
  if (!req) {
    req = new GLTFLoader().loadAsync(url).then(({ scene }) => {
      scene.traverse((obj) => {
        if (obj instanceof Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          if (obj.material instanceof MeshStandardMaterial) {
            obj.material.roughness = Math.max(obj.material.roughness, 0.84);
          }
        }
      });
      cache.set(url, scene);
      return scene;
    });
    pending.set(url, req);
  }
  return req;
}

export function useKayKitFurnitureScene(definitionId: string, enabled: boolean): Group | null {
  const url = enabled ? furniturePathFor(definitionId) : null;
  const [scene, setScene] = useState<Group | null>(() => (url && cache.has(url) ? cache.get(url)!.clone(true) : null));

  useEffect(() => {
    if (!url) {
      setScene(null);
      return;
    }
    let active = true;
    void loadFurniture(url)
      .then((base) => {
        if (active) setScene(base.clone(true));
      })
      .catch(() => {
        if (active) setScene(null);
      });
    return () => {
      active = false;
    };
  }, [url]);

  return scene;
}
