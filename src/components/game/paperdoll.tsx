import { ITEM_META, LIVE_SKILLS, NOTORIETY_META, SKILL_META } from "@/game/catalog";
import { getWorld } from "@/game/live";
import { listResourceInventory } from "@/game/inventory/resources";
import { maxMana } from "@/game/magery";
import { dressedStats } from "@/game/iteminfo";
import { rareName } from "@/game/rare";
import { useGame } from "@/game/store";
import type { MaterialQuality, ResourceId } from "@/game/resources/types";
import type { ItemId, RareItem, SkillId, WearSlot } from "@/game/types";
import { ItemTipContent } from "@/components/game/item-tip";
import { GlyphIcon, ItemIcon, ResourceIcon } from "@/components/game/item-icon";
import { GRADE_RING, SLOT_ICON_KIND } from "@/components/game/item-icon-catalog";
import { RPG_UI_CHROME } from "@/components/game/rpg-icon-map";
import { HubTabBar } from "@/components/game/chrome/hub-tab-bar";
import { LivingDoll } from "@/components/game/living-doll";
import { HOTBAR_SLOTS, dockStorage, loadHotbar, pinItem, saveHotbar, subscribeHotbar, unpinItem } from "@/components/game/chrome/hotbar-dock";
import { useGraphicsSettings } from "@/game/graphics-settings";
import { Tip } from "@/components/ui/tip";
import { ArrowUpDown, Backpack, Bandage, Coins, Droplet, Drumstick, Eye, Hand, Heart, Pin, PinOff, Search, Shield, Sparkles, Trash2, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { cn } from "@/lib/utils";

/** Slot order — the left flank and the right flank of the living doll. */
const LEFT_SLOTS: { id: WearSlot; label: string }[] = [
  { id: "head", label: "Head" },
  { id: "neck", label: "Neck" },
  { id: "chest", label: "Chest" },
  { id: "cloak", label: "Cloak" },
  { id: "finger", label: "Finger" },
];
const RIGHT_SLOTS: { id: WearSlot; label: string }[] = [
  { id: "main", label: "Hand" },
  { id: "off", label: "Off hand" },
  { id: "hands", label: "Gloves" },
  { id: "legs", label: "Legs" },
  { id: "feet", label: "Feet" },
];

/** Direland backpack: five columns, nine rows of dark cells, always visible. */
const PACK_COLUMNS = 5;
const PACK_CELLS = 45;

/** Painted medallions for every live skill — the vale's own art, one per row. */
const SKILL_ART: Readonly<Record<string, string>> = {
  swords: "/art/rpg-icons/skills/skill_swordsmanship.png",
  lumberjack: "/art/rpg-icons/skills/skill_forestry.png",
  mining: "/art/rpg-icons/skills/skill_mining.png",
  anatomy: "/art/rpg-icons/skills/stat_vitality.png",
  healing: "/art/rpg-icons/skills/skill_healing.png",
  cooking: "/art/rpg-icons/skills/skill_camping.png",
  smithing: "/art/rpg-icons/skills/skill_blacksmithing.png",
  carpentry: "/art/rpg-icons/skills/skill_homesteading.png",
  taming: "/art/rpg-icons/skills/action_interact.png",
  magery: "/art/rpg-icons/skills/skill_fire_magery.png",
  farming: "/art/rpg-icons/skills/action_harvest.png",
  forestry: "/art/rpg-icons/skills/skill_herbalism.png",
  fishing: "/art/rpg-icons/skills/skill_fishing.png",
  archery: "/art/rpg-icons/skills/mastery_archery.png",
  alchemy: "/art/rpg-icons/skills/skill_alchemy.png",
  tracking: "/art/rpg-icons/skills/hud_worldmap.png",
  fencing: "/art/rpg-icons/skills/mastery_daggers.png",
  mace: "/art/rpg-icons/skills/mastery_macing.png",
  tailoring: "/art/rpg-icons/skills/skill_tailoring.png",
};

/** Mastery tiers read off the live 0–100 value; the badge names the rung. */
function masteryTier(v: number) {
  if (v >= 100) return { label: "Grandmaster", cls: "border-gold/70 bg-gold/15 text-gold", icon: "/art/rpg-icons/skills/mastery_grandmaster.png" };
  if (v >= 75) return { label: "Master", cls: "border-gold/50 bg-gold/10 text-gold", icon: "/art/rpg-icons/skills/ui_node_mastered.png" };
  if (v >= 50) return { label: "Expert", cls: "border-accent/60 bg-accent/10 text-accent", icon: null };
  if (v >= 25) return { label: "Adept", cls: "border-accent/40 bg-surface text-fg", icon: null };
  if (v > 0) return { label: "Novice", cls: "border-border bg-surface-2 text-muted", icon: null };
  return { label: "Untrained", cls: "border-border/60 bg-bg text-muted/60", icon: null };
}

/** Rarity / enchant glow for a worn or carried wonder — workmanship first, then affixes. */
function rareGlow(rare: RareItem) {
  if (rare.workmanship === "exceptional") return "border-gold shadow-[0_0_10px_-1px_rgba(201,163,106,0.75)]";
  if (rare.workmanship === "fine") return "border-gold/70 shadow-[0_0_8px_-2px_rgba(201,163,106,0.5)]";
  if (rare.affixes.length > 0) return "border-sky-400/60 shadow-[0_0_8px_-2px_rgba(56,189,248,0.55)]";
  return "border-accent/60";
}

/** The pack cell's primary action verb — deeds place, potions drink,
 *  trail foods eat, weapons hold, the rest wear. Everything else is inspect-only. */
function packHint(id: ItemId) {
  if (id === "trail_rations" || id === "wheat_cakes" || id === "herb_broth") return "Eat";
  if (id === "deed_porch" || id === "deed_hut" || id === "deed_homestead") return "Place";
  if (id === "potion_heal" || id === "potion_night") return "Drink";
  const slot = ITEM_META[id].slot;
  if (slot === "main" || slot === "off") return "Hold";
  if (slot) return "Wear";
  return null;
}

/** Sort rungs for the pack — kind keeps the dressed-first reading order. */
const PACK_SORTS = ["Kind", "Name", "Count", "Value"] as const;

/** Quick-bar membership toggle for the selected pack cell. */
function PinButton({ id }: { id: ItemId }) {
  const [ids, setIds] = useState<ItemId[]>(() => {
    const storage = dockStorage();
    return storage ? loadHotbar(storage) : [];
  });
  useEffect(
    () =>
      subscribeHotbar(() => {
        const storage = dockStorage();
        if (storage) setIds(loadHotbar(storage));
      }),
    [],
  );
  const pinned = ids.includes(id);
  const full = !pinned && ids.length >= HOTBAR_SLOTS;
  return (
    <button
      type="button"
      aria-disabled={full}
      onClick={() => {
        if (full) return;
        const storage = dockStorage();
        if (storage) saveHotbar(storage, pinned ? unpinItem(ids, id) : pinItem(ids, id));
      }}
      aria-label={pinned ? `Unpin ${ITEM_META[id].label} from the quick bar` : full ? `Pin ${ITEM_META[id].label} — quick bar full` : `Pin ${ITEM_META[id].label} to the quick bar`}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-[var(--radius-xs)] border transition-colors",
        pinned ? "border-gold/50 bg-gold/10 text-gold" : full ? "border-border bg-surface-2 text-muted/40" : "border-border bg-surface-2 text-muted hover:text-fg",
      )}
    >
      {pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
    </button>
  );
}

export function ItemGlyph({ id, className }: { id: ItemId; className?: string }) {
  // One glyph, every surface: the old color chip grew up into the drawn icon.
  return <ItemIcon id={id} className={cn("inline-block size-3 rounded-[var(--radius-xs)] border border-border", className)} />;
}

/** An icon + number chip with a recessive fill bar — vitals and stats speak in symbols. */
function StatChip({ icon: Icon, label, value, max, className }: { icon: typeof Heart; label: string; value: number; max?: number; className?: string }) {
  const pct = max && max > 0 ? Math.max(0, Math.min(1, value / max)) : null;
  return (
    <span
      className={cn("flex min-w-0 flex-col items-center gap-0.5 text-fg tabular-nums", className)}
      title={max ? `${label} ${Math.round(value)}/${max}` : `${label} ${Math.round(value)}`}
      aria-label={max ? `${label} ${Math.round(value)} of ${max}` : `${label} ${Math.round(value)}`}
    >
      <span className="flex items-center gap-1 text-xs">
        <Icon className="size-3.5 shrink-0" aria-hidden />
        {Math.round(value)}
      </span>
      {pct !== null ? (
        <span className="block h-0.5 w-full overflow-hidden rounded-full bg-bg/80" aria-hidden>
          <span className="block h-full rounded-full bg-current opacity-80" style={{ width: `${pct * 100}%` }} />
        </span>
      ) : null}
    </span>
  );
}

/** One gear cell — the item's glyph when dressed, the slot's own silhouette when bare.
 *  A drop target for pack drag-and-drop; a drag source back to the pack when worn. */
function SlotCell({
  slot,
  label,
  id,
  rare,
  onUnequip,
  dropReady,
  onDragOverCell,
  onDropCell,
  onDragStartCell,
}: {
  slot: WearSlot;
  label: string;
  id: ItemId | undefined;
  rare: RareItem | null;
  onUnequip: (slot: WearSlot) => void;
  dropReady: boolean;
  onDragOverCell: (e: DragEvent<HTMLButtonElement>) => void;
  onDropCell: (e: DragEvent<HTMLButtonElement>) => void;
  onDragStartCell: (e: DragEvent<HTMLButtonElement>) => void;
}) {
  const filled = Boolean(id) || Boolean(rare);
  const tipId = rare ? rare.base : id;
  const name = rare ? rareName(rare) : id ? ITEM_META[id].label : null;
  return (
    <Tip content={tipId ? <ItemTipContent id={tipId} rare={rare ?? undefined} skipCompare /> : null}>
      <button
        type="button"
        draggable={filled}
        onDragStart={onDragStartCell}
        onDragOver={onDragOverCell}
        onDrop={onDropCell}
        onClick={() => filled && onUnequip(slot)}
        aria-label={filled ? `Unequip ${name}` : `${label} — empty`}
        title={filled ? `${name} — drag to the pack to remove` : `${label} — empty`}
        className={cn(
          "relative grid size-11 place-items-center rounded-[var(--radius-xs)] border transition-all",
          rare
            ? cn("bg-surface-2 text-gold", rareGlow(rare))
            : filled
              ? "border-border-strong bg-surface-2 text-fg shadow-[inset_0_1px_0_rgba(201,163,106,0.18)]"
              : "border-dashed border-border/70 bg-bg/70 text-muted/45 shadow-[inset_0_2px_4px_rgba(0,0,0,0.5)]",
          dropReady && "ring-2 ring-gold/80 border-gold",
        )}
      >
        {tipId ? <ItemIcon id={tipId} className="size-6" /> : <GlyphIcon kind={SLOT_ICON_KIND[slot]} className="size-5 opacity-70" />}
      </button>
    </Tip>
  );
}

/** The static body for reduced effects — each part tints when dressed. */
function DollFigure({
  wear,
  rareSlots,
}: {
  wear: Partial<Record<WearSlot, ItemId>>;
  rareSlots: Partial<Record<WearSlot, boolean>>;
}) {
  const tint = (slot: WearSlot) =>
    rareSlots[slot] ? "bg-gold/70" : wear[slot] ? "bg-accent/70" : "bg-surface-2";
  return (
    <div className="flex w-20 shrink-0 flex-col items-center gap-1 py-3">
      <span className={cn("block size-3.5 rounded-full", tint("head"))} />
      <span className={cn("block h-1.5 w-4 rounded-[var(--radius-xs)]", tint("neck"))} />
      <span className={cn("block h-5 w-9 rounded-[var(--radius-xs)]", tint("chest"))} />
      <div className="flex items-end gap-1">
        <span className={cn("block h-6 w-2 rounded-[var(--radius-xs)]", tint("main"))} />
        <span className={cn("block h-4 w-5 rounded-[var(--radius-xs)]", tint("hands"))} />
        <span className={cn("block h-6 w-2 rounded-[var(--radius-xs)]", tint("off"))} />
      </div>
      <span className={cn("block h-5 w-6 rounded-[var(--radius-xs)]", tint("legs"))} />
      <span className={cn("block h-1.5 w-7 rounded-[var(--radius-xs)]", tint("feet"))} />
    </div>
  );
}

export function YouDressing() {
  const snap = useGame((s) => s.snap);
  const equip = useGame((s) => s.equip);
  const unequip = useGame((s) => s.unequip);
  const drop = useGame((s) => s.drop);
  const heal = useGame((s) => s.heal);
  const eat = useGame((s) => s.eat);
  const craft = useGame((s) => s.makeRecipe);
  const toast = useGame((s) => s.toast);
  const equipRare = useGame((s) => s.equipRare);
  const [selected, setSelected] = useState<ItemId | null>(null);
  const [selectedRare, setSelectedRare] = useState<string | null>(null);
  const [packFilter, setPackFilter] = useState<"all" | "gear" | "food" | "craft">("all");
  const [query, setQuery] = useState("");
  const [sortIdx, setSortIdx] = useState(0);
  const [inspect, setInspect] = useState(false);
  const [hoverSlot, setHoverSlot] = useState<WearSlot | null>(null);
  const dragRef = useRef<{ kind: string; id?: string; slot?: WearSlot } | null>(null);
  const reducedEffects = useGraphicsSettings().reducedEffects;
  const self = snap.people.find((p) => p.isPlayer);
  const pack = snap.player?.pack;
  const wear = snap.player?.wear ?? {};
  const wearRare = useMemo(() => snap.player?.wearRare ?? {}, [snap.player?.wearRare]);
  const rares = useMemo(() => snap.player?.rares ?? [], [snap.player?.rares]);
  const skills = snap.player?.skills;

  // Clear selections that no longer exist (dropped, equipped, or worn).
  useEffect(() => {
    if (selected && (pack?.[selected] ?? 0) <= 0) setSelected(null);
  }, [pack, selected]);
  useEffect(() => {
    if (selectedRare && !rares.some((r) => r.uid === selectedRare && !Object.values(wearRare).includes(r.uid))) setSelectedRare(null);
  }, [rares, wearRare, selectedRare]);
  useEffect(() => setInspect(false), [selected, selectedRare]);

  if (!self || !pack) return null;

  const resourceRows = listResourceInventory(snap.player?.resources ?? { stacks: {} });
  const ghost = Boolean(self.ghost);
  const needle = query.trim().toLowerCase();
  const matches = (label: string) => needle === "" || label.toLowerCase().includes(needle);

  // Worn wonders live on the doll, not in the pack — hide them from the grid.
  const packRares = rares.filter((r) => !Object.values(wearRare).includes(r.uid));
  const allHeld = (Object.keys(pack) as ItemId[]).filter((id) => (pack[id] ?? 0) > 0);
  const held = allHeld.filter((id) => {
    if (!matches(ITEM_META[id].label)) return false;
    if (packFilter === "all") return true;
    const meta = ITEM_META[id];
    if (packFilter === "gear") return Boolean(meta.slot) || Boolean(meta.tool);
    if (packFilter === "food") return meta.tags.includes("food") || id.startsWith("potion_");
    return !meta.slot && !meta.tool && !meta.tags.includes("food") && !id.startsWith("potion_");
  });
  const sortMode = PACK_SORTS[sortIdx];
  held.sort((a, b) => {
    if (sortMode === "Name") return ITEM_META[a].label.localeCompare(ITEM_META[b].label);
    if (sortMode === "Count") return (pack[b] ?? 0) - (pack[a] ?? 0) || ITEM_META[a].label.localeCompare(ITEM_META[b].label);
    if (sortMode === "Value") return (ITEM_META[b].sell ?? 0) - (ITEM_META[a].sell ?? 0) || ITEM_META[a].label.localeCompare(ITEM_META[b].label);
    const sa = ITEM_META[a].slot ? 0 : ITEM_META[a].tags.includes("food") ? 1 : 2;
    const sb = ITEM_META[b].slot ? 0 : ITEM_META[b].tags.includes("food") ? 1 : 2;
    return sa - sb || ITEM_META[a].label.localeCompare(ITEM_META[b].label);
  });
  const shownRares = packRares.filter((r) => matches(rareName(r)));
  const shownResources = resourceRows.filter((r) => matches(r.label));

  const rareByUid = (uid: string | undefined) => (uid ? (rares.find((r) => r.uid === uid) ?? null) : null);
  const rareSlots: Partial<Record<WearSlot, boolean>> = {};
  for (const [slot, uid] of Object.entries(wearRare)) if (uid) rareSlots[slot as WearSlot] = true;
  const dressed = dressedStats(getWorld());
  const mana = snap.player?.mana ?? 0;
  const manaMax = maxMana(self.int, skills?.magery ?? 0);
  const load =
    Object.values(pack).reduce((a, b) => a + (b ?? 0), 0) +
    resourceRows.reduce((a, r) => a + r.count, 0) +
    packRares.length;
  const filledCells = shownRares.length + held.length;
  const cellCount = Math.max(PACK_CELLS, Math.ceil(filledCells / PACK_COLUMNS) * PACK_COLUMNS);

  // The active pack selection — an item stack or a carried wonder.
  const activeRare = selectedRare ? (packRares.find((r) => r.uid === selectedRare) ?? null) : null;
  const activeId = activeRare ? activeRare.base : selected;
  const activeLabel = activeRare ? rareName(activeRare) : selected ? ITEM_META[selected].label : null;
  const primaryVerb = activeRare ? "Equip" : selected ? packHint(selected) : null;
  const primaryAction = () => {
    if (activeRare) equipRare(activeRare.uid);
    else if (selected) (packHint(selected) === "Eat" ? eat : equip)(selected);
  };

  // Drag-and-drop: pack → matching slot equips; worn slot → pack unequips.
  const payloadFitsSlot = (slot: WearSlot) => {
    const p = dragRef.current;
    if (!p) return false;
    if (p.kind === "item" && p.id) return ITEM_META[p.id as ItemId].slot === slot;
    if (p.kind === "rare" && p.id) {
      const r = rares.find((x) => x.uid === p.id);
      return r ? ITEM_META[r.base].slot === slot : false;
    }
    return false;
  };
  const clearDrag = () => {
    dragRef.current = null;
    setHoverSlot(null);
  };
  const slotDragOver = (slot: WearSlot) => (e: DragEvent<HTMLButtonElement>) => {
    if (payloadFitsSlot(slot)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (hoverSlot !== slot) setHoverSlot(slot);
    }
  };
  const slotDrop = (slot: WearSlot) => (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const p = dragRef.current;
    if (p && payloadFitsSlot(slot)) {
      if (p.kind === "item" && p.id) equip(p.id as ItemId);
      else if (p.kind === "rare" && p.id) equipRare(p.id);
    }
    clearDrag();
  };
  const slotDragStart = (slot: WearSlot) => (e: DragEvent<HTMLButtonElement>) => {
    dragRef.current = { kind: "worn", slot };
    e.dataTransfer.setData("text/plain", `worn:${slot}`);
    e.dataTransfer.effectAllowed = "move";
  };
  const packDragOver = (e: DragEvent<HTMLUListElement>) => {
    if (dragRef.current?.kind === "worn") {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
    }
  };
  const packDrop = (e: DragEvent<HTMLUListElement>) => {
    e.preventDefault();
    const p = dragRef.current;
    if (p?.kind === "worn" && p.slot) unequip(p.slot);
    clearDrag();
  };
  const cellDragStart = (kind: string, id: string) => (e: DragEvent<HTMLButtonElement>) => {
    dragRef.current = { kind, id };
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
  };

  const renderSlot = (s: { id: WearSlot; label: string }) => (
    <SlotCell
      key={s.id}
      slot={s.id}
      label={s.label}
      id={wear[s.id]}
      rare={rareByUid(wearRare[s.id])}
      onUnequip={unequip}
      dropReady={hoverSlot === s.id}
      onDragOverCell={slotDragOver(s.id)}
      onDropCell={slotDrop(s.id)}
      onDragStartCell={slotDragStart(s.id)}
    />
  );

  return (
    <div>
      <HubTabBar active="you" />
      {/* Oak-and-brass nameplate */}
      <div className="flex items-baseline justify-between gap-2 border-b border-gold/25 pb-1.5">
        <h2 className="font-display text-sm text-fg">{self.name}</h2>
        <span className="text-[11px] text-muted">{NOTORIETY_META[snap.player?.notoriety ?? "innocent"].label}</span>
      </div>

      {ghost ? (
        <p className="mt-1 text-pretty text-xs leading-relaxed text-accent">
          You are a ghost. A healer can return you. Ione stands at the hall. Your corpse still holds what it took.
        </p>
      ) : (
        <div className="mt-2 rounded-[var(--radius-sm)] border border-gold/30 bg-[#26211c] p-2 shadow-[inset_0_1px_0_rgba(201,163,106,0.2)]" aria-label="Vitals and gear">
          <div className="grid grid-cols-5 gap-1.5">
            <StatChip icon={Heart} label="Health" value={self.hp} max={self.maxHp} className="text-red-400" />
            <StatChip icon={Sparkles} label="Mana" value={mana} max={manaMax} className="text-sky-400" />
            <StatChip icon={Zap} label="Energy" value={self.energy} max={100} className="text-amber-300" />
            <StatChip icon={Drumstick} label="Belly" value={self.hunger} max={100} className="text-amber-400" />
            <StatChip icon={Droplet} label="Thirst" value={self.thirst} max={100} className="text-cyan-400" />
          </div>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5 border-t border-gold/20 pt-1.5">
            <StatChip icon={Hand} label={`${dressed.mainLabel} — damage`} value={dressed.dmg} className="text-fg" />
            <StatChip icon={Shield} label="Armor" value={dressed.armor} className="text-fg" />
            <StatChip icon={Coins} label="Gold" value={snap.gold} className="text-gold" />
            <StatChip icon={Backpack} label="Load" value={load} className="text-muted" />
          </div>
        </div>
      )}

      {toast && <p role="status" data-testid="pack-feedback" className="mb-3 mt-2 rounded-[var(--radius-xs)] border border-border bg-surface-2 p-3 text-sm break-words text-fg">{toast}</p>}
      {((pack.raw_fish ?? 0) > 0 || (pack.cooked_fish ?? 0) > 0) && (
        <section data-testid="pond-supper" className="mb-3 mt-2 rounded-[var(--radius-xs)] border border-border bg-surface-2 p-3">
          <p className="font-display text-sm text-fg">Your catch</p>
          <p className="mt-1 text-xs text-muted">{pack.raw_fish ?? 0} raw · {pack.cooked_fish ?? 0} cooked. Roast beside a lit campfire or hearth.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(pack.raw_fish ?? 0) > 0 && <button type="button" disabled={ghost} onClick={() => craft("campfire")} className="min-h-11 rounded-[var(--radius-xs)] border border-border px-3 text-sm text-fg">Build campfire · 3 wood</button>}
            {(pack.raw_fish ?? 0) > 0 && <button type="button" disabled={ghost} onClick={() => craft("roast_fish")} className="min-h-11 rounded-[var(--radius-xs)] border border-border px-3 text-sm text-fg">Roast fish</button>}
            {(pack.cooked_fish ?? 0) > 0 && <button type="button" disabled={ghost} onClick={() => eat("cooked_fish")} className="min-h-11 rounded-[var(--radius-xs)] border border-gold/50 px-3 text-sm text-gold">Eat cooked fish</button>}
          </div>
        </section>
      )}

      {/* The Direland block: the living doll in an oak-and-brass showcase, gear
          cells flanking it, wired straight into the dark backpack grid beneath. */}
      <div data-testid="doll-pack" className="mt-3 overflow-hidden rounded-[var(--radius-md)] border-2 border-gold/40 bg-surface shadow-[0_0_0_1px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(201,163,106,0.25)]">
        <div
          className="relative flex items-center justify-center gap-2 bg-cover bg-center px-2 py-3"
          style={{
            backgroundImage: `linear-gradient(rgba(30, 25, 21, 0.78), rgba(20, 17, 14, 0.88)), url(${RPG_UI_CHROME.paperdollBackdrop})`,
          }}
        >
          <span className="pointer-events-none absolute inset-1 rounded-[var(--radius-sm)] border border-gold/20" aria-hidden />
          <div className="relative flex flex-col gap-1">{LEFT_SLOTS.map(renderSlot)}</div>
          {reducedEffects ? (
            <DollFigure wear={wear} rareSlots={rareSlots} />
          ) : (
            <div className="relative h-52 w-32 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border border-gold/30 bg-bg shadow-[inset_0_2px_8px_rgba(0,0,0,0.6)]">
              <LivingDoll wear={wear} rareByUid={(slot) => rareByUid(wearRare[slot])} />
            </div>
          )}
          <div className="relative flex flex-col gap-1">{RIGHT_SLOTS.map(renderSlot)}</div>
        </div>

        {/* Filter pills */}
        <div className="flex items-center gap-1 border-t border-gold/25 bg-[#1e1915] px-1.5 py-1" role="group" aria-label="Filter backpack">
          {(["all", "gear", "food", "craft"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setPackFilter(tab)}
              aria-pressed={packFilter === tab}
              className={cn(
                "flex-1 rounded-[var(--radius-xs)] px-2 py-1 text-[11px] capitalize transition-colors",
                packFilter === tab ? "border border-gold/60 bg-[#2d2318] font-medium text-gold" : "text-muted hover:bg-[#241d17] hover:text-fg",
              )}
            >
              {tab}
            </button>
          ))}
        </div>
        {/* Quick search + sort */}
        <div className="flex items-center gap-1 border-t border-border/60 bg-[#1b1612] px-1.5 py-1">
          <span className="relative flex min-w-0 flex-1 items-center">
            <Search className="pointer-events-none absolute left-2 size-3.5 text-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search the pack…"
              aria-label="Search the pack"
              className="min-h-9 w-full rounded-[var(--radius-xs)] border border-border bg-bg py-1 pl-7 pr-2 text-xs text-fg placeholder:text-muted/60 focus:border-gold/60 focus:outline-none"
            />
          </span>
          <button
            type="button"
            onClick={() => setSortIdx((i) => (i + 1) % PACK_SORTS.length)}
            aria-label={`Sort pack by ${PACK_SORTS[sortIdx]}`}
            title={`Sort: ${PACK_SORTS[sortIdx]}`}
            className="flex min-h-9 shrink-0 items-center gap-1 rounded-[var(--radius-xs)] border border-border bg-surface-2 px-2 text-[11px] text-muted hover:text-fg"
          >
            <ArrowUpDown className="size-3.5" aria-hidden />
            {PACK_SORTS[sortIdx]}
          </button>
        </div>

        <ul
          className="grid grid-cols-5 gap-1 border-t border-border bg-bg p-1.5"
          data-testid="pack-grid"
          aria-label="Backpack"
          onDragOver={packDragOver}
          onDrop={packDrop}
        >
          {shownRares.map((r) => (
            <li key={r.uid} data-filled="true">
              <Tip content={<ItemTipContent id={r.base} rare={r} />}>
                <button
                  type="button"
                  draggable
                  onDragStart={cellDragStart("rare", r.uid)}
                  onDragEnd={clearDrag}
                  onClick={() => {
                    setSelectedRare(r.uid);
                    setSelected(null);
                  }}
                  aria-label={rareName(r)}
                  aria-pressed={selectedRare === r.uid}
                  className={cn(
                    "relative grid aspect-square w-full place-items-center rounded-[var(--radius-xs)] border bg-surface-2 text-fg transition-all",
                    rareGlow(r),
                    selectedRare === r.uid && "ring-2 ring-gold",
                  )}
                >
                  <ItemIcon id={r.base} className="size-8" />
                  <span className="absolute left-0.5 top-0.5 grid size-3.5 place-items-center rounded-full bg-gold/90 text-[8px] font-bold text-bg" aria-hidden>✦</span>
                </button>
              </Tip>
            </li>
          ))}
          {held.map((id) => (
            <li key={id} data-filled="true">
              <Tip content={<ItemTipContent id={id} />}>
                <button
                  type="button"
                  draggable
                  onDragStart={cellDragStart("item", id)}
                  onDragEnd={clearDrag}
                  onClick={() => {
                    setSelected(id);
                    setSelectedRare(null);
                  }}
                  aria-label={`${ITEM_META[id].label} ×${pack[id]}`}
                  aria-pressed={selected === id}
                  className={cn(
                    "relative grid aspect-square w-full place-items-center rounded-[var(--radius-xs)] border text-fg transition-all",
                    selected === id ? "border-gold bg-surface-2 ring-1 ring-gold/60" : "border-border hover:border-border-strong",
                  )}
                >
                  <ItemIcon id={id} className="size-8" />
                  <span className="absolute right-0.5 bottom-0.5 rounded-[var(--radius-xs)] bg-bg/85 px-1 text-[10px] font-semibold text-fg tabular-nums">{pack[id]}</span>
                </button>
              </Tip>
            </li>
          ))}
          {Array.from({ length: cellCount - filledCells }, (_, i) => (
            <li key={`empty-${i}`} aria-hidden>
              <span className="block aspect-square w-full rounded-[var(--radius-xs)] border border-border/40 bg-surface/40 shadow-[inset_0_1px_3px_rgba(0,0,0,0.45)]" />
            </li>
          ))}
        </ul>
      </div>

      {/* Stable-height action bar — always present so the layout never jumps. */}
      <div className="mt-1 flex min-h-[3.25rem] items-center gap-1.5 rounded-[var(--radius-xs)] border border-border bg-surface px-1.5 py-1" data-testid="pack-actions">
        {activeId && activeLabel ? (
          <>
            <ItemIcon id={activeId} className="size-7 shrink-0" />
            <span className="min-w-0 flex-1 truncate text-xs text-fg">{activeLabel}</span>
            {primaryVerb ? (
              <button
                type="button"
                onClick={primaryAction}
                aria-label={`${primaryVerb} ${activeLabel}`}
                className="grid size-11 shrink-0 place-items-center rounded-[var(--radius-xs)] border border-gold/50 bg-gold/10 text-gold transition-colors hover:bg-gold/20"
              >
                <Hand className="size-4" />
              </button>
            ) : null}
            {selected ? (
              <button
                type="button"
                onClick={() => drop(selected)}
                aria-label={`Drop ${ITEM_META[selected].label}`}
                className="grid size-11 shrink-0 place-items-center rounded-[var(--radius-xs)] border border-border bg-surface-2 text-muted transition-colors hover:text-fg"
              >
                <Trash2 className="size-4" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setInspect((v) => !v)}
              aria-pressed={inspect}
              aria-label={`Inspect ${activeLabel}`}
              className={cn(
                "grid size-11 shrink-0 place-items-center rounded-[var(--radius-xs)] border transition-colors",
                inspect ? "border-gold/50 bg-gold/10 text-gold" : "border-border bg-surface-2 text-muted hover:text-fg",
              )}
            >
              <Eye className="size-4" />
            </button>
            {selected ? <PinButton id={selected} /> : null}
          </>
        ) : (
          <span className="flex-1 text-center text-xs text-muted">Select an item to equip, use, or drop.</span>
        )}
      </div>
      {inspect && activeId ? (
        <div className="mt-1 rounded-[var(--radius-xs)] border border-gold/30 bg-[#26211c] p-2.5">
          <ItemTipContent id={activeId} rare={activeRare ?? undefined} />
        </div>
      ) : null}

      {shownResources.length > 0 ? (
        <ul className="mt-2 grid grid-cols-5 gap-1" aria-label="Resources" data-testid="resource-grid">
          {shownResources.map((resource) => {
            const [resourceId, , grade] = resource.key.split(":") as [ResourceId, string, MaterialQuality];
            return (
              <li key={resource.key}>
                <Tip content={resource.label}>
                  <span
                    aria-label={`${resource.label} ×${resource.count}`}
                    className={cn(
                      "relative grid aspect-square w-full place-items-center rounded-[var(--radius-xs)] border-2 bg-surface text-fg",
                      GRADE_RING[grade],
                    )}
                  >
                    <ResourceIcon id={resourceId} className="size-8" />
                    <span className="absolute right-0.5 bottom-0.5 rounded-[var(--radius-xs)] bg-bg/85 px-1 text-[10px] font-semibold text-fg tabular-nums">{resource.count}</span>
                  </span>
                </Tip>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="mt-3 flex gap-2">
        <button type="button" onClick={heal} aria-label="Bandage" title="Bandage" className="grid min-h-11 flex-1 place-items-center rounded-[var(--radius-md)] border border-border bg-surface-2 text-fg transition-colors hover:border-gold/40">
          <Bandage className="size-4" />
        </button>
        <button type="button" onClick={() => eat()} aria-label="Eat" title="Eat" className="grid min-h-11 flex-1 place-items-center rounded-[var(--radius-md)] border border-border bg-surface-2 text-fg transition-colors hover:border-gold/40">
          <Drumstick className="size-4" />
        </button>
      </div>

      <p className="mt-4 font-display text-xs tracking-wider text-muted uppercase">Skills</p>
      <ul
        className="mt-1 grid grid-cols-2 gap-1 rounded-[var(--radius-sm)] border border-gold/25 bg-cover bg-center p-1.5"
        style={{
          backgroundImage: `linear-gradient(rgba(30, 25, 21, 0.86), rgba(20, 17, 14, 0.9)), url(${RPG_UI_CHROME.skilltreeBackdrop})`,
        }}
      >
        {LIVE_SKILLS.map((id) => {
          const v = skills?.[id] ?? 0;
          const tier = masteryTier(v);
          const skillIcon = SKILL_ART[id];
          return (
            <li key={id} className="rounded-[var(--radius-xs)] border border-border/80 bg-surface-2/90 px-2 py-1.5">
              <span className="flex items-center justify-between gap-1.5">
                <span className="flex min-w-0 items-center gap-1.5">
                  {skillIcon ? <img src={skillIcon} alt="" aria-hidden draggable={false} className="size-5 shrink-0 object-contain" /> : null}
                  <span className="truncate text-xs text-fg">{SKILL_META[id].label}</span>
                </span>
                <span className="shrink-0 text-xs text-fg tabular-nums">{v.toFixed(1)}</span>
              </span>
              <span className="relative mt-1 block h-1.5 overflow-hidden rounded-full bg-surface" role="meter" aria-label={`${SKILL_META[id].label} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
                <span className={cn("block h-full", v >= 100 ? "bg-gold" : "bg-accent/80")} style={{ width: `${Math.min(100, v)}%` }} />
                <span className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-bg/70" aria-hidden />
                <span className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-bg/70" aria-hidden />
                <span className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-bg/70" aria-hidden />
              </span>
              <span className="mt-1 flex items-center gap-1">
                <span className={cn("inline-flex items-center gap-1 rounded-full border px-1.5 py-px text-[9px] font-medium uppercase tracking-wide", tier.cls)}>
                  {tier.icon ? <img src={tier.icon} alt="" aria-hidden draggable={false} className="size-2.5 object-contain" /> : null}
                  {tier.label}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <Tip content="On the books — the vale has not taught these yet. Their mechanics arrive one window at a time.">
        <p className="mt-3 font-display text-xs tracking-wider text-muted/70 uppercase">Not yet taught</p>
      </Tip>
      <ul className="mt-1 flex flex-wrap gap-1">
        {(Object.keys(SKILL_META) as SkillId[])
          .filter((id) => !LIVE_SKILLS.includes(id))
          .map((id) => (
            <li
              key={id}
              className="flex items-center gap-1 rounded-[var(--radius-xs)] border border-border/60 bg-surface px-2 py-1 text-[11px] text-muted/70"
            >
              <img src="/art/rpg-icons/skills/ui_node_locked.png" alt="" aria-hidden draggable={false} className="size-3 object-contain opacity-60" />
              {SKILL_META[id].label}
            </li>
          ))}
      </ul>
    </div>
  );
}
