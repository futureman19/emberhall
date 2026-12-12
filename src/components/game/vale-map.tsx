import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Castle, Flag, House, Skull, Trees, LocateFixed, Footprints, X } from "lucide-react";
import { MAP, PLACES } from "@/game/atlas";
import type { BiomeW } from "@/game/biome";
import { createMinimapBiomeCache } from "./minimap-biome-cache";
import { getWorld } from "@/game/live";
import { playerHouse } from "@/game/house";
import { ItemIcon } from "./item-icon";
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

function mix(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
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
  const slope = (w.tiles[ty - 1]?.[tx]?.h ?? h) + (w.tiles[ty]?.[tx - 1]?.h ?? h) - 2 * h;
  const hShade = 0.94 + Math.min(0.18, h * 0.04) - Math.max(-0.15, Math.min(0.15, slope * 0.075));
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
  const baseRes = illustrated ? 512 : 256;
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
      const [r, g, b] = baseColorAt(
        tx,
        ty,
        minimapBiomeAt(
          Math.floor((px * BIOME_PIX) / baseRes),
          Math.floor((py * BIOME_PIX) / baseRes),
        ),
      );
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

  // Trace at tile scale, independent of the lower resolution biome sampler.
  const scale = size / MAP;
  const coast = new Path2D();
  const roads = new Path2D();
  for (let y = 0; y < MAP; y++) {
    const row = w.tiles[y];
    if (!row) continue;
    const next = w.tiles[y + 1];
    for (let x = 0; x < MAP; x++) {
      const tile = row[x];
      if (!tile) continue;
      const wet = tile.kind === "water";
      if (row[x + 1] && wet !== (row[x + 1].kind === "water")) {
        coast.moveTo(x + 1, y);
        coast.lineTo(x + 1, y + 1);
      }
      if (next?.[x] && wet !== (next[x].kind === "water")) {
        coast.moveTo(x, y + 1);
        coast.lineTo(x + 1, y + 1);
      }
      if (tile.kind === "road" || tile.kind === "cobble") roads.rect(x, y, 1, 1);
    }
  }
  ctx.save();
  ctx.scale(scale, scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#21556599";
  ctx.lineWidth = 5;
  ctx.stroke(coast);
  ctx.strokeStyle = "#fff0bd";
  ctx.lineWidth = 2;
  ctx.stroke(coast);
  ctx.strokeStyle = "#734a32";
  ctx.lineWidth = 3.5;
  ctx.stroke(roads);
  ctx.fillStyle = ctx.strokeStyle = "#ffdf9a";
  ctx.lineWidth = 1.4;
  ctx.stroke(roads);
  ctx.fill(roads);
  ctx.restore();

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

  if (illustrated) {
    ctx.strokeStyle = "#49301444";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let n = 1; n < 8; n++) {
      const d = (n * size) / 8 + 0.5;
      ctx.moveTo(d, 0);
      ctx.lineTo(d, size);
      ctx.moveTo(0, d);
      ctx.lineTo(size, d);
    }
    ctx.stroke();
  }
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.36,
    size / 2,
    size / 2,
    size * 0.72,
  );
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

function ChartCanvas({
  className,
  size,
  illustrated,
}: {
  className?: string;
  size: number;
  illustrated: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const landKey = useGame((s) => s.snap.landKey);
  useEffect(() => {
    if (ref.current) paintTopographic(ref.current, size, illustrated);
  }, [landKey, size, illustrated]);
  return <canvas ref={ref} className={className} width={size} height={size} aria-hidden />;
}

const layers = {
  Towns: { icon: Castle, color: "#a85a42" },
  Landmarks: { icon: Flag, color: "#405e70" },
  Dungeons: { icon: Skull, color: "#633d58" },
  Resources: { icon: Trees, color: "#42603a" },
  House: { icon: House, color: "#925b19" },
};
type Layer = keyof typeof layers;
type Pin = {
  id: string;
  name: string;
  tx: number;
  ty: number;
  layer: Layer;
  type: string;
  blurb: string;
};
const places: Pin[] = PLACES.map((p) => ({
  ...p,
  layer:
    p.kind === "town"
      ? "Towns"
      : p.id === "greybarrow"
        ? "Dungeons"
        : p.kind === "woods" || p.kind === "mine"
          ? "Resources"
          : "Landmarks",
  type: p.id === "greybarrow" ? "Dungeon" : p.kind[0].toUpperCase() + p.kind.slice(1),
}));

function bearing(pin: Pin, x: number, z: number) {
  const dx = pin.tx - x,
    dz = pin.ty - z;
  const distance = Math.round(Math.hypot(dx, dz));
  const sector = Math.round((Math.atan2(dx, -dz) * 4) / Math.PI);
  return distance
    ? `${distance}m ${["N", "NE", "E", "SE", "S", "SW", "W", "NW"][(sector + 8) % 8]}`
    : "Here";
}

function position(x: number, z: number) {
  return { left: `${(100 * x) / MAP}%`, top: `${(100 * z) / MAP}%` };
}

function Heading({ mini = false, zoom = 1 }: { mini?: boolean; zoom?: number }) {
  const x = useGame((s) => s.snap.youX);
  const z = useGame((s) => s.snap.youZ);
  const facing = useGame((s) => s.snap.people.find((p) => p.isPlayer)?.facing ?? 0);
  const corpse = useGame((s) => s.snap.player?.corpseAt);
  return (
    <>
      {corpse && (
        <span
          aria-label="Fallen body"
          role="img"
          className="pointer-events-none absolute z-10 size-3 -translate-1/2 rounded-full border-2 border-red-400 bg-red-950"
          style={{ ...position(corpse.tx, corpse.ty), transform: `scale(${1 / zoom})` }}
        />
      )}
      <svg
        role="img"
        aria-label="Your heading"
        viewBox="0 0 28 28"
        className={cn(
          "pointer-events-none absolute z-20 -translate-1/2 drop-shadow-md",
          mini ? "size-4" : "size-5 md:size-7",
        )}
        style={{
          ...position(x, z),
          transform: `rotate(${Math.PI - facing}rad) scale(${1 / zoom})`,
        }}
      >
        <circle cx="14" cy="14" r="13" fill="#51341bbb" stroke="#ffd58a" />
        <path
          d="M14 2L24 24L14 19L4 24Z"
          fill="#ffba37"
          stroke="#fff9d7"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M14 6V18L21 21Z" fill="#bb5626" />
      </svg>
    </>
  );
}

function Compass() {
  return (
    <svg
      aria-hidden
      viewBox="-32 -42 64 74"
      className="pointer-events-none absolute right-2 top-2 w-[10%] min-w-9 max-w-16 drop-shadow-md"
    >
      <circle r="23" fill="#392b20d9" stroke="#f1cb80" strokeWidth="2" />
      <circle r="18" fill="none" stroke="#c9a36a" strokeDasharray="1 2" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((n) => (
        <g key={n} transform={`rotate(${n}) scale(${n % 90 ? 0.5 : 1})`}>
          <path d="M0 -30L6 0H-6Z" fill={n === 0 ? "#dd6641" : "#fbe6aa"} />
          <path d="M0 -30L6 0H0Z" fill="#754525" />
        </g>
      ))}
      <circle r="4" fill="#ffc75e" stroke="#5d3418" />
      <text
        y="-30"
        textAnchor="middle"
        fontSize="15"
        fontWeight="bold"
        fill="#fff0ba"
        stroke="#422716"
        strokeWidth="3"
        paintOrder="stroke"
      >
        N
      </text>
    </svg>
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
      <ChartCanvas className="pointer-events-none size-full" size={512} illustrated={false} />
      {places.map((p) => (
        <span
          key={p.id}
          className="pointer-events-none absolute size-1 -translate-1/2 rounded-full border border-[#352419] bg-[#ffda89]"
          style={position(p.tx, p.ty)}
        />
      ))}
      <Heading mini />
    </div>
  );
}

export function ValeChart({ onClose }: { onClose?: () => void }) {
  const close = onClose ?? (() => useGame.getState().setPanel("none"));
  const ref = usePanelA11y<HTMLDivElement>(close);
  const x = useGame((s) => s.snap.youX);
  const z = useGame((s) => s.snap.youZ);
  const [zoom, setZoom] = useState(1);
  const [hidden, setHidden] = useState<Layer[]>([]);
  const [selected, setSelected] = useState("");
  const [hover, setHover] = useState("");
  const house = useGame((s) => (s.snap.player ? playerHouse(getWorld()) : null));
  const pins = house
    ? [
        ...places,
        {
          id: house.id,
          tx: house.tx,
          ty: house.ty,
          name: "Your house",
          layer: "House" as const,
          type: "Player house",
          blurb: "Your kept house",
        },
      ]
    : places;
  const visible = pins.filter((p) => !hidden.includes(p.layer));
  const chosen = visible.find((p) => p.id === selected);
  const active = visible.find((p) => p.id === hover) ?? chosen;
  // Keep the full chart within its frame even when focusing near the edge.
  const offset = (coord: number) => Math.max(0, Math.min(zoom - 1, (coord / MAP) * zoom - 0.5));
  const left = offset(chosen?.tx ?? x),
    top = offset(chosen?.ty ?? z);
  function travel(pin: Pin) {
    const err = commandWalk(getWorld(), pin.tx, pin.ty, WALK_CAP);
    if (err) useGame.getState().flash(err);
    close();
  }
  const control =
    "flex min-h-9 items-center justify-center gap-1 rounded border border-[#89633e] bg-[#30251c] px-2 text-xs text-amber-100 hover:border-[#ffd885] focus-visible:outline-amber-200 aria-pressed:bg-[#674526] aria-pressed:border-[#d8b376]";
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 grid place-items-center bg-[#1e1915]/65 p-2 backdrop-blur-xs"
      onClick={close}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-label="The chart of the vale"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[96dvh] w-full max-w-[940px] flex-col overflow-hidden rounded-xl border-2 border-[#c9a36a] bg-[#26211c] text-amber-100 shadow-2xl outline-none md:w-[min(96vw,calc(95dvh+124px))]"
      >
        <header className="flex items-center gap-2 border-b border-[#976c41] bg-gradient-to-b from-[#513726] to-[#291e17] px-3 py-2 shadow-inner">
          <img src={HUD_ACTION_ICON.worldmap} alt="" className="size-8" />
          <h2 className="font-display text-base md:text-xl">Chart of the Vale</h2>
          <span className="ml-auto text-xs tabular-nums text-[#efc78a]">
            {Math.round(x)}, {Math.round(z)}
          </span>
          <button type="button" className={control} aria-label="Close map" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <div className="grid min-h-0 grid-cols-1 gap-3 overflow-y-auto p-3 md:grid-cols-[minmax(0,1fr)_250px]">
          <div className="min-w-0">
            <div className="relative rounded-lg border border-[#936437] bg-[repeating-linear-gradient(4deg,#54341e_0px,#70472a_3px,#49301f_5px)] p-2 shadow-inner">
              <div className="relative aspect-square overflow-hidden border-2 border-[#e4be7f] bg-[#1e1915] shadow-[0_0_0_2px_#281b13]">
                <div
                  data-vale-map="chart"
                  className="relative size-full origin-top-left cursor-crosshair motion-safe:transition-transform motion-safe:duration-200"
                  style={{ transform: `translate(${-left * 100}%,${-top * 100}%) scale(${zoom})` }}
                  onClick={onChartClick}
                >
                  <ChartCanvas className="pointer-events-none size-full" size={1024} illustrated />
                  {visible.map((p) => {
                    const layer = layers[p.layer];
                    const px = (p.tx / MAP) * zoom - left,
                      py = (p.ty / MAP) * zoom - top;
                    if (px < 0 || px > 1 || py < 0 || py > 1) return null;
                    return (
                      <button
                        type="button"
                        key={p.id}
                        aria-label={`${p.name}, ${p.type}, ${bearing(p, x, z)}`}
                        aria-pressed={selected === p.id}
                        className="absolute grid size-6 min-h-0! min-w-0! -translate-1/2 cursor-pointer place-items-center rounded-full text-[#fff3c9] hover:z-30 focus-visible:z-30 md:size-7"
                        style={{
                          ...position(p.tx, p.ty),

                          transform: `scale(${1 / zoom})`,
                        }}
                        onMouseEnter={() => setHover(p.id)}
                        onMouseLeave={() => setHover("")}
                        onFocus={() => setHover(p.id)}
                        onBlur={() => setHover("")}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected(p.id);
                        }}
                      >
                        <span
                          className={cn(
                            "grid size-full place-items-center rounded-full border border-[#ffe4a1] shadow-[0_1px_3px_1px_#322115aa]",
                            zoom === 1 && "max-md:size-[18px]",
                            active === p && "outline-2 outline-[#fff1ae]",
                          )}
                          style={{ backgroundColor: layer.color }}
                        >
                          <layer.icon className="size-3 md:size-4" />
                        </span>
                      </button>
                    );
                  })}
                  <Heading zoom={zoom} />
                </div>
                <Compass />
              </div>
              {["left-0 top-0", "right-0 top-0", "left-0 bottom-0", "right-0 bottom-0"].map((c) => (
                <i
                  key={c}
                  aria-hidden
                  className={cn(
                    "pointer-events-none absolute size-3 rounded-full border border-[#604022] bg-radial from-[#fff1ad] to-[#976228] shadow",
                    c,
                  )}
                />
              ))}
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <button
                type="button"
                className={control}
                onClick={() => {
                  setSelected("");
                  setHover("");
                  setZoom(2);
                }}
              >
                <LocateFixed size={16} /> Find me
              </button>
              <div className="ml-auto flex gap-1">
                {[1, 1.5, 2].map((n) => (
                  <button
                    type="button"
                    key={n}
                    className={cn(control, "min-w-10")}
                    aria-pressed={zoom === n}
                    onClick={() => setZoom(n)}
                  >
                    {n}×
                  </button>
                ))}
              </div>
            </div>
            <div
              role="status"
              className="mt-2 flex min-h-14 items-center justify-between gap-1 rounded border border-[#735332] bg-[#1e1915] px-3 text-xs text-[#ebce9f]"
            >
              {active ? (
                <>
                  <div>
                    <strong className="block font-display text-sm text-amber-100">
                      {active.name}
                    </strong>
                    {active.type} · {bearing(active, x, z)}
                  </div>
                  {active === chosen && (
                    <button type="button" className={control} onClick={() => travel(active)}>
                      <Footprints size={15} /> Walk
                    </button>
                  )}
                </>
              ) : (
                "Select a pin for details or tap the land to walk."
              )}
            </div>
          </div>
          <aside className="flex min-h-0 flex-col gap-2 md:relative">
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Map legend">
              {(Object.keys(layers) as Layer[])
                .filter((k) => k !== "House" || house)
                .map((k) => {
                  const { icon: Icon, color } = layers[k];
                  const off = hidden.includes(k);
                  return (
                    <button
                      type="button"
                      key={k}
                      aria-pressed={!off}
                      className={cn(control, "flex-auto", off && "opacity-65 line-through")}
                      onClick={() => {
                        setHidden(off ? hidden.filter((l) => l !== k) : [...hidden, k]);
                        if (chosen?.layer === k) setSelected("");
                        setHover("");
                      }}
                    >
                      <Icon
                        size={19}
                        className="rounded-full p-0.5"
                        style={{ backgroundColor: color }}
                      />
                      {k === "House" ? "Player house" : k}
                    </button>
                  );
                })}
            </div>
            <h3 className="mt-1 border-b border-[#755336] pb-1 font-display text-sm tracking-wide text-[#ecc689]">
              Fast-walk destinations
            </h3>
            <div className="relative md:flex-1">
              <div
                className="grid gap-1 overflow-y-auto pr-1 md:absolute md:inset-0 md:auto-rows-min"
                aria-label="Named destinations"
              >
                {!visible.length && <p className="text-xs">Enable a layer to see destinations.</p>}
                {visible.map((p) => {
                  const { icon: Icon, color } = layers[p.layer];
                  return (
                    <button
                      key={p.id}
                      type="button"
                      title={p.blurb}
                      onClick={() => travel(p)}
                      onMouseEnter={() => setHover(p.id)}
                      onMouseLeave={() => setHover("")}
                      onFocus={() => setHover(p.id)}
                      onBlur={() => setHover("")}
                      className={cn(
                        "flex min-h-11 items-center gap-2 rounded border border-[#62452e] bg-[#34281f] px-2 text-left text-xs hover:border-[#efd197]",
                        active === p && "border-[#efd197]",
                      )}
                    >
                      {p.layer === "Resources" ? (
                        <ItemIcon id={p.type === "Mine" ? "ore" : "log"} className="size-6" />
                      ) : (
                        <Icon
                          size={24}
                          className="shrink-0 rounded-full p-1"
                          style={{ backgroundColor: color }}
                        />
                      )}
                      <span>{p.name}</span>
                      <span className="ml-auto shrink-0 text-[11px] tabular-nums text-[#ebc685]">
                        {bearing(p, x, z)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
