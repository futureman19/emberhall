import { EmberdeepTravel } from "./emberdeep-travel";
import { Button } from "@/components/ui/button";
import { CombatCluster } from "@/components/game/chrome/combat-cluster";
import { CornerCluster } from "@/components/game/chrome/corner-cluster";
import { UtilityCluster } from "@/components/game/chrome/utility-cluster";
import { HubTabBar } from "@/components/game/chrome/hub-tab-bar";
import { VitalsChip } from "@/components/game/chrome/vitals-chip";
import { DockedMinimap } from "@/components/game/chrome/docked-minimap";
import { cornerClearance } from "@/components/game/chrome/frame";
import { Rail } from "@/components/game/chrome/rail";
import { SoundToggles } from "@/components/game/chrome/sound-toggles";
import { useMinimapDock } from "@/components/game/chrome/use-minimap-dock";
import { YouDrawer } from "@/components/game/chrome/you-drawer";
import { ContextMenu, PileGump } from "@/components/game/context-menu";
import { GateGump } from "@/components/game/gate-gump";
import { NpcGump } from "@/components/game/npc-gump";
import { CommissionTracker } from "@/components/game/commission-gump";
import { HouseGump } from "@/components/game/house-gump";
import { housePanelActive } from "@/components/game/house-panel";
import { SpellbookGump } from "@/components/game/spell-gump";
import { CraftGump } from "@/components/game/craft-gump";
import { VaultGump } from "@/components/game/vault-gump";
import { SettingsGump } from "@/components/game/settings-gump";
import { PetsGump } from "@/components/game/pets-gump";
import { ValeChart } from "@/components/game/vale-map";
import { ActionsPanel } from "@/components/game/actions-panel";
import { DrawerShell } from "@/components/game/chrome/drawer-shell";
import { PLACES, regionAt } from "@/game/atlas";
import { getHoldBuild } from "@/game/placeables/build-mode";
import { BUILDING_META, CLASS_META } from "@/game/catalog";
import { getWorld } from "@/game/live";
import { OFFENSIVE_SPELLS, SPELL_META, targetsGround } from "@/game/magery";
import { nearestHealer } from "@/game/player";
import { hasSave as hallHasSave } from "@/game/save";
import { HoldPanel } from "@/components/game/hold-panel";
import { IntroCinematic } from "@/components/game/intro-cinematic";
import { LookGump } from "@/components/game/look-gump";
import { startValeMusic } from "@/game/vale-music";
import { warmSfx } from "@/game/vale-sfx";
import { firstPersonHotkey, toggleFirstPerson } from "@/game/first-person-view";
import { getGraphicsSettings, updateGraphicsSettings } from "@/game/graphics-settings";
import { useGame } from "@/game/store";
import type { PanelId } from "@/game/types";
import { cn, coarsePointer } from "@/lib/utils";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";

export function Hud() {
  const phase = useGame((s) => s.phase);
  const introDone = useGame((s) => s.introDone);
  const lookDone = useGame((s) => s.lookDone);
  useEffect(() => {
    if (phase === "playing" || phase === "raising") startValeMusic();
  }, [phase]);
  if (phase === "title") return <TitleOverlay />;
  if (phase === "raising") return <RaisingOverlay />;
  if (phase === "intro") return <IntroCinematic onDone={introDone} />;
  if (phase === "looking") return <LookGump onDone={lookDone} />;
  return <PlayingChrome />;
}

function PlayingChrome() {
  const [actionsOpen, setActionsOpen] = useState(false);
  const closeActions = useCallback(() => setActionsOpen(false), []);
  const dock = useMinimapDock();
  const panel = useGame((s) => s.panel);
  const openBook = useGame((s) => s.openBook);
  const openCraft = useGame((s) => s.openCraft);
  const mapOpen = dock.ready && !dock.collapsed && panel !== "vale" && !openBook && !openCraft;
  useEffect(() => {
    const block = (e: Event) => e.preventDefault();
    window.addEventListener("contextmenu", block);
    return () => window.removeEventListener("contextmenu", block);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const el = e.target as HTMLElement | null;
      const inField = Boolean(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable));
      if (firstPersonHotkey(e.key, inField) === "toggle") {
        e.preventDefault();
        const current = getGraphicsSettings().firstPerson;
        updateGraphicsSettings({ firstPerson: toggleFirstPerson(current) });
        return;
      }
      if (e.key === "Escape" && !inField) {
        const g = useGame.getState();
        const hold = getHoldBuild();
        if (g.buildKind || g.tillArmed || (hold.active && hold.definitionId)) {
          e.preventDefault();
          g.cancelPlacement();
          return;
        }
      }
      if (e.key !== "." || inField) return;
      e.preventDefault();
      setActionsOpen((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div
      className="classic-ui pointer-events-none absolute inset-0 z-50"
      style={{ ["--corner-clear" as string]: `${cornerClearance(mapOpen)}px` }}
    >
      <VitalsChip />
      <EmberdeepTravel />
      <CommissionTracker />
      <UtilityCluster actionsOpen={actionsOpen} onToggleActions={() => setActionsOpen((v) => !v)} />
      <CombatCluster />
      <CornerCluster mapOpen={mapOpen} onToggleMap={dock.toggle} />
      <Rail />
      <SidePanel />
      <SelectedCard />
      <PileGump />
      <GateGump />
      <NpcGump />
      <HouseGump />
      <SpellbookGump />
      <CraftGump />
      <VaultGump />
      <SettingsGump />
      <PetsGump />
      <Toast />
      <SaveFailureBanner />
      <GhostBanner />
      <BuildRibbon />
      <TravelRibbon />
      <DockedMinimap open={mapOpen} onHide={dock.toggle} />
      <ContextMenu />
      {actionsOpen && <ActionsPanel onClose={closeActions} />}
    </div>
  );
}

function SaveFailureBanner() {
  const error = useGame((s) => s.saveError);
  const retry = useGame((s) => s.saveNow);
  if (!error) return null;
  return (
    <div role="alert" className="pointer-events-auto fixed inset-x-3 top-16 z-[100] mx-auto flex max-w-lg flex-wrap items-center gap-2 rounded border border-amber-400 bg-stone-950 p-3 text-sm text-amber-100 shadow-lg">
      <span className="min-w-0 flex-1">{error}</span>
      <button type="button" onClick={() => retry()} className="min-h-11 rounded border border-amber-400 px-3">Retry save</button>
    </div>
  );
}

let startLock = 0;
function startHall(fresh: boolean) {
  const now = Date.now();
  if (now - startLock < 500) return;
  startLock = now;
  startValeMusic();
  warmSfx();
  useGame.getState().begin(fresh);
}

function TitleOverlay() {
  const [hasSave, setHasSave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const startError = useGame((s) => s.toast);
  const keepButton = useRef<HTMLButtonElement>(null);
  const newButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setHasSave(hallHasSave());
  }, []);
  const restoreNewFocus = useRef(false);
  const cancelNew = () => {
    restoreNewFocus.current = true;
    setConfirmNew(false);
  };
  useEffect(() => {
    if (confirmNew) keepButton.current?.focus();
    else if (restoreNewFocus.current) {
      restoreNewFocus.current = false;
      newButton.current?.focus();
    }
  }, [confirmNew]);
  // "started" ran begin; "confirming" only opened the replace prompt; "held"
  // changed nothing (busy or already confirming). Opening the prompt never
  // touches the save — destruction commits only on the explicit confirm.
  const requestStart = (fresh: boolean): "started" | "confirming" | "held" => {
    if (busy) return "held";
    if (fresh && hasSave && !confirmNew) {
      setConfirmNew(true);
      return "confirming";
    }
    if (fresh && hasSave && confirmNew) return "held";
    setBusy(true);
    startHall(fresh);
    return "started";
  };
  const requestStartRef = useRef(requestStart);
  requestStartRef.current = requestStart;
  const swallowClick = useRef(false);
  useEffect(() => {
    const onDoc = (e: Event) => {
      // The tap that opened the replace prompt releases into a click that
      // must not reach anything — wherever it lands now.
      if (e.type === "click" && swallowClick.current) {
        swallowClick.current = false;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const el = e.target as HTMLElement | null;
      if (!el) return;
      const hit = el.closest("[data-start]") as HTMLElement | null;
      if (!hit) {
        if (e.type === "pointerdown") swallowClick.current = false;
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (requestStartRef.current(hit.getAttribute("data-start") === "new") === "confirming" && e.type === "pointerdown") {
        // The tap that opened the prompt must not also confirm on release.
        swallowClick.current = true;
      }
    };
    document.addEventListener("click", onDoc, true);
    document.addEventListener("pointerdown", onDoc, true);
    return () => {
      document.removeEventListener("click", onDoc, true);
      document.removeEventListener("pointerdown", onDoc, true);
    };
  }, []);
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-gradient-to-t from-bg via-bg/55 to-bg/15 p-4 pb-28">
      <div className="w-full max-w-md rounded-[var(--radius-xl)] border border-border bg-bg/92 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
        <p className="font-display text-xs tracking-[0.28em] text-muted uppercase">The vale remembers</p>
        <h1 className="mt-2 font-display text-4xl font-medium tracking-[0.08em] text-balance text-fg">Emberhall</h1>
        <p className="mt-3 text-pretty text-sm leading-relaxed text-muted">
          You walk a country, not a yard. Dirt from Ridgewatch to Brinegate. Click the ground — or a name on the map —
          and walk. Skills rise by using them. The woods do not wait.
        </p>
        {startError && (
          <p
            role="alert"
            className="mt-4 rounded-[var(--radius-md)] border border-accent/60 bg-accent/15 px-3 py-2 text-pretty text-sm leading-relaxed text-fg"
          >
            {startError} Please try again.
          </p>
        )}
        <div className="mt-6 flex flex-col gap-2">
          {confirmNew ? (
            <div role="alertdialog" aria-labelledby="replace-hall-title" aria-describedby="replace-hall-desc" onKeyDown={(e) => {
              if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancelNew(); }
            }}>
              <p id="replace-hall-title" className="font-display text-sm text-fg">
                Replace the saved hall?
              </p>
              <p id="replace-hall-desc" className="mt-1 text-pretty text-xs leading-relaxed text-muted">
                Starting a new hall erases the vale you already saved — its people, goods and gold. This cannot be
                undone.
              </p>
              <div className="mt-3 flex flex-col gap-2">
                <button
                  ref={keepButton}
                  type="button"
                  className="h-14 w-full rounded-[var(--radius-md)] bg-accent text-base font-medium text-accent-fg"
                  onClick={cancelNew}
                >
                  Keep my hall
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="h-14 w-full rounded-[var(--radius-md)] border border-border-strong bg-surface-2 text-base font-medium text-fg"
                  onClick={() => {
                    if (busy) return;
                    setConfirmNew(false);
                    setBusy(true);
                    startHall(true);
                  }}
                >
                  {busy ? "Raising…" : "Erase it and start anew"}
                </button>
              </div>
            </div>
          ) : (
            <>
              {hasSave && (
                <button
                  type="button"
                  data-start="continue"
                  disabled={busy}
                  className="h-14 w-full rounded-[var(--radius-md)] bg-accent text-base font-medium text-accent-fg"
                  onClick={() => requestStart(false)}
                >
                  {busy ? "Opening…" : "Continue"}
                </button>
              )}
              <button
                ref={newButton}
                type="button"
                data-start="new"
                disabled={busy}
                className={
                  hasSave
                    ? "h-14 w-full rounded-[var(--radius-md)] border border-border-strong bg-surface-2 text-base font-medium text-fg"
                    : "h-14 w-full rounded-[var(--radius-md)] bg-accent text-base font-medium text-accent-fg"
                }
                onClick={() => requestStart(true)}
              >
                {busy ? "Raising…" : "New hall"}
              </button>
            </>
          )}
          <SoundToggles className="mt-3 justify-center" />
        </div>
      </div>
    </div>
  );
}

function RaisingOverlay() {
  const title = useGame((s) => s.loadTitle);
  const note = useGame((s) => s.loadNote);
  const progress = useGame((s) => s.loadProgress);
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-bg p-4" role="status" aria-live="polite" aria-busy="true">
      <div className="w-full max-w-md rounded-[var(--radius-xl)] border border-border bg-surface p-6">
        <p className="font-display text-xs tracking-[0.28em] text-muted uppercase">The dirt remembers</p>
        <h1 className="mt-2 font-display text-3xl font-medium tracking-[0.08em] text-fg">{title}</h1>
        <p className="mt-3 text-pretty text-sm leading-relaxed text-muted">{note}</p>
        <div className="relative mt-6 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-full origin-left bg-accent transition-transform duration-500 ease-out"
            style={{ transform: `scaleX(${Math.max(0.08, Math.min(1, progress))})` }}
          />
          <div className="ember-shimmer pointer-events-none absolute inset-y-0 w-1/3 bg-fg/20" />
        </div>
      </div>
    </div>
  );
}

function SidePanel() {
  const panel = useGame((s) => s.panel);
  const closePanel = useCallback(() => useGame.getState().setPanel("none"), []);

  if (panel === "none") return null;
  if (panel === "you") return <YouDrawer />;
  const LABELS: Partial<Record<PanelId, string>> = {
    help: "Guide, journal and roster",
    you: "You — pack, paperdoll, skills",
    journal: "Journal",
    vale: "The chart of the vale",
    roster: "Roster",
    build: "The hold — building",
  };
  return (
    <DrawerShell
      key={panel}
      onClose={closePanel}
      parchment={panel === "help" || panel === "journal"}
      role="region"
      aria-label={LABELS[panel] ?? "Panel"}

    >
      {panel === "help" && <GuideTabs />}
      {panel === "journal" && <JournalPanel />}
      {panel === "vale" && <ValeChart />}
      {panel === "roster" && <RosterPanel />}
      {panel === "build" && (
        <>
          <HubTabBar active="build" />
          <HoldPanel />
        </>
      )}
    </DrawerShell>
  );
}

/** One reading lamp, three pages — the Guide, the Journal, and the Roster. */
function GuideTabs() {
  const [tab, setTab] = useState<"guide" | "journal" | "roster">("guide");
  const tabs = [
    { id: "guide" as const, label: "Guide" },
    { id: "journal" as const, label: "Journal" },
    { id: "roster" as const, label: "Roster" },
  ];
  const onTabKeys = (e: ReactKeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.id === tab);
    const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]!;
    setTab(next.id);
    document.getElementById(`reading-tab-${next.id}`)?.focus();
  };
  return (
    <div>
      <div
        className="flex gap-1 rounded-[var(--radius-sm)] border border-amber-900/55 bg-[#181410] p-1 shadow-[inset_0_1px_0_rgba(255,215,150,0.08)]"
        role="tablist"
        aria-label="Reading pages"
        onKeyDown={onTabKeys}
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            id={`reading-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`reading-panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            className={cn(
              "min-h-9 flex-1 rounded-[var(--radius-xs)] px-2 text-xs transition-colors",
              tab === t.id
                ? "border border-gold/70 bg-[#2d2318] font-medium text-gold"
                : "text-muted hover:bg-[#241c15] hover:text-fg",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-3" role="tabpanel" id={`reading-panel-${tab}`} aria-labelledby={`reading-tab-${tab}`}>
        {tab === "guide" && <HelpPanel />}
        {tab === "journal" && <JournalPanel />}
        {tab === "roster" && <RosterPanel />}
      </div>
    </div>
  );
}

const GUIDE_SECTIONS = [
  {
    title: "Movement & Tools",
    body: "Click ground to walk; click trees to chop, stone to mine, beasts to hunt. Right-click or touch-and-hold opens context actions (Fish, Tame, Care, Plant). Equip hatchet, pick, hoe, or sword from Pack to use them.",
  },
  {
    title: "Forestry & Regions",
    body: "Plant acorns with Forestry: Oak (everywhere), Pine (Wolfhollow), Willow (Hearthfen), Birch (Ridgewatch), Ash (Cairn of Ash), Redwood (Southmere), Yew & Ghostwood (Greybarrow — Ghostwood requires 80 Lumberjacking as a ghost).",
  },
  {
    title: "Magic & Moongates",
    body: "Open your Spellbook to cast with reagents. Mark binds a rune to the dirt; Recall folds you back. Step into the eight stone moongate rings to travel across the Vale.",
  },
  {
    title: "Towns, Bank & Hold",
    body: "Visit Old Pell or Odo to bank gold & goods safely across death. Ione at the hall resurrects ghosts. Open Hold to raise a dorm, kitchen, forge, loom, alchemy bench, or farm plots.",
  },
] as const;

function HelpPanel() {
  const objectives = useGame((s) => s.snap.objectives);
  const doneCount = objectives.filter((o) => o.done).length;
  return (
    <div className="space-y-3">
      <section className="rounded-[var(--radius-sm)] border border-amber-900/55 bg-[#1b1612]/95 p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xs tracking-wider text-gold uppercase">Objectives</h2>
          <span className="rounded bg-amber-950/80 px-1.5 py-0.5 text-[10px] font-medium text-gold tabular-nums">
            {doneCount}/{objectives.length}
          </span>
        </div>
        <ul className="mt-2 space-y-1.5">
          {objectives.map((o) => (
            <li key={o.id} className="flex items-start gap-2 text-xs">
              <span
                className={cn(
                  "mt-1 size-2 shrink-0 rounded-full",
                  o.done ? "bg-gold" : "border border-amber-700/80",
                )}
              />
              <span className={cn("leading-relaxed text-fg", o.done && "text-muted line-through")}>{o.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="space-y-2">
        {GUIDE_SECTIONS.map((sec) => (
          <section
            key={sec.title}
            className="rounded-[var(--radius-sm)] border border-amber-900/40 bg-[#191511]/90 p-2.5"
          >
            <h3 className="font-display text-xs text-amber-200/95">{sec.title}</h3>
            <p className="mt-1 text-pretty text-[11px] leading-relaxed text-muted">{sec.body}</p>
          </section>
        ))}
      </div>

      <p className="text-pretty text-[11px] leading-relaxed text-muted/75">
        Music: RandomMind. Toggle sound or lute anytime from the HUD.
      </p>
    </div>
  );
}

function JournalPanel() {
  const log = useGame((s) => s.snap.log);
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-sm text-fg">Vale Chronicle</h2>
        <span className="rounded bg-[#241d17] px-2 py-0.5 text-[10px] text-muted tabular-nums">
          {log.length} {log.length === 1 ? "entry" : "entries"}
        </span>
      </div>
      {log.length === 0 ? (
        <p className="mt-3 rounded-[var(--radius-sm)] border border-amber-900/40 bg-[#191511]/80 p-3 text-xs text-muted">
          No chronicle entries yet. Walk the Vale and your deeds will be recorded here.
        </p>
      ) : (
        <ul className="mt-2.5 space-y-1.5">
          {log.map((l, i) => (
            <li
              key={i}
              className={cn(
                "rounded-[var(--radius-xs)] border px-2.5 py-2 text-pretty text-xs leading-relaxed",
                i === 0
                  ? "border-gold/50 bg-[#261f17] text-fg"
                  : "border-amber-900/35 bg-[#191511]/85 text-muted",
              )}
            >
              {l.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RosterPanel() {
  const people = useGame((s) => s.snap.people);
  const recruit = useGame((s) => s.recruit);
  const select = useGame((s) => s.select);
  const folk = people.filter((p) => !p.role);
  const members = folk.filter((p) => p.member || p.isPlayer).length;
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-sm text-fg">Guild Roster</h2>
        <span className="rounded bg-amber-950/80 px-2 py-0.5 text-[10px] font-medium text-gold tabular-nums">
          {members} in hall
        </span>
      </div>
      <ul className="mt-2.5 space-y-1.5">
        {folk.map((p) => {
          const isJoined = p.member || p.isPlayer;
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => (isJoined ? select(p.id) : recruit(p.id))}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-left transition-colors",
                  isJoined
                    ? "border-amber-900/50 bg-[#221b15] hover:border-gold/60"
                    : "border-amber-800/60 bg-[#1a1511] hover:border-gold",
                )}
              >
                <span className="truncate text-sm font-medium text-fg">{p.name}</span>
                <span
                  className={cn(
                    "shrink-0 rounded px-2 py-0.5 text-[11px] font-medium",
                    p.isPlayer
                      ? "bg-amber-950/90 text-gold"
                      : p.member
                        ? "bg-[#2c241c] text-amber-200/90"
                        : "border border-gold/60 bg-gold/10 text-gold",
                  )}
                >
                  {p.isPlayer ? "You" : p.member ? CLASS_META[p.cls].label : "Recruit"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SelectedCard() {
  const id = useGame((s) => s.selectedId);
  const people = useGame((s) => s.snap.people);
  const fauna = useGame((s) => s.snap.fauna);
  const p = people.find((x) => x.id === id);
  const c = fauna.find((x) => x.id === id);
  if (!p && !c) return null;
  if (p?.role) return null;
  return (
    <div data-ui-surface="selected" className="hud-glass surface-in pointer-events-auto absolute right-3 bottom-[var(--corner-clear)] w-52 rounded-[var(--radius-md)] border border-border bg-bg/90 p-3 md:right-[68px]">
      <p className="font-display text-sm text-fg">{p?.name ?? c?.kind}</p>
      <p className="text-xs text-muted">{p ? CLASS_META[p.cls].label : c?.task}</p>
    </div>
  );
}

function GhostBanner() {
  const ghost = useGame((s) => Boolean(s.snap.player?.ghost || s.snap.people.find((p) => p.isPlayer)?.ghost));
  const corpse = useGame((s) => s.snap.player?.corpseAt ?? null);
  const x = useGame((s) => s.snap.youX);
  const z = useGame((s) => s.snap.youZ);
  const walkTile = useGame((s) => s.useTile);
  if (!ghost) return null;
  const dist = corpse ? Math.round(Math.hypot(corpse.tx - x, corpse.ty - z)) : 0;
  const place = corpse ? regionAt(corpse.tx, corpse.ty).name : "";
  return (
    <div data-ui-surface="ghost" className="hud-glass surface-in pointer-events-auto absolute bottom-[var(--corner-clear)] left-1/2 w-[min(100%-1.5rem,24rem)] -translate-x-1/2 rounded-[var(--radius-md)] border border-border bg-bg/92 p-3">
      <p className="text-center font-display text-sm text-fg">You are a ghost.</p>
      <p className="mt-1 text-center text-pretty text-xs leading-relaxed text-muted">
        {corpse
          ? `Your body lies ${dist} pace${dist === 1 ? "" : "s"} toward ${place}. A healer can return you.`
          : "Your body is gone. A healer can still return you."}
      </p>
      <div className="mt-3 flex gap-2">
        <Button
          className="flex-1"
          variant="secondary"
          onClick={() => {
            const h = nearestHealer(getWorld());
            if (h) walkTile(Math.round(h.x), Math.round(h.z));
          }}
        >
          Walk to healer
        </Button>
        {corpse && (
          <Button className="flex-1" variant="secondary" onClick={() => walkTile(corpse.tx, corpse.ty)}>
            Walk to body
          </Button>
        )}
      </div>
    </div>
  );
}

function Toast() {
  const toast = useGame((s) => s.toast);
  const houseOpen = useGame((s) => housePanelActive(s.snap.buildings, s.openHouseId, s));
  const pileOpen = useGame((s) => s.snap.piles.some((p) => p.id === s.openPileId));
  const craftOpen = useGame((s) => s.openCraft);
  const packOpen = useGame((s) => s.panel === "you");
  const fishing = useGame((s) => s.snap.player?.intent.kind === "fish");
  const npcOpen = useGame((s) => s.snap.people.some((p) => p.id === s.selectedId && Boolean(p.role)));
  if (!toast || houseOpen) return null;
  if (npcOpen) return null;
  if (packOpen || fishing) return null;
  if (pileOpen || craftOpen) return null;
  return (
    <p role="status" className="pointer-events-none absolute top-48 left-1/2 z-40 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-[var(--radius-md)] border border-border bg-bg/95 px-4 py-2 text-center font-display text-sm break-words text-fg sm:top-24 sm:max-w-md">
      {toast}
    </p>
  );
}

function BuildRibbon() {
  const kind = useGame((s) => s.buildKind);
  const till = useGame((s) => s.tillArmed);
  const armBuild = useGame((s) => s.armBuild);
  const armTill = useGame((s) => s.armTill);
  const letGo = coarsePointer() ? "long-press lets go" : "Esc or right-click lets go";
  if (till) {
    return (
      <div className="pointer-events-auto absolute top-20 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-[var(--radius-md)] border border-border bg-bg/90 px-3 py-1">
        <p className="font-display text-xs tracking-wider text-fg uppercase">Till a plot · click grass or dirt · {letGo}</p>
        <button type="button" className="text-xs text-muted" onClick={() => armTill(false)}>
          Cancel
        </button>
      </div>
    );
  }
  if (!kind) return null;
  return (
    <div className="pointer-events-auto absolute top-20 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-[var(--radius-md)] border border-border bg-bg/90 px-3 py-1">
      <p className="font-display text-xs tracking-wider text-fg uppercase">Raise {BUILDING_META[kind].label} · drag the shade, lift to raise · {letGo}</p>
      <button type="button" className="text-xs text-muted" onClick={() => armBuild(null)}>
        Cancel
      </button>
    </div>
  );
}

function TravelRibbon() {
  const n = useGame((s) => s.snap.youPath);
  const intent = useGame((s) => s.snap.player?.intent);
  const armed = useGame((s) => s.snap.player?.armedSpell);
  const workT = useGame((s) => s.snap.player?.workT ?? 0);
  if (intent?.kind === "fish") {
    const label = n > 0 ? "Walking to the bank" : workT < 0.6 ? "Casting the line" : workT < 2.2 ? "Waiting for a bite" : "A tug — reeling in";
    return (
      <p data-testid="fishing-status" role="status" className="pointer-events-none absolute top-36 sm:top-20 left-1/2 w-max max-w-[80%] -translate-x-1/2 rounded-[var(--radius-md)] border border-border bg-bg/90 px-3 py-2 text-center font-display text-sm text-fg">
        {label}
      </p>
    );
  }
  if (armed) {
    const lead = armed === "teleport" || armed === "jump" || targetsGround(armed) ? "click the ground"
      : OFFENSIVE_SPELLS.has(armed) ? "click a beast"
      : null;
    if (lead) {
      return (
        <p className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 rounded-[var(--radius-md)] border border-border bg-bg/80 px-3 py-1 font-display text-xs tracking-wider text-fg uppercase">
          {SPELL_META[armed].label} · {lead}
        </p>
      );
    }
  }
  if (!intent || intent.kind === "none" || n < 8) return null;
  const dest = PLACES.reduce(
    (best, p) => {
      const d = Math.hypot(p.tx - intent.tx, p.ty - intent.ty);
      return d < best.d ? { p, d } : best;
    },
    { p: PLACES[0]!, d: Infinity },
  );
  const name = dest.d < 16 ? dest.p.name : "the road";
  return (
    <p className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 rounded-[var(--radius-md)] border border-border bg-bg/80 px-3 py-1 font-display text-xs tracking-wider text-fg uppercase">
      {name} · {n} paces
    </p>
  );
}
