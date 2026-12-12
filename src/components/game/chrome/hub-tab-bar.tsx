import { useGame } from "@/game/store";
import { HUD_ACTION_ICON } from "@/components/game/rpg-icon-map";
import { cn } from "@/lib/utils";

export type HubTabId = "you" | "craft" | "book" | "build";

const TABS: { id: HubTabId; label: string; icon: string }[] = [
  { id: "you", label: "Gear & Pack", icon: HUD_ACTION_ICON.backpack },
  { id: "craft", label: "Crafting", icon: HUD_ACTION_ICON.craft },
  { id: "book", label: "Spellbook", icon: HUD_ACTION_ICON.spellbook },
  { id: "build", label: "Hold", icon: HUD_ACTION_ICON.hold },
];

/**
 * Shared Zeverland-style Unified Hub Tab Bar used across Paperdoll/Pack,
 * Crafting, Spellbook, and Hold so players can switch between every survival
 * and RPG surface in one click.
 */
export function HubTabBar({ active }: { active: HubTabId }) {
  const setPanel = useGame((s) => s.setPanel);
  const openCraft = useGame((s) => s.openCraftGump);
  const closeCraft = useGame((s) => s.closeCraftGump);
  const openBook = useGame((s) => s.openBookGump);
  const closeBook = useGame((s) => s.closeBookGump);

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
      className="mb-2.5 flex flex-wrap gap-1 rounded-[var(--radius-sm)] border border-amber-900/55 bg-[#181410] p-1 shadow-[inset_0_1px_0_rgba(255,215,150,0.08)]"
    >
      {TABS.map((t) => {
        const isCurrent = t.id === active;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={isCurrent}
            onClick={() => go(t.id)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1 rounded-[var(--radius-xs)] px-2 py-1.5 text-xs transition-colors",
              isCurrent
                ? "border border-gold/70 bg-[#2d2318] font-medium text-gold"
                : "text-muted hover:bg-[#241c15] hover:text-fg",
            )}
          >
            <img src={t.icon} alt="" aria-hidden draggable={false} className="size-4 shrink-0 object-contain" />
            <span className="truncate">{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}
