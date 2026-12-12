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
import { HelpPanel } from "./guide-panel";
import { JournalPanel } from "./journal-panel";
import { RosterPanel } from "./roster-panel";
import { DiscoveryBanner } from "./discovery-banner";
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
      <DiscoveryBanner />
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
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(38,28,18,0.38)_0%,rgba(15,12,9,0.88)_100%)] p-4 pb-16 md:pb-24">
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl border-2 border-[#c9a36a]/75 bg-gradient-to-b from-[#26201a]/95 via-[#1d1814]/96 to-[#15110e]/98 p-7 shadow-[0_28px_90px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,228,176,0.2)] backdrop-blur-md">
        {/* warm hearth glow + corner brass rivets */}
        <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-80 -translate-x-1/2 rounded-full bg-[#e8b96a]/15 blur-3xl" />
        <span className="pointer-events-none absolute top-2.5 left-2.5 size-2 rounded-full border border-[#e8b96a]/80 bg-[#7a5a2c]" />
        <span className="pointer-events-none absolute top-2.5 right-2.5 size-2 rounded-full border border-[#e8b96a]/80 bg-[#7a5a2c]" />
        <span className="pointer-events-none absolute bottom-2.5 left-2.5 size-2 rounded-full border border-[#e8b96a]/80 bg-[#7a5a2c]" />
        <span className="pointer-events-none absolute right-2.5 bottom-2.5 size-2 rounded-full border border-[#e8b96a]/80 bg-[#7a5a2c]" />

        <div className="relative text-center">
          <div className="mx-auto mb-3 grid size-14 place-items-center rounded-xl border border-[#c9a36a]/65 bg-gradient-to-b from-[#33291f] to-[#1e1812] shadow-[0_0_24px_rgba(232,185,106,0.2),inset_0_1px_0_rgba(255,228,176,0.2)]">
            <img
              src="/art/rpg-icons/skills/hud_worldmap.png"
              alt=""
              aria-hidden
              draggable={false}
              className="size-9 object-contain"
            />
          </div>
          <div className="flex items-center justify-center gap-3">
            <span className="h-px w-8 bg-gradient-to-r from-transparent to-[#c9a36a]/75" />
            <p className="font-display text-[11px] tracking-[0.32em] text-[#e8b96a] uppercase">The vale remembers</p>
            <span className="h-px w-8 bg-gradient-to-l from-transparent to-[#c9a36a]/75" />
          </div>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-[0.1em] text-balance text-[#f7eedc] drop-shadow-[0_3px_12px_rgba(0,0,0,0.8)] md:text-5xl">
            Emberhall
          </h1>
          <p className="mx-auto mt-3 max-w-md text-pretty text-sm leading-relaxed text-[#cfc6b4]">
            You walk a country, not a yard. Dirt from Ridgewatch to Brinegate. Click the ground — or a name on the map —
            and walk. Skills rise by using them. The woods do not wait.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-medium text-[#e6d8bd]">
            <span className="rounded-full border border-[#c9a36a]/35 bg-[#2a221b]/80 px-2.5 py-1">Open Vale</span>
            <span className="rounded-full border border-[#c9a36a]/35 bg-[#2a221b]/80 px-2.5 py-1">Craft &amp; Build</span>
            <span className="rounded-full border border-[#c9a36a]/35 bg-[#2a221b]/80 px-2.5 py-1">19 Living Skills</span>
          </div>
        </div>

        {startError && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-accent/60 bg-accent/15 px-3.5 py-2.5 text-pretty text-sm leading-relaxed text-fg"
          >
            {startError} Please try again.
          </p>
        )}

        <div className="relative mt-6 flex flex-col gap-2.5">
          {confirmNew ? (
            <div
              role="alertdialog"
              aria-labelledby="replace-hall-title"
              aria-describedby="replace-hall-desc"
              className="rounded-xl border border-[#c9a36a]/45 bg-[#191410]/90 p-4"
              onKeyDown={(e) => {
                if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancelNew(); }
              }}
            >
              <p id="replace-hall-title" className="font-display text-sm tracking-wide text-[#f4e8d1]">
                Replace the saved hall?
              </p>
              <p id="replace-hall-desc" className="mt-1 text-pretty text-xs leading-relaxed text-[#bfb6a4]">
                Starting a new hall erases the vale you already saved — its people, goods and gold. This cannot be
                undone.
              </p>
              <div className="mt-3.5 flex flex-col gap-2">
                <button
                  ref={keepButton}
                  type="button"
                  className="h-12 w-full rounded-lg border border-[#e8b96a] bg-gradient-to-b from-[#d8ad66] to-[#a97c38] text-sm font-semibold tracking-wide text-[#1c150e] shadow-[inset_0_1px_0_rgba(255,244,214,0.5)] transition-transform hover:brightness-105 active:scale-[0.99]"
                  onClick={cancelNew}
                >
                  Keep my hall
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="h-12 w-full rounded-lg border border-[#a85a42]/70 bg-[#2a1c17] text-sm font-medium text-[#f2d6cc] transition-colors hover:bg-[#38231c]"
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
                  className="h-14 w-full rounded-lg border-2 border-[#e8b96a] bg-gradient-to-b from-[#d9ae68] to-[#a87b37] font-display text-base font-semibold tracking-[0.1em] text-[#1c150e] uppercase shadow-[0_6px_22px_rgba(232,185,106,0.28),inset_0_1px_0_rgba(255,244,214,0.6)] transition-transform hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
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
                    ? "h-12 w-full rounded-lg border border-[#c9a36a]/45 bg-[#251e18] font-display text-sm font-medium tracking-[0.1em] text-[#efe5d2] uppercase transition-colors hover:border-[#e8b96a]/80 hover:bg-[#2f261e] disabled:opacity-60"
                    : "h-14 w-full rounded-lg border-2 border-[#e8b96a] bg-gradient-to-b from-[#d9ae68] to-[#a87b37] font-display text-base font-semibold tracking-[0.1em] text-[#1c150e] uppercase shadow-[0_6px_22px_rgba(232,185,106,0.28),inset_0_1px_0_rgba(255,244,214,0.6)] transition-transform hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
                }
                onClick={() => requestStart(true)}
              >
                {busy ? "Raising…" : "New hall"}
              </button>
            </>
          )}
          <div className="mt-2 border-t border-[#c9a36a]/20 pt-3">
            <SoundToggles className="justify-center" />
          </div>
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
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-[radial-gradient(ellipse_at_center,#251d16_0%,#120e0b_100%)] p-4" role="status" aria-live="polite" aria-busy="true">
      <div className="relative w-full max-w-md rounded-2xl border-2 border-[#c9a36a]/65 bg-gradient-to-b from-[#26201a] to-[#171310] p-7 text-center shadow-[0_24px_80px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,228,176,0.16)]">
        <p className="font-display text-[11px] tracking-[0.3em] text-[#e8b96a] uppercase">The dirt remembers</p>
        <h1 className="mt-2 font-display text-3xl font-medium tracking-[0.08em] text-[#f6ecd8]">{title}</h1>
        <p className="mt-3 text-pretty text-sm leading-relaxed text-[#c9c0ae]">{note}</p>
        <div className="relative mt-6 h-2 overflow-hidden rounded-full border border-[#c9a36a]/35 bg-[#120f0c]">
          <div
            className="h-full origin-left bg-gradient-to-r from-[#a87b37] via-[#e8b96a] to-[#f4d492] transition-transform duration-500 ease-out"
            style={{ transform: `scaleX(${Math.max(0.08, Math.min(1, progress))})` }}
          />
          <div className="ember-shimmer pointer-events-none absolute inset-y-0 w-1/3 bg-white/25" />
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
  if (panel === "vale") return <ValeChart onClose={closePanel} />;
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
      role="region"
      aria-label={LABELS[panel] ?? "Panel"}
    >
      {(panel === "help" || panel === "journal" || panel === "roster") && (
        <GuideTabs initial={panel === "help" ? "guide" : panel} close={closePanel} />
      )}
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
type ReadingPage = "guide" | "journal" | "roster";
function GuideTabs({ initial, close }: { initial: ReadingPage; close: () => void }) {
  const [tab, setTab] = useState<ReadingPage>(initial);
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
    <div className="-m-4 min-h-[calc(100%+2rem)] bg-linear-to-b from-[#392b21] via-[#26211c] to-[#1e1915] p-4">
      <button type="button" aria-label="Close handbook" onClick={close}
        className="float-right mt-1 ml-1 size-11 rounded-md border border-[#856441] bg-[#26211c] text-xl text-gold hover:border-gold">×</button>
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
              "min-h-11 flex-1 rounded-[var(--radius-xs)] px-1 font-display text-sm transition-colors",
              tab === t.id
                ? "border border-[#c9a36a] bg-linear-to-b from-[#95513e] to-[#703827] text-[#fff0ce]"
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
