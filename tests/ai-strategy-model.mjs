import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, UNITS } from '../src/data/catalog.js';
import { getAIDifficulty, makeAIStartingStock, spendStock } from '../src/core/ai-balance.js';
import {
  getAIPersonality, getWorkerTargets, chooseAIBuilding, chooseRecruitment,
  shouldLaunchAttack
} from '../src/core/ai-brain.js';

export function simulateStrategy({difficulty='normal', personalityKey='balanced', startArmy=true, seconds=600}={}) {
  const profile=getAIDifficulty(difficulty), personality=getAIPersonality(personalityKey);
  const stock=makeAIStartingStock(1.85);
  const buildings=[
    {type:'town',complete:true,hp:1800,maxHp:1800},
    {type:'house',complete:true},
    {type:'farm',complete:true},
    {type:'barracks',complete:true,queue:[]}
  ];
  const units=[];
  if(startArmy) {
    for(let i=0;i<5;i++) units.push({type:'swordsman',alive:true});
    for(let i=0;i<3;i++) units.push({type:'spearman',alive:true});
    for(let i=0;i<2;i++) units.push({type:'archer',alive:true});
  }
  for(let i=0;i<4;i++) units.push({type:'worker',alive:true});
  let recruitTimer=0,workerTimer=0,buildTimer=15,waveTimer=Math.max(85,profile.waveSeconds*personality.attackTempo*.68);
  let buildingQueue=[],trainingQueue=[],waves=0,firstWaveAt=null,largestArmy=units.filter(u=>u.type!=='worker').length;
  const waveSizes=[];

  for(let t=1;t<=seconds;t++) {
    const workers=units.filter(u=>u.alive&&u.type==='worker').length;
    let combatUnits=units.filter(u=>u.alive&&u.type!=='worker');
    const farms=buildings.filter(b=>b.type==='farm'&&b.complete).length;
    const workerTargets=getWorkerTargets(stock,workers,farms);
    stock.food+=.18*profile.income*personality.economy + workerTargets.food*.42 + workerTargets.farm*.48;
    stock.wood+=.10*profile.income*personality.economy + workerTargets.wood*.52;
    stock.stone+=.055*profile.income*personality.economy + workerTargets.stone*.30;
    stock.gold+=.025*profile.income*personality.economy + workerTargets.gold*.19;

    for(const q of trainingQueue) q.left--;
    const ready=trainingQueue.filter(q=>q.left<=0);
    for(const q of ready) units.push({type:q.type,alive:true});
    trainingQueue=trainingQueue.filter(q=>q.left>0);
    combatUnits=units.filter(u=>u.alive&&u.type!=='worker');

    for(const q of buildingQueue) q.left--;
    for(const q of buildingQueue.filter(q=>q.left<=0)) buildings.push({type:q.type,complete:true,queue:[]});
    buildingQueue=buildingQueue.filter(q=>q.left>0);

    workerTimer--;
    const houses=buildings.filter(b=>b.type==='house').length;
    const populationCap=15+houses*6;
    const desiredWorkers=Math.min(Math.max(12,Math.round((14+houses*1.35)*personality.workerBias)),Math.max(12,profile.unitCap*.34),populationCap-2);
    if(workers<desiredWorkers&&workers<populationCap&&stock.food>=68&&workerTimer<=0) {
      spendStock(stock,{food:35}); units.push({type:'worker',alive:true}); workerTimer=8+Math.max(0,workers-12)*.28;
    }

    recruitTimer--;
    const barracks=buildings.filter(b=>b.type==='barracks'&&b.complete);
    const archery=buildings.some(b=>b.type==='archery'&&b.complete);
    const stable=buildings.some(b=>['stable','cavalry'].includes(b.type)&&b.complete);
    const smithy=buildings.some(b=>b.type==='smithy'&&b.complete);
    const queuedTypes=trainingQueue.map(q=>q.type);
    if(barracks.length&&combatUnits.length+trainingQueue.length<profile.unitCap&&recruitTimer<=0) {
      const type=chooseRecruitment({ownUnits:combatUnits,enemyUnits:[],queuedTypes,stock,available:{archery,stable,smithy}});
      if(type&&spendStock(stock,UNITS[type].cost)) {
        const trainTime=Math.max(5,(UNITS[type].trainTime||10)*profile.recruitFactor);
        trainingQueue.push({type,left:trainTime});
      }
      recruitTimer=Math.max(2.5,4.2*profile.recruitFactor);
    }

    buildTimer--;
    const inProgressTypes=buildingQueue.map(q=>q.type);
    if(buildTimer<=0&&buildingQueue.length<3) {
      const type=chooseAIBuilding({buildings,workers,combat:combatUnits.length,stock,queued:buildingQueue.length,inProgressTypes,personality});
      if(type&&spendStock(stock,BUILDINGS[type].cost)) {
        buildingQueue.push({type,left:Math.max(5,BUILDINGS[type].buildTime)});
        buildTimer=['house','farm','livestock'].includes(type)?18:28;
      } else buildTimer=13;
    }

    const reserve=Math.ceil(combatUnits.length*personality.reserve);
    waveTimer--;
    if(shouldLaunchAttack({combat:combatUnits.length,reserve,waveTimer,targetAvailable:true,personality,minForce:difficulty==='easy'?6:difficulty==='expert'?5:7})) {
      waves++; waveSizes.push(combatUnits.length-reserve); if(firstWaveAt===null)firstWaveAt=t;
      waveTimer=profile.waveSeconds*personality.attackTempo;
    }
    largestArmy=Math.max(largestArmy,combatUnits.length);
  }
  return {difficulty,personality:personality.id,startArmy,seconds,workers:units.filter(u=>u.type==='worker').length,combat:units.filter(u=>u.type!=='worker').length,buildings:buildings.length,waves,firstWaveAt,waveSizes,largestArmy,stock};
}

