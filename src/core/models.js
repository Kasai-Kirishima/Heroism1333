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

function addTorch(root, x, y, z, scale = 1) {
  const torch = new THREE.Group();
  torch.position.set(x, y, z);
  const wood = new THREE.Mesh(new THREE.CylinderGeometry(.035 * scale, .055 * scale, .55 * scale, 6), mat(0x57402a));
  wood.position.y = .12 * scale;
  torch.add(wood);
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(.13 * scale, .42 * scale, 6),
    new THREE.MeshStandardMaterial({ color: 0xffa53a, emissive: 0xff6a16, emissiveIntensity: 2.4, roughness: .55 })
  );
  flame.position.y = .48 * scale;
  torch.add(flame);
  const light = new THREE.PointLight(0xffa04c, .0, 12 * scale, 2);
  light.position.set(0, .48 * scale, 0);
  torch.add(light);
  torch.userData.isTorch = true;
  torch.userData.flame = flame;
  torch.userData.light = light;
  torch.visible = false;
  root.add(torch);
  if (!root.userData.torches) root.userData.torches = [];
  root.userData.torches.push(torch);
  return torch;
}

const FACTION_ARCHITECTURE = {
  england:'northern', france:'fortified', hre:'fortified', poland:'central', teutons:'fortified',
  lithuania:'northern', novgorod:'northern', horde:'steppe', venice:'coastal', genoa:'coastal',
  mamluks:'steppe', byzantium:'coastal', yuan:'eastern', kamakura:'eastern', scotland:'northern',
  norway:'northern', brodniki:'steppe', galicia:'central', serbia:'coastal', georgia:'fortified',
  assassins:'steppe', switzerland:'fortified', pirates:'coastal'
};

export function makeBuilding(type, color = 0x9b8060, factionId = 'england', accentColor = 0xc1a36d) {
  const g = new THREE.Group();
  const style = FACTION_ARCHITECTURE[factionId] || 'central';
  const body = mat(color, .9), stone = mat(style === 'steppe' ? 0x9a8a70 : 0x888477), roof = mat(style === 'eastern' ? 0x354e45 : style === 'coastal' ? 0x77493d : 0x60463a);
  const trim = mat(accentColor, .72, .08), dark = mat(0x342c26), field = mat(0x70573b);
  const metal = mat(0x656a69, .55, .3);
  const box = (w,h,d,x,y,z,m=body) => { const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;g.add(o);return o; };
  const cyl = (rt,rb,h,n,x,y,z,m=body) => { const o=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,n),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;g.add(o);return o; };
  const cone = (r,h,n,x,y,z,m=roof) => { const o=new THREE.Mesh(new THREE.ConeGeometry(r,h,n),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;g.add(o);return o; };
  const steepRoof = (w,d,y) => {
    if (style === 'eastern') {
      const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(w*.82,w, .28, 4), roof); tier1.position.set(0,y,0);tier1.rotation.y=Math.PI/4;g.add(tier1);
      const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(w*.48,w*.68,.32,4), roof);tier2.position.set(0,y+.52,0);tier2.rotation.y=Math.PI/4;g.add(tier2);
      cone(w*.13,.55,4,0,y+.92,0,trim);
    } else if (style === 'steppe') {
      const top = box(w*1.9,.22,d*1.9,0,y,0,roof);top.rotation.y=Math.PI/4;
      box(w*1.45,.18,d*1.45,0,y+.28,0,trim);
    } else {
      const r = new THREE.Mesh(new THREE.ConeGeometry(w*1.22, style==='northern'?w*.92:w*.72, 4), roof);r.position.set(0,y,0);r.rotation.y=Math.PI/4;r.castShadow=true;g.add(r);
      if (style === 'northern') box(w*2.0,.14,d*.10,0,y-.28,0,trim);
    }
  };
  const cottage = (w=3.1,h=2.25,d=2.8) => {
    box(w+.18,.22,d+.18,0,.12,0,stone);                 // raised stone foundation
    box(w,h,d,0,h/2+.2,0,body);
    // Timber framing gives houses a stronger silhouette at RTS camera distance.
    for(const x of [-w*.46,w*.46])box(.16,h+.05,.18,x,h*.52+.2,d/2+.05,trim);
    box(w+.08,.15,.18,0,h+.05,d/2+.05,trim);
    box(.15,h+.04,.18,0,h*.52+.2,d/2+.05,trim);
    steepRoof(w*.72,d*.72,h+1.0);
    box(.62,1.48,.14,0,.86,d/2+.08,dark);
    box(.17,.17,.09,.18,1.15,d/2+.16,trim);
    for(const x of [-w*.29,w*.29]){
      box(.55,.62,.12,x,1.35,d/2+.09,mat(0x344b50,.4));
      box(.09,.7,.1,x,1.35,d/2+.17,trim);box(.64,.09,.1,x,1.35,d/2+.17,trim);
      box(.07,.62,.08,x,1.35,d/2+.22,dark);
    }
    // Door frame, stone step and diagonal timber braces make the house readable from the RTS camera.
    box(.78,.12,.48,0,.08,d/2+.3,stone);
    box(.12,1.18,.08,-.23,.9,d/2+.2,trim);box(.12,1.18,.08,.23,.9,d/2+.2,trim);
    const braceA=box(.10,.92,.09,-w*.38,1.38,d/2+.22,trim);braceA.rotation.z=-.42;
    const braceB=box(.10,.92,.09,w*.38,1.38,d/2+.22,trim);braceB.rotation.z=.42;
    const chimney=box(.42,1.25,.45,w*.31,h+.65,-d*.18,stone);chimney.castShadow=true;
    box(.54,.12,.56,w*.31,h+1.3,-d*.18,trim);
    // Eaves and ridge timber add a stronger roof silhouette from elevated views.
    box(w+.34,.13,.22,0,h+.78,d*.44,trim);box(w+.34,.13,.22,0,h+.78,-d*.44,trim);
    box(.12,.16,d*.95,0,h+.97,0,trim);
  };

  if (type === 'town') {
    box(5.2,2.8,4.6,0,1.4,0,stone); box(3.7,2.5,3.5,0,4.0,0,body); steepRoof(2.5,2.5,5.4);
    for (const [x,z] of [[2.25,1.8],[-2.25,1.8],[2.25,-1.8],[-2.25,-1.8]]) { cyl(.72,.82,4.5,8,x,3,z,body); cone(.95,1.55,8,x,6,z,roof); }
    box(.09,2.3,.09,2.4,7.25,2.0,trim); box(.08,.9,1.0,2.45,7.0,2.05,trim);
  } else if (type === 'house') cottage();
  else if (type === 'farm' || type === 'livestock' || type === 'slaughterhouse') {
    box(2.8,1.9,2.4,-1, .95,-.9,body); steepRoof(1.75,1.6,2.15);
    if (type === 'farm') {
      box(4.4,.15,3.5,.9,.1,1.0,field);
      for(let r=0;r<4;r++)for(let c=0;c<6;c++){const sprout=cone(.1,.48,4,-.85+c*.65,.37,.0+r*.72,mat(0x8f9f57));}
    } else if (type === 'livestock') {
      for (let i=0;i<4;i++) { const x=-1.3+(i%2)*1.3,z=.4+Math.floor(i/2)*1.1; box(.66,.65,.42,x,.65,z,mat(0x887f6b));cyl(.16,.16,.42,6,x,.95,z,mat(0x857a69)); }
      for (let i=0;i<4;i++) { box(.12,.7,.12,1.2+i*.7,.35,2.4,trim); if(i<3)box(.7,.12,.1,1.55+i*.7,.55,2.4,trim); }
    } else { box(.35,3,.35,.7,2.3,-1.0,stone);box(.55,.5,.55,.7,1.1,.5,mat(0x6b3327)); }
  } else if (type === 'barracks' || type === 'storehouse' || type === 'smithy' || type === 'workshop' || type === 'archery' || type === 'stable' || type === 'cavalry') {
    const w = type==='storehouse'?3.6:4.1, h=type==='barracks'?2.6:2.2, d=type==='storehouse'?3.2:3.5;
    box(w,h,d,0,h/2,0,body);steepRoof(w*.72,d*.72,h+.75);
    box(.9,.7,.12,0,1.9,d/2+.08,trim);
    if(type==='smithy'||type==='workshop'){cyl(.32,.4,2.4,8,1.45,2.3,-.9,stone);box(.7,.12,.7,-1.25,.18,1.25,metal);}
    if(type==='archery'){const target=new THREE.Mesh(new THREE.CircleGeometry(.72,18),mat(0xe0d6c1));target.position.set(2.7,.9,1.2);target.rotation.y=-.35;g.add(target);}
    if(type==='stable'||type==='cavalry'){for(let i=0;i<3;i++)box(.12,1.1,.12,-1.5+i*1.5,.55,2.0,trim);}
    if(type==='storehouse'){for(let i=-1;i<=1;i++)cyl(.34,.4,.8,8,i*.85,.42,1.85,mat(0x8a6945));}
  } else if (type === 'mill') {
    cyl(1.8,2.0,3.8,8,0,1.9,0,body);steepRoof(2.0,2.0,4.1);cyl(.35,.35,.9,8,0,4.2,1.95,metal);
    for(let i=0;i<4;i++){const blade=box(.22,3.4,.16,0,5.7,2.0,trim);blade.rotation.z=i*Math.PI/2;}
  } else if (type === 'mine') {
    box(3.7,1.0,1.0,0,.5,0,stone);const arch=new THREE.Mesh(new THREE.TorusGeometry(1.15,.18,6,10,Math.PI),dark);arch.position.set(0,1.0,1.05);arch.rotation.z=Math.PI;g.add(arch);box(2.2,.18,2.8,0,1.5,-1.1,body);box(.14,3,.14,-1.1,2.9,-1.1,trim);box(.14,3,.14,1.1,2.9,-1.1,trim);box(2.5,.16,.16,0,4.3,-1.1,trim);
  } else if (type === 'quarry') {
    for(let i=0;i<7;i++){const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.7+(i%3)*.18,0),stone);rock.position.set((i%3-1)*1.2,.45,Math.floor(i/3)*1.2-.5);rock.castShadow=true;g.add(rock);}box(.16,2.8,.16,2,1.4,-1,trim);box(1.6,.14,.14,2,2.7,-1,trim);
  } else if (type === 'sawmill') {
    box(3.5,1.6,2.6,0,.8,-.7,body);steepRoof(2.1,1.6,2.0);for(let i=0;i<4;i++){const log=cyl(.23,.23,3.0,7,-1.5+i*.62,.28,1.1,mat(0x987249));log.rotation.z=Math.PI/2;}box(.1,1.7,.9,1.4,1.0,.5,metal);
  } else if (type === 'market') {
    for(let i=0;i<3;i++){box(.12,2.2,.12,-2+i*2,1.1,-.5,trim);box(.12,2.2,.12,-2+i*2,1.1,1.4,trim);const awning=box(1.45,.16,2.0,-2+i*2,2.25,.45,mat([0x9b5349,0x536f75,0xb19a68][i]));}
    box(5,.18,2.3,0,.35,.4,body);
  } else if (type === 'diplomacy' || type === 'pigeonPost' || type === 'officerAcademy' || type === 'factionHall' || type === 'institute' || type === 'temple' || type === 'infirmary' || type === 'laboratory') {
    if(type==='pigeonPost'){cyl(1.2,1.5,4.2,8,0,2.1,0,body);cone(1.65,1.6,8,0,5.0,0,roof);for(let i=0;i<3;i++)box(.34,.28,.38,-.4+i*.4,3.0,.85,trim);}
    else if(type==='temple'){box(4.4,3.1,4.2,0,1.55,0,stone);for(let i=-1;i<=1;i++){cyl(.22,.25,3.0,i===0?10:8,i*1.35,1.5,2.1,trim);}if(style==='eastern'){steepRoof(2.6,2.6,3.3);}else{const roofTop= new THREE.Mesh(new THREE.ConeGeometry(2.7,2.1,4),roof);roofTop.position.y=4.1;roofTop.rotation.y=Math.PI/4;g.add(roofTop);cyl(.18,.18,1.1,8,0,5.4,0,trim);}}
    else if(type==='laboratory'){cottage(3.5,2.6,3.2);cyl(.42,.55,2.4,10,1.8,2.6,-.6,mat(0x7c9c9a,.2,.2));}
    else {cottage(4.1,2.65,3.8);if(type==='officerAcademy'||type==='factionHall'){cyl(.5,.58,2.8,8,2.0,2.7,0,stone);cone(.8,1.2,8,2,4.7,0,trim);}if(type==='infirmary')box(.16,1.0,.15,0,2.5,2.0,mat(0xb34a43));}
    if(type==='diplomacy')box(.08,2.1,.08,-1.8,4.2,1.95,trim);
  } else if (type === 'castle') {
    box(8,3.8,7,0,1.9,0,stone);box(5.2,3.1,4.8,0,5.0,0,body);
    for(const [x,z] of [[-3.2,-2.7],[3.2,-2.7],[-3.2,2.7],[3.2,2.7]]){cyl(.82,.96,7.6,8,x,3.8,z,stone);cone(1.12,1.8,8,x,8.5,z,roof);}
    steepRoof(2.6,2.5,7.0);
  } else if(type==='wall'||type==='gate') {
    box(type==='wall'?5.0:5.5, type==='wall'?2.6:3.5,.85,0,type==='wall'?1.3:1.75,0,stone);
    for(let i=-2;i<=2;i++)box(.75,.45,.95,i*1.0,type==='wall'?2.8:3.7,0,trim);
    if(type==='gate'){box(2.2,2.6,.3,0,1.3,.5,mat(0x62452d));for(let i=-1;i<=1;i++)box(.12,2.3,.14,i*.7,1.3,.7,trim);}
  } else if(type==='tower') {
    cyl(1.55,1.85,7.4,10,0,3.7,0,stone);cyl(1.8,1.8,.4,10,0,7.1,0,trim);for(let i=0;i<8;i++){const a=i*Math.PI/4;box(.45,.7,.45,Math.cos(a)*1.35,7.45,Math.sin(a)*1.35,stone);}cone(1.35,1.7,8,0,8.45,0,roof);
  } else if(type==='camp') {
    const tent=new THREE.Mesh(new THREE.ConeGeometry(2.5,3.2,4),mat(style==='steppe'?0xb3a078:0x86714e));tent.scale.set(1.25,1,1);tent.position.y=1.6;tent.rotation.y=Math.PI/4;tent.castShadow=true;g.add(tent);box(.7,1.3,.12,0,.66,2.2,dark);cyl(.45,.55,.35,8,2.0,.18,1.3,stone);
  } else if(type==='port'||type==='shipyard') {
    box(4.5,.35,5.2,0,.15,0,mat(0x755b3d));for(let i=0;i<6;i++)box(.16,.45,5.5,-2.0+i*.8,.4,0,trim);
    if(type==='shipyard'){const hull=new THREE.Mesh(new THREE.CylinderGeometry(.7,.9,4.8,8),mat(0x64472e));hull.rotation.z=Math.PI/2;hull.position.set(0,.9,-1.1);g.add(hull);box(.14,3,.14,0,2.4,-1.1,trim);}
    else {box(1.5,1.4,1.5,0,.9,2,body);}
  } else if(type==='road') {
    const path=box(3.2,.10,3.2,0,.05,0,mat(0x8a795e));path.receiveShadow=true;
    for(let i=0;i<5;i++){const pebble=new THREE.Mesh(new THREE.DodecahedronGeometry(.16,0),stone);pebble.position.set(-1.2+i*.58,.13,((i%2)-.5)*1.2);g.add(pebble);}
  } else {
    cottage();
  }

  // A faction banner and roof accent give otherwise shared building roles a recognisable national style.
  if (!['wall','gate','road','port','shipyard'].includes(type)) {
    box(.08,1.45,.08, (type==='town'||type==='castle')?3.2:2.25, 3.2, (type==='town'||type==='castle')?0:1.4, trim);
    const banner=box(.08,.65,.72,(type==='town'||type==='castle')?3.25:2.3,3.65,(type==='town'||type==='castle')?0:1.4,mat(color));
    banner.rotation.y=.1;
  }
  if (!['wall','road'].includes(type)) {
    const depth = BUILDING_FRONT_DEPTH[type] || 2.1;
    addTorch(g, -Math.min(2.3, (BUILDING_FRONT_DEPTH[type]||2.3)*.55), 1.5, depth, type==='town'||type==='castle'?1.1:.8);
    if (type==='town'||type==='castle'||type==='temple') addTorch(g, Math.min(2.3, (BUILDING_FRONT_DEPTH[type]||2.3)*.55), 1.5, depth, 1.0);
  }
  if (!['road','wall','gate'].includes(type)) {
    const size = type === 'farm' ? 1.42 : type === 'livestock' ? 1.32 : type === 'house' ? 1.27 : type === 'town' || type === 'castle' ? 1.22 : 1.23;
    g.scale.setScalar(size);
  }
  return g;
}
const BUILDING_FRONT_DEPTH = { town: 2.5, house: 1.5, farm: 2, barracks: 1.9, storehouse: 1.7, castle: 3.7, temple: 2.2, market: 2 };

export function makeUnit(type, faction = 'player', factionColor = null, factionId = 'england', accentColor = 0xc1a36d) {
  const g = new THREE.Group();
  const isEnemy = faction === 'enemy';
  const style = FACTION_ARCHITECTURE[factionId] || 'central';
  const cloth = mat(factionColor ?? (isEnemy ? 0x914e45 : 0x486c7b));
  const accent = mat(accentColor, .72, .08), leather = mat(0x604632), skin = mat(0xc79b75), metal = mat(0xabb3ad, .55, .25);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(type==='worker'?.32:.34,type==='worker'?.39:.43,type==='worker'?1.0:1.05,8), cloth);
  body.position.y=.9;body.castShadow=true;body.receiveShadow=true;g.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.29,9,8),skin);head.position.y=1.65;head.castShadow=true;g.add(head);
  const arms=[];for(const side of [-1,1]){const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.105,.48,3,6),type==='worker'?cloth:metal);arm.position.set(side*.38,1.02,0);arm.rotation.z=side*.16;arm.castShadow=true;g.add(arm);arms.push(arm);}
  const legs=[];for(const side of [-1,1]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.2,.57,.25),leather);leg.position.set(side*.16,.31,0);leg.castShadow=true;g.add(leg);legs.push(leg);}

  if (['trebuchet','catapult','ballista','batteringRam'].includes(type)) {
    body.visible = false; head.visible = false; arms.forEach(part => part.visible = false); legs.forEach(part => part.visible = false);
    const wood = mat(0x69482f), iron = mat(0x777b78,.52,.3);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.7,.38,1.8),wood); deck.position.y=.95; deck.castShadow=true; g.add(deck);
    for (const x of [-1.08,1.08]) for (const z of [-.72,.72]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.22,12),wood); wheel.rotation.x=Math.PI/2; wheel.position.set(x,.5,z); wheel.castShadow=true; g.add(wheel);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,.26,8),iron); hub.rotation.x=Math.PI/2; hub.position.copy(wheel.position); g.add(hub);
    }
    if (type === 'batteringRam') {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(.24,.3,3.2,8),wood); beam.rotation.z=Math.PI/2; beam.position.set(0,1.8,.2); beam.castShadow=true; g.add(beam);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(.42,.72,6),iron); cap.rotation.z=-Math.PI/2; cap.position.set(1.7,1.8,.2); g.add(cap);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.2,.22,2.2),wood); roof.position.set(0,2.7,0); g.add(roof);
    } else if (type === 'ballista') {
      const stock = new THREE.Mesh(new THREE.BoxGeometry(2.7,.25,.42),wood); stock.position.set(0,1.45,0); g.add(stock);
      for (const z of [-.9,.9]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(.16,.2,1.8),wood); arm.position.set(0,1.55,z); g.add(arm); }
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(.045,.065,2.1,6),iron); bolt.rotation.x=Math.PI/2; bolt.position.set(.15,1.6,0); g.add(bolt);
    } else {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(.22,2.7,.22),wood); frame.position.set(0,2.15,0); frame.rotation.z=type==='trebuchet'?.1:0; g.add(frame);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(.18,3.6,.18),wood); arm.position.set(.2,2.6,0); arm.rotation.z=-.32; g.add(arm);
      const sling = new THREE.Mesh(new THREE.BoxGeometry(.42,.65,.42),iron); sling.position.set(.85,3.65,0); g.add(sling);
      const counter = new THREE.Mesh(new THREE.BoxGeometry(.65,.82,.65),wood); counter.position.set(-.45,1.55,0); g.add(counter);
    }
  } else if(type==='worker'){
    // Civilian silhouette: soft linen cap, apron, shoulder satchel and a real hoe/axe instead of a soldier's helmet.
    const cap= style==='steppe' ? new THREE.Mesh(new THREE.SphereGeometry(.32,8,6),mat(0x766044)) : new THREE.Mesh(new THREE.CylinderGeometry(.27,.34,.22,8),mat(0x8d7757));
    cap.position.y=1.91;cap.castShadow=true;g.add(cap);
    const apron=new THREE.Mesh(new THREE.BoxGeometry(.48,.65,.08),mat(0x9a835f));apron.position.set(0,.82,.31);g.add(apron);
    const bag=new THREE.Mesh(new THREE.SphereGeometry(.28,7,6),mat(0x987449));bag.position.set(-.45,1.12,-.03);bag.scale.set(1,.9,.8);bag.castShadow=true;g.add(bag);
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,1.2,6),leather);shaft.position.set(.55,1.0,.05);shaft.rotation.z=-.38;shaft.castShadow=true;g.add(shaft);
    const hoe=new THREE.Mesh(new THREE.BoxGeometry(.75,.13,.12),metal);hoe.position.set(.75,1.48,.05);hoe.rotation.z=-.38;g.add(hoe);
    const belt=new THREE.Mesh(new THREE.BoxGeometry(.72,.12,.44),leather);belt.position.y=.48;g.add(belt);
  } else if(['lightCavalry','heavyCavalry','horseArcher'].includes(type)){
    const horseBody=new THREE.Mesh(new THREE.CapsuleGeometry(.48,.92,4,7),mat(0x6b4b35));horseBody.rotation.z=Math.PI/2;horseBody.position.set(0,.93,-.12);horseBody.castShadow=true;g.add(horseBody);
    const horseHead=new THREE.Mesh(new THREE.CapsuleGeometry(.2,.42,3,6),mat(0x75543a));horseHead.position.set(.58,1.35,.26);horseHead.rotation.z=-.3;g.add(horseHead);
    for(const x of [-.42,-.12,.28,.52]){const leg=new THREE.Mesh(new THREE.CylinderGeometry(.07,.095,.72,6),mat(0x543a2b));leg.position.set(x,.39,0);g.add(leg);}
    const saddle=new THREE.Mesh(new THREE.BoxGeometry(.6,.16,.56),accent);saddle.position.set(-.06,1.43,-.04);g.add(saddle);
    const rider=new THREE.Mesh(new THREE.CylinderGeometry(.29,.35,.82,8),cloth);rider.position.set(-.06,2.02,-.03);g.add(rider);
    const helmet=new THREE.Mesh(new THREE.ConeGeometry(.29,.44,7),metal);helmet.position.set(-.06,2.66,-.03);g.add(helmet);
    const lance=new THREE.Mesh(new THREE.CylinderGeometry(.035,.045,2.0,5),leather);lance.position.set(.48,2.2,.2);lance.rotation.z=-.18;g.add(lance);
  } else {
    // National helmet silhouettes keep the same class readable while distinguishing factions.
    if(style==='eastern'){
      const kabuto=new THREE.Mesh(new THREE.CylinderGeometry(.18,.34,.34,8),metal);kabuto.position.y=1.98;g.add(kabuto);
      for(let i=-1;i<=1;i++){const plate=new THREE.Mesh(new THREE.BoxGeometry(.1,.5,.42),accent);plate.position.set(i*.2,1.68,.04);g.add(plate);}
    } else if(style==='steppe'){
      const cap=new THREE.Mesh(new THREE.ConeGeometry(.32,.62,5),mat(0x7b6545));cap.position.y=2.02;cap.rotation.z=.09;g.add(cap);}
    else {
      const helmet=new THREE.Mesh(new THREE.ConeGeometry(.34,.48,8),metal);helmet.position.y=1.98;g.add(helmet);
      if(factionId==='teutons'||factionId==='hre'||factionId==='france'){const crest=new THREE.Mesh(new THREE.BoxGeometry(.08,.48,.12),accent);crest.position.set(0,2.25,0);g.add(crest);}
      if(factionId==='byzantium'||factionId==='serbia'||factionId==='georgia'){const plume=new THREE.Mesh(new THREE.ConeGeometry(.13,.62,6),mat(0x9d4e3e));plume.position.set(0,2.42,0);plume.rotation.z=.18;g.add(plume);}
    }
    if(type==='musician'){ const drum=new THREE.Mesh(new THREE.CylinderGeometry(.38,.38,.28,10),mat(0x875b3f)); drum.rotation.x=Math.PI/2; drum.position.set(.48,1.15,.2); g.add(drum); const stick=new THREE.Mesh(new THREE.CylinderGeometry(.025,.035,.78,5),leather); stick.position.set(.62,1.55,.18); stick.rotation.z=-.5; g.add(stick); }
    if(type==='medic'||type==='monk'){ const emblem=new THREE.Mesh(new THREE.BoxGeometry(.32,.45,.1),accent); emblem.position.set(0,1.3,.35); g.add(emblem); }
    if(type==='swordsman'||type==='spearman'||type==='heavyInfantry'||type==='shieldbearer'){ 
      const len=type==='spearman'?2.3:1.35;const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.045,.055,len,6),leather);shaft.position.set(.48,1.05,.05);shaft.rotation.z=type==='spearman'?-.12:-.6;g.add(shaft);
      if(type==='swordsman'||type==='heavyInfantry'){const blade=new THREE.Mesh(new THREE.BoxGeometry(.08,.65,.1),metal);blade.position.set(.83,1.7,.05);blade.rotation.z=-.6;g.add(blade);}
      else {const tip=new THREE.Mesh(new THREE.ConeGeometry(.13,.35,5),metal);tip.position.set(.75,2.18,.05);tip.rotation.z=-.12;g.add(tip);}
      const shield=new THREE.Mesh(new THREE.CylinderGeometry(type==='shieldbearer'?.44:.36,type==='shieldbearer'?.44:.36,.12,8),type==='shieldbearer'?accent:mat(isEnemy?0x6d3731:0x9b8050));shield.rotation.x=Math.PI/2;shield.position.set(-.4,1.05,.15);g.add(shield);
      if(type==='heavyInfantry'){const cuirass=new THREE.Mesh(new THREE.BoxGeometry(.72,.86,.5),metal);cuirass.position.y=.98;g.add(cuirass);}
    } else if(type==='archer'||type==='crossbowman'){
      const bow=new THREE.Mesh(new THREE.TorusGeometry(.42,.035,5,12,Math.PI),leather);bow.position.set(.42,1.3,.05);bow.rotation.z=-Math.PI/2;g.add(bow);
      const quiver=new THREE.Mesh(new THREE.BoxGeometry(.2,.6,.2),leather);quiver.position.set(-.3,1.25,-.25);g.add(quiver);
      if(type==='crossbowman'){const stock=new THREE.Mesh(new THREE.BoxGeometry(.78,.15,.18),accent);stock.position.set(.48,1.32,.1);g.add(stock);}
    }
    if(style==='coastal'){const sash=new THREE.Mesh(new THREE.BoxGeometry(.18,1.1,.5),accent);sash.position.set(.25,1.0,.25);sash.rotation.z=-.25;g.add(sash);}
  }
  const ring=new THREE.Mesh(new THREE.RingGeometry(.48,.57,24),new THREE.MeshBasicMaterial({color:isEnemy?0xd76e5e:0xd6c18a,side:THREE.DoubleSide,transparent:true,opacity:.8}));
  ring.rotation.x=-Math.PI/2;ring.position.y=.04;ring.visible=false;g.add(ring);g.userData.selectionRing=ring;
  // A small carried torch is switched on by the night-light system.
  addTorch(g, type==='worker'?.62:.55, 1.12, -.12, .43);
  body.userData.baseY=body.position.y;
  g.userData.animParts={arms,legs,body,head};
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


export function makeAnimal(kind='cow') {
  const g=new THREE.Group();
  const colors={cow:0xd8d0bd,sheep:0xd8d5c8,pig:0xc98f82,chicken:0xe2d7b8,horse:0x76543a};
  const coat=mat(colors[kind]??0xb9a27a,.98),dark=mat(0x4c3b31),skin=mat(kind==='pig'?0xdca69a:0x99775a),horn=mat(0xddd2ac);
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(kind==='chicken'?.22:.38,kind==='chicken'?.28:.78,3,6),coat);
  body.rotation.z=Math.PI/2;body.position.set(0,kind==='chicken'?.45:.9,0);body.castShadow=true;g.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(kind==='chicken'?.18:.23,8,6),skin);
  head.position.set(kind==='chicken'?.28:.52,kind==='chicken'?.62:1.18,.1);g.add(head);
  const legs=[];const legCount=kind==='chicken'?2:4;
  for(let i=0;i<legCount;i++){
    const x=kind==='chicken'?0:(i<2?-.28:.3),z=kind==='chicken'?(i===0?-.12:.12):(i%2?-.2:.2);
    const leg=new THREE.Mesh(new THREE.CylinderGeometry(.055,.065,kind==='chicken'?.28:.62,5),dark);
    leg.position.set(x,kind==='chicken'?.22:.34,z);g.add(leg);legs.push(leg);
  }
  if(kind==='cow'){
    for(const x of [-.34,.34]){const patch=new THREE.Mesh(new THREE.SphereGeometry(.19,7,6),dark);patch.scale.set(.45,.8,.9);patch.position.set(x,.94,.28);g.add(patch);}
    for(const z of [-.12,.22]){const h=new THREE.Mesh(new THREE.ConeGeometry(.07,.35,5),horn);h.position.set(.64,1.42,z);h.rotation.z=-.28;g.add(h);}
  }else if(kind==='sheep'){
    for(let i=0;i<7;i++){const puff=new THREE.Mesh(new THREE.SphereGeometry(.23,6,5),coat);const a=i*Math.PI*2/7;puff.position.set(Math.cos(a)*.32,1.03,Math.sin(a)*.3);g.add(puff);}
  }else if(kind==='pig'){
    const snout=new THREE.Mesh(new THREE.CylinderGeometry(.12,.13,.12,8),skin);snout.rotation.x=Math.PI/2;snout.position.set(.72,1.13,.1);g.add(snout);
  }else if(kind==='chicken'){
    const comb=new THREE.Mesh(new THREE.ConeGeometry(.07,.16,5),mat(0x9b3930));comb.position.set(.27,.82,.1);g.add(comb);
  }
  g.userData.animParts={legs,body,head};
  return g;
}
