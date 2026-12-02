import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const hudSource = await readFile(new URL('../src/ui/hud.js', import.meta.url), 'utf8');

test('HUD constructor does not redeclare the speed selector binding', () => {
  assert.equal((hudSource.match(/const speedSelect\s*=/g) || []).length, 1);
  assert.equal((hudSource.match(/const speedOptions\s*=/g) || []).length, 1);
  assert.match(hudSource, /speedOptions\?\.querySelectorAll\('option'\)/);
});
