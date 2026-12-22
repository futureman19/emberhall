import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AnimationAction, AnimationClip, AnimationMixer, Group, Mesh, MeshStandardMaterial } from "three";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { getWorld } from "@/game/live";
import type { Person } from "@/game/types";
import {
  SKELETON_FIGURE_SCALE,
  SKELETON_FIGURE_YAW,
  skeletonClipState,
  type SkeletonClipState,
} from "./skeleton-figure-art.ts";
import { getSkeletonFigure } from "./skeleton-figure-ready.ts";

/** The player's risen body. Visual only: the axe is baked into the mesh, so worn
 *  weapons keep their stats but are not drawn on this figure. Mount once the asset is loaded. */
export function SkeletonFigure({ p, ghost }: { p: Person; ghost: boolean }) {
  const mixerRef = useRef<AnimationMixer | null>(null);
  const actionsRef = useRef<Partial<Record<SkeletonClipState, AnimationAction>>>({});
  const activeRef = useRef<SkeletonClipState | null>(null);

  const instance = useMemo(() => {
    const loaded = getSkeletonFigure();
    if (!loaded) return null;
    const clone = SkeletonUtils.clone(loaded.scene) as Group;
    clone.name = "skeleton-warrior-figure";
    clone.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
      // Skinned bounds are the bind pose; the swing reaches past them.
      object.frustumCulled = false;
      if (object.material instanceof MeshStandardMaterial) object.material = object.material.clone();
    });
    return clone;
  }, []);

  useEffect(() => {
    const loaded = getSkeletonFigure();
    if (!instance || !loaded) return;
    const mixer = new AnimationMixer(instance);
    const actions: Partial<Record<SkeletonClipState, AnimationAction>> = {};
    for (const [state, clip] of Object.entries(loaded.clips) as [SkeletonClipState, AnimationClip | undefined][]) {
      if (clip) actions[state] = mixer.clipAction(clip);
    }
    const start: SkeletonClipState = actions.idle ? "idle" : actions.walk ? "walk" : "slash";
    actions[start]?.reset().play();
    mixerRef.current = mixer;
    actionsRef.current = actions;
    activeRef.current = start;
    return () => {
      mixer.stopAllAction();
      mixerRef.current = null;
      actionsRef.current = {};
      activeRef.current = null;
    };
  }, [instance]);

  // The same not-quite-there translucence the vale's ghosts wear.
  useEffect(() => {
    instance?.traverse((object) => {
      if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return;
      const material = object.material;
      material.transparent = ghost;
      material.opacity = ghost ? 0.42 : 1;
      material.depthWrite = !ghost;
      material.emissive.set(ghost ? "#b7c8d4" : "#000000");
      material.emissiveIntensity = ghost ? 0.35 : 1;
    });
  }, [instance, ghost]);

  useFrame((_, rawDt) => {
    const mixer = mixerRef.current;
    if (!mixer) return;
    const actions = actionsRef.current;
    const desired = skeletonClipState(p.path.length > 0, p.isPlayer ? getWorld().player.intent?.kind : undefined);
    const target: SkeletonClipState = actions[desired] ? desired : actions.idle ? "idle" : actions.walk ? "walk" : "slash";
    if (target !== activeRef.current && actions[target]) {
      const previous = activeRef.current ? actions[activeRef.current] : null;
      actions[target]!.reset().fadeIn(0.18).play();
      if (previous) previous.fadeOut(0.18);
      activeRef.current = target;
    }
    mixer.update(Math.min(rawDt, 0.1));
  });

  if (!instance) return null;
  return (
    <group name="skeleton-warrior" rotation={[0, SKELETON_FIGURE_YAW, 0]}>
      <primitive object={instance} scale={SKELETON_FIGURE_SCALE} dispose={null} />
    </group>
  );
}
