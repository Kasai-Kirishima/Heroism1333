import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

test('mobile touch dock exposes selection, move, attack, camera, additive selection, stop and build', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  for (const mode of ['select','move','attack','camera']) assert.match(html, new RegExp(`data-touch-mode="${mode}"`));
  for (const action of ['stop','build','army']) assert.match(html, new RegExp(`data-touch-action="${action}"`));
  assert.match(html, /id="touch-additive"/);
  assert.match(html, /id="selection-rect"/);
});

test('touch input supports pinch, drag selection and tap-to-move on open ground', async () => {
  const input = await readFile(new URL('src/core/input.js', root), 'utf8');
  assert.match(input, /onTouchDown\(e\)/);
  assert.match(input, /onTouchMove\(e\)/);
  assert.match(input, /onTouchUp\(e\)/);
  assert.match(input, /this\.game\.zoomCamera\(delta \* 5\.5\)/);
  assert.match(input, /this\.dragging = 'box'/);
  assert.match(input, /this\.game\.pendingOrder = 'move'/);
});

test('selection list shows individual units and army hierarchy supports all three levels', async () => {
  const hud = await readFile(new URL('src/ui/hud.js', root), 'utf8');
  const game = await readFile(new URL('src/core/game.js', root), 'utf8');
  assert.match(hud, /data-roster-select/);
  assert.match(hud, /Организация армии/);
  assert.match(hud, /army-group-create-squad/);
  assert.match(hud, /army-group-create-company/);
  assert.match(hud, /army-group-create-legion/);
  assert.match(game, /createArmySquad\(/);
  assert.match(game, /createArmyParentGroup\(/);
  assert.match(game, /selectArmyGroup\(/);
});

test('army management opens as a full-screen roster and supports checklist selection', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  const hud = await readFile(new URL('src/ui/hud.js', root), 'utf8');
  const game = await readFile(new URL('src/core/game.js', root), 'utf8');
  const input = await readFile(new URL('src/core/input.js', root), 'utf8');
  const css = await readFile(new URL('src/style.css', root), 'utf8');
  assert.match(html, /id="army-manager-overlay"/);
  assert.match(html, /id="army-manager-roster"/);
  assert.match(html, /id="army-org-host"/);
  assert.match(hud, /data-army-draft-unit/);
  assert.match(html, /data-action="army-draft-create-squad"/);
  assert.match(game, /toggleArmyDraftUnit\(/);
  assert.match(game, /createArmySquadFromDraft\(/);
  assert.match(game, /selectUnitScope\(/);
  assert.match(input, /this\.game\.toggleArmyPanel\?\.\(\)/);
  assert.match(css, /\.army-manager-overlay/);
  assert.match(css, /\.army-roster-row/);
});

test('single-unit selection can select its full squad, company or legion', async () => {
  const hud = await readFile(new URL('src/ui/hud.js', root), 'utf8');
  const game = await readFile(new URL('src/core/game.js', root), 'utf8');
  assert.match(hud, /data-selection-scope="squad"/);
  assert.match(hud, /data-selection-scope="company"/);
  assert.match(hud, /data-selection-scope="legion"/);
  assert.match(game, /findUnitGroupAtLevel\(this\.armyGroups, unit, scope\)/);
});
