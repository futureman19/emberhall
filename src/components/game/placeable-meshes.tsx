import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useBlacksmithScene } from "./blacksmith-kit";
import { useKayKitFurnitureScene } from "./kaykit-furniture";
import {
  settlementHoldLoomTransform,
  settlementHoldPreviewEnabled,
  useSettlementHoldScene,
} from "./settlement-hold-art";
import * as THREE from "three";
import { InstancedMesh, Object3D, type MeshStandardMaterial } from "three";
import { getChamferedBlockGeometry, getContactShadowTexture, interactivePulse, sampleVoxelTone } from "./stylized-shading";
import { groundY } from "@/game/height";
import { getWorld } from "@/game/live";
import { useGame } from "@/game/store";
import { getHoldBuild } from "@/game/placeables/build-mode";
import { PLACEABLE_BY_ID } from "@/game/placeables/catalog";
import { PALETTE } from "@/game/placeables/materials";
import { ghostTint, worldVoxels } from "@/game/placeables/pose";
import { VOX, type Block } from "@/game/placeables/types";

const GAP = 0.96;
const KINDS = Object.keys(PALETTE) as Block[];

function Layer({
  items,
  color,
  roughness,
  metalness,
  opacity,
  ghost,
  highlight,
}: {
  items: THREE.Vector3[];
  color: string;
  roughness: number;
  metalness: number;
  opacity: number;
  ghost?: boolean;
  highlight?: boolean;
}) {
  const ref = useRef<InstancedMesh>(null);
  const matRef = useRef<MeshStandardMaterial>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const tone = useMemo(() => new THREE.Color(), []);
  const chamferGeo = useMemo(() => getChamferedBlockGeometry(VOX * GAP, 0.105), []);
  useFrame(({ clock }) => {
    if (!matRef.current) return;
    if (highlight && !ghost) {
      const pulse = interactivePulse(clock.getElapsedTime());
      matRef.current.emissiveIntensity = 0.28 + 0.24 * pulse;
      if (ref.current) ref.current.scale.setScalar(1 + 0.025 * pulse);
    } else {
      matRef.current.emissiveIntensity = highlight ? 0.35 : 0;
      if (ref.current) ref.current.scale.setScalar(1);
    }
  });
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    items.forEach((p, i) => {
      dummy.position.copy(p);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (!ghost) {
        mesh.setColorAt(i, sampleVoxelTone(p, tone, 0.08));
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.count = items.length;
    mesh.computeBoundingSphere();
  }, [items, dummy, ghost, tone]);
  if (items.length === 0) return null;
  const fade = ghost ? 0.34 : opacity;
  return (
    <instancedMesh ref={ref} args={[chamferGeo, undefined, items.length]} frustumCulled={false} raycast={() => {}} castShadow={!ghost} receiveShadow={!ghost} dispose={null}>
      <meshStandardMaterial
        ref={matRef}
        color={color}
        roughness={roughness}
        metalness={metalness}
        emissive={highlight ? "#e8b85a" : "#000000"}
        emissiveIntensity={highlight ? 0.35 : 0}
        transparent={fade < 1}
        opacity={fade}
        depthWrite={!ghost && fade >= 1}
      />
    </instancedMesh>
  );
}

function Piece({
  definitionId,
  tx,
  ty,
  rotation,
  materials,
  ghost,
  highlight,
}: {
  definitionId: string;
  tx: number;
  ty: number;
  rotation: 0 | 1 | 2 | 3;
  materials?: Record<string, string>;
  ghost?: boolean;
  highlight?: boolean;
}) {
  const y0 = groundY(getWorld(), tx, ty);
  const voxels = useMemo(
    () => worldVoxels(definitionId, tx, ty, rotation, y0, materials),
    [definitionId, tx, ty, rotation, y0, materials],
  );
  const layers = useMemo(() => {
    const bins = Object.fromEntries(KINDS.map((k) => [k, [] as THREE.Vector3[]])) as Record<Block, THREE.Vector3[]>;
    for (const v of voxels) bins[v.t].push(new THREE.Vector3(v.x, v.y, v.z));
    return bins;
  }, [voxels]);
  const blacksmith = useBlacksmithScene(definitionId, !ghost && !highlight);
  const pilotLoom = useSettlementHoldScene(
    "loom_workstation",
    !ghost && !highlight && definitionId === "loom" && settlementHoldPreviewEnabled(),
  );
  const kaykitFurniture = useKayKitFurnitureScene(definitionId, !ghost && !highlight && !blacksmith && !pilotLoom);
  const loomPose = definitionId === "loom" ? settlementHoldLoomTransform(tx, ty, rotation) : null;
  const tint = ghost ? ghostTint(!getHoldBuild().reason) : null;
  const shadowRect = useMemo(() => {
    if (ghost || definitionId.startsWith("floor_")) return null;
    const fp = PLACEABLE_BY_ID[definitionId]?.footprint;
    if (!fp) return { cx: tx + VOX * 0.5, cz: ty + VOX * 0.5, w: 0.9, d: 0.9 };
    let x0 = fp.x0, x1 = fp.x1, z0 = fp.z0, z1 = fp.z1;
    if (rotation === 1) { x0 = fp.z0; x1 = fp.z1; z0 = -fp.x1; z1 = -fp.x0; }
    else if (rotation === 2) { x0 = -fp.x1; x1 = -fp.x0; z0 = -fp.z1; z1 = -fp.z0; }
    else if (rotation === 3) { x0 = -fp.z1; x1 = -fp.z0; z0 = fp.x0; z1 = fp.x1; }
    const cx = tx + (x0 + x1 + 1) * VOX * 0.5;
    const cz = ty + (z0 + z1 + 1) * VOX * 0.5;
    const w = Math.max(0.7, (x1 - x0 + 1) * VOX + 0.36);
    const d = Math.max(0.7, (z1 - z0 + 1) * VOX + 0.36);
    return { cx, cz, w, d };
  }, [definitionId, ghost, rotation, tx, ty]);
  return (
    <group>
      {shadowRect && (
        <mesh
          name="placeable-contact-shadow"
          rotation={[-Math.PI / 2, 0, 0]}
          position={[shadowRect.cx, y0 + 0.014, shadowRect.cz]}
          raycast={() => {}}
        >
          <planeGeometry args={[shadowRect.w, shadowRect.d]} />
          <meshBasicMaterial map={getContactShadowTexture()} transparent opacity={0.46} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
        </mesh>
      )}
      {blacksmith ? (
        <group name={`blacksmith-${definitionId}`} position={[tx + VOX / 2, y0, ty + VOX / 2]} rotation={[0, rotation * Math.PI / 2, 0]}>
          <primitive object={blacksmith} position={[-VOX / 2, 0, -VOX / 2]} dispose={null} />
        </group>
      ) : pilotLoom && loomPose ? (
        <group
          name="settlement-hold-loom"
          position={[loomPose.x, y0, loomPose.z]}
          rotation={[0, loomPose.rotationY, 0]}
          userData={{ definitionId }}
        >
          <primitive object={pilotLoom} position={loomPose.offset} scale={loomPose.scale} dispose={null} />
        </group>
      ) : kaykitFurniture ? (
        <group name={`kaykit-furniture-${definitionId}`} position={[tx + VOX / 2, y0, ty + VOX / 2]} rotation={[0, rotation * Math.PI / 2, 0]}>
          <primitive object={kaykitFurniture} scale={0.72} dispose={null} />
        </group>
      ) : KINDS.map((k) => (
        <Layer
          key={k}
          items={layers[k]}
          color={tint ?? PALETTE[k].color}
          roughness={PALETTE[k].roughness}
          metalness={PALETTE[k].metalness}
          opacity={PALETTE[k].opacity}
          ghost={ghost}
          highlight={highlight}
        />
      ))}
    </group>
  );
}

export function Placeables() {
  const holdRev = useGame((s) => s.holdRev);
  const snap = useGame((s) => s.snap.landKey);
  void holdRev;
  void snap;
  const world = getWorld();
  const hold = getHoldBuild();
  return (
    <group>
      {world.placedObjects.map((o) => (
        <Piece
          key={o.id}
          definitionId={o.definitionId}
          tx={o.tx}
          ty={o.ty}
          rotation={o.rotation}
          materials={o.materialSlots}
          highlight={hold.instanceId === o.id}
        />
      ))}
      {hold.active && hold.definitionId && hold.tx != null && hold.ty != null ? (
        <Piece definitionId={hold.definitionId} tx={hold.tx} ty={hold.ty} rotation={hold.rotation} materials={hold.materials} ghost />
      ) : null}
    </group>
  );
}
