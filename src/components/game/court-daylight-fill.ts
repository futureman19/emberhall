import { lanternwoodInfluence } from "./lanternwood-art.ts";

export const COURT_DAYLIGHT_FILL_PEAK_INTENSITY = 16;
export const COURT_DAYLIGHT_CLOUD_ATTENUATION = 0.28;
export const COURT_DAYLIGHT_DAWN_START = 6.5;
export const COURT_DAYLIGHT_FULL_START = 8;
export const COURT_DAYLIGHT_FULL_END = 18;
export const COURT_DAYLIGHT_DUSK_END = 19.5;

const HOURS_PER_DAY = 24;

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export function courtDaylightRamp(hour: number): number {
  if (!Number.isFinite(hour)) return 0;
  const wrapped = ((hour % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY;
  if (wrapped <= COURT_DAYLIGHT_DAWN_START || wrapped >= COURT_DAYLIGHT_DUSK_END) return 0;
  if (wrapped >= COURT_DAYLIGHT_FULL_START && wrapped <= COURT_DAYLIGHT_FULL_END) return 1;
  if (wrapped < COURT_DAYLIGHT_FULL_START) {
    return smoothstep((wrapped - COURT_DAYLIGHT_DAWN_START) / (COURT_DAYLIGHT_FULL_START - COURT_DAYLIGHT_DAWN_START));
  }
  return 1 - smoothstep((wrapped - COURT_DAYLIGHT_FULL_END) / (COURT_DAYLIGHT_DUSK_END - COURT_DAYLIGHT_FULL_END));
}

export interface CourtDaylightFillInput {
  hour: number;
  px: number;
  pz: number;
  cloud: number;
  underground: boolean;
}

export function courtDaylightFillIntensity(input: CourtDaylightFillInput): number {
  const { hour, px, pz, cloud, underground } = input;
  if (underground) return 0;
  if (![hour, px, pz, cloud].every(Number.isFinite)) return 0;
  const clampedCloud = Math.min(1, Math.max(0, cloud));
  return COURT_DAYLIGHT_FILL_PEAK_INTENSITY
    * courtDaylightRamp(hour)
    * lanternwoodInfluence(px, pz)
    * (1 - clampedCloud * COURT_DAYLIGHT_CLOUD_ATTENUATION);
}
