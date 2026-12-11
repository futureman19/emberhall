import { AuthoredCampfireGeometry } from "./authored-campfire.tsx";
import { getContactShadowTexture, getWarmLightPoolTexture } from "./stylized-shading.ts";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { AdditiveBlending, type Group, type MeshBasicMaterial, type PointLight } from "three";
import { groundY } from "@/game/height";
import { getWorld } from "@/game/live";
import { useGame } from "@/game/store";
import type { Campfire } from "@/game/types";
import { useShallow } from "zustand/react/shallow";
/** One burning campfire — stone ring, crossed logs, a flickering flame, warm light. */
function Fire({ fire }: { fire: Campfire }) {
  const y = groundY(getWorld(), fire.tx, fire.ty);
  const flame = useRef<Group>(null);
  const poolMat = useRef<MeshBasicMaterial>(null);
  const lightRef = useRef<PointLight>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 9 + fire.tx * 3.7 + fire.ty * 1.3;
    const flicker = Math.sin(t) * 0.12 + Math.sin(t * 1.7) * 0.06;
    const s = 1 + flicker;
    flame.current?.scale.set(s, 1 + Math.sin(t * 1.3) * 0.18, s);
    if (poolMat.current) poolMat.current.opacity = 0.42 + flicker * 0.65;
    if (lightRef.current) lightRef.current.intensity = 1.65 + flicker * 1.8;
  });
  return (
    <group position={[fire.tx, y, fire.ty]}>
      <mesh name="campfire-contact-shadow" rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} raycast={() => {}}>
        <planeGeometry args={[1.15, 1.15]} />
        <meshBasicMaterial map={getContactShadowTexture()} transparent opacity={0.55} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
      </mesh>
      <mesh name="campfire-light-pool" rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.024, 0]} raycast={() => {}}>
        <planeGeometry args={[3.4, 3.4]} />
        <meshBasicMaterial ref={poolMat} map={getWarmLightPoolTexture()} color="#ffa84c" transparent opacity={0.44} blending={AdditiveBlending} depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3]} castShadow>
            <AuthoredCampfireGeometry part="campfire_stone"><dodecahedronGeometry args={[0.09, 0]} /></AuthoredCampfireGeometry>
            <meshStandardMaterial color="#8a8d90" roughness={0.9} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.08, 0]} rotation={[0, 0.6, 0.24]} castShadow>
        <AuthoredCampfireGeometry part="campfire_log"><cylinderGeometry args={[0.05, 0.05, 0.5, 6]} /></AuthoredCampfireGeometry>
        <meshStandardMaterial color="#5d4630" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[0.24, -0.6, 0]} castShadow>
        <AuthoredCampfireGeometry part="campfire_log"><cylinderGeometry args={[0.05, 0.05, 0.5, 6]} /></AuthoredCampfireGeometry>
        <meshStandardMaterial color="#4e3a28" roughness={0.95} />
      </mesh>
      <group ref={flame} position={[0, 0.14, 0]}>
        <mesh position={[0, 0.16, 0]}>
          <coneGeometry args={[0.14, 0.4, 7]} />
          <meshBasicMaterial color="#ff9a3c" transparent opacity={0.92} />
        </mesh>
        <mesh position={[0, 0.12, 0]}>
          <coneGeometry args={[0.08, 0.24, 6]} />
          <meshBasicMaterial color="#ffd76a" transparent opacity={0.95} />
        </mesh>
      </group>
      <pointLight ref={lightRef} color="#ff9440" intensity={1.65} distance={5.6} position={[0, 0.5, 0]} />
    </group>
  );
}

export function Campfires() {
  // Construction mutates this array in place; retain a shallow membership snapshot.
  const fires = useGame(useShallow((s) => s.snap.campfires.slice()));
  return (
    <group>
      {fires.map((f) => (
        <Fire key={f.id} fire={f} />
      ))}
    </group>
  );
}
