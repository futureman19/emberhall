import { Minimize2 } from "lucide-react";
import { MiniVale } from "@/components/game/vale-map";
import { HUD_ACTION_ICON } from "@/components/game/rpg-icon-map";
import { MINIMAP_CORNER } from "./frame";

/**
 * Zeverland-inspired Guild Maker mini-map: warm oak-and-brass corner bezel
 * with a clean Vale badge and tactile minimize control.
 */
export function DockedMinimap({ open, onHide }: { open: boolean; onHide: () => void }) {
  if (!open) return null;
  return (
    <section
      aria-label="Mini-map"
      data-testid="docked-minimap"
      className="pointer-events-auto absolute right-0 bottom-0 overflow-hidden rounded-tl-[var(--radius-lg)] border-t-2 border-l-2 border-amber-900/70 bg-[#181410]/95 shadow-[-6px_-6px_24px_rgba(0,0,0,0.55)]"
      style={{
        width: MINIMAP_CORNER,
        height: `calc(${MINIMAP_CORNER}px + env(safe-area-inset-bottom))`,
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      <div className="size-full touch-none select-none" title="Tap to walk">
        <MiniVale />
      </div>
      <div className="pointer-events-none absolute top-1.5 right-1.5 z-20 flex items-center gap-1 rounded-full border border-amber-900/60 bg-[#191511]/90 px-2 py-0.5 text-[10px] font-medium text-amber-200/90 shadow">
        <img src={HUD_ACTION_ICON.worldmap} alt="" aria-hidden draggable={false} className="size-3.5 object-contain" />
        <span>Vale</span>
      </div>
      <button
        type="button"
        aria-label="Hide mini-map"
        title="Hide mini-map"
        className="absolute top-1.5 left-1.5 z-30 grid size-8 place-items-center rounded-[var(--radius-xs)] border border-amber-900/60 bg-[#191511]/90 text-amber-100/90 shadow transition-colors hover:border-gold/70 hover:text-gold"
        onClick={(event) => {
          event.stopPropagation();
          onHide();
        }}
      >
        <Minimize2 className="size-3.5" aria-hidden />
      </button>
    </section>
  );
}
