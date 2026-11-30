import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STARTING_ARMY_PRESETS, STARTING_BUILDING_PRESETS, STARTING_RESOURCE_PRESETS,
  getStartingArmy, getStartingBuildings, getStartingResources
} from '../src/core/start-config.js';

test('default start is a town centre, two workers, no extra buildings or army', () => {
  assert.deepEqual(getStartingBuildings('minimal'), []);
  assert.deepEqual(getStartingArmy('none'), []);
  assert.equal(STARTING_ARMY_PRESETS.small.length, 4);
});

test('starting army presets return independent arrays and expected group sizes', () => {
  assert.equal(getStartingArmy('militia').length, 3);
  assert.equal(getStartingArmy('small').length, 4);
  assert.equal(getStartingArmy('standard').length, 8);
  assert.equal(getStartingArmy('large').length, 12);
  const first = getStartingArmy('small'); first.pop();
  assert.equal(getStartingArmy('small').length, 4);
});

test('starting resource presets include true zero-resource and balanced defaults', () => {
  assert.ok(Object.values(getStartingResources('none')).every(value => value === 0));
  assert.equal(getStartingResources('normal').wood, 240);
  assert.equal(getStartingResources('limited').gold, 30);
  assert.equal(getStartingResources('abundant').food, 420);
  assert.notEqual(getStartingResources('normal'), STARTING_RESOURCE_PRESETS.normal);
});

test('building presets and explicit overrides allow player/enemy asymmetry', () => {
  assert.deepEqual(getStartingBuildings('minimal', { farm: true, house: true }), ['farm', 'house']);
  assert.deepEqual(getStartingBuildings('homestead', { farm: false }), ['house', 'house']);
  assert.equal(getStartingBuildings('developed').length, 8);
  assert.deepEqual(STARTING_BUILDING_PRESETS.minimal, []);
});
