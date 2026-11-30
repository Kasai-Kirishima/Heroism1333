import * as THREE from 'three';

export class InputController {
  constructor(game) {
    this.game = game; this.renderer = game.renderer; this.camera = game.camera; this.viewport = game.viewport;
    this.raycaster = new THREE.Raycaster(); this.pointer = new THREE.Vector2(); this.keys = new Set();
    this.dragging = false; this.rightDragging = false; this.rightMoved = false;
    this.lastPointer = { x: 0, y: 0 }; this.dragStart = null;
    this.bind();
  }

  bind() {
    const el = this.renderer.domElement;
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => this.onDown(e));
    window.addEventListener('pointerup', e => this.onUp(e));
    window.addEventListener('pointermove', e => this.onMove(e));
    el.addEventListener('wheel', e => { e.preventDefault(); this.game.zoomCamera(e.deltaY); }, { passive: false });
    window.addEventListener('keydown', e => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      const achievementsOpen = !document.getElementById('achievement-overlay')?.classList.contains('hidden');
      if (achievementsOpen) {
        if (e.code === 'Escape') { this.game.hud.toggleAchievements(false); e.preventDefault(); }
        return;
      }
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Space') this.game.togglePause();
      if (e.code === 'KeyB') this.game.openBuildMenu?.();
      if (e.code === 'KeyR') this.game.rotateGhost();
      if (e.code === 'KeyF') this.game.commandAttackMove();
      if (e.code === 'KeyH') this.game.commandHold();
      if (e.code === 'KeyG') this.game.commandGatherClosest();
      if (e.code === 'KeyP') this.game.commandFarmClosest();
      if (e.code === 'KeyT') this.game.selectTown();
      if (e.code === 'KeyQ') this.game.cycleFormation();
      if (e.code === 'KeyC') this.game.cycleStance();
      if (e.code === 'KeyM') this.game.commandMove();
      if (e.code === 'KeyV') this.game.commandPatrol();
      if (e.code === 'KeyX') this.game.commandStop();
      if (e.code === 'KeyZ') this.game.cycleSpeed(1);
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.game.cycleSpeed(-1);
      if (e.code === 'Equal' || e.code === 'NumpadAdd') this.game.cycleSpeed(1);
      if (e.code === 'KeyK') this.game.focusSelection();
      if (e.code === 'F1') { e.preventDefault(); this.game.selectTown(); }
      if (e.code === 'F2') { e.preventDefault(); this.game.selectArmy(); }
      if (e.code === 'F3') { e.preventDefault(); this.game.selectWorkers(); }
      if (e.code === 'F4') { e.preventDefault(); this.game.selectAllUnits(); }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyA') { e.preventDefault(); this.game.select(this.game.world.units.filter(u=>u.faction==='player'&&u.type!=='worker')); }
      if ((e.ctrlKey || e.metaKey) && /^Digit[1-9]$/.test(e.code)) { e.preventDefault(); this.game.saveControlGroup(Number(e.code.slice(-1)), e.shiftKey); }
      else if (!e.ctrlKey && !e.metaKey && /^Digit[1-9]$/.test(e.code)) { this.game.selectControlGroup(Number(e.code.slice(-1))); }
      if (e.code === 'Escape') { if (this.game.ghost) this.game.cancelBuild(); else if (this.game.pendingOrder) { this.game.pendingOrder = null; this.game.hud.setStatus('Приказ отменён.'); } else this.game.select([]); }
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
  }

  updatePointer(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  onDown(e) {
    if (e.button !== 0 && e.button !== 2) return;
    this.updatePointer(e); this.lastPointer = { x: e.clientX, y: e.clientY };
    if (e.button === 2) { this.rightDragging = true; this.rightMoved = false; return; }
    if (e.button === 0) {
      this.dragging = true; this.dragStart = { x: e.clientX, y: e.clientY };
    }
  }

  onMove(e) {
    this.updatePointer(e);
    if (this.rightDragging) {
      const dx = e.clientX - this.lastPointer.x, dy = e.clientY - this.lastPointer.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) this.rightMoved = true;
      // Dragging the mouse follows the camera naturally: dragging down tilts toward the ground.
      this.game.rotateCamera(-dx * .006, dy * .0045);
      this.lastPointer = { x: e.clientX, y: e.clientY };
    }
    if (this.dragging && this.dragStart && Math.hypot(e.clientX - this.dragStart.x, e.clientY - this.dragStart.y) > 7) this.dragging = 'box';
    if (this.game.ghost) this.game.updateGhostPointer(this.pointer);
  }

  onUp(e) {
    if (e.button === 2) {
      this.rightDragging = false;
      if (!this.rightMoved) this.rightClick();
      this.rightMoved = false;
      return;
    }
    if (e.button !== 0 || !this.dragging) return;
    if (this.dragging === 'box') this.selectBox(this.dragStart, { x: e.clientX, y: e.clientY }, e.shiftKey || this.game.shiftHeld);
    else this.leftClick(e.shiftKey || this.game.shiftHeld);
    this.dragging = false; this.dragStart = null;
  }

  cast() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const objects = [];
    for (const u of this.game.world.units) objects.push(u.mesh);
    for (const b of this.game.world.buildings) objects.push(b.mesh);
    for (const n of this.game.world.resources) if (n.amount>0 && n.mesh.visible) objects.push(n.mesh);
    objects.push(this.game.ground);
    const hits = this.raycaster.intersectObjects(objects, true);
    if (!hits.length) return null;
    let object = hits[0].object;
    while (object && !object.userData.entity && !object.userData.ground) object = object.parent;
    return object?.userData.entity ? { entity: object.userData.entity, point: hits[0].point } : object?.userData.ground ? { ground: true, point: hits[0].point } : null;
  }

  leftClick(shift) {
    if (this.game.ghost) { this.game.placeGhost(); return; }
    const hit = this.cast();
    
    if (!hit) { if (!shift) this.game.select([]); return; }
    if (hit.entity) {
      const entity = hit.entity;
      const isOwn = entity.faction === 'player';
      const inspectable = this.game.config.observerMode
        ? (this.game.world.units.includes(entity) || this.game.world.buildings.includes(entity))
        : isOwn;
      if (inspectable && (this.game.world.units.includes(entity) || this.game.world.buildings.includes(entity))) {
        if (shift) {
          const current = [...this.game.selection];
          if (current.includes(entity)) this.game.select(current.filter(x => x !== entity));
          else this.game.select([...current, entity]);
        } else this.game.select([entity]);
      }
    } else if (!shift) this.game.select([]);
  }

  rightClick() {
    if (this.game.ghost) { this.game.cancelBuild(); return; }
    const hit = this.cast();
    if (this.game.config.observerMode) return;
    const selected = this.game.selection.filter(e => this.game.world.units.includes(e) && e.faction === 'player');
    if (!selected.length || !hit) return;
    if (hit.entity) {
      const target = hit.entity;
      if (this.game.world.resources.includes(target)) {
        selected.forEach(u => { if (u.type === 'worker') this.game.assignGather(u, target); });
        this.game.hud.renderSelection();
        return;
      }
      if (target.faction === 'player' && this.game.world.buildings.includes(target)) {
        if (!target.complete) {
          const builders=selected.filter(u=>u.type==='worker');
          builders.forEach(worker=>this.game.assignBuild(worker,target));
          if(!builders.length)this.game.hud.toast('Выберите крестьян, затем щёлкните по недостроенному зданию.');
          return;
        }
        if (['farm','livestock'].includes(target.type)) {
          const workers=selected.filter(u=>u.type==='worker');
          workers.forEach(worker=>this.game.assignFarm(worker,target));
          if(workers.length){this.game.hud.renderSelection();return;}
        }
      }
      if (target.faction === 'enemy' && (this.game.world.units.includes(target) || this.game.world.buildings.includes(target))) {
        selected.forEach(u => this.game.issueOrder(u, { type: 'attack', target }));
        this.game.pendingOrder = null;
        this.game.hud.toast('Приказ принят: атаковать выбранную цель.');
        return;
      }
    }
    if (!hit.point) return;
    const point = this.game.terrain.nearestWalkable(hit.point.x, hit.point.z);
    const orderType = this.game.pendingOrder || 'move';
    this.game.pendingOrder = null;
    selected.forEach((unit, index) => {
      const offset=this.game.getFormationOffset(index,selected.length);
      const yaw=this.game.cameraYaw,rx=offset.x*Math.cos(yaw)-offset.z*Math.sin(yaw),rz=offset.x*Math.sin(yaw)+offset.z*Math.cos(yaw);
      const goal=this.game.terrain.nearestWalkable(point.x+rx,point.z+rz);
      const order = orderType === 'patrol'
        ? { type: 'patrol', x: goal.x, z: goal.z, originX: unit.x, originZ: unit.z, returning: false, target: null }
        : { type: orderType, x: goal.x, z: goal.z, target: null };
      this.game.issueOrder(unit, order);
    });
    this.game.hud.setStatus(orderType === 'attackMove' ? 'Отряд наступает и автоматически вступает в бой.' : 'Отряд движется к указанной точке.');
  }

  selectBox(a, b, shift) {
    if (!a || !b) return;
    const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x), minY = Math.min(a.y, b.y), maxY = Math.max(a.y, b.y);
    const found = [];
    for (const unit of this.game.world.units) {
      if (!this.game.config.observerMode && unit.faction !== 'player') continue;
      const v = unit.mesh.position.clone().project(this.camera);
      const rect = this.viewport.getBoundingClientRect();
      const px = (v.x * .5 + .5) * rect.width + rect.left;
      const py = (-v.y * .5 + .5) * rect.height + rect.top;
      if (px >= minX && px <= maxX && py >= minY && py <= maxY) found.push(unit);
    }
    this.game.select(shift ? [...new Set([...this.game.selection, ...found])] : found);
  }

  handleCamera(dt) {
    let right = 0, forward = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;
    if (right || forward) {
      const length = Math.hypot(right, forward) || 1;
      this.game.panCamera(right / length, forward / length, dt);
    }
    this.game.shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }
}
