import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { COURT } from "@/game/atlas";
import { inEmberdeep } from "@/game/emberdeep";
import { isPhoneBrowser } from "@/game/graphics-settings";
import { getWorld } from "@/game/live";
import { buildClaymationFoliage, type FoliageInstance } from "./claymation-foliage-data";

const DUMMY = new THREE.Object3D();
const COLOR = new THREE.Color();

function uploadBatch(mesh: THREE.InstancedMesh | null, items: FoliageInstance[]) {
  if (!mesh) return;
  const n = Math.min(items.length, mesh.instanceMatrix.count);
  for (let i = 0; i < n; i++) {
    const it = items[i]!;
    DUMMY.position.set(it.x, it.y, it.z);
    DUMMY.rotation.set(0, it.rotY, 0);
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
  const phone = useMemo(() => isPhoneBrowser(), []);
  const maxBushes = phone ? 180 : 420;
  const maxFlowers = phone ? 220 : 520;
  const maxPebbles = phone ? 120 : 280;
  const radius = phone ? 18 : 26;

  const bushRef = useRef<THREE.InstancedMesh>(null);
  const flowerRef = useRef<THREE.InstancedMesh>(null);
  const pebbleRef = useRef<THREE.InstancedMesh>(null);
  const lastCenter = useRef<{ x: number; z: number; seed: number } | null>(null);

  const geo = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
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
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  useFrame(() => {
    const w = getWorld();
    const p = w.people.find((x) => x.isPlayer);
    const px = p?.x ?? COURT.tx;
    const pz = p?.z ?? COURT.ty;

    if (inEmberdeep(px, pz)) {
      if (bushRef.current) bushRef.current.count = 0;
      if (flowerRef.current) flowerRef.current.count = 0;
      if (pebbleRef.current) pebbleRef.current.count = 0;
      lastCenter.current = null;
      return;
    }

    const prev = lastCenter.current;
    if (prev && prev.seed === w.seed && Math.hypot(px - prev.x, pz - prev.z) < 6) {
      return;
    }
    lastCenter.current = { x: px, z: pz, seed: w.seed };
    const batch = buildClaymationFoliage(w, px, pz, radius, maxBushes, maxFlowers, maxPebbles);
    uploadBatch(bushRef.current, batch.bushes);
    uploadBatch(flowerRef.current, batch.flowers);
    uploadBatch(pebbleRef.current, batch.pebbles);
  });

  return (
    <group name="claymation-foliage">
      <instancedMesh
        ref={bushRef}
        args={[geo, mat, maxBushes]}
        castShadow
        receiveShadow
        frustumCulled={false}
        raycast={() => null}
      />
      <instancedMesh
        ref={flowerRef}
        args={[geo, mat, maxFlowers]}
        receiveShadow
        frustumCulled={false}
        raycast={() => null}
      />
      <instancedMesh
        ref={pebbleRef}
        args={[geo, mat, maxPebbles]}
        receiveShadow
        frustumCulled={false}
        raycast={() => null}
      />
    </group>
  );
}
