import { AudioLines, Eye, Gem, Music2, Save, Skull, Sparkles, SunMedium, Trees, Volume2 } from "lucide-react";
import { useWallet } from "@1sat/react";
import { Button } from "@/components/ui/button";
import {
  HORIZON_TREE_REDUCTIONS,
  PLAYER_FIGURE_IDS,
  updateGraphicsSettings,
  useGraphicsSettings,
  type HorizonTreeReduction,
  type PlayerFigureId,
} from "@/game/graphics-settings";
import { PLAYER_FIGURE_LABELS } from "./player-figure-art.ts";
import { musicMuted, toggleValeMusic } from "@/game/vale-music";
import { sfxMuted, toggleSfx } from "@/game/vale-sfx";
import { useGame } from "@/game/store";
import { usePanelA11y } from "@/components/game/use-panel-a11y";
import { cn } from "@/lib/utils";
import { useState, type ReactNode } from "react";

function SettingsSection({ id, title, icon, children }: { id: string; title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-[var(--radius-md)] border border-[#725433]/65 bg-[#211a14]/65 p-2.5 shadow-[inset_0_1px_0_rgba(255,225,173,0.06)]" aria-labelledby={id}>
      <div className="mb-2 flex items-center gap-2 px-0.5">
        <span className="grid size-7 shrink-0 place-items-center rounded-[var(--radius-xs)] border border-[#8b683d]/60 bg-[#19140f] text-[#c9a36a] shadow-[inset_0_1px_3px_rgba(0,0,0,0.4)]">
          {icon}
        </span>
        <h2 id={id} className="font-display text-[11px] tracking-[0.16em] text-[#dec08a] uppercase">{title}</h2>
        <span className="h-px min-w-3 flex-1 bg-[linear-gradient(90deg,#8b683d80,transparent)]" aria-hidden />
      </div>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function BrassToggle({ checked, onToggle, label, hint, ariaLabel, icon }: {
  checked: boolean;
  onToggle: () => void;
  label: string;
  hint: string;
  ariaLabel: string;
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[#684d30]/75 bg-[linear-gradient(180deg,#2b231b_0%,#241d17_100%)] px-3 py-2 text-left shadow-[inset_0_1px_0_rgba(255,225,173,0.08)] transition-[border-color,background-color,transform] hover:border-[#ad834d] hover:bg-[#30251b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#efc57d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1e1915] active:translate-y-px"
      aria-pressed={checked}
      aria-label={ariaLabel}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-[var(--radius-xs)] border", checked ? "border-[#a47d49]/65 bg-[#3a2c1b] text-[#e0b775]" : "border-[#5f4931]/70 bg-[#19140f] text-[#8f816d]")}>
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-sm text-[#eee2cd]">{label}</span>
          <span className="mt-0.5 block text-[10px] leading-snug text-[#a99a82]">{hint}</span>
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <span className={cn("relative h-6 w-11 rounded-full border transition-colors", checked ? "border-[#d0a464] bg-[linear-gradient(180deg,#7b5a31_0%,#4d3820_100%)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.4),0_0_8px_rgba(201,163,106,0.2)]" : "border-[#6a5844] bg-[#17130f] shadow-[inset_0_1px_3px_rgba(0,0,0,0.5)]")}>
          <span className={cn("absolute top-0.5 size-[18px] rounded-full border border-[#e8c78f]/70 bg-[linear-gradient(180deg,#e4c183_0%,#a47d49_100%)] shadow-[0_2px_4px_rgba(0,0,0,0.5)] transition-transform duration-150", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
        </span>
        <span className={cn("w-6 text-[10px] font-medium", checked ? "text-[#e4c183]" : "text-[#8f816d]")}>{checked ? "On" : "Off"}</span>
      </span>
    </button>
  );
}

function TreeDensityControl({ value }: { value: HorizonTreeReduction }) {
  const index = Math.max(0, HORIZON_TREE_REDUCTIONS.indexOf(value));
  const label = value === 0 ? "Full canopy" : `${value}% fewer`;
  return (
    <div className="rounded-[var(--radius-sm)] border border-[#684d30]/75 bg-[linear-gradient(180deg,#2b231b_0%,#241d17_100%)] p-3 shadow-[inset_0_1px_0_rgba(255,225,173,0.08)]" role="group" aria-label="Distant tree density">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-xs)] border border-[#a47d49]/65 bg-[#3a2c1b] text-[#e0b775]">
          <Trees className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-[#eee2cd]">Distant trees</span>
          <span className="mt-0.5 block text-[10px] text-[#a99a82]">Changes only the trees on the horizon.</span>
        </span>
        <span className="shrink-0 rounded-[var(--radius-xs)] border border-[#8c6a3d]/65 bg-[#1a140f] px-2 py-1 font-display text-[10px] text-[#e4c183]">
          {label}
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={HORIZON_TREE_REDUCTIONS.length - 1}
        step={1}
        value={index}
        aria-label="Distant tree density slider"
        aria-valuetext={label}
        onChange={(event) => updateGraphicsSettings({ horizonTreeReduction: HORIZON_TREE_REDUCTIONS[Number(event.target.value)] })}
        className="mt-3 h-6 w-full cursor-pointer accent-[#c9a36a]"
        style={{ accentColor: "#c9a36a" }}
      />
      <div className="grid grid-cols-3 gap-1">
        {HORIZON_TREE_REDUCTIONS.map((reduction) => (
          <TreeDensityButton key={reduction} reduction={reduction} selected={value === reduction} />
        ))}
      </div>
    </div>
  );
}

function TreeDensityButton({ reduction, selected }: { reduction: HorizonTreeReduction; selected: boolean }) {
  const label = reduction === 0 ? "Full" : `${reduction}% fewer`;
  return (
    <button
      type="button"
      className={cn(
        "min-h-10 rounded-[var(--radius-xs)] border px-1 text-[10px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e1b973]",
        selected
          ? "border-[#c9a36a]/80 bg-[#4a3822] text-[#f0d29a] shadow-[inset_0_1px_0_rgba(255,231,184,0.2)]"
          : "border-[#5e472e]/75 bg-[#19140f]/75 text-[#a99a82] hover:border-[#967143] hover:text-[#ead9bd]",
      )}
      aria-pressed={selected}
      aria-label={`Distant trees: ${reduction === 0 ? "full" : `${reduction}% fewer`}`}
      onClick={() => updateGraphicsSettings({ horizonTreeReduction: reduction })}
    >
      {label}
    </button>
  );
}

/** The player's body: the adventurer the vale has always drawn, or a made figure of their own. */
function BodyControl({ value }: { value: PlayerFigureId }) {
  return (
    <div
      className="rounded-[var(--radius-sm)] border border-[#684d30]/75 bg-[linear-gradient(180deg,#2b231b_0%,#241d17_100%)] p-3 shadow-[inset_0_1px_0_rgba(255,225,173,0.08)]"
      role="group"
      aria-label="Your body"
    >
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-xs)] border border-[#a47d49]/65 bg-[#3a2c1b] text-[#e0b775]">
          <Skull className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-[#eee2cd]">Your body</span>
          <span className="mt-0.5 block text-[10px] text-[#a99a82]">{value === "adventurer" ? "The vale’s own adventurer" : "A made figure — what it holds is part of it"}</span>
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        {PLAYER_FIGURE_IDS.map((id) => (
          <BodyButton key={id} id={id} selected={value === id} />
        ))}
      </div>
    </div>
  );
}

function BodyButton({ id, selected }: { id: PlayerFigureId; selected: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "min-h-10 rounded-[var(--radius-xs)] border px-2 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e1b973]",
        selected
          ? "border-[#c9a36a]/80 bg-[#4a3822] text-[#f0d29a] shadow-[inset_0_1px_0_rgba(255,231,184,0.2)]"
          : "border-[#5e472e]/75 bg-[#19140f]/75 text-[#a99a82] hover:border-[#967143] hover:text-[#ead9bd]",
      )}
      aria-pressed={selected}
      aria-label={`Body: ${PLAYER_FIGURE_LABELS[id]}`}
      onClick={() => updateGraphicsSettings({ figure: id })}
    >
      {PLAYER_FIGURE_LABELS[id]}
    </button>
  );
}

/** The little room of levers — sound, graphics and the chain wallet, off the dock. */
export function SettingsGump() {
  const open = useGame((s) => s.openSettings);
  const closeSettings = useGame((s) => s.closeSettings);
  const dialog = usePanelA11y<HTMLDivElement>(closeSettings, open);
  if (!open) return null;
  return (
    <div
      ref={dialog}
      tabIndex={-1}
      className="pointer-events-auto absolute top-3 left-16 z-10 flex max-h-[calc(100dvh-1.5rem)] w-[min(calc(100vw-5rem),24rem)] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[#967143]/75 bg-[linear-gradient(165deg,#2a221a_0%,#1e1915_60%,#19140f_100%)] shadow-[inset_0_1px_0_rgba(255,226,174,0.17),0_14px_34px_rgba(0,0,0,0.58)] outline-none"
      role="dialog"
      aria-label="Settings — sound, graphics and the Vault"
    >
      <div className="shrink-0 border-b border-[#795a36]/65 bg-[#2c231a]/75 px-4 py-3">
        <p className="font-display text-[10px] tracking-[0.18em] text-[#b7a489] uppercase">The little room of levers</p>
        <p className="mt-0.5 font-display text-base text-[#edcf98]">Vale settings</p>
      </div>
      <div className="min-h-0 space-y-2.5 overflow-y-auto overscroll-contain p-3 [scrollbar-color:#a47d49_#211a14] [scrollbar-width:thin]">
        <GraphicsSection />
        <AudioSection />
        <ControlsSection />
        <WorldSection />
      </div>
      <div className="shrink-0 border-t border-[#715231]/65 bg-[#211a14]/85 px-3 py-2.5">
        <CloseRow />
      </div>
    </div>
  );
}

function SoundRow({ kind }: { kind: "music" | "sfx" }) {
  const [mute, setMute] = useState(kind === "music" ? musicMuted : sfxMuted);
  const Icon = kind === "music" ? Music2 : AudioLines;
  const label = kind === "music" ? "The lute" : "The work";
  const hint = kind === "music" ? "RandomMind, given to the dirt" : "Chop, mine, spell";
  return (
    <BrassToggle
      checked={!mute}
      onToggle={() => setMute(kind === "music" ? toggleValeMusic() : toggleSfx())}
      label={label}
      hint={hint}
      ariaLabel={`${label}: ${mute ? "off" : "on"}`}
      icon={<Icon className="size-4" aria-hidden />}
    />
  );
}

function AudioSection() {
  return (
    <SettingsSection id="audio-heading" title="Audio" icon={<Volume2 className="size-4" aria-hidden />}>
      <SoundRow kind="music" />
      <SoundRow kind="sfx" />
    </SettingsSection>
  );
}

function GraphicsSection() {
  const graphics = useGraphicsSettings();
  return (
    <SettingsSection id="graphics-heading" title="Graphics" icon={<SunMedium className="size-4" aria-hidden />}>
      <BrassToggle
        checked={graphics.shadows}
        onToggle={() => updateGraphicsSettings({ shadows: !graphics.shadows })}
        label="Dynamic shadows"
        hint="The largest GPU cost"
        ariaLabel={`Dynamic shadows: ${graphics.shadows ? "on" : "off"}`}
        icon={<SunMedium className="size-4" aria-hidden />}
      />
      <TreeDensityControl value={graphics.horizonTreeReduction} />
      <BrassToggle
        checked={graphics.reducedEffects}
        onToggle={() => updateGraphicsSettings({ reducedEffects: !graphics.reducedEffects })}
        label="Reduced effects"
        hint="Calm the flashes; keep the results"
        ariaLabel={`Reduced effects: ${graphics.reducedEffects ? "on" : "off"}`}
        icon={<Sparkles className="size-4" aria-hidden />}
      />
      <BodyControl value={graphics.figure} />
    </SettingsSection>
  );
}

function ControlsSection() {
  const graphics = useGraphicsSettings();
  return (
    <SettingsSection id="controls-heading" title="Controls / Eyes" icon={<Eye className="size-4" aria-hidden />}>
      <BrassToggle
        checked={graphics.firstPerson}
        onToggle={() => updateGraphicsSettings({ firstPerson: !graphics.firstPerson })}
        label="Eyes"
        hint="Look from the body — click-to-walk stays"
        ariaLabel={`First-person: ${graphics.firstPerson ? "on" : "off"}`}
        icon={<Eye className="size-4" aria-hidden />}
      />
      <div className="flex items-center gap-2.5 rounded-[var(--radius-sm)] border border-[#60482e]/65 bg-[#1b150f]/75 px-3 py-2 text-[11px] text-[#af9e85]">
        <kbd className="grid min-h-7 min-w-7 shrink-0 place-items-center rounded-[var(--radius-xs)] border border-[#a47d49]/65 bg-[#332619] px-1.5 font-display text-xs text-[#e4c183] shadow-[inset_0_1px_0_rgba(255,231,184,0.16)]">V</kbd>
        <span>Toggle first-person eyes without changing the world’s controls.</span>
      </div>
    </SettingsSection>
  );
}

function SaveRow() {
  const saveNow = useGame((s) => s.saveNow);
  const saveError = useGame((s) => s.saveError);
  const [note, setNote] = useState("Autosaves while you play, and on demand.");
  return (
    <div className="rounded-[var(--radius-sm)] border border-[#684d30]/75 bg-[linear-gradient(180deg,#2b231b_0%,#241d17_100%)] p-3 shadow-[inset_0_1px_0_rgba(255,225,173,0.08)]">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-xs)] border border-[#a47d49]/65 bg-[#3a2c1b] text-[#e0b775]">
          <Save className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-[#eee2cd]">Local hall save</span>
          <span className="mt-0.5 block text-[10px] leading-snug text-[#a99a82]" aria-live="polite">{saveError ?? note}</span>
        </span>
        <Button
          className="min-h-10 shrink-0 border border-[#c9a36a]/65 bg-[#4a3822] px-3 text-xs text-[#f0d29a] hover:border-[#e0ba78]"
          variant="secondary"
          onClick={() => {
            const saved = saveNow();
            setNote(saved ? "Hall saved in this browser." : "Save failed — keep this tab open.");
          }}
        >
          Save now
        </Button>
      </div>
    </div>
  );
}

function VaultRow() {
  const closeSettings = useGame((s) => s.closeSettings);
  const openVault = useGame((s) => s.openVaultGump);
  const { status } = useWallet();
  const linked = status === "connected";
  return (
    <button
      type="button"
      onClick={() => {
        closeSettings();
        openVault();
      }}
      className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[#684d30]/75 bg-[linear-gradient(180deg,#2b231b_0%,#241d17_100%)] px-3 py-2 text-left shadow-[inset_0_1px_0_rgba(255,225,173,0.08)] transition-[border-color,background-color] hover:border-[#ad834d] hover:bg-[#30251b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#efc57d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1e1915]"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-xs)] border border-[#a47d49]/65 bg-[#3a2c1b] text-[#e0b775]">
          <Gem className="size-4" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-sm text-[#eee2cd]">The Chain Vault</span>
          <span className="mt-0.5 block text-[10px] leading-snug text-[#a99a82]">
            {linked ? "Wallet linked — mint, list, redeem" : "Link your BSV wallet inside"}
          </span>
        </span>
      </span>
      <span className={cn("shrink-0 text-[10px] font-medium", linked ? "text-[#e4c183]" : "text-[#a99a82]")}>{linked ? "Linked" : "Open"}</span>
    </button>
  );
}

function WorldSection() {
  return (
    <SettingsSection id="world-heading" title="Save / World" icon={<Save className="size-4" aria-hidden />}>
      <SaveRow />
      <VaultRow />
      <p className="px-1 text-[10px] leading-relaxed text-[#8f816d]">
        The Chain Vault handles ordinal items. The UO bank and house chests are separate stores.
      </p>
    </SettingsSection>
  );
}

function CloseRow() {
  const closeSettings = useGame((s) => s.closeSettings);
  return (
    <Button className="mt-3 w-full" variant="ghost" onClick={closeSettings}>
      Close
    </Button>
  );
}
