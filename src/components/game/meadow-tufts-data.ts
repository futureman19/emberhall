import {
  Box3,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  Object3D,
  Sphere,
  Vector3,
} from "three";
import { MAP } from "../../game/atlas.ts";
import { biomeWeights } from "../../game/biome.ts";
import { BUILD_SIZE, VOX } from "../../game/building-size.ts";
import { groundY } from "../../game/height.ts";
import { PLACEABLE_BY_ID } from "../../game/placeables/catalog.ts";
import { hash2 } from "../../game/rng.ts";
import type { World } from "../../game/types.ts";
import { lanternwoodInfluence } from "./lanternwood-art.ts";

/** Chunked ring radius around the live player position (world tiles). */
export const MEADOW_STREAM_RADIUS = 32;
export const MEADOW_CELL_STEP = 4;
export const MAX_TUFT_CLUSTERS = 2600;
export const MAX_MEADOW_FLOWERS = 300;
export const GRASS_SPECIES_COUNT = 15;
export const MAX_SPECIES_INSTANCES = 420;

export type GrassSpeciesDef = {
  readonly id: string;
  readonly label: string;
  readonly blades: number;
  readonly height: number;
  readonly width: number;
  readonly lean: number;
  readonly spread: number;
  readonly tipFlare: number;
  readonly rootHex: string;
  readonly tipHex: string;
  readonly biomeBias: "vale" | "fen" | "taiga" | "woodland" | "any";
};

/** 15 distinct botanical grass varieties across Emberhall's biomes (short turf to tall reed accents). */
export const GRASS_SPECIES: readonly GrassSpeciesDef[] = [
  // Really short groundcover & turf (0.18–0.34)
  { id: "meadow_fescue", label: "Short Meadow Turf", blades: 4, height: 0.24, width: 0.088, lean: 0.14, spread: 0.068, tipFlare: 0.0, rootHex: "#3c5628", tipHex: "#8bd450", biomeBias: "vale" },
  { id: "clover_clump", label: "Clover Clump", blades: 5, height: 0.20, width: 0.125, lean: 0.12, spread: 0.085, tipFlare: 0.04, rootHex: "#2e5425", tipHex: "#6ec44a", biomeBias: "vale" },
  { id: "bentgrass_curl", label: "Short Bentgrass", blades: 5, height: 0.28, width: 0.076, lean: 0.22, spread: 0.072, tipFlare: 0.0, rootHex: "#3d5531", tipHex: "#94c96b", biomeBias: "any" },
  { id: "bluegrass_bunch", label: "Low Bluegrass", blades: 4, height: 0.32, width: 0.080, lean: 0.14, spread: 0.060, tipFlare: 0.0, rootHex: "#2d4b3f", tipHex: "#66b88e", biomeBias: "taiga" },
  { id: "sweet_vernal", label: "Cropped Sweetgrass", blades: 5, height: 0.26, width: 0.082, lean: 0.16, spread: 0.066, tipFlare: 0.01, rootHex: "#415e24", tipHex: "#b5e655", biomeBias: "vale" },
  { id: "tufted_hairgrass", label: "Fine Moss-Tuft", blades: 5, height: 0.34, width: 0.056, lean: 0.24, spread: 0.078, tipFlare: 0.0, rootHex: "#3b5928", tipHex: "#a8e667", biomeBias: "any" },
  // Medium meadow & woodland grass (0.44–0.64)
  { id: "silver_tussock", label: "Silver Tussock", blades: 5, height: 0.48, width: 0.068, lean: 0.24, spread: 0.074, tipFlare: 0.0, rootHex: "#384b3e", tipHex: "#9fc4a8", biomeBias: "taiga" },
  { id: "woodland_brome", label: "Woodland Brome", blades: 3, height: 0.54, width: 0.112, lean: 0.28, spread: 0.064, tipFlare: 0.0, rootHex: "#264222", tipHex: "#5da346", biomeBias: "woodland" },
  { id: "redtop_tuft", label: "Redtop Tuft", blades: 4, height: 0.58, width: 0.074, lean: 0.20, spread: 0.055, tipFlare: 0.02, rootHex: "#4a4824", tipHex: "#c9854c", biomeBias: "woodland" },
  { id: "broadleaf_sedge", label: "Broadleaf Sedge", blades: 3, height: 0.62, width: 0.128, lean: 0.22, spread: 0.068, tipFlare: 0.0, rootHex: "#27472a", tipHex: "#64ad54", biomeBias: "fen" },
  { id: "foxtail_plume", label: "Foxtail Plume", blades: 3, height: 0.66, width: 0.082, lean: 0.12, spread: 0.048, tipFlare: 0.05, rootHex: "#495a2a", tipHex: "#c9d468", biomeBias: "vale" },
  // Tall accent grasses & reeds (0.78–1.05)
  { id: "tall_ryegrass", label: "Tall Ryegrass", blades: 4, height: 0.84, width: 0.070, lean: 0.26, spread: 0.062, tipFlare: 0.0, rootHex: "#375a26", tipHex: "#9be05a", biomeBias: "vale" },
  { id: "golden_oatgrass", label: "Golden Oatgrass", blades: 4, height: 0.88, width: 0.074, lean: 0.28, spread: 0.058, tipFlare: 0.03, rootHex: "#555a27", tipHex: "#d9c25b", biomeBias: "vale" },
  { id: "rush_spike", label: "Rush Spike", blades: 4, height: 0.82, width: 0.060, lean: 0.07, spread: 0.042, tipFlare: 0.0, rootHex: "#244332", tipHex: "#559c6c", biomeBias: "fen" },
  { id: "feather_reed", label: "Feather Reed", blades: 3, height: 1.04, width: 0.066, lean: 0.24, spread: 0.045, tipFlare: 0.04, rootHex: "#3d4f2c", tipHex: "#d8cc7c", biomeBias: "fen" },
] as const;

const SPECIES_ROOT_COLORS = GRASS_SPECIES.map((s) => new Color(s.rootHex));
const SPECIES_TIP_COLORS = GRASS_SPECIES.map((s) => new Color(s.tipHex));

const ROOT_VALE = new Color("#3c5628");
const ROOT_LW = new Color("#384d22");
const ROOT_TAIGA = new Color("#33452c");
const ROOT_JUNGLE = new Color("#274424");
const ROOT_MARSH = new Color("#354830");
const TIP_SUNLIT = new Color("#8bd450");
const TIP_WARM = new Color("#a2db5c");

/**
 * Builds a multi-blade curved cluster geometry for one of the 15 grass species.
 */
export function createGrassSpeciesGeometry(speciesIndex: number): BufferGeometry {
  const sp = GRASS_SPECIES[((speciesIndex % GRASS_SPECIES.length) + GRASS_SPECIES.length) % GRASS_SPECIES.length]!;
  const geo = new BufferGeometry();
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const levels = [0, 0.32, 0.68, 1.0];

  let vBase = 0;
  for (let b = 0; b < sp.blades; b++) {
    const yaw = (b * Math.PI * 2) / sp.blades + (b % 2) * 0.28;
    const heightScale = 0.84 + ((b * 37 + speciesIndex * 13) % 17) / 100;
    const shade = 0.91 + (b % 3) * 0.045;
    const radius = b === 0 ? 0.0 : sp.spread * (0.65 + (b % 2) * 0.4);
    const offsetX = Math.cos(yaw) * radius;
    const offsetZ = Math.sin(yaw) * radius;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);

    for (const h of levels) {
      const flare = sp.tipFlare * Math.pow(h, 2.2);
      const halfW = sp.width * (1 - h * 0.82) + 0.022 * Math.sin(h * Math.PI) + flare;
      const curve = sp.lean * h * h;
      const y = h * sp.height * heightScale;
      const tipMix = Math.pow(h, 0.85);
      const baseFactor = (0.72 + tipMix * 0.56) * shade;
      for (let edge = -1; edge <= 1; edge++) {
        const lx = edge * halfW;
        const lz = curve + (edge === 0 ? 0.024 * Math.sin(h * Math.PI) : 0);
        const wx = offsetX + lx * cos - lz * sin;
        const wz = offsetZ + lx * sin + lz * cos;
        positions.push(wx, y, wz);
        const edgeShade = edge === 0 ? 1.04 : 0.95;
        colors.push(
          baseFactor * edgeShade * (0.94 + tipMix * 0.14),
          baseFactor * edgeShade * (0.98 + tipMix * 0.16),
          baseFactor * edgeShade * (0.88 + tipMix * 0.04),
        );
      }
    }
    for (let row = 0; row < levels.length - 1; row++) {
      for (let side = 0; side < 2; side++) {
        const a = vBase + row * 3 + side;
        const bIdx = a + 1;
        const c = a + 3;
        const d = c + 1;
        indices.push(a, bIdx, c, bIdx, d, c);
      }
    }
    vBase += levels.length * 3;
  }

  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  // Tilt normals upward at the base so grass roots match terrain normals (Ghibli/Zeverland trick)
  const normAttr = geo.getAttribute("normal");
  const posAttr = geo.getAttribute("position");
  const maxH = Math.max(0.4, sp.height);
  for (let i = 0; i < normAttr.count; i++) {
    const h = Math.max(0, Math.min(1, posAttr.getY(i) / maxH));
    const upBlend = 1 - h * 0.55;
    const nx = normAttr.getX(i) * (1 - upBlend);
    const ny = normAttr.getY(i) * (1 - upBlend) + upBlend;
    const nz = normAttr.getZ(i) * (1 - upBlend);
    const len = Math.hypot(nx, ny, nz) || 1;
    normAttr.setXYZ(i, nx / len, ny / len, nz / len);
  }
  geo.boundingBox = new Box3(new Vector3(-0.65, 0, -0.65), new Vector3(0.65, maxH * 1.35, 0.65));
  geo.boundingSphere = new Sphere(new Vector3(0, maxH * 0.65, 0), 1.15);
  return geo;
}

/** Backwards-compatible alias for species 0 (Meadow Fescue). */
export function createCurvedTuftClusterGeometry(): BufferGeometry {
  return createGrassSpeciesGeometry(0);
}

/** Deterministically selects one of the 15 grass species using patch noise + biome weights.
 *  Weighted toward short turf (0..5) and medium grass (6..10) with tall accents (11..14). */
export function pickGrassSpecies(w: World, x: number, z: number, bh: number): number {
  const weights = biomeWeights(x, z);
  const lw = lanternwoodInfluence(x, z);
  const patchHash = hash2(Math.floor(x * 0.28), Math.floor(z * 0.28), w.seed + 311);
  const localMix = (patchHash * 0.68 + bh * 0.32) % 1;

  if (weights.fen > 0.35 && localMix < 0.62) {
    const fenPool = [2, 5, 9, 13, 14]; // bentgrass, moss-tuft, broadleaf_sedge, rush_spike, feather_reed
    return fenPool[Math.floor(bh * fenPool.length) % fenPool.length]!;
  }
  if (weights.taiga > 0.35 && localMix < 0.6) {
    const taigaPool = [2, 3, 5, 6, 0]; // bentgrass, low_bluegrass, moss-tuft, silver_tussock, short_meadow
    return taigaPool[Math.floor(bh * taigaPool.length) % taigaPool.length]!;
  }
  if (lw > 0.22 && localMix < 0.58) {
    const woodPool = [1, 2, 5, 7, 8]; // clover, bentgrass, moss-tuft, woodland_brome, redtop_tuft
    return woodPool[Math.floor(bh * woodPool.length) % woodPool.length]!;
  }
  // Vale / general meadow: 55% really short (0..5), 30% medium (6..10), 15% tall accents (11..14)
  if (localMix < 0.55) return Math.floor((localMix / 0.55) * 6) % 6;
  if (localMix < 0.85) return 6 + (Math.floor(((localMix - 0.55) / 0.30) * 5) % 5);
  return 11 + (Math.floor(((localMix - 0.85) / 0.15) * 4) % 4);
}

type RectBox = { x0: number; z0: number; x1: number; z1: number };

function collectOccupiedBoxes(w: World, minX: number, maxX: number, minZ: number, maxZ: number): RectBox[] {
  const boxes: RectBox[] = [];
  const pushIfNear = (x0: number, z0: number, x1: number, z1: number) => {
    if (x1 < minX || x0 > maxX || z1 < minZ || z0 > maxZ) return;
    boxes.push({ x0: x0 - 0.32, z0: z0 - 0.32, x1: x1 + 0.32, z1: z1 + 0.32 });
  };
  for (const key of ["plots", "herbs", "saplings", "campfires", "piles"] as const) {
    for (const p of w[key] ?? []) {
      pushIfNear(p.tx - 0.45, p.ty - 0.45, p.tx + 0.45, p.ty + 0.45);
    }
  }
  for (const b of w.buildings ?? []) {
    const s = BUILD_SIZE[b.kind];
    if (!s) continue;
    pushIfNear(b.tx + s.x0 * VOX, b.ty + s.z0 * VOX, b.tx + (s.x1 + 1) * VOX, b.ty + (s.z1 + 1) * VOX);
  }
  for (const p of w.placedObjects ?? []) {
    const f = PLACEABLE_BY_ID[p.definitionId]?.footprint;
    if (!f) {
      pushIfNear(p.tx - 0.45, p.ty - 0.45, p.tx + 0.45, p.ty + 0.45);
      continue;
    }
    let x0 = f.x0, x1 = f.x1, z0 = f.z0, z1 = f.z1;
    if (p.rotation === 1) { x0 = f.z0; x1 = f.z1; z0 = -f.x1; z1 = -f.x0; }
    else if (p.rotation === 2) { x0 = -f.x1; x1 = -f.x0; z0 = -f.z1; z1 = -f.z0; }
    else if (p.rotation === 3) { x0 = -f.z1; x1 = -f.z0; z0 = f.x0; z1 = f.x1; }
    pushIfNear(p.tx + x0 * VOX, p.ty + z0 * VOX, p.tx + (x1 + 1) * VOX, p.ty + (z1 + 1) * VOX);
  }
  return boxes;
}

function isDryGrassSpot(w: World, x: number, z: number, occupied: readonly RectBox[]): boolean {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  if (x0 < 1 || z0 < 1 || x0 >= MAP - 2 || z0 >= MAP - 2) return false;
  // Exclude the authored pond grass crescent so we don't double-stack blades there
  if (x >= 244.8 && x <= 254.2 && z >= 302.8 && z <= 310.2) return false;
  for (let dz = 0; dz <= 1; dz++) {
    for (let dx = 0; dx <= 1; dx++) {
      const t = w.tiles[z0 + dz]?.[x0 + dx];
      if (!t || (t.kind !== "grass" && t.kind !== "tree") || !Number.isFinite(t.h) || t.h <= 0.02) {
        return false;
      }
    }
  }
  if (w.tiles[Math.round(z)]?.[Math.round(x)]?.kind !== "grass") return false;
  for (let i = 0; i < occupied.length; i++) {
    const b = occupied[i]!;
    if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return false;
  }
  return true;
}

export function sampleGrassRootColor(w: World, x: number, z: number, bh: number, out: Color): Color {
  const weights = biomeWeights(x, z);
  out.copy(ROOT_VALE);
  if (weights.taiga > 0.04) out.lerp(ROOT_TAIGA, weights.taiga * 0.5);
  if (weights.fen > 0.04) out.lerp(ROOT_MARSH, weights.fen * 0.55);
  if (weights.jungle > 0.04) out.lerp(ROOT_JUNGLE, weights.jungle * 0.5);
  const lw = lanternwoodInfluence(x, z);
  if (lw > 0.01) out.lerp(ROOT_LW, lw * 0.65);
  const patch = hash2(Math.floor(x * 0.35), Math.floor(z * 0.35), w.seed + 199);
  out.lerp(patch > 0.55 ? TIP_WARM : TIP_SUNLIT, 0.24 + bh * 0.22);
  return out;
}

export type StreamedMeadowResult = {
  tuftCount: number;
  flowerCount: number;
  cellX: number;
  cellZ: number;
};

export function populateMeadowAroundPlayer(
  w: World,
  centerX: number,
  centerZ: number,
  tufts: InstancedMesh,
  phases: InstancedBufferAttribute,
  flowers: InstancedMesh,
): StreamedMeadowResult {
  const cellX = Math.round(centerX / MEADOW_CELL_STEP) * MEADOW_CELL_STEP;
  const cellZ = Math.round(centerZ / MEADOW_CELL_STEP) * MEADOW_CELL_STEP;
  const minX = cellX - MEADOW_STREAM_RADIUS;
  const maxX = cellX + MEADOW_STREAM_RADIUS;
  const minZ = cellZ - MEADOW_STREAM_RADIUS;
  const maxZ = cellZ + MEADOW_STREAM_RADIUS;
  const occupied = collectOccupiedBoxes(w, minX - 2, maxX + 2, minZ - 2, maxZ + 2);

  const dummy = new Object3D();
  const col = new Color();
  let tCount = 0;
  let fCount = 0;
  const r2 = MEADOW_STREAM_RADIUS * MEADOW_STREAM_RADIUS;

  const candidates: { tx: number; ty: number; d2: number }[] = [];
  for (let ty = minZ; ty <= maxZ; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      const dx = tx - cellX;
      const dz = ty - cellZ;
      const d2 = dx * dx + dz * dz;
      if (d2 > r2) continue;
      if (w.tiles[ty]?.[tx]?.kind !== "grass") continue;
      candidates.push({ tx, ty, d2 });
    }
  }
  candidates.sort((a, b) => a.d2 - b.d2);

  for (let i = 0; i < candidates.length && tCount < MAX_TUFT_CLUSTERS; i++) {
    const { tx, ty } = candidates[i]!;
    const h = hash2(tx, ty, w.seed + 71);
    if (h < 0.14) continue;
    const weights = biomeWeights(tx, ty);
    if (weights.desert > 0.55 || weights.tundra > 0.65) continue;

    const clumps = h > 0.58 ? 3 : 2;
    for (let c = 0; c < clumps && tCount < MAX_TUFT_CLUSTERS; c++) {
      const bh = hash2(tx * 13 + c * 7, ty * 17 - c * 11, w.seed + 43 + c);
      const bx = tx + (bh - 0.5) * 0.82;
      const bz = ty + (hash2(tx * 7 - c * 5, ty * 11 + c * 9, w.seed + 59 + c) - 0.5) * 0.82;
      if (!isDryGrassSpot(w, bx, bz, occupied)) continue;
      const by = groundY(w, bx, bz);
      const s = 0.72 + bh * 0.44;
      dummy.position.set(bx, by - 0.015, bz);
      dummy.rotation.set(0, bh * Math.PI * 2, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      tufts.setMatrixAt(tCount, dummy.matrix);
      sampleGrassRootColor(w, bx, bz, bh, col);
      tufts.setColorAt(tCount, col);
      phases.setX(tCount, bh * Math.PI * 2 + (tx * 0.37 + ty * 0.53));
      tCount++;
    }

    if (h > 0.80 && fCount < MAX_MEADOW_FLOWERS) {
      const fx = tx + (hash2(tx, ty, w.seed + 13) - 0.5) * 0.65;
      const fz = ty + (hash2(tx, ty, w.seed + 29) - 0.5) * 0.65;
      if (isDryGrassSpot(w, fx, fz, occupied)) {
        const fy = groundY(w, fx, fz);
        dummy.position.set(fx, fy + 0.08, fz);
        dummy.rotation.set(0, h * 6.283, 0);
        dummy.scale.setScalar(1.05 + (h - 0.8) * 1.2);
        dummy.updateMatrix();
        flowers.setMatrixAt(fCount, dummy.matrix);
        col.set(h > 0.93 ? "#f6dc65" : h > 0.87 ? "#fff4d8" : h > 0.83 ? "#c79aff" : "#a8d8ff");
        flowers.setColorAt(fCount, col);
        fCount++;
      }
    }
  }

  tufts.count = tCount;
  tufts.instanceMatrix.needsUpdate = true;
  if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
  phases.needsUpdate = true;

  flowers.count = fCount;
  flowers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;

  return { tuftCount: tCount, flowerCount: fCount, cellX, cellZ };
}

/** Populates all 15 instanced grass species buckets + wildflowers around the player. */
export function populateMeadowSpeciesAroundPlayer(
  w: World,
  centerX: number,
  centerZ: number,
  speciesMeshes: readonly (InstancedMesh | null)[],
  speciesPhases: readonly InstancedBufferAttribute[],
  flowers: InstancedMesh,
): StreamedMeadowResult {
  const cellX = Math.round(centerX / MEADOW_CELL_STEP) * MEADOW_CELL_STEP;
  const cellZ = Math.round(centerZ / MEADOW_CELL_STEP) * MEADOW_CELL_STEP;
  const minX = cellX - MEADOW_STREAM_RADIUS;
  const maxX = cellX + MEADOW_STREAM_RADIUS;
  const minZ = cellZ - MEADOW_STREAM_RADIUS;
  const maxZ = cellZ + MEADOW_STREAM_RADIUS;
  const occupied = collectOccupiedBoxes(w, minX - 2, maxX + 2, minZ - 2, maxZ + 2);

  const dummy = new Object3D();
  const col = new Color();
  const counts = new Int32Array(GRASS_SPECIES_COUNT);
  let totalTufts = 0;
  let fCount = 0;
  const r2 = MEADOW_STREAM_RADIUS * MEADOW_STREAM_RADIUS;

  const candidates: { tx: number; ty: number; d2: number }[] = [];
  for (let ty = minZ; ty <= maxZ; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      const dx = tx - cellX;
      const dz = ty - cellZ;
      const d2 = dx * dx + dz * dz;
      if (d2 > r2) continue;
      if (w.tiles[ty]?.[tx]?.kind !== "grass") continue;
      candidates.push({ tx, ty, d2 });
    }
  }
  candidates.sort((a, b) => a.d2 - b.d2);

  for (let i = 0; i < candidates.length && totalTufts < MAX_TUFT_CLUSTERS; i++) {
    const { tx, ty } = candidates[i]!;
    const h = hash2(tx, ty, w.seed + 71);
    if (h < 0.14) continue;
    const weights = biomeWeights(tx, ty);
    if (weights.desert > 0.55 || weights.tundra > 0.65) continue;

    const clumps = h > 0.58 ? 3 : 2;
    for (let c = 0; c < clumps && totalTufts < MAX_TUFT_CLUSTERS; c++) {
      const bh = hash2(tx * 13 + c * 7, ty * 17 - c * 11, w.seed + 43 + c);
      const bx = tx + (bh - 0.5) * 0.82;
      const bz = ty + (hash2(tx * 7 - c * 5, ty * 11 + c * 9, w.seed + 59 + c) - 0.5) * 0.82;
      if (!isDryGrassSpot(w, bx, bz, occupied)) continue;
      const spIdx = pickGrassSpecies(w, bx, bz, bh);
      const mesh = speciesMeshes[spIdx];
      const phaseAttr = speciesPhases[spIdx];
      const slot = counts[spIdx]!;
      if (!mesh || !phaseAttr || slot >= MAX_SPECIES_INSTANCES) continue;

      const by = groundY(w, bx, bz);
      const s = 0.72 + bh * 0.44;
      dummy.position.set(bx, by - 0.015, bz);
      dummy.rotation.set(0, bh * Math.PI * 2, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      mesh.setMatrixAt(slot, dummy.matrix);

      // Blend biome root color with species-specific palette so each variety reads distinctly
      sampleGrassRootColor(w, bx, bz, bh, col);
      col.lerp(SPECIES_ROOT_COLORS[spIdx]!, 0.35);
      col.lerp(SPECIES_TIP_COLORS[spIdx]!, 0.38 + bh * 0.18);
      mesh.setColorAt(slot, col);
      phaseAttr.setX(slot, bh * Math.PI * 2 + (tx * 0.37 + ty * 0.53));

      counts[spIdx] = slot + 1;
      totalTufts++;
    }

    if (h > 0.80 && fCount < MAX_MEADOW_FLOWERS) {
      const fx = tx + (hash2(tx, ty, w.seed + 13) - 0.5) * 0.65;
      const fz = ty + (hash2(tx, ty, w.seed + 29) - 0.5) * 0.65;
      if (isDryGrassSpot(w, fx, fz, occupied)) {
        const fy = groundY(w, fx, fz);
        dummy.position.set(fx, fy + 0.08, fz);
        dummy.rotation.set(0, h * 6.283, 0);
        dummy.scale.setScalar(1.05 + (h - 0.8) * 1.2);
        dummy.updateMatrix();
        flowers.setMatrixAt(fCount, dummy.matrix);
        col.set(h > 0.93 ? "#f6dc65" : h > 0.87 ? "#fff4d8" : h > 0.83 ? "#c79aff" : "#a8d8ff");
        flowers.setColorAt(fCount, col);
        fCount++;
      }
    }
  }

  for (let s = 0; s < GRASS_SPECIES_COUNT; s++) {
    const mesh = speciesMeshes[s];
    const phaseAttr = speciesPhases[s];
    if (!mesh || !phaseAttr) continue;
    mesh.count = counts[s]!;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    phaseAttr.needsUpdate = true;
  }

  flowers.count = fCount;
  flowers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;

  return { tuftCount: totalTufts, flowerCount: fCount, cellX, cellZ };
}
