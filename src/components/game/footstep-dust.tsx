import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { InstancedMesh, MeshBasicMaterial, Object3D, SphereGeometry } from "three";
import { groundY } from "@/game/height";
import { getWorld } from "@/game/live";

const NO_PICK = () => {};
const MAX_PUFFS = 24;

interface Puff {
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
}

export function FootstepDust() {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new SphereGeometry(0.11, 6, 5), []);
  const mat = useMemo(
    () => new MeshBasicMaterial({ color: "#e6dcc4", transparent: true, opacity: 0.45, depthWrite: false }),
    [],
  );
  const dummy = useMemo(() => new Object3D(), []);
  const puffs = useRef<Puff[]>([]);
  const lastPos = useRef<{ x: number; z: number; accum: number } | null>(null);

  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  useFrame((_, delta) => {
    const mesh = ref.current;
    if (!mesh) return;
    const w = getWorld();
    const player = w.people.find((p) => p.isPlayer);
    if (player) {
      if (!lastPos.current) {
        lastPos.current = { x: player.x, z: player.z, accum: 0 };
      } else {
        const d = Math.hypot(player.x - lastPos.current.x, player.z - lastPos.current.z);
        lastPos.current.x = player.x;
        lastPos.current.z = player.z;
        lastPos.current.accum += d;
        if (lastPos.current.accum > 0.55) {
          lastPos.current.accum = 0;
          const py = groundY(w, player.x, player.z);
          puffs.current.push({
            x: player.x + (Math.random() - 0.5) * 0.22,
            y: py + 0.08,
            z: player.z + (Math.random() - 0.5) * 0.22,
            age: 0,
            life: 0.45,
          });
          if (puffs.current.length > MAX_PUFFS) puffs.current.shift();
        }
      }
    }

    const active: Puff[] = [];
    for (const p of puffs.current) {
      p.age += delta;
      if (p.age < p.life) active.push(p);
    }
    puffs.current = active;

    for (let i = 0; i < active.length; i++) {
      const p = active[i]!;
      const t = p.age / p.life;
      const scale = (1 - t) * (0.7 + t * 0.8);
      dummy.position.set(p.x, p.y + t * 0.22, p.z);
      dummy.scale.setScalar(Math.max(0.01, scale));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.count = active.length;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geo, mat, MAX_PUFFS]} frustumCulled={false} raycast={NO_PICK} />;
}
