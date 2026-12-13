import { ITEM_META } from "@/game/catalog";
import { RESOURCE_CATALOG } from "@/game/resources/catalog";
import type { ResourceId } from "@/game/resources/types";
import type { TechniqueId } from "@/game/techniques";
import type { ItemId } from "@/game/types";
import { ICON_PATHS, ITEM_ICON_KIND, RESOURCE_ICON_KIND, TECHNIQUE_ICON_KIND } from "./item-icon-catalog";
import type { IconKind } from "./item-icon-catalog";
import { PAINTED_ITEM_ICON } from "./rpg-icon-map";

/**
 * The vale's items — uses transparent Emberhall Guild Maker painted PNG icons
 * when available, falling back to bold flat SVG silhouettes.
 */
const RARE_TIER_ITEMS = new Set<string>(["war_axe", "war_hammer", "tower_shield", "staff", "quarterstaff", "deed_homestead", "deed_hut", "deed_porch", "charm", "ring"]);

export function ItemIcon({ id, className }: { id: ItemId; className?: string }) {
  const kind = ITEM_ICON_KIND[id];
  const painted = PAINTED_ITEM_ICON[kind];
  const rareGlow = RARE_TIER_ITEMS.has(id) ? " drop-shadow-[0_0_5px_rgba(232,185,106,0.65)]" : "";
  if (painted) {
    return <img src={painted} alt="" aria-hidden draggable={false} className={className ? `object-contain ${className}${rareGlow}` : `object-contain${rareGlow}`} />;
  }
  const glyph = ICON_PATHS[kind];
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">
      <path d={glyph.body} style={{ fill: ITEM_META[id].fill }} />
      {glyph.accent ? <path d={glyph.accent} fill="currentColor" opacity={0.55} /> : null}
    </svg>
  );
}

/** Resource stacks use painted icons when available, falling back to family SVG silhouettes. */
export function ResourceIcon({ id, className }: { id: ResourceId; className?: string }) {
  const definition = RESOURCE_CATALOG[id];
  const kind = RESOURCE_ICON_KIND[definition.kind];
  const painted = PAINTED_ITEM_ICON[kind];
  if (painted) {
    return <img src={painted} alt="" aria-hidden draggable={false} className={className ? `object-contain ${className}` : "object-contain"} />;
  }
  const glyph = ICON_PATHS[kind];
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">
      <path d={glyph.body} fill={definition.visual.primary} />
      {glyph.accent ? <path d={glyph.accent} fill={definition.visual.secondary} /> : null}
    </svg>
  );
}

/** Technique chips draw their move glyph; the chip's text color sets the tone. */
export function TechniqueIcon({ id, className }: { id: TechniqueId; className?: string }) {
  const glyph = ICON_PATHS[TECHNIQUE_ICON_KIND[id]];
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">
      <path d={glyph.body} fill="currentColor" opacity={0.9} />
      {glyph.accent ? <path d={glyph.accent} fill="currentColor" opacity={0.45} /> : null}
    </svg>
  );
}

/** A raw glyph by kind — for empty gear slots and other symbolic affordances. */
export function GlyphIcon({ kind, className }: { kind: IconKind; className?: string }) {
  const glyph = ICON_PATHS[kind];
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">
      <path d={glyph.body} fill="currentColor" opacity={0.9} />
      {glyph.accent ? <path d={glyph.accent} fill="currentColor" opacity={0.45} /> : null}
    </svg>
  );
}
