// Lightweight instanced seasonal atmosphere particles:
// - Fall: drifting warm amber/russet/gold autumn leaves
// - Winter: gentle falling snowflakes
// - Spring: inactive (butterflies & rain carry the mood)

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { COURT } from "@/game/atlas";
import { inEmberdeep } from "@/game/emberdeep";
import { isPhoneBrowser } from "@/game/graphics-settings";
import { getWorld } from "@/game/live";
import { effectsReduced } from "./effects-preference";
import { useCurrentSeason } from "./seasonal-timber";

const DUMMY = new THREE.Object3D();
const COLOR = new THREE.Color();
const FALL_COLORS = ["#d98a2b", "#c95328", "#e8b94a", "#a34322"];

export function SeasonalParticles() {
  const season = useCurrentSeason();
  const phone = useMemo(() => isPhoneBrowser(), []);
  const maxCount = phone ? 80 : 200;
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const seeds = useMemo(
    () =>
      Array.from({ length: maxCount }, (_, i) => ({
        ox: ((i * 73.13) % 32) - 16,
        oz: ((i * 41.77) % 32) - 16,
        phase: i * 1.37,
        speed: 0.75 + ((i * 19) % 10) * 0.08,
        col: FALL_COLORS[i % FALL_COLORS.length]!,
      })),
    [maxCount],
  );

  const geo = useMemo(() => new THREE.IcosahedronGeometry(1, 0), []);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    for (let i = 0; i < maxCount; i++) {
      COLOR.set(season === "winter" ? "#eef6ff" : seeds[i]!.col);
      mesh.setColorAt(i, COLOR);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [season, maxCount, seeds]);

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (season === "spring" || effectsReduced()) {
      mesh.count = 0;
      return;
    }
    const w = getWorld();
    const p = w.people.find((x) => x.isPlayer);
    const px = p?.x ?? COURT.tx;
    const pz = p?.z ?? COURT.ty;
    if (inEmberdeep(px, pz)) {
      mesh.count = 0;
      return;
    }

    const activeCount = season === "winter" ? maxCount : Math.floor(maxCount * 0.7);
    const t = state.clock.elapsedTime;
    const isWinter = season === "winter";

    for (let i = 0; i < activeCount; i++) {
      const s = seeds[i]!;
      const fallH = 12.0;
      const y = fallH - ((t * s.speed * (isWinter ? 1.45 : 1.05) + s.phase * 2.3) % fallH);
      const sway = isWinter ? 0.55 : 1.15;
      const x = px + s.ox + Math.sin(t * 0.9 + s.phase) * sway;
      const z = pz + s.oz + Math.cos(t * 0.75 + s.phase) * sway;
      DUMMY.position.set(x, y + 0.5, z);
      if (isWinter) {
        DUMMY.rotation.set(0, 0, 0);
        DUMMY.scale.set(0.055, 0.055, 0.055);
      } else {
        DUMMY.rotation.set(t * 1.8 + s.phase, t * 1.4 + s.phase, t * 2.1);
        DUMMY.scale.set(0.11, 0.025, 0.075);
      }
      DUMMY.updateMatrix();
      mesh.setMatrixAt(i, DUMMY.matrix);
    }
    mesh.count = activeCount;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      name="seasonal-particles"
      ref={meshRef}
      args={[geo, mat, maxCount]}
      frustumCulled={false}
      raycast={() => null}
    />
  );
}
