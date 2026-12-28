import { useEffect, useState } from "react";

export const GRAPHICS_STORAGE_KEY = "emberhall-graphics-v1";
export const HORIZON_TREE_REDUCTIONS = [0, 15, 30] as const;
export type HorizonTreeReduction = (typeof HORIZON_TREE_REDUCTIONS)[number];

/** The player's body. "adventurer" is the KayKit body the vale has always drawn;
 *  the others are figures loaded on request (settings → Graphics → Your body). */
export const PLAYER_FIGURE_IDS = ["adventurer", "skeleton", "hooded_skeleton", "dwarf", "adventuress", "warrior", "ranger", "mage"] as const;
export type PlayerFigureId = (typeof PLAYER_FIGURE_IDS)[number];

export function isPlayerFigureId(value: unknown): value is PlayerFigureId {
  return typeof value === "string" && (PLAYER_FIGURE_IDS as readonly string[]).includes(value);
}

export type GraphicsSettings = {
  shadows: boolean;
  horizonTreeReduction: HorizonTreeReduction;
  /** Calmer presentation: no storm flashes, suppressed transient action FX. */
  reducedEffects: boolean;
  /** Eye-height look. Click-to-walk stays. Default is the tactical orbit. */
  firstPerson: boolean;
  /** Which body the player wears. */
  figure: PlayerFigureId;
};

export const DEFAULT_GRAPHICS_SETTINGS: Readonly<GraphicsSettings> = Object.freeze({
  shadows: true,
  horizonTreeReduction: 0,
  reducedEffects: false,
  firstPerson: false,
  figure: "adventurer",
});

/** Phone browsers (coarse pointer, small screen) start on the light tier —
 *  no shadows, sparser horizon. An explicit saved choice always wins. */
export const PHONE_GRAPHICS_SETTINGS: Readonly<GraphicsSettings> = Object.freeze({
  shadows: false,
  horizonTreeReduction: 15,
  reducedEffects: false,
  firstPerson: false,
  figure: "adventurer",
});

let phoneTierOverride: boolean | null = null;
/** Test hook: pin the phone-browser answer (Node has no window). */
export function setPhoneTierOverride(value: boolean | null) {
  phoneTierOverride = value;
}

export function isPhoneBrowser(): boolean {
  if (phoneTierOverride !== null) return phoneTierOverride;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(pointer: coarse)").matches && window.innerWidth < 820;
}

type ReadStorage = Pick<Storage, "getItem">;
type WriteStorage = Pick<Storage, "setItem">;

type StoredGraphicsSettings = Omit<GraphicsSettings, "figure"> & {
  figure?: unknown;
  /** The first cut of the body choice (a boolean "skeleton warrior" switch); still read, never written. */
  skeletonFigure?: boolean;
};

function isGraphicsSettings(value: unknown): value is StoredGraphicsSettings {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  // Saves written before reducedEffects / firstPerson existed load with
  // the approved defaults (effects on, tactical orbit).
  return (
    keys.every(
      (key) =>
        key === "shadows" ||
        key === "horizonTreeReduction" ||
        key === "reducedEffects" ||
        key === "firstPerson" ||
        key === "figure" ||
        key === "skeletonFigure",
    ) &&
    typeof record.shadows === "boolean" &&
    HORIZON_TREE_REDUCTIONS.includes(record.horizonTreeReduction as HorizonTreeReduction) &&
    (record.reducedEffects === undefined || typeof record.reducedEffects === "boolean") &&
    (record.firstPerson === undefined || typeof record.firstPerson === "boolean") &&
    (record.figure === undefined || isPlayerFigureId(record.figure)) &&
    (record.skeletonFigure === undefined || typeof record.skeletonFigure === "boolean")
  );
}

export function loadGraphicsSettings(storage: ReadStorage): GraphicsSettings {
  try {
    const raw = storage.getItem(GRAPHICS_STORAGE_KEY);
    if (!raw) return { ...(isPhoneBrowser() ? PHONE_GRAPHICS_SETTINGS : DEFAULT_GRAPHICS_SETTINGS) };
    const parsed: unknown = JSON.parse(raw);
    if (!isGraphicsSettings(parsed)) {
      return { ...(isPhoneBrowser() ? PHONE_GRAPHICS_SETTINGS : DEFAULT_GRAPHICS_SETTINGS) };
    }
    // The boolean switch became a choice of bodies: on meant the skeleton warrior.
    const { skeletonFigure: legacySkeleton, ...rest } = parsed;
    return {
      ...rest,
      reducedEffects: rest.reducedEffects ?? false,
      firstPerson: rest.firstPerson ?? false,
      figure: isPlayerFigureId(rest.figure) ? rest.figure : legacySkeleton ? "skeleton" : "adventurer",
    };
  } catch {
    return { ...(isPhoneBrowser() ? PHONE_GRAPHICS_SETTINGS : DEFAULT_GRAPHICS_SETTINGS) };
  }
}

export function saveGraphicsSettings(storage: WriteStorage, settings: GraphicsSettings) {
  try {
    storage.setItem(GRAPHICS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Graphics preferences are optional when storage is unavailable or full.
  }
}

let current: GraphicsSettings = { ...DEFAULT_GRAPHICS_SETTINGS };
let hydrated = false;
const listeners = new Set<(settings: GraphicsSettings) => void>();

function publish() {
  for (const listener of listeners) listener(current);
}

export function hydrateGraphicsSettings() {
  if (hydrated || typeof window === "undefined") return current;
  current = loadGraphicsSettings(window.localStorage);
  hydrated = true;
  publish();
  return current;
}

export function getGraphicsSettings() {
  return current;
}

export function updateGraphicsSettings(patch: Partial<GraphicsSettings>) {
  const next: GraphicsSettings = {
    shadows: typeof patch.shadows === "boolean" ? patch.shadows : current.shadows,
    horizonTreeReduction: HORIZON_TREE_REDUCTIONS.includes(patch.horizonTreeReduction as HorizonTreeReduction)
      ? (patch.horizonTreeReduction as HorizonTreeReduction)
      : current.horizonTreeReduction,
    reducedEffects: typeof patch.reducedEffects === "boolean" ? patch.reducedEffects : current.reducedEffects,
    firstPerson: typeof patch.firstPerson === "boolean" ? patch.firstPerson : current.firstPerson,
    figure: isPlayerFigureId(patch.figure) ? patch.figure : current.figure,
  };
  current = next;
  hydrated = true;
  if (typeof window !== "undefined") saveGraphicsSettings(window.localStorage, next);
  publish();
  return next;
}

export function useGraphicsSettings() {
  const [settings, setSettings] = useState<GraphicsSettings>(DEFAULT_GRAPHICS_SETTINGS);
  useEffect(() => {
    const listener = (next: GraphicsSettings) => setSettings({ ...next });
    listeners.add(listener);
    listener(hydrateGraphicsSettings());
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return settings;
}
