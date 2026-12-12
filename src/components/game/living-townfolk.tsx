import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { groundY } from "@/game/height";
import { getWorld } from "@/game/live";

type Bubble = {
  id: string;
  name: string;
  text: string;
  x: number;
  y: number;
  z: number;
  until: number;
};

const AMBIENT_LINES: Record<string, readonly string[]> = {
  smith: [
    "Good iron sings when the hammer falls.",
    "Keep the coals bright and the edge true.",
    "Need ore smelted? The forge is hot.",
  ],
  merchant: [
    "Fresh goods from Ridgewatch to Brinegate!",
    "Fair coin for fair timber and hides.",
    "Roads are busy today — trade is good.",
  ],
  healer: [
    "Keep bandages close when you walk the woods.",
    "Herbs grow thickest near the clearings.",
    "Rest by the hearth if the chill catches you.",
  ],
  guard: [
    "Roads are clear near the court.",
    "Stay sharp past the lantern posts.",
    "Keep your blade ready in the deep woods.",
  ],
  default: [
    "Fine breeze across the Vale today.",
    "The smoke from the hall smells like home.",
    "Always more timber to haul before dusk.",
    "Did you hear the songbirds by the pond?",
  ],
};

/**
 * Living Townfolk Ambient Speech Bubbles:
 * Surfaces occasional, non-blocking oak-and-brass chatter over nearby NPCs
 * (strictly 1 active bubble at a time so the screen stays clean).
 */
export function LivingTownfolk() {
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const timerRef = useRef({ t: 0, nextAt: 6.5 });

  useFrame((_, rawDelta) => {
    const dt = Number.isFinite(rawDelta) ? Math.min(rawDelta, 0.05) : 0.016;
    const tr = timerRef.current;
    tr.t += dt;

    if (bubble && tr.t >= bubble.until) {
      setBubble(null);
      return;
    }
    if (bubble || tr.t < tr.nextAt) return;

    tr.nextAt = tr.t + 11 + Math.random() * 9;
    const w = getWorld();
    const you = w.people.find((p) => p.isPlayer);
    if (!you) return;

    const nearby = w.people.filter(
      (p) => !p.isPlayer && p.hp > 0 && Math.hypot(p.x - you.x, p.z - you.z) < 13,
    );
    if (nearby.length === 0) return;

    const speaker = nearby[Math.floor(Math.random() * nearby.length)]!;
    const roleKey = speaker.role && AMBIENT_LINES[speaker.role] ? speaker.role : "default";
    const pool = AMBIENT_LINES[roleKey]!;
    const line = pool[Math.floor(Math.random() * pool.length)]!;

    setBubble({
      id: `${speaker.id}-${Math.floor(tr.t)}`,
      name: speaker.name,
      text: line,
      x: speaker.x,
      y: groundY(w, speaker.x, speaker.z) + 2.15,
      z: speaker.z,
      until: tr.t + 4.4,
    });
  });

  if (!bubble) return null;

  return (
    <Html position={[bubble.x, bubble.y, bubble.z]} center distanceFactor={15} style={{ pointerEvents: "none" }}>
      <div className="max-w-[210px] rounded-lg border border-[#c9a36a]/70 bg-[#1e1813]/92 px-2.5 py-1.5 text-center shadow-[0_6px_18px_rgba(0,0,0,0.6)]">
        <div className="font-display text-[10px] tracking-wider text-[#e8b96a] uppercase">{bubble.name}</div>
        <div className="mt-0.5 text-[11px] leading-snug text-[#f2ead9]">{bubble.text}</div>
      </div>
    </Html>
  );
}
