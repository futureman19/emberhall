import { useState } from "react";
import { PLACES } from "@/game/atlas";
import { FAUNA_META } from "@/game/catalog";
import { useGame } from "@/game/store";
import { CommissionProgress } from "./commission-gump";
import { getDiscoveredRegions } from "@/game/discovery";

const categories = ["All", "Quests", "World", "Combat", "Craft", "Codex"] as const;
const badges = {
  Quests: "bg-[#855033]",
  World: "bg-[#465134]",
  Combat: "bg-[#843f34]",
  Craft: "bg-[#405158]",
};
// LogLine carries only time and prose; keep unrecognised messages visible in World.
function category(text: string): keyof typeof badges {
  if (/\b(quest|commission|takes the (fish|hide))\b/i.test(text)) return "Quests";
  if (
    /^(\d+ |made |refined |the work splits|a fire crackles)|\b(crafted|smelt|forge|carpentry|tailoring|blacksmithing|alchemy|boards?)\b/i.test(
      text,
    )
  )
    return "Craft";
  if (
    /\b(hits?|strikes?|slain|slew|slay|wound|damage|venom|kill(?:ed)?|falls|defeat|death|corpse|ghost|blood|attacks?|miss(?:es)?|died|resurrected|fangs|hp)\b/i.test(
      text,
    )
  )
    return "Combat";
  return "World";
}
function stamp(hour: number) {
  const minutes = Math.floor(hour * 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `Day ${Math.floor(hour / 24) + 1} · ${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
}
export function JournalPanel() {
  const { log, quests, rep } = useGame((s) => s.snap);
  const [filter, setFilter] = useState<(typeof categories)[number]>("All");
  const entries = log
    .map((line) => ({ ...line, kind: category(line.text) }))
    .filter((line) => filter === "All" || filter === line.kind);
  const showWork = filter === "All" || filter === "Quests";
  const discovered = filter === "Codex" ? new Set(getDiscoveredRegions()) : null;
  const faunaEntries = filter === "Codex" ? Object.entries(FAUNA_META).slice(0, 18) : [];
  return (
    <div className="space-y-3 text-[#f7e8cb]">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl text-[#f3cc88]">Vale Chronicle</h2>
        <span role="status" className="text-xs text-muted">
          {filter === "Codex"
            ? `${discovered?.size ?? 0}/${PLACES.length} landmarks`
            : `${entries.length} ${entries.length === 1 ? "entry" : "entries"}`}
        </span>
      </div>
      <div role="group" aria-label="Filter chronicle" className="flex flex-wrap gap-1">
        {categories.map((cat) => (
          <button
            type="button"
            key={cat}
            title={cat === "Quests" ? "Quests and commissions" : cat === "Codex" ? "Discovered landmarks and bestiary" : cat}
            aria-pressed={filter === cat}
            onClick={() => setFilter(cat)}
            className="min-h-10 grow rounded-full border border-[#795939] bg-[#26211c] px-2 text-xs hover:border-[#c9a36a] aria-pressed:border-[#e6b97a] aria-pressed:bg-[#8b4634]"
          >
            {cat}
          </button>
        ))}
      </div>
      {filter === "Codex" ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-[#795939]/70 bg-[#231d18] p-3">
            <h3 className="font-display text-xs tracking-wider text-[#e8b96a] uppercase">
              Vale Landmarks ({discovered?.size ?? 0} / {PLACES.length})
            </h3>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {PLACES.map((p) => {
                const found = discovered?.has(p.name);
                return (
                  <li
                    key={p.id}
                    className={
                      found
                        ? "rounded-full border border-[#c9a36a]/70 bg-[#342a1f] px-2.5 py-0.5 text-xs text-[#f5e6c8]"
                        : "rounded-full border border-[#4a3c2f] bg-[#1a1511] px-2.5 py-0.5 text-xs text-[#8a8072]"
                    }
                  >
                    {found ? "✦ " : "· "}
                    {p.name}
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="rounded-lg border border-[#795939]/70 bg-[#231d18] p-3">
            <h3 className="font-display text-xs tracking-wider text-[#e8b96a] uppercase">
              Vale Bestiary ({Object.keys(FAUNA_META).length} species)
            </h3>
            <ul className="mt-2 grid grid-cols-1 gap-1.5">
              {faunaEntries.map(([id, meta]) => (
                <li
                  key={id}
                  className="flex items-center justify-between rounded-md border border-[#564332]/70 bg-[#1a1511] px-2.5 py-1.5 text-xs"
                >
                  <span className="font-medium text-[#f2e4c9]">{meta.label}</span>
                  <span
                    className={
                      meta.dmg > 0
                        ? "rounded-full bg-[#6d2d23] px-2 py-0.5 text-[10px] font-medium text-[#f8d0c8]"
                        : "rounded-full bg-[#314526] px-2 py-0.5 text-[10px] font-medium text-[#cde6ba]"
                    }
                  >
                    {meta.dmg > 0 ? `Hostile · ${meta.dmg} DMG` : "Peaceful"} · {meta.hp} HP
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <>
          {showWork && (
            <>
              <CommissionProgress />
              {quests.map((q) => (
                <p
                  key={q.id}
                  className="rounded-md border-l-2 border-[#c9a36a] bg-[#342a20] p-2 text-sm"
                >
                  <span className="block text-xs text-[#eec57e]">
                    {rep[q.id] ? "Completed" : "Quest"}
                  </span>
                  {q.title}
                </p>
              ))}
            </>
          )}
          {!entries.length ? (
            <p className="text-sm text-muted">
              {filter === "All" ? "Your first steps will appear here." : `No recent entries under ${filter}.`}
            </p>
          ) : (
            <ol className="ml-1 border-l border-[#886643] pl-3">
              {entries.map(({ kind, t, text }, index) => (
                <li
                  key={index}
                  className="relative mb-2 rounded-md bg-[#26211c] p-3 text-sm leading-5 shadow-inner before:absolute before:top-4 before:-left-4 before:size-1.5 before:rotate-45 before:bg-[#c9a36a]"
                >
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className={`rounded px-2 py-0.5 ${badges[kind]}`}>{kind}</span>
                    <span className="tabular-nums text-[#e2bf8b]">{stamp(t)}</span>
                  </div>
                  {text}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
