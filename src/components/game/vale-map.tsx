import { useEffect, useRef, useState, type MouseEvent } from "react";
import { MAP, PLACES } from "@/game/atlas";
import type { BiomeW } from "@/game/biome";
import { createMinimapBiomeCache } from "./minimap-biome-cache";
import { getWorld } from "@/game/live";
import { commandWalk } from "@/game/player";
import { useGame } from "@/game/store";
import type { TileKind } from "@/game/types";
import { cn } from "@/lib/utils";

/** Zeverland-inspired cozy topographic palette: warm sunlit greens, clear waters, readable roads. */
const KIND_RGB: Record<TileKind, [number, number, number]> = {
  grass: [106, 138, 76],
  dirt: [148, 120, 84],
  cobble: [142, 136, 122],
  road: [198, 168, 122],
  tree: [74, 108, 64],
  rock: [118, 114, 104],
  water: [76, 128, 162],
  sand: [216, 198, 154],
  floor: [122, 100, 78],
  wall: [96, 88, 78],
  step: [158, 138, 112],
  pit: [38, 32, 28],
  snow: [228, 226, 218],
  marsh: [82, 106, 78],
};

const PIX = 512;
const BIOME_PIX = 256;
const minimapBiomeAt = createMinimapBiomeCache(MAP, BIOME_PIX);
const WALK_CAP = 48000;
const JUNGLE: [number, number, number] = [56, 102, 62];
const TAIGA: [number, number, number] = [68, 106, 94];

function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function colorAt(tx: number, ty: number, wgt: Readonly<BiomeW>): [number, number, number] {
  const w = getWorld();
  const t = w.tiles[ty]?.[tx];
  if (!t) return [24, 20, 16];
  let c = KIND_RGB[t.kind] ?? KIND_RGB.grass;
  if (t.kind === "grass" || t.kind === "tree" || t.kind === "dirt") {
    c = mix(c, JUNGLE, wgt.jungle * 0.48);
    c = mix(c, TAIGA, wgt.taiga * 0.45);
    c = mix(c, [232, 230, 222], wgt.tundra * 0.6);
    c = mix(c, [224, 206, 162], wgt.desert * 0.55);
    c = mix(c, [84, 112, 82], wgt.fen * 0.55);
  }
  const h = t.h ?? 0;
  // Soft topographic elevation bands
  const hShade = 0.9 + Math.min(0.22, h * 0.045);
  const right = w.tiles[ty]?.[Math.min(MAP - 1, tx + 1)];
  const down = w.tiles[Math.min(MAP - 1, ty + 1)]?.[tx];
  const isWater = t.kind === "water";
  const nearWater = !isWater && (right?.kind === "water" || down?.kind === "water");
  const nearLand = isWater && ((right && right.kind !== "water") || (down && down.kind !== "water"));
  if (nearWater) return [184, 170, 134]; // warm sandy shoreline rim
  if (nearLand) return [108, 164, 194]; // bright shallow water edge
  const contour = (right?.h ?? h) !== h || (down?.h ?? h) !== h ? 0.78 : 1;
  const f = hShade * contour;
  return [
    Math.max(0, Math.min(255, c[0] * f)),
    Math.max(0, Math.min(255, c[1] * f)),
    Math.max(0, Math.min(255, c[2] * f)),
  ];
}

function paint(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (canvas.width !== PIX) canvas.width = PIX;
  if (canvas.height !== PIX) canvas.height = PIX;
  const img = ctx.createImageData(PIX, PIX);
  const data = img.data;
  const step = MAP / PIX;
  for (let py = 0; py < PIX; py++) {
    for (let px = 0; px < PIX; px++) {
      const tx = Math.min(MAP - 1, Math.floor(px * step));
      const ty = Math.min(MAP - 1, Math.floor(py * step));
      const [r, g, b] = colorAt(tx, ty, minimapBiomeAt(px >> 1, py >> 1));
      const i = (py * PIX + px) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Stylized Zeverland vector overlay: miniature trees, mountain peaks, and road highlights
  const w = getWorld();
  const cell = 8;
  for (let py = cell; py < PIX - cell; py += cell) {
    for (let px = cell; px < PIX - cell; px += cell) {
      const tx = Math.min(MAP - 1, Math.floor(px * step));
      const ty = Math.min(MAP - 1, Math.floor(py * step));
      const t = w.tiles[ty]?.[tx];
      if (!t) continue;
      const j = hash2d(tx, ty);
      if (t.kind === "tree" && j > 0.35) {
        const ox = px + (j - 0.5) * 4;
        const oy = py + (hash2d(ty, tx) - 0.5) * 4;
        ctx.fillStyle = "rgba(38, 66, 36, 0.72)";
        ctx.beginPath();
        ctx.arc(ox, oy, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(128, 174, 92, 0.75)";
        ctx.beginPath();
        ctx.arc(ox - 0.7, oy - 0.8, 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else if ((t.kind === "rock" || t.kind === "snow") && (t.h ?? 0) >= 3 && j > 0.5) {
        ctx.strokeStyle = t.kind === "snow" ? "rgba(255,255,255,0.85)" : "rgba(65, 58, 50, 0.7)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px - 3, py + 2);
        ctx.lineTo(px, py - 2.5);
        ctx.lineTo(px + 3, py + 2);
        ctx.stroke();
      }
    }
  }

  // Subtle warm vignette around edges for cozy storybook depth
  const grad = ctx.createRadialGradient(PIX / 2, PIX / 2, PIX * 0.34, PIX / 2, PIX / 2, PIX * 0.72);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(22,16,10,0.28)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, PIX, PIX);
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

function ChartCanvas({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const landKey = useGame((s) => s.snap.landKey);
  useEffect(() => {
    if (ref.current) paint(ref.current);
  }, [landKey]);
  return (
    <canvas
      ref={ref}
      className={className}
      width={PIX}
      height={PIX}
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
          <span className="mx-auto block size-2 rounded-full border border-[#1a1410] bg-gold shadow-[0_0_6px_rgba(245,197,99,0.75)]" />
          {labels ? (
            <span className="mt-0.5 block whitespace-nowrap rounded bg-[#181410]/85 px-1 py-0.5 font-display text-[9px] leading-none text-amber-100 shadow">
              {p.name}
            </span>
          ) : null}
        </span>
      ))}
      {corpse ? (
        <span
          className="pointer-events-none absolute z-10 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-red-400 bg-red-950/80 shadow"
          style={{ left: `${(corpse.tx / MAP) * 100}%`, top: `${(corpse.ty / MAP) * 100}%` }}
        />
      ) : null}
      <span
        className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
        style={{ left: `${(x / MAP) * 100}%`, top: `${(z / MAP) * 100}%` }}
      >
        <span className="absolute -inset-1 rounded-full bg-amber-300/35" />
        <span className="relative block size-2.5 rounded-full border-2 border-white bg-amber-400 shadow-[0_0_8px_rgba(255,215,100,0.9)]" />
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
      <ChartCanvas className="pointer-events-none size-full" />
      <Marks />
    </div>
  );
}

export function ValeChart() {
  const x = useGame((s) => s.snap.youX);
  const z = useGame((s) => s.snap.youZ);
  const [zoom, setZoom] = useState<1 | 1.5 | 2>(1);
  const [showLabels, setShowLabels] = useState(true);
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-sm text-fg">Chart of the Vale</h2>
        <span className="rounded bg-[#241d17] px-2 py-0.5 text-[10px] text-amber-200/85 tabular-nums">
          {Math.round(x)}, {Math.round(z)}
        </span>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted">Tap anywhere on the map or pick a landmark below to walk there.</p>
      <div className="relative mt-3 overflow-hidden rounded-[var(--radius-md)] border-2 border-amber-900/70 bg-[#181410] shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
        <div
          data-vale-map="chart"
          className="relative w-full cursor-pointer overflow-hidden transition-transform duration-200"
          style={{ aspectRatio: "1 / 1", transform: `scale(${zoom})`, transformOrigin: `${(x / MAP) * 100}% ${(z / MAP) * 100}%` }}
          title="Tap the land to walk"
          onClick={onChartClick}
        >
          <ChartCanvas className="pointer-events-none size-full" />
          <Marks labels={showLabels} />
        </div>
        <span className="pointer-events-none absolute top-2 left-2 z-30 grid size-6 place-items-center rounded-full border border-amber-900/70 bg-[#191511]/90 font-display text-[10px] font-bold text-gold shadow">
          N
        </span>
        <div className="absolute right-2 bottom-2 z-30 flex items-center gap-1 rounded-[var(--radius-sm)] border border-amber-900/65 bg-[#191511]/90 p-1 shadow">
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={cn(
              "rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors",
              showLabels ? "bg-[#2d2318] text-gold" : "text-muted hover:text-fg",
            )}
          >
            Pins
          </button>
          {([1, 1.5, 2] as const).map((zLevel) => (
            <button
              key={zLevel}
              type="button"
              onClick={() => setZoom(zLevel)}
              className={cn(
                "rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums transition-colors",
                zoom === zLevel ? "bg-[#2d2318] text-gold" : "text-muted hover:text-fg",
              )}
            >
              {zLevel}×
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-1.5" aria-label="Named destinations">
        {PLACES.map((p) => {
          const dist = Math.round(Math.hypot(p.tx - x, p.ty - z));
          return (
            <button
              key={p.id}
              type="button"
              className="flex items-center justify-between gap-1 rounded-[var(--radius-sm)] border border-amber-900/50 bg-[#1f1914] px-2.5 py-2 text-left text-xs text-fg transition-colors hover:border-gold/70 hover:bg-[#2a2118]"
              title={p.blurb}
              onClick={() => walkTo(p.tx, p.ty)}
            >
              <span className="truncate font-medium">{p.name}</span>
              <span className="shrink-0 text-[10px] text-amber-200/70 tabular-nums">{dist}m</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
