// Pure deterministic instance generator for Emberhall's claymation foliage
// (sculpted low-poly bushes, wildflowers, and mossy pebbles).

import { tileAt } from "../../game/atlas.ts";
import { groundY } from "../../game/height.ts";
import type { World } from "../../game/types.ts";

export type FoliageInstance = {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
  color: string;
};

export type ClaymationFoliageBatch = {
  bushes: FoliageInstance[];
  flowers: FoliageInstance[];
  pebbles: FoliageInstance[];
};

const BUSH_COLORS = ["#4a6e36", "#587d3e", "#3d5e2e", "#638444"];
const FLOWER_COLORS = ["#ebbf47", "#f2e5bf", "#d67a52", "#ad8ad8"];
const PEBBLE_COLORS = ["#736e66", "#8a8378", "#656159"];

function hash2(tx: number, ty: number, salt: number): number {
  let h = (tx * 374761393 + ty * 668265263 + salt * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function buildClaymationFoliage(
  world: World,
  cx: number,
  cz: number,
  radius: number,
  maxBushes: number,
  maxFlowers: number,
  maxPebbles: number,
): ClaymationFoliageBatch {
  const bushes: FoliageInstance[] = [];
  const flowers: FoliageInstance[] = [];
  const pebbles: FoliageInstance[] = [];

  const x0 = Math.floor(cx - radius);
  const x1 = Math.ceil(cx + radius);
  const z0 = Math.floor(cz - radius);
  const z1 = Math.ceil(cz + radius);
  const r2 = radius * radius;

  // Index building centers for cozy perimeter grounding
  const nearBuildings: Array<{ x: number; z: number }> = [];
  for (const b of world.buildings) {
    const dx = b.tx - cx;
    const dz = b.ty - cz;
    if (dx * dx + dz * dz <= (radius + 8) * (radius + 8)) {
      nearBuildings.push({ x: b.tx, z: b.ty });
    }
  }

  for (let ty = z0; ty <= z1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const dx = tx - cx;
      const dz = ty - cz;
      if (dx * dx + dz * dz > r2) continue;

      const tile = tileAt(world.tiles, tx, ty);
      if (!tile || tile.kind !== "grass" || tile.h < 0.5) continue;

      const r0 = hash2(tx, ty, 11);
      const nearBld = nearBuildings.some((b) => {
        const d = Math.hypot(tx - b.x, ty - b.z);
        return d >= 2.2 && d <= 6.2;
      });

      // Sculpted clay bushes (denser around building foundations)
      const bushChance = nearBld ? 0.22 : 0.065;
      if (r0 < bushChance && bushes.length < maxBushes) {
        const ox = (hash2(tx, ty, 21) - 0.5) * 0.65;
        const oz = (hash2(tx, ty, 22) - 0.5) * 0.65;
        const bx = tx + ox;
        const bz = ty + oz;
        const by = groundY(world, bx, bz);
        const baseS = 0.24 + hash2(tx, ty, 23) * 0.18;
        const col = BUSH_COLORS[Math.floor(hash2(tx, ty, 24) * BUSH_COLORS.length)]!;
        bushes.push({
          x: bx,
          y: by + baseS * 0.52,
          z: bz,
          sx: baseS * 1.15,
          sy: baseS * 0.82,
          sz: baseS * 1.05,
          rotY: hash2(tx, ty, 25) * Math.PI * 2,
          color: col,
        });
        // Add a second overlapping clay lobe for a handcrafted multi-mound bush
        if (bushes.length < maxBushes) {
          const lobeS = baseS * (0.68 + hash2(tx, ty, 26) * 0.25);
          const ang = hash2(tx, ty, 27) * Math.PI * 2;
          const lx = bx + Math.cos(ang) * baseS * 0.65;
          const lz = bz + Math.sin(ang) * baseS * 0.65;
          bushes.push({
            x: lx,
            y: groundY(world, lx, lz) + lobeS * 0.48,
            z: lz,
            sx: lobeS * 1.1,
            sy: lobeS * 0.78,
            sz: lobeS,
            rotY: ang,
            color: col,
          });
        }
      }

      // Clay wildflowers
      const r1 = hash2(tx, ty, 31);
      const flowerChance = nearBld ? 0.24 : 0.12;
      if (r1 < flowerChance && flowers.length < maxFlowers) {
        const col = FLOWER_COLORS[Math.floor(hash2(tx, ty, 32) * FLOWER_COLORS.length)]!;
        const count = 2 + Math.floor(hash2(tx, ty, 33) * 2);
        const fx0 = tx + (hash2(tx, ty, 34) - 0.5) * 0.6;
        const fz0 = ty + (hash2(tx, ty, 35) - 0.5) * 0.6;
        for (let k = 0; k < count && flowers.length < maxFlowers; k++) {
          const fx = fx0 + (hash2(tx + k, ty, 36 + k) - 0.5) * 0.34;
          const fz = fz0 + (hash2(tx, ty + k, 41 + k) - 0.5) * 0.34;
          const fs = 0.055 + hash2(tx, ty, 46 + k) * 0.035;
          flowers.push({
            x: fx,
            y: groundY(world, fx, fz) + 0.10 + fs * 0.4,
            z: fz,
            sx: fs,
            sy: fs * 0.85,
            sz: fs,
            rotY: hash2(tx, ty, 51 + k) * Math.PI * 2,
            color: col,
          });
        }
      }

      // Mossy clay pebbles
      const r2h = hash2(tx, ty, 61);
      if (r2h < 0.075 && pebbles.length < maxPebbles) {
        const px = tx + (hash2(tx, ty, 62) - 0.5) * 0.7;
        const pz = ty + (hash2(tx, ty, 63) - 0.5) * 0.7;
        const ps = 0.08 + hash2(tx, ty, 64) * 0.08;
        const col = PEBBLE_COLORS[Math.floor(hash2(tx, ty, 65) * PEBBLE_COLORS.length)]!;
        pebbles.push({
          x: px,
          y: groundY(world, px, pz) + ps * 0.25,
          z: pz,
          sx: ps * 1.25,
          sy: ps * 0.46,
          sz: ps * 0.95,
          rotY: hash2(tx, ty, 66) * Math.PI * 2,
          color: col,
        });
      }
    }
  }

  return { bushes, flowers, pebbles };
}
