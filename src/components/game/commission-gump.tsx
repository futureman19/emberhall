import { Button } from "@/components/ui/button";
import { ItemIcon } from "@/components/game/item-icon";
import { COMMISSIONS, COMMISSION_HOURS } from "@/game/commissions";
import { ITEM_META } from "@/game/catalog";
import { useGame } from "@/game/store";

function remaining(expiresAt: number | null, hour: number) {
  return `${Math.max(0, Math.ceil(((expiresAt ?? hour) - hour) * 10 - 1e-9) / 10)}h left`;
}

export function CommissionDialog({ npcId, close }: { npcId: string; close: boolean }) {
  const state = useGame((s) => s.snap.player?.commission);
  const pack = useGame((s) => s.snap.player?.pack);
  const hour = useGame((s) => s.snap.hour);
  const ghost = useGame((s) => s.snap.player?.ghost);
  const act = useGame((s) => s.commission);
  const t = COMMISSIONS.find((t) => t.id === state?.templateId);
  if (!state || !t) return <p className="mt-3 text-xs text-muted">Talk to ask about work.</p>;
  if (state.npcId !== npcId) return state.status === "active" ? <p className="mt-3 text-xs text-muted">Finish or cancel your commission with its keeper first.</p> : <p className="mt-3 text-xs text-muted">Talk to ask about work.</p>;
  const active = state.status === "active";
  const held = pack?.[t.item] ?? 0;
  return (
    <section className="mt-3 rounded-[var(--radius-sm)] border border-border bg-surface-2 p-3" aria-label="Work order">
      <p className="font-display text-sm text-gold">{t.label}</p>
      <p className="mt-1 text-xs text-fg">{t.quantity} {ITEM_META[t.item].label} · {t.reward} gold</p>
      <p className="mt-1 text-xs text-muted">{active ? `${held}/${t.quantity} in pack · ${remaining(state.expiresAt, hour)}` : state.status === "completed" ? "Delivered and paid. Talk again for another order." : `Supply from your pack within ${COMMISSION_HOURS} in-game hours.`}</p>
      {state.status === "offered" && <Button className="mt-2 min-h-11 w-full" disabled={!close || ghost} onClick={() => act(npcId, "accept")}>Accept commission</Button>}
      {active && <div className="mt-2 flex gap-2">
        <Button className="min-h-11 flex-1" disabled={!close || ghost || held < t.quantity || hour >= (state.expiresAt ?? 0)} onClick={() => act(npcId, "deliver")}>Deliver goods</Button>
        <Button className="min-h-11" variant="secondary" disabled={!close || ghost} onClick={() => act(npcId, "cancel")}>Cancel order</Button>
      </div>}
      {!close && state.status !== "completed" && <p className="mt-1 text-xs text-muted">Walk closer to the keeper.</p>}
    </section>
  );
}

export function CommissionTracker() {
  const obscured = useGame((s) =>
    Boolean(s.selectedId || s.panel !== "none" || s.openCraft || s.openBook || s.ctx),
  );
  return obscured ? null : <CommissionProgress floating />;
}

export function CommissionProgress({ floating = false }: { floating?: boolean }) {
  const snap = useGame((s) => s.snap);
  const state = snap.player?.commission;
  const t = COMMISSIONS.find((order) => order.id === state?.templateId);
  if (state?.status !== "active" || !t) return null;
  const keeper = snap.people.find((p) => p.id === state.npcId);
  const held = Math.min(snap.player?.pack[t.item] ?? 0, t.quantity);
  const ready = held === t.quantity;
  return (
    <aside
      aria-label="Active commission"
      data-testid={floating ? "commission-tracker" : undefined}
      className={`rounded-lg border border-[#c9a36a] bg-linear-to-br from-[#443222] via-[#26211c] to-[#1e1915] p-2.5 text-xs text-[#f7e8cb] shadow-[inset_0_0_0_2px_#211913,0_4px_12px_#20150d77] ${floating ? "pointer-events-none absolute bottom-28 left-3 w-[min(14rem,100%-1.5rem)] md:top-24 md:bottom-auto" : ""}`}
    >
      <div className="flex items-center justify-between gap-1 text-[#ffd690]">
        <span className="font-display">{floating ? "Journal" : t.label}</span>
        <span className="flex shrink-0 items-center gap-1 font-semibold">
          <img alt="" src="/art/rpg-icons/items/gold_pouch.png" className="size-5" />
          {t.reward} gold
        </span>
      </div>
      <div className="my-1.5 flex items-center gap-2">
        <div className="grid size-10 shrink-0 place-items-center rounded-md border border-[#906941] bg-[#1e1915] text-[#f3ce8d]">
          {t.item === "board" || t.item === "bandage" ? (
            <img
              alt=""
              className="size-9"
              src={
                t.item === "board"
                  ? "/art/rpg-icons/items/oak_logs.png"
                  : "/art/rpg-icons/skills/skill_healing.png"
              }
            />
          ) : (
            <ItemIcon id={t.item} className="size-9" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex justify-between gap-1 font-medium">
            <span>{ITEM_META[t.item].label}</span>
            <span className="tabular-nums">
              {held}/{t.quantity}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={ITEM_META[t.item].label}
            aria-valuenow={held}
            aria-valuemin={0}
            aria-valuemax={t.quantity}
            className="mt-1.5 h-2 overflow-hidden rounded-full border border-[#816341] bg-[#191511]"
          >
            <div
              className={`h-full ${ready ? "bg-[#afc678]" : "bg-[#ecab4a]"}`}
              style={{ width: `${(held / t.quantity) * 100}%` }}
            />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap justify-between gap-1">
        <span className={ready ? "text-[#cde397]" : "text-[#e7d2b2]"}>
          {ready ? "Deliver to " : "For "}
          {keeper?.name ?? "Keeper"}
        </span>
        <span className="tabular-nums text-[#ffce8a]">{remaining(state.expiresAt, snap.hour)}</span>
      </div>
    </aside>
  );
}
