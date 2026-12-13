// The Looking Glass — Emberhall's character setup, spoken in the game's voice.
// Three steps: a name, a calling, a reflection. Purely presentational: the
// host receives one LookChoice and decides what to persist (wiring lands
// after the crafting gate; see the character-customization plan, Phase 2).
import { useMemo, useState } from "react";
import { CLASS_META } from "@/game/catalog";
import { GARB_TINTS, HAIR_COLORS, HAIR_STYLES, SKIN_TONES, type Swatch } from "@/game/look/catalog.ts";
import { listParts, partRarity, partsById, savePart } from "@/game/look/parts.ts";
import { resolveLook } from "@/game/look/resolve.ts";
import { LOOK_SCHEMA, type HairStyleId, type LookChoice } from "@/game/look/types.ts";
import { personName } from "@/game/names";
import type { ClassId } from "@/game/types";
import { LookPreview } from "./look-preview";
import { PartSculptor } from "./part-sculptor";

export type { LookChoice };

const ROLE_HINT: Record<ClassId, string> = {
  ranger: "Walks the treeline; reads the weather.",
  warrior: "Stands between trouble and the door.",
  mage: "Keeps a flame in the palm.",
  rogue: "Finds what others miss.",
  merchant: "Knows what everything is worth.",
};

const ROLE_ICON: Record<ClassId, string> = {
  ranger: "/art/rpg-icons/skills/skill_forestry.png",
  warrior: "/art/rpg-icons/skills/skill_swordsmanship.png",
  mage: "/art/rpg-icons/skills/skill_fire_magery.png",
  rogue: "/art/rpg-icons/skills/mastery_daggers.png",
  merchant: "/art/rpg-icons/skills/hud_worldmap.png",
};

const CLASSES = Object.keys(CLASS_META) as ClassId[];

function SwatchRow({
  title,
  swatches,
  value,
  onPick,
  testid,
}: {
  title: string;
  swatches: readonly Swatch[];
  value: string;
  onPick: (hex: string) => void;
  testid: string;
}) {
  return (
    <div className="rounded-lg border border-[#c9a36a]/20 bg-[#1a1511]/80 p-3">
      <div className="mb-2 font-display text-[11px] tracking-[0.22em] text-[#c9a36a] uppercase">
        {title}
      </div>
      <div className="flex flex-wrap gap-2">
        {swatches.map((s) => (
          <button
            key={s.id}
            type="button"
            title={s.label}
            data-testid={`${testid}-${s.id}`}
            onClick={() => onPick(s.hex)}
            className="h-8 w-8 rounded-md border-2 transition-transform hover:scale-110"
            style={{
              background: s.hex,
              borderColor: value === s.hex ? "#e8b96a" : "#3f342a",
              boxShadow: value === s.hex ? "0 0 12px rgba(232,185,106,0.65)" : "inset 0 1px 0 rgba(255,255,255,0.12)",
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function LookGump({ onDone }: { onDone: (choice: LookChoice) => void }) {
  const [name, setName] = useState(() => personName(Math.random));
  const [cls, setCls] = useState<ClassId>("ranger");
  const [skin, setSkin] = useState("#c9c3b6");
  const [hairStyle, setHairStyle] = useState<HairStyleId>("crop");
  const [hairColor, setHairColor] = useState("#3a322c");
  const [garb, setGarb] = useState("#a85a42");
  const [partIds, setPartIds] = useState<string[]>([]);
  const [sculpting, setSculpting] = useState(false);
  const [craftVersion, setCraftVersion] = useState(0);

  const preview = useMemo(
    () => resolveLook({ schema: LOOK_SCHEMA, skin, hairStyle, hairColor, garb }),
    [skin, hairStyle, hairColor, garb],
  );
  // craftVersion exists purely to re-render after the kiln fires; the part
  // registry is cache-backed, so plain calls are cheap.
  void craftVersion;
  const crafted = listParts();
  const wornParts = partsById(partIds);
  const trimmed = name.trim();

  const finish = () =>
    onDone({
      name: trimmed,
      cls,
      look: { schema: LOOK_SCHEMA, cls, skin, hairStyle, hairColor, garb, parts: partIds.length ? partIds : undefined },
    });

  const [tab, setTab] = useState<"calling" | "appearance">("calling");

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(32,24,16,0.68)_0%,rgba(10,8,6,0.92)_100%)] p-3 backdrop-blur-md sm:p-6"
      data-testid="look-gump"
    >
      <div className="relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-[#c9a36a]/65 bg-gradient-to-br from-[#231c16] via-[#1a1511] to-[#120e0b] shadow-[0_32px_100px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,228,176,0.22)] sm:flex-row">
        {/* Left: Illuminated Hero Pedestal Stage */}
        <div className="relative flex w-full shrink-0 flex-col border-b border-[#c9a36a]/25 bg-[radial-gradient(circle_at_50%_38%,#3a2c1e_0%,#19130e_72%,#110d0a_100%)] sm:w-[44%] sm:border-r sm:border-b-0">
          <div className="pointer-events-none absolute top-4 left-4 z-10 flex items-center gap-2 rounded-full border border-[#e8b96a]/35 bg-[#15100c]/75 px-3 py-1 backdrop-blur-sm">
            <span className="size-1.5 rounded-full bg-[#e8b96a]" />
            <span className="font-display text-[10px] tracking-[0.26em] text-[#e8b96a] uppercase">The Looking Glass</span>
          </div>

          <div className="relative h-[clamp(11rem,34dvh,16rem)] w-full flex-1 sm:h-auto sm:min-h-[28rem]">
            <LookPreview look={preview} parts={wornParts} cls={cls} />
          </div>

          {/* Floating Hero Nameplate */}
          <div className="relative z-10 border-t border-[#c9a36a]/20 bg-gradient-to-t from-[#120e0b]/95 via-[#17120e]/85 to-transparent px-5 py-4 text-center">
            <div className="font-display text-2xl font-semibold tracking-wide text-[#fbf2e1]">
              {trimmed || "Unnamed Traveler"}
            </div>
            <div className="mt-1.5 flex items-center justify-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-[#c9a36a]/45 bg-[#231c15] px-3 py-0.5 text-xs font-medium"
                style={{ color: CLASS_META[cls].color }}
              >
                <img src={ROLE_ICON[cls]} alt="" aria-hidden draggable={false} className="size-3.5 object-contain" />
                {CLASS_META[cls].label}
              </span>
              <span className="text-[11px] text-[#9e9484] italic">Drag to rotate</span>
            </div>
          </div>
        </div>

        {/* Right: Unified Character Ledger */}
        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain p-5 sm:p-6">
          {/* Name Input Bar */}
          <div>
            <label className="font-display text-[10px] tracking-[0.26em] text-[#c9a36a] uppercase">
              Character Name
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 24))}
                data-testid="look-name"
                className="w-full rounded-xl border border-[#c9a36a]/40 bg-[#120e0b]/90 px-4 py-2.5 font-display text-lg text-[#f7eedc] outline-none transition-colors focus:border-[#e8b96a]"
                placeholder="Speak your name"
              />
              <button
                type="button"
                data-testid="look-dice"
                title="Roll a traditional Vale name"
                onClick={() => setName(personName(Math.random))}
                className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#c9a36a]/50 bg-[#261e16] text-xl text-[#e8b96a] transition-colors hover:border-[#e8b96a] hover:bg-[#32271d]"
              >
                ⚄
              </button>
            </div>
          </div>

          {/* Section Switcher */}
          <div className="mt-4 flex gap-2 border-b border-[#c9a36a]/20 pb-3">
            <button
              type="button"
              onClick={() => setTab("calling")}
              className={`flex-1 rounded-xl border py-2 font-display text-xs font-medium tracking-[0.16em] uppercase transition-all ${
                tab === "calling"
                  ? "border-[#e8b96a] bg-[#e8b96a]/15 text-[#fbf0d9]"
                  : "border-[#3a322c] bg-[#18130f] text-[#9e9382] hover:border-[#c9a36a]/50"
              }`}
            >
              1. Calling
            </button>
            <button
              type="button"
              onClick={() => setTab("appearance")}
              className={`flex-1 rounded-xl border py-2 font-display text-xs font-medium tracking-[0.16em] uppercase transition-all ${
                tab === "appearance"
                  ? "border-[#e8b96a] bg-[#e8b96a]/15 text-[#fbf0d9]"
                  : "border-[#3a322c] bg-[#18130f] text-[#9e9382] hover:border-[#c9a36a]/50"
              }`}
            >
              2. Appearance
            </button>
          </div>

          <div className="mt-4 flex-1">
            {tab === "calling" ? (
              <div className="grid grid-cols-1 gap-2">
                {CLASSES.map((c) => {
                  const selected = cls === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      data-testid={`look-class-${c}`}
                      onClick={() => {
                        setCls(c);
                        setGarb(CLASS_META[c].color);
                      }}
                      className={`flex items-center gap-3.5 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                        selected
                          ? "border-[#e8b96a] bg-[#2a2117] shadow-[0_0_20px_rgba(232,185,106,0.2)]"
                          : "border-[#382f28] bg-[#17120e]/85 hover:border-[#c9a36a]/50 hover:bg-[#221b15]"
                      }`}
                    >
                      <span
                        className="grid size-10 shrink-0 place-items-center rounded-lg border border-[#c9a36a]/40 bg-[#120e0b]"
                        style={{ boxShadow: selected ? `0 0 12px ${CLASS_META[c].color}55` : undefined }}
                      >
                        <img src={ROLE_ICON[c]} alt="" aria-hidden draggable={false} className="size-6 object-contain" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="font-display text-sm font-semibold text-[#f7eedc]">{CLASS_META[c].label}</span>
                          <span className="size-2 rounded-full" style={{ background: CLASS_META[c].color }} />
                        </span>
                        <span className="mt-0.5 block text-xs text-[#b8ad9b] italic">{ROLE_HINT[c]}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                <SwatchRow title="Skin" swatches={SKIN_TONES} value={skin} onPick={setSkin} testid="look-skin" />
                <div className="rounded-lg border border-[#c9a36a]/20 bg-[#1a1511]/80 p-3">
                  <div className="mb-2 font-display text-[11px] tracking-[0.22em] text-[#c9a36a] uppercase">Hair Style</div>
                  <div className="flex flex-wrap gap-1.5">
                    {HAIR_STYLES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        title={s.hint}
                        data-testid={`look-hairstyle-${s.id}`}
                        onClick={() => setHairStyle(s.id)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                          hairStyle === s.id
                            ? "border-[#e8b96a] bg-[#e8b96a]/15 text-[#f7e7c4]"
                            : "border-[#3a322c] bg-[#14100d] text-[#a79c8b] hover:border-[#c9a36a]/50"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
                <SwatchRow title="Hair Color" swatches={HAIR_COLORS} value={hairColor} onPick={setHairColor} testid="look-haircolor" />
                <SwatchRow title="Garb Tint" swatches={GARB_TINTS} value={garb} onPick={setGarb} testid="look-garb" />
                <div className="rounded-lg border border-[#c9a36a]/20 bg-[#1a1511]/80 p-3">
                  <div className="mb-2 font-display text-[11px] tracking-[0.22em] text-[#c9a36a] uppercase">Crafted Parts</div>
                  <div className="flex flex-wrap gap-1.5">
                    {crafted.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        data-testid={`look-part-${p.id}`}
                        title={`${p.name} — ${p.slot}`}
                        onClick={() => setPartIds(partIds.includes(p.id) ? partIds.filter((id) => id !== p.id) : [...partIds, p.id])}
                        className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                          partIds.includes(p.id)
                            ? "border-[#e8b96a] bg-[#e8b96a]/15 text-[#f7e7c4]"
                            : "border-[#3a322c] bg-[#14100d] text-[#a79c8b] hover:border-[#c9a36a]/50"
                        }`}
                      >
                        ✦ {p.name}
                      </button>
                    ))}
                    <button
                      type="button"
                      data-testid="look-sculpt"
                      onClick={() => setSculpting(true)}
                      className="rounded-md border border-dashed border-[#c9a36a]/70 bg-[#251e17] px-2.5 py-1 text-xs font-medium text-[#e8b96a] transition-colors hover:bg-[#31271e]"
                    >
                      ⚒ Sculpt new
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Primary Launch Footer */}
          <div className="mt-5 flex items-center justify-end gap-3 border-t border-[#c9a36a]/25 pt-4">
            <button
              type="button"
              data-testid="look-done"
              disabled={!trimmed}
              onClick={finish}
              className="h-12 w-full rounded-xl border-2 border-[#e8b96a] bg-gradient-to-b from-[#e0b86e] to-[#a77832] px-6 font-display text-sm font-semibold tracking-[0.14em] text-[#1a130c] uppercase shadow-[0_6px_24px_rgba(232,185,106,0.32),inset_0_1px_0_rgba(255,244,214,0.6)] transition-all hover:brightness-105 active:scale-[0.99] disabled:opacity-40"
            >
              Step into the Vale →
            </button>
          </div>
        </div>
      </div>
      {sculpting && (
        <PartSculptor
          onDone={(part) => {
            savePart({ ...part, author: trimmed || "an unknown hand", rarity: partRarity(part) });
            setPartIds((ids) => [...ids, part.id]);
            setCraftVersion((v) => v + 1);
            setSculpting(false);
          }}
          onCancel={() => setSculpting(false)}
        />
      )}
    </div>
  );
}
