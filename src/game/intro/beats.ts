// Intro story beats — the first-run cinematic's script (emberhall intro/1).
//
// Pure content + types: no store, no renderer imports. The cinematic
// component (look-lane, Phase 3) renders these as full-screen cards over
// art (or, per DP2, over a live camera path). Boot-order wiring into
// store.ts is deliberately NOT part of this file — coordination rule 1.

export type IntroBeat = {
  id: string;
  title: string;
  text: string;
  /** Art panel under public/art (used as card background; optional per DP2). */
  art: string;
  /** Call-to-action label — final beat only. */
  cta?: string;
};

/**
 * The vale's welcome. Voice rules: gentle, second person, short sentences —
 * the same register as the boot loader ("Laying the hills." … "The door is
 * open."). The final beat echoes that last loading note on purpose.
 */
export const INTRO_BEATS: IntroBeat[] = [
  {
    id: "vale",
    title: "The Vale",
    text: "Beyond the last road sits a quiet vale — stone hall, market square, and warm windows waiting for someone to call it home.",
    art: "/art/intro_vale.png",
  },
  {
    id: "land",
    title: "Farm, Fell & Forge",
    text: "The land gives to those who learn it. Sow golden wheat, fell timber, mine ore, and hammer your own gear at the forge.",
    art: "/art/intro_land.png",
  },
  {
    id: "folk",
    title: "Steel & Spell",
    text: "Ranger, warrior, mage, rogue, merchant — master blade, bow, or magic and brave the ruins where bone and shadow stir.",
    art: "/art/intro_folk.png",
  },
  {
    id: "hall",
    title: "Raise Your Hold",
    text: "Claim a quiet patch of earth, raise timber walls and a warm hearth, and furnish a homestead that endures.",
    art: "/art/intro_hall.png",
  },
  {
    id: "arrival",
    title: "Your Arrival",
    text: "The door is open. Who walks through it?",
    art: "/art/intro_arrival.png",
    cta: "Answer the door",
  },
];
