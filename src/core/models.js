import * as THREE from 'three';

const mat = (color, roughness = .88, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

export function makeTree() {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.24, .34, 2.2, 7), mat(0x695039));
  trunk.position.y = 1.1; trunk.castShadow = true; g.add(trunk);
  const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.55, 3.4, 7), mat(0x395b3e));
  leaves.position.y = 3.0; leaves.castShadow = true; leaves.receiveShadow = true; g.add(leaves);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(1.12, 2.7, 7), mat(0x547249));
  crown.position.y = 4.15; crown.castShadow = true; g.add(crown);
  return g;
}

export function makeRock() {
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), mat(0x85877e));
  rock.scale.set(1.2, .78, .95); rock.position.y = .7; rock.rotation.y = Math.random() * 2;
  rock.castShadow = true; rock.receiveShadow = true;
  return rock;
}

export function makeGoldOre() {
  const g = new THREE.Group();
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), mat(0x777970));
  rock.scale.set(1.25,.8,1.0);rock.position.y=.72;rock.rotation.y=.35;rock.castShadow=true;rock.receiveShadow=true;g.add(rock);
  const goldMat=mat(0xc49b45,.48,.22);
  for(let i=0;i<5;i++){
    const nugget=new THREE.Mesh(new THREE.DodecahedronGeometry(.22+Math.random()*.12,0),goldMat);
    const a=i*Math.PI*2/5;nugget.position.set(Math.cos(a)*.72,.8+(i%2)*.24,Math.sin(a)*.65);nugget.scale.y=.65;nugget.castShadow=true;g.add(nugget);
  }
  return g;
}

export function makeBerryBush() {
  const g = new THREE.Group();
  const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(.9, 1), mat(0x496c44));
  bush.scale.set(1.2, .75, 1); bush.position.y = .7; bush.castShadow = true; g.add(bush);
  for (let i = 0; i < 8; i++) {
    const berry = new THREE.Mesh(new THREE.SphereGeometry(.09, 7, 6), mat(0x8b3e38));
    const a = i * Math.PI / 4;
    berry.position.set(Math.cos(a) * .65, .82 + Math.sin(i * 2) * .18, Math.sin(a) * .65); g.add(berry);
  }
  return g;
}

export function makeBuilding(type, color = 0x9b8060) {
  const g = new THREE.Group();
  const stone = mat(0x888477), wood = mat(color), roof = mat(0x60463a), dark = mat(0x342c26);
  if (type === 'town') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.8, 4.6), stone); base.position.y = 1.4; base.castShadow = true; base.receiveShadow = true; g.add(base);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(3.7, 2.5, 3.5), wood); upper.position.set(0, 4.0, 0); upper.castShadow = true; g.add(upper);
    const r = new THREE.Mesh(new THREE.ConeGeometry(3.0, 2.1, 4), roof); r.position.set(0, 6.25, 0); r.rotation.y = Math.PI / 4; r.castShadow = true; g.add(r);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(.75, .9, 4.5, 8), wood); tower.position.set(2.25, 3.0, 1.8); tower.castShadow = true; g.add(tower);
    const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.8, 8), roof); towerRoof.position.set(2.25, 6.1, 1.8); g.add(towerRoof);
    const banner = new THREE.Mesh(new THREE.BoxGeometry(.08, 2.4, 1.25), mat(color)); banner.position.set(2.25, 7.7, 1.8); g.add(banner);
  } else if (type === 'house') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.25, 2.8), wood); base.position.y = 1.12; base.castShadow = true; base.receiveShadow = true; g.add(base);
    const r = new THREE.Mesh(new THREE.ConeGeometry(2.45, 2.05, 4), roof); r.rotation.y = Math.PI / 4; r.position.y = 3.25; r.castShadow = true; g.add(r);
    const door = new THREE.Mesh(new THREE.BoxGeometry(.58, 1.35, .12), dark); door.position.set(0, .68, 1.43); g.add(door);
  } else if (type === 'farm') {
    const shed = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.6, 2.1), wood); shed.position.set(-.7, .8, -.6); shed.castShadow = true; g.add(shed);
    const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1.15, 4), roof); roofMesh.rotation.y = Math.PI / 4; roofMesh.position.set(-.7, 2.1, -.6); g.add(roofMesh);
    const earth = new THREE.Mesh(new THREE.BoxGeometry(3.7, .16, 3.1), mat(0x70573b)); earth.position.set(.7, .12, .8); g.add(earth);
    for (let row = 0; row < 4; row++) for (let col = 0; col < 5; col++) {
      const sprout = new THREE.Mesh(new THREE.ConeGeometry(.11, .55, 4), mat(0x91a15d)); sprout.position.set(-.65 + col * .62, .42, -.35 + row * .7); g.add(sprout);
    }
  } else if (type === 'barracks') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.3, 2.6, 3.6), wood); base.position.y = 1.3; base.castShadow = true; g.add(base);
    const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(3.4, 2.0, 4), roof); roofMesh.rotation.y = Math.PI / 4; roofMesh.position.y = 3.55; roofMesh.castShadow = true; g.add(roofMesh);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.2, .75, .12), mat(0x4f6870)); sign.position.set(0, 2.0, 1.87); g.add(sign);
  } else if (type === 'storehouse') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.25, 3.2), wood); base.position.y = 1.12; base.castShadow = true; g.add(base);
    const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.7, 4), roof); roofMesh.rotation.y = Math.PI / 4; roofMesh.position.y = 3.05; g.add(roofMesh);
    for (let i = -1; i <= 1; i++) { const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.35,.4,.8,8), mat(0x8a6945)); barrel.position.set(i*.85,.42,1.85); g.add(barrel); }
  }
  return g;
}

export function makeUnit(type, faction = 'player', factionColor = null) {
  const g = new THREE.Group();
  const isEnemy = faction === 'enemy';
  const cloth = mat(type === 'worker' ? (factionColor ?? 0xb69a6a) : (factionColor ?? (isEnemy ? 0x914e45 : 0x486c7b)));
  const leather = mat(0x604632), skin = mat(0xc79b75), metal = mat(type === 'worker' ? 0x87765e : 0xabb3ad, .55, .25);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.34, .43, 1.05, 7), cloth); body.position.y = .9; body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.29, 9, 8), skin); head.position.y = 1.65; head.castShadow = true; g.add(head);
  const helmet = new THREE.Mesh(new THREE.ConeGeometry(.34, .48, 8), type === 'worker' ? leather : metal); helmet.position.y = 1.98; helmet.castShadow = true; g.add(helmet);
  const legs = new THREE.Mesh(new THREE.BoxGeometry(.48,.55,.35), leather); legs.position.y=.32; g.add(legs);
  if (type === 'swordsman' || type === 'spearman') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.045,.055,type === 'spearman' ? 2.3 : 1.35,6), leather);
    shaft.position.set(.48,1.05,.05); shaft.rotation.z = type === 'spearman' ? -.12 : -.6; g.add(shaft);
    if (type === 'swordsman') { const blade = new THREE.Mesh(new THREE.BoxGeometry(.08,.65,.1), metal); blade.position.set(.83,1.7,.05); blade.rotation.z=-.6; g.add(blade); }
    else { const tip = new THREE.Mesh(new THREE.ConeGeometry(.13,.35,5), metal); tip.position.set(.75,2.18,.05); tip.rotation.z=-.12; g.add(tip); }
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(.36,.36,.12,8), mat(isEnemy ? 0x6d3731 : 0x9b8050)); shield.rotation.x=Math.PI/2; shield.position.set(-.4,1.05,.15); g.add(shield);
  } else if (type === 'archer') {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(.42,.035,5,12,Math.PI), leather); bow.position.set(.42,1.3,.05); bow.rotation.z=-Math.PI/2; g.add(bow);
    const quiver = new THREE.Mesh(new THREE.BoxGeometry(.2,.6,.2), leather); quiver.position.set(-.3,1.25,-.25); g.add(quiver);
  } else {
    const sack = new THREE.Mesh(new THREE.SphereGeometry(.28,7,6), mat(0x997449)); sack.position.set(-.43,1.02,-.03); sack.castShadow=true; g.add(sack);
    const tool = new THREE.Mesh(new THREE.BoxGeometry(.08,1.1,.09), leather); tool.position.set(.45,1.18,.05); tool.rotation.z=-.35; g.add(tool);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(.48,.57,24), new THREE.MeshBasicMaterial({ color: isEnemy ? 0xd76e5e : 0xd6c18a, side: THREE.DoubleSide, transparent:true, opacity:.8 }));
  ring.rotation.x=-Math.PI/2; ring.position.y=.04; ring.visible=false; g.add(ring);
  g.userData.selectionRing = ring;
  return g;
}

export function addHealthBar(scene, object, color = 0x7bb083) {
  const group = new THREE.Group();
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1.8,.12), new THREE.MeshBasicMaterial({color:0x151b18,side:THREE.DoubleSide}));
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(1.72,.07), new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}));
  fill.position.z=.006; group.add(back,fill); group.position.y=3.2; scene.add(group);
  group.userData.fill=fill; group.userData.object=object;
  return group;
}
