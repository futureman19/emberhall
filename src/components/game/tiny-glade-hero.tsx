import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { AnimationClip, AnimationMixer, Group, Mesh, MeshStandardMaterial } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Person } from "../../game/types.ts";

export type TinyGladeVariant = "hero" | "smith" | "healer" | "villager";

type LoadedVariant = { scene: Group; animations: AnimationClip[] };
const cache = new Map<TinyGladeVariant, LoadedVariant>();
const pending = new Map<TinyGladeVariant, Promise<LoadedVariant>>();

export function variantForPerson(p: Person): TinyGladeVariant {
  if (p.isPlayer) return "hero";
  if (p.role === "healer" || p.role === "alchemist") return "healer";
  if (p.role === "provisioner" || p.role === "banker") return "smith";
  return "villager";
}

function useTinyGladeVariant(variant: TinyGladeVariant): LoadedVariant | null {
  const [loaded, setLoaded] = useState<LoadedVariant | null>(() => cache.get(variant) ?? null);
  useEffect(() => {
    const hit = cache.get(variant);
    if (hit) {
      setLoaded(hit);
      return;
    }
    let active = true;
    let req = pending.get(variant);
    if (!req) {
      req = new GLTFLoader()
        .loadAsync(`/art/character-reimagined/tiny-glade-${variant}.glb`)
        .then(({ scene, animations }) => {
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
          const entry: LoadedVariant = { scene, animations };
          cache.set(variant, entry);
          return entry;
        });
      pending.set(variant, req);
    }
    void req.then((entry) => {
      if (active) setLoaded(entry);
    });
    return () => {
      active = false;
    };
  }, [variant]);
  return loaded;
}

export function TinyGladeHero({ p, ghost }: { p: Person; ghost: boolean }) {
  const groupRef = useRef<Group>(null);
  const mixerRef = useRef<AnimationMixer | null>(null);
  const variant = variantForPerson(p);
  const loaded = useTinyGladeVariant(variant);

  const instance = useMemo(() => (loaded ? loaded.scene.clone(true) : null), [loaded]);

  useEffect(() => {
    if (!instance || !loaded || loaded.animations.length === 0) {
      mixerRef.current = null;
      return;
    }
    const mixer = new AnimationMixer(instance);
    mixer.clipAction(loaded.animations[0]).play();
    mixerRef.current = mixer;
    return () => {
      mixer.stopAllAction();
      mixerRef.current = null;
    };
  }, [instance, loaded]);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    if (mixerRef.current) {
      mixerRef.current.update(dt);
      return;
    }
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

  if (!instance) return null;
  return (
    <group ref={groupRef} name={`tiny-glade-${variant}-mesh`}>
      <primitive object={instance} scale={ghost ? 1.02 : 1} />
    </group>
  );
}
