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

const STEPS = ["A name", "A calling", "A reflection"] as const;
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
  const [step, setStep] = useState(0);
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
  const last = step === STEPS.length - 1;

  const finish = () =>
    onDone({
      name: trimmed,
      cls,
      look: { schema: LOOK_SCHEMA, cls, skin, hairStyle, hairColor, garb, parts: partIds.length ? partIds : undefined },
    });

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(36,28,20,0.72)_0%,rgba(12,9,7,0.92)_100%)] p-4 backdrop-blur-sm"
      data-testid="look-gump"
    >
      <div className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl flex-col gap-6 overflow-y-auto overscroll-contain rounded-2xl border-2 border-[#c9a36a]/70 bg-gradient-to-b from-[#26201a] via-[#1d1814] to-[#15110e] p-6 shadow-[0_28px_90px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,228,176,0.18)] sm:flex-row md:p-7">
        {/* the mirror — always watching, and it answers to fingers */}
        <div className="order-first flex w-full shrink-0 flex-col sm:order-none sm:h-auto sm:w-64">
          <div className="relative h-[clamp(7rem,32dvh,13rem)] min-h-0 shrink-0 overflow-hidden rounded-xl border-2 border-[#c9a36a]/60 bg-[radial-gradient(circle_at_50%_35%,#352a1f_0%,#18130f_78%)] shadow-[inset_0_0_30px_rgba(0,0,0,0.65)] sm:h-[clamp(14rem,56dvh,22rem)]">
            <LookPreview look={preview} parts={wornParts} />
          </div>
          <div className="mt-3 shrink-0 rounded-xl border border-[#c9a36a]/30 bg-[#191410]/85 px-3 py-2.5 text-center">
            <div className="font-display text-lg font-medium text-[#f5ebd6]">{trimmed || "…"}</div>
            <div className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-[#c9a36a]/35 bg-[#261f18] px-2.5 py-0.5 text-xs font-medium" style={{ color: CLASS_META[cls].color }}>
              <img src={ROLE_ICON[cls]} alt="" aria-hidden draggable={false} className="size-3.5 object-contain" />
              {CLASS_META[cls].label}
            </div>
            <div className="mt-1.5 text-[10px] tracking-wide text-[#9e9484] italic">Drag the mirror to turn them.</div>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* header + clickable step pills */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c9a36a]/25 pb-3">
            <div>
              <div className="font-display text-[11px] tracking-[0.3em] text-[#e8b96a] uppercase">
                The Looking Glass
              </div>
              <h2 className="mt-0.5 font-display text-xl text-[#f5ebd6]">{STEPS[step]}</h2>
            </div>
            <div className="flex items-center gap-1.5">
              {STEPS.map((s, i) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStep(i)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    i === step
                      ? "border-[#e8b96a] bg-[#e8b96a]/15 text-[#f7e7c4]"
                      : i < step
                        ? "border-[#c9a36a]/45 bg-[#261f18] text-[#d4c6ae]"
                        : "border-[#3a322c] bg-[#191511] text-[#8a8072]"
                  }`}
                >
                  {i + 1}. {s}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 min-h-60 flex-1">
            {step === 0 && (
              <div className="rounded-xl border border-[#c9a36a]/25 bg-[#1a1511]/85 p-5">
                <p className="font-serif text-base leading-relaxed text-[#dfd5c3]">
                  The glass does not ask where you came from. Only what the vale should call you.
                </p>
                <div className="mt-5 flex items-center gap-2.5">
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value.slice(0, 24))}
                    data-testid="look-name"
                    className="w-full rounded-lg border-2 border-[#c9a36a]/40 bg-[#120e0b] px-4 py-2.5 font-display text-lg text-[#f5ebd6] outline-none transition-colors focus:border-[#e8b96a]"
                    placeholder="Speak your name"
                  />
                  <button
                    type="button"
                    data-testid="look-dice"
                    title="Let the vale name you"
                    onClick={() => setName(personName(Math.random))}
                    className="grid size-12 shrink-0 place-items-center rounded-lg border border-[#c9a36a]/55 bg-[#2a2118] text-xl text-[#e8b96a] transition-colors hover:border-[#e8b96a] hover:bg-[#35291e]"
                  >
                    ⚄
                  </button>
                </div>
                <p className="mt-3 text-xs text-[#9c9282]">
                  Up to 24 letters. Roll the die for a traditional Vale name.
                </p>
              </div>
            )}

            {step === 1 && (
              <div className="flex flex-col gap-2.5">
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
                          ? "border-[#e8b96a] bg-[#2a2219] shadow-[0_0_16px_rgba(232,185,106,0.18)]"
                          : "border-[#3a322c] bg-[#1a1511]/80 hover:border-[#c9a36a]/50 hover:bg-[#231c16]"
                      }`}
                    >
                      <span
                        className="grid size-10 shrink-0 place-items-center rounded-lg border border-[#c9a36a]/40 bg-[#14100d]"
                        style={{ boxShadow: selected ? `0 0 12px ${CLASS_META[c].color}55` : undefined }}
                      >
                        <img src={ROLE_ICON[c]} alt="" aria-hidden draggable={false} className="size-6 object-contain" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="font-display text-sm font-medium text-[#f5ebd6]">{CLASS_META[c].label}</span>
                          <span className="size-2 rounded-full" style={{ background: CLASS_META[c].color }} />
                        </span>
                        <span className="mt-0.5 block text-xs text-[#b5aa98] italic">{ROLE_HINT[c]}</span>
                      </span>
                    </button>
                  );
                })}
                <p className="mt-1 text-xs text-[#9c9282] italic">
                  A calling is a beginning, not a cage — the glass will answer again whenever you return.
                </p>
              </div>
            )}

            {step === 2 && (
              <div className="flex flex-col gap-3">
                <SwatchRow title="Skin" swatches={SKIN_TONES} value={skin} onPick={setSkin} testid="look-skin" />
                <div className="rounded-lg border border-[#c9a36a]/20 bg-[#1a1511]/80 p-3">
                  <div className="mb-2 font-display text-[11px] tracking-[0.22em] text-[#c9a36a] uppercase">Hair</div>
                  <div className="flex flex-wrap gap-2">
                    {HAIR_STYLES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        title={s.hint}
                        data-testid={`look-hairstyle-${s.id}`}
                        onClick={() => setHairStyle(s.id)}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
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
                <SwatchRow title="Hair color" swatches={HAIR_COLORS} value={hairColor} onPick={setHairColor} testid="look-haircolor" />
                <SwatchRow title="Garb" swatches={GARB_TINTS} value={garb} onPick={setGarb} testid="look-garb" />
                <div className="rounded-lg border border-[#c9a36a]/20 bg-[#1a1511]/80 p-3">
                  <div className="mb-2 font-display text-[11px] tracking-[0.22em] text-[#c9a36a] uppercase">Crafted</div>
                  <div className="flex flex-wrap gap-2">
                    {crafted.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        data-testid={`look-part-${p.id}`}
                        title={`${p.name} — ${p.slot}`}
                        onClick={() => setPartIds(partIds.includes(p.id) ? partIds.filter((id) => id !== p.id) : [...partIds, p.id])}
                        className={`rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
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
                      className="rounded-md border border-dashed border-[#c9a36a]/70 bg-[#251e17] px-3 py-1.5 text-xs font-medium text-[#e8b96a] transition-colors hover:bg-[#31271e]"
                    >
                      ⚒ Sculpt new
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-[#c9a36a]/25 pt-4">
            <div className="flex gap-1.5">
              {STEPS.map((s, i) => (
                <span
                  key={s}
                  className="h-1.5 w-7 rounded-full transition-colors"
                  style={{ background: i <= step ? "#e8b96a" : "#3a322c" }}
                />
              ))}
            </div>
            <div className="flex gap-2.5">
              {step > 0 && (
                <button
                  type="button"
                  data-testid="look-back"
                  onClick={() => setStep(step - 1)}
                  className="rounded-lg border border-[#c9a36a]/40 bg-[#231c16] px-4 py-2 text-sm font-medium text-[#dfd5c3] transition-colors hover:border-[#e8b96a]"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                data-testid={last ? "look-done" : "look-next"}
                disabled={!trimmed}
                onClick={() => (last ? finish() : setStep(step + 1))}
                className="rounded-lg border-2 border-[#e8b96a] bg-gradient-to-b from-[#d8ad66] to-[#a97c38] px-5 py-2 font-display text-sm font-semibold tracking-wide text-[#1c150e] shadow-[0_4px_18px_rgba(232,185,106,0.28),inset_0_1px_0_rgba(255,244,214,0.55)] transition-transform hover:brightness-105 active:scale-[0.99] disabled:opacity-40"
              >
                {last ? "Step into the vale" : "Next"}
              </button>
            </div>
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
