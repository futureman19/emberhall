import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  SKELETON_FIGURE_SCALE,
  SKELETON_FIGURE_URL,
  SKELETON_FIGURE_YAW,
  skeletonClipNames,
  skeletonClipState,
} from "./skeleton-figure-art.ts";

const source = (path: string) => fs.readFileSync(new URL(path, import.meta.url), "utf8");

function readGlb(path: string) {
  const bytes = fs.readFileSync(new URL(`../../../public${path}`, import.meta.url));
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, `${path}: GLB magic`);
  assert.equal(bytes.readUInt32LE(4), 2, `${path}: GLB version 2`);
  assert.equal(bytes.readUInt32LE(8), bytes.length, `${path}: declared length matches the file`);
  const jsonLength = bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(16), 0x4e4f534a, `${path}: JSON chunk comes first`);
  const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString("utf8"));
  const binStart = 20 + jsonLength + 8;
  assert.equal(bytes.readUInt32LE(binStart - 4), 0x004e4942, `${path}: BIN chunk comes second`);
  return { bytes, json, binStart };
}

function floatColumn(glb: ReturnType<typeof readGlb>, accessorIndex: number, column: number): number[] {
  const accessor = glb.json.accessors[accessorIndex];
  const view = glb.json.bufferViews[accessor.bufferView];
  assert.equal(accessor.componentType, 5126, "float accessor");
  assert.equal(accessor.type, "VEC3", "vec3 accessor");
  const offset = glb.binStart + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const stride = view.byteStride ?? 12;
  return Array.from({ length: accessor.count }, (_, i) => glb.bytes.readFloatLE(offset + i * stride + column * 4));
}

test("the risen body walks when moving, swings for swing work, and otherwise stands", () => {
  for (const intent of [undefined, "none", "harvest", "pick", "plant", "fish", "cast", "loot", "tame", "track"]) {
    assert.equal(skeletonClipState(false, intent), "idle", `idle for ${intent}`);
  }
  for (const intent of ["chop", "mine", "dig", "hunt", "attack"]) {
    assert.equal(skeletonClipState(false, intent), "slash", `slash for ${intent}`);
  }
  for (const intent of [undefined, "chop", "none"]) {
    assert.equal(skeletonClipState(true, intent), "walk", `walk for ${intent}`);
  }
});

test("baked clip names match case-insensitively and a missing clip stays undefined", () => {
  assert.deepEqual(skeletonClipNames(["Idle", "Walking_A", "1H_Melee_Attack_Chop"]), { idle: "Idle", walk: "Walking_A" });
  assert.deepEqual(skeletonClipNames(["idle", "slash", "walk"]), { idle: "idle", walk: "walk", slash: "slash" });
  assert.deepEqual(skeletonClipNames(["run"]), {});
});

test("the figure is scaled to the vale and turned a quarter to face the figure front", () => {
  assert.ok(SKELETON_FIGURE_SCALE >= 1.6 && SKELETON_FIGURE_SCALE <= 2, "about the adventurer body's height");
  assert.ok(Number.isFinite(SKELETON_FIGURE_YAW) && Math.abs(SKELETON_FIGURE_YAW % (Math.PI / 2)) < 1e-9, "axis-aligned");
});

test("the shipped asset is a light in-place rigged warrior with the three clips", () => {
  const glb = readGlb(SKELETON_FIGURE_URL);
  const { json } = glb;
  assert.ok(glb.bytes.length < 2_000_000, `web budget (got ${glb.bytes.length} bytes)`);
  const clips = skeletonClipNames(json.animations.map((clip: { name: string }) => clip.name));
  assert.deepEqual(clips, { idle: "idle", walk: "walk", slash: "slash" });
  assert.equal(json.skins.length, 1, "one skeleton");
  const skinnedMeshes = json.nodes.filter((node: { mesh?: number; skin?: number }) => node.mesh !== undefined && node.skin !== undefined);
  assert.equal(skinnedMeshes.length, 1, "one skinned mesh carries the whole body");
  let triangles = 0;
  for (const mesh of json.meshes) {
    for (const primitive of mesh.primitives) triangles += json.accessors[primitive.indices].count / 3;
  }
  assert.ok(triangles > 1000 && triangles <= 20_000, `game-budgeted triangles (got ${triangles})`);
  for (const image of json.images) {
    assert.ok(json.bufferViews[image.bufferView].byteLength < 400_000, "textures are web-sized");
  }

  const hips = json.nodes.findIndex((node: { name?: string }) => node.name === "mixamorig:Hips");
  assert.ok(hips >= 0, "mixamorig hips");
  for (const name of ["walk", "idle", "slash"]) {
    const animation = json.animations.find((clip: { name: string }) => clip.name === name);
    const channel = animation.channels.find(
      (entry: { target: { node: number; path: string } }) => entry.target.node === hips && entry.target.path === "translation",
    );
    const x = floatColumn(glb, animation.samplers[channel.sampler].output, 0);
    const travel = Math.abs(x[x.length - 1] - x[0]);
    assert.ok(travel < 0.05, `${name}: the loop returns to where it started (travel ${travel.toFixed(3)})`);
    if (name === "walk") {
      assert.ok(Math.max(...x) - Math.min(...x) < 0.01, "walk root travel removed (the raw clip slid 1.27 units a loop)");
    }
  }
});

test("only the player swaps bodies, the adventurer stays until the asset is in memory", () => {
  const people = source("./people-meshes.tsx");
  assert.match(people, /import \{ SkeletonFigure \} from "\.\/skeleton-figure\.tsx";/);
  assert.match(people, /import \{ useSkeletonFigureReady \} from "\.\/skeleton-figure-ready\.ts";/);
  assert.match(people, /const skeletonSetting = useGraphicsSettings\(\)\.skeletonFigure;/);
  assert.match(people, /const skeleton = useSkeletonFigureReady\(p\.isPlayer && skeletonSetting\);/);
  assert.match(people, /\{authored && !skeleton && <TinyGladeHero p=\{p\}/);
  assert.match(people, /\{authored && skeleton && <SkeletonFigure p=\{p\} ghost=\{ghost\} \/>}/);
  assert.match(people, /name=\{p\.isPlayer \? "emberhall-player-figure" : "emberhall-npc-figure"\}/);
});

test("the choice is an off-by-default graphics setting with a Settings toggle and a canvas marker", () => {
  const settings = source("../../game/graphics-settings.ts");
  assert.match(settings, /skeletonFigure: boolean;/);
  assert.match(settings, /key === "skeletonFigure"/);
  assert.match(settings, /firstPerson: false,\r?\n {2}skeletonFigure: false,/);
  const gump = source("./settings-gump.tsx");
  assert.match(gump, /updateGraphicsSettings\(\{ skeletonFigure: !graphics\.skeletonFigure \}\)/);
  assert.match(gump, /ariaLabel=\{`Skeleton warrior: \$\{graphics\.skeletonFigure \? "on" : "off"\}`\}/);
  const scene = source("./world-scene.tsx");
  assert.match(scene, /data-skeleton-figure=\{graphics\.skeletonFigure \? "on" : "off"\}/);
});
