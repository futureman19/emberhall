import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, Mesh, MeshStandardMaterial } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Person } from "../../game/types.ts";

let cachedScene: Group | null = null;
let pending: Promise<Group> | null = null;

function useTinyGladeHero() {
  const [model, setModel] = useState<Group | null>(cachedScene);
  useEffect(() => {
    if (cachedScene) {
      setModel(cachedScene);
      return;
    }
    let active = true;
    pending ??= new GLTFLoader().loadAsync("/art/character-reimagined/tiny-glade-hero.glb").then(({ scene }) => {
      scene.traverse((obj) => {
        if (obj instanceof Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.material = new MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.92,
            metalness: 0.0,
          });
        }
      });
      cachedScene = scene;
      return scene;
    });
    void pending.then((s) => {
      if (active) setModel(s);
    });
    return () => {
      active = false;
    };
  }, []);
  return model;
}

export function TinyGladeHero({ p, ghost }: { p: Person; ghost: boolean }) {
  const groupRef = useRef<Group>(null);
  const model = useTinyGladeHero();

  useFrame(({ clock }) => {
    const g = groupRef.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    const moving = p.path.length > 0;
    if (moving) {
      g.position.y = Math.abs(Math.sin(t * 9.0)) * 0.06;
      g.rotation.z = Math.sin(t * 9.0) * 0.045;
      g.rotation.x = 0.05;
    } else {
      g.position.y = Math.sin(t * 2.2) * 0.012;
      g.rotation.z = 0;
      g.rotation.x = 0;
    }
  });

  if (!model) return null;
  return (
    <group ref={groupRef} name="tiny-glade-hero-mesh">
      <primitive object={model} scale={ghost ? 1.02 : 1} />
    </group>
  );
}
