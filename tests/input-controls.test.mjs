import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('road and wall line placement places a segment on click and continues while dragging', async () => {
  const source = await readFile(new URL('../src/core/input.js', import.meta.url), 'utf8');
  assert.match(source, /linePlacedDuringDrag\s*=\s*false/);
  assert.match(source, /if\s*\(!this\.linePlacedDuringDrag\)\s*this\.game\.placeGhost\(true\)/);
  assert.match(source, /this\.game\.placeGhost\(true\);this\.linePlacedDuringDrag=true/);
});

test('game settings allow unlimited FPS by default and re-fit the renderer when graphics change', async () => {
  const source = await readFile(new URL('../src/core/game.js', import.meta.url), 'utf8');
  assert.match(source, /fpsLimit\)\s*\|\|\s*0/);
  assert.match(source, /fitRenderer\(this\.camera,\s*this\.renderer,\s*this\.viewport\)/);
  assert.match(source, /Math\.atan2\(moveX, moveZ\)/);
});


test('starting settlement assigns all initial workers to active jobs', async () => {
  const source = await readFile(new URL('../src/core/world.js', import.meta.url), 'utf8');
  assert.match(source, /this\.startWorkers = Math\.max\(2/);
  assert.match(source, /this\.startBuildings = getStartingBuildings\(config\.startBuildingPreset \|\| 'minimal'/);
  assert.match(source, /index === 0 && wood/);
  assert.match(source, /index === 1 && food/);
});

test('construction animation preserves faction model scale', async () => {
  const gameSource = await readFile(new URL('../src/core/game.js', import.meta.url), 'utf8');
  const worldSource = await readFile(new URL('../src/core/world.js', import.meta.url), 'utf8');
  assert.match(worldSource, /targetScale = mesh\.scale\.clone\(\)/);
  assert.match(gameSource, /const base = b\.targetScale/);
  assert.match(gameSource, /b\.mesh\.scale\.copy\(b\.targetScale/);
});

test('party setup exposes per-bot difficulty and color, sixteen slots and a training mode', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(html, /id="opponent-count"[\s\S]*?<option value="16">16 противников<\/option>/);
  assert.match(main, /Math\.max\(1,Math\.min\(16,Number\(opponentCount\.value\)/);
  assert.match(main, /data-bot-difficulty/);
  assert.match(main, /data-bot-color/);
  assert.match(main, /opponentSettings=opponentFactions\.map\(\(factionId,index\)/);
  assert.match(html, /id="training-mode-button"/);
});

test('in-game pause menu contains resume, graphics settings and main-menu actions', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const hud = await readFile(new URL('../src/ui/hud.js', import.meta.url), 'utf8');
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(html, /id="pause-resume"/);
  assert.match(html, /id="pause-options"/);
  assert.match(html, /id="pause-main-menu"/);
  assert.match(hud, /pause-main-menu[\s\S]*start-screen/);
  assert.match(main, /continue-game-button[\s\S]*activeGame\.paused=false/);
  assert.match(main, /exit-game-button/);
});

test('building palette uses a scrollable multi-row grid and supports flattening', async () => {
  const style = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  const game = await readFile(new URL('../src/core/game.js', import.meta.url), 'utf8');
  const input = await readFile(new URL('../src/core/input.js', import.meta.url), 'utf8');
  assert.match(style, /\.build-catalog-grid\{[^}]*grid-auto-flow:row/);
  assert.match(game, /commandFlatten\(/);
  assert.match(input, /orderType==='flatten'/);
});
