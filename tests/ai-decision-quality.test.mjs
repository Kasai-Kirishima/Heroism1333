import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { estimateArmyStrength, shouldLaunchAttack, chooseRecruitment, chooseStrategicTown } from '../src/core/ai-brain.js';

const stock = { food: 2000, wood: 2000, stone: 2000, gold: 1000, iron: 500, coal: 300, horses: 50 };

test('army strength reflects casualties and ignores workers and dead units', () => {
  const healthy = [
    { type: 'swordsman', alive: true, hp: 155, maxHp: 155 },
    { type: 'archer', alive: true, hp: 105, maxHp: 105 }
  ];
  const wounded = [
    { type: 'swordsman', alive: true, hp: 35, maxHp: 155 },
    { type: 'archer', alive: true, hp: 20, maxHp: 105 },
    { type: 'worker', alive: true, hp: 75, maxHp: 75 },
    { type: 'heavyInfantry', alive: false, hp: 0, maxHp: 225 }
  ];
  assert.ok(estimateArmyStrength(healthy) > estimateArmyStrength(wounded));
  assert.equal(estimateArmyStrength([{ type: 'worker', alive: true }]), 0);
});

test('AI waits before attacking a much stronger fortified garrison', () => {
  const base = { combat: 22, reserve: 5, waveTimer: 0, targetAvailable: true, minForce: 7, forceStrength: 310, enemyStrength: 380 };
  assert.equal(shouldLaunchAttack({ ...base, personality: 'balanced' }), false);
  assert.equal(shouldLaunchAttack({ ...base, personality: 'aggressor' }), true);
});

test('AI accepts an opportunity to join an ongoing siege or strike a weakened town', () => {
  const base = { combat: 18, reserve: 4, waveTimer: 0, targetAvailable: true, minForce: 7, forceStrength: 300, enemyStrength: 350 };
  assert.equal(shouldLaunchAttack({ ...base, personality: 'balanced' }), false);
  assert.equal(shouldLaunchAttack({ ...base, personality: 'balanced', enemyUnderPressure: true }), true);
  assert.equal(shouldLaunchAttack({ ...base, personality: 'balanced', targetHealthRatio: .2 }), true);
});

test('AI recruitment still chooses counters and respects unlocked buildings', () => {
  const own = Array.from({ length: 8 }, (_, i) => ({ type: i < 7 ? 'swordsman' : 'archer', alive: true }));
  const enemy = Array.from({ length: 10 }, (_, i) => ({ type: i < 8 ? 'lightCavalry' : 'swordsman', alive: true }));
  const selected = chooseRecruitment({ ownUnits: own, enemyUnits: enemy, stock, available: {} });
  assert.equal(selected, 'spearman');
});

test('strategic town selection uses a single-pass best candidate search', () => {
  const origin = { x: 0, z: 0 };
  const near = { id: 1, type: 'town', x: 35, z: 0, hp: 100, maxHp: 100, factionId: 'red' };
  const weak = { id: 2, type: 'town', x: 70, z: 0, hp: 30, maxHp: 100, factionId: 'blue' };
  assert.equal(chooseStrategicTown(origin, 'green', [near, weak], [], [], 'opportunist'), weak);
  const src = fs.readFileSync(new URL('../src/core/ai-brain.js', import.meta.url), 'utf8');
  const selector = src.slice(src.indexOf('export function chooseStrategicTown'), src.indexOf('/** Desired worker distribution'));
  assert.doesNotMatch(selector, /\.map\(|\.sort\(/);
});

test('game strategy evaluates enemy garrisons and periodically reconsiders a stale target', () => {
  const gameSource = fs.readFileSync(new URL('../src/core/game.js', import.meta.url), 'utf8');
  const strategy = gameSource.slice(gameSource.indexOf('  strategyTick('), gameSource.indexOf('  assignAIWorkerJobs('));
  assert.match(strategy, /forceStrength: estimateArmyStrength\(expeditionForce\)/);
  assert.match(strategy, /enemyStrength: targetDefenseStrength/);
  assert.match(strategy, /ai\.nextTargetReviewAt/);
  assert.match(strategy, /alternativeScore \+ 28 < currentScore/);
});

test('recruitment selector scores candidates without allocating or sorting a candidate list', () => {
  const source = fs.readFileSync(new URL('../src/core/ai-brain.js', import.meta.url), 'utf8');
  const selector = source.slice(source.indexOf('export function chooseRecruitment'), source.indexOf('/** Relative combat power'));
  assert.match(selector, /for \(const option of TRAINING_OPTIONS\)/);
  assert.doesNotMatch(selector, /\.filter\(|\.map\(|\.sort\(/);
});
