export const clamp01 = value => Math.max(0, Math.min(1, Number(value) || 0));

export function moraleDamageMultiplier(morale = 100) {
  return .58 + clamp01(morale / 100) * .42;
}

export function movementStaminaMultiplier(stamina = 100) {
  return .68 + clamp01(stamina / 100) * .32;
}

export function tickUnitCondition(unit, dt, context = {}) {
  if (!unit || !(dt > 0)) return unit;
  unit.morale = Math.max(0, Math.min(100, Number(unit.morale ?? 100)));
  unit.stamina = Math.max(0, Math.min(100, Number(unit.stamina ?? 100)));
  unit.experience = Math.max(0, Number(unit.experience || 0));
  const staminaCost = context.staminaEfficiency ? 1 - Math.min(.45, context.staminaEfficiency) : 1;
  unit.stamina = Math.max(0, Math.min(100, unit.stamina + (context.moving ? -3.8 * dt * staminaCost : 2.8 * dt)));
  let moraleRate = 0;
  if (context.foodShortage) moraleRate -= 1.8;
  if (context.farFromHome && !context.nearCamp) moraleRate -= .22;
  if (context.nearOfficer) moraleRate += .2;
  if (context.nearTemple) moraleRate += .12;
  if (context.nearMusician) moraleRate += .32;
  if (context.nearCamp) moraleRate += .25;
  if (context.moraleRecovery) moraleRate += Math.max(0, Math.min(1, context.moraleRecovery));
  if (context.victory) moraleRate += 2.4;
  if (context.defeat) moraleRate -= 3.2;
  if (context.sick) moraleRate -= .25;
  unit.morale = Math.max(0, Math.min(100, unit.morale + moraleRate * dt));
  return unit;
}

export function applyDisease(unit, severity = .3) {
  if (!unit || unit.sick) return false;
  unit.sick = true;
  unit.diseaseSeverity = Math.max(.1, Math.min(1, Number(severity) || .3));
  unit.diseaseProgress = 0;
  return true;
}

export function tickDisease(unit, dt, { resistance = 0, treated = false } = {}) {
  if (!unit?.sick || !(dt > 0)) return { sick: false, damage: 0, recovered: false };
  if (treated) {
    unit.diseaseProgress = Math.max(0, (unit.diseaseProgress || 0) - dt * (1.1 + resistance));
    if (unit.diseaseProgress <= 0) { unit.sick = false; unit.diseaseSeverity = 0; return { sick: false, damage: 0, recovered: true }; }
    return { sick: true, damage: 0, recovered: false };
  }
  unit.diseaseProgress = (unit.diseaseProgress || 0) + dt * (1 - Math.min(.7, resistance));
  const damage = dt * (.08 + .16 * (unit.diseaseSeverity || .3));
  return { sick: true, damage, recovered: false };
}

export function captureChance(unit, captorFactionKey = '') {
  const morale = clamp01((unit?.morale ?? 50) / 100);
  const base = .04 + (1 - morale) * .18;
  return Math.min(.24, base + (captorFactionKey === 'mamluks' ? .08 : 0));
}

export function canRecoverStamina(unit) {
  return !!unit && (unit.order?.type === 'idle' || unit.order?.type === 'hold' || unit.order?.type === 'patrol');
}


export const ARMOR_TIERS = {
  clothing: { label: 'Обычная одежда', armor: 0, cost: {} },
  leather: { label: 'Кожаная броня', armor: .08, cost: { leather: 8, gold: 3 } },
  chainmail: { label: 'Кольчуга', armor: .17, cost: { leather: 4, iron: 12, gold: 8 } },
  plate: { label: 'Железные латы', armor: .27, cost: { iron: 24, coal: 8, gold: 18 } }
};

const ARMOR_ORDER = Object.keys(ARMOR_TIERS);
export function getArmorTier(unit) { return ARMOR_TIERS[unit?.armorTier] ? ARMOR_TIERS[unit.armorTier] : ARMOR_TIERS.clothing; }
export function canUpgradeArmor(unit, nextTier) {
  const currentIndex = ARMOR_ORDER.indexOf(unit?.armorTier || 'clothing');
  const nextIndex = ARMOR_ORDER.indexOf(nextTier);
  return !!unit && unit.type !== 'worker' && unit.alive !== false && nextIndex > currentIndex;
}

export function shouldSpreadDisease(source, target, sourceQuarantined = false, targetQuarantined = false) {
  return !!source?.sick && !!target && source !== target && source.factionId === target.factionId
    && !target.sick && !sourceQuarantined && !targetQuarantined;
}
