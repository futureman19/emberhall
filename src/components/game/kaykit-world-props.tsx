import { useEffect, useState } from "react";
import { Group, Mesh, MeshStandardMaterial } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { COURT } from "../../game/atlas.ts";
import { groundY } from "../../game/height.ts";
import { getWorld } from "../../game/live.ts";

type PropSpec = {
  id: string;
  file: string;
  dx: number;
  dz: number;
  rotY: number;
  scale: number;
};

const COURT_PROPS: PropSpec[] = [
  // Courtyard dungeon/guild props
  { id: "barrel-w1", file: "props/barrel_large.gltf.glb", dx: -3.6, dz: 1.4, rotY: 0.4, scale: 0.72 },
  { id: "barrel-w2", file: "props/barrel_large.gltf.glb", dx: -4.4, dz: 2.1, rotY: 1.2, scale: 0.68 },
  { id: "crates-w", file: "props/box_stacked.gltf.glb", dx: -4.2, dz: 0.3, rotY: 0.25, scale: 0.68 },
  { id: "keg-e1", file: "props/keg.gltf.glb", dx: 3.9, dz: 1.2, rotY: -0.6, scale: 0.72 },
  { id: "table-e", file: "props/table_medium.gltf.glb", dx: 4.5, dz: 2.8, rotY: 0.15, scale: 0.75 },
  { id: "crates-s", file: "props/box_stacked.gltf.glb", dx: 3.4, dz: 4.2, rotY: 1.4, scale: 0.65 },
  { id: "banner-l", file: "props/banner_patternA_red.gltf.glb", dx: -2.6, dz: -1.8, rotY: 0.0, scale: 0.85 },
  { id: "banner-r", file: "props/banner_patternA_red.gltf.glb", dx: 2.6, dz: -1.8, rotY: 0.0, scale: 0.85 },
  // KayKit Medieval Hexagon village landmarks & trees
  { id: "well-court", file: "medieval/building_well_red.gltf", dx: -2.2, dz: 6.4, rotY: 0.3, scale: 1.65 },
  { id: "market-e", file: "medieval/building_market_red.gltf", dx: 9.5, dz: 5.5, rotY: -0.5, scale: 2.2 },
  { id: "cottage-w", file: "medieval/building_home_A_red.gltf", dx: -12.5, dz: 7.5, rotY: 0.65, scale: 2.4 },
  { id: "tower-nw", file: "medieval/building_tower_A_red.gltf", dx: -13.0, dz: -8.5, rotY: 0.3, scale: 2.6 },
  { id: "windmill-ne", file: "medieval/building_windmill_red.gltf", dx: 14.5, dz: -9.0, rotY: -0.7, scale: 2.7 },
  { id: "trees-nw", file: "medieval/trees_A_large.gltf", dx: -9.0, dz: -5.5, rotY: 0.2, scale: 2.1 },
  { id: "trees-ne", file: "medieval/trees_A_medium.gltf", dx: 10.5, dz: -4.5, rotY: 1.1, scale: 2.1 },
  { id: "tree-sw1", file: "medieval/tree_single_A.gltf", dx: -8.2, dz: 4.8, rotY: 0.8, scale: 2.0 },
  { id: "tree-se1", file: "medieval/tree_single_B.gltf", dx: 8.6, dz: 9.2, rotY: -0.4, scale: 2.0 },
  { id: "trees-s", file: "medieval/trees_A_medium.gltf", dx: -5.5, dz: 12.0, rotY: 2.1, scale: 2.0 },
];

const propCache = new Map<string, Group>();
const propPending = new Map<string, Promise<Group>>();

function loadProp(file: string): Promise<Group> {
  const hit = propCache.get(file);
  if (hit) return Promise.resolve(hit);
  let req = propPending.get(file);
  if (!req) {
    req = new GLTFLoader().loadAsync(`/art/kaykit/${file}`).then(({ scene }) => {
      scene.traverse((obj) => {
        if (obj instanceof Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          if (obj.material instanceof MeshStandardMaterial) {
            obj.material.roughness = Math.max(obj.material.roughness, 0.85);
          }
        }
      });
      propCache.set(file, scene);
      return scene;
    });
    propPending.set(file, req);
  }
  return req;
}

export function KayKitWorldProps() {
  const [items, setItems] = useState<{ spec: PropSpec; scene: Group; y: number }[]>([]);

  useEffect(() => {
    let active = true;
    const w = getWorld();
    Promise.all(
      COURT_PROPS.map(async (spec) => {
        const base = await loadProp(spec.file);
        const x = COURT.tx + spec.dx;
        const z = COURT.ty + spec.dz;
        return { spec, scene: base.clone(true), y: groundY(w, x, z) };
      }),
    )
      .then((loaded) => {
        if (active) setItems(loaded);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (items.length === 0) return null;
  return (
    <group name="kaykit-courtyard-props">
      {items.map(({ spec, scene, y }) => (
        <primitive
          key={spec.id}
          object={scene}
          position={[COURT.tx + spec.dx, y, COURT.ty + spec.dz]}
          rotation={[0, spec.rotY, 0]}
          scale={spec.scale}
        />
      ))}
    </group>
  );
}
