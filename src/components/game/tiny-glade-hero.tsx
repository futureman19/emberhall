import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { AnimationAction, AnimationClip, AnimationMixer, Box3, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3 } from "three";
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

function paintTinyGladeColors(root: Group) {
  const box = new Box3().setFromObject(root);
  const minY = box.min.y;
  const h = Math.max(0.001, box.max.y - minY);
  const w = Math.max(0.001, box.max.x - box.min.x);
  const cx = (box.min.x + box.max.x) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;

  const cBoot = new Color("#5a3822");
  const cTrouser = new Color("#4f463c");
  const cBelt = new Color("#5e3921");
  const cBrass = new Color("#e2b458");
  const cTunic = new Color("#5d7546");
  const cCape = new Color("#b54f3a");
  const cLinen = new Color("#ede2cb");
  const cSkin = new Color("#ecc29c");
  const cHair = new Color("#4c3220");

  root.traverse((obj) => {
    if (!(obj instanceof Mesh) || !obj.geometry?.attributes?.position) return;
    const pos = obj.geometry.attributes.position;
    if (obj.geometry.attributes.color) return;
    const cols = new Float32Array(pos.count * 3);
    const tmp = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      tmp.fromBufferAttribute(pos, i);
      obj.localToWorld(tmp);
      const ny = (tmp.y - minY) / h;
      const nx = (tmp.x - cx) / (w * 0.5); // -1..1 (arms out in T-pose)
      const nz = (tmp.z - cz) / h;         // Mixamo front is +Z, back is -Z
      let col = cTunic;
      if (ny < 0.19) {
        col = cBoot;
      } else if (ny < 0.43) {
        col = cTrouser;
      } else if (ny < 0.48 && Math.abs(nx) < 0.34) {
        col = Math.abs(nx) < 0.08 && nz > 0.02 ? cBrass : cBelt;
      } else if (ny < 0.78) {
        if (Math.abs(nx) > 0.72) {
          col = cSkin; // hands
        } else if (ny > 0.72 && Math.abs(nx) < 0.14 && nz > 0.01) {
          col = cLinen; // cream linen collar
        } else if ((ny > 0.68 && Math.abs(nx) < 0.42) || (nz < -0.025 && ny > 0.44 && Math.abs(nx) < 0.38)) {
          col = cCape; // terracotta shoulder mantle + back cape
        } else {
          col = cTunic; // sage-green tunic & sleeves
        }
      } else {
        // Head (ny >= 0.78): hair on crown & back, skin on face
        if (ny > 0.90 || nz < -0.01 || (ny > 0.85 && Math.abs(nx) > 0.11)) {
          col = cHair;
        } else {
          col = cSkin;
        }
      }
      cols[i * 3] = col.r;
      cols[i * 3 + 1] = col.g;
      cols[i * 3 + 2] = col.b;
    }
    obj.geometry.setAttribute("color", new Float32BufferAttribute(cols, 3));
  });
}

async function loadRiggedHero(): Promise<LoadedVariant> {
  const fbx = new FBXLoader();
  const [walkFbx, idleFbx, attackFbx, gatherFbx] = await Promise.all([
    fbx.loadAsync("/art/character-reimagined/mixamo/walk.fbx"),
    fbx.loadAsync("/art/character-reimagined/mixamo/idle.fbx").catch(() => null),
    fbx.loadAsync("/art/character-reimagined/mixamo/attack.fbx").catch(() => null),
    fbx.loadAsync("/art/character-reimagined/mixamo/gather.fbx").catch(() => null),
  ]);
  walkFbx.updateMatrixWorld(true);
  paintTinyGladeColors(walkFbx);
  applyPainterlyMaterial(walkFbx);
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
