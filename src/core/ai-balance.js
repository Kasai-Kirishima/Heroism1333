/** Difficulty curves are deliberately modest: AI should become more competent,
 * not receive impossible free damage or resources. Values are prototype tuning. */
export const AI_DIFFICULTIES = {
  easy:   { label: 'Лёгкая',   income: 0.82, unitCap: 10, waveSeconds: 185, attackRange: 8,  damage: 0.90, recruitFactor: 1.18 },
  normal: { label: 'Средняя',  income: 1.00, unitCap: 15, waveSeconds: 145, attackRange: 10, damage: 1.00, recruitFactor: 1.00 },
  hard:   { label: 'Сложная',  income: 1.12, unitCap: 20, waveSeconds: 118, attackRange: 12, damage: 1.04, recruitFactor: 0.92 },
  expert: { label: 'Эксперт',  income: 1.25, unitCap: 25, waveSeconds: 105, attackRange: 14, damage: 1.08, recruitFactor: 0.86 }
};

export function getAIDifficulty(key) {
  return AI_DIFFICULTIES[key] || AI_DIFFICULTIES.normal;
}

export function makeAIStartingStock(multiplier = 1) {
  return {
    food: Math.round(230 * multiplier),
    wood: Math.round(190 * multiplier),
    stone: Math.round(100 * multiplier),
    gold: Math.round(70 * multiplier)
  };
}

export function canAffordStock(stock, cost) {
  return Object.entries(cost || {}).every(([key, value]) => (stock[key] || 0) >= value);
}

export function spendStock(stock, cost) {
  if (!canAffordStock(stock, cost)) return false;
  for (const [key, value] of Object.entries(cost || {})) stock[key] = (stock[key] || 0) - value;
  return true;
}

/** Distinguish individual AI opponents: all are controlled by the computer, but
 * different faction IDs are still enemies unless they share the same identity. */
export function areFactionsHostile(left, right) {
  if (!left || !right) return false;
  const identity = entity => entity.factionId || (entity.faction === 'player' ? 'player' : entity.faction);
  return identity(left) !== identity(right);
}


/** Return the closest surviving capital belonging to a different faction. */
export function findNearestHostileTown(origin, factionId, towns) {
  let nearest = null;
  let nearestDistance = Infinity;
  for (const town of towns || []) {
    if (town.type !== 'town' || town.hp <= 0 || !town.factionId || town.factionId === factionId) continue;
    const distance = Math.hypot(town.x - origin.x, town.z - origin.z);
    if (distance < nearestDistance) { nearest = town; nearestDistance = distance; }
  }
  return nearest;
}
