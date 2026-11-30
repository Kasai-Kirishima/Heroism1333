import test from 'node:test';
import assert from 'node:assert/strict';
import { SCORE_EVENTS, createScoreLedger, recordScoreEvent, rankScoreLedger } from '../src/core/score-system.js';

test('development, territory, combat and naval actions reward score', () => {
  const ledger = createScoreLedger(['player']);
  recordScoreEvent(ledger, 'player', 'build', { at: 2 });
  recordScoreEvent(ledger, 'player', 'capture', { at: 4 });
  recordScoreEvent(ledger, 'player', 'naval', { at: 7, note: 'Портовый рейс' });
  assert.equal(ledger.get('player').total, 118);
  assert.equal(ledger.get('player').lastActionAt, 7);
  assert.equal(ledger.get('player').events.at(-1).note, 'Портовый рейс');
});

test('losses and idling reduce score and remain visible in the event breakdown', () => {
  const ledger = createScoreLedger(['ai']);
  recordScoreEvent(ledger, 'ai', 'recruit');
  recordScoreEvent(ledger, 'ai', 'loseUnit');
  recordScoreEvent(ledger, 'ai', 'loseBuilding');
  recordScoreEvent(ledger, 'ai', 'idle');
  assert.equal(ledger.get('ai').total, -12);
  assert.equal(ledger.get('ai').breakdown.loseUnit, -5);
  assert.equal(ledger.get('ai').breakdown.idle, -2);
});

test('scoreboard ranks all factions and accepts safe explicit adjustments', () => {
  const ledger = createScoreLedger(['a', 'b', 'c']);
  recordScoreEvent(ledger, 'a', 'build');
  recordScoreEvent(ledger, 'b', 'capture');
  recordScoreEvent(ledger, 'c', 'idle');
  assert.deepEqual(rankScoreLedger(ledger).map(row => row.factionId), ['b', 'a', 'c']);
  recordScoreEvent(ledger, 'c', 'failedObjective', { amount: -9 });
  assert.equal(ledger.get('c').total, -11);
  assert.ok(SCORE_EVENTS.failedObjective.points < 0);
});
