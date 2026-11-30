/** Build a no-player match with a configurable number of computer factions. */
export function createObserverConfig(baseConfig, factionIds, difficultyMix, colorPalette) {
  const factions = (factionIds || []).filter(Boolean).slice(0, 16);
  if (factions.length < 2) throw new Error('Observer mode requires at least two AI factions.');
  const colors = colorPalette || [];
  const settings = factions.map((factionId, index) => ({
    factionId, factionKey: String(factionId).split('::').at(-1),
    difficulty: difficultyMix?.[index] || 'normal',
    color: colors[index] || '#778899'
  }));
  const base = baseConfig || {};
  return {
    ...base, observerMode: true, noFog: true, playerFaction: null, playerColor: '#ffffff',
    enemyFaction: factions[0], opponentFactions: factions, opponentSettings: settings,
    startArmy: base.startArmy === true,
    enemyStartArmyLevel: base.enemyStartArmyLevel || base.startArmyLevel || 'none',
    enemyStartWorkers: base.enemyStartWorkers ?? base.startWorkers ?? 2,
    enemyStartBuildingPreset: base.enemyStartBuildingPreset || base.startBuildingPreset || 'minimal',
    enemyStartResources: base.enemyStartResources || base.startResources || 'normal',
    mapSize: base.mapData?.size || Math.max(2048, Number(base.mapSize) || 2048),
    seed: Math.max(1, Math.floor(Number(base.seed) || 1333))
  };
}
