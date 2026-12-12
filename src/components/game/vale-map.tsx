import { useEffect, useRef, useState, type MouseEvent } from "react";
import { X } from "lucide-react";
import { MAP, PLACES } from "@/game/atlas";
import type { BiomeW } from "@/game/biome";
import { createMinimapBiomeCache } from "./minimap-biome-cache";
import { getWorld } from "@/game/live";
import { commandWalk } from "@/game/player";
import { useGame } from "@/game/store";
import type { TileKind } from "@/game/types";
import { HUD_ACTION_ICON } from "@/components/game/rpg-icon-map";
import { usePanelA11y } from "@/components/game/use-panel-a11y";
import { cn } from "@/lib/utils";

/** Zeverland-inspired cozy topographic palette: warm sunlit greens, clear waters, sandstone roads. */
const KIND_RGB: Record<TileKind, [number, number, number]> = {
  grass: [124, 162, 86],
  dirt: [164, 134, 96],
  cobble: [152, 146, 132],
  road: [218, 190, 142],
  tree: [92, 132, 74],
  rock: [134, 128, 118],
  water: [78, 144, 184],
  sand: [226, 208, 162],
  floor: [134, 110, 86],
  wall: [104, 96, 86],
  step: [176, 152, 122],
  pit: [44, 38, 32],
  snow: [236, 236, 230],
  marsh: [92, 124, 88],
};

const BIOME_PIX = 256;
const minimapBiomeAt = createMinimapBiomeCache(MAP, BIOME_PIX);
const WALK_CAP = 48000;
const JUNGLE: [number, number, number] = [66, 118, 70];
const TAIGA: [number, number, number] = [76, 118, 108];

function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function baseColorAt(tx: number, ty: number, wgt: Readonly<BiomeW>): [number, number, number] {
  const w = getWorld();
  const t = w.tiles[ty]?.[tx];
  if (!t) return [24, 20, 16];
  let c = KIND_RGB[t.kind] ?? KIND_RGB.grass;
  if (t.kind === "grass" || t.kind === "tree" || t.kind === "dirt") {
    c = mix(c, JUNGLE, wgt.jungle * 0.45);
    c = mix(c, TAIGA, wgt.taiga * 0.48);
    c = mix(c, [234, 234, 228], wgt.tundra * 0.62);
    c = mix(c, [226, 208, 162], wgt.desert * 0.58);
    c = mix(c, [92, 124, 88], wgt.fen * 0.58);
  }
  const h = t.h ?? 0;
  const hShade = 0.91 + Math.min(0.22, h * 0.045);
  return [
    Math.max(0, Math.min(255, c[0] * hShade)),
    Math.max(0, Math.min(255, c[1] * hShade)),
    Math.max(0, Math.min(255, c[2] * hShade)),
  ];
}

function paintTopographic(canvas: HTMLCanvasElement, size: number, illustrated: boolean) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (canvas.width !== size) canvas.width = size;
  if (canvas.height !== size) canvas.height = size;

  const w = getWorld();
  const baseRes = 128;
  const off = document.createElement("canvas");
  off.width = baseRes;
  off.height = baseRes;
  const octx = off.getContext("2d");
  if (!octx) return;
  const img = octx.createImageData(baseRes, baseRes);
  const data = img.data;
  const bStep = MAP / baseRes;
  for (let py = 0; py < baseRes; py++) {
    for (let px = 0; px < baseRes; px++) {
      const tx = Math.min(MAP - 1, Math.floor(px * bStep));
      const ty = Math.min(MAP - 1, Math.floor(py * bStep));
      const [r, g, b] = baseColorAt(tx, ty, minimapBiomeAt(px * 2, py * 2));
      const i = (py * baseRes + px) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(off, 0, 0, size, size);

  const grid = illustrated ? 96 : 64;
  const cellPx = size / grid;
  const tileStep = MAP / grid;

  ctx.lineCap = "round";
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const tx = Math.min(MAP - 1, Math.floor(gx * tileStep));
      const ty = Math.min(MAP - 1, Math.floor(gy * tileStep));
      const t = w.tiles[ty]?.[tx];
      if (!t) continue;
      const right = w.tiles[ty]?.[Math.min(MAP - 1, Math.floor((gx + 1) * tileStep))];
      const down = w.tiles[Math.min(MAP - 1, Math.floor((gy + 1) * tileStep))]?.[tx];
      const cx = (gx + 0.5) * cellPx;
      const cy = (gy + 0.5) * cellPx;

      if (t.kind === "water") {
        if ((right && right.kind !== "water") || (down && down.kind !== "water")) {
          ctx.fillStyle = "rgba(145, 206, 232, 0.72)";
          ctx.beginPath();
          ctx.arc(cx, cy, cellPx * 0.75, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (right?.kind === "water" || down?.kind === "water") {
        ctx.fillStyle = "rgba(222, 204, 158, 0.78)";
        ctx.beginPath();
        ctx.arc(cx, cy, cellPx * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }

      const h = t.h ?? 0;
      if ((right && (right.h ?? 0) !== h) || (down && (down.h ?? 0) !== h)) {
        ctx.fillStyle = "rgba(52, 42, 28, 0.24)";
        ctx.fillRect(gx * cellPx, gy * cellPx, cellPx, cellPx * 0.55);
      }

      if (t.kind === "road" || t.kind === "cobble") {
        ctx.fillStyle = "rgba(120, 92, 58, 0.45)";
        ctx.beginPath();
        ctx.arc(cx, cy, cellPx * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#e6cfa0";
        ctx.beginPath();
        ctx.arc(cx, cy, cellPx * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  if (illustrated) {
    const iconStep = 28;
    for (let py = iconStep; py < size - iconStep; py += iconStep) {
      for (let px = iconStep; px < size - iconStep; px += iconStep) {
        const tx = Math.min(MAP - 1, Math.floor((px / size) * MAP));
        const ty = Math.min(MAP - 1, Math.floor((py / size) * MAP));
        const t = w.tiles[ty]?.[tx];
        if (!t) continue;
        const j = hash2d(tx, ty);
        const ox = px + (j - 0.5) * 14;
        const oy = py + (hash2d(ty, tx) - 0.5) * 14;
        const wgt = minimapBiomeAt(
          Math.min(255, Math.floor((px / size) * 255)),
          Math.min(255, Math.floor((py / size) * 255)),
        );

        if (t.kind === "tree" && j > 0.22) {
          if (wgt.taiga > 0.35 || wgt.tundra > 0.25) {
            ctx.fillStyle = "rgba(28, 52, 42, 0.45)";
            ctx.beginPath();
            ctx.ellipse(ox, oy + 5, 5.5, 2.2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#2f5f4d";
            ctx.beginPath();
            ctx.moveTo(ox, oy - 9);
            ctx.lineTo(ox - 6, oy + 4);
            ctx.lineTo(ox + 6, oy + 4);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = "#4b8a6f";
            ctx.beginPath();
            ctx.moveTo(ox, oy - 9);
            ctx.lineTo(ox - 1.5, oy + 4);
            ctx.lineTo(ox + 5, oy + 4);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillStyle = "rgba(32, 48, 22, 0.38)";
            ctx.beginPath();
            ctx.ellipse(ox + 1, oy + 4.5, 6.5, 3, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#477538";
            ctx.beginPath();
            ctx.arc(ox, oy, 6.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#7cb855";
            ctx.beginPath();
            ctx.arc(ox - 1.8, oy - 1.8, 3.6, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if ((t.kind === "rock" || t.kind === "snow") && (t.h ?? 0) >= 2 && j > 0.35) {
          ctx.fillStyle = t.kind === "snow" ? "#d9ddd6" : "#8f887d";
          ctx.beginPath();
          ctx.moveTo(ox, oy - 10);
          ctx.lineTo(ox - 9, oy + 5);
          ctx.lineTo(ox + 9, oy + 5);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = t.kind === "snow" ? "#ffffff" : "#b8b0a2";
          ctx.beginPath();
          ctx.moveTo(ox, oy - 10);
          ctx.lineTo(ox - 3.5, oy - 2);
          ctx.lineTo(ox + 4, oy - 1);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.36, size / 2, size / 2, size * 0.72);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(20,14,8,0.28)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
}

function tileFromEvent(el: HTMLElement, clientX: number, clientY: number) {
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return null;
  const tx = Math.round(((clientX - r.left) / r.width) * MAP);
  const ty = Math.round(((clientY - r.top) / r.height) * MAP);
  return {
    tx: Math.max(0, Math.min(MAP - 1, tx)),
    ty: Math.max(0, Math.min(MAP - 1, ty)),
  };
}

function nearPlace(tx: number, ty: number, r = 36) {
  let best = null as (typeof PLACES)[number] | null;
  let d = r;
  for (const p of PLACES) {
    const dd = Math.hypot(p.tx - tx, p.ty - ty);
    if (dd < d) {
      d = dd;
      best = p;
    }
  }
  return best;
}

function walkTo(tx: number, ty: number) {
  const place = nearPlace(tx, ty);
  const err = commandWalk(getWorld(), place?.tx ?? tx, place?.ty ?? ty, WALK_CAP);
  if (err) useGame.getState().flash(err);
}

function ChartCanvas({ className, size, illustrated }: { className?: string; size: number; illustrated: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const landKey = useGame((s) => s.snap.landKey);
  useEffect(() => {
    if (ref.current) paintTopographic(ref.current, size, illustrated);
  }, [landKey, size, illustrated]);
  return (
    <canvas
      ref={ref}
      className={className}
      width={size}
      height={size}
      aria-hidden
    />
  );
}

function Marks({ labels }: { labels?: boolean }) {
  const x = useGame((s) => s.snap.youX);
  const z = useGame((s) => s.snap.youZ);
  const corpse = useGame((s) => s.snap.player?.corpseAt ?? null);
  return (
    <>
      {PLACES.map((p) => (
        <span
          key={p.id}
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${(p.tx / MAP) * 100}%`, top: `${(p.ty / MAP) * 100}%` }}
        >
          {labels ? (
            <span className="flex items-center gap-1 rounded-full border border-amber-700/80 bg-[#1d1712]/92 px-2 py-0.5 shadow-[0_3px_10px_rgba(0,0,0,0.55)]">
              <span className="size-2 shrink-0 rounded-full bg-gold shadow-[0_0_6px_rgba(245,197,99,0.9)]" />
              <span className="whitespace-nowrap font-display text-[11px] font-medium leading-none text-amber-100">
                {p.name}
              </span>
            </span>
          ) : (
            <span className="block size-2 rounded-full border border-[#1a1410] bg-gold shadow-[0_0_6px_rgba(245,197,99,0.8)]" />
          )}
        </span>
      ))}
      {corpse ? (
        <span
          className="pointer-events-none absolute z-10 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-red-400 bg-red-950/90 shadow"
          style={{ left: `${(corpse.tx / MAP) * 100}%`, top: `${(corpse.ty / MAP) * 100}%` }}
        />
      ) : null}
      <span
        className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
        style={{ left: `${(x / MAP) * 100}%`, top: `${(z / MAP) * 100}%` }}
      >
        <span className="absolute -inset-1.5 rounded-full bg-amber-300/35" />
        <span className="relative block size-3 rounded-full border-2 border-white bg-amber-400 shadow-[0_0_10px_rgba(255,215,100,0.95)]" />
      </span>
    </>
  );
}

function onChartClick(e: MouseEvent<HTMLDivElement>) {
  const tile = tileFromEvent(e.currentTarget, e.clientX, e.clientY);
  if (!tile) return;
  walkTo(tile.tx, tile.ty);
}

export function MiniVale() {
  return (
    <div
      data-vale-map="mini"
      className="relative size-full cursor-pointer overflow-hidden bg-[#181410]"
      title="Tap the land to walk"
      onClick={onChartClick}
    >
      <ChartCanvas className="pointer-events-none size-full" size={256} illustrated={false} />
      <Marks />
    </div>
  );
}

export function ValeChart({ onClose }: { onClose?: () => void }) {
  const close = onClose ?? (() => useGame.getState().setPanel("none"));
  const ref = usePanelA11y<HTMLDivElement>(close);
  const x = useGame((s) => s.snap.youX);
  const z = useGame((s) => s.snap.youZ);
  const [zoom, setZoom] = useState<1 | 1.5 | 2>(1);
  const [showLabels, setShowLabels] = useState(true);

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs md:p-6"
      onClick={close}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-label="The chart of the vale"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-[var(--radius-lg)] border-2 border-amber-900/75 bg-[#191511]/96 shadow-[0_20px_60px_rgba(0,0,0,0.75)] outline-none"
      >
        <div className="flex items-center justify-between gap-3 border-b border-amber-900/55 bg-[#1e1813] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <img src={HUD_ACTION_ICON.worldmap} alt="" aria-hidden draggable={false} className="size-6 object-contain" />
            <h2 className="font-display text-base text-amber-100">Chart of the Vale</h2>
            <span className="rounded bg-[#2b2219] px-2 py-0.5 text-[11px] text-amber-200/85 tabular-nums">
              {Math.round(x)}, {Math.round(z)}
            </span>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close map"
            className="grid size-8 place-items-center rounded-[var(--radius-xs)] border border-amber-900/60 bg-[#251e18] text-amber-100/80 transition-colors hover:border-gold/70 hover:text-gold"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 md:grid-cols-[minmax(0,1fr)_15rem] md:items-start">
          <div className="relative aspect-square w-full max-w-[640px] shrink-0 overflow-hidden rounded-[var(--radius-md)] border-2 border-amber-900/70 bg-[#14110e] shadow-inner md:mx-auto">
            <div
              data-vale-map="chart"
              className="relative size-full cursor-pointer overflow-hidden transition-transform duration-200"
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: `${(x / MAP) * 100}% ${(z / MAP) * 100}%`,
              }}
              title="Tap the land to walk"
              onClick={onChartClick}
            >
              <ChartCanvas className="pointer-events-none size-full" size={1024} illustrated />
              <Marks labels={showLabels} />
            </div>

            <div className="pointer-events-none absolute top-3 left-3 z-30 grid size-9 place-items-center rounded-full border-2 border-amber-800/80 bg-[#191511]/92 font-display text-xs font-bold text-gold shadow-lg">
              N
            </div>

            <div className="absolute right-3 bottom-3 z-30 flex items-center gap-1 rounded-[var(--radius-md)] border border-amber-900/70 bg-[#191511]/92 p-1 shadow-lg">
              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                className={cn(
                  "rounded px-2 py-1 text-xs font-medium transition-colors",
                  showLabels ? "bg-[#2d2318] text-gold" : "text-muted hover:text-fg",
                )}
              >
                Pins
              </button>
              <span className="h-4 w-px bg-amber-900/60" aria-hidden />
              {([1, 1.5, 2] as const).map((zLevel) => (
                <button
                  key={zLevel}
                  type="button"
                  onClick={() => setZoom(zLevel)}
                  className={cn(
                    "rounded px-2 py-1 text-xs font-medium tabular-nums transition-colors",
                    zoom === zLevel ? "bg-[#2d2318] text-gold" : "text-muted hover:text-fg",
                  )}
                >
                  {zLevel}×
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <p className="font-display text-xs tracking-wider text-amber-200/80 uppercase">Regions &amp; Fast-Walk</p>
            <p className="text-[11px] leading-relaxed text-muted">Tap anywhere on the map or pick a landmark to walk there.</p>
            <div className="grid grid-cols-2 gap-1.5 md:grid-cols-1" aria-label="Named destinations">
              {PLACES.map((p) => {
                const dist = Math.round(Math.hypot(p.tx - x, p.ty - z));
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-amber-900/50 bg-[#221b15] px-3 py-2 text-left text-xs text-fg transition-colors hover:border-gold/75 hover:bg-[#2d2318]"
                    title={p.blurb}
                    onClick={() => {
                      walkTo(p.tx, p.ty);
                      close();
                    }}
                  >
                    <span className="truncate font-medium">{p.name}</span>
                    <span className="shrink-0 rounded bg-[#181410] px-1.5 py-0.5 text-[10px] text-amber-200/80 tabular-nums">
                      {dist}m
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
