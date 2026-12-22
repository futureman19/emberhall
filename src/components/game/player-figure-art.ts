// Player figures — pure helpers shared by the renderer and tests.
// Each body is a Tripo P-series low-poly generation (image → mesh → rig → retarget):
// one skinned mesh, a mixamorig skeleton, three baked clips (idle / walk / slash).
// (Relative, with its extension: Node's type stripping loads this file straight from the tests.)
import { PLAYER_FIGURE_IDS, type PlayerFigureId } from "../../game/graphics-settings.ts";

export type CustomFigureId = Exclude<PlayerFigureId, "adventurer">;
export type FigureClipState = "walk" | "slash" | "idle";

export type FigureArt = {
  url: string;
  /** Tripo hands every model back one unit tall; the adventurer body stands 1.80. */
  scale: number;
  /** The rig's front is local -X; inside the player root the vale's figures face local -Z (checked in-game). */
  yaw: number;
};

export const PLAYER_FIGURE_LABELS: Record<PlayerFigureId, string> = {
  adventurer: "Adventurer",
  skeleton: "Skeleton warrior",
  hooded_skeleton: "Hooded skeleton",
  dwarf: "Dwarf",
  adventuress: "Adventuress",
};

export const CUSTOM_FIGURES: Record<CustomFigureId, FigureArt> = {
  skeleton: { url: "/art/figures/skeleton-warrior.glb", scale: 1.8, yaw: Math.PI / 2 },
  hooded_skeleton: { url: "/art/figures/hooded-skeleton.glb", scale: 1.8, yaw: Math.PI / 2 },
  dwarf: { url: "/art/figures/dwarf.glb", scale: 1.8, yaw: Math.PI / 2 },
  adventuress: { url: "/art/figures/adventuress.glb", scale: 1.8, yaw: Math.PI / 2 },
};

/** Every body but the adventurer ships its own asset; the list stays in step with the setting. */
export const CUSTOM_FIGURE_IDS: readonly CustomFigureId[] = PLAYER_FIGURE_IDS.filter((id) => id !== "adventurer");

/** Work beats that are a swing. Everything else keeps the body standing. */
const SWING_INTENTS: ReadonlySet<string> = new Set(["chop", "mine", "dig", "hunt", "attack"]);

export function figureClipState(moving: boolean, intent: string | undefined): FigureClipState {
  if (moving) return "walk";
  if (intent && SWING_INTENTS.has(intent)) return "slash";
  return "idle";
}

/** Match baked clip names case-insensitively; a missing clip stays undefined. */
export function figureClipNames(names: readonly string[]): Partial<Record<FigureClipState, string>> {
  const found: Partial<Record<FigureClipState, string>> = {};
  for (const state of ["idle", "walk", "slash"] as const) {
    const hit =
      names.find((name) => name.trim().toLowerCase() === state) ??
      names.find((name) => name.toLowerCase().includes(state));
    if (hit) found[state] = hit;
  }
  return found;
}
