export type Wave2AssetId =
  // Pack 6: Terrain & Ground Features
  | "mossy_shale_cliff"
  | "road_milestone_kerb"
  | "stepping_stone_ford"
  | "barrow_flagstones"
  | "ash_mound_wall"
  | "mudbank_boulder_cluster"
  // Pack 7: Foliage & Flora
  | "weeping_willow"
  | "ancient_yew"
  | "ghostwood_tree"
  | "thorn_bramble_thicket"
  | "reagent_herb_cluster"
  | "water_lily_cattails"
  // Pack 8: Animals & Ambient Wildlife
  | "red_squirrel"
  | "meadow_hare"
  | "pond_duck"
  | "barrow_raven"
  | "grazing_sheep"
  | "antlered_stag";

export interface Wave2Placement {
  id: Wave2AssetId;
  x: number;
  z: number;
  rotY: number;
  scale?: number;
  yOffset?: number;
}

export const WAVE2_ASSET_IDS: readonly Wave2AssetId[] = [
  "mossy_shale_cliff",
  "road_milestone_kerb",
  "stepping_stone_ford",
  "barrow_flagstones",
  "ash_mound_wall",
  "mudbank_boulder_cluster",
  "weeping_willow",
  "ancient_yew",
  "ghostwood_tree",
  "thorn_bramble_thicket",
  "reagent_herb_cluster",
  "water_lily_cattails",
  "red_squirrel",
  "meadow_hare",
  "pond_duck",
  "barrow_raven",
  "grazing_sheep",
  "antlered_stag",
] as const;

export function wave2GlbUrl(id: Wave2AssetId): string {
  return `/art/colab-master-qa-wave2-preview/glbs/${id}.glb`;
}

/**
 * Curated Vale placements anchored around the Emberhall pond (247..254, 301..308),
 * Kingsford road, Oakstand edge, and Greybarrow/ash outskirts.
 * Ground height is resolved dynamically from `groundY(world, x, z)` at render time.
 */
export const WAVE2_PLACEMENTS: readonly Wave2Placement[] = [
  // Pack 6 — Terrain & Ground Features
  { id: "mossy_shale_cliff", x: 242, z: 306, rotY: 0.45, scale: 1.0 },
  { id: "mossy_shale_cliff", x: 268, z: 288, rotY: 2.1, scale: 0.92 },
  { id: "road_milestone_kerb", x: 254, z: 298, rotY: 0.25, scale: 1.0 },
  { id: "road_milestone_kerb", x: 261, z: 292, rotY: 1.85, scale: 1.0 },
  { id: "stepping_stone_ford", x: 251, z: 302, rotY: 0.15, scale: 1.0 },
  { id: "barrow_flagstones", x: 274, z: 284, rotY: 0.6, scale: 1.0 },
  { id: "ash_mound_wall", x: 277, z: 282, rotY: 1.15, scale: 1.0 },
  { id: "mudbank_boulder_cluster", x: 247, z: 304, rotY: 0.8, scale: 1.0 },
  { id: "mudbank_boulder_cluster", x: 253, z: 307, rotY: 2.6, scale: 0.9 },

  // Pack 7 — Foliage & Flora
  { id: "weeping_willow", x: 246, z: 302, rotY: 0.35, scale: 1.0 },
  { id: "weeping_willow", x: 254, z: 306, rotY: 2.2, scale: 0.95 },
  { id: "ancient_yew", x: 244, z: 294, rotY: 1.1, scale: 1.0 },
  { id: "ghostwood_tree", x: 275, z: 280, rotY: 0.7, scale: 1.0 },
  { id: "thorn_bramble_thicket", x: 272, z: 286, rotY: 1.4, scale: 1.0 },
  { id: "reagent_herb_cluster", x: 249, z: 299, rotY: 0.5, scale: 1.0 },
  { id: "reagent_herb_cluster", x: 263, z: 297, rotY: 2.4, scale: 1.0 },
  { id: "water_lily_cattails", x: 249, z: 304, rotY: 0.9, scale: 1.0, yOffset: 0.02 },
  { id: "water_lily_cattails", x: 252, z: 305, rotY: 2.7, scale: 0.95, yOffset: 0.02 },

  // Pack 8 — Animals & Ambient Wildlife
  { id: "red_squirrel", x: 245, z: 295, rotY: 0.85, scale: 1.0 },
  { id: "meadow_hare", x: 258, z: 303, rotY: 1.9, scale: 1.0 },
  { id: "meadow_hare", x: 262, z: 301, rotY: 0.4, scale: 0.95 },
  { id: "pond_duck", x: 250, z: 304, rotY: 1.25, scale: 1.0, yOffset: 0.04 },
  { id: "pond_duck", x: 251, z: 305, rotY: 3.1, scale: 0.92, yOffset: 0.04 },
  { id: "barrow_raven", x: 274, z: 283, rotY: 2.3, scale: 1.0 },
  { id: "grazing_sheep", x: 260, z: 306, rotY: 0.65, scale: 1.0 },
  { id: "grazing_sheep", x: 263, z: 307, rotY: 2.05, scale: 0.96 },
  { id: "antlered_stag", x: 241, z: 298, rotY: 1.05, scale: 1.0 },
] as const;
