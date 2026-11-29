import * as THREE from 'three';

export class FogOfWar {
  constructor(scene, terrain, world) {
    this.scene = scene;
    this.terrain = terrain;
    this.world = world;
    this.resolution = Math.min(360, Math.max(128, Math.ceil(terrain.size / 8)));
    this.cell = terrain.size / this.resolution;
    this.state = new Uint8Array(this.resolution * this.resolution); // 0 unknown, 1 explored, 2 visible
    this.lastSources = [];
    this.mesh = this.createMesh();
    this.scene.add(this.mesh);
    this.update(true);
  }

  createMesh() {
    const r = this.resolution, vertices = r * r * 4;
    const positions = new Float32Array(vertices * 3);
    const colors = new Float32Array(vertices * 4);
    const indices = new Uint32Array(r * r * 6);
    let vi = 0, ii = 0;
    const half = this.terrain.half, cell = this.cell;
    for (let iz = 0; iz < r; iz++) {
      for (let ix = 0; ix < r; ix++) {
        const x0 = -half + ix * cell, x1 = x0 + cell;
        const z0 = -half + iz * cell, z1 = z0 + cell;
        const corners = [[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
        const water = this.terrain.isWater((x0 + x1) / 2, (z0 + z1) / 2);
        let waterLevel = -1.1;
        const lake = this.terrain.waterBodies.find(w => ((x0 + x1) / 2 - w.x) ** 2 / (w.rx ** 2) + ((z0 + z1) / 2 - w.z) ** 2 / (w.rz ** 2) < 1);
        if (lake) waterLevel = lake.level + .16;
        for (const [x,z] of corners) {
          const y = water ? waterLevel : this.terrain.getHeight(x,z) + .42;
          positions[vi*3] = x; positions[vi*3+1] = y; positions[vi*3+2] = z;
          colors[vi*4] = .015; colors[vi*4+1] = .02; colors[vi*4+2] = .025; colors[vi*4+3] = .94;
          vi++;
        }
        const base = vi - 4;
        indices[ii++] = base; indices[ii++] = base+1; indices[ii++] = base+2;
        indices[ii++] = base; indices[ii++] = base+2; indices[ii++] = base+3;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeVertexNormals();
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'Fog of war';
    mesh.renderOrder = 12;
    mesh.frustumCulled = false;
    return mesh;
  }

  sources() {
    const sources = [];
    for (const u of this.world.units) {
      if (u.faction !== 'player' || !u.alive) continue;
      sources.push({ x: u.x, z: u.z, radius: u.type === 'worker' ? 48 : u.type === 'archer' ? 88 : 76 });
    }
    for (const b of this.world.buildings) {
      if (b.faction !== 'player') continue;
      sources.push({ x: b.x, z: b.z, radius: b.type === 'town' ? 116 : 58 });
    }
    return sources;
  }

  update(force = false) {
    const sources = this.sources();
    const r = this.resolution, half = this.terrain.half, cell = this.cell;
    const visible = new Uint8Array(this.state.length);
    for (const source of sources) {
      const minX = Math.max(0, Math.floor((source.x - source.radius + half) / cell));
      const maxX = Math.min(r - 1, Math.ceil((source.x + source.radius + half) / cell));
      const minZ = Math.max(0, Math.floor((source.z - source.radius + half) / cell));
      const maxZ = Math.min(r - 1, Math.ceil((source.z + source.radius + half) / cell));
      const rr = source.radius * source.radius;
      for (let iz = minZ; iz <= maxZ; iz++) {
        const z = -half + (iz + .5) * cell;
        for (let ix = minX; ix <= maxX; ix++) {
          const x = -half + (ix + .5) * cell;
          if ((x-source.x)**2 + (z-source.z)**2 <= rr) visible[iz*r+ix] = 1;
        }
      }
    }
    let changed = force;
    for (let i = 0; i < this.state.length; i++) {
      const next = visible[i] ? 2 : this.state[i] > 0 ? 1 : 0;
      if (next !== this.state[i]) changed = true;
      this.state[i] = next;
    }
    if (changed) this.updateAlpha();
    this.lastSources = sources;
    this.applyEntityVisibility();
  }

  updateAlpha() {
    const colors = this.mesh.geometry.attributes.color;
    for (let i = 0; i < this.state.length; i++) {
      // Explored terrain remains fully visible; only never-visited cells stay covered.
      const alpha = this.state[i] === 0 ? .97 : 0;
      const start = i * 4 * 4;
      colors.array[start+3] = alpha;
      colors.array[start+7] = alpha;
      colors.array[start+11] = alpha;
      colors.array[start+15] = alpha;
    }
    colors.needsUpdate = true;
  }

  cellIndex(x, z) {
    const ix = Math.floor((x + this.terrain.half) / this.cell);
    const iz = Math.floor((z + this.terrain.half) / this.cell);
    if (ix < 0 || iz < 0 || ix >= this.resolution || iz >= this.resolution) return -1;
    return iz * this.resolution + ix;
  }
  isVisible(x, z) { const i = this.cellIndex(x,z); return i >= 0 && this.state[i] === 2; }
  isExplored(x, z) { const i = this.cellIndex(x,z); return i >= 0 && this.state[i] > 0; }

  applyEntityVisibility() {
    for (const entity of [...this.world.units, ...this.world.buildings]) {
      if (entity.faction === 'player') {
        entity.mesh.visible = true;
        if (entity.healthBar) entity.healthBar.visible = entity.selected || entity.hp < entity.maxHp;
      } else {
        const visible = this.isVisible(entity.x, entity.z);
        entity.mesh.visible = visible;
        if (entity.healthBar) entity.healthBar.visible = visible && (entity.selected || entity.hp < entity.maxHp);
      }
    }
    for (const node of this.world.resources) node.mesh.visible = node.amount > 0 && this.isExplored(node.x, node.z);
  }

  drawMinimap(ctx, width, height) {
    // Preserve the terrain already drawn by the HUD and replace only unknown pixels.
    const r = this.resolution;
    const image = ctx.getImageData(0, 0, width, height);
    const pixels = image.data;
    for (let y = 0; y < height; y++) {
      const iz = Math.min(r - 1, Math.floor(y / height * r));
      for (let x = 0; x < width; x++) {
        const ix = Math.min(r - 1, Math.floor(x / width * r));
        if (this.state[iz * r + ix] !== 0) continue;
        const p = (y * width + x) * 4;
        pixels[p] = 4; pixels[p + 1] = 7; pixels[p + 2] = 10; pixels[p + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  refreshHeights() {
    const positions = this.mesh.geometry.attributes.position;
    const r = this.resolution, half = this.terrain.half, cell = this.cell;
    for (let iz = 0; iz < r; iz++) {
      for (let ix = 0; ix < r; ix++) {
        const x0 = -half + ix * cell, x1 = x0 + cell;
        const z0 = -half + iz * cell, z1 = z0 + cell;
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        const water = this.terrain.isWater(cx, cz);
        const lake = this.terrain.waterBodies.find(w => ((cx - w.x) / w.rx) ** 2 + ((cz - w.z) / w.rz) ** 2 < 1);
        const y = water ? (lake ? lake.level + .16 : -1.1) : null;
        const corners = [[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
        const base = (iz * r + ix) * 4;
        for (let k = 0; k < 4; k++) positions.array[(base + k) * 3 + 1] = y ?? (this.terrain.getHeight(corners[k][0], corners[k][1]) + .42);
      }
    }
    positions.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose(); this.mesh.material.dispose();
  }
}
