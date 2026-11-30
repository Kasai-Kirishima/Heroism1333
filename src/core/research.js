/** Lightweight but functional research system. All balance values are prototype values. */
export const TECHNOLOGIES = {
  improvedPlough: {
    id: 'improvedPlough', name: 'Усовершенствованный плуг', category: 'Экономика', icon: '🌾',
    description: 'Повышает урожайность ферм.', duration: 80, cost: { wood: 80, gold: 24 },
    effects: { farmYield: .22 }
  },
  forestry: {
    id: 'forestry', name: 'Лесное хозяйство', category: 'Экономика', icon: '🌲',
    description: 'Рабочие добывают больше древесины.', duration: 75, cost: { wood: 65, gold: 18 },
    effects: { woodGather: .2 }
  },
  quarrying: {
    id: 'quarrying', name: 'Каменоломное дело', category: 'Экономика', icon: '⛏️',
    description: 'Повышает добычу камня.', duration: 82, cost: { wood: 70, stone: 25 },
    effects: { stoneGather: .18 }, requires: ['forestry']
  },
  logistics: {
    id: 'logistics', name: 'Дорожная логистика', category: 'Инфраструктура', icon: '🛤️',
    description: 'Повышает скорость марша и снижает расход выносливости.', duration: 95, cost: { wood: 90, gold: 32 },
    effects: { movement: .1, staminaEfficiency: .18 }
  },
  masonry: {
    id: 'masonry', name: 'Каменное зодчество', category: 'Строительство', icon: '🧱',
    description: 'Укрепляет здания и ускоряет ремонт.', duration: 100, cost: { wood: 70, stone: 95, gold: 28 },
    effects: { buildingHp: .16, repair: .2 }, requires: ['quarrying']
  },
  metallurgy: {
    id: 'metallurgy', name: 'Совершенная металлургия', category: 'Военное дело', icon: '⚒️',
    description: 'Повышает защиту и урон ближних войск.', duration: 115, cost: { wood: 55, stone: 70, gold: 70 },
    effects: { armor: .12, meleeDamage: .08 }, requires: ['masonry']
  },
  tactics: {
    id: 'tactics', name: 'Тактическая подготовка', category: 'Военное дело', icon: '⚔️',
    description: 'Улучшает мораль, восстановление строя и боевую подготовку.', duration: 105, cost: { food: 75, gold: 65 },
    effects: { moraleRecovery: .3, damage: .04 }
  },
  medicine: {
    id: 'medicine', name: 'Полевой лазарет', category: 'Медицина', icon: '✚',
    description: 'Ускоряет лечение и повышает сопротивляемость болезням.', duration: 100, cost: { food: 60, wood: 50, gold: 42 },
    effects: { healing: .5, diseaseResistance: .35 }
  },
  siegeCraft: {
    id: 'siegeCraft', name: 'Осадная инженерия', category: 'Военное дело', icon: '🏹',
    description: 'Повышает эффективность осадных расчётов.', duration: 130, cost: { wood: 110, stone: 120, gold: 58 },
    effects: { siegeDamage: .25 }, requires: ['metallurgy']
  },
  navigation: {
    id: 'navigation', name: 'Морская навигация', category: 'Море', icon: '⚓',
    description: 'Улучшает морскую торговлю и будущие морские походы.', duration: 115, cost: { wood: 100, stone: 35, gold: 58 },
    effects: { tradeIncome: .2 }
  }
};

export function createResearchState(factionId) {
  return { factionId, completed: [], active: [], totalCompleted: 0 };
}

export function canStartResearch(state, techId, stock, instituteCount = 0) {
  const tech = TECHNOLOGIES[techId];
  if (!state || !tech) return { ok: false, reason: 'Неизвестная технология.' };
  if (state.completed.includes(techId) || state.active.some(item => item.techId === techId)) return { ok: false, reason: 'Технология уже изучается или открыта.' };
  if (!Number.isFinite(instituteCount) || instituteCount < 1) return { ok: false, reason: 'Нужен построенный институт.' };
  if (state.active.length >= instituteCount) return { ok: false, reason: 'Все институты заняты исследованиями.' };
  const missing = (tech.requires || []).filter(id => !state.completed.includes(id));
  if (missing.length) return { ok: false, reason: `Сначала изучите: ${missing.map(id => TECHNOLOGIES[id]?.name || id).join(', ')}.` };
  const shortage = Object.entries(tech.cost).filter(([key, amount]) => (stock?.[key] || 0) < amount);
  if (shortage.length) return { ok: false, reason: `Недостаточно ресурсов: ${shortage.map(([key, amount]) => `${key} ${amount}`).join(', ')}.` };
  return { ok: true, tech };
}

export function startResearch(state, techId, stock, instituteCount = 0) {
  const result = canStartResearch(state, techId, stock, instituteCount);
  if (!result.ok) return result;
  for (const [key, amount] of Object.entries(result.tech.cost)) stock[key] -= amount;
  state.active.push({ techId, progress: 0, duration: result.tech.duration });
  return { ok: true, tech: result.tech };
}

export function advanceResearch(state, dt) {
  const completed = [];
  if (!state || !(dt > 0)) return completed;
  for (const item of [...state.active]) {
    item.progress = Math.min(item.duration, item.progress + dt);
    if (item.progress + 1e-8 < item.duration) continue;
    state.active = state.active.filter(active => active !== item);
    if (!state.completed.includes(item.techId)) {
      state.completed.push(item.techId);
      state.totalCompleted = state.completed.length;
      completed.push(TECHNOLOGIES[item.techId]);
    }
  }
  return completed;
}

export function getResearchBonuses(state) {
  const bonuses = { farmYield: 0, woodGather: 0, stoneGather: 0, movement: 0, staminaEfficiency: 0, buildingHp: 0, repair: 0, armor: 0, meleeDamage: 0, moraleRecovery: 0, damage: 0, healing: 0, diseaseResistance: 0, siegeDamage: 0, tradeIncome: 0 };
  for (const id of state?.completed || []) {
    for (const [key, value] of Object.entries(TECHNOLOGIES[id]?.effects || {})) bonuses[key] = (bonuses[key] || 0) + value;
  }
  return bonuses;
}

export function chooseAIResearch(state, stock, instituteCount = 0, priorities = []) {
  if (!state || state.active.length >= instituteCount || instituteCount < 1) return null;
  const preferred = [...priorities, 'improvedPlough', 'forestry', 'logistics', 'tactics', 'medicine', 'quarrying', 'masonry', 'metallurgy', 'siegeCraft', 'navigation'];
  const unique = [...new Set(preferred)];
  return unique.find(id => canStartResearch(state, id, stock, instituteCount).ok) || null;
}
