import * as THREE from 'three';
import { BUILDINGS, UNITS, FACTIONS } from '../data/catalog.js';
import { getAIDifficulty, makeAIStartingStock } from './ai-balance.js';
import { getAIPersonality } from './ai-brain.js';
import { makeTree, makeRock, makeGoldOre, makeBerryBush, makeBuilding, makeUnit, makeAnimal, addHealthBar } from './models.js';
import { generateUnitName } from '../data/unit-names.js';
import { getFactionMechanic } from './economy-systems.js';
import { createFarmCycle } from './farm-systems.js';
import { getStartingArmy, getStartingBuildings, getStartingResources } from './start-config.js';

function seededRandom(seed) {
  let a = seed >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}
function colorFromHex(value, fallback) {
  if (typeof value === 'number' && Number.isFinite(value)) return value >>> 0;
  if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) return Number.parseInt(value.slice(1), 16);
  return fallback >>> 0;
}

export class World {
  constructor(scene, terrain, config = {}) {
    this.scene = scene;
    this.terrain = terrain;
    this.mapSize = terrain.size;
    this.config = config;
    this.startArmyLevel = config.startArmyLevel || (config.startArmy === true ? 'small' : 'none');
    this.startArmy = this.startArmyLevel !== 'none';
    this.startWorkers = Math.max(2, Math.min(12, Math.round(Number(config.startWorkers) || 2)));
    this.startBuildings = getStartingBuildings(config.startBuildingPreset || 'minimal', config.startingBuildingOverrides || {});
    this.startResourceLevel = config.startResources || 'normal';
    // Opponents have independent start presets. Missing values retain compatibility with old saves.
    this.enemyStartArmyLevel = config.enemyStartArmyLevel || this.startArmyLevel;
    this.enemyStartWorkers = Math.max(2, Math.min(12, Math.round(Number(config.enemyStartWorkers ?? this.startWorkers) || 2)));
    this.enemyStartBuildings = getStartingBuildings(config.enemyStartBuildingPreset || config.startBuildingPreset || 'minimal', config.enemyStartingBuildingOverrides || {});
    this.enemyStartResourceLevel = config.enemyStartResources || this.startResourceLevel;
    this.observerMode = config.observerMode === true;
    this.playerFaction = this.observerMode ? null : (config.playerFaction || 'england');
    this.enemyFaction = config.enemyFaction || 'france';
    const requestedOpponents = (Array.isArray(config.opponentFactions) && config.opponentFactions.length ? config.opponentFactions : [this.enemyFaction]).slice(0, 16);
    // Every AI gets a unique match identity even when two opponents use the same historical faction.
    this.opponentSettings = requestedOpponents.map((rawId, index) => {
      const supplied = (config.opponentSettings || [])[index] || (config.opponentSettings || []).find(entry => entry?.factionId === rawId) || {};
      const factionKey = supplied.factionKey || String(rawId).split('::').at(-1);
      const factionId = `bot-${index + 1}::${factionKey}`;
      return { factionId, factionKey, botName: supplied.botName || ['Альдрик','Эдмунд','Рагнар','Харальд','Такэда','Мориц','Бодуэн','Леон'][index % 8], difficulty: supplied.difficulty || 'normal', personality: supplied.personality || null, randomFaction: supplied.randomFaction === true, randomAI: supplied.randomAI === true, color: colorFromHex(supplied.color, FACTIONS[factionKey]?.color ?? 0x9b5548) };
    }).filter(entry => FACTIONS[entry.factionKey]);
    this.opponentFactions = this.opponentSettings.map(entry => entry.factionId);
    if (!this.opponentFactions.length) {
      const factionKey = this.enemyFaction;
      this.opponentSettings = [{ factionId: `bot-1::${factionKey}`, factionKey, difficulty: 'normal', color: FACTIONS[factionKey]?.color ?? 0x9b5548 }];
      this.opponentFactions = this.opponentSettings.map(entry => entry.factionId);
    }
    this.opponentByFaction = new Map(this.opponentSettings.map(entry => [entry.factionId, entry]));
    this.enemyFaction = this.opponentFactions[0];
    this.enemyColor = this.opponentSettings[0]?.color ?? 0x9b5548;
    this.playerColor = colorFromHex(config.playerColor, FACTIONS[this.playerFaction]?.color ?? 0x4b7187);
    this.playerStart = this.observerMode
      ? terrain.nearestWalkable(0, 0)
      : terrain.nearestWalkable(-this.mapSize * .32, 0);
    if (this.observerMode) {
      const radius = this.mapSize * .355;
      const placed = [];
      this.opponentStarts = this.opponentFactions.map((factionId, i) => {
        const angle = -Math.PI / 2 + (Math.PI * 2 * i) / this.opponentFactions.length;
        const desired = { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius };
        let nominal = terrain.nearestWalkable(desired.x, desired.z);
        const minimumGap = this.mapSize * .11;
        const hasRoom = point => placed.every(other => Math.hypot(point.x - other.x, point.z - other.z) >= minimumGap);
        if (!hasRoom(nominal)) {
          let found = null;
          for (let ring = 12; ring <= 220 && !found; ring += 12) for (let sample = 0; sample < 36; sample++) {
            const a = sample / 36 * Math.PI * 2;
            const candidate = terrain.nearestWalkable(desired.x + Math.cos(a) * ring, desired.z + Math.sin(a) * ring);
            if (hasRoom(candidate)) { found = candidate; break; }
          }
          if (found) nominal = found;
        }
        placed.push(nominal);
        return { factionId, ...nominal };
      });
    } else {
      const count = this.opponentFactions.length;
      const radius = this.mapSize * (count > 4 ? .37 : .32);
      const placed = [];
      this.opponentStarts = this.opponentFactions.map((factionId, i) => {
        const angle = count === 1 ? 0 : -Math.PI / 2 + (Math.PI * 2 * i) / count;
        const desired = { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius };
        let nominal = terrain.nearestWalkable(desired.x, desired.z);
        const minGap = this.mapSize * .105;
        if (placed.some(other => Math.hypot(nominal.x - other.x, nominal.z - other.z) < minGap)) {
          for (let r = 12; r <= 180; r += 12) {
            const candidate = terrain.nearestWalkable(desired.x + Math.cos(angle + .7) * r, desired.z + Math.sin(angle + .7) * r);
            if (placed.every(other => Math.hypot(candidate.x - other.x, candidate.z - other.z) >= minGap)) { nominal = candidate; break; }
          }
        }
        placed.push(nominal);
        return { factionId, ...nominal };
      });
    }
    this.enemyStart = this.opponentStarts[0];
    this.startByFaction = new Map(this.opponentStarts.map(start => [start.factionId, start]));
    // Core collections are initialized before any map props or settlements are created.
    this.units = [];
    this.buildings = [];
    this.resources = [];
    this.decor = [];
    this.projectiles = [];
    this.effects = [];
    this.animals = [];
    this.nextId = 1;
    // Each opponent owns its own economy, production timers, strategy and difficulty profile.
    this.aiByFaction = new Map(this.opponentSettings.map((setting, index) => {
      const profile = getAIDifficulty(setting.difficulty);
      const personality = getAIPersonality(setting.personality, index);
      return [setting.factionId, {
        factionId: setting.factionId,
        factionKey: setting.factionKey,
        difficulty: setting.difficulty,
        profile,
        personality,
        // The selected enemy preset is the actual initial stock; difficulty affects later income, not a hidden free-resource bonus.
        stock: getStartingResources(this.enemyStartResourceLevel),
        waveTimer: Math.max(85, profile.waveSeconds * personality.attackTempo * .68),
        recruitTimer: 2 + (index % 3) * .65,
        workerTimer: 5 + (index % 4),
        phase: 'develop',
        targetFactionId: null,
        targetTownId: null,
        lastThreatAt: -Infinity,
        waveNumber: 0,
        waveUnits: [],
        lastOrder: 0,
        nextWorkerAt: 0,
        buildTimer: 28,
        strategyPhase: 0,
        strategy: null, strategyHistory: [], strategyTimer: 40 + index * 9, lastScorePenaltyAt: -Infinity, lastRecoveryAt: -Infinity
      }];
    }));
    // Legacy aggregate alias retained for older helper code.
    this.ai = { waveTimer: 210, waveNumber: 0, waveUnits: [], thinkTimer: 0, stock: makeAIStartingStock(this.opponentFactions.length), lastOrder: 0 };
    this.createTerrainProps();
    if (!this.observerMode) this.createStartingSettlement();
    this.opponentStarts.forEach(start => this.createEnemyCamp(start));
    this.createStartingRoadNetwork();
    this.createWildlife();
  }


  getAIState(factionId) {
    return this.aiByFaction.get(factionId) || this.ai;
  }

  getAIStock(factionId) {
    return this.getAIState(factionId).stock;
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
      else if (kind === 'gold' || kind === 'iron' || kind === 'coal') {
        mesh = makeGoldOre();
        if (kind === 'iron') mesh.traverse(o => { if (o.isMesh && o.material?.color) o.material.color.setHex(0x858f96); });
        if (kind === 'coal') mesh.traverse(o => { if (o.isMesh && o.material?.color) o.material.color.setHex(0x35383a); });
      } else mesh = makeBerryBush();
      mesh.position.set(x, this.terrain.getHeight(x, z), z);
      mesh.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      this.scene.add(mesh);
      const node = { id: this.nextId++, kind, x, z, amount, maxAmount: amount, mesh, radius: kind === 'wood' ? 1.6 : 1.2 };
      mesh.userData.entity = node;
      this.resources.push(node);
      return node;
    };

    // Resource pockets are deliberately placed near both starting settlements so that the first minutes are playable.
    const startPoints = [...(this.observerMode ? [] : [this.playerStart]), ...this.opponentStarts];
    for (const start of startPoints) {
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
      addNode('iron', start.x + (start.x < 0 ? 1 : -1) * (48 + rand() * 8), start.z + (rand() - .5) * 30, 150);
      addNode('coal', start.x + (start.x < 0 ? -1 : 1) * (54 + rand() * 8), start.z + (rand() - .5) * 34, 125);
    }

    const density = Number(this.terrain.resourceDensity || 1);
    const quality = this.config.clientSettings?.graphicsQuality || 'medium';
    const resourceCap = quality === 'high' ? 980 : quality === 'low' ? 440 : 680;
    const count = Math.round(Math.min(resourceCap, this.mapSize * .22 * density));
    for (let i = 0; i < count; i++) {
      const x = (rand() - .5) * this.mapSize * .9, z = (rand() - .5) * this.mapSize * .9;
      if (this.terrain.isWater(x, z)) continue;
      if (Math.hypot(x - this.playerStart.x, z - this.playerStart.z) < 17) continue;
      if (Math.hypot(x - this.enemyStart.x, z - this.enemyStart.z) < 17) continue;
      const roll = rand();
      const woodCutoff = .32 + Math.min(.58, Math.max(.08, .36 * Number(this.terrain.forestDensity || 1)));
      const kind = roll < .055 ? 'gold' : roll < .12 ? 'iron' : roll < .16 ? 'coal' : roll < .28 ? 'stone' : roll < .36 ? 'food' : roll < woodCutoff ? 'wood' : (rand() < .6 ? 'food' : 'stone');
      addNode(kind, x, z, kind === 'wood' ? 190 : 145);
    }

    // Small decorative stones and shrubs; distant scenery is not simulated as an agent.
    const decorCap = quality === 'high' ? 640 : quality === 'low' ? 150 : 360;
    for (let i = 0; i < Math.round(Math.min(decorCap, this.mapSize * .10 * Number(this.terrain.forestDensity || 1))); i++) {
      const x = (rand() - .5) * this.mapSize * .94, z = (rand() - .5) * this.mapSize * .94;
      if (this.terrain.isWater(x, z)) continue;
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(.2 + rand() * .28, 0), new THREE.MeshStandardMaterial({ color: rand() > .5 ? 0x566c43 : 0x778354, roughness: 1 }));
      bush.scale.y = .65; bush.position.set(x, this.terrain.getHeight(x, z) + .18, z); bush.castShadow = false; bush.receiveShadow = false; this.scene.add(bush); this.decor.push(bush);
    }
    // Wildlife is rendered as lightweight ambient scenery; only farm/stable animals are production assets.
    const animalCount = quality === 'high' ? 42 : quality === 'low' ? 12 : 24;
    const species = ['horse', 'horse', 'cow', 'sheep', 'pig', 'chicken'];
    const startPointsForWildlife = [...(this.observerMode ? [] : [this.playerStart]), ...this.opponentStarts];
    for (let i = 0; i < animalCount; i++) {
      const x = (rand() - .5) * this.mapSize * .86;
      const z = (rand() - .5) * this.mapSize * .86;
      if (this.terrain.isWater(x, z) || startPointsForWildlife.some(point => Math.hypot(x-point.x,z-point.z)<34)) continue;
      const kind = species[Math.floor(rand() * species.length)];
      const mesh = makeAnimal(kind);
      mesh.position.set(x, this.terrain.getHeight(x, z), z);
      mesh.scale.setScalar(kind === 'chicken' ? .72 : kind === 'horse' ? 1.12 : .95);
      mesh.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      this.scene.add(mesh);
      this.animals.push({ id: this.nextId++, kind, home: { x, z }, x, z, mesh, phase: rand() * 6, target: null, timer: 2 + rand() * 6, wild: true });
    }
  }

  createBuilding(type, x, z, side = 'player', complete = true, factionId = null) {
    const def = BUILDINGS[type];
    const identity = factionId || (side === 'enemy' ? this.enemyFaction : this.playerFaction);
    const bot = side === 'enemy' ? this.opponentByFaction.get(identity) : null;
    const factionKey = bot?.factionKey || identity;
    const color = side === 'enemy' ? (bot?.color ?? this.enemyColor) : this.playerColor;
    const mesh = makeBuilding(type, color, factionKey, FACTIONS[factionKey]?.accent ?? 0xc1a36d);
    mesh.position.set(x, this.terrain.getHeight(x, z), z);
    mesh.rotation.y = 0;
    const targetScale = mesh.scale.clone();
    if (!complete) mesh.scale.set(targetScale.x * .34, targetScale.y * .16, targetScale.z * .34);
    this.scene.add(mesh);
    const hpBonus = type === 'castle' ? getFactionMechanic(factionKey, 'castleHp') : ['wall','gate'].includes(type) ? getFactionMechanic(factionKey, 'wallHp') : getFactionMechanic(factionKey, 'buildingHp');
    const buildingHp = Math.round(def.hp * (1 + hpBonus));
    const b = {
      id: this.nextId++, type, faction: side, factionId: identity, factionKey,
      x, z, radius: def.size * .99, mesh, hp: buildingHp, maxHp: buildingHp, complete,
      progress: complete ? 1 : 0, buildTime: def.buildTime, targetScale, selected: false, queue: [], attackTimer: 0,
      builderIds: new Set(), scaffold: null, serviceTimer: 0, condition: complete ? 'normal' : 'building', burning: false, specialization: type === 'town' ? 'balanced' : null, upgraded: false
    };
    if (type === 'farm') { b.cropType = 'wheat'; b.farmCycle = createFarmCycle('wheat'); }
    if (!complete) b.scaffold = this.createScaffold(b);
    mesh.userData.entity = b;
    mesh.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    b.healthBar = addHealthBar(this.scene, mesh, color);
    b.healthBar.position.set(x, this.terrain.getHeight(x, z) + (type === 'town' ? 8.8 : type === 'barracks' ? 5.0 : 4.4), z);
    b.healthBar.visible = false;
    this.buildings.push(b);
    if (complete && ['livestock','stable'].includes(type)) this.createAnimalsForBuilding(b);
    return b;
  }

  findNearestWater(x, z, maxRadius = 72) {
    if (this.terrain.isWater(x, z)) return { x, z };
    for (let radius = 4; radius <= maxRadius; radius += 4) {
      const samples = Math.max(20, Math.round(radius * 2));
      for (let i = 0; i < samples; i++) {
        const angle = i / samples * Math.PI * 2;
        const px = x + Math.cos(angle) * radius, pz = z + Math.sin(angle) * radius;
        if (this.terrain.isWater(px, pz)) return { x: px, z: pz };
      }
    }
    return this.terrain.nearestWalkable(x, z);
  }

  findFreeSpawn(x, z, radius = .72) {
    const origin = this.terrain.nearestWalkable(x, z);
    const isFree = (px, pz) => {
      if (!this.terrain.isWalkable(px, pz)) return false;
      for (const b of this.buildings) {
        const min = (b.radius ?? 2.2) * .9 + radius + .2;
        if ((px - b.x) ** 2 + (pz - b.z) ** 2 < min * min) return false;
      }
      for (const u of this.units) {
        const min = radius + (u.radius ?? .72) + .14;
        if ((px - u.x) ** 2 + (pz - u.z) ** 2 < min * min) return false;
      }
      return true;
    };
    if (isFree(origin.x, origin.z)) return origin;
    for (let ring = 2; ring <= 18; ring += 1.5) {
      const samples = Math.max(12, Math.ceil(ring * 5));
      for (let i = 0; i < samples; i++) {
        const a = i / samples * Math.PI * 2;
        const px = origin.x + Math.cos(a) * ring;
        const pz = origin.z + Math.sin(a) * ring;
        if (isFree(px, pz)) return { x: px, z: pz };
      }
    }
    return origin;
  }

  createUnit(type, x, z, side = 'player', factionId = null) {
    const def = UNITS[type];
    const identity = factionId || (side === 'enemy' ? this.enemyFaction : this.playerFaction);
    const bot = side === 'enemy' ? this.opponentByFaction.get(identity) : null;
    const factionKey = bot?.factionKey || identity;
    const color = side === 'enemy' ? (bot?.color ?? this.enemyColor) : this.playerColor;
    const mesh = makeUnit(type, side, color, factionKey, FACTIONS[factionKey]?.accent ?? 0xc1a36d);
    const naval = UNITS[type]?.role === 'naval';
    const radius = naval ? 2.2 : type === 'worker' ? .64 : (UNITS[type]?.role === 'cavalry' ? 1.05 : UNITS[type]?.role === 'siege' ? 1.72 : .72);
    const spawn = naval ? this.findNearestWater(x, z, 72) : this.findFreeSpawn(x, z, radius);
    x = spawn.x; z = spawn.z;
    mesh.position.set(x, naval ? -1.0 : this.terrain.getHeight(x, z), z);
    this.scene.add(mesh);
    const id = this.nextId++;
    const u = {
      id, name: generateUnitName(factionKey, id), type, faction: side,
      factionId: identity, factionKey,
      x, z, radius, mesh, hp: def.hp, maxHp: def.hp, selected: false,
      order: { type: 'idle' }, target: null, attackTimer: .35 + Math.random() * .25,
      moveTarget: null, buildTarget: null,
      healthBar: addHealthBar(this.scene, mesh, color),
      alive: true, morale: 100, stamina: 100, experience: 0, sick: false, diseaseSeverity: 0, diseaseProgress: 0, armor: 0, armorTier: 'clothing', crewRequired: UNITS[type]?.role === 'siege' ? 2 : 0, crewCount: UNITS[type]?.role === 'siege' ? 2 : 0, aiRole: 'guard', aiDifficulty: side === 'enemy' ? (this.opponentByFaction.get(identity)?.difficulty || 'normal') : null, path: [], pathIndex: 0, workPhase: Math.random() * 6, homeBase: side === 'enemy' ? this.startByFaction.get(identity) || this.enemyStart : this.playerStart
    };
    u.healthBar.visible = false;
    mesh.userData.entity = u;
    this.units.push(u);
    return u;
  }

  createWildlife() {
    const rand = seededRandom(this.terrain.seed ^ 0x55aa1333);
    const kinds = ['horse', 'horse', 'deer', 'deer', 'boar', 'wolf', 'hare', 'cow', 'sheep'];
    const count = Math.max(18, Math.min(86, Math.round(this.mapSize / 18)));
    for (let i = 0; i < count; i++) {
      const kind = kinds[Math.floor(rand() * kinds.length)];
      let x = 0, z = 0, valid = false;
      for (let attempt = 0; attempt < 16 && !valid; attempt++) {
        x = (rand() - .5) * this.mapSize * .88; z = (rand() - .5) * this.mapSize * .88;
        valid = this.terrain.isWalkable(x, z) && !this.buildings.some(b => Math.hypot(b.x-x,b.z-z)<36);
      }
      if (!valid) continue;
      const mesh = makeAnimal(kind);
      const scale = kind === 'hare' ? .45 : kind === 'deer' ? 1.08 : kind === 'wolf' || kind === 'boar' ? .86 : 1;
      mesh.scale.setScalar(scale);
      mesh.position.set(x, this.terrain.getHeight(x,z), z); this.scene.add(mesh);
      this.animals.push({ id:this.nextId++, kind, wild:true, home:{x,z}, x,z,mesh, phase:rand()*6, target:null, timer:3+rand()*7 });
    }
  }

  findInitialBuildingSite(originX, originZ, type, index = 0, factionId = this.playerFaction) {
    const size = BUILDINGS[type]?.size || 4;
    const startAngle = (index * 2.399963 + (factionId === this.playerFaction ? .35 : 1.1)) % (Math.PI * 2);
    const candidates = [];
    for (let ring = 22; ring <= 58; ring += 6) {
      for (let sample = 0; sample < 20; sample++) {
        const angle = startAngle + sample * Math.PI * 2 / 20;
        const raw = { x: originX + Math.cos(angle) * ring, z: originZ + Math.sin(angle) * ring };
        const point = this.terrain.nearestWalkable(raw.x, raw.z);
        if (this.terrain.isWater(point.x, point.z)) continue;
        const footprint = this.terrain.getFootprintStats(point.x, point.z, size * .52, 0, 3);
        if (!footprint || footprint.blocked || footprint.heightRange > 1.2) continue;
        const clash = this.buildings.some(building => Math.hypot(building.x-point.x, building.z-point.z) < building.radius + size * .78 + 3.5);
        const resourceClash = this.resources.some(node => node.amount > 0 && Math.hypot(node.x-point.x, node.z-point.z) < node.radius + size * .5 + 1.5);
        if (clash || resourceClash) continue;
        const slope = footprint.heightRange || 0;
        candidates.push({ ...point, score: Math.hypot(point.x-raw.x,point.z-raw.z)*1.8 + slope*5 + Math.hypot(point.x-originX,point.z-originZ)*.025 });
      }
      if (candidates.length) break;
    }
    candidates.sort((a,b)=>a.score-b.score);
    return candidates[0] || null;
  }

  createStartingRoadNetwork() {
    const townBuildings = this.buildings.filter(building => building.type === 'town' && building.complete);
    for (const town of townBuildings) {
      const linked = this.buildings.filter(building => building !== town && building.factionId === town.factionId && building.complete)
        .sort((a,b)=>Math.hypot(a.x-town.x,a.z-town.z)-Math.hypot(b.x-town.x,b.z-town.z));
      for (const building of linked) this.createRoadLink(town, building);
    }
  }

  createRoadLink(from, to) {
    if (!from || !to || from.factionId !== to.factionId || this.decor.length > 1800) return 0;
    const dx=to.x-from.x,dz=to.z-from.z,distance=Math.hypot(dx,dz);
    if (distance < 15 || distance > 92) return 0;
    const angle=Math.atan2(dx,dz),segments=Math.max(2,Math.floor(distance/4.8));
    const roadMat=new THREE.MeshStandardMaterial({color:0x82755e,roughness:1});
    const stoneMat=new THREE.MeshStandardMaterial({color:0xaaa18a,roughness:1});
    const lampWood=new THREE.MeshStandardMaterial({color:0x443528,roughness:.95});
    const lampGlass=new THREE.MeshStandardMaterial({color:0xffc56b,emissive:0xe98c2d,emissiveIntensity:1.15,roughness:.4});
    for(let i=1;i<segments;i++){
      const t=i/segments,x=from.x+dx*t,z=from.z+dz*t;
      if(this.terrain.isWater(x,z))continue;
      const height=this.terrain.getHeight(x,z)+.08;
      const slab=new THREE.Mesh(new THREE.BoxGeometry(2.5,.11,4.65),roadMat);
      slab.position.set(x,height,z);slab.rotation.y=angle;slab.receiveShadow=true;slab.castShadow=false;this.scene.add(slab);this.decor.push(slab);
      for(const side of [-1,1]){
        if(i%2===0){const pebble=new THREE.Mesh(new THREE.DodecahedronGeometry(.18,0),stoneMat);pebble.position.set(x+Math.cos(angle)*side*1.35,height+.09,z-Math.sin(angle)*side*1.35);pebble.scale.set(1,.45,.85);this.scene.add(pebble);this.decor.push(pebble);}
      }
      if(i%4===0 && this.decor.length<1780){
        const lx=x+Math.cos(angle)*2.4,lz=z-Math.sin(angle)*2.4;
        if(this.terrain.isWater(lx,lz))continue;
        const lamp=new THREE.Group();lamp.position.set(lx,this.terrain.getHeight(lx,lz),lz);
        const post=new THREE.Mesh(new THREE.CylinderGeometry(.07,.1,2.6,6),lampWood);post.position.y=1.3;lamp.add(post);
        const cap=new THREE.Mesh(new THREE.BoxGeometry(.62,.15,.62),lampWood);cap.position.y=2.55;lamp.add(cap);
        const glow=new THREE.Mesh(new THREE.SphereGeometry(.18,8,7),lampGlass);glow.position.y=2.22;lamp.add(glow);
        lamp.traverse(object=>{if(object.isMesh){object.castShadow=false;object.receiveShadow=false;}});
        this.scene.add(lamp);this.decor.push(lamp);
      }
    }
    return segments;
  }

  createStartingSettlement() {
    const { x, z } = this.playerStart;
    this.createBuilding('town', x, z, 'player', true);
    for (const [index, type] of this.startBuildings.entries()) {
      const point = this.findInitialBuildingSite(x, z, type, index, 'player');
      if (point) this.createBuilding(type, point.x, point.z, 'player', true);
    }
    const workers = [];
    for (let i = 0; i < this.startWorkers; i++) { const angle = i * 2.399963, radius = 7 + (i % 3) * 2.2; workers.push(this.createUnit('worker', x + Math.cos(angle) * radius, z + Math.sin(angle) * radius)); }
    const army = getStartingArmy(this.startArmyLevel);
    army.forEach((type, index) => { const angle = (index / Math.max(1, army.length)) * Math.PI * 2; this.createUnit(type, x + Math.cos(angle) * 14, z + Math.sin(angle) * 14); });
    const wood = this.findResource('wood', x - 32, z + 16), food = this.findResource('food', x - 23, z - 18), stone = this.findResource('stone', x - 39, z - 4);
    const farms = this.buildings.filter(b => b.faction === 'player' && b.type === 'farm'), livestock = this.buildings.find(b => b.faction === 'player' && b.type === 'livestock');
    workers.forEach((worker, index) => { if (index === 0 && wood) worker.order = { type: 'gather', target: wood }; else if (index === 1 && food) worker.order = { type: 'gather', target: food }; else if (index === 2 && stone) worker.order = { type: 'gather', target: stone }; else if (farms.length && index < 2 + farms.length && farms[index - 2]) worker.order = { type: 'farm', target: farms[index - 2] }; else if (livestock && index === 2 + farms.length) worker.order = { type: 'farm', target: livestock }; });
  }

  createEnemyCamp(start = this.enemyStart) {
    const { x, z, factionId } = start;
    this.createBuilding('town', x, z, 'enemy', true, factionId);
    for (const [index, type] of this.enemyStartBuildings.entries()) {
      const point = this.findInitialBuildingSite(x, z, type, index, factionId);
      if (point) this.createBuilding(type, point.x, point.z, 'enemy', true, factionId);
    }
    const army = getStartingArmy(this.enemyStartArmyLevel);
    army.forEach((type, index) => { const angle = (index / Math.max(1, army.length)) * Math.PI * 2; this.createUnit(type, x + Math.cos(angle) * 14, z + Math.sin(angle) * 14, 'enemy', factionId); });
    const workers = [];
    for (let i = 0; i < this.enemyStartWorkers; i++) { const angle = i * 2.399963, radius = 7 + (i % 3) * 2.2; workers.push(this.createUnit('worker', x + Math.cos(angle) * radius, z + Math.sin(angle) * radius, 'enemy', factionId)); }
    const wood = this.findResource('wood', x + 33, z + 17), food = this.findResource('food', x + 23, z - 18), farm = this.buildings.find(b => b.faction === 'enemy' && b.factionId === factionId && b.type === 'farm'), stone = this.findResource('stone', x - 30, z + 2), gold = this.findResource('gold', x + 30, z - 2);
    if (workers[0] && wood) workers[0].order = { type: 'gather', target: wood };
    if (workers[1] && food) workers[1].order = { type: 'gather', target: food };
    if (workers[2] && farm) workers[2].order = { type: 'farm', target: farm };
    if (workers[3] && stone) workers[3].order = { type: 'gather', target: stone };
    if (workers[4] && gold) workers[4].order = { type: 'gather', target: gold };
  }

  createScaffold(building) {
    const group = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x795637, roughness: .95 });
    const h = Math.max(2.2, Math.min(7, BUILDINGS[building.type].size * .9));
    const w = Math.max(2.0, BUILDINGS[building.type].size * .58);
    const poleGeo = new THREE.BoxGeometry(.14, h, .14);
    const railGeo = new THREE.BoxGeometry(w * 2, .12, .12);
    for (const x of [-w, w]) for (const z of [-w, w]) {
      const pole = new THREE.Mesh(poleGeo, wood); pole.position.set(x, h / 2, z); pole.castShadow = true; group.add(pole);
    }
    for (const y of [.35, .68, .98]) for (const z of [-w, w]) {
      const rail = new THREE.Mesh(railGeo, wood); rail.position.set(0, h * y, z); group.add(rail);
    }
    group.position.set(building.x, this.terrain.getHeight(building.x, building.z), building.z);
    group.userData.isScaffold = true;
    this.scene.add(group);
    return group;
  }

  createAnimalsForBuilding(building) {
    if (building.animalsCreated) return;
    building.animalsCreated = true;
    const kinds = building.type === 'stable' ? ['horse', 'horse', 'horse'] : ['cow', 'cow', 'sheep', 'sheep', 'pig', 'chicken', 'chicken'];
    kinds.forEach((kind, index) => {
      const angle = index * Math.PI * (3 - Math.sqrt(5));
      const radius = 6 + (index % 3) * 1.4;
      const x = building.x + Math.cos(angle) * radius;
      const z = building.z + Math.sin(angle) * radius;
      if (this.terrain.isWater(x, z)) return;
      const mesh = makeAnimal(kind);
      mesh.position.set(x, this.terrain.getHeight(x, z), z);
      mesh.scale.setScalar(kind === 'chicken' ? .75 : 1);
      this.scene.add(mesh);
      this.animals.push({ id: this.nextId++, kind, home: building, x, z, mesh, phase: index * 1.7, target: null, timer: 1 + index * .3 });
    });
  }

  updateAnimals(dt) {
    for (const animal of this.animals) {
      animal.timer -= dt;
      if (animal.timer <= 0 || !animal.target) {
        const angle = animal.phase + (Math.random() - .5) * 2.5;
        const radius = animal.wild ? 12 + Math.random() * 15 : 4 + Math.random() * 5;
        const tx = animal.home.x + Math.cos(angle) * radius;
        const tz = animal.home.z + Math.sin(angle) * radius;
        animal.target = this.terrain.nearestWalkable(tx, tz);
        animal.timer = 3 + Math.random() * 5;
      }
      const dx = animal.target.x - animal.x, dz = animal.target.z - animal.z;
      const d = Math.hypot(dx, dz);
      if (d > .3) {
        const step = Math.min(d, dt * (animal.kind === 'chicken' ? 1.1 : .55));
        animal.x += dx / d * step; animal.z += dz / d * step;
        animal.mesh.rotation.y = Math.atan2(dx, dz);
      }
      animal.mesh.position.set(animal.x, this.terrain.getHeight(animal.x, animal.z), animal.z);
      const parts = animal.mesh.userData.animParts;
      if (parts?.legs) parts.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(this.nextId * .1 + animal.phase + i * 1.8) * (d > .3 ? .18 : .025); });
      animal.phase += dt * (d > .3 ? 2 : .35);
    }
  }

  findResource(kind, x, z) {
    const list = this.resources.filter(n => n.kind === kind && n.amount > 0);
    return list.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] || null;
  }

  placeBuilding(type, x, z, side = 'player', factionId = null) { return this.createBuilding(type, x, z, side, false, factionId); }

  disposeBuilding(building) {
    this.scene.remove(building.mesh);
    this.scene.remove(building.healthBar);
    if (building.scaffold) this.scene.remove(building.scaffold);
    if (building.type === 'livestock') { for (const a of this.animals.filter(x => x.home === building)) { this.scene.remove(a.mesh); } this.animals = this.animals.filter(x => x.home !== building); }
    this.buildings = this.buildings.filter(b => b !== building);
  }

  spawnProjectile(from, to, damage, faction, factionId = null) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(.15, 7, 6), new THREE.MeshBasicMaterial({ color: faction === 'enemy' ? 0xe08b70 : 0xe2d09a }));
    mesh.position.set(from.x, this.terrain.getHeight(from.x, from.z) + 1.7, from.z);
    this.scene.add(mesh);
    this.projectiles.push({ mesh, target: to, damage, faction, factionId, speed: 23 });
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
      const ratio = entity.complete === false ? Math.max(0, entity.progress || 0) : Math.max(0, entity.hp / entity.maxHp);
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
