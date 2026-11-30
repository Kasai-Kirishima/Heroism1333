export const STARTING_RESOURCE_PRESETS = Object.freeze({
  none: { food: 0, wood: 0, stone: 0, gold: 0, iron: 0, coal: 0, horses: 0, leather: 0, grain: 0, meat: 0, milk: 0, fish: 0, vegetables: 0, herbs: 0, salt: 0 },
  limited: { food: 100, wood: 125, stone: 65, gold: 30, iron: 8, coal: 5, horses: 1, leather: 2, grain: 18, meat: 5, milk: 4, fish: 0, vegetables: 10, herbs: 1, salt: 0 },
  normal: { food: 190, wood: 240, stone: 120, gold: 65, iron: 20, coal: 12, horses: 3, leather: 8, grain: 45, meat: 14, milk: 8, fish: 0, vegetables: 20, herbs: 2, salt: 1 },
  abundant: { food: 420, wood: 520, stone: 320, gold: 180, iron: 65, coal: 42, horses: 12, leather: 28, grain: 120, meat: 55, milk: 32, fish: 20, vegetables: 65, herbs: 12, salt: 8 }
});
export const STARTING_ARMY_PRESETS = Object.freeze({
  none: [],
  militia: ['militia', 'militia', 'spearman'],
  small: ['swordsman', 'spearman', 'archer', 'militia'],
  standard: ['swordsman', 'swordsman', 'spearman', 'archer', 'archer', 'militia', 'militia', 'spearman'],
  large: ['swordsman', 'swordsman', 'spearman', 'spearman', 'archer', 'archer', 'heavyInfantry', 'lightCavalry', 'crossbowman', 'militia', 'militia', 'archer']
});
export const STARTING_BUILDING_PRESETS = Object.freeze({
  minimal: [],
  homestead: ['house', 'house', 'farm'],
  established: ['house', 'house', 'farm', 'farm', 'storehouse'],
  military: ['house', 'farm', 'storehouse', 'barracks'],
  developed: ['house', 'house', 'farm', 'farm', 'storehouse', 'barracks', 'livestock', 'stable']
});
export function getStartingArmy(level = 'none') {
  return [...(STARTING_ARMY_PRESETS[level] || STARTING_ARMY_PRESETS.none)];
}
export function getStartingResources(level = 'normal') {
  const preset = STARTING_RESOURCE_PRESETS[level] || STARTING_RESOURCE_PRESETS.normal;
  return { ...preset };
}
export function getStartingBuildings(preset = 'minimal', overrides = {}) {
  const base = [...(STARTING_BUILDING_PRESETS[preset] || STARTING_BUILDING_PRESETS.minimal)];
  for (const [type, enabled] of Object.entries(overrides || {})) {
    if (!['house', 'farm', 'storehouse', 'barracks', 'livestock', 'stable'].includes(type)) continue;
    if (enabled && !base.includes(type)) base.push(type);
    if (!enabled && base.includes(type)) {
      const index = base.indexOf(type);
      if (index >= 0) base.splice(index, 1);
    }
  }
  return base;
}
