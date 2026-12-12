import { useGame } from "@/game/store";
import { HUD_ACTION_ICON } from "@/components/game/rpg-icon-map";
import { cn } from "@/lib/utils";
import { Hotbar } from "./hotbar";
import { HealthOrb, ManaOrb } from "./orb-vitals";
import { TechniqueBar } from "./technique-bar";

const HUB_LAUNCH_BTN =
  "pointer-events-auto relative grid size-11 place-items-center rounded-[var(--radius-xs)] border border-amber-900/55 bg-[#241d17] text-fg shadow-[inset_0_1px_0_rgba(255,215,150,0.1)] transition-all duration-150 hover:border-amber-500/70 hover:bg-[#30251c] active:scale-95";

/**
 * Zeverland-inspired unified bottom-center Action Dock:
 * Vitals orbs flank the numbered 5-slot Hotbar + brass divider + 4 Hub launchers
 * (Pack & Gear, Crafting, Skills, Spellbook), with TechniqueBar floating above.
 */
export function CombatCluster() {
  const busy = useGame(
    (s) =>
      s.phase !== "playing" ||
      s.panel !== "none" ||
      s.selectedId !== null ||
      Boolean(s.openBook || s.openCraft || s.openVault || s.openPets || s.openSettings) ||
      Boolean(s.snap.player?.ghost || s.snap.people.find((p) => p.isPlayer)?.ghost),
  );
  const setPanel = useGame((s) => s.setPanel);
  const openCraft = useGame((s) => s.openCraftGump);
  const openBook = useGame((s) => s.openBookGump);
  if (busy) return null;
  return (
    <div
      data-testid="combat-cluster"
      className="pointer-events-none absolute bottom-[var(--corner-clear)] left-1/2 flex -translate-x-1/2 items-end gap-1.5 md:bottom-[calc(8px+env(safe-area-inset-bottom))] md:gap-2.5"
    >
      <HealthOrb />
      <div className="flex flex-col items-center gap-1.5">
        <TechniqueBar />
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-[var(--radius-md)] border border-amber-900/60 bg-[#191511]/92 p-1.5 shadow-[inset_0_1px_0_rgba(255,215,150,0.12),0_8px_22px_rgba(0,0,0,0.5)] backdrop-blur-sm">
          <Hotbar />
          <span className="hidden h-8 w-px bg-amber-800/60 md:block" aria-hidden />
          <div className="hidden items-center gap-1 md:flex" aria-label="Hub quick launchers">
            <button
              type="button"
              onClick={() => setPanel("you")}
              className={cn(HUB_LAUNCH_BTN)}
              aria-label="Open Pack and Gear"
              title="Pack & Gear"
            >
              <img src={HUD_ACTION_ICON.backpack} alt="" aria-hidden draggable={false} className="size-7 object-contain" />
            </button>
            <button
              type="button"
              onClick={openCraft}
              className={cn(HUB_LAUNCH_BTN, "border-amber-700/60 hover:border-gold")}
              aria-label="Open Crafting"
              title="Crafting"
            >
              <img src={HUD_ACTION_ICON.craft} alt="" aria-hidden draggable={false} className="size-7 object-contain" />
            </button>
            <button
              type="button"
              onClick={() => setPanel("you")}
              className={cn(HUB_LAUNCH_BTN)}
              aria-label="Open Skills"
              title="Skills"
            >
              <img src={HUD_ACTION_ICON.skilltree} alt="" aria-hidden draggable={false} className="size-7 object-contain" />
            </button>
            <button
              type="button"
              onClick={openBook}
              className={cn(HUB_LAUNCH_BTN, "hover:border-sky-400/60")}
              aria-label="Open Spellbook"
              title="Spellbook"
            >
              <img src={HUD_ACTION_ICON.spellbook} alt="" aria-hidden draggable={false} className="size-7 object-contain" />
            </button>
          </div>
        </div>
      </div>
      <ManaOrb />
    </div>
  );
}
