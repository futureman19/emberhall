import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ItemIcon } from "@/components/game/item-icon";
import { FAUNA_META } from "@/game/catalog";
import { petLabel } from "@/game/pets";
import { useGame } from "@/game/store";
import type { Creature, ItemId } from "@/game/types";
import { Footprints, Heart, MapPin, PawPrint, Unlink, Utensils } from "lucide-react";

function dietFor(tags: readonly string[]): { id: ItemId; label: string } {
  if (tags.includes("fish")) return { id: "raw_fish", label: "fish" };
  if (tags.includes("plant")) return { id: "cabbage", label: tags.includes("meat") ? "greens or meat" : "greens" };
  return { id: "meat", label: "meat" };
}

function LoyaltyBar({ loyalty, name }: { loyalty: number; name: string }) {
  const value = Math.max(0, Math.min(100, Math.round(loyalty)));
  const color = value >= 50 ? "bg-[#6a7a48]" : value >= 20 ? "bg-[#c9a36a]" : "bg-[#a85a42]";
  return (
    <span
      className="block h-2 w-full overflow-hidden rounded-full border border-[#6c5133]/60 bg-[#17130f] shadow-[inset_0_1px_2px_rgba(0,0,0,0.5)]"
      role="meter"
      aria-label={`${name} loyalty`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
    >
      <span className={`block h-full rounded-full ${color} shadow-[0_0_6px_rgba(201,163,106,0.28)] transition-[width] duration-300`} style={{ width: `${value}%` }} />
    </span>
  );
}

function StatusChip({ children, tone = "oak" }: { children: ReactNode; tone?: "oak" | "green" | "amber" | "rust" }) {
  const tones = {
    oak: "border-[#6d5336]/65 bg-[#211a14] text-[#bfb099]",
    green: "border-[#6a7a48]/65 bg-[#6a7a48]/15 text-[#bdc99c]",
    amber: "border-[#a47d49]/65 bg-[#a47d49]/12 text-[#e4c183]",
    rust: "border-[#a85a42]/60 bg-[#a85a42]/12 text-[#dda189]",
  };
  return <span className={`inline-flex min-h-6 items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] tracking-wide uppercase ${tones[tone]}`}>{children}</span>;
}

function CommandButton({ children, onClick, tone = "oak" }: { children: ReactNode; onClick: () => void; tone?: "oak" | "green" | "rust" }) {
  const tones = {
    oak: "border-[#765633]/75 bg-[#2b2118] text-[#dec9a6] hover:border-[#b28a51] hover:bg-[#382a1c]",
    green: "border-[#6a7a48]/75 bg-[#303522] text-[#d2dbb7] hover:border-[#91a064] hover:bg-[#394229]",
    rust: "border-[#8f513d]/70 bg-[#352119] text-[#e0ad96] hover:border-[#bd7458] hover:bg-[#42281d]",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border px-2 text-[11px] font-medium shadow-[inset_0_1px_0_rgba(255,225,174,0.09)] transition-[border-color,background-color,transform] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e1b973] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1e1915] active:translate-y-px ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

function PetRow({ c, youX, youZ, renaming }: { c: Creature; youX: number; youZ: number; renaming: boolean }) {
  const stayPet = useGame((s) => s.stayPet);
  const followPet = useGame((s) => s.followPet);
  const feedPet = useGame((s) => s.feedPet);
  const releasePet = useGame((s) => s.releasePet);
  const namePet = useGame((s) => s.namePet);
  const hour = useGame((s) => s.snap.hour);
  const [editing, setEditing] = useState(renaming);
  const [draft, setDraft] = useState(c.name ?? "");
  const dist = Math.hypot(c.x - youX, c.z - youZ);
  const where = dist < 5 ? "at heel" : dist < 20 ? "nearby" : "far off";
  const meta = FAUNA_META[c.kind];
  const diet = dietFor(meta.eats);
  const bound = c.boundUntil !== undefined && c.boundUntil > hour;
  const name = petLabel(c);
  return (
    <li className="rounded-[var(--radius-md)] border border-[#7a5a37]/70 bg-[linear-gradient(165deg,#30261b_0%,#241d17_70%,#201a14_100%)] p-3 shadow-[inset_0_1px_0_rgba(255,226,174,0.12),0_4px_10px_rgba(0,0,0,0.25)]">
      <div className="flex items-start gap-2.5">
        <span className="relative grid size-11 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-[#a47d49]/65 bg-[#19140f] shadow-[inset_0_1px_4px_rgba(0,0,0,0.5)]">
          <PawPrint className="size-6 text-[#c9a36a]" aria-hidden />
          <span className="absolute -right-1.5 -bottom-1.5 grid size-6 place-items-center rounded-full border border-[#8c6a3d]/70 bg-[#262019]" title={`Eats ${diet.label}`}>
            <ItemIcon id={diet.id} className="size-4" />
          </span>
        </span>
        <div className="min-w-0 flex-1">
          {editing ? (
            <input
              autoFocus
              value={draft}
              maxLength={20}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  namePet(c.id, draft);
                  setEditing(false);
                }
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setEditing(false);
                }
              }}
              onBlur={() => {
                namePet(c.id, draft);
                setEditing(false);
              }}
              className="min-h-9 w-full rounded-[var(--radius-xs)] border border-[#b28a51] bg-[#19140f] px-2 text-sm text-[#f0d9b3] outline-none focus-visible:ring-2 focus-visible:ring-[#e1b973]"
              aria-label="Pet name"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraft(c.name ?? "");
                setEditing(true);
              }}
              className="block max-w-full truncate rounded-[var(--radius-xs)] text-left font-display text-sm text-[#edcf98] underline decoration-[#8b683d]/0 decoration-1 underline-offset-4 transition-colors hover:decoration-[#c9a36a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e1b973]"
              title="Rename"
            >
              {name}
            </button>
          )}
          <p className="mt-0.5 truncate text-[11px] text-[#af9e85]">{meta.label} · eats {diet.label}</p>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <StatusChip tone={c.stay ? "amber" : "green"}>
          {c.stay ? <Footprints className="size-3" aria-hidden /> : <Heart className="size-3" aria-hidden />}
          {c.stay ? "Staying" : "Following"}
        </StatusChip>
        <StatusChip tone={where === "far off" ? "rust" : "oak"}>
          <MapPin className="size-3" aria-hidden /> {where}
        </StatusChip>
        {bound && <StatusChip tone="amber">Bound by words</StatusChip>}
      </div>

      <div className="mt-3 rounded-[var(--radius-sm)] border border-[#664a2d]/65 bg-[#1b150f]/75 px-2.5 py-2">
        {bound ? (
          <p className="text-[11px] leading-relaxed text-[#d9b97e] italic">The binding holds while the hour does. Loyalty returns when the words let go.</p>
        ) : (
          <>
            <span className="mb-1.5 flex items-center justify-between gap-2 text-[10px] tracking-wide uppercase">
              <span className="text-[#b7a489]">Bond & loyalty</span>
              <span className={c.loyalty < 15 ? "text-[#e09a7d]" : "text-[#e4c183]"}>
                {c.loyalty < 15 ? "Restless" : `${Math.round(c.loyalty)}%`}
              </span>
            </span>
            <LoyaltyBar loyalty={c.loyalty} name={name} />
          </>
        )}
      </div>

      <div className="mt-2.5 flex gap-1.5">
        {c.stay ? (
          <CommandButton tone="green" onClick={() => followPet(c.id)}>
            <Heart className="size-3.5" aria-hidden /> Follow
          </CommandButton>
        ) : (
          <CommandButton onClick={() => stayPet(c.id)}>
            <Footprints className="size-3.5" aria-hidden /> Stay
          </CommandButton>
        )}
        {!bound && (
          <CommandButton onClick={() => feedPet(c.id)}>
            <Utensils className="size-3.5" aria-hidden /> Feed
          </CommandButton>
        )}
        {!bound && (
          <CommandButton tone="rust" onClick={() => releasePet(c.id)}>
            <Unlink className="size-3.5" aria-hidden /> Release
          </CommandButton>
        )}
      </div>
    </li>
  );
}

/** The companions panel — every beast bonded to you, its love and its whereabouts. */
export function PetsGump() {
  const open = useGame((s) => s.openPets);
  const close = useGame((s) => s.closePets);
  const renamePetId = useGame((s) => s.renamePetId);
  const fauna = useGame((s) => s.snap.fauna);
  const playerId = useGame((s) => s.snap.player.id);
  const youX = useGame((s) => s.snap.youX);
  const youZ = useGame((s) => s.snap.youZ);
  if (!open) return null;
  const pets = fauna.filter((c) => c.ownerId === playerId && c.task !== "dead");
  return (
      <div
        data-ui-surface="pets"
        role="dialog"
        aria-label="Companions"
        className="pointer-events-auto absolute top-16 right-3 z-20 flex max-h-[min(70vh,36rem,calc(100dvh-4rem-var(--corner-clear)))] w-[min(100%-1.5rem,23rem)] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[#967143]/75 bg-[linear-gradient(165deg,#2a221a_0%,#1e1915_60%,#19140f_100%)] shadow-[inset_0_1px_0_rgba(255,226,174,0.17),0_14px_34px_rgba(0,0,0,0.58)] md:right-[68px]"
      >
        <div className="shrink-0 border-b border-[#795a36]/65 bg-[#2c231a]/75 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-[#b28a51]/65 bg-[#19140f] shadow-[inset_0_1px_4px_rgba(0,0,0,0.5)]">
              <PawPrint className="size-6 text-[#d3ad70]" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-base text-[#edcf98]">Companions</p>
              <p className="mt-0.5 text-[11px] text-[#b7a489]">Bonds kept by care, not by chains.</p>
            </div>
            <span className="shrink-0 rounded-full border border-[#8c6a3d]/65 bg-[#1a140f]/80 px-2.5 py-1 font-display text-[11px] text-[#e4c183] tabular-nums">
              {pets.length}
            </span>
          </div>
        </div>

        <div className="min-h-0 overflow-y-auto overscroll-contain px-3.5 py-3 [scrollbar-color:#a47d49_#211a14] [scrollbar-width:thin]">
          <p className="text-pretty text-xs leading-relaxed text-[#bfb099]">Feed them, and they are yours forever. Forget, and the wild takes them back.</p>
          {pets.length === 0 ? (
            <div className="mt-3 rounded-[var(--radius-sm)] border border-dashed border-[#7b5c38]/65 bg-[#211a14]/70 px-4 py-6 text-center">
              <PawPrint className="mx-auto size-7 text-[#8b714d]" aria-hidden />
              <p className="mt-2 text-xs leading-relaxed text-[#b8aa94]">No companions yet — tame a beast of the vale.</p>
            </div>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {pets.map((c) => (
                <PetRow key={c.id} c={c} youX={youX} youZ={youZ} renaming={renamePetId === c.id} />
              ))}
            </ul>
          )}
        </div>

        <div className="shrink-0 border-t border-[#715231]/65 bg-[#211a14]/85 px-3.5 py-2.5">
          <Button className="w-full" onClick={close}>Done</Button>
        </div>
      </div>
    );
  }
