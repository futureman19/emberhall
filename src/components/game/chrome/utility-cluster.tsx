import { CircleHelp } from "lucide-react";
import { useGame } from "@/game/store";
import { cn } from "@/lib/utils";
import { HUD_ACTION_ICON } from "@/components/game/rpg-icon-map";
import { FirstPersonChip, SettingsButton, YouButton } from "./rail";
import { MusicToggle, SfxToggle } from "./sound-toggles";

const DOCK_BTN_BASE =
  "relative grid size-11 place-items-center rounded-[var(--radius-md)] border border-amber-900/45 bg-[#241d17]/90 text-muted shadow-[inset_0_1px_0_rgba(255,215,150,0.1)] transition-all duration-150 hover:border-amber-500/60 hover:bg-[#2f251c] hover:text-fg active:scale-95";
const DOCK_BTN_ACTIVE =
  "border-gold/80 bg-[#322618] text-fg shadow-[inset_0_1px_0_rgba(255,220,140,0.28),0_0_10px_rgba(217,165,75,0.25)]";

/**
 * Guild Maker quick-action dock: warm oak-and-brass plate hosting nearby actions,
 * crafting, spellbook, hold, and guide (plus personal toggles on mobile).
 */
export function UtilityCluster({
  actionsOpen,
  onToggleActions,
}: {
  actionsOpen: boolean;
  onToggleActions: () => void;
}) {
  const panel = useGame((s) => s.panel);
  const setPanel = useGame((s) => s.setPanel);
  const openBook = useGame((s) => s.openBookGump);
  const openCraft = useGame((s) => s.openCraftGump);
  return (
    <div
      data-testid="bottom-dock"
      className="pointer-events-auto absolute top-3 right-3 flex flex-col items-end gap-1 rounded-[var(--radius-md)] border border-amber-900/60 bg-[#191511]/92 p-1.5 shadow-[inset_0_1px_0_rgba(255,215,150,0.12),0_8px_22px_rgba(0,0,0,0.5)] backdrop-blur-sm md:top-auto md:right-auto md:bottom-[calc(8px+env(safe-area-inset-bottom))] md:left-2 md:flex-row md:items-center md:gap-1.5"
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onToggleActions}
          className={cn(DOCK_BTN_BASE, actionsOpen && DOCK_BTN_ACTIVE)}
          aria-label="Nearby actions — keyboard: period"
          aria-expanded={actionsOpen}
          title="Nearby actions (.)"
        >
          <img src={HUD_ACTION_ICON.interact} alt="" aria-hidden draggable={false} className="size-7 object-contain" />
          <span className="pointer-events-none absolute top-0.5 left-1 text-[9px] font-semibold text-amber-300/75">.</span>
        </button>
        <button
          type="button"
          onClick={() => setPanel("build")}
          className={cn(DOCK_BTN_BASE, panel === "build" && DOCK_BTN_ACTIVE)}
          aria-label="Hold"
          title="Hold & Build"
        >
          <img src={HUD_ACTION_ICON.hold} alt="" aria-hidden draggable={false} className="size-7 object-contain" />
        </button>
        <button
          type="button"
          onClick={openBook}
          className={cn(DOCK_BTN_BASE, "hover:border-sky-400/60")}
          aria-label="Spellbook"
          title="Spellbook"
        >
          <img src={HUD_ACTION_ICON.spellbook} alt="" aria-hidden draggable={false} className="size-7 object-contain" />
        </button>
        <button
          type="button"
          onClick={openCraft}
          className={cn(DOCK_BTN_BASE, "border-amber-700/60 hover:border-gold")}
          aria-label="Work"
          title="Crafting & Work"
        >
          <img src={HUD_ACTION_ICON.craft} alt="" aria-hidden draggable={false} className="size-7 object-contain" />
        </button>
        <button
          type="button"
          onClick={() => setPanel("help")}
          className={cn(DOCK_BTN_BASE, panel === "help" && DOCK_BTN_ACTIVE)}
          aria-label="Guide"
          title="Guide"
        >
          <CircleHelp className="size-4" />
        </button>
      </div>
      <div className="flex items-center gap-1 md:hidden">
        <YouButton />
        <SettingsButton />
        <FirstPersonChip />
        <MusicToggle />
        <SfxToggle />
      </div>
    </div>
  );
}
