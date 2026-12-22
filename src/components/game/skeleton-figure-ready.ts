import { useEffect, useState } from "react";
import { AnimationClip, Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { SKELETON_FIGURE_URL, skeletonClipNames, type SkeletonClipState } from "./skeleton-figure-art.ts";

export type LoadedSkeletonFigure = { scene: Group; clips: Partial<Record<SkeletonClipState, AnimationClip>> };

let cached: LoadedSkeletonFigure | null = null;
let pending: Promise<LoadedSkeletonFigure> | null = null;

/** One request per session. A failed load is remembered too, so the adventurer body stays
 *  and a missing asset never turns into a request storm. */
function loadSkeletonFigure(): Promise<LoadedSkeletonFigure> {
  if (!pending) {
    pending = new GLTFLoader()
      .loadAsync(SKELETON_FIGURE_URL)
      .then(({ scene, animations }) => {
        const names = skeletonClipNames(animations.map((clip) => clip.name));
        const clips: Partial<Record<SkeletonClipState, AnimationClip>> = {};
        for (const state of Object.keys(names) as SkeletonClipState[]) {
          const clip = animations.find((entry) => entry.name === names[state]);
          if (clip) clips[state] = clip;
        }
        cached = { scene, clips };
        return cached;
      })
      .catch((error: unknown) => {
        console.warn("Skeleton warrior unavailable; keeping the adventurer body", error);
        throw error;
      });
  }
  return pending;
}

/** The asset once it is in memory; null before that, or after a failed load. */
export function getSkeletonFigure(): LoadedSkeletonFigure | null {
  return cached;
}

/** True once the figure is in memory and wanted; starts loading when `enabled`. */
export function useSkeletonFigureReady(enabled: boolean): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    if (cached) {
      setReady(true);
      return;
    }
    let active = true;
    loadSkeletonFigure()
      .then(() => {
        if (active) setReady(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled]);
  return enabled && ready;
}
