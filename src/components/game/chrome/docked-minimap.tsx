import { Minimize2, Maximize2 } from "lucide-react";
import { useGame } from "@/game/store";
import { MiniVale } from "@/components/game/vale-map";
import { MINIMAP_CORNER } from "./frame";

// Mobile combat controls already sit above --corner-clear on this HUD.
const MINIMAP_BOTTOM_CHROME = 80;
function clampMinimapLayout() {
  return {
    width: MINIMAP_CORNER,
    height: MINIMAP_CORNER,
    "--map-bottom": `min(calc(100dvh - ${MINIMAP_CORNER}px), calc(var(--corner-clear) + ${MINIMAP_BOTTOM_CHROME}px + env(safe-area-inset-bottom)))`,
  };
}
const bezelButton =
  "absolute bottom-0 z-30 grid size-7 min-w-0! min-h-0! place-items-center rounded-md border border-[#dbb575] bg-gradient-to-b from-[#674832] to-[#26211c] text-amber-100 shadow-md hover:text-amber-300";
export function DockedMinimap({ open, onHide }: { open: boolean; onHide: () => void }) {
  if (!open) return null;
  return (
    <section
      aria-label="Mini-map"
      data-testid="docked-minimap"
      style={clampMinimapLayout()}
      className="pointer-events-auto absolute right-0 bottom-[var(--map-bottom)] rounded-lg border-2 border-[#c9a36a] bg-[repeating-linear-gradient(8deg,#39271c_0px,#714b2d_4px,#362418_6px)] p-[5px] shadow-xl md:bottom-[env(safe-area-inset-bottom)]"
    >
      <div className="size-full touch-none overflow-hidden rounded border border-[#ebc487] select-none">
        <MiniVale />
      </div>
      {(
        [
          ["N", "left-1/2 top-0 -translate-x-1/2"],
          ["S", "left-1/2 bottom-0 -translate-x-1/2"],
          ["W", "left-0 top-1/2 -translate-y-1/2"],
          ["E", "right-0 top-1/2 -translate-y-1/2"],
        ] as const
      ).map(([letter, pos]) => (
        <span
          key={letter}
          aria-hidden
          className={`pointer-events-none absolute z-20 grid size-4 place-items-center rounded-full border border-[#c9a36a] bg-[#26211c] font-display text-[10px] leading-none text-[#ffe2a0] ${pos}`}
        >
          {letter}
        </span>
      ))}
      <button
        type="button"
        aria-label="Hide mini-map"
        title="Hide mini-map"
        className={`${bezelButton} left-0`}
        onClick={(e) => {
          e.stopPropagation();
          onHide();
        }}
      >
        <Minimize2 size={15} />
      </button>
      <button
        type="button"
        aria-label="Open world map"
        title="Open world map"
        className={`${bezelButton} right-0`}
        onClick={(e) => {
          e.stopPropagation();
          useGame.getState().setPanel("vale");
        }}
      >
        <Maximize2 size={16} />
      </button>
    </section>
  );
}
