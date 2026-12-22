import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AnimationAction, AnimationClip, AnimationMixer, Group, Mesh, MeshStandardMaterial } from "three";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { getWorld } from "@/game/live";
import type { Person } from "@/game/types";
import { CUSTOM_FIGURES, figureClipState, type CustomFigureId, type FigureClipState } from "./player-figure-art.ts";
import { getCustomFigure } from "./player-figure-ready.ts";

/** A Tripo-made body for the player. Visual only: whatever it holds is baked into the
 *  mesh, so worn weapons keep their stats but are not drawn on this figure. Mount once
 *  the asset is loaded. */
export function CustomFigure({ id, p, ghost }: { id: CustomFigureId; p: Person; ghost: boolean }) {
  const mixerRef = useRef<AnimationMixer | null>(null);
  const actionsRef = useRef<Partial<Record<FigureClipState, AnimationAction>>>({});
  const activeRef = useRef<FigureClipState | null>(null);

  // A plain cache read: it changes from null to the body once the load lands.
  const loaded = getCustomFigure(id);
  const instance = useMemo(() => {
    if (!loaded) return null;
    const clone = SkeletonUtils.clone(loaded.scene) as Group;
    clone.name = `body:${id}`;
    clone.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
      // Skinned bounds are the bind pose; the swing reaches past them.
      object.frustumCulled = false;
      if (object.material instanceof MeshStandardMaterial) object.material = object.material.clone();
    });
    return clone;
  }, [id, loaded]);

  useEffect(() => {
    if (!instance || !loaded) return;
    const mixer = new AnimationMixer(instance);
    const actions: Partial<Record<FigureClipState, AnimationAction>> = {};
    for (const [state, clip] of Object.entries(loaded.clips) as [FigureClipState, AnimationClip | undefined][]) {
      if (clip) actions[state] = mixer.clipAction(clip);
    }
    const start: FigureClipState = actions.idle ? "idle" : actions.walk ? "walk" : "slash";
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
  }, [instance, loaded]);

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
    const desired = figureClipState(p.path.length > 0, p.isPlayer ? getWorld().player.intent?.kind : undefined);
    const target: FigureClipState = actions[desired] ? desired : actions.idle ? "idle" : actions.walk ? "walk" : "slash";
    if (target !== activeRef.current && actions[target]) {
      const previous = activeRef.current ? actions[activeRef.current] : null;
      actions[target]!.reset().fadeIn(0.18).play();
      if (previous) previous.fadeOut(0.18);
      activeRef.current = target;
    }
    mixer.update(Math.min(rawDt, 0.1));
  });

  if (!instance || !loaded) return null;
  const art = CUSTOM_FIGURES[id];
  return (
    <group name={`player-figure:${id}`} rotation={[0, art.yaw, 0]}>
      <group scale={art.scale}>
        <primitive object={instance} position={[0, loaded.feetOffset, 0]} dispose={null} />
      </group>
    </group>
  );
}
