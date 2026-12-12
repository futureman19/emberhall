import { Button } from "@/components/ui/button";
import { CommissionDialog } from "./commission-gump";
import { ItemTipContent } from "@/components/game/item-tip";
import { ItemIcon } from "@/components/game/item-icon";
import { Tip } from "@/components/ui/tip";
import { APOTHECARY_STOCK, ITEM_META, NPC_META, SHOP_STOCK } from "@/game/catalog";
import { COMMISSIONS } from "@/game/commissions";
import { alchemistBuys, BANK_RANGE } from "@/game/npcs";
import { appraiseRare, rareName } from "@/game/rare";
import { useGame } from "@/game/store";
import type { ItemId, NpcRole } from "@/game/types";
import { usePanelA11y } from "./use-panel-a11y";
import { Info, MessageCircle } from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";

type ServiceTab = "buy" | "sell" | "bank" | "commission";

function heldItems(bag?: Partial<Record<ItemId, number>>) {
  return (Object.keys(bag ?? {}) as ItemId[]).filter((id) => (bag?.[id] ?? 0) > 0);
}

function GoldBadge({ children, quiet = false }: { children: ReactNode; quiet?: boolean }) {
  return (
    <span
      className={`shrink-0 rounded-[var(--radius-xs)] border px-2 py-1 font-display text-[11px] leading-none tabular-nums ${
        quiet
          ? "border-[#7b613c]/55 bg-[#211a14] text-[#c8b593]"
          : "border-[#c9a36a]/65 bg-[linear-gradient(180deg,#4b3820_0%,#342618_100%)] text-[#f0cc88] shadow-[inset_0_1px_0_rgba(255,231,184,0.2),0_1px_3px_rgba(0,0,0,0.3)]"
      }`}
    >
      {children}
    </span>
  );
}

function EmptyCard({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[var(--radius-sm)] border border-dashed border-[#745938]/65 bg-[#211a14]/70 px-3 py-4 text-center text-xs leading-relaxed text-[#b8aa94]">
      {children}
    </p>
  );
}

/** Inspect at the counter: the full card without buying or selling. */
function InspectableRow({ id, children }: { id: ItemId; children: ReactNode }) {
  const [inspecting, setInspecting] = useState(false);
  return (
    <li className="flex gap-1.5">
      <Tip content={<ItemTipContent id={id} />} className="w-full min-w-0 flex-1" pin={inspecting} onDismiss={() => setInspecting(false)}>
        {children}
      </Tip>
      <button
        type="button"
        aria-label={`Inspect ${ITEM_META[id].label}`}
        aria-expanded={inspecting}
        onClick={() => setInspecting((v) => !v)}
        className={`grid size-11 shrink-0 place-items-center rounded-[var(--radius-sm)] border bg-[#211a14] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e1b973] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1e1915] ${
          inspecting
            ? "border-[#c9a36a] text-[#f0cc88] shadow-[0_0_8px_rgba(201,163,106,0.2)]"
            : "border-[#5f4931] text-[#b8aa94] hover:border-[#a47d49] hover:text-[#ead9bd]"
        }`}
      >
        <Info className="size-4" aria-hidden />
      </button>
    </li>
  );
}

function ShopRow({
  id,
  count,
  price,
  verb,
  onClick,
}: {
  id: ItemId;
  count?: number;
  price: number;
  verb: "Buy" | "Sell";
  onClick: () => void;
}) {
  return (
    <InspectableRow id={id}>
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-[52px] w-full min-w-0 items-center gap-2.5 rounded-[var(--radius-sm)] border border-[#62482e]/75 bg-[linear-gradient(180deg,#2b231b_0%,#241d17_100%)] px-2.5 py-1.5 text-left shadow-[inset_0_1px_0_rgba(255,225,173,0.08)] transition-[border-color,background-color,transform] hover:border-[#b28a51] hover:bg-[#30251b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e1b973] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1e1915] active:translate-y-px"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-[var(--radius-xs)] border border-[#775a38]/65 bg-[#19140f] shadow-[inset_0_1px_3px_rgba(0,0,0,0.45)]">
          <ItemIcon id={id} className="size-7" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-[#eee2cd]">{ITEM_META[id].label}</span>
          <span className="mt-0.5 block text-[10px] tracking-wide text-[#a99a82] uppercase">
            {verb} one{count !== undefined ? ` · ${count} in pack` : ""}
          </span>
        </span>
        <GoldBadge>{price}g</GoldBadge>
      </button>
    </InspectableRow>
  );
}

function ShopCounter({
  stock,
  mode,
  sellables,
  alchemist,
}: {
  stock: readonly ItemId[];
  mode: "buy" | "sell";
  sellables: ItemId[];
  alchemist?: boolean;
}) {
  const buy = useGame((s) => s.buy);
  const sell = useGame((s) => s.sell);
  const sellRare = useGame((s) => s.sellRare);
  const pack = useGame((s) => s.snap.player?.pack);
  const rares = useGame((s) => s.snap.player?.rares) ?? [];

  if (mode === "buy") {
    return (
      <div className="space-y-2">
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="font-display text-xs tracking-[0.14em] text-[#d9b97e] uppercase">
              {alchemist ? "The scales — buy" : "The counter — buy"}
            </p>
            <p className="mt-0.5 text-[11px] text-[#a99a82]">One piece per tap. Inspect before you barter.</p>
          </div>
          <GoldBadge quiet>{stock.length} wares</GoldBadge>
        </div>
        <ul className="space-y-1.5">
          {stock.map((id) => (
            <ShopRow key={id} id={id} price={ITEM_META[id].buy} verb="Buy" onClick={() => buy(id)} />
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="font-display text-xs tracking-[0.14em] text-[#d9b97e] uppercase">Your pack — sell</p>
            <p className="mt-0.5 text-[11px] text-[#a99a82]">The counter pays for one piece at a time.</p>
          </div>
          <GoldBadge quiet>{sellables.length} kinds</GoldBadge>
        </div>
        {sellables.length === 0 ? (
          <div className="mt-2">
            <EmptyCard>{alchemist ? "No draughts or reagents the scales will take." : "Nothing in your pack is worth coin here."}</EmptyCard>
          </div>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {sellables.map((id) => (
              <ShopRow
                key={id}
                id={id}
                count={pack?.[id] ?? 0}
                price={ITEM_META[id].sell}
                verb="Sell"
                onClick={() => sell(id)}
              />
            ))}
          </ul>
        )}
      </div>
      {!alchemist && rares.length > 0 && (
        <div className="border-t border-[#654b2e]/65 pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-xs tracking-[0.14em] text-[#d9b97e] uppercase">The loupe — appraise a wonder</p>
            <GoldBadge quiet>{rares.length}</GoldBadge>
          </div>
          <ul className="mt-2 space-y-2">
            {rares.map((rare) => {
              const quote = appraiseRare(rare);
              return (
                <li
                  key={rare.uid}
                  className="rounded-[var(--radius-sm)] border border-[#b28a51]/55 bg-[linear-gradient(180deg,#332819_0%,#251d15_100%)] px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,225,173,0.1)]"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-[var(--radius-xs)] border border-[#8d6b3e]/60 bg-[#19140f]">
                      <ItemIcon id={rare.base} className="size-7" />
                    </span>
                    <Tip
                      content={
                        <span className="block space-y-0.5">
                          {quote.lines.map((line, index) => (
                            <span key={index} className="flex justify-between gap-4 text-xs">
                              <span className="text-muted">{line.label}</span>
                              <span className="text-fg">{line.gold}g</span>
                            </span>
                          ))}
                          <span className="mt-1 flex justify-between gap-4 border-t border-border pt-1 text-xs">
                            <span className="text-fg">The offer</span>
                            <span className="text-gold">{quote.total}g</span>
                          </span>
                        </span>
                      }
                      className="w-full min-w-0"
                    >
                      <span className="block truncate text-sm text-[#e6c485]">{rareName(rare)}</span>
                    </Tip>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-xs text-[#b8aa94]">offers <span className="text-[#e6c485]">{quote.total}g</span></span>
                    <Button className="min-h-9 px-3 text-[11px]" variant="secondary" onClick={() => sellRare(rare.uid)}>
                      Take the coin
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function BankItemButton({ id, count, verb, onClick, disabled }: { id: ItemId; count: number; verb: "Stow" | "Take"; onClick: () => void; disabled: boolean }) {
  return (
    <Tip content={<ItemTipContent id={id} />} className="w-full min-w-0">
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-label={`${verb} ${ITEM_META[id].label}, ${count}`}
        className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-[var(--radius-xs)] border border-[#62482e]/70 bg-[#251e17] px-2.5 text-left text-sm text-[#eee2cd] transition-colors hover:border-[#b28a51] hover:bg-[#30251b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e1b973] disabled:cursor-not-allowed disabled:opacity-45"
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-[var(--radius-xs)] border border-[#725736]/55 bg-[#19140f]">
          <ItemIcon id={id} className="size-5" />
        </span>
        <span className="min-w-0 flex-1 truncate">{ITEM_META[id].label}</span>
        <span className="shrink-0 text-[11px] text-[#b8aa94] tabular-nums">{verb} · {count}</span>
      </button>
    </Tip>
  );
}

/** UO bank box — gold speech plus the container, opened at the banker. */
function BankBox() {
  const gold = useGame((s) => s.snap.gold);
  const vault = useGame((s) => s.snap.player?.vault ?? 0);
  const pack = useGame((s) => s.snap.player?.pack);
  const chest = useGame((s) => s.snap.player?.chest);
  const bankGold = useGame((s) => s.bankGold);
  const withdraw = useGame((s) => s.withdraw);
  const bankItem = useGame((s) => s.bankItem);
  const unbankItem = useGame((s) => s.unbankItem);
  const ghost = useGame((s) => Boolean(s.snap.player?.ghost));
  const packHeld = heldItems(pack);
  const boxHeld = heldItems(chest);
  return (
    <div className="space-y-3" data-testid="bank-box">
      <div className="rounded-[var(--radius-sm)] border border-[#735532]/70 bg-[linear-gradient(180deg,#2c2319_0%,#211a14_100%)] p-3 shadow-[inset_0_1px_0_rgba(255,225,173,0.1)]">
        <div className="flex items-center gap-2.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-[#a47d49]/65 bg-[#19140f]">
            <ItemIcon id="ingot" className="size-7" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm text-[#e7c587]">The UO bank box</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#b8aa94]">Gold and goods left here stay when you die. This is not the Chain Vault.</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-[var(--radius-xs)] border border-[#6c5133]/60 bg-[#19140f]/75 px-3 py-2">
            <span className="block text-[10px] tracking-wider text-[#a99a82] uppercase">Purse</span>
            <span className="mt-0.5 block font-display text-base text-[#eee2cd] tabular-nums">{gold}g</span>
          </div>
          <div className="rounded-[var(--radius-xs)] border border-[#a47d49]/55 bg-[#332819]/70 px-3 py-2">
            <span className="block text-[10px] tracking-wider text-[#c3a778] uppercase">Box</span>
            <span className="mt-0.5 block font-display text-base text-[#f0cc88] tabular-nums">{vault}g</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" disabled={ghost} onClick={() => bankGold()}>Bank gold</Button>
        <Button variant="secondary" disabled={ghost || vault < 1} onClick={() => withdraw(vault)}>Take all</Button>
        <Button variant="secondary" disabled={ghost || vault < 10} onClick={() => withdraw(Math.min(10, vault))}>Take 10</Button>
        <Button variant="secondary" disabled={ghost || vault < 100} onClick={() => withdraw(Math.min(100, vault))}>Take 100</Button>
      </div>
      {ghost && <p className="text-xs text-[#c78f70]">A ghost cannot use the bank.</p>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <section aria-label="Pack goods">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-[11px] tracking-[0.14em] text-[#d9b97e] uppercase">Pack → bank</p>
            <GoldBadge quiet>{packHeld.length}</GoldBadge>
          </div>
          {packHeld.length === 0 ? (
            <p className="mt-2 text-xs text-[#a99a82]">Nothing to put in.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {packHeld.map((id) => (
                <li key={id}>
                  <BankItemButton id={id} count={pack?.[id] ?? 0} verb="Stow" disabled={ghost} onClick={() => bankItem(id, pack?.[id] ?? 0)} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-label="Banked goods">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-[11px] tracking-[0.14em] text-[#d9b97e] uppercase">Bank → pack</p>
            <GoldBadge quiet>{boxHeld.length}</GoldBadge>
          </div>
          {boxHeld.length === 0 ? (
            <p className="mt-2 text-xs text-[#a99a82]">Empty.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {boxHeld.map((id) => (
                <li key={id}>
                  <BankItemButton id={id} count={chest?.[id] ?? 0} verb="Take" disabled={ghost} onClick={() => unbankItem(id, chest?.[id] ?? 0)} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

type ServiceTabSpec = { id: ServiceTab; label: string; icon: ItemId; badge: string };

function ServiceTabs({ tabs, active, onChange }: { tabs: ServiceTabSpec[]; active: ServiceTab; onChange: (tab: ServiceTab) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Counter services"
      className="grid gap-1 rounded-[var(--radius-sm)] border border-[#765633]/70 bg-[#19140f]/80 p-1 shadow-[inset_0_1px_3px_rgba(0,0,0,0.4)]"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      {tabs.map((tab, index) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            id={`counter-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-label={`${tab.label}: ${tab.badge}`}
            aria-selected={selected}
            aria-controls={`counter-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => {
              let next: number | null = null;
              if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
              if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
              if (event.key === "Home") next = 0;
              if (event.key === "End") next = tabs.length - 1;
              if (next === null) return;
              event.preventDefault();
              event.stopPropagation();
              onChange(tabs[next].id);
              document.getElementById(`counter-tab-${tabs[next].id}`)?.focus();
            }}
            className={`relative flex min-h-[58px] min-w-0 flex-col items-center justify-center gap-1 rounded-[var(--radius-xs)] border px-1 py-1.5 transition-[border-color,background-color,color,box-shadow] focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#efc57d] focus-visible:ring-offset-1 focus-visible:ring-offset-[#19140f] ${
              selected
                ? "border-[#c9a36a]/80 bg-[linear-gradient(180deg,#493720_0%,#302418_100%)] text-[#f0d29a] shadow-[inset_0_1px_0_rgba(255,232,187,0.22),0_0_10px_rgba(201,163,106,0.18)]"
                : "border-transparent text-[#af9e85] hover:border-[#715431]/70 hover:bg-[#292018] hover:text-[#ead9bd]"
            }`}
          >
            <ItemIcon id={tab.icon} className={`size-6 object-contain ${selected ? "opacity-100" : "opacity-75"}`} />
            <span className="text-[10px] leading-none font-medium tracking-wide">{tab.label}</span>
            <span className={`rounded-full px-1.5 py-0.5 text-[9px] leading-none tabular-nums ${selected ? "bg-[#1d1711]/70 text-[#f0cc88]" : "bg-[#30251b] text-[#b8a68a]"}`}>
              {tab.badge}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function NpcServices({ role, npcId, close }: { role: NpcRole; npcId: string; close: boolean }) {
  const pack = useGame((s) => s.snap.player?.pack);
  const vault = useGame((s) => s.snap.player?.vault ?? 0);
  const [tab, setTab] = useState<ServiceTab>(role === "banker" ? "bank" : "commission");
  if (role === "banker" && !close) return <EmptyCard>Walk closer to open the box.</EmptyCard>;
  const stock = role === "alchemist" ? APOTHECARY_STOCK : SHOP_STOCK;
  const sellables = (Object.keys(pack ?? {}) as ItemId[]).filter(
    (id) => (pack?.[id] ?? 0) > 0 && ITEM_META[id].sell > 0 && (role !== "alchemist" || alchemistBuys(id)),
  );
  const commission = COMMISSIONS.find((entry) => entry.role === role);
  const tabs: ServiceTabSpec[] = role === "banker"
      ? [{ id: "bank" as const, label: "Bank", icon: "ingot", badge: `${vault}g` }]
      : role === "healer"
        ? [{ id: "commission" as const, label: "Commission", icon: commission?.item ?? "bandage", badge: commission ? `${commission.reward}g` : "work" }]
        : [
            { id: "buy" as const, label: "Buy", icon: stock[0] ?? "crate", badge: `${stock.length}` },
            { id: "sell" as const, label: "Sell", icon: sellables[0] ?? "hide", badge: `${sellables.length}` },
            { id: "commission" as const, label: "Commission", icon: commission?.item ?? "deed_hut", badge: commission ? `${commission.reward}g` : "work" },
          ];

  return (
    <div className="mt-3 space-y-3">
      <ServiceTabs tabs={tabs} active={tab} onChange={setTab} />
      <div role="tabpanel" id={`counter-panel-${tab}`} aria-labelledby={`counter-tab-${tab}`}>
        {(tab === "buy" || tab === "sell") && (
          <ShopCounter mode={tab} stock={stock} sellables={sellables} alchemist={role === "alchemist"} />
        )}
        {tab === "bank" && <BankBox />}
        {tab === "commission" && <CommissionDialog npcId={npcId} close={close} />}
      </div>
    </div>
  );
}

export function NpcGump() {
  const selectedId = useGame((s) => s.selectedId);
  const people = useGame((s) => s.snap.people);
  const youX = useGame((s) => s.snap.youX);
  const youZ = useGame((s) => s.snap.youZ);
  const talk = useGame((s) => s.talk);
  const toast = useGame((s) => s.toast);
  const select = useGame((s) => s.select);
  const ghost = useGame((s) => Boolean(s.snap.player?.ghost));
  const p = people.find((x) => x.id === selectedId);
  const closeNpc = useCallback(() => select(null), [select]);
  const dialog = usePanelA11y<HTMLDivElement>(closeNpc, Boolean(p?.role));
  if (!p?.role) return null;
  const role = p.role;
  const close = Math.hypot(youX - p.x, youZ - p.z) <= BANK_RANGE;
  const headerItem: ItemId = role === "banker" ? "ingot" : role === "alchemist" ? "potion_heal" : role === "healer" ? "bandage" : "crate";
  return (
    <div
      ref={dialog}
      tabIndex={-1}
      role="dialog"
      aria-label={p.name}
      className={`pointer-events-auto absolute top-16 left-3 z-20 flex max-h-[calc(100dvh-5rem-var(--corner-clear))] w-[min(100%-1.5rem,27rem)] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[#967143]/75 bg-[linear-gradient(165deg,#2a221a_0%,#1e1915_58%,#19140f_100%)] shadow-[inset_0_1px_0_rgba(255,226,174,0.17),0_14px_34px_rgba(0,0,0,0.58)] outline-none backdrop-blur-md ${
        role === "banker" ? "sm:w-[min(100%-1.5rem,30rem)]" : "sm:w-[min(100%-1.5rem,25rem)]"
      }`}
    >
      <div className="shrink-0 border-b border-[#795a36]/65 bg-[#2c231a]/75 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,229,181,0.08)]">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-[var(--radius-md)] border border-[#b28a51]/65 bg-[#19140f] shadow-[inset_0_1px_4px_rgba(0,0,0,0.5),0_0_10px_rgba(201,163,106,0.12)]">
            <ItemIcon id={headerItem} className="size-8" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-base text-[#edcf98]">{p.name}</p>
            <p className="mt-0.5 text-[11px] tracking-[0.14em] text-[#b7a489] uppercase">{NPC_META[role].label}</p>
          </div>
          <span className={`shrink-0 rounded-full border px-2 py-1 text-[9px] tracking-wide uppercase ${close ? "border-[#6a7a48]/70 bg-[#6a7a48]/15 text-[#b8c896]" : "border-[#87533c]/65 bg-[#a85a42]/10 text-[#d59b80]"}`}>
            {close ? "In reach" : "Walk closer"}
          </span>
        </div>
      </div>

      <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-3 [scrollbar-color:#a47d49_#211a14] [scrollbar-width:thin]">
        <Button
          className="w-full border border-[#c9a36a]/65 bg-[linear-gradient(180deg,#6a502f_0%,#4c3821_100%)] text-[#f5dfae] shadow-[inset_0_1px_0_rgba(255,237,199,0.25),0_2px_5px_rgba(0,0,0,0.3)] hover:border-[#e0ba78]"
          disabled={ghost && role === "healer" && !close}
          onClick={() => talk(p.id)}
        >
          <MessageCircle className="mr-2 size-4" aria-hidden />
          {ghost && role === "healer" ? (close ? "Return me" : "Walking closer…") : "Talk"}
        </Button>
        {ghost && role === "healer" && !close && (
          <p className="mt-2 text-pretty text-xs text-[#b8aa94]">Ione must be within reach to return you.</p>
        )}
        <NpcServices key={p.id} role={role} npcId={p.id} close={close} />
      </div>
      {toast && <p role="status" className="mx-4 mb-2 max-h-[15dvh] overflow-y-auto rounded-[var(--radius-xs)] border border-[#745938]/65 bg-[#211a14] px-3 py-2 text-xs text-[#eee2cd]">{toast}</p>}

      <div className="shrink-0 border-t border-[#715231]/65 bg-[#211a14]/85 px-4 py-2.5">
        <Button className="w-full" variant="ghost" onClick={() => select(null)}>
          Close
        </Button>
      </div>
    </div>
  );
}