import { inEmberdeep } from "@/game/emberdeep";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { COURT, inGreybarrow } from "@/game/atlas";
import { biomeAt } from "@/game/biome";
import { DEV_DAYLIGHT } from "@/game/debug";
import { groundY } from "@/game/height";
import { getWorld } from "@/game/live";
import { useGame } from "@/game/store";
import { lanternwoodInfluence } from "./lanternwood-art";
import { playSfx } from "@/game/vale-sfx";
import { rainRate } from "@/game/weather";
import { effectsReduced } from "./effects-preference";
import { skyFlash, skyTone, sunColorFor, sunDirFor, sunHeight } from "./sky-math";

// Distant land fades toward the sky's haze, tinted a touch groundward so
// trees and hills keep their footing. The dome publishes skyTone each frame
// (weather and lightning already folded in) — background and fog wear it.
const GROUND_HAZE = new THREE.Color("#b8c8a2");

export function Lighting({ shadows }: { shadows: boolean }) {
  const dir = useRef<THREE.DirectionalLight>(null);
  const amb = useRef<THREE.AmbientLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sun = useRef<THREE.Group>(null);
  const fog = useRef<THREE.FogExp2>(null);
  const bg = useRef<THREE.Color>(null);
  const thunderIn = useRef(0);
  const { scene, gl } = useThree();

  useLayoutEffect(() => {
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.58;
    gl.setClearColor("#1a1c18", 1);
    const light = dir.current;
    if (!light) return;
    scene.add(light.target);
    return () => {
      scene.remove(light.target);
    };
  }, [scene, gl]);

  useEffect(() => {
    gl.shadowMap.enabled = shadows;
    gl.shadowMap.needsUpdate = true;
  }, [gl, shadows]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const w = getWorld();
    const p = w.people.find((x) => x.isPlayer);
    const px = p?.x ?? COURT.tx;
    const pz = p?.z ?? COURT.ty;
    const py = p ? groundY(w, p.x, p.z) : 0;
    const deep = inEmberdeep(px, pz);
    const pit = deep || Boolean(p && inGreybarrow(Math.round(p.x), Math.round(p.z)));
    const sight = (w.player.nightSightUntil ?? 0) > w.hour;
    const night = !DEV_DAYLIGHT && useGame.getState().snap.isNight && !sight;
    const dusk = !DEV_DAYLIGHT && useGame.getState().snap.isDusk && !sight;
    const climate = biomeAt(Math.round(px), Math.round(pz));
    const cloud = pit ? 0 : (w.weather?.cloud ?? 0);
    const rain = pit ? 0 : rainRate(w);
    // The sun rides the real clock so days visibly arc. DEV_DAYLIGHT only
    // floors the brightness at half-day (dev visibility), never darkness.
    const sunDir = sunDirFor(w.hour);
    const sunH = DEV_DAYLIGHT ? Math.max(sunHeight(w.hour), 0.5) : sunHeight(w.hour);

    // Lightning: the storm picks its own moments; the sky dome and clouds
    // read skyFlash so the whole heavens answer the same strike.
    // Reduced effects withhold only visuals, never storm events or thunder.
    const storm = !pit && w.weather?.kind === "storm";
    if (effectsReduced()) skyFlash.v = 0;
    if (storm && Math.random() < dt * 0.32) {
      if (!effectsReduced()) skyFlash.v = 1;
      thunderIn.current = 0.35 + Math.random() * 1.1;
    }
    if (thunderIn.current > 0) {
      thunderIn.current -= dt;
      if (thunderIn.current <= 0) playSfx("thunder", 0.4 + Math.random() * 0.3);
    }
    skyFlash.v = Math.max(0, skyFlash.v - dt * 4.2);
    const flash = skyFlash.v * skyFlash.v;

    const ambI =
      pit ? 0.44 : night ? 0.36 : dusk ? 0.66 : climate === "taiga" ? 0.62 : climate === "jungle" ? 0.72 : 0.80;
    const dirI =
      pit ? 0.85 : night ? 0.48 : dusk ? 1.55 : climate === "taiga" ? 1.75 : climate === "jungle" ? 2.05 : 2.30;
    const local = lanternwoodInfluence(px, pz);
    const woodlandFill = !pit && w.hour >= 7 && w.hour <= 18 ? local : 0;
    if (dir.current) dir.current.shadow.radius = 2.6 + local * 1.5;
    const cloudDim = 1 - cloud * 0.28;
    if (amb.current) amb.current.intensity = ambI * (1 - cloud * 0.14) + flash * 0.9 + woodlandFill * 0.24;
    if (hemi.current)
      hemi.current.intensity = (pit ? 0.32 : night ? 0.28 : dusk ? 0.48 : climate === "taiga" ? 0.45 : 0.68) + woodlandFill * 0.20;

    const lx = px + sunDir.x * 48;
    const ly = py + sunDir.y * 48;
    const lz = pz + sunDir.z * 48;
    if (dir.current) {
      dir.current.intensity = dirI * (night || pit ? 1 : cloudDim) * (night || dusk || pit ? 1 : 0.45 + 0.55 * sunH) + flash * 1.7;
      if (night) dir.current.color.set("#9aa8c4");
      else if (dusk) dir.current.color.set("#e0a060");
      else sunColorFor(w.hour, dir.current.color);
      dir.current.position.set(lx, ly, lz);
      dir.current.target.position.set(px, py, pz);
      dir.current.target.updateMatrixWorld();
      dir.current.shadow.bias = -0.0008;
      dir.current.shadow.normalBias = 0.045;
      const cam = dir.current.shadow.camera;
      cam.left = -36;
      cam.right = 36;
      cam.top = 36;
      cam.bottom = -36;
      cam.near = 8;
      cam.far = 90;
      cam.updateProjectionMatrix();
    }

    if (sun.current) {
      sun.current.visible = !pit && !night && cloud < 0.8;
      sun.current.position.set(px + sunDir.x * 92, py + sunDir.y * 92, pz + sunDir.z * 92);
    }

    if (bg.current) bg.current.copy(skyTone.horizon);
    if (deep && bg.current) bg.current.set("#18171b");
    if (fog.current) {
      fog.current.color.copy(skyTone.haze).lerp(GROUND_HAZE, pit ? 0 : 0.22);
      if (deep) fog.current.color.set("#262126");
      // FogExp2 measures from the camera, not the player. At the fixed
      // tactical view (~35 units), 0.14 erases even nearby cave geometry.
      fog.current.density = pit ? 0.02 : 0.007 + cloud * 0.005 + rain * 0.008;
    }
    scene.background = bg.current;
  });

  return (
    <>
      <color ref={bg} attach="background" args={["#edf0e2"]} />
      <fogExp2 ref={fog} attach="fog" args={["#d7e0c8", 0.0052]} />
      <ambientLight ref={amb} intensity={0.64} color="#f6eedc" />
      <directionalLight
        ref={dir}
        castShadow={shadows}
        position={[COURT.tx + 22, 40, COURT.ty + 14]}
        intensity={2.05}
        color="#fff0c2"
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
      />
      <hemisphereLight ref={hemi} args={["#fff3d6", "#6d7d4e", 0.65]} />
      <group ref={sun} frustumCulled={false}>
        <mesh frustumCulled={false} renderOrder={-1}>
          <sphereGeometry args={[2.4, 20, 14]} />
          <meshBasicMaterial color="#f2d48a" toneMapped={false} fog={false} depthWrite={false} />
        </mesh>
      </group>
    </>
  );
}
