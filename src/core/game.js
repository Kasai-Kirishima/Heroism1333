import * as THREE from 'three';
import { BUILDINGS, UNITS } from '../data/catalog.js';
import { createScene, fitRenderer } from './scene.js';
import { World } from './world.js';
import { makeBuilding } from './models.js';
import { InputController } from './input.js';
import { HUD } from '../ui/hud.js';

export class Game {
  constructor(viewport){
    this.viewport=viewport;
    const setup=createScene(viewport);this.scene=setup.scene;this.camera=setup.camera;this.renderer=setup.renderer;this.sun=setup.sun;
    this.ground=this.scene.children.find(o=>o.userData.ground);
    this.world=new World(this.scene);
    this.resources={food:240,wood:320,stone:180,gold:100};
    this.playerFaction='england';this.enemyFaction='france';
    this.selection=[];this.ghost=null;this.ghostType=null;this.ghostRotation=0;this.ghostValid=false;this.cameraTarget=new THREE.Vector3(0,0,0);this.cameraYaw=.72;this.cameraPitch=.68;this.cameraDistance=64;
    this.paused=false;this.speed=1;this.elapsed=0;this.tickTimer=0;this.uiTimer=0;this.seasonTimer=0;this.day=1;this.year=1333;this.season='Весна';this.gameOver=false;this.shiftHeld=false;
    this.accumulator=0;this.lastTime=performance.now();this.input=new InputController(this);this.hud=new HUD(this);
    this.applyCamera();this.bind();this.hud.renderCommands();this.hud.updateMinimap();this.animate=this.animate.bind(this);requestAnimationFrame(this.animate);
    this.hud.toast('Ваше поселение ждёт приказов, правитель.');
  }
  bind(){
    window.addEventListener('resize',()=>fitRenderer(this.camera,this.renderer,this.viewport));
    this.renderer.domElement.addEventListener('pointermove',e=>{if(this.ghost){const rect=this.renderer.domElement.getBoundingClientRect();const p={x:((e.clientX-rect.left)/rect.width)*2-1,y:-((e.clientY-rect.top)/rect.height)*2+1};this.updateGhostPointer(p);}});
  }
  animate(now){
    const dt=Math.min((now-this.lastTime)/1000,.05);this.lastTime=now;
    this.input.handleCamera(dt);
    if(!this.paused&&!this.gameOver){const scaled=dt*this.speed;this.elapsed+=scaled;this.updateUnits(scaled);this.updateProjectiles(scaled);this.updateConstruction(scaled);this.updateTraining(scaled);this.tickTimer+=scaled;this.seasonTimer+=scaled;if(this.tickTimer>=1){this.tickTimer-=1;this.economicTick();}if(this.seasonTimer>=90){this.seasonTimer-=90;this.advanceCalendar();}}
    this.updateHealthBars();
    this.renderer.render(this.scene,this.camera);
    this.uiTimer+=dt;if(this.uiTimer>.35){this.uiTimer=0;this.hud.updateResources();this.hud.renderSelection();this.hud.renderCommands();this.hud.updateMinimap();}
    requestAnimationFrame(this.animate);
  }
  updateUnits(dt){
    const units=[...this.world.units];
    for(const u of units){
      if(!u.alive)continue;
      if(u.faction==='enemy')this.enemyThink(u);
      const order=u.order||{type:'idle'};
      if(order.type==='move'||order.type==='attack'||order.type==='gather'||order.type==='build'){
        let tx=order.x,tz=order.z;
        if(order.type==='attack'&&order.target){if(!this.entityAlive(order.target)){u.order={type:'idle'};continue;}tx=order.target.x;tz=order.target.z;}
        if(order.type==='gather'&&order.target){if(order.target.amount<=0){u.order={type:'idle'};continue;}tx=order.target.x;tz=order.target.z;}
        if(order.type==='build'&&order.target){if(order.target.complete){u.order={type:'idle'};continue;}tx=order.target.x+2.2;tz=order.target.z+2.2;}
        const dx=tx-u.x,dz=tz-u.z,dist=Math.hypot(dx,dz);
        const attackRange=order.type==='attack'?UNITS[u.type].range+(this.world.buildings.includes(order.target)?2.2:0):order.type==='gather'?1.9:order.type==='build'?3.1:.35;
        if(dist>attackRange){const step=Math.min(dist,UNITS[u.type].speed*dt);u.x+=dx/dist*step;u.z+=dz/dist*step;u.mesh.rotation.y=Math.atan2(dx,dz);}
        if(order.type==='attack'&&dist<=attackRange){u.attackTimer-=dt;if(u.attackTimer<=0){this.attack(u,order.target);u.attackTimer=UNITS[u.type].attackRate;}}
      }
      u.mesh.position.x=u.x;u.mesh.position.z=u.z;
    }
  }
  entityAlive(e){return e&&e.hp>0&&(this.world.units.includes(e)||this.world.buildings.includes(e));}
  attack(attacker,target){
    if(!this.entityAlive(target))return;
    const def=UNITS[attacker.type];
    if(def.range>3)this.world.spawnProjectile(attacker,target,def.damage,attacker.faction);
    else this.applyDamage(target,def.damage,attacker);
  }
  applyDamage(target,damage,attacker){
    target.hp-=damage;this.world.updateHealth(target);
    if(target.hp<=0){
      if(this.world.units.includes(target)){this.world.removeUnit(target);this.selection=this.selection.filter(e=>e!==target);}
      else if(this.world.buildings.includes(target)){
        const isTown=target.type==='town',isPlayer=target.faction==='player';
        this.world.disposeBuilding(target);
        if(isTown){
          this.gameOver=true;
          const victory=!isPlayer;
          this.hud.toast(victory?'Вражеский центр разрушен! Победа!':'Ваш центр поселения пал. Партия окончена.');
          this.hud.setStatus(victory?'Победа':'Поражение');
          this.showEndScreen(victory);
        } else this.hud.toast('Постройка разрушена.');
        this.selection=this.selection.filter(e=>e!==target);
      }
    }
  }
  updateProjectiles(dt){
    for(const p of [...this.world.projectiles]){
      if(!this.entityAlive(p.target)){this.scene.remove(p.mesh);this.world.projectiles=this.world.projectiles.filter(x=>x!==p);continue;}
      const targetPos=new THREE.Vector3(p.target.x,1.25,p.target.z);const dir=targetPos.clone().sub(p.mesh.position);const dist=dir.length();
      if(dist<.55){this.applyDamage(p.target,p.damage,{faction:p.faction});this.scene.remove(p.mesh);this.world.projectiles=this.world.projectiles.filter(x=>x!==p);}
      else p.mesh.position.add(dir.normalize().multiplyScalar(p.speed*dt));
    }
  }
  enemyThink(u){
    const hostileUnits=this.world.units.filter(x=>x.faction==='player');const hostileBuildings=this.world.buildings.filter(x=>x.faction==='player');
    let candidates=[...hostileUnits,...hostileBuildings];if(!candidates.length)return;
    let nearest=candidates.reduce((best,e)=>Math.hypot(e.x-u.x,e.z-u.z)<Math.hypot(best.x-u.x,best.z-u.z)?e:best,candidates[0]);
    const d=Math.hypot(nearest.x-u.x,nearest.z-u.z);
    if(d<18){if(u.order.type!=='attack'||u.order.target!==nearest)u.order={type:'attack',target:nearest};}
    else if(u.order.type==='idle')u.order={type:'move',x:u.x,z:u.z};
  }
  updateConstruction(dt){
    for(const b of this.world.buildings){if(b.complete)continue;const builders=this.world.units.filter(u=>u.faction===b.faction&&u.type==='worker'&&u.order.type==='build'&&u.order.target===b&&Math.hypot(u.x-(b.x+2.2),u.z-(b.z+2.2))<3.4);
      if(builders.length){b.progress=Math.min(1,b.progress+dt*builders.length/Math.max(5,b.buildTime));if(b.progress>=1){b.complete=true;builders.forEach(u=>u.order={type:'idle'});this.hud.toast(`${BUILDINGS[b.type].name}: строительство завершено.`);}}
    }
  }
  updateTraining(dt){
    for(const b of this.world.buildings){if(!b.complete||b.type!=='barracks'||!b.queue.length)continue;const q=b.queue[0];q.left-=dt;if(q.left<=0){const angle=Math.random()*Math.PI*2;this.world.createUnit(q.type,b.x+Math.cos(angle)*5,b.z+Math.sin(angle)*5,b.faction);b.queue.shift();if(b.faction==='player')this.hud.toast(`${UNITS[q.type].name} готов к службе.`);}}
  }
  economicTick(){
    for(const u of this.world.units){
      if(u.order.type==='gather'&&u.order.target&&u.type==='worker'){
        const n=u.order.target;if(n.amount<=0){u.order={type:'idle'};continue;}
        if(Math.hypot(n.x-u.x,n.z-u.z)<2.2){const amount=Math.min(n.kind==='stone'?3:4,n.amount);n.amount-=amount;
          const res=n.kind==='food'?'food':n.kind;this.resources[res]+=amount;
          if(n.amount<=0){n.mesh.visible=false;u.order={type:'idle'};this.hud.toast('Ресурсный участок исчерпан.');}
        }
      }
    }
    for(const b of this.world.buildings){if(b.complete&&b.faction==='player'&&b.type==='farm')this.resources.food+=1.6;}
    // Living residents consume food. Army and workers are included in the shared population.
    this.resources.food=Math.max(0,this.resources.food-this.population()*.035);
    if(this.resources.food===0&&this.elapsed%25<1)this.hud.toast('Запасы пищи на исходе — постройте ферму или соберите ягоды.');
  }
  advanceCalendar(){this.day++;if(this.day>360){this.day=1;this.year++;}const seasons=['Весна','Лето','Осень','Зима'];this.season=seasons[Math.min(3,Math.floor((this.day-1)/90))];}
  clockLabel(){const mins=Math.floor((this.elapsed%90)/90*24*60);return `${String(Math.floor(mins/60)).padStart(2,'0')}:${String(mins%60).padStart(2,'0')}`;}
  population(){return this.world.units.filter(u=>u.faction==='player').length;}
  populationInQueue(){return this.world.buildings.filter(b=>b.faction==='player').reduce((n,b)=>n+b.queue.length,0);}
  populationCap(){return 12+this.world.buildings.filter(b=>b.faction==='player'&&b.complete&&b.type==='house').length*5;}
  canAfford(cost){return Object.entries(cost||{}).every(([k,v])=>this.resources[k]>=v);}
  spend(cost){if(!this.canAfford(cost))return false;for(const [k,v] of Object.entries(cost||{}))this.resources[k]-=v;return true;}
  select(list){this.selection.forEach(e=>{e.selected=false;if(e.mesh?.userData.selectionRing)e.mesh.userData.selectionRing.visible=false;this.world.updateHealth(e);});this.selection=list.filter(Boolean);this.selection.forEach(e=>{e.selected=true;if(e.mesh?.userData.selectionRing)e.mesh.userData.selectionRing.visible=true;this.world.updateHealth(e);});this.hud.renderSelection();this.hud.renderCommands();}
  beginBuild(type){
    const def=BUILDINGS[type];if(!def)return;if(!this.canAfford(def.cost)){this.hud.toast('Недостаточно ресурсов.');return;}
    this.ghostType=type;this.ghostRotation=0;this.ghost=this.createGhost(type);this.scene.add(this.ghost);this.updateGhostPointer(this.input.pointer);this.hud.setStatus(`Размещение: ${def.name} · R — поворот · ЛКМ — построить · Esc — отменить`);this.hud.toast('Выберите свободное место рядом с поселением.');
  }
  createGhost(type){
    const mesh=makeBuilding(type, BUILDINGS[type].color);
    mesh.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.transparent=true;o.material.opacity=.56;o.userData.ghostBaseColor=o.material.color.clone();}});
    return mesh;
  }
  updateGhostPointer(pointer){
    if(!this.ghost)return;const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(pointer.x,pointer.y),this.camera);const hit=ray.intersectObject(this.ground,false)[0];if(!hit)return;
    const x=Math.round(hit.point.x/1.5)*1.5,z=Math.round(hit.point.z/1.5)*1.5;this.ghost.position.set(x,0,z);this.ghost.position.y=.12;
    this.ghostValid=this.validBuildPosition(this.ghostType,x,z);this.ghost.traverse(o=>{if(o.isMesh)o.material.color.copy(o.userData.ghostBaseColor).lerp(new THREE.Color(this.ghostValid?0x75c58a:0xd96e60),.38);});
    this.ghost.position.y=.08;
  }
  validBuildPosition(type,x,z){
    const size=BUILDINGS[type].size;
    if(Math.hypot(x,z)>61)return false;
    const near=this.world.buildings.some(b=>b.faction==='player'&&Math.hypot(b.x-x,b.z-z)<19);
    if(!near)return false;
    const blockedByBuilding=this.world.buildings.some(b=>Math.hypot(b.x-x,b.z-z)<(size+BUILDINGS[b.type].size)*.62+1.5);
    const blockedByResource=this.world.resources.some(n=>n.amount>0&&Math.hypot(n.x-x,n.z-z)<size*.55+n.radius);
    return !blockedByBuilding&&!blockedByResource;
  }
  placeGhost(){
    if(!this.ghost||!this.ghostValid)return;
    const type=this.ghostType, p=this.ghost.position.clone();const x=p.x,z=p.z;
    if(!this.spend(BUILDINGS[type].cost)){this.hud.toast('Недостаточно ресурсов.');return;}
    const b=this.world.placeBuilding(type,x,z,'player');b.mesh.rotation.y=this.ghostRotation;this.select([b]);
    const builder=this.world.units.find(u=>u.faction==='player'&&u.type==='worker'&&u.order.type==='idle')||this.world.units.find(u=>u.faction==='player'&&u.type==='worker');
    if(builder){builder.order={type:'build',target:b};this.hud.toast(`Рабочий направлен строить: ${BUILDINGS[type].name}.`);}else this.hud.toast('Постройка заложена. Нужны рабочие для строительства.');
    this.cancelBuild();
  }
  cancelBuild(){if(this.ghost){this.scene.remove(this.ghost);this.ghost=null;this.ghostType=null;this.hud.setStatus('Поселение готово к развитию');}}
  rotateGhost(){if(!this.ghost)return;this.ghostRotation+=Math.PI/2;this.ghost.rotation.y=this.ghostRotation;}
  issueOrder(unit,order){unit.order=order;unit.target=order.target||null;}
  assignGather(unit,node){unit.order={type:'gather',target:node};this.hud.setStatus(`Рабочий направлен: ${node.kind==='wood'?'заготовка дерева':node.kind==='stone'?'добыча камня':'сбор пищи'}`);}
  commandMove(){this.hud.toast('Укажите точку на карте правой кнопкой мыши.');}
  commandHold(){this.selection.filter(e=>this.world.units.includes(e)).forEach(u=>u.order={type:'idle'});this.hud.setStatus('Отряд удерживает позицию.');}
  commandGatherClosest(){
    const workers=this.selection.filter(e=>this.world.units.includes(e)&&e.type==='worker');if(!workers.length)return;
    workers.forEach(u=>{const candidates=this.world.resources.filter(n=>n.amount>0);if(!candidates.length)return;const n=candidates.reduce((a,b)=>Math.hypot(a.x-u.x,a.z-u.z)<Math.hypot(b.x-u.x,b.z-u.z)?a:b);this.assignGather(u,n);});
  }
  trainUnit(type){
    if(type==='worker'){if(this.resources.food<35||this.population()+this.populationInQueue()>=this.populationCap()){this.hud.toast('Недостаточно пищи или мест для жителей.');return;}this.spend({food:35});const town=this.world.buildings.find(b=>b.faction==='player'&&b.type==='town');this.world.createUnit('worker',town.x+5+Math.random()*2,town.z+3,'player');return;}
    const b=this.selection.find(e=>this.world.buildings.includes(e)&&e.type==='barracks'&&e.faction==='player');if(!b)return;
    const def=UNITS[type];if(!def||!this.canAfford(def.cost)){this.hud.toast('Недостаточно ресурсов для набора.');return;}
    if(this.population()+this.populationInQueue()>=this.populationCap()){this.hud.toast('Нет свободного места для нового жителя. Постройте дом.');return;}
    if(!this.spend(def.cost))return;b.queue.push({type,left:type==='archer'?9:7});this.hud.toast(`${def.name}: приказ о наборе принят.`);
  }
  selectTown(){const b=this.world.buildings.find(b=>b.faction==='player'&&b.type==='town');if(b){this.select([b]);this.cameraTarget.set(b.x,0,b.z);this.applyCamera();}}
  togglePause(){this.paused=!this.paused;this.hud.toast(this.paused?'Время остановлено.':'Время снова идёт.');this.hud.updateResources();}
  cycleSpeed(){this.speed=this.speed===1?2:this.speed===2?3:1;this.hud.updateResources();}
  zoomCamera(delta){this.cameraDistance=THREE.MathUtils.clamp(this.cameraDistance+delta*.035,24,105);this.applyCamera();}
  rotateCamera(deltaYaw,deltaPitch=0){this.cameraYaw+=deltaYaw;this.cameraPitch=THREE.MathUtils.clamp(this.cameraPitch+deltaPitch,.32,1.18);this.applyCamera();}
  applyCamera(){const d=this.cameraDistance,horizontal=Math.cos(this.cameraPitch)*d;const x=Math.sin(this.cameraYaw)*horizontal,z=Math.cos(this.cameraYaw)*horizontal;this.camera.position.set(this.cameraTarget.x+x,this.cameraTarget.y+Math.sin(this.cameraPitch)*d,this.cameraTarget.z+z);this.camera.lookAt(this.cameraTarget.x,this.cameraTarget.y,this.cameraTarget.z);}

  showEndScreen(victory){
    const overlay=document.createElement('div');overlay.className='end-screen';
    overlay.innerHTML=`<div class="end-card"><div class="eyebrow">HEROISM 1333 · ИТОГ СРАЖЕНИЯ</div><div class="end-symbol">${victory?'✦':'⚑'}</div><h2>${victory?'ПОБЕДА':'ПОРАЖЕНИЕ'}</h2><p>${victory?'Вражеский центр пал. Ваше поселение удержало долину.':'Ваш центр поселения разрушен. Эта битва проиграна, но хроника продолжается.'}</p><button type="button">Начать заново</button></div>`;
    this.viewport.appendChild(overlay);
    overlay.querySelector('button').addEventListener('click',()=>window.location.reload());
  }
  updateHealthBars(){
    for(const e of [...this.world.units,...this.world.buildings]){
      if(!e.healthBar)continue;
      e.healthBar.position.x=e.x;e.healthBar.position.z=e.z;
      e.healthBar.lookAt(this.camera.position);
      this.world.updateHealth(e);
    }
  }
}
