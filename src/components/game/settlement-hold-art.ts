import { useEffect, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { placedBox } from "../../game/placeables/placement.ts";
import type { Rotation } from "../../game/placeables/schema.ts";
import { noArtRaycast } from "./lanternwood-art.ts";

export const SETTLEMENT_HOLD_QUERY = "settlement-hold";
export const SETTLEMENT_HOLD_VERSION = "v1";

export type SettlementHoldAsset = "wall_lantern" | "rust_banner" | "loom_workstation";

/** Lantern plate meets the real front-left post; the compact banner clears the doorway. */
export const SETTLEMENT_HOLD_BANK_MOUNTS = {
  lantern: { position: [-1.44, 0.62, 1.53] as [number, number, number], rotationY: Math.PI, scale: 1 },
  // Scaled standoffs meet the front wall; the cloth stays ahead of the sill.
  banner: { position: [-0.89, 1.55, 1.74] as [number, number, number], rotationY: Math.PI, scale: 0.43 },
};

/** Explicit, non-persistent opt-in. Ordinary games never request these GLBs. */
export function settlementHoldPreviewFromSearch(search: string): boolean {
  return new URLSearchParams(search).get(SETTLEMENT_HOLD_QUERY) === SETTLEMENT_HOLD_VERSION;
}

export function settlementHoldPreviewEnabled(): boolean {
  return typeof window !== "undefined" && settlementHoldPreviewFromSearch(window.location.search);
}

/**
 * Fit the centered authored loom into the existing 3x2-cell Hold footprint.
 * The source bench faces -Z; rotation 2 brings it toward the spawn camera.
 */
export function settlementHoldLoomTransform(tx: number, ty: number, rotation: Rotation) {
  const box = placedBox("loom", tx, ty, rotation);
  return {
    x: (box.x0 + box.x1) / 2,
    z: (box.z0 + box.z1) / 2,
    rotationY: rotation * Math.PI / 2,
    scale: [0.95, 1, 0.74] as [number, number, number],
    offset: [0, 0, 0.2] as [number, number, number],
    footprint: box,
  };
}

const cache = new Map<SettlementHoldAsset, Promise<THREE.Group>>();

function load(id: SettlementHoldAsset): Promise<THREE.Group> {
  let pending = cache.get(id);
  if (!pending) {
    pending = new GLTFLoader().loadAsync(`/art/settlement-hold-v1/${id}.glb`).then(({ scene }) => {
      scene.traverse((object) => {
        object.raycast = noArtRaycast;
        if (object instanceof THREE.Mesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });
      return scene;
    }).catch((error: unknown) => {
      cache.delete(id);
      throw error;
    });
    cache.set(id, pending);
  }
  return pending;
}

/** Share immutable GPU data while giving each placement its own transform tree. */
export function useSettlementHoldScene(id: SettlementHoldAsset, enabled: boolean): THREE.Group | null {
  const [loaded, setLoaded] = useState<{ id: SettlementHoldAsset; scene: THREE.Group } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    load(id).then((source) => {
      if (active) setLoaded({ id, scene: source.clone(true) });
    }).catch(() => {
      // Existing architecture/voxels remain the usable fallback.
    });
    return () => {
      active = false;
    };
  }, [id, enabled]);
  return enabled && loaded?.id === id ? loaded.scene : null;
}
