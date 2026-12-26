import { COURT, EMBERHALL_BANK, GATE } from "../../game/atlas.ts";
import { EMBERHALL_POND } from "../../game/emberhall-pond.ts";

export type TreeGhostInput = {
  tx: number;
  ty: number;
  px: number;
  pz: number;
  grow: number;
  jungle: boolean;
  localInfluence: number;
  insideSightline: boolean;
};

/** Render-only canopy fading; gameplay collision and picking stay unchanged. */
export function shouldGhostTree(input: TreeGhostInput): boolean {
  if (![input.tx, input.ty, input.px, input.pz, input.grow, input.localInfluence].every(Number.isFinite)
    || input.grow <= 0) return false;
  const under = Math.hypot(input.tx - input.px, input.ty - input.pz)
    < 1.45 * (input.jungle ? 1.25 : 1) * Math.min(1.15, input.grow);
  return under || (input.localInfluence > 0 && input.insideSightline);
}

const SIGHTLINE_ZONES = [
  { tx: COURT.tx, ty: COURT.ty + 10, radius: 5.5 },
  // Six tiles includes the observed outer gate blockers without fading the southern woods.
  { tx: GATE.tx, ty: GATE.ty, radius: 6 },
  // The outer observed pond blocker is 8.49 tiles from this approach anchor.
  { tx: EMBERHALL_POND.x + 2, ty: EMBERHALL_POND.z - 2, radius: 8.5 },
  { tx: EMBERHALL_BANK.tx, ty: EMBERHALL_BANK.ty, radius: 5.5 },
] as const;

/** Bounded court-approach geometry, evaluated only during existing tree batch rebuilds. */
export function courtTreeSightline(tx: number, ty: number): boolean {
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) return false;
  return SIGHTLINE_ZONES.some(zone => Math.hypot(tx - zone.tx, ty - zone.ty) < zone.radius);
}
