import test from 'node:test';
import assert from 'node:assert/strict';
import { createDiplomacyState, getDiplomacyPair, sendPigeonMessage } from '../src/core/diplomacy.js';

test('pigeon reinforcements require an alliance and use a cooldown', () => {
  const state = createDiplomacyState(['player', 'ally'], 'war');
  assert.equal(sendPigeonMessage(state, 'player', 'ally', 'reinforcements', 20).ok, false);
  const pair = getDiplomacyPair(state, 'player', 'ally');
  pair.status = 'alliance';
  const sent = sendPigeonMessage(state, 'player', 'ally', 'reinforcements', 20);
  assert.equal(sent.ok, true);
  assert.equal(state.mail.length, 1);
  assert.equal(sendPigeonMessage(state, 'player', 'ally', 'reinforcements', 80).ok, false);
  assert.equal(sendPigeonMessage(state, 'player', 'ally', 'reinforcements', 210).ok, true);
});

test('pigeon mail validates sender, receiver and message type', () => {
  const state = createDiplomacyState(['player', 'ally'], 'alliance');
  assert.equal(sendPigeonMessage(state, 'player', 'player', 'reinforcements', 0).ok, false);
  assert.equal(sendPigeonMessage(state, 'player', 'ally', 'unknown', 0).ok, false);
});
