import * as THREE from 'three';
import { BUILDINGS, UNITS, FACTIONS } from '../data/catalog.js';
import { createScene, fitRenderer } from './scene.js';
import { World } from './world.js';
import { makeBuilding } from './models.js';
import { InputController } from './input.js';
import { HUD } from '../ui/hud.js';
import { FogOfWar } from './fog.js';
import { Environment } from './environment.js';
import { areFactionsHostile, canAffordStock, getAIDifficulty, spendStock } from './ai-balance.js';
import { chooseAIBuilding, chooseRecruitment, chooseStrategicTown, scoreStrategicTown, getWorkerTargets, shouldLaunchAttack, isMovementOrder, scoreCombatTarget, chooseAdaptiveStrategy, getStrategyTraits, getAISpecialization, selectMostInjuredAlly, estimateArmyStrength } from './ai-brain.js';
import { AchievementTracker } from './achievements.js';
import { nextTimeSpeed, normalizeTimeSpeed } from './time-control.js';
import { createScoreLedger, recordScoreEvent, rankScoreLedger } from './score-system.js';
import { getStartingResources } from './start-config.js';
import { findPathAStar } from './navigation.js';
import { createSquadGroup, createParentArmyGroup, collectGroupUnitIds, findUnitGroupAtLevel, disbandArmyGroup as disbandArmyGroupRecord, addUnitsToSquad, detachUnitFromSquad, handleArmyCommanderLoss } from './army-organization.js';
import { TECHNOLOGIES, createResearchState, startResearch as startTechnologyResearch, advanceResearch, getResearchBonuses, chooseAIResearch } from './research.js';
import { createDiplomacyState, areDiplomaticEnemies, proposeDiplomacy as proposeDiplomaticAction, sendPigeonMessage as sendPigeonMessageRecord, tickDiplomacyTrade, getDiplomacyPair, getDiplomacyStatusLabel, modifyRelation } from './diplomacy.js';
import { tickUnitCondition, moraleDamageMultiplier, movementStaminaMultiplier, applyDisease, tickDisease, captureChance, ARMOR_TIERS, canUpgradeArmor, shouldSpreadDisease } from './field-systems.js';
import { addFoodProduct, depositCarriedResources, consumeFood, spoilFood, executeMarketTrade, getSeasonMovementFactor, getTownSpecializationBonus, TOWN_SPECIALIZATIONS, canUpgradeBuilding, getFactionMechanic, getFactionUnitDamageBonus, getFactionMovementBonus, getFactionAdjustedCost } from './economy-systems.js';
import { createFarmCycle, setFarmCrop as changeFarmCrop, tickFarmCycle } from './farm-systems.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export class Game {
  constructor(viewport, config = {}) {
    this.viewport = viewport;
    this.config = { mapSize: 1024, relief: 64, water: 34, seed: 1333, ...config };
    this.playerFaction = this.config.observerMode ? null : (this.config.playerFaction || 'england');
    this.gatherPreference = this.config.gatherPreference || 'any';
    this.enemyFaction = this.config.enemyFaction || 'france';
    const setup = createScene(viewport, this.config);
    this.scene = setup.scene; this.camera = setup.camera; this.renderer = setup.renderer; this.sun = setup.sun;
    this.terrain = setup.terrain; this.ground = setup.ground; this.mapSize = this.terrain.size;
    this.startHour = Number.isFinite(Number(this.config.startHour)) ? THREE.MathUtils.clamp(Number(this.config.startHour), 0, 23) : 6;
    this.environment = new Environment(this.scene, this.sun, setup.hemi, this.terrain, { ...this.config, startHour: this.startHour, season: 'Весна' });
    this.world = new World(this.scene, this.terrain, this.config);
    const factionIds = [...(this.playerFaction ? [this.playerFaction] : []), ...this.world.opponentFactions];
    this.researchStates = new Map(factionIds.map(id => [id, createResearchState(id)]));
    this.diplomacy = createDiplomacyState(factionIds, 'war');
    this.scores = createScoreLedger(factionIds);
    this.simulationAccumulator = 0; this.simulationMaxStepsPerFrame = 180;
    this.prisoners = []; this.researchTimer = 0; this.diseaseTimer = 0; this.diplomacyTimer = 0; this.eventTimer = 0; this.lastDiseaseNotice = -Infinity; this.droughtTimer = 0; this.worldEventSequence = 0;
    this.fog = new FogOfWar(this.scene, this.terrain, this.world);
    if (this.config.observerMode || this.config.noFog) this.fog.disable();
    this.resources = getStartingResources(this.config.startResources || 'normal');
    this.selection = []; this.ghost = null; this.ghostType = null; this.ghostRotation = 0; this.ghostValid = false;
    const observerCenter = this.config.observerMode && this.world.opponentStarts.length
      ? this.world.opponentStarts.reduce((center,start)=>({x:center.x+start.x/this.world.opponentStarts.length,z:center.z+start.z/this.world.opponentStarts.length}),{x:0,z:0})
      : null;
    const initialFocus = this.config.observerMode ? this.terrain.nearestWalkable(observerCenter?.x||0,observerCenter?.z||0) : this.world.playerStart;
    this.cameraTarget = new THREE.Vector3(initialFocus.x, this.terrain.getHeight(initialFocus.x,initialFocus.z), initialFocus.z);
    const observerSpan=this.config.observerMode?Math.max(0,...this.world.opponentStarts.map(start=>Math.hypot(start.x-initialFocus.x,start.z-initialFocus.z))):0;
    this.cameraYaw = 0; this.cameraPitch = this.config.observerMode ? 1.34 : 1.39; this.cameraDistance = this.config.observerMode ? Math.max(245,Math.min(this.mapSize*.78,Math.max(this.mapSize*.28,observerSpan*2.35))) : Math.min(112, Math.max(78, this.mapSize * .31));
    this.paused = false; this.speed = 1; this.trainingMode = this.config.trainingMode === true; this.landscapingTasks = []; this.lastLinePlacement = null; this.elapsed = 0; this.tickTimer = 0; this.uiTimer = 0; this.aiTimer = 0; this.fogTimer = 0;
    this.day = 1; this.year = 1333; this.season = 'Весна'; this.gameOver = false; this.shiftHeld = false;
    this.attackMovePending = false;
    this.controlGroups = new Map(); this.formation = 'line'; this.stance = 'defensive';
    this.armyGroups = new Map(); this.armyGroupSelection = new Set(); this.armyDraftSelection = new Set(); this.nextArmyGroupId = 1; this.armyPanelOpen = false;
    this.fpsFrames = 0; this.fpsTimer = 0; this.healthTimer = 0; this.animTimer = 0; this.cullTimer = 0; this.torchTimer = 0; this.aiThinkTimer = 0; this.shadowRefreshTimer = 0; this.achievementTimer = 0; this.fogAchievementTimer = 0; this.torchesVisible = false; this.unitSpatialGrid = new Map(); this.unitSpatialCell = 7; this.buildingSpatialGrid = new Map(); this.buildingSpatialCell = 30; this.buildingGridTimer = 0;
    this.lastTime = performance.now(); this.frameLimit = Math.max(0, Number(this.config.clientSettings?.fpsLimit) || 0);
    this.input = new InputController(this); this.hud = new HUD(this);
    this.applyGraphicsSettings(this.config.clientSettings || {});
    this.achievements = new AchievementTracker({ onUnlock: achievement => this.hud.showAchievement(achievement) });
    this.hud.updateAchievementBadge(this.achievements);
    if (!this.config.observerMode) this.achievements.record('matchStarted', {}, this.achievementContext());
    this.applyCamera(); this.bind();
    this.hud.renderCommands(); this.hud.updateMinimap();
    this.animate = this.animate.bind(this); this.rafId = requestAnimationFrame(this.animate);
    this.hud.toast(this.config.observerMode ? 'Наблюдение началось. Выбери фракцию в панели ИИ, чтобы следить за её столицей.' : 'Игра началась. Городской центр принимает доставляемые ресурсы — склад не обязателен для первых построек.');
  }

  bind() {
    this.eventController = new AbortController();
    const signal = this.eventController.signal;
    window.addEventListener('resize', () => fitRenderer(this.camera, this.renderer, this.viewport), { signal });
    this.renderer.domElement.addEventListener('pointermove', e => {
      if (this.ghost) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.updateGhostPointer({ x: ((e.clientX - rect.left) / rect.width) * 2 - 1, y: -((e.clientY - rect.top) / rect.height) * 2 + 1 });
      }
    }, { signal });
  }

  recordScore(factionId, event, meta = {}) {
    if (!factionId) return null;
    const row = recordScoreEvent(this.scores, factionId, event, { ...meta, at: meta.at ?? this.elapsed });
    if (row) {
      this.hud?.updateScoreboard?.();
      this.hud?.updateObserverDashboard?.();
    }
    return row;
  }

  animate(now) {
    if(this.destroyed)return;
    // Queue the next frame first: one broken AI tick must never freeze the render loop.
    this.rafId = requestAnimationFrame(this.animate);
    try {
      const frameDelta = Math.max(0, (now - this.lastTime) / 1000);
      const dt = Math.min(frameDelta, .05);
      this.lastTime = now;
      this.input.handleCamera(dt);
      this.fogTimer += dt;
      if (this.fogTimer >= .55) { this.fogTimer = 0; this.fog.update(); }
      if (!this.paused && !this.gameOver) {
        // Keep simulation time in an accumulator. Low FPS may slow visible progress,
        // but it must never silently discard elapsed game time or freeze the speed selector.
        this.simulationAccumulator += Math.min(frameDelta, .30) * this.speed;
        const maxStep = this.speed >= 96 ? .25 : this.speed >= 48 ? .18 : this.speed >= 24 ? .12 : this.speed >= 8 ? .08 : (this.config.observerMode ? .16 : 1 / 30);
        let steps = 0;
        while (this.simulationAccumulator >= maxStep && steps < this.simulationMaxStepsPerFrame) {
          try { this.stepSimulation(maxStep); }
          catch (error) { console.error('Simulation tick recovered:', error); this.hud?.setStatus('Симуляция восстановлена.'); }
          this.simulationAccumulator -= maxStep; steps++;
        }
        // Small remainder keeps sub-step movement smooth. A larger backlog is retained
        // for later frames and processed gradually instead of triggering an FPS spiral.
        if (steps < this.simulationMaxStepsPerFrame && this.simulationAccumulator > 1e-7) {
          const remainder = this.simulationAccumulator;
          try { this.stepSimulation(remainder); } catch (error) { console.error('Simulation remainder recovered:', error); }
          this.simulationAccumulator = 0;
        }
      }
      this.healthTimer += dt;
      if (this.healthTimer >= .2) { this.healthTimer = 0; this.updateHealthBars(); }
      this.cullTimer += dt;
      if (this.cullTimer >= .8) { this.cullTimer = 0; this.updateWorldCulling(); }
      if (this.renderer.shadowMap.enabled) {
        this.shadowRefreshTimer += dt;
        if (this.shadowRefreshTimer >= 1.6) { this.renderer.shadowMap.needsUpdate = true; this.shadowRefreshTimer = 0; }
      }
      const renderInterval=this.frameLimit>0?1/this.frameLimit:0;
      if(!renderInterval||now-(this._lastRenderedAt||0)>=renderInterval*1000){
        this.renderer.render(this.scene,this.camera);this._lastRenderedAt=now;this.fpsFrames++;
      }
      this.fpsTimer += frameDelta;
      if (this.fpsTimer >= .5) {
        this.hud.updateFps(this.fpsFrames / Math.max(.001, this.fpsTimer));
        this.fpsFrames = 0; this.fpsTimer = 0;
      }
      this.uiTimer += dt;
      if (this.uiTimer > .32) {
        this.uiTimer = 0;
        this.hud.updateResources(); this.hud.renderSelection(); this.hud.updateMinimap();
      }
    } catch (error) {
      if (!this._frameRecoveryLogged) { console.error('Frame loop recovered:', error); this._frameRecoveryLogged = true; }
      this.hud?.setStatus('Ошибка кадра: отрисовка продолжена.');
    }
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
    this.updateLandscaping(scaled);
    this.world.updateAnimals(scaled);
    this.updateProjectiles(scaled);
    this.world.updateEffects(scaled);
    this.updateConstruction(scaled);
    this.updateBuildingUpgrades(scaled);
    this.updateRepairs(scaled);
    this.updateBuildingConditions(scaled);
    this.updateTraining(scaled);
    this.updateResearch(scaled);
    this.updateUnitConditions(scaled);
    this.diseaseTimer += scaled;
    if (this.diseaseTimer >= 10) { this.updateDiseases(this.diseaseTimer); this.diseaseTimer = 0; }
    this.diplomacyTimer += scaled;
    if (this.diplomacyTimer >= 5) { this.updateDiplomacy(this.diplomacyTimer); this.diplomacyTimer = 0; }
    this.eventTimer += scaled;
    if (this.eventTimer >= 150) { this.processWorldEvent(); this.eventTimer = 0; }
    this.droughtTimer = Math.max(0, this.droughtTimer - scaled);
    this.aiTimer += scaled;
    const aiThinkInterval = this.config.observerMode ? 1.4 : 1.25;
    if (this.aiTimer >= aiThinkInterval) { this.aiTimer %= aiThinkInterval; this.strategyTick(); }
    this.tickTimer += scaled;
    while (this.tickTimer >= 1) { this.tickTimer -= 1; this.economicTick(); }
  }

  updateUnits(dt) {
    const units = this.world.units;
    this.aiThinkTimer += dt;
    // The spatial hash changes only a few times per second; rebuilding it on every
    // render/simulation frame was costly with large armies. A short cache keeps
    // target acquisition responsive while cutting repeated Map allocations.
    if (!this.unitSpatialGrid.size || this.aiThinkTimer >= .24) {
      this.rebuildUnitSpatialIndex();
      this.aiThinkTimer %= .24;
    }
    this.buildingGridTimer += dt;
    if (!this.buildingSpatialGrid.size || this.buildingGridTimer >= .9) { this.rebuildBuildingSpatialIndex(); this.buildingGridTimer = 0; }
    for (const u of units) {
      if (!u.alive || u.transportedBy) continue;
      u._nextThinkAt ??= this.elapsed + ((u.id * .173) % .9);
      if (this.elapsed >= u._nextThinkAt) {
        try { if (u.faction === 'enemy') this.enemyThink(u); else this.playerAutoDefend(u); }
        catch (error) { console.warn('Unit AI recovered:', u.id, error); }
        u._nextThinkAt = this.elapsed + .92 + ((u.id * .071) % .42);
      }
      const order = u.order || { type: 'idle' };
      let target = null, moving = false, working = false;
      if (['medic','monk'].includes(u.type) && ['idle','heal'].includes(order.type)) {
        // Re-scan for a patient periodically, not once per simulation frame for every healer.
        // Keep a valid target between scans; this removes repeated O(healers × army) sorting.
        let ally = u._healTarget;
        const targetValid = ally && ally.alive && ally.factionId === u.factionId
          && ally.hp < ally.maxHp * .94;
        if (!targetValid || this.elapsed >= (u._healRescanAt || 0)) {
          ally = selectMostInjuredAlly(u, units);
          u._healTarget = ally || null;
          u._healRescanAt = this.elapsed + .85 + ((u.id * .13) % .55);
        }
        if (ally) {
          const distance = Math.hypot(ally.x-u.x,ally.z-u.z);
          if (distance > 5.5) { const bx=u.x,bz=u.z; this.moveTowards(u,ally.x,ally.z,dt,4.5); moving=Math.hypot(u.x-bx,u.z-bz)>.001; }
          else { const rate = u.type === 'medic' ? 1.5 : .55; ally.hp = Math.min(ally.maxHp, ally.hp + rate*dt); this.world.updateHealth(ally); working = true; }
        }
        u.mesh.position.set(u.x,this.terrain.getHeight(u.x,u.z),u.z); this.relocateUnitInSpatialIndex(u); this.animateUnit(u,dt,moving,working,false); continue;
      }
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
      } else if (['move','attackMove','gather','deliver','build','upgrade','farm','patrol','flatten','repair'].includes(order.type)) {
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
            const depletedKind=order.target.kind;
            if (u.carrying?.amount>0) {
              if(this.orderWorkerDelivery(u,this.gatherPreference||depletedKind))continue;
            }
            const replacement=this.world.findResource(depletedKind,u.x,u.z);
            if(replacement) order.target=replacement; else {u.order={type:'idle'};continue;}
          }
          const node=order.target; const dx=u.x-node.x,dz=u.z-node.z,dist=Math.hypot(dx,dz)||1;
          tx=node.x+dx/dist*(node.radius+.2);tz=node.z+dz/dist*(node.radius+.2);stop=.4;
        } else if(order.type==='deliver'&&order.target) {
          const storage=order.target;
          if(!this.world.buildings.includes(storage)||storage.hp<=0){const replacement=this.nearestStorage(u.factionId,u.x,u.z);if(replacement)order.target=replacement;else{this.depositWorkerCargo(u);u.order={type:'idle'};continue;}}
          const b=order.target,dx=u.x-b.x,dz=u.z-b.z,dist=Math.hypot(dx,dz)||1;
          tx=b.x+dx/dist*(b.radius+u.radius+1);tz=b.z+dz/dist*(b.radius+u.radius+1);stop=.45;
        } else if((order.type==='build'||order.type==='upgrade'||order.type==='repair')&&order.target) {
          const b=order.target;
          if(order.type==='build'&&b.complete){u.order={type:'idle'};continue;}
          if(order.type==='repair'&&(!b.complete||b.hp>=b.maxHp)){u.order={type:'idle'};continue;}
          const a=(u.id%4)*Math.PI/2;
          tx=b.x+Math.cos(a)*(b.radius+u.radius+1.0);tz=b.z+Math.sin(a)*(b.radius+u.radius+1.0);stop=.45;
        } else if(order.type==='farm'&&order.target) {
          const b=order.target;
          if(!b.complete){tx=b.x+b.radius+u.radius+1;tz=b.z;}
          else {const a=(u.id%4)*Math.PI/2;tx=b.x+Math.cos(a)*(b.radius+1.6);tz=b.z+Math.sin(a)*(b.radius+1.6);}
          stop=.6;
        } else if(order.type==='flatten'&&order.target) {
          const task=order.target, angle=(u.id*GOLDEN_ANGLE)%(Math.PI*2);
          tx=task.x+Math.cos(angle)*Math.min(5,task.radius*.35); tz=task.z+Math.sin(angle)*Math.min(5,task.radius*.35); stop=1.2;
        }
        if(Number.isFinite(tx)&&Number.isFinite(tz)){
          const bx=u.x,bz=u.z;this.moveTowards(u,tx,tz,dt,stop);
          moving=Math.hypot(u.x-bx,u.z-bz)>.001;
          const distanceToWork=order.target?Math.hypot(u.x-order.target.x,u.z-order.target.z):Infinity;
          if(order.type==='gather')working=distanceToWork<=2.85;
          else if(order.type==='deliver'&&order.target)working=distanceToWork<=order.target.radius+u.radius+2.5;
          else if((order.type==='build'||order.type==='upgrade'||order.type==='repair')&&order.target)working=distanceToWork<=order.target.radius+u.radius+3.2;
          else if(order.type==='farm'&&order.target)working=distanceToWork<=order.target.radius+u.radius+2.6;
          else if(order.type==='flatten'&&order.target)working=distanceToWork<=order.target.radius+6;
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
      if (!unit.alive || unit.transportedBy) continue;
      const gx = Math.floor(unit.x / cell), gz = Math.floor(unit.z / cell);
      const key = `${gx},${gz}`;
      let bucket = grid.get(key);
      if (!bucket) grid.set(key, bucket = []);
      bucket.push(unit);
      unit._spatialKey = key;
    }
    this.unitSpatialGrid = grid;
  }

  rebuildBuildingSpatialIndex() {
    const grid = new Map(), cell = this.buildingSpatialCell;
    for (const building of this.world.buildings) {
      const key = `${Math.floor(building.x / cell)},${Math.floor(building.z / cell)}`;
      let bucket = grid.get(key); if (!bucket) grid.set(key, bucket = []);
      bucket.push(building);
    }
    this.buildingSpatialGrid = grid;
  }

  nearbyBuildings(x, z, radius = 36) {
    const cell=this.buildingSpatialCell,gx=Math.floor(x/cell),gz=Math.floor(z/cell),span=Math.ceil(radius/cell)+1,result=[];
    for(let dz=-span;dz<=span;dz++)for(let dx=-span;dx<=span;dx++){const bucket=this.buildingSpatialGrid.get(`${gx+dx},${gz+dz}`);if(bucket)result.push(...bucket);}
    return result;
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

  isBridgeAt(x, z) {
    if(this._bridgeCacheSize!==this.world.buildings.length){this._bridgeCache=this.world.buildings.filter(building=>building.type==='bridge');this._bridgeCacheSize=this.world.buildings.length;}
    return (this._bridgeCache||[]).some(b => {
      if(!b.complete||b.hp<=0)return false;
      const dx=x-b.x,dz=z-b.z,angle=b.mesh?.rotation?.y||0;
      const along=dx*Math.sin(angle)+dz*Math.cos(angle),across=dx*Math.cos(angle)-dz*Math.sin(angle);
      return Math.abs(along)<7.6 && Math.abs(across)<2.25;
    });
  }

  canOccupyUnitPosition(unit, x, z) {
    if (!this.terrain.isWalkable(x, z) && !this.isBridgeAt(x,z)) return false;
    const unitRadius = unit.radius ?? .72;
    // Hot movement path: inspect only overlapping spatial buckets and stop at the
    // first collision. Avoid temporary neighbourhood result arrays.
    const buildingCell = this.buildingSpatialCell;
    const bgx = Math.floor(x / buildingCell), bgz = Math.floor(z / buildingCell);
    const buildingSpan = Math.ceil((unitRadius + 42) / buildingCell) + 1;
    for (let dz = -buildingSpan; dz <= buildingSpan; dz++) {
      for (let dx = -buildingSpan; dx <= buildingSpan; dx++) {
        const bucket = this.buildingSpatialGrid.get(`${bgx + dx},${bgz + dz}`);
        if (!bucket) continue;
        for (const building of bucket) {
          if (building.type === 'bridge' || building.type === 'gate') continue;
          const minDistance = (building.radius ?? 2.2) * .9 + unitRadius + .2;
          const ox = x - building.x, oz = z - building.z;
          if (ox * ox + oz * oz < minDistance * minDistance) return false;
        }
      }
    }
    // Dynamic unit spacing remains softer than building collision so formations flow.
    const unitCell = this.unitSpatialCell;
    const ugx = Math.floor(x / unitCell), ugz = Math.floor(z / unitCell);
    const unitSpan = Math.ceil((unitRadius + 1.3) / unitCell) + 1;
    for (let dz = -unitSpan; dz <= unitSpan; dz++) {
      for (let dx = -unitSpan; dx <= unitSpan; dx++) {
        const bucket = this.unitSpatialGrid.get(`${ugx + dx},${ugz + dz}`);
        if (!bucket) continue;
        for (const other of bucket) {
          if (other === unit || !other.alive) continue;
          const minDistance = Math.max(.56, unitRadius + (other.radius ?? .72) - .38);
          const ox = x - other.x, oz = z - other.z;
          if (ox * ox + oz * oz < minDistance * minDistance) return false;
        }
      }
    }
    return true;
  }

  moveTowards(u, tx, tz, dt, stopDistance = .5) {
    if (UNITS[u.type]?.role === 'naval') {
      let goal = this.terrain.isWater(tx, tz) ? { x: tx, z: tz } : this.world.findNearestWater(tx, tz, 80);
      if (!this.terrain.isWater(goal.x, goal.z)) return;
      const dx = goal.x - u.x, dz = goal.z - u.z, distance = Math.hypot(dx, dz);
      if (distance <= stopDistance) return;
      const step = Math.min(distance - stopDistance, (UNITS[u.type].speed || 3) * dt);
      const nx = u.x + dx / distance * step, nz = u.z + dz / distance * step;
      if (this.terrain.isWater(nx, nz)) { u.x = nx; u.z = nz; u.mesh.position.set(nx, -1.0, nz); u.mesh.rotation.y = Math.atan2(dx, dz); }
      return;
    }
    const dx = tx - u.x, dz = tz - u.z, distance = Math.hypot(dx, dz);
    if (distance <= stopDistance) { u._navPath = null; return; }
    const staminaFactor = movementStaminaMultiplier(u.stamina ?? 100);
    const techBonus = this.getResearchBonuses(u.factionId).movement || 0;
    const onRoad = this.nearbyBuildings(u.x, u.z, 7).some(building => building.type === 'road' && building.factionId === u.factionId && Math.hypot(building.x-u.x, building.z-u.z) < 7);
    const mountain = this.terrain.getHeight(u.x, u.z) > 8;
    const factionMoveBonus = getFactionMovementBonus(u.factionKey, u.type, { mountain });
    const seasonFactor = getSeasonMovementFactor(this.season, this.environment.weather, onRoad, UNITS[u.type].role);
    const step = Math.min(distance - stopDistance, UNITS[u.type].speed * staminaFactor * (1 + techBonus + factionMoveBonus) * seasonFactor * dt);
    const startHeight = this.terrain.getHeight(u.x, u.z);
    const candidate = (x, z) => this.canOccupyUnitPosition(u, x, z)
      && Math.abs(this.terrain.getHeight(x, z) - startHeight) < 1.75;

    const goalChanged = !Number.isFinite(u._navGoalX) || Math.hypot(tx-u._navGoalX,tz-u._navGoalZ)>10;
    if (goalChanged) { u._navPath = null; u._navPathIndex = 0; u._navGoalX = tx; u._navGoalZ = tz; u._navBlocked = 0; u._navPathAttempts=0; u._navUnreachableUntil=0; }
    if (u._navPath?.length) {
      while (u._navPathIndex < u._navPath.length - 1) {
        const waypoint = u._navPath[u._navPathIndex];
        if (Math.hypot(waypoint.x-u.x, waypoint.z-u.z) > 2.5) break;
        u._navPathIndex++;
      }
    }

    const ux = dx / distance, uz = dz / distance;
    let nx = u.x + ux * step, nz = u.z + uz * step;
    if (!candidate(nx, nz)) {
      u._navBlocked = (u._navBlocked || 0) + dt;
      const realNow = performance.now();
      if ((!u._navPath?.length || u._navBlocked > 1.0) && realNow - (u._lastPathQueryAt || 0) > 850 && realNow > (u._navUnreachableUntil || 0)) {
        // A global request budget prevents a blocked 100-unit army from running
        // dozens of A* searches in one render frame.
        if (realNow - (this._pathBudgetAt || 0) > 120) { this._pathBudgetAt = realNow; this._pathBudget = 5; }
        if ((this._pathBudget || 0) > 0) {
          this._pathBudget--;
          u._lastPathQueryAt = realNow;
          const localGoal = this.terrain.nearestWalkable(tx, tz);
          const attempts=(u._navPathAttempts||0)+1;
          // A second/third retry samples more coarsely and searches farther along the coast.
          const cellSize=attempts>=3?(this.mapSize>2048?18:14):attempts>=2?(this.mapSize>2048?14:11):(this.mapSize>3072?9:this.mapSize>2048?8:6);
          const path = findPathAStar({x:u.x,z:u.z}, localGoal, (x,z) => {
          if (!this.terrain.isWalkable(x,z) && !this.isBridgeAt(x,z)) return false;
          return !this.nearbyBuildings(x,z,48).some(building => {
            if(building.type==='gate'||building.type==='bridge')return false;
            const min=(building.radius??2.2)*.9+(u.radius??.72)+.3;
            return (x-building.x)**2+(z-building.z)**2<min*min;
          });
          }, {mapSize:this.mapSize,cellSize,margin:Math.min(this.mapSize*.49,Math.max(280,distance*1.05)),maxNodes:attempts>=3?19000:attempts>=2?14500:8500,maxPath:520});
          u._navPath = path.length ? path : null; u._navPathIndex=0; u._navBlocked=0;
          u._navPathAttempts=path.length?0:attempts;
          if(path.length)u._navUnreachableUntil=0;
          if(!path.length&&attempts>=3)u._navUnreachableUntil=realNow+10000;
        }
      }
      const waypoint=u._navPath?.[u._navPathIndex];
      const targetX=waypoint?.x??tx,targetZ=waypoint?.z??tz;
      const ndx=targetX-u.x,ndz=targetZ-u.z,nd=Math.hypot(ndx,ndz)||1;
      const angles=[0,Math.PI/8,-Math.PI/8,Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2,Math.PI*.75,-Math.PI*.75,Math.PI];
      let best=null,score=Infinity;
      for(const a of angles){
        const px=u.x+(ndx/nd*Math.cos(a)-ndz/nd*Math.sin(a))*step;
        const pz=u.z+(ndx/nd*Math.sin(a)+ndz/nd*Math.cos(a))*step;
        if(!candidate(px,pz))continue;
        const value=Math.hypot(targetX-px,targetZ-pz)+Math.abs(this.terrain.getHeight(px,pz)-startHeight)*1.1;
        if(value<score){score=value;best={x:px,z:pz};}
      }
      if(!best)return;
      nx=best.x;nz=best.z;
    } else {
      u._navBlocked=0;u._navPathAttempts=0;u._navUnreachableUntil=0;
      // A previously cached path is no longer needed after a direct clear segment.
      if (u._navPath?.length && Math.hypot(tx-u.x,tz-u.z)<8) u._navPath=null;
    }
    if (candidate(nx, nz)) {
      const moveX = nx - u.x, moveZ = nz - u.z;
      u.x = nx; u.z = nz;
      if (Math.hypot(moveX, moveZ) > .0001) u.mesh.rotation.y = Math.atan2(moveX, moveZ);
    }
  }

  getFormationOffset(index,count){
    const gap=2.05;
    if(this.formation==='column')return {x:0,z:index*gap};
    if(this.formation==='wedge'){const row=Math.floor(Math.sqrt(index*2)),slot=index-row*(row+1)/2;return {x:(slot-row/2)*gap,z:row*gap*.9};}
    if(this.formation==='square'){const cols=Math.ceil(Math.sqrt(count));return {x:(index%cols-(cols-1)/2)*gap,z:Math.floor(index/cols)*gap};}
    const cols=Math.min(8,Math.max(3,Math.ceil(Math.sqrt(count)*1.35)));return {x:(index%cols-(cols-1)/2)*gap,z:Math.floor(index/cols)*gap};
  }

  selectedCombatUnits() {
    return this.selection.filter(entity => this.world.units.includes(entity) && entity.faction === 'player' && entity.type !== 'worker' && entity.alive !== false);
  }

  createArmySquad(name = '', unitsOverride = null) {
    const units = (unitsOverride || this.selectedCombatUnits()).filter(unit => unit && unit.faction === 'player' && unit.type !== 'worker' && unit.alive !== false);
    const id = `squad-${this.nextArmyGroupId++}`;
    try {
      const ordinal = [...this.armyGroups.values()].filter(group => group.level === 'squad').length + 1;
      const group = createSquadGroup(this.armyGroups, { id, name: name.trim() || `Отделение ${ordinal}`, units, formation: this.formation, createdAt: this.elapsed });
      this.armyGroupSelection.clear();
      for (const unit of units) this.armyDraftSelection.delete(unit.id);
      this.hud.toast(`${group.name}: ${units.length} бойцов.`);
      this.hud.renderSelection(); this.hud.renderCommands(); return group;
    } catch (error) { this.nextArmyGroupId--; this.hud.toast(error.message); return null; }
  }

  createArmyParentGroup(level, name = '') {
    const requiredChild = level === 'company' ? 'squad' : 'company';
    const childIds = [...this.armyGroupSelection].filter(id => this.armyGroups.get(id)?.level === requiredChild);
    const id = `${level}-${this.nextArmyGroupId++}`;
    try {
      const ordinal = [...this.armyGroups.values()].filter(group => group.level === level).length + 1;
      const group = createParentArmyGroup(this.armyGroups, { id, level, name: name.trim() || `${level === 'company' ? 'Рота' : 'Легион'} ${ordinal}`, childIds, formation: this.formation, createdAt: this.elapsed });
      this.armyGroupSelection.clear(); this.hud.toast(`${group.name} создана. Подчинённых групп: ${childIds.length}.`);
      this.hud.renderSelection(); this.hud.renderCommands(); return group;
    } catch (error) { this.nextArmyGroupId--; this.hud.toast(error.message); return null; }
  }

  getArmyGroupUnitIds(groupId, visited = new Set()) { return collectGroupUnitIds(this.armyGroups, groupId, visited); }

  selectArmyGroup(groupId) {
    const group = this.armyGroups.get(groupId); if (!group) return;
    const ids = new Set(this.getArmyGroupUnitIds(groupId));
    const members = this.world.units.filter(unit => ids.has(unit.id) && unit.alive !== false);
    if (members.length) { this.formation = group.formation || this.formation; this.select(members); this.focusSelection(); }
    else this.hud.toast('В этой группе нет боеспособных юнитов.');
  }

  toggleArmyGroupMark(groupId) {
    if (!this.armyGroups.has(groupId)) return;
    if (this.armyGroupSelection.has(groupId)) this.armyGroupSelection.delete(groupId); else this.armyGroupSelection.add(groupId);
    this.hud.renderCommands();
  }

  renameArmyGroup(groupId) {
    const group = this.armyGroups.get(groupId); if (!group) return;
    const value = window.prompt('Название подразделения', group.name);
    if (typeof value === 'string' && value.trim()) { group.name = value.trim().slice(0, 36); this.hud.renderCommands(); this.hud.toast('Название подразделения изменено.'); }
  }

  disbandArmyGroup(groupId) {
    const group = disbandArmyGroupRecord(this.armyGroups, groupId, this.world.units);
    if (!group) return;
    this.armyGroupSelection.delete(groupId);
    this.hud.toast(`${group.name}: расформировано.`); this.hud.renderCommands(); this.hud.renderSelection();
  }

  cycleArmyGroupFormation(groupId) {
    const group = this.armyGroups.get(groupId);
    if (!group) return;
    const modes = ['line', 'column', 'wedge', 'square'];
    group.formation = modes[(modes.indexOf(group.formation || 'line') + 1) % modes.length];
    this.formation = group.formation;
    const pending = [group];
    const visited = new Set();
    while (pending.length) {
      const current = pending.pop();
      if (!current || visited.has(current.id)) continue;
      visited.add(current.id);
      if (current.level === 'squad') current.formation = group.formation;
      else for (const childId of current.childIds || []) pending.push(this.armyGroups.get(childId));
    }
    const label = { line: 'линия', column: 'колонна', wedge: 'клин', square: 'каре' }[group.formation];
    this.hud.toast(`${group.name}: построение «${label}».`);
    this.hud.renderCommands();
  }

  addSelectedToArmyGroup(groupId) {
    const units = this.selectedCombatUnits();
    try {
      const count = addUnitsToSquad(this.armyGroups, groupId, units);
      this.hud.toast(`В отделение добавлено ${count} бойцов.`); this.hud.renderSelection(); this.hud.renderCommands();
    } catch (error) { this.hud.toast(error.message); }
  }

  removeSelectedFromArmyGroups() {
    const units = this.selectedCombatUnits();
    let removed = 0;
    for (const unit of units) {
      if (!unit.squadId) continue;
      if (detachUnitFromSquad(this.armyGroups, unit)) removed++;
    }
    this.hud.toast(`Из групп выведено: ${removed}.`); this.hud.renderCommands(); this.hud.renderSelection();
  }

  toggleArmyPanel(force = null) {
    this.armyPanelOpen = force == null ? !this.armyPanelOpen : Boolean(force);
    const overlay = document.getElementById('army-manager-overlay');
    overlay?.classList.toggle('hidden', !this.armyPanelOpen);
    overlay?.setAttribute('aria-hidden', String(!this.armyPanelOpen));
    if (this.armyPanelOpen) {
      this.hud.renderCommands();
      this.hud.renderArmyRoster();
    }
    this.hud.setStatus(this.armyPanelOpen ? 'Штаб армии открыт.' : 'Штаб армии закрыт.');
  }

  toggleArmyDraftUnit(unitId) {
    const unit = this.world.units.find(item => String(item.id) === String(unitId) && item.faction === 'player' && item.type !== 'worker' && item.alive !== false);
    if (!unit) return;
    if (this.armyDraftSelection.has(unit.id)) this.armyDraftSelection.delete(unit.id);
    else this.armyDraftSelection.add(unit.id);
    this.hud.renderArmyRoster();
  }

  selectArmyDraftUnits() {
    const units = this.world.units.filter(unit => this.armyDraftSelection.has(unit.id) && unit.faction === 'player' && unit.type !== 'worker' && unit.alive !== false);
    this.select(units);
    this.hud.toast(`Выбрано бойцов: ${units.length}.`);
    return units;
  }

  createArmySquadFromDraft() {
    const units = this.world.units.filter(unit => this.armyDraftSelection.has(unit.id) && unit.faction === 'player' && unit.type !== 'worker' && unit.alive !== false);
    if (!units.length) { this.hud.toast('Сначала отметьте бойцов в списке.'); return null; }
    return this.createArmySquad('', units);
  }

  selectUnitScope(unitId, scope = 'unit') {
    const unit = this.world.units.find(item => String(item.id) === String(unitId) && item.alive !== false);
    if (!unit) return;
    if (scope === 'unit') { this.select([unit]); return; }
    const group = findUnitGroupAtLevel(this.armyGroups, unit, scope);
    if (group) this.selectArmyGroup(group.id);
    else this.hud.toast(`У бойца нет группы уровня «${({squad:'отделение',company:'рота',legion:'легион'})[scope] || scope}».`);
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
  cycleFormation(){const modes=['line','column','wedge','square'];this.formation=modes[(modes.indexOf(this.formation)+1)%modes.length];for(const unit of this.selectedCombatUnits()){const squad=this.armyGroups.get(unit.squadId);if(squad)squad.formation=this.formation;}this.hud.toast(`Построение: ${{line:'линия',column:'колонна',wedge:'клин',square:'каре'}[this.formation]}.`);this.hud.renderCommands();}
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
    const bonuses = this.getResearchBonuses(attacker.factionId);
    const morale = moraleDamageMultiplier(attacker.morale ?? 100);
    const armor = (this.getResearchBonuses(target.factionId).armor || 0) + Math.max(0, Number(target.armor) || 0);
    const roleBonus = def.role === 'melee' ? (bonuses.meleeDamage || 0) : 0;
    const siegeBonus = def.role === 'siege' ? (bonuses.siegeDamage || 0) : 0;
    const attackerHeight = this.terrain.getHeight(attacker.x, attacker.z);
    const targetHeight = this.terrain.getHeight(target.x, target.z);
    const terrainContext = { mountain: attackerHeight > 8 && attackerHeight > targetHeight + 1.5, forest: this.world.resources.some(node => node.kind === 'wood' && Math.hypot(node.x-attacker.x,node.z-attacker.z) < 12) };
    const factionDamage = getFactionUnitDamageBonus(attacker.factionKey, attacker.type, target, terrainContext);
    const armorBonus = getFactionMechanic(target.factionKey, target.type === 'wall' || target.type === 'gate' ? 'wallHp' : 'heavyArmor');
    const damage=def.damage*multiplier*(underCommand?1.08:1)*morale*(1+(bonuses.damage||0)+roleBonus+siegeBonus+factionDamage)*(1-Math.min(.55,armor+armorBonus));
    if (def.range > 3) this.world.spawnProjectile(attacker, target, damage, attacker.faction, attacker.factionId);
    else { this.world.spawnImpact(target.x, target.z, attacker.faction); this.applyDamage(target, damage, attacker); }
  }

  applyDamage(target, damage, attacker) {
    target.hp -= damage;
    if (this.world.buildings.includes(target)) target.condition = target.burning ? 'burning' : (target.hp < target.maxHp * .62 ? 'damaged' : 'normal');
    this.world.updateHealth(target);
    if (target.hp <= 0) {
      const wasUnit = this.world.units.includes(target);
      if (wasUnit) {
        if (attacker?.factionId && attacker.factionId !== target.factionId) this.recordScore(attacker.factionId, 'kill');
        if (target.factionId) this.recordScore(target.factionId, 'loseUnit');
        if (attacker?.faction === 'player' && target.faction !== 'player' && Math.random() < captureChance(target, this.playerFaction)) {
          this.prisoners.push({ id: `prisoner-${target.id}`, name: target.name || UNITS[target.type]?.name || 'Пленный', type: target.type, factionId: target.factionId, hp: Math.max(1, target.hp + damage), morale: target.morale ?? 25, capturedAt: this.elapsed });
          this.hud?.toast(`${target.name || UNITS[target.type]?.name || 'Боец'} взят в плен.`);
        }
        if (attacker && attacker.factionId && attacker.factionId !== target.factionId) attacker.experience = Math.min(100, (attacker.experience || 0) + 2.5);
        const collapsedGroups = handleArmyCommanderLoss(this.armyGroups, target, this.world.units);
        if (target.squadId) { const squad = this.armyGroups.get(target.squadId); if (squad) { squad.unitIds = squad.unitIds.filter(id => id !== target.id); if (squad.commanderId === target.id) squad.commanderId = null; if (!squad.unitIds.length) this.disbandArmyGroup(squad.id); } }
        if (collapsedGroups.length) this.hud?.toast(`Командир выбыл: расформировано подразделений ${collapsedGroups.map(group => group.name).join(', ')}.`);
        if (target.faction !== 'player' && attacker?.faction === 'player') {
          const hour = this.clockHour();
          this.achievements.record('enemyUnitDefeated', { isNight: hour < 5.7 || hour > 19.1 }, this.achievementContext());
        }
        this.world.removeUnit(target);
        this.selection = this.selection.filter(e => e !== target);
      } else if (this.world.buildings.includes(target)) {
        const isTown = target.type === 'town', isPlayer = target.faction === 'player';
        if (attacker?.factionId && attacker.factionId !== target.factionId) this.recordScore(attacker.factionId, isTown ? 'capture' : 'destroyBuilding');
        if (target.factionId) this.recordScore(target.factionId, 'loseBuilding');
        if (!isPlayer && attacker?.faction === 'player') {
          this.achievements.record('enemyBuildingDestroyed', { type: target.type }, this.achievementContext());
          const loot = this.world.getAIStock(target.factionId);
          for (const key of ['food','wood','stone','gold']) { const amount = Math.floor(Math.max(0, loot[key] || 0) * .04); this.resources[key] = (this.resources[key] || 0) + amount; loot[key] = Math.max(0, (loot[key] || 0) - amount); }
        }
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
        this.applyDamage(p.target, p.damage, { faction: p.faction, factionId: p.factionId });
        this.scene.remove(p.mesh); this.world.projectiles = this.world.projectiles.filter(x => x !== p);
      } else p.mesh.position.add(dir.normalize().multiplyScalar(p.speed * dt));
    }
  }

  isHostile(left, right) {
    const leftId = typeof left === 'string' ? left : left?.factionId || (left?.faction === 'player' ? this.playerFaction : left?.faction);
    const rightId = typeof right === 'string' ? right : right?.factionId || (right?.faction === 'player' ? this.playerFaction : right?.faction);
    if (leftId && rightId && this.diplomacy) return areDiplomaticEnemies(this.diplomacy, leftId, rightId);
    return areFactionsHostile(left, right);
  }

  findHostileFor(unit, radius, includeBuildings = false) {
    // Visit nearby spatial buckets directly. The previous filter→map→sort chain
    // allocated several arrays for every unit think, even when no enemy was present.
    const radiusSq = radius * radius;
    const unitCell = this.unitSpatialCell;
    const ux = Math.floor(unit.x / unitCell), uz = Math.floor(unit.z / unitCell);
    const unitSpan = Math.ceil(radius / unitCell) + 1;
    let best = null, bestScore = Infinity;
    const consider = (candidate, isBuilding = false) => {
      if (!candidate || candidate === unit) return;
      if (isBuilding ? !(candidate.hp > 0) : !candidate.alive) return;
      if (!this.isHostile(unit, candidate)) return;
      const dx = candidate.x - unit.x, dz = candidate.z - unit.z;
      const distanceSq = dx * dx + dz * dz;
      if (distanceSq > radiusSq) return;
      const distance = Math.sqrt(distanceSq);
      const score = scoreCombatTarget(unit, candidate, distance, isBuilding);
      if (score < bestScore) { bestScore = score; best = candidate; }
    };
    for (let dz = -unitSpan; dz <= unitSpan; dz++) {
      for (let dx = -unitSpan; dx <= unitSpan; dx++) {
        const bucket = this.unitSpatialGrid.get(`${ux + dx},${uz + dz}`);
        if (bucket) for (const candidate of bucket) consider(candidate, false);
      }
    }
    if (includeBuildings) {
      const cell = this.buildingSpatialCell;
      const bx = Math.floor(unit.x / cell), bz = Math.floor(unit.z / cell);
      const span = Math.ceil(radius / cell) + 1;
      for (let dz = -span; dz <= span; dz++) {
        for (let dx = -span; dx <= span; dx++) {
          const bucket = this.buildingSpatialGrid.get(`${bx + dx},${bz + dz}`);
          if (bucket) for (const candidate of bucket) consider(candidate, true);
        }
      }
    }
    return best;
  }

  playerAutoDefend(u) {
    if (['medic','monk','musician'].includes(u.type)) return;
    if (u.type === 'worker' || !['idle','patrol'].includes(u.order.type) || this.stance === 'passive') return;
    const radius=this.stance==='aggressive'?16:8.5;
    const threat=this.findHostileFor(u,radius,false);
    if(threat)u.order={type:'attack',target:threat,resumeOrder:u.order.type==='patrol'?{...u.order}:null};
  }

  enemyThink(u) {
    if (['medic','monk','musician'].includes(u.type)) { u.order = u.order?.type === 'move' ? u.order : { type: 'idle' }; return; }
    const order = u.order || { type: 'idle' };
    const aiState = this.world.getAIState(u.factionId);
    const profile = aiState.profile || getAIDifficulty(u.aiDifficulty);
    const personality = aiState.personality || 'balanced';

    // Detect blocked movement and invalidate stale routes before a unit gets stuck forever.
    const last = u._aiSample || { x: u.x, z: u.z, at: this.elapsed };
    const sampleDt = Math.max(.05, this.elapsed - last.at);
    const moved = Math.hypot(u.x - last.x, u.z - last.z);
    const destinationDistance = isMovementOrder(order.type) && Number.isFinite(order.x) && Number.isFinite(order.z)
      ? Math.hypot(order.x - u.x, order.z - u.z) : 0;
    if (isMovementOrder(order.type) && destinationDistance > 6 && moved < .24) u._aiStuckTime = (u._aiStuckTime || 0) + sampleDt;
    else u._aiStuckTime = Math.max(0, (u._aiStuckTime || 0) - sampleDt * 2.2);
    u._aiSample = { x: u.x, z: u.z, at: this.elapsed };

    if (order.type === 'attack' && this.entityAlive(order.target) && this.isHostile(u, order.target)) {
      // Local combat is sticky enough to finish a fight, but not so sticky that a
      // unit keeps chasing a target that has dragged it far outside its sector.
      const targetDistance = Math.hypot(order.target.x - u.x, order.target.z - u.z);
      if (targetDistance < 92 && (u._aiStuckTime || 0) < 4.5) return;
      u.order = order.resumeOrder || { type: 'idle' };
    } else if (order.type === 'attack') {
      u.order = order.resumeOrder || { type: 'idle' };
    }

    if (u._aiStuckTime > 3.2) {
      u._navPath = null;
      u._navPathIndex = 0;
      u._navBlocked = 1.2;
      u._lastPathQueryAt = 0;
      if (u.order.type === 'attackMove') {
        const nearbyTarget = this.findHostileFor(u, 28, true);
        if (nearbyTarget) u.order.target = nearbyTarget;
        else {
          const alternative = this.nearestHostileTown(u, personality);
          if (alternative) {
            u.order.x = alternative.x;
            u.order.z = alternative.z;
            u.order.target = null;
            aiState.targetFactionId = alternative.factionId;
            aiState.targetTownId = alternative.id;
          } else u.order = { type: 'idle' };
        }
      } else if (u.order.type === 'move' || u.order.type === 'patrol' || u.order.type === 'attackMove') {
        const prior = { ...u.order };
        const dx = prior.x - u.x, dz = prior.z - u.z, baseAngle = Math.atan2(dz, dx);
        const candidates = [Math.PI/2, -Math.PI/2, Math.PI/3, -Math.PI/3, Math.PI*.72, -Math.PI*.72, 0];
        let detour = null, bestCost = Infinity;
        for (const turn of candidates) {
          const angle = baseAngle + turn;
          const distance = 12 + ((u.id * 7) % 9);
          const candidate = this.terrain.nearestWalkable(u.x + Math.cos(angle)*distance, u.z + Math.sin(angle)*distance);
          if (!this.canOccupyUnitPosition(u,candidate.x,candidate.z)) continue;
          const cost = Math.hypot(prior.x-candidate.x, prior.z-candidate.z) + Math.abs(this.terrain.getHeight(candidate.x,candidate.z)-this.terrain.getHeight(u.x,u.z))*2;
          if (cost < bestCost) { bestCost=cost; detour=candidate; }
        }
        if (detour) u.order = { type:'move', x:detour.x, z:detour.z, aiRecovery:true, resumeOrder:prior };
        else { const alternate=this.terrain.nearestWalkable(prior.x,prior.z); u.order={type:'move',x:alternate.x,z:alternate.z,aiRecovery:true,resumeOrder:prior}; }
        u._navPath=null; u._navPathIndex=0; u._navBlocked=0; u._lastPathQueryAt=0;
      }
      u._aiStuckTime = 0;
    }

    const currentOrder = u.order || { type: 'idle' };
    if (currentOrder.aiRecovery && Math.hypot(currentOrder.x-u.x,currentOrder.z-u.z)<2.5) {
      u.order = currentOrder.resumeOrder || { type:'idle' }; u._navPath=null; return;
    }
    if (currentOrder.type === 'attackMove') {
      if (this.entityAlive(currentOrder.target) && this.isHostile(u, currentOrder.target)) return;
      currentOrder.target = null;
      const scanRange = u.type === 'archer' || u.type === 'crossbowman' || u.type === 'horseArcher' ? 26 : 19;
      const acquired = this.findHostileFor(u, scanRange, true);
      if (acquired) currentOrder.target = acquired;
      // Keep moving toward the strategic objective when there is no local contact.
      return;
    }

    const threatRange = (u.aiRole === 'raider' ? 21 : (u.type === 'archer' || u.type === 'crossbowman' ? 16 : 13)) * (profile.attackRange / 10);
    const threat = this.findHostileFor(u, threatRange, true);
    if (threat) {
      u.order = { type: 'attack', target: threat, resumeOrder: ['move','patrol'].includes(currentOrder.type) ? { ...currentOrder } : null };
      return;
    }

    if (u.aiRole === 'alliedSupport') {
      if ((u.supportUntil || 0) <= this.elapsed) {
        u.aiRole = 'guard'; u.supportDestination = null;
        const homePoint = u.homeBase || this.world.startByFaction.get(u.factionId);
        if (homePoint) u.order = { type: 'move', x: homePoint.x, z: homePoint.z }; else u.order = { type: 'idle' };
        return;
      }
      const destination = u.supportDestination;
      if (destination && Math.hypot(destination.x - u.x, destination.z - u.z) > 5) {
        if (u.order.type !== 'move') u.order = { type: 'move', x: destination.x, z: destination.z };
      } else u.order = { type: 'hold' };
      return;
    }
    const home = u.homeBase || this.world.startByFaction.get(u.factionId) || this.world.enemyStart;
    if (u.aiRole === 'raider' && currentOrder.type === 'idle') {
      const targetTown = this.nearestHostileTown(u, personality);
      if (targetTown) u.order = { type: 'attackMove', x: targetTown.x, z: targetTown.z, target: null };
    } else if (u.aiRole !== 'raider' && currentOrder.type === 'idle' && home
      && Math.hypot(u.x - home.x, u.z - home.z) > 46) {
      u.order = { type: 'move', x: home.x, z: home.z };
    }
  }

  nearestHostileTown(entity, personality = 'balanced') {
    const origin = entity?.homeBase || entity;
    const candidates = this.world.buildings.filter(building => building.type === 'town' && building.hp > 0 && building.factionId !== entity.factionId);
    return chooseStrategicTown(origin, entity.factionId, candidates, this.world.buildings, this.world.units, personality);
  }

  findAIFortificationSpot(town, slot, factionId) {
    const rival = this.world.buildings.filter(building => building.type==='town' && building.hp>0 && building.factionId!==factionId)
      .sort((a,b)=>Math.hypot(a.x-town.x,a.z-town.z)-Math.hypot(b.x-town.x,b.z-town.z))[0];
    const angle = rival ? Math.atan2(rival.z-town.z,rival.x-town.x) : (this.world.opponentFactions.indexOf(factionId)||0)*2.399963;
    const frontX=Math.cos(angle),frontZ=Math.sin(angle),sideX=-frontZ,sideZ=frontX;
    const offsets=[-13.2,-6.6,0,6.6,13.2];
    const radius=27;
    const desiredX=town.x+frontX*radius+sideX*offsets[slot];
    const desiredZ=town.z+frontZ*radius+sideZ*offsets[slot];
    const point=this.terrain.nearestWalkable(desiredX,desiredZ);
    if(this.terrain.isWater(point.x,point.z)||Math.hypot(point.x-town.x,point.z-town.z)<20)return null;
    const type=slot===2?'gate':'wall';
    const ownBlock=this.world.buildings.some(building=>building.factionId===factionId && !['road','bridge'].includes(building.type)
      && Math.hypot(building.x-point.x,building.z-point.z)<(building.radius+(BUILDINGS[type].size||2.1)*.45+1.2));
    if(ownBlock)return null;
    const slope=this.terrain.getFootprintStats(point.x,point.z,(BUILDINGS[type].size||2.1)*.3,angle+Math.PI/2,3);
    if(!slope||slope.blocked||slope.heightRange>1.8)return null;
    return { ...point, rotation:angle+Math.PI/2 };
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
    const allUnits = this.world.units;
    const allBuildings = this.world.buildings;
    const unitsByFaction = new Map();
    const buildingsByFaction = new Map();
    for (const unit of allUnits) {
      if (!unit.alive || !unit.factionId) continue;
      if (!unitsByFaction.has(unit.factionId)) unitsByFaction.set(unit.factionId, []);
      unitsByFaction.get(unit.factionId).push(unit);
    }
    for (const building of allBuildings) {
      if (!building.factionId) continue;
      if (!buildingsByFaction.has(building.factionId)) buildingsByFaction.set(building.factionId, []);
      buildingsByFaction.get(building.factionId).push(building);
    }

    for (const ai of this.world.aiByFaction.values()) {
      try {
        const factionId = ai.factionId;
        const profile = ai.profile || getAIDifficulty(ai.difficulty);
        const basePersonality = ai.personality || { id: 'balanced', aggression: 1, economy: 1, reserve: .24, attackTempo: 1, workerBias: 1 };
        const ownUnits = unitsByFaction.get(factionId) || [];
        const ownBuildings = buildingsByFaction.get(factionId) || [];
        const ownWorkers = ownUnits.filter(unit => unit.type === 'worker');
        const ownCombat = ownUnits.filter(unit => unit.type !== 'worker');
        const town = ownBuildings.find(building => building.type === 'town' && building.hp > 0);
        if (!town) { ai.phase = 'eliminated'; continue; }
        // Build the hostile combat roster once per faction tick and reuse it for
        // threat pressure and counter-unit recruitment instead of scanning all units twice.
        const hostileUnits = allUnits.filter(unit => unit.alive && unit.type !== 'worker'
          && unit.factionId !== factionId && this.isHostile({ faction: 'enemy', factionId }, unit));
        if (!town.specialization || town.specialization === 'balanced') {
          town.specialization = getAISpecialization(basePersonality.id);
        }
        const barracks = ownBuildings.filter(building => building.type === 'barracks' && building.complete);
        const archery = ownBuildings.find(building => building.type === 'archery' && building.complete);
        const stable = ownBuildings.find(building => (building.type === 'stable' || building.type === 'cavalry') && building.complete);
        const smithy = ownBuildings.find(building => building.type === 'smithy' && building.complete);
        const workshop = ownBuildings.find(building => building.type === 'workshop' && building.complete);
        const temple = ownBuildings.find(building => building.type === 'temple' && building.complete);
        const infirmary = ownBuildings.find(building => building.type === 'infirmary' && building.complete);
        const inProgressBuildings = ownBuildings.filter(building => !building.complete);
        const queuedBuildings = inProgressBuildings.length;
        const queuedUnits = ownBuildings.flatMap(building => building.queue.map(item => item.type));
        const stock = ai.stock;
        const combat = ownCombat.length;
        const queuedCount = queuedUnits.length;
        let nearbyThreats = 0;
        for (const unit of hostileUnits) {
          const dx = unit.x - town.x, dz = unit.z - town.z;
          if (dx * dx + dz * dz < 13225) nearbyThreats++;
        }
        const scoreRow = this.scores.get(factionId);
        const currentScore = scoreRow?.total || 0;
        const rivalScores = [...this.scores.entries()].filter(([id])=>id!==factionId).map(([,row])=>row.total||0);
        const scoreLead = currentScore - (rivalScores.length ? Math.max(...rivalScores) : 0);
        const idleSeconds = Math.max(0,this.elapsed-(scoreRow?.lastActionAt||0));
        ai.strategyTimer = (ai.strategyTimer ?? 0) - 1;
        if (!ai.strategy || ai.strategyTimer <= 0) {
          const chosen = chooseAdaptiveStrategy({ current: ai.strategy, history: ai.strategyHistory || [], stock, workers: ownWorkers.length, combat, threats: nearbyThreats,
            waterAccess: this.hasWaterAccess(town.x, town.z, 100), navalFaction: ['venice','genoa','kamakura','norway','pirates'].includes(ai.factionKey), economyNeed: Math.max(0, 220-(stock.food||0))/220,
            score:currentScore,scoreLead,idleSeconds });
          ai.strategy = chosen; ai.strategyHistory = [...(ai.strategyHistory || []), chosen].slice(-5); ai.strategyTimer = 42 + (Math.abs(String(factionId).length * 11 + Math.floor(this.elapsed)) % 27);
          ai.lastStrategyScore = currentScore;
        }
        const personality = getStrategyTraits(ai.strategy, basePersonality.id);
        if (idleSeconds > 48 && this.elapsed - (ai.lastRecoveryAt || -Infinity) > 32) {
          for (const worker of ownWorkers) {
            const order=worker.order||{};
            const staleTarget=(order.type==='gather'&&(!order.target||order.target.amount<=0))
              || (['build','upgrade','repair','farm'].includes(order.type)&&(!order.target||order.target.hp<=0||order.target.complete&&order.type==='build'));
            const stuck=(worker._aiStuckTime||0)>2.2;
            if(staleTarget||stuck){worker.order={type:'idle'};worker._navPath=null;worker._navPathIndex=0;worker._aiStuckTime=0;}
          }
          ai.buildTimer=0;ai.recruitTimer=0;ai.workerTimer=0;ai.strategyTimer=0;
          ai.lastRecoveryAt=this.elapsed;ai.recoveryCount=(ai.recoveryCount||0)+1;
          if(ai.phase==='attack'&&!ownCombat.some(unit=>unit.aiRole==='raider'&&unit.order?.type==='attackMove'))ai.phase='muster';
        }
        if (idleSeconds > 65 && this.elapsed - (ai.lastScorePenaltyAt || -Infinity) >= 55) {
          this.recordScore(factionId, 'idle'); ai.lastScorePenaltyAt = this.elapsed;
        }

        // Independent resource ledgers; passive trickle is intentionally small so workers matter.
        stock.food += .18 * profile.income * personality.economy;
        stock.wood += .10 * profile.income * personality.economy;
        stock.stone += .055 * profile.income * personality.economy;
        stock.gold += .025 * profile.income * personality.economy;
        stock.iron = (stock.iron || 0) + .008 * profile.income;
        stock.coal = (stock.coal || 0) + .004 * profile.income;
        const instituteCount = ownBuildings.filter(building => building.type === 'institute' && building.complete).length;
        const researchState = this.researchStates.get(factionId);
        if (researchState && researchState.active.length < instituteCount) {
          const techId = chooseAIResearch(researchState, stock, instituteCount, personality.id === 'economist' ? ['improvedPlough','forestry','quarrying','logistics'] : personality.id === 'opportunist' || personality.id === 'aggressor' ? ['tactics','metallurgy','siegeCraft','logistics'] : ['forestry','improvedPlough','logistics','tactics']);
          if (techId) { const started = startTechnologyResearch(researchState, techId, stock, instituteCount); if (started.ok) { const task = researchState.active.at(-1); task.duration *= 1 - getFactionMechanic(ai.factionKey, 'researchSpeed'); } }
        }

        // Recruit one planned unit at a time. Composition reacts to enemy cavalry/heavy/ranged units.
        ai.recruitTimer = (ai.recruitTimer ?? 0) - 1;
        const armyLimit = profile.unitCap;
        if (barracks.length && combat + queuedCount < armyLimit && ai.recruitTimer <= 0) {
          const type = chooseRecruitment({
            ownUnits: ownCombat,
            enemyUnits: hostileUnits,
            queuedTypes: queuedUnits,
            stock,
            available: { archery: !!archery, stable: !!stable, smithy: !!smithy, workshop: !!workshop, temple: !!temple, infirmary: !!infirmary, port: ownBuildings.some(b=>b.type==='port'&&b.complete), shipyard: ownBuildings.some(b=>b.type==='shipyard'&&b.complete), waterAccess: this.hasWaterAccess(town.x,town.z,100) },
            factionKey: ai.factionKey
          });
          if (type && spendStock(stock, getFactionAdjustedCost(ai.factionKey, UNITS[type].cost, 'unit', type))) {
            const producer = ['archer','crossbowman'].includes(type) && archery ? archery
              : ['lightCavalry','heavyCavalry','horseArcher'].includes(type) && stable ? stable
              : type === 'catapult' && workshop ? workshop
              : type === 'musician' && temple ? temple
              : type === 'medic' && infirmary ? infirmary
              : ['tradeShip','transportShip'].includes(type) ? ownBuildings.find(b=>b.type==='port'&&b.complete)
              : type === 'warGalley' ? ownBuildings.find(b=>b.type==='shipyard'&&b.complete)
              : barracks[(ai.waveNumber || 0) % barracks.length];
            const trainTime = Math.max(5, (UNITS[type].trainTime || 10) * profile.recruitFactor);
            if (producer && producer.queue.length < 4) {
              producer.queue.push({ type, left: trainTime, total: trainTime });
              ai.waveNumber = (ai.waveNumber || 0) + 1;
            }
          }
          ai.recruitTimer = Math.max(2.5, 4.2 * profile.recruitFactor);
        }

        // Expand the population deliberately, constrained by housing and food reserves.
        const houses = ownBuildings.filter(building => building.type === 'house').length;
        const populationCap = 15 + houses * 6;
        const desiredWorkers = Math.min(Math.max(12, Math.round((14 + houses * 1.35) * personality.workerBias)), Math.max(12, profile.unitCap * .34), populationCap - 2);
        ai.workerTimer = (ai.workerTimer ?? 0) - 1;
        if (ownWorkers.length < desiredWorkers && ownWorkers.length < populationCap && stock.food >= 68 && ai.workerTimer <= 0) {
          stock.food -= 35;
          const worker = this.world.createUnit('worker', town.x + 7 + (ownWorkers.length % 3) * 1.8, town.z + 7 + (ownWorkers.length % 4) * 1.8, 'enemy', factionId);
          worker.order = { type: 'idle' };
          ownUnits.push(worker);
          ai.workerTimer = 8 + Math.max(0, ownWorkers.length - 12) * .28;
        }

        // Reassign idle or exhausted workers according to live shortages and job quotas.
        this.assignAIWorkerJobs(ai, town, ownUnits, ownBuildings, stock);

        // Settlements develop a small defensive front rather than leaving every town open.
        // Four wall segments and a central gate are placed over time; this is deliberately
        // paced so fortifications do not starve farms, housing, or recruitment of resources.
        ai.fortificationTimer = (ai.fortificationTimer ?? (38 + (this.world.opponentFactions.indexOf(factionId)%4)*7)) - 1;
        const fortifications = ownBuildings.filter(building => ['wall','gate'].includes(building.type));
        const fortificationSlots = new Set(fortifications.map(building => building.fortificationSlot).filter(Number.isInteger));
        const fortificationPlan = [{slot:2,type:'gate'},{slot:0,type:'wall'},{slot:1,type:'wall'},{slot:3,type:'wall'},{slot:4,type:'wall'}];
        const nextFortification = fortificationPlan.find(item => !fortificationSlots.has(item.slot));
        if (combat >= 8 && nextFortification && ai.fortificationTimer <= 0 && queuedBuildings < 3) {
          const point = this.findAIFortificationSpot(town, nextFortification.slot, factionId);
          const type = nextFortification.type;
          const cost = getFactionAdjustedCost(ai.factionKey, BUILDINGS[type].cost, 'building');
          const builder = ownWorkers.filter(worker => !['build','upgrade','repair'].includes(worker.order?.type))
            .sort((a,b)=>Math.hypot(a.x-town.x,a.z-town.z)-Math.hypot(b.x-town.x,b.z-town.z))[0];
          if (point && builder && spendStock(stock,cost)) {
            const wall = this.world.createBuilding(type,point.x,point.z,'enemy',false,factionId);
            wall.fortificationSlot = nextFortification.slot;
            wall.mesh.rotation.y = point.rotation;
            builder.order = { type:'build', target:wall };
            ai.fortificationTimer = 52 + (this.world.opponentFactions.indexOf(factionId)%3)*9;
          } else ai.fortificationTimer = 20;
        }

        // Adaptive settlement plan: food, housing, and extraction come before prestige buildings.
        const pendingTypes = inProgressBuildings.map(building => building.type);
        ai.buildTimer = (ai.buildTimer ?? 20) - 1;
        if (ai.buildTimer <= 0 && queuedBuildings < 3) {
          const buildType = chooseAIBuilding({
            buildings: ownBuildings,
            workers: ownWorkers.length,
            combat,
            stock,
            queued: queuedBuildings,
            inProgressTypes: pendingTypes,
            personality, strategy: ai.strategy,
            waterAccess: this.hasWaterAccess(town.x, town.z, 100),
            medicineNeed: ownUnits.some(unit => unit.sick),
            factionKey: ai.factionKey
          });
          const cost = buildType ? getFactionAdjustedCost(ai.factionKey, BUILDINGS[buildType]?.cost, 'building') : null;
          if (buildType && cost && canAffordStock(stock, cost)) {
            const spot = this.findAIBuildSpot(town, buildType, factionId);
            if (spot && spendStock(stock, cost)) {
              const newBuilding = this.world.createBuilding(buildType, spot.x, spot.z, 'enemy', false, factionId);
              const builderCount = ['house','farm','livestock','storehouse'].includes(buildType) ? 1 : 2;
              const builders = ownUnits.filter(unit => unit.type === 'worker' && unit.alive && unit.order?.type !== 'build')
                .sort((a, b) => Math.hypot(a.x-newBuilding.x,a.z-newBuilding.z)-Math.hypot(b.x-newBuilding.x,b.z-newBuilding.z))
                .slice(0, builderCount);
              for (const builder of builders) builder.order = { type: 'build', target: newBuilding };
              ai.buildTimer = ['house','farm','livestock'].includes(buildType) ? 18 : 28;
            } else ai.buildTimer = 12;
          } else ai.buildTimer = 13;
        }

        // The smithy re-equips a small number of veterans; armour adds protection but no speed penalty.
        ai.armoryTimer = (ai.armoryTimer ?? 46) - 1;
        if (smithy && ai.armoryTimer <= 0) {
          const candidate = ownCombat.filter(unit => (unit.armorTier || 'clothing') === 'clothing' && unit.experience >= 4).sort((a,b)=>(b.experience||0)-(a.experience||0))[0];
          if (candidate && (stock.leather || 0) >= 8 && (stock.gold || 0) >= 3) {
            stock.leather -= 8; stock.gold -= 3; candidate.armorTier = 'leather'; candidate.armor = ARMOR_TIERS.leather.armor;
          }
          ai.armoryTimer = 36;
        }

        // AI periodically upgrades core structures to stone when the economy can support it.
        ai.upgradeTimer = (ai.upgradeTimer ?? 38) - 1;
        if (ai.upgradeTimer <= 0 && (stock.wood || 0) >= 170 && (stock.stone || 0) >= 150 && (stock.gold || 0) >= 35) {
          const upgradeTarget = ownBuildings.find(building => ['house', 'storehouse', 'market', 'barracks'].includes(building.type)
            && building.complete && !building.upgraded && !building.upgrade);
          const builder = ownWorkers.find(worker => ['idle', 'farm', 'gather'].includes(worker.order?.type));
          if (upgradeTarget && builder) {
            stock.wood -= 45; stock.stone -= 55; stock.gold -= 14;
            upgradeTarget.upgrade = { left: 24, total: 24, progress: 0 };
            builder.order = { type: 'upgrade', target: upgradeTarget };
          }
          ai.upgradeTimer = 52;
        }

        // Threat response: select the nearest hostile contact in one pass, then send
        // only the closest defenders needed to handle the raid. The rest keep their orders.
        let hostileNearHomeCount = 0;
        let nearestThreat = null;
        let nearestThreatDistanceSq = Infinity;
        for (const unit of hostileUnits) {
          const dx = unit.x - town.x, dz = unit.z - town.z;
          const distanceSq = dx * dx + dz * dz;
          if (distanceSq > 11025) continue;
          hostileNearHomeCount++;
          if (distanceSq < nearestThreatDistanceSq) {
            nearestThreatDistanceSq = distanceSq;
            nearestThreat = unit;
          }
        }
        if (nearestThreat) {
          ai.phase = 'defend';
          ai.lastThreatAt = this.elapsed;
          const responseCount = Math.min(ownCombat.length, Math.max(3, Math.ceil(hostileNearHomeCount * 1.2)));
          const selectedResponders = new Set();
          for (let i = 0; i < responseCount; i++) {
            let nearest = null;
            let nearestDistanceSq = Infinity;
            for (const candidate of ownCombat) {
              if (selectedResponders.has(candidate)) continue;
              const dx = candidate.x - town.x, dz = candidate.z - town.z;
              const distanceSq = dx * dx + dz * dz;
              if (distanceSq < nearestDistanceSq) { nearestDistanceSq = distanceSq; nearest = candidate; }
            }
            if (!nearest) break;
            selectedResponders.add(nearest);
            if (nearest.order?.type === 'attack' && this.entityAlive(nearest.order.target) && this.isHostile(nearest, nearest.order.target)) continue;
            nearest.aiRole = 'guard';
            nearest.order = { type: 'attack', target: nearestThreat, resumeOrder: { type: 'idle' } };
          }
        } else if (ai.phase === 'defend' && this.elapsed - (ai.lastThreatAt || 0) > 8) {
          ai.phase = 'muster';
          for (const unit of ownCombat) {
            if (unit.order?.type === 'attack' && !this.entityAlive(unit.order.target)) unit.order = { type: 'idle' };
          }
        }

        // Choose targets by distance, garrison strength, fortifications and whether an enemy
        // capital is already under pressure. Keep the current living objective to avoid indecision.
        const previousTargetTownId = ai.targetTownId;
        const hostileTowns = allBuildings.filter(building => building.type === 'town' && building.hp > 0 && this.isHostile({ faction: 'enemy', factionId }, building));
        let targetTown = hostileTowns.find(building => building.id === ai.targetTownId) || null;
        const targetReviewDue = this.elapsed >= (ai.nextTargetReviewAt || 0);
        if (!targetTown || targetReviewDue) {
          const bestAlternative = chooseStrategicTown(town, factionId, hostileTowns, allBuildings, allUnits, personality);
          if (!targetTown) targetTown = bestAlternative;
          else if (bestAlternative && bestAlternative !== targetTown) {
            const currentScore = scoreStrategicTown(town, targetTown, allBuildings, allUnits, factionId, personality);
            const alternativeScore = scoreStrategicTown(town, bestAlternative, allBuildings, allUnits, factionId, personality);
            // Retarget only for a meaningful tactical improvement to avoid constant flipping.
            if (alternativeScore + 28 < currentScore) targetTown = bestAlternative;
          }
          ai.nextTargetReviewAt = this.elapsed + 24 + (this.world.opponentFactions.indexOf(factionId) % 4) * 5;
        }
        if (targetTown) {
          ai.targetTownId = targetTown.id;
          ai.targetFactionId = targetTown.factionId;
        }
        if (targetTown && previousTargetTownId && previousTargetTownId !== targetTown.id) {
          for (const unit of ownCombat) {
            if (unit.aiRole === 'raider' && unit.order?.type === 'attackMove') {
              unit.order.x = targetTown.x; unit.order.z = targetTown.z; unit.order.target = null; unit.order.objectiveId = targetTown.id;
              unit._navPath = null; unit._navPathIndex = 0;
            }
          }
        }

        const reserveCount = Math.min(combat, Math.ceil(combat * personality.reserve));
        const sortedHome = ownCombat.slice().sort((a, b) => Math.hypot(a.x-town.x,a.z-town.z)-Math.hypot(b.x-town.x,b.z-town.z));
        const reserveUnits = new Set(sortedHome.slice(0, reserveCount));
        const expeditionForce = ownCombat.filter(unit => !reserveUnits.has(unit) && unit.type !== 'worker');
        const raiders = ownCombat.filter(unit => unit.aiRole === 'raider' && unit.order?.type === 'attackMove');
        const minForce = ai.difficulty === 'easy' ? 6 : ai.difficulty === 'expert' ? 5 : 7;
        ai.waveTimer -= 1;

        // Compare the expedition against the target's actual nearby garrison and fortifications.
        // Pressure from another attacking faction creates an opportunity to join the siege.
        let targetDefenseStrength = 0;
        let targetUnderPressure = false;
        const targetHealthRatio = targetTown ? Math.max(0, targetTown.hp / Math.max(1, targetTown.maxHp || targetTown.hp)) : 1;
        if (targetTown) {
          const targetGarrison = [];
          for (const unit of allUnits) {
            if (!unit.alive || unit.type === 'worker' || unit.factionId !== targetTown.factionId) continue;
            const dx = unit.x - targetTown.x, dz = unit.z - targetTown.z;
            if (dx * dx + dz * dz <= 10000) targetGarrison.push(unit);
          }
          targetDefenseStrength = estimateArmyStrength(targetGarrison);
          for (const building of allBuildings) {
            if (building.factionId !== targetTown.factionId || building.complete === false || building.hp <= 0) continue;
            const dx = building.x - targetTown.x, dz = building.z - targetTown.z;
            if (dx * dx + dz * dz > 12100) continue;
            if (building.type === 'castle') targetDefenseStrength += 54;
            else if (building.type === 'tower') targetDefenseStrength += 22;
            else if (building.type === 'gate') targetDefenseStrength += 10;
            else if (building.type === 'wall') targetDefenseStrength += 6;
          }
          for (const unit of hostileUnits) {
            if (unit.factionId === targetTown.factionId) continue;
            const dx = unit.x - targetTown.x, dz = unit.z - targetTown.z;
            if (dx * dx + dz * dz <= 8100) { targetUnderPressure = true; break; }
          }
        }

        // If a raid has completed or its target was destroyed, pull surviving raiders back to muster.
        const targetStillAlive = targetTown && targetTown.hp > 0;
        if (!targetStillAlive && raiders.length) {
          for (const unit of raiders) {
            unit.aiRole = 'guard';
            unit.order = { type: 'move', x: town.x, z: town.z };
          }
          ai.phase = 'muster';
        }

        if (ai.phase !== 'defend' && shouldLaunchAttack({
          combat: combat,
          reserve: reserveCount,
          waveTimer: ai.waveTimer,
          targetAvailable: !!targetTown,
          trainingMode: this.config.trainingMode,
          personality,
          minForce,
          forceStrength: estimateArmyStrength(expeditionForce),
          enemyStrength: targetDefenseStrength,
          enemyUnderPressure: targetUnderPressure,
          targetHealthRatio
        })) {
          // Preserve a home reserve and commit only when the expedition can reasonably
          // challenge the destination. Individual units still acquire nearby targets en route.
          const force = expeditionForce;
          for (const unit of force) {
            unit.aiRole = 'raider';
            unit.order = { type: 'attackMove', x: targetTown.x, z: targetTown.z, target: null, objectiveId: targetTown.id };
            unit._navPath = null;
            unit._aiStuckTime = 0;
          }
          if (force.length) {
            ai.phase = 'attack';
            ai.waveTimer = profile.waveSeconds * personality.attackTempo;
            ai.lastOrder = this.elapsed;
            ai.lastWaveSize = force.length;
          }
        } else if (ai.phase !== 'defend' && !raiders.length) {
          ai.phase = 'muster';
        }
      } catch (error) {
        console.warn(`AI ${ai.factionId} strategy recovered:`, error);
      }
    }
  }

  assignAIWorkerJobs(ai, town, ownUnits, ownBuildings, stock) {
    const workers = ownUnits.filter(unit => unit.type === 'worker' && unit.alive);
    const farms = ownBuildings.filter(building => ['farm','livestock','fishingHut','herbGarden','saltworks','slaughterhouse','mine','quarry','sawmill'].includes(building.type) && building.complete);
    const targets = getWorkerTargets(stock, workers.length, farms.length);
    const jobs = { wood: 0, stone: 0, gold: 0, iron: 0, coal: 0, food: 0, farm: 0 };
    for (const worker of workers) {
      const order = worker.order || {};
      if (order.type === 'farm' && farms.includes(order.target)) jobs.farm++;
      else if (order.type === 'gather' && order.target?.amount > 0 && jobs[order.target.kind] !== undefined) jobs[order.target.kind]++;
    }
    const resourcesByKind = new Map();
    for (const resource of this.world.resources) {
      if (resource.amount <= 0 || Math.hypot(resource.x-town.x, resource.z-town.z) > 175) continue;
      if (!resourcesByKind.has(resource.kind)) resourcesByKind.set(resource.kind, []);
      resourcesByKind.get(resource.kind).push(resource);
    }
    for (const values of resourcesByKind.values()) values.sort((a,b)=>Math.hypot(a.x-town.x,a.z-town.z)-Math.hypot(b.x-town.x,b.z-town.z));
    for (const worker of workers) {
      const order = worker.order || { type: 'idle' };
      const invalid = (order.type === 'gather' && (!order.target || order.target.amount <= 0))
        || (order.type === 'farm' && (!order.target || !order.target.complete));
      const currentJob = order.type === 'farm' ? 'farm' : order.type === 'gather' ? order.target?.kind : null;
      const choices = Object.entries(targets).map(([job, desired]) => ({ job, deficit: desired - jobs[job] }))
        .filter(entry => entry.deficit > .15).sort((a,b)=>b.deficit-a.deficit);
      const shouldRebalance = currentJob && !invalid
        && jobs[currentJob] > (targets[currentJob] || 0) + 1.8
        && choices[0]?.job !== currentJob && (choices[0]?.deficit || 0) > 2.2;
      if (order.type !== 'idle' && !invalid && !shouldRebalance) continue;
      if (shouldRebalance) jobs[currentJob] = Math.max(0, jobs[currentJob] - 1);
      let assigned = false;
      for (const choice of choices) {
        if (choice.job === 'farm') {
          const farm = farms.sort((a,b)=>{
            const ac=workers.filter(w=>w.order?.type==='farm'&&w.order.target===a).length;
            const bc=workers.filter(w=>w.order?.type==='farm'&&w.order.target===b).length;
            return ac-bc;
          })[0];
          if (farm) { worker.order={type:'farm',target:farm}; jobs.farm++; assigned=true; break; }
        } else {
          const options = resourcesByKind.get(choice.job) || [];
          const node = options.find(resource => resource.amount > 0 && !workers.some(other => other !== worker && other.order?.type === 'gather' && other.order.target === resource && Math.hypot(other.x-resource.x,other.z-resource.z) < 3.2));
          if (node) { worker.order={type:'gather',target:node}; jobs[choice.job]++; assigned=true; break; }
        }
      }
      if (!assigned && order.type !== 'idle') worker.order={type:'idle'};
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
      const base = b.targetScale || new THREE.Vector3(1,1,1);
      b.mesh.scale.set(base.x*(.34+ease*.66),base.y*(.16+ease*.84),base.z*(.34+ease*.66));
      if(b.scaffold){b.scaffold.visible=p<.92;b.scaffold.scale.setScalar(1+.04*Math.sin(this.elapsed*3));}
      if(p>=1){
        b.complete=true;b.condition='normal';b.mesh.scale.copy(b.targetScale || new THREE.Vector3(1,1,1));const masonry=this.getResearchBonuses(b.factionId).buildingHp||0;if(masonry&&!b._masonryApplied){b.maxHp=Math.round(b.maxHp*(1+masonry));b.hp=b.maxHp;b._masonryApplied=true;}if(b.scaffold){this.scene.remove(b.scaffold);b.scaffold=null;}
        if(b.type==='livestock')this.world.createAnimalsForBuilding(b);
        if (!['road','bridge','town'].includes(b.type)) {
          const town=this.world.buildings.find(entry=>entry.type==='town'&&entry.hp>0&&entry.factionId===b.factionId);
          if (town) this.world.createRoadLink(town,b);
          this.recordScore(b.factionId,'build',{note:BUILDINGS[b.type]?.name||b.type});
        }
        for(const u of builders)if(u.order.target===b)u.order={type:'idle'};
        if (b.faction === 'player') this.achievements.record('buildingCompleted', { type: b.type }, this.achievementContext());
        this.hud.toast(`${BUILDINGS[b.type].name}: строительство завершено.`);
        this.hud.renderCommands();
      }
      b.mesh.position.y=this.terrain.getHeight(b.x,b.z);
    }
  }

  updateTraining(dt){
    const producers=['town','barracks','archery','stable','cavalry','recruitment','temple','infirmary','workshop','port','shipyard'];
    for(const b of this.world.buildings){
      if(!b.complete||!producers.includes(b.type)||!b.queue.length)continue;
      const q=b.queue[0];const town=this.world.buildings.find(t=>t.type==='town'&&t.factionId===b.factionId&&t.complete);const trainingBonus=getTownSpecializationBonus(town?.specialization,'training');q.left-=dt*(1+trainingBonus);
      if(q.left<=0){
        const angle=Math.random()*Math.PI*2,dist=(b.radius||4)+3.5;
        const u=this.world.createUnit(q.type,b.x+Math.cos(angle)*dist,b.z+Math.sin(angle)*dist,b.faction,b.factionId);
        if(b.faction==='enemy')u.aiRole='guard';
        this.recordScore(b.factionId, UNITS[q.type]?.role === 'naval' ? 'naval' : 'recruit');
        b.queue.shift();
        if(b.faction==='player')this.achievements.record('unitTrained', { type: q.type }, this.achievementContext());
        if(b.faction==='player')this.hud.toast(`${UNITS[q.type].name} готов к службе.`);
        if(b.faction==='player')this.hud.renderCommands();
      }
    }
  }

  hasWaterAccess(x, z, radius = 28) {
    const samples = 16;
    for (let i = 0; i < samples; i++) {
      const angle = i / samples * Math.PI * 2;
      for (const distance of [radius * .45, radius * .72, radius]) {
        if (this.terrain.isWater(x + Math.cos(angle) * distance, z + Math.sin(angle) * distance)) return true;
      }
    }
    return false;
  }

  setFarmCrop(cropKey, farm = null) {
    const target = farm || this.selection.find(entity => this.world.buildings.includes(entity) && entity.type === 'farm' && entity.factionId === this.playerFaction);
    if (!target || target.type !== 'farm' || target.factionId !== this.playerFaction || !target.complete) return false;
    target.farmCycle ||= createFarmCycle(target.cropType || 'wheat');
    const result = changeFarmCrop(target.farmCycle, cropKey);
    if (!result.ok) { this.hud.toast(result.reason); return false; }
    target.cropType = cropKey;
    this.hud.toast(`Культура поля: ${result.crop.label}.`);
    this.hud.renderSelection(); this.hud.renderCommands();
    return true;
  }

  townSpecialization(factionId) {
    const town = this.world.buildings.find(building => building.type === 'town' && building.factionId === factionId && building.complete);
    return town?.specialization || 'balanced';
  }

  setTownSpecialization(specialization, town = null) {
    const target = town || this.selection.find(entity => this.world.buildings.includes(entity) && entity.type === 'town' && entity.factionId === this.playerFaction);
    if (!target || target.factionId !== this.playerFaction || !TOWN_SPECIALIZATIONS[specialization]) return false;
    target.specialization = specialization;
    this.hud.toast(`Специализация города: ${TOWN_SPECIALIZATIONS[specialization].label}.`);
    this.hud.renderSelection(); this.hud.renderCommands();
    return true;
  }

  startBuildingUpgrade(building = null) {
    const target = building || this.selection.find(entity => this.world.buildings.includes(entity));
    if (!target || target.factionId !== this.playerFaction || !canUpgradeBuilding(target)) return false;
    const cost = { wood: 45, stone: 55, gold: 14 };
    if (!this.canAfford(cost)) { this.hud.toast('Для каменного улучшения нужны дерево, камень и золото.'); return false; }
    if (!this.spend(cost)) return false;
    const workers=this.world.units.filter(unit=>unit.alive&&unit.type==='worker'&&unit.factionId===this.playerFaction&&['idle','farm','gather'].includes(unit.order?.type)).sort((a,b)=>Math.hypot(a.x-target.x,a.z-target.z)-Math.hypot(b.x-target.x,b.z-target.z)).slice(0,3);
    if(!workers.length){this.hud.toast('Нет свободных крестьян для улучшения.');this.resources.wood+=cost.wood;this.resources.stone+=cost.stone;this.resources.gold+=cost.gold;return false;}
    target.upgrade = { left: 24, total: 24, progress: 0 };
    workers.forEach(worker=>{worker.order={type:'upgrade',target};});
    this.hud.toast(`${BUILDINGS[target.type].name}: начато каменное улучшение.`);
    this.hud.updateResources(); this.hud.renderCommands(); this.hud.renderSelection();
    return true;
  }

  updateBuildingUpgrades(dt) {
    for (const building of this.world.buildings) {
      if (!building.upgrade || building.upgraded) continue;
      const workers = this.world.units.filter(unit => unit.alive && unit.type === 'worker' && unit.factionId === building.factionId
        && unit.order?.type === 'upgrade' && unit.order.target === building
        && Math.hypot(unit.x - building.x, unit.z - building.z) < building.radius + unit.radius + 4);
      // Upgrades progress only when workers are actually present at the building.
      const rate = Math.min(3, Math.max(0, workers.length));
      if (rate > 0) building.upgrade.left = Math.max(0, building.upgrade.left - dt * rate / 2.2);
      building.upgrade.progress = 1 - building.upgrade.left / building.upgrade.total;
      if (building.upgrade.left > 0) continue;
      building.upgraded = true; building.upgrade = null; this.recordScore(building.factionId, 'upgrade'); workers.forEach(worker=>{worker.order={type:'idle'};}); building.maxHp = Math.round(building.maxHp * 1.45); building.hp = Math.min(building.maxHp, building.hp + building.maxHp * .28);
      building.materialTier = 'stone';
      building.mesh.traverse(object => {
        if (!object.isMesh || !object.material) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) if (material.color && material.userData?.isFactionMaterial !== true) material.color.lerp(new THREE.Color(0x999b9c), .28);
      });
      this.world.updateHealth(building);
      if (building.factionId === this.playerFaction) this.hud.toast(`${BUILDINGS[building.type].name}: каменное улучшение завершено.`);
    }
  }

  marketTrade(resource, side, quantity = 20) {
    const market = this.selection.find(entity => this.world.buildings.includes(entity) && entity.type === 'market' && entity.complete && entity.factionId === this.playerFaction);
    if (!market) { this.hud.toast('Выберите построенный базар.'); return false; }
    const result = executeMarketTrade(this.resources, resource, side, quantity);
    if (!result.ok) { this.hud.toast(result.reason); return false; }
    this.hud.toast(`${side === 'buy' ? 'Куплено' : 'Продано'}: ${result.amount} · ${resource} · ${Math.abs(result.goldDelta)} золота.`);
    this.hud.updateResources(); this.hud.renderCommands();
    return true;
  }

  economicTick() {
    let gatheredByPlayer = 0;
    for (const u of this.world.units) {
      if (u.type !== 'worker' || !u.alive) continue;
      if (u.order?.type === 'deliver') {
        const storage=u.order.target, cargo=u.carrying;
        if(!cargo?.amount){u.carrying=null;u.order={type:'idle'};continue;}
        if(!storage||!this.world.buildings.includes(storage)||storage.hp<=0){
          const replacement=this.nearestStorage(u.factionId,u.x,u.z);
          if(replacement)u.order.target=replacement;
          else {
            const deposited=this.depositWorkerCargo(u);
            if(u.faction==='player')gatheredByPlayer+=deposited;
            const resumeKind=u.order.resourceKind&&u.order.resourceKind!=='any'?u.order.resourceKind:cargo.kind;
            const next=this.world.findResource(resumeKind,u.x,u.z);
            u.order=next?{type:'gather',target:next}:{type:'idle'};
          }
          continue;
        }
        if(Math.hypot(storage.x-u.x,storage.z-u.z)<=storage.radius+u.radius+3.2){
          const deposited=this.depositWorkerCargo(u);
          if(u.faction==='player')gatheredByPlayer+=deposited;
          const resumeKind=u.order.resourceKind&&u.order.resourceKind!=='any'?u.order.resourceKind:cargo.kind;
          const next=this.world.findResource(resumeKind,u.x,u.z);
          u.order=next?{type:'gather',target:next}:{type:'idle'};
        }
        continue;
      }
      if (u.order?.type !== 'gather' || !u.order.target) continue;
      const n = u.order.target;
      if (n.amount <= 0) {
        if(u.carrying?.amount>0){
          if(this.orderWorkerDelivery(u,u.order.resourceKind||this.gatherPreference||n.kind))continue;
        }
        const next=this.world.findResource(n.kind,u.x,u.z);if(next)u.order.target=next;else u.order={type:'idle'};
        continue;
      }
      if (Math.hypot(n.x - u.x, n.z - u.z) < 2.85) {
        const bonuses = this.getResearchBonuses(u.factionId);
        const baseAmount = n.kind === 'stone' ? 3 : 4;
        const capacity=16;
        const carried=Number(u.carrying?.amount)||0;
        const amount = Math.min(Math.ceil(baseAmount * (1 + (n.kind === 'wood' ? bonuses.woodGather || 0 : n.kind === 'stone' ? bonuses.stoneGather || 0 : 0))), n.amount, capacity-carried);
        if(amount<=0){if(!this.orderWorkerDelivery(u,n.kind))u.order={type:'idle'};continue;}
        n.amount -= amount;
        if(!u.carrying||u.carrying.kind!==n.kind)u.carrying={kind:n.kind,amount:0};
        u.carrying.amount+=amount;
        u._scoreGatherProgress = (u._scoreGatherProgress || 0) + amount;
        if (u._scoreGatherProgress >= 30) { const points = Math.floor(u._scoreGatherProgress / 30); u._scoreGatherProgress %= 30; this.recordScore(u.factionId, 'gather', { amount: points, note: 'Собранные ресурсы' }); }
        if(n.amount<=0)n.mesh.visible=false;
        if(u.carrying.amount>=capacity-1e-6||n.amount<=0){
          if(!this.orderWorkerDelivery(u,n.kind))u.order={type:'idle'};
        }
      }
    }
    if (gatheredByPlayer > 0) this.achievements.record('resourcesGathered', { amount: gatheredByPlayer }, this.achievementContext());
    for (const b of this.world.buildings) {
      if (!b.complete) continue;
      const sideStock = b.faction === 'player' ? this.resources : this.world.getAIStock(b.factionId);
      if (b.type === 'farm') {
        const workers=this.world.units.filter(u=>u.faction===b.faction&&u.factionId===b.factionId&&u.type==='worker'&&u.order.type==='farm'&&u.order.target===b&&Math.hypot(u.x-b.x,u.z-b.z)<b.radius+u.radius+2.6).length;
        b.farmCycle ||= createFarmCycle(b.cropType || 'wheat');
        b.cropType = b.farmCycle.crop;
        const millBonus=this.world.buildings.some(m=>m.complete&&m.faction===b.faction&&m.type==='mill'&&Math.hypot(m.x-b.x,m.z-b.z)<75)?1.18:1;
        const tech = this.getResearchBonuses(b.factionId).farmYield || 0;
        const townBonus=getTownSpecializationBonus(this.townSpecialization(b.factionId),'food');
        const factionBonus=getFactionMechanic(b.factionKey,'foodProduction');
        const harvest = tickFarmCycle(b.farmCycle, 1, this.season, workers, { millBonus, researchBonus: tech, townBonus, factionBonus, droughtFactor: this.droughtTimer > 0 ? .58 : 1 });
        if (harvest) addFoodProduct(sideStock, harvest.product, harvest.amount);
      } else if (b.type === 'livestock') {
        const workers=this.world.units.filter(u=>u.faction===b.faction&&u.factionId===b.factionId&&u.type==='worker'&&u.order.type==='farm'&&u.order.target===b&&Math.hypot(u.x-b.x,u.z-b.z)<b.radius+u.radius+2.6).length;
        const seasonal = ({ 'Весна': .9, 'Лето': 1.12, 'Осень': 1.08, 'Зима': .72 })[this.season] || 1;
        const production=(.05+workers*.48)*seasonal;
        addFoodProduct(sideStock,'meat',production*.36); addFoodProduct(sideStock,'milk',production*.64);
      } else if (b.type === 'fishingHut' || b.type === 'saltworks' || b.type === 'herbGarden') {
        const workers=this.world.units.filter(u=>u.factionId===b.factionId&&u.type==='worker'&&u.order.type==='farm'&&u.order.target===b&&Math.hypot(u.x-b.x,u.z-b.z)<b.radius+u.radius+2.6).length;
        if (b.type === 'fishingHut' && this.hasWaterAccess(b.x,b.z,30)) addFoodProduct(sideStock,'fish',.035+workers*.42);
        else if (b.type === 'saltworks' && this.hasWaterAccess(b.x,b.z,34)) sideStock.salt=(sideStock.salt||0)+.025+workers*.12;
        else if (b.type === 'herbGarden') sideStock.herbs=(sideStock.herbs||0)+.025+workers*.18;
      }
      else if (b.type === 'slaughterhouse') {
        const workers=this.world.units.filter(u=>u.factionId===b.factionId&&u.type==='worker'&&u.order.type==='farm'&&u.order.target===b&&Math.hypot(u.x-b.x,u.z-b.z)<b.radius+u.radius+2.6).length;
        const livestock=this.world.buildings.some(other=>other.type==='livestock'&&other.complete&&other.factionId===b.factionId&&Math.hypot(other.x-b.x,other.z-b.z)<88);
        if(livestock){addFoodProduct(sideStock,'meat',.025+workers*.20);sideStock.leather=(sideStock.leather||0)+.015+workers*.12;}
      }
      else if (['mine','quarry','sawmill'].includes(b.type)) {
        const workers=this.world.units.filter(u=>u.factionId===b.factionId&&u.type==='worker'&&u.order.type==='farm'&&u.order.target===b&&Math.hypot(u.x-b.x,u.z-b.z)<b.radius+u.radius+2.6).length;
        const miningBonus=getTownSpecializationBonus(this.townSpecialization(b.factionId),'mining');
        if (b.type==='mine') { sideStock.iron=(sideStock.iron||0)+workers*.18*(1+miningBonus); sideStock.coal=(sideStock.coal||0)+workers*.10*(1+miningBonus); }
        else if (b.type==='quarry') sideStock.stone += workers*.28*(1+miningBonus);
        else sideStock.wood += workers*.32;
      }
      else if (b.type === 'market') { const trade = this.getResearchBonuses(b.factionId).tradeIncome || 0; const townBonus=getTownSpecializationBonus(this.townSpecialization(b.factionId),'trade'); const factionBonus=getFactionMechanic(b.factionKey,'tradeIncome'); sideStock.gold += (b.faction === 'player' ? .12 : .08) * (1+trade+townBonus+factionBonus); }
    }
    const factionIds=[...(this.playerFaction?[this.playerFaction]:[]),...this.world.opponentFactions];
    for(const factionId of factionIds){
      const stock=this.getFactionStock(factionId);
      const population=this.world.units.filter(unit=>unit.alive&&unit.factionId===factionId).length;
      consumeFood(stock,population*.035);
      const storehouses=this.world.buildings.filter(building=>building.factionId===factionId&&building.type==='storehouse'&&building.complete).length;
      spoilFood(stock,1,storehouses);
    }
    if (this.resources.food === 0 && this.elapsed % 25 < 1) this.hud.toast('Запасы пищи на исходе — соберите припасы или постройте ферму.');
  }

  getResearchState(factionId = this.playerFaction) { return this.researchStates.get(factionId) || createResearchState(factionId); }
  getResearchBonuses(factionId = this.playerFaction) { return getResearchBonuses(this.researchStates.get(factionId)); }
  depositWorkerCargo(unit){
    if(!unit?.carrying?.amount)return 0;
    const stock=this.getFactionStock(unit.factionId);
    const result=depositCarriedResources(stock,unit.carrying);
    if(!result.ok)return 0;
    unit.carrying=null;
    if(unit.faction==='player')this.hud?.updateResources();
    return result.amount;
  }
  orderWorkerDelivery(unit,resumeKind='any'){
    if(!unit?.carrying?.amount)return false;
    const storage=this.nearestStorage(unit.factionId,unit.x,unit.z);
    if(storage){unit.order={type:'deliver',target:storage,resourceKind:resumeKind||unit.carrying.kind};return true;}
    // A town can be destroyed late in a match; never strand an inventory load because no storehouse remains.
    const cargoKind=unit.carrying.kind;
    this.depositWorkerCargo(unit);
    const nextKind=resumeKind&&resumeKind!=='any'?resumeKind:cargoKind;
    const next=nextKind?this.world.findResource(nextKind,unit.x,unit.z):null;
    unit.order=next?{type:'gather',target:next}:{type:'idle'};
    return false;
  }

  nearestStorage(factionId,x=0,z=0){
    // The town centre is the guaranteed starter stockpile; storehouses expand the local network.
    return this.world.buildings.filter(building=>building.factionId===factionId&&building.complete&&building.hp>0&&['town','storehouse'].includes(building.type))
      .sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0]||null;
  }
  getFactionStock(factionId) { return factionId === this.playerFaction ? this.resources : this.world.getAIStock(factionId); }
  getInstituteCount(factionId = this.playerFaction) { return this.world.buildings.filter(building => building.factionId === factionId && building.type === 'institute' && building.complete).length; }
  startResearch(techId) {
    if (!this.playerFaction) return { ok: false, reason: 'В режиме наблюдателя исследования недоступны.' };
    const state = this.getResearchState();
    const result = startTechnologyResearch(state, techId, this.resources, this.getInstituteCount());
    if (result.ok) { const task = state.active.at(-1); task.duration *= 1 - getFactionMechanic(this.playerFaction, 'researchSpeed'); this.hud.toast(`Начато исследование: ${result.tech.name}.`); this.hud.renderResearch(); this.hud.updateResources(); }
    else this.hud.toast(result.reason);
    return result;
  }
  updateResearch(dt) {
    for (const [factionId, state] of this.researchStates) {
      const completed = advanceResearch(state, dt);
      for (const tech of completed) {
        this.recordScore(factionId, 'research', { note: tech.name });
        if (tech.id === 'masonry') {
          for (const building of this.world.buildings.filter(item => item.factionId === factionId)) {
            const bonus = tech.effects.buildingHp || 0; building.maxHp *= 1 + bonus; building.hp = Math.min(building.maxHp, building.hp * (1 + bonus));
          }
        }
        if (factionId === this.playerFaction) this.hud.toast(`Исследование завершено: ${tech.name}.`);
      }
    }
    this.researchTimer += dt;
    if (this.researchTimer >= 1.5) { this.researchTimer = 0; this.hud?.renderResearchProgress(); }
  }
  updateDiplomacy(dt) {
    const stocks = Object.create(null);
    if (this.playerFaction) stocks[this.playerFaction] = this.resources;
    for (const id of this.world.opponentFactions) stocks[id] = this.world.getAIStock(id);
    tickDiplomacyTrade(this.diplomacy, dt, stocks);
    for (const ai of this.world.aiByFaction.values()) {
      const ownTown = this.world.buildings.find(b => b.type === 'town' && b.factionId === ai.factionId && b.hp > 0);
      if (!ownTown) continue;
      for (const other of this.world.opponentFactions) {
        if (other === ai.factionId || !this.world.buildings.some(b => b.type === 'town' && b.factionId === other && b.hp > 0)) continue;
        const pair = getDiplomacyPair(this.diplomacy, ai.factionId, other);
        if (ai.personality?.id === 'economist' && pair.status === 'war') {
          modifyRelation(this.diplomacy, ai.factionId, other, .018 * dt);
          if (pair.relation > -25 && (ai.stock.gold || 0) >= 20) proposeDiplomaticAction(this.diplomacy, ai.factionId, other, 'truce', ai.stock, this.elapsed);
        } else if (ai.personality?.id === 'economist' && pair.status === 'truce' && (ai.stock.gold || 0) >= 35) {
          proposeDiplomaticAction(this.diplomacy, ai.factionId, other, 'trade', ai.stock, this.elapsed);
        } else if (pair.status === 'war' && ai.personality?.id === 'aggressor') modifyRelation(this.diplomacy, ai.factionId, other, -.08 * dt);
      }
    }
  }
  proposeDiplomacy(factionId, action) {
    const hasEnvoy = this.world.buildings.some(b => b.factionId === this.playerFaction && b.complete && ['diplomacy','pigeonPost'].includes(b.type));
    if (!hasEnvoy) { this.hud.toast('Постройте Дом международных отношений или Голубиную почту.'); return { ok:false, reason:'Нет дипломатического здания.' }; }
    const result = proposeDiplomaticAction(this.diplomacy, this.playerFaction, factionId, action, this.resources, this.elapsed);
    if (!result.ok) this.hud.toast(result.reason);
    else { this.recordScore(this.playerFaction, action === 'trade' ? 'trade' : 'alliance'); this.hud.toast(`Дипломатия: ${getDiplomacyStatusLabel(action)} с ${FACTIONS[factionId]?.name || factionId}.`); this.hud.renderDiplomacy(); }
    this.hud.updateResources();
    return result;
  }
  sendPigeonMessage(factionId, type = 'reinforcements') {
    const hasPost = this.world.buildings.some(building => building.factionId === this.playerFaction && building.type === 'pigeonPost' && building.complete);
    if (!hasPost) { this.hud.toast('Нужна построенная Голубиная почта.'); return { ok: false }; }
    const result = sendPigeonMessageRecord(this.diplomacy, this.playerFaction, factionId, type, this.elapsed);
    if (!result.ok) { this.hud.toast(result.reason); return result; }
    const town = this.world.buildings.find(building => building.factionId === this.playerFaction && building.type === 'town' && building.hp > 0);
    const alliedUnits = this.world.units.filter(unit => unit.alive && unit.factionId === factionId && unit.type !== 'worker' && !['medic','monk','musician'].includes(unit.type) && unit.aiRole !== 'alliedSupport');
    const picked = alliedUnits.sort((a, b) => Math.hypot(a.x - (town?.x || 0), a.z - (town?.z || 0)) - Math.hypot(b.x - (town?.x || 0), b.z - (town?.z || 0))).slice(0, 8);
    if (type === 'reinforcements') {
      if (!town || !picked.length) { this.hud.toast('Союзник получил сигнал, но сейчас не может выделить подкрепление.'); return { ok: true, dispatched: 0 }; }
      picked.forEach((unit, index) => {
        const angle = index / Math.max(1, picked.length) * Math.PI * 2;
        const destination = this.terrain.nearestWalkable(town.x + Math.cos(angle) * 17, town.z + Math.sin(angle) * 17);
        unit.aiRole = 'alliedSupport'; unit.supportUntil = this.elapsed + 75; unit.supportDestination = { x: destination.x, z: destination.z };
        unit.order = { type: 'move', x: destination.x, z: destination.z };
      });
      modifyRelation(this.diplomacy, this.playerFaction, factionId, 2);
      this.hud.toast(`Союзник направил подкрепление: ${picked.length} бойцов.`);
      return { ok: true, dispatched: picked.length };
    }
    this.hud.toast('Сообщение доставлено союзнику.');
    return { ok: true, dispatched: 0 };
  }

  recruitPrisoner(prisonerId, asWorker = false) {
    const index = this.prisoners.findIndex(item => item.id === prisonerId); if (index < 0) return false;
    const prisoner = this.prisoners[index]; const type = asWorker ? 'worker' : (UNITS[prisoner.type] ? prisoner.type : 'militia');
    if (!asWorker && this.population() >= this.populationCap()) { this.hud.toast('Нет свободного жилья для пленного.'); return false; }
    const town = this.world.buildings.find(b => b.type === 'town' && b.factionId === this.playerFaction && b.complete);
    if (!town) return false;
    const unit = this.world.createUnit(type, town.x + 9, town.z + 8, 'player', this.playerFaction);
    unit.name = prisoner.name; unit.morale = Math.min(58, prisoner.morale || 30); unit.experience = 0;
    this.prisoners.splice(index, 1); this.hud.toast(`${prisoner.name} принят ${asWorker ? 'в рабочие' : 'в армию'}.`); this.hud.renderDiplomacy(); this.hud.renderArmyRoster(); return true;
  }
  releasePrisoner(prisonerId) { const index=this.prisoners.findIndex(item=>item.id===prisonerId); if(index<0)return false; this.prisoners.splice(index,1); this.hud.toast('Пленный освобождён.'); this.hud.renderDiplomacy(); return true; }
  updateUnitConditions(dt) {
    const units = this.world.units.filter(unit => unit.alive && unit.type !== 'worker');
    for (const unit of units) {
      const near = (types, radius = 20) => this.world.units.some(other => other !== unit && other.factionId === unit.factionId && (types.includes(other.type) || (types.includes('officer') && other.isOfficer)) && Math.hypot(other.x-unit.x,other.z-unit.z)<radius);
      const nearBuilding = (types, radius = 20) => this.world.buildings.some(building => building.factionId === unit.factionId && types.includes(building.type) && building.complete && Math.hypot(building.x-unit.x,building.z-unit.z)<radius);
      const stock = this.getFactionStock(unit.factionId) || {};
      const home = unit.homeBase || this.world.buildings.find(b => b.type === 'town' && b.factionId === unit.factionId);
      const moving = ['move','attack','attackMove','patrol'].includes(unit.order?.type);
      tickUnitCondition(unit, dt, {
        moving, foodShortage: (stock.food || 0) < 15,
        farFromHome: !!home && Math.hypot(unit.x-home.x,unit.z-home.z)>150,
        nearCamp: nearBuilding(['camp'], 36), nearOfficer: near(['officer'], 18),
        nearTemple: nearBuilding(['temple'], 28), nearMusician: near(['musician'], 22),
        staminaEfficiency: this.getResearchBonuses(unit.factionId).staminaEfficiency || 0,
        moraleRecovery: (this.getResearchBonuses(unit.factionId).moraleRecovery || 0) * .12 + getTownSpecializationBonus(this.townSpecialization(unit.factionId),'morale') * .12,
        sick: !!unit.sick
      });
      if (unit.morale < 10 && unit.order?.type === 'attack') { unit.order = { type: 'move', x: home?.x ?? unit.x, z: home?.z ?? unit.z, retreating: true }; }
    }
  }
  toggleQuarantine(building = null) {
    const target = building || this.selection.find(entity => this.world.buildings.includes(entity) && entity.type === 'infirmary' && entity.factionId === this.playerFaction);
    if (!target || target.type !== 'infirmary' || target.factionId !== this.playerFaction || !target.complete) return false;
    target.quarantine = !target.quarantine;
    this.hud.toast(target.quarantine ? 'Карантин лазарета включён.' : 'Карантин лазарета снят.');
    this.hud.renderCommands(); this.hud.renderSelection();
    return target.quarantine;
  }

  isUnitQuarantined(unit) {
    return this.world.buildings.some(building => building.factionId === unit.factionId && building.type === 'infirmary'
      && building.complete && building.quarantine && Math.hypot(building.x-unit.x, building.z-unit.z) < 22);
  }

  updateDiseases(dt) {
    const units = this.world.units.filter(unit => unit.alive);
    const newlySick = [];
    for (const unit of units) {
      const resistance = this.getResearchBonuses(unit.factionId).diseaseResistance || 0;
      const infirmary = this.world.buildings.find(b => b.factionId === unit.factionId && b.type === 'infirmary' && b.complete && Math.hypot(b.x-unit.x,b.z-unit.z)<30);
      const temple = this.world.buildings.find(b => b.factionId === unit.factionId && b.type === 'temple' && b.complete && Math.hypot(b.x-unit.x,b.z-unit.z)<18);
      if (!unit.sick && units.some(other => shouldSpreadDisease(other, unit, this.isUnitQuarantined(other), this.isUnitQuarantined(unit)) && Math.hypot(other.x-unit.x,other.z-unit.z)<7) && Math.random() < .025 * dt * (1-resistance)) {
        applyDisease(unit, .22 + Math.random()*.3); newlySick.push(unit);
      }
      if (unit.sick) {
        const factionStock=this.getFactionStock(unit.factionId);
        const hasHerbs=!!infirmary&&(factionStock.herbs||0)>=.02;
        if(hasHerbs)factionStock.herbs=Math.max(0,factionStock.herbs-.02);
        const result = tickDisease(unit, dt, { resistance, treated: hasHerbs });
        if (result.damage > 0) { unit.hp -= result.damage; this.world.updateHealth(unit); if (unit.hp <= 0) this.applyDamage(unit, 1, null); }
        if (result.recovered) unit.hp = Math.min(unit.maxHp, unit.hp + unit.maxHp*.08);
      } else if (infirmary && unit.hp < unit.maxHp) unit.hp = Math.min(unit.maxHp, unit.hp + dt * (0.35 + (this.getResearchBonuses(unit.factionId).healing || 0)));
      if (temple) unit.morale = Math.min(100, (unit.morale ?? 100) + dt*.05);
    }
    if (newlySick.length && this.elapsed - this.lastDiseaseNotice > 55) { this.lastDiseaseNotice = this.elapsed; if (newlySick.some(unit=>unit.factionId===this.playerFaction)) this.hud.toast('Обнаружены заболевшие. Постройте лазарет и направьте туда жителей.'); }
  }
  processWorldEvent() {
    const events = ['merchant','harvest','shortage','fire','epidemic','drought','bandits','diplomaticCrisis'];
    const event = events[Math.floor(Math.random()*events.length)];
    if (event === 'merchant') {
      if (this.playerFaction && this.world.buildings.some(b=>b.factionId===this.playerFaction&&b.type==='market'&&b.complete)) { this.resources.gold += 18; this.hud.toast('Торговый обоз прибыл: +18 золота.'); }
      for (const ai of this.world.aiByFaction.values()) if (this.world.buildings.some(b=>b.factionId===ai.factionId&&b.type==='market'&&b.complete)) ai.stock.gold += 14;
    } else if (event === 'harvest') {
      for (const b of this.world.buildings.filter(b=>b.type==='farm'&&b.complete)) { const stock=this.getFactionStock(b.factionId); addFoodProduct(stock,'grain',12); }
      if (this.playerFaction) this.hud.toast('Хороший урожай: фермы получили дополнительный запас пищи.');
    } else if (event === 'epidemic') {
      const candidates=this.world.units.filter(unit=>unit.alive&&!unit.sick); const chosen=candidates[Math.floor(Math.random()*candidates.length)];
      if (chosen) applyDisease(chosen,.38); if (chosen?.factionId===this.playerFaction) this.hud.toast('В поселении обнаружена болезнь. Проверьте жителей и постройте лазарет.');
    } else if (event === 'fire') {
      const candidates=this.world.buildings.filter(building=>building.complete&&!building.burning); const chosen=candidates[Math.floor(Math.random()*candidates.length)];
      if (chosen) { chosen.burning=true; chosen.condition='burning'; if (chosen.factionId===this.playerFaction) this.hud.toast(`Пожар! Горит: ${BUILDINGS[chosen.type].name}. Направьте крестьян на ремонт.`); }
    } else if (event === 'drought') {
      this.droughtTimer = 135;
      if (this.playerFaction) this.hud.toast('Засуха: урожайность полей снижена на время засухи.');
    } else if (event === 'bandits') {
      const targetTown = this.playerFaction ? this.world.buildings.find(building => building.factionId === this.playerFaction && building.type === 'town' && building.hp > 0) : null;
      if (targetTown) {
        const banditId = `raiders-${++this.worldEventSequence}`;
        for (let index = 0; index < 5; index++) {
          const angle = index / 5 * Math.PI * 2;
          const point = this.terrain.nearestWalkable(targetTown.x + Math.cos(angle) * 62, targetTown.z + Math.sin(angle) * 62);
          const raider = this.world.createUnit(index === 4 ? 'archer' : 'militia', point.x, point.z, 'enemy', banditId);
          raider.aiRole = 'raider'; raider.order = { type: 'attackMove', x: targetTown.x, z: targetTown.z, target: null };
          this.diplomacy.pairs[`${[this.playerFaction, banditId].sort().join('::')}`] = { a: this.playerFaction, b: banditId, status: 'war', relation: -100, tradeBalance: 0, changedAt: this.elapsed };
        }
        this.hud.toast('Разбойники замечены у границ поселения!');
      }
    } else if (event === 'diplomaticCrisis') {
      const candidates = this.world.opponentFactions.filter(id => this.playerFaction && getDiplomacyPair(this.diplomacy, this.playerFaction, id).status !== 'war');
      if (candidates.length) {
        const target = candidates[Math.floor(Math.random() * candidates.length)];
        modifyRelation(this.diplomacy, this.playerFaction, target, -18);
        this.hud.toast(`Дипломатический кризис: отношения с ${FACTIONS[String(target).split('::').at(-1)]?.name || 'соседней державой'} ухудшились.`);
      }
    } else {
      for (const ai of this.world.aiByFaction.values()) if ((ai.stock.food||0)<50) ai.stock.food = Math.max(0, ai.stock.food-6);
      if (this.playerFaction && this.resources.food < 60) this.hud.toast('Нехватка продовольствия усилилась.');
    }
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
  getBuildingCost(type) { return getFactionAdjustedCost(this.playerFaction, BUILDINGS[type]?.cost || {}, 'building'); }
  getUnitCost(type) { return getFactionAdjustedCost(this.playerFaction, UNITS[type]?.cost || {}, 'unit', type); }
  canAfford(cost) { return Object.entries(cost || {}).every(([k, v]) => (this.resources[k] || 0) >= v); }
  spend(cost) { if (!this.canAfford(cost)) return false; for (const [k, v] of Object.entries(cost || {})) this.resources[k] -= v; return true; }

  select(list) {
    this.selection.forEach(e => { e.selected = false; if (e.mesh?.userData.selectionRing) e.mesh.userData.selectionRing.visible = false; this.world.updateHealth(e); });
    this.selection = list.filter(Boolean);
    this.selection.forEach(e => { e.selected = true; if (e.mesh?.userData.selectionRing) e.mesh.userData.selectionRing.visible = true; this.world.updateHealth(e); });
    this.hud.renderSelection(); this.hud.renderCommands();
  }

  beginBuild(type) {
    const def = BUILDINGS[type]; if (!def) return;
    if (!this.canAfford(this.getBuildingCost(type))) { this.hud.toast('Недостаточно ресурсов.'); return; }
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
    if (['road','wall','gate'].includes(this.ghostType) && this.lastLinePlacement) {
      const dx=x-this.lastLinePlacement.x,dz=z-this.lastLinePlacement.z;
      if(Math.hypot(dx,dz)>.8)this.ghostRotation=Math.atan2(dx,dz);
    }
    this.ghost.rotation.y = this.ghostRotation;
    this.ghostValid = this.validBuildPosition(this.ghostType, x, z);
    this.ghost.traverse(o => { if (o.isMesh) o.material.color.copy(o.userData.ghostBaseColor).lerp(new THREE.Color(this.ghostValid ? 0x75c58a : 0xd96e60), .38); });
  }

  validBuildPosition(type, x, z) {
    const size = BUILDINGS[type].size;
    this.buildInvalidReason = '';
    const isBridge = type === 'bridge';
    if (Math.abs(x) > this.mapSize / 2 - 12 || Math.abs(z) > this.mapSize / 2 - 12 || (!isBridge && this.terrain.isWater(x, z))) {
      this.buildInvalidReason = 'Здесь нельзя строить: вода или край карты.';
      return false;
    }
    const linear = ['road','wall','gate','bridge'].includes(type);
    const town = this.world.buildings.find(b => b.faction === 'player' && b.type === 'town');
    const inTownRadius = town && Math.hypot(town.x - x, town.z - z) < Math.min(78, this.mapSize * .29);
    const nearBuilding = this.world.buildings.some(b => b.faction === 'player' && Math.hypot(b.x - x, b.z - z) < 43);
    if (!linear && !inTownRadius && !nearBuilding) {
      this.buildInvalidReason = 'Слишком далеко от поселения.';
      return false;
    }
    const blockedByBuilding = this.world.buildings.some(b => Math.hypot(b.x - x, b.z - z) < (size + BUILDINGS[b.type].size) * (linear ? .44 : .62) + (linear ? .8 : 2.0));
    const blockedByUnit = this.world.units.some(u => Math.hypot(u.x - x, u.z - z) < size * (linear ? .38 : .62) + (u.radius ?? .72) + .2);
    const blockedByResource = !linear && this.world.resources.some(n => n.amount > 0 && Math.hypot(n.x - x, n.z - z) < size * .62 + n.radius);
    if (blockedByBuilding || blockedByUnit || blockedByResource) {
      this.buildInvalidReason = 'Место занято: освободите площадку.';
      return false;
    }
    if (isBridge) {
      const dx = Math.sin(this.ghostRotation) * 7.5, dz = Math.cos(this.ghostRotation) * 7.5;
      const banks = [[x-dx,z-dz],[x+dx,z+dz]];
      if (!this.terrain.isWater(x,z) || !banks.every(([bx,bz])=>this.terrain.isWalkable(bx,bz)) || Math.abs(this.terrain.getHeight(...banks[0])-this.terrain.getHeight(...banks[1]))>2.2) {
        this.buildInvalidReason = 'Мост должен пересекать воду и опираться на сушу с двух сторон.'; return false;
      }
    } else {
      const footprint = this.terrain.getFootprintStats(x, z, size * (linear ? .35 : .52), this.ghostRotation, 4);
      const maxSlope = linear ? 1.8 : .85;
      if (footprint.blocked || footprint.heightRange > maxSlope) { this.buildInvalidReason = 'Нельзя строить: нужна проходимая и ровная площадка.'; return false; }
    }
    return true;
  }

  placeGhost(keepLineMode=false) {
    if (!this.ghost) return;
    if (!this.ghostValid) { this.hud.setStatus(this.buildInvalidReason || 'Нельзя строить на этом месте.'); return; }
    const type = this.ghostType, p = this.ghost.position.clone(), x = p.x, z = p.z;
    if (!this.spend(this.getBuildingCost(type))) { this.hud.setStatus('Недостаточно ресурсов.'); return; }
    const b = this.world.placeBuilding(type, x, z, 'player'); b.mesh.rotation.y = this.ghostRotation;
    const linear=['road','wall','gate','bridge'].includes(type);
    if(linear){
      this.lastLinePlacement={x,z};
      const builder=this.world.units.filter(u=>u.faction==='player'&&u.type==='worker').sort((a,c)=>Math.hypot(a.x-b.x,a.z-b.z)-Math.hypot(c.x-b.x,c.z-b.z))[0];
      if(builder)builder.order={type:'build',target:b};
      this.select([]);
      if(!keepLineMode)this.updateGhostPointer(this.input.pointer);
      this.hud.setStatus(type==='road'?'Прокладывайте дорогу кликами или протяжкой. Esc — завершить.':'Размещайте стену вдоль линии. R — повернуть · Esc — завершить.');
      return;
    }
    this.select([b]);
    const builder=this.world.units.filter(u=>u.faction==='player'&&u.type==='worker').sort((a,c)=>{const rank=u=>u.order.type==='idle'?0:u.order.type==='farm'?1:u.order.type==='gather'?2:3;return rank(a)-rank(c)||Math.hypot(a.x-b.x,a.z-b.z)-Math.hypot(c.x-b.x,c.z-b.z);})[0];
    if(builder)builder.order={type:'build',target:b};
    else this.hud.toast('Постройка заложена в очередь рабочих. Освободите крестьянина для строительства.');
    this.cancelBuild();
  }

  cancelBuild() { if (this.ghost) { this.scene.remove(this.ghost); this.ghost = null; this.ghostType = null; this.lastLinePlacement=null; this.hud.setStatus('Поселение готово к развитию'); } }
  rotateGhost() { if (!this.ghost) return; this.ghostRotation += Math.PI / 2; this.ghost.rotation.y = this.ghostRotation; }
  issueOrder(unit, order) { unit.order = order; unit.target = order.target || null; }
  assignGather(unit,node){
    if(!unit||!node)return false;
    if(unit.carrying?.amount>0&&unit.carrying.kind!==node.kind){
      const ordered=this.orderWorkerDelivery(unit,node.kind);
      if(ordered){this.hud.setStatus('Сначала доставляем уже собранный груз, затем начнём добывать выбранный ресурс.');this.hud.renderSelection();return true;}
    }
    unit.order={type:'gather',target:node};
    this.hud.setStatus(`Рабочий направлен: ${node.kind==='wood'?'заготовка дерева':node.kind==='stone'?'добыча камня':node.kind==='gold'?'добыча золота':node.kind==='food'?'сбор пищи':`добыча ${node.kind}`}`);
    return true;
  }
  assignFarm(unit,farm){if(!unit||unit.type!=='worker'||!farm||!['farm','livestock','fishingHut','herbGarden','saltworks','slaughterhouse','mine','quarry','sawmill'].includes(farm.type))return false;unit.order={type:'farm',target:farm};this.hud.setStatus(`Крестьянин назначен: ${BUILDINGS[farm.type]?.name||'производство'}.`);return true;}
  assignSelectedWorkersToBuilding(){
    const building=this.selection.find(entity=>this.world.buildings.includes(entity)&&entity.factionId===this.playerFaction);
    const production=['farm','livestock','fishingHut','herbGarden','saltworks','slaughterhouse','mine','quarry','sawmill'];
    if(!building||!production.includes(building.type)){this.hud.toast('Выберите производственное здание.');return false;}
    if(!building.complete){this.hud.toast('Сначала завершите строительство.');return false;}
    const selected=this.selection.filter(entity=>this.world.units.includes(entity)&&entity.faction==='player'&&entity.type==='worker'&&entity.alive&&!entity.carrying?.amount);
    const available=this.world.units.filter(worker=>worker.alive&&worker.faction==='player'&&worker.factionId===this.playerFaction&&worker.type==='worker'&&!worker.carrying?.amount&&['idle','gather','farm'].includes(worker.order?.type||'idle'));
    const pool=selected.length?selected:available.sort((a,b)=>{
      const rank=worker=>worker.order?.type==='idle'?0:worker.order?.type==='gather'?1:worker.order?.type==='farm'?2:3;
      return rank(a)-rank(b)||Math.hypot(a.x-building.x,a.z-building.z)-Math.hypot(b.x-building.x,b.z-building.z);
    }).slice(0,building.type==='farm'?4:3);
    const workers=pool.filter(worker=>worker!==building&&worker.alive);
    if(!workers.length){this.hud.toast('Нет свободных крестьян без груза. Выберите рабочих или дождитесь доставки ресурсов.');return false;}
    workers.forEach(worker=>this.assignFarm(worker,building));
    this.hud.toast(`${workers.length} рабочих направлено: ${BUILDINGS[building.type].name}.`);this.hud.renderCommands();this.hud.renderSelection();return true;
  }
  rotateSelectedBuilding(){
    const building=this.selection.find(entity=>this.world.buildings.includes(entity)&&entity.factionId===this.playerFaction);
    if(!building){this.hud.toast('Выберите своё здание, чтобы повернуть его.');return false;}
    building.mesh.rotation.y=(building.mesh.rotation.y+Math.PI/2)%(Math.PI*2);
    this.hud.toast(`${BUILDINGS[building.type]?.name||'Здание'} повернуто на 90°.`);return true;
  }
  assignBuild(unit,building){if(!unit||unit.type!=='worker'||!building||building.complete)return false;unit.order={type:'build',target:building};this.hud.setStatus(`Крестьянин направлен на строительство: ${BUILDINGS[building.type].name}.`);this.hud.renderSelection();return true;}
  openBuildMenu() { this.hud.showBuildCatalog = true; this.select([]); this.hud.renderCommands(); this.hud.setStatus('Выберите постройку, затем укажите площадку.'); }
  commandMove() { this.pendingOrder = 'move'; this.hud.toast('Щёлкните правой кнопкой по точке назначения.'); }
  commandPatrol() { this.pendingOrder = 'patrol'; this.hud.toast('Укажите конечную точку патруля. Отряд будет ходить между двумя точками.'); }
  commandStop() { this.selection.filter(e=>this.world.units.includes(e)&&e.faction==='player').forEach(u=>{if(u.type==='worker'&&u.carrying?.amount>0)this.orderWorkerDelivery(u,u.carrying.kind);else u.order={type:'idle'};}); this.pendingOrder=null; this.hud.toast('Приказ отменён. Рабочие с грузом доставят его в город, остальные остановлены.'); this.hud.renderSelection(); }
  commandAttackMove() { this.pendingOrder = 'attackMove'; this.hud.toast('Атака-марш: укажите точку. Отряд будет атаковать встреченных врагов.'); }
  commandHold(){this.pendingOrder=null;this.selection.filter(e=>this.world.units.includes(e)&&e.faction==='player').forEach(u=>u.order={type:'idle'});this.hud.setStatus('Отряд удерживает позицию.');this.hud.renderSelection();}
  commandGatherClosest(kind='any'){
    const workers=this.selection.filter(e=>this.world.units.includes(e)&&e.type==='worker'&&e.faction==='player'&&e.alive);
    if(!workers.length)return;
    this.gatherPreference=kind;
    let assigned=0,delivering=0;
    workers.forEach(u=>{
      // Cargo always goes to the town/storehouse before changing material type.
      if(u.carrying?.amount>0){
        if(this.orderWorkerDelivery(u,kind)){delivering++;assigned++;return;}
      }
      const options=this.world.resources.filter(node=>node.amount>0&&(kind==='any'||node.kind===kind)).sort((a,b)=>Math.hypot(a.x-u.x,a.z-u.z)-Math.hypot(b.x-u.x,b.z-u.z));
      const n=options[0];
      if(!n)return;
      this.assignGather(u,n);assigned++;
    });
    const label=kind==='any'?'ближайшего ресурса':({wood:'дерева',stone:'камня',gold:'золота',iron:'железа',coal:'угля',food:'пищи'}[kind]||kind);
    this.hud.setStatus(assigned?`Назначена добыча: ${label}. ${delivering?`${delivering} рабочих сначала доставят уже собранный груз. `:''}Городской центр принимает ресурсы без отдельного склада.`:'Поблизости нет доступного месторождения этого типа.');
    this.hud.updateResources();
    this.hud.renderSelection();
  }
  commandFarmClosest(){const workers=this.selection.filter(e=>this.world.units.includes(e)&&e.type==='worker');const farms=this.world.buildings.filter(b=>b.factionId===this.playerFaction&&['farm','livestock','fishingHut','herbGarden','saltworks','slaughterhouse','mine','quarry','sawmill'].includes(b.type)&&b.complete);if(!workers.length||!farms.length){this.hud.toast('Нужны крестьяне и построенное производственное здание.');return;}workers.forEach(u=>{const farm=farms.slice().sort((a,b)=>Math.hypot(a.x-u.x,a.z-u.z)-Math.hypot(b.x-u.x,b.z-u.z))[0];this.assignFarm(u,farm);});this.hud.renderSelection();}

  commandFlatten() {
    const workers=this.selection.filter(entity=>this.world.units.includes(entity)&&entity.faction==='player'&&entity.type==='worker'&&entity.alive);
    if(!workers.length){this.hud.toast('Выберите крестьян для разравнивания.');return;}
    this.pendingOrder='flatten';this.hud.setStatus('Укажите центр участка правой кнопкой мыши.');this.hud.toast('Выберите ровную площадку под застройку.');
  }

  assignFlattenTask(x,z,workers) {
    const point=this.terrain.nearestWalkable(x,z);
    const task={id:`flatten-${Math.round(this.elapsed*1000)}-${this.landscapingTasks.length}`,x:point.x,z:point.z,radius:13,targetHeight:this.terrain.getHeight(point.x,point.z),progress:0,done:false};
    this.landscapingTasks.push(task);
    for(const worker of workers)this.issueOrder(worker,{type:'flatten',target:task});
    this.hud.setStatus(`Разравнивание участка · ${workers.length} рабочих`);this.hud.renderSelection();
    return task;
  }

  updateLandscaping(dt) {
    if(!this.landscapingTasks.length)return;
    for(const task of this.landscapingTasks){
      if(task.done)continue;
      const workers=this.world.units.filter(unit=>unit.alive&&unit.type==='worker'&&unit.order?.type==='flatten'&&unit.order.target===task);
      const active=workers.filter(worker=>Math.hypot(worker.x-task.x,worker.z-task.z)<=task.radius+7);
      if(!active.length)continue;
      task.progress=Math.min(1,task.progress+dt*active.length/22);
      if(task.progress>=1){
        this.terrain.sculpt(task.x,task.z,'flatten',task.radius,.9,task.targetHeight);
        for(const unit of this.world.units)if(Math.hypot(unit.x-task.x,unit.z-task.z)<=task.radius+4)unit.mesh.position.y=this.terrain.getHeight(unit.x,unit.z);
        for(const building of this.world.buildings)if(Math.hypot(building.x-task.x,building.z-task.z)<=task.radius+building.radius)building.mesh.position.y=this.terrain.getHeight(building.x,building.z);
        for(const node of this.world.resources)if(Math.hypot(node.x-task.x,node.z-task.z)<=task.radius+3)node.mesh.position.y=this.terrain.getHeight(node.x,node.z);
        task.done=true;for(const worker of workers)if(worker.order?.target===task)worker.order={type:'idle'};
        this.hud.toast('Участок разровнен.');this.hud.renderSelection();
      }
    }
    this.landscapingTasks=this.landscapingTasks.filter(task=>!task.done);
  }

  commandLoadTransport() {
    const ships=this.selection.filter(unit=>this.world.units.includes(unit)&&unit.factionId===this.playerFaction&&unit.type==='transportShip'&&unit.alive);
    if(!ships.length){this.hud.toast('Выберите транспортный корабль.');return 0;}
    let loaded=0;
    for(const ship of ships){
      ship.passengers ||= [];
      const capacity=UNITS.transportShip.capacity||6;
      for(const unit of this.world.units.filter(unit=>unit!==ship&&unit.alive&&unit.factionId===ship.factionId&&!unit.transportedBy&&UNITS[unit.type]?.role!=='naval').sort((a,b)=>Math.hypot(a.x-ship.x,a.z-ship.z)-Math.hypot(b.x-ship.x,b.z-ship.z))){
        if(ship.passengers.length>=capacity)break;
        if(Math.hypot(unit.x-ship.x,unit.z-ship.z)>26)break;
        ship.passengers.push(unit.id);unit.transportedBy=ship.id;unit.order={type:'idle'};unit.mesh.visible=false;loaded++;
      }
    }
    this.hud.toast(loaded?`На корабли погружено юнитов: ${loaded}.`:'Рядом нет союзных юнитов или трюм заполнен.');
    if(loaded)this.recordScore(this.playerFaction,'naval',{amount:8,note:'Погрузка войск'});
    this.hud.renderSelection();this.hud.renderCommands();return loaded;
  }

  commandUnloadTransport() {
    const ships=this.selection.filter(unit=>this.world.units.includes(unit)&&unit.factionId===this.playerFaction&&unit.type==='transportShip'&&unit.alive);
    let unloaded=0;
    for(const ship of ships){
      for(const id of [...(ship.passengers||[])]){
        const unit=this.world.units.find(item=>item.id===id&&item.alive&&item.transportedBy===ship.id);if(!unit)continue;
        let point=null;
        for(let radius=9;radius<=42&&!point;radius+=3)for(let sample=0;sample<24;sample++){
          const angle=sample/24*Math.PI*2,x=ship.x+Math.cos(angle)*radius,z=ship.z+Math.sin(angle)*radius;
          if(this.terrain.isWater(x,z))continue;
          const candidate=this.terrain.nearestWalkable(x,z);
          if(this.canOccupyUnitPosition(unit,candidate.x,candidate.z)){point=candidate;break;}
        }
        if(!point)continue;
        unit.x=point.x;unit.z=point.z;unit.mesh.position.set(point.x,this.terrain.getHeight(point.x,point.z),point.z);unit.mesh.visible=true;unit.transportedBy=null;unit.order={type:'idle'};unloaded++;
      }
      ship.passengers=(ship.passengers||[]).filter(id=>this.world.units.some(unit=>unit.id===id&&unit.transportedBy===ship.id));
    }
    this.hud.toast(unloaded?`Высажено на берег: ${unloaded}.`:'Поблизости нет безопасного берега.');
    if(unloaded)this.recordScore(this.playerFaction,'naval',{amount:8,note:'Высадка войск'});
    this.hud.renderSelection();this.hud.renderCommands();return unloaded;
  }

  trainUnit(type){
    const def=UNITS[type];if(!def){this.hud.toast('Этот тип подразделения ещё не доступен.');return;}
    const producerMap={worker:['town'],militia:['recruitment','barracks'],swordsman:['barracks'],spearman:['barracks'],heavyInfantry:['barracks'],shieldbearer:['barracks'],archer:['archery','barracks'],crossbowman:['archery'],lightCavalry:['stable','cavalry'],heavyCavalry:['stable','cavalry'],horseArcher:['stable','cavalry'],musician:['temple'],monk:['temple'],medic:['infirmary'],catapult:['workshop'],ballista:['workshop'],trebuchet:['workshop'],batteringRam:['workshop'],tradeShip:['port'],transportShip:['port','shipyard'],warGalley:['shipyard']};
    const producerTypes=producerMap[type]||[];
    const building=this.selection.find(e=>this.world.buildings.includes(e)&&e.faction==='player'&&e.complete&&producerTypes.includes(e.type));
    if(!building){this.hud.toast(`Выберите: ${producerTypes.map(t=>BUILDINGS[t].name).join(' / ')}.`);return;}
    if(!this.canAfford(this.getUnitCost(type))){this.hud.toast('Недостаточно ресурсов.');return;}
    if(this.population()+this.populationInQueue()+(def.population||1)>this.populationCap()){this.hud.toast('Нет свободного места. Постройте дома.');return;}
    if(!this.spend(this.getUnitCost(type)))return;
    building.queue.push({type,left:def.trainTime||12,total:def.trainTime||12});
    this.hud.toast(`${def.name}: добавлен в очередь (${def.trainTime||12} сек.).`);
    this.hud.renderCommands();this.hud.updateResources();
  }

  upgradeSelectedArmor(tier) {
    const armor = ARMOR_TIERS[tier];
    if (!armor || tier === 'clothing') return false;
    const smithy = this.world.buildings.some(building => building.factionId === this.playerFaction && building.type === 'smithy' && building.complete);
    if (!smithy) { this.hud.toast('Для перевооружения нужна построенная кузница.'); return false; }
    const units = this.selection.filter(unit => this.world.units.includes(unit) && unit.factionId === this.playerFaction && canUpgradeArmor(unit, tier));
    if (!units.length) { this.hud.toast('Нет выбранных бойцов, которым подходит это улучшение.'); return false; }
    const cost = Object.fromEntries(Object.entries(armor.cost).map(([key, amount]) => [key, amount * units.length]));
    if (!this.canAfford(cost)) { this.hud.toast('Недостаточно ресурсов для перевооружения выбранных бойцов.'); return false; }
    this.spend(cost);
    for (const unit of units) { unit.armorTier = tier; unit.armor = armor.armor; }
    this.hud.toast(`${units.length} бойцов получили: ${armor.label}.`);
    this.hud.updateResources(); this.hud.renderSelection(); this.hud.renderCommands();
    return true;
  }

  commandRepairBuilding() {
    const building = this.selection.find(entity => this.world.buildings.includes(entity) && entity.factionId === this.playerFaction);
    if (!building || !building.complete || building.hp >= building.maxHp) return false;
    const worker = this.world.units.filter(unit => unit.factionId === this.playerFaction && unit.type === 'worker' && unit.alive && ['idle','farm','gather'].includes(unit.order?.type))
      .sort((a,b)=>Math.hypot(a.x-building.x,a.z-building.z)-Math.hypot(b.x-building.x,b.z-building.z))[0];
    if (!worker) { this.hud.toast('Нет свободных крестьян для ремонта.'); return false; }
    worker.order = { type:'repair', target:building };
    this.hud.toast(`Крестьянин направлен на ремонт: ${BUILDINGS[building.type].name}.`);
    this.hud.renderSelection(); return true;
  }
  updateRepairs(dt) {
    for (const building of this.world.buildings) {
      if (!building.complete || building.hp >= building.maxHp) continue;
      const workers = this.world.units.filter(unit => unit.alive && unit.type==='worker' && unit.factionId===building.factionId && unit.order?.type==='repair' && unit.order.target===building && Math.hypot(unit.x-building.x,unit.z-building.z)<building.radius+unit.radius+3.2);
      if (!workers.length) continue;
      const stock = this.getFactionStock(building.factionId);
      const woodCost = workers.length * dt * .12;
      if ((stock.wood || 0) < woodCost) continue;
      stock.wood -= woodCost;
      const repair = this.getResearchBonuses(building.factionId).repair || 0;
      building.hp = Math.min(building.maxHp, building.hp + workers.length * 2.2 * dt * (1+repair));
      if (building.burning && building.hp > building.maxHp * .65) building.burning = false;
      building.condition = building.burning ? 'burning' : (building.hp >= building.maxHp ? 'normal' : 'damaged');
      this.world.updateHealth(building);
      if (building.hp >= building.maxHp) { for (const worker of workers) worker.order={type:'idle'}; if (building.factionId===this.playerFaction) this.hud.toast(`${BUILDINGS[building.type].name}: ремонт завершён.`); }
    }
  }
  updateBuildingConditions(dt) {
    for (const building of [...this.world.buildings]) {
      if (!building.burning) continue;
      building.hp -= dt * 1.25; building.condition='burning'; this.world.updateHealth(building);
      if (building.hp <= 0) this.applyDamage(building, 1, null);
    }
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
  dispose() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.eventController?.abort();
    this.input?.dispose?.();
    this.hud?.dispose?.();
    this.fog?.dispose?.();
    this.environment?.dispose?.();
    this.terrain?.dispose?.();
    const disposeMaterial = material => {
      if (!material) return;
      const list = Array.isArray(material) ? material : [material];
      for (const item of list) {
        for (const value of Object.values(item)) if (value?.isTexture) value.dispose?.();
        item.dispose?.();
      }
    };
    this.scene?.traverse?.(object => {
      object.geometry?.dispose?.();
      disposeMaterial(object.material);
    });
    this.renderer?.renderLists?.dispose?.();
    this.renderer?.dispose?.();
    this.renderer?.forceContextLoss?.();
    this.renderer?.domElement?.remove?.();
    this.viewport?.replaceChildren?.();
  }

  togglePause() {
    this.paused=!this.paused;
    const overlay=document.getElementById('pause-overlay');
    if(this.config.observerMode){overlay?.classList.add('hidden');overlay?.setAttribute('aria-hidden','true');}
    else {overlay?.classList.toggle('hidden',!this.paused);overlay?.setAttribute('aria-hidden',String(!this.paused));}
    this.hud.toast(this.paused?(this.config.observerMode?'Наблюдение остановлено. Можно осматривать карту и статистику.':'Пауза.'):(this.config.observerMode?'Наблюдение продолжается.':'Игра продолжается.'));
    this.hud.updateResources();this.hud.updateObserverPlayback?.();
  }
  openPauseMenu(){if(!this.paused)this.togglePause();else{const overlay=document.getElementById('pause-overlay');overlay?.classList.remove('hidden');overlay?.setAttribute('aria-hidden','false');}}
  setFrameLimit(value){this.frameLimit=Math.max(0,Math.min(360,Number(value)||0));this.config.clientSettings={...(this.config.clientSettings||{}),fpsLimit:this.frameLimit};}
  applyGraphicsSettings(settings={}){
    const quality=settings.graphicsQuality||'medium';
    const ratio=quality==='low'?Math.min(1,window.devicePixelRatio||1):quality==='high'?Math.min(2,window.devicePixelRatio||1):Math.min(1.5,window.devicePixelRatio||1);
    this.renderer.setPixelRatio(ratio);this.renderer.shadowMap.enabled=settings.shadows!==false&&quality!=='low';this.renderer.shadowMap.needsUpdate=true;
    fitRenderer(this.camera,this.renderer,this.viewport);
    this.setFrameLimit(settings.fpsLimit);document.documentElement.style.setProperty('--ui-scale',String((Number(settings.uiScale)||100)/100));
  }
  setSpeed(value) { const max = 128; this.speed = Math.min(max, normalizeTimeSpeed(value)); this.hud.updateResources(); }
  cycleSpeed(direction = 1) { this.speed = nextTimeSpeed(this.speed, direction, 128); this.hud.updateResources(); }
  zoomCamera(delta) { const maxDistance = this.config.observerMode ? this.mapSize * 1.72 : Math.max(170, this.mapSize * .65); this.cameraDistance = THREE.MathUtils.clamp(this.cameraDistance + delta * .05, 28, maxDistance); this.applyCamera(); }
  rotateCamera(deltaYaw, deltaPitch = 0) { this.cameraYaw += deltaYaw; this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + deltaPitch, .30, 1.568); this.applyCamera(); }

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
    if (this.config.observerMode) this.cameraDistance = Math.min(this.cameraDistance, Math.max(170, Math.min(420, this.mapSize * .22)));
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
