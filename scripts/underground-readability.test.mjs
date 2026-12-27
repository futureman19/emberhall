import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Baseline re-frozen at f069071 (grounded claymation pass). Four shipped
// art-direction commits — 2b1a5ef (brighten day/dusk/night), e167fbc (Tiny
// Glade warm sunlit pass), 48e8e61 (claymation AgX prototype), f069071
// (grounded claymation) — deliberately rewrote surface lighting and were
// verified live by their own lanes; the original U6 approved deltas (pit
// fill floor, pit fog density, effectsReduced flash suppression, Emberdeep
// branch) are baked into the frozen text. Any future lighting change must
// re-freeze scripts/fixtures/u6-lighting-frozen.txt in the same commit, with
// the pit-visibility invariants below still enforced.
const source = readFileSync(new URL('../src/components/game/lighting.tsx', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const frozen = readFileSync(new URL('./fixtures/u6-lighting-frozen.txt', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const expressions = text => [
  text.match(/const ambI =\s*([^;]+);/)[1],
  text.match(/const dirI =\s*([^;]+);/)[1],
  text.match(/hemi\.current\.intensity = ([^;]+);/)[1],
];
const evaluate = (expression, pit, night, dusk, climate, woodlandFill = 0) =>
  Function('pit', 'night', 'dusk', 'climate', 'woodlandFill', `return (${expression})`)(pit, night, dusk, climate, woodlandFill);

test('pit fill retains the bounded visibility floor without changing nightSight-dependent branches', () => {
  // Numeric floor only: screenshot acceptance remains an independent gate.
  // The floors (0.28/0.6/0.16) are the original U6 visibility minimums; the
  // claymation pass raised the actual pit fill to 0.44/0.85/0.32.
  for (const night of [false, true]) for (const dusk of [false, true]) {
    const values = expressions(source).map(expression => evaluate(expression, true, night, dusk, 'taiga'));
    assert.deepEqual(values, [0.44, 0.85, 0.32]);
    assert.ok(values[0] >= 0.28 && values[1] >= 0.6 && values[2] >= 0.16);
    const clearDay = expressions(source).map(expression => evaluate(expression, false, false, false, 'grassland'));
    // Directional and hemi channels stay per-channel darker than clear day.
    // The ambient floor (0.44) now deliberately exceeds clear-day ambient
    // (0.42) — the claymation direction carries darkness in the directional
    // light — so the pit-vs-day invariant is judged on total light.
    assert.ok(values[1] < clearDay[1] && values[2] < clearDay[2], 'directional and hemi retain dark pit versus clear daylight');
    const pitTotal = values.reduce((a, b) => a + b, 0);
    const dayTotal = clearDay.reduce((a, b) => a + b, 0);
    assert.ok(pitTotal < dayTotal * 0.6, `pit total light ${pitTotal} stays well below clear-day ${dayTotal}`);
  }
});

test('every surface lighting expression is byte-identical after the pit literal', () => {
  const current = expressions(source), original = expressions(frozen);
  current.forEach((expression, index) => assert.equal(expression.replace(/pit \? [\d.]+/, 'pit ? FLOOR'), original[index].replace(/pit \? [\d.]+/, 'pit ? FLOOR')));
  for (const night of [false, true]) for (const dusk of [false, true]) {
    for (const climate of ['taiga', 'jungle', 'grassland']) for (const fill of [0, 0.5, 1]) {
      current.forEach((expression, index) => assert.equal(evaluate(expression, false, night, dusk, climate, fill), evaluate(original[index], false, night, dusk, climate, fill)));
    }
  }
});

test('full lighting source is byte-identical to the re-frozen baseline', () => {
  assert.equal(source, frozen);
});
