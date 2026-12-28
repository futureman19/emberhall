import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_GRAPHICS_SETTINGS,
  GRAPHICS_STORAGE_KEY,
  isPlayerFigureId,
  loadGraphicsSettings,
  saveGraphicsSettings,
  setPhoneTierOverride,
  type GraphicsSettings,
} from "./graphics-settings.ts";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
}

const ADVENTURER = "adventurer";

test("graphics settings default to full quality and full effects", () => {
  const storage = memoryStorage();
  assert.deepEqual(loadGraphicsSettings(storage), DEFAULT_GRAPHICS_SETTINGS);
  assert.equal(DEFAULT_GRAPHICS_SETTINGS.reducedEffects, false);
  assert.equal(DEFAULT_GRAPHICS_SETTINGS.firstPerson, false);
  assert.equal(DEFAULT_GRAPHICS_SETTINGS.figure, ADVENTURER);
});

test("graphics settings persist shadows, supported tree reductions, reduced effects and the body", () => {
  const storage = memoryStorage();
  for (const [horizonTreeReduction, figure] of [
    [0, "skeleton"],
    [15, "dwarf"],
    [30, "adventuress"],
  ] as const) {
    const settings: GraphicsSettings = {
      shadows: horizonTreeReduction !== 30,
      horizonTreeReduction,
      reducedEffects: horizonTreeReduction === 15,
      firstPerson: horizonTreeReduction === 0,
      figure,
    };
    saveGraphicsSettings(storage, settings);
    assert.deepEqual(loadGraphicsSettings(storage), settings);
  }
});

test("graphics settings saved before reduced effects existed load with effects on", () => {
  const storage = memoryStorage();
  storage.values.set(GRAPHICS_STORAGE_KEY, JSON.stringify({ shadows: false, horizonTreeReduction: 15 }));
  assert.deepEqual(loadGraphicsSettings(storage), {
    shadows: false,
    horizonTreeReduction: 15,
    reducedEffects: false,
    firstPerson: false,
    figure: ADVENTURER,
  });
});

test("graphics settings saved before first-person existed load with the orbit", () => {
  const storage = memoryStorage();
  storage.values.set(
    GRAPHICS_STORAGE_KEY,
    JSON.stringify({ shadows: true, horizonTreeReduction: 0, reducedEffects: false }),
  );
  assert.deepEqual(loadGraphicsSettings(storage), {
    shadows: true,
    horizonTreeReduction: 0,
    reducedEffects: false,
    firstPerson: false,
    figure: ADVENTURER,
  });
});

test("graphics settings reject malformed and unsupported values", () => {
  const storage = memoryStorage();
  for (const value of [
    "not json",
    JSON.stringify({ shadows: "yes", horizonTreeReduction: 15 }),
    JSON.stringify({ shadows: false, horizonTreeReduction: 25 }),
    JSON.stringify({ shadows: false, horizonTreeReduction: 30, extra: true }),
    JSON.stringify({ shadows: false, horizonTreeReduction: 30, reducedEffects: "yes" }),
    JSON.stringify({ shadows: false, horizonTreeReduction: 30, figure: "yes" }),
    JSON.stringify({ shadows: false, horizonTreeReduction: 30, skeletonFigure: "yes" }),
  ]) {
    storage.values.set(GRAPHICS_STORAGE_KEY, value);
    assert.deepEqual(loadGraphicsSettings(storage), DEFAULT_GRAPHICS_SETTINGS);
  }
});

test("phone browsers get the light tier when nothing is stored", () => {
  setPhoneTierOverride(true);
  try {
    assert.deepEqual(loadGraphicsSettings(memoryStorage()), {
      shadows: false,
      horizonTreeReduction: 15,
      reducedEffects: false,
      firstPerson: false,
      figure: ADVENTURER,
    });
  } finally {
    setPhoneTierOverride(null);
  }
});

test("the phone tier never overrides an explicit saved choice", () => {
  const storage = memoryStorage();
  storage.values.set(
    GRAPHICS_STORAGE_KEY,
    JSON.stringify({ shadows: true, horizonTreeReduction: 0, reducedEffects: true, firstPerson: true, figure: "dwarf" }),
  );
  setPhoneTierOverride(true);
  try {
    assert.deepEqual(loadGraphicsSettings(storage), {
      shadows: true,
      horizonTreeReduction: 0,
      reducedEffects: true,
      firstPerson: true,
      figure: "dwarf",
    });
  } finally {
    setPhoneTierOverride(null);
  }
});

test("the phone tier leaves desktop defaults alone", () => {
  setPhoneTierOverride(false);
  try {
    assert.deepEqual(loadGraphicsSettings(memoryStorage()), DEFAULT_GRAPHICS_SETTINGS);
  } finally {
    setPhoneTierOverride(null);
  }
});

test("graphics settings saved before the body choice existed load with the adventurer", () => {
  const storage = memoryStorage();
  storage.values.set(
    GRAPHICS_STORAGE_KEY,
    JSON.stringify({ shadows: true, horizonTreeReduction: 0, reducedEffects: false, firstPerson: true }),
  );
  assert.deepEqual(loadGraphicsSettings(storage), {
    shadows: true,
    horizonTreeReduction: 0,
    reducedEffects: false,
    firstPerson: true,
    figure: ADVENTURER,
  });
});

test("the first cut of the body choice (a skeleton switch) becomes the skeleton warrior", () => {
  const storage = memoryStorage();
  storage.values.set(
    GRAPHICS_STORAGE_KEY,
    JSON.stringify({ shadows: true, horizonTreeReduction: 0, reducedEffects: false, firstPerson: false, skeletonFigure: true }),
  );
  const loaded = loadGraphicsSettings(storage);
  assert.equal(loaded.figure, "skeleton");
  assert.ok(!("skeletonFigure" in loaded), "the old switch is not carried forward");
  storage.values.set(
    GRAPHICS_STORAGE_KEY,
    JSON.stringify({ shadows: true, horizonTreeReduction: 0, reducedEffects: false, firstPerson: false, skeletonFigure: false, figure: "dwarf" }),
  );
  assert.equal(loadGraphicsSettings(storage).figure, "dwarf", "an explicit body wins over the old switch");
});

test("the body is a closed set", () => {
  for (const id of ["adventurer", "skeleton", "hooded_skeleton", "dwarf", "adventuress", "warrior", "ranger", "mage"]) {
    assert.equal(isPlayerFigureId(id), true, id);
  }
  for (const id of ["", "king", "Skeleton", null, undefined, 3]) {
    assert.equal(isPlayerFigureId(id), false, String(id));
  }
});
