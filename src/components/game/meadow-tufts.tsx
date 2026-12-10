import { useEffect, useMemo, useRef } from "react";
import { Color, ConeGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from "three";
import { COURT } from "@/game/atlas";
import { groundY } from "@/game/height";
import { getWorld } from "@/game/live";
import { hash2 } from "@/game/rng";
import { getToonGradientMap } from "./stylized-shading";

const NO_PICK = () => {};
const RADIUS = 26;
const MAX_TUFTS = 720;
const MAX_FLOWERS = 160;

export function MeadowTufts() {
  const tuftRef = useRef<InstancedMesh>(null);
  const flowerRef = useRef<InstancedMesh>(null);
  const tuftGeo = useMemo(() => new ConeGeometry(0.08, 0.34, 4), []);
  const flowerGeo = useMemo(() => new ConeGeometry(0.06, 0.14, 5), []);
  const tuftMat = useMemo(
    () => new MeshStandardMaterial({ color: "#5fa842", roughness: 0.88 }),
    [],
  );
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
        if (h < 0.35) continue;

        const ox = (hash2(tx, ty, w.seed + 13) - 0.5) * 0.72;
        const oz = (hash2(tx, ty, w.seed + 29) - 0.5) * 0.72;
        const px = tx + ox;
        const pz = ty + oz;
        const py = groundY(w, px, pz);

        if (tCount < MAX_TUFTS) {
          const s = 0.75 + hash2(tx, ty, w.seed + 43) * 0.65;
          dummy.position.set(px, py + 0.14 * s, pz);
          dummy.rotation.set((h - 0.5) * 0.25, h * Math.PI * 2, (h - 0.5) * 0.25);
          dummy.scale.set(s, s, s);
          dummy.updateMatrix();
          tufts.setMatrixAt(tCount, dummy.matrix);
          col.setHSL(0.28 + (h - 0.5) * 0.04, 0.52, 0.36 + h * 0.14);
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
