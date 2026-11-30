/** Build a ten-bot no-player match configuration for the spectator mode. */
export function createObserverConfig(baseConfig, factionIds, difficultyMix, colorPalette) {
  const factions = [...new Set((factionIds || []).filter(Boolean))].slice(0, 10);
  if (factions.length !== 10) throw new Error('Observer mode requires exactly ten distinct factions.');
  const colors = colorPalette || [];
  const settings = factions.map((factionId, index) => ({
    factionId,
    difficulty: difficultyMix?.[index] || 'normal',
    color: colors[index] || '#778899'
  }));
  const base = baseConfig || {};
  return {
    ...base,
    observerMode: true,
    noFog: true,
    playerFaction: null,
    playerColor: '#ffffff',
    enemyFaction: factions[0],
    opponentFactions: factions,
    opponentSettings: settings,
    startArmy: true,
    mapSize: base.mapData?.size || Math.max(2048, Number(base.mapSize) || 2048),
    seed: Math.max(1, Math.floor(Number(base.seed) || 1333))
  };
}
