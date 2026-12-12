// The intro cinematic — full-screen story cards over the vale's art.
//
// Standalone by contract: no store imports, no save logic. The host wires
// boot order and calls onDone() when the tale finishes (or is skipped).
// look-lane Phase 3; art swaps to commissioned panels by filename only.

import { useCallback, useEffect, useRef, useState } from "react";
import { INTRO_BEATS, type IntroBeat } from "@/game/intro/beats";
import { sfxMuted } from "@/game/vale-sfx";

type Props = {
  onDone: () => void;
  beats?: IntroBeat[];
};

/** Tiny two-note chime — honors the shared work-sounds preference. */
function useChime() {
  const ctxRef = useRef<AudioContext | null>(null);
  const ensure = useCallback(() => {
    if (ctxRef.current) return ctxRef.current;
    try {
      const Ctor = window.AudioContext;
      ctxRef.current = Ctor ? new Ctor() : null;
    } catch {
      ctxRef.current = null;
    }
    return ctxRef.current;
  }, []);
  // The component owns its context — close it with the component.
  useEffect(
    () => () => {
      const ctx = ctxRef.current;
      ctxRef.current = null;
      if (ctx && ctx.state !== "closed") ctx.close().catch(() => {});
    },
    [],
  );
  const unlock = useCallback(() => {
    // Muted means no context at all — not even a suspended one.
    if (sfxMuted()) return;
    const ctx = ensure();
    // A suspended context stays silent forever unless a live gesture resumes it.
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  }, [ensure]);
  const chime = useCallback(() => {
    if (sfxMuted()) return;
    const ctx = ensure();
    if (!ctx) return;
    const emit = () => {
      try {
        const t0 = ctx.currentTime;
        [880, 1174.66].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.0001, t0 + i * 0.14);
          gain.gain.exponentialRampToValueAtTime(0.035, t0 + i * 0.14 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.14 + 0.5);
          osc.connect(gain).connect(ctx.destination);
          osc.start(t0 + i * 0.14);
          osc.stop(t0 + i * 0.14 + 0.55);
        });
      } catch {
        /* audio is a garnish, never a blocker */
      }
    };
    if (ctx.state === "suspended") {
      // advance/skip run inside a user gesture — resume is allowed here.
      ctx.resume().then(emit).catch(() => {});
      return;
    }
    if (ctx.state !== "running") return;
    emit();
  }, [ensure]);
  return { unlock, chime };
}

export function IntroCinematic({ onDone, beats = INTRO_BEATS }: Props) {
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const { unlock, chime } = useChime();
  const beat = beats[index]!;
  const last = index === beats.length - 1;

  // Preload every panel so cross-fades never stutter.
  useEffect(() => {
    for (const b of beats) {
      const img = new Image();
      img.src = b.art;
    }
  }, [beats]);

  // Clear the outgoing layer after its fade.
  useEffect(() => {
    if (leaving === null) return;
    const t = window.setTimeout(() => setLeaving(null), 700);
    return () => window.clearTimeout(t);
  }, [leaving]);

  const advance = useCallback(() => {
    unlock();
    if (last) {
      onDone();
      return;
    }
    chime();
    setLeaving(index);
    setIndex(index + 1);
  }, [unlock, last, onDone, chime, index]);

  const skip = useCallback(() => {
    unlock();
    onDone();
  }, [unlock, onDone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") skip();
      else if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") advance();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance, skip]);

  return (
    <div
      data-testid="intro-cinematic"
      className="fixed inset-0 z-[90] cursor-pointer select-none bg-black"
      onClick={advance}
      role="button"
      aria-label="Continue the story"
    >
      <style>{`
        @keyframes introDrift { from { transform: scale(1.02) translateX(-0.6%); } to { transform: scale(1.1) translateX(0.6%); } }
        @keyframes introFadeIn { from { opacity: 0; } to { opacity: 1; } }
        .intro-art { animation: introDrift 14s ease-in-out infinite alternate; }
        .intro-art.in { animation: introDrift 14s ease-in-out infinite alternate, introFadeIn 700ms ease-out both; }
        @media (prefers-reduced-motion: reduce) { .intro-art, .intro-art.in { animation: none; } }
      `}</style>

      {/* outgoing layer: stays visible while the new one fades in over it */}
      {leaving !== null && beats[leaving] && (
        <img
          key={`out-${leaving}`}
          src={beats[leaving]!.art}
          alt=""
          className="intro-art absolute inset-0 h-full w-full object-cover"
        />
      )}
      {/* current layer: drifts + fades in (re-mounts per beat via key) */}
      <img
        key={`in-${index}`}
        src={beat.art}
        alt=""
        className="intro-art in absolute inset-0 h-full w-full object-cover"
      />

      {/* legibility scrims + warm vignette */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_42%,rgba(14,10,7,0.72)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-2/5 bg-gradient-to-b from-[#140f0b]/85 via-[#140f0b]/35 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#140f0b]/92 via-[#140f0b]/45 to-transparent" />

      {/* ornate brass corner frame */}
      <div className="pointer-events-none absolute inset-3 rounded-lg border border-[#c9a36a]/30 md:inset-6">
        <span className="absolute -top-px -left-px h-4 w-4 rounded-tl-md border-t-2 border-l-2 border-[#e8b96a]/80" />
        <span className="absolute -top-px -right-px h-4 w-4 rounded-tr-md border-t-2 border-r-2 border-[#e8b96a]/80" />
        <span className="absolute -bottom-px -left-px h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-[#e8b96a]/80" />
        <span className="absolute -bottom-px -right-px h-4 w-4 rounded-br-md border-b-2 border-r-2 border-[#e8b96a]/80" />
      </div>

      {/* chapter header */}
      <div className="pointer-events-none absolute inset-x-0 top-[7%] flex flex-col items-center px-6 text-center md:top-[9%]">
        <div className="mb-2 flex items-center gap-3">
          <span className="h-px w-8 bg-gradient-to-r from-transparent to-[#c9a36a]/80" />
          <span className="font-display text-[11px] tracking-[0.32em] text-[#e8b96a] uppercase">
            Chronicle {index + 1} of {beats.length}
          </span>
          <span className="h-px w-8 bg-gradient-to-l from-transparent to-[#c9a36a]/80" />
        </div>
        <h2
          key={`t-${index}`}
          className="font-display text-3xl font-medium tracking-[0.06em] text-[#f5ebd6] drop-shadow-[0_3px_14px_rgba(0,0,0,0.95)] md:text-5xl"
        >
          {beat.title}
        </h2>
      </div>

      {/* oak-and-brass story plaque */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[13%] flex flex-col items-center gap-4 px-5 md:bottom-[12%]">
        {last && beat.cta && (
          <button
            data-testid="intro-cta"
            onClick={(e) => {
              e.stopPropagation();
              advance();
            }}
            className="pointer-events-auto rounded-md border-2 border-[#e8b96a] bg-gradient-to-b from-[#d8ad66] to-[#a97c38] px-8 py-3 font-display text-base font-semibold tracking-[0.12em] text-[#1c150e] uppercase shadow-[0_0_28px_rgba(232,185,106,0.42),inset_0_1px_0_rgba(255,244,214,0.6)] transition-transform hover:scale-[1.02] hover:brightness-105 active:scale-[0.99]"
          >
            {beat.cta}
          </button>
        )}
        <div className="w-full max-w-2xl rounded-lg border border-[#c9a36a]/45 bg-[#1b1612]/82 px-6 py-4 shadow-[0_14px_40px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,224,168,0.12)] backdrop-blur-sm">
          <p
            key={`x-${index}`}
            className="text-center font-serif text-base leading-relaxed text-[#f2ead9] md:text-lg"
          >
            {beat.text}
          </p>
        </div>
      </div>

      {/* progress pips + advance hint */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[4.5%] flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-2">
          {beats.map((b, i) => (
            <span
              key={b.id}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === index
                  ? "w-7 bg-[#e8b96a] shadow-[0_0_10px_rgba(232,185,106,0.65)]"
                  : i < index
                    ? "w-2 bg-[#c9a36a]/70"
                    : "w-2 bg-[#ece6d8]/30"
              }`}
            />
          ))}
        </div>
        {!last && (
          <span className="text-[11px] tracking-[0.18em] text-[#d6ccb8]/70 uppercase">
            Click or press Space to continue
          </span>
        )}
      </div>

      {/* skip */}
      <button
        data-testid="intro-skip"
        onClick={(e) => {
          e.stopPropagation();
          skip();
        }}
        className="absolute top-6 right-6 rounded-md border border-[#c9a36a]/45 bg-[#1b1612]/78 px-4 py-1.5 font-display text-xs tracking-[0.2em] text-[#e7dcc6] uppercase backdrop-blur-sm transition-colors hover:border-[#e8b96a] hover:bg-[#2a221b]/90 hover:text-[#fff6e3] md:top-9 md:right-9"
      >
        Skip
      </button>
    </div>
  );
}
