import { Button } from "@/components/ui/button";
import { ItemTipContent } from "@/components/game/item-tip";
import { ItemIcon } from "@/components/game/item-icon";
import { Tip } from "@/components/ui/tip";
import { BUILDING_META, ITEM_META, SECONDS_PER_HOUR } from "@/game/catalog";
import { HOUSE_DEEDS, houseSlotsFor, isHouseKind } from "@/game/house";
import { useGame } from "@/game/store";
import { housePanelActive } from "./house-panel";
import { getWorld } from "@/game/live";
import { PERSONAL_ACTION_DURATION, getPersonalActionFx } from "@/game/personal-action-animation";
import type { ItemId } from "@/game/types";
import { ArrowRight, LockKeyhole, PackageOpen, ScrollText } from "lucide-react";

function heldItems(bag?: Partial<Record<ItemId, number>>) {
  return (Object.keys(bag ?? {}) as ItemId[]).filter((id) => (bag?.[id] ?? 0) > 0);
}

function BagTransferIcon() {
  return (
    <span aria-hidden className="relative h-8 w-8 rounded-b-xl border-2 border-[#d7b174] bg-[#6a4a32] shadow-[inset_0_1px_0_rgba(255,225,174,0.25)]">
      <span className="absolute -top-1 left-1/2 h-2 w-4 -translate-x-1/2 rounded-full border-2 border-[#d7b174] bg-[#a85a42]" />
    </span>
  );
}

function ChestTransferIcon() {
  return (
    <span aria-hidden className="relative h-8 w-10 rounded-t-xl rounded-b-sm border-2 border-[#d7b174] bg-[#5a3b25] shadow-[inset_0_1px_0_rgba(255,225,174,0.25)]">
      <span className="absolute top-3 left-0 h-0.5 w-full bg-[#c9a36a]" />
      <span className="absolute top-1/2 left-1/2 h-2.5 w-1.5 -translate-x-1/2 bg-[#e0b775]" />
    </span>
  );
}

function TransferRow({
  id,
  count,
  verb,
  disabled,
  onClick,
}: {
  id: ItemId;
  count: number;
  verb: "Stow" | "Take";
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Tip content={<ItemTipContent id={id} />} className="w-full min-w-0">
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-label={`${verb} all ${ITEM_META[id].label}, ${count}`}
        className="flex min-h-[50px] w-full min-w-0 items-center gap-2 rounded-[var(--radius-sm)] border border-[#654a2f]/75 bg-[linear-gradient(180deg,#2b231b_0%,#241d17_100%)] px-2.5 py-1.5 text-left shadow-[inset_0_1px_0_rgba(255,225,173,0.08)] transition-[border-color,background-color,transform] hover:border-[#b28a51] hover:bg-[#30251b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e1b973] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1e1915] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-xs)] border border-[#775a38]/65 bg-[#19140f] shadow-[inset_0_1px_3px_rgba(0,0,0,0.45)]">
          <ItemIcon id={id} className="size-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-[#eee2cd]">{ITEM_META[id].label}</span>
          <span className="mt-0.5 block text-[10px] tracking-wide text-[#a99a82] uppercase">{verb} all</span>
        </span>
        <span className="shrink-0 rounded-[var(--radius-xs)] border border-[#8c6a3d]/60 bg-[#1a140f] px-2 py-1 font-display text-[11px] text-[#e4c183] tabular-nums">
          {count}
        </span>
      </button>
    </Tip>
  );
}

function TransferSection({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-[var(--radius-sm)] border border-[#6b4e2f]/65 bg-[#1c1611]/55 p-2">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <p className="font-display text-[10px] tracking-[0.13em] text-[#d9b97e] uppercase">{title}</p>
        <span className="text-[10px] text-[#a99a82] tabular-nums">{count} {count === 1 ? "stack" : "stacks"}</span>
      </div>
      {children}
    </section>
  );
}

export function HouseGump() {
  const openHouseId = useGame((s) => s.openHouseId);
  const toast = useGame((s) => s.toast);
  const setPanel = useGame((s) => s.setPanel);
  const active = useGame((s) => housePanelActive(s.snap.buildings, s.openHouseId, s));
  // Bags/buildings are mutable simulation records. Snapshot identity also changes while paused.
  const snap = useGame((s) => s.snap);
  const buildings = snap.buildings;
  const pack = snap.player?.pack;
  const houseItem = useGame((s) => s.houseItem);
  const houseTake = useGame((s) => s.houseTake);
  const ghost = Boolean(snap.player?.ghost);
  const hour = snap.hour;
  const house = buildings.find((b) => b.id === openHouseId);
  if (!active || !house || !isHouseKind(house.kind) || !openHouseId) return null;
  const packHeld = heldItems(pack);
  const boxHeld = heldItems(house.chest);
  const deedId = HOUSE_DEEDS[house.kind];
  const transfer = getPersonalActionFx(getWorld());
  const transferAge = transfer ? (hour - transfer.at) * SECONDS_PER_HOUR : Infinity;
  const chestTransfer = transfer?.kind === "chest" && transfer.buildingId === house.id && transferAge >= 0 && transferAge < PERSONAL_ACTION_DURATION ? transfer : null;
  return (
    <div
      data-testid="house-chest"
      role="region"
      aria-labelledby="house-chest-title"
      className="pointer-events-auto absolute top-26 left-16 z-20 flex max-h-[calc(100%-11.5rem)] w-[min(100%-5rem,30rem)] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[#967143]/75 bg-[linear-gradient(165deg,#2a221a_0%,#1e1915_60%,#19140f_100%)] p-0 shadow-[inset_0_1px_0_rgba(255,226,174,0.17),0_14px_34px_rgba(0,0,0,0.58)] [@media(max-height:480px)_and_(min-width:640px)]:top-3 [@media(max-height:480px)_and_(min-width:640px)]:left-56 [@media(max-height:480px)_and_(min-width:640px)]:max-h-[calc(100%-5.75rem)] [@media(max-height:480px)_and_(min-width:640px)]:w-[min(100%-21rem,28rem)]"
    >
      <div className="shrink-0 border-b border-[#795a36]/65 bg-[#2c231a]/75 px-3.5 py-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-[#b28a51]/65 bg-[#19140f] shadow-[inset_0_1px_4px_rgba(0,0,0,0.5)]">
            <ItemIcon id={deedId} className="size-7" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="house-chest-title" className="truncate font-display text-sm text-[#edcf98]">{BUILDING_META[house.kind].label}</h2>
            <p className="mt-0.5 flex items-center gap-1 text-[10px] tracking-wide text-[#b7a489] uppercase">
              <ScrollText className="size-3" aria-hidden /> {house.preview ? "Preview · no deed required" : ITEM_META[deedId].label}
            </p>
          </div>
          <span className="shrink-0 rounded-[var(--radius-xs)] border border-[#8c6a3d]/65 bg-[#1a140f]/80 px-2 py-1 text-[10px] text-[#e4c183] tabular-nums">
            {boxHeld.length}/{houseSlotsFor(house.kind)}
          </span>
        </div>
      </div>

      <div data-testid="house-chest-content" className="min-h-0 overflow-y-auto overscroll-contain px-3.5 py-3 [scrollbar-color:#a47d49_#211a14] [scrollbar-width:thin]">
        <div className="rounded-[var(--radius-sm)] border border-[#725433]/65 bg-[#231b14]/80 p-2.5">
          <p className="flex items-start gap-2 text-pretty text-xs leading-relaxed text-[#bfb099]">
            <LockKeyhole className="mt-0.5 size-3.5 shrink-0 text-[#c9a36a]" aria-hidden />
            <span>A locked house chest, not the UO bank or Chain Vault. Goods here are less safe than the bank.</span>
          </p>
        </div>

        {chestTransfer ? (
          <div key={`${chestTransfer.at}:${chestTransfer.direction}`} className="pointer-events-none mt-3 flex items-center justify-center gap-3 rounded-[var(--radius-md)] border border-[#c9a36a]/80 bg-[linear-gradient(180deg,#4a3822_0%,#2c2117_100%)] px-3 py-3 shadow-[inset_0_1px_0_rgba(255,231,184,0.2),0_5px_14px_rgba(0,0,0,0.35)]" data-testid="house-transfer-fx">
            <span className="flex flex-col items-center gap-1 text-[9px] font-bold tracking-wider text-[#e6d7bd]">
              <BagTransferIcon />
              PACK
            </span>
            <span className="flex items-center gap-1 text-xl font-bold text-[#e0b775]">
              {chestTransfer.direction === "in" ? "››" : "‹‹"}
              <span className="flex flex-col items-center gap-1 text-[9px] tracking-wider text-[#e6d7bd]">
                <ItemIcon id={chestTransfer.item} className="size-7 animate-pulse border-2 border-[#d7b174]" />
                {ITEM_META[chestTransfer.item].label.toUpperCase()}
              </span>
              {chestTransfer.direction === "in" ? "››" : "‹‹"}
            </span>
            <span className="flex flex-col items-center gap-1 text-[9px] font-bold tracking-wider text-[#e6d7bd]">
              <ChestTransferIcon />
              CHEST
            </span>
          </div>
        ) : null}

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TransferSection title="Pack → chest" count={packHeld.length}>
            {packHeld.length === 0 ? (
              <p className="mt-2 px-1 pb-1 text-xs text-[#a99a82]">Nothing to put in.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {packHeld.map((id) => (
                  <li key={id}>
                    <TransferRow id={id} count={pack?.[id] ?? 0} verb="Stow" disabled={ghost} onClick={() => houseItem(id, pack?.[id] ?? 0)} />
                  </li>
                ))}
              </ul>
            )}
          </TransferSection>
          <TransferSection title="Chest → pack" count={boxHeld.length}>
            {boxHeld.length === 0 ? (
              <p className="mt-2 px-1 pb-1 text-xs text-[#a99a82]">Empty.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {boxHeld.map((id) => (
                  <li key={id}>
                    <TransferRow id={id} count={house.chest?.[id] ?? 0} verb="Take" disabled={ghost} onClick={() => houseTake(id, house.chest?.[id] ?? 0)} />
                  </li>
                ))}
              </ul>
            )}
          </TransferSection>
        </div>

        {ghost && <p className="mt-2 text-xs text-[#d59b80]">A ghost cannot move house goods.</p>}

        <button
          type="button"
          onClick={() => {
            useGame.setState({ openHouseId: null });
            setPanel("you");
          }}
          className="mt-3 flex min-h-11 w-full items-center gap-2.5 rounded-[var(--radius-sm)] border border-[#795a36]/70 bg-[#271f17] px-3 text-left transition-colors hover:border-[#b28a51] hover:bg-[#30251b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e1b973] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1e1915]"
        >
          <PackageOpen className="size-4 shrink-0 text-[#c9a36a]" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-[#ead9bd]">Deeds & placement</span>
            <span className="block text-[10px] text-[#a99a82]">Open Gear & Pack to inspect deeds or place a house.</span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-[#c9a36a]" aria-hidden />
        </button>
      </div>

      {toast ? <p data-testid="house-feedback" role="status" aria-live="polite" className="pointer-events-none mx-3.5 mt-2 shrink-0 rounded-[var(--radius-sm)] border border-[#8b683d]/65 bg-[#2a2118] px-2.5 py-1.5 text-pretty text-xs break-words text-[#eee2cd]">{toast}</p> : null}
      <div className="shrink-0 border-t border-[#715231]/65 bg-[#211a14]/85 px-3.5 py-2.5">
        <Button className="mt-3 w-full shrink-0" variant="ghost" onClick={() => useGame.setState({ openHouseId: null })}>
          Close
        </Button>
      </div>
    </div>
  );
}