import { useEffect, useState } from "react";
import { Group, Mesh, MeshStandardMaterial } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { useDeathGeometry } from "./death-geometry.ts";
import { groundY } from "@/game/height";
import { getWorld } from "@/game/live";
import { useGame } from "@/game/store";
import { useFieldPropGeometry } from "./field-prop-art";
import { noArtRaycast } from "./lanternwood-art";

const lootCache = new Map<string, Group>();
const lootPending = new Map<string, Promise<Group>>();

function loadLootModel(url: string): Promise<Group> {
  const hit = lootCache.get(url);
  if (hit) return Promise.resolve(hit);
  let req = lootPending.get(url);
  if (!req) {
    req = new GLTFLoader().loadAsync(url).then(({ scene }) => {
      scene.traverse((obj) => {
        obj.raycast = noArtRaycast;
        if (obj instanceof Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          if (obj.material instanceof MeshStandardMaterial) {
            obj.material.roughness = Math.max(obj.material.roughness, 0.78);
          }
        }
      });
      lootCache.set(url, scene);
      return scene;
    });
    lootPending.set(url, req);
  }
  return req;
}

function lootModelFor(p: { gold?: number; items?: Partial<Record<string, number>> }): { url: string; scale: number } {
  const keys = Object.keys(p.items ?? {});
  if ((p.gold ?? 0) > 0 && keys.length === 0) {
    return { url: "/art/kaykit/props/coin_stack_large.gltf.glb", scale: 0.42 };
  }
  if (keys.some((k) => k.includes("wood") || k.includes("log") || k.includes("plank"))) {
    return { url: "/art/kaykit/medieval/resource_lumber.gltf", scale: 0.75 };
  }
  if (keys.some((k) => k.includes("ore") || k.includes("stone") || k.includes("ingot"))) {
    return { url: "/art/kaykit/medieval/resource_stone.gltf", scale: 0.75 };
  }
  return { url: "/art/kaykit/medieval/sack.gltf", scale: 0.95 };
}

function KayKitLootMesh({
  pile,
  x,
  y,
  z,
}: {
  pile: { id: string; gold?: number; items?: Partial<Record<string, number>> };
  x: number;
  y: number;
  z: number;
}) {
  const spec = lootModelFor(pile);
  const [scene, setScene] = useState<Group | null>(() => (lootCache.has(spec.url) ? lootCache.get(spec.url)!.clone(true) : null));
  useEffect(() => {
    let active = true;
    void loadLootModel(spec.url)
      .then((base) => {
        if (active) setScene(base.clone(true));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [spec.url]);
  if (!scene) return null;
  return (
    <group position={[x, y, z]}>
      <primitive name={`kaykit-loot-${pile.id}`} object={scene} scale={spec.scale} dispose={null} />
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noArtRaycast}>
        <ringGeometry args={[0.26, 0.36, 20]} />
        <meshBasicMaterial color="#e8b85c" transparent opacity={0.48} />
      </mesh>
    </group>
  );
}

function DeathBody({ tx, ty }: { tx: number; ty: number }) {
  const parts = useDeathGeometry();
  const y = groundY(getWorld(), tx, ty);
  return (
    <group position={[tx, y + 0.16, ty]} rotation={[Math.PI / 2, 0.35, 0]}>
      <mesh position={[0, 0.22, 0]} castShadow={!parts}>
        <boxGeometry args={[0.4, 0.72, 0.26]} />
        <meshStandardMaterial color="#6a3a32" roughness={0.92} colorWrite={!parts} depthWrite={!parts} />
      </mesh>
      <mesh position={[0, 0.64, 0.02]} castShadow={!parts}>
        <boxGeometry args={[0.28, 0.26, 0.24]} />
        <meshStandardMaterial color="#c9c3b6" roughness={0.85} colorWrite={!parts} depthWrite={!parts} />
      </mesh>
      <mesh position={[0, 0.2, 0.14]} castShadow={!parts}>
        <boxGeometry args={[0.48, 0.78, 0.1]} />
        <meshStandardMaterial color="#4a322c" roughness={0.95} colorWrite={!parts} depthWrite={!parts} />
      </mesh>
      {parts && <group>
        <mesh name="authored-death-tunic" geometry={parts.death_tunic} position={[0, 0.22, 0]} castShadow raycast={noArtRaycast} dispose={null}><meshStandardMaterial color="#6a3a32" roughness={0.92} /></mesh>
        <mesh name="authored-death-head" geometry={parts.death_head} position={[0, 0.64, 0.02]} castShadow raycast={noArtRaycast} dispose={null}><meshStandardMaterial color="#c9c3b6" roughness={0.85} /></mesh>
        <mesh name="authored-death-shroud" geometry={parts.death_shroud} position={[0, 0.2, 0.14]} castShadow raycast={noArtRaycast} dispose={null}><meshStandardMaterial color="#4a322c" roughness={0.95} /></mesh>
      </group>}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.08]}>
        <ringGeometry args={[0.28, 0.42, 12]} />
        <meshBasicMaterial color="#a85a42" transparent opacity={0.45} />
      </mesh>
    </group>
  );
}

export function Piles() {
  const props = useFieldPropGeometry();
  const piles = useGame((s) => s.snap.piles);
  return (
    <group>
      {piles.map((p) => {
        if (p.source === "death") return <DeathBody key={p.id} tx={p.tx} ty={p.ty} />;
        const y = groundY(getWorld(), p.tx, p.ty);
        return (
          <group key={p.id}>
            <KayKitLootMesh pile={p} x={p.tx} y={y} z={p.ty} />
            <mesh position={[p.tx, y + 0.12, p.ty]} castShadow={false}>
              <boxGeometry args={[0.48, 0.24, 0.44]} />
              <meshStandardMaterial color={p.source === "corpse" ? "#6a4a42" : "#c9c3b6"} roughness={0.95} colorWrite={false} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
