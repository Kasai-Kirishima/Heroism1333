import * as THREE from 'three';
import { Terrain } from './terrain.js';

export function createScene(viewport, config = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x81918a);
  const mapSize = Number(config.mapSize) || 1024;
  scene.fog = new THREE.FogExp2(0x81918a, Math.max(.0002, .0019 * Math.pow(420 / mapSize, .58)));

  const camera = new THREE.PerspectiveCamera(48, viewport.clientWidth / viewport.clientHeight, 0.1, Math.max(800, (config.mapSize || 420) * 2));
  camera.position.set(68, 65, 74);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const quality = config.clientSettings?.graphicsQuality || 'medium';
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.25 : quality === 'low' ? .72 : .95));
  renderer.setSize(viewport.clientWidth, viewport.clientHeight);
  renderer.shadowMap.enabled = config.clientSettings?.shadows !== false && quality !== 'low';
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.info.autoReset = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  viewport.appendChild(renderer.domElement);

  const hemi = new THREE.HemisphereLight(0xdce9df, 0x4a4634, 2.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe2b5, 2.2);
  sun.position.set(-55, 95, 42);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality === 'high' ? 1536 : 1024, quality === 'high' ? 1536 : 1024);
  sun.shadow.camera.left = -Math.max(100, (config.mapSize || 420) * .44);
  sun.shadow.camera.right = Math.max(100, (config.mapSize || 420) * .44);
  sun.shadow.camera.top = Math.max(100, (config.mapSize || 420) * .44);
  sun.shadow.camera.bottom = -Math.max(100, (config.mapSize || 420) * .44);
  sun.shadow.bias = -0.00025;
  scene.add(sun);

  const terrain = new Terrain(scene, config);
  // No editor/debug grid is rendered on the ground. Terrain coloration and relief
  // provide orientation without the distracting square overlay.

  // Low-poly meadow tufts and natural surface variations.
  const rand = (() => { let a = (Number(config.seed) || 1333) >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
  const grassGeo = new THREE.ConeGeometry(.12, .42, 4);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x9aa46e, roughness: 1 });
  const grassDensity = quality === 'high' ? .36 : quality === 'low' ? .07 : .16;
  const grass = new THREE.InstancedMesh(grassGeo, grassMat, Math.round(terrain.size * grassDensity));
  const dummy = new THREE.Object3D();
  let placed = 0;
  for (let i = 0; i < grass.count; i++) {
    const x = (rand() - .5) * terrain.size * .96, z = (rand() - .5) * terrain.size * .96;
    if (terrain.isWater(x, z)) continue;
    dummy.position.set(x, terrain.getHeight(x, z) + .16, z);
    dummy.rotation.y = rand() * Math.PI * 2;
    const s = .5 + rand() * .85; dummy.scale.set(s, s, s); dummy.updateMatrix();
    grass.setMatrixAt(placed++, dummy.matrix);
  }
  grass.count = placed; grass.instanceMatrix.needsUpdate = true;
  grass.castShadow = false; grass.receiveShadow = quality === 'high'; scene.add(grass);
  return { scene, camera, renderer, sun, hemi, terrain, ground: terrain.mesh };
}

export function fitRenderer(camera, renderer, viewport) {
  const w = Math.max(1, viewport.clientWidth), h = Math.max(1, viewport.clientHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
