/** Diplomatic state is keyed by unique match faction IDs, not historical faction names. */
const PAIR_SEPARATOR = '::';
export const DIPLOMACY_STATUSES = ['war', 'truce', 'trade', 'alliance', 'vassal'];
const FRIENDLY = new Set(['truce', 'trade', 'alliance', 'vassal']);

export function diplomacyKey(a, b) {
  return [String(a || ''), String(b || '')].sort().join(PAIR_SEPARATOR);
}

export function createDiplomacyState(factionIds = [], defaultStatus = 'war') {
  const pairs = Object.create(null);
  for (let i = 0; i < factionIds.length; i++) {
    for (let j = i + 1; j < factionIds.length; j++) {
      pairs[diplomacyKey(factionIds[i], factionIds[j])] = {
        a: factionIds[i], b: factionIds[j], status: DIPLOMACY_STATUSES.includes(defaultStatus) ? defaultStatus : 'war',
        relation: defaultStatus === 'war' ? -35 : 0, tradeBalance: 0, changedAt: 0
      };
    }
  }
  return { pairs, history: [] };
}

export function getDiplomacyPair(state, a, b) {
  if (!a || !b || a === b) return { a, b, status: 'alliance', relation: 100, tradeBalance: 0 };
  const key = diplomacyKey(a, b);
  if (!state.pairs[key]) state.pairs[key] = { a, b, status: 'war', relation: -35, tradeBalance: 0, changedAt: 0 };
  return state.pairs[key];
}

export function areDiplomaticEnemies(state, left, right) {
  const a = typeof left === 'string' ? left : left?.factionId || (left?.faction === 'player' ? 'player' : left?.faction);
  const b = typeof right === 'string' ? right : right?.factionId || (right?.faction === 'player' ? 'player' : right?.faction);
  if (!a || !b || a === b) return false;
  return !FRIENDLY.has(getDiplomacyPair(state, a, b).status);
}

const ACTION_RULES = {
  truce: { cost: { gold: 20 }, minRelation: -70, relationDelta: 12 },
  trade: { cost: { gold: 35 }, minRelation: -48, relationDelta: 10 },
  alliance: { cost: { gold: 85 }, minRelation: -5, relationDelta: 18, requires: ['trade'] },
  vassal: { cost: { gold: 160 }, minRelation: 55, relationDelta: 5, requires: ['alliance'] },
  war: { cost: {}, minRelation: -Infinity, relationDelta: -28 }
};

export function proposeDiplomacy(state, from, to, action, stock, now = 0) {
  if (!DIPLOMACY_STATUSES.includes(action) || !from || !to || from === to) return { ok: false, reason: 'Недопустимое дипломатическое действие.' };
  const pair = getDiplomacyPair(state, from, to);
  const rule = ACTION_RULES[action];
  if (pair.status === action) return { ok: false, reason: 'Такой договор уже действует.' };
  const missingTreaty = (rule.requires || []).find(status => pair.status !== status);
  if (missingTreaty) return { ok: false, reason: `Для договора требуется статус «${missingTreaty}».` };
  if (pair.relation < rule.minRelation) return { ok: false, reason: 'Отношения слишком плохие для этого договора.' };
  const shortage = Object.entries(rule.cost).filter(([key, value]) => (stock?.[key] || 0) < value);
  if (shortage.length) return { ok: false, reason: 'Недостаточно золота для переговоров.' };
  for (const [key, value] of Object.entries(rule.cost)) stock[key] -= value;
  const previous = pair.status;
  pair.status = action;
  pair.relation = Math.max(-100, Math.min(100, pair.relation + rule.relationDelta));
  pair.changedAt = now;
  state.history.push({ from, to, action, previous, at: now });
  if (state.history.length > 80) state.history.shift();
  return { ok: true, pair, previous };
}

export function modifyRelation(state, a, b, delta) {
  const pair = getDiplomacyPair(state, a, b);
  pair.relation = Math.max(-100, Math.min(100, pair.relation + Number(delta || 0)));
  return pair.relation;
}

export function tickDiplomacyTrade(state, dt, factionStocks) {
  const transfers = [];
  const goods = ['grain', 'meat', 'milk', 'fish', 'vegetables', 'wood', 'stone', 'iron', 'coal', 'salt', 'horses', 'leather'];
  const basePrice = { grain: .72, meat: 1.35, milk: .92, fish: 1.02, vegetables: .78, wood: .8, stone: .95, iron: 2.1, coal: .75, salt: 1.2, horses: 4.2, leather: 1.4 };
  for (const pair of Object.values(state?.pairs || {})) {
    if (pair.status !== 'trade') continue;
    pair.tradeBalance = (pair.tradeBalance || 0) + dt;
    while (pair.tradeBalance >= 30) {
      pair.tradeBalance -= 30;
      const left = factionStocks[pair.a], right = factionStocks[pair.b];
      if (!left || !right) continue;
      let best = null;
      for (const resource of goods) {
        const leftAmount = Math.max(0, Number(left[resource]) || 0);
        const rightAmount = Math.max(0, Number(right[resource]) || 0);
        const threshold = resource === 'horses' ? 8 : 55;
        const leftSurplus = leftAmount - threshold, rightSurplus = rightAmount - threshold;
        if (leftSurplus > 6 && rightAmount < threshold * .68) {
          const score = leftSurplus + (threshold - rightAmount) * 1.2;
          if (!best || score > best.score) best = { resource, from: left, to: right, seller: pair.a, buyer: pair.b, surplus: leftSurplus, deficit: threshold-rightAmount, score };
        }
        if (rightSurplus > 6 && leftAmount < threshold * .68) {
          const score = rightSurplus + (threshold - leftAmount) * 1.2;
          if (!best || score > best.score) best = { resource, from: right, to: left, seller: pair.b, buyer: pair.a, surplus: rightSurplus, deficit: threshold-leftAmount, score };
        }
      }
      if (best) {
        const amount = Math.max(1, Math.min(8, Math.floor(best.surplus), Math.ceil(best.deficit)));
        const price = Math.ceil(amount * (basePrice[best.resource] || 1) * .68);
        if ((best.to.gold || 0) >= price) {
          best.from[best.resource] -= amount;
          best.to[best.resource] = (best.to[best.resource] || 0) + amount;
          best.to.gold -= price; best.from.gold = (best.from.gold || 0) + price;
          if (['grain','meat','milk','fish','vegetables'].includes(best.resource)) {
            const nutrition = { grain: 1, meat: 1.25, milk: .8, fish: 1, vegetables: .78 }[best.resource] * amount;
            best.from.food = Math.max(0, (best.from.food || 0) - nutrition);
            best.to.food = (best.to.food || 0) + nutrition;
          }
          transfers.push({ from: best.seller, to: best.buyer, resource: best.resource, amount, gold: price });
          pair.relation = Math.min(100, pair.relation + .7);
        }
      }
    }
  }
  return transfers;
}

export function getDiplomacyStatusLabel(status) {
  return ({ war: 'Война', truce: 'Перемирие', trade: 'Торговля', alliance: 'Союз', vassal: 'Вассалитет' })[status] || 'Неизвестно';
}


const PIGEON_MESSAGE_TYPES = new Set(['reinforcements', 'situation', 'trade']);
/** Validates a pigeon-post message and applies a cooldown to prevent repeated free calls. */
export function sendPigeonMessage(state, from, to, type = 'reinforcements', now = 0) {
  if (!state || !from || !to || from === to || !PIGEON_MESSAGE_TYPES.has(type)) return { ok: false, reason: 'Недопустимое сообщение.' };
  const pair = getDiplomacyPair(state, from, to);
  if (pair.status !== 'alliance') return { ok: false, reason: 'Подкрепление можно запросить только у союзника.' };
  const last = Number(pair.lastPigeonMessageAt ?? -Infinity);
  if (now - last < 180) return { ok: false, reason: 'Голубиная почта ещё не восстановилась.' };
  pair.lastPigeonMessageAt = now;
  const message = { from, to, type, at: now };
  state.mail ||= [];
  state.mail.push(message);
  if (state.mail.length > 100) state.mail.shift();
  return { ok: true, message, pair };
}
