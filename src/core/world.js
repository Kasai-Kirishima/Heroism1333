import * as THREE from 'three';
import { BUILDINGS, UNITS } from '../data/catalog.js';
import { makeTree, makeRock, makeGoldOre, makeBerryBush, makeBuilding, makeUnit, addHealthBar } from './models.js';

export class World {
  constructor(scene) {
    this.scene=scene; this.units=[]; this.buildings=[]; this.resources=[]; this.decor=[]; this.projectiles=[]; this.nextId=1;
    this.createTerrainProps();
    this.createStartingSettlement();
    this.createEnemyCamp();
  }
  createTerrainProps() {
    const occupied=[];
    const addNode=(kind,x,z,amount)=>{
      let mesh;
      if(kind==='wood') mesh=makeTree(); else if(kind==='stone') mesh=makeRock(); else if(kind==='gold') mesh=makeGoldOre(); else mesh=makeBerryBush();
      mesh.position.set(x,0,z); this.scene.add(mesh);
      const node={id:this.nextId++,kind,x,z,amount,maxAmount:amount,mesh,radius:kind==='wood'?1.5:1.1};
      mesh.userData.entity=node; this.resources.push(node); occupied.push([x,z]);
    };
    for(let i=0;i<48;i++){
      const x=(Math.random()-.5)*125,z=(Math.random()-.5)*125;
      if(Math.hypot(x,z)<18||Math.hypot(x-34,z+27)<15||Math.hypot(x+30,z-22)<9)continue;
      const kind=i%13===0?'gold':i%6===0?'stone':'wood'; addNode(kind,x,z,kind==='wood'?180:kind==='gold'?125:150);
    }
    [[-16,9],[-19,12],[-14,14],[16,-8],[20,-11],[18,-5]].forEach(([x,z])=>addNode('food',x,z,130));
    [[-28,-18],[25,18],[48,8]].forEach(([x,z])=>addNode('gold',x,z,155));
    // Soft ridges, scattered grass and low bushes.
    for(let i=0;i<85;i++){
      const bush=new THREE.Mesh(new THREE.IcosahedronGeometry(.18+Math.random()*.22,0),new THREE.MeshStandardMaterial({color:i%2?0x566c43:0x778354,roughness:1}));
      bush.scale.y=.65;bush.position.set((Math.random()-.5)*130,.18,(Math.random()-.5)*130);bush.castShadow=true;this.scene.add(bush);this.decor.push(bush);
    }
  }
  createBuilding(type,x,z,faction='player',complete=true){
    const def=BUILDINGS[type];const mesh=makeBuilding(type, faction==='enemy'?0x8e5b50:def.color);
    mesh.position.set(x,0,z);mesh.rotation.y=0;this.scene.add(mesh);
    const b={id:this.nextId++,type,faction,x,z,mesh,hp:def.hp,maxHp:def.hp,complete,progress:complete?1:0,buildTime:def.buildTime,selected:false,queue:[],attackTimer:0};
    mesh.userData.entity=b;mesh.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    b.healthBar=addHealthBar(this.scene,mesh,faction==='enemy'?0xb66a5d:0x8caf87);
    b.healthBar.position.set(x, type==='town'?8.8:type==='barracks'?5.0:4.4,z);
    b.healthBar.visible=false;
    this.buildings.push(b);return b;
  }
  createUnit(type,x,z,faction='player'){
    const def=UNITS[type];const mesh=makeUnit(type,faction);mesh.position.set(x,0,z);this.scene.add(mesh);
    const u={id:this.nextId++,type,faction,x,z,mesh,hp:def.hp,maxHp:def.hp,selected:false,order:{type:'idle'},target:null,attackTimer:0,moveTarget:null,buildTarget:null,healthBar:addHealthBar(this.scene,mesh,faction==='enemy'?0xb66a5d:0x8caf87),alive:true};
    u.healthBar.visible=false;mesh.userData.entity=u;this.units.push(u);return u;
  }
  createStartingSettlement(){
    this.createBuilding('town',-2,1,'player',true);
    [[-7,5],[-8,-3],[-4,8],[3,8]].forEach(([x,z])=>this.createUnit('worker',x,z));
    this.createUnit('swordsman',5,2);this.createUnit('swordsman',7,4);this.createUnit('archer',7,-1);
    this.createBuilding('house',-12,-1,'player',true);
    this.createBuilding('farm',-14,7,'player',true);
    this.createBuilding('barracks',-13,-8,'player',true);
  }
  createEnemyCamp(){
    this.createBuilding('town',34,-27,'enemy',true);
    this.createBuilding('barracks',42,-26,'enemy',true);
    for(let i=0;i<4;i++)this.createUnit(i%2?'spearman':'swordsman',29+i*2,-20+(i%2)*2,'enemy');
    this.createUnit('archer',37,-18,'enemy');
    this.createUnit('worker',39,-31,'enemy');
  }
  placeBuilding(type,x,z,faction='player'){
    return this.createBuilding(type,x,z,faction,false);
  }
  disposeBuilding(building){
    this.scene.remove(building.mesh);this.scene.remove(building.healthBar);this.buildings=this.buildings.filter(b=>b!==building);
  }
  spawnProjectile(from,to,damage,faction){
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(.12,6,6),new THREE.MeshBasicMaterial({color:faction==='enemy'?0xe08b70:0xe2d09a}));
    mesh.position.set(from.x,1.6,from.z);this.scene.add(mesh);
    this.projectiles.push({mesh,target:to,damage,faction,speed:15});
  }
  updateHealth(entity){
    if(entity.healthBar){const ratio=Math.max(0,entity.hp/entity.maxHp);entity.healthBar.userData.fill.scale.x=ratio;entity.healthBar.userData.fill.position.x=-(1-ratio)*.86;entity.healthBar.visible=entity.selected||ratio<.999;}
  }
  removeUnit(unit){unit.alive=false;this.scene.remove(unit.mesh);this.scene.remove(unit.healthBar);this.units=this.units.filter(u=>u!==unit);}
}
