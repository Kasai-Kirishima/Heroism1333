/** Pure army hierarchy operations. A squad owns units, companies own squads, legions own companies. */
export const ARMY_LEVELS = Object.freeze({ squad: 'Отделение', company: 'Рота', legion: 'Легион' });

function pruneEmptyAncestors(groups, parentId) {
  let id = parentId;
  while (id) {
    const parent = groups.get(id);
    if (!parent || (parent.childIds || []).length) break;
    const nextParentId = parent.parentId;
    if (nextParentId) {
      const nextParent = groups.get(nextParentId);
      if (nextParent) nextParent.childIds = (nextParent.childIds || []).filter(childId => childId !== id);
    }
    groups.delete(id);
    id = nextParentId;
  }
}

export function findUnitGroupAtLevel(groups, unit, level) {
  let group = unit?.squadId ? groups.get(unit.squadId) : null;
  const visited = new Set();
  while (group && !visited.has(group.id)) {
    if (group.level === level) return group;
    visited.add(group.id);
    group = group.parentId ? groups.get(group.parentId) : null;
  }
  return null;
}

export function collectGroupUnitIds(groups, groupId, visited = new Set()) {
  const group = groups.get(groupId);
  if (!group || visited.has(groupId)) return [];
  visited.add(groupId);
  if (group.level === 'squad') return [...new Set(group.unitIds || [])];
  return [...new Set((group.childIds || []).flatMap(childId => collectGroupUnitIds(groups, childId, visited)))];
}

export function detachUnitFromSquad(groups, unit) {
  if (!unit?.squadId) return false;
  const squad = groups.get(unit.squadId);
  if (squad?.level === 'squad') {
    squad.unitIds = (squad.unitIds || []).filter(id => id !== unit.id);
    if (squad.commanderId === unit.id) squad.commanderId = null;
    if (!squad.unitIds.length) {
      const parentId = squad.parentId;
      groups.delete(squad.id);
      if (parentId) {
        const parent = groups.get(parentId);
        if (parent) parent.childIds = (parent.childIds || []).filter(id => id !== squad.id);
        pruneEmptyAncestors(groups, parentId);
      }
    }
  }
  unit.squadId = null;
  return true;
}

export function createSquadGroup(groups, { id, name, units, formation = 'line', createdAt = 0, emblem = '⚔' }) {
  if (!id || groups.has(id)) throw new Error('Идентификатор отделения уже используется.');
  const members = [...new Map((units || []).filter(unit => unit && unit.id != null).map(unit => [unit.id, unit])).values()];
  if (!members.length) throw new Error('Для отделения нужен хотя бы один боевой юнит.');
  for (const unit of members) detachUnitFromSquad(groups, unit);
  const group = {
    id, level: 'squad', name: String(name || 'Новое отделение').trim().slice(0, 36),
    unitIds: members.map(unit => unit.id), childIds: [], parentId: null,
    commanderId: members.find(unit => unit.isOfficer)?.id ?? null, emblem, formation, createdAt
  };
  for (const unit of members) unit.squadId = id;
  groups.set(id, group);
  return group;
}

export function createParentArmyGroup(groups, { id, level, name, childIds, formation = 'line', createdAt = 0 }) {
  const requiredChild = level === 'company' ? 'squad' : level === 'legion' ? 'company' : null;
  if (!requiredChild) throw new Error('Родительская группа должна быть ротой или легионом.');
  if (!id || groups.has(id)) throw new Error('Идентификатор подразделения уже используется.');
  const children = [...new Set(childIds || [])].map(childId => groups.get(childId)).filter(child => child?.level === requiredChild);
  if (children.length < 2) throw new Error(`Для уровня «${ARMY_LEVELS[level]}» требуется минимум две группы уровня «${ARMY_LEVELS[requiredChild]}».`);
  const commanderId = children.map(child => child.commanderId).find(value => value != null) ?? null;
  const group = {
    id, level, name: String(name || ARMY_LEVELS[level]).trim().slice(0, 36),
    unitIds: [], childIds: children.map(child => child.id), parentId: null,
    commanderId, emblem: level === 'company' ? '⚑' : '♜', formation, createdAt
  };
  // Move children rather than creating multiple parents for the same formation.
  for (const child of children) {
    if (child.parentId) {
      const oldParent = groups.get(child.parentId);
      if (oldParent) {
        oldParent.childIds = (oldParent.childIds || []).filter(existing => existing !== child.id);
        pruneEmptyAncestors(groups, oldParent.id);
      }
    }
    child.parentId = id;
  }
  groups.set(id, group);
  return group;
}

export function disbandArmyGroup(groups, groupId, units = []) {
  const group = groups.get(groupId);
  if (!group) return null;
  if (group.level === 'squad') {
    for (const unit of units) if (unit.squadId === groupId) unit.squadId = null;
  } else {
    for (const childId of group.childIds || []) {
      const child = groups.get(childId);
      if (child) child.parentId = null;
    }
  }
  const parentId = group.parentId;
  if (parentId) {
    const parent = groups.get(parentId);
    if (parent) parent.childIds = (parent.childIds || []).filter(id => id !== groupId);
  }
  groups.delete(groupId);
  if (parentId) pruneEmptyAncestors(groups, parentId);
  return group;
}

export function addUnitsToSquad(groups, squadId, units) {
  const squad = groups.get(squadId);
  if (!squad || squad.level !== 'squad') throw new Error('Юнитов можно добавлять только в отделение.');
  const members = [...new Map((units || []).filter(unit => unit && unit.id != null).map(unit => [unit.id, unit])).values()];
  if (!members.length) return 0;
  let added = 0;
  for (const unit of members) {
    if (unit.squadId === squadId) continue;
    detachUnitFromSquad(groups, unit);
    // Detaching from another group can prune empty ancestors, but must never remove this target.
    if (!groups.has(squadId)) groups.set(squadId, squad);
    unit.squadId = squadId;
    if (!squad.unitIds.includes(unit.id)) squad.unitIds.push(unit.id);
    if (unit.isOfficer && squad.commanderId == null) squad.commanderId = unit.id;
    added++;
  }
  return added;
}

export function handleArmyCommanderLoss(groups, unit, allUnits) {
  const affected = [...groups.values()].filter(group => group.commanderId === unit?.id);
  const dissolved = [];
  for (const group of affected) {
    const replacement = allUnits.find(candidate => candidate.id !== unit.id && candidate.alive !== false && candidate.isOfficer && collectGroupUnitIds(groups, group.id).includes(candidate.id));
    if (replacement) group.commanderId = replacement.id;
    else if (group.level === 'company' || group.level === 'legion') {
      const released = disbandArmyGroup(groups, group.id, allUnits);
      if (released) dissolved.push(released);
    } else group.commanderId = null;
  }
  return dissolved;
}
