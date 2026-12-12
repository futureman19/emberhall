import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import {
  Color,
  DodecahedronGeometry,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
} from "three";
import { FAUNA_META } from "@/game/catalog";
import { groundY } from "@/game/height";
import { getWorld } from "@/game/live";

type FloatNum = {
  id: number;
  x: number;
  y: number;
  z: number;
  text: string;
  kind: "dmg" | "crit" | "heal";
  born: number;
};

type Spark = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: string;
};

const MAX_SPARKS = 64;
const MAX_RINGS = 8;
const NO_PICK = () => {};

/**
 * Combat Juice & Spell Impact FX:
 * - Floating 3D damage / crit / heal numbers on any HP delta
 * - Radial hit-spark & golden heal-mote bursts
 * - Pulsing crimson telegraph ground rings beneath hostile fauna near the player
 */
export function CombatJuiceFx() {
  const [floats, setFloats] = useState<FloatNum[]>([]);
  const sparkRef = useRef<InstancedMesh>(null);
  const ringRef = useRef<InstancedMesh>(null);

  const hpCache = useRef<Map<string, number>>(new Map());
  const sparks = useRef<Spark[]>([]);
  const nextId = useRef(1);
  const clockRef = useRef(0);

  const sparkGeo = useMemo(() => new DodecahedronGeometry(0.055, 0), []);
  const sparkMat = useMemo(() => new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.92 }), []);
  const ringGeo = useMemo(() => {
    const g = new RingGeometry(0.42, 0.56, 24);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const ringMat = useMemo(
    () => new MeshBasicMaterial({ color: "#e0523c", transparent: true, opacity: 0.52, depthWrite: false }),
    [],
  );

  const dummy = useMemo(() => new Object3D(), []);
  const col = useMemo(() => new Color(), []);

  useEffect(() => {
    return () => {
      sparkGeo.dispose();
      sparkMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
    };
  }, [sparkGeo, sparkMat, ringGeo, ringMat]);

  useFrame((_, rawDelta) => {
    const dt = Number.isFinite(rawDelta) ? Math.min(rawDelta, 0.05) : 0.016;
    clockRef.current += dt;
    const now = clockRef.current;

    const w = getWorld();
    const cache = hpCache.current;
    const newFloats: FloatNum[] = [];

    const checkEntity = (key: string, hp: number, x: number, z: number) => {
      const prev = cache.get(key);
      cache.set(key, hp);
      if (prev === undefined || prev === hp) return;
      const diff = Math.round(hp - prev);
      if (diff === 0) return;
      const y = groundY(w, x, z) + 1.45;
      const isHeal = diff > 0;
      const isCrit = !isHeal && Math.abs(diff) >= 14;
      newFloats.push({
        id: nextId.current++,
        x: x + (Math.random() - 0.5) * 0.3,
        y,
        z: z + (Math.random() - 0.5) * 0.3,
        text: isHeal ? `+${diff}` : isCrit ? `${diff}!` : `${diff}`,
        kind: isHeal ? "heal" : isCrit ? "crit" : "dmg",
        born: now,
      });
      // Emit radial hit/heal sparks
      const burstColor = isHeal ? "#7ee87e" : isCrit ? "#ffcf54" : "#ff6b4a";
      for (let i = 0; i < 8; i++) {
        if (sparks.current.length >= MAX_SPARKS) sparks.current.shift();
        const a = (i / 8) * Math.PI * 2 + Math.random() * 0.5;
        const spd = 1.4 + Math.random() * 2.2;
        sparks.current.push({
          x,
          y: y - 0.3,
          z,
          vx: Math.cos(a) * spd,
          vy: 1.8 + Math.random() * 2.1,
          vz: Math.sin(a) * spd,
          life: 0.42 + Math.random() * 0.18,
          maxLife: 0.55,
          color: burstColor,
        });
      }
    };

    for (const p of w.people) checkEntity(`p:${p.id}`, p.hp, p.x, p.z);
    for (const f of w.fauna) checkEntity(`f:${f.id}`, f.hp, f.x, f.z);

    if (newFloats.length > 0) {
      setFloats((prev) => [...prev.filter((n) => now - n.born < 1.15), ...newFloats].slice(-12));
    } else if (floats.length > 0 && floats.some((n) => now - n.born >= 1.15)) {
      setFloats((prev) => prev.filter((n) => now - n.born < 1.15));
    }

    // Update impact sparks
    const sm = sparkRef.current;
    if (sm) {
      const alive: Spark[] = [];
      for (const s of sparks.current) {
        s.life -= dt;
        if (s.life <= 0) continue;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        s.vy -= 6.5 * dt;
        alive.push(s);
      }
      sparks.current = alive;
      sm.count = alive.length;
      for (let i = 0; i < alive.length; i++) {
        const s = alive[i]!;
        const ratio = Math.max(0.05, s.life / s.maxLife);
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(now * 6 + i, now * 4, 0);
        dummy.scale.setScalar(ratio * 1.15);
        dummy.updateMatrix();
        sm.setMatrixAt(i, dummy.matrix);
        col.set(s.color);
        sm.setColorAt(i, col);
      }
      sm.instanceMatrix.needsUpdate = true;
      if (sm.instanceColor) sm.instanceColor.needsUpdate = true;
    }

    // Update hostile aggro telegraph rings
    const rm = ringRef.current;
    if (rm) {
      const you = w.people.find((p) => p.isPlayer);
      let count = 0;
      if (you) {
        for (const f of w.fauna) {
          if (count >= MAX_RINGS) break;
          if (f.hp <= 0 || (FAUNA_META[f.kind]?.dmg ?? 0) <= 0) continue;
          const dist = Math.hypot(f.x - you.x, f.z - you.z);
          if (dist > 14) continue;
          const fy = groundY(w, f.x, f.z) + 0.04;
          const pulse = 0.92 + 0.16 * Math.sin(now * 7 + count);
          dummy.position.set(f.x, fy, f.z);
          dummy.rotation.set(0, now * 1.4, 0);
          dummy.scale.setScalar(pulse);
          dummy.updateMatrix();
          rm.setMatrixAt(count, dummy.matrix);
          count++;
        }
      }
      rm.count = count;
      rm.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="combat-juice-fx">
      <instancedMesh ref={sparkRef} args={[sparkGeo, sparkMat, MAX_SPARKS]} count={0} frustumCulled={false} raycast={NO_PICK} />
      <instancedMesh ref={ringRef} args={[ringGeo, ringMat, MAX_RINGS]} count={0} frustumCulled={false} raycast={NO_PICK} />
      {floats.map((n) => (
        <Html key={n.id} position={[n.x, n.y + 0.35, n.z]} center distanceFactor={14} style={{ pointerEvents: "none" }}>
          <div
            className={
              n.kind === "heal"
                ? "font-display text-sm font-bold text-[#8cf08c] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
                : n.kind === "crit"
                  ? "font-display text-lg font-extrabold text-[#ffd55c] drop-shadow-[0_2px_6px_rgba(0,0,0,0.98)]"
                  : "font-display text-sm font-bold text-[#ff735c] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
            }
          >
            {n.text}
          </div>
        </Html>
      ))}
    </group>
  );
}
