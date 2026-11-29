import * as THREE from 'three';

export class InputController {
  constructor(game){
    this.game=game;this.renderer=game.renderer;this.camera=game.camera;this.viewport=game.viewport;
    this.raycaster=new THREE.Raycaster();this.pointer=new THREE.Vector2();this.keys=new Set();this.dragging=false;this.rightDragging=false;this.rightMoved=false;this.lastPointer={x:0,y:0};this.dragStart=null;
    this.bind();
  }
  bind(){
    const el=this.renderer.domElement;
    el.addEventListener('contextmenu',e=>e.preventDefault());
    el.addEventListener('pointerdown',e=>this.onDown(e));
    window.addEventListener('pointermove',e=>this.onMove(e));
    window.addEventListener('pointerup',e=>this.onUp(e));
    el.addEventListener('wheel',e=>{e.preventDefault();this.game.zoomCamera(e.deltaY);},{passive:false});
    window.addEventListener('keydown',e=>{
      this.keys.add(e.code);
      if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
      if(e.repeat)return;
      if(e.code==='Space')this.game.togglePause();
      if(e.code==='KeyB')this.game.openBuildMenu();
      if(e.code==='KeyR')this.game.rotateGhost();
      if(e.code==='Escape')this.game.cancelBuild();
    });
    window.addEventListener('keyup',e=>this.keys.delete(e.code));
  }
  onDown(e){
    this.lastPointer={x:e.clientX,y:e.clientY};
    const r=this.renderer.domElement.getBoundingClientRect();this.pointer.x=((e.clientX-r.left)/r.width)*2-1;this.pointer.y=-((e.clientY-r.top)/r.height)*2+1;
    if(e.button===2){this.rightDragging=true;this.rightMoved=false;return;}
    if(e.button===0){this.dragging=true;this.dragStart={x:e.clientX,y:e.clientY};}
  }
  onMove(e){
    const r=this.renderer.domElement.getBoundingClientRect();
    this.pointer.x=((e.clientX-r.left)/r.width)*2-1;this.pointer.y=-((e.clientY-r.top)/r.height)*2+1;
    if(this.rightDragging){const dx=e.clientX-this.lastPointer.x,dy=e.clientY-this.lastPointer.y;if(Math.abs(dx)+Math.abs(dy)>3)this.rightMoved=true;this.game.rotateCamera(dx*.006,-dy*.0045);this.lastPointer={x:e.clientX,y:e.clientY};}
    if(this.dragging&&this.dragStart&&Math.hypot(e.clientX-this.dragStart.x,e.clientY-this.dragStart.y)>7)this.dragging='box';
    if(this.game.ghost)this.game.updateGhostPointer(this.pointer);
  }
  onUp(e){
    if(e.button===2){this.rightDragging=false;if(!this.rightMoved)this.rightClick();this.rightMoved=false;return;}
    if(e.button!==0||!this.dragging)return;
    if(this.dragging==='box')this.selectBox(this.dragStart,{x:e.clientX,y:e.clientY},e.shiftKey||this.game.shiftHeld);
    else this.leftClick(e.shiftKey||this.game.shiftHeld);
    this.dragging=false;this.dragStart=null;
  }
  cast(){
    this.raycaster.setFromCamera(this.pointer,this.camera);
    const objects=[];
    for(const u of this.game.world.units)objects.push(u.mesh);
    for(const b of this.game.world.buildings)objects.push(b.mesh);
    for(const n of this.game.world.resources)objects.push(n.mesh);
    objects.push(this.game.ground);
    const hits=this.raycaster.intersectObjects(objects,true);
    if(!hits.length)return null;
    let o=hits[0].object;
    while(o&&!o.userData.entity&&!o.userData.ground)o=o.parent;
    return o?.userData.entity?{entity:o.userData.entity,point:hits[0].point}:o?.userData.ground?{ground:true,point:hits[0].point}:null;
  }
  leftClick(shift){
    if(this.game.ghost){this.game.placeGhost();return;}
    const hit=this.cast();
    if(!hit){if(!shift)this.game.select([]);return;}
    if(hit.entity){const e=hit.entity;if(e.type&&this.game.world.units.includes(e)||this.game.world.buildings.includes(e)){
      if(shift){const current=[...this.game.selection];if(current.includes(e))this.game.select(current.filter(x=>x!==e));else this.game.select([...current,e]);}
      else this.game.select([e]);
    }}else if(!shift)this.game.select([]);
  }
  rightClick(){
    if(this.game.ghost){this.game.cancelBuild();return;}
    const hit=this.cast();if(!hit)return;
    const selected=this.game.selection.filter(e=>this.game.world.units.includes(e));if(!selected.length)return;
    if(hit.entity){
      const target=hit.entity;
      if(target.kind&&this.game.world.resources.includes(target)){selected.forEach((u,i)=>{if(u.type==='worker')this.game.assignGather(u,target);});return;}
      if(this.game.world.units.includes(target)||this.game.world.buildings.includes(target)){
        selected.forEach((u,i)=>this.game.issueOrder(u,{type:'attack',target}));return;
      }
    }
    const p=hit.point;selected.forEach((u,i)=>this.game.issueOrder(u,{type:'move',x:p.x+(i%3)*1.25-1,z:p.z+Math.floor(i/3)*1.25}));
  }
  selectBox(a,b,shift){
    if(!a||!b)return;const minX=Math.min(a.x,b.x),maxX=Math.max(a.x,b.x),minY=Math.min(a.y,b.y),maxY=Math.max(a.y,b.y);const found=[];
    for(const u of this.game.world.units){if(u.faction!=='player')continue;const v=u.mesh.position.clone().project(this.camera);const px=(v.x*.5+.5)*this.viewport.clientWidth+this.viewport.getBoundingClientRect().left;const py=(-v.y*.5+.5)*this.viewport.clientHeight+this.viewport.getBoundingClientRect().top;if(px>=minX&&px<=maxX&&py>=minY&&py<=maxY)found.push(u);}
    this.game.select(shift?[...new Set([...this.game.selection,...found])]:found);
  }
  handleCamera(dt){
    const speed=24*dt*(this.game.cameraDistance/48);let x=0,z=0;
    if(this.keys.has('KeyW')||this.keys.has('ArrowUp'))z-=1;if(this.keys.has('KeyS')||this.keys.has('ArrowDown'))z+=1;
    if(this.keys.has('KeyA')||this.keys.has('ArrowLeft'))x-=1;if(this.keys.has('KeyD')||this.keys.has('ArrowRight'))x+=1;
    if(x||z){const yaw=this.game.cameraYaw;const dx=x*Math.cos(yaw)-z*Math.sin(yaw),dz=x*Math.sin(yaw)+z*Math.cos(yaw);this.game.cameraTarget.x+=dx*speed;this.game.cameraTarget.z+=dz*speed;this.game.applyCamera();}
    if(this.keys.has('ShiftLeft')||this.keys.has('ShiftRight'))this.game.shiftHeld=true;else this.game.shiftHeld=false;
  }
}
