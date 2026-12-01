import test from 'node:test';
import assert from 'node:assert/strict';
import { findPathAStar, movementProgress } from '../src/core/navigation.js';

test('A* returns a route around a blocking wall', () => {
  const blocked = (x, z) => Math.abs(x) < 2 && z > -12 && z < 12;
  const path = findPathAStar({x:-20,z:0},{x:20,z:0},(x,z)=>!blocked(x,z),{mapSize:128,cellSize:2,margin:64,maxNodes:3000,maxPath:160});
  assert.ok(path.length > 0, 'a detour should be found');
  assert.ok(path.every(point => !blocked(point.x,point.z)), 'route does not cross the wall');
  assert.ok(path.at(-1).x > 15, 'route reaches the destination side');
});

test('A* returns empty when the goal is enclosed', () => {
  const walkable = (x,z) => Math.abs(x) > 4 || Math.abs(z) > 4;
  const path = findPathAStar({x:-12,z:0},{x:0,z:0},walkable,{mapSize:64,cellSize:2,margin:32,maxNodes:1600});
  assert.deepEqual(path, []);
});

test('movement progress uses world-space distance', () => {
  assert.equal(movementProgress({x:0,z:0},{x:1,z:0}),true);
  assert.equal(movementProgress({x:0,z:0},{x:.01,z:.01}),false);
});


test('A* routes around a broad water channel instead of trying to cross it', () => {
  const land = (x,z) => !(Math.abs(x) < 4 && Math.abs(z) < 18);
  const path = findPathAStar({x:-24,z:0},{x:24,z:0},land,{mapSize:160,cellSize:2,margin:60,maxNodes:5000,maxPath:220});
  assert.ok(path.length > 0, 'the land route should go around the water channel');
  assert.ok(path.every(point=>land(point.x,point.z)), 'the route must not cross water');
  assert.ok(path.some(point=>Math.abs(point.z)>=18), 'the route should find the shoreline opening');
});
