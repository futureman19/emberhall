import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { InstancedMesh, MeshBasicMaterial, Object3D, SphereGeometry } from "three";
import { COURT } from "@/game/atlas";
import { groundY } from "@/game/height";
import { getWorld } from "@/game/live";
import { hash2 } from "@/game/rng";

const NO_PICK = () => {};
const COUNT = 48;

export function MeadowFireflies() {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new SphereGeometry(0.055, 6, 5), []);
  const mat = useMemo(
    () => new MeshBasicMaterial({ color: "#e8ff78", transparent: true, opacity: 0.85, toneMapped: false }),
    [],
  );
  const dummy = useMemo(() => new Object3D(), []);
  const seeds = useMemo(() => {
    const w = getWorld();
    return Array.from({ length: COUNT }, (_, i) => {
      const a = hash2(i, 3, w.seed + 91) * Math.PI * 2;
      const r = 3 + hash2(i, 7, w.seed + 97) * 22;
      const x = COURT.tx + Math.cos(a) * r;
      const z = COURT.ty + Math.sin(a) * r;
      return { x, z, y: groundY(w, x, z) + 0.8 + hash2(i, 11, w.seed + 101) * 1.4, phase: a };
    });
  }, []);

  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const w = getWorld();
    const hour = w.hour % 24;
    const isNight = hour >= 18.5 || hour <= 6.0;
    mesh.visible = isNight;
    if (!isNight) return;

    const t = clock.getElapsedTime();
    for (let i = 0; i < COUNT; i++) {
      const s = seeds[i]!;
      const dx = Math.sin(t * 0.7 + s.phase) * 0.55;
      const dy = Math.sin(t * 1.3 + s.phase * 1.7) * 0.28;
      const dz = Math.cos(t * 0.6 + s.phase) * 0.55;
      const pulse = 0.65 + 0.45 * Math.sin(t * 3.1 + s.phase * 2.3);
      dummy.position.set(s.x + dx, s.y + dy, s.z + dz);
      dummy.scale.setScalar(pulse);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geo, mat, COUNT]} frustumCulled={false} raycast={NO_PICK} />;
}
