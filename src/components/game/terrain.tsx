import { bridgeDeckAt, bridgeGroundY, bridgeTerrainY, bridgeSurfaceKind, REEDWAKE_BRIDGE } from "../../game/river-bridge.ts";
import { isFrontierRiverSurface } from "../../game/frontier-river.ts";
import { finishInstancePool as hideRest } from "./instance-pool.ts";
import { createGroundUpdatePlanner } from "./ground-update-planner.ts";
import { createPondWater } from "./pond-water.ts";
import { PondGrass } from "./pond-grass-scene.tsx";
import { MeadowTufts } from "./meadow-tufts.tsx";
import { getClayBumpTexture } from "./clay-surface";
import { kayKitGeoForSpecies, useKayKitTimberPack } from "./kaykit-timber";
import { MeadowFireflies } from "./meadow-fireflies.tsx";
import { ColabWave2Props } from "./colab-wave2-props.tsx";
import { createPondTreeSway } from "./pond-tree-sway.ts";
import { createPondAutumn } from "./pond-autumn.ts";
import { floraRollEligible, ruinsExtraThorn, ruinsThornInstead } from "./flora-eligibility.ts";
import { createTerrainPalette } from "./terrain-palette.ts";
import { sameHorizonUpdateKey } from "./horizon-update-key.ts";
import { horizonSurfaceY } from "./horizon-water.ts";
import { useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { MutableRefObject } from "react";
import * as THREE from "three";
import { COURT, MAP, VIEW, PLACES, inRuins } from "@/game/atlas";
import { biomeAt, biomeWeights } from "@/game/biome";
import { buildingBox } from "@/game/building-size";
import { GROUND_SHADER, makeDirtTex, makeGrassBumpTex, makeGrassTex } from "@/game/ground-tex";
import { groundY } from "@/game/height";
import { getWorld } from "@/game/live";
import { hash2 } from "@/game/rng";
import { useGame } from "@/game/store";
import type { HorizonTreeReduction } from "@/game/graphics-settings";
import { thinHorizonTrees } from "@/game/horizon-tree-density";
import { TERRAIN_STREAM_WINDOW, terrainStreamOrigin } from "@/game/terrain-stream";
import { leftAt, hitAt, hoverAt, liftAt } from "@/game/world-pointer";
import type { TileKind, World } from "@/game/types";
import {
  TREE_WORLD_SILHOUETTE,
  createResourceVisualCache,
  getVisibleResourceVisual,
  treeClimateShapeScale,
  type VisibleResourceVisualLookup,
} from "./resource-visuals";
import { skyTone } from "./sky-math";
import { useTimberGeometry } from "./timber-renderer-data";
import { seatFieldRockMatrix, useFieldPropGeometry } from "./field-prop-art";
import { useGhostwoodTouch } from "./use-ghostwood-touch";
import { useHouseTouch } from "./use-house-touch";
import { useWorldTouch } from "./use-world-touch";
import { authoredTimberId } from "./timber-renderer-policy";
import { createTimberBatches, resetTimberBatches, claimTimberSlot, finishTimberBatches, HIDDEN_TIMBER } from "./timber-batches";
import { RESOURCE_CATALOG } from "@/game/resources/catalog";
import { LANTERNWOOD_GROUND_GLSL } from "./lanternwood-ground";
import { LW_COLOR, lanternwoodGround, lanternwoodInfluence, noArtRaycast } from "./lanternwood-art";
const LW_LEAF = new THREE.Color(LW_COLOR.leaf);
const LW_GROUND = new THREE.Color();

declare global {
  interface Window {
    __emberTerrain?: {
      getOrigin: () => { x: number; z: number; rev: number };
      getRebuildCount: () => number;
    };
  }
}

const KIND_COLOR: Record<TileKind, string> = {
  grass: "#4a5a32",
  dirt: "#6a5438",
  cobble: "#6e685c",
  road: "#8a7050",
  tree: "#3f5230",
  rock: "#5a584c",
  water: "#3a4a58",
  sand: "#c4b48a",
  floor: "#5a4a3a",
  wall: "#4a4640",
  step: "#7a6a58",
  pit: "#75654f",
  snow: "#d8d2c6",
  marsh: "#3a4a36",
};

const getKindPalette = createTerrainPalette(KIND_COLOR);

const COVER: Record<TileKind, [number, number, number]> = {
  grass: [1, 0.12, 0],
  tree: [0.92, 0.18, 0.05],
  rock: [0.4, 0.3, 0.45],
  dirt: [0.22, 0.88, 0.04],
  road: [0.12, 0.55, 0.4],
  step: [0.1, 0.4, 0.5],
  cobble: [0.04, 0.18, 0.9],
  floor: [0.02, 0.2, 0.85],
  wall: [0, 0.1, 0.7],
  sand: [0.12, 0.7, 0.18],
  water: [0, 0, 0],
  pit: [0, 0, 0],
  snow: [0.08, 0.06, 0.04],
  marsh: [0.55, 0.5, 0.08],
};

// Preserve the existing 0.8-unit ground vertex density while adding one
// buffered chunk around the visible window.
const SEGS = Math.min(TERRAIN_STREAM_WINDOW * 2, 180);
const VERTS = SEGS + 1;
const VERT_COUNT = VERTS * VERTS;
const STEP = TERRAIN_STREAM_WINDOW / SEGS;
const TRUNK_H = TREE_WORLD_SILHOUETTE.trunkHeight;
const CANOPY_H = TREE_WORLD_SILHOUETTE.canopyHeight;
const CANOPY_R = TREE_WORLD_SILHOUETTE.canopyRadius;
const UNDER = 1.45;
const dummy = new THREE.Object3D();
const pal = new THREE.Color();
const COL_CANOPY = new THREE.Color("#3d4e2c");
const COL_GROUND_TAIGA = new THREE.Color("#3a4634");
const COL_GROUND_JUNGLE = new THREE.Color("#2a4228");
const COL_GROUND_SNOW = new THREE.Color("#d8d2c6");
const COL_GROUND_MARSH = new THREE.Color("#3a4a36");
const COL_GROUND_SAND = new THREE.Color("#c4b48a");
const COL_MARK = new THREE.Color("#e0b56a");
const COL_MARK_WOOD = new THREE.Color("#c48a4a");
const COL_SHRUB = new THREE.Color("#354626");
const COL_SHRUB_2 = new THREE.Color("#4a5a32");
const COL_THORN = new THREE.Color("#6a5a38");
const COL_FLOWER_RUST = new THREE.Color("#a85a42");
const COL_FLOWER_GOLD = new THREE.Color("#c9a36a");
const COL_FLOWER_PALE = new THREE.Color("#ece6d8");
const COL_SAPLING = new THREE.Color("#4d6234");
const COL_TUFT = new THREE.Color("#5a6a38");
const FLORA = 700;
const GROUND_FADE = {
  uOrigin: { value: new THREE.Vector2(COURT.tx, COURT.ty) },
  uNear: { value: VIEW / 2 - 18 },
  uFar: { value: VIEW / 2 - 0.15 },
  uFog: { value: new THREE.Color("#3d4c2c") },
};

function blocked(world: World, tx: number, ty: number) {
  if (world.plots) {
    for (const p of world.plots) if (p.tx === tx && p.ty === ty) return true;
  }
  for (const b of world.buildings) {
    const box = buildingBox(b.kind, b.tx, b.ty);
    if (tx + 0.5 > box.x0 && tx + 0.5 < box.x1 && ty + 0.5 > box.z0 && ty + 0.5 < box.z1) return true;
  }
  return false;
}

function treeGrow(tx: number, ty: number) {
  return TREE_WORLD_SILHOUETTE.minimumGrow
    + ((tx * 13 + ty * 7) % TREE_WORLD_SILHOUETTE.growVariants) * TREE_WORLD_SILHOUETTE.growStep;
}

function smooth01(a: number, b: number, x: number) {
  if (b === a) return x >= b ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}


function ensureColor(mesh: THREE.InstancedMesh | null, n: number) {
  if (!mesh) return;
  if (!mesh.instanceColor || mesh.instanceColor.count !== n) {
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  }
}

function paint(mesh: THREE.InstancedMesh | null, i: number, c: THREE.Color) {
  if (!mesh) return;
  mesh.setColorAt(i, c);
}
const c00 = new THREE.Color();
const c10 = new THREE.Color();
const c01 = new THREE.Color();
const c11 = new THREE.Color();
const tmp = new THREE.Color();

function kindAt(world: World, tx: number, ty: number): TileKind {
  return world.tiles[ty]?.[tx]?.kind ?? "grass";
}

function surfaceKindAt(world: World, x: number, z: number): TileKind {
  return bridgeSurfaceKind(x, z, kindAt(world, x, z));
}

function colorAt(world: World, x: number, z: number, out: THREE.Color, weights: ReturnType<typeof biomeWeights>) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = x - x0;
  const fz = z - z0;
  const palette = getKindPalette();
  c00.copy(palette[surfaceKindAt(world, x0, z0)]);
  c10.copy(palette[surfaceKindAt(world, x0 + 1, z0)]);
  c01.copy(palette[surfaceKindAt(world, x0, z0 + 1)]);
  c11.copy(palette[surfaceKindAt(world, x0 + 1, z0 + 1)]);
  out.copy(c00).lerp(c10, fx);
  tmp.copy(c01).lerp(c11, fx);
  out.lerp(tmp, fz);
  if (isFrontierRiverSurface(Math.round(x), Math.round(z), kindAt(world, Math.round(x), Math.round(z)))) return;
  const w = weights;
  if (w.tundra > 0.04) out.lerp(COL_GROUND_SNOW, w.tundra * 0.62);
  if (w.taiga > 0.04) out.lerp(COL_GROUND_TAIGA, w.taiga * 0.4);
  if (w.fen > 0.04) out.lerp(COL_GROUND_MARSH, w.fen * 0.5);
  if (w.jungle > 0.04) out.lerp(COL_GROUND_JUNGLE, w.jungle * 0.45);
  if (w.desert > 0.04) out.lerp(COL_GROUND_SAND, w.desert * 0.55);
  const localColor = lanternwoodGround(kindAt(world, Math.round(x), Math.round(z)));
  if (localColor) out.lerp(LW_GROUND.set(localColor), lanternwoodInfluence(x, z) * 0.72);
}

function coverAt(world: World, x: number, z: number, dest: Float32Array, i: number, weights: ReturnType<typeof biomeWeights>) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = x - x0;
  const fz = z - z0;
  const a = COVER[surfaceKindAt(world, x0, z0)];
  const b = COVER[surfaceKindAt(world, x0 + 1, z0)];
  const c = COVER[surfaceKindAt(world, x0, z0 + 1)];
  const d = COVER[surfaceKindAt(world, x0 + 1, z0 + 1)];
  const sx0 = a[0] + (b[0] - a[0]) * fx;
  const sx1 = c[0] + (d[0] - c[0]) * fx;
  const sy0 = a[1] + (b[1] - a[1]) * fx;
  const sy1 = c[1] + (d[1] - c[1]) * fx;
  const sz0 = a[2] + (b[2] - a[2]) * fx;
  const sz1 = c[2] + (d[2] - c[2]) * fx;
  dest[i] = sx0 + (sx1 - sx0) * fz;
  dest[i + 1] = sy0 + (sy1 - sy0) * fz;
  dest[i + 2] = sz0 + (sz1 - sz0) * fz;
  if (isFrontierRiverSurface(Math.round(x), Math.round(z), kindAt(world, Math.round(x), Math.round(z)))) return;
  const w = weights;
  if (w.tundra > 0.05) {
    dest[i] += (0.08 - dest[i]) * w.tundra * 0.7;
    dest[i + 1] += (0.06 - dest[i + 1]) * w.tundra * 0.7;
    dest[i + 2] += (0.04 - dest[i + 2]) * w.tundra * 0.5;
  }
  if (w.desert > 0.05) {
    dest[i] += (0.12 - dest[i]) * w.desert * 0.55;
    dest[i + 1] += (0.7 - dest[i + 1]) * w.desert * 0.55;
  }
  if (w.fen > 0.05) {
    dest[i] += (0.55 - dest[i]) * w.fen * 0.45;
    dest[i + 1] += (0.5 - dest[i + 1]) * w.fen * 0.4;
  }
}

function GroundMaterial({ far = false }: { far?: boolean }) {
  const maps = useMemo(() => ({ grass: makeGrassTex(), dirt: makeDirtTex(), bump: makeGrassBumpTex() }), []);
  const pondWater = useMemo(createPondWater, []);
  useEffect(() => () => pondWater.dispose(), [pondWater]);
  useFrame((_, delta) => {
    if (far) return;
    const world = getWorld();
    const you = world.people.find(p => p.isPlayer);
    pondWater.update(world, you?.x ?? COURT.tx, you?.z ?? COURT.ty, delta);
  });
  return (
    <meshStandardMaterial
      name={far ? "vale-horizon-ground" : "emberhall-starter-pond-water"}
      userData={{ pondWater: pondWater.uniforms }}
      vertexColors
      map={maps.grass}
      bumpMap={far ? undefined : maps.bump}
      bumpScale={0.58}
      roughness={0.96}
      metalness={0.02}
      customProgramCacheKey={() => (far ? "vale-ground-far-lanternwood-v3" : "vale-ground-lanternwood-pond-v3")}
      onBeforeCompile={(shader) => {
        shader.uniforms.uDirt = { value: maps.dirt };
        shader.uniforms.uOrigin = GROUND_FADE.uOrigin;
        shader.uniforms.uNear = GROUND_FADE.uNear;
        shader.uniforms.uFar = GROUND_FADE.uFar;
        shader.uniforms.uFog = GROUND_FADE.uFog;
        shader.uniforms.uLod = { value: far ? 1 : 0 };
        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            `#include <common>
attribute vec3 cover;
varying vec3 vCover;
varying vec3 vWp;`,
          )
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
vCover = cover;
vWp = transformed;`,
          );
        shader.fragmentShader = GROUND_SHADER + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <map_fragment>",
          `
vec2 wuv = vWp.xz * 0.29 + 0.14 * vec2(fbm(vWp.xz * 0.33), fbm(vWp.xz * 0.33 + 9.0));
vec4 sampledDiffuseColor = texture2D(map, wuv);
vec3 dirt = texture2D(uDirt, wuv * 0.71 + 0.17).rgb;
float n = fbm(vWp.xz * 0.19);
float n2 = fbm(vWp.xz * 0.73 + 4.0);
float band = mix(n, floor(n * 4.5) / 4.5, 0.55);
vec3 nature = mix(sampledDiffuseColor.rgb, dirt, clamp(vCover.y, 0.0, 1.0) * 0.82);
nature = mix(nature, vec3(0.42, 0.40, 0.36), clamp(vCover.z, 0.0, 1.0) * 0.7);
nature *= (0.80 + band * 0.32 + n2 * 0.10) * mix(vec3(0.92, 0.96, 0.90), vec3(1.08, 1.04, 0.88), band);
float luma = dot(nature, vec3(0.299, 0.587, 0.114));
nature = mix(vec3(luma), nature, 1.18);
float living = clamp(vCover.x + vCover.y, 0.0, 1.0);
vec3 close = mix(sampledDiffuseColor.rgb * 0.35 + diffuseColor.rgb * 0.7, nature, living);
${LANTERNWOOD_GROUND_GLSL}
vec3 farCol = diffuseColor.rgb;
float dist = length(vWp.xz - uOrigin) + (fbm(vWp.xz * 0.05) - 0.4) * 8.0;
float splat = mix(smoothstep(uNear * 0.35, uFar * 0.85, dist), 1.0, uLod);
sampledDiffuseColor.rgb = mix(close, farCol, splat);
diffuseColor.rgb = sampledDiffuseColor.rgb;
float fade = mix(1.0 - smoothstep(uNear, uFar, dist), 1.0, uLod);
if (uLod < 0.5 && fade < 0.05) discard;
`,
        );
        if (!far) pondWater.inject(shader);
      }}
    />
  );
}

export function Terrain() {
  const ghostwoodTouch = useGhostwoodTouch();
  const houseTouch = useHouseTouch();
  const worldTouch = useWorldTouch();
  const timber = useTimberGeometry();
  const kaykitTimber = useKayKitTimberPack();
  const fieldProps = useFieldPropGeometry();
  const authoredRocks = useRef<THREE.InstancedMesh>(null);
  const timberBatches = useMemo(createTimberBatches, []);
  const lastTimber = useRef(timber);
  const lastTreeView = useRef("");
  const trunks = useRef<THREE.InstancedMesh>(null);
  const trunksGhost = useRef<THREE.InstancedMesh>(null);
  const canopy = useRef<THREE.InstancedMesh>(null);
  const softCanopy = useRef<THREE.InstancedMesh>(null);
  const canopyGhost = useRef<THREE.InstancedMesh>(null);
  const rocks = useRef<THREE.InstancedMesh>(null);
  const shrubs = useRef<THREE.InstancedMesh>(null);
  const flowers = useRef<THREE.InstancedMesh>(null);
  const saplings = useRef<THREE.InstancedMesh>(null);
  const tufts = useRef<THREE.InstancedMesh>(null);
  const solidAt = useRef<{ tx: number; ty: number }[]>([]);
  const ghostAt = useRef<{ tx: number; ty: number }[]>([]);
  const rockAt = useRef<{ tx: number; ty: number }[]>([]);
  const origin = useRef({ x: COURT.tx, z: COURT.ty, rev: -1 });
  const rebuildCount = useRef(0);
  const autumnGroup = useRef<THREE.Group>(null);
  const autumn = useRef<ReturnType<typeof createPondAutumn> | null>(null);
  const resourceWorld = useRef<World | null>(null);
  const resourceTiles = useRef<World["tiles"] | null>(null);
  const treeSway = useRef<ReturnType<typeof createPondTreeSway> | null>(null);
  useEffect(() => {
    const sway = createPondTreeSway();
    treeSway.current = sway;
    const leaves = createPondAutumn();
    const parent = autumnGroup.current;
    parent?.add(leaves.mesh);
    autumn.current = leaves;
    origin.current.rev = -1;
    return () => { sway.dispose(); treeSway.current = null; parent?.remove(leaves.mesh); leaves.dispose(); autumn.current = null; };
  }, [timber]);
  useEffect(() => { origin.current.rev = -1; }, [fieldProps]);
  const groundPlanner = useMemo(() => createGroundUpdatePlanner(), []);
  const resourceSeed = useRef<number | null>(null);
  const resourceVisuals = useMemo(() => createResourceVisualCache(), []);
  const visibleResourceVisuals = useRef<VisibleResourceVisualLookup>(new Map());
  const count = VIEW * VIEW;
  useEffect(() => {
    if (typeof window === "undefined") return;
    const enabled = import.meta.env.DEV || new URLSearchParams(window.location.search).has("qa");
    if (!enabled) return;
    const probe = {
      getOrigin: () => ({ ...origin.current }),
      getRebuildCount: () => rebuildCount.current,
    };
    window.__emberTerrain = probe;
    return () => {
      if (window.__emberTerrain === probe) delete window.__emberTerrain;
    };
  }, []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(VERT_COUNT * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(VERT_COUNT * 3), 3));
    g.setAttribute("cover", new THREE.BufferAttribute(new Float32Array(VERT_COUNT * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(VERT_COUNT * 3), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(VERT_COUNT * 2), 2));
    const index: number[] = [];
    for (let j = 0; j < SEGS; j++) {
      for (let i = 0; i < SEGS; i++) {
        const a = j * VERTS + i;
        const b = a + 1;
        const c = a + VERTS;
        const d = c + 1;
        index.push(a, c, b, b, c, d);
      }
    }
    g.setIndex(index);
    return g;
  }, []);

  useFrame((_, delta) => {
    const w = getWorld();
    const seedChanged = resourceSeed.current !== w.seed;
    const resourceIdentityChanged = resourceWorld.current !== w || resourceTiles.current !== w.tiles;
    if (seedChanged) resourceVisuals.clear();
    else if (resourceIdentityChanged) resourceVisuals.clear();
    const you = w.people.find((p) => p.isPlayer);
    const ox = terrainStreamOrigin(you?.x ?? COURT.tx);
    const oz = terrainStreamOrigin(you?.z ?? COURT.ty);
    if (Math.hypot((you?.x ?? COURT.tx) - 250, (you?.z ?? COURT.ty) - 304) < 44) treeSway.current?.update(delta);
    const rev = w.landRev ?? 0;
    const half = Math.floor(TERRAIN_STREAM_WINDOW / 2);
    const visibleHalf = VIEW / 2;
    const tk = trunks.current;
    const tkg = trunksGhost.current;
    const cn = canopy.current;
    const gh = canopyGhost.current;
    const rk = rocks.current;
    const ar = authoredRocks.current;
    const shb = shrubs.current;
    const flw = flowers.current;
    const sap = saplings.current;
    const tft = tufts.current;
    ensureColor(tk, count);
    ensureColor(tkg, count);
    ensureColor(cn, count);
    ensureColor(gh, count);
    ensureColor(rk, count);
    ensureColor(ar, count);
    ensureColor(shb, FLORA);
    ensureColor(flw, FLORA);
    ensureColor(sap, FLORA);
    ensureColor(tft, FLORA);
    const landMoved = seedChanged || resourceIdentityChanged || origin.current.x !== ox || origin.current.z !== oz || origin.current.rev !== rev;
    if (landMoved) {
      rebuildCount.current += 1;
      resourceSeed.current = w.seed;
      resourceWorld.current = w; resourceTiles.current = w.tiles;
      origin.current = { x: ox, z: oz, rev };
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const col = geo.attributes.color as THREE.BufferAttribute;
      const cov = geo.attributes.cover as THREE.BufferAttribute;
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const car = col.array as Float32Array;
      const karr = cov.array as Float32Array;
      const uarr = uv.array as Float32Array;
      const x0 = Math.floor(ox - half) - 2, z0 = Math.floor(oz - half) - 2;
      const transaction = groundPlanner.prepare({
        tiles: w.tiles,
        span: { x0, z0, width: Math.floor(ox - half + SEGS * STEP) + 3 - x0, height: Math.floor(oz - half + SEGS * STEP) + 3 - z0 },
        dependencies: [w, w.seed, ox, oz, arr, car, karr, uarr, COURT.tx, COURT.ty,
          ...PLACES.flatMap(p => [p.id, p.tx, p.ty]), THREE.ColorManagement.enabled, THREE.ColorManagement.workingColorSpace,
        ],
        missingTileDependencies: [skyTone.haze.r, skyTone.haze.g, skyTone.haze.b],
      });
      for (let iz = 0; iz < VERTS; iz++) {
        for (let ix = 0; ix < VERTS; ix++) {
          const wx = ox - half + ix * STEP;
          const wz = oz - half + iz * STEP;
          if (transaction.plan.mode === "skip" || (transaction.plan.mode === "patch" && !transaction.plan.dirty.some(t => wx >= t.tx - 2 && wx < t.tx + 2 && wz >= t.ty - 2 && wz < t.ty + 2))) continue;
          const i = (iz * VERTS + ix) * 3;
          const t = w.tiles[Math.round(wz)]?.[Math.round(wx)];
          arr[i] = wx;
          arr[i + 1] = t ? bridgeTerrainY(w, wx, wz, groundY(w, wx, wz)) : -8.05;
          arr[i + 2] = wz;
          if (t) {
            const weights = biomeWeights(wx, wz);
            colorAt(w, wx, wz, pal, weights);
            coverAt(w, wx, wz, karr, i, weights);
            if (bridgeDeckAt(wx, wz) && bridgeGroundY(w, wx, wz) !== null) {
              pal.set(KIND_COLOR.water);
              karr[i] = karr[i + 1] = karr[i + 2] = 0;
            }
          } else {
            // Off the map: sink just beneath the horizon skirt and wear the
            // sky's haze, so the world's rim melts into the distance.
            pal.copy(skyTone.haze);
            karr[i] = 0;
            karr[i + 1] = 0;
            karr[i + 2] = 0;
          }
          car[i] = pal.r;
          car[i + 1] = pal.g;
          car[i + 2] = pal.b;
          const ui = (iz * VERTS + ix) * 2;
          uarr[ui] = wx * 0.29;
          uarr[ui + 1] = wz * 0.29;
        }
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
      cov.needsUpdate = true;
      uv.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      transaction.commit();
    }
    const px = you?.x ?? ox;
    const pz = you?.z ?? oz;
    GROUND_FADE.uOrigin.value.set(px, pz);
    const climate = biomeAt(px, pz);
    GROUND_FADE.uFog.value.set(
      climate === "tundra"
        ? "#8a8680"
        : climate === "desert"
          ? "#7a6c50"
          : climate === "fen"
            ? "#2e3a2c"
            : climate === "taiga"
              ? "#354232"
              : climate === "jungle"
                ? "#2a3a28"
                : "#3d4c2c",
    );
    const working =
      (w.player.intent.kind === "chop" || w.player.intent.kind === "mine") && !you?.path.length;
    // Preserve chunk-based refresh cadence: walking alone must not rescan all terrain.
        const treeView = `${w.player.ghost},${w.player.intent.kind},${w.player.intent.tx},${w.player.intent.ty}`;
    if (landMoved || working || lastTimber.current !== timber || lastTreeView.current !== treeView) {
    lastTimber.current = timber;
    lastTreeView.current = treeView;
    resetTimberBatches(timberBatches);
    treeSway.current?.begin(w);
    autumn.current?.begin(w);
    const authoredBatches = timberBatches.flatMap(b => [b.trunk.current, b.crown.current, b.trunkGhost.current, b.crownGhost.current]);
    for (const mesh of authoredBatches) ensureColor(mesh, count);
    if (landMoved) visibleResourceVisuals.current.clear();
    let li = 0;
    let si = 0;
    let gi = 0;
    let ri = 0;
    let shi = 0;
    let fli = 0;
    let sai = 0;
    let tui = 0;
    for (let iz = 0; iz < TERRAIN_STREAM_WINDOW; iz++) {
      for (let ix = 0; ix < TERRAIN_STREAM_WINDOW; ix++) {
        const tx = ox - half + ix;
        const ty = oz - half + iz;
        if (tx < 0 || ty < 0 || tx >= MAP || ty >= MAP) continue;
        const t = w.tiles[ty]![tx]!;
        if (t.kind === "tree") {
          const dTree = Math.hypot(tx - px, ty - pz);
          const nearFade = 1 - smooth01(visibleHalf - 20, visibleHalf - 1.2, dTree);
          if (nearFade >= 0.05) {
          const resourceVisual = getVisibleResourceVisual(
            visibleResourceVisuals.current,
            resourceVisuals,
            w.seed,
            tx,
            ty,
            "tree",
          );
          const plantedId = w.plantedTimber?.[`${tx},${ty}`];
          const woodId = plantedId ?? resourceVisual.resourceId;
          const species = authoredTimberId(woodId, true);
          const batch = timberBatches.find(b => b.id === species);
          const customTimber = authoredTimberId(woodId, Boolean(species && timber[species] && batch?.trunk.current && batch?.crown.current && batch?.trunkGhost.current && batch?.crownGhost.current));
          const plantedVisual = plantedId && species ? RESOURCE_CATALOG[species].visual : null;
          if (woodId === "ghostwood" && !w.player.ghost) continue;
          if (resourceVisual.shape.kind !== "tree") throw new Error("tree tile resolved a non-tree visual");
          if (resourceVisual.family !== "broadleaf" && resourceVisual.family !== "conifer") {
            throw new Error("tree tile resolved a non-tree family");
          }
          const treeShape = resourceVisual.shape;
          const grow = treeGrow(tx, ty);
          const gy = groundY(w, tx, ty);
          const climate = biomeAt(tx, ty);
          const family = plantedVisual?.family;
          const climateShape = treeClimateShapeScale(family === "broadleaf" || family === "conifer" ? family : resourceVisual.family, climate);
          const trunkRadius = grow * climateShape.radius * treeShape.trunkRadius * nearFade;
          const trunkScaleY = grow * climateShape.height * treeShape.trunkHeight * nearFade;
          const crownRadius = grow * climateShape.crownRadius * treeShape.crownRadius * nearFade;
          const crownScaleY = grow * climateShape.height * treeShape.crownHeight * nearFade;
          const trunkH = TRUNK_H * trunkScaleY;
          const under =
            Math.hypot(tx - px, ty - pz) < UNDER * (climate === "jungle" ? 1.25 : 1) * Math.min(1.15, grow);
          const marked = w.player.intent.kind === "chop" && w.player.intent.tx === tx && w.player.intent.ty === ty;
          const strike = marked && !you?.path.length;
          const wobble = strike ? Math.sin(w.player.workT * 28) * 0.1 : 0;
          dummy.rotation.set(0, treeShape.yaw, wobble);
          dummy.position.set(tx, gy + trunkH * 0.5, ty);
          dummy.scale.set(trunkRadius, trunkScaleY, trunkRadius);
          dummy.updateMatrix();
          const trunkCol = marked ? COL_MARK_WOOD : pal.set(plantedVisual?.primary ?? resourceVisual.palette.primary);
          const customTrunk = under ? batch?.trunkGhost.current : batch?.trunk.current;
          const treeIndex = customTimber && batch ? claimTimberSlot(batch, under, { tx, ty }) : -1;
          if (customTimber) {
            customTrunk?.setMatrixAt(treeIndex, dummy.matrix);
            treeSway.current?.setRoot(customTrunk, treeIndex, tx, gy, ty);
            paint(customTrunk ?? null, treeIndex, trunkCol);
          }
          if (under) {
            tkg?.setMatrixAt(gi, customTimber ? HIDDEN_TIMBER : dummy.matrix);
            if (!customTimber) treeSway.current?.setRoot(tkg, gi, tx, gy, ty);
            paint(tkg, gi, trunkCol);
          } else {
            tk?.setMatrixAt(si, customTimber ? HIDDEN_TIMBER : dummy.matrix);
            if (!customTimber) treeSway.current?.setRoot(tk, si, tx, gy, ty);
            paint(tk, si, trunkCol);
          }
          dummy.position.set(tx, gy + trunkH + CANOPY_H * crownScaleY * treeShape.crownLift, ty);
          dummy.scale.set(crownRadius, crownScaleY, crownRadius);
          dummy.rotation.set(wobble * 0.6, treeShape.yaw, wobble);
          dummy.updateMatrix();
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          let leafCol = marked ? COL_MARK : pal.set(plantedVisual?.secondary ?? resourceVisual.palette.secondary);
          const local = lanternwoodInfluence(tx, ty);
          if (!marked) {
            leafCol.lerp(LW_LEAF, local * 0.55);
            leafCol = autumn.current?.tint(woodId, tx, ty, leafCol) ?? leafCol;
          }
          autumn.current?.crown(w, woodId, tx, gy + trunkH + CANOPY_H * crownScaleY * treeShape.crownLift, ty);
          // Additional rounded lobes are visual-only. Keep the original resource
          // mesh, pick mapping, ghostwood exclusion and under-canopy fade intact.
          if (!customTimber && local > 0 && !under && softCanopy.current) {
            for (let lobe = 0; lobe < 2; lobe++) {
              dummy.position.set(tx + (lobe === 0 ? -0.28 : 0.32) * crownRadius, gy + trunkH + CANOPY_H * crownScaleY * (lobe === 0 ? 0.18 : 0.37), ty + (lobe === 0 ? 0.12 : -0.12));
              dummy.scale.set(CANOPY_R * crownRadius * (lobe === 0 ? 0.88 : 0.68) * local, CANOPY_H * crownScaleY * 0.34 * local, CANOPY_R * crownRadius * 0.9 * local);
              dummy.rotation.set(0, treeShape.yaw + lobe, wobble);
              dummy.updateMatrix();
              softCanopy.current.setMatrixAt(li, dummy.matrix);
              treeSway.current?.setRoot(softCanopy.current, li, tx, gy, ty, true);
              softCanopy.current.setColorAt(li++, leafCol);
            }
            // Restore the unchanged resource matrix for gameplay picking below.
            dummy.position.set(tx, gy + trunkH + CANOPY_H * crownScaleY * treeShape.crownLift, ty);
            dummy.scale.set(crownRadius, crownScaleY, crownRadius);
            dummy.rotation.set(wobble * 0.6, treeShape.yaw, wobble);
            dummy.updateMatrix();
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
          }
          const customCrown = under ? batch?.crownGhost.current : batch?.crown.current;
          if (customTimber) {
            customCrown?.setMatrixAt(treeIndex, dummy.matrix);
            // Ghostwood crown contains unmasked wood as well as foliage. Keep its slow sway only.
            treeSway.current?.setRoot(customCrown, treeIndex, tx, gy, ty, batch?.id !== "ghostwood");
            paint(customCrown ?? null, treeIndex, leafCol);
          }
          if (under) {
            gh?.setMatrixAt(gi, customTimber ? HIDDEN_TIMBER : dummy.matrix);
            if (!customTimber) treeSway.current?.setRoot(gh, gi, tx, gy, ty, true);
            paint(gh, gi, leafCol);
            ghostAt.current[gi] = { tx, ty };
            gi++;
          } else {
            cn?.setMatrixAt(si, customTimber ? HIDDEN_TIMBER : dummy.matrix);
            if (!customTimber) treeSway.current?.setRoot(cn, si, tx, gy, ty, true);
            paint(cn, si, leafCol);
            solidAt.current[si] = { tx, ty };
            si++;
          }
          }
        }
        if (t.kind === "rock" && rk && Math.hypot(tx - px, ty - pz) < visibleHalf - 2) {
          const resourceVisual = getVisibleResourceVisual(
            visibleResourceVisuals.current,
            resourceVisuals,
            w.seed,
            tx,
            ty,
            "rock",
          );
          if (resourceVisual.shape.kind !== "rock") throw new Error("rock tile resolved a non-rock visual");
          const rockShape = resourceVisual.shape;
          const marked = w.player.intent.kind === "mine" && w.player.intent.tx === tx && w.player.intent.ty === ty;
          const strike = marked && !you?.path.length;
          dummy.rotation.set(
            rockShape.tiltX + (strike ? Math.sin(w.player.workT * 32) * 0.08 : 0),
            rockShape.yaw,
            rockShape.tiltZ + (strike ? 0.05 : 0),
          );
          dummy.position.set(tx, groundY(w, tx, ty) + 0.42 * rockShape.height * 0.55, ty);
          dummy.scale.set(rockShape.width, rockShape.height, rockShape.depth);
          dummy.updateMatrix();
          dummy.rotation.set(0, 0, 0);
          rk.setMatrixAt(ri, dummy.matrix);
          if (ar && fieldProps) {
            seatFieldRockMatrix(fieldProps.field_rock, dummy.matrix, groundY(w, tx, ty));
            ar.setMatrixAt(ri, dummy.matrix);
          }
          paint(
            rk,
            ri,
            marked
              ? COL_MARK
              : pal.set(rockShape.tiltX > 0 ? resourceVisual.palette.secondary : resourceVisual.palette.primary),
          );
          paint(
            ar,
            ri,
            marked
              ? COL_MARK
              : pal.set(rockShape.tiltX > 0 ? resourceVisual.palette.secondary : resourceVisual.palette.primary),
          );
          rockAt.current[ri] = { tx, ty };
          ri++;
        }
        const wooded = t.kind === "tree";
        const open = t.kind === "grass" || t.kind === "sand" || t.kind === "snow" || t.kind === "marsh";
        if ((wooded || open) && !blocked(w, tx, ty) && Math.hypot(tx - px, ty - pz) < visibleHalf - 3
          && (floraRollEligible(wooded, hash2(tx, ty, w.seed + (wooded ? 51 : 41))) || inRuins(tx, ty))) {
          const climate = biomeAt(tx, ty);
          const roll = hash2(tx, ty, w.seed + 41);
          let flora = -1;
          if (wooded) flora = hash2(tx, ty, w.seed + 51) < (climate === "tundra" ? 0.08 : climate === "taiga" ? 0.1 : 0.14) ? 0 : -1;
          else if (climate === "tundra") flora = roll < 0.012 ? 3 : -1;
          else if (climate === "taiga") flora = roll < 0.016 ? 0 : roll < 0.022 ? 3 : -1;
          else if (climate === "fen") flora = roll < 0.028 ? 3 : roll < 0.034 ? 0 : -1;
          else if (climate === "jungle") flora = roll < 0.018 ? 0 : roll < 0.03 ? 2 : roll < 0.04 ? 1 : roll < 0.05 ? 3 : -1;
          else if (climate === "desert" || t.kind === "sand") flora = roll < 0.01 ? 0 : -1;
          else if (roll < 0.011) flora = 0;
          else if (roll < 0.019) flora = 1;
          else if (roll < 0.025) flora = 2;
          else if (roll < 0.031) flora = 3;
          if (flora >= 0) {
            if (inRuins(tx, ty)) flora = ruinsThornInstead(flora);
            const gy = groundY(w, tx, ty);
            const jx = (hash2(tx, ty, w.seed + 71) - 0.5) * (wooded ? 0.72 : 0.52);
            const jz = (hash2(tx, ty, w.seed + 91) - 0.5) * (wooded ? 0.72 : 0.52);
            const grow = 0.72 + hash2(tx, ty, w.seed + 5) * 0.5;
            dummy.rotation.set(0, hash2(tx, ty, w.seed + 8) * Math.PI * 2, 0);
            if (flora === 0 && shi < FLORA && shb) {
              dummy.position.set(tx + jx, gy + 0.22 * grow, ty + jz);
              dummy.scale.set(grow, grow, grow);
              dummy.updateMatrix();
              shb.setMatrixAt(shi, dummy.matrix);
              paint(shb, shi, climate === "desert" || inRuins(tx, ty) ? COL_THORN : hash2(tx, ty, w.seed + 3) > 0.5 ? COL_SHRUB_2 : COL_SHRUB);
              shi++;
            } else if (flora === 1 && fli < FLORA && flw) {
              dummy.position.set(tx + jx, gy + 0.14, ty + jz);
              dummy.scale.set(grow * 0.9, grow * 0.9, grow * 0.9);
              dummy.updateMatrix();
              const hue = hash2(tx, ty, w.seed + 11);
              paint(flw, fli, hue < 0.34 ? COL_FLOWER_RUST : hue < 0.67 ? COL_FLOWER_GOLD : COL_FLOWER_PALE);
              flw.setMatrixAt(fli, dummy.matrix);
              fli++;
            } else if (flora === 2 && sai < FLORA && sap) {
              dummy.position.set(tx + jx, gy + 0.52 * grow, ty + jz);
              dummy.scale.set(grow, grow, grow);
              dummy.updateMatrix();
              sap.setMatrixAt(sai, dummy.matrix);
              paint(sap, sai, COL_SAPLING);
              sai++;
            } else if (flora === 3 && tui < FLORA && tft) {
              dummy.position.set(tx + jx, gy + 0.16 * grow, ty + jz);
              dummy.scale.set(grow * 0.85, grow, grow * 0.85);
              dummy.updateMatrix();
              tft.setMatrixAt(tui, dummy.matrix);
              paint(tft, tui, COL_TUFT);
              tui++;
            }
            dummy.rotation.set(0, 0, 0);
          } else if (inRuins(tx, ty) && ruinsExtraThorn(wooded, roll) && shi < FLORA && shb) {
            const gy = groundY(w, tx, ty);
            const grow = 0.85 + hash2(tx, ty, w.seed + 5) * 0.55;
            dummy.rotation.set(0, hash2(tx, ty, w.seed + 8) * Math.PI * 2, 0);
            dummy.position.set(tx + (hash2(tx, ty, w.seed + 71) - 0.5) * 0.52, gy + 0.24 * grow, ty + (hash2(tx, ty, w.seed + 91) - 0.5) * 0.52);
            dummy.scale.set(grow, grow * 1.12, grow);
            dummy.updateMatrix();
            shb.setMatrixAt(shi, dummy.matrix);
            paint(shb, shi, COL_THORN);
            shi++;
            dummy.rotation.set(0, 0, 0);
          }
        }
      }
    }
    hideRest(tk, si, count);
    finishTimberBatches(timberBatches);
    treeSway.current?.flush();
    autumn.current?.flush();
    hideRest(tkg, gi, count);
    if (softCanopy.current) {
      softCanopy.current.count = li;
      softCanopy.current.instanceMatrix.needsUpdate = true;
      if (softCanopy.current.instanceColor) softCanopy.current.instanceColor.needsUpdate = true;
    }
    hideRest(cn, si, count);
    hideRest(gh, gi, count);
    // A rejected/asynchronous timber load can restore primitives after their
    // bounds were cached at the hidden pool. Rebuild on the next actual ray,
    // using the existing chunk update cadence rather than scanning per frame.
    for (const mesh of [tk, tkg, cn, gh]) {
      if (mesh) mesh.boundingSphere = null;
    }
    hideRest(rk, ri, count);
    if (ar) {
      ar.count = ri;
      ar.instanceMatrix.needsUpdate = true;
      if (ar.instanceColor) ar.instanceColor.needsUpdate = true;
    }
    hideRest(shb, shi, FLORA);
    hideRest(flw, fli, FLORA);
    hideRest(sap, sai, FLORA);
    hideRest(tft, tui, FLORA);
    if (tk?.instanceColor) tk.instanceColor.needsUpdate = true;
    if (tkg?.instanceColor) tkg.instanceColor.needsUpdate = true;
    if (cn?.instanceColor) cn.instanceColor.needsUpdate = true;
    if (gh?.instanceColor) gh.instanceColor.needsUpdate = true;
    if (rk?.instanceColor) rk.instanceColor.needsUpdate = true;
    if (shb?.instanceColor) shb.instanceColor.needsUpdate = true;
    if (flw?.instanceColor) flw.instanceColor.needsUpdate = true;
    if (sap?.instanceColor) sap.instanceColor.needsUpdate = true;
    if (tft?.instanceColor) tft.instanceColor.needsUpdate = true;
    }
    autumn.current?.update(w, px, pz, delta);
  });

  function fromEvent(e: ThreeEvent<PointerEvent>) {
    return { tx: Math.round(e.point.x), ty: Math.round(e.point.z) };
  }

  function tileOf(e: ThreeEvent<PointerEvent>, map?: MutableRefObject<{ tx: number; ty: number }[]>) {
    const mapped = map && e.instanceId != null ? map.current[e.instanceId] : null;
    return mapped ?? fromEvent(e);
  }

  function onDown(e: ThreeEvent<PointerEvent>, map?: MutableRefObject<{ tx: number; ty: number }[]>) {
    e.stopPropagation();
    const t = tileOf(e, map);
    if (e.button === 0 && (ghostwoodTouch(e, t) || houseTouch(e, t) || worldTouch(e, t))) return;
    if (e.button === 2) hitAt(t.tx, t.ty, e.clientX, e.clientY);
    else if (e.button === 0 && useGame.getState().phase === "playing") leftAt(t.tx, t.ty);
  }

  function onMove(e: ThreeEvent<PointerEvent>, map?: MutableRefObject<{ tx: number; ty: number }[]>) {
    if (!useGame.getState().buildKind) return;
    const t = tileOf(e, map);
    hoverAt(t.tx, t.ty);
  }

  function onUp(e: ThreeEvent<PointerEvent>, map?: MutableRefObject<{ tx: number; ty: number }[]>) {
    if (e.button !== 0) return;
    if (!useGame.getState().buildKind) return;
    e.stopPropagation();
    const t = tileOf(e, map);
    liftAt(t.tx, t.ty);
  }

  function pickMap(map: MutableRefObject<{ tx: number; ty: number }[]>) {
    return {
      onPointerDown: (e: ThreeEvent<PointerEvent>) => onDown(e, map),
      onPointerMove: (e: ThreeEvent<PointerEvent>) => onMove(e, map),
      onPointerUp: (e: ThreeEvent<PointerEvent>) => onUp(e, map),
    };
  }

  return (
    <group>
      <mesh
        geometry={geo}
        castShadow
        receiveShadow
        frustumCulled={false}
        onPointerDown={(e) => onDown(e)}
        onPointerMove={(e) => onMove(e)}
        onPointerUp={(e) => onUp(e)}
      >
        <GroundMaterial />
      </mesh>
      <PondGrass />
      <MeadowTufts />
      <MeadowFireflies />
      <ColabWave2Props />
      <group ref={autumnGroup} dispose={null} />
      {/* Canonical deck picking remains available even if the decorative download fails. */}
      <mesh name="reedwake-deck-pick" position={[REEDWAKE_BRIDGE.x, REEDWAKE_BRIDGE.deckY, REEDWAKE_BRIDGE.z]} rotation={[-Math.PI / 2, 0, 0]} onPointerDown={(e) => onDown(e)} onPointerMove={(e) => onMove(e)} onPointerUp={(e) => onUp(e)}>
        <planeGeometry args={[7, 3]} />
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </mesh>
      {timberBatches.map(batch => {
        const geometry = timber[batch.id];
        if (!geometry) return null;
        const kkGeo = kaykitTimber ? kayKitGeoForSpecies(kaykitTimber, batch.id) : null;
        return <group key={batch.id} dispose={null}>
          <instancedMesh name={`harvestable-${batch.id}-trunks`} ref={batch.trunk} args={[geometry.trunk, undefined, count]} count={0} visible={!kkGeo} castShadow receiveShadow frustumCulled={false} {...pickMap(batch.solidAt)}>
            <meshStandardMaterial vertexColors={Boolean(geometry.trunk.getAttribute("color"))} roughness={0.95} flatShading bumpMap={getClayBumpTexture() ?? undefined} bumpScale={0.05} />
          </instancedMesh>
          <instancedMesh name={`harvestable-${batch.id}-crowns`} ref={batch.crown} args={[kkGeo ?? geometry.crown, undefined, count]} count={0} castShadow receiveShadow frustumCulled={false} {...pickMap(batch.solidAt)}>
            <meshStandardMaterial
              vertexColors={!kkGeo && Boolean(geometry.crown.getAttribute("color"))}
              map={kkGeo ? (kaykitTimber?.map ?? undefined) : undefined}
              roughness={0.95}
              flatShading
              bumpMap={getClayBumpTexture() ?? undefined}
              bumpScale={0.036}
            />
          </instancedMesh>
          <instancedMesh name={`harvestable-${batch.id}-trunks-faded`} ref={batch.trunkGhost} args={[geometry.trunk, undefined, count]} count={0} visible={!kkGeo} frustumCulled={false} {...pickMap(batch.ghostAt)}>
            <meshStandardMaterial vertexColors={Boolean(geometry.trunk.getAttribute("color"))} roughness={0.94} transparent opacity={0.2} depthWrite={false} />
          </instancedMesh>
          <instancedMesh name={`harvestable-${batch.id}-crowns-faded`} ref={batch.crownGhost} args={[kkGeo ?? geometry.crown, undefined, count]} count={0} frustumCulled={false} {...pickMap(batch.ghostAt)}>
            <meshStandardMaterial
              vertexColors={!kkGeo && Boolean(geometry.crown.getAttribute("color"))}
              map={kkGeo ? (kaykitTimber?.map ?? undefined) : undefined}
              roughness={0.95}
              flatShading
              transparent
              opacity={0.2}
              depthWrite={false}
            />
          </instancedMesh>
        </group>;
      })}
      <instancedMesh
        ref={trunks}
        args={[undefined, undefined, count]}
        castShadow
        frustumCulled={false}
        {...pickMap(solidAt)}
      >
        <cylinderGeometry args={[0.1, 0.14, TRUNK_H, 5]} />
        <meshStandardMaterial color="#ffffff" roughness={0.95} flatShading bumpMap={getClayBumpTexture() ?? undefined} bumpScale={0.05} />
      </instancedMesh>
      <instancedMesh name="lanternwood-soft-canopies" ref={softCanopy} args={[undefined, undefined, count * 2]} castShadow receiveShadow frustumCulled={false} raycast={noArtRaycast}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={0.96} bumpMap={getClayBumpTexture() ?? undefined} bumpScale={0.032} />
      </instancedMesh>
      <instancedMesh
        ref={canopy}
        args={[undefined, undefined, count]}
        castShadow
        receiveShadow
        frustumCulled={false}
        {...pickMap(solidAt)}
      >
        <coneGeometry args={[CANOPY_R, CANOPY_H, 5]} />
        <meshStandardMaterial color="#ffffff" roughness={0.96} bumpMap={getClayBumpTexture() ?? undefined} bumpScale={0.032} />
      </instancedMesh>
      <instancedMesh
        ref={trunksGhost}
        args={[undefined, undefined, count]}
        frustumCulled={false}
        {...pickMap(ghostAt)}
      >
        <cylinderGeometry args={[0.1, 0.14, TRUNK_H, 5]} />
        <meshStandardMaterial color="#ffffff" roughness={0.94} transparent opacity={0.2} depthWrite={false} />
      </instancedMesh>
      <instancedMesh
        ref={canopyGhost}
        args={[undefined, undefined, count]}
        frustumCulled={false}
        {...pickMap(ghostAt)}
      >
        <coneGeometry args={[CANOPY_R, CANOPY_H, 5]} />
        <meshStandardMaterial color="#ffffff" roughness={0.95} transparent opacity={0.2} depthWrite={false} />
      </instancedMesh>
      <instancedMesh
        ref={rocks}
        args={[undefined, undefined, count]}
        castShadow={!fieldProps}
        frustumCulled={false}
        {...pickMap(rockAt)}
      >
        <dodecahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} colorWrite={!fieldProps} depthWrite={!fieldProps} />
      </instancedMesh>
      {fieldProps && <instancedMesh name="authored-field-rocks" ref={authoredRocks} args={[fieldProps.field_rock, undefined, count]} castShadow frustumCulled={false} raycast={noArtRaycast} dispose={null}>
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.94} />
      </instancedMesh>}
      <instancedMesh ref={shrubs} args={[undefined, undefined, FLORA]} castShadow frustumCulled={false} raycast={() => {}}>
        <boxGeometry args={[0.42, 0.4, 0.36]} />
        <meshStandardMaterial color="#ffffff" roughness={0.96} />
      </instancedMesh>
      <instancedMesh ref={flowers} args={[undefined, undefined, FLORA]} frustumCulled={false} raycast={() => {}}>
        <boxGeometry args={[0.14, 0.1, 0.14]} />
        <meshStandardMaterial color="#ffffff" roughness={0.7} />
      </instancedMesh>
      <instancedMesh ref={saplings} args={[undefined, undefined, FLORA]} castShadow frustumCulled={false} raycast={() => {}}>
        <coneGeometry args={[0.32, 1.05, 4]} />
        <meshStandardMaterial color="#ffffff" roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={tufts} args={[undefined, undefined, FLORA]} frustumCulled={false} raycast={() => {}}>
        <boxGeometry args={[0.1, 0.32, 0.1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.96} />
      </instancedMesh>
    </group>
  );
}

const HORIZON = 400;
const HSEGS = 50;
const HVERTS = HSEGS + 1;
const HCOUNT = HVERTS * HVERTS;
const HSTEP = HORIZON / HSEGS;
const FAR_TREES = 2200;
const FAR_STEP = 3;
const MID_BAND = 110;
const COL_FAR = new THREE.Color("#2a3828");

type FarStock = { tx: number; ty: number; grow: number };

function align(v: number, step: number) {
  return Math.ceil(v / step) * step;
}

export function Horizon({ treeReduction }: { treeReduction: HorizonTreeReduction }) {
  const far = useRef<THREE.InstancedMesh>(null);
  const origin = useRef({ x: COURT.tx, z: COURT.ty, rev: -1, treeReduction: -1 });
  const horizonWorld = useRef<World | null>(null);
  const farTreeLimit = Math.floor(FAR_TREES * (1 - treeReduction / 100));
  const lastFarUpdate = useRef<readonly unknown[] | null>(null);
  const stock = useRef<FarStock[]>([]);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(HCOUNT * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(HCOUNT * 3), 3));
    g.setAttribute("cover", new THREE.BufferAttribute(new Float32Array(HCOUNT * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(HCOUNT * 3), 3));
    const index: number[] = [];
    for (let j = 0; j < HSEGS; j++) {
      for (let i = 0; i < HSEGS; i++) {
        const a = j * HVERTS + i;
        const b = a + 1;
        const c = a + HVERTS;
        const d = c + 1;
        index.push(a, c, b, b, c, d);
      }
    }
    g.setIndex(index);
    return g;
  }, []);

  useFrame(() => {
    const w = getWorld();
    const you = w.people.find((p) => p.isPlayer);
    const ox = terrainStreamOrigin(you?.x ?? COURT.tx);
    const oz = terrainStreamOrigin(you?.z ?? COURT.ty);
    const px = you?.x ?? ox;
    const pz = you?.z ?? oz;
    const rev = w.landRev ?? 0;
    const half = HORIZON / 2;
    const halfV = VIEW / 2;
    if (
      horizonWorld.current !== w ||
      origin.current.x !== ox ||
      origin.current.z !== oz ||
      origin.current.rev !== rev ||
      origin.current.treeReduction !== treeReduction
    ) {
      horizonWorld.current = w;
      origin.current = { x: ox, z: oz, rev, treeReduction };
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const col = geo.attributes.color as THREE.BufferAttribute;
      const cov = geo.attributes.cover as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const car = col.array as Float32Array;
      const karr = cov.array as Float32Array;
      for (let iz = 0; iz < HVERTS; iz++) {
        for (let ix = 0; ix < HVERTS; ix++) {
          const wx = ox - half + ix * HSTEP;
          const wz = oz - half + iz * HSTEP;
          const i = (iz * HVERTS + ix) * 3;
          const dist = Math.hypot(wx - ox, wz - oz);
          const hole = dist < VIEW / 2 - 26;
          const off = wx < 0 || wz < 0 || wx >= MAP || wz >= MAP;
          arr[i] = wx;
          arr[i + 1] = hole || off ? -8 : horizonSurfaceY(w, wx, wz, dist);
          arr[i + 2] = wz;
          if (off) {
            // Past the map's edge the skirt wears the sky's own haze, so the
            // world melts into the distance instead of a dark wall.
            pal.copy(skyTone.haze);
            karr[i] = 0;
            karr[i + 1] = 0;
            karr[i + 2] = 0;
          } else {
            const weights = biomeWeights(wx, wz);
            colorAt(w, wx, wz, pal, weights);
            coverAt(w, wx, wz, karr, i, weights);
          }
          car[i] = pal.r;
          car[i + 1] = pal.g;
          car[i + 2] = pal.b;
        }
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
      cov.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();

      const next: FarStock[] = [];
      const pushTree = (tx: number, ty: number) => {
        if (next.length >= FAR_TREES) return;
        if (tx < 0 || ty < 0 || tx >= MAP || ty >= MAP) return;
        if (w.tiles[ty]?.[tx]?.kind !== "tree") return;
        next.push({ tx, ty, grow: 0.7 + hash2(tx, ty, w.seed + 5) * 0.55 });
      };
      for (let ty = oz - MID_BAND; ty <= oz + MID_BAND && next.length < FAR_TREES; ty++) {
        for (let tx = ox - MID_BAND; tx <= ox + MID_BAND && next.length < FAR_TREES; tx++) {
          const d = Math.hypot(tx - ox, ty - oz);
          if (d < halfV - 14 || d > MID_BAND) continue;
          pushTree(tx, ty);
        }
      }
      const x0 = align(ox - half, FAR_STEP);
      const z0 = align(oz - half, FAR_STEP);
      for (let ty = z0; ty <= oz + half && next.length < FAR_TREES; ty += FAR_STEP) {
        for (let tx = x0; tx <= ox + half && next.length < FAR_TREES; tx += FAR_STEP) {
          const d = Math.hypot(tx - ox, ty - oz);
          if (d <= MID_BAND || d > half - 2) continue;
          pushTree(tx, ty);
        }
      }
      stock.current = thinHorizonTrees(next, treeReduction, (tree) => hash2(tree.tx, tree.ty, w.seed + 901));
      if (far.current) {
        far.current.userData.stockCount = stock.current.length;
        far.current.userData.candidateCount = next.length;
        far.current.userData.limit = farTreeLimit;
      }
    }

    const mesh = far.current;
    ensureColor(mesh, FAR_TREES);
    if (!mesh) return;
    const updateKey = [w, w.tiles, rev, w.seed, px, pz, stock.current, mesh, farTreeLimit, mesh.instanceMatrix, mesh.instanceColor];
    if (sameHorizonUpdateKey(lastFarUpdate.current, updateKey)) return;
    lastFarUpdate.current = updateKey;
    let fi = 0;
    if (mesh) {
      for (const t of stock.current) {
        if (fi >= farTreeLimit) break;
        const d = Math.hypot(t.tx - px, t.ty - pz);
        const lod = smooth01(halfV - 20, halfV + 10, d);
        const rim = 1 - smooth01(half - 55, half - 6, d);
        const fade = lod * rim;
        if (fade < 0.04) continue;
        const lift = 1 + Math.max(0, d - 50) / 320 * 0.5;
        const gy = groundY(w, t.tx, t.ty) * lift;
        dummy.position.set(t.tx, gy + CANOPY_H * t.grow * 0.42 * fade, t.ty);
        dummy.scale.set(t.grow * 1.05 * fade, t.grow * 1.15 * fade, t.grow * 1.05 * fade);
        dummy.updateMatrix();
        mesh.setMatrixAt(fi, dummy.matrix);
        pal.copy(COL_FAR).lerp(COL_CANOPY, 1 - smooth01(halfV + 6, 110, d));
        paint(mesh, fi, pal);
        fi++;
      }
    }
    if (mesh) {
      mesh.count = fi;
      mesh.userData.limit = farTreeLimit;
      mesh.userData.stockCount = stock.current.length;
    }
    if (mesh?.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      <mesh geometry={geo} frustumCulled={false} raycast={() => {}}>
        <GroundMaterial far />
      </mesh>
      <instancedMesh name="far-horizon-trees" ref={far} args={[undefined, undefined, FAR_TREES]} frustumCulled={false} raycast={() => {}}>
        <coneGeometry args={[1.05, 2.4, 4]} />
        <meshStandardMaterial color="#ffffff" roughness={0.96} />
      </instancedMesh>
    </group>
  );
}
