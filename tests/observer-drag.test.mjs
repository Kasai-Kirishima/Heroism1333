import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const hud=readFileSync(new URL('../src/ui/hud.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
test('observer panel has a dedicated drag handle and pointer-based movement',()=>{
  assert.match(html,/id="observer-panel-drag-handle"/);
  assert.match(hud,/initObserverPanelDrag\(\)/);
  assert.match(hud,/pointerdown/);
  assert.match(hud,/pointermove/);
  assert.match(hud,/h1333-observer-panel-position/);
  assert.match(hud,/Math\.min\(maxX/);
  assert.match(css,/#observer-panel-drag-handle\{cursor:grab/);
});
test('faction/location selector explicitly describes the same count',()=>{
  assert.match(html,/КОЛИЧЕСТВО ФРАКЦИЙ \(ПО ОДНОЙ ЛОКАЦИИ НА КАЖДУЮ\)/);
  assert.match(html,/<option value="6" selected>6 фракций<\/option>/);
});
