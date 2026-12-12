import { sfxMuted } from "./vale-sfx";
import type { TileKind } from "./types";

let sharedCtx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined" || sfxMuted()) return null;
  if (!sharedCtx) {
    try {
      const Ctor = window.AudioContext;
      if (!Ctor) return null;
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx.state === "running" ? sharedCtx : null;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  const len = Math.floor(ctx.sampleRate * 0.4);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  noiseBuf = buf;
  return buf;
}

/** Surface-aware procedural footstep sound (grass swish, dirt crunch, stone tap, water splash). */
export function playFootstepSfx(surface: TileKind | undefined, sprint = false): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const vol = sprint ? 0.042 : 0.028;

    if (surface === "water" || surface === "marsh") {
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1100 + Math.random() * 400, now);
      filter.Q.value = 1.6;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol * 1.35, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    } else if (surface === "rock" || surface === "road" || surface === "cobble" || surface === "floor" || surface === "step") {
      filter.type = "highpass";
      filter.frequency.setValueAtTime(1800 + Math.random() * 500, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol * 1.1, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    } else if (surface === "dirt" || surface === "sand") {
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(650 + Math.random() * 240, now);
      filter.Q.value = 1.1;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    } else {
      // Grass / meadow swish
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1450 + Math.random() * 450, now);
      filter.Q.value = 0.85;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol * 0.9, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    }

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now, Math.random() * 0.12, 0.16);
  } catch {
    /* audio is a garnish */
  }
}

/** Gentle daytime songbird chirp or evening cricket pulse for living biome ambience. */
export function playBiomeAmbientCue(isNight: boolean): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    if (isNight) {
      // Soft evening cricket double-chirp
      const f = 3700 + Math.random() * 350;
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.008, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.008, now + 0.11);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    } else {
      // Distant meadow songbird trill
      const f0 = 1950 + Math.random() * 700;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.32, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.08, now + 0.19);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.012, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  } catch {
    /* audio is a garnish */
  }
}

/** Warm brass chime when discovering a new Vale landmark. */
export function playDiscoveryChime(): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.0001, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.028, now + i * 0.09 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.55);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.58);
    });
  } catch {
    /* audio is a garnish */
  }
}
