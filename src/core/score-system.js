/** Match score rewards meaningful development and applies a cost to avoidable losses/stagnation. */
export const SCORE_EVENTS = Object.freeze({
  build: { label: 'Постройка здания', points: 10 },
  upgrade: { label: 'Улучшение здания', points: 5 },
  gather: { label: 'Добыча ресурсов', points: 1 },
  recruit: { label: 'Подготовка войска', points: 5 },
  kill: { label: 'Победа в бою', points: 10 },
  capture: { label: 'Захват поселения', points: 100 },
  research: { label: 'Исследование', points: 10 },
  trade: { label: 'Торговля', points: 5 },
  alliance: { label: 'Дипломатия и союз', points: 5 },
  defense: { label: 'Успешная оборона', points: 10 },
  naval: { label: 'Развитие флота', points: 8 },
  loseUnit: { label: 'Потеря бойца', points: -5 },
  loseBuilding: { label: 'Потеря здания', points: -10 },
  destroyBuilding: { label: 'Разрушение вражеского здания', points: 12 },
  idle: { label: 'Долгое бездействие', points: -2 },
  failedObjective: { label: 'Отказ от целей', points: -5 }
});

export function createScoreLedger(factionIds = []) {
  return new Map(factionIds.map(id => [id, { factionId: id, total: 0, events: [], breakdown: {}, lastActionAt: 0, lastDelta: 0 }]));
}

export function recordScoreEvent(ledger, factionId, event, { amount = null, at = 0, note = '' } = {}) {
  if (!(ledger instanceof Map) || !factionId || !SCORE_EVENTS[event]) return null;
  if (!ledger.has(factionId)) ledger.set(factionId, { factionId, total: 0, events: [], breakdown: {}, lastActionAt: 0, lastDelta: 0 });
  const sheet = ledger.get(factionId);
  const base = SCORE_EVENTS[event].points;
  const delta = Number.isFinite(amount) ? Math.trunc(amount) : base;
  sheet.total += delta;
  sheet.lastDelta = delta;
  if (delta > 0) sheet.lastActionAt = Math.max(sheet.lastActionAt, Number(at) || 0);
  sheet.breakdown[event] = (sheet.breakdown[event] || 0) + delta;
  sheet.events.push({ event, label: SCORE_EVENTS[event].label, delta, at: Number(at) || 0, note: String(note || '').slice(0, 100) });
  if (sheet.events.length > 40) sheet.events.splice(0, sheet.events.length - 40);
  return { ...sheet, events: sheet.events.slice() };
}

export function rankScoreLedger(ledger, factionIds = null) {
  if (!(ledger instanceof Map)) return [];
  const allowed = factionIds ? new Set(factionIds) : null;
  return [...ledger.values()].filter(row => !allowed || allowed.has(row.factionId))
    .sort((a, b) => b.total - a.total || String(a.factionId).localeCompare(String(b.factionId)));
}
