import { ITEM_META } from "@/game/catalog";
import { craftedItemLines, gearCompare, statLines, worthLine } from "@/game/iteminfo";
import { describeAffix, rareName } from "@/game/rare";
import { getWorld } from "@/game/live";
import type { ItemId, RareItem } from "@/game/types";
import { ItemIcon } from "@/components/game/item-icon";
import { cn } from "@/lib/utils";

/** The rarity banner — workmanship first, then enchantment, then plain goods. */
function rarityLabel(id: ItemId, rare?: RareItem) {
  if (rare) {
    if (rare.workmanship === "exceptional") return "Exceptional";
    if (rare.workmanship === "fine") return "Fine";
    if (rare.affixes.length > 0) return "Enchanted";
    return "Crafted";
  }
  const meta = ITEM_META[id];
  if (meta.slot) return "Equipment";
  if (meta.tags.includes("food")) return "Provision";
  return "Goods";
}

/**
 * ItemTip — the Guild Maker card. A painted icon and rarity banner lead,
 * stats and tags read as pills, affixes glow gold, and anything wearable
 * answers the real question: better or worse than what you're wearing?
 * (skipCompare on rows that ARE the wearing.) The card clamps its own
 * width to the viewport so it never spills off a phone screen.
 */
export function ItemTipContent({ id, rare, skipCompare }: { id: ItemId; rare?: RareItem; skipCompare?: boolean }) {
  const meta = ITEM_META[id];
  const stats = statLines(id);
  const worth = worthLine(id);
  const cmp = skipCompare ? null : gearCompare(getWorld(), id, rare ?? null);
  const crafted = rare ? craftedItemLines(rare) : [];
  return (
    <span className="block w-max max-w-[min(15rem,calc(100vw-3rem))] rounded-[var(--radius-sm)] border border-gold/30 bg-[#26211c] p-2 text-left shadow-[0_4px_12px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(201,163,106,0.18)]">
      {/* Icon + rarity header */}
      <span className="flex items-center gap-2 border-b border-gold/20 pb-1.5">
        <ItemIcon id={id} className="size-8 shrink-0 rounded-[var(--radius-xs)] border border-border" />
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate font-display text-xs", rare ? "text-gold" : "text-fg")}>
            {rare ? rareName(rare) : meta.label}
          </span>
          <span className="block text-[9px] uppercase tracking-wide text-muted">{rarityLabel(id, rare)}</span>
        </span>
      </span>

      {/* Stat pills */}
      {stats.length > 0 ? (
        <span className="mt-1.5 flex flex-wrap gap-1">
          {stats.map((s) => (
            <span key={s} className="rounded-full border border-border bg-surface-2 px-1.5 py-px text-[10px] text-fg">
              {s}
            </span>
          ))}
        </span>
      ) : null}

      {/* Affixes — the enchantment glow */}
      {rare
        ? rare.affixes.map((a) => (
            <span key={a} className="mt-1 block break-words text-[11px] text-gold">
              {describeAffix(a)}
            </span>
          ))
        : null}

      {/* Crafted detail lines */}
      {crafted.map((line) => (
        <span key={line} className="mt-0.5 block break-words text-[11px] text-fg">{line}</span>
      ))}

      {/* Gear comparison */}
      {cmp ? (
        <span
          className={cn(
            "mt-1 block text-[11px] font-semibold",
            cmp.delta > 0 ? "text-emerald-400" : cmp.delta < 0 ? "text-red-400" : "text-muted",
          )}
        >
          {cmp.delta > 0 ? "▲" : cmp.delta < 0 ? "▼" : "="}
          {cmp.delta !== 0 ? ` ${Math.abs(cmp.delta)}` : " even —"} {cmp.stat} vs {cmp.vsLabel}
        </span>
      ) : null}

      {rare?.maker ? <span className="mt-0.5 block text-[11px] text-muted italic">crafted by {rare.maker}</span> : null}

      {/* Tag pills */}
      {meta.tags.length > 0 ? (
        <span className="mt-1.5 flex flex-wrap gap-1">
          {meta.tags.map((t) => (
            <span key={t} className="rounded-full border border-border/60 bg-bg px-1.5 py-px text-[9px] text-muted">
              {t}
            </span>
          ))}
        </span>
      ) : null}

      {worth ? <span className="mt-1 block text-[10px] text-muted">{worth}</span> : null}
    </span>
  );
}
