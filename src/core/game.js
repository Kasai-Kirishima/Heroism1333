import * as THREE from 'three';
import { BUILDINGS, UNITS, FACTIONS } from '../data/catalog.js';
import { createScene, fitRenderer } from './scene.js';
import { World } from './world.js';
import { makeBuilding } from './models.js';
import { InputController } from './input.js';
import { HUD } from '../ui/hud.js';
import { FogOfWar } from './fog.js';
import { Environment } from './environment.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export class Game {
  constructor(viewport, config = {}) {
    this.viewport = viewport;
    this.config = { mapSize: 420, relief: 64, water: 34, seed: 1333, ...config };
    this.playerFaction = this.config.playerFaction || 'england';
    this.enemyFaction = this.config.enemyFaction || 'france';
    const setup = createScene(viewport, this.config);
    this.scene = setup.scene; this.camera = setup.camera; this.renderer = setup.renderer; this.sun = setup.sun;
    this.terrain = setup.terrain; this.ground = setup.ground; this.mapSize = this.terrain.size;
    this.startHour = Number.isFinite(Number(this.config.startHour)) ? THREE.MathUtils.clamp(Number(this.config.startHour), 0, 23) : 6;
    this.environment = new Environment(this.scene, this.sun, setup.hemi, this.terrain, { ...this.config, startHour: this.startHour, season: 'Весна' });
    this.world = new World(this.scene, this.terrain, this.config);
    this.fog = new FogOfWar(this.scene, this.terrain, this.world);
    this.resources = { food: 260, wood: 390, stone: 220, gold: 130 };
    this.selection = []; this.ghost = null; this.ghostType = null; this.ghostRotation = 0; this.ghostValid = false;
    this.cameraTarget = new THREE.Vector3(this.world.playerStart.x, 0, this.world.playerStart.z);
    this.cameraYaw = 0; this.cameraPitch = .72; this.cameraDistance = Math.min(112, Math.max(78, this.mapSize * .31));
    this.paused = false; this.speed = 1; this.elapsed = 0; this.tickTimer = 0; this.uiTimer = 0; this.aiTimer = 0; this.fogTimer = 0;
    this.day = 1; this.year = 1333; this.season = 'Весна'; this.gameOver = false; this.shiftHeld = false;
    this.attackMovePending = false; this.mapEditorEnabled = false; this.mapBrush = 'raise'; this.mapBrushSize = 14; this.mapBrushStrength = 1.0;
    this.lastTime = performance.now();
    this.input = new InputController(this); this.hud = new HUD(this);
    this.applyCamera(); this.bind(); this.bindMapEditor();
    this.hud.renderCommands(); this.hud.updateMinimap();
    this.animate = this.animate.bind(this); requestAnimationFrame(this.animate);
    this.hud.toast('Игра началась.');
  }

  bind() {
    window.addEventListener('resize', () => fitRenderer(this.camera, this.renderer, this.viewport));
    this.renderer.domElement.addEventListener('pointermove', e => {
      if (this.ghost) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.updateGhostPointer({ x: ((e.clientX - rect.left) / rect.width) * 2 - 1, y: -((e.clientY - rect.top) / rect.height) * 2 + 1 });
      }
    });
    document.getElementById('map-editor-button')?.addEventListener('click', () => this.toggleMapEditor());
    document.getElementById('map-editor-close')?.addEventListener('click', () => this.toggleMapEditor(false));
    document.getElementById('map-save-button')?.addEventListener('click', () => this.downloadMap());
    document.querySelectorAll('[data-brush]').forEach(btn => btn.addEventListener('click', () => {
      this.mapBrush = btn.dataset.brush;
      document.querySelectorAll('[data-brush]').forEach(x => x.classList.toggle('active', x === btn));
      this.hud.toast(`Инструмент карты: ${btn.textContent.trim()}`);
    }));
    document.getElementById('map-brush-size')?.addEventListener('input', e => { this.mapBrushSize = Number(e.target.value); document.getElementById('map-brush-size-value').textContent = `${this.mapBrushSize} м`; });
    document.getElementById('map-brush-strength')?.addEventListener('input', e => { this.mapBrushStrength = Number(e.target.value) / 10; document.getElementById('map-brush-strength-value').textContent = this.mapBrushStrength.toFixed(1); });
  }

  bindMapEditor() {
    // The editor uses the same 3D heightfield and pointer picking as the game; edits are stored in the exported map JSON.
  }

  toggleMapEditor(force) {
    this.mapEditorEnabled = typeof force === 'boolean' ? force : !this.mapEditorEnabled;
    document.getElementById('map-editor-panel')?.classList.toggle('hidden', !this.mapEditorEnabled);
    document.getElementById('map-editor-button')?.classList.toggle('active', this.mapEditorEnabled);
    this.hud.setStatus(this.mapEditorEnabled ? 'Редактор карты: выберите кисть и нажмите на местность.' : 'Игра продолжается.');
    this.hud.toast(this.mapEditorEnabled ? 'Режим редактора карты включён.' : 'Редактор карты закрыт.');
  }

  applyMapTool(point) {
    if (!this.mapEditorEnabled || !point) return;
    const x = point.x, z = point.z;
    if (this.mapBrush === 'raise' || this.mapBrush === 'lower') {
      this.terrain.sculpt(x, z, this.mapBrush, this.mapBrushSize, this.mapBrushStrength);
    } else if (this.mapBrush === 'water') {
      if (!this.terrain.addWater(x, z, this.mapBrushSize * .72)) this.hud.toast('Достигнут лимит водоёмов на карте.');
    } else if (this.mapBrush === 'erase-water') {
      if (!this.terrain.removeWater(x, z)) this.hud.toast('Рядом нет водоёма для удаления.');
    }
    // Keep placed objects attached to the updated ground after sculpting.
    for (const e of [...this.world.units, ...this.world.buildings]) e.mesh.position.y = this.terrain.getHeight(e.x, e.z);
    for (const n of this.world.resources) n.mesh.position.y = this.terrain.getHeight(n.x, n.z);
    this.fog?.refreshHeights?.();
    this.updateHealthBars();
  }

  downloadMap() {
    const data = this.terrain.exportData();
    data.factions = { player: this.playerFaction, enemy: this.enemyFaction, opponents: [...this.world.opponentFactions] };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `heroism-map-${data.seed}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    this.hud.toast('Файл карты сохранён. Его можно хранить в репозитории проекта.');
  }

  animate(now) {
    const dt = Math.min((now - this.lastTime) / 1000, .05); this.lastTime = now;
    this.input.handleCamera(dt);
    this.fogTimer += dt;
    if (this.fogTimer >= .55) { this.fogTimer = 0; this.fog.update(); }
    if (!this.paused && !this.gameOver) {
      const scaled = dt * this.speed;
      this.elapsed += scaled;
      this.syncCalendar();
      this.environment.update(scaled, this.elapsed, this.season, this.cameraTarget);
      this.updateUnits(scaled);
      this.updateProjectiles(scaled);
      this.world.updateEffects(scaled);
      this.updateConstruction(scaled);
      this.updateTraining(scaled);
      this.aiTimer += scaled;
      if (this.aiTimer >= 1) { this.aiTimer -= 1; this.strategyTick(); }
      this.tickTimer += scaled;
      if (this.tickTimer >= 1) { this.tickTimer -= 1; this.economicTick(); }
    }
    this.updateHealthBars();
    this.renderer.render(this.scene, this.camera);
    this.uiTimer += dt;
    if (this.uiTimer > .32) {
      this.uiTimer = 0;
      this.hud.updateResources(); this.hud.renderSelection(); this.hud.renderCommands(); this.hud.updateMinimap();
    }
    requestAnimationFrame(this.animate);
  }

  updateUnits(dt) {
    const units = [...this.world.units];
    for (const u of units) {
      if (!u.alive) continue;
      if (u.faction === 'enemy') this.enemyThink(u);
      else this.playerAutoDefend(u);
      const order = u.order || { type: 'idle' };
      let target = null;
      if (order.type === 'attack') {
        if (!this.entityAlive(order.target) || order.target.faction === u.faction) { u.order = { type: 'idle' }; continue; }
        target = order.target;
      } else if (order.type === 'attackMove') {
        if (this.entityAlive(order.target)) target = order.target;
        else {
          const acquired = this.findHostileFor(u, u.type === 'archer' ? 15 : 10, true);
          if (acquired) { order.target = acquired; target = acquired; }
        }
      }

      if (target) {
        this.moveToAttackSlot(u, target, dt);
      } else if (order.type === 'move' || order.type === 'attackMove' || order.type === 'gather' || order.type === 'build') {
        let tx = order.x, tz = order.z;
        if (order.type === 'gather' && order.target) {
          if (order.target.amount <= 0) { u.order = { type: 'idle' }; continue; }
          tx = order.target.x; tz = order.target.z;
        }
        if (order.type === 'build' && order.target) {
          if (order.target.complete) { u.order = { type: 'idle' }; continue; }
          tx = order.target.x + 2.4; tz = order.target.z + 2.4;
        }
        if (Number.isFinite(tx) && Number.isFinite(tz)) this.moveTowards(u, tx, tz, dt, order.type === 'move' || order.type === 'attackMove' ? .7 : 1.4);
      }
      u.mesh.position.set(u.x, this.terrain.getHeight(u.x, u.z), u.z);
      if (order.type === 'attack' && target) this.tryAttack(u, target, dt);
      if (order.type === 'attackMove' && target) this.tryAttack(u, target, dt);
    }
  }

  moveToAttackSlot(u, target, dt) {
    const def = UNITS[u.type];
    const targetRadius = target.radius ?? .8;
    const slotAngle = (u.id * GOLDEN_ANGLE) % (Math.PI * 2);
    const slotDistance = Math.max(targetRadius + (u.radius ?? .72) + .24, def.range > 3 ? def.range * .76 : targetRadius + def.range * .48);
    const tx = target.x + Math.cos(slotAngle) * slotDistance;
    const tz = target.z + Math.sin(slotAngle) * slotDistance;
    const d = Math.hypot(tx - u.x, tz - u.z);
    if (d > .65) this.moveTowards(u, tx, tz, dt, .55);
  }

  canOccupyUnitPosition(unit, x, z) {
    if (!this.terrain.isWalkable(x, z)) return false;
    const unitRadius = unit.radius ?? .72;
    // Buildings are solid obstacles for every unit, including friendly units.
    for (const building of this.world.buildings) {
      const minDistance = (building.radius ?? 2.2) * .9 + unitRadius + .2;
      const dx = x - building.x, dz = z - building.z;
      if (dx * dx + dz * dz < minDistance * minDistance) return false;
    }
    // Units physically occupy space; neither side can pass through another soldier.
    for (const other of this.world.units) {
      if (other === unit || !other.alive) continue;
      const minDistance = unitRadius + (other.radius ?? .72) + .14;
      const dx = x - other.x, dz = z - other.z;
      if (dx * dx + dz * dz < minDistance * minDistance) return false;
    }
    return true;
  }

  moveTowards(u, tx, tz, dt, stopDistance = .5) {
    const dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz);
    if (d <= stopDistance) return;
    const step = Math.min(d - stopDistance, UNITS[u.type].speed * dt);
    const ux = dx / d, uz = dz / d;
    const baseHeight = this.terrain.getHeight(u.x, u.z);
    const candidate = (x, z) => this.canOccupyUnitPosition(u, x, z)
      && Math.abs(this.terrain.getHeight(x, z) - baseHeight) < 1.55;
    let nx = u.x + ux * step, nz = u.z + uz * step;
    if (!candidate(nx, nz)) {
      // Side-step around solid buildings, other units, water and steep terrain.
      const angles = [Math.PI / 6, -Math.PI / 6, Math.PI / 3, -Math.PI / 3, Math.PI / 2, -Math.PI / 2, Math.PI * .75, -Math.PI * .75, Math.PI];
      let best = null, score = Infinity;
      for (const a of angles) {
        const ca = Math.cos(a), sa = Math.sin(a);
        const px = u.x + (ux * ca - uz * sa) * step;
        const pz = u.z + (ux * sa + uz * ca) * step;
        if (!candidate(px, pz)) continue;
        const s = Math.hypot(tx - px, tz - pz) + Math.abs(this.terrain.getHeight(px, pz) - baseHeight) * 1.4;
        if (s < score) { score = s; best = { x: px, z: pz }; }
      }
      if (!best) return;
      nx = best.x; nz = best.z;
    }
    if (candidate(nx, nz)) {
      u.x = nx; u.z = nz;
      u.mesh.rotation.y = Math.atan2(ux, uz);
    }
  }

  entityAlive(e) { return !!e && e.hp > 0 && (this.world.units.includes(e) || this.world.buildings.includes(e)); }

  tryAttack(attacker, target, dt) {
    if (!this.entityAlive(target)) return;
    const def = UNITS[attacker.type];
    const distance = Math.hypot(target.x - attacker.x, target.z - attacker.z);
    const inRange = distance <= def.range + (target.radius ?? .8) + .4;
    if (!inRange) return;
    attacker.attackTimer -= dt;
    if (attacker.attackTimer <= 0) {
      this.attack(attacker, target);
      attacker.attackTimer = def.attackRate;
      attacker.mesh.rotation.y = Math.atan2(target.x - attacker.x, target.z - attacker.z);
    }
  }

  attack(attacker, target) {
    if (!this.entityAlive(target)) return;
    const def = UNITS[attacker.type];
    if (def.range > 3) this.world.spawnProjectile(attacker, target, def.damage, attacker.faction);
    else { this.world.spawnImpact(target.x, target.z, attacker.faction); this.applyDamage(target, def.damage, attacker); }
  }

  applyDamage(target, damage, attacker) {
    target.hp -= damage;
    this.world.updateHealth(target);
    if (target.hp <= 0) {
      const wasUnit = this.world.units.includes(target);
      if (wasUnit) {
        this.world.removeUnit(target);
        this.selection = this.selection.filter(e => e !== target);
      } else if (this.world.buildings.includes(target)) {
        const isTown = target.type === 'town', isPlayer = target.faction === 'player';
        this.world.disposeBuilding(target);
        if (isTown && isPlayer) {
          this.gameOver = true;
          this.hud.toast('Ваш центр поселения пал. Партия окончена.');
          this.hud.setStatus('Поражение');
          this.showEndScreen(false);
        } else if (isTown) {
          const remaining = this.world.buildings.some(b => b.faction === 'enemy' && b.type === 'town');
          if (!remaining) {
            this.gameOver = true;
            this.hud.toast('Все вражеские центры захвачены. Победа!');
            this.hud.setStatus('Победа');
            this.showEndScreen(true);
          } else this.hud.toast(`Центр ${FACTIONS[target.factionId]?.name || 'противника'} пал. Остались другие враги.`);
        } else this.hud.toast('Постройка разрушена.');
        this.selection = this.selection.filter(e => e !== target);
      }
    }
  }

  updateProjectiles(dt) {
    for (const p of [...this.world.projectiles]) {
      if (!this.entityAlive(p.target)) { this.scene.remove(p.mesh); this.world.projectiles = this.world.projectiles.filter(x => x !== p); continue; }
      const targetPos = new THREE.Vector3(p.target.x, this.terrain.getHeight(p.target.x, p.target.z) + 1.15, p.target.z);
      const dir = targetPos.clone().sub(p.mesh.position), dist = dir.length();
      if (dist < .72) {
        this.world.spawnImpact(p.target.x, p.target.z, p.faction);
        this.applyDamage(p.target, p.damage, { faction: p.faction });
        this.scene.remove(p.mesh); this.world.projectiles = this.world.projectiles.filter(x => x !== p);
      } else p.mesh.position.add(dir.normalize().multiplyScalar(p.speed * dt));
    }
  }

  findHostileFor(unit, radius, includeBuildings = false) {
    const candidates = this.world.units.filter(x => x.faction !== unit.faction && x.alive);
    if (includeBuildings) candidates.push(...this.world.buildings.filter(x => x.faction !== unit.faction));
    const inRange = candidates.map(e => ({ e, d: Math.hypot(e.x - unit.x, e.z - unit.z) }))
      .filter(x => x.d <= radius)
      .sort((a, b) => {
        const priority = e => this.world.buildings.includes(e) ? 8 : e.type === 'archer' ? -2.5 : e.type === 'worker' ? 2 : 0;
        return (a.d + priority(a.e)) - (b.d + priority(b.e));
      });
    return inRange[0]?.e || null;
  }

  playerAutoDefend(u) {
    if (u.type === 'worker' || u.order.type !== 'idle') return;
    const threat = this.findHostileFor(u, 8.5, false);
    if (threat) u.order = { type: 'attack', target: threat };
  }

  enemyThink(u) {
    const order = u.order;
    if (order.type === 'attack' && this.entityAlive(order.target)) return;
    if (order.type === 'attackMove') {
      if (!this.entityAlive(order.target)) {
        const target = this.findHostileFor(u, u.type === 'archer' ? 17 : 12, true);
        if (target) order.target = target;
        else order.target = null;
      }
      return;
    }
    const threatRange = u.aiRole === 'raider' ? 16 : (u.type === 'archer' ? 13 : 10);
    const threat = this.findHostileFor(u, threatRange, false);
    if (threat) { u.order = { type: 'attack', target: threat }; return; }
    if (u.aiRole === 'raider' && order.type === 'idle') {
      const town = this.world.buildings.find(b => b.faction === 'player' && b.type === 'town');
      if (town) u.order = { type: 'attackMove', x: town.x, z: town.z, target: null };
    } else if (u.aiRole === 'guard' && order.type === 'idle') {
      const home = u.homeBase || this.world.enemyStart;
      if (Math.hypot(u.x - home.x, u.z - home.z) > 28) u.order = { type: 'move', x: home.x, z: home.z };
    }
  }

  strategyTick() {
    const enemyBarracks = this.world.buildings.filter(b => b.faction === 'enemy' && b.type === 'barracks' && b.complete);
    const enemyWorkers = this.world.units.filter(u => u.faction === 'enemy' && u.type === 'worker').length;
    const enemyCombat = this.world.units.filter(u => u.faction === 'enemy' && u.type !== 'worker').length;
    const queued = this.world.buildings.filter(b => b.faction === 'enemy').reduce((n, b) => n + b.queue.length, 0);
    const ai = this.world.ai;
    ai.stock.food += .65; ai.stock.wood += .42; ai.stock.stone += .16; ai.stock.gold += .08;
    if (enemyBarracks.length && enemyCombat + queued < 15 * this.world.opponentFactions.length) {
      const rotation = ai.waveNumber % 3;
      const type = rotation === 0 ? 'swordsman' : rotation === 1 ? 'archer' : 'spearman';
      const cost = UNITS[type].cost;
      if (Object.entries(cost).every(([k, v]) => ai.stock[k] >= v)) {
        for (const [k, v] of Object.entries(cost)) ai.stock[k] -= v;
        const barracks = enemyBarracks[ai.waveNumber % enemyBarracks.length];
        barracks.queue.push({ type, left: type === 'archer' ? 11 : 9 });
        ai.waveNumber++;
      }
    }
    if (enemyWorkers < 2) {
      const towns = this.world.buildings.filter(b => b.faction === 'enemy' && b.type === 'town');
      const town = towns[ai.waveNumber % Math.max(1, towns.length)];
      if (town && ai.stock.food >= 35) { ai.stock.food -= 35; this.world.createUnit('worker', town.x + 7, town.z + 7, 'enemy', town.factionId); }
    }
    ai.waveTimer -= 1;
    if (ai.waveTimer <= 0 && enemyCombat >= 6) {
      const town = this.world.buildings.find(b => b.faction === 'player' && b.type === 'town');
      if (town) {
        const force = this.world.units.filter(u => u.faction === 'enemy' && u.type !== 'worker' && u.aiRole !== 'raider');
        for (const u of force) {
          u.aiRole = 'raider';
          u.order = { type: 'attackMove', x: town.x, z: town.z, target: null };
        }
        ai.waveTimer = Math.max(78, 115 - ai.waveNumber * 1.2);
        ai.lastOrder = this.elapsed;
        this.hud.toast('Разведчики докладывают: вражеская армия выступила из лагеря!');
      }
    }
  }

  updateConstruction(dt) {
    for (const b of this.world.buildings) {
      if (b.complete) continue;
      const builders = this.world.units.filter(u => u.faction === b.faction && u.type === 'worker' && u.order.type === 'build' && u.order.target === b && Math.hypot(u.x - (b.x + 2.4), u.z - (b.z + 2.4)) < 4.0);
      if (builders.length) {
        b.progress = Math.min(1, b.progress + dt * builders.length / Math.max(5, b.buildTime));
        if (b.progress >= 1) {
          b.complete = true; builders.forEach(u => { if (u.order.target === b) u.order = { type: 'idle' }; });
          this.hud.toast(`${BUILDINGS[b.type].name}: строительство завершено.`);
        }
      }
      b.mesh.position.y = this.terrain.getHeight(b.x, b.z);
    }
  }

  updateTraining(dt) {
    for (const b of this.world.buildings) {
      if (!b.complete || b.type !== 'barracks' || !b.queue.length) continue;
      const q = b.queue[0]; q.left -= dt;
      if (q.left <= 0) {
        const angle = Math.random() * Math.PI * 2;
        const u = this.world.createUnit(q.type, b.x + Math.cos(angle) * 7, b.z + Math.sin(angle) * 7, b.faction, b.factionId);
        if (b.faction === 'enemy') u.aiRole = 'guard';
        b.queue.shift();
        if (b.faction === 'player') this.hud.toast(`${UNITS[q.type].name} готов к службе.`);
      }
    }
  }

  economicTick() {
    for (const u of this.world.units) {
      if (u.order.type !== 'gather' || !u.order.target || u.type !== 'worker') continue;
      const n = u.order.target;
      if (n.amount <= 0) { u.order = { type: 'idle' }; continue; }
      if (Math.hypot(n.x - u.x, n.z - u.z) < 2.6) {
        const amount = Math.min(n.kind === 'stone' ? 3 : 4, n.amount); n.amount -= amount;
        const res = n.kind === 'food' ? 'food' : n.kind;
        if (u.faction === 'player') this.resources[res] += amount;
        else this.world.ai.stock[res] += amount;
        if (n.amount <= 0) { n.mesh.visible = false; u.order = { type: 'idle' }; }
      }
    }
    for (const b of this.world.buildings) {
      if (!b.complete || b.type !== 'farm') continue;
      if (b.faction === 'player') this.resources.food += 1.8;
      else this.world.ai.stock.food += 1.2;
    }
    this.resources.food = Math.max(0, this.resources.food - this.population() * .035);
    if (this.resources.food === 0 && this.elapsed % 25 < 1) this.hud.toast('Запасы пищи на исходе — соберите ягоды или постройте ферму.');
  }

  syncCalendar() {
    const totalDays = Math.floor(this.startHour / 24 + this.elapsed / 90);
    this.day = (totalDays % 360) + 1;
    this.year = 1333 + Math.floor(totalDays / 360);
    const seasons = ['Весна', 'Лето', 'Осень', 'Зима'];
    this.season = seasons[Math.min(3, Math.floor((this.day - 1) / 90))];
  }
  advanceCalendar() { this.syncCalendar(); }
  clockHour() { return (this.startHour + (this.elapsed % 90) / 90 * 24) % 24; }
  clockLabel() {
    const mins = Math.floor(this.clockHour() * 60);
    return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  }
  population() { return this.world.units.filter(u => u.faction === 'player').length; }
  populationInQueue() { return this.world.buildings.filter(b => b.faction === 'player').reduce((n, b) => n + b.queue.length, 0); }
  populationCap() { return 15 + this.world.buildings.filter(b => b.faction === 'player' && b.complete && b.type === 'house').length * 6; }
  canAfford(cost) { return Object.entries(cost || {}).every(([k, v]) => this.resources[k] >= v); }
  spend(cost) { if (!this.canAfford(cost)) return false; for (const [k, v] of Object.entries(cost || {})) this.resources[k] -= v; return true; }

  select(list) {
    this.selection.forEach(e => { e.selected = false; if (e.mesh?.userData.selectionRing) e.mesh.userData.selectionRing.visible = false; this.world.updateHealth(e); });
    this.selection = list.filter(Boolean);
    this.selection.forEach(e => { e.selected = true; if (e.mesh?.userData.selectionRing) e.mesh.userData.selectionRing.visible = true; this.world.updateHealth(e); });
    this.hud.renderSelection(); this.hud.renderCommands();
  }

  beginBuild(type) {
    const def = BUILDINGS[type]; if (!def) return;
    if (!this.canAfford(def.cost)) { this.hud.toast('Недостаточно ресурсов.'); return; }
    this.ghostType = type; this.ghostRotation = 0; this.ghost = this.createGhost(type); this.scene.add(this.ghost);
    this.updateGhostPointer(this.input.pointer);
    this.hud.setStatus(`Размещение: ${def.name} · R — повернуть · ЛКМ — построить · Esc — отмена`);
    this.hud.toast('Выберите свободное место. Можно строить в радиусе поселения.');
  }

  createGhost(type) {
    const mesh = makeBuilding(type, BUILDINGS[type].color);
    mesh.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = .56; o.userData.ghostBaseColor = o.material.color.clone(); } });
    return mesh;
  }

  updateGhostPointer(pointer) {
    if (!this.ghost) return;
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(pointer.x, pointer.y), this.camera);
    const hit = ray.intersectObject(this.ground, false)[0]; if (!hit) return;
    const x = Math.round(hit.point.x / 1.5) * 1.5, z = Math.round(hit.point.z / 1.5) * 1.5;
    this.ghost.position.set(x, this.terrain.getHeight(x, z) + .12, z);
    this.ghost.rotation.y = this.ghostRotation;
    this.ghostValid = this.validBuildPosition(this.ghostType, x, z);
    this.ghost.traverse(o => { if (o.isMesh) o.material.color.copy(o.userData.ghostBaseColor).lerp(new THREE.Color(this.ghostValid ? 0x75c58a : 0xd96e60), .38); });
  }

  validBuildPosition(type, x, z) {
    const size = BUILDINGS[type].size;
    this.buildInvalidReason = '';
    if (Math.abs(x) > this.mapSize / 2 - 12 || Math.abs(z) > this.mapSize / 2 - 12 || this.terrain.isWater(x, z)) {
      this.buildInvalidReason = 'Здесь нельзя строить: вода или край карты.';
      return false;
    }
    const town = this.world.buildings.find(b => b.faction === 'player' && b.type === 'town');
    const inTownRadius = town && Math.hypot(town.x - x, town.z - z) < Math.min(78, this.mapSize * .29);
    const nearBuilding = this.world.buildings.some(b => b.faction === 'player' && Math.hypot(b.x - x, b.z - z) < 43);
    if (!inTownRadius && !nearBuilding) {
      this.buildInvalidReason = 'Слишком далеко от поселения.';
      return false;
    }
    const blockedByBuilding = this.world.buildings.some(b => Math.hypot(b.x - x, b.z - z) < (size + BUILDINGS[b.type].size) * .62 + 2.0);
    const blockedByUnit = this.world.units.some(u => Math.hypot(u.x - x, u.z - z) < size * .62 + (u.radius ?? .72) + .35);
    const blockedByResource = this.world.resources.some(n => n.mesh.visible && n.amount > 0 && Math.hypot(n.x - x, n.z - z) < size * .62 + n.radius);
    if (blockedByBuilding || blockedByUnit || blockedByResource) {
      this.buildInvalidReason = 'Место занято: освободите площадку.';
      return false;
    }

    const footprint = this.terrain.getFootprintStats(x, z, size * .52, this.ghostRotation, 4);
    // A maximum height difference of 0.85 m across the whole footprint keeps
    // foundations level. Check all corners and inner samples in the rotated plot.
    if (footprint.blocked || footprint.heightRange > 0.85) {
      this.buildInvalidReason = 'Нельзя строить: нужна ровная площадка.';
      return false;
    }
    return true;
  }

  placeGhost() {
    if (!this.ghost) return;
    if (!this.ghostValid) { this.hud.toast(this.buildInvalidReason || 'Нельзя строить на этом месте.'); return; }
    const type = this.ghostType, p = this.ghost.position.clone(), x = p.x, z = p.z;
    if (!this.spend(BUILDINGS[type].cost)) { this.hud.toast('Недостаточно ресурсов.'); return; }
    const b = this.world.placeBuilding(type, x, z, 'player'); b.mesh.rotation.y = this.ghostRotation; this.select([b]);
    const builder = this.world.units.find(u => u.faction === 'player' && u.type === 'worker' && u.order.type === 'idle') || this.world.units.find(u => u.faction === 'player' && u.type === 'worker');
    if (builder) builder.order = { type: 'build', target: b };
    else this.hud.toast('Постройка заложена. Нужны рабочие для строительства.');
    this.cancelBuild();
  }

  cancelBuild() { if (this.ghost) { this.scene.remove(this.ghost); this.ghost = null; this.ghostType = null; this.hud.setStatus('Поселение готово к развитию'); } }
  rotateGhost() { if (!this.ghost) return; this.ghostRotation += Math.PI / 2; this.ghost.rotation.y = this.ghostRotation; }
  issueOrder(unit, order) { unit.order = order; unit.target = order.target || null; }
  assignGather(unit, node) { unit.order = { type: 'gather', target: node }; this.hud.setStatus(`Рабочий направлен: ${node.kind === 'wood' ? 'заготовка дерева' : node.kind === 'stone' ? 'добыча камня' : node.kind === 'gold' ? 'добыча золота' : 'сбор пищи'}`); }
  openBuildMenu() { this.select([]); this.hud.setStatus('Выберите постройку в нижней панели, затем укажите место на карте.'); }
  commandMove() { this.pendingOrder = 'move'; this.hud.toast('Щёлкните правой кнопкой по точке назначения.'); }
  commandAttackMove() { this.pendingOrder = 'attackMove'; this.hud.toast('Атака-марш: укажите точку. Отряд будет атаковать встреченных врагов.'); }
  commandHold() { this.selection.filter(e => this.world.units.includes(e)).forEach(u => u.order = { type: 'idle' }); this.hud.setStatus('Отряд удерживает позицию и защищается от ближайших угроз.'); }
  commandGatherClosest() {
    const workers = this.selection.filter(e => this.world.units.includes(e) && e.type === 'worker'); if (!workers.length) return;
    workers.forEach(u => { const n = this.world.resources.filter(n => n.amount > 0 && n.mesh.visible).sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z))[0]; if (n) this.assignGather(u, n); });
  }

  trainUnit(type) {
    if (type === 'worker') {
      if (this.resources.food < 35 || this.population() + this.populationInQueue() >= this.populationCap()) { this.hud.toast('Недостаточно пищи или мест для жителей.'); return; }
      this.spend({ food: 35 }); const town = this.world.buildings.find(b => b.faction === 'player' && b.type === 'town');
      this.world.createUnit('worker', town.x - 6 + Math.random() * 4, town.z + 5, 'player'); return;
    }
    const b = this.selection.find(e => this.world.buildings.includes(e) && e.type === 'barracks' && e.faction === 'player'); if (!b) return;
    const def = UNITS[type]; if (!def || !this.canAfford(def.cost)) { this.hud.toast('Недостаточно ресурсов для набора.'); return; }
    if (this.population() + this.populationInQueue() >= this.populationCap()) { this.hud.toast('Нет свободного места. Постройте дом.'); return; }
    if (!this.spend(def.cost)) return;
    b.queue.push({ type, left: type === 'archer' ? 10 : 8 }); this.hud.toast(`${def.name}: приказ о наборе принят.`);
  }

  selectTown() {
    const b = this.world.buildings.find(b => b.faction === 'player' && b.type === 'town');
    if (b) { this.select([b]); this.cameraTarget.set(b.x, this.terrain.getHeight(b.x, b.z), b.z); this.applyCamera(); }
  }
  togglePause() { this.paused = !this.paused; this.hud.toast(this.paused ? 'Время остановлено.' : 'Время снова идёт.'); this.hud.updateResources(); }
  cycleSpeed() { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 3 : 1; this.hud.updateResources(); }
  zoomCamera(delta) { this.cameraDistance = THREE.MathUtils.clamp(this.cameraDistance + delta * .05, 28, Math.max(170, this.mapSize * .65)); this.applyCamera(); }
  rotateCamera(deltaYaw, deltaPitch = 0) { this.cameraYaw += deltaYaw; this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + deltaPitch, .38, 1.28); this.applyCamera(); }

  panCamera(right, forward, dt) {
    const speed = 34 * dt * (this.cameraDistance / 80);
    const yaw = this.cameraYaw;
    this.cameraTarget.x += (-Math.sin(yaw) * forward + Math.cos(yaw) * right) * speed;
    this.cameraTarget.z += (-Math.cos(yaw) * forward - Math.sin(yaw) * right) * speed;
    this.applyCamera();
  }

  applyCamera() {
    const edge = this.mapSize / 2 - 22;
    this.cameraTarget.x = THREE.MathUtils.clamp(this.cameraTarget.x, -edge, edge);
    this.cameraTarget.z = THREE.MathUtils.clamp(this.cameraTarget.z, -edge, edge);
    this.cameraTarget.y = this.terrain.getHeight(this.cameraTarget.x, this.cameraTarget.z);
    const d = this.cameraDistance, horizontal = Math.cos(this.cameraPitch) * d;
    const x = Math.sin(this.cameraYaw) * horizontal, z = Math.cos(this.cameraYaw) * horizontal;
    this.camera.position.set(this.cameraTarget.x + x, this.cameraTarget.y + Math.sin(this.cameraPitch) * d, this.cameraTarget.z + z);
    this.camera.lookAt(this.cameraTarget.x, this.cameraTarget.y, this.cameraTarget.z);
  }

  showEndScreen(victory) {
    const overlay = document.createElement('div'); overlay.className = 'end-screen';
    overlay.innerHTML = `<div class="end-card"><div class="end-symbol">${victory ? '✦' : '⚑'}</div><h2>${victory ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ'}</h2><button type="button">Новая партия</button></div>`;
    this.viewport.appendChild(overlay); overlay.querySelector('button').addEventListener('click', () => window.location.reload());
  }

  updateHealthBars() {
    for (const e of [...this.world.units, ...this.world.buildings]) {
      if (!e.healthBar) continue;
      const baseY = this.terrain.getHeight(e.x, e.z);
      e.mesh.position.y = baseY;
      e.healthBar.position.set(e.x, baseY + (this.world.units.includes(e) ? 3.2 : e.type === 'town' ? 8.8 : 5.0), e.z);
      e.healthBar.lookAt(this.camera.position);
      this.world.updateHealth(e);
      if (e.faction === 'enemy' && this.fog && !this.fog.isVisible(e.x, e.z)) e.healthBar.visible = false;
    }
  }
}
