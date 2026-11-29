import * as THREE from 'three';
import { BUILDINGS, UNITS, FACTIONS } from '../data/catalog.js';
import { makeTree, makeRock, makeGoldOre, makeBerryBush, makeBuilding, makeUnit, addHealthBar } from './models.js';

function seededRandom(seed) {
  let a = seed >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}

export class World {
  constructor(scene, terrain, config = {}) {
    this.scene = scene;
    this.terrain = terrain;
    this.mapSize = terrain.size;
    this.playerFaction = config.playerFaction || 'england';
    this.enemyFaction = config.enemyFaction || 'france';
    this.playerColor = FACTIONS[this.playerFaction]?.color ?? 0x4b7187;
    this.enemyColor = FACTIONS[this.enemyFaction]?.color ?? 0x9b5548;
    this.playerStart = terrain.nearestWalkable(-this.mapSize * .36, 0);
    this.enemyStart = terrain.nearestWalkable(this.mapSize * .36, 0);
    this.units = [];
    this.buildings = [];
    this.resources = [];
    this.decor = [];
    this.projectiles = [];
    this.effects = [];
    this.nextId = 1;
    this.ai = { waveTimer: 82, waveNumber: 0, waveUnits: [], thinkTimer: 0, stock: { food: 230, wood: 190, stone: 100, gold: 70 }, lastOrder: 0 };
    this.createTerrainProps();
    this.createStartingSettlement();
    this.createEnemyCamp();
  }

  createTerrainProps() {
    const rand = seededRandom(this.terrain.seed ^ 0x13331333);
    const addNode = (kind, x, z, amount) => {
      x = THREE.MathUtils.clamp(x, -this.mapSize * .47, this.mapSize * .47);
      z = THREE.MathUtils.clamp(z, -this.mapSize * .47, this.mapSize * .47);
      if (this.terrain.isWater(x, z)) return null;
      let mesh;
      if (kind === 'wood') mesh = makeTree();
      else if (kind === 'stone') mesh = makeRock();
      else if (kind === 'gold') mesh = makeGoldOre();
      else mesh = makeBerryBush();
      mesh.position.set(x, this.terrain.getHeight(x, z), z);
      mesh.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.scene.add(mesh);
      const node = { id: this.nextId++, kind, x, z, amount, maxAmount: amount, mesh, radius: kind === 'wood' ? 1.6 : 1.2 };
      mesh.userData.entity = node;
      this.resources.push(node);
      return node;
    };

    // Resource pockets are deliberately placed near both starting settlements so that the first minutes are playable.
    for (const start of [this.playerStart, this.enemyStart]) {
      for (let i = 0; i < 8; i++) {
        const a = rand() * Math.PI * 2, r = 25 + rand() * 19;
        addNode('wood', start.x + Math.cos(a) * r, start.z + Math.sin(a) * r, 180);
      }
      for (let i = 0; i < 3; i++) {
        const a = rand() * Math.PI * 2, r = 28 + rand() * 16;
        addNode('stone', start.x + Math.cos(a) * r, start.z + Math.sin(a) * r, 150);
      }
      for (let i = 0; i < 3; i++) {
        const a = rand() * Math.PI * 2, r = 20 + rand() * 13;
        addNode('food', start.x + Math.cos(a) * r, start.z + Math.sin(a) * r, 145);
      }
      const gx = start.x + (start.x < 0 ? -1 : 1) * (43 + rand() * 8);
      addNode('gold', gx, start.z + (rand() - .5) * 28, 155);
    }

    const count = Math.round(this.mapSize * .65);
    for (let i = 0; i < count; i++) {
      const x = (rand() - .5) * this.mapSize * .9, z = (rand() - .5) * this.mapSize * .9;
      if (this.terrain.isWater(x, z)) continue;
      if (Math.hypot(x - this.playerStart.x, z - this.playerStart.z) < 17) continue;
      if (Math.hypot(x - this.enemyStart.x, z - this.enemyStart.z) < 17) continue;
      const kind = rand() < .09 ? 'gold' : rand() < .23 ? 'stone' : rand() < .32 ? 'food' : 'wood';
      addNode(kind, x, z, kind === 'wood' ? 190 : 145);
    }

    // Small decorative stones and shrubs; distant scenery is not simulated as an agent.
    for (let i = 0; i < Math.round(this.mapSize * .22); i++) {
      const x = (rand() - .5) * this.mapSize * .94, z = (rand() - .5) * this.mapSize * .94;
      if (this.terrain.isWater(x, z)) continue;
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(.2 + rand() * .28, 0), new THREE.MeshStandardMaterial({ color: rand() > .5 ? 0x566c43 : 0x778354, roughness: 1 }));
      bush.scale.y = .65; bush.position.set(x, this.terrain.getHeight(x, z) + .18, z); bush.castShadow = true; this.scene.add(bush); this.decor.push(bush);
    }
  }

  createBuilding(type, x, z, side = 'player', complete = true) {
    const def = BUILDINGS[type];
    const color = side === 'enemy' ? this.enemyColor : this.playerColor;
    const mesh = makeBuilding(type, color);
    mesh.position.set(x, this.terrain.getHeight(x, z), z);
    mesh.rotation.y = 0;
    this.scene.add(mesh);
    const b = {
      id: this.nextId++, type, faction: side, factionId: side === 'enemy' ? this.enemyFaction : this.playerFaction,
      x, z, radius: def.size * .62, mesh, hp: def.hp, maxHp: def.hp, complete,
      progress: complete ? 1 : 0, buildTime: def.buildTime, selected: false, queue: [], attackTimer: 0
    };
    mesh.userData.entity = b;
    mesh.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    b.healthBar = addHealthBar(this.scene, mesh, side === 'enemy' ? 0xb66a5d : 0x8caf87);
    b.healthBar.position.set(x, this.terrain.getHeight(x, z) + (type === 'town' ? 8.8 : type === 'barracks' ? 5.0 : 4.4), z);
    b.healthBar.visible = false;
    this.buildings.push(b);
    return b;
  }

  createUnit(type, x, z, side = 'player') {
    const def = UNITS[type];
    const color = side === 'enemy' ? this.enemyColor : this.playerColor;
    const mesh = makeUnit(type, side, color);
    const ground = this.terrain.nearestWalkable(x, z);
    x = ground.x; z = ground.z;
    mesh.position.set(x, this.terrain.getHeight(x, z), z);
    this.scene.add(mesh);
    const u = {
      id: this.nextId++, type, faction: side,
      factionId: side === 'enemy' ? this.enemyFaction : this.playerFaction,
      x, z, radius: .72, mesh, hp: def.hp, maxHp: def.hp, selected: false,
      order: { type: 'idle' }, target: null, attackTimer: .35 + Math.random() * .25,
      moveTarget: null, buildTarget: null,
      healthBar: addHealthBar(this.scene, mesh, side === 'enemy' ? 0xb66a5d : 0x8caf87),
      alive: true, aiRole: 'guard', path: [], pathIndex: 0
    };
    u.healthBar.visible = false;
    mesh.userData.entity = u;
    this.units.push(u);
    return u;
  }

  createStartingSettlement() {
    const { x, z } = this.playerStart;
    this.createBuilding('town', x, z, 'player', true);
    [[-7, 5], [-8, -5], [-4, 9], [4, 8], [-9, 1]].forEach(([dx, dz]) => this.createUnit('worker', x + dx, z + dz));
    this.createUnit('swordsman', x + 8, z + 2);
    this.createUnit('swordsman', x + 10, z + 5);
    this.createUnit('spearman', x + 8, z - 4);
    this.createUnit('archer', x + 13, z - 1);
    this.createUnit('archer', x + 14, z + 4);
    this.createBuilding('house', x - 12, z - 2, 'player', true);
    this.createBuilding('farm', x - 15, z + 9, 'player', true);
    this.createBuilding('barracks', x - 14, z - 10, 'player', true);
    const workers = this.units.filter(u => u.faction === 'player' && u.type === 'worker');
    const wood = this.findResource('wood', x - 32, z + 16);
    const food = this.findResource('food', x - 23, z - 18);
    const stone = this.findResource('stone', x - 39, z - 4);
    if (workers[0] && wood) workers[0].order = { type: 'gather', target: wood };
    if (workers[1] && food) workers[1].order = { type: 'gather', target: food };
    if (workers[2] && stone) workers[2].order = { type: 'gather', target: stone };
  }

  createEnemyCamp() {
    const { x, z } = this.enemyStart;
    this.createBuilding('town', x, z, 'enemy', true);
    this.createBuilding('house', x + 12, z - 2, 'enemy', true);
    this.createBuilding('farm', x + 15, z + 9, 'enemy', true);
    this.createBuilding('barracks', x + 14, z - 10, 'enemy', true);
    for (let i = 0; i < 3; i++) this.createUnit('swordsman', x - 9 + i * 3, z - 9, 'enemy');
    for (let i = 0; i < 2; i++) this.createUnit('spearman', x - 8 + i * 3, z - 15, 'enemy');
    for (let i = 0; i < 2; i++) this.createUnit('archer', x - 3 + i * 3, z + 10, 'enemy');
    const w1 = this.createUnit('worker', x + 5, z + 7, 'enemy');
    const w2 = this.createUnit('worker', x + 7, z + 10, 'enemy');
    const wood = this.findResource('wood', x + 33, z + 17);
    const food = this.findResource('food', x + 23, z - 18);
    if (wood) w1.order = { type: 'gather', target: wood };
    if (food) w2.order = { type: 'gather', target: food };
  }

  findResource(kind, x, z) {
    const list = this.resources.filter(n => n.kind === kind && n.amount > 0);
    return list.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] || null;
  }

  placeBuilding(type, x, z, side = 'player') { return this.createBuilding(type, x, z, side, false); }

  disposeBuilding(building) {
    this.scene.remove(building.mesh);
    this.scene.remove(building.healthBar);
    this.buildings = this.buildings.filter(b => b !== building);
  }

  spawnProjectile(from, to, damage, faction) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(.15, 7, 6), new THREE.MeshBasicMaterial({ color: faction === 'enemy' ? 0xe08b70 : 0xe2d09a }));
    mesh.position.set(from.x, this.terrain.getHeight(from.x, from.z) + 1.7, from.z);
    this.scene.add(mesh);
    this.projectiles.push({ mesh, target: to, damage, faction, speed: 23 });
  }


  spawnImpact(x, z, faction) {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(.48, .055, 5, 14),
      new THREE.MeshBasicMaterial({ color: faction === 'enemy' ? 0xe28b72 : 0xf0d39b, transparent: true, opacity: .9, depthWrite: false })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, this.terrain.getHeight(x, z) + 1.05, z);
    this.scene.add(mesh);
    this.effects.push({ mesh, life: .22, duration: .22 });
  }

  updateEffects(dt) {
    for (const effect of [...this.effects]) {
      effect.life -= dt;
      const t = Math.max(0, effect.life / effect.duration);
      effect.mesh.scale.setScalar(1 + (1 - t) * 1.4);
      effect.mesh.material.opacity = t * .9;
      if (effect.life <= 0) {
        this.scene.remove(effect.mesh);
        effect.mesh.geometry.dispose();
        effect.mesh.material.dispose();
        this.effects = this.effects.filter(item => item !== effect);
      }
    }
  }

  updateHealth(entity) {
    if (entity.healthBar) {
      const ratio = Math.max(0, entity.hp / entity.maxHp);
      entity.healthBar.userData.fill.scale.x = ratio;
      entity.healthBar.userData.fill.position.x = -(1 - ratio) * .86;
      entity.healthBar.visible = entity.selected || ratio < .999;
    }
  }

  removeUnit(unit) {
    unit.alive = false;
    this.scene.remove(unit.mesh);
    this.scene.remove(unit.healthBar);
    this.units = this.units.filter(u => u !== unit);
    this.ai.waveUnits = this.ai.waveUnits.filter(id => id !== unit.id);
  }
}
