import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addFoodProduct, consumeFood, spoilFood, dynamicMarketPrice, executeMarketTrade,
  getSeasonMovementFactor, getTownSpecializationBonus, canUpgradeBuilding,
  getFactionMechanic, getFactionUnitDamageBonus, getFactionMovementBonus, getFactionAdjustedCost
} from '../src/core/economy-systems.js';

test('food goods update both product stocks and aggregate nutrition', () => {
  const stock = { food: 0, grain: 0, meat: 0 };
  assert.equal(addFoodProduct(stock, 'meat', 10), 12.5);
  assert.equal(stock.meat, 10);
  assert.equal(stock.food, 12.5);
});

test('food consumption removes perishable products before grain', () => {
  const stock = { food: 40, milk: 10, meat: 10, grain: 30 };
  consumeFood(stock, 8);
  assert.equal(stock.food, 32);
  assert.equal(stock.milk, 0);
  assert.equal(stock.meat, 10);
  assert.equal(stock.grain, 30);
});

test('storehouses and salt reduce food spoilage', () => {
  const open = { food: 100, meat: 50, milk: 50, fish: 50, vegetables: 50, salt: 0 };
  const protectedStock = structuredClone(open);
  const openLoss = spoilFood(open, 60, 0);
  const protectedLoss = spoilFood(protectedStock, 60, 3);
  assert.ok(openLoss > protectedLoss);
  assert.ok(protectedStock.food > open.food);
});

test('dynamic prices rise with scarcity and fall with surplus', () => {
  const scarce = dynamicMarketPrice({ wood: 5 }, 'wood');
  const surplus = dynamicMarketPrice({ wood: 500 }, 'wood');
  assert.ok(scarce > surplus);
  assert.equal(dynamicMarketPrice({}, 'unknown'), null);
});

test('market trades validate funds and preserve food accounting', () => {
  const stock = { gold: 300, food: 10, grain: 10 };
  const bought = executeMarketTrade(stock, 'grain', 'buy', 20);
  assert.equal(bought.ok, true);
  assert.equal(stock.grain, 30);
  assert.equal(stock.food, 30);
  const sold = executeMarketTrade(stock, 'grain', 'sell', 10);
  assert.equal(sold.ok, true);
  assert.equal(stock.grain, 20);
  assert.equal(stock.food, 20);
  assert.equal(executeMarketTrade(stock, 'stone', 'buy', 500).ok, false);
});

test('season and weather factors slow movement without making units immobile', () => {
  assert.ok(getSeasonMovementFactor('Лето', 'clear', true) > getSeasonMovementFactor('Зима', 'snow', false, 'cavalry'));
  assert.ok(getSeasonMovementFactor('Зима', 'snow', false, 'cavalry') >= .65);
});

test('town specialization produces distinct economic and morale effects', () => {
  assert.equal(getTownSpecializationBonus('agriculture', 'food'), .25);
  assert.equal(getTownSpecializationBonus('trade', 'trade'), .30);
  assert.equal(getTownSpecializationBonus('religious', 'morale'), .18);
});

test('stone upgrades only apply to eligible complete buildings', () => {
  assert.equal(canUpgradeBuilding({ type: 'house', complete: true, upgraded: false }), true);
  assert.equal(canUpgradeBuilding({ type: 'house', complete: false, upgraded: false }), false);
  assert.equal(canUpgradeBuilding({ type: 'town', complete: true, upgraded: false }), false);
});

test('faction mechanics grant clear but bounded gameplay differences', () => {
  assert.equal(getFactionMechanic('novgorod', 'tradeIncome'), .22);
  assert.ok(getFactionUnitDamageBonus('england', 'archer') > getFactionUnitDamageBonus('france', 'archer'));
  assert.ok(getFactionUnitDamageBonus('scotland', 'spearman', { type: 'heavyCavalry' }) > .3);
  assert.ok(getFactionMovementBonus('brodniki', 'lightCavalry') > 0);
  assert.ok(getFactionAdjustedCost('lithuania', { wood: 100 }, 'building').wood < 100);
  assert.ok(getFactionAdjustedCost('teutons', { wood: 100 }, 'building').wood > 100);
  assert.ok(getFactionAdjustedCost('yuan', { food: 100 }, 'unit', 'militia').food < 100);
});
