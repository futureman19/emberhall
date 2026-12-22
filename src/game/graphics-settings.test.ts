import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_GRAPHICS_SETTINGS,
  GRAPHICS_STORAGE_KEY,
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

test("graphics settings default to full quality and full effects", () => {
  const storage = memoryStorage();
  assert.deepEqual(loadGraphicsSettings(storage), DEFAULT_GRAPHICS_SETTINGS);
  assert.equal(DEFAULT_GRAPHICS_SETTINGS.reducedEffects, false);
  assert.equal(DEFAULT_GRAPHICS_SETTINGS.firstPerson, false);
  assert.equal(DEFAULT_GRAPHICS_SETTINGS.skeletonFigure, false);
});

test("graphics settings persist shadows, supported tree reductions and reduced effects", () => {
  const storage = memoryStorage();
  for (const horizonTreeReduction of [0, 15, 30] as const) {
    const settings: GraphicsSettings = {
      shadows: horizonTreeReduction !== 30,
      horizonTreeReduction,
      reducedEffects: horizonTreeReduction === 15,
      firstPerson: horizonTreeReduction === 0,
      skeletonFigure: horizonTreeReduction !== 15,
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
    skeletonFigure: false,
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
    skeletonFigure: false,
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
      skeletonFigure: false,
    });
  } finally {
    setPhoneTierOverride(null);
  }
});

test("the phone tier never overrides an explicit saved choice", () => {
  const storage = memoryStorage();
  storage.values.set(
    GRAPHICS_STORAGE_KEY,
    JSON.stringify({ shadows: true, horizonTreeReduction: 0, reducedEffects: true, firstPerson: true, skeletonFigure: true }),
  );
  setPhoneTierOverride(true);
  try {
    assert.deepEqual(loadGraphicsSettings(storage), {
      shadows: true,
      horizonTreeReduction: 0,
      reducedEffects: true,
      firstPerson: true,
      skeletonFigure: true,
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

test("graphics settings saved before the skeleton figure existed load with the adventurer", () => {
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
    skeletonFigure: false,
  });
});

test("the skeleton figure is a saved choice the phone tier does not make for you", () => {
  const storage = memoryStorage();
  saveGraphicsSettings(storage, { ...DEFAULT_GRAPHICS_SETTINGS, skeletonFigure: true });
  setPhoneTierOverride(true);
  try {
    assert.equal(loadGraphicsSettings(storage).skeletonFigure, true);
    assert.equal(loadGraphicsSettings(memoryStorage()).skeletonFigure, false);
  } finally {
    setPhoneTierOverride(null);
  }
});
