/** Test-balance crop cycles for the 1333 farm economy. */
export const FARM_CROPS = {
  wheat: { label: 'Пшеница', product: 'grain', growSeconds: 66, yield: 46, seasons: { 'Весна': 1, 'Лето': 1.18, 'Осень': 1.12, 'Зима': .22 } },
  barley: { label: 'Ячмень', product: 'grain', growSeconds: 54, yield: 39, seasons: { 'Весна': 1.12, 'Лето': 1.08, 'Осень': .92, 'Зима': .48 } },
  oats: { label: 'Овёс', product: 'grain', growSeconds: 58, yield: 37, seasons: { 'Весна': 1.08, 'Лето': .95, 'Осень': 1.02, 'Зима': .55 } },
  vegetables: { label: 'Овощи', product: 'vegetables', growSeconds: 48, yield: 32, seasons: { 'Весна': 1.12, 'Лето': 1.18, 'Осень': .88, 'Зима': .16 } }
};

export function createFarmCycle(crop = 'wheat') {
  return { crop: FARM_CROPS[crop] ? crop : 'wheat', phase: 'fallow', phaseLeft: 0, growProgress: 0, harvests: 0, lastYield: 0 };
}

export function setFarmCrop(cycle, crop) {
  if (!cycle || !FARM_CROPS[crop]) return { ok: false, reason: 'Неизвестная культура.' };
  if (cycle.crop === crop) return { ok: false, reason: 'Эта культура уже выбрана.' };
  if (cycle.phase !== 'fallow') return { ok: false, reason: 'Сначала завершите текущий цикл поля.' };
  cycle.crop = crop;
  cycle.growProgress = 0;
  cycle.phaseLeft = 0;
  cycle.lastYield = 0;
  return { ok: true, crop: FARM_CROPS[crop] };
}

/** Returns a harvest when a crop cycle completes; zero workers pause sowing/harvest. */
export function tickFarmCycle(cycle, dt, season, workers, modifiers = {}) {
  if (!cycle || !(dt > 0)) return null;
  const crop = FARM_CROPS[cycle.crop] || FARM_CROPS.wheat;
  const crew = Math.max(0, Math.min(8, Math.floor(Number(workers) || 0)));
  const seasonFactor = crop.seasons[season] ?? .7;
  if (cycle.phase === 'fallow') {
    if (!crew) return null;
    cycle.phase = 'sowing';
    cycle.phaseLeft = Math.max(2.5, 6 / (.7 + crew * .32));
  }
  if (cycle.phase === 'sowing') {
    if (!crew) return null;
    cycle.phaseLeft = Math.max(0, cycle.phaseLeft - dt * (.65 + crew * .42));
    if (cycle.phaseLeft <= 0) cycle.phase = 'growing';
    return null;
  }
  if (cycle.phase === 'growing') {
    const drought = Math.max(.2, Math.min(1, Number(modifiers.droughtFactor ?? 1)));
    cycle.growProgress += dt * Math.max(.12, seasonFactor) * drought * (1 + Math.min(.32, crew * .055));
    if (cycle.growProgress >= crop.growSeconds) cycle.phase = 'ripe';
    return null;
  }
  if (cycle.phase === 'ripe') {
    if (!crew) return null;
    const crewFactor = .72 + Math.min(5, crew) * .105;
    const mill = Math.max(.5, Number(modifiers.millBonus ?? 1));
    const research = 1 + Math.max(0, Number(modifiers.researchBonus) || 0);
    const town = 1 + Math.max(0, Number(modifiers.townBonus) || 0);
    const faction = 1 + Math.max(0, Number(modifiers.factionBonus) || 0);
    const drought = Math.max(.2, Math.min(1, Number(modifiers.droughtFactor ?? 1)));
    const amount = Math.max(1, crop.yield * seasonFactor * crewFactor * mill * research * town * faction * drought);
    cycle.harvests++;
    cycle.lastYield = amount;
    cycle.phase = 'fallow';
    cycle.phaseLeft = 0;
    cycle.growProgress = 0;
    return { crop: cycle.crop, product: crop.product, amount, harvest: cycle.harvests };
  }
  cycle.phase = 'fallow';
  return null;
}
