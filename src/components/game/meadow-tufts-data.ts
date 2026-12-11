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

const ROOT_VALE = new Color("#3c5628");
const ROOT_LW = new Color("#384d22");
const ROOT_TAIGA = new Color("#33452c");
const ROOT_JUNGLE = new Color("#274424");
const ROOT_MARSH = new Color("#354830");
const TIP_SUNLIT = new Color("#8bd450");
const TIP_WARM = new Color("#a2db5c");

/**
 * Builds a single multi-blade curved cluster geometry (3 crossed curved blades
 * with tapered widths, vertex-height attribute in position.y [0..0.78], and warm
 * root-to-tip shading). Keeps draw call = 1 while rendering ~7,800 curved blades.
 */
export function createCurvedTuftClusterGeometry(): BufferGeometry {
  const geo = new BufferGeometry();
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const levels = [0, 0.32, 0.68, 1.0];
  const bladeSpecs = [
    { yaw: 0.0, lean: 0.18, offsetX: 0.0, offsetZ: 0.0, heightScale: 1.0, shade: 1.0 },
    { yaw: 2.12, lean: 0.22, offsetX: 0.055, offsetZ: -0.035, heightScale: 0.88, shade: 0.94 },
    { yaw: 4.25, lean: 0.2, offsetX: -0.048, offsetZ: 0.045, heightScale: 0.93, shade: 0.97 },
  ];

  let vBase = 0;
  for (const spec of bladeSpecs) {
    const cos = Math.cos(spec.yaw);
    const sin = Math.sin(spec.yaw);
    for (const h of levels) {
      const halfW = 0.095 * (1 - h * 0.82) + 0.022 * Math.sin(h * Math.PI);
      const curve = spec.lean * h * h;
      const y = h * 0.78 * spec.heightScale;
      const tipMix = Math.pow(h, 0.85);
      const baseFactor = (0.72 + tipMix * 0.56) * spec.shade;
      for (let edge = -1; edge <= 1; edge++) {
        const lx = edge * halfW;
        const lz = curve + (edge === 0 ? 0.024 * Math.sin(h * Math.PI) : 0);
        const wx = spec.offsetX + lx * cos - lz * sin;
        const wz = spec.offsetZ + lx * sin + lz * cos;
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
        const b = a + 1;
        const c = a + 3;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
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
  for (let i = 0; i < normAttr.count; i++) {
    const h = Math.max(0, Math.min(1, posAttr.getY(i) / 0.78));
    const upBlend = 1 - h * 0.55;
    const nx = normAttr.getX(i) * (1 - upBlend);
    const ny = normAttr.getY(i) * (1 - upBlend) + upBlend;
    const nz = normAttr.getZ(i) * (1 - upBlend);
    const len = Math.hypot(nx, ny, nz) || 1;
    normAttr.setXYZ(i, nx / len, ny / len, nz / len);
  }
  geo.boundingBox = new Box3(new Vector3(-0.55, 0, -0.55), new Vector3(0.55, 1.05, 0.55));
  geo.boundingSphere = new Sphere(new Vector3(0, 0.5, 0), 0.95);
  return geo;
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
