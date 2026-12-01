import test from 'node:test';
import assert from 'node:assert/strict';
import { TIME_SPEEDS, normalizeTimeSpeed, nextTimeSpeed, getSimulationSteps } from '../src/core/time-control.js';

test('time speed selector exposes a sensible set of slow and fast rates', () => {
  assert.deepEqual(TIME_SPEEDS, [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 56, 64, 80, 96, 112, 128]);
  assert.equal(nextTimeSpeed(8), 9, 'normal and observer sessions share the full speed range');
  assert.equal(nextTimeSpeed(8, 1, 128), 9, 'speed selector preserves the requested intermediate steps');
  assert.equal(nextTimeSpeed(64, 1, 128), 80);
  assert.equal(normalizeTimeSpeed(1), 1);
  assert.equal(normalizeTimeSpeed('bad'), 1);
  assert.equal(normalizeTimeSpeed(3.4), 3.5);
});

test('time speed cycles in both directions and wraps', () => {
  assert.equal(nextTimeSpeed(1), 1.25);
  assert.equal(nextTimeSpeed(1, -1), 0.75);
  assert.equal(nextTimeSpeed(8), 9);
  assert.equal(nextTimeSpeed(0.25, -1), 128);
});

test('simulation delta is split into safe substeps at maximum speed', () => {
  const steps = getSimulationSteps(1 / 60, 8);
  assert.ok(steps.length > 1);
  assert.ok(steps.every(step => step <= 1 / 30 + 1e-10));
  const simulated = steps.reduce((sum, step) => sum + step, 0);
  assert.ok(Math.abs(simulated - (1 / 60) * 8) < 1e-8);
});

test('long browser stalls are clamped without limiting render callbacks', async () => {
  const steps = getSimulationSteps(2, 8);
  const total = steps.reduce((sum, step) => sum + step, 0);
  assert.ok(Math.abs(total - 0.4) < 1e-8, 'simulation catch-up is protected against tab suspension');
  const fs = await import('node:fs/promises');
  const gameSource = await fs.readFile(new URL('../src/core/game.js', import.meta.url), 'utf8');
  const html = await fs.readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(gameSource, /requestAnimationFrame\(this\.animate\)/);
  assert.doesNotMatch(gameSource, /setTimeout\s*\(\s*this\.animate/);
  assert.match(gameSource, /this\.frameLimit\s*=\s*Math\.max\(0/);
  assert.match(gameSource, /const renderInterval\s*=\s*this\.frameLimit/);
  assert.match(html, /id="fps-limit"[\s\S]*?value="0" selected>Без ограничения/);
});
