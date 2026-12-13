// Loads Emberhall's 27 sculpted claymation seasonal timber GLBs
// (9 species x Spring / Fall / Winter) on demand per active season.

import { useEffect, useState } from "react";
import { type BufferGeometry, Mesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { type Season, seasonForHour, subscribeSeason } from "@/game/seasons";
import { useGame } from "@/game/store";
import { TIMBER_IDS, type TimberId } from "./timber-renderer-policy";

export type SeasonalTimberMesh = {
  trunk: BufferGeometry;
  crown: BufferGeometry;
};

export type SeasonalTimberMap = Partial<Record<TimberId, SeasonalTimberMesh>>;

const seasonCache = new Map<Season, SeasonalTimberMap>();
const pendingKeys = new Map<string, Promise<SeasonalTimberMesh>>();

function loadSeasonalOne(id: TimberId, season: Season): Promise<SeasonalTimberMesh> {
  const key = `${id}-${season}`;
  const hit = seasonCache.get(season)?.[id];
  if (hit) return Promise.resolve(hit);
  let req = pendingKeys.get(key);
  if (!req) {
    req = new GLTFLoader()
      .loadAsync(`/art/lanternwood/seasonal/${id}-${season}.glb`)
      .then(({ scene }) => {
        scene.updateMatrixWorld(true);
        const tNode = scene.getObjectByName("trunk");
        const cNode = scene.getObjectByName("crown");
        if (!(tNode instanceof Mesh) || !(cNode instanceof Mesh)) {
          throw new Error(`Missing trunk/crown in ${key}`);
        }
        const trunk = tNode.geometry.clone().applyMatrix4(tNode.matrixWorld);
        const crown = cNode.geometry.clone().applyMatrix4(cNode.matrixWorld);
        trunk.computeBoundingBox();
        trunk.computeBoundingSphere();
        crown.computeBoundingBox();
        crown.computeBoundingSphere();
        const pair: SeasonalTimberMesh = { trunk, crown };
        const map = seasonCache.get(season) ?? {};
        seasonCache.set(season, { ...map, [id]: pair });
        return pair;
      });
    pendingKeys.set(key, req);
  }
  return req;
}

export function useCurrentSeason(): Season {
  const hour = useGame((s) => s.snap.hour);
  const [, setTick] = useState(0);
  useEffect(() => subscribeSeason(() => setTick((t) => t + 1)), []);
  return seasonForHour(hour);
}

export function useSeasonalTimber(): { season: Season; map: SeasonalTimberMap } {
  const season = useCurrentSeason();
  const [map, setMap] = useState<SeasonalTimberMap>(() => seasonCache.get(season) ?? {});

  useEffect(() => {
    let active = true;
    setMap(seasonCache.get(season) ?? {});
    for (const id of TIMBER_IDS) {
      void loadSeasonalOne(id, season)
        .then(() => {
          if (active) setMap(seasonCache.get(season) ?? {});
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [season]);

  return { season, map };
}
