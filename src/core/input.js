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
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Space') this.game.togglePause();
      if (e.code === 'KeyB') this.game.openBuildMenu?.();
      if (e.code === 'KeyR') this.game.rotateGhost();
      if (e.code === 'KeyF') this.game.commandAttackMove();
      if (e.code === 'KeyE') this.game.toggleMapEditor();
      if (e.code === 'Escape') { if (this.game.mapEditorEnabled) this.game.toggleMapEditor(false); else this.game.cancelBuild(); }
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
    for (const n of this.game.world.resources) if (n.mesh.visible) objects.push(n.mesh);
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
    if (this.game.mapEditorEnabled) { if (hit?.point) this.game.applyMapTool(hit.point); return; }
    if (!hit) { if (!shift) this.game.select([]); return; }
    if (hit.entity) {
      const entity = hit.entity;
      const isOwn = entity.faction === 'player';
      if (isOwn && (this.game.world.units.includes(entity) || this.game.world.buildings.includes(entity))) {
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
    const selected = this.game.selection.filter(e => this.game.world.units.includes(e) && e.faction === 'player');
    if (!selected.length || !hit) return;
    if (hit.entity) {
      const target = hit.entity;
      if (this.game.world.resources.includes(target)) {
        selected.forEach(u => { if (u.type === 'worker') this.game.assignGather(u, target); });
        return;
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
      const column = index % 4, row = Math.floor(index / 4);
      const goal = this.game.terrain.nearestWalkable(point.x + (column - 1.5) * 2.1, point.z + row * 2.1);
      this.game.issueOrder(unit, { type: orderType, x: goal.x, z: goal.z, target: null });
    });
    this.game.hud.setStatus(orderType === 'attackMove' ? 'Отряд наступает и автоматически вступает в бой.' : 'Отряд движется к указанной точке.');
  }

  selectBox(a, b, shift) {
    if (!a || !b) return;
    const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x), minY = Math.min(a.y, b.y), maxY = Math.max(a.y, b.y);
    const found = [];
    for (const unit of this.game.world.units) {
      if (unit.faction !== 'player') continue;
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
