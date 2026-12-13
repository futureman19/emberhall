import { useMemo, useState } from "react";
import { Hammer, Landmark, Search } from "lucide-react";
import { cn, coarsePointer } from "@/lib/utils";
import { BUILD_ORDER, BUILDING_META, ITEM_META } from "@/game/catalog";
import { PLACEABLE_BY_ID, PLACEABLE_CATALOG, PLACEABLE_CATEGORIES } from "@/game/placeables/catalog";
import { BlueprintGump } from "@/components/game/build/blueprint-gump";
import { ItemIcon } from "@/components/game/item-icon";
import { getHoldBuild } from "@/game/placeables/build-mode";
import { getWorld } from "@/game/live";
import { useGame } from "@/game/store";
import type { ItemId } from "@/game/types";

const CATEGORY_LABEL: Record<(typeof PLACEABLE_CATEGORIES)[number], string> = {
  frames: "Frames",
  roofs: "Roofs",
  doors: "Doors",
  hearths: "Hearths",
  work: "Work",
  keeping: "Keeping",
  comfort: "Comfort",
  signs: "Signs",
  garden: "Garden",
};

function costLine(id: string) {
  const def = PLACEABLE_BY_ID[id];
  if (!def) return "";
  return def.cost.map((c) => `${c.n} ${c.item}`).join(", ");
}

function CostBadges({ id, pack }: { id: string; pack: Partial<Record<ItemId, number>> | undefined }) {
  const def = PLACEABLE_BY_ID[id];
  if (!def || def.cost.length === 0) return null;
  return (
    <span className="flex flex-wrap items-center gap-1">
      {def.cost.map((c) => {
        const have = (pack?.[c.item as ItemId] ?? 0) as number;
        const ok = have >= c.n;
        return (
          <span
            key={c.item}
            className={cn(
              "flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium tabular-nums",
              ok ? "border-[#71824e]/55 bg-[#2c3221] text-[#d3dfb5]" : "border-[#a85a42]/60 bg-[#3a251f] text-[#e1ab95]",
            )}
          >
            <ItemIcon id={c.item as ItemId} className="size-3.5" />
            {ITEM_META[c.item as ItemId]?.label ?? c.item} {c.n}
          </span>
        );
      })}
    </span>
  );
}

export function HoldPanel() {
  const holdRev = useGame((s) => s.holdRev);
  const gold = useGame((s) => s.snap.gold);
  const buildings = useGame((s) => s.snap.buildings);
  const pack = useGame((s) => s.snap.player?.pack);
  const armedCivic = useGame((s) => s.buildKind);
  const tillArmed = useGame((s) => s.tillArmed);
  const armBuild = useGame((s) => s.armBuild);
  const armTill = useGame((s) => s.armTill);
  const armHoldPiece = useGame((s) => s.armHoldPiece);
  const reclaimHold = useGame((s) => s.reclaimHold);
  const placed = getWorld().placedObjects;
  void holdRev;
  const hold = getHoldBuild();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<(typeof PLACEABLE_CATEGORIES)[number] | "all">("all");
  const pieces = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PLACEABLE_CATALOG.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (!q) return true;
      return p.label.toLowerCase().includes(q) || p.id.includes(q) || p.description.toLowerCase().includes(q);
    });
  }, [query, category]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of PLACEABLE_CATALOG) m.set(p.category, (m.get(p.category) ?? 0) + 1);
    return m;
  }, []);

  return (
    <div data-testid="hold-panel" className="text-fg">
      <div className="flex items-center gap-2">
        <span className="grid size-9 place-items-center rounded-[var(--radius-sm)] border border-[#c9a36a]/55 bg-[#26211c] text-[#e7bd72] shadow-[inset_0_1px_0_rgba(255,225,167,0.12)]" aria-hidden>
          <Hammer className="size-4" />
        </span>
        <div>
          <h2 className="font-display text-base text-[#f0dfbd]">The Hold</h2>
          <p className="text-[10px] tracking-[0.18em] text-[#c9a36a] uppercase">Timber kit &amp; civic halls</p>
        </div>
      </div>
      <p className="mt-2 text-pretty text-xs leading-relaxed text-muted">
        Search, pick a piece, drag the shade. Green if it sits, rust if not. Lift to set. Close The Hold and the shade
        leaves without writing the dirt.
      </p>

      <label className="mt-3 block text-xs text-muted">
        Search
        <span className="relative mt-1 block">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#a99b86]" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[#8a6a3e]/60 bg-[#1e1915] pr-3 pl-9 text-sm text-[#f0dfbd] placeholder:text-[#817565] focus:border-[#c9a36a]/75 focus:outline-none"
            placeholder="Floor, wall, door…"
          />
        </span>
      </label>

      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Hold piece categories">
        <button
          type="button"
          onClick={() => setCategory("all")}
          aria-pressed={category === "all"}
          className={cn(
            "min-h-9 rounded-full border px-3 text-xs font-medium transition-colors",
            category === "all" ? "border-[#c9a36a]/75 bg-[#3a2e20] text-[#efd39d]" : "border-[#6b5841]/50 bg-[#26211c] text-[#a99b86] hover:text-[#e3d3b4]",
          )}
        >
          All · {PLACEABLE_CATALOG.length}
        </button>
        {PLACEABLE_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            aria-pressed={category === c}
            className={cn(
              "min-h-9 rounded-full border px-3 text-xs font-medium transition-colors",
              category === c ? "border-[#c9a36a]/75 bg-[#3a2e20] text-[#efd39d]" : "border-[#6b5841]/50 bg-[#26211c] text-[#a99b86] hover:text-[#e3d3b4]",
            )}
          >
            {CATEGORY_LABEL[c]} · {counts.get(c) ?? 0}
          </button>
        ))}
      </div>

      {hold.definitionId ? (
        <p className="mt-3 rounded-[var(--radius-sm)] border border-[#c9a36a]/55 bg-[#2c2419] px-3 py-2 text-xs text-[#f0dfbd]">
          Selected: {PLACEABLE_BY_ID[hold.definitionId]?.label} — {costLine(hold.definitionId)}
          {hold.reason ? ` · ${hold.reason}` : ""}
          <span className="mt-1 block text-muted">{coarsePointer() ? "Long-press lets it go." : "Esc or right-click lets it go."}</span>
        </p>
      ) : null}

      <h3 className="mt-4 flex items-center gap-2 font-display text-xs tracking-wider text-[#c9a36a] uppercase">
        Quick Room Presets
        <span className="h-px flex-1 bg-gradient-to-r from-[#8a6a3e]/60 to-transparent" aria-hidden />
      </h3>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        {(
          [
            { label: "Cozy Cabin", pick: ["bed", "table", "chair"] },
            { label: "Smithy", pick: ["smith_anvil", "smith_forge", "crate"] },
            { label: "Study", pick: ["cabinet", "lamp", "chair"] },
          ] as const
        ).map((preset) => {
          const firstValid = preset.pick.find((id) => Boolean(PLACEABLE_BY_ID[id])) ?? PLACEABLE_CATALOG[0]?.id;
          return (
            <button
              key={preset.label}
              type="button"
              disabled={!firstValid}
              onClick={() => firstValid && armHoldPiece(firstValid)}
              className="rounded-[var(--radius-sm)] border border-[#8a6a3e]/55 bg-[#241d17] px-2 py-2 text-center font-display text-[11px] font-medium text-[#efd39d] transition-colors hover:border-[#e8b96a] hover:bg-[#31261c] disabled:opacity-40"
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <h3 className="mt-4 flex items-center gap-2 font-display text-xs tracking-wider text-[#c9a36a] uppercase">
        Hold pieces
        <span className="h-px flex-1 bg-gradient-to-r from-[#8a6a3e]/60 to-transparent" aria-hidden />
      </h3>
      <ul className="mt-2 space-y-1.5">
        {pieces.map((p) => {
          const selected = hold.definitionId === p.id;
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => armHoldPiece(p.id)}
                aria-pressed={selected}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-left transition-colors",
                  selected ? "border-[#c9a36a]/80 bg-[#3a2e20] shadow-[inset_0_0_0_1px_rgba(201,163,106,0.2)]" : "border-[#8a6a3e]/50 bg-[#26211c] hover:border-[#c9a36a]/60",
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm text-[#f0dfbd]">{p.label}</span>
                  <span className="mt-0.5 block truncate text-[10px] text-muted">{p.description}</span>
                </span>
                <CostBadges id={p.id} pack={pack} />
              </button>
            </li>
          );
        })}
      </ul>

      {placed.length > 0 ? (
        <div className="mt-4">
          <h3 className="flex items-center gap-2 font-display text-xs tracking-wider text-[#c9a36a] uppercase">
            Your pieces
            <span className="h-px flex-1 bg-gradient-to-r from-[#8a6a3e]/60 to-transparent" aria-hidden />
          </h3>
          <ul className="mt-2 space-y-1.5">
            {placed.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => reclaimHold(o.id)}
                  className="flex min-h-11 w-full items-center justify-between rounded-[var(--radius-sm)] border border-[#8a6a3e]/50 bg-[#26211c] px-3 text-left transition-colors hover:border-[#a85a42]/65"
                >
                  <span className="text-sm text-[#f0dfbd]">{PLACEABLE_BY_ID[o.definitionId]?.label ?? o.definitionId}</span>
                  <span className="text-xs font-medium text-[#e1ab95]">Reclaim</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <BlueprintGump />

      <div className="mt-6 rounded-[var(--radius-md)] border border-[#8a6a3e]/55 bg-[#211c16] p-3">
        <h3 className="flex items-center gap-2 font-display text-sm text-[#f0dfbd]">
          <Landmark className="size-4 text-[#c9a36a]" aria-hidden /> Town halls
        </h3>
        <p className="mt-1 text-pretty text-xs leading-relaxed text-muted">
          One of each civic hall. Till a plot on grass. This is not the kit.
        </p>
        <button
          type="button"
          onClick={() => armTill(!tillArmed)}
          aria-pressed={tillArmed}
          className={cn(
            "mt-3 flex min-h-11 w-full items-center justify-between rounded-[var(--radius-sm)] border px-3 text-left transition-colors",
            tillArmed ? "border-[#c9a36a]/80 bg-[#3a2e20] text-[#efd39d]" : "border-[#8a6a3e]/50 bg-[#26211c] text-[#f0dfbd] hover:border-[#c9a36a]/60",
          )}
        >
          <span className="text-sm">Till a plot</span>
          <span className="text-xs text-muted">{tillArmed ? "Armed" : "Hoe"}</span>
        </button>
        <ul className="mt-2 space-y-1.5">
          {BUILD_ORDER.map((kind) => {
            const cost = kind === "dormitory" ? 40 : 28;
            const stood = buildings.some((b) => b.kind === kind);
            const afford = gold >= cost;
            return (
              <li key={kind}>
                <button
                  type="button"
                  disabled={stood || !afford}
                  onClick={() => armBuild(kind)}
                  aria-pressed={armedCivic === kind}
                  className={cn(
                    "flex min-h-11 w-full items-center justify-between rounded-[var(--radius-sm)] border px-3 text-left transition-colors",
                    stood ? "border-[#6b5841]/40 bg-[#211c16] text-muted" : "border-[#8a6a3e]/50 bg-[#26211c] text-[#f0dfbd] hover:border-[#c9a36a]/60",
                    armedCivic === kind && "border-[#c9a36a]/80 bg-[#3a2e20]",
                    !stood && !afford && "disabled:cursor-not-allowed disabled:border-dashed disabled:border-[#6b5841]",
                  )}
                >
                  <span className="text-sm">{BUILDING_META[kind].label}</span>
                  <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums", stood ? "border-[#6b5841]/40 text-muted" : afford ? "border-[#c9a36a]/55 bg-[#2c2419] text-[#efd39d]" : "border-[#a85a42]/60 bg-[#3a251f] text-[#e1ab95]")}>
                    {stood ? "Stands" : `${cost}g`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}