import { BUILDINGS, UNITS } from '../data/catalog.js';
import { canAffordStock } from './ai-balance.js';
import { getFactionAdjustedCost } from './economy-systems.js';

/** Small behavioural archetypes keep computer factions from following one script. */
export const AI_PERSONALITIES = {
  balanced:    { label: 'Сбалансированная', aggression: 1.00, economy: 1.00, reserve: .24, attackTempo: 1.00, workerBias: 1.00 },
  aggressor:   { label: 'Завоеватель',      aggression: 1.28, economy: .88, reserve: .15, attackTempo: .78, workerBias: .92 },
  defender:    { label: 'Защитник',         aggression: .76, economy: 1.04, reserve: .42, attackTempo: 1.22, workerBias: 1.02 },
  economist:   { label: 'Экономист',        aggression: .90, economy: 1.22, reserve: .28, attackTempo: 1.28, workerBias: 1.20 },
  opportunist: { label: 'Тактик',           aggression: 1.08, economy: 1.00, reserve: .22, attackTempo: .92, workerBias: 1.00 }
};

const PERSONALITY_ROTATION = ['balanced', 'aggressor', 'defender', 'economist', 'opportunist'];

export function getAISpecialization(personalityId = 'balanced') {
  if (personalityId === 'economist') return 'trade';
  if (personalityId === 'defender' || personalityId === 'aggressor') return 'military';
  if (personalityId === 'opportunist') return 'mining';
  return 'agriculture';
}

export const AI_STRATEGIES = Object.freeze({
  expansion: { label: 'Экспансия', personality: 'opportunist', aggression: 1.06, economy: 1.02, reserve: .22, workerBias: 1.04 },
  economy: { label: 'Экономика', personality: 'economist', aggression: .78, economy: 1.28, reserve: .24, workerBias: 1.24 },
  military: { label: 'Военная', personality: 'aggressor', aggression: 1.3, economy: .9, reserve: .13, workerBias: .9 },
  defense: { label: 'Оборона', personality: 'defender', aggression: .72, economy: 1.12, reserve: .44, workerBias: 1.08 },
  diplomacy: { label: 'Дипломатия', personality: 'balanced', aggression: .82, economy: 1.18, reserve: .28, workerBias: 1.06 },
  naval: { label: 'Морская', personality: 'opportunist', aggression: 1.04, economy: 1.14, reserve: .2, workerBias: 1.04 }
});

/** Situation-aware strategy changes. Recent strategies are temporarily excluded to prevent repetition. */
export function chooseAdaptiveStrategy({ current = null, history = [], stock = {}, workers = 2, combat = 0, threats = 0, waterAccess = false, navalFaction = false, economyNeed = 0, score = 0, scoreLead = 0, idleSeconds = 0, rng = Math.random } = {}) {
  const recent = new Set([current, ...history.slice(-2)]);
  const candidates = Object.keys(AI_STRATEGIES).filter(key => !recent.has(key));
  const pool = candidates.length ? candidates : Object.keys(AI_STRATEGIES).filter(key => key !== current);
  const scorePressure = Math.max(0, Math.min(1.4, -scoreLead / 420)) + Math.max(0, Math.min(.9, idleSeconds / 90));
  const scoreMaturity = Math.max(0, Math.min(1, score / 900));
  const weights = {
    expansion: 1.2 + Math.max(0, 8 - workers) * .16 + scorePressure * .48,
    economy: 1 + Math.max(0, 220 - (stock.food || 0)) / 170 + Math.max(0, 160 - (stock.wood || 0)) / 210 + economyNeed * .15 + scorePressure * .55,
    military: .8 + Math.max(0, workers - 6) * .06 + Math.max(0, combat - 10) * .05 + scorePressure * .42 + scoreMaturity * .12,
    defense: .7 + threats * .28 + (scoreLead > 260 ? .2 : 0),
    diplomacy: .72 + (threats > 0 && combat < 10 ? .55 : 0) + scorePressure * .18,
    naval: waterAccess && (navalFaction || (stock.wood || 0) > 170) ? 1.35 + scorePressure * .34 : .12
  };
  const total = pool.reduce((sum, key) => sum + Math.max(.05, weights[key]), 0);
  let pick = Math.max(0, Math.min(.999999, Number(rng()) || 0)) * total;
  for (const key of pool) { pick -= Math.max(.05, weights[key]); if (pick <= 0) return key; }
  return pool.at(-1) || 'economy';
}

export function getStrategyTraits(strategy = 'economy', basePersonality = 'balanced') {
  const chosen = AI_STRATEGIES[strategy];
  const base = getAIPersonality(basePersonality);
  if (!chosen) return base;
  return { ...base, id: chosen.personality, label: chosen.label, aggression: chosen.aggression, economy: chosen.economy, reserve: chosen.reserve, workerBias: chosen.workerBias, attackTempo: strategy === 'military' ? .78 : strategy === 'defense' ? 1.24 : 1 };
}

export function getAIPersonality(key, index = 0) {
  const id = key && AI_PERSONALITIES[key] ? key : PERSONALITY_ROTATION[((index % PERSONALITY_ROTATION.length) + PERSONALITY_ROTATION.length) % PERSONALITY_ROTATION.length];
  return { id, ...AI_PERSONALITIES[id] };
}

/** Select the most injured living ally without allocating/filtering/sorting arrays. */
export function selectMostInjuredAlly(healer, units = []) {
  if (!healer) return null;
  let best = null;
  let bestRatio = .94;
  let bestDistanceSq = Infinity;
  for (const candidate of units) {
    if (!candidate || candidate === healer || !candidate.alive || candidate.factionId !== healer.factionId) continue;
    const maxHp = Math.max(1, Number(candidate.maxHp) || Number(candidate.hp) || 1);
    const ratio = Math.max(0, Number(candidate.hp) || 0) / maxHp;
    if (ratio >= .94 || ratio > bestRatio) continue;
    const dx = candidate.x - healer.x, dz = candidate.z - healer.z;
    const distanceSq = dx * dx + dz * dz;
    if (ratio < bestRatio || distanceSq < bestDistanceSq) {
      best = candidate;
      bestRatio = ratio;
      bestDistanceSq = distanceSq;
    }
  }
  return best;
}

export function countArmyComposition(units = []) {
  const counts = Object.create(null);
  let total = 0;
  for (const unit of units) {
    if (!unit?.alive || unit.type === 'worker') continue;
    counts[unit.type] = (counts[unit.type] || 0) + 1;
    total++;
  }
  return { counts, total, share: type => total ? (counts[type] || 0) / total : 0 };
}

const TRAINING_OPTIONS = [
  { type: 'swordsman', group: 'melee', share: .22, producer: 'barracks' },
  { type: 'spearman', group: 'antiCavalry', share: .18, producer: 'barracks' },
  { type: 'shieldbearer', group: 'tank', share: .10, producer: 'barracks' },
  { type: 'militia', group: 'cheap', share: .08, producer: 'barracks' },
  { type: 'heavyInfantry', group: 'heavy', share: .08, producer: 'barracks', requiresSmithy: true },
  { type: 'archer', group: 'ranged', share: .16, producer: 'archery', requiresArchery: true },
  { type: 'crossbowman', group: 'ranged', share: .10, producer: 'archery', requiresArchery: true },
  { type: 'lightCavalry', group: 'cavalry', share: .05, producer: 'stable', requiresStable: true },
  { type: 'horseArcher', group: 'mobileRanged', share: .03, producer: 'stable', requiresStable: true },
  { type: 'musician', group: 'support', share: .025, producer: 'temple', requiresTemple: true },
  { type: 'medic', group: 'support', share: .025, producer: 'infirmary', requiresInfirmary: true },
  { type: 'catapult', group: 'siege', share: .035, producer: 'workshop', requiresWorkshop: true },
  { type: 'tradeShip', group: 'naval', share: .018, producer: 'port', requiresPort: true },
  { type: 'transportShip', group: 'transport', share: .012, producer: 'port', requiresPort: true },
  { type: 'warGalley', group: 'navalCombat', share: .022, producer: 'shipyard', requiresShipyard: true }
];

/**
 * Selects the next affordable unit using army deficits and visible enemy counters.
 * Queue pressure is included so the AI doesn't fill every production queue with one type.
 */
export function chooseRecruitment({ ownUnits = [], enemyUnits = [], queuedTypes = [], stock = {}, available = {}, factionKey = '' } = {}) {
  const own = countArmyComposition(ownUnits);
  const enemy = countArmyComposition(enemyUnits);
  if (!own.total && !queuedTypes.length) return 'militia';

  const enemyCavalry = enemy.share('lightCavalry') + enemy.share('heavyCavalry') + enemy.share('horseArcher');
  const enemyRanged = enemy.share('archer') + enemy.share('crossbowman') + enemy.share('horseArcher');
  const enemyHeavy = enemy.share('heavyInfantry') + enemy.share('shieldbearer');
  const queuedCounts = Object.create(null);
  for (const type of queuedTypes) queuedCounts[type] = (queuedCounts[type] || 0) + 1;
  const denominator = Math.max(1, own.total + queuedTypes.length);
  let bestType = null;
  let bestScore = -Infinity;

  // One pass avoids building, mapping and sorting a candidate array on every AI tick.
  for (const option of TRAINING_OPTIONS) {
    if (option.requiresArchery && !available.archery) continue;
    if (option.requiresStable && !available.stable) continue;
    if (option.requiresSmithy && !available.smithy) continue;
    if (option.requiresTemple && !available.temple) continue;
    if (option.requiresInfirmary && !available.infirmary) continue;
    if (option.requiresWorkshop && !available.workshop) continue;
    if (option.requiresPort && (!available.port || !available.waterAccess)) continue;
    if (option.requiresShipyard && (!available.shipyard || !available.waterAccess)) continue;
    const unit = UNITS[option.type];
    if (!unit || !canAffordStock(stock, getFactionAdjustedCost(factionKey, unit.cost || {}, 'unit', option.type))) continue;

    let target = option.share;
    if (option.group === 'antiCavalry') target += enemyCavalry * .26;
    if (option.group === 'cavalry' || option.group === 'mobileRanged') target += enemyRanged * .18;
    if (option.group === 'ranged') target += enemyHeavy * .16;
    if (option.group === 'tank' && enemyRanged > .28) target += .05;
    if (option.group === 'siege' && enemyHeavy > .3) target += .05;
    if (option.group === 'transport' && enemy.total > 8) target += .02;

    const queued = queuedCounts[option.type] || 0;
    const current = own.share(option.type) + queued / denominator;
    const score = target - current - queued * .11;
    if (score > bestScore) { bestScore = score; bestType = option.type; }
  }
  return bestType;
}

/** Relative combat power estimate used before committing an expedition. */
export function estimateArmyStrength(units = []) {
  let strength = 0;
  for (const unit of units) {
    if (!unit?.alive || unit.type === 'worker') continue;
    const stats = UNITS[unit.type];
    if (!stats) continue;
    const hpMax = Math.max(1, Number(unit.maxHp) || stats.hp || 1);
    const hp = Math.max(0, Math.min(hpMax, Number(unit.hp ?? hpMax)));
    if (hp <= 0) continue;
    const healthFactor = .55 + .45 * (hp / hpMax);
    const damage = Math.max(0, Number(stats.damage) || 0);
    const attackRate = Math.max(.5, Number(stats.attackRate) || 1.4);
    const range = Math.max(0, Number(stats.range) || 0);
    const durability = Math.sqrt(Math.max(1, Number(stats.hp) || hpMax)) * 1.12;
    const dps = damage / attackRate;
    const role = stats.role === 'siege' ? 1.28
      : stats.role === 'cavalry' ? 1.10
      : stats.role === 'ranged' ? 1.06
      : stats.role === 'support' ? .58
      : stats.role === 'naval' ? .88 : 1;
    const veterancy = 1 + Math.min(.12, Math.max(0, Number(unit.experience) || 0) * .012);
    strength += (dps * .72 + durability + Math.min(18, range) * .22) * role * healthFactor * veterancy;
  }
  return strength;
}


/** Tactical focus: units value counters, fragile support and officers over harmless nearby targets. */
export function scoreCombatTarget(attacker, target, distance, isBuilding = false) {
  const attackerRole = UNITS[attacker?.type]?.role || 'melee';
  const targetRole = UNITS[target?.type]?.role || (isBuilding ? 'building' : 'melee');
  let score = distance + (isBuilding ? 9 : 0);
  if (target?.isOfficer) score -= 3.4;
  if (targetRole === 'ranged') score -= attackerRole === 'cavalry' ? 4.6 : attackerRole === 'melee' ? 2.4 : 1.2;
  if (targetRole === 'civilian') score += attackerRole === 'cavalry' ? -1.5 : 1.8;
  if (attackerRole === 'melee' && targetRole === 'cavalry' && attacker?.type === 'spearman') score -= 4.8;
  if (attackerRole === 'cavalry' && target?.type === 'spearman') score += 3.8;
  if (targetRole === 'defense' && attackerRole === 'ranged') score += 1.2;
  const healthRatio = target?.maxHp > 0 ? Math.max(0, Math.min(1, target.hp / target.maxHp)) : 1;
  score -= (1 - healthRatio) * 2.6;
  return score;
}

/** Score rival capitals: prefer close, lightly defended towns, but avoid endless dogpiling. */
export function scoreStrategicTown(origin, town, buildings = [], units = [], factionId = '', personality = 'balanced') {
  if (!origin || !town || town.type !== 'town' || town.hp <= 0 || town.factionId === factionId) return Infinity;
  const traits = typeof personality === 'string' ? getAIPersonality(personality) : personality;
  const distance = Math.hypot(town.x - origin.x, town.z - origin.z);
  const defenses = buildings.filter(b => b.hp > 0 && b.factionId === town.factionId && ['tower', 'castle', 'wall', 'gate'].includes(b.type)
    && Math.hypot(b.x - town.x, b.z - town.z) < 100).reduce((sum, b) => sum + (b.type === 'castle' ? 3.5 : b.type === 'tower' ? 2.2 : .5), 0);
  const garrison = units.filter(u => u.alive && u.factionId === town.factionId && u.type !== 'worker'
    && Math.hypot(u.x - town.x, u.z - town.z) < 80).length;
  const attackers = units.filter(u => u.alive && u.type !== 'worker'
    && u.factionId !== factionId && u.factionId !== town.factionId
    && Math.hypot(u.x - town.x, u.z - town.z) < 90).length;
  const alreadyUnderAttack = attackers > 2 ? Math.min(24, attackers * 2.6) : 0;
  const defensePenalty = defenses * (traits.id === 'aggressor' ? .9 : 1.35) + garrison * .82;
  const healthRatio = Math.max(0, Math.min(1, town.hp / Math.max(1, town.maxHp || town.hp)));
  const healthBonus = (1 - healthRatio) * 42;
  return distance * (traits.id === 'aggressor' ? .56 : .62) + defensePenalty - alreadyUnderAttack - healthBonus;
}

export function chooseStrategicTown(origin, factionId, towns = [], buildings = [], units = [], personality = 'balanced') {
  let bestTown = null;
  let bestScore = Infinity;
  for (const town of towns) {
    const score = scoreStrategicTown(origin, town, buildings, units, factionId, personality);
    if (score < bestScore) { bestScore = score; bestTown = town; }
  }
  return bestTown;
}

/** Desired worker distribution changes with shortages and available farm capacity. */
export function getWorkerTargets(stock = {}, workers = 0, farms = 0) {
  const base = { wood: .25, stone: .16, gold: .10, iron: .08, coal: .05, food: .18, farm: .18 };
  if ((stock.food || 0) < 100) { base.food += .12; base.farm += .14; base.wood -= .10; base.gold -= .06; }
  if ((stock.wood || 0) < 100) { base.wood += .13; base.food -= .06; base.gold -= .04; }
  if ((stock.stone || 0) < 75) { base.stone += .13; base.food -= .05; base.wood -= .04; }
  if ((stock.gold || 0) < 35) { base.gold += .10; base.wood -= .03; base.farm -= .03; }
  if ((stock.iron || 0) < 35) { base.iron += .12; base.food -= .04; base.wood -= .03; }
  if ((stock.coal || 0) < 24) { base.coal += .08; base.food -= .03; base.wood -= .02; }
  if (!farms) { base.farm = 0; base.food += .08; }
  const sum = Object.values(base).reduce((a, b) => a + Math.max(0, b), 0) || 1;
  return Object.fromEntries(Object.entries(base).map(([key, value]) => [key, Math.max(0, value) / sum * Math.max(0, workers)]));
}

/** Building priority used by each bot; it adapts to supply, population, and army size. */
export function chooseAIBuilding({ buildings = [], workers = 0, combat = 0, stock = {}, queued = 0, inProgressTypes = [], personality = 'balanced', strategy = null, waterAccess = false, medicineNeed = false, factionKey = '' } = {}) {
  const traits = typeof personality === 'string' ? getAIPersonality(personality) : personality;
  const count = type => buildings.filter(b => b.type === type).length;
  const completed = type => buildings.some(b => b.type === type && b.complete);
  const candidates = [];
  const add = (type, score) => candidates.push({ type, score });
  const houses = count('house'), farms = count('farm'), barracks = count('barracks');
  if (houses < Math.ceil(workers / 5) && houses < 24) add('house', 72 + (workers - houses * 5) * 1.5);
  if (farms < Math.ceil(workers / 6) && farms < 18) add('farm', (stock.food < 180 ? 98 : 68) + (workers - farms * 6) * .6);
  if (waterAccess && !completed('fishingHut') && (stock.fish || 0) < 42 && stock.food < 260) add('fishingHut', 72);
  if (waterAccess && !completed('saltworks') && (stock.salt || 0) < 18 && buildings.length > 8) add('saltworks', 35);
  if (medicineNeed && !completed('herbGarden') && (stock.herbs || 0) < 24) add('herbGarden', 68);
  if (!completed('sawmill')) add('sawmill', stock.wood < 130 ? 94 : 72);
  if (!completed('quarry')) add('quarry', stock.stone < 100 ? 91 : 67);
  if (!completed('mine')) add('mine', stock.gold < 65 ? 80 : 55);
  if (!completed('storehouse')) add('storehouse', 58);
  if (!completed('smithy')) add('smithy', 62);
  if (!completed('archery')) add('archery', 64);
  if (!completed('institute')) add('institute', 48 + (combat > 18 ? 8 : 0));
  if (!completed('mill') && farms >= 2) add('mill', 65);
  if (!completed('market') && buildings.length > 10) add('market', 43);
  if (!completed('livestock') && farms >= 2) add('livestock', 52);
  if (completed('livestock') && !completed('slaughterhouse') && buildings.length > 9) add('slaughterhouse', 45);
  if (barracks < Math.min(4, 1 + Math.floor(combat / 26))) add('barracks', 55 + (combat > 22 ? 12 : 0));
  if (!completed('stable') && combat > 14) add('stable', 40);
  if (!completed('officerAcademy') && combat > 18) add('officerAcademy', 42);
  if (!completed('temple') && combat > 24) add('temple', 34);
  if (!completed('infirmary') && combat > 18) add('infirmary', 37);
  const towers = count('tower'), town = buildings.find(b => b.type === 'town');
  if (towers < 2 + Math.floor(combat / 24)) add('tower', 40 + (traits.id === 'defender' ? 16 : 0));
  if (!completed('castle') && stock.stone > 220 && stock.gold > 90 && combat > 30) add('castle', 47);
  if (!completed('workshop') && combat > 25) add('workshop', 36);
  if (waterAccess && ['naval','economy'].includes(strategy) && !completed('port')) add('port', strategy === 'naval' ? 72 : 42);
  if (waterAccess && strategy === 'naval' && completed('port') && !completed('shipyard')) add('shipyard', 70);
  if (waterAccess && !completed('port') && ['naval','economy'].includes(strategy)) add('port', strategy === 'naval' ? 92 : 50);
  // Strategy-specific construction priorities make settlements visibly different.
  if (strategy === 'defense') {
    if (towers < Math.min(7, 2 + Math.floor(combat / 13))) add('tower', 84 + (traits.id === 'defender' ? 12 : 0));
    if (!completed('castle') && combat > 16 && stock.stone > 125) add('castle', 76);
    if (!completed('infirmary') && combat > 12) add('infirmary', 58);
  } else if (strategy === 'military') {
    if (barracks < Math.min(6, 2 + Math.floor(combat / 16))) add('barracks', 86);
    if (!completed('workshop') && combat > 14) add('workshop', 73);
    if (!completed('stable') && combat > 10) add('stable', 67);
  } else if (strategy === 'economy' || strategy === 'diplomacy') {
    if (!completed('market') && buildings.length > 6) add('market', strategy === 'economy' ? 88 : 76);
    if (!completed('mill') && farms > 0) add('mill', 82);
    if (!completed('storehouse')) add('storehouse', 80);
    if (!completed('livestock') && farms > 0) add('livestock', 70);
  } else if (strategy === 'expansion') {
    if (houses < 10) add('house', 84);
    if (farms < 7) add('farm', stock.food < 180 ? 91 : 78);
    if (!completed('market') && buildings.length > 8) add('market', 70);
  } else if (strategy === 'naval' && waterAccess) {
    if (!completed('port')) add('port', 104);
    else if (!completed('shipyard')) add('shipyard', 98);
  }
  // Avoid spamming buildings while the site already has active construction.
  const pending = new Set(inProgressTypes);
  const viable = candidates.filter(item => !pending.has(item.type) && BUILDINGS[item.type] && canAffordStock(stock, getFactionAdjustedCost(factionKey, BUILDINGS[item.type].cost, 'building')));
  viable.forEach(item => { item.score -= queued * 24; });
  viable.sort((a, b) => b.score - a.score);
  return viable[0]?.type || (town && !completed('camp') && !pending.has('camp') && canAffordStock(stock, BUILDINGS.camp.cost) ? 'camp' : null);
}

export function shouldLaunchAttack({ combat = 0, reserve = 0, waveTimer = 0, targetAvailable = false, trainingMode = false, personality = 'balanced', minForce = 6, forceStrength = null, enemyStrength = 0, enemyUnderPressure = false, targetHealthRatio = 1 } = {}) {
  if (trainingMode || !targetAvailable || waveTimer > 0) return false;
  const traits = typeof personality === 'string' ? getAIPersonality(personality) : personality;
  const required = Math.max(minForce + Math.max(0, reserve), Math.ceil(minForce / Math.max(.08, 1 - traits.reserve)));
  if (combat < required) return false;
  // Do not sacrifice the army into a much stronger garrison; aggression and an active
  // siege can lower the threshold, while defensive rulers wait for a safer advantage.
  if (Number.isFinite(forceStrength) && enemyStrength > 0) {
    const ratios = { aggressor: .80, opportunist: .91, balanced: .97, economist: 1.02, defender: 1.10 };
    let requiredRatio = ratios[traits.id] ?? .97;
    if (enemyUnderPressure) requiredRatio *= .82;
    if (targetHealthRatio < .35) requiredRatio *= .88;
    if (forceStrength < enemyStrength * requiredRatio) return false;
  }
  return true;
}

/** Recovery hint for AI units that repeatedly fail to make progress toward an order. */
export function isMovementOrder(type) {
  return ['move', 'attackMove', 'patrol'].includes(type);
}
