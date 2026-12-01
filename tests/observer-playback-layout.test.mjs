import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const hud=fs.readFileSync(new URL('../src/ui/hud.js',import.meta.url),'utf8');
const world=fs.readFileSync(new URL('../src/core/world.js',import.meta.url),'utf8');
const input=fs.readFileSync(new URL('../src/core/input.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
test('observer has independent pause, resume and single-step controls',()=>{
  assert.match(html,/id="observer-pause"/); assert.match(html,/id="observer-step"/);
  assert.match(hud,/game\.paused=!game\.paused/); assert.match(hud,/game\.stepSimulation\(\.25\)/);
});
test('AI factions receive stable readable ruler names in observer rows',()=>{
  assert.match(world,/botName: supplied\.botName \|\| \['Альдрик'/);
  assert.match(hud,/row\.bot\?\.botName/);
});
test('keyboard movement layout can be switched without removing shortcuts',()=>{
  assert.match(html,/id="camera-layout"/); assert.match(input,/layout==='esdf'/); assert.match(input,/layout==='wasd'/);
  assert.match(html,/id="help-popover"/);
});
test('visual hotkey strip is hidden while the help panel remains available',()=>{
  assert.doesNotMatch(html,/class="stage-controls"/); assert.match(css,/\.stage-controls\{display:none!important\}/);
  assert.match(html,/id="help-popover"/);
});
