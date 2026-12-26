import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { groundClump, LANTERNWOOD_GROUND_GLSL } from "./lanternwood-ground.ts";
import { COURT, EMBERHALL_BANK, GATE, PLACES } from "../../game/atlas.ts";
import { EMBERHALL_POND } from "../../game/emberhall-pond.ts";
import { LANTERNWOOD, LANTERNWOOD_BLOCKS, artNoise, buildingDressing, fireflyPosition, gardenDressing, gardenSites, lanternwoodGround, lanternwoodInfluence, noArtRaycast } from "./lanternwood-art.ts";
import { courtTreeSightline, shouldGhostTree, type TreeGhostInput } from "./tree-readability.ts";
import { COURT_DAYLIGHT_FILL_PEAK_INTENSITY, courtDaylightFillIntensity, courtDaylightRamp, type CourtDaylightFillInput } from "./court-daylight-fill.ts";

test("ground dressing stays sparse, low, deterministic and excludes distant towns", () => {
  let clumps = 0;
  for (let z = COURT.ty - 21; z <= COURT.ty + 21; z++) for (let x = COURT.tx - 21; x <= COURT.tx + 21; x++) {
    const parts = groundClump(x, z);
    assert.deepEqual(parts, groundClump(x, z));
    if (parts.length) clumps++;
    assert.ok(parts.length <= 6);
    assert.ok(parts.every(p => !p.glow && !p.roof && p.position[1] + p.scale[1] < 0.4));
  }
  assert.ok(clumps > 0 && clumps < 450);
  for (const place of PLACES.filter(p => p.id !== "emberhall")) assert.deepEqual(groundClump(place.tx, place.ty), []);
});
test("ground shader uses bounded world-space masks and no geometry displacement", () => {
  assert.ok(LANTERNWOOD_GROUND_GLSL.includes(`vec2(${COURT.tx.toFixed(1)}, ${COURT.ty.toFixed(1)})`));
  assert.ok(LANTERNWOOD_GROUND_GLSL.includes("fwidth(edge)"));
  assert.ok(LANTERNWOOD_GROUND_GLSL.includes("stoneMask * lwArea"));
  for (const word of ["gl_Position", "transformed", "discard", "uOrigin"]) assert.ok(!LANTERNWOOD_GROUND_GLSL.includes(word));
});

test("court stone is lighter and more neutral with less per-cell contrast", () => {
  assert.ok(LANTERNWOOD_GROUND_GLSL.includes(
    "vec3 stone = mix(vec3(0.45, 0.44, 0.36), vec3(0.60, 0.57, 0.46), hash(cell));",
  ));
  const oldLow = [0.38, 0.39, 0.30] as const;
  const oldHigh = [0.58, 0.55, 0.42] as const;
  const newLow = [0.45, 0.44, 0.36] as const;
  const newHigh = [0.60, 0.57, 0.46] as const;
  for (let channel = 0; channel < 3; channel++) {
    assert.ok(newLow[channel]! > oldLow[channel]!);
    assert.ok(newHigh[channel]! > oldHigh[channel]!);
    assert.ok(newHigh[channel]! - newLow[channel]! < oldHigh[channel]! - oldLow[channel]!);
  }
  assert.ok(newLow[1] - newLow[0] < oldLow[1] - oldLow[0], "less green cast in dark cells");
});

test("court joints are lighter, less green and closer to the stone value", () => {
  assert.ok(LANTERNWOOD_GROUND_GLSL.includes(
    "vec3 joint = mix(vec3(0.28, 0.29, 0.20), vec3(0.31, 0.34, 0.22), smoothstep(0.35, 0.68, noise(p * 0.9)));",
  ));
  const luminance = (rgb: readonly number[]) => rgb[0]! * 0.2126 + rgb[1]! * 0.7152 + rgb[2]! * 0.0722;
  const oldJointLow = [0.20, 0.22, 0.14] as const;
  const oldJointHigh = [0.24, 0.32, 0.14] as const;
  const newJointLow = [0.28, 0.29, 0.20] as const;
  const newJointHigh = [0.31, 0.34, 0.22] as const;
  assert.ok(newJointLow[1] - newJointLow[0] < oldJointLow[1] - oldJointLow[0]);
  assert.ok(newJointHigh[1] - newJointHigh[0] < oldJointHigh[1] - oldJointHigh[0]);
  assert.ok(luminance(newJointLow) > luminance(oldJointLow));
  assert.ok(luminance(newJointHigh) > luminance(oldJointHigh));
  assert.ok(
    luminance([0.45, 0.44, 0.36]) - luminance(newJointLow) < luminance([0.38, 0.39, 0.30]) - luminance(oldJointLow),
  );
  assert.ok(
    luminance([0.60, 0.57, 0.46]) - luminance(newJointHigh) < luminance([0.58, 0.55, 0.42]) - luminance(oldJointHigh),
  );
});

test("court paver insets thin every joint and narrow hash variation", () => {
  assert.ok(LANTERNWOOD_GROUND_GLSL.includes("float inset = 0.448 + hash(cell + 2.0) * 0.018;"));
  const oldInset = (hash: number) => 0.432 + hash * 0.025;
  const newInset = (hash: number) => 0.448 + hash * 0.018;
  for (const hash of [0, 0.25, 0.5, 0.75, 1]) {
    assert.ok(0.5 - newInset(hash) < 0.5 - oldInset(hash));
  }
  assert.ok(newInset(1) - newInset(0) < oldInset(1) - oldInset(0));
});

test("court meadow modulation has a narrower shimmer range", () => {
  assert.ok(LANTERNWOOD_GROUND_GLSL.includes("meadow *= 0.95 + noise(p * 1.1) * 0.08;"));
  const oldRange = 0.13;
  const newRange = 0.08;
  assert.ok(newRange < oldRange);
  assert.equal(0.95 + newRange, 1.03);
  assert.ok(0.95 > 0.92);
});

test("every court ground smoothstep ramp keeps increasing edges", () => {
  const ramps = [...LANTERNWOOD_GROUND_GLSL.matchAll(/smoothstep\(\s*(\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?),/g)]
    .map(match => [Number(match[1]), Number(match[2])] as const);
  assert.equal(ramps.length, 9, "all constant ramps remain under contract");
  for (const [low, high] of ramps) assert.ok(low < high, `${low} must be below ${high}`);
  assert.ok(LANTERNWOOD_GROUND_GLSL.includes("float aa = max(fwidth(edge), 0.008);"));
  assert.ok(LANTERNWOOD_GROUND_GLSL.includes("smoothstep(inset - aa, inset + aa, edge)"));
  assert.ok(LANTERNWOOD_GROUND_GLSL.includes("float bevel = smoothstep(0.32, inset, edge);"));
  assert.ok(0.448 > 0.32, "the smallest paver inset stays above the bevel start");
});

test("court ground stays local, coverage-driven, antialiased and fragment-only", () => {
  const glsl = LANTERNWOOD_GROUND_GLSL;
  assert.ok(glsl.includes("vec2 p = vWp.xz;"));
  assert.ok(glsl.includes(`length(vWp.xz - vec2(${COURT.tx.toFixed(1)}, ${COURT.ty.toFixed(1)}))`));
  assert.ok(glsl.includes("float grassMask = smoothstep(0.30, 0.80, vCover.x);"));
  assert.ok(glsl.includes("float earthMask = smoothstep(0.28, 0.7, vCover.y) * (1.0 - grassMask);"));
  assert.ok(glsl.includes("float stoneMask = smoothstep(0.68, 0.86, vCover.z);"));
  assert.ok(glsl.includes("grassMask * lwArea * 0.72"));
  assert.ok(glsl.includes("earthMask * lwArea * 0.62"));
  assert.ok(glsl.includes("stoneMask * lwArea * 0.86"));
  assert.ok(glsl.includes("vec2 row = vec2(p.x / 0.92 + mod(floor(p.y / 0.68), 2.0) * 0.5, p.y / 0.68);"));
  assert.ok(glsl.includes("fwidth(edge)"));
  for (const place of PLACES.filter(p => p.id !== "emberhall")) {
    assert.equal(lanternwoodInfluence(place.tx, place.ty), 0, place.id);
    assert.deepEqual(groundClump(place.tx, place.ty), [], place.id);
  }
  for (const word of ["gl_Position", "transformed", "discard", "uOrigin", "begin_vertex", "project_vertex", "vertexShader"]) {
    assert.ok(!glsl.includes(word), `fragment-only ground must not contain ${word}`);
  }
});

test("preview is centred on the real starting town and excludes every other settlement", () => {
  assert.equal(lanternwoodInfluence(COURT.tx, COURT.ty), 1);
  assert.equal(lanternwoodInfluence(COURT.tx + LANTERNWOOD.inner, COURT.ty), 1);
  assert.equal(lanternwoodInfluence(COURT.tx + LANTERNWOOD.outer, COURT.ty), 0);
  assert.equal(lanternwoodInfluence(NaN, 0), 0);
  for (const p of PLACES.filter(p => p.id !== "emberhall")) assert.equal(lanternwoodInfluence(p.tx, p.ty), 0, p.id);
});
test("world-coordinate feather is continuous, radial and monotonic", () => {
  let last = 1;
  for (let d = 0; d <= 40; d += 0.125) {
    const a = lanternwoodInfluence(COURT.tx + d, COURT.ty);
    const b = lanternwoodInfluence(COURT.tx, COURT.ty - d);
    assert.equal(a, b);
    assert.ok(a <= last && a >= 0 && a <= 1);
    assert.ok(last - a < 0.012);
    last = a;
  }
});
test("red cloth and gold identity, water and dangerous terrain retain their palette", () => {
  assert.equal(LANTERNWOOD_BLOCKS.wool, undefined);
  assert.equal(LANTERNWOOD_BLOCKS.gold, undefined);
  for (const kind of ["water", "pit", "wall", "snow", "rock"]) assert.equal(lanternwoodGround(kind), null);
});
test("dressing is repeatable, bounded, independently allocated and never consumes global RNG", () => {
  const random = Math.random;
  Math.random = () => { throw new Error("art must not consume gameplay randomness"); };
  try {
    const a = gardenSites();
    assert.ok(a.length > 5 && a.length < 40);
    assert.deepEqual(a, gardenSites());
    assert.ok(a.every(s => Math.abs(s.x - COURT.tx) >= 10 && lanternwoodInfluence(s.x, s.z) > 0));
    for (const kind of ["hall", "bank"] as const) {
      const parts = buildingDressing(kind);
      assert.deepEqual(parts, buildingDressing(kind));
      assert.ok(parts.some(p => p.glow) && parts.some(p => p.roof));
      parts[0]!.position[0] = 999;
      assert.notEqual(buildingDressing(kind)[0]!.position[0], 999);
    }
    assert.deepEqual(buildingDressing("keep"), []);
    for (let v = 0; v < 3; v++) assert.deepEqual(gardenDressing(v), gardenDressing(v));
    for (let i = 0; i < 28; i++) {
      assert.deepEqual(fireflyPosition(i, 10), fireflyPosition(i, 10));
      const [x, y, z] = fireflyPosition(i, 10);
      assert.ok(lanternwoodInfluence(x, z) > 0 && y > 0 && y < 3);
      assert.ok(artNoise(i, 7) >= 0 && artNoise(i, 7) < 1);
    }
  } finally { Math.random = random; }
});
test("handcrafted hall keeps brown shingles, twin battlements and readable heraldry", () => {
  const parts = buildingDressing("hall");
  assert.ok(parts.length < 350, "bounded instanced ornament count");
  assert.equal(parts.filter(p => p.color === "#ccc1a0").length, 8, "four battlements per tower");
  assert.equal(parts.filter(p => p.color === "#923f35").length, 2, "two tower banners");
  assert.ok(parts.filter(p => p.scale[1] === 0.08 && p.scale[2] === 0.5).length > 100, "individual roof shingles");
  assert.ok(parts.every(p => p.position.every(Number.isFinite) && p.scale.every(v => Number.isFinite(v) && v > 0)));
  assert.ok(!parts.some(p => p.color === "#426b62"), "no jade pavilion roof");
});

test("roof skins sit on voxel courses and bank ridge tapers with its support", () => {
  for (const kind of ["hall", "bank"] as const) {
    const skins = buildingDressing(kind).filter(p => p.color === "#76533b" && p.scale[1] === 0.12);
    assert.equal(skins.length, kind === "hall" ? 5 : 3);
    for (const [i, skin] of skins.entries()) {
      const voxelTop = (kind === "hall" ? 3 : 2.5) + i * 0.5;
      assert.ok(skin.position[1] - skin.scale[1] / 2 <= voxelTop);
      assert.ok(skin.position[1] + skin.scale[1] / 2 > voxelTop);
      assert.equal(skin.scale[0], kind === "hall" ? 4.56 : 4.56 - i);
    }
  }
});

test("decorations cannot be raycast targets and renderers keep gameplay seams unchanged", () => {
  assert.equal(noArtRaycast(), undefined);
  const renderer = readFileSync(new URL("./lanternwood-dressing.tsx", import.meta.url), "utf8");
  assert.equal((renderer.match(/raycast=\{noArtRaycast\}/g) ?? []).length, 2);
  assert.ok(renderer.includes('tile.kind !== "grass"'));
  assert.ok(renderer.includes("world.plots?.some"));
  assert.ok(renderer.includes("buildingBox(b.kind, b.tx, b.ty)"));
  assert.ok(renderer.includes("!inside || !p.roof"));
  for (const forbidden of ["world.buildings.push", "world.tiles[site", "Math.random", "pointLight", "onPointerDown"]) assert.ok(!renderer.includes(forbidden), forbidden);
  const terrain = readFileSync(new URL("./terrain.tsx", import.meta.url), "utf8");
  assert.ok(terrain.includes('woodId === "ghostwood" && !w.player.ghost'));
  assert.ok(terrain.includes("local > 0 && !under && softCanopy.current"));
  assert.ok(terrain.includes("raycast={noArtRaycast}"));
});

function tree(overrides: Partial<TreeGhostInput> = {}): TreeGhostInput {
  return {
    tx: 100,
    ty: 100,
    px: 100,
    pz: 100,
    grow: 1,
    jungle: false,
    localInfluence: 0,
    insideSightline: false,
    ...overrides,
  };
}

test("preserves the exact legacy under-canopy grow, jungle and strict-distance behavior", () => {
  const cases: ReadonlyArray<readonly [TreeGhostInput, boolean]> = [
    [tree({ tx: 101.44 }), true],
    [tree({ tx: 101.45 }), false],
    [tree({ tx: 100.72, grow: 0.5 }), true],
    [tree({ tx: 100.73, grow: 0.5 }), false],
    [tree({ tx: 101.81, jungle: true }), true],
    [tree({ tx: 101.82, jungle: true }), false],
    [tree({ tx: 101.66, grow: 2 }), true],
    [tree({ tx: 101.67, grow: 2 }), false],
  ];
  for (const [input, expected] of cases) assert.equal(shouldGhostTree(input), expected);
});

test("ghosts a distant local tree when its render-only sightline is active", () => {
  assert.equal(shouldGhostTree(tree({ px: 0, pz: 0, localInfluence: 1, insideSightline: true })), true);
});

test("court approach opens only its bounded fixture tree sightline", () => {
  // Real blocking-tree coordinates observed in disposable world seed 766365557.
  for (const [tx, ty] of [[258, 301], [259, 301], [260, 299], [258, 304]]) {
    assert.equal(courtTreeSightline(tx, ty), true, `${tx},${ty}`);
  }
  assert.equal(courtTreeSightline(COURT.tx - 15, COURT.ty - 22), false);
});

test("gate and southern approach include the real blocking trees without a vale-wide fade", () => {
  for (const [tx, ty] of [[253, 312], [251, 311], [259, 307], [261, 313]]) {
    assert.equal(courtTreeSightline(tx, ty), true, `${tx},${ty}`);
  }
  assert.equal(courtTreeSightline(GATE.tx + 7, GATE.ty), false);
});

test("pond approach opens the two observed blockers but not the surrounding woods", () => {
  for (const [tx, ty] of [[245, 298], [243, 305]]) {
    assert.equal(courtTreeSightline(tx, ty), true, `${tx},${ty}`);
  }
  assert.equal(courtTreeSightline(EMBERHALL_POND.x - 8, EMBERHALL_POND.z - 10), false);
});

test("east bank route opens its observed blockers within a five-and-a-half-tile bound", () => {
  for (const [tx, ty] of [[266, 297], [260, 299]]) {
    assert.equal(courtTreeSightline(tx, ty), true, `${tx},${ty}`);
  }
  assert.equal(courtTreeSightline(EMBERHALL_BANK.tx + 7, EMBERHALL_BANK.ty), false);
});

test("composed ghosting keeps nonlocal trees solid and requires local lanternwood influence", () => {
  const at = (tx: number, ty: number, localInfluence = 1) => tree({
    tx,
    ty,
    px: 0,
    pz: 0,
    localInfluence,
    insideSightline: courtTreeSightline(tx, ty),
  });
  assert.equal(shouldGhostTree(at(258, 301)), true);
  for (const [tx, ty] of [[241, 270], [280, 316], [100, 100]]) {
    assert.equal(shouldGhostTree(at(tx, ty)), false, `${tx},${ty}`);
  }
  assert.equal(shouldGhostTree(at(258, 301, 0)), false);
  assert.equal(shouldGhostTree({ ...at(258, 301), insideSightline: false }), false);
});

test("invalid, nonpositive and nonfinite inputs fail closed", () => {
  const sightline = { px: 0, pz: 0, localInfluence: 1, insideSightline: true } as const;
  for (const input of [
    tree({ grow: Infinity }),
    tree({ ...sightline, grow: 0 }),
    tree({ ...sightline, grow: -1 }),
    tree({ ...sightline, tx: NaN }),
    tree({ ...sightline, ty: Infinity }),
    tree({ ...sightline, px: NaN }),
    tree({ ...sightline, pz: Infinity }),
    tree({ ...sightline, grow: NaN }),
    tree({ ...sightline, localInfluence: Infinity }),
  ]) {
    assert.equal(shouldGhostTree(input), false);
  }
  for (const [tx, ty] of [[NaN, 0], [0, NaN], [Infinity, 0], [0, -Infinity]]) {
    assert.equal(courtTreeSightline(tx, ty), false);
  }
});

test("terrain delegates only the existing under decision to the pure helper", () => {
  const source = readFileSync(new URL("./terrain.tsx", import.meta.url), "utf8");
  assert.match(source, /const under = shouldGhostTree\(\{/);
  assert.match(source, /jungle: climate === "jungle"/);
  assert.match(source, /localInfluence: lanternwoodInfluence\(tx, ty\)/);
  assert.match(source, /insideSightline: courtTreeSightline\(tx, ty\)/);
  assert.doesNotMatch(source, /const UNDER =/);
  assert.equal(source.match(/shouldGhostTree\(/g)?.length, 1);
});

test("court daylight ramp is smooth through local morning and evening and wraps hours", () => {
  for (const hour of [0, 6, 6.5, 19.5, 20, 24]) assert.equal(courtDaylightRamp(hour), 0, `${hour}:00 must be off`);
  for (const hour of [8, 12, 18, 32, 36, -12]) assert.equal(courtDaylightRamp(hour), 1, `${hour}:00 must be full daylight`);
  assert.ok(Math.abs(courtDaylightRamp(7) - 7 / 27) < 1e-12, "smoothstep morning ramp");
  assert.ok(Math.abs(courtDaylightRamp(19) - 7 / 27) < 1e-12, "symmetric smoothstep evening ramp");
  assert.ok(courtDaylightRamp(7) < courtDaylightRamp(7.5));
  assert.ok(courtDaylightRamp(18.5) > courtDaylightRamp(19));
  assert.equal(courtDaylightRamp(7 + 24), courtDaylightRamp(7));
  assert.equal(courtDaylightRamp(19 - 48), courtDaylightRamp(19));
});

function courtFill(overrides: Partial<CourtDaylightFillInput> = {}): number {
  return courtDaylightFillIntensity({
    hour: 12,
    px: COURT.tx,
    pz: COURT.ty,
    cloud: 0,
    underground: false,
    ...overrides,
  });
}

test("court daylight fill peaks at 16 and follows the local vale feather monotonically", () => {
  assert.equal(COURT_DAYLIGHT_FILL_PEAK_INTENSITY, 16);
  assert.equal(courtFill(), COURT_DAYLIGHT_FILL_PEAK_INTENSITY);
  let previous = COURT_DAYLIGHT_FILL_PEAK_INTENSITY;
  for (let d = 0; d <= LANTERNWOOD.outer + 4; d += 0.5) {
    const actual = courtFill({ px: COURT.tx + d });
    const expected = COURT_DAYLIGHT_FILL_PEAK_INTENSITY * lanternwoodInfluence(COURT.tx + d, COURT.ty);
    assert.ok(Math.abs(actual - expected) < 1e-12, `local influence at ${d}`);
    assert.ok(actual >= 0 && actual <= previous + 1e-12, `monotonic local fill at ${d}`);
    previous = actual;
  }
  assert.equal(courtFill({ px: COURT.tx + LANTERNWOOD.outer }), 0);
  assert.equal(courtFill({ hour: 6 }), 0);
});

test("court daylight fill clamps clouds to the existing 28 percent attenuation cap", () => {
  assert.equal(courtFill({ cloud: -1 }), COURT_DAYLIGHT_FILL_PEAK_INTENSITY);
  assert.equal(courtFill({ cloud: 0 }), COURT_DAYLIGHT_FILL_PEAK_INTENSITY);
  assert.ok(Math.abs(courtFill({ cloud: 0.5 }) - COURT_DAYLIGHT_FILL_PEAK_INTENSITY * 0.86) < 1e-12);
  assert.equal(courtFill({ cloud: 1 }), COURT_DAYLIGHT_FILL_PEAK_INTENSITY * 0.72);
  assert.equal(courtFill({ cloud: 2 }), COURT_DAYLIGHT_FILL_PEAK_INTENSITY * 0.72);
});

test("court daylight fill is always off underground", () => {
  for (const hour of [0, 7, 12, 18, 22]) assert.equal(courtFill({ hour, underground: true }), 0);
});

test("court daylight fill fails closed for every nonfinite required input", () => {
  for (const hour of [NaN, Infinity, -Infinity]) assert.equal(courtDaylightRamp(hour), 0);
  for (const overrides of [
    { hour: NaN }, { hour: Infinity }, { hour: -Infinity },
    { px: NaN }, { px: Infinity }, { px: -Infinity },
    { pz: NaN }, { pz: Infinity }, { pz: -Infinity },
    { cloud: NaN }, { cloud: Infinity }, { cloud: -Infinity },
  ]) assert.equal(courtFill(overrides), 0);
});

test("court daylight fill is deterministic and never consumes gameplay RNG", () => {
  const random = Math.random;
  Math.random = () => { throw new Error("daylight fill must not consume gameplay randomness"); };
  try {
    const sample = () => [courtDaylightRamp(7), courtFill(), courtFill({ px: COURT.tx + 18, cloud: 0.25 })];
    assert.deepEqual(sample(), sample());
  } finally { Math.random = random; }
});

test("court daylight fill component mounts one shadowless neutral light and preserves frozen lighting", () => {
  const component = readFileSync(new URL("./court-daylight-fill.tsx", import.meta.url), "utf8");
  const buildings = readFileSync(new URL("./building-meshes.tsx", import.meta.url), "utf8");
  assert.equal((component.match(/\bexport\s/g) ?? []).length, 1, "component module exports only CourtDaylightFill");
  assert.match(component, /export function CourtDaylightFill\(\)/);
  assert.equal((component.match(/<pointLight\b/g) ?? []).length, 1);
  for (const prop of [
    'name="court-daylight-fill"',
    'color="#fff4e2"',
    "distance={24}",
    "decay={1.6}",
    "position={[COURT.tx - 2, 14, COURT.ty + 3]}",
    "intensity={0}",
    "castShadow={false}",
  ]) assert.ok(component.includes(prop), prop);
  assert.match(component, /useFrame\(\(\) => \{/);
  assert.match(component, /const w = getWorld\(\)/);
  assert.match(component, /const p = w\.people\.find\(\(x\) => x\.isPlayer\)/);
  assert.match(component, /const deep = inEmberdeep\(px, pz\)/);
  assert.match(component, /inGreybarrow\(Math\.round\(p\.x\), Math\.round\(p\.z\)\)/);
  assert.match(component, /hour: w\.hour/);
  assert.match(component, /cloud: w\.weather\?\.cloud \?\? 0/);
  assert.match(component, /courtDaylightFillIntensity\(\{/);
  assert.doesNotMatch(component, /<mesh\b|<[a-z]+Geometry\b|raycast=|Math\.random/);

  assert.match(buildings, /import \{ CourtDaylightFill \} from "\.\/court-daylight-fill\.tsx";/);
  const section = buildings.slice(buildings.indexOf("export function Buildings()"), buildings.indexOf("function PreviewLayer"));
  assert.equal((section.match(/<CourtDaylightFill \/>/g) ?? []).length, 1);
  assert.equal((section.match(/<pointLight\b/g) ?? []).length, 1, "only the original hearth remains inline");
  assert.match(section, /<group>\s*<pointLight ref=\{hearth\} color="#ffaa54" intensity=\{0\} distance=\{14\} decay=\{1\.7\} \/>\s*<CourtDaylightFill \/>/);

  const lighting = readFileSync(new URL("./lighting.tsx", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  assert.equal(createHash("sha256").update(lighting).digest("hex"), "9d86b27fd61a9ed2b08c06bb5cab03875187d12080042f9808c27ccad34d8a4f");
});
