import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { groundY } from "../../game/height.ts";
import { useGame } from "../../game/store.ts";
import {
  WAVE2_ASSET_IDS,
  WAVE2_PLACEMENTS,
  wave2GlbUrl,
  type Wave2AssetId,
} from "./colab-wave2-props-data.ts";

const templateCache = new Map<Wave2AssetId, Promise<THREE.Group>>();
const noPick = () => {};

function loadWave2Template(id: Wave2AssetId): Promise<THREE.Group> {
  let pending = templateCache.get(id);
  if (!pending) {
    pending = new GLTFLoader()
      .loadAsync(wave2GlbUrl(id))
      .then(({ scene }) => {
        scene.traverse((obj) => {
          obj.raycast = noPick;
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        return scene;
      })
      .catch((err: unknown) => {
        templateCache.delete(id);
        throw err;
      });
    templateCache.set(id, pending);
  }
  return pending;
}

/**
 * Renders the curated Wave 2 Colab GLB props (Packs 6-8: Terrain, Flora, Animals)
 * as non-blocking, zero-raycast world dressing anchored to live terrain height.
 */
export function ColabWave2Props() {
  const world = useGame((s) => s.world);
  const [templates, setTemplates] = useState<Partial<Record<Wave2AssetId, THREE.Group>>>({});

  useEffect(() => {
    let alive = true;
    for (const id of WAVE2_ASSET_IDS) {
      loadWave2Template(id)
        .then((group) => {
          if (!alive) return;
          setTemplates((prev) => (prev[id] === group ? prev : { ...prev, [id]: group }));
        })
        .catch(() => {
          /* Decorative dressing fails silently so gameplay is never interrupted. */
        });
    }
    return () => {
      alive = false;
    };
  }, []);

  const instances = useMemo(() => {
    const out: { key: string; object: THREE.Group; pos: [number, number, number]; rotY: number; scale: number }[] = [];
    WAVE2_PLACEMENTS.forEach((p, idx) => {
      const tpl = templates[p.id];
      if (!tpl) return;
      const y = groundY(world, p.x, p.z) + (p.yOffset ?? 0);
      out.push({
        key: `${p.id}-${idx}`,
        object: tpl.clone(true),
        pos: [p.x, y, p.z],
        rotY: p.rotY,
        scale: p.scale ?? 1,
      });
    });
    return out;
  }, [templates, world]);

  return (
    <group name="colab-wave2-props" dispose={null}>
      {instances.map((inst) => (
        <primitive
          key={inst.key}
          object={inst.object}
          position={inst.pos}
          rotation={[0, inst.rotY, 0]}
          scale={inst.scale}
        />
      ))}
    </group>
  );
}
