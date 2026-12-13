import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { AnimationAction, AnimationClip, AnimationMixer, Box3, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, SRGBColorSpace, Texture, TextureLoader, Vector3 } from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { getWorld } from "../../game/live.ts";
import type { Person } from "../../game/types.ts";

export type TinyGladeVariant = "hero" | "smith" | "healer" | "villager";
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

export function variantForPerson(p: Person): TinyGladeVariant {
  if (p.isPlayer) return "hero";
  if (p.role === "healer" || p.role === "alchemist") return "healer";
  if (p.role === "provisioner" || p.role === "banker") return "smith";
  return "villager";
}

function applyPainterlyMaterial(root: Group) {
  root.traverse((obj) => {
    if (obj instanceof Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
      const hasColor = Boolean(obj.geometry?.attributes?.color);
      obj.material = new MeshStandardMaterial({
        color: hasColor ? "#ffffff" : "#b8a894",
        vertexColors: hasColor,
        roughness: 0.92,
        metalness: 0.0,
      });
    }
  });
}

function applyProjectedAlbedoUVs(root: Group, albedo: Texture) {
  const box = new Box3().setFromObject(root);
  const minX = box.min.x;
  const minY = box.min.y;
  const w = Math.max(0.001, box.max.x - minX);
  const h = Math.max(0.001, box.max.y - minY);

  root.traverse((obj) => {
    if (!(obj instanceof Mesh) || !obj.geometry?.attributes?.position) return;
    const pos = obj.geometry.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    const tmp = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      tmp.fromBufferAttribute(pos, i);
      obj.localToWorld(tmp);
      const u = Math.min(0.995, Math.max(0.005, (tmp.x - minX) / w));
      const v = Math.min(0.995, Math.max(0.005, (tmp.y - minY) / h));
      uvs[i * 2] = u;
      uvs[i * 2 + 1] = v;
    }
    obj.geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
    obj.castShadow = true;
    obj.receiveShadow = true;
    obj.frustumCulled = false;
    obj.material = new MeshStandardMaterial({
      map: albedo,
      roughness: 0.88,
      metalness: 0.0,
    });
  });
}

async function loadRiggedHero(): Promise<LoadedVariant> {
  const fbx = new FBXLoader();
  const texLoader = new TextureLoader();
  const [walkFbx, idleFbx, attackFbx, gatherFbx, albedo] = await Promise.all([
    fbx.loadAsync("/art/character-reimagined/mixamo/walk.fbx"),
    fbx.loadAsync("/art/character-reimagined/mixamo/idle.fbx").catch(() => null),
    fbx.loadAsync("/art/character-reimagined/mixamo/attack.fbx").catch(() => null),
    fbx.loadAsync("/art/character-reimagined/mixamo/gather.fbx").catch(() => null),
    texLoader.loadAsync("/art/character-reimagined/mixamo/hero-albedo.png"),
  ]);
  albedo.colorSpace = SRGBColorSpace;
  walkFbx.updateMatrixWorld(true);
  applyProjectedAlbedoUVs(walkFbx, albedo);
  const box = new Box3().setFromObject(walkFbx);
  const size = box.getSize(new Vector3());
  const scale = size.y > 0.001 ? 1.48 / size.y : 0.01;
  const clips: Partial<Record<AnimState, AnimationClip>> = {};
  if (walkFbx.animations[0]) clips.walk = walkFbx.animations[0];
  if (idleFbx?.animations[0]) clips.idle = idleFbx.animations[0];
  if (attackFbx?.animations[0]) clips.attack = attackFbx.animations[0];
  if (gatherFbx?.animations[0]) clips.gather = gatherFbx.animations[0];
  return { scene: walkFbx, clips, scale, yOffset: 0, yawOffset: Math.PI };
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
      req =
        variant === "hero"
          ? loadRiggedHero().then((entry) => {
              cache.set(variant, entry);
              return entry;
            })
          : new GLTFLoader()
              .loadAsync(`/art/character-reimagined/tiny-glade-${variant}.glb`)
              .then(({ scene, animations }) => {
                applyPainterlyMaterial(scene);
                const clips: Partial<Record<AnimState, AnimationClip>> = {};
                if (animations[0]) clips.idle = animations[0];
                const entry: LoadedVariant = { scene, clips, scale: 1, yOffset: 0, yawOffset: 0 };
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
  const actionsRef = useRef<Partial<Record<AnimState, AnimationAction>>>({});
  const activeStateRef = useRef<AnimState | null>(null);
  const variant = variantForPerson(p);
  const loaded = useTinyGladeVariant(variant);

  const instance = useMemo(() => (loaded ? (SkeletonUtils.clone(loaded.scene) as Group) : null), [loaded]);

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
