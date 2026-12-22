import { useEffect, useState } from "react";
import { Box3, Group, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { SPECS } from "@/game/placeables/legacy-buildings";
import { VOX } from "@/game/placeables/types";
import type { BuildingKind } from "@/game/types";
import { addCreaseLines, applyClayMaterial, createContactShadowMesh } from "./clay-surface";

const KIND_TO_KAYKIT: Partial<Record<BuildingKind, string>> = {
  hall: "building_castle_red.gltf",
  keep: "building_castle_red.gltf",
  bank: "building_barracks_red.gltf",
  forge: "building_blacksmith_red.gltf",
  tavern: "building_tavern_red.gltf",
  kitchen: "building_tavern_red.gltf",
  market: "building_market_red.gltf",
  shop: "building_market_red.gltf",
  apothecary: "building_market_red.gltf",
  yard: "building_lumbermill_red.gltf",
  dormitory: "building_barracks_red.gltf",
  farm: "building_windmill_red.gltf",
  tower: "building_tower_A_red.gltf",
  townhome: "building_home_A_red.gltf",
  townhouse: "building_home_A_red.gltf",
  cottage: "building_home_A_red.gltf",
  hut: "building_home_A_red.gltf",
  homestead: "building_home_A_red.gltf",
};

// eslint-disable-next-line react-refresh/only-export-components
export function hasKayKitBuilding(kind: BuildingKind): boolean {
  return Boolean(KIND_TO_KAYKIT[kind]);
}

const cache = new Map<string, { scene: Group; baseWidth: number; baseDepth: number; minY: number }>();
const pending = new Map<string, Promise<{ scene: Group; baseWidth: number; baseDepth: number; minY: number }>>();

function loadKayKitBuilding(file: string) {
  const hit = cache.get(file);
  if (hit) return Promise.resolve(hit);
  let req = pending.get(file);
  if (!req) {
    req = new GLTFLoader().loadAsync(`/art/kaykit/medieval/${file}`).then(({ scene }) => {
      scene.traverse((obj) => {
        if (obj instanceof Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          if (obj.material instanceof MeshStandardMaterial) {
            applyClayMaterial(obj.material, 0.93, 0.04);
          }
          addCreaseLines(obj, 24, 0.5);
        }
      });
      const box = new Box3().setFromObject(scene);
      const size = box.getSize(new Vector3());
      const shadow = createContactShadowMesh(Math.max(0.5, size.x) * 0.62, Math.max(0.5, size.z) * 0.62, 0.5);
      if (shadow) {
        shadow.position.y = box.min.y + 0.025;
        scene.add(shadow);
      }
      const entry = {
        scene,
        baseWidth: Math.max(0.5, size.x),
        baseDepth: Math.max(0.5, size.z),
        minY: box.min.y,
      };
      cache.set(file, entry);
      return entry;
    });
    pending.set(file, req);
  }
  return req;
}

export function KayKitBuilding({
  kind,
  x,
  y,
  z,
  inside,
}: {
  kind: BuildingKind;
  x: number;
  y: number;
  z: number;
  inside: boolean;
}) {
  const file = KIND_TO_KAYKIT[kind];
  const [loaded, setLoaded] = useState<{ scene: Group; scale: number; cx: number; cz: number; yOff: number } | null>(null);

  useEffect(() => {
    if (!file) return;
    let active = true;
    const spec = SPECS[kind];
    const targetW = Math.max(2.6, (spec.x1 - spec.x0 + 1) * VOX);
    const targetD = Math.max(2.6, (spec.z1 - spec.z0 + 1) * VOX);
    const cx = ((spec.x0 + spec.x1 + 1) * 0.5) * VOX;
    const cz = ((spec.z0 + spec.z1 + 1) * 0.5) * VOX;

    void loadKayKitBuilding(file)
      .then((entry) => {
        if (!active) return;
        const scale = Math.min(targetW / entry.baseWidth, targetD / entry.baseDepth) * 1.05;
        setLoaded({
          scene: entry.scene.clone(true),
          scale,
          cx,
          cz,
          yOff: -entry.minY * scale,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [file, kind]);

  if (inside || !loaded) return null;
  return (
    <primitive
      name={`kaykit-building-${kind}`}
      object={loaded.scene}
      position={[x + loaded.cx, y + loaded.yOff, z + loaded.cz]}
      scale={loaded.scale}
      dispose={null}
    />
  );
}
