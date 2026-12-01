import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getContrastingBotColor } from '../src/core/observer-mode.js';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const html=read('../index.html'), hud=read('../src/ui/hud.js'), css=read('../src/style.css');
const main=read('../src/main.js'), world=read('../src/core/world.js'), game=read('../src/core/game.js');
const input=read('../src/core/input.js');

test('observer dashboard has a visible topbar entry point and a styled responsive modal',()=>{
  assert.match(html,/id="observer-dashboard-top-open"/);
  assert.match(html,/id="observer-dashboard"/);
  assert.match(hud,/observer-dashboard-top-open/);
  assert.match(css,/\.table-overlay\{position:fixed/);
  assert.match(css,/\.observer-detail-columns\{display:grid/);
  assert.match(css,/@media\(max-width:640px\)/);
});

test('observer details show separate unit, building and resource inventories',()=>{
  assert.match(hud,/ЮНИТЫ ПО ТИПАМ/);
  assert.match(hud,/ЗДАНИЯ ПО ТИПАМ/);
  assert.match(hud,/РЕСУРСЫ/);
  assert.match(hud,/selectedStock/);
  assert.doesNotMatch(hud,/resourceCounts=.*filter\(item=>item\.value>0\)/);
});

test('bot colours are high-contrast and generated distinctly across faction slots',()=>{
  const colors=Array.from({length:16},(_,index)=>getContrastingBotColor(index));
  assert.equal(new Set(colors).size,16);
  assert.ok(colors.every(color=>/^#[0-9a-f]{6}$/i.test(color)));
  assert.match(main,/getContrastingBotColor/);
});

test('random AI profile marker survives world setup and shared difficulty is applied',()=>{
  assert.match(main,/randomAI\s*=\s*profile\.personality==='random'/);
  assert.match(main,/globalDifficulty==='individual'\?profile\.difficulty:globalDifficulty/);
  assert.match(world,/randomAI: supplied\.randomAI === true/);
  assert.match(html,/id="all-ai-difficulty"/);
  assert.match(read('../src/menu.css'),/\.global-ai-difficulty/);
});

test('selected production building can automatically receive nearest idle workers',()=>{
  assert.match(game,/assignSelectedWorkersToBuilding\(\)/);
  assert.match(game,/\.slice\(0,building\.type==='farm'\?4:3\)/);
  assert.match(hud,/Назначить рабочих/);
  assert.match(input,/fishingHut.*herbGarden.*saltworks.*slaughterhouse.*mine.*quarry.*sawmill/);
});

test('building inspector exposes rotation and AI fortification planning is active',()=>{
  assert.match(hud,/Повернуть здание/);
  assert.match(game,/rotateSelectedBuilding\(\)/);
  assert.match(game,/fortificationPlan/);
  assert.match(game,/findAIFortificationSpot/);
});

test('water navigation caches completed bridges and has wider bounded coastal retries',()=>{
  assert.match(game,/this\._bridgeCache=this\.world\.buildings\.filter\(building=>building\.type==='bridge'\)/);
  assert.match(game,/attempts>=3\?/);
  assert.match(game,/maxNodes:attempts>=3\?19000/);
  assert.match(game,/realNow > \(u\._navUnreachableUntil \|\| 0\)/);
  assert.match(input,/if \(this\.game\.config\.observerMode\) return/);
  assert.match(input,/Observer mode is strictly inspection-only/);
});
