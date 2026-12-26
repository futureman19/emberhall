import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { COURT, inGreybarrow } from "@/game/atlas";
import { inEmberdeep } from "@/game/emberdeep";
import { getWorld } from "@/game/live";
import { courtDaylightFillIntensity } from "./court-daylight-fill.ts";

export function CourtDaylightFill() {
  const light = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const w = getWorld();
    const p = w.people.find((x) => x.isPlayer);
    const px = p?.x ?? COURT.tx;
    const pz = p?.z ?? COURT.ty;
    const deep = inEmberdeep(px, pz);
    const underground = deep || Boolean(p && inGreybarrow(Math.round(p.x), Math.round(p.z)));
    if (light.current) light.current.intensity = courtDaylightFillIntensity({
      hour: w.hour,
      px,
      pz,
      cloud: w.weather?.cloud ?? 0,
      underground,
    });
  });

  return (
    <pointLight
      ref={light}
      name="court-daylight-fill"
      color="#fff4e2"
      intensity={0}
      distance={24}
      decay={1.6}
      position={[COURT.tx - 2, 14, COURT.ty + 3]}
      castShadow={false}
    />
  );
}
