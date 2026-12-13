import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { COURT } from "@/game/atlas";
import { inEmberdeep } from "@/game/emberdeep";
import { isPhoneBrowser } from "@/game/graphics-settings";
import { getWorld } from "@/game/live";
import type { Season } from "@/game/seasons";
import { buildClaymationFoliage, type FoliageInstance } from "./claymation-foliage-data";
import { useCurrentSeason } from "./seasonal-timber";

const DUMMY = new THREE.Object3D();
const COLOR = new THREE.Color();

function uploadBatch(mesh: THREE.InstancedMesh | null, items: FoliageInstance[], horizontal = false) {
  if (!mesh) return;
  const n = Math.min(items.length, mesh.instanceMatrix.count);
  for (let i = 0; i < n; i++) {
    const it = items[i]!;
    DUMMY.position.set(it.x, it.y, it.z);
    DUMMY.rotation.set(horizontal ? Math.PI / 2 : 0, it.rotY, 0);
    DUMMY.scale.set(it.sx, it.sy, it.sz);
    DUMMY.updateMatrix();
    mesh.setMatrixAt(i, DUMMY.matrix);
    COLOR.set(it.color);
    mesh.setColorAt(i, COLOR);
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

export function ClaymationFoliage() {
  const season = useCurrentSeason();
  const phone = useMemo(() => isPhoneBrowser(), []);
  const maxBushes = phone ? 180 : 420;
  const maxFlowers = phone ? 220 : 520;
  const maxPebbles = phone ? 150 : 340;
  const maxLogs = phone ? 70 : 160;
  const maxMoss = phone ? 90 : 200;
  const maxBugs = phone ? 20 : 48;
  const radius = phone ? 18 : 26;

  const bushRef = useRef<THREE.InstancedMesh>(null);
  const flowerRef = useRef<THREE.InstancedMesh>(null);
  const pebbleRef = useRef<THREE.InstancedMesh>(null);
  const logRef = useRef<THREE.InstancedMesh>(null);
  const mossRef = useRef<THREE.InstancedMesh>(null);
  const bugRef = useRef<THREE.InstancedMesh>(null);
  const bugsData = useRef<FoliageInstance[]>([]);
  const lastCenter = useRef<{ x: number; z: number; seed: number; season: Season } | null>(null);

  const icoGeo = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  const cylGeo = useMemo(() => new THREE.CylinderGeometry(0.85, 1.0, 1.0, 6), []);
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        roughness: 0.94,
        metalness: 0.02,
        flatShading: true,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      icoGeo.dispose();
      cylGeo.dispose();
      mat.dispose();
    };
  }, [icoGeo, cylGeo, mat]);

  useFrame((state) => {
    const w = getWorld();
    const p = w.people.find((x) => x.isPlayer);
    const px = p?.x ?? COURT.tx;
    const pz = p?.z ?? COURT.ty;

    if (inEmberdeep(px, pz)) {
      if (bushRef.current) bushRef.current.count = 0;
      if (flowerRef.current) flowerRef.current.count = 0;
      if (pebbleRef.current) pebbleRef.current.count = 0;
      if (logRef.current) logRef.current.count = 0;
      if (mossRef.current) mossRef.current.count = 0;
      if (bugRef.current) bugRef.current.count = 0;
      bugsData.current = [];
      lastCenter.current = null;
      return;
    }

    const prev = lastCenter.current;
    if (!prev || prev.seed !== w.seed || prev.season !== season || Math.hypot(px - prev.x, pz - prev.z) >= 6) {
      lastCenter.current = { x: px, z: pz, seed: w.seed, season };
      const batch = buildClaymationFoliage(
        w,
        px,
        pz,
        radius,
        maxBushes,
        maxFlowers,
        maxPebbles,
        maxLogs,
        maxMoss,
        maxBugs,
        season,
      );
      uploadBatch(bushRef.current, batch.bushes);
      uploadBatch(flowerRef.current, batch.flowers);
      uploadBatch(pebbleRef.current, batch.pebbles);
      uploadBatch(logRef.current, batch.logs, true);
      uploadBatch(mossRef.current, batch.moss);
      bugsData.current = batch.bugs;
      uploadBatch(bugRef.current, batch.bugs);
    }

    // Gently flutter meadow bugs/butterflies
    const bMesh = bugRef.current;
    const bItems = bugsData.current;
    if (bMesh && bItems.length > 0) {
      const t = state.clock.elapsedTime;
      for (let i = 0; i < bItems.length; i++) {
        const it = bItems[i]!;
        const phase = i * 1.7;
        DUMMY.position.set(
          it.x + Math.sin(t * 1.4 + phase) * 0.28,
          it.y + Math.sin(t * 3.2 + phase) * 0.12,
          it.z + Math.cos(t * 1.2 + phase) * 0.28,
        );
        DUMMY.rotation.set(0, it.rotY + Math.sin(t * 2.1 + phase) * 0.5, Math.sin(t * 14 + phase) * 0.4);
        DUMMY.scale.set(it.sx, it.sy, it.sz);
        DUMMY.updateMatrix();
        bMesh.setMatrixAt(i, DUMMY.matrix);
      }
      bMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="claymation-foliage">
      <instancedMesh ref={bushRef} args={[icoGeo, mat, maxBushes]} castShadow receiveShadow frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={flowerRef} args={[icoGeo, mat, maxFlowers]} receiveShadow frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={pebbleRef} args={[icoGeo, mat, maxPebbles]} castShadow receiveShadow frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={logRef} args={[cylGeo, mat, maxLogs]} castShadow receiveShadow frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={mossRef} args={[icoGeo, mat, maxMoss]} receiveShadow frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={bugRef} args={[icoGeo, mat, maxBugs]} frustumCulled={false} raycast={() => null} />
    </group>
  );
}
