import { type CSSProperties, useEffect, useState } from "react";
import { BookOpen, Check, Link2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GlyphIcon, ItemIcon } from "@/components/game/item-icon";
import { ITEM_META } from "@/game/catalog";
import { SPELL_CIRCLES, SPELL_META, maxMana } from "@/game/magery";
import { useGame } from "@/game/store";
import type { SpellId } from "@/game/types";
import { cn } from "@/lib/utils";
import { HubTabBar } from "./chrome/hub-tab-bar";

/**
 * Illuminated grimoire in the Guild Maker oak-and-brass style. The legacy
 * `parchment-panel` class is retained for the classic-frame audit, but its
 * dark-ink flip is neutralised inline so the dark-oak surface keeps light,
 * readable text (the style lock forbids parchment ink on dark oak).
 */
const GRIMOIRE_INK = {
  background: "linear-gradient(160deg, #26211c, #1e1915 58%, #1a1611)",
  color: "#f0dfbd",
  "--color-fg": "#f0dfbd",
  "--color-muted": "#b9ad9b",
  "--color-gold": "#c9a36a",
  "--color-accent": "#c9a36a",
  "--color-surface": "#26211c",
  "--color-surface-2": "#30271e",
  "--color-parchment": "#26211c",
  "--color-ink": "#f0dfbd",
  "--color-ink-muted": "#b9ad9b",
} as CSSProperties;

const SPELL_HOTBAR_KEY = "emberhall.spell_hotbar";
const SPELL_HOTBAR_SLOTS = 6;

function loadBoundSpells(): SpellId[] {
  try {
    const raw = localStorage.getItem(SPELL_HOTBAR_KEY);
    const arr: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    return arr.filter((x): x is SpellId => typeof x === "string" && x in SPELL_META).slice(0, SPELL_HOTBAR_SLOTS);
  } catch {
    return [];
  }
}

function saveBoundSpells(ids: SpellId[]) {
  try {
    localStorage.setItem(SPELL_HOTBAR_KEY, JSON.stringify(ids.slice(0, SPELL_HOTBAR_SLOTS)));
  } catch {
    /* storage unavailable — binding stays in memory for this session */
  }
}

export function SpellbookGump() {
  const open = useGame((s) => s.openBook);
  const close = useGame((s) => s.closeBook);
  const cast = useGame((s) => s.cast);
  const forget = useGame((s) => s.forgetMark);
  const pack = useGame((s) => s.snap.player?.pack);
  const mana = useGame((s) => s.snap.player?.mana ?? 0);
  const magery = useGame((s) => s.snap.player?.skills.magery ?? 0);
  const marks = useGame((s) => s.snap.player?.marks ?? []);
  const people = useGame((s) => s.snap.people);
  const x = useGame((s) => s.snap.youX);
  const z = useGame((s) => s.snap.youZ);
  const self = people.find((p) => p.isPlayer);
  const max = maxMana(self?.int ?? 8, magery);
  const [bound, setBound] = useState<SpellId[]>(() => loadBoundSpells());

  useEffect(() => {
    const sync = () => setBound(loadBoundSpells());
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const toggleBind = (id: SpellId) => {
    setBound((prev) => {
      const next = prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id].slice(0, SPELL_HOTBAR_SLOTS);
      saveBoundSpells(next);
      return next;
    });
  };

  if (!open) return null;
  const book = (pack?.spellbook ?? 0) > 0;
  const manaPct = Math.min(100, Math.round((mana / Math.max(1, max)) * 100));

  return (
    <div
      className="parchment-panel pointer-events-auto absolute top-16 right-3 z-20 flex max-h-[min(82dvh,52rem,calc(100dvh-5rem-var(--corner-clear)))] w-[calc(100%-1.5rem)] max-w-[44rem] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[#8a6a3e]/75 bg-[#1e1915] shadow-[0_18px_48px_rgba(38,33,28,0.72),inset_0_1px_0_rgba(233,199,139,0.16)] md:right-[68px]"
      style={GRIMOIRE_INK}
    >
      <div className="craft-scroll min-h-0 overflow-y-auto overscroll-contain p-4">
        <HubTabBar active="book" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-[var(--radius-sm)] border border-[#c9a36a]/55 bg-[#26211c] text-[#e7bd72] shadow-[inset_0_1px_0_rgba(255,225,167,0.12)]" aria-hidden>
              <BookOpen className="size-4" />
            </span>
            <div>
              <p className="font-display text-base text-[#f0dfbd]">Spellbook</p>
              <p className="text-[10px] tracking-[0.18em] text-[#c9a36a] uppercase">Illuminated grimoire</p>
            </div>
          </div>
          <span className="rounded-full border border-[#5b7fa6]/55 bg-[#1e2a38] px-2.5 py-0.5 text-[11px] font-medium text-[#a9cbe8] tabular-nums">
            Mana {Math.floor(mana)}/{max}
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#17130f]" aria-hidden>
          <div className="h-full rounded-full bg-gradient-to-r from-[#3d5a7a] via-[#5b7fa6] to-[#a9cbe8] transition-all duration-200" style={{ width: `${manaPct}%` }} />
        </div>
        <p className="mt-2 text-pretty text-xs leading-relaxed text-muted">
          Dust from the pack. The words take or they do not. The moons still hold.
        </p>
        <p className="mt-1 text-pretty text-xs leading-relaxed text-muted">
          The vale keeps its own dust: moss in the fen, mandrake in the pines, ginseng in the meadows, ash in the east sands, pearls where the water curls. Pluck them wild — a seed may follow home.
        </p>
        {!book && <p className="mt-3 rounded-[var(--radius-sm)] border border-[#a85a42]/50 bg-[#3a251f] px-3 py-2 text-sm text-[#e1ab95]">The book is gone.</p>}

        <section className="mt-4">
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-full border border-[#c9a36a]/60 bg-[#3a2e20] text-[#efd39d]" aria-hidden>
              <GlyphIcon kind="rune" className="size-4" />
            </span>
            <h2 className="font-display text-sm tracking-wider text-[#c9a36a] uppercase">Travel</h2>
            <span className="h-px flex-1 bg-gradient-to-r from-[#8a6a3e]/60 to-transparent" aria-hidden />
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Mark writes this dirt. Walk away. Tap a mark to Recall. The moons still hold.
          </p>
          <ul className="mt-2 grid items-start gap-3 md:grid-cols-2">
            <SpellRow id="mark" onCast={() => cast("mark")} bound={bound.includes("mark")} onBind={toggleBind} />
            <SpellRow id="recall" onCast={() => cast("recall")} bound={bound.includes("recall")} onBind={toggleBind} />
          </ul>
          {marks.length === 0 ? (
            <p className="mt-2 text-xs text-muted">No marks yet.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {marks.map((m) => {
                const d = Math.round(Math.hypot(m.tx - x, m.ty - z));
                return (
                  <li key={m.id} className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => cast("recall", { kind: "mark", id: m.id })}
                      style={{ backgroundColor: "#26211c" }}
                      className="flex min-h-11 min-w-0 flex-1 items-center justify-between rounded-[var(--radius-sm)] border border-[#8a6a3e]/60 px-3 text-left transition-colors hover:border-[#c9a36a]/70"
                    >
                      <span className="truncate text-sm text-[#f0dfbd]">{m.name}</span>
                      <span className="shrink-0 font-display text-xs tracking-wider text-[#c9a36a] uppercase">
                        {d < 3 ? "here" : `Recall · ${d}`}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Forget ${m.name}`}
                      onClick={() => forget(m.id)}
                      style={{ backgroundColor: "#26211c" }}
                      className="grid size-11 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-[#8a6a3e]/60 text-[#b9ad9b] transition-colors hover:border-[#a85a42]/70 hover:text-[#e1ab95]"
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {SPELL_CIRCLES.map((ring) => (
          <section key={ring.circle} className="mt-4">
            <div className="flex items-center gap-2">
              <span className="grid size-7 place-items-center rounded-full border border-[#c9a36a]/60 bg-[#3a2e20] font-display text-xs text-[#efd39d]">{ring.circle}</span>
              <h2 className="font-display text-sm tracking-wider text-[#c9a36a] uppercase">{ring.label}</h2>
              <span className="h-px flex-1 bg-gradient-to-r from-[#8a6a3e]/60 to-transparent" aria-hidden />
            </div>
            <ul className="mt-2 grid items-start gap-3 md:grid-cols-2">
              {ring.ids.map((id) => (
                <SpellRow key={id} id={id} onCast={() => cast(id)} bound={bound.includes(id)} onBind={toggleBind} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="shrink-0 border-t border-[#765d3c]/60 bg-[#26211c] px-4 py-2.5">
        <p className="text-center text-[11px] text-muted">
          {bound.length}/{SPELL_HOTBAR_SLOTS} spells bound to the hotbar · scroll to browse ↕
        </p>
        <Button className="mt-2 min-h-11 w-full border-[#8a6a3e]/65 bg-[#30271e] text-[#e7d7b7] hover:bg-[#3a2e20]" variant="secondary" onClick={close}>
          Close
        </Button>
      </div>
    </div>
  );
}

function SpellRow({ id, onCast, bound, onBind }: { id: SpellId; onCast: () => void; bound: boolean; onBind: (id: SpellId) => void }) {
  const pack = useGame((s) => s.snap.player?.pack);
  const mana = useGame((s) => s.snap.player?.mana ?? 0);
  const marks = useGame((s) => s.snap.player?.marks ?? []);
  const meta = SPELL_META[id];
  const haveDust = meta.reagents.every((r) => (pack?.[r] ?? 0) > 0);
  const haveMana = mana >= meta.mana;
  const extra = id === "mark" ? (pack?.rune ?? 0) > 0 : id === "recall" ? marks.length > 0 : true;
  const ready = haveDust && haveMana && extra;
  return (
    <li className="overflow-hidden rounded-[var(--radius-md)] border border-[#8a6a3e]/60 bg-[#26211c] text-left shadow-[0_12px_26px_rgba(24,19,15,0.28),inset_0_1px_0_rgba(240,205,145,0.08)]">
      <div className="relative flex items-start gap-3 overflow-hidden border-b border-[#765d3c]/45 bg-gradient-to-br from-[#33291e] to-[#26211c] p-3">
        <div className="pointer-events-none absolute -top-9 -right-5 size-20 rounded-full bg-[#d9a84e]/10 blur-2xl" aria-hidden />
        <span className="relative grid size-11 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-[#c9a36a]/50 bg-[#1e1915] text-[#e7bd72] shadow-[inset_0_1px_0_rgba(255,225,167,0.1)]" aria-hidden>
          <GlyphIcon kind="rune" className="size-6" />
        </span>
        <div className="relative min-w-0 flex-1">
          <h3 className="font-display text-base text-[#f0dfbd]">{meta.label}</h3>
          <p className="mt-0.5 text-[11px] italic text-[#c9a36a]">{meta.words}</p>
        </div>
        <span className={cn(
          "relative shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums",
          haveMana ? "border-[#5b7fa6]/60 bg-[#1e2a38] text-[#a9cbe8]" : "border-[#a85a42]/60 bg-[#3a251f] text-[#e1ab95]",
        )}>
          {meta.mana} mana
        </span>
      </div>
      <div className="p-3">
        <p className="text-xs leading-relaxed text-muted">{meta.hint}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {meta.reagents.map((r) => {
            const have = (pack?.[r] ?? 0) > 0;
            return (
              <span key={r} className={cn(
                "flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]",
                have ? "border-[#71824e]/60 bg-[#2c3221] text-[#d3dfb5]" : "border-[#a85a42]/65 bg-[#3a251f] text-[#e1ab95]",
              )}>
                <ItemIcon id={r} className="size-4" />
                {ITEM_META[r].label}
              </span>
            );
          })}
          {id === "mark" && (
            <span className={cn(
              "flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]",
              (pack?.rune ?? 0) > 0 ? "border-[#71824e]/60 bg-[#2c3221] text-[#d3dfb5]" : "border-[#a85a42]/65 bg-[#3a251f] text-[#e1ab95]",
            )}>
              <ItemIcon id="rune" className="size-4" />
              Blank rune
            </span>
          )}
        </div>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onCast}
            disabled={!ready}
            style={{ backgroundColor: ready ? "#c9a36a" : "#302920", color: ready ? "#26211c" : "#817565" }}
            className="min-h-11 flex-1 rounded-[var(--radius-sm)] border border-[#e0be82]/70 px-3 text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,240,199,0.4)] transition-colors hover:brightness-105 disabled:cursor-not-allowed disabled:border-dashed disabled:border-[#6b5841] disabled:shadow-none"
          >
            <span className="flex items-center justify-center gap-1">
              <Sparkles className="size-3.5" aria-hidden /> Cast
            </span>
          </button>
          <button
            type="button"
            onClick={() => onBind(id)}
            aria-pressed={bound}
            aria-label={bound ? `Unbind ${meta.label} from hotbar` : `Bind ${meta.label} to hotbar`}
            style={{ backgroundColor: bound ? "#3a2e20" : "#26211c" }}
            className={cn(
              "flex min-h-11 items-center justify-center gap-1 rounded-[var(--radius-sm)] border px-3 text-xs font-medium transition-colors",
              bound ? "border-[#c9a36a]/75 text-[#efd39d]" : "border-[#6b5841]/55 text-[#a99b86] hover:text-[#e3d3b4]",
            )}
          >
            {bound ? <Check className="size-3.5" aria-hidden /> : <Link2 className="size-3.5" aria-hidden />}
            {bound ? "Bound" : "Bind"}
          </button>
        </div>
      </div>
    </li>
  );
}