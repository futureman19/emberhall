/**
 * Living motion parameters, ported from the nb3-pixel-craft Living Motion
 * Guide (CC0 art / MIT code — github.com/cayden970207/nb3-pixel-craft,
 * references/living-motion-guide.md). The guide's field-tested numbers for
 * making sprites read as alive apply unchanged to our box figures:
 *
 * - Idle "breath" is ONE sine cycle per 3.4s (the old flat 4 rad/s ≈ 1.57s
 *   cycle read as nervous twitching, not breathing).
 * - Walk cadence is stride-locked: one vertical bob cycle per step
 *   (contact-pass-contact), derived from actual movement speed instead of a
 *   flat rate — feet stop skating when speed and FPS/cadence move together.
 * - Strolling NPCs walk at ~70/96 of the player's speed: the player feels
 *   purposeful, the town feels unhurried (guide: 96 px/s vs 70 px/s).
 * - Every person gets a deterministic phase offset derived from their id, so
 *   the whole town never breathes/bobs in lockstep ("robot horror"). Derived,
 *   not stored: saves and replay oracles are untouched.
 */

/** One full standing-breath cycle, seconds (guide §2). */
export const BREATH_PERIOD_S = 3.4;

/** Idle bob angular rate: exactly one sine cycle per BREATH_PERIOD_S. */
export const IDLE_BOB_RATE = (2 * Math.PI) / BREATH_PERIOD_S;

/** World units covered per step by a person-sized figure at walk. */
export const STRIDE_LENGTH = 1.15;

/**
 * NPC stroll speed as a fraction of the player's (guide §1: strolling NPC
 * 70 px/s vs player 96 px/s ≈ 0.73).
 */
export const NPC_STROLL_FACTOR = 0.73;

/** Walk bob angular rate for a given ground speed: one cycle per step. */
export function walkBobRate(speed: number): number {
  return (2 * Math.PI * speed) / STRIDE_LENGTH;
}

/**
 * Deterministic per-person bob phase in [0, 2π), FNV-1a over the person id.
 * Returns 0 for a missing id so AST-extraction test fixtures that evaluate
 * the Figure bob expression without an id keep their historical values.
 */
export function bobPhase(id: string | undefined): number {
  if (!id) return 0;
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (((h >>> 0) % 100000) / 100000) * 2 * Math.PI;
}
