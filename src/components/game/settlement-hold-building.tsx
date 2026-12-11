import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { SETTLEMENT_HOLD_BANK_MOUNTS, settlementHoldPreviewEnabled, useSettlementHoldScene } from "./settlement-hold-art";

const PROBE_NAMES = [
  "settlement-hold-bank-lantern",
  "settlement-hold-bank-banner",
  "settlement-hold-loom",
] as const;

declare global {
  interface Window {
    __emberSettlementHold?: {
      getState: () => {
        preview: boolean;
        objects: Array<Record<string, unknown>>;
      };
    };
  }
}

/** Dev/QA-only scene evidence; no renderer or simulation mutation. */
function SettlementHoldProbe() {
  const { scene, camera, gl } = useThree();
  useEffect(() => {
    const qa = import.meta.env.DEV || new URLSearchParams(window.location.search).has("qa");
    if (!qa || !settlementHoldPreviewEnabled()) return;
    const probe = {
      getState: () => {
        scene.updateMatrixWorld(true);
        camera.updateMatrixWorld(true);
        const rect = gl.domElement.getBoundingClientRect();
        const raycaster = new THREE.Raycaster();
        const hierarchyVisible = (candidate: THREE.Object3D) => {
          for (let parent: THREE.Object3D | null = candidate; parent; parent = parent.parent) {
            if (!parent.visible) return false;
          }
          return true;
        };
        return {
          preview: settlementHoldPreviewEnabled(),
          objects: PROBE_NAMES.map((name) => {
            const object = scene.getObjectByName(name);
            if (!object) return { name, present: false };
            const visible = hierarchyVisible(object);
            const bounds = new THREE.Box3().setFromObject(object);
            const center = bounds.getCenter(new THREE.Vector3());
            const ndc = center.clone().project(camera);
            let meshes = 0;
            let triangles = 0;
            const occlusion: Array<Record<string, unknown>> = [];
            const materialNames = new Set<string>();
            object.traverse((child) => {
              if (!(child instanceof THREE.Mesh)) return;
              meshes += 1;
              const geometry = child.geometry;
              triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
              for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
                if (material) materialNames.add(material.name);
              }
              const meshCenter = new THREE.Box3().setFromObject(child).getCenter(new THREE.Vector3());
              const targetDistance = camera.position.distanceTo(meshCenter);
              const direction = meshCenter.clone().sub(camera.position).normalize();
              raycaster.set(camera.position, direction);
              const blockers = raycaster.intersectObjects(scene.children, true).filter((hit) => {
                if (!(hit.object instanceof THREE.Mesh) || hit.distance >= targetDistance - 0.03) return false;
                if (!hierarchyVisible(hit.object)) return false;
                for (let parent: THREE.Object3D | null = hit.object; parent; parent = parent.parent) {
                  if (parent === object) return false;
                }
                return true;
              }).slice(0, 3).map((hit) => ({
                name: hit.object.name,
                parent: hit.object.parent?.name ?? "",
                distance: hit.distance,
                gap: targetDistance - hit.distance,
                instanceId: hit.instanceId ?? null,
              }));
              if (blockers.length) occlusion.push({ mesh: child.name, targetDistance, blockers });
            });
            return {
              name,
              present: true,
              visible,
              meshes,
              triangles,
              materials: [...materialNames].sort(),
              occlusion,
              worldBounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
              ndc: ndc.toArray(),
              screen: {
                x: rect.left + (ndc.x + 1) * rect.width / 2,
                y: rect.top + (1 - ndc.y) * rect.height / 2,
              },
              onScreen: visible && Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1 && ndc.z >= -1 && ndc.z <= 1,
            };
          }),
        };
      },
    };
    window.__emberSettlementHold = probe;
    return () => {
      if (window.__emberSettlementHold === probe) delete window.__emberSettlementHold;
    };
  }, [scene, camera, gl]);
  return null;
}

/** Authored attachments use measured, separated bank mounting bays. */
export function SettlementHoldBuilding({ x, y, z }: { x: number; y: number; z: number }) {
  const enabled = settlementHoldPreviewEnabled();
  const lantern = useSettlementHoldScene("wall_lantern", enabled);
  const banner = useSettlementHoldScene("rust_banner", enabled);
  if (!enabled) return null;
  const lanternMount = SETTLEMENT_HOLD_BANK_MOUNTS.lantern;
  const bannerMount = SETTLEMENT_HOLD_BANK_MOUNTS.banner;
  return (
    <group name="settlement-hold-bank" position={[x, y, z]} userData={{ decorative: true }}>
      {lantern && (
        <primitive
          name="settlement-hold-bank-lantern"
          object={lantern}
          position={lanternMount.position}
          rotation={[0, lanternMount.rotationY, 0]}
          scale={lanternMount.scale}
          dispose={null}
        />
      )}
      {banner && (
        <primitive
          name="settlement-hold-bank-banner"
          object={banner}
          position={bannerMount.position}
          rotation={[0, bannerMount.rotationY, 0]}
          scale={bannerMount.scale}
          dispose={null}
        />
      )}
      <SettlementHoldProbe />
    </group>
  );
}
