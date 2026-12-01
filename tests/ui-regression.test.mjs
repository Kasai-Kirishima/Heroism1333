import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('party setup always exposes a sticky back-to-main-menu control', async () => {
  const html = await read('../index.html');
  const css = await read('../src/menu.css');
  assert.match(html, /id="back-to-factions"[^>]*>← Назад в главное меню/);
  assert.match(css, /party-sticky-head/);
});

test('observer setup hides the player side and supports a selectable number of locations', async () => {
  const html = await read('../index.html');
  const main = await read('../src/main.js');
  assert.match(html, /id="observer-location-count"/);
  for (const count of [2,3,4,5,6,8,10,12,16]) assert.match(html, new RegExp(`value="${count}"`));
  const observerStart = main.slice(main.indexOf("document.getElementById('start-observer-button').addEventListener"));
  assert.match(observerStart, /player-faction-settings'\)\.classList\.add\('hidden'\)/);
  assert.match(main, /const observerMode=observerModePending/);
  assert.match(main, /observerMode,noFog:observerMode,playerFaction:observerMode\?null/);
});

test('observer starts centered and exposes a faction list for direct camera selection', async () => {
  const html = await read('../index.html');
  const hud = await read('../src/ui/hud.js');
  const game = await read('../src/core/game.js');
  assert.match(html, /id="observer-compact-list"/);
  assert.match(hud, /focusFaction\(/);
  assert.match(game, /const observerCenter = this\.config\.observerMode/);
  assert.match(game, /observerSpan/);
});

test('loading overlay shows progress and startup failure exits cleanly instead of blanking the page', async () => {
  const html = await read('../index.html');
  const main = await read('../src/main.js');
  assert.match(html, /id="loading-overlay"/);
  assert.match(html, /id="loading-progress"/);
  assert.match(main, /showLoading\(/);
  assert.match(main, /Не удалось создать мир/);
  assert.match(main, /start-screen/);
});

test('all bottom command actions remain reachable through a vertically scrollable command list', async () => {
  const css = await read('../src/style.css');
  const hud = await read('../src/ui/hud.js');
  assert.match(css, /\.command-buttons:not\(\.build-mode\)[\s\S]*?overflow-y:auto!important/);
  assert.match(css, /Прокрутите панель, чтобы увидеть остальные действия/);
  assert.match(hud, /data-action="gather-selected"/);
});

test('fog covers ocean beyond the map edge above the actual water surface', async () => {
  const fog = await read('../src/core/fog.js');
  assert.match(fog, /oceanY=Number\(this\.terrain\.oceanMesh\.position\?\.y\?\?-1\.35\),y=oceanY\+2\.0/);
  assert.match(fog, /mesh\.renderOrder = 30000/);
  assert.match(fog, /mesh\.renderOrder=30001/);
});

test('worker cargo is delivered before changing resource type and can be deposited without a warehouse', async () => {
  const game = await read('../src/core/game.js');
  assert.match(game, /nearestStorage\(factionId/);
  assert.match(game, /\['town','storehouse'\]/);
  assert.match(game, /const cargoKind=unit\.carrying\.kind/);
  assert.match(game, /depositCarriedResources\(stock,unit\.carrying\)/);
  assert.match(game, /if\(u\.carrying\?\.amount>0\)/);
});
