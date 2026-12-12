import { useGame } from "@/game/store";
import { HUD_ACTION_ICON } from "./rpg-icon-map";

const chapters = [
  [
    "Getting Started",
    "backpack",
    [
      ["Pack", "Equip your hatchet, pick, hoe or sword before you set out."],
      [
        "Work",
        "Talk to a provisioner, healer or alchemist. Check the Journal for goods and deadlines.",
      ],
      ["Roster", "Choose Visit to approach a keeper, or recruit a visitor to your guild."],
    ],
  ],
  [
    "Controls & Movement",
    "worldmap",
    [
      ["Click / tap", "Choose open ground to walk. Select a tree, stone or beast to act."],
      ["Right-click", "Open context actions on a target: Fish, Tame, Care and Plant."],
      ["Touch hold", "On phones, touch-and-hold opens the same menu a right-click does."],
      ["V", "Toggle first-person view."],
      ["Esc", "Close the drawer or cancel placement."],
      ["Moongates", "Step inside one of eight stone rings to travel the Vale."],
    ],
  ],
  [
    "Gathering & Crafting",
    "craft",
    [
      ["Timber", "Chop a tree and saw logs into boards at the yard."],
      ["Metal", "Mine ore with a pick. Smelt it at a forge to make ingots for tools."],
      ["Forestry", "Plant acorns on grass or dirt. Oak grows everywhere."],
      ["North", "Pine · Wolfhollow. Birch · Ridgewatch."],
      ["Groves", "Willow · Hearthfen. Ash · Cairn of Ash. Redwood · Southmere."],
      [
        "Greybarrow",
        "Find yew and ghostwood here. Ghostwood requires a ghost with 80 Lumberjacking.",
      ],
    ],
  ],
  [
    "Combat & Magic",
    "spellbook",
    [
      ["Hunt", "Equip your sword and choose a beast. Dress the kill with a knife."],
      [
        "Spellbook",
        "Check your reagents before casting. Mark binds a rune to the ground; Recall takes you back.",
      ],
      ["Ghost", "Seek Ione at the hall for resurrection."],
    ],
  ],
  [
    "Housing & The Hold",
    "hold",
    [
      ["Hold", "Raise a dorm or a kitchen and lay out farm plots."],
      ["Stations", "Build a forge, loom or alchemy bench for specialist work."],
      ["Bank", "Leave gold and goods with Old Pell or Odo to keep them safe through death."],
    ],
  ],
] as const;

export function HelpPanel() {
  const objectives = useGame((s) => s.snap.objectives);
  const done = objectives.filter((o) => o.done).length;
  return (
    <div className="space-y-2 text-[#f6e7cd]">
      <h2 className="font-display text-xl text-[#f3cc88]">Adventurer’s Handbook</h2>
      <details className="rounded-lg border border-[#7c8050] bg-[#343829] px-3 text-sm">
        <summary className="cursor-pointer py-3 font-medium">
          Objectives{" "}
          <span className="float-right tabular-nums text-[#e0eaaa]">
            {done}/{objectives.length}
          </span>
        </summary>
        <ul className="space-y-2 pb-3">
          {objectives.map((o) => (
            <li key={o.id} className="flex gap-2">
              <span aria-label={o.done ? "Done" : "Open"}>{o.done ? "✓" : "○"}</span>
              <span className={o.done ? "line-through opacity-75" : ""}>{o.text}</span>
            </li>
          ))}
        </ul>
      </details>
      {chapters.map(([title, icon, rows], index) => (
        <details
          key={title}
          open={index === 0}
          className="group rounded-lg border border-[#715338] bg-[#26211c] open:border-[#c9a36a]"
        >
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg bg-linear-to-r from-[#483526] to-[#2d241e] p-2 font-display text-[15px] text-[#ffdda0]">
            <img src={HUD_ACTION_ICON[icon]} className="size-9" alt="" />
            {title}
            <span aria-hidden className="ml-auto px-1 text-xl group-open:rotate-45">
              +
            </span>
          </summary>
          <dl className="divide-y divide-[#c9a36a]/20 px-3">
            {rows.map(([label, tip]) => (
              <div
                key={label}
                className="grid grid-cols-[5rem_1fr] gap-2 py-2 text-[13px] leading-5"
              >
                <dt className="font-medium text-[#e9bc78]">
                  {icon === "worldmap" && label !== "Moongates" ? (
                    <kbd className="inline-block rounded border border-b-2 border-[#a38c6e] bg-[#403c38] px-1.5 font-sans text-xs leading-5 text-[#fff0d4]">
                      {label}
                    </kbd>
                  ) : (
                    label
                  )}
                </dt>
                <dd>{tip}</dd>
              </div>
            ))}
          </dl>
        </details>
      ))}
      <p className="pt-1 text-xs text-muted">
        Music by RandomMind · Toggle sound or lute on the HUD.
      </p>
    </div>
  );
}
