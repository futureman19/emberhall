import { actorState } from "./actor.ts";
import { bodyTileIsWater, IN_WATER_SPEED, THIRST_DECAY_PER_HOUR } from "./survival.ts";
import { COURT, GATE, placeById } from "./atlas.ts";
import { FLY_SPEED, SECONDS_PER_HOUR } from "./catalog.ts";
import { updateSpellStatuses } from "./spell-effects.ts";
import { tickEcology } from "./ecology.ts";
import { tickCrops } from "./farm.ts";
import { tickSaplings } from "./forestry.ts";
import { astar, lineWalkable, nearestWalkable, shortcutRemainingPath, tileOf } from "./pathfinding.ts";
import { tickPiles } from "./piles.ts";
import { tickCampfires } from "./campfire.ts";
import { tickPets } from "./pets.ts";
import { replanIntentPath, tickPlayer, you } from "./player.ts";
import { tickRng } from "./rng.ts";
import { regrowResourceNodes } from "./resources/state.ts";
import { tickWeather } from "./weather.ts";
import { tickZones, zonePersonSlowAt } from "./zones.ts";
import { completeObjective, log, revealAround } from "./world.ts";
import { emitNpcInteractionFx } from "./npc-interaction-animation.ts";
import { applyKeepStory } from "./keep-story.ts";
import { syncMonsterAudio } from "./emberdeep-audio.ts";
import type { Person, Speed, World } from "./types.ts";

const WALK_SPEED = 2.6;
const STUCK_AFTER = 0.55;

type MotionWatch = {
  x: number;
  z: number;
  stillFor: number;
  landRev: number;
  nextTx: number | null;
  nextTy: number | null;
};
const motionWatches = new WeakMap<Person, MotionWatch>();

/** Every planned leg after the current position, checked as the planner made
 *  it: waypoint to waypoint, tile-exact. A route whose later legs no longer
 *  walk is not walked at all — the caller replans around the new terrain. */
function remainingLegsWalkable(world: World, path: ReadonlyArray<{ tx: number; ty: number }>) {
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i]!;
    const b = path[i + 1]!;
    if (!lineWalkable(world, a.tx, a.ty, b.tx, b.ty)) return false;
  }
  return true;
}

export function setSpeed(world: World, s: Speed) {
  world.speed = s;
}

/** Follow one body's route; explicit actors use their own movement state.
 * Unregistered people retain the legacy NPC movement contract. */
export function followPath(world: World, p: Person, dt: number, actorId?: string): "idle" | "moving" | "stuck" {
  const state = actorId !== undefined || p.isPlayer ? actorState(world, actorId) : undefined;
  if (actorId !== undefined && state!.id !== p.id) throw new Error(`Actor body mismatch: ${actorId}`);
  if (!p.path.length) {
    motionWatches.delete(p);
    return "idle";
  }
  const startX = p.x;
  const startZ = p.z;
  const flying = state !== undefined && world.hour < state.flyUntil;
  const wading = !p.ghost && !flying && bodyTileIsWater(world, p);
  let remaining = WALK_SPEED * (p.ghost ? 1.4 : 1) * dt * zonePersonSlowAt(world, p.x, p.z) * (flying ? FLY_SPEED : 1) * (wading ? IN_WATER_SPEED : 1)
    // Living Motion Guide: strolling NPCs move at ~70/96 of the player's
    // speed so the player feels purposeful and the town feels unhurried.
    // Players (local or remote actors) and ghosts keep the full stride.
    * (!p.isPlayer && actorId === undefined && !p.ghost ? NPC_STROLL_FACTOR : 1);
  const previous = motionWatches.get(p);
  const first = p.path[0]!;
  // Planned segments are already corner/climb checked. Revalidate only when
  // the terrain revision changes while this exact segment is active; checking
  // again every frame from a rounded fractional position can invent a
  // different diagonal raster and falsely stop a valid click route.
  if (
    previous
    && previous.landRev !== world.landRev
    && previous.nextTx === first.tx
    && previous.nextTy === first.ty
  ) {
    if (!lineWalkable(world, p.x, p.z, first.tx, first.ty)) {
      p.path = [];
      motionWatches.delete(p);
      return "stuck";
    }
  }
  // A revision may instead touch a LATER leg of the route. Revalidate the
  // remaining planned legs tile-to-tile — waypoints are integers, so this
  // cannot trip on fractional rounding — whenever the revision moved under
  // an active route, and on the first observed frame (the planner ran before
  // any watch existed, so a pre-tick change is otherwise invisible until its
  // leg begins).
  if ((previous && previous.landRev !== world.landRev) || !previous) {
    if ((!previous && !lineWalkable(world, p.x, p.z, first.tx, first.ty)) || !remainingLegsWalkable(world, p.path)) {
      p.path = [];
      if (previous) motionWatches.delete(p);
      return "stuck";
    }
  }

  p.path = shortcutRemainingPath(world, p.x, p.z, p.path);
  if (!p.path.length) {
    motionWatches.delete(p);
    return "idle";
  }

  // Spend one continuous movement budget across as many short waypoint
  // handoffs as it reaches. Returning at a waypoint used to insert a whole
  // stationary frame at every turn, which read as a periodic walking pause.
  while (p.path.length && remaining > 1e-9) {
    const n = p.path[0]!;
    const dx = n.tx - p.x;
    const dz = n.ty - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 1e-9) {
      p.path.shift();
      continue;
    }
    p.facing = Math.atan2(dx, dz);
    if (dist <= remaining) {
      p.x = n.tx;
      p.z = n.ty;
      p.path.shift();
      remaining -= dist;
      continue;
    }
    p.x += (dx / dist) * remaining;
    p.z += (dz / dist) * remaining;
    remaining = 0;
  }

  applyKeepStory(p, startX, startZ);

  const moved = Math.hypot(p.x - startX, p.z - startZ);
  const stillFor = moved < 0.001 ? (previous?.stillFor ?? 0) + dt : 0;
  const next = p.path[0];
  motionWatches.set(p, {
    x: p.x,
    z: p.z,
    stillFor,
    landRev: world.landRev,
    nextTx: next?.tx ?? null,
    nextTy: next?.ty ?? null,
  });
  if (stillFor >= STUCK_AFTER) {
    p.path = [];
    motionWatches.delete(p);
    return "stuck";
  }
  return "moving";
}

import { tickCommission } from "./commissions.ts";
import { IDLE_BOB_RATE, NPC_STROLL_FACTOR, walkBobRate } from "./living-motion.ts";

export function tickWorld(world: World, realDt: number) {
  syncMonsterAudio(world);
  if (world.speed === 0) return;
  const dt = Math.min(realDt, 0.1) * world.speed;
  world.hour += dt / SECONDS_PER_HOUR;
  world.tickCount += 1;
  tickCommission(world);
  for (const id of Object.keys(world.playerStates ?? {})) {
    if (id !== world.player.id) tickCommission(world, id);
  }
  // Sparse node metadata is the clock index: no terrain-wide scan is needed.
  regrowResourceNodes(world);

  const solo = you(world);
  for (const p of world.people) {
    p.bob += dt * (p.path.length ? walkBobRate(WALK_SPEED) : IDLE_BOB_RATE);
    const actorId = p !== solo && world.playerStates && Object.hasOwn(world.playerStates, p.id) ? p.id : undefined;
    if (p.isPlayer || actorId !== undefined) {
      if (p.task !== "sleep" && !p.ghost) {
        p.hunger = Math.max(0, p.hunger - 3.2 * (dt / SECONDS_PER_HOUR));
        p.energy = Math.max(0, p.energy - 2.4 * (dt / SECONDS_PER_HOUR));
        p.thirst = Math.max(0, p.thirst - THIRST_DECAY_PER_HOUR * (dt / SECONDS_PER_HOUR));
      }
      const movement = followPath(world, p, dt, actorId);
      if (movement === "stuck" && !replanIntentPath(world, p, actorId)) {
        actorState(world, actorId).intent.kind = "none";
        log(world, "The way closes.");
      }
      const oak = placeById("oakstand");
      const mere = placeById("southmere");
      if (Math.hypot(p.x - oak.tx, p.z - oak.ty) < oak.radius * 0.45) completeObjective(world, "oakstand");
      if (Math.hypot(p.x - mere.tx, p.z - mere.ty) < mere.radius + 2) completeObjective(world, "southmere");
      revealAround(world, Math.round(p.x), Math.round(p.z));
      continue;
    }
    if (p.role) {
      const home = p.home ?? { tx: Math.round(p.x), ty: Math.round(p.z) };
      if (Math.hypot(p.x - home.tx, p.z - home.ty) > 2.6) {
        const path = astar(world, Math.round(p.x), Math.round(p.z), home.tx, home.ty, 2000);
        if (path) p.path = path.map((n) => ({ tx: n.x, ty: n.y }));
      }
      followPath(world, p, dt);
      continue;
    }
    followPath(world, p, dt);
    if (!p.path.length) {
      // Seeded ambient wander: a pure function of (seed, tick, npc id), so
      // fresh boots of one seed replay bit-identically (survival oracle).
      const rng = tickRng(world.seed, world.tickCount, p.id, "wander");
      if (rng() < 0.01) {
        const dest = nearestWalkable(world, Math.round(p.x) + (rng() < 0.5 ? 4 : -4), Math.round(p.z) + (rng() < 0.5 ? 3 : -3));
        if (dest) {
          const path = astar(world, Math.round(p.x), Math.round(p.z), dest.x, dest.y, 1500);
          if (path) p.path = path.map((n) => ({ tx: n.x, ty: n.y }));
        }
      }
    }
  }

  const note = tickPlayer(world, dt);
  if (note) log(world, note);
  for (const id of Object.keys(world.playerStates ?? {})) {
    if (id === solo?.id) continue; // the legacy body already received its beat
    const actorNote = tickPlayer(world, dt, id);
    if (actorNote) log(world, actorNote);
  }
  tickWeather(world, dt);
  tickCrops(world);
  tickSaplings(world);
  tickEcology(world, dt);
  tickZones(world, dt);
  tickPiles(world);
  tickCampfires(world);
  tickPets(world, dt);
  for (const id of Object.keys(world.playerStates ?? {})) {
    if (id !== world.player.id) tickPets(world, dt, id);
  }
  updateSpellStatuses(world);
  syncMonsterAudio(world);
  void COURT;
  void GATE;
  void tileOf;
  void you;
}

export function recruitPerson(world: World, id: string) {
  const p = world.people.find((x) => x.id === id);
  if (!p || p.member) return "They already belong.";
  if (p.role) return "They keep a stall.";
  if (world.gold < 20) return "Need 20 gold.";
  world.gold -= 20;
  p.member = true;
  completeObjective(world, "recruit");
  emitNpcInteractionFx(world, { kind: "recruit", targetId: p.id, x: p.x, z: p.z });
  return `${p.name} stands with the hall.`;
}

export function assignVocation() {
  return;
}
