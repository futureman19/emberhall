import { actorState } from "./actor.ts";
import { sceneryReserved } from "./frontier.ts";
import { COURT, EMBERHALL_BANK } from "./atlas.ts";
import { buildingBox, boxesOverlap } from "./building-size.ts";
import { emptyChest, ITEM_META } from "./catalog.ts";
import { plotAt } from "./farm.ts";
import { addToPile } from "./piles.ts";
import { you } from "./player.ts";
import type { Building, ItemId, World } from "./types.ts";
import { log, nid } from "./world.ts";
import { emitConstructionFx } from "./construction-animation.ts";
import { emitPersonalActionFx } from "./personal-action-animation.ts";

export const HOUSE_KINDS = ["porch", "hut", "homestead"] as const;
export type HouseKind = (typeof HOUSE_KINDS)[number];

export const HOUSE_DEEDS: Record<HouseKind, ItemId> = {
  porch: "deed_porch",
  hut: "deed_hut",
  homestead: "deed_homestead",
};

export const HOUSE_RANGE = 3.6;
export const HOUSE_SLOTS = 8;

export function houseSlotsFor(kind: HouseKind | string): number {
  if (kind === "homestead") return 28;
  if (kind === "hut") return 16;
  return HOUSE_SLOTS;
}

const FOOTING = new Set(["grass", "dirt", "sand", "snow"]);

export function isHouseKind(kind: string): kind is HouseKind {
  return (HOUSE_KINDS as readonly string[]).includes(kind);
}

export function houseKindForDeed(item: ItemId): HouseKind | null {
  for (const kind of HOUSE_KINDS) {
    if (HOUSE_DEEDS[kind] === item) return kind;
  }
  return null;
}

/** The player's kept house, if any. The look-hut preview is not a kept house. */
export function playerHouse(world: World, actorId?: string) {
  const sheet = actorState(world, actorId);
  return world.buildings.find((b) => isHouseKind(b.kind) && b.ownerId === sheet.id && !b.preview) ?? null;
}

export function houseAt(world: World, tx: number, ty: number, reach = 2.8) {
  let best: Building | null = null;
  let d = reach;
  for (const b of world.buildings) {
    if (!isHouseKind(b.kind)) continue;
    const dd = Math.hypot(b.tx - tx, b.ty - ty);
    if (dd < d) {
      d = dd;
      best = b;
    }
  }
  return best;
}

/** The house whose footprint covers this tile, if any. */
export function houseOnTile(world: World, tx: number, ty: number) {
  for (const b of world.buildings) {
    if (!isHouseKind(b.kind)) continue;
    const box = buildingBox(b.kind, b.tx, b.ty);
    if (tx + 0.5 > box.x0 && tx + 0.5 < box.x1 && ty + 0.5 > box.z0 && ty + 0.5 < box.z1) return b;
  }
  return null;
}

function houseHands(world: World, building: Building, actorId?: string) {
  const sheet = actorState(world, actorId);
  if (sheet.ghost || (actorId !== undefined && you(world, actorId)?.ghost)) return "A ghost cannot.";
  const p = you(world, actorId);
  if (!p) return "No body.";
  if (Math.hypot(p.x - building.tx, p.z - building.ty) > HOUSE_RANGE) return "Walk closer.";
  if (building.ownerId !== sheet.id) return "That house is not yours.";
  return null;
}

function chestSlots(chest: Partial<Record<ItemId, number>>) {
  let n = 0;
  for (const id of Object.keys(ITEM_META) as ItemId[]) {
    if ((chest[id] ?? 0) > 0) n += 1;
  }
  return n;
}

export function houseSiteError(world: World, kind: HouseKind, tx: number, ty: number, actorId?: string): string | null {
  const sheet = actorState(world, actorId);
  if (sheet.ghost || (actorId !== undefined && you(world, actorId)?.ghost)) return "A ghost cannot.";
  if (playerHouse(world, actorId)) return "You already have a house.";
  const deed = HOUSE_DEEDS[kind];
  if ((sheet.pack[deed] ?? 0) < 1) return `Need a ${ITEM_META[deed].label.toLowerCase()}.`;
  const p = you(world, actorId);
  if (!p) return "No body.";
  if (Math.hypot(p.x - tx, p.z - ty) > 8) return "Stand nearer the dirt.";
  if (plotAt(world, tx, ty)) return "That dirt is a bed.";
  const box = buildingBox(kind, tx, ty);
  for (let z = Math.floor(box.z0); z <= Math.floor(box.z1 - 1e-4); z++) {
    for (let x = Math.floor(box.x0); x <= Math.floor(box.x1 - 1e-4); x++) {
      const tile = world.tiles[z]?.[x];
      if (sceneryReserved(x, z)) return "A landmark stands here.";
      if (!tile || !FOOTING.has(tile.kind)) return "No footing.";
    }
  }
  const bankBox = buildingBox("bank", EMBERHALL_BANK.tx, EMBERHALL_BANK.ty);
  if (boxesOverlap(box, bankBox)) return "The bank is the only safe tile.";
  for (const b of world.buildings) {
    // The player's look-hut preview yields its ground to a real deed.
    if (b.preview && b.ownerId === sheet.id) continue;
    if (boxesOverlap(box, buildingBox(b.kind, b.tx, b.ty))) return "That ground is taken.";
  }
  return null;
}

export function placeHouse(world: World, kind: HouseKind, tx: number, ty: number, actorId?: string) {
  const sheet = actorState(world, actorId);
  const err = houseSiteError(world, kind, tx, ty, actorId);
  if (err) return err;
  const deed = HOUSE_DEEDS[kind];
  sheet.pack[deed] = (sheet.pack[deed] ?? 0) - 1;
  const label = ITEM_META[deed].label.replace(/ deed$/i, "");
  const id = nid(world, "b");
  const house: Building = {
    id,
    kind,
    tx,
    ty,
    beds: [],
    ownerId: sheet.id,
    chest: emptyChest(),
    chestGold: 0,
    preview: false,
  };
  const preview = world.buildings.find(
    (b) => b.preview === true && isHouseKind(b.kind) && b.ownerId === sheet.id,
  ) ?? null;
  // Publish a fresh array so mounted building meshes re-render on the swap.
  world.buildings = [...world.buildings, house];
  if (preview) {
    // Goods move first; only then does the preview come down. Nothing is destroyed.
    transferLookHutGoods(world, preview, house, actorId);
    world.buildings = world.buildings.filter((b) => b.id !== preview.id);
    log(world, "The look-hut steps aside; its goods are kept.");
  }
  emitConstructionFx(world, id, kind, tx, ty, "deed");
  log(world, `The ${label.toLowerCase()} is raised.`);
  return null;
}

/**
 * Keep everything the look-hut held, in order:
 * 1. chest stacks into the new house chest while a slot allows (whole stacks),
 * 2. overflow into the player pack,
 * 3. any stack the pack cannot accept falls to a ground pile at the old spot.
 * Chest gold always keeps into the new chest.
 */
function transferLookHutGoods(world: World, preview: Building, house: Building, actorId?: string) {
  const sheet = actorState(world, actorId);
  const chest = house.chest ?? (house.chest = emptyChest());
  const overflow: Array<[ItemId, number]> = [];
  for (const id of Object.keys(ITEM_META) as ItemId[]) {
    const n = preview.chest?.[id] ?? 0;
    if (n <= 0) continue;
    if ((chest[id] ?? 0) > 0 || chestSlots(chest) < HOUSE_SLOTS) chest[id] = (chest[id] ?? 0) + n;
    else overflow.push([id, n]);
  }
  house.chestGold = (house.chestGold ?? 0) + (preview.chestGold ?? 0);
  for (const [id, n] of overflow) {
    const before = sheet.pack[id] ?? 0;
    sheet.pack[id] = before + n;
    if ((sheet.pack[id] ?? 0) !== before + n) {
      // The pack refused the stack — keep it recoverable on the ground instead.
      addToPile(world, preview.tx, preview.ty, { [id]: n }, "drop", world.hour + 24, "Look-hut goods", 0);
    }
  }
}

export function commandHouseItem(world: World, buildingId: string, item: ItemId, n = 1, actorId?: string) {
  const sheet = actorState(world, actorId);
  const building = world.buildings.find((b) => b.id === buildingId);
  if (!building || !isHouseKind(building.kind)) return "No house here.";
  const err = houseHands(world, building, actorId);
  if (err) return err;
  if (!building.chest) building.chest = emptyChest();
  const have = sheet.pack[item] ?? 0;
  if (n < 1 || have < n) return "You do not carry that.";
  const had = building.chest[item] ?? 0;
  const cap = houseSlotsFor(building.kind);
  if (had < 1 && chestSlots(building.chest) >= cap) return "The chest is full.";
  sheet.pack[item] = have - n;
  building.chest[item] = had + n;
  emitPersonalActionFx(world, { kind: "chest", direction: "in", buildingId: building.id, item, count: n, x: building.tx, z: building.ty });
  return "Into the chest.";
}

export function commandHouseTake(world: World, buildingId: string, item: ItemId, n = 1, actorId?: string) {
  const sheet = actorState(world, actorId);
  const building = world.buildings.find((b) => b.id === buildingId);
  if (!building || !isHouseKind(building.kind)) return "No house here.";
  const err = houseHands(world, building, actorId);
  if (err) return err;
  const chest = building.chest ?? emptyChest();
  building.chest = chest;
  const have = chest[item] ?? 0;
  if (n < 1 || have < n) return "The chest has none.";
  chest[item] = have - n;
  sheet.pack[item] = (sheet.pack[item] ?? 0) + n;
  emitPersonalActionFx(world, { kind: "chest", direction: "out", buildingId: building.id, item, count: n, x: building.tx, z: building.ty });
  return "Out of the chest.";
}

/** The fixed look-hut spots near the court, in preference order. */
export const LOOK_HUT_SPOTS = [
  { tx: COURT.tx - 6, ty: COURT.ty + 6 },
  { tx: COURT.tx + 10, ty: COURT.ty + 6 },
  { tx: COURT.tx - 10, ty: COURT.ty - 8 },
  { tx: COURT.tx + 2, ty: COURT.ty + 10 },
];

export function isLookHutSpot(tx: number, ty: number) {
  return LOOK_HUT_SPOTS.some((s) => s.tx === tx && s.ty === ty);
}

/**
 * Default the optional preview flag for buildings that predate it: a player-owned
 * hut on a look-hut spot is the free preview; every other building is real.
 * Explicit flags are never overwritten.
 */
export function defaultBuildingPreview(world: World) {
  if (!world.buildings) return;
  for (const b of world.buildings) {
    if (b.preview !== undefined) continue;
    b.preview = b.kind === "hut" && b.ownerId === world.player.id && isLookHutSpot(b.tx, b.ty);
  }
}

/** Look-preview hut: no deed, no gold. Idempotent. Skip if you already keep a house. */
export function ensureLookHut(world: World) {
  if (!world.player?.id || !world.tiles?.length) return;
  if (playerHouse(world)) return;
  if (world.buildings.some((b) => b.preview === true && isHouseKind(b.kind) && b.ownerId === world.player.id)) return;
  const spots = LOOK_HUT_SPOTS;
  for (const { tx, ty } of spots) {
    const box = buildingBox("hut", tx, ty);
    if (world.buildings.some((b) => boxesOverlap(box, buildingBox(b.kind, b.tx, b.ty)))) continue;
    for (let z = Math.floor(box.z0); z <= Math.floor(box.z1 - 1e-4); z++) {
      for (let x = Math.floor(box.x0); x <= Math.floor(box.x1 - 1e-4); x++) {
        const tile = world.tiles[z]?.[x];
        if (tile) tile.kind = "grass";
      }
    }
    world.buildings.push({
      id: nid(world, "b"),
      kind: "hut",
      tx,
      ty,
      beds: [],
      ownerId: world.player.id,
      chest: emptyChest(),
      chestGold: 0,
      preview: true,
    });
    log(world, "A hut stands for the looking — no deed asked.");
    return;
  }
}
