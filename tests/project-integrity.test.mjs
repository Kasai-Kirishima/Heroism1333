import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
async function walk(dir) {
  const result = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...await walk(full)); else result.push(full);
  }
  return result;
}

test('all local JavaScript imports resolve to files', async () => {
  const files = await walk(path.join(root, 'src'));
  for (const file of files.filter(x => x.endsWith('.js'))) {
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(/(?:from\s*|import\s*)['"](\.[^'"]+)['"]/g)) {
      const target = path.resolve(path.dirname(file), match[1]);
      assert.ok(await stat(target).then(() => true).catch(() => false), `${path.relative(root, file)} -> ${match[1]}`);
    }
  }
});

test('HTML local styles, script and achievement links resolve', async () => {
  const html = await readFile(path.join(root, 'index.html'), 'utf8');
  for (const match of html.matchAll(/(?:src|href)=["'](\.[^"']+)["']/g)) {
    const target = path.resolve(root, match[1]);
    assert.ok(await stat(target).then(() => true).catch(() => false), `missing ${match[1]}`);
  }
  assert.match(html, /id="achievement-overlay"/);
  assert.match(html, /id="open-achievements-from-menu"/);
  const hud = await readFile(path.join(root, 'src/ui/hud.js'), 'utf8');
  assert.match(hud, /data-action=\"farm-crop\"/);
  assert.match(hud, /data-pigeon-message=\"reinforcements\"/);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'HTML contains duplicate id attributes');
});

test('faction flags and textures are included in the package tree', async () => {
  const flags = await readdir(path.join(root, 'assets/flags'));
  const textures = await readdir(path.join(root, 'assets/textures'));
  assert.equal(flags.filter(x => x.endsWith('.png')).length, 23);
  for (const name of ['grass.png', 'dirt.png', 'stone.png', 'sand.png', 'snow.png', 'water.png', 'water-normal.png']) assert.ok(textures.includes(name), `missing texture ${name}`);
});
