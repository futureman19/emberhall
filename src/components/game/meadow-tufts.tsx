import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, ConeGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from "three";
import { COURT } from "@/game/atlas";
import { groundY } from "@/game/height";
import { getWorld } from "@/game/live";
import { hash2 } from "@/game/rng";
import { getToonGradientMap } from "./stylized-shading";

const NO_PICK = () => {};
const RADIUS = 36;
const MAX_TUFTS = 3600;
const MAX_FLOWERS = 280;

export function MeadowTufts() {
  const tuftRef = useRef<InstancedMesh>(null);
  const flowerRef = useRef<InstancedMesh>(null);
  const tuftGeo = useMemo(() => new ConeGeometry(0.26, 0.95, 4), []);
  const flowerGeo = useMemo(() => new ConeGeometry(0.09, 0.22, 5), []);
  const windTime = useMemo(() => ({ value: 0 }), []);
  const tuftMat = useMemo(() => {
    const mat = new MeshStandardMaterial({ color: "#76c94d", roughness: 0.82 });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windTime;
      shader.vertexShader = `uniform float uWindTime;\n${shader.vertexShader}`.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float tip = clamp((position.y + 0.41) / 0.82, 0.0, 1.0);
        vec4 worldPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float wave = sin(uWindTime * 2.4 + worldPos.x * 0.65 + worldPos.z * 0.45);
        transformed.x += wave * 0.24 * tip * tip;
        transformed.z += cos(uWindTime * 1.8 + worldPos.z * 0.55) * 0.12 * tip * tip;`,
      );
    };
    return mat;
  }, [windTime]);

  useFrame((_, delta) => {
    windTime.value += delta;
  });
  const flowerMat = useMemo(
    () => new MeshStandardMaterial({ color: "#ffffff", roughness: 0.7, emissive: "#221a08", emissiveIntensity: 0.15 }),
    [],
  );

  useEffect(() => {
    void getToonGradientMap();
    return () => {
      tuftGeo.dispose();
      flowerGeo.dispose();
      tuftMat.dispose();
      flowerMat.dispose();
    };
  }, [tuftGeo, flowerGeo, tuftMat, flowerMat]);

  useEffect(() => {
    const tufts = tuftRef.current;
    const flowers = flowerRef.current;
    if (!tufts || !flowers) return;
    const w = getWorld();
    const dummy = new Object3D();
    const col = new Color();
    let tCount = 0;
    let fCount = 0;

    for (let dz = -RADIUS; dz <= RADIUS; dz++) {
      for (let dx = -RADIUS; dx <= RADIUS; dx++) {
        if (dx * dx + dz * dz > RADIUS * RADIUS) continue;
        const tx = COURT.tx + dx;
        const ty = COURT.ty + dz;
        if (w.tiles[ty]?.[tx]?.kind !== "grass") continue;
        const h = hash2(tx, ty, w.seed + 71);
        if (h < 0.15) continue;

        const ox = (hash2(tx, ty, w.seed + 13) - 0.5) * 0.72;
        const oz = (hash2(tx, ty, w.seed + 29) - 0.5) * 0.72;
        const px = tx + ox;
        const pz = ty + oz;
        const py = groundY(w, px, pz);

        for (let b = 0; b < 4 && tCount < MAX_TUFTS; b++) {
          const bh = hash2(tx + b * 7, ty - b * 11, w.seed + 43 + b);
          const bx = px + (bh - 0.5) * 0.55;
          const bz = pz + (hash2(tx - b * 5, ty + b * 9, w.seed + 59) - 0.5) * 0.55;
          const by = groundY(w, bx, bz);
          const s = 0.85 + bh * 0.45;
          dummy.position.set(bx, by + 0.35 * s, bz);
          dummy.rotation.set((bh - 0.5) * 0.3, bh * Math.PI * 2, (bh - 0.5) * 0.3);
          dummy.scale.set(s, s, s);
          dummy.updateMatrix();
          tufts.setMatrixAt(tCount, dummy.matrix);
          col.setHSL(0.28 + (bh - 0.5) * 0.04, 0.54, 0.35 + bh * 0.16);
          tufts.setColorAt(tCount, col);
          tCount++;
        }

        if (h > 0.78 && fCount < MAX_FLOWERS) {
          dummy.position.set(px + 0.14, py + 0.09, pz - 0.12);
          dummy.rotation.set(0, h * 6.28, 0);
          dummy.scale.set(1.15, 1.15, 1.15);
          dummy.updateMatrix();
          flowers.setMatrixAt(fCount, dummy.matrix);
          col.set(h > 0.92 ? "#f6dc65" : h > 0.86 ? "#fff4d8" : h > 0.82 ? "#c79aff" : "#a8d8ff");
          flowers.setColorAt(fCount, col);
          fCount++;
        }
      }
    }

    tufts.count = tCount;
    tufts.instanceMatrix.needsUpdate = true;
    if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;

    flowers.count = fCount;
    flowers.instanceMatrix.needsUpdate = true;
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  }, []);

  return (
    <group>
      <instancedMesh
        ref={tuftRef}
        args={[tuftGeo, tuftMat, MAX_TUFTS]}
        frustumCulled={false}
        raycast={NO_PICK}
        receiveShadow
      />
      <instancedMesh
        ref={flowerRef}
        args={[flowerGeo, flowerMat, MAX_FLOWERS]}
        frustumCulled={false}
        raycast={NO_PICK}
      />
    </group>
  );
}
