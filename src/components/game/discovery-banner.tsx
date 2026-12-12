import { useEffect, useRef, useState } from "react";
import { PLACES } from "@/game/atlas";
import { loadDiscoveredRegions, saveDiscoveredRegions } from "@/game/discovery";
import { playDiscoveryChime } from "@/game/soundscape";
import { useGame } from "@/game/store";

/**
 * Landmark Discovery Banner:
 * Fires an ornate Guild Maker oak-and-brass toast banner + brass chime
 * the first time the player enters a named Vale region or settlement.
 */
export function DiscoveryBanner() {
  const region = useGame((s) => s.snap.region);
  const [banner, setBanner] = useState<{ name: string; count: number; total: number } | null>(null);
  const seenRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!region) return;
    if (!seenRef.current) seenRef.current = loadDiscoveredRegions();
    const seen = seenRef.current;
    if (seen.has(region)) return;

    seen.add(region);
    saveDiscoveredRegions(seen);
    playDiscoveryChime();
    setBanner({ name: region, count: seen.size, total: Math.max(PLACES.length, seen.size) });

    const timer = window.setTimeout(() => setBanner(null), 4200);
    return () => window.clearTimeout(timer);
  }, [region]);

  if (!banner) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed top-16 left-1/2 z-[65] -translate-x-1/2 animate-in fade-in slide-in-from-top-3 duration-300"
    >
      <div className="flex items-center gap-3 rounded-xl border-2 border-[#e8b96a]/80 bg-gradient-to-b from-[#26201a]/95 to-[#171310]/96 px-5 py-2.5 shadow-[0_14px_38px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,228,176,0.2)] backdrop-blur-sm">
        <img
          src="/art/rpg-icons/skills/hud_worldmap.png"
          alt=""
          aria-hidden
          draggable={false}
          className="size-7 shrink-0 object-contain"
        />
        <div>
          <div className="font-display text-[10px] tracking-[0.26em] text-[#e8b96a] uppercase">
            Landmark Discovered · {banner.count}/{banner.total}
          </div>
          <div className="font-display text-base font-semibold tracking-wide text-[#f6ecd8]">{banner.name}</div>
        </div>
      </div>
    </div>
  );
}
