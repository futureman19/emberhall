import { useEffect, useState } from "react";
import { getWorld } from "@/game/live";
import { commandWalk } from "@/game/player";

type Bounty = {
  id: string;
  title: string;
  place: string;
  tx: number;
  ty: number;
  blurb: string;
  gold: number;
};

const BOUNTIES: readonly Bounty[] = [
  {
    id: "millcross-run",
    title: "Millcross Grain Run",
    place: "Millcross",
    tx: 96,
    ty: 300,
    blurb: "Walk west to Millcross and check in at the windmill and market stall.",
    gold: 60,
  },
  {
    id: "kingsford-charter",
    title: "Kingsford Charter",
    place: "Kingsford",
    tx: 176,
    ty: 336,
    blurb: "Travel to the capital at Kingsford and inspect the market row.",
    gold: 100,
  },
  {
    id: "greybarrow-watch",
    title: "Greybarrow Watch",
    place: "Greybarrow",
    tx: 110,
    ty: 428,
    blurb: "Scout the stone archway at the mouth of Greybarrow tomb.",
    gold: 150,
  },
];

const STORAGE_KEY = "emberhall-bounties-v1";

type SavedState = {
  visited: string[];
  claimed: string[];
};

function loadState(): SavedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { visited: [], claimed: [] };
    const parsed = JSON.parse(raw) as Partial<SavedState>;
    return {
      visited: Array.isArray(parsed.visited) ? parsed.visited : [],
      claimed: Array.isArray(parsed.claimed) ? parsed.claimed : [],
    };
  } catch {
    return { visited: [], claimed: [] };
  }
}

function saveState(state: SavedState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage can be unavailable (private mode); the defaults are fine.
  }
}

export function BountyBoardHud() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<SavedState>(() => (typeof window !== "undefined" ? loadState() : { visited: [], claimed: [] }));
  const [pos, setPos] = useState<{ x: number; z: number } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      const w = getWorld();
      const self = w.people.find((p) => p.isPlayer);
      if (!self) return;
      setPos({ x: self.x, z: self.z });
      setState((cur) => {
        let changed = false;
        const nextVisited = [...cur.visited];
        for (const b of BOUNTIES) {
          if (!nextVisited.includes(b.id) && Math.hypot(self.x - b.tx, self.z - b.ty) <= 14) {
            nextVisited.push(b.id);
            changed = true;
          }
        }
        if (!changed) return cur;
        const next = { ...cur, visited: nextVisited };
        saveState(next);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const claimableCount = BOUNTIES.filter((b) => state.visited.includes(b.id) && !state.claimed.includes(b.id)).length;

  const claim = (b: Bounty) => {
    if (!state.visited.includes(b.id) || state.claimed.includes(b.id)) return;
    const w = getWorld();
    w.gold += b.gold;
    const next = { ...state, claimed: [...state.claimed, b.id] };
    setState(next);
    saveState(next);
  };

  return (
    <div className="pointer-events-auto fixed top-16 left-3 z-40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-xl border border-[#c9a36a]/65 bg-[#1b1510]/90 px-3 py-1.5 font-display text-xs font-medium tracking-[0.12em] text-[#f5ebd6] uppercase shadow-[0_6px_20px_rgba(0,0,0,0.5)] backdrop-blur-md transition-colors hover:border-[#e8b96a] hover:bg-[#261e16]"
      >
        <span>Bounties</span>
        {claimableCount > 0 && (
          <span className="rounded-full bg-[#e8b96a] px-1.5 py-0.5 text-[10px] font-bold text-[#1a130c]">
            {claimableCount}
          </span>
        )}
      </button>

      {open && (
        <div className="mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-[#c9a36a]/70 bg-[#1a1511]/95 p-4 shadow-[0_20px_60px_rgba(0,0,0,0.8)] backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-[#c9a36a]/25 pb-2.5">
            <div>
              <div className="font-display text-[10px] tracking-[0.26em] text-[#e8b96a] uppercase">Emberhall Board</div>
              <div className="font-display text-sm font-semibold text-[#fbf2e1]">Vale Travel Bounties</div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg border border-[#c9a36a]/35 px-2 py-0.5 text-xs text-[#c9bca6] hover:border-[#e8b96a]"
            >
              ✕
            </button>
          </div>

          <div className="mt-3 flex flex-col gap-2.5">
            {BOUNTIES.map((b) => {
              const visited = state.visited.includes(b.id);
              const claimed = state.claimed.includes(b.id);
              const dist = pos ? Math.round(Math.hypot(pos.x - b.tx, pos.z - b.ty)) : null;
              return (
                <div
                  key={b.id}
                  className="rounded-xl border border-[#c9a36a]/25 bg-[#120e0b]/90 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-semibold text-[#f5ebd6]">{b.title}</span>
                    <span className="rounded-full border border-[#e8b96a]/40 bg-[#261e15] px-2 py-0.5 text-[10px] font-semibold text-[#e8b96a]">
                      +{b.gold}g
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#b5aa98]">{b.blurb}</p>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#9a8f7e]">
                      {claimed ? "Completed" : visited ? "Arrived — ready to claim" : dist !== null ? `${dist} tiles away` : b.place}
                    </span>
                    {claimed ? (
                      <span className="text-[11px] font-medium text-[#8ab878]">✓ Paid</span>
                    ) : visited ? (
                      <button
                        type="button"
                        onClick={() => claim(b)}
                        className="rounded-lg border border-[#e8b96a] bg-gradient-to-b from-[#e0b86e] to-[#a77832] px-2.5 py-1 text-[11px] font-semibold text-[#1a130c] hover:brightness-105"
                      >
                        Claim +{b.gold}g
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          commandWalk(getWorld(), b.tx, b.ty);
                          setOpen(false);
                        }}
                        className="rounded-lg border border-[#c9a36a]/45 bg-[#241c15] px-2.5 py-1 text-[11px] font-medium text-[#e6d8bd] hover:border-[#e8b96a]"
                      >
                        Walk there →
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
