import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BREATH_PERIOD_S,
  IDLE_BOB_RATE,
  NPC_STROLL_FACTOR,
  STRIDE_LENGTH,
  bobPhase,
  walkBobRate,
} from "./living-motion.ts";

// Living motion parameters ported from the nb3-pixel-craft Living Motion Guide
// (CC0/MIT — see the isometric-game-dev skill, references/ai-pixel-pipeline-nb3.md).

test("idle bob is one breath per 3.4s", () => {
  assert.equal(BREATH_PERIOD_S, 3.4);
  // A full sine cycle must take exactly BREATH_PERIOD_S seconds.
  assert.ok(Math.abs(IDLE_BOB_RATE * BREATH_PERIOD_S - 2 * Math.PI) < 1e-12);
  // and the old 4 rad/s (~1.57s) breath is gone — too fast to read as calm.
  assert.ok(IDLE_BOB_RATE < 2.2 && IDLE_BOB_RATE > 1.5);
});

test("walk cadence is stride-locked: one bob period per step", () => {
  // steps/s = speed / stride; the vertical bob completes one cycle per step
  // (contact-pass-contact), per the guide's f1/f5 lows and f3/f7 highs.
  const speed = 2.6; // WALK_SPEED
  const rate = walkBobRate(speed);
  assert.ok(Math.abs(rate - (2 * Math.PI * speed) / STRIDE_LENGTH) < 1e-12);
  // At the base walk speed the cadence lands in the guide's feel band
  // (~2 steps/s for a person-sized figure) — not the old flat 10 rad/s.
  const stepsPerSecond = rate / (2 * Math.PI);
  assert.ok(stepsPerSecond > 1.8 && stepsPerSecond < 2.8, `steps/s ${stepsPerSecond}`);
  // Faster movement must raise the cadence, never lower it.
  assert.ok(walkBobRate(speed * 1.4) > rate);
});

test("NPC stroll factor is the guide's 70/96 feel ratio", () => {
  assert.ok(Math.abs(NPC_STROLL_FACTOR - 70 / 96) < 0.01);
});

test("bobPhase desyncs the town deterministically", () => {
  // Same id → same phase across calls (replay-safe, no save field needed).
  assert.equal(bobPhase("p1"), bobPhase("p1"));
  assert.equal(bobPhase("npc-42"), bobPhase("npc-42"));
  // Different ids → different phases: no synchronized town breathing.
  const phases = ["p1", "p2", "p3", "n1", "n2", "n3", "n4", "n5", "n6", "n7"].map(bobPhase);
  assert.equal(new Set(phases.map((v) => v.toFixed(4))).size, phases.length);
  // Phases stay inside one sine cycle.
  for (const ph of phases) assert.ok(ph >= 0 && ph < 2 * Math.PI);
  // Fixtures without an id (AST lockdown harnesses) get zero — legacy values.
  assert.equal(bobPhase(undefined), 0);
});
