import { Eye, Settings } from "lucide-react";
import { toggleFirstPerson } from "@/game/first-person-view";
import { getGraphicsSettings, updateGraphicsSettings, useGraphicsSettings } from "@/game/graphics-settings";
import { useGame } from "@/game/store";
import { cn } from "@/lib/utils";
import { HUD_ACTION_ICON } from "@/components/game/rpg-icon-map";
import { MusicToggle, SfxToggle } from "./sound-toggles";

const QUICK_BTN_BASE =
  "pointer-events-auto relative grid size-11 place-items-center rounded-[var(--radius-md)] border border-amber-900/50 bg-hud-btn text-muted shadow-[inset_0_1px_0_rgba(255,215,150,0.12),0_4px_12px_rgba(0,0,0,0.4)] transition-all duration-150 hover:border-amber-500/60 hover:bg-hud-btn-hover hover:text-fg active:scale-95";
const QUICK_BTN_ACTIVE =
  "border-gold/80 bg-hud-btn-active text-fg shadow-[inset_0_1px_0_rgba(255,220,140,0.28),0_0_12px_rgba(217,165,75,0.25)]";

export function YouButton() {
  const panel = useGame((s) => s.panel);
  const setPanel = useGame((s) => s.setPanel);
  return (
    <button
      type="button"
      onClick={() => setPanel("you")}
      className={cn(QUICK_BTN_BASE, panel === "you" && QUICK_BTN_ACTIVE)}
      aria-label="You — pack, paperdoll, skills"
      title="Pack, Paperdoll & Skills"
    >
      <img src={HUD_ACTION_ICON.backpack} alt="" aria-hidden draggable={false} className="size-7 object-contain" />
    </button>
  );
}

export function SettingsButton() {
  const open = useGame((s) => s.openSettings);
  const toggleSettings = useGame((s) => s.toggleSettings);
  return (
    <button
      type="button"
      onClick={toggleSettings}
      className={cn(QUICK_BTN_BASE, open && QUICK_BTN_ACTIVE)}
      aria-label="Settings — sound, graphics and the Vault"
      aria-expanded={open}
      title="Settings"
    >
      <Settings className="size-4" />
    </button>
  );
}

export function FirstPersonChip() {
  const firstPerson = useGraphicsSettings().firstPerson;
  return (
    <button
      type="button"
      onClick={() => updateGraphicsSettings({ firstPerson: toggleFirstPerson(getGraphicsSettings().firstPerson) })}
      className={cn(QUICK_BTN_BASE, firstPerson && QUICK_BTN_ACTIVE)}
      aria-pressed={firstPerson}
      aria-label={firstPerson ? "First-person: on" : "First-person: off"}
      title="Eyes (V)"
    >
      <Eye className="size-4" />
    </button>
  );
}

export function MapToggle({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(QUICK_BTN_BASE, !collapsed && QUICK_BTN_ACTIVE)}
      aria-label={collapsed ? "Show mini-map" : "Hide mini-map"}
      aria-expanded={!collapsed}
      title="Mini-map"
    >
      <img src={HUD_ACTION_ICON.worldmap} alt="" aria-hidden draggable={false} className="size-7 object-contain" />
    </button>
  );
}

/** The right edge, floating: personal toggles in a frameless glass column. */
export function Rail() {
  return (
    <div
      data-testid="right-rail"
      className="pointer-events-none absolute top-2 right-1.5 bottom-[var(--corner-clear)] hidden flex-col items-center gap-1.5 md:flex"
    >
      <YouButton />
      <SettingsButton />
      <FirstPersonChip />
      <div className="flex-1" aria-hidden />
      <MusicToggle />
      <SfxToggle />
    </div>
  );
}
