// Skeleton-warrior player figure — pure helpers shared by the renderer and tests.
// The asset is a Tripo P1 low-poly generation (text → mesh → rig → retarget):
// one skinned mesh, a mixamorig skeleton, three baked clips (idle / walk / slash).

export const SKELETON_FIGURE_URL = "/art/figures/skeleton-warrior.glb";
/** The native model stands 0.99 units tall; the adventurer body the player otherwise wears is 1.80. */
export const SKELETON_FIGURE_SCALE = 1.8;
/** The rig faces local +X; inside the player root the vale's figures face local -Z. */
export const SKELETON_FIGURE_YAW = Math.PI / 2;

export type SkeletonClipState = "walk" | "slash" | "idle";

/** Work beats that are a swing of the axe. Everything else keeps the body standing. */
const SWING_INTENTS: ReadonlySet<string> = new Set(["chop", "mine", "dig", "hunt", "attack"]);

export function skeletonClipState(moving: boolean, intent: string | undefined): SkeletonClipState {
  if (moving) return "walk";
  if (intent && SWING_INTENTS.has(intent)) return "slash";
  return "idle";
}

/** Match baked clip names case-insensitively; a missing clip stays undefined. */
export function skeletonClipNames(names: readonly string[]): Partial<Record<SkeletonClipState, string>> {
  const found: Partial<Record<SkeletonClipState, string>> = {};
  for (const state of ["idle", "walk", "slash"] as const) {
    const hit =
      names.find((name) => name.trim().toLowerCase() === state) ??
      names.find((name) => name.toLowerCase().includes(state));
    if (hit) found[state] = hit;
  }
  return found;
}
