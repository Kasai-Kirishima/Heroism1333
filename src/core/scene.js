import * as THREE from 'three';

export function createScene(viewport) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x81918a);
  scene.fog = new THREE.FogExp2(0x81918a, 0.0036);

  const camera = new THREE.PerspectiveCamera(43, viewport.clientWidth / viewport.clientHeight, 0.1, 260);
  camera.position.set(48, 48, 54);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.setSize(viewport.clientWidth, viewport.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  viewport.appendChild(renderer.domElement);

  const hemi = new THREE.HemisphereLight(0xdce9df, 0x4a4634, 2.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe2b5, 2.25);
  sun.position.set(-35, 65, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -75; sun.shadow.camera.right = 75;
  sun.shadow.camera.top = 75; sun.shadow.camera.bottom = -75;
  sun.shadow.bias = -0.00025;
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(150, 150),
    new THREE.MeshStandardMaterial({ color: 0x667754, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
  ground.userData.ground = true;
  scene.add(ground);

  const grid = new THREE.GridHelper(150, 75, 0x9da78c, 0x89947b);
  grid.position.y = -0.105;
  grid.material.transparent = true;
  grid.material.opacity = 0.14;
  scene.add(grid);

  // Meadow variations add depth without external texture assets.
  const patchMat = new THREE.MeshStandardMaterial({ color: 0x78875a, roughness: 1, transparent: true, opacity: 0.32 });
  for (let i = 0; i < 65; i++) {
    const r = 2 + Math.random() * 7;
    const patch = new THREE.Mesh(new THREE.CircleGeometry(r, 18), patchMat.clone());
    patch.rotation.x = -Math.PI / 2;
    patch.position.set((Math.random() - .5) * 135, -0.095, (Math.random() - .5) * 135);
    patch.material.opacity = 0.08 + Math.random() * 0.1;
    scene.add(patch);
  }
  return { scene, camera, renderer, sun };
}

export function fitRenderer(camera, renderer, viewport) {
  const w = Math.max(1, viewport.clientWidth), h = Math.max(1, viewport.clientHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
