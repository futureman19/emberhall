// 3-Season cycle (Spring -> Fall -> Winter) for Emberhall's vale.
// Cycles naturally every 6 in-game days (144 hours), with an optional manual
// override so players or QA can preview any season immediately.

export type Season = "spring" | "fall" | "winter";

export const SEASONS: readonly Season[] = ["spring", "fall", "winter"];
export const HOURS_PER_SEASON = 24 * 6;

export const SEASON_LABEL: Record<Season, string> = {
  spring: "Spring",
  fall: "Fall",
  winter: "Winter",
};

export const SEASON_GROUND_COLOR: Record<Season, string> = {
  spring: "#ffffff",
  fall: "#e6cc9e",
  winter: "#dce7f0",
};

let override: Season | null = null;
const listeners = new Set<() => void>();

export function seasonForHour(hour: number): Season {
  if (override) return override;
  const idx = Math.floor(Math.max(0, hour) / HOURS_PER_SEASON) % SEASONS.length;
  return SEASONS[idx] ?? "spring";
}

export function getSeasonOverride(): Season | null {
  return override;
}

export function setSeasonOverride(next: Season | null): void {
  if (override === next) return;
  override = next;
  for (const fn of listeners) fn();
}

export function cycleSeasonOverride(currentHour: number): Season {
  const cur = seasonForHour(currentHour);
  const idx = SEASONS.indexOf(cur);
  const next = SEASONS[(idx + 1) % SEASONS.length]!;
  setSeasonOverride(next);
  return next;
}

export function subscribeSeason(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
