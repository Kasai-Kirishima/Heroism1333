import test from 'node:test';
import assert from 'node:assert/strict';
import { createObserverConfig } from '../src/core/observer-mode.js';
import { findNearestHostileTown, areFactionsHostile } from '../src/core/ai-balance.js';

const roster = ['england','france','hre','poland','teutons','lithuania','novgorod','horde','venice','genoa'];
const colors = ['#b5524a','#5475a6','#bd963c','#53885f','#9165a3','#3b8e91','#cf7745','#828c9d','#b65f8a','#9c8f63'];
const difficulty = ['easy','normal','normal','normal','hard','normal','hard','easy','expert','hard'];

test('observer match contains ten unique AI factions, no human side, and no fog', () => {
  const config = createObserverConfig({ mapSize: 1024, seed: 112233 }, roster, difficulty, colors);
  assert.equal(config.observerMode, true);
  assert.equal(config.noFog, true);
  assert.equal(config.playerFaction, null);
  assert.equal(config.startArmy, false, 'observer matches use the configured no-army default');
  assert.equal(config.enemyStartArmyLevel, 'none');
  assert.equal(config.enemyStartWorkers, 2);
  assert.equal(config.opponentFactions.length, 10);
  assert.equal(new Set(config.opponentFactions).size, 10);
  assert.equal(config.opponentSettings.length, 10);
  assert.equal(config.mapSize, 2048, 'spectator default gives ten factions more room');
});

test('observer config accepts a custom map size and retains its seed', () => {
  const config = createObserverConfig({ mapData: { size: 2048 }, mapSize: 1024, seed: 9001 }, roster, difficulty, colors);
  assert.equal(config.mapSize, 2048);
  assert.equal(config.seed, 9001);
});

test('AI capital targeting selects a rival town, never its own faction', () => {
  const towns = [
    { type:'town', factionId:'england', x:0, z:0, hp:1000 },
    { type:'town', factionId:'france', x:20, z:0, hp:1000 },
    { type:'town', factionId:'poland', x:80, z:0, hp:1000 },
    { type:'town', factionId:'hre', x:8, z:0, hp:0 }
  ];
  assert.equal(findNearestHostileTown({x:0,z:0}, 'england', towns), towns[1]);
  assert.equal(areFactionsHostile({factionId:'england'}, {factionId:'france'}), true);
  assert.equal(areFactionsHostile({factionId:'england'}, {factionId:'england'}), false);
});

test('observer mode disables fog mesh and exposes all explored cells', async () => {
  const source = await (await import('node:fs/promises')).readFile(new URL('../src/core/fog.js', import.meta.url), 'utf8');
  assert.match(source, /disable\(\)[\s\S]*this\.enabled = false[\s\S]*this\.mesh\.visible = false/);
  assert.match(source, /isVisible\(x, z\) \{ if \(!this\.enabled\) return true;/);
  assert.match(source, /isExplored\(x, z\) \{ if \(!this\.enabled\) return true;/);
});


test('observer mode keeps distant resources and terrain props visible in the overview', async () => {
  const source = await (await import('node:fs/promises')).readFile(new URL('../src/core/game.js', import.meta.url), 'utf8');
  assert.match(source, /this\.config\.observerMode\s*\?\s*Math\.max\(this\.mapSize\s*\*\s*1\.02,\s*this\.cameraDistance\s*\*\s*1\.35\)/);
  assert.match(source, /const observerSpan=this\.config\.observerMode\?Math\.max\(0,\.\.\.this\.world\.opponentStarts\.map/);
  assert.match(source, /Math\.max\(this\.mapSize\*\.28,observerSpan\*2\.35\)/);
  assert.match(source, /const observerCenter = this\.config\.observerMode/);
  assert.match(source, /this\.world\.opponentStarts\.reduce/);
});

test('observer mode has no player settlement and creates a town for every AI faction', async () => {
  const source = await (await import('node:fs/promises')).readFile(new URL('../src/core/world.js', import.meta.url), 'utf8');
  assert.match(source, /if \(!this\.observerMode\) this\.createStartingSettlement\(\)/);
  assert.match(source, /this\.opponentStarts\.forEach\(start => this\.createEnemyCamp\(start\)\)/);
  assert.match(source, /this\.createBuilding\('town', x, z, 'enemy', true, factionId\)/);
});

test('observer configuration supports sixteen opponents and does not ban repeated factions', () => {
  const repeated = Array.from({ length: 17 }, (_, index) => index % 2 ? 'france' : 'england');
  const config = createObserverConfig({ mapSize: 3072, seed: 7331 }, repeated, repeated.map((_, i) => i % 2 ? 'hard' : 'easy'));
  assert.equal(config.opponentFactions.length, 16, 'sixteen slots are accepted and excess entries are safely capped');
  assert.equal(config.opponentFactions[0], 'england');
  assert.equal(config.opponentFactions[1], 'france');
  assert.equal(config.opponentFactions[2], 'england');
  assert.equal(config.opponentSettings[1].difficulty, 'hard');
  assert.equal(config.mapSize, 3072);
});


test('observer matches preserve independent enemy start settings', () => {
  const config = createObserverConfig({ mapSize: 1024, enemyStartWorkers: 6, enemyStartBuildingPreset: 'military', enemyStartResources: 'abundant', enemyStartArmyLevel: 'standard' }, roster.slice(0, 2));
  assert.equal(config.enemyStartWorkers, 6);
  assert.equal(config.enemyStartBuildingPreset, 'military');
  assert.equal(config.enemyStartResources, 'abundant');
  assert.equal(config.enemyStartArmyLevel, 'standard');
});
