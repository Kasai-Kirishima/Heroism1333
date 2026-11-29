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

export class Terrain {
  constructor(scene, config = {}) {
    this.scene = scene;
    this.mapData = config.mapData || null;
    this.size = Number(this.mapData?.size || config.mapSize) || 420;
    this.half = this.size / 2;
    this.seed = Number(this.mapData?.seed || config.seed) || 1333;
    const reliefValue = Number(this.mapData?.relief ?? config.relief ?? 58);
    this.relief = THREE.MathUtils.clamp(reliefValue > 1 ? reliefValue / 100 : reliefValue, 0, 1);
    this.waterAmount = THREE.MathUtils.clamp(Number(config.water ?? 34) / 100, 0, 1);
    this.hills = Array.isArray(this.mapData?.hills) ? this.mapData.hills.map(h => ({ ...h })) : [];
    this.edits = Array.isArray(this.mapData?.edits) ? this.mapData.edits.map(e => ({ ...e })) : [];
    this.waterBodies = Array.isArray(this.mapData?.water) ? this.mapData.water.map(w => ({ ...w })) : [];
    this.waterMeshes = [];
    if (!Array.isArray(this.mapData?.hills)) this.makeHills();
    if (!Array.isArray(this.mapData?.water)) this.makeInitialWater();
    this.segments = Math.max(100, Math.min(190, Math.round(this.size / 1.9)));
    this.geometry = new THREE.PlaneGeometry(this.size, this.size, this.segments, this.segments);
    const pos = this.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = -pos.getY(i);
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

  makeHills() {
    const rand = mulberry32(this.seed);
    const count = Math.round(8 + this.relief * 15);
    for (let i = 0; i < count; i++) {
      const angle = rand() * Math.PI * 2;
      const distance = this.size * (.08 + rand() * .35);
      this.hills.push({
        x: Math.cos(angle) * distance,
        z: Math.sin(angle) * distance,
        radius: this.size * (.035 + rand() * .085),
        height: (.85 + rand() * 4.0) * this.relief
      });
    }
  }

  makeInitialWater() {
    const rand = mulberry32(this.seed ^ 0x5f3759df);
    const count = Math.round(this.waterAmount * 5);
    const safeX = this.size * .36 + 40;
    let attempts = 0;
    while (this.waterBodies.length < count && attempts++ < count * 12 + 10) {
      const x = (rand() - .5) * this.size * .78;
      const z = (rand() - .5) * this.size * .78;
      if (Math.abs(x) < safeX + 34 && Math.abs(z) < 36) continue;
      this.waterBodies.push({ x, z, rx: 9 + rand() * 12, rz: 7 + rand() * 10 });
    }
    // A shallow central stream gives the generated map a recognisable landmark without cutting off both bases.
    if (this.waterAmount > .2) {
      const side = rand() > .5 ? 1 : -1;
      this.waterBodies.push({ x: 0, z: side * this.size * .15, rx: 13 + rand() * 6, rz: 10 + rand() * 5 });
    }
    if (this.waterAmount > .72) {
      this.waterBodies.push({ x: 0, z: -this.size * .18, rx: 28, rz: 9 });
    }
    for (const body of this.waterBodies) body.level = this.baseHeight(body.x, body.z) - .62;
  }

  baseHeight(x, z) {
    let h = this.relief * (
      (Math.sin(x * .035 + Math.sin(z * .018)) * .62 +
      Math.cos(z * .046 - x * .013) * .43 +
      Math.sin((x + z) * .074) * .21) * 2.0
    );
    for (const hill of this.hills) {
      const d = Math.hypot(x - hill.x, z - hill.z);
      if (d < hill.radius * 2.2) h += hill.height * Math.exp(-(d * d) / (hill.radius * hill.radius * .82));
    }
    return h;
  }

  isWater(x, z) {
    return this.waterBodies.some(w => ((x - w.x) / w.rx) ** 2 + ((z - w.z) / w.rz) ** 2 < .94);
  }

  getHeight(x, z) {
    const water = this.waterBodies.find(w => ((x - w.x) / w.rx) ** 2 + ((z - w.z) / w.rz) ** 2 < .94);
    if (water) return (Number.isFinite(water.level) ? water.level : this.baseHeight(water.x, water.z) - .62) - .82;
    let h = this.baseHeight(x, z);
    for (const edit of this.edits) {
      const d = Math.hypot(x - edit.x, z - edit.z);
      if (d > edit.radius * 1.7) continue;
      const influence = Math.exp(-(d * d) / (edit.radius * edit.radius * .55));
      h += edit.delta * influence;
    }
    return h;
  }

  makeWaterMeshes() {
    for (const mesh of this.waterMeshes) {
      this.scene.remove(mesh);
      mesh.geometry?.dispose?.();
      if (Array.isArray(mesh.material)) mesh.material.forEach(m => m.dispose?.());
      else mesh.material?.dispose?.();
    }
    this.waterMeshes = [];
    for (const body of this.waterBodies) {
      if (!Number.isFinite(body.level)) body.level = this.baseHeight(body.x, body.z) - .62;
      const shore = new THREE.Mesh(
        new THREE.RingGeometry(.92, 1.06, 56),
        new THREE.MeshStandardMaterial({ color: 0x9b916b, roughness: 1, side: THREE.DoubleSide })
      );
      shore.rotation.x = -Math.PI / 2;
      shore.position.set(body.x, body.level + .06, body.z);
      shore.scale.set(body.rx, body.rz, 1);
      shore.receiveShadow = true;
      this.scene.add(shore);
      const water = new THREE.Mesh(
        new THREE.CircleGeometry(1, 56),
        new THREE.MeshStandardMaterial({ color: 0x477f88, roughness: .24, metalness: .12, transparent: true, opacity: .92, side: THREE.DoubleSide })
      );
      water.rotation.x = -Math.PI / 2;
      water.position.set(body.x, body.level, body.z);
      water.scale.set(body.rx, body.rz, 1);
      water.receiveShadow = true;
      this.scene.add(water);
      this.waterMeshes.push(shore, water);
    }
  }

  refreshGeometry() {
    const pos = this.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, this.getHeight(pos.getX(i), pos.getZ(i)));
    }
    pos.needsUpdate = true;
    this.updateColors();
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
  }

  updateColors() {
    const pos = this.geometry.attributes.position;
    const colors = this.geometry.attributes.color;
    const low = new THREE.Color(0x686f4c);
    const meadow = new THREE.Color(0x879263);
    const high = new THREE.Color(0x77796a);
    const rock = new THREE.Color(0xa5a18e);
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i);
      let c;
      if (h < -.8) c = new THREE.Color(0x6e887b);
      else if (h < .55) c = low.clone().lerp(meadow, THREE.MathUtils.clamp((h + .3) / .85, 0, 1));
      else c = meadow.clone().lerp(high, THREE.MathUtils.clamp((h - .55) / 3.2, 0, 1));
      if (h > 2.2) c.lerp(rock, THREE.MathUtils.clamp((h - 2.2) / 2.2, 0, .7));
      colors.setXYZ(i, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;
  }

  sculpt(x, z, mode = 'raise', radius = 12, strength = .9) {
    const delta = mode === 'lower' ? -Math.abs(strength) : Math.abs(strength);
    this.edits.push({ x, z, radius, delta });
    this.refreshGeometry();
  }

  addWater(x, z, radius = 12) {
    if (this.waterBodies.length >= 14) return false;
    this.waterBodies.push({ x, z, rx: radius, rz: radius * .78, level: this.baseHeight(x, z) - .62 });
    this.refreshGeometry();
    this.makeWaterMeshes();
    return true;
  }

  removeWater(x, z) {
    let best = -1, distance = Infinity;
    this.waterBodies.forEach((w, i) => {
      const d = Math.hypot((x - w.x) / w.rx, (z - w.z) / w.rz);
      if (d < distance) { distance = d; best = i; }
    });
    if (best < 0 || distance > 1.25) return false;
    this.waterBodies.splice(best, 1);
    this.refreshGeometry();
    this.makeWaterMeshes();
    return true;
  }

  isWalkable(x, z) {
    return Math.abs(x) < this.half - 4 && Math.abs(z) < this.half - 4 && !this.isWater(x, z);
  }

  nearestWalkable(x, z) {
    if (this.isWalkable(x, z)) return { x, z };
    for (let r = 2; r <= 36; r += 2) {
      for (let a = 0; a < 24; a++) {
        const angle = a / 24 * Math.PI * 2;
        const px = x + Math.cos(angle) * r, pz = z + Math.sin(angle) * r;
        if (this.isWalkable(px, pz)) return { x: px, z: pz };
      }
    }
    return { x: THREE.MathUtils.clamp(x, -this.half + 8, this.half - 8), z: THREE.MathUtils.clamp(z, -this.half + 8, this.half - 8) };
  }

  exportData() {
    return {
      title: 'Heroism 1333 custom map', version: 1, size: this.size, seed: this.seed,
      relief: this.relief, water: this.waterBodies.map(w => ({ ...w })),
      hills: this.hills.map(h => ({ ...h })), edits: this.edits.map(e => ({ ...e }))
    };
  }
}
