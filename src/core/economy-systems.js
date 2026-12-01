/** Prototype economy helpers. Values are balance candidates, not final canonical costs. */
export const FOOD_PRODUCTS = {
  grain: { label: 'Зерно', basePrice: 0.72, nutrition: 1, perish: 0.00012 },
  meat: { label: 'Мясо', basePrice: 1.35, nutrition: 1.25, perish: 0.0012 },
  milk: { label: 'Молоко', basePrice: 0.92, nutrition: .8, perish: 0.0017 },
  fish: { label: 'Рыба', basePrice: 1.02, nutrition: 1, perish: .0011 },
  vegetables: { label: 'Овощи и фрукты', basePrice: .78, nutrition: .78, perish: .00065 },
  herbs: { label: 'Лечебные травы', basePrice: 1.65, nutrition: 0, perish: .0002 },
  salt: { label: 'Соль', basePrice: 1.2, nutrition: 0, perish: 0 }
};

export const MARKET_BASE_PRICES = {
  wood: .8, stone: .95, gold: 1, iron: 2.1, coal: .75, horses: 4.2, leather: 1.4,
  grain: .72, meat: 1.35, milk: .92, fish: 1.02, vegetables: .78, herbs: 1.65, salt: 1.2
};

export function addFoodProduct(stock, product, amount) {
  const def = FOOD_PRODUCTS[product];
  const value = Math.max(0, Number(amount) || 0);
  if (!stock || !def || !value) return 0;
  stock[product] = Math.max(0, Number(stock[product]) || 0) + value;
  const nutrition = value * def.nutrition;
  stock.food = Math.max(0, Number(stock.food) || 0) + nutrition;
  return nutrition;
}


/** Deposit a worker's carried load into faction stock without losing its type or nutrition. */
export function depositCarriedResources(stock, cargo) {
  if (!stock || !cargo || typeof cargo !== 'object') return { ok: false, amount: 0, kind: null };
  const amount = Math.max(0, Number(cargo.amount) || 0);
  const kind = String(cargo.kind || '');
  if (!amount || !kind) return { ok: false, amount: 0, kind: null };
  if (kind === 'food') addFoodProduct(stock, 'vegetables', amount);
  else if (FOOD_PRODUCTS[kind]) addFoodProduct(stock, kind, amount);
  else stock[kind] = Math.max(0, Number(stock[kind]) || 0) + amount;
  return { ok: true, amount, kind };
}

export function consumeFood(stock, amount) {
  const requested = Math.max(0, Number(amount) || 0);
  if (!stock || !requested) return 0;
  const consumed = Math.min(Math.max(0, Number(stock.food) || 0), requested);
  stock.food = Math.max(0, stock.food - consumed);
  let remaining = consumed;
  // Consume perishable goods first; preserve grain and salt for longer storage.
  const order = ['milk', 'meat', 'fish', 'vegetables', 'grain'];
  for (const key of order) {
    const def = FOOD_PRODUCTS[key];
    const availableNutrition = Math.max(0, Number(stock[key]) || 0) * def.nutrition;
    const takenNutrition = Math.min(remaining, availableNutrition);
    stock[key] = Math.max(0, (Number(stock[key]) || 0) - takenNutrition / def.nutrition);
    remaining -= takenNutrition;
    if (remaining <= 1e-7) break;
  }
  return consumed;
}

export function spoilFood(stock, dt, storehouses = 0) {
  if (!stock || !(dt > 0)) return 0;
  const salt = Math.max(0, Number(stock.salt) || 0);
  const storageProtection = Math.min(.55, Math.max(0, storehouses) * .12);
  const saltProtection = Math.min(.32, salt / 160);
  const factor = 1 - storageProtection - saltProtection;
  let spoiledNutrition = 0;
  for (const key of ['meat', 'milk', 'fish', 'vegetables']) {
    const def = FOOD_PRODUCTS[key];
    const current = Math.max(0, Number(stock[key]) || 0);
    const spoiled = Math.min(current, current * def.perish * dt * factor);
    stock[key] = current - spoiled;
    spoiledNutrition += spoiled * def.nutrition;
  }
  stock.food = Math.max(0, (Number(stock.food) || 0) - spoiledNutrition);
  // Salt is a consumable preservative, not a permanently free bonus.
  if (spoiledNutrition > 0 && salt > 0) stock.salt = Math.max(0, salt - spoiledNutrition * .012);
  return spoiledNutrition;
}

export function dynamicMarketPrice(stock, resource, referenceStock = 120) {
  const base = MARKET_BASE_PRICES[resource];
  if (!base) return null;
  const supply = Math.max(0, Number(stock?.[resource]) || 0);
  const scarcity = Math.max(-.45, Math.min(1.8, (referenceStock - supply) / Math.max(1, referenceStock)));
  return Math.max(base * .45, Math.round(base * (1 + scarcity * .72) * 100) / 100);
}

export function executeMarketTrade(stock, resource, side, quantity = 20) {
  const amount = Math.max(1, Math.min(500, Math.floor(Number(quantity) || 20)));
  const price = dynamicMarketPrice(stock, resource);
  if (!stock || price === null || !['buy', 'sell'].includes(side)) return { ok: false, reason: 'Недопустимая сделка.' };
  if (side === 'buy') {
    const cost = Math.ceil(price * amount);
    if ((stock.gold || 0) < cost) return { ok: false, reason: 'Недостаточно золота.' };
    stock.gold -= cost; stock[resource] = (stock[resource] || 0) + amount;
    if (FOOD_PRODUCTS[resource]) stock.food = (stock.food || 0) + amount * FOOD_PRODUCTS[resource].nutrition;
    return { ok: true, side, resource, amount, price, goldDelta: -cost };
  }
  if ((stock[resource] || 0) < amount) return { ok: false, reason: 'Недостаточно товара для продажи.' };
  stock[resource] -= amount;
  if (FOOD_PRODUCTS[resource]) stock.food = Math.max(0, (stock.food || 0) - amount * FOOD_PRODUCTS[resource].nutrition);
  const income = Math.max(1, Math.floor(price * amount));
  stock.gold = (stock.gold || 0) + income;
  return { ok: true, side, resource, amount, price, goldDelta: income };
}

export function getSeasonMovementFactor(season, weather, onRoad = false, unitRole = 'melee') {
  let factor = 1;
  if (season === 'Зима') factor *= unitRole === 'cavalry' ? .82 : .9;
  if (weather === 'rain') factor *= onRoad ? .98 : .9;
  if (weather === 'snow') factor *= onRoad ? .94 : .78;
  if (weather === 'fog') factor *= .96;
  return Math.max(.65, factor);
}

export const TOWN_SPECIALIZATIONS = {
  balanced: { label: 'Смешанный', description: 'Без специализации.' },
  agriculture: { label: 'Сельское хозяйство', description: '+25% производство пищи.' },
  military: { label: 'Военный центр', description: '+12% скорость подготовки войск.' },
  trade: { label: 'Торговый центр', description: '+30% доход рынков.' },
  mining: { label: 'Горнодобывающий центр', description: '+20% добыча камня, железа и угля.' },
  religious: { label: 'Религиозный центр', description: 'Ускоряет восстановление морали и лечение.' }
};

export function getTownSpecializationBonus(specialization, system) {
  const values = {
    agriculture: { food: .25 },
    military: { training: .12 },
    trade: { trade: .30 },
    mining: { mining: .20 },
    religious: { morale: .18, healing: .18 }
  };
  return values[specialization]?.[system] || 0;
}

export function canUpgradeBuilding(building) {
  return !!building && building.complete && !building.upgraded && !building.upgrade && ['house', 'storehouse', 'market', 'farm', 'barracks', 'archery', 'stable', 'tower', 'wall', 'gate'].includes(building.type);
}

/** Faction identity should influence play, not only names and colours. These are
 * intentionally modest prototype bonuses and are suitable for balance testing. */
export const FACTION_MECHANICS = {
  england: { rangedDamage: .08 },
  france: { cavalryDamage: .08, castleHp: .08 },
  hre: { trainingSpeed: .06, populationCap: .05 },
  poland: { cavalryDamage: .12, militiaCost: -.08 },
  teutons: { heavyArmor: .10, buildingCost: .08 },
  lithuania: { buildingCost: -.07 },
  novgorod: { tradeIncome: .22, combatDamage: -.04 },
  horde: { cavalrySpeed: .12, recruitmentSpeed: .06 },
  venice: { tradeIncome: .20, shipBuildSpeed: .18 },
  genoa: { crossbowDamage: .12, tradeIncome: .08 },
  mamluks: { cavalryDamage: .10, captureChance: .08 },
  byzantium: { moraleRecovery: .18, healing: .10 },
  yuan: { wallHp: .22, militiaCost: -.12 },
  kamakura: { meleeDamage: .08, eliteDamage: .10 },
  scotland: { spearmanDamage: .13, moraleRecovery: .08 },
  norway: { cavalrySpeed: .08, shipBuildSpeed: .12 },
  brodniki: { cavalrySpeed: .08, movement: .06 },
  galicia: { castleHp: .12, buildingHp: .05 },
  serbia: { researchSpeed: .10, buildingHp: .05 },
  georgia: { mountainDamage: .08, mountainMovement: .12 },
  assassins: { forestDamage: .10, movement: .04 },
  switzerland: { spearmanDamage: .12, buildingCost: -.05 },
  pirates: { tradeIncome: .10, cavalrySpeed: .04 }
};

export function getFactionMechanic(factionKey, mechanic) {
  return Math.max(-.5, Math.min(.5, Number(FACTION_MECHANICS[factionKey]?.[mechanic]) || 0));
}

export function getFactionUnitDamageBonus(factionKey, unitType, target = null, terrainContext = {}) {
  let bonus = 0;
  const role = unitType === 'archer' ? 'rangedDamage'
    : unitType === 'crossbowman' ? 'crossbowDamage'
    : ['lightCavalry', 'heavyCavalry', 'horseArcher'].includes(unitType) ? 'cavalryDamage'
    : unitType === 'spearman' ? 'spearmanDamage'
    : ['swordsman', 'heavyInfantry', 'shieldbearer'].includes(unitType) ? 'meleeDamage' : null;
  if (role) bonus += getFactionMechanic(factionKey, role);
  if (unitType === 'spearman' && ['lightCavalry', 'heavyCavalry', 'horseArcher'].includes(target?.type)) bonus += .22;
  if (terrainContext.forest) bonus += getFactionMechanic(factionKey, 'forestDamage');
  if (terrainContext.mountain) bonus += getFactionMechanic(factionKey, 'mountainDamage');
  return bonus;
}

export function getFactionMovementBonus(factionKey, unitType, terrainContext = {}) {
  let bonus = getFactionMechanic(factionKey, 'movement');
  if (['lightCavalry', 'heavyCavalry', 'horseArcher'].includes(unitType)) bonus += getFactionMechanic(factionKey, 'cavalrySpeed');
  if (terrainContext.mountain) bonus += getFactionMechanic(factionKey, 'mountainMovement');
  return Math.max(-.25, Math.min(.25, bonus));
}


export function getFactionAdjustedCost(factionKey, baseCost = {}, category = 'building', unitType = '') {
  const modifierKey = category === 'unit' && unitType === 'militia' ? 'militiaCost' : category === 'building' ? 'buildingCost' : null;
  const modifier = modifierKey ? getFactionMechanic(factionKey, modifierKey) : 0;
  const multiplier = Math.max(.5, Math.min(1.5, 1 + modifier));
  return Object.fromEntries(Object.entries(baseCost || {}).map(([resource, amount]) => [resource, Math.max(0, Math.ceil(Number(amount || 0) * multiplier))]));
}
