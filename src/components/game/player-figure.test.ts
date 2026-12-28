import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PLAYER_FIGURE_IDS } from "../../game/graphics-settings.ts";
import {
  CUSTOM_FIGURES,
  CUSTOM_FIGURE_IDS,
  PLAYER_FIGURE_LABELS,
  figureClipNames,
  figureClipState,
} from "./player-figure-art.ts";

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

test("every body walks when moving, swings for swing work, and otherwise stands", () => {
  for (const intent of [undefined, "none", "harvest", "pick", "plant", "fish", "cast", "loot", "tame", "track"]) {
    assert.equal(figureClipState(false, intent), "idle", `idle for ${intent}`);
  }
  for (const intent of ["chop", "mine", "dig", "hunt", "attack"]) {
    assert.equal(figureClipState(false, intent), "slash", `slash for ${intent}`);
  }
  for (const intent of [undefined, "chop", "none"]) {
    assert.equal(figureClipState(true, intent), "walk", `walk for ${intent}`);
  }
});

test("baked clip names match case-insensitively and a missing clip stays undefined", () => {
  assert.deepEqual(figureClipNames(["Idle", "Walking_A", "1H_Melee_Attack_Chop"]), { idle: "Idle", walk: "Walking_A" });
  assert.deepEqual(figureClipNames(["idle", "slash", "walk"]), { idle: "idle", walk: "walk", slash: "slash" });
  assert.deepEqual(figureClipNames(["run"]), {});
});

test("the setting's bodies, their labels and their art are the same closed list", () => {
  assert.deepEqual([...CUSTOM_FIGURE_IDS], PLAYER_FIGURE_IDS.filter((id) => id !== "adventurer"));
  for (const id of PLAYER_FIGURE_IDS) {
    assert.ok(PLAYER_FIGURE_LABELS[id].length > 0, `label for ${id}`);
  }
  for (const id of CUSTOM_FIGURE_IDS) {
    const art = CUSTOM_FIGURES[id];
    assert.ok(art.scale > 0 && Number.isFinite(art.scale), `${id}: positive scale`);
    assert.ok(Number.isFinite(art.yaw) && Math.abs(art.yaw % (Math.PI / 2)) < 1e-9, `${id}: turned a quarter to face the figure front`);
    assert.match(art.url, /^\/art\/figures\/[a-z-]+\.glb$/, `${id}: served from the figures folder`);
  }
});

test("scaled mesh heights match the adventuress except for the 30% taller warrior", () => {
  function height(id: (typeof CUSTOM_FIGURE_IDS)[number]) {
    const art = CUSTOM_FIGURES[id];
    const glb = readGlb(art.url);
    const y = floatColumn(glb, glb.json.meshes[0].primitives[0].attributes.POSITION, 1);
    return (Math.max(...y) - Math.min(...y)) * art.scale;
  }
  const donor = height("adventuress");
  assert.ok(donor >= 1.6 && donor <= 2);
  for (const id of CUSTOM_FIGURE_IDS) {
    assert.ok(Math.abs(height(id) / donor - (id === "warrior" ? 1.3 : 1)) < 0.02, `${id}: ground to crown`);
    assert.equal(CUSTOM_FIGURES[id].yaw, CUSTOM_FIGURES.adventuress.yaw);
  }
});

test("the shipped assets are light in-place rigged bodies with the three clips", () => {
  for (const id of CUSTOM_FIGURE_IDS) {
    const path = CUSTOM_FIGURES[id].url;
    const glb = readGlb(path);
    const { json } = glb;
    assert.ok(glb.bytes.length < 2_000_000, `${id}: web budget (got ${glb.bytes.length} bytes)`);
    const clips = figureClipNames(json.animations.map((clip: { name: string }) => clip.name));
    assert.deepEqual(clips, { idle: "idle", walk: "walk", slash: "slash" }, `${id}: clips`);
    assert.equal(json.skins.length, 1, `${id}: one skeleton`);
    const skinnedMeshes = json.nodes.filter((node: { mesh?: number; skin?: number }) => node.mesh !== undefined && node.skin !== undefined);
    assert.equal(skinnedMeshes.length, 1, `${id}: one skinned mesh carries the whole body`);
    let triangles = 0;
    for (const mesh of json.meshes) {
      for (const primitive of mesh.primitives) triangles += json.accessors[primitive.indices].count / 3;
    }
    assert.ok(triangles > 1000 && triangles <= 20_000, `${id}: game-budgeted triangles (got ${triangles})`);
    for (const image of json.images) {
      assert.ok(json.bufferViews[image.bufferView].byteLength < 400_000, `${id}: textures are web-sized`);
    }

    const hips = json.nodes.findIndex((node: { name?: string }) => node.name === "mixamorig:Hips");
    assert.ok(hips >= 0, `${id}: mixamorig hips`);
    for (const name of ["walk", "idle", "slash"]) {
      const animation = json.animations.find((clip: { name: string }) => clip.name === name);
      const channel = animation.channels.find(
        (entry: { target: { node: number; path: string } }) => entry.target.node === hips && entry.target.path === "translation",
      );
      for (const axis of [0, 2]) {
        const values = floatColumn(glb, animation.samplers[channel.sampler].output, axis);
        const travel = Math.abs(values[values.length - 1] - values[0]);
        assert.ok(travel < 0.05, `${id} ${name}: the loop returns to where it started (travel ${travel.toFixed(3)})`);
        if (name === "walk") {
          assert.ok(Math.max(...values) - Math.min(...values) < 0.08, `${id}: walk root travel removed (it would slide a body-length a loop)`);
        }
      }
    }
  }
});

test("only the player swaps bodies, the adventurer stays until the asset is in memory", () => {
  const people = source("./people-meshes.tsx");
  assert.match(people, /import \{ CustomFigure \} from "\.\/player-figure\.tsx";/);
  assert.match(people, /import \{ useCustomFigureReady \} from "\.\/player-figure-ready\.ts";/);
  assert.match(people, /const figure = useGraphicsSettings\(\)\.figure;/);
  assert.match(people, /const customReady = useCustomFigureReady\(p\.isPlayer \? custom : null\);/);
  assert.match(people, /\{authored && !customReady && <TinyGladeHero p=\{p\}/);
  assert.match(people, /\{authored && customReady && custom && <CustomFigure id=\{custom\} p=\{p\} ghost=\{ghost\} \/>}/);
  assert.match(people, /name=\{p\.isPlayer \? "emberhall-player-figure" : "emberhall-npc-figure"\}/);
});

test("the body is an adventurer-by-default graphics setting with a Settings chooser and a canvas marker", () => {
  const settings = source("../../game/graphics-settings.ts");
  assert.match(settings, /figure: PlayerFigureId;/);
  assert.match(settings, /key === "figure"/);
  assert.match(settings, /firstPerson: false,\r?\n {2}figure: "adventurer",/);
  const gump = source("./settings-gump.tsx");
  assert.match(gump, /aria-label="Your body"/);
  assert.match(gump, /aria-label=\{`Body: \$\{PLAYER_FIGURE_LABELS\[id\]\}`\}/);
  assert.match(gump, /onClick=\{\(\) => updateGraphicsSettings\(\{ figure: id \}\)\}/);
  const scene = source("./world-scene.tsx");
  assert.match(scene, /data-player-figure=\{graphics\.figure\}/);
});
