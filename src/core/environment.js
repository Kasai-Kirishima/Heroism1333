import * as THREE from 'three';

const WEATHER = {
  clear:   { label: 'Ясно',   fog: 1.0,  sun: 1.0,  cloud: 1.0 },
  cloudy:  { label: 'Облачно',fog: 1.18, sun: .76,  cloud: .78 },
  rain:    { label: 'Дождь',  fog: 1.65, sun: .58,  cloud: .62 },
  fog:     { label: 'Туман',  fog: 3.25, sun: .68,  cloud: .72 },
  snow:    { label: 'Снег',   fog: 2.0,  sun: .72,  cloud: .76 }
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function smoothstep(a, b, x) {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export class Environment {
  constructor(scene, sun, hemi, terrain, config = {}) {
    this.scene = scene;
    this.sun = sun;
    this.hemi = hemi;
    this.terrain = terrain;
    this.random = mulberry32((Number(config.seed) || 1333) ^ 0x6d2b79f5);
    this.weather = config.startWeather && config.startWeather !== 'random'
      ? config.startWeather
      : this.pickWeather(config.season || 'Весна');
    this.nextWeatherIn = 48 + this.random() * 62;
    this.elapsed = 0;
    this.startHour = THREE.MathUtils.clamp(Number(config.startHour ?? 6), 0, 23);
    this.baseFog = scene.fog?.density || .0008;
    this.focus = new THREE.Vector3();
    this.tempObject = new THREE.Object3D();
    this.dayColor = new THREE.Color(0x8b9d9b);
    this.nightColor = new THREE.Color(0x3c4e5c);
    this.dawnColor = new THREE.Color(0xc58a68);
    this.cloudColor = new THREE.Color(0x687b80);
    this.fogColor = new THREE.Color(0xaebbb7);
    this.snowColor = new THREE.Color(0xb4c1c8);
    this.warmSunColor = new THREE.Color(1, .67, .42);
    this.daySkyLight = new THREE.Color(0xdce9df);
    this.nightSkyLight = new THREE.Color(0x93a6b8);
    this.dayGroundLight = new THREE.Color(0x4a4634);
    this.nightGroundLight = new THREE.Color(0x4b5957);
    this.cloudSunColor = new THREE.Color(.72, .79, .82);
    this.whiteSunColor = new THREE.Color(1, 1, 1);
    this.mixColor = new THREE.Color();
    this.rain = this.createParticles('rain', 320);
    this.snow = this.createParticles('snow', 190);
    this.rain.visible = this.weather === 'rain';
    this.snow.visible = this.weather === 'snow';
    this.sun.target.position.set(0, 0, 0);
    this.scene.add(this.sun.target);
    this.apply(this.startHour, new THREE.Vector3());
  }

  createParticles(kind, count) {
    const geometry = kind === 'rain'
      ? new THREE.CylinderGeometry(.018, .018, 1.8, 4)
      : new THREE.SphereGeometry(.105, 5, 4);
    const material = new THREE.MeshBasicMaterial({
      color: kind === 'rain' ? 0xb6d3df : 0xf0f3f0,
      transparent: true,
      opacity: kind === 'rain' ? .48 : .85,
      depthWrite: false
    });
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.name = kind === 'rain' ? 'Rain particles' : 'Snow particles';
    mesh.frustumCulled = false;
    mesh.userData.kind = kind;
    mesh.userData.count = count;
    mesh.userData.positions = Array.from({ length: count }, () => ({
      x: (this.random() - .5) * 100,
      z: (this.random() - .5) * 100,
      y: 5 + this.random() * 25,
      drift: (this.random() - .5) * (kind === 'snow' ? 2.2 : .65),
      fall: kind === 'snow' ? 2.1 + this.random() * 2.1 : 15 + this.random() * 12,
      ground: null,
      scale: kind === 'snow' ? .55 + this.random() * .9 : .8 + this.random() * .6
    }));
    this.scene.add(mesh);
    return mesh;
  }

  pickWeather(season) {
    const r = this.random();
    if (season === 'Зима') return r < .38 ? 'snow' : r < .62 ? 'fog' : r < .82 ? 'cloudy' : 'clear';
    if (season === 'Осень') return r < .32 ? 'rain' : r < .52 ? 'fog' : r < .78 ? 'cloudy' : 'clear';
    if (season === 'Весна') return r < .28 ? 'rain' : r < .43 ? 'fog' : r < .69 ? 'cloudy' : 'clear';
    return r < .18 ? 'rain' : r < .29 ? 'fog' : r < .58 ? 'cloudy' : 'clear';
  }

  setWeather(next) {
    this.weather = WEATHER[next] ? next : 'clear';
    this.rain.visible = this.weather === 'rain';
    this.snow.visible = this.weather === 'snow';
    if (this.rain.visible) this.resetParticles(this.rain);
    if (this.snow.visible) this.resetParticles(this.snow);
  }

  resetParticles(mesh) {
    const positions = mesh.userData.positions;
    for (const p of positions) {
      p.x = (this.random() - .5) * 108;
      p.z = (this.random() - .5) * 108;
      p.y = 7 + this.random() * 25;
      p.ground = null;
    }
  }

  update(dt, elapsed, season, focus = this.focus) {
    this.elapsed = elapsed;
    this.nextWeatherIn -= dt;
    if (this.nextWeatherIn <= 0) {
      const options = ['clear', 'cloudy', 'rain', 'fog', 'snow'].filter(x => x !== this.weather);
      const candidate = this.pickWeather(season);
      this.setWeather(options.includes(candidate) ? candidate : options[Math.floor(this.random() * options.length)]);
      this.nextWeatherIn = 48 + this.random() * 72;
    }
    const hour = (this.startHour + (elapsed % 90) / 90 * 24) % 24;
    this.apply(hour, focus, season);
    if (this.rain.visible) this.updateParticles(this.rain, dt, focus, true);
    if (this.snow.visible) this.updateParticles(this.snow, dt, focus, false);
  }

  apply(hour, focus, season = 'Весна') {
    const sunrise = smoothstep(4.5, 7.3, hour);
    const sunset = 1 - smoothstep(17.1, 20.3, hour);
    const daylight = THREE.MathUtils.clamp(sunrise * sunset, 0, 1);
    const twilight = Math.max(Math.exp(-Math.pow((hour - 6.1) / 1.7, 2)), Math.exp(-Math.pow((hour - 18.2) / 1.8, 2)));
    const weather = WEATHER[this.weather] || WEATHER.clear;
    const dayBase = season === 'Зима' ? 1.55 : 2.0;
    this.sun.intensity = (.30 + daylight * (dayBase * .92) + twilight * .34) * weather.sun;
    this.hemi.intensity = (.82 + daylight * 1.16) * (weather.cloud || 1);
    this.hemi.color.copy(this.nightSkyLight).lerp(this.daySkyLight, daylight);
    this.hemi.groundColor.copy(this.nightGroundLight).lerp(this.dayGroundLight, daylight);

    this.mixColor.copy(this.nightColor).lerp(this.dayColor, daylight);
    this.mixColor.lerp(this.dawnColor, Math.min(.48, twilight * .48));
    if (this.weather === 'cloudy' || this.weather === 'rain') this.mixColor.lerp(this.cloudColor, this.weather === 'rain' ? .52 : .28);
    if (this.weather === 'fog') this.mixColor.lerp(this.fogColor, .56);
    if (this.weather === 'snow') this.mixColor.lerp(this.snowColor, .38);
    if (this.scene.background?.isColor) this.scene.background.copy(this.mixColor);
    if (this.scene.fog?.color) {
      this.scene.fog.color.copy(this.mixColor);
      const nightFactor = 1.18 - daylight * .25;
      const weatherDensity = this.baseFog * weather.fog * nightFactor;
      this.scene.fog.density = this.weather === 'fog' ? Math.max(weatherDensity, .006) : weatherDensity;
    }

    const angle = (hour - 6) / 12 * Math.PI;
    this.sun.position.set(focus.x + Math.cos(angle) * 120, Math.max(18, Math.sin(angle) * 135), focus.z + 55);
    this.sun.target.position.set(focus.x, 0, focus.z);
    const warm = THREE.MathUtils.clamp(twilight * .9, 0, .9);
    this.sun.color.copy(this.whiteSunColor).lerp(this.warmSunColor, warm);
    if (this.weather === 'cloudy' || this.weather === 'rain' || this.weather === 'fog') this.sun.color.lerp(this.cloudSunColor, .3);
  }

  updateParticles(mesh, dt, focus, rain) {
    const positions = mesh.userData.positions;
    const half = 54;
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i];
      p.y -= p.fall * dt;
      p.x += p.drift * dt;
      if (p.ground === null) p.ground = this.terrain.getHeight(focus.x + p.x, focus.z + p.z);
      if (p.y < p.ground + 1.2) {
        p.y = 18 + this.random() * 16;
        p.x = (this.random() - .5) * half * 2;
        p.z = (this.random() - .5) * half * 2;
        p.ground = this.terrain.getHeight(focus.x + p.x, focus.z + p.z);
      }
      this.tempObject.position.set(focus.x + p.x, p.y, focus.z + p.z);
      this.tempObject.rotation.set(rain ? -.18 : 0, 0, rain ? .08 : 0);
      this.tempObject.scale.set(rain ? 1 : p.scale, rain ? p.scale : p.scale, rain ? 1 : p.scale);
      this.tempObject.updateMatrix();
      mesh.setMatrixAt(i, this.tempObject.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  get weatherLabel() { return WEATHER[this.weather]?.label || 'Ясно'; }
  get periodLabel() {
    const hour = (this.startHour + (this.elapsed % 90) / 90 * 24) % 24;
    if (hour < 5 || hour >= 21) return 'Ночь';
    if (hour < 8) return 'Рассвет';
    if (hour < 17) return 'День';
    return 'Закат';
  }

  dispose() {
    for (const mesh of [this.rain, this.snow]) {
      this.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose();
    }
  }
}
