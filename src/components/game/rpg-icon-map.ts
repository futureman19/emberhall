import type { IconKind } from "./item-icon-catalog.ts";

/**
 * Maps Emberhall IconKinds to our transparent Guild Maker painted PNG icons
 * in `public/art/rpg-icons/`. Any kind not listed falls back to its SVG glyph.
 */
export const PAINTED_ITEM_ICON: Partial<Record<IconKind, string>> = {
  axe: "/art/rpg-icons/items/steel_war_axe.png",
  knife: "/art/rpg-icons/items/silver_dagger.png",
  pick: "/art/rpg-icons/items/iron_pickaxe.png",
  log: "/art/rpg-icons/items/oak_logs.png",
  ore: "/art/rpg-icons/items/iron_ore.png",
  ingot: "/art/rpg-icons/items/bronze_ingot.png",
  shield: "/art/rpg-icons/items/oak_kite_shield.png",
  staff: "/art/rpg-icons/items/ember_staff.png",
  bow: "/art/rpg-icons/items/ashwood_longbow.png",
  helm: "/art/rpg-icons/items/iron_helm.png",
  armor: "/art/rpg-icons/items/chainmail_hauberk.png",
  sword: "/art/rpg-icons/items/iron_longsword.png",
  mace: "/art/rpg-icons/items/iron_warhammer.png",
  gloves: "/art/rpg-icons/items/iron_gauntlets.png",
  hide: "/art/rpg-icons/items/wolf_pelt.png",
  potion: "/art/rpg-icons/items/health_potion.png",
  tunic: "/art/rpg-icons/items/leather_cuirass.png",
  hood: "/art/rpg-icons/items/wizard_hat.png",
  cloak: "/art/rpg-icons/items/leather_cloak.png",
  boots: "/art/rpg-icons/items/traveler_boots.png",
  pendant: "/art/rpg-icons/items/amber_amulet.png",
  ring: "/art/rpg-icons/items/ruby_signet_ring.png",
  book: "/art/rpg-icons/skills/skill_spellbook.png",
  rune: "/art/rpg-icons/items/recall_rune.png",
  herb: "/art/rpg-icons/items/herb_bundle.png",
  moss: "/art/rpg-icons/items/bloodmoss_clump.png",
  fish: "/art/rpg-icons/items/river_trout.png",
  bread: "/art/rpg-icons/items/crusty_bread.png",
  bowl: "/art/rpg-icons/items/hearty_stew.png",
  scroll: "/art/rpg-icons/items/spell_scroll.png",
  gem: "/art/rpg-icons/items/ember_gem.png",
};

/**
 * Maps skill / stat / HUD identifiers to transparent Emberhall medallion PNGs.
 */
export const PAINTED_SKILL_ICON: Readonly<Record<string, string>> = {
  swordsmanship: "/art/rpg-icons/skills/skill_swordsmanship.png",
  parrying: "/art/rpg-icons/skills/skill_parrying.png",
  archery: "/art/rpg-icons/skills/mastery_archery.png",
  macing: "/art/rpg-icons/skills/mastery_macing.png",
  fencing: "/art/rpg-icons/skills/mastery_daggers.png",
  magery: "/art/rpg-icons/skills/skill_fire_magery.png",
  mining: "/art/rpg-icons/skills/skill_mining.png",
  lumberjacking: "/art/rpg-icons/skills/skill_forestry.png",
  fishing: "/art/rpg-icons/skills/skill_fishing.png",
  herbalism: "/art/rpg-icons/skills/skill_herbalism.png",
  blacksmithing: "/art/rpg-icons/skills/skill_blacksmithing.png",
  tailoring: "/art/rpg-icons/skills/skill_tailoring.png",
  alchemy: "/art/rpg-icons/skills/skill_alchemy.png",
  healing: "/art/rpg-icons/skills/skill_healing.png",
  camping: "/art/rpg-icons/skills/skill_camping.png",
  carpentry: "/art/rpg-icons/skills/skill_homesteading.png",
};

export const RPG_UI_CHROME = {
  paperdollBackdrop: "/art/rpg-ui/paperdoll_backdrop.png",
  skilltreeBackdrop: "/art/rpg-ui/skilltree_backdrop.png",
  slotEmpty: "/art/rpg-ui/frames/slot_empty.png",
  slotSelected: "/art/rpg-ui/frames/slot_selected.png",
  slotLocked: "/art/rpg-ui/frames/slot_locked.png",
  rarityCommon: "/art/rpg-ui/frames/rarity_common.png",
  rarityUncommon: "/art/rpg-ui/frames/rarity_uncommon.png",
  rarityRare: "/art/rpg-ui/frames/rarity_rare.png",
  rarityMasterwork: "/art/rpg-ui/frames/rarity_masterwork.png",
  rarityRelic: "/art/rpg-ui/frames/rarity_relic.png",
  statBarFrame: "/art/rpg-ui/frames/stat_bar_frame.png",
} as const;

export const HUD_ACTION_ICON = {
  backpack: "/art/rpg-icons/skills/hud_backpack.png",
  paperdoll: "/art/rpg-icons/skills/hud_paperdoll.png",
  skilltree: "/art/rpg-icons/skills/hud_skilltree.png",
  worldmap: "/art/rpg-icons/skills/hud_worldmap.png",
  interact: "/art/rpg-icons/skills/action_interact.png",
  craft: "/art/rpg-icons/skills/skill_blacksmithing.png",
  spellbook: "/art/rpg-icons/skills/skill_spellbook.png",
  hold: "/art/rpg-icons/skills/skill_homesteading.png",
} as const;
