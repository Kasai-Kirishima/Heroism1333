import * as THREE from 'three';
import { Terrain } from './terrain.js';

const MAP_SIZES = [512,768,1024,1536,2048,3072,4096];

export class MapEditor {
  constructor(screen, defaults = {}, callbacks = {}) {
    this.screen=screen;this.callbacks=callbacks;this.host=screen.querySelector('#map-editor-viewport');
    this.running=true;this.seed=Number(defaults.seed)||1333;this.tool='raise';this.brushSize=Number(defaults.brushSize)||26;this.strength=1.4;
    this.leftDown=false;this.rightDown=false;this.flattenTarget=null;this.lastPointer={x:0,y:0};this.pointer=new THREE.Vector2();this.stroke=[];this.lastBrushAt=0;
    this.yaw=.18;this.pitch=1.02;this.distance=Number(defaults.size||1024)*.76;this.target=new THREE.Vector3(0,0,0);
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x82918d);this.scene.fog=new THREE.FogExp2(0x82918d,.0005);
    this.camera=new THREE.PerspectiveCamera(48,1,.1,15000);
    this.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.12;
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.host.replaceChildren(this.renderer.domElement);
    this.scene.add(new THREE.HemisphereLight(0xe2eadf,0x4d493c,2.0));
    const sun=new THREE.DirectionalLight(0xffe2b5,2.15);sun.position.set(-220,420,180);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);this.scene.add(sun);this.scene.add(sun.target);
    this.config={...defaults,mapSize:Number(defaults.size)||1024};this.terrain=null;this.raycaster=new THREE.Raycaster();
    this.applyDefaults(defaults);this.bind();this.generate(defaults.mapData||null);this.resize();this.frame=this.frame.bind(this);this.raf=requestAnimationFrame(this.frame);
    this.resizeHandler=()=>this.resize();window.addEventListener('resize',this.resizeHandler);
  }

  applyDefaults(defaults){
    const values={
      'editor-size':defaults.size,'editor-generator':defaults.generator,'editor-seed':defaults.seed,
      'editor-elevation':defaults.elevation,'editor-relief':defaults.relief,'editor-lakes':defaults.lakeCount,
      'editor-lake-size':defaults.lakeSize,'editor-rivers':defaults.riverCount
    };
    for(const [id,value] of Object.entries(values))if(value!==undefined&&value!==null){const node=this.screen.querySelector(`#${id}`);if(node)node.value=String(value);}
    if(defaults.mapData){
      const data=defaults.mapData;this.screen.querySelector('#editor-size').value=String(data.size);
      this.screen.querySelector('#editor-generator').value=data.generator||'continents';
      this.screen.querySelector('#editor-seed').value=String(data.seed||1333);
    }
  }

  bind(){
    const $=id=>this.screen.querySelector(`#${id}`);
    this.abortController=new AbortController();
    const options={signal:this.abortController.signal};
    this.keys=new Set();
    this.screen.querySelectorAll('[data-editor-tool]').forEach(button=>button.addEventListener('click',()=>{
      this.tool=button.dataset.editorTool;
      this.screen.querySelectorAll('[data-editor-tool]').forEach(item=>item.classList.toggle('active',item===button));
      const label=$('editor-tool-state');if(label)label.textContent=button.textContent.trim();
    },options));
    $('editor-new').addEventListener('click',()=>this.generate(),options);
    $('editor-seed-random').addEventListener('click',()=>{$('editor-seed').value=String(Math.floor(10000+Math.random()*89990000));this.generate();},options);
    $('editor-brush-size').addEventListener('input',e=>{this.brushSize=Number(e.target.value);$('editor-brush-size-value').textContent=`${this.brushSize} м`;},options);
    $('editor-brush-strength').addEventListener('input',e=>{this.strength=Number(e.target.value)/10;$('editor-brush-strength-value').textContent=this.strength.toFixed(1);},options);
    $('editor-export').addEventListener('click',()=>this.exportMap(),options);
    $('editor-use-map').addEventListener('click',()=>this.callbacks.onUseMap?.(this.terrain.exportData()),options);
    $('editor-back').addEventListener('click',()=>this.callbacks.onBack?.(),options);
    $('editor-import').addEventListener('click',()=>$('editor-file').click(),options);
    $('editor-file').addEventListener('change',async e=>{
      const file=e.target.files?.[0];if(!file)return;
      try{const data=JSON.parse(await file.text());this.validateMap(data);this.generate(data);this.setStatus(`Загружена карта: ${file.name}`);}
      catch(error){this.setStatus(`Ошибка импорта: ${error.message}`);}
      e.target.value='';
    },options);
    this.renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault(),options);
    this.renderer.domElement.addEventListener('pointerdown',e=>this.onDown(e),options);
    this.boundPointerUp=e=>this.onUp(e);this.boundPointerMove=e=>this.onMove(e);
    this.boundKeyDown=e=>{
      if(this.screen.classList.contains('hidden'))return;
      if(['INPUT','SELECT'].includes(document.activeElement?.tagName))return;
      if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))this.keys.add(e.code);
      if(e.code==='Escape')this.callbacks.onBack?.();
    };
    this.boundKeyUp=e=>this.keys.delete(e.code);
    window.addEventListener('pointerup',this.boundPointerUp,options);
    window.addEventListener('pointermove',this.boundPointerMove,options);
    window.addEventListener('keydown',this.boundKeyDown,options);
    window.addEventListener('keyup',this.boundKeyUp,options);
    this.renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();this.distance=THREE.MathUtils.clamp(this.distance+e.deltaY*.12,28,this.terrain.size*1.3);this.applyCamera();},{...options,passive:false});
  }

  validateMap(data){
    if(!data||!Number.isFinite(Number(data.size))||data.size<256||data.size>4096)throw new Error('Неверный размер карты.');
    for(const key of ['water','rivers','hills','edits'])if(data[key]!==undefined&&!Array.isArray(data[key]))throw new Error(`Поле ${key} повреждено.`);
    if((data.water?.length||0)>100||(data.rivers?.length||0)>32||(data.hills?.length||0)>2000||(data.edits?.length||0)>10000)throw new Error('Слишком много объектов карты.');
    for(const body of data.water||[])if(body.points&&(!Array.isArray(body.points)||body.points.length<3||body.points.length>1200))throw new Error('Повреждён контур водоёма.');
  }

  generate(mapData=null){
    const $=id=>this.screen.querySelector(`#${id}`);
    if(this.terrain){this.terrain.dispose();this.terrain=null;}
    const config=mapData?{mapData}:{
      mapSize:Number($('editor-size').value)||1024,
      generator:$('editor-generator').value,
      seed:Number($('editor-seed').value)||1333,
      elevation:Number($('editor-elevation').value),
      relief:Number($('editor-relief').value),
      lakeCount:Number($('editor-lakes').value),
      lakeSize:Number($('editor-lake-size').value),
      riverCount:Number($('editor-rivers').value)
    };
    this.seed=Number(config.mapData?.seed||config.seed)||1333;
    this.terrain=new Terrain(this.scene,config);
    this.config=config;
    if(mapData){
      $('editor-size').value=String(mapData.size);if(!MAP_SIZES.includes(Number(mapData.size))){const option=new Option(`${mapData.size} × ${mapData.size}`,String(mapData.size));$('editor-size').add(option);} 
      $('editor-generator').value=mapData.generator||'continents';$('editor-seed').value=String(mapData.seed||1333);
      $('editor-elevation').value=String(mapData.elevation??58);$('editor-relief').value=String(mapData.relief??64);
      $('editor-lakes').value=String(mapData.lakeCount??mapData.water?.length??0);$('editor-lake-size').value=String(mapData.lakeSize??100);$('editor-rivers').value=String(mapData.riverCount??mapData.rivers?.length??0);
    }
    this.distance=this.terrain.size*.62;this.target.set(0,this.terrain.getHeight(0,0),0);this.applyCamera();
    this.setStatus(`Карта ${this.terrain.size} × ${this.terrain.size} · сид ${this.terrain.seed} · озёр ${this.terrain.waterBodies.length} · рек ${this.terrain.rivers.length}`);
  }

  resize(){if(!this.renderer||!this.host)return;const w=Math.max(1,this.host.clientWidth),h=Math.max(1,this.host.clientHeight);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h);}
  applyCamera(){if(!this.terrain)return;const edge=this.terrain.half-10;this.target.x=THREE.MathUtils.clamp(this.target.x,-edge,edge);this.target.z=THREE.MathUtils.clamp(this.target.z,-edge,edge);this.target.y=this.terrain.getHeight(this.target.x,this.target.z);const horizontal=Math.cos(this.pitch)*this.distance;this.camera.position.set(this.target.x+Math.sin(this.yaw)*horizontal,this.target.y+Math.sin(this.pitch)*this.distance,this.target.z+Math.cos(this.yaw)*horizontal);this.camera.lookAt(this.target);}
  updatePointer(e){const rect=this.renderer.domElement.getBoundingClientRect();this.pointer.set(((e.clientX-rect.left)/rect.width)*2-1,-((e.clientY-rect.top)/rect.height)*2+1);}
  pick(){this.raycaster.setFromCamera(this.pointer,this.camera);const hit=this.raycaster.intersectObject(this.terrain.mesh,false)[0];return hit?.point||null;}
  onDown(e){if(e.button===2){this.rightDown=true;this.lastPointer={x:e.clientX,y:e.clientY};return;}if(e.button!==0)return;this.updatePointer(e);this.leftDown=true;this.stroke=[];const point=this.pick();if(!point)return;this.flattenTarget=this.tool==='flatten'?this.terrain.getHeight(point.x,point.z):null;if(this.tool==='river'||this.tool==='lake')this.stroke.push({x:point.x,z:point.z});else this.applyTool(point,true);}
  onMove(e){if(this.rightDown){const dx=e.clientX-this.lastPointer.x,dy=e.clientY-this.lastPointer.y;this.yaw-=dx*.006;this.pitch=THREE.MathUtils.clamp(this.pitch+dy*.0045,.5,1.48);this.lastPointer={x:e.clientX,y:e.clientY};this.applyCamera();return;}if(!this.leftDown)return;this.updatePointer(e);const point=this.pick();if(!point)return;if(this.tool==='river'||this.tool==='lake'){const last=this.stroke[this.stroke.length-1];if(!last||Math.hypot(point.x-last.x,point.z-last.z)>this.brushSize*.18)this.stroke.push({x:point.x,z:point.z});return;}if(this.tool==='erase-water')return;if(performance.now()-this.lastBrushAt>95){this.lastBrushAt=performance.now();this.applyTool(point,false);}}
  onUp(e){if(e.button===2){this.rightDown=false;return;}if(e.button!==0||!this.leftDown)return;this.leftDown=false;if(this.tool==='river'&&this.stroke.length>=2){const ok=this.terrain.addRiver(this.stroke,this.brushSize*.7);this.setStatus(ok?'Река создана.':'Не удалось создать реку. Проведите линию длиннее.');}else if(this.tool==='lake'&&this.stroke.length){const ok=this.terrain.addWaterStroke(this.stroke,this.brushSize*1.9);this.setStatus(ok?'Водоём нанесён по контуру.':'Не удалось создать водоём на этой площадке.');}this.stroke=[];this.flattenTarget=null;}
  applyTool(point,initial){const x=point.x,z=point.z;if(this.tool==='raise'||this.tool==='lower'||this.tool==='smooth'||this.tool==='flatten'){this.terrain.sculpt(x,z,this.tool,this.brushSize,this.strength,this.flattenTarget);this.setStatus('Рельеф обновлён.');}else if(this.tool==='erase-water'&&initial){this.setStatus(this.terrain.removeWater(x,z)?'Водоём или река удалены.':'В этой точке нет водоёма.');}}
  frame(){if(!this.running)return;const dt=.016;let right=0,forward=0;if(this.keys.has('KeyW')||this.keys.has('ArrowUp'))forward++;if(this.keys.has('KeyS')||this.keys.has('ArrowDown'))forward--;if(this.keys.has('KeyD')||this.keys.has('ArrowRight'))right++;if(this.keys.has('KeyA')||this.keys.has('ArrowLeft'))right--;if(right||forward){const len=Math.hypot(right,forward),speed=this.distance*.38*dt,y=this.yaw;this.target.x+=(-Math.sin(y)*forward+Math.cos(y)*right)/len*speed;this.target.z+=(-Math.cos(y)*forward-Math.sin(y)*right)/len*speed;this.applyCamera();}this.renderer.render(this.scene,this.camera);this.raf=requestAnimationFrame(this.frame);}
  exportMap(){const data=this.terrain.exportData();const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`heroism-map-${data.seed}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);this.setStatus('Карта экспортирована в JSON.');}
  setStatus(message){const node=this.screen.querySelector('#editor-status');if(node)node.textContent=message;}
  dispose(){this.running=false;cancelAnimationFrame(this.raf);this.abortController?.abort();window.removeEventListener('resize',this.resizeHandler);this.terrain?.dispose();this.renderer?.dispose();this.host?.replaceChildren();}
}
