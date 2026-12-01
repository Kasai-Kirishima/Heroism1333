import * as THREE from 'three';

export class FogOfWar {
  constructor(scene, terrain, world) {
    this.scene = scene;
    this.terrain = terrain;
    this.world = world;
    this.enabled = true;
    this.resolution = Math.min(360, Math.max(128, Math.ceil(terrain.size / 8)));
    this.cell = terrain.size / this.resolution;
    this.state = new Uint8Array(this.resolution * this.resolution); // 0 unknown, 1 explored, 2 visible
    this.lastSources = [];
    this.mesh = this.createMesh();
    this.scene.add(this.mesh);
    this.oceanBorderFog = this.createOceanBorderFog();
    if(this.oceanBorderFog)this.scene.add(this.oceanBorderFog);
    this.update(true);
  }

  coverHeight(x, z) {
    const radius = this.cell * .52;
    let top = Math.max(this.terrain.getHeight(x, z), Number(this.terrain.seaLevel)||0);
    for (const [dx,dz] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) top = Math.max(top, this.terrain.getHeight(x + dx*radius, z + dz*radius));
    return top + 8.0;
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
        for (const [x,z] of corners) {
          // Lift each shared fog vertex above nearby terrain so hilltops cannot peek through.
          const y = this.coverHeight(x,z);
          positions[vi*3] = x; positions[vi*3+1] = y; positions[vi*3+2] = z;
          colors[vi*4] = .008; colors[vi*4+1] = .012; colors[vi*4+2] = .016; colors[vi*4+3] = 1;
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
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'Fog of war';
    mesh.renderOrder = 30000;
    mesh.frustumCulled = false;
    return mesh;
  }

  createOceanBorderFog() {
    // The ocean surface extends beyond the playable terrain square; cover that outer band too.
    if(!this.terrain.oceanMesh)return null;
    const inner=this.terrain.half,outer=this.terrain.size*.9,oceanY=Number(this.terrain.oceanMesh.position?.y??-1.35),y=oceanY+2.0;
    const corners=[
      [-outer,y,-outer],[outer,y,-outer],[outer,y,-inner],[-outer,y,-inner],
      [-outer,y,inner],[outer,y,inner],[outer,y,outer],[-outer,y,outer],
      [-outer,y,-inner],[-inner,y,-inner],[-inner,y,inner],[-outer,y,inner],
      [inner,y,-inner],[outer,y,-inner],[outer,y,inner],[inner,y,inner]
    ];
    const positions=corners.flat();
    const indices=[0,1,2,0,2,3,4,5,6,4,6,7,8,9,10,8,10,11,12,13,14,12,14,15];
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);
    const material=new THREE.MeshBasicMaterial({color:0x020609,depthTest:false,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='Fog of war · open ocean border';
    mesh.renderOrder=30001;
    mesh.frustumCulled=false;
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

  disable() {
    this.enabled = false;
    this.state.fill(2);
    this.mesh.visible = false;
    if(this.oceanBorderFog)this.oceanBorderFog.visible=false;
    this.applyEntityVisibility();
  }

  enable() {
    this.enabled = true;
    this.mesh.visible = true;
    if(this.oceanBorderFog)this.oceanBorderFog.visible=true;
    this.update(true);
  }

  update(force = false) {
    if (!this.enabled) {
      this.state.fill(2);
      this.mesh.visible = false;
      if(this.oceanBorderFog)this.oceanBorderFog.visible=false;
      this.applyEntityVisibility();
      return;
    }
    this.mesh.visible = true;
    if(this.oceanBorderFog)this.oceanBorderFog.visible=true;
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
      const alpha = this.state[i] === 0 ? 1 : 0;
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
  isVisible(x, z) { if (!this.enabled) return true; const i = this.cellIndex(x,z); return i >= 0 && this.state[i] === 2; }
  exploredPercent() { if (!this.enabled) return 100; let count = 0; for (let i = 0; i < this.state.length; i++) if (this.state[i] > 0) count++; return count / this.state.length * 100; }
  isExplored(x, z) { if (!this.enabled) return true; const i = this.cellIndex(x,z); return i >= 0 && this.state[i] > 0; }

  applyEntityVisibility() {
    for (const entity of [...this.world.units, ...this.world.buildings]) {
      if (!this.enabled || entity.faction === 'player') {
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
    if (!this.enabled) return;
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
        const corners = [[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
        const base = (iz * r + ix) * 4;
        for (let k = 0; k < 4; k++) positions.array[(base + k) * 3 + 1] = this.coverHeight(corners[k][0], corners[k][1]);
      }
    }
    positions.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose(); this.mesh.material.dispose();
    if(this.oceanBorderFog){this.scene.remove(this.oceanBorderFog);this.oceanBorderFog.geometry.dispose();this.oceanBorderFog.material.dispose();}
  }
}
