import test from 'node:test';
import assert from 'node:assert/strict';
import { createDiplomacyState, tickDiplomacyTrade } from '../src/core/diplomacy.js';

test('trade agreements move surplus goods toward the partner in shortage', () => {
  const diplomacy = createDiplomacyState(['a', 'b'], 'trade');
  const stocks = {
    a: { grain: 200, gold: 0, food: 200 },
    b: { grain: 0, gold: 100, food: 0 }
  };
  const transfers = tickDiplomacyTrade(diplomacy, 30, stocks);
  assert.equal(transfers.length, 1);
  assert.equal(transfers[0].resource, 'grain');
  assert.equal(transfers[0].amount, 8);
  assert.equal(stocks.a.grain, 192);
  assert.equal(stocks.b.grain, 8);
  assert.ok(stocks.a.gold > 0);
  assert.ok(stocks.b.gold < 100);
});

test('trade agreement waits when the importing faction cannot pay', () => {
  const diplomacy = createDiplomacyState(['a', 'b'], 'trade');
  const stocks = { a: { wood: 200, gold: 0 }, b: { wood: 0, gold: 0 } };
  assert.deepEqual(tickDiplomacyTrade(diplomacy, 30, stocks), []);
  assert.equal(stocks.a.wood, 200);
  assert.equal(stocks.b.wood, 0);
});
