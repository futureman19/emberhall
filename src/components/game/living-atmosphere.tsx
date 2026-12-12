import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BoxGeometry,
  Color,
  DodecahedronGeometry,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
} from "three";
import { COURT } from "@/game/atlas";
import { groundY } from "@/game/height";
import { getWorld } from "@/game/live";
import { playBiomeAmbientCue, playFootstepSfx } from "@/game/soundscape";

const POLLEN_COUNT = 84;
const FIREFLY_COUNT = 52;
const WIND_COUNT = 12;
const SMOKE_COUNT = 36;
const NO_PICK = () => {};

/**
 * Living World Atmosphere + Dynamic Soundscape:
 * - Sunlit drifting pollen & falling leaves
 * - Dusk/night golden glowing fireflies
 * - Stylized gossamer wind streaks
 * - Warm rising chimney smoke over nearby buildings
 * - Stride-timed surface-aware footsteps & gentle biome ambient audio
 */
export function LivingAtmosphere() {
  const pollenRef = useRef<InstancedMesh>(null);
  const fireflyRef = useRef<InstancedMesh>(null);
  const windRef = useRef<InstancedMesh>(null);
  const smokeRef = useRef<InstancedMesh>(null);

  const pollenGeo = useMemo(() => new BoxGeometry(0.055, 0.025, 0.055), []);
  const fireflyGeo = useMemo(() => new DodecahedronGeometry(0.045, 0), []);
  const windGeo = useMemo(() => new PlaneGeometry(1.4, 0.035), []);
  const smokeGeo = useMemo(() => new DodecahedronGeometry(0.18, 0), []);

  const pollenMat = useMemo(
    () => new MeshBasicMaterial({ color: "#f6e7a8", transparent: true, opacity: 0.72, depthWrite: false }),
    [],
  );
  const fireflyMat = useMemo(
    () =>
      new MeshStandardMaterial({
        color: "#ffe47a",
        emissive: "#ffbf36",
        emissiveIntensity: 2.2,
        roughness: 0.2,
        transparent: true,
        opacity: 0.9,
      }),
    [],
  );
  const windMat = useMemo(
    () => new MeshBasicMaterial({ color: "#fff8e8", transparent: true, opacity: 0.24, depthWrite: false }),
    [],
  );
  const smokeMat = useMemo(
    () => new MeshBasicMaterial({ color: "#c9c0b2", transparent: true, opacity: 0.3, depthWrite: false }),
    [],
  );

  const dummy = useMemo(() => new Object3D(), []);
  const seeds = useMemo(() => {
    const arr = new Float32Array((POLLEN_COUNT + FIREFLY_COUNT + WIND_COUNT + SMOKE_COUNT) * 3);
    for (let i = 0; i < arr.length; i++) arr[i] = Math.random();
    return arr;
  }, []);

  const stepTrack = useRef({ lastX: COURT.tx, lastZ: COURT.ty, dist: 0, ambientTimer: 4.5, time: 0 });

  useEffect(() => {
    // Seed varied leaf/pollen colors once
    const pm = pollenRef.current;
    if (pm) {
      const col = new Color();
      const palette = ["#f7e8a4", "#d8e890", "#e6b468", "#fff5d1"];
      for (let i = 0; i < POLLEN_COUNT; i++) {
        col.set(palette[i % palette.length]!);
        pm.setColorAt(i, col);
      }
      if (pm.instanceColor) pm.instanceColor.needsUpdate = true;
    }
    return () => {
      pollenGeo.dispose();
      fireflyGeo.dispose();
      windGeo.dispose();
      smokeGeo.dispose();
      pollenMat.dispose();
      fireflyMat.dispose();
      windMat.dispose();
      smokeMat.dispose();
    };
  }, [pollenGeo, fireflyGeo, windGeo, smokeGeo, pollenMat, fireflyMat, windMat, smokeMat]);

  useFrame((_, rawDelta) => {
    const dt = Number.isFinite(rawDelta) ? Math.min(rawDelta, 0.05) : 0.016;
    const st = stepTrack.current;
    st.time += dt;
    const t = st.time;

    const w = getWorld();
    const you = w.people.find((p) => p.isPlayer);
    const px = you?.x ?? COURT.tx;
    const pz = you?.z ?? COURT.ty;
    const py = groundY(w, px, pz);

    // 1. Stride-timed surface-aware footsteps
    const moved = Math.hypot(px - st.lastX, pz - st.lastZ);
    if (moved > 0.001 && moved < 3.0) {
      st.dist += moved;
      if (st.dist >= 0.92) {
        st.dist = 0;
        const tile = w.tiles[Math.round(pz)]?.[Math.round(px)];
        playFootstepSfx(tile?.kind, moved / Math.max(dt, 0.016) > 4.2);
      }
    }
    st.lastX = px;
    st.lastZ = pz;

    // 2. Gentle biome ambient audio cue every 7–13s
    const hour = ((w.hour ?? 10) % 24 + 24) % 24;
    const isNight = hour < 6 || hour >= 19.5;
    st.ambientTimer -= dt;
    if (st.ambientTimer <= 0) {
      st.ambientTimer = 7 + Math.random() * 6;
      playBiomeAmbientCue(isNight);
    }

    // 3. Drifting sunlit pollen & leaves
    const pollen = pollenRef.current;
    if (pollen) {
      for (let i = 0; i < POLLEN_COUNT; i++) {
        const s0 = seeds[i * 3]!;
        const s1 = seeds[i * 3 + 1]!;
        const s2 = seeds[i * 3 + 2]!;
        const span = 26;
        const ox = (((s0 * span + t * (0.45 + s2 * 0.4)) % span) + span) % span - span * 0.5;
        const oz = (((s1 * span + Math.sin(t * 0.6 + s0 * 12) * 1.8) % span) + span) % span - span * 0.5;
        const oy = 0.5 + ((s2 * 5.2 + Math.sin(t * 0.9 + i) * 0.6) % 5.2);
        dummy.position.set(px + ox, py + oy, pz + oz);
        dummy.rotation.set(t * 1.4 + i, t * 1.1 + s1 * 6, t * 0.8);
        dummy.scale.setScalar(0.65 + s2 * 0.85);
        dummy.updateMatrix();
        pollen.setMatrixAt(i, dummy.matrix);
      }
      pollen.instanceMatrix.needsUpdate = true;
    }

    // 4. Evening & night glowing fireflies
    const fireflies = fireflyRef.current;
    if (fireflies) {
      const nightStrength = isNight ? 1 : hour < 7.5 || hour >= 18 ? 0.5 : 0;
      fireflies.visible = nightStrength > 0.05;
      if (fireflies.visible) {
        const base = POLLEN_COUNT * 3;
        for (let i = 0; i < FIREFLY_COUNT; i++) {
          const s0 = seeds[base + i * 3]!;
          const s1 = seeds[base + i * 3 + 1]!;
          const s2 = seeds[base + i * 3 + 2]!;
          const fx = px + (s0 - 0.5) * 24 + Math.sin(t * 0.7 + i * 1.7) * 1.4;
          const fz = pz + (s1 - 0.5) * 24 + Math.cos(t * 0.65 + i * 2.1) * 1.4;
          const fy = groundY(w, fx, fz) + 0.55 + s2 * 1.7 + Math.sin(t * 1.8 + i) * 0.3;
          const pulse = 0.45 + 0.55 * Math.sin(t * 3.2 + i * 2.3);
          dummy.position.set(fx, fy, fz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(nightStrength * (0.45 + pulse * 0.85));
          dummy.updateMatrix();
          fireflies.setMatrixAt(i, dummy.matrix);
        }
        fireflies.instanceMatrix.needsUpdate = true;
      }
    }

    // 5. Stylized wind streaks sweeping across the Vale
    const wind = windRef.current;
    if (wind) {
      const base = (POLLEN_COUNT + FIREFLY_COUNT) * 3;
      for (let i = 0; i < WIND_COUNT; i++) {
        const s0 = seeds[base + i * 3]!;
        const s1 = seeds[base + i * 3 + 1]!;
        const s2 = seeds[base + i * 3 + 2]!;
        const cycle = (t * (0.28 + s2 * 0.16) + s0) % 1;
        const wx = px - 14 + cycle * 28;
        const wz = pz + (s1 - 0.5) * 22 + Math.sin(cycle * Math.PI * 2 + i) * 1.1;
        const wy = py + 1.1 + s2 * 2.8;
        const arc = Math.sin(cycle * Math.PI);
        dummy.position.set(wx, wy, wz);
        dummy.rotation.set(-Math.PI * 0.35, 0, Math.sin(cycle * Math.PI * 2) * 0.12);
        dummy.scale.set(0.6 + arc * 1.1, 1, 1);
        dummy.updateMatrix();
        wind.setMatrixAt(i, dummy.matrix);
      }
      wind.instanceMatrix.needsUpdate = true;
    }

    // 6. Chimney smoke rising from nearby buildings
    const smoke = smokeRef.current;
    if (smoke) {
      const nearby = (w.buildings ?? []).filter(
        (b) => Math.hypot(b.tx - px, b.ty - pz) < 36,
      );
      if (nearby.length === 0) {
        smoke.count = 0;
      } else {
        const count = Math.min(SMOKE_COUNT, nearby.length * 4);
        smoke.count = count;
        for (let i = 0; i < count; i++) {
          const b = nearby[i % nearby.length]!;
          const puffIdx = Math.floor(i / nearby.length);
          const age = ((t * 0.22 + puffIdx * 0.25 + (b.tx * 0.13) % 1) % 1);
          const bx = b.tx + 0.6 + age * 1.2 + Math.sin(t + i) * 0.18;
          const bz = b.ty - 0.4 + age * 0.45;
          const by = groundY(w, b.tx, b.ty) + 3.2 + age * 3.8;
          const scale = (0.45 + age * 1.35) * Math.sin(age * Math.PI);
          dummy.position.set(bx, by, bz);
          dummy.rotation.set(t * 0.3 + i, t * 0.2, 0);
          dummy.scale.setScalar(Math.max(0.001, scale));
          dummy.updateMatrix();
          smoke.setMatrixAt(i, dummy.matrix);
        }
        smoke.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group name="living-world-atmosphere">
      <instancedMesh ref={pollenRef} args={[pollenGeo, pollenMat, POLLEN_COUNT]} frustumCulled={false} raycast={NO_PICK} />
      <instancedMesh ref={fireflyRef} args={[fireflyGeo, fireflyMat, FIREFLY_COUNT]} frustumCulled={false} raycast={NO_PICK} />
      <instancedMesh ref={windRef} args={[windGeo, windMat, WIND_COUNT]} frustumCulled={false} raycast={NO_PICK} />
      <instancedMesh ref={smokeRef} args={[smokeGeo, smokeMat, SMOKE_COUNT]} count={0} frustumCulled={false} raycast={NO_PICK} />
    </group>
  );
}
