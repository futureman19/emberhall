// Pure deterministic instance generator for Emberhall's claymation ground dressing:
// sculpted bushes, wildflowers, chunky rocks/pebbles, fallen logs & sticks,
// mossy ground patches, and fluttering tiny meadow bugs.

import { tileAt } from "../../game/atlas.ts";
import { groundY } from "../../game/height.ts";
import type { Season } from "../../game/seasons.ts";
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
  logs: FoliageInstance[];
  moss: FoliageInstance[];
  bugs: FoliageInstance[];
};

const BUSH_COLORS_BY_SEASON: Record<Season, string[]> = {
  spring: ["#4a6e36", "#587d3e", "#3d5e2e", "#638444"],
  fall: ["#8f5428", "#b5742c", "#6e5a2c", "#a34724"],
  winter: ["#cdd9e2", "#9fb3bf", "#3b5446", "#dce6ee"],
};
const FLOWER_COLORS_BY_SEASON: Record<Season, string[]> = {
  spring: ["#ebbf47", "#f2e5bf", "#d67a52", "#ad8ad8"],
  fall: ["#d98a2b", "#c95328", "#e8c468", "#9e4d38"],
  winter: [],
};
const PEBBLE_COLORS = ["#736e66", "#8a8378", "#656159", "#948c7e"];
const LOG_COLORS = ["#543c26", "#6a4c30", "#473320", "#75583a"];
const MOSS_COLORS_BY_SEASON: Record<Season, string[]> = {
  spring: ["#355427", "#42632d", "#2d4921"],
  fall: ["#5e582b", "#785a2a", "#4b4b26"],
  winter: ["#8fa3a8", "#a8bcc4", "#6e8286"],
};
const BUG_COLORS = ["#f6df7b", "#f4ece0", "#9ed4f5", "#e89262"];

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
  maxLogs = 140,
  maxMoss = 180,
  maxBugs = 45,
  season: Season = "spring",
): ClaymationFoliageBatch {
  const BUSH_COLORS = BUSH_COLORS_BY_SEASON[season];
  const FLOWER_COLORS = FLOWER_COLORS_BY_SEASON[season];
  const MOSS_COLORS = MOSS_COLORS_BY_SEASON[season];
  const bushes: FoliageInstance[] = [];
  const flowers: FoliageInstance[] = [];
  const pebbles: FoliageInstance[] = [];
  const logs: FoliageInstance[] = [];
  const moss: FoliageInstance[] = [];
  const bugs: FoliageInstance[] = [];

  const x0 = Math.floor(cx - radius);
  const x1 = Math.ceil(cx + radius);
  const z0 = Math.floor(cz - radius);
  const z1 = Math.ceil(cz + radius);
  const r2 = radius * radius;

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

      // Clay wildflowers (hibernate in winter)
      const r1 = hash2(tx, ty, 31);
      const flowerChance = season === "winter" ? 0 : nearBld ? 0.24 : 0.13;
      if (r1 < flowerChance && FLOWER_COLORS.length > 0 && flowers.length < maxFlowers) {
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
        // Tiny fluttering butterfly/bug above some flower patches
        if (hash2(tx, ty, 91) < 0.14 && bugs.length < maxBugs) {
          bugs.push({
            x: fx0,
            y: groundY(world, fx0, fz0) + 0.42 + hash2(tx, ty, 92) * 0.35,
            z: fz0,
            sx: 0.055,
            sy: 0.025,
            sz: 0.04,
            rotY: hash2(tx, ty, 93) * Math.PI * 2,
            color: BUG_COLORS[Math.floor(hash2(tx, ty, 94) * BUG_COLORS.length)]!,
          });
        }
      }

      // Little rocks & pebbles
      const r2h = hash2(tx, ty, 61);
      if (r2h < 0.11 && pebbles.length < maxPebbles) {
        const px = tx + (hash2(tx, ty, 62) - 0.5) * 0.7;
        const pz = ty + (hash2(tx, ty, 63) - 0.5) * 0.7;
        const isRock = hash2(tx, ty, 67) < 0.28;
        const ps = isRock ? 0.16 + hash2(tx, ty, 64) * 0.12 : 0.08 + hash2(tx, ty, 64) * 0.08;
        const col = PEBBLE_COLORS[Math.floor(hash2(tx, ty, 65) * PEBBLE_COLORS.length)]!;
        pebbles.push({
          x: px,
          y: groundY(world, px, pz) + ps * (isRock ? 0.38 : 0.25),
          z: pz,
          sx: ps * 1.25,
          sy: ps * (isRock ? 0.72 : 0.46),
          sz: ps * 0.95,
          rotY: hash2(tx, ty, 66) * Math.PI * 2,
          color: col,
        });
      }

      // Fallen logs & sticks/twigs
      const r3 = hash2(tx, ty, 71);
      if (r3 < 0.055 && logs.length < maxLogs) {
        const lx = tx + (hash2(tx, ty, 72) - 0.5) * 0.6;
        const lz = ty + (hash2(tx, ty, 73) - 0.5) * 0.6;
        const isLog = hash2(tx, ty, 74) < 0.32;
        const radiusLog = isLog ? 0.11 + hash2(tx, ty, 75) * 0.06 : 0.032 + hash2(tx, ty, 75) * 0.02;
        const len = isLog ? 0.75 + hash2(tx, ty, 76) * 0.55 : 0.35 + hash2(tx, ty, 76) * 0.35;
        logs.push({
          x: lx,
          y: groundY(world, lx, lz) + radiusLog * 0.65,
          z: lz,
          sx: radiusLog,
          sy: len,
          sz: radiusLog,
          rotY: hash2(tx, ty, 77) * Math.PI * 2,
          color: LOG_COLORS[Math.floor(hash2(tx, ty, 78) * LOG_COLORS.length)]!,
        });
      }

      // Mossy ground patches
      const r4 = hash2(tx, ty, 81);
      if (r4 < 0.075 && moss.length < maxMoss) {
        const mx = tx + (hash2(tx, ty, 82) - 0.5) * 0.6;
        const mz = ty + (hash2(tx, ty, 83) - 0.5) * 0.6;
        const ms = 0.28 + hash2(tx, ty, 84) * 0.30;
        moss.push({
          x: mx,
          y: groundY(world, mx, mz) + 0.022,
          z: mz,
          sx: ms * 1.2,
          sy: 0.025,
          sz: ms,
          rotY: hash2(tx, ty, 85) * Math.PI * 2,
          color: MOSS_COLORS[Math.floor(hash2(tx, ty, 86) * MOSS_COLORS.length)]!,
        });
      }
    }
  }

  return { bushes, flowers, pebbles, logs, moss, bugs };
}
