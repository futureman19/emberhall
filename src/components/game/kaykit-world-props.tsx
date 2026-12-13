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
  { id: "barrel-w1", file: "barrel_large.gltf.glb", dx: -3.6, dz: 1.4, rotY: 0.4, scale: 0.72 },
  { id: "barrel-w2", file: "barrel_large.gltf.glb", dx: -4.4, dz: 2.1, rotY: 1.2, scale: 0.68 },
  { id: "crates-w", file: "box_stacked.gltf.glb", dx: -4.2, dz: 0.3, rotY: 0.25, scale: 0.68 },
  { id: "keg-e1", file: "keg.gltf.glb", dx: 3.9, dz: 1.2, rotY: -0.6, scale: 0.72 },
  { id: "table-e", file: "table_medium.gltf.glb", dx: 4.5, dz: 2.8, rotY: 0.15, scale: 0.75 },
  { id: "crates-s", file: "box_stacked.gltf.glb", dx: 3.4, dz: 4.2, rotY: 1.4, scale: 0.65 },
  { id: "banner-l", file: "banner_patternA_red.gltf.glb", dx: -2.6, dz: -1.8, rotY: 0.0, scale: 0.85 },
  { id: "banner-r", file: "banner_patternA_red.gltf.glb", dx: 2.6, dz: -1.8, rotY: 0.0, scale: 0.85 },
];

const propCache = new Map<string, Group>();
const propPending = new Map<string, Promise<Group>>();

function loadProp(file: string): Promise<Group> {
  const hit = propCache.get(file);
  if (hit) return Promise.resolve(hit);
  let req = propPending.get(file);
  if (!req) {
    req = new GLTFLoader().loadAsync(`/art/kaykit/props/${file}`).then(({ scene }) => {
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
