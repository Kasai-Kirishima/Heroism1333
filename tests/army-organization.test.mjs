import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSquadGroup, createParentArmyGroup, collectGroupUnitIds,
  addUnitsToSquad, detachUnitFromSquad, disbandArmyGroup, handleArmyCommanderLoss
} from '../src/core/army-organization.js';

test('selected soldiers can be organized into squads and reassigned without duplicates', () => {
  const groups = new Map();
  const soldiers = [{ id: 1 }, { id: 2, isOfficer: true }, { id: 3 }];
  const first = createSquadGroup(groups, { id: 'squad-1', name: 'Первое', units: soldiers.slice(0, 2) });
  assert.deepEqual(first.unitIds, [1, 2]);
  assert.equal(first.commanderId, 2);
  const second = createSquadGroup(groups, { id: 'squad-2', name: 'Второе', units: [soldiers[1], soldiers[2]] });
  assert.deepEqual(first.unitIds, [1]);
  assert.deepEqual(second.unitIds, [2, 3]);
  assert.equal(soldiers[1].squadId, 'squad-2');
});

test('companies and legions create a real nested hierarchy and select all descendants', () => {
  const groups = new Map();
  const units = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
  createSquadGroup(groups, { id: 's1', units: units.slice(0, 2) });
  createSquadGroup(groups, { id: 's2', units: units.slice(2, 4) });
  createSquadGroup(groups, { id: 's3', units: units.slice(4, 6) });
  createParentArmyGroup(groups, { id: 'c1', level: 'company', childIds: ['s1', 's2'] });
  createParentArmyGroup(groups, { id: 'c2', level: 'company', childIds: ['s3', 's2'] });
  assert.deepEqual(groups.get('c1').childIds, ['s1']);
  assert.deepEqual(groups.get('c2').childIds, ['s3', 's2']);
  createParentArmyGroup(groups, { id: 'l1', level: 'legion', childIds: ['c1', 'c2'] });
  assert.deepEqual(collectGroupUnitIds(groups, 'l1').sort((a,b)=>a-b), [1,2,3,4,5,6]);
});

test('adding soldiers and disbanding a company release children to the correct hierarchy level', () => {
  const groups = new Map();
  const a = [{ id: 1 }, { id: 2 }], b = [{ id: 3 }];
  createSquadGroup(groups, { id: 's1', units: a });
  createSquadGroup(groups, { id: 's2', units: b });
  const company = createParentArmyGroup(groups, { id: 'c1', level: 'company', childIds: ['s1', 's2'] });
  addUnitsToSquad(groups, 's2', [a[0]]);
  assert.deepEqual(collectGroupUnitIds(groups, 'c1'), [2,3,1]);
  disbandArmyGroup(groups, 'c1', [...a, ...b]);
  assert.equal(groups.get('s1').parentId, null);
  assert.equal(groups.get('s2').parentId, null);
  assert.equal(groups.has('c1'), false);
});

test('loss of a company or legion commander breaks that layer into its child groups', () => {
  const groups = new Map();
  const units = [{ id: 1, isOfficer: true }, { id: 2 }, { id: 3 }, { id: 4 }];
  createSquadGroup(groups, { id: 's1', units: units.slice(0,2) });
  createSquadGroup(groups, { id: 's2', units: units.slice(2,4) });
  createParentArmyGroup(groups, { id: 'c1', level: 'company', childIds: ['s1','s2'] });
  groups.get('c1').commanderId = 1;
  const dissolved = handleArmyCommanderLoss(groups, units[0], units);
  assert.equal(dissolved.length, 1);
  assert.equal(groups.has('c1'), false);
  assert.equal(groups.get('s1').parentId, null);
  assert.equal(groups.get('s2').parentId, null);
});

test('a selected soldier resolves squad, company and legion scopes through its parents', async () => {
  const { findUnitGroupAtLevel } = await import('../src/core/army-organization.js');
  const groups = new Map();
  const units = [{ id: 71 }, { id: 72 }, { id: 73 }, { id: 74 }];
  createSquadGroup(groups, { id: 'scope-s1', units: units.slice(0, 2) });
  createSquadGroup(groups, { id: 'scope-s2', units: units.slice(2, 4) });
  createParentArmyGroup(groups, { id: 'scope-c1', level: 'company', childIds: ['scope-s1', 'scope-s2'] });
  const company2s1 = [{ id: 81 }, { id: 82 }];
  createSquadGroup(groups, { id: 'scope-s3', units: company2s1 });
  createSquadGroup(groups, { id: 'scope-s4', units: [{ id: 83 }, { id: 84 }] });
  createParentArmyGroup(groups, { id: 'scope-c2', level: 'company', childIds: ['scope-s3', 'scope-s4'] });
  createParentArmyGroup(groups, { id: 'scope-l1', level: 'legion', childIds: ['scope-c1', 'scope-c2'] });
  assert.equal(findUnitGroupAtLevel(groups, units[0], 'squad')?.id, 'scope-s1');
  assert.equal(findUnitGroupAtLevel(groups, units[0], 'company')?.id, 'scope-c1');
  assert.equal(findUnitGroupAtLevel(groups, units[0], 'legion')?.id, 'scope-l1');
  assert.equal(findUnitGroupAtLevel(groups, units[0], 'battalion'), null);
});

test('adding units already in a squad is idempotent and never deletes the target group', () => {
  const groups = new Map();
  const unit = { id: 41 };
  createSquadGroup(groups, { id: 'only-squad', units: [unit] });
  assert.equal(addUnitsToSquad(groups, 'only-squad', [unit]), 0);
  assert.equal(groups.has('only-squad'), true);
  assert.deepEqual(groups.get('only-squad').unitIds, [41]);
  assert.equal(unit.squadId, 'only-squad');
});

test('empty companies and legions are pruned when their last child squad is emptied', () => {
  const groups = new Map();
  const units = [{ id: 51 }, { id: 52 }];
  createSquadGroup(groups, { id: 'empty-s1', units: [units[0]] });
  createSquadGroup(groups, { id: 'empty-s2', units: [units[1]] });
  createParentArmyGroup(groups, { id: 'empty-company', level: 'company', childIds: ['empty-s1', 'empty-s2'] });
  // A second company makes the legion valid; moving both squads out of the first
  // company must prune that empty company without damaging the other hierarchy.
  createSquadGroup(groups, { id: 'empty-s3', units: [{ id: 53 }] });
  createSquadGroup(groups, { id: 'empty-s4', units: [{ id: 54 }] });
  createParentArmyGroup(groups, { id: 'other-company', level: 'company', childIds: ['empty-s3', 'empty-s4'] });
  createParentArmyGroup(groups, { id: 'empty-legion', level: 'legion', childIds: ['empty-company', 'other-company'] });
  detachUnitFromSquad(groups, units[0]);
  detachUnitFromSquad(groups, units[1]);
  assert.equal(groups.has('empty-company'), false);
  assert.equal(groups.get('empty-legion').childIds.includes('empty-company'), false);
  assert.equal(groups.has('empty-legion'), true);
});
