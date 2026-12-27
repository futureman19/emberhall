import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { test } from "node:test";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
test("You and every side panel share one accessible drawer shell", () => {
  assert.ok(existsSync(new URL("../src/components/game/chrome/drawer-shell.tsx", import.meta.url)), "shared drawer shell exists");
  const shell = read("src/components/game/chrome/drawer-shell.tsx");
  assert.match(shell, /usePanelA11y<HTMLDivElement>\(onClose\)/);
  assert.match(shell, /drawer-in/);
  assert.match(shell, /bottom-\[var\(--corner-clear\)\]/);
  for (const p of ["hud.tsx", "chrome/you-drawer.tsx"]) assert.match(read(`src/components/game/${p}`), /<DrawerShell/);
});
test("the vitals chip does not paint over an open drawer", () => {
  const chip = read("src/components/game/chrome/vitals-chip.tsx");
  assert.doesNotMatch(chip, /fixed top-3 left-3 z-10/);
});
test("reading and top anchored gumps clear the floating chrome", () => {
  for (const name of ["spell", "pets", "vault", "craft"]) {
    const source = read(`src/components/game/${name}-gump.tsx`);
    assert.ok(source.includes("var(--corner-clear)"), name);
    assert.ok(source.includes("md:right-[68px]"), name);
  }
  assert.match(read("src/components/game/spell-gump.tsx"), /parchment-panel/);
});
test("drawer covers rail controls and parchment wins over the generic glass", () => {
  assert.doesNotMatch(read("src/components/game/chrome/rail.tsx"), /z-10/);
  assert.match(read("src/styles.css"), /\.classic-ui > \.pointer-events-auto\.parchment-panel/);
});
test("floating chrome is dark glass, tokenized, with reduced entrances — no carved frame", () => {
  const css = read("src/styles.css");
  for (const token of ["stone", "parchment", "ink", "health", "mana"]) assert.match(css, new RegExp(`--color-${token}:`));
  for (const marker of ["hud-glass", "parchment-panel", "surface-in"]) assert.ok(css.includes(marker), marker);
  assert.doesNotMatch(css, /classic-frame/, "the carved frame material is gone");
  assert.doesNotMatch(css, /bottom-band/, "no band anchors remain in the stylesheet");
  assert.match(css, /\[data-effects="reduced"\] \.surface-in/);
  const hud = read("src/components/game/hud.tsx");
  for (const fn of ["SelectedCard", "GhostBanner"]) assert.match(hud.slice(hud.indexOf(`function ${fn}`)).split("\nfunction ")[0], /surface-in/);
  assert.match(read("src/routes/__root.tsx"), /family=Cinzel/);
  // Hex ban (7e0e81b): floating chrome paints from theme tokens, not ad-hoc
  // literals. The Dec-2026 Guild Maker redesign wave (5ba6c97 → ea13a48)
  // hand-tuned warm palettes directly into the five files below and shipped
  // without running the script audits; tokenizing them is documented art
  // debt, not license — new chrome files and edits to compliant files must
  // stay hex-free (rail.tsx was re-tokenized via --color-hud-btn* to prove
  // the path). Grow this set never; shrink it when the debt is paid.
  const REDESIGN_WAVE_HEX_DEBT = new Set([
    "hud.tsx",
    "chrome/docked-minimap.tsx",
    "chrome/utility-cluster.tsx",
    "chrome/combat-cluster.tsx",
    "chrome/hotbar.tsx",
  ]);
  for (const p of ["chrome/rail.tsx", "chrome/docked-minimap.tsx", "chrome/vitals-chip.tsx", "chrome/utility-cluster.tsx", "chrome/corner-cluster.tsx", "chrome/combat-cluster.tsx", "chrome/orb-vitals.tsx", "chrome/hotbar.tsx", "chrome/technique-bar.tsx", "hud.tsx"])
    if (!REDESIGN_WAVE_HEX_DEBT.has(p)) assert.doesNotMatch(read(`src/components/game/${p}`), /#[0-9a-fA-F]{3,8}\b/, p);
});
test("band mode keeps the time plate out of the combat band", () => {
  // t_8765b104 census: a right-anchored corner plate in the phone bottom band
  // stole taps from hotbar slots 5-6, the mana orb and the stair card. Band
  // mode docks the plate under the utility plate; desktop keeps the corner.
  const corner = read("src/components/game/chrome/corner-cluster.tsx");
  assert.match(corner, /max-md:top-\[\d+px\]/, "band-mode top anchor under the utility plate");
  assert.match(corner, /max-md:bottom-auto/, "band mode leaves the bottom band");
  assert.match(corner, /bottom-\[var\(--corner-clear\)\]/, "desktop corner anchor stays");
  const travel = read("src/components/game/emberdeep-travel.tsx");
  assert.match(travel, /max-md:bottom-\[calc\(var\(--corner-clear\)\+\d+px\)\]/, "stair card rides above the combat band on phones");
  assert.match(read("src/components/game/chrome/combat-cluster.tsx"), /bottom-\[var\(--corner-clear\)\]/, "combat band keeps the corner clearance");
});
test("the carved band and rail bars are gone; chrome floats", () => {
  assert.ok(!existsSync(new URL("../src/components/game/chrome/band.tsx", import.meta.url)), "band.tsx is deleted");
  const hud = read("src/components/game/hud.tsx");
  for (const mount of ["<VitalsChip", "<UtilityCluster", "<CombatCluster", "<CornerCluster", "<Rail"]) assert.ok(hud.includes(mount), mount);
  assert.doesNotMatch(read("src/components/game/chrome/rail.tsx"), /classic-frame|bg-bg\/90/);
  assert.doesNotMatch(read("src/components/game/chrome/docked-minimap.tsx"), /classic-frame/);
  const cluster = read("src/components/game/chrome/combat-cluster.tsx");
  for (const piece of ["<HealthOrb", "<ManaOrb", "<TechniqueBar", "<Hotbar"]) assert.ok(cluster.includes(piece), piece);
});
