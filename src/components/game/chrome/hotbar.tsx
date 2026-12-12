import { useEffect, useRef, useState } from "react";
import { useGame } from "@/game/store";
import { TOUCH_HOLD_MS } from "@/game/touch-hold";
import { ITEM_META } from "@/game/catalog";
import type { ItemId } from "@/game/types";
import { ItemIcon } from "@/components/game/item-icon";
import { cn } from "@/lib/utils";
import { HOTBAR_SLOTS, dockStorage, loadHotbar, saveHotbar, subscribeHotbar, unpinItem } from "./hotbar-dock";

/**
 * The quick bar — Direland's one good HUD idea, fitted to the vale's chrome.
 * Pin tools, weapons and flasks from the pack's action bar; tap a slot to
 * hold/wear/drink it without opening the drawer. A slot whose item ran out
 * greys but stays — the bar remembers what you wanted handy. Press-and-hold
 * (or right-click) a slot to let it go.
 */
export function Hotbar() {
  const phase = useGame((s) => s.phase);
  const snap = useGame((s) => s.snap);
  const equip = useGame((s) => s.equip);
  const [ids, setIds] = useState<ItemId[]>(() => {
    const storage = dockStorage();
    return storage ? loadHotbar(storage) : [];
  });
  useEffect(() => subscribeHotbar(() => {
    const storage = dockStorage();
    if (storage) setIds(loadHotbar(storage));
  }), []);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
    },
    [],
  );
  if (phase !== "playing" || ids.length === 0) return null;
  const pack = snap.player?.pack ?? {};
  const wear = snap.player?.wear ?? {};
  const unpin = (id: ItemId) => {
    const storage = dockStorage();
    if (storage) saveHotbar(storage, unpinItem(ids, id));
  };
  const slots: (ItemId | null)[] = [...ids, ...Array<null>(HOTBAR_SLOTS - ids.length).fill(null)];
  return (
    <div
      data-testid="hotbar"
      className="pointer-events-auto flex gap-1.5 rounded-[var(--radius-md)] border border-amber-900/60 bg-[#191511]/92 p-1.5 shadow-[inset_0_1px_0_rgba(255,215,150,0.12),0_8px_22px_rgba(0,0,0,0.5)] backdrop-blur-sm"
    >
      {slots.map((id, i) => {
        if (!id) {
          return (
            <span
              key={`empty-${i}`}
              className="relative size-11 rounded-[var(--radius-xs)] border border-dashed border-amber-900/50 bg-[#231c16]/60"
              aria-hidden
            >
              <span className="absolute top-0.5 left-1 text-[9px] text-amber-200/35 tabular-nums">{i + 1}</span>
            </span>
          );
        }
        const count = pack[id] ?? 0;
        const inHand = wear.main === id || wear.off === id;
        // In-hand stays live (tap puts it away, hold unpins). Only a slot
        // whose item is gone entirely greys out — and even then it must keep
        // taking pointer events, or you could never hold-to-unpin it.
        const usable = count > 0 || inHand;
        return (
          <button
            key={id}
            type="button"
            aria-label={`${ITEM_META[id].label} (quick slot)`}
            aria-disabled={!usable}
            title={`${ITEM_META[id].label} — tap to use, hold to unpin`}
            onClick={() => {
              if (usable) equip(id);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              unpin(id);
            }}
            onPointerDown={() => {
              holdTimer.current = setTimeout(() => unpin(id), TOUCH_HOLD_MS);
            }}
            onPointerUp={() => {
              if (holdTimer.current) clearTimeout(holdTimer.current);
            }}
            onPointerCancel={() => {
              if (holdTimer.current) clearTimeout(holdTimer.current);
            }}
            className={cn(
              "relative grid size-11 place-items-center rounded-[var(--radius-xs)] border bg-[#241d17] text-fg shadow-[inset_0_1px_0_rgba(255,215,150,0.1)] transition-all duration-150 hover:border-amber-500/60 active:scale-95",
              inHand
                ? "border-gold shadow-[inset_0_1px_0_rgba(255,220,140,0.3),0_0_10px_rgba(217,165,75,0.3)]"
                : "border-amber-900/55",
              !usable && "opacity-40",
            )}
          >
            <span className="pointer-events-none absolute top-0.5 left-1 text-[9px] font-medium text-amber-200/60 tabular-nums">
              {i + 1}
            </span>
            <ItemIcon id={id} className="size-8" />
            <span className="absolute right-0.5 bottom-0 rounded bg-[#14100d]/85 px-1 text-[10px] font-medium text-amber-100/90 tabular-nums">
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
