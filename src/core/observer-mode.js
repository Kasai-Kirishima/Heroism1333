/** Bright, hue-separated faction accents remain distinguishable on dark terrain. */
export function getContrastingBotColor(index = 0) {
  const hue = ((Math.max(0, Math.floor(Number(index) || 0)) * 137.508) + 11) % 360;
  const saturation = 0.78, lightness = 0.58;
  const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = c * (1 - Math.abs((hue / 60) % 2 - 1));
  const m = lightness - c / 2;
  const [r, g, b] = hue < 60 ? [c,x,0] : hue < 120 ? [x,c,0] : hue < 180 ? [0,c,x] : hue < 240 ? [0,x,c] : hue < 300 ? [x,0,c] : [c,0,x];
  return '#' + [r,g,b].map(value => Math.round((value + m) * 255).toString(16).padStart(2,'0')).join('');
}

/** Build a no-player match with a configurable number of computer factions. */
export function createObserverConfig(baseConfig, factionIds, difficultyMix, colorPalette) {
  const factions = (factionIds || []).filter(Boolean).slice(0, 16);
  if (factions.length < 2) throw new Error('Observer mode requires at least two AI factions.');
  const colors = colorPalette || [];
  const settings = factions.map((factionId, index) => ({
    factionId, factionKey: String(factionId).split('::').at(-1),
    difficulty: difficultyMix?.[index] || 'normal',
    color: colors[index] || getContrastingBotColor(index)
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
