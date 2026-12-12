import { useGame } from "@/game/store";
import { HUD_ACTION_ICON } from "@/components/game/rpg-icon-map";
import { cn } from "@/lib/utils";

export type HubTabId = "you" | "craft" | "book" | "build";

const TABS: { id: HubTabId; label: string; shortLabel: string; icon: string }[] = [
  { id: "you", label: "Gear & Pack", shortLabel: "Pack", icon: HUD_ACTION_ICON.backpack },
  { id: "craft", label: "Crafting", shortLabel: "Craft", icon: HUD_ACTION_ICON.craft },
  { id: "book", label: "Spellbook", shortLabel: "Spells", icon: HUD_ACTION_ICON.spellbook },
  { id: "build", label: "Hold", shortLabel: "Hold", icon: HUD_ACTION_ICON.hold },
];

function nextTabIndex(current: number, key: string) {
  if (key === "ArrowRight") return (current + 1) % TABS.length;
  if (key === "ArrowLeft") return (current - 1 + TABS.length) % TABS.length;
  if (key === "Home") return 0;
  if (key === "End") return TABS.length - 1;
  return null;
}

/**
 * Shared Guild Maker hub navigation. Painted medallions, a hammered-brass
 * active rail and a four-up layout keep the same destinations usable in a
 * narrow phone drawer without wrapping into a second row.
 */
export function HubTabBar({ active }: { active: HubTabId }) {
  const setPanel = useGame((s) => s.setPanel);
  const openCraft = useGame((s) => s.openCraftGump);
  const closeCraft = useGame((s) => s.closeCraft);
  const openBook = useGame((s) => s.openBookGump);
  const closeBook = useGame((s) => s.closeBook);

  function go(id: HubTabId) {
    if (id === active) return;
    if (id === "you") {
      closeCraft();
      closeBook();
      setPanel("you");
    } else if (id === "build") {
      closeCraft();
      closeBook();
      setPanel("build");
    } else if (id === "craft") {
      closeBook();
      setPanel("none");
      openCraft();
    } else if (id === "book") {
      closeCraft();
      setPanel("none");
      openBook();
    }
  }

  return (
    <div
      role="tablist"
      aria-label="Character hub tabs"
      className="mb-3 grid shrink-0 grid-cols-4 gap-1 rounded-[var(--radius-md)] border border-[#8b683d]/70 bg-[linear-gradient(180deg,#2b231b_0%,#1e1915_100%)] p-1.5 shadow-[inset_0_1px_0_rgba(255,220,158,0.16),inset_0_-1px_0_rgba(0,0,0,0.35),0_4px_12px_rgba(0,0,0,0.28)]"
    >
      {TABS.map((tab, index) => {
        const isCurrent = tab.id === active;
        return (
          <button
            key={tab.id}
            id={`hub-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-label={tab.label}
            aria-selected={isCurrent}
            tabIndex={isCurrent ? 0 : -1}
            onClick={() => go(tab.id)}
            onKeyDown={(event) => {
              const next = nextTabIndex(index, event.key);
              if (next === null) return;
              event.preventDefault();
              event.stopPropagation();
              const target = TABS[next].id;
              go(target);
              // Each destination mounts its own bar after the drawer changes.
              requestAnimationFrame(() => document.getElementById(`hub-tab-${target}`)?.focus());
            }}
            className={cn(
              "group relative flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] border px-1 py-1.5 text-[10px] leading-none font-medium tracking-wide transition-[border-color,background-color,color,box-shadow,transform] duration-150",
              "focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0c77d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1e1915]",
              "active:translate-y-px",
              isCurrent
                ? "border-[#c9a36a]/85 bg-[linear-gradient(180deg,#4a3822_0%,#302519_100%)] text-[#f1d39a] shadow-[inset_0_1px_0_rgba(255,231,184,0.28),0_0_14px_rgba(201,163,106,0.24)]"
                : "border-transparent text-[#b8aa94] hover:border-[#7d5d37]/65 hover:bg-[#2a2119] hover:text-[#ead9bd]",
              "after:absolute after:inset-x-2 after:bottom-1 after:h-0.5 after:rounded-full after:transition-opacity",
              isCurrent
                ? "after:bg-[#e6bd77] after:opacity-100 after:shadow-[0_0_7px_rgba(230,189,119,0.85)]"
                : "after:bg-[#c9a36a] after:opacity-0 group-hover:after:opacity-35",
            )}
          >
            <span
              className={cn(
                "grid size-7 shrink-0 place-items-center rounded-[var(--radius-xs)] border transition-colors",
                isCurrent
                  ? "border-[#d8b374]/55 bg-[#1e1915]/70 shadow-[inset_0_1px_3px_rgba(0,0,0,0.45)]"
                  : "border-[#725736]/45 bg-[#17130f]/55 group-hover:border-[#a47d49]/60",
              )}
            >
              <img
                src={tab.icon}
                alt=""
                aria-hidden
                draggable={false}
                className={cn(
                  "size-5 object-contain drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)] transition-[opacity,filter]",
                  isCurrent ? "opacity-100 saturate-110" : "opacity-75 group-hover:opacity-100",
                )}
              />
            </span>
            <span className="w-full truncate text-center">{tab.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}