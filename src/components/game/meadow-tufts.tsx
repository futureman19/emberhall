import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  ConeGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Vector2,
} from "three";
import { COURT } from "@/game/atlas";
import { getWorld } from "@/game/live";
import type { World } from "@/game/types";
import {
  createGrassSpeciesGeometry,
  GRASS_SPECIES,
  GRASS_SPECIES_COUNT,
  MAX_MEADOW_FLOWERS,
  MAX_SPECIES_INSTANCES,
  MEADOW_CELL_STEP,
  MEADOW_STREAM_RADIUS,
  populateMeadowSpeciesAroundPlayer,
} from "./meadow-tufts-data";

const NO_PICK = () => {};

export function MeadowTufts() {
  const speciesRefs = useRef<(InstancedMesh | null)[]>(new Array(GRASS_SPECIES_COUNT).fill(null));
  const flowerRef = useRef<InstancedMesh>(null);
  const speciesResources = useMemo(
    () =>
      GRASS_SPECIES.map((sp, idx) => {
        const geo = createGrassSpeciesGeometry(idx);
        const ph = new InstancedBufferAttribute(new Float32Array(MAX_SPECIES_INSTANCES), 1);
        geo.setAttribute("meadowPhase", ph);
        return { id: sp.id, geo, phases: ph };
      }),
    [],
  );
  const flowerGeo = useMemo(() => new ConeGeometry(0.085, 0.2, 5), []);

  const uniforms = useMemo(
    () => ({
      uWindTime: { value: 0 },
      uPlayerCenter: { value: new Vector2(COURT.tx, COURT.ty) },
      uFadeStart: { value: MEADOW_STREAM_RADIUS - 7.5 },
      uFadeEnd: { value: MEADOW_STREAM_RADIUS - 0.5 },
    }),
    [],
  );

  const tuftMat = useMemo(() => {
    const mat = new MeshStandardMaterial({
      color: "#ffffff",
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
      side: DoubleSide,
    });
    mat.name = "emberhall-world-meadow-grass";
    mat.userData.meadowWind = uniforms;
    mat.customProgramCacheKey = () => "emberhall-meadow-curved-grass-v3";
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = uniforms.uWindTime;
      shader.uniforms.uPlayerCenter = uniforms.uPlayerCenter;
      shader.uniforms.uFadeStart = uniforms.uFadeStart;
      shader.uniforms.uFadeEnd = uniforms.uFadeEnd;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
uniform float uWindTime;
uniform vec2 uPlayerCenter;
uniform float uFadeStart;
uniform float uFadeEnd;
attribute float meadowPhase;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
vec2 rootXZ = instanceMatrix[3].xz;
vec2 fromPlayer = rootXZ - uPlayerCenter;
float distToPlayer = length(fromPlayer);
float ringVis = 1.0 - smoothstep(uFadeStart, uFadeEnd, distToPlayer);
float tip = clamp(position.y / 0.78, 0.0, 1.0);
float gust = 0.55 + 0.45 * sin(uWindTime * 0.85 - rootXZ.x * 0.38 - rootXZ.y * 0.29);
vec2 worldWind = vec2(
  0.06 + 0.14 * gust + 0.045 * sin(uWindTime * 2.1 + meadowPhase),
  0.025 + 0.055 * cos(uWindTime * 1.55 - rootXZ.x * 0.24 + rootXZ.y * 0.33 + meadowPhase)
);
// Player walk-through bend: radially part and gently flatten blades underfoot
float walkZone = 1.0 - smoothstep(0.18, 1.18, distToPlayer);
vec2 pushDir = distToPlayer > 0.001 ? (fromPlayer / distToPlayer) : vec2(1.0, 0.0);
vec2 worldPush = pushDir * (walkZone * 0.58);
vec2 totalWorldBend = worldWind + worldPush;
vec2 localBend = vec2(
  dot(totalWorldBend, normalize(instanceMatrix[0].xz)),
  dot(totalWorldBend, normalize(instanceMatrix[2].xz))
);
transformed.xz += localBend * (tip * tip);
transformed.y *= (1.0 - walkZone * 0.42 * tip);
transformed *= ringVis;`,
        );
    };
    return mat;
  }, [uniforms]);

  const flowerMat = useMemo(
    () => new MeshStandardMaterial({ color: "#ffffff", roughness: 0.7, emissive: "#221a08", emissiveIntensity: 0.15 }),
    [],
  );

  const streamState = useRef<{
    world: World | null;
    tiles: World["tiles"] | null;
    seed: number;
    rev: number;
    cellX: number;
    cellZ: number;
    occHash: number;
    poll: number;
  }>({
    world: null,
    tiles: null,
    seed: -1,
    rev: -1,
    cellX: Number.NaN,
    cellZ: Number.NaN,
    occHash: -1,
    poll: 0,
  });

  useEffect(() => {
    return () => {
      for (const r of speciesResources) r.geo.dispose();
      flowerGeo.dispose();
      tuftMat.dispose();
      flowerMat.dispose();
    };
  }, [speciesResources, flowerGeo, tuftMat, flowerMat]);

  useFrame((_, delta) => {
    const flowers = flowerRef.current;
    if (!flowers || !speciesRefs.current[0]) return;
    const w = getWorld();
    const you = w.people.find((p) => p.isPlayer);
    const px = you?.x ?? COURT.tx;
    const pz = you?.z ?? COURT.ty;
    uniforms.uPlayerCenter.value.set(px, pz);
    if (Number.isFinite(delta)) {
      uniforms.uWindTime.value += Math.max(0, Math.min(delta, 0.05));
    }

    const cellX = Math.round(px / MEADOW_CELL_STEP) * MEADOW_CELL_STEP;
    const cellZ = Math.round(pz / MEADOW_CELL_STEP) * MEADOW_CELL_STEP;
    const st = streamState.current;
    st.poll += Number.isFinite(delta) ? Math.max(0, Math.min(delta, 0.25)) : 0;

    let occHash = st.occHash;
    if (st.poll >= 0.25 || st.world !== w) {
      st.poll = 0;
      occHash =
        (w.buildings?.length ?? 0) * 131 +
        (w.placedObjects?.length ?? 0) * 37 +
        (w.plots?.length ?? 0) * 17 +
        (w.campfires?.length ?? 0) * 7 +
        (w.saplings?.length ?? 0) * 3;
    }

    if (
      st.world !== w ||
      st.tiles !== w.tiles ||
      st.seed !== w.seed ||
      st.rev !== (w.landRev ?? 0) ||
      st.cellX !== cellX ||
      st.cellZ !== cellZ ||
      st.occHash !== occHash
    ) {
      populateMeadowSpeciesAroundPlayer(
        w,
        px,
        pz,
        speciesRefs.current,
        speciesResources.map((r) => r.phases),
        flowers,
      );
      st.world = w;
      st.tiles = w.tiles;
      st.seed = w.seed;
      st.rev = w.landRev ?? 0;
      st.cellX = cellX;
      st.cellZ = cellZ;
      st.occHash = occHash;
    }
  });

  return (
    <group name="world-meadow-curved-grass">
      {speciesResources.map((r, idx) => (
        <instancedMesh
          key={r.id}
          name={`world-meadow-grass-${r.id}`}
          ref={(el) => {
            speciesRefs.current[idx] = el;
          }}
          args={[r.geo, tuftMat, MAX_SPECIES_INSTANCES]}
          count={0}
          frustumCulled={false}
          raycast={NO_PICK}
          receiveShadow
        />
      ))}
      <instancedMesh
        name="world-meadow-wildflowers"
        ref={flowerRef}
        args={[flowerGeo, flowerMat, MAX_MEADOW_FLOWERS]}
        count={0}
        frustumCulled={false}
        raycast={NO_PICK}
      />
    </group>
  );
}
