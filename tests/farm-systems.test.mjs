import test from 'node:test';
import assert from 'node:assert/strict';
import { FARM_CROPS, createFarmCycle, setFarmCrop, tickFarmCycle } from '../src/core/farm-systems.js';

test('farm cycle pauses without workers and advances through sowing, growth and harvest', () => {
  const farm = createFarmCycle('wheat');
  assert.equal(tickFarmCycle(farm, 10, 'Лето', 0), null);
  assert.equal(farm.phase, 'fallow');
  tickFarmCycle(farm, 10, 'Лето', 2);
  assert.equal(farm.phase, 'growing');
  tickFarmCycle(farm, 70, 'Лето', 2);
  assert.equal(farm.phase, 'ripe');
  const harvest = tickFarmCycle(farm, 1, 'Лето', 2);
  assert.equal(harvest.product, 'grain');
  assert.ok(harvest.amount > 0);
  assert.equal(farm.phase, 'fallow');
  assert.equal(farm.harvests, 1);
});

test('farm can switch crops only between cycles and crop output is correct', () => {
  const farm = createFarmCycle('wheat');
  assert.equal(setFarmCrop(farm, 'vegetables').ok, true);
  assert.equal(farm.crop, 'vegetables');
  farm.phase = 'growing';
  assert.equal(setFarmCrop(farm, 'oats').ok, false);
  assert.equal(FARM_CROPS.vegetables.product, 'vegetables');
  assert.equal(FARM_CROPS.barley.product, 'grain');
});

test('season and drought modify crop maturity and yield without zeroing production', () => {
  const summer = createFarmCycle('wheat');
  const winter = createFarmCycle('wheat');
  for (const farm of [summer, winter]) {
    tickFarmCycle(farm, 6, 'Лето', 3);
  }
  tickFarmCycle(summer, 70, 'Лето', 3);
  tickFarmCycle(winter, 70, 'Зима', 3);
  assert.equal(summer.phase, 'ripe');
  assert.equal(winter.phase, 'growing');
  const harvest = tickFarmCycle(summer, 1, 'Лето', 3, { droughtFactor: .5 });
  assert.ok(harvest.amount > 0);
});
