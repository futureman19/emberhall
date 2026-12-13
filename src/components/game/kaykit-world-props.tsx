import { useEffect, useState } from "react";
import { Group, Mesh, MeshStandardMaterial } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { COURT, GATE } from "../../game/atlas.ts";
import { commandWalk } from "../../game/player.ts";
import { KAYKIT_CRAFT_HUBS } from "../../game/craft.ts";
import { groundY } from "../../game/height.ts";
import { getWorld } from "../../game/live.ts";
import { useGame } from "../../game/store.ts";
import { addCreaseLines, applyClayMaterial } from "./clay-surface";

const CRAFT_HUB_BY_ID = new Map(KAYKIT_CRAFT_HUBS.map((h) => [h.id, h]));

type WorldPropSpec = {
  id: string;
  file: string;
  x: number;
  z: number;
  rotY: number;
  scale: number;
};

const GREYBARROW_MOUTH = { tx: 110, ty: 428 };
const CAIRN_OF_ASH = { tx: 64, ty: 96 };
const MILLCROSS = { tx: 96, ty: 300 };
const KINGSFORD = { tx: 176, ty: 336 };
const SOUTHMERE = { tx: 360, ty: 460 };
const HEARTHFEN = { tx: 400, ty: 168 };
const IRONFOLD = { tx: 420, ty: 268 };
const BRINEGATE = { tx: 470, ty: 420 };
const OAKSTAND = { tx: 248, ty: 148 };
const WOLFHOLLOW = { tx: 188, ty: 88 };
const RIDGEWATCH = { tx: 250, ty: 48 };
const THE_FORD = { tx: 256, ty: 384 };

const WORLD_PROPS: WorldPropSpec[] = [
  // Emberhall Courtyard — tuned clear of bank (+5, +3) and banker (+2, +1)
  { id: "barrel-w1", file: "props/barrel_large.gltf.glb", x: COURT.tx - 4.2, z: COURT.ty + 1.4, rotY: 0.4, scale: 0.68 },
  { id: "barrel-w2", file: "props/barrel_large.gltf.glb", x: COURT.tx - 5.0, z: COURT.ty + 2.1, rotY: 1.2, scale: 0.64 },
  { id: "crates-w", file: "props/box_stacked.gltf.glb", x: COURT.tx - 4.8, z: COURT.ty + 0.2, rotY: 0.25, scale: 0.65 },
  { id: "keg-e1", file: "props/keg.gltf.glb", x: COURT.tx + 7.4, z: COURT.ty + 1.0, rotY: -0.6, scale: 0.68 },
  { id: "table-e", file: "props/table_medium.gltf.glb", x: COURT.tx + 8.2, z: COURT.ty + 2.4, rotY: 0.15, scale: 0.72 },
  { id: "crates-s", file: "props/box_stacked.gltf.glb", x: COURT.tx - 4.5, z: COURT.ty + 6.2, rotY: 1.4, scale: 0.64 },
  { id: "banner-l", file: "props/banner_patternA_red.gltf.glb", x: COURT.tx - 3.0, z: COURT.ty - 2.0, rotY: 0.0, scale: 0.82 },
  { id: "banner-r", file: "props/banner_patternA_red.gltf.glb", x: COURT.tx + 3.0, z: COURT.ty - 2.0, rotY: 0.0, scale: 0.82 },

  // Emberhall South Gate — twin stone pillars + lit torches
  { id: "gate-pillar-l", file: "props/pillar_decorated.gltf.glb", x: GATE.tx - 3.2, z: GATE.ty, rotY: 0, scale: 0.9 },
  { id: "gate-pillar-r", file: "props/pillar_decorated.gltf.glb", x: GATE.tx + 3.2, z: GATE.ty, rotY: 0, scale: 0.9 },
  { id: "gate-torch-l", file: "props/torch_lit.gltf.glb", x: GATE.tx - 2.6, z: GATE.ty + 0.8, rotY: 0, scale: 0.85 },
  { id: "gate-torch-r", file: "props/torch_lit.gltf.glb", x: GATE.tx + 2.6, z: GATE.ty + 0.8, rotY: 0, scale: 0.85 },

  // Emberhall Village Landmarks & Trees — tuned spacing & scale
  { id: "well-court", file: "medieval/building_well_red.gltf", x: COURT.tx - 3.4, z: COURT.ty + 7.4, rotY: 0.3, scale: 1.45 },
  { id: "market-e", file: "medieval/building_market_red.gltf", x: COURT.tx + 12.5, z: COURT.ty + 6.0, rotY: -0.5, scale: 1.9 },
  { id: "cottage-w", file: "medieval/building_home_A_red.gltf", x: COURT.tx - 14.0, z: COURT.ty + 8.5, rotY: 0.65, scale: 2.1 },
  { id: "tower-nw", file: "medieval/building_tower_A_red.gltf", x: COURT.tx - 15.0, z: COURT.ty - 9.5, rotY: 0.3, scale: 2.3 },
  { id: "windmill-ne", file: "medieval/building_windmill_red.gltf", x: COURT.tx + 16.5, z: COURT.ty - 10.0, rotY: -0.7, scale: 2.4 },
  { id: "trees-nw", file: "medieval/trees_A_large.gltf", x: COURT.tx - 10.5, z: COURT.ty - 6.5, rotY: 0.2, scale: 1.95 },
  { id: "trees-ne", file: "medieval/trees_A_medium.gltf", x: COURT.tx + 12.0, z: COURT.ty - 5.5, rotY: 1.1, scale: 1.9 },
  { id: "tree-sw1", file: "medieval/tree_single_A.gltf", x: COURT.tx - 9.5, z: COURT.ty + 5.2, rotY: 0.8, scale: 1.85 },
  { id: "tree-se1", file: "medieval/tree_single_B.gltf", x: COURT.tx + 10.2, z: COURT.ty + 10.5, rotY: -0.4, scale: 1.85 },
  { id: "trees-s", file: "medieval/trees_A_medium.gltf", x: COURT.tx - 6.5, z: COURT.ty + 13.5, rotY: 2.1, scale: 1.9 },

  // Greybarrow Tomb Entrance — stone arch, decorated pillars, lit torches & rubble
  { id: "gb-arch", file: "props/wall_arched.gltf.glb", x: GREYBARROW_MOUTH.tx, z: GREYBARROW_MOUTH.ty - 1.5, rotY: 0, scale: 1.1 },
  { id: "gb-pillar-l", file: "props/pillar_decorated.gltf.glb", x: GREYBARROW_MOUTH.tx - 3.0, z: GREYBARROW_MOUTH.ty + 0.5, rotY: 0, scale: 1.0 },
  { id: "gb-pillar-r", file: "props/pillar_decorated.gltf.glb", x: GREYBARROW_MOUTH.tx + 3.0, z: GREYBARROW_MOUTH.ty + 0.5, rotY: 0, scale: 1.0 },
  { id: "gb-torch-l", file: "props/torch_lit.gltf.glb", x: GREYBARROW_MOUTH.tx - 2.2, z: GREYBARROW_MOUTH.ty + 1.2, rotY: 0, scale: 0.9 },
  { id: "gb-torch-r", file: "props/torch_lit.gltf.glb", x: GREYBARROW_MOUTH.tx + 2.2, z: GREYBARROW_MOUTH.ty + 1.2, rotY: 0, scale: 0.9 },
  { id: "gb-rubble-l", file: "props/rubble_large.gltf.glb", x: GREYBARROW_MOUTH.tx - 4.4, z: GREYBARROW_MOUTH.ty - 0.8, rotY: 0.7, scale: 0.95 },
  { id: "gb-rubble-r", file: "props/rubble_large.gltf.glb", x: GREYBARROW_MOUTH.tx + 4.2, z: GREYBARROW_MOUTH.ty + 2.0, rotY: -1.1, scale: 0.9 },

  // Cairn of Ash Ruins — stone pillars, torches & rubble
  { id: "ash-pillar-1", file: "props/pillar_decorated.gltf.glb", x: CAIRN_OF_ASH.tx - 4.5, z: CAIRN_OF_ASH.ty - 3.5, rotY: 0.2, scale: 1.0 },
  { id: "ash-pillar-2", file: "props/pillar_decorated.gltf.glb", x: CAIRN_OF_ASH.tx + 4.5, z: CAIRN_OF_ASH.ty - 3.5, rotY: -0.3, scale: 1.0 },
  { id: "ash-torch-1", file: "props/torch_lit.gltf.glb", x: CAIRN_OF_ASH.tx - 3.2, z: CAIRN_OF_ASH.ty + 2.5, rotY: 0, scale: 0.9 },
  { id: "ash-torch-2", file: "props/torch_lit.gltf.glb", x: CAIRN_OF_ASH.tx + 3.2, z: CAIRN_OF_ASH.ty + 2.5, rotY: 0, scale: 0.9 },
  { id: "ash-rubble", file: "props/rubble_large.gltf.glb", x: CAIRN_OF_ASH.tx + 5.0, z: CAIRN_OF_ASH.ty + 1.0, rotY: 1.3, scale: 1.0 },

  // Millcross Village — windmill, market stall, cottage, well & trees
  { id: "mc-windmill", file: "medieval/building_windmill_red.gltf", x: MILLCROSS.tx - 8.5, z: MILLCROSS.ty - 6.0, rotY: 0.5, scale: 2.4 },
  { id: "mc-market", file: "medieval/building_market_red.gltf", x: MILLCROSS.tx + 7.5, z: MILLCROSS.ty + 3.0, rotY: -0.4, scale: 1.9 },
  { id: "mc-cottage", file: "medieval/building_home_A_red.gltf", x: MILLCROSS.tx - 9.0, z: MILLCROSS.ty + 6.5, rotY: 0.9, scale: 2.1 },
  { id: "mc-well", file: "medieval/building_well_red.gltf", x: MILLCROSS.tx + 1.5, z: MILLCROSS.ty + 5.5, rotY: 0.2, scale: 1.45 },
  { id: "mc-trees-1", file: "medieval/trees_A_large.gltf", x: MILLCROSS.tx + 10.5, z: MILLCROSS.ty - 5.5, rotY: 0.6, scale: 1.95 },
  { id: "mc-trees-2", file: "medieval/tree_single_A.gltf", x: MILLCROSS.tx - 4.5, z: MILLCROSS.ty + 10.0, rotY: 1.4, scale: 1.85 },

  // Kingsford Capital — twin towers, market row, cottages, banners & well
  { id: "kf-tower-w", file: "medieval/building_tower_A_red.gltf", x: KINGSFORD.tx - 13.5, z: KINGSFORD.ty - 8.0, rotY: 0.2, scale: 2.5 },
  { id: "kf-tower-e", file: "medieval/building_tower_A_red.gltf", x: KINGSFORD.tx + 13.5, z: KINGSFORD.ty - 8.0, rotY: -0.2, scale: 2.5 },
  { id: "kf-market-w", file: "medieval/building_market_red.gltf", x: KINGSFORD.tx - 8.0, z: KINGSFORD.ty + 4.5, rotY: 0.3, scale: 2.0 },
  { id: "kf-market-e", file: "medieval/building_market_red.gltf", x: KINGSFORD.tx + 8.5, z: KINGSFORD.ty + 4.5, rotY: -0.3, scale: 2.0 },
  { id: "kf-cottage-w", file: "medieval/building_home_A_red.gltf", x: KINGSFORD.tx - 15.0, z: KINGSFORD.ty + 9.0, rotY: 0.7, scale: 2.2 },
  { id: "kf-cottage-e", file: "medieval/building_home_A_red.gltf", x: KINGSFORD.tx + 15.0, z: KINGSFORD.ty + 9.0, rotY: -0.7, scale: 2.2 },
  { id: "kf-well", file: "medieval/building_well_red.gltf", x: KINGSFORD.tx, z: KINGSFORD.ty + 8.5, rotY: 0, scale: 1.5 },
  { id: "kf-banner-l", file: "props/banner_patternA_red.gltf.glb", x: KINGSFORD.tx - 5.0, z: KINGSFORD.ty - 4.0, rotY: 0, scale: 0.9 },
  { id: "kf-banner-r", file: "props/banner_patternA_red.gltf.glb", x: KINGSFORD.tx + 5.0, z: KINGSFORD.ty - 4.0, rotY: 0, scale: 0.9 },
  { id: "kf-trees-n", file: "medieval/trees_A_large.gltf", x: KINGSFORD.tx - 18.0, z: KINGSFORD.ty - 2.0, rotY: 0.4, scale: 2.0 },
  { id: "kf-trees-e", file: "medieval/trees_A_medium.gltf", x: KINGSFORD.tx + 18.0, z: KINGSFORD.ty + 1.0, rotY: 1.2, scale: 2.0 },

  // Southmere Village — waterside cottages, market, well & lush trees
  { id: "sm-cottage-1", file: "medieval/building_home_A_red.gltf", x: SOUTHMERE.tx - 9.0, z: SOUTHMERE.ty - 5.5, rotY: 0.4, scale: 2.1 },
  { id: "sm-cottage-2", file: "medieval/building_home_A_red.gltf", x: SOUTHMERE.tx + 9.5, z: SOUTHMERE.ty - 4.5, rotY: -0.6, scale: 2.1 },
  { id: "sm-market", file: "medieval/building_market_red.gltf", x: SOUTHMERE.tx - 7.5, z: SOUTHMERE.ty + 6.0, rotY: 0.5, scale: 1.9 },
  { id: "sm-well", file: "medieval/building_well_red.gltf", x: SOUTHMERE.tx + 2.0, z: SOUTHMERE.ty + 5.0, rotY: 0.1, scale: 1.45 },
  { id: "sm-trees-1", file: "medieval/trees_A_large.gltf", x: SOUTHMERE.tx + 12.0, z: SOUTHMERE.ty + 6.5, rotY: 0.9, scale: 2.0 },
  { id: "sm-trees-2", file: "medieval/tree_single_B.gltf", x: SOUTHMERE.tx - 11.5, z: SOUTHMERE.ty + 2.0, rotY: 1.7, scale: 1.9 },

  // Hearthfen — marshland cottages, well, supply barrels & trees
  { id: "hf-cottage-1", file: "medieval/building_home_A_red.gltf", x: HEARTHFEN.tx - 8.5, z: HEARTHFEN.ty - 5.0, rotY: 0.3, scale: 2.1 },
  { id: "hf-cottage-2", file: "medieval/building_home_A_red.gltf", x: HEARTHFEN.tx + 9.0, z: HEARTHFEN.ty + 4.5, rotY: -0.7, scale: 2.0 },
  { id: "hf-well", file: "medieval/building_well_red.gltf", x: HEARTHFEN.tx - 1.5, z: HEARTHFEN.ty + 5.0, rotY: 0.4, scale: 1.45 },
  { id: "hf-barrels", file: "props/barrel_large.gltf.glb", x: HEARTHFEN.tx + 4.5, z: HEARTHFEN.ty - 2.0, rotY: 0.8, scale: 0.7 },
  { id: "hf-trees", file: "medieval/trees_A_large.gltf", x: HEARTHFEN.tx + 10.5, z: HEARTHFEN.ty - 6.0, rotY: 1.3, scale: 2.0 },

  // Ironfold — mining watchtower, market/smithy, cottage, crates, torches & rubble
  { id: "if-tower", file: "medieval/building_tower_A_red.gltf", x: IRONFOLD.tx + 10.5, z: IRONFOLD.ty - 7.5, rotY: -0.4, scale: 2.4 },
  { id: "if-market", file: "medieval/building_market_red.gltf", x: IRONFOLD.tx - 8.0, z: IRONFOLD.ty + 4.0, rotY: 0.3, scale: 1.95 },
  { id: "if-cottage", file: "medieval/building_home_A_red.gltf", x: IRONFOLD.tx - 10.0, z: IRONFOLD.ty - 6.0, rotY: 0.6, scale: 2.1 },
  { id: "if-crates", file: "props/box_stacked.gltf.glb", x: IRONFOLD.tx + 5.0, z: IRONFOLD.ty + 3.5, rotY: 0.5, scale: 0.75 },
  { id: "if-torch-1", file: "props/torch_lit.gltf.glb", x: IRONFOLD.tx + 6.5, z: IRONFOLD.ty - 3.5, rotY: 0, scale: 0.9 },
  { id: "if-rubble", file: "props/rubble_large.gltf.glb", x: IRONFOLD.tx + 12.0, z: IRONFOLD.ty + 2.5, rotY: 1.1, scale: 1.0 },

  // Brinegate — coastal watchtower, market, twin cottages, barrels & well
  { id: "bg-tower", file: "medieval/building_tower_A_red.gltf", x: BRINEGATE.tx + 10.0, z: BRINEGATE.ty - 7.0, rotY: -0.3, scale: 2.35 },
  { id: "bg-cottage-1", file: "medieval/building_home_A_red.gltf", x: BRINEGATE.tx - 9.5, z: BRINEGATE.ty - 5.0, rotY: 0.5, scale: 2.1 },
  { id: "bg-cottage-2", file: "medieval/building_home_A_red.gltf", x: BRINEGATE.tx - 9.0, z: BRINEGATE.ty + 7.0, rotY: 0.8, scale: 2.05 },
  { id: "bg-market", file: "medieval/building_market_red.gltf", x: BRINEGATE.tx + 7.5, z: BRINEGATE.ty + 5.0, rotY: -0.5, scale: 1.9 },
  { id: "bg-well", file: "medieval/building_well_red.gltf", x: BRINEGATE.tx + 1.0, z: BRINEGATE.ty + 5.5, rotY: 0.2, scale: 1.45 },
  { id: "bg-keg", file: "props/keg.gltf.glb", x: BRINEGATE.tx + 4.5, z: BRINEGATE.ty + 2.5, rotY: 0.4, scale: 0.72 },

  // Emberhall Resource & Crafting Props (lumber, stone, weaponrack, archery target, sacks, bucket)
  { id: "eh-lumber", file: "medieval/resource_lumber.gltf", x: COURT.tx - 7.5, z: COURT.ty + 2.5, rotY: 0.4, scale: 1.5 },
  { id: "eh-stone", file: "medieval/resource_stone.gltf", x: COURT.tx + 9.2, z: COURT.ty - 1.5, rotY: 0.9, scale: 1.5 },
  { id: "eh-weaponrack", file: "medieval/weaponrack.gltf", x: COURT.tx - 5.8, z: COURT.ty - 2.6, rotY: 0.2, scale: 1.7 },
  { id: "eh-target", file: "medieval/target.gltf", x: COURT.tx + 8.8, z: COURT.ty + 8.5, rotY: -0.6, scale: 1.6 },
  { id: "eh-sack", file: "medieval/sack.gltf", x: COURT.tx - 2.2, z: COURT.ty + 7.0, rotY: 0.3, scale: 1.5 },
  { id: "eh-bucket", file: "medieval/bucket_water.gltf", x: COURT.tx - 4.4, z: COURT.ty + 7.6, rotY: 0.1, scale: 1.5 },
  { id: "eh-blacksmith", file: "medieval/building_blacksmith_red.gltf", x: COURT.tx + 15.5, z: COURT.ty + 1.5, rotY: -0.9, scale: 2.1 },

  // Oakstand Woods — lumbermill, felled stumps, stacked lumber, camp tent & boulders
  { id: "os-lumbermill", file: "medieval/building_lumbermill_red.gltf", x: OAKSTAND.tx - 6.0, z: OAKSTAND.ty - 4.0, rotY: 0.4, scale: 2.2 },
  { id: "os-lumber-1", file: "medieval/resource_lumber.gltf", x: OAKSTAND.tx + 2.5, z: OAKSTAND.ty + 2.0, rotY: 0.8, scale: 1.6 },
  { id: "os-stump-1", file: "medieval/tree_single_A_cut.gltf", x: OAKSTAND.tx + 6.0, z: OAKSTAND.ty - 2.0, rotY: 0.3, scale: 1.8 },
  { id: "os-stump-2", file: "medieval/tree_single_A_cut.gltf", x: OAKSTAND.tx - 2.0, z: OAKSTAND.ty + 6.5, rotY: 1.7, scale: 1.8 },
  { id: "os-trees-1", file: "medieval/trees_A_large.gltf", x: OAKSTAND.tx + 9.0, z: OAKSTAND.ty + 5.0, rotY: 0.5, scale: 2.1 },
  { id: "os-rock-1", file: "medieval/rock_single_A.gltf", x: OAKSTAND.tx - 9.0, z: OAKSTAND.ty + 4.0, rotY: 1.1, scale: 1.9 },

  // Wolfhollow — ranger camp tent, boulders & trees
  { id: "wh-tent", file: "medieval/tent.gltf", x: WOLFHOLLOW.tx - 3.5, z: WOLFHOLLOW.ty + 2.0, rotY: 0.6, scale: 1.8 },
  { id: "wh-trees", file: "medieval/trees_A_large.gltf", x: WOLFHOLLOW.tx + 6.5, z: WOLFHOLLOW.ty - 4.0, rotY: 1.2, scale: 2.2 },
  { id: "wh-rock-1", file: "medieval/rock_single_B.gltf", x: WOLFHOLLOW.tx - 7.0, z: WOLFHOLLOW.ty - 3.0, rotY: 0.4, scale: 2.0 },
  { id: "wh-rock-2", file: "medieval/rock_single_C.gltf", x: WOLFHOLLOW.tx + 4.5, z: WOLFHOLLOW.ty + 6.0, rotY: 2.0, scale: 1.8 },

  // Ironfold Mine & Ore Piles
  { id: "if-mine", file: "medieval/building_mine_red.gltf", x: IRONFOLD.tx + 3.5, z: IRONFOLD.ty - 10.5, rotY: 0.2, scale: 2.3 },
  { id: "if-stone-1", file: "medieval/resource_stone.gltf", x: IRONFOLD.tx + 7.5, z: IRONFOLD.ty - 6.0, rotY: 0.5, scale: 1.7 },
  { id: "if-rock-1", file: "medieval/rock_single_A.gltf", x: IRONFOLD.tx - 4.0, z: IRONFOLD.ty - 9.0, rotY: 0.9, scale: 2.1 },

  // Ridgewatch & The Ford — boulders, camp tent & trees
  { id: "rw-rock-1", file: "medieval/rock_single_B.gltf", x: RIDGEWATCH.tx - 6.0, z: RIDGEWATCH.ty + 3.0, rotY: 0.4, scale: 2.2 },
  { id: "rw-rock-2", file: "medieval/rock_single_C.gltf", x: RIDGEWATCH.tx + 6.5, z: RIDGEWATCH.ty - 2.5, rotY: 1.5, scale: 2.1 },
  { id: "rw-tent", file: "medieval/tent.gltf", x: RIDGEWATCH.tx + 1.5, z: RIDGEWATCH.ty + 4.5, rotY: -0.4, scale: 1.8 },
  { id: "fd-trees", file: "medieval/trees_A_medium.gltf", x: THE_FORD.tx - 8.5, z: THE_FORD.ty - 3.5, rotY: 0.7, scale: 2.0 },
  { id: "fd-rock", file: "medieval/rock_single_A.gltf", x: THE_FORD.tx + 7.5, z: THE_FORD.ty + 2.5, rotY: 1.2, scale: 1.9 },
];

const propCache = new Map<string, Group>();
const propPending = new Map<string, Promise<Group>>();

function loadProp(file: string): Promise<Group> {
  const hit = propCache.get(file);
  if (hit) return Promise.resolve(hit);
  let req = propPending.get(file);
  if (!req) {
    req = new GLTFLoader().loadAsync(`/art/kaykit/${file}`).then(({ scene }) => {
      scene.traverse((obj) => {
        if (obj instanceof Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          if (obj.material instanceof MeshStandardMaterial) {
            applyClayMaterial(obj.material, 0.93, 0.04);
          }
          const isTree = file.includes("tree");
          addCreaseLines(obj, isTree ? 32 : 26, isTree ? 0.26 : 0.44, isTree ? "#1c2614" : "#221a14");
        }
      });
      propCache.set(file, scene);
      return scene;
    });
    propPending.set(file, req);
  }
  return req;
}

export function KayKitWorldProps() {
  const [items, setItems] = useState<{ spec: WorldPropSpec; scene: Group; y: number }[]>([]);
  const [hoveredHubId, setHoveredHubId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const w = getWorld();
    Promise.all(
      WORLD_PROPS.map(async (spec) => {
        const base = await loadProp(spec.file);
        return { spec, scene: base.clone(true), y: groundY(w, spec.x, spec.z) };
      }),
    )
      .then((loaded) => {
        if (active) setItems(loaded);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (items.length === 0) return null;
  return (
    <group name="kaykit-world-props">
      {items.map(({ spec, scene, y }) => {
        const hub = CRAFT_HUB_BY_ID.get(spec.id);
        if (!hub) {
          return (
            <primitive
              key={spec.id}
              object={scene}
              position={[spec.x, y, spec.z]}
              rotation={[0, spec.rotY, 0]}
              scale={spec.scale}
            />
          );
        }
        const hovered = hoveredHubId === spec.id;
        return (
          <group
            key={spec.id}
            position={[spec.x, y, spec.z]}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHoveredHubId(spec.id);
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              setHoveredHubId((cur) => (cur === spec.id ? null : cur));
              document.body.style.cursor = "";
            }}
            onClick={(e) => {
              e.stopPropagation();
              const w = getWorld();
              const self = w.people.find((p) => p.isPlayer);
              if (self && Math.hypot(self.x - hub.x, self.z - hub.z) <= 6.5) {
                useGame.getState().openCraftGump();
              } else {
                commandWalk(w, Math.round(hub.x), Math.round(hub.z));
              }
            }}
          >
            <primitive object={scene} rotation={[0, spec.rotY, 0]} scale={spec.scale} />
            <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[2.1, 2.55, 32]} />
              <meshBasicMaterial color="#e8b85c" transparent opacity={hovered ? 0.85 : 0.35} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
