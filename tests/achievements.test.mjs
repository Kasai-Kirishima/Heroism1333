import test from 'node:test';
import assert from 'node:assert/strict';
import { AchievementTracker, ACHIEVEMENT_DEFINITIONS, ACHIEVEMENT_STORAGE_KEY } from '../src/core/achievements.js';

function makeStorage() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), data };
}

test('first session, first building, recruit and first blood unlock on exact events', () => {
  const storage = makeStorage();
  const unlocked = [];
  const tracker = new AchievementTracker({ storage, onUnlock: item => unlocked.push(item.id) });
  tracker.record('matchStarted');
  tracker.record('buildingCompleted', { type: 'house' });
  tracker.record('unitTrained', { type: 'swordsman' });
  tracker.record('enemyUnitDefeated', { isNight: true });
  assert.deepEqual(unlocked, ['first-match', 'first-building', 'first-recruit', 'first-blood', 'night-raid']);
  assert.equal(tracker.unlocked.length, 5);
  assert.equal(tracker.stats.nightKills, 1);
  assert.ok(storage.data.has(ACHIEVEMENT_STORAGE_KEY));
});

test('achievement history persists and does not unlock twice after reload', () => {
  const storage = makeStorage();
  let calls = 0;
  const first = new AchievementTracker({ storage, onUnlock: () => calls++ });
  first.record('matchStarted');
  assert.equal(calls, 1);
  const second = new AchievementTracker({ storage, onUnlock: () => calls++ });
  second.record('matchStarted');
  assert.equal(calls, 1);
  assert.ok(second.unlocked.includes('first-match'));
});

test('milestone progress, exploration and army peak are monotonic', () => {
  const tracker = new AchievementTracker({ storage: makeStorage() });
  tracker.record('buildingCompleted', { type: 'house' });
  tracker.record('buildingCompleted', { type: 'farm' });
  tracker.updateArmyPeak(24);
  tracker.updateArmyPeak(10);
  tracker.updateExploration(27.5);
  tracker.updateExploration(12);
  assert.equal(tracker.stats.buildingsBuilt, 2);
  assert.equal(tracker.stats.uniqueBuildings.length, 2);
  assert.equal(tracker.stats.armyPeak, 24);
  assert.equal(tracker.stats.exploredPercent, 27.5);
  assert.ok(tracker.unlocked.includes('explorer'));
  assert.ok(!tracker.unlocked.includes('cartographer'));
});

test('victory context awards hard, no-starting-army and multi-front achievements', () => {
  const tracker = new AchievementTracker({ storage: makeStorage() });
  tracker.record('matchWon', {}, { hardOpponent: true, startArmy: false, opponentCount: 3 });
  assert.ok(tracker.unlocked.includes('first-victory'));
  assert.ok(tracker.unlocked.includes('hard-won'));
  assert.ok(tracker.unlocked.includes('without-army'));
  assert.ok(tracker.unlocked.includes('many-fronts'));
});

test('definition IDs are unique and achievement totals match the UI catalogue', () => {
  const ids = ACHIEVEMENT_DEFINITIONS.map(item => item.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, 24);
  for (const item of ACHIEVEMENT_DEFINITIONS) {
    assert.ok(item.title && item.description && item.category && item.points > 0);
  }
});
