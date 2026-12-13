import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { AnimationAction, AnimationClip, AnimationMixer, Group, Mesh, MeshStandardMaterial } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { getWorld } from "../../game/live.ts";
import type { Person } from "../../game/types.ts";

export type TinyGladeVariant = "hero" | "smith" | "healer" | "villager" | "barbarian";
type AnimState = "idle" | "walk" | "attack" | "gather";

type LoadedVariant = {
  scene: Group;
  clips: Partial<Record<AnimState, AnimationClip>>;
  scale: number;
  yOffset: number;
  yawOffset: number;
};

const cache = new Map<TinyGladeVariant, LoadedVariant>();
const pending = new Map<TinyGladeVariant, Promise<LoadedVariant>>();

const EXTRA_GEAR_RE = /(?:Sword|Shield|Crossbow|Knife|Throwable|Wand|Spellbook|Mug|Quiver|Arrow|Axe|Staff)/i;

export function variantForPerson(p: Person): TinyGladeVariant {
  if (p.isPlayer) return "hero";
  if (p.role === "healer" || p.role === "alchemist") return "healer";
  if (p.role === "provisioner" || p.role === "banker") return "smith";
  if (p.cls === "ranger") return "barbarian";
  return "villager";
}

function prepKayKitScene(root: Group) {
  root.traverse((obj) => {
    if (EXTRA_GEAR_RE.test(obj.name)) {
      obj.visible = false;
      return;
    }
    if (obj instanceof Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
      if (obj.material instanceof MeshStandardMaterial) {
        obj.material.roughness = Math.max(obj.material.roughness, 0.82);
        obj.material.metalness = Math.min(obj.material.metalness, 0.15);
      }
    }
  });
}

function pickClip(animations: AnimationClip[], names: string[]): AnimationClip | undefined {
  for (const n of names) {
    const found = animations.find((a) => a.name === n);
    if (found) return found;
  }
  return animations.find((a) => names.some((n) => a.name.toLowerCase().includes(n.toLowerCase())));
}

async function loadKayKitVariant(variant: TinyGladeVariant): Promise<LoadedVariant> {
  const { scene, animations } = await new GLTFLoader().loadAsync(`/art/kaykit/${variant}.glb`);
  prepKayKitScene(scene);
  const clips: Partial<Record<AnimState, AnimationClip>> = {
    idle: pickClip(animations, ["Idle", "2H_Melee_Idle"]),
    walk: pickClip(animations, ["Walking_A", "Walking_B", "Running_A"]),
    attack: pickClip(animations, ["1H_Melee_Attack_Chop", "1H_Melee_Attack_Slice_Diagonal"]),
    gather: pickClip(animations, ["PickUp", "Interact"]),
  };
  return { scene, clips, scale: 0.68, yOffset: 0, yawOffset: Math.PI };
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
      req = loadKayKitVariant(variant).then((entry) => {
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

export function TinyGladeHero({ p, ghost, mainHand }: { p: Person; ghost: boolean; mainHand?: string }) {
  const groupRef = useRef<Group>(null);
  const mixerRef = useRef<AnimationMixer | null>(null);
  const actionsRef = useRef<Partial<Record<AnimState, AnimationAction>>>({});
  const activeStateRef = useRef<AnimState | null>(null);
  const variant = variantForPerson(p);
  const loaded = useTinyGladeVariant(variant);

  const instance = useMemo(() => (loaded ? (SkeletonUtils.clone(loaded.scene) as Group) : null), [loaded]);

  useEffect(() => {
    if (!instance || !p.isPlayer) return;
    const isBow = mainHand === "bow";
    const isMelee = Boolean(mainHand) && !isBow;
    instance.traverse((obj) => {
      if (obj.name === "1H_Crossbow") obj.visible = isBow;
      else if (obj.name === "Knife") obj.visible = isMelee;
    });
  }, [instance, p.isPlayer, mainHand]);

  useEffect(() => {
    if (!instance || !loaded || Object.keys(loaded.clips).length === 0) {
      mixerRef.current = null;
      actionsRef.current = {};
      activeStateRef.current = null;
      return;
    }
    const mixer = new AnimationMixer(instance);
    const actions: Partial<Record<AnimState, AnimationAction>> = {};
    for (const [k, clip] of Object.entries(loaded.clips) as [AnimState, AnimationClip][]) {
      actions[k] = mixer.clipAction(clip);
    }
    const start: AnimState = actions.idle ? "idle" : "walk";
    actions[start]?.play();
    mixerRef.current = mixer;
    actionsRef.current = actions;
    activeStateRef.current = start;
    return () => {
      mixer.stopAllAction();
      mixerRef.current = null;
      actionsRef.current = {};
      activeStateRef.current = null;
    };
  }, [instance, loaded]);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const mixer = mixerRef.current;
    if (mixer) {
      const moving = p.path.length > 0;
      const intent = p.isPlayer ? getWorld().player.intent?.kind : undefined;
      let desired: AnimState = "idle";
      if (moving) desired = "walk";
      else if (intent === "chop" || intent === "mine" || intent === "dig" || intent === "hunt") desired = "attack";
      else if (intent === "harvest" || intent === "pick" || intent === "plant" || intent === "loot") desired = "gather";
      const actions = actionsRef.current;
      const target = actions[desired] ? desired : actions.idle ? "idle" : "walk";
      if (target !== activeStateRef.current && actions[target]) {
        const prev = activeStateRef.current ? actions[activeStateRef.current] : null;
        const next = actions[target]!;
        next.reset().fadeIn(0.18).play();
        if (prev) prev.fadeOut(0.18);
        activeStateRef.current = target;
      }
      mixer.update(dt);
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

  if (!instance || !loaded) return null;
  const s = loaded.scale * (ghost ? 1.02 : 1);
  return (
    <group ref={groupRef} name={`tiny-glade-${variant}-mesh`} position={[0, loaded.yOffset, 0]} rotation={[0, loaded.yawOffset, 0]}>
      <primitive object={instance} scale={s} />
    </group>
  );
}
