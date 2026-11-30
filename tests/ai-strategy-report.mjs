import { simulateStrategy } from './ai-strategy-model.mjs';

console.log('HEROISM 1333 — AI STRATEGY MODEL');
console.log('10-minute model; simplified harvesting, construction and training; no combat losses or live navigation.');
for (const personality of ['balanced','aggressor','defender','economist','opportunist']) {
  const rows = ['easy','normal','hard','expert'].map(difficulty => simulateStrategy({ difficulty, personalityKey: personality, seconds: 600 }));
  const compact = rows.map(row => `${row.difficulty}: combat ${row.combat}, workers ${row.workers}, buildings ${row.buildings}, waves ${row.waves}`).join(' | ');
  console.log(`${personality}: ${compact}`);
}
console.log('No-start-army cases:');
for (const difficulty of ['easy','normal','hard','expert']) {
  const row = simulateStrategy({ difficulty, startArmy: false, seconds: 600 });
  console.log(`${difficulty}: combat ${row.combat}, workers ${row.workers}, buildings ${row.buildings}, waves ${row.waves}, first wave ${row.firstWaveAt ?? 'none'}s`);
}
