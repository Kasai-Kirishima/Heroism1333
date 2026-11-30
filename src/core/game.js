import * as THREE from 'three';
import { BUILDINGS, UNITS, FACTIONS } from '../data/catalog.js';
import { createScene, fitRenderer } from './scene.js';
import { World } from './world.js';
import { makeBuilding } from './models.js';
import { InputController } from './input.js';
import { HUD } from '../ui/hud.js';
import { FogOfWar } from './fog.js';
import { Environment } from './environment.js';
import { areFactionsHostile, canAffordStock, getAIDifficulty, spendStock, findNearestHostileTown } from './ai-balance.js';
import { AchievementTracker } from './achievements.js';
import { nextTimeSpeed, normalizeTimeSpeed, getSimulationSteps } from './time-control.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export class Game {
  constructor(viewport, config = {}) {
    this.viewport = viewport;
    this.config = { mapSize: 1024, relief: 64, water: 34, seed: 1333, ...config };
    this.playerFaction = this.config.observerMode ? null : (this.config.playerFaction || 'england');
    this.enemyFaction = this.config.enemyFaction || 'france';
    const setup = createScene(viewport, this.config);
    this.scene = setup.scene; this.camera = setup.camera; this.renderer = setup.renderer; this.sun = setup.sun;
    this.terrain = setup.terrain; this.ground = setup.ground; this.mapSize = this.terrain.size;
    this.startHour = Number.isFinite(Number(this.config.startHour)) ? THREE.MathUtils.clamp(Number(this.config.startHour), 0, 23) : 6;
    this.environment = new Environment(this.scene, this.sun, setup.hemi, this.terrain, { ...this.config, startHour: this.startHour, season: 'Весна' });
    this.world = new World(this.scene, this.terrain, this.config);
    this.fog = new FogOfWar(this.scene, this.terrain, this.world);
    if (this.config.observerMode || this.config.noFog) this.fog.disable();
    this.resources = { food: 260, wood: 390, stone: 220, gold: 130 };
    this.selection = []; this.ghost = null; this.ghostType = null; this.ghostRotation = 0; this.ghostValid = false;
    this.cameraTarget = new THREE.Vector3(this.config.observerMode ? 0 : this.world.playerStart.x, 0, this.config.observerMode ? 0 : this.world.playerStart.z);
    this.cameraYaw = 0; this.cameraPitch = this.config.observerMode ? 1.02 : .86; this.cameraDistance = this.config.observerMode ? Math.max(330, this.mapSize * 1.22) : Math.min(112, Math.max(78, this.mapSize * .31));
    this.paused = false; this.speed = 1; this.elapsed = 0; this.tickTimer = 0; this.uiTimer = 0; this.aiTimer = 0; this.fogTimer = 0;
    this.day = 1; this.year = 1333; this.season = 'Весна'; this.gameOver = false; this.shiftHeld = false;
    this.attackMovePending = false;
    this.controlGroups = new Map(); this.formation = 'line'; this.stance = 'defensive';
    this.fpsFrames = 0; this.fpsTimer = 0; this.healthTimer = 0; this.animTimer = 0; this.cullTimer = 0; this.torchTimer = 0; this.aiThinkTimer = 0; this.shadowRefreshTimer = 0; this.achievementTimer = 0; this.fogAchievementTimer = 0; this.torchesVisible = false; this.unitSpatialGrid = new Map(); this.unitSpatialCell = 6;
    this.lastTime = performance.now();
    this.input = new InputController(this); this.hud = new HUD(this);
    this.achievements = new AchievementTracker({ onUnlock: achievement => this.hud.showAchievement(achievement) });
    this.hud.updateAchievementBadge(this.achievements);
    if (!this.config.observerMode) this.achievements.record('matchStarted', {}, this.achievementContext());
    this.applyCamera(); this.bind();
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
  }

  animate(now) {
    // Rendering is intentionally uncapped: this callback runs once per browser
    // animation frame. The 50 ms clamp below protects simulation from tab stalls;
    // it is not an FPS limiter.
    const frameDelta = Math.max(0, (now - this.lastTime) / 1000);
    const dt = Math.min(frameDelta, .05);
    this.lastTime = now;
    this.input.handleCamera(dt);
    this.fogTimer += dt;
    if (this.fogTimer >= .55) { this.fogTimer = 0; this.fog.update(); }
    if (!this.paused && !this.gameOver) {
      for (const scaledStep of getSimulationSteps(frameDelta, this.speed, { maxStep: this.config.observerMode ? .2 : 1 / 30 })) this.stepSimulation(scaledStep);
    }
    this.healthTimer += dt;
    if (this.healthTimer >= .2) { this.healthTimer = 0; this.updateHealthBars(); }
    this.cullTimer += dt; if (this.cullTimer >= .8) { this.cullTimer = 0; this.updateWorldCulling(); }
    if (this.renderer.shadowMap.enabled) {
      this.shadowRefreshTimer += dt;
      if (this.shadowRefreshTimer >= 1.6) { this.renderer.shadowMap.needsUpdate = true; this.shadowRefreshTimer = 0; }
    }
    this.renderer.render(this.scene, this.camera);
    this.fpsFrames++; this.fpsTimer += frameDelta;
    if (this.fpsTimer >= .5) {
      this.hud.updateFps(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0; this.fpsTimer = 0;
    }
    this.uiTimer += dt;
    if (this.uiTimer > .32) {
      this.uiTimer = 0;
      this.hud.updateResources(); this.hud.renderSelection(); this.hud.updateMinimap();
    }
    requestAnimationFrame(this.animate);
  }

  stepSimulation(scaled) {
    this.elapsed += scaled;
    if (!this.config.observerMode) this.achievements.tick(scaled, this.achievementContext());
    this.achievementTimer += scaled;
    if (this.achievementTimer >= 1) {
      this.achievementTimer -= 1;
      if (!this.config.observerMode) this.achievements.updateArmyPeak(this.world.units.filter(u => u.faction === 'player' && u.alive && u.type !== 'worker').length, this.achievementContext());
    }
    this.fogAchievementTimer += scaled;
    if (this.fogAchievementTimer >= 10) {
      this.fogAchievementTimer -= 10;
      if (!this.config.observerMode) this.achievements.updateExploration(this.fog.exploredPercent(), this.achievementContext());
    }
    this.syncCalendar();
    this.environment.update(scaled, this.elapsed, this.season, this.cameraTarget);
    this.torchTimer += scaled;
    if (this.torchTimer >= .8) { this.updateTorchLighting(this.torchTimer); this.torchTimer %= .8; }
    this.updateUnits(scaled);
    this.world.updateAnimals(scaled);
    this.updateProjectiles(scaled);
    this.world.updateEffects(scaled);
    this.updateConstruction(scaled);
    this.updateTraining(scaled);
    this.aiTimer += scaled;
    while (this.aiTimer >= 1) { this.aiTimer -= 1; this.strategyTick(); }
    this.tickTimer += scaled;
    while (this.tickTimer >= 1) { this.tickTimer -= 1; this.economicTick(); }
  }

  updateUnits(dt) {
    const units = this.world.units;
    this.rebuildUnitSpatialIndex();
    this.aiThinkTimer += dt;
    const shouldThink = this.aiThinkTimer >= .24;
    if (shouldThink) this.aiThinkTimer = 0;
    for (const u of units) {
      if (!u.alive) continue;
      if (shouldThink) { if (u.faction === 'enemy') this.enemyThink(u); else this.playerAutoDefend(u); }
      const order = u.order || { type: 'idle' };
      let target = null, moving = false, working = false;
      if (order.type === 'attack') {
        if (!this.entityAlive(order.target) || !this.isHostile(u, order.target)) { u.order = order.resumeOrder || { type: 'idle' }; continue; }
        target = order.target;
      } else if (order.type === 'attackMove') {
        if (this.entityAlive(order.target)) target = order.target;
        else {
          const acquired = this.findHostileFor(u, u.type === 'archer' || u.type === 'horseArcher' ? 17 : 12, true);
          if (acquired) { order.target = acquired; target = acquired; }
        }
      }
      if (target) {
        const beforeX=u.x,beforeZ=u.z; this.moveToAttackSlot(u, target, dt);
        moving=Math.hypot(u.x-beforeX,u.z-beforeZ)>.001;
      } else if (['move','attackMove','gather','build','farm','patrol'].includes(order.type)) {
        let tx=order.x,tz=order.z,stop=(order.type==='move'||order.type==='attackMove'||order.type==='patrol')?1.0:1.5;
        if(order.type==='patrol'){
          const forwardDistance=Math.hypot(u.x-order.x,u.z-order.z);
          const returnDistance=Math.hypot(u.x-order.originX,u.z-order.originZ);
          if(!order.returning&&forwardDistance<2.2)order.returning=true;
          else if(order.returning&&returnDistance<2.2)order.returning=false;
          tx=order.returning?order.originX:order.x;tz=order.returning?order.originZ:order.z;
        }
        if (order.type==='gather' && order.target) {
          if (order.target.amount<=0) {
            const replacement=this.world.findResource(order.target.kind,u.x,u.z);
            if(replacement) order.target=replacement; else {u.order={type:'idle'};continue;}
          }
          const node=order.target; const dx=u.x-node.x,dz=u.z-node.z,dist=Math.hypot(dx,dz)||1;
          tx=node.x+dx/dist*(node.radius+.2);tz=node.z+dz/dist*(node.radius+.2);stop=.4;
        } else if(order.type==='build'&&order.target) {
          if(order.target.complete){u.order={type:'idle'};continue;}
          const b=order.target; const a=(u.id%4)*Math.PI/2;
          tx=b.x+Math.cos(a)*(b.radius+u.radius+1.0);tz=b.z+Math.sin(a)*(b.radius+u.radius+1.0);stop=.45;
        } else if(order.type==='farm'&&order.target) {
          const b=order.target;
          if(!b.complete){tx=b.x+b.radius+u.radius+1;tz=b.z;}
          else {const a=(u.id%4)*Math.PI/2;tx=b.x+Math.cos(a)*(b.radius+1.6);tz=b.z+Math.sin(a)*(b.radius+1.6);}
          stop=.6;
        }
        if(Number.isFinite(tx)&&Number.isFinite(tz)){
          const bx=u.x,bz=u.z;this.moveTowards(u,tx,tz,dt,stop);
          moving=Math.hypot(u.x-bx,u.z-bz)>.001;
          const distanceToWork=order.target?Math.hypot(u.x-order.target.x,u.z-order.target.z):Infinity;
          if(order.type==='gather')working=distanceToWork<=2.85;
          else if(order.type==='build'&&order.target)working=distanceToWork<=order.target.radius+u.radius+3.2;
          else if(order.type==='farm'&&order.target)working=distanceToWork<=order.target.radius+u.radius+2.6;
        }
      }
      u.mesh.position.set(u.x,this.terrain.getHeight(u.x,u.z),u.z);
      this.relocateUnitInSpatialIndex(u);
      if(order.type==='attack'&&target)this.tryAttack(u,target,dt);
      if(order.type==='attackMove'&&target)this.tryAttack(u,target,dt);
      this.animateUnit(u,dt,moving,working,target!==null);
    }
  }

  animateUnit(unit,dt,moving=false,working=false,inCombat=false){
    const parts=unit.mesh.userData.animParts;if(!parts)return;
    unit.workPhase=(unit.workPhase||0)+dt*(moving?8:working?5:1.4);
    const swing=moving?.62:working?.34:inCombat?.16:.025;
    if(parts.legs)parts.legs.forEach((leg,i)=>{leg.rotation.x=Math.sin(unit.workPhase+(i%2)*Math.PI)*swing;});
    if(parts.arms)parts.arms.forEach((arm,i)=>{arm.rotation.x=Math.sin(unit.workPhase+Math.PI+(i%2)*Math.PI)*(working?.72:moving?.35:.045);});
    if(parts.body)parts.body.position.y=(parts.body.userData.baseY||parts.body.position.y)+Math.sin(unit.workPhase*2)*(moving?.045:working?.018:0);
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

  rebuildUnitSpatialIndex() {
    const grid = new Map();
    const cell = this.unitSpatialCell;
    for (const unit of this.world.units) {
      if (!unit.alive) continue;
      const gx = Math.floor(unit.x / cell), gz = Math.floor(unit.z / cell);
      const key = `${gx},${gz}`;
      let bucket = grid.get(key);
      if (!bucket) grid.set(key, bucket = []);
      bucket.push(unit);
      unit._spatialKey = key;
    }
    this.unitSpatialGrid = grid;
  }

  relocateUnitInSpatialIndex(unit) {
    const cell = this.unitSpatialCell;
    const key = `${Math.floor(unit.x / cell)},${Math.floor(unit.z / cell)}`;
    if (key === unit._spatialKey) return;
    const old = this.unitSpatialGrid.get(unit._spatialKey);
    if (old) {
      const index = old.indexOf(unit);
      if (index >= 0) old.splice(index, 1);
      if (!old.length) this.unitSpatialGrid.delete(unit._spatialKey);
    }
    let next = this.unitSpatialGrid.get(key);
    if (!next) this.unitSpatialGrid.set(key, next = []);
    next.push(unit);
    unit._spatialKey = key;
  }

  nearbyUnits(x, z, radius) {
    const cell = this.unitSpatialCell;
    const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    const span = Math.ceil(radius / cell) + 1;
    const result = [];
    for (let dz = -span; dz <= span; dz++) for (let dx = -span; dx <= span; dx++) {
      const bucket = this.unitSpatialGrid.get(`${gx + dx},${gz + dz}`);
      if (bucket) result.push(...bucket);
    }
    return result;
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
    // Spatial hash keeps unit collision checks local instead of scanning the entire army.
    for (const other of this.nearbyUnits(x, z, unitRadius + 1.3)) {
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

  getFormationOffset(index,count){
    const gap=2.05;
    if(this.formation==='column')return {x:0,z:index*gap};
    if(this.formation==='wedge'){const row=Math.floor(Math.sqrt(index*2)),slot=index-row*(row+1)/2;return {x:(slot-row/2)*gap,z:row*gap*.9};}
    if(this.formation==='square'){const cols=Math.ceil(Math.sqrt(count));return {x:(index%cols-(cols-1)/2)*gap,z:Math.floor(index/cols)*gap};}
    const cols=Math.min(8,Math.max(3,Math.ceil(Math.sqrt(count)*1.35)));return {x:(index%cols-(cols-1)/2)*gap,z:Math.floor(index/cols)*gap};
  }

  saveControlGroup(number,additive=false){
    const selected=this.selection.filter(e=>this.world.units.includes(e)&&e.faction==='player');
    if(!selected.length)return;
    const prior=additive?(this.controlGroups.get(number)||[]):[];
    this.controlGroups.set(number,[...new Set([...prior,...selected.map(u=>u.id)])]);
    this.hud.toast(`Группа ${number}: ${this.controlGroups.get(number).length} юнитов.`);
  }
  selectControlGroup(number){
    const ids=this.controlGroups.get(number)||[];
    const members=ids.map(id=>this.world.units.find(u=>u.id===id&&u.alive)).filter(Boolean);
    if(members.length)this.select(members);else this.hud.toast(`Группа ${number} пуста.`);
  }
  cycleFormation(){const modes=['line','column','wedge','square'];this.formation=modes[(modes.indexOf(this.formation)+1)%modes.length];this.hud.toast(`Построение: ${{line:'линия',column:'колонна',wedge:'клин',square:'каре'}[this.formation]}.`);this.hud.renderCommands();}
  cycleStance(){const modes=['defensive','aggressive','passive'];this.stance=modes[(modes.indexOf(this.stance)+1)%modes.length];this.hud.toast(`Тактика: ${{defensive:'оборона',aggressive:'агрессивная',passive:'пассивная'}[this.stance]}.`);this.hud.renderCommands();}

  promoteSelectedOfficer(){
    const academy=this.selection.find(e=>this.world.buildings.includes(e)&&e.type==='officerAcademy'&&e.complete&&e.faction==='player');
    const soldier=this.selection.find(e=>this.world.units.includes(e)&&e.faction==='player'&&e.type!=='worker'&&!e.isOfficer);
    if(!academy||!soldier){this.hud.toast('Выберите офицерскую академию и существующего бойца через Shift + ЛКМ.');return;}
    if(this.resources.gold<50){this.hud.toast('Для подготовки офицера нужно 50 золота.');return;}
    this.resources.gold-=50;soldier.isOfficer=true;soldier.leadership=1;
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,2.0,6),new THREE.MeshStandardMaterial({color:0x5b442b}));pole.position.set(-.48,2.25,-.16);pole.castShadow=true;
    const flag=new THREE.Mesh(new THREE.PlaneGeometry(.72,.46),new THREE.MeshStandardMaterial({color:this.world.playerColor,side:THREE.DoubleSide,roughness:.8}));flag.position.set(-.12,2.78,-.16);flag.castShadow=true;
    soldier.mesh.add(pole,flag);soldier.mesh.userData.officerFlag=flag;
    this.hud.toast(`${UNITS[soldier.type].name} повышен до офицера. Ближайшие бойцы получают бонус командования.`);
    this.hud.renderSelection();this.hud.renderCommands();this.hud.updateResources();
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
    const multiplier=attacker.faction==='enemy'?(this.world.getAIState(attacker.factionId).profile?.damage||1):1;
    const underCommand=this.world.units.some(unit=>unit.factionId===attacker.factionId&&unit.isOfficer&&Math.hypot(unit.x-attacker.x,unit.z-attacker.z)<13);
    const damage=def.damage*multiplier*(underCommand?1.08:1);
    if (def.range > 3) this.world.spawnProjectile(attacker, target, damage, attacker.faction);
    else { this.world.spawnImpact(target.x, target.z, attacker.faction); this.applyDamage(target, damage, attacker); }
  }

  applyDamage(target, damage, attacker) {
    target.hp -= damage;
    this.world.updateHealth(target);
    if (target.hp <= 0) {
      const wasUnit = this.world.units.includes(target);
      if (wasUnit) {
        if (target.faction !== 'player' && attacker?.faction === 'player') {
          const hour = this.clockHour();
          this.achievements.record('enemyUnitDefeated', { isNight: hour < 5.7 || hour > 19.1 }, this.achievementContext());
        }
        this.world.removeUnit(target);
        this.selection = this.selection.filter(e => e !== target);
      } else if (this.world.buildings.includes(target)) {
        const isTown = target.type === 'town', isPlayer = target.faction === 'player';
        if (!isPlayer && attacker?.faction === 'player') this.achievements.record('enemyBuildingDestroyed', { type: target.type }, this.achievementContext());
        this.world.disposeBuilding(target);
        if (this.config.observerMode && isTown) {
          const survivingTowns = this.world.buildings.filter(b => b.type === 'town' && b.faction === 'enemy');
          if (survivingTowns.length === 1) {
            const winner = survivingTowns[0].factionId;
            this.gameOver = true;
            this.hud.toast(`${FACTIONS[winner]?.name || winner} побеждает в наблюдаемой партии.`);
            this.hud.setStatus(`Победитель: ${FACTIONS[winner]?.name || winner}`);
            this.showObserverEndScreen(winner);
          } else if (!survivingTowns.length) {
            this.gameOver = true;
            this.hud.setStatus('Все фракции выбыли');
            this.showObserverEndScreen(null);
          } else {
            this.hud.toast(`${FACTIONS[target.factionId]?.name || 'Фракция'} выбыла. Осталось: ${survivingTowns.length}.`);
          }
        } else if (isTown && isPlayer) {
          this.gameOver = true;
          this.achievements.record('matchLost', {}, this.achievementContext());
          this.hud.toast('Ваш центр поселения пал. Партия окончена.');
          this.hud.setStatus('Поражение');
          this.showEndScreen(false);
        } else if (isTown) {
          const remaining = this.world.buildings.some(b => b.faction === 'enemy' && b.type === 'town');
          if (!remaining) {
            this.gameOver = true;
            this.achievements.record('matchWon', {}, this.achievementContext());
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

  isHostile(left, right) { return areFactionsHostile(left, right); }

  findHostileFor(unit, radius, includeBuildings = false) {
    const candidates = this.nearbyUnits(unit.x, unit.z, radius).filter(x => this.isHostile(unit, x) && x.alive);
    if (includeBuildings) candidates.push(...this.world.buildings.filter(x => this.isHostile(unit, x) && x.hp > 0));
    const inRange = candidates.map(e => ({ e, d: Math.hypot(e.x - unit.x, e.z - unit.z) }))
      .filter(x => x.d <= radius)
      .sort((a, b) => {
        const priority = e => this.world.buildings.includes(e) ? 8 : e.type === 'archer' ? -2.5 : e.type === 'worker' ? 2 : 0;
        return (a.d + priority(a.e)) - (b.d + priority(b.e));
      });
    return inRange[0]?.e || null;
  }

  playerAutoDefend(u) {
    if (u.type === 'worker' || !['idle','patrol'].includes(u.order.type) || this.stance === 'passive') return;
    const radius=this.stance==='aggressive'?16:8.5;
    const threat=this.findHostileFor(u,radius,false);
    if(threat)u.order={type:'attack',target:threat,resumeOrder:u.order.type==='patrol'?{...u.order}:null};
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
    const aiState=this.world.getAIState(u.factionId);
    const profile=aiState.profile||getAIDifficulty(u.aiDifficulty);
    const threatRange = (u.aiRole === 'raider' ? 16 : (u.type === 'archer' ? 13 : 10)) * (profile.attackRange/10);
    const threat = this.findHostileFor(u, threatRange, false);
    if (threat) { u.order = { type: 'attack', target: threat }; return; }
    if (u.aiRole === 'raider' && order.type === 'idle') {
      const town = this.nearestHostileTown(u);
      if (town) u.order = { type: 'attackMove', x: town.x, z: town.z, target: null };
    } else if (u.aiRole === 'guard' && order.type === 'idle') {
      const home = u.homeBase || this.world.enemyStart;
      if (Math.hypot(u.x - home.x, u.z - home.z) > 28) u.order = { type: 'move', x: home.x, z: home.z };
    }
  }

  nearestHostileTown(entity) {
    return findNearestHostileTown(entity, entity.factionId, this.world.buildings);
  }

  findAIBuildSpot(town, type, factionId) {
    const radius = BUILDINGS[type]?.size || 4;
    const seedAngle = (this.world.opponentFactions.indexOf(factionId) || 0) * 2.399963;
    for (let ring = 27; ring <= 76; ring += 7) {
      for (let i = 0; i < 16; i++) {
        const angle = seedAngle + i * Math.PI * 2 / 16;
        const point = this.terrain.nearestWalkable(town.x + Math.cos(angle) * ring, town.z + Math.sin(angle) * ring);
        if (Math.hypot(point.x - town.x, point.z - town.z) < 22 || this.terrain.isWater(point.x, point.z)) continue;
        const footprint = this.terrain.getFootprintStats(point.x, point.z, radius * .52, 0, 3);
        if (!footprint || footprint.blocked || footprint.heightRange > 1.35) continue;
        const blocked = this.world.buildings.some(b => Math.hypot(b.x - point.x, b.z - point.z) < (b.radius + radius * .72 + 5))
          || this.world.units.some(u => u.alive && Math.hypot(u.x - point.x, u.z - point.z) < (u.radius + radius * .55 + 3));
        if (!blocked) return point;
      }
    }
    return null;
  }

  strategyTick() {
    for (const ai of this.world.aiByFaction.values()) {
      const factionId = ai.factionId;
      const profile = ai.profile || getAIDifficulty(ai.difficulty);
      const ownUnits = this.world.units.filter(u => u.faction === 'enemy' && u.factionId === factionId && u.alive);
      const ownWorkers = ownUnits.filter(u => u.type === 'worker').length;
      const ownCombat = ownUnits.length - ownWorkers;
      const ownBuildings = this.world.buildings.filter(b => b.faction === 'enemy' && b.factionId === factionId);
      const barracks = ownBuildings.filter(b => b.type === 'barracks' && b.complete);
      const queued = ownBuildings.reduce((sum, b) => sum + b.queue.length, 0);
      const stock = ai.stock;

      // Separate bot economies prevent one opponent from borrowing another's budget.
      stock.food += .58 * profile.income;
      stock.wood += .34 * profile.income;
      stock.stone += .13 * profile.income;
      stock.gold += .065 * profile.income;

      const armyLimit = profile.unitCap;
      if (barracks.length && ownCombat + queued < armyLimit) {
        const rotation = ai.waveNumber % 4;
        const type = rotation === 0 ? 'swordsman' : rotation === 1 ? 'archer' : rotation === 2 ? 'spearman' : 'militia';
        const cost = UNITS[type].cost;
        if (spendStock(stock, cost)) {
          const producer = barracks[ai.waveNumber % barracks.length];
          const trainTime = Math.max(5, (UNITS[type].trainTime || 10) * profile.recruitFactor);
          producer.queue.push({ type, left: trainTime, total: trainTime });
          ai.waveNumber++;
        }
      }

      const desiredWorkers = profile.unitCap >= 20 ? 5 : profile.unitCap >= 15 ? 4 : 3;
      const town = ownBuildings.find(b => b.type === 'town');
      if (ownWorkers < desiredWorkers && stock.food >= 35 && town) {
        stock.food -= 35;
        this.world.createUnit('worker', town.x + 7, town.z + 7, 'enemy', factionId);
      }
      // Give newly recruited idle villagers a nearby resource job rather than
      // leaving them standing at the town centre.
      const idleWorker = ownUnits.find(unit => unit.type === 'worker' && unit.order?.type === 'idle');
      if (idleWorker && town) {
        const wanted = stock.stone < 75 ? 'stone' : stock.gold < 40 ? 'gold' : stock.wood < 125 ? 'wood' : 'food';
        const node = this.world.resources
          .filter(resource => resource.kind === wanted && resource.amount > 0 && Math.hypot(resource.x - town.x, resource.z - town.z) < 115)
          .sort((a, b) => Math.hypot(a.x - town.x, a.z - town.z) - Math.hypot(b.x - town.x, b.z - town.z))[0];
        if (node) idleWorker.order = { type: 'gather', target: node };
      }

      // In spectator mode AI factions visibly develop their settlements as well
      // as recruiting armies, making the simulation less static to observe.
      if (this.config.observerMode && town) {
        ai.buildTimer = (ai.buildTimer ?? 45) - 1;
        const inProgress = ownBuildings.some(b => !b.complete);
        if (ai.buildTimer <= 0 && !inProgress) {
          const has = type => ownBuildings.some(b => b.type === type);
          const houses = ownBuildings.filter(b => b.type === 'house').length;
          const buildType = !has('archery') ? 'archery'
            : !has('smithy') ? 'smithy'
            : houses < 2 ? 'house'
            : !has('stable') && (ai.waveNumber > 8) ? 'stable'
            : !has('tower') ? 'tower'
            : null;
          const cost = buildType ? BUILDINGS[buildType]?.cost : null;
          if (buildType && cost && canAffordStock(stock, cost)) {
            const spot = this.findAIBuildSpot(town, buildType, factionId);
            if (spot) {
              spendStock(stock, cost);
              this.world.createBuilding(buildType, spot.x, spot.z, 'enemy', false, factionId);
              ai.buildTimer = buildType === 'house' ? 58 : 82;
            } else ai.buildTimer = 25;
          } else ai.buildTimer = 24;
        }
      }

      ai.waveTimer -= 1;
      const minForce = ai.difficulty === 'easy' ? 5 : ai.difficulty === 'expert' ? 4 : 6;
      const targetTown = town ? this.nearestHostileTown(town) : null;
      if (ai.waveTimer <= 0 && ownCombat >= minForce && targetTown) {
        const force = ownUnits.filter(u => u.type !== 'worker' && u.aiRole !== 'raider');
        for (const u of force) {
          u.aiRole = 'raider';
          u.order = { type: 'attackMove', x: targetTown.x, z: targetTown.z, target: null };
        }
        ai.waveTimer = profile.waveSeconds;
        ai.lastOrder = this.elapsed;
        if (force.length && !this.config.observerMode) this.hud.toast(`${FACTIONS[factionId]?.name || 'Противник'} выступает в поход.`);
      }
    }
  }

  updateConstruction(dt){
    for(const b of this.world.buildings){
      if(b.complete)continue;
      let builders=this.world.units.filter(u=>u.faction===b.faction&&u.factionId===b.factionId&&u.type==='worker'&&u.order.type==='build'&&u.order.target===b);
      if(!builders.length){
        const free=this.world.units.filter(u=>u.faction===b.faction&&u.factionId===b.factionId&&u.type==='worker'&&u.order.type==='idle').sort((a,c)=>Math.hypot(a.x-b.x,a.z-b.z)-Math.hypot(c.x-b.x,c.z-b.z))[0];
        if(free){free.order={type:'build',target:b};builders=[free];}
      }
      const active=builders.filter(u=>Math.hypot(u.x-b.x,u.z-b.z)<b.radius+u.radius+3.2);
      if(active.length){b.progress=Math.min(1,b.progress+dt*active.length/Math.max(8,b.buildTime));}
      const p=THREE.MathUtils.clamp(b.progress,0,1),ease=p*p*(3-2*p);
      b.mesh.scale.set(.34+ease*.66,.16+ease*.84,.34+ease*.66);
      if(b.scaffold){b.scaffold.visible=p<.92;b.scaffold.scale.setScalar(1+.04*Math.sin(this.elapsed*3));}
      if(p>=1){
        b.complete=true;b.mesh.scale.set(1,1,1);if(b.scaffold){this.scene.remove(b.scaffold);b.scaffold=null;}
        if(b.type==='livestock')this.world.createAnimalsForBuilding(b);
        for(const u of builders)if(u.order.target===b)u.order={type:'idle'};
        if (b.faction === 'player') this.achievements.record('buildingCompleted', { type: b.type }, this.achievementContext());
        this.hud.toast(`${BUILDINGS[b.type].name}: строительство завершено.`);
        this.hud.renderCommands();
      }
      b.mesh.position.y=this.terrain.getHeight(b.x,b.z);
    }
  }

  updateTraining(dt){
    const producers=['town','barracks','archery','stable','cavalry','recruitment'];
    for(const b of this.world.buildings){
      if(!b.complete||!producers.includes(b.type)||!b.queue.length)continue;
      const q=b.queue[0];q.left-=dt;
      if(q.left<=0){
        const angle=Math.random()*Math.PI*2,dist=(b.radius||4)+3.5;
        const u=this.world.createUnit(q.type,b.x+Math.cos(angle)*dist,b.z+Math.sin(angle)*dist,b.faction,b.factionId);
        if(b.faction==='enemy')u.aiRole='guard';
        b.queue.shift();
        if(b.faction==='player')this.achievements.record('unitTrained', { type: q.type }, this.achievementContext());
        if(b.faction==='player')this.hud.toast(`${UNITS[q.type].name} готов к службе.`);
        if(b.faction==='player')this.hud.renderCommands();
      }
    }
  }

  economicTick() {
    let gatheredByPlayer = 0;
    for (const u of this.world.units) {
      if (u.order.type !== 'gather' || !u.order.target || u.type !== 'worker') continue;
      const n = u.order.target;
      if (n.amount <= 0) { const next=this.world.findResource(n.kind,u.x,u.z); if(next)u.order.target=next; else u.order={type:'idle'}; continue; }
      if (Math.hypot(n.x - u.x, n.z - u.z) < 2.75) {
        const amount = Math.min(n.kind === 'stone' ? 3 : 4, n.amount); n.amount -= amount;
        const res = n.kind === 'food' ? 'food' : n.kind;
        if (u.faction === 'player') { this.resources[res] += amount; gatheredByPlayer += amount; }
        else this.world.getAIStock(u.factionId)[res] += amount;
        if (n.amount <= 0) { n.mesh.visible = false; u.order = { type: 'idle' }; }
      }
    }
    if (gatheredByPlayer > 0) this.achievements.record('resourcesGathered', { amount: gatheredByPlayer }, this.achievementContext());
    for (const b of this.world.buildings) {
      if (!b.complete) continue;
      const sideStock = b.faction === 'player' ? this.resources : this.world.getAIStock(b.factionId);
      if (b.type === 'farm') {
        const workers=this.world.units.filter(u=>u.faction===b.faction&&u.factionId===b.factionId&&u.type==='worker'&&u.order.type==='farm'&&u.order.target===b&&Math.hypot(u.x-b.x,u.z-b.z)<b.radius+u.radius+2.6).length;
        const millBonus=this.world.buildings.some(m=>m.complete&&m.faction===b.faction&&m.type==='mill'&&Math.hypot(m.x-b.x,m.z-b.z)<75)?1.35:1;
        sideStock.food += (.08+workers*.72)*millBonus;
      } else if (b.type === 'livestock') {
        const workers=this.world.units.filter(u=>u.faction===b.faction&&u.factionId===b.factionId&&u.type==='worker'&&u.order.type==='farm'&&u.order.target===b&&Math.hypot(u.x-b.x,u.z-b.z)<b.radius+u.radius+2.6).length;
        sideStock.food += .05+workers*.48;
      }
      else if (b.type === 'market') sideStock.gold += b.faction === 'player' ? .12 : .08;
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
    this.hud.showBuildCatalog = false; this.hud.renderCommands();
    this.ghostType = type; this.ghostRotation = 0; this.ghost = this.createGhost(type); this.scene.add(this.ghost);
    this.updateGhostPointer(this.input.pointer);
    this.hud.setStatus(`Размещение: ${def.name} · R — повернуть · ЛКМ — построить · Esc — отмена`);
    this.hud.toast('Выберите свободное место. Можно строить в радиусе поселения.');
  }

  createGhost(type) {
    const mesh = makeBuilding(type, this.world.playerColor, this.playerFaction, FACTIONS[this.playerFaction]?.accent ?? 0xc1a36d);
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
    const blockedByResource = this.world.resources.some(n => n.amount > 0 && Math.hypot(n.x - x, n.z - z) < size * .62 + n.radius);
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
    const builder=this.world.units.filter(u=>u.faction==='player'&&u.type==='worker').sort((a,c)=>{const rank=u=>u.order.type==='idle'?0:u.order.type==='farm'?1:u.order.type==='gather'?2:3;return rank(a)-rank(c)||Math.hypot(a.x-b.x,a.z-b.z)-Math.hypot(c.x-b.x,c.z-b.z);})[0];
    if(builder)builder.order={type:'build',target:b};
    else this.hud.toast('Постройка заложена в очередь рабочих. Освободите крестьянина для строительства.');
    this.cancelBuild();
  }

  cancelBuild() { if (this.ghost) { this.scene.remove(this.ghost); this.ghost = null; this.ghostType = null; this.hud.setStatus('Поселение готово к развитию'); } }
  rotateGhost() { if (!this.ghost) return; this.ghostRotation += Math.PI / 2; this.ghost.rotation.y = this.ghostRotation; }
  issueOrder(unit, order) { unit.order = order; unit.target = order.target || null; }
  assignGather(unit,node){unit.order={type:'gather',target:node};this.hud.setStatus(`Рабочий направлен: ${node.kind==='wood'?'заготовка дерева':node.kind==='stone'?'добыча камня':node.kind==='gold'?'добыча золота':'сбор пищи'}`);}
  assignFarm(unit,farm){unit.order={type:'farm',target:farm};this.hud.setStatus('Крестьянин назначен на ферму.');}
  assignBuild(unit,building){if(!unit||unit.type!=='worker'||!building||building.complete)return false;unit.order={type:'build',target:building};this.hud.setStatus(`Крестьянин направлен на строительство: ${BUILDINGS[building.type].name}.`);this.hud.renderSelection();return true;}
  openBuildMenu() { this.hud.showBuildCatalog = true; this.select([]); this.hud.renderCommands(); this.hud.setStatus('Выберите постройку, затем укажите площадку.'); }
  commandMove() { this.pendingOrder = 'move'; this.hud.toast('Щёлкните правой кнопкой по точке назначения.'); }
  commandPatrol() { this.pendingOrder = 'patrol'; this.hud.toast('Укажите конечную точку патруля. Отряд будет ходить между двумя точками.'); }
  commandStop() { this.selection.filter(e=>this.world.units.includes(e)&&e.faction==='player').forEach(u=>{u.order={type:'idle'};}); this.pendingOrder=null; this.hud.toast('Приказ отменён. Отряд остановлен.'); this.hud.renderSelection(); }
  commandAttackMove() { this.pendingOrder = 'attackMove'; this.hud.toast('Атака-марш: укажите точку. Отряд будет атаковать встреченных врагов.'); }
  commandHold(){this.pendingOrder=null;this.selection.filter(e=>this.world.units.includes(e)&&e.faction==='player').forEach(u=>u.order={type:'idle'});this.hud.setStatus('Отряд удерживает позицию.');this.hud.renderSelection();}
  commandGatherClosest(){const workers=this.selection.filter(e=>this.world.units.includes(e)&&e.type==='worker');if(!workers.length)return;workers.forEach(u=>{const n=this.world.resources.filter(n=>n.amount>0).sort((a,b)=>Math.hypot(a.x-u.x,a.z-u.z)-Math.hypot(b.x-u.x,b.z-u.z))[0];if(n)this.assignGather(u,n);});this.hud.renderSelection();}
  commandFarmClosest(){const workers=this.selection.filter(e=>this.world.units.includes(e)&&e.type==='worker');const farms=this.world.buildings.filter(b=>b.faction==='player'&&['farm','livestock'].includes(b.type)&&b.complete);if(!workers.length||!farms.length){this.hud.toast('Нужна построенная ферма и выбранные крестьяне.');return;}workers.forEach(u=>{const farm=farms.slice().sort((a,b)=>Math.hypot(a.x-u.x,a.z-u.z)-Math.hypot(b.x-u.x,b.z-u.z))[0];this.assignFarm(u,farm);});this.hud.renderSelection();}

  trainUnit(type){
    const def=UNITS[type];if(!def){this.hud.toast('Этот тип подразделения ещё не доступен.');return;}
    const producerMap={worker:['town'],militia:['recruitment','barracks'],swordsman:['barracks'],spearman:['barracks'],heavyInfantry:['barracks'],shieldbearer:['barracks'],archer:['archery','barracks'],crossbowman:['archery'],lightCavalry:['stable','cavalry'],heavyCavalry:['stable','cavalry'],horseArcher:['stable','cavalry']};
    const producerTypes=producerMap[type]||[];
    const building=this.selection.find(e=>this.world.buildings.includes(e)&&e.faction==='player'&&e.complete&&producerTypes.includes(e.type));
    if(!building){this.hud.toast(`Выберите: ${producerTypes.map(t=>BUILDINGS[t].name).join(' / ')}.`);return;}
    if(!this.canAfford(def.cost)){this.hud.toast('Недостаточно ресурсов.');return;}
    if(this.population()+this.populationInQueue()+(def.population||1)>this.populationCap()){this.hud.toast('Нет свободного места. Постройте дома.');return;}
    if(!this.spend(def.cost))return;
    building.queue.push({type,left:def.trainTime||12,total:def.trainTime||12});
    this.hud.toast(`${def.name}: добавлен в очередь (${def.trainTime||12} сек.).`);
    this.hud.renderCommands();this.hud.updateResources();
  }

  focusSelection() { const entities=this.selection.filter(e=>this.world.units.includes(e)||this.world.buildings.includes(e)); if(!entities.length)return; const x=entities.reduce((s,e)=>s+e.x,0)/entities.length,z=entities.reduce((s,e)=>s+e.z,0)/entities.length;this.cameraTarget.set(x,this.terrain.getHeight(x,z),z);this.applyCamera(); }
  selectArmy() {
    const units = this.world.units.filter(unit => unit.faction === 'player' && unit.type !== 'worker' && unit.alive);
    this.select(units);
    this.hud.toast(`Боевая армия: ${units.length} юнитов.`);
  }

  selectWorkers() {
    const units = this.world.units.filter(unit => unit.faction === 'player' && unit.type === 'worker' && unit.alive);
    this.select(units);
    this.hud.toast(`Крестьяне: ${units.length}.`);
  }

  selectAllUnits() {
    const units = this.world.units.filter(unit => unit.faction === 'player' && unit.alive);
    this.select(units);
    this.hud.toast(`Выбрано юнитов: ${units.length}.`);
  }

  selectTown() {
    const b = this.world.buildings.find(b => b.faction === 'player' && b.type === 'town');
    if (b) { this.select([b]); this.cameraTarget.set(b.x, this.terrain.getHeight(b.x, b.z), b.z); this.applyCamera(); }
  }
  togglePause() { this.paused = !this.paused; this.hud.toast(this.paused ? 'Время остановлено.' : 'Время снова идёт.'); this.hud.updateResources(); }
  setSpeed(value) { const max = this.config.observerMode ? 128 : 8; this.speed = Math.min(max, normalizeTimeSpeed(value)); this.hud.updateResources(); }
  cycleSpeed(direction = 1) { this.speed = nextTimeSpeed(this.speed, direction, this.config.observerMode ? 128 : 8); this.hud.updateResources(); }
  zoomCamera(delta) { const maxDistance = this.config.observerMode ? this.mapSize * 1.72 : Math.max(170, this.mapSize * .65); this.cameraDistance = THREE.MathUtils.clamp(this.cameraDistance + delta * .05, 28, maxDistance); this.applyCamera(); }
  rotateCamera(deltaYaw, deltaPitch = 0) { this.cameraYaw += deltaYaw; this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + deltaPitch, .42, 1.48); this.applyCamera(); }

  panCamera(right, forward, dt) {
    const speed = 34 * dt * (this.cameraDistance / 80);
    const yaw = this.cameraYaw;
    this.cameraTarget.x += (-Math.sin(yaw) * forward + Math.cos(yaw) * right) * speed;
    this.cameraTarget.z += (-Math.cos(yaw) * forward - Math.sin(yaw) * right) * speed;
    this.applyCamera();
  }

  applyCamera() {
    const edge = Math.max(8, this.mapSize / 2 - 26 - Math.min(this.cameraDistance * .38, this.mapSize * .20));
    this.cameraTarget.x = THREE.MathUtils.clamp(this.cameraTarget.x, -edge, edge);
    this.cameraTarget.z = THREE.MathUtils.clamp(this.cameraTarget.z, -edge, edge);
    this.cameraTarget.y = this.terrain.getHeight(this.cameraTarget.x, this.cameraTarget.z);
    const d = this.cameraDistance, horizontal = Math.cos(this.cameraPitch) * d;
    const x = Math.sin(this.cameraYaw) * horizontal, z = Math.cos(this.cameraYaw) * horizontal;
    this.camera.position.set(this.cameraTarget.x + x, this.cameraTarget.y + Math.sin(this.cameraPitch) * d, this.cameraTarget.z + z);
    this.camera.lookAt(this.cameraTarget.x, this.cameraTarget.y, this.cameraTarget.z);
  }

  achievementContext() {
    const bots = this.world?.opponentSettings || this.config.opponentSettings || [];
    return {
      startArmy: this.config.startArmy !== false,
      opponentCount: this.world?.opponentFactions?.length || this.config.opponentFactions?.length || 1,
      hardOpponent: bots.some(bot => bot.difficulty === 'hard' || bot.difficulty === 'expert')
    };
  }

  showEndScreen(victory) {
    const overlay = document.createElement('div'); overlay.className = 'end-screen';
    overlay.innerHTML = `<div class="end-card"><div class="end-symbol">${victory ? '✦' : '⚑'}</div><h2>${victory ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ'}</h2><button type="button">Новая партия</button></div>`;
    this.viewport.appendChild(overlay); overlay.querySelector('button').addEventListener('click', () => window.location.reload());
  }

  showObserverEndScreen(winnerFaction) {
    const overlay = document.createElement('div'); overlay.className = 'end-screen';
    const winner = winnerFaction ? FACTIONS[winnerFaction]?.name || winnerFaction : 'Нет победителя';
    overlay.innerHTML = `<div class="end-card observer-end-card"><div class="end-symbol">♛</div><h2>ПОБЕДИТЕЛЬ</h2><p>${winner}</p><button type="button">Новая партия</button></div>`;
    this.viewport.appendChild(overlay);
    overlay.querySelector('button').addEventListener('click', () => window.location.reload());
  }

  focusFaction(factionId) {
    const town = this.world.buildings.find(building => building.type === 'town' && building.factionId === factionId);
    if (!town) return;
    this.cameraTarget.set(town.x, this.terrain.getHeight(town.x, town.z), town.z);
    if (this.config.observerMode) this.cameraDistance = Math.min(this.cameraDistance, Math.max(150, this.mapSize * .24));
    this.applyCamera();
  }

  updateTorchLighting(dt = 0) {
    const hour = (this.startHour + (this.elapsed % 90) / 90 * 24) % 24;
    const isNight = hour < 5.7 || hour > 19.1;
    const entities = [...this.world.buildings, ...this.world.units];
    if (!isNight) {
      if (this.torchesVisible) {
        for (const entity of entities) {
          for (const torch of entity.mesh?.userData?.torches || []) {
            torch.visible = false;
            if (torch.userData.light) { torch.userData.light.visible = false; torch.userData.light.intensity = 0; }
          }
        }
        this.torchesVisible = false;
      }
      return;
    }

    // Keep out-of-range flames explicitly hidden: otherwise a torch can remain
    // lit after the camera has moved away from the object that used to be nearby.
    const candidates = [];
    const point = new THREE.Vector3();
    const maxDistanceSq = Math.pow(Math.max(115, this.cameraDistance * .95), 2);
    for (const entity of entities) {
      const isBuilding = this.world.buildings.includes(entity);
      for (const torch of entity.mesh?.userData?.torches || []) {
        torch.getWorldPosition(point);
        const distanceSq = point.distanceToSquared(this.camera.position);
        candidates.push({ torch, distanceSq, isBuilding });
      }
    }
    candidates.sort((a, b) => (a.distanceSq - (a.isBuilding ? 500 : 0)) - (b.distanceSq - (b.isBuilding ? 500 : 0)));
    let activeLights = 0;
    for (const item of candidates) {
      const visible = item.distanceSq < maxDistanceSq;
      item.torch.visible = visible;
      const light = item.torch.userData.light;
      const flame = item.torch.userData.flame;
      if (light) {
        light.visible = visible && activeLights < 20;
        light.intensity = light.visible ? .78 + Math.sin(this.elapsed * 9 + item.distanceSq * .001) * .10 : 0;
        if (light.visible) activeLights++;
      }
      if (flame) flame.scale.y = visible ? 1 + Math.sin(this.elapsed * 7 + item.distanceSq * .001) * .10 : 1;
    }
    this.torchesVisible = true;
  }

  updateWorldCulling(){
    const cam=this.camera.position;
    // Spectator mode intentionally renders the entire battle map: distant bot
    // camps, herds and resource clusters must never disappear from the overview.
    const maxDistance=this.config.observerMode
      ? Math.max(this.mapSize * 1.02, this.cameraDistance * 1.35)
      : Math.min(950,Math.max(260,this.cameraDistance*5.2+190));
    const maxSq=maxDistance*maxDistance;
    for(const node of this.world.resources){
      const dx=node.x-cam.x,dz=node.z-cam.z;
      node.mesh.visible=node.amount>0&&this.fog.isExplored(node.x,node.z)&&dx*dx+dz*dz<maxSq;
    }
    for(const mesh of this.world.decor){
      const dx=mesh.position.x-cam.x,dz=mesh.position.z-cam.z;
      mesh.visible=dx*dx+dz*dz<maxSq*.82;
    }
  }

  updateHealthBars(){
    for(const e of [...this.world.units,...this.world.buildings]){
      if(!e.healthBar)continue;
      const tracked=e.selected||e.hp<e.maxHp||e.complete===false;
      if(!tracked){e.healthBar.visible=false;continue;}
      const isUnit=this.world.units.includes(e),baseY=this.terrain.getHeight(e.x,e.z);
      e.healthBar.position.set(e.x,baseY+(isUnit?3.2:e.type==='town'?8.8:5),e.z);
      e.healthBar.lookAt(this.camera.position);this.world.updateHealth(e);
      if(e.faction==='enemy'&&this.fog&&!this.fog.isVisible(e.x,e.z))e.healthBar.visible=false;
    }
  }
}
