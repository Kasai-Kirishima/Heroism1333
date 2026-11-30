import test from 'node:test';
import assert from 'node:assert/strict';
import { getAIDifficulty } from '../src/core/ai-balance.js';
import { simulateStrategy } from './ai-strategy-model.mjs';

test('ten-minute strategy simulation develops workers, buildings and combat forces',()=>{
  for(const difficulty of ['easy','normal','hard','expert']) {
    const result=simulateStrategy({difficulty,seconds:600});
    assert.ok(result.workers>=8,`${difficulty}: workers stalled at ${result.workers}`);
    assert.ok(result.buildings>=7,`${difficulty}: settlement did not expand (${result.buildings})`);
    assert.ok(result.combat>=12,`${difficulty}: army did not grow (${result.combat})`);
    assert.ok(result.waves>=1,`${difficulty}: no expedition launched`);
    assert.ok(result.combat<=getAIDifficulty(difficulty).unitCap,`${difficulty}: army cap exceeded`);
  }
});

test('AI without starting army builds up and eventually forms a force',()=>{
  for(const difficulty of ['easy','normal','hard','expert']) {
    const result=simulateStrategy({difficulty,startArmy:false,seconds:600});
    assert.ok(result.combat>=8,`${difficulty}: no-start build-up too slow (${result.combat})`);
    assert.ok(result.waves>=1,`${difficulty}: no-start AI never attacks`);
  }
});

test('personality archetypes generate different army tempo and worker scale',()=>{
  const aggressor=simulateStrategy({personalityKey:'aggressor',seconds:600});
  const economist=simulateStrategy({personalityKey:'economist',seconds:600});
  assert.ok(economist.workers>=aggressor.workers);
  assert.ok(aggressor.waves>=economist.waves);
});
