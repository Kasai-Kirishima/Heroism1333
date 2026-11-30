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

test('all registered UI and gameplay sprites resolve to real transparent PNG assets', async () => {
  const registry = await import('../src/data/assets.js');
  const groups = Object.values(registry).filter(value => value && typeof value === 'object' && !Array.isArray(value));
  const references = groups.flatMap(group => Object.values(group).filter(value => typeof value === 'string' && value.startsWith('./assets/')));
  assert.ok(references.length >= 50, 'the asset registry should map a broad set of gameplay/UI icons');
  for (const reference of references) {
    const file = path.join(root, reference.replace(/^\.\//, ''));
    assert.ok(await stat(file).then(() => true).catch(() => false), `missing registered asset ${reference}`);
  }
  const spriteRoot = path.join(root, 'assets/sprites');
  const sprites = (await walk(spriteRoot)).filter(file => file.endsWith('.png'));
  assert.ok(sprites.length >= 100, `expected a broad cutout set, found ${sprites.length}`);
  for (const file of sprites) {
    const bytes = await readFile(file);
    assert.equal(bytes.readUInt32BE(0), 0x89504e47, `${path.relative(root,file)} is not a PNG`);
    assert.equal(bytes[25], 6, `${path.relative(root,file)} must be RGBA with a real alpha channel`);
  }
});

test('civilization architecture and names distinguish England, Japan, China and other factions', async () => {
  const catalog = await import('../src/data/catalog.js');
  const models = await readFile(path.join(root, 'src/core/models.js'), 'utf8');
  assert.equal(Object.keys(catalog.FACTIONS).length, 23);
  assert.match(models, /england:'northern'/);
  assert.match(models, /kamakura:'japanese'/);
  assert.match(models, /yuan:'chinese'/);
  assert.match(models, /mamluks:'islamic'/);
  assert.match(models, /pirates:'coastal'/);
  assert.notEqual(catalog.getFactionBuildingName('england', 'house'), catalog.getFactionBuildingName('kamakura', 'house'));
  assert.notEqual(catalog.getFactionBuildingName('england', 'town'), catalog.getFactionBuildingName('yuan', 'town'));
});

test('separate AI starting conditions are wired from the party lobby into world setup', async () => {
  const html = await readFile(path.join(root, 'index.html'), 'utf8');
  const main = await readFile(path.join(root, 'src/main.js'), 'utf8');
  const world = await readFile(path.join(root, 'src/core/world.js'), 'utf8');
  for (const id of ['enemy-start-workers-select','enemy-start-building-preset','enemy-start-resources-select','enemy-start-army-size-select']) assert.match(html, new RegExp(`id="${id}"`));
  for (const field of ['enemyStartWorkers','enemyStartBuildingPreset','enemyStartResources','enemyStartArmyLevel']) assert.match(main, new RegExp(`${field}:`));
  assert.match(world, /this\.enemyStartWorkers/);
  assert.match(world, /getStartingArmy\(this\.enemyStartArmyLevel\)/);
  assert.match(world, /getStartingResources\(this\.enemyStartResourceLevel\)/);
});

test('enemy starting workers are spawned exactly once per configured worker', async () => {
  const world = await readFile(path.join(root, 'src/core/world.js'), 'utf8');
  const start = world.indexOf('  createEnemyCamp(');
  const end = world.indexOf('\n  createScaffold(', start);
  assert.ok(start >= 0 && end > start, 'createEnemyCamp method must exist');
  const method = world.slice(start, end);
  const spawnLoops = [...method.matchAll(/for\s*\(let i = 0; i < this\.enemyStartWorkers; i\+\+\)/g)];
  assert.equal(spawnLoops.length, 1, 'AI must not receive duplicate worker batches');
  assert.match(method, /workers\.push\(this\.createUnit\('worker'/);
});


test('generated transparent chat atlases are included and referenced by both manifests', async () => {
  const assetManifest = JSON.parse(await readFile(path.join(root, 'assets/ASSET_MANIFEST.json'), 'utf8'));
  const spriteManifest = JSON.parse(await readFile(path.join(root, 'assets/sprites/SPRITES_MANIFEST.json'), 'utf8'));
  const expected = [
    'assets/generated/chat/bridges-ships-horses-nature-atlas.png',
    'assets/generated/chat/civilizations-resources-ui-atlas.png',
    'assets/generated/chat/strategy-rewards-icons-atlas.png'
  ];
  for (const relative of expected) {
    assert.ok(assetManifest.sourceAtlases.includes(relative), `${relative} must be listed in ASSET_MANIFEST`);
    assert.ok(spriteManifest.sourceAtlases.includes(relative), `${relative} must be listed in SPRITES_MANIFEST`);
    const file = path.join(root, relative);
    const bytes = await readFile(file);
    assert.equal(bytes.readUInt32BE(0), 0x89504e47, `${relative} must be PNG`);
    assert.equal(bytes[25], 6, `${relative} must keep its alpha channel`);
  }
});
