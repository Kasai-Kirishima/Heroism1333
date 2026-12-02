import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { selectMostInjuredAlly } from '../src/core/ai-brain.js';
import { findPathAStar } from '../src/core/navigation.js';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const gameSource = read('../src/core/game.js');

test('healer target selection picks the most injured ally and uses distance as a tie-breaker', () => {
  const healer = { id: 1, factionId: 'blue', x: 0, z: 0 };
  const distantCritical = { id: 2, factionId: 'blue', x: 40, z: 0, alive: true, hp: 10, maxHp: 100 };
  const nearbyCritical = { id: 3, factionId: 'blue', x: 4, z: 0, alive: true, hp: 10, maxHp: 100 };
  const lessInjured = { id: 4, factionId: 'blue', x: 1, z: 0, alive: true, hp: 40, maxHp: 100 };
  const enemy = { id: 5, factionId: 'red', x: 1, z: 0, alive: true, hp: 1, maxHp: 100 };
  const dead = { id: 6, factionId: 'blue', x: 1, z: 0, alive: false, hp: 1, maxHp: 100 };
  assert.equal(selectMostInjuredAlly(healer, [distantCritical, nearbyCritical, lessInjured, enemy, dead]), nearbyCritical);
});

test('healer scans are cached and combat target selection avoids filter/map/sort allocation chains', () => {
  assert.match(gameSource, /_healRescanAt/);
  assert.match(gameSource, /selectMostInjuredAlly\(u, units\)/);
  const finder = gameSource.slice(gameSource.indexOf('  findHostileFor('), gameSource.indexOf('  playerAutoDefend('));
  assert.match(finder, /unitSpatialGrid\.get/);
  assert.doesNotMatch(finder, /\.filter\(|\.map\(|\.sort\(/);
});

test('A* numeric-key navigation still routes around obstacles on a medium map', () => {
  const blocked = (x, z) => Math.abs(x) < 5 && z > -30 && z < 30;
  const path = findPathAStar({ x: -72, z: 0 }, { x: 72, z: 0 }, (x, z) => !blocked(x, z), {
    mapSize: 512, cellSize: 3, margin: 180, maxNodes: 14000, maxPath: 360
  });
  assert.ok(path.length > 0);
  assert.ok(path.every(point => !blocked(point.x, point.z)));
  assert.ok(path.at(-1).x > 65);
});

test('AI strategic ticks reuse the same hostile roster for threats and recruitment', () => {
  const strategy = gameSource.slice(gameSource.indexOf('  strategyTick('), gameSource.indexOf('  assignAIWorkerJobs('));
  assert.match(strategy, /const hostileUnits = allUnits\.filter/);
  assert.match(strategy, /for \(const unit of hostileUnits\)/);
  assert.match(strategy, /enemyUnits: hostileUnits/);
  assert.equal((strategy.match(/const hostileUnits = allUnits\.filter/g) || []).length, 1);
});

test('unit collision checks scan spatial buckets directly instead of allocating neighbourhood arrays', () => {
  const collision = gameSource.slice(gameSource.indexOf('  canOccupyUnitPosition('), gameSource.indexOf('  moveTowards('));
  assert.match(collision, /buildingSpatialGrid\.get/);
  assert.match(collision, /unitSpatialGrid\.get/);
  assert.doesNotMatch(collision, /nearbyBuildings\(|nearbyUnits\(/);
});
