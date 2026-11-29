import { AI_DIFFICULTIES, getAIDifficulty, makeAIStartingStock, canAffordStock, spendStock } from '../src/core/ai-balance.js';

const recruitTypes = [
  { label: 'Мечник', cost: { food: 45, gold: 15 }, seconds: 12 },
  { label: 'Лучник', cost: { food: 40, wood: 20 }, seconds: 12.5 },
  { label: 'Копейщик', cost: { food: 35, wood: 10 }, seconds: 10 },
  { label: 'Ополченец', cost: { food: 22 }, seconds: 6 }
];

export function simulateBot(difficulty, startArmy = true, seconds = 600) {
  const profile = getAIDifficulty(difficulty);
  const stock = makeAIStartingStock();
  let combatUnits = startArmy ? 7 : 0;
  let workers = 2;
  const targetWorkers = profile.unitCap >= 20 ? 5 : profile.unitCap >= 15 ? 4 : 3;
  let queue = null;
  let recruitIndex = 0;
  let waveTimer = Math.max(140, profile.waveSeconds * 1.1);
  let waveCount = 0;
  let firstWaveAt = null;
  const waveTimes = [];

  for (let t = 1; t <= seconds; t++) {
    stock.food += .58 * profile.income;
    stock.wood += .34 * profile.income;
    stock.stone += .13 * profile.income;
    stock.gold += .065 * profile.income;
    if (!queue && combatUnits < profile.unitCap) {
      const recruit = recruitTypes[recruitIndex % recruitTypes.length];
      if (canAffordStock(stock, recruit.cost)) {
        spendStock(stock, recruit.cost);
        queue = { remaining: Math.max(5, recruit.seconds * profile.recruitFactor) };
        recruitIndex++;
      }
    }
    if (queue && --queue.remaining <= 0) { combatUnits++; queue = null; }
    if (workers < targetWorkers && stock.food >= 35) { stock.food -= 35; workers++; }
    waveTimer--;
    const minForce = difficulty === 'easy' ? 5 : difficulty === 'expert' ? 4 : 6;
    if (waveTimer <= 0 && combatUnits >= minForce) {
      waveCount++;
      waveTimes.push(t);
      if (firstWaveAt === null) firstWaveAt = t;
      waveTimer = profile.waveSeconds;
    }
  }
  return { difficulty, startArmy, seconds, combatUnits, workers, waveCount, firstWaveAt, waveTimes, stock };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const names = { easy: 'Лёгкая', normal: 'Средняя', hard: 'Сложная', expert: 'Эксперт' };
  console.log(`Симуляция ИИ: ${600 / 60} минут на бота, независимый ресурсный запас, без боевых потерь.`);
  console.log('С армией на старте:');
  for (const key of Object.keys(AI_DIFFICULTIES)) {
    const r = simulateBot(key, true);
    console.log(`${names[key]}: войск ${r.combatUnits}/${getAIDifficulty(key).unitCap}, рабочих ${r.workers}, волн ${r.waveCount}, первая атака ${r.firstWaveAt ?? 'нет'} с.`);
  }
  console.log('Без стартовой армии:');
  for (const key of Object.keys(AI_DIFFICULTIES)) {
    const r = simulateBot(key, false);
    console.log(`${names[key]}: войск ${r.combatUnits}/${getAIDifficulty(key).unitCap}, рабочих ${r.workers}, волн ${r.waveCount}, первая атака ${r.firstWaveAt ?? 'нет'} с.`);
  }
}
