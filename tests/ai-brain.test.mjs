import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_PERSONALITIES, getAIPersonality, countArmyComposition, chooseRecruitment,
  scoreStrategicTown, chooseStrategicTown, getWorkerTargets, chooseAIBuilding, getAISpecialization,
  shouldLaunchAttack, isMovementOrder, scoreCombatTarget
} from '../src/core/ai-brain.js';

test('AI personalities are deterministic and behaviourally distinct', () => {
  const ids = Array.from({length: 5}, (_, i) => getAIPersonality(null, i).id);
  assert.equal(new Set(ids).size, 5);
  assert.ok(AI_PERSONALITIES.aggressor.aggression > AI_PERSONALITIES.defender.aggression);
  assert.ok(AI_PERSONALITIES.economist.workerBias > AI_PERSONALITIES.aggressor.workerBias);
});

test('army composition counts only living combat units', () => {
  const comp = countArmyComposition([
    {type:'worker',alive:true},{type:'spearman',alive:true},{type:'spearman',alive:true},
    {type:'archer',alive:false},{type:'archer',alive:true}
  ]);
  assert.equal(comp.total, 3);
  assert.equal(comp.counts.spearman, 2);
  assert.ok(Math.abs(comp.share('spearman') - 2/3) < 1e-9);
});

test('recruitment counters cavalry and unlocks advanced units only after buildings exist', () => {
  const own = Array.from({length:10},(_,i)=>({type:i<8?'swordsman':'archer',alive:true}));
  const enemy = Array.from({length:8},(_,i)=>({type:i<6?'lightCavalry':'swordsman',alive:true}));
  const stock = {food:1000,wood:1000,stone:1000,gold:1000};
  const early = chooseRecruitment({ownUnits:own,enemyUnits:enemy,stock,available:{}});
  assert.equal(early, 'spearman');
  const late = chooseRecruitment({ownUnits:own,enemyUnits:enemy,stock,available:{archery:true,stable:true,smithy:true}});
  assert.ok(['spearman','archer','crossbowman','heavyInfantry','lightCavalry','horseArcher'].includes(late));
});

test('strategic target avoids own town and prefers a weaker nearby enemy capital', () => {
  const origin={x:0,z:0};
  const own={type:'town',x:0,z:0,hp:100,factionId:'a'};
  const closeStrong={type:'town',x:30,z:0,hp:100,factionId:'b'};
  const farWeak={type:'town',x:70,z:0,hp:35,maxHp:100,factionId:'c'};
  const choice=chooseStrategicTown(origin,'a',[own,closeStrong,farWeak],[],[],'opportunist');
  assert.equal(choice, farWeak);
  assert.equal(scoreStrategicTown(origin,own,[],[],'a'),Infinity);
});

test('worker allocation responds to shortages and covers all key work types', () => {
  const foodLow=getWorkerTargets({food:20,wood:150,stone:100,gold:60},20,3);
  const woodLow=getWorkerTargets({food:200,wood:10,stone:100,gold:60},20,3);
  assert.ok(foodLow.food+foodLow.farm > woodLow.food+woodLow.farm);
  assert.ok(woodLow.wood > foodLow.wood);
  for(const value of Object.values(foodLow)) assert.ok(value>=0 && Number.isFinite(value));
});

test('building plan adapts to the economy, can afford costs, and avoids pending duplicates', () => {
  const buildings=[{type:'town',complete:true},{type:'house',complete:true},{type:'farm',complete:true}];
  const lowFood=chooseAIBuilding({buildings,workers:18,combat:8,stock:{food:10,wood:500,stone:300,gold:200}});
  assert.equal(lowFood,'farm');
  const pendingFarm=chooseAIBuilding({buildings,workers:18,combat:8,stock:{food:10,wood:500,stone:300,gold:200},inProgressTypes:['farm']});
  assert.notEqual(pendingFarm,'farm');
});

test('attack planner waits for an adequate force and respects training mode', () => {
  assert.equal(shouldLaunchAttack({combat:3,reserve:1,waveTimer:0,targetAvailable:true,personality:'balanced'}),false);
  assert.equal(shouldLaunchAttack({combat:18,reserve:4,waveTimer:0,targetAvailable:true,personality:'balanced'}),true);
  assert.equal(shouldLaunchAttack({combat:18,reserve:4,waveTimer:0,targetAvailable:true,trainingMode:true}),false);
});

test('AI movement recovery recognises only active movement orders', () => {
  assert.equal(isMovementOrder('attackMove'),true);
  assert.equal(isMovementOrder('gather'),false);
  assert.equal(isMovementOrder('idle'),false);
});


test('balanced and defensive personalities keep a real local reserve before launching', () => {
  assert.equal(shouldLaunchAttack({combat:9,reserve:3,waveTimer:0,targetAvailable:true,personality:'balanced',minForce:7}),false);
  assert.equal(shouldLaunchAttack({combat:10,reserve:3,waveTimer:0,targetAvailable:true,personality:'balanced',minForce:7}),true);
  assert.equal(shouldLaunchAttack({combat:12,reserve:4,waveTimer:0,targetAvailable:true,personality:'defender',minForce:7}),false);
  assert.equal(shouldLaunchAttack({combat:13,reserve:4,waveTimer:0,targetAvailable:true,personality:'defender',minForce:7}),true);
});


test('tactical targeting adapts to unit counters and avoids only chasing structures', () => {
  const spearman={type:'spearman',maxHp:100,hp:100};
  const cavalry={type:'lightCavalry',maxHp:100,hp:100};
  const swordsman={type:'swordsman',maxHp:100,hp:100};
  const archer={type:'archer',maxHp:100,hp:100};
  assert.ok(scoreCombatTarget(spearman,cavalry,10)<scoreCombatTarget(spearman,swordsman,10));
  assert.ok(scoreCombatTarget(cavalry,archer,10)<scoreCombatTarget(cavalry,swordsman,10));
  assert.ok(scoreCombatTarget(swordsman,swordsman,10)<scoreCombatTarget(swordsman,{type:'town',hp:100,maxHp:100},10,true));
});


test('besieged capitals get priority but their own garrison is not mistaken for attackers', () => {
  const origin = { x: 0, z: 0 };
  const town = { type: 'town', x: 50, z: 0, hp: 100, maxHp: 100, factionId: 'bot-target' };
  const garrison = Array.from({ length: 8 }, (_, i) => ({ type: 'swordsman', alive: true, factionId: 'bot-target', x: 50 + i * .2, z: 0 }));
  const baseline = scoreStrategicTown(origin, town, [], [], 'bot-attacker', 'balanced');
  const defended = scoreStrategicTown(origin, town, [], garrison, 'bot-attacker', 'balanced');
  assert.ok(defended > baseline, 'a garrison contributes a normal defense penalty');
  const siege = [
    ...garrison,
    ...Array.from({ length: 5 }, (_, i) => ({ type: 'spearman', alive: true, factionId: 'bot-third-party', x: 50 + i, z: 1 }))
  ];
  const besieged = scoreStrategicTown(origin, town, [], siege, 'bot-attacker', 'balanced');
  assert.ok(besieged < defended, 'a real third-party attack makes the target more attractive');
});

import { AI_STRATEGIES, chooseAdaptiveStrategy } from '../src/core/ai-brain.js';

test('adaptive AI changes strategy instead of repeating recent choices', () => {
  const seen = ['economy', 'expansion', 'military'];
  const next = chooseAdaptiveStrategy({ current: 'military', history: ['economy', 'expansion'], stock: { food: 40, wood: 40 }, workers: 4, idleSeconds: 90, scoreLead: -300, rng: () => 0 });
  assert.ok(next in AI_STRATEGIES);
  assert.ok(!seen.includes(next));
});

test('AI strategies have distinct development profiles and react to naval access', () => {
  assert.notEqual(AI_STRATEGIES.military.aggression, AI_STRATEGIES.economy.aggression);
  const inland = chooseAdaptiveStrategy({ current: 'military', history: [], waterAccess: false, rng: () => .999 });
  const coast = chooseAdaptiveStrategy({ current: 'military', history: [], waterAccess: true, navalFaction: true, rng: () => .999 });
  assert.ok(inland in AI_STRATEGIES && coast in AI_STRATEGIES);
});


test('AI specialization is assigned from the base personality before adaptive strategy resolution', () => {
  assert.equal(getAISpecialization('economist'), 'trade');
  assert.equal(getAISpecialization('aggressor'), 'military');
  assert.equal(getAISpecialization('defender'), 'military');
  assert.equal(getAISpecialization('opportunist'), 'mining');
  assert.equal(getAISpecialization('balanced'), 'agriculture');
});


test('strategy construction plans produce distinct military, economy and naval priorities', () => {
  const buildings=[{type:'town',complete:true},{type:'house',complete:true},{type:'house',complete:true},{type:'farm',complete:true},{type:'sawmill',complete:true},{type:'quarry',complete:true},{type:'mine',complete:true}];
  const stock={food:800,wood:1200,stone:1200,gold:900,iron:500,coal:300};
  assert.equal(chooseAIBuilding({buildings,workers:4,combat:22,stock,strategy:'defense',personality:'defender'}),'tower');
  assert.equal(chooseAIBuilding({buildings,workers:4,combat:22,stock,strategy:'economy',personality:'economist'}),'market');
  assert.equal(chooseAIBuilding({buildings,workers:4,combat:22,stock,strategy:'naval',personality:'opportunist',waterAccess:true}),'port');
});
