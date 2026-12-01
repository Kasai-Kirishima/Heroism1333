import test from 'node:test';
import assert from 'node:assert/strict';
import { FACTIONS, BUILDINGS } from '../src/data/catalog.js';
import {
  AI_DIFFICULTIES,
  getAIDifficulty,
  makeAIStartingStock,
  canAffordStock,
  spendStock,
  areFactionsHostile
} from '../src/core/ai-balance.js';

const ORDER = ['easy', 'normal', 'hard', 'expert'];
const RECRUITS = [
  { cost: { food: 45, gold: 15 }, seconds: 12 },
  { cost: { food: 40, wood: 20 }, seconds: 12.5 },
  { cost: { food: 35, wood: 10 }, seconds: 10 },
  { cost: { food: 22 }, seconds: 6 }
];

function simulateBot(key, startArmy = true, seconds = 600) {
  const p = getAIDifficulty(key);
  const stock = makeAIStartingStock();
  let combat = startArmy ? 7 : 0;
  let workers = 2;
  const desiredWorkers = p.unitCap >= 20 ? 5 : p.unitCap >= 15 ? 4 : 3;
  let queue = null;
  let recruitIndex = 0;
  let waveTimer = Math.max(140, p.waveSeconds * 1.1);
  let waveCount = 0;
  const waveTimes = [];
  for (let t = 1; t <= seconds; t++) {
    stock.food += .58 * p.income;
    stock.wood += .34 * p.income;
    stock.stone += .13 * p.income;
    stock.gold += .065 * p.income;
    if (!queue && combat < p.unitCap) {
      const recruit = RECRUITS[recruitIndex % RECRUITS.length];
      if (canAffordStock(stock, recruit.cost)) {
        spendStock(stock, recruit.cost);
        queue = { left: Math.max(5, recruit.seconds * p.recruitFactor) };
        recruitIndex++;
      }
    }
    if (queue) {
      queue.left -= 1;
      if (queue.left <= 0) { combat++; queue = null; }
    }
    if (workers < desiredWorkers && stock.food >= 35) {
      stock.food -= 35;
      workers++;
    }
    waveTimer--;
    const minForce = key === 'easy' ? 5 : key === 'expert' ? 4 : 6;
    if (waveTimer <= 0 && combat >= minForce) {
      waveCount++;
      waveTimes.push(t);
      waveTimer = p.waveSeconds;
    }
  }
  return { combat, workers, waveCount, waveTimes, stock };
}

test('difficulty profiles progress in a predictable order', () => {
  const profiles = ORDER.map(getAIDifficulty);
  for (let i = 1; i < profiles.length; i++) {
    assert.ok(profiles[i].income >= profiles[i - 1].income);
    assert.ok(profiles[i].unitCap >= profiles[i - 1].unitCap);
    assert.ok(profiles[i].damage >= profiles[i - 1].damage);
  }
  assert.deepEqual(getAIDifficulty('unknown'), AI_DIFFICULTIES.normal);
});

test('AI stock spending is atomic and never overspends', () => {
  const stock = makeAIStartingStock();
  assert.equal(canAffordStock(stock, { food: 45, gold: 15 }), true);
  assert.equal(spendStock(stock, { food: 45, gold: 15 }), true);
  assert.equal(stock.food, 185);
  assert.equal(stock.gold, 55);
  const before = { ...stock };
  assert.equal(spendStock(stock, { food: 9999, wood: 9999 }), false);
  assert.deepEqual(stock, before);
});

test('ten-minute AI balance: caps, waves and no early rush', () => {
  const withArmy = ORDER.map(key => [key, simulateBot(key, true)]);
  for (const [key, result] of withArmy) {
    assert.ok(result.waveTimes.length >= 2, `${key} should launch more than one wave in 10 minutes`);
    assert.ok(result.waveTimes[0] >= 140, `${key} rushed before 140 seconds`);
    assert.ok(result.combat <= getAIDifficulty(key).unitCap);
  }
  for (let i = 1; i < withArmy.length; i++) {
    assert.ok(withArmy[i][1].combat >= withArmy[i - 1][1].combat);
  }
});

test('AI without a starting army can still recruit and form an attacking force', () => {
  for (const key of ORDER) {
    const result = simulateBot(key, false);
    assert.ok(result.combat >= 7, `${key} failed to build up an army`);
    assert.ok(result.waveTimes.length >= 1, `${key} did not launch a first attack`);
  }
});


test('multiple computer factions are hostile to each other, not treated as one AI team', () => {
  const france = { faction: 'enemy', factionId: 'france' };
  const poland = { faction: 'enemy', factionId: 'poland' };
  const sameFrance = { faction: 'enemy', factionId: 'france' };
  const player = { faction: 'player', factionId: 'england' };
  assert.equal(areFactionsHostile(france, poland), true);
  assert.equal(areFactionsHostile(france, sameFrance), false);
  assert.equal(areFactionsHostile(france, player), true);
});

test('each opponent receives independent resource stock', () => {
  const france = makeAIStartingStock();
  const poland = makeAIStartingStock();
  france.food -= 100;
  france.gold += 25;
  assert.equal(poland.food, 230);
  assert.equal(poland.gold, 70);
});


test('content catalogue retains all design-bible factions and buildings', () => {
  assert.equal(Object.keys(FACTIONS).length, 23);
  assert.ok(Object.keys(BUILDINGS).length >= 34, 'building catalogue may expand beyond the original 34');
  for (const id of ['fishingHut', 'herbGarden', 'saltworks']) assert.ok(BUILDINGS[id], `${id} extends food and medicine production`);
  for (const [id, building] of Object.entries(BUILDINGS)) {
    assert.ok(building.name, `${id} needs a display name`);
    assert.ok(Number.isFinite(building.hp) && building.hp > 0, `${id} needs positive HP`);
    assert.ok(Number.isFinite(building.size) && building.size > 0, `${id} needs a footprint`);
    assert.ok(Number.isFinite(building.buildTime) && building.buildTime >= 0, `${id} needs a build time`);
    assert.ok(building.cost && typeof building.cost === 'object', `${id} needs a cost table`);
  }
});

test('AI tuning is less overwhelming while preserving clear difficulty progression', () => {
  const easy = getAIDifficulty('easy');
  const normal = getAIDifficulty('normal');
  const hard = getAIDifficulty('hard');
  const expert = getAIDifficulty('expert');
  assert.ok(normal.income < 1.22 && normal.unitCap < 76 && normal.waveSeconds > 165);
  assert.ok(normal.recruitFactor > .96 && normal.attackRange < 11);
  assert.ok(easy.unitCap < normal.unitCap && normal.unitCap < hard.unitCap && hard.unitCap < expert.unitCap);
  assert.ok(easy.waveSeconds > normal.waveSeconds && normal.waveSeconds > hard.waveSeconds && hard.waveSeconds > expert.waveSeconds);
});
