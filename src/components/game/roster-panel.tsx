import { useState } from "react";
import { useGame } from "@/game/store";
import { BRANN_NAME, BRANN_WANT, RYN_NAME, RYN_WANT } from "@/game/world";
import { regionAt } from "@/game/atlas";
import { CLASS_META } from "@/game/catalog";
import { HUD_ACTION_ICON, PAINTED_SKILL_ICON } from "./rpg-icon-map";

const icons = {
  banker: "/art/rpg-icons/items/gilded_chest.png",
  provisioner: HUD_ACTION_ICON.backpack,
  healer: PAINTED_SKILL_ICON.healing,
  alchemist: PAINTED_SKILL_ICON.alchemy,
  warrior: PAINTED_SKILL_ICON.swordsmanship,
  mage: PAINTED_SKILL_ICON.magery,
  rogue: PAINTED_SKILL_ICON.fencing,
  ranger: PAINTED_SKILL_ICON.archery,
  merchant: "/art/rpg-icons/items/gold_pouch.png",
};
const groups = ["All", "Guild", "Keepers", "Visitors"] as const;
export function RosterPanel() {
  const { people, player, quests, rep } = useGame((s) => s.snap);
  const recruit = useGame((s) => s.recruit);
  const select = useGame((s) => s.select);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof groups)[number]>("All");
  const self = people.find((p) => p.isPlayer);
  const order = player?.commission;
  const folk = people
    .map((p) => {
      const group = p.role ? "Keepers" : p.member || p.isPlayer ? "Guild" : "Visitors";
      const place = regionAt(Math.round(p.x), Math.round(p.z)).name;
      const role = p.role ?? CLASS_META[p.cls].label;
      const quest = p.name === BRANN_NAME ? BRANN_WANT : p.name === RYN_NAME ? RYN_WANT : null;
      const marker =
        order?.npcId === p.id && order.status !== "completed"
          ? order.status === "active"
            ? "Commission"
            : "Work offered"
          : quest && rep[quest]
            ? "Helped"
            : quest && quests.some((q) => q.id === quest)
              ? "Quest"
              : null;
      return { p, group, place, role, marker };
    })
    .filter(
      ({ p, group, place, role }) =>
        (filter === "All" || group === filter) &&
        `${p.name} ${role} ${place}`.toLowerCase().includes(query.trim().toLowerCase()),
    );
  return (
    <div className="space-y-2.5 text-[#f7e8cb]">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl text-[#f3cc88]">Vale Folk</h2>
        <span role="status" className="text-xs text-muted">
          {folk.length} of {people.length}
        </span>
      </div>
      <input
        type="search"
        aria-label="Search Vale Folk"
        placeholder="Name, role or place"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="min-h-11 w-full rounded-md border border-[#856441] bg-[#1e1915] px-3 text-base shadow-inner placeholder:text-[#bba689]"
      />
      <div className="flex flex-wrap gap-1" role="group" aria-label="Filter folk">
        {groups.map((group) => (
          <button
            type="button"
            key={group}
            aria-pressed={filter === group}
            onClick={() => setFilter(group)}
            className="min-h-10 grow rounded-full border border-[#795939] bg-[#26211c] px-2 text-xs hover:border-[#c9a36a] aria-pressed:border-[#e6b97a] aria-pressed:bg-[#8b4634]"
          >
            {group}
          </button>
        ))}
      </div>
      {!folk.length && (
        <p className="text-sm">
          No matching folk.{" "}
          <button
            type="button"
            className="min-h-11 text-gold underline"
            onClick={() => {
              setQuery("");
              setFilter("All");
            }}
          >
            Clear filters
          </button>
        </p>
      )}
      <ul className="space-y-2">
        {folk.map(({ p, group, place, role, marker }) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => (group === "Visitors" ? recruit(p.id) : select(p.id))}
              className="flex w-full items-center gap-2 rounded-lg border border-[#725437] bg-linear-to-r from-[#3b2d21] to-[#221e19] p-2 text-left hover:border-[#c9a36a]"
            >
              <img
                alt=""
                className="size-11 shrink-0 rounded-full border border-[#9e784b] bg-[#1e1915] p-0.5"
                src={icons[p.role ?? p.cls]}
              />
              <span className="min-w-0 grow space-y-1 text-xs">
                <span className="flex flex-wrap items-center justify-between gap-1">
                  <strong className="text-sm font-medium">{p.name}</strong>
                  <span className="rounded bg-[#444345] px-1.5 py-0.5 capitalize">{role}</span>
                </span>
                <span className="block text-[#dac3a5]">
                  {place}
                  {self && !p.isPlayer
                    ? ` · ${Math.round(Math.hypot(p.x - self.x, p.z - self.z))} tiles`
                    : ""}
                </span>
                <span className="flex flex-wrap items-center gap-1">
                  <span className="text-[#c7d89e]">
                    {p.ghost
                      ? "Ghost"
                      : p.isPlayer
                        ? "You"
                        : p.role
                          ? "Keeper"
                          : p.member
                            ? "Guild"
                            : "Visitor"}
                  </span>
                  {marker && <span className="text-[#ffd184]">◆ {marker}</span>}
                  <span className="ml-auto text-[#ffce88]">
                    {p.role ? "Visit" : group === "Visitors" ? "Recruit" : "Select"} ›
                  </span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
