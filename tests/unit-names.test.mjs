import test from 'node:test';
import assert from 'node:assert/strict';
import { FACTIONS } from '../src/data/catalog.js';
import { generateUnitName, UNIT_NAME_FACTIONS } from '../src/data/unit-names.js';

test('every playable faction has a deterministic roster name pool', () => {
  assert.deepEqual([...UNIT_NAME_FACTIONS].sort(), Object.keys(FACTIONS).sort());
  for (const faction of Object.keys(FACTIONS)) {
    const first = generateUnitName(faction, 101);
    assert.ok(first.length > 3);
    assert.equal(first, generateUnitName(faction, 101));
    assert.notEqual(first, generateUnitName(faction, 102));
  }
});
