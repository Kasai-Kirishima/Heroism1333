import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function smooth(t) { return t * t * (3 - 2 * t); }
function hash2(x, z, seed) {
  const v = Math.sin(x * 127.1 + z * 311.7 + seed * 0.017) * 43758.5453123;
  return v - Math.floor(v);
}
function valueNoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = smooth(x - ix), fz = smooth(z - iz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, fx), THREE.MathUtils.lerp(c, d, fx), fz) * 2 - 1;
}

const SEA_LEVEL = -1.35;

export class Terrain {
  constructor(scene, config = {}) {
    this.scene = scene;
    this.mapData = config.mapData || null;
    this.size = Number(this.mapData?.size || config.mapSize) || 1024;
    this.half = this.size / 2;
    this.seed = Number(this.mapData?.seed || config.seed) || 1333;
    this.generator = this.mapData?.generator || (this.mapData ? 'plains' : config.generator || 'continents');
    this.relief = THREE.MathUtils.clamp(Number(this.mapData?.relief ?? config.relief ?? 64) / 100, 0, 1);
    this.elevation = THREE.MathUtils.clamp(Number(this.mapData?.elevation ?? config.elevation ?? 58) / 100, 0, 1);
    this.lakeCount = Math.round(THREE.MathUtils.clamp(Number(this.mapData?.lakeCount ?? config.lakeCount ?? 10), 0, 60));
    this.lakeSize = THREE.MathUtils.clamp(Number(this.mapData?.lakeSize ?? config.lakeSize ?? 100) / 100, .35, 2.5);
    this.waterAmount = THREE.MathUtils.clamp(Number(config.water ?? 34) / 100, 0, 1);
    this.resourceDensity = THREE.MathUtils.clamp(Number(config.resourceDensity ?? 100) / 100, .25, 2.5);
    this.forestDensity = THREE.MathUtils.clamp(Number(config.forestDensity ?? 100) / 100, .1, 3);
    this.hills = Array.isArray(this.mapData?.hills) ? this.mapData.hills.map(h => ({ ...h })) : [];
    this.edits = Array.isArray(this.mapData?.edits) ? this.mapData.edits.map(e => ({ ...e })) : [];
    this.waterBodies = Array.isArray(this.mapData?.water) ? this.mapData.water.map(w => ({ ...w })) : [];
    this.landmasses = Array.isArray(this.mapData?.landmasses) ? this.mapData.landmasses.map(m => ({ ...m })) : [];
    this.waterMeshes = [];
    this.oceanMesh = null;
    if (!this.hills.length) this.makeHills();
    if (!this.landmasses.length) this.makeLandmasses();
    if (!Array.isArray(this.mapData?.water)) this.makeInitialWater();
    this.segments = Math.max(160, Math.min(640, Math.round(this.size / 7.5)));
    this.geometry = new THREE.PlaneGeometry(this.size, this.size, this.segments, this.segments);
    const pos = this.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = -pos.getY(i);
      pos.setZ(i, this.getHeight(x, z));
    }
    this.geometry.rotateX(-Math.PI / 2);
    this.geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.geometry.attributes.position.count * 3, 3));
    this.updateColors();
    this.geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.receiveShadow = true;
    this.mesh.userData.ground = true;
    this.mesh.name = 'Editable heightfield';
    this.scene.add(this.mesh);
    this.makeWaterMeshes();
  }

  makeLandmasses() {
    const s = this.size;
    if (this.generator === 'island') {
      this.landmasses = [{ x: 0, z: 0, rx: s * .455, rz: s * .425, coast: .1 }];
    } else if (this.generator === 'archipelago') {
      this.landmasses = [
        { x: -s * .285, z: 0, rx: s * .285, rz: s * .37, coast: .13 },
        { x: s * .285, z: 0, rx: s * .285, rz: s * .37, coast: .13 },
        { x: 0, z: -s * .285, rx: s * .16, rz: s * .19, coast: .12 },
        { x: 0, z: s * .285, rx: s * .16, rz: s * .19, coast: .12 }
      ];
    } else if (this.generator === 'continents') {
      this.landmasses = [
        { x: -s * .275, z: 0, rx: s * .34, rz: s * .49, coast: .08 },
        { x: s * .275, z: 0, rx: s * .34, rz: s * .49, coast: .08 }
      ];
    } else {
      this.landmasses = [{ x: 0, z: 0, rx: s * .7, rz: s * .7, coast: 0 }];
    }
  }

  onLand(x, z) {
    if (!['island', 'archipelago', 'continents'].includes(this.generator)) return true;
    for (const land of this.landmasses) {
      const nx = (x - land.x) / land.rx, nz = (z - land.z) / land.rz;
      const edgeNoise = valueNoise(x * .012, z * .012, this.seed + 91) * (land.coast || 0);
      if (nx * nx + nz * nz < 1 + edgeNoise) return true;
    }
    return false;
  }

  makeHills() {
    const rand = mulberry32(this.seed);
    const mountainMode = this.generator === 'mountains';
    const highlandMode = this.generator === 'highlands';
    const count = mountainMode ? 54 : highlandMode ? 40 : this.generator === 'plains' ? 22 : 32;
    for (let i = 0; i < count; i++) {
      const angle = rand() * Math.PI * 2;
      const distance = this.size * (.06 + rand() * .40);
      const radius = this.size * (mountainMode ? (.018 + rand() * .055) : highlandMode ? (.025 + rand() * .06) : (.018 + rand() * .045));
      const height = (mountainMode ? 17 + rand() * 27 : highlandMode ? 8 + rand() * 15 : this.generator === 'plains' ? 2 + rand() * 5 : 4 + rand() * 11) * (.45 + this.elevation * 1.0) * (.35 + this.relief * .9);
      this.hills.push({ x: Math.cos(angle) * distance, z: Math.sin(angle) * distance, radius, height });
    }
  }

  makeInitialWater() {
    const rand = mulberry32(this.seed ^ 0x5f3759df);
    const count = this.lakeCount;
    let attempts = 0, created = 0;
    while (created < count && attempts++ < count * 45 + 30) {
      const x = (rand() - .5) * this.size * .86;
      const z = (rand() - .5) * this.size * .86;
      if (!this.onLand(x, z)) continue;
      if (Math.abs(x) > this.size * .22 && Math.abs(x) < this.size * .43 && Math.abs(z) < this.size * .15) continue;
      if (Math.hypot(x + this.size * .31, z) < this.size * .12) continue;
      if (Math.hypot(x - this.size * .31, z) < this.size * .12) continue;
      const rx = this.size * (.009 + rand() * .018) * this.lakeSize;
      const rz = this.size * (.007 + rand() * .015) * this.lakeSize;
      this.waterBodies.push({ x, z, rx, rz, level: Math.max(.2, this.baseHeight(x, z) - .5) });
      created++;
    }
  }

  baseHeight(x, z) {
    const broad = valueNoise(x * .0036, z * .0036, this.seed) * 12.5;
    const medium = valueNoise(x * .011, z * .011, this.seed + 11) * 6.8;
    const fine = valueNoise(x * .034, z * .034, this.seed + 29) * 2.35;
    const mountain = this.generator === 'mountains' ? Math.pow(1 - Math.abs(valueNoise(x * .009, z * .009, this.seed + 47)), 1.5) * 15 : 0;
    const plainsScale = this.generator === 'plains' ? .48 : 1;
    const elevationScale = .30 + this.elevation * 1.72;
    let h = (broad + medium * (.55 + this.relief * 1.15) + fine * (.35 + this.relief * 1.05) + mountain) * elevationScale * plainsScale;
    if (this.generator === 'highlands') h += Math.abs(valueNoise(x * .007, z * .007, this.seed + 63)) * 10 * elevationScale;
    if (this.generator === 'mountains') h += Math.abs(valueNoise(x * .018, z * .018, this.seed + 71)) * 7 * elevationScale;
    for (const hill of this.hills) {
      const d = Math.hypot(x - hill.x, z - hill.z);
      if (d < hill.radius * 2.8) h += hill.height * Math.exp(-(d * d) / (hill.radius * hill.radius * .82));
    }
    return h;
  }

  isWater(x, z) {
    if (!this.onLand(x, z)) return true;
    return this.waterBodies.some(w => ((x - w.x) / w.rx) ** 2 + ((z - w.z) / w.rz) ** 2 < .94);
  }

  getHeight(x, z) {
    if (!this.onLand(x, z)) return SEA_LEVEL - 1.1;
    const water = this.waterBodies.find(w => ((x - w.x) / w.rx) ** 2 + ((z - w.z) / w.rz) ** 2 < .94);
    if (water) return (Number.isFinite(water.level) ? water.level : this.baseHeight(water.x, water.z) - .5) - .82;
    let h = this.baseHeight(x, z);
    for (const edit of this.edits) {
      const d = Math.hypot(x - edit.x, z - edit.z);
      if (d > edit.radius * 1.7) continue;
      const influence = Math.exp(-(d * d) / (edit.radius * edit.radius * .55));
      h += edit.delta * influence;
    }
    if (['island', 'archipelago', 'continents'].includes(this.generator)) h = Math.max(-.2, h);
    return h;
  }

  makeWaterMeshes() {
    for (const mesh of this.waterMeshes) {
      this.scene.remove(mesh); mesh.geometry?.dispose?.();
      if (Array.isArray(mesh.material)) mesh.material.forEach(m => m.dispose?.()); else mesh.material?.dispose?.();
    }
    this.waterMeshes = [];
    if (this.oceanMesh) { this.scene.remove(this.oceanMesh); this.oceanMesh.geometry.dispose(); this.oceanMesh.material.dispose(); this.oceanMesh = null; }
    if (['island', 'archipelago', 'continents'].includes(this.generator)) {
      this.oceanMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(this.size * 1.8, this.size * 1.8),
        new THREE.MeshStandardMaterial({ color: 0x285d72, roughness: .3, metalness: .08 })
      );
      this.oceanMesh.rotation.x = -Math.PI / 2;
      this.oceanMesh.position.y = SEA_LEVEL;
      this.oceanMesh.receiveShadow = true;
      this.oceanMesh.name = 'Open sea';
      this.oceanMesh.userData.water = true;
      this.scene.add(this.oceanMesh);
    }
    for (const body of this.waterBodies) {
      if (!Number.isFinite(body.level)) body.level = this.baseHeight(body.x, body.z) - .5;
      const shore = new THREE.Mesh(new THREE.RingGeometry(.92, 1.06, 64), new THREE.MeshStandardMaterial({ color: 0xb0a17a, roughness: 1, side: THREE.DoubleSide }));
      shore.rotation.x = -Math.PI / 2; shore.position.set(body.x, body.level + .06, body.z); shore.scale.set(body.rx, body.rz, 1); shore.receiveShadow = true;
      const water = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: 0x477f9a, roughness: .2, metalness: .12, transparent: true, opacity: .95, side: THREE.DoubleSide }));
      water.rotation.x = -Math.PI / 2; water.position.set(body.x, body.level, body.z); water.scale.set(body.rx, body.rz, 1); water.receiveShadow = true; water.userData.water = true;
      this.scene.add(shore, water); this.waterMeshes.push(shore, water);
    }
  }

  refreshGeometry() {
    const pos = this.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.getHeight(pos.getX(i), pos.getZ(i)));
    pos.needsUpdate = true; this.updateColors(); this.geometry.computeVertexNormals(); this.geometry.computeBoundingSphere();
  }

  updateColors() {
    const pos = this.geometry.attributes.position, colors = this.geometry.attributes.color;
    const low = new THREE.Color(0x5e714b), meadow = new THREE.Color(0x899762), high = new THREE.Color(0x77786b), rock = new THREE.Color(0xa8a18c), snow = new THREE.Color(0xd2d0c4);
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i); let c;
      if (h < -1) c = new THREE.Color(0x597a79);
      else if (h < 2) c = low.clone().lerp(meadow, THREE.MathUtils.clamp((h + .8) / 2.8, 0, 1));
      else c = meadow.clone().lerp(high, THREE.MathUtils.clamp((h - 2) / 20, 0, 1));
      if (h > 14) c.lerp(rock, THREE.MathUtils.clamp((h - 14) / 24, 0, .85));
      if (h > 36) c.lerp(snow, THREE.MathUtils.clamp((h - 36) / 32, 0, .8));
      colors.setXYZ(i, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;
  }

  sculpt(x, z, mode = 'raise', radius = 12, strength = .9) {
    const delta = mode === 'lower' ? -Math.abs(strength) : Math.abs(strength);
    this.edits.push({ x, z, radius, delta }); this.refreshGeometry();
  }

  addWater(x, z, radius = 12) {
    if (this.waterBodies.length >= 100 || !this.onLand(x, z)) return false;
    this.waterBodies.push({ x, z, rx: radius, rz: radius * .78, level: Math.max(.2, this.baseHeight(x, z) - .5) });
    this.refreshGeometry(); this.makeWaterMeshes(); return true;
  }

  removeWater(x, z) {
    let best = -1, distance = Infinity;
    this.waterBodies.forEach((w, i) => { const d = Math.hypot((x - w.x) / w.rx, (z - w.z) / w.rz); if (d < distance) { distance = d; best = i; } });
    if (best < 0 || distance > 1.25) return false;
    this.waterBodies.splice(best, 1); this.refreshGeometry(); this.makeWaterMeshes(); return true;
  }

  isWalkable(x, z) { return Math.abs(x) < this.half - 4 && Math.abs(z) < this.half - 4 && !this.isWater(x, z); }

  nearestWalkable(x, z) {
    if (this.isWalkable(x, z)) return { x, z };
    const maxRadius = Math.min(this.size * .48, 420);
    for (let r = 3; r <= maxRadius; r += 4) {
      const samples = Math.max(24, Math.round(r * .75));
      for (let a = 0; a < samples; a++) {
        const angle = a / samples * Math.PI * 2;
        const px = THREE.MathUtils.clamp(x + Math.cos(angle) * r, -this.half + 8, this.half - 8);
        const pz = THREE.MathUtils.clamp(z + Math.sin(angle) * r, -this.half + 8, this.half - 8);
        if (this.isWalkable(px, pz)) return { x: px, z: pz };
      }
    }
    return { x: THREE.MathUtils.clamp(x, -this.half + 8, this.half - 8), z: THREE.MathUtils.clamp(z, -this.half + 8, this.half - 8) };
  }

  getFootprintStats(x, z, halfExtent, rotation = 0, samples = 4) {
    const cosine = Math.cos(rotation), sine = Math.sin(rotation);
    let minHeight = Infinity, maxHeight = -Infinity;
    let blocked = false;
    const count = Math.max(2, Math.floor(samples));

    // Sample the entire rotated building footprint, not only one axis through
    // its centre. A single steep corner or water tile invalidates placement.
    for (let iz = 0; iz <= count; iz++) {
      const localZ = ((iz / count) * 2 - 1) * halfExtent * 0.9;
      for (let ix = 0; ix <= count; ix++) {
        const localX = ((ix / count) * 2 - 1) * halfExtent * 0.9;
        const px = x + localX * cosine - localZ * sine;
        const pz = z + localX * sine + localZ * cosine;
        if (!this.isWalkable(px, pz)) blocked = true;
        const height = this.getHeight(px, pz);
        minHeight = Math.min(minHeight, height);
        maxHeight = Math.max(maxHeight, height);
      }
    }

    return { minHeight, maxHeight, heightRange: maxHeight - minHeight, blocked };
  }

  exportData() {
    return {
      title: 'Heroism 1333 custom map', version: 2, size: this.size, seed: this.seed,
      generator: this.generator, relief: this.relief * 100, elevation: this.elevation * 100,
      lakeCount: this.waterBodies.length, lakeSize: this.lakeSize * 100,
      landmasses: this.landmasses.map(m => ({ ...m })),
      water: this.waterBodies.map(w => ({ ...w })), hills: this.hills.map(h => ({ ...h })), edits: this.edits.map(e => ({ ...e }))
    };
  }
}
