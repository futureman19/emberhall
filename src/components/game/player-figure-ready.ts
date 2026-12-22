import { useEffect, useState } from "react";
import { AnimationClip, Box3, Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { PLAYER_FIGURE_LABELS, CUSTOM_FIGURES, figureClipNames, type CustomFigureId, type FigureClipState } from "./player-figure-art.ts";

export type LoadedFigure = {
  scene: Group;
  clips: Partial<Record<FigureClipState, AnimationClip>>;
  /** Lift that puts the bind-pose feet on y = 0, in model units (Tripo centres some models). */
  feetOffset: number;
};

const cache = new Map<CustomFigureId, LoadedFigure>();
const pending = new Map<CustomFigureId, Promise<LoadedFigure>>();

/** One request per body per session. A failed load is remembered too, so the adventurer
 *  body stays and a missing asset never turns into a request storm. */
function loadFigure(id: CustomFigureId): Promise<LoadedFigure> {
  let job = pending.get(id);
  if (!job) {
    job = new GLTFLoader()
      .loadAsync(CUSTOM_FIGURES[id].url)
      .then(({ scene, animations }) => {
        const names = figureClipNames(animations.map((clip) => clip.name));
        const clips: Partial<Record<FigureClipState, AnimationClip>> = {};
        for (const state of Object.keys(names) as FigureClipState[]) {
          const clip = animations.find((entry) => entry.name === names[state]);
          if (clip) clips[state] = clip;
        }
        const loaded = { scene, clips, feetOffset: -new Box3().setFromObject(scene).min.y };
        cache.set(id, loaded);
        pending.delete(id);
        return loaded;
      })
      .catch((error: unknown) => {
        console.warn(`${PLAYER_FIGURE_LABELS[id]} unavailable; keeping the adventurer body`, error);
        throw error;
      });
    pending.set(id, job);
  }
  return job;
}

/** The body once it is in memory; null before that, or after a failed load. */
export function getCustomFigure(id: CustomFigureId): LoadedFigure | null {
  return cache.get(id) ?? null;
}

/** True once the wanted body is in memory; starts loading it when `id` is set.
 *  The state is the body that loaded, not a flag, so switching bodies waits again. */
export function useCustomFigureReady(id: CustomFigureId | null): boolean {
  const [loadedId, setLoadedId] = useState<CustomFigureId | null>(null);
  useEffect(() => {
    if (!id) return;
    if (cache.has(id)) {
      setLoadedId(id);
      return;
    }
    let active = true;
    loadFigure(id)
      .then(() => {
        if (active) setLoadedId(id);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);
  return id !== null && loadedId === id;
}
