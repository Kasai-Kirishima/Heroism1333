import * as THREE from 'three';

export class InputController {
  constructor(game) {
    this.game = game; this.renderer = game.renderer; this.camera = game.camera; this.viewport = game.viewport;
    this.raycaster = new THREE.Raycaster(); this.pointer = new THREE.Vector2(); this.keys = new Set();
    this.dragging = false; this.rightDragging = false; this.rightMoved = false;
    this.lastPointer = { x: 0, y: 0 }; this.dragStart = null;
    this.touchMode = 'select'; this.touchAdditive = false; this.activeTouches = new Map(); this.touchGesture = null;
    this.selectionRect = document.getElementById('selection-rect');
    this.bind();
  }

  bind() {
    const el = this.renderer.domElement;
    this.abortController = new AbortController();
    const signal = this.abortController.signal;
    el.style.touchAction = 'none';
    el.addEventListener('contextmenu', e => e.preventDefault(), { signal });
    el.addEventListener('pointerdown', e => e.pointerType === 'touch' ? this.onTouchDown(e) : this.onDown(e), { signal });
    window.addEventListener('pointerup', e => e.pointerType === 'touch' ? this.onTouchUp(e) : this.onUp(e), { signal });
    window.addEventListener('pointercancel', e => e.pointerType === 'touch' ? this.onTouchCancel(e) : this.onUp(e), { signal });
    window.addEventListener('pointermove', e => e.pointerType === 'touch' ? this.onTouchMove(e) : this.onMove(e), { signal });
    el.addEventListener('wheel', e => { e.preventDefault(); this.game.zoomCamera(e.deltaY); }, { passive: false, signal });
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
      // Observer mode is strictly inspection-only: camera, time controls and the
      // dashboard remain usable, while all world-command hotkeys are ignored.
      if (this.game.config.observerMode) {
        if (e.code === 'Space') this.game.togglePause();
        else if (e.code === 'KeyZ' || e.code === 'Equal' || e.code === 'NumpadAdd') this.game.cycleSpeed(1);
        else if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.game.cycleSpeed(-1);
        else if (e.code === 'KeyO') this.game.hud.toggleObserverDashboard(true);
        else if (e.code === 'Escape') {
          const dashboard=document.getElementById('observer-dashboard');
          if(dashboard&&!dashboard.classList.contains('hidden'))this.game.hud.toggleObserverDashboard(false);
          else if(this.game.paused)this.game.togglePause();
          e.preventDefault();
        }
        return;
      }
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
      if (e.code === 'KeyU') this.game.toggleArmyPanel?.();
      if (e.code === 'F1') { e.preventDefault(); this.game.selectTown(); }
      if (e.code === 'F2') { e.preventDefault(); this.game.selectArmy(); }
      if (e.code === 'F3') { e.preventDefault(); this.game.selectWorkers(); }
      if (e.code === 'F4') { e.preventDefault(); this.game.selectAllUnits(); }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyA') { e.preventDefault(); this.game.select(this.game.world.units.filter(u=>u.faction==='player'&&u.type!=='worker')); }
      if ((e.ctrlKey || e.metaKey) && /^Digit[1-9]$/.test(e.code)) { e.preventDefault(); this.game.saveControlGroup(Number(e.code.slice(-1)), e.shiftKey); }
      else if (!e.ctrlKey && !e.metaKey && /^Digit[1-9]$/.test(e.code)) { this.game.selectControlGroup(Number(e.code.slice(-1))); }
      if (e.code === 'Escape') {
        const armyManager=document.getElementById('army-manager-overlay');
        if(armyManager&&!armyManager.classList.contains('hidden')){this.game.toggleArmyPanel(false);e.preventDefault();return;}
        const options=document.getElementById('ingame-options-overlay');
        const pause=document.getElementById('pause-overlay');
        if(options&&!options.classList.contains('hidden')){options.classList.add('hidden');pause?.classList.remove('hidden');e.preventDefault();return;}
        if(pause&&!pause.classList.contains('hidden')){if(this.game.paused)this.game.togglePause();else pause.classList.add('hidden');e.preventDefault();return;}
        if (this.game.ghost) this.game.cancelBuild();
        else if (this.game.pendingOrder) { this.game.pendingOrder = null; this.game.hud.setStatus('Приказ отменён.'); }
        else this.game.openPauseMenu();
        e.preventDefault();
      }
    }, { signal });
    window.addEventListener('keyup', e => this.keys.delete(e.code), { signal });
  }

  dispose() { this.abortController?.abort(); this.keys.clear(); this.activeTouches.clear(); }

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
      this.dragging = this.game.ghost && ['road','wall','gate'].includes(this.game.ghostType) ? 'line' : true;
      this.linePlacedDuringDrag = false;
      this.dragStart = { x: e.clientX, y: e.clientY };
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
    if (this.dragging && this.dragging !== 'line' && this.dragStart && Math.hypot(e.clientX - this.dragStart.x, e.clientY - this.dragStart.y) > 7 && !this.game.ghost) this.dragging = 'box';
    if (this.dragging === 'box') this.updateSelectionRect(this.dragStart, { x: e.clientX, y: e.clientY });
    if (this.game.ghost) {
      this.game.updateGhostPointer(this.pointer);
      if (this.dragging === 'line' && this.game.lastLinePlacement) {
        const p=this.game.ghost.position,last=this.game.lastLinePlacement;
        const spacing=this.game.ghostType==='wall'?3.0:2.8;
        if(Math.hypot(p.x-last.x,p.z-last.z)>=spacing){this.game.placeGhost(true);this.linePlacedDuringDrag=true;}
      }
    }
  }

  onUp(e) {
    if (e.button === 2) {
      this.rightDragging = false;
      if (!this.rightMoved) this.rightClick();
      this.rightMoved = false;
      return;
    }
    if (e.button !== 0 || !this.dragging) return;
    if (this.dragging === 'line') {
      if (!this.linePlacedDuringDrag) this.game.placeGhost(true);
      this.linePlacedDuringDrag = false;
    } else if (this.dragging === 'box') this.selectBox(this.dragStart, { x: e.clientX, y: e.clientY }, e.shiftKey || this.game.shiftHeld);
    else this.leftClick(e.shiftKey || this.game.shiftHeld);
    this.hideSelectionRect();
    this.dragging = false; this.dragStart = null;
  }

  setTouchMode(mode) {
    if (!['select', 'move', 'attack', 'camera'].includes(mode)) return;
    this.touchMode = mode;
    document.querySelectorAll('[data-touch-mode]').forEach(button => button.classList.toggle('active', button.dataset.touchMode === mode));
    const labels = { select: 'Выбор', move: 'Перемещение', attack: 'Атака', camera: 'Камера' };
    this.game.hud?.setStatus(`Сенсорный режим: ${labels[mode]}.`);
  }

  setTouchAdditive(value = !this.touchAdditive) {
    this.touchAdditive = Boolean(value);
    document.getElementById('touch-additive')?.classList.toggle('active', this.touchAdditive);
    return this.touchAdditive;
  }

  updateSelectionRect(a, b) {
    if (!this.selectionRect || !a || !b) return;
    const stage = document.querySelector('.game-stage')?.getBoundingClientRect();
    if (!stage) return;
    const left = Math.min(a.x, b.x) - stage.left, top = Math.min(a.y, b.y) - stage.top;
    this.selectionRect.style.left = `${left}px`; this.selectionRect.style.top = `${top}px`;
    this.selectionRect.style.width = `${Math.abs(b.x - a.x)}px`; this.selectionRect.style.height = `${Math.abs(b.y - a.y)}px`;
    this.selectionRect.classList.remove('hidden');
  }

  hideSelectionRect() { this.selectionRect?.classList.add('hidden'); }

  onTouchDown(e) {
    if (e.cancelable) e.preventDefault();
    this.updatePointer(e);
    this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY });
    if (this.activeTouches.size >= 2) {
      const points = [...this.activeTouches.values()];
      const midpoint = { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
      this.touchGesture = { kind: 'pinch', distance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y), midpoint };
      this.dragging = false; this.dragStart = null; this.hideSelectionRect();
      return;
    }
    this.touchGesture = { kind: 'single', id: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false, mode: this.touchMode };
    this.dragStart = { x: e.clientX, y: e.clientY };
    if (this.game.ghost && ['road', 'wall', 'gate'].includes(this.game.ghostType)) {
      this.dragging = 'line'; this.linePlacedDuringDrag = false;
    } else this.dragging = this.touchMode === 'select' ? false : 'touch-command';
  }

  onTouchMove(e) {
    if (!this.activeTouches.has(e.pointerId)) return;
    if (e.cancelable) e.preventDefault();
    const point = this.activeTouches.get(e.pointerId);
    point.lastX = point.x; point.lastY = point.y; point.x = e.clientX; point.y = e.clientY;
    this.updatePointer(e);
    if (this.activeTouches.size >= 2) {
      const points = [...this.activeTouches.values()].slice(0, 2);
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      const midpoint = { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
      if (this.touchGesture?.kind === 'pinch') {
        const delta = this.touchGesture.distance - distance;
        if (Math.abs(delta) > .5) this.game.zoomCamera(delta * 5.5);
        const dx = midpoint.x - this.touchGesture.midpoint.x, dy = midpoint.y - this.touchGesture.midpoint.y;
        const rect = this.viewport.getBoundingClientRect();
        this.game.panCamera(-dx / rect.width * 95, dy / rect.height * 95, .016);
      }
      this.touchGesture = { kind: 'pinch', distance, midpoint };
      return;
    }
    const gesture = this.touchGesture;
    if (!gesture || gesture.kind !== 'single') return;
    const dx = e.clientX - gesture.startX, dy = e.clientY - gesture.startY;
    if (Math.hypot(dx, dy) > 12) gesture.moved = true;
    if (gesture.mode === 'camera') {
      const rect = this.viewport.getBoundingClientRect();
      this.game.panCamera(-(e.clientX - gesture.lastX) / rect.width * 95, (e.clientY - gesture.lastY) / rect.height * 95, .016);
    } else if (gesture.mode === 'select' && gesture.moved && !this.game.ghost) {
      this.dragging = 'box'; this.updateSelectionRect(this.dragStart, { x: e.clientX, y: e.clientY });
    } else if (this.dragging === 'line' && this.game.ghost) {
      this.game.updateGhostPointer(this.pointer);
      const p = this.game.ghost.position, last = this.game.lastLinePlacement;
      const spacing = this.game.ghostType === 'wall' ? 3 : 2.8;
      if (last && Math.hypot(p.x - last.x, p.z - last.z) >= spacing) { this.game.placeGhost(true); this.linePlacedDuringDrag = true; }
    }
    gesture.lastX = e.clientX; gesture.lastY = e.clientY;
  }

  onTouchUp(e) {
    if (!this.activeTouches.has(e.pointerId)) return;
    if (e.cancelable) e.preventDefault();
    const gesture = this.touchGesture;
    this.activeTouches.delete(e.pointerId);
    if (this.activeTouches.size) {
      const points = [...this.activeTouches.values()];
      if (points.length === 1) { points[0].lastX = points[0].x; points[0].lastY = points[0].y; this.touchGesture = { kind: 'pinch', distance: 0, midpoint: { x: points[0].x, y: points[0].y } }; }
      return;
    }
    if (!gesture || gesture.kind === 'pinch') { this.dragging = false; this.dragStart = null; this.hideSelectionRect(); this.touchGesture = null; return; }
    this.updatePointer(e);
    if (this.dragging === 'line') {
      if (!this.linePlacedDuringDrag) this.game.placeGhost(true);
      this.linePlacedDuringDrag = false;
    } else if (this.dragging === 'box') {
      this.selectBox(this.dragStart, { x: e.clientX, y: e.clientY }, this.touchAdditive);
    } else if (!gesture.moved) this.handleTouchTap(gesture.mode);
    this.hideSelectionRect(); this.dragging = false; this.dragStart = null; this.touchGesture = null;
  }

  onTouchCancel(e) {
    this.activeTouches.delete(e.pointerId); this.dragging = false; this.dragStart = null; this.touchGesture = null; this.hideSelectionRect();
  }

  handleTouchTap(mode = 'select') {
    if (this.game.ghost) { this.game.placeGhost(); return; }
    const hit = this.cast();
    const selectedUnits = this.game.selection.filter(entity => this.game.world.units.includes(entity) && entity.faction === 'player');
    if (mode === 'camera') return;
    if (mode === 'select') {
      if (hit?.entity) {
        const isResource = this.game.world.resources.includes(hit.entity);
        const hasWorkers = selectedUnits.some(unit => unit.type === 'worker');
        const actionableBuilding = this.game.world.buildings.includes(hit.entity) && hit.entity.faction === 'player' && (!hit.entity.complete || ['farm','livestock','fishingHut','herbGarden','saltworks','slaughterhouse','mine','quarry','sawmill'].includes(hit.entity.type));
        if ((isResource || actionableBuilding) && hasWorkers) { this.rightClick(); return; }
        this.leftClick(this.touchAdditive);
      } else if (hit?.ground && selectedUnits.length) {
        // On touch devices, the second tap on open ground is the natural move command.
        this.game.pendingOrder = 'move'; this.rightClick();
      } else this.game.select([]);
      return;
    }
    if (mode === 'move') this.game.pendingOrder = 'move';
    else if (mode === 'attack') this.game.pendingOrder = 'attackMove';
    this.rightClick();
    this.setTouchMode('select');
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
        if (['farm','livestock','fishingHut','herbGarden','saltworks','slaughterhouse','mine','quarry','sawmill'].includes(target.type)) {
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
    if(orderType==='flatten'){
      const workers=selected.filter(unit=>unit.type==='worker');
      if(workers.length)this.game.assignFlattenTask(point.x,point.z,workers);
      else this.game.hud.toast('Для разравнивания выберите крестьян.');
      return;
    }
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
    const layout=document.getElementById('camera-layout')?.value||'wasd';
    if (this.keys.has('ArrowUp') || (layout==='wasd'&&this.keys.has('KeyW')) || (layout==='esdf'&&this.keys.has('KeyE'))) forward += 1;
    if (this.keys.has('ArrowDown') || (layout==='wasd'&&this.keys.has('KeyS')) || (layout==='esdf'&&this.keys.has('KeyD'))) forward -= 1;
    if (this.keys.has('ArrowRight') || (layout==='wasd'&&this.keys.has('KeyD')) || (layout==='esdf'&&this.keys.has('KeyF'))) right += 1;
    if (this.keys.has('ArrowLeft') || (layout==='wasd'&&this.keys.has('KeyA')) || (layout==='esdf'&&this.keys.has('KeyS'))) right -= 1;
    if (right || forward) {
      const length = Math.hypot(right, forward) || 1;
      this.game.panCamera(right / length, forward / length, dt);
    }
    this.game.shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }
}
