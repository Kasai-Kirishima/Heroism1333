import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const hud = await readFile(new URL('../src/ui/hud.js', import.meta.url), 'utf8');
const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

test('achievement screen is wired into the game HUD', () => {
  for (const id of ['achievements-button', 'achievement-count', 'achievement-overlay', 'close-achievements', 'achievement-summary', 'achievement-overall-progress', 'achievement-list']) {
    assert.match(html, new RegExp(`id=["']${id}["']`), `missing DOM node: ${id}`);
  }
  assert.match(html, /id=["']open-achievements-from-menu["']/);
  assert.match(main, /renderProfileAchievements\(/);
  assert.match(hud, /renderAchievements\(/);
  assert.match(hud, /showAchievement\(/);
  assert.match(hud, /data-achievement-filter/);
});
