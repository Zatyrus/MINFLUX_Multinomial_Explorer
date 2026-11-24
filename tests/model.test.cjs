'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../src/model.js');
const simulation = require('../src/simulation.js');

const experiment = {
  geometry: 'triangle-center', K: 4, N: 70, L: 80, b: 240,
  backgroundMode: 'fixed', nominalSBR: 10, x: 10, y: -7, z: 0,
  seed: 20261016, trials: 320, quality: 'standard'
};

test('expected fractions in exposure order for the README example', () => {
  const actual = model.probabilities([10, -7], 80, 4, 240, 'triangle-center');
  const expected = [0.4010383889238514, 0.3778823667444228, 0.1598772304865401, 0.06120201384518564];
  assert.equal(actual.length, expected.length);
  expected.forEach((p, i) => assert.ok(Math.abs(p - actual[i]) < 1e-12));
  assert.ok(Math.abs(actual.reduce((sum, p) => sum + p, 0) - 1) < 1e-12);
});

test('320 seeded fits reproduce trial one and conserve the photon budget', async () => {
  let completed;
  await simulation.run(experiment, result => { if (result.done) completed = result; });
  assert.equal(completed.estimates.length, 320);
  assert.deepEqual(completed.observed[0], [29, 29, 6, 6]);
  for (const counts of completed.observed) assert.equal(counts.reduce((sum, count) => sum + count), 70);
  const [x, y] = completed.estimates[0];
  assert.ok(Math.abs(x - 17.39583333333333) < 1e-8);
  assert.ok(Math.abs(y + 10.041666666666668) < 1e-8);
});
