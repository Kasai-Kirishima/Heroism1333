import { RESOURCES, BUILDINGS, BUILDING_CATEGORIES, UNITS, FACTIONS } from '../data/catalog.js';
import { FLAG_ASSETS, RESOURCE_ICON_ASSETS, BUILDING_ICON_ASSETS, UNIT_ICON_ASSETS, ACTION_ICON_ASSETS, ENVIRONMENT_ICON_ASSETS } from '../data/assets.js';

const fmt = n => Math.floor(n).toLocaleString('ru-RU');
const factionName = entity => FACTIONS[entity.factionId || (entity.faction === 'enemy' ? 'france' : 'england')]?.name || 'Неизвестная сторона';

export class HUD {
  constructor(game) {
    this.game=game; this.buildCategory='all'; this.showBuildCatalog=false;
    this.resources=document.getElementById('resource-strip');
    this.selection=document.getElementById('selection-panel');
    this.commands=document.getElementById('command-buttons');
    this.commandTitle=document.getElementById('command-title');
    this.status=document.getElementById('status-message');
    this.toastStack=document.getElementById('toast-stack');
    this.minimap=document.getElementById('minimap');
    this.ctx=this.minimap.getContext('2d');
    document.getElementById('build-mode-toggle')?.addEventListener('click',()=>{this.showBuildCatalog=!this.showBuildCatalog;this.renderCommands();});
    document.getElementById('pause-button').addEventListener('click',()=>game.togglePause());
    document.getElementById('speed-button').addEventListener('click',()=>game.cycleSpeed());
    document.getElementById('help-button').addEventListener('click',()=>document.getElementById('help-popover').classList.toggle('hidden'));
    document.getElementById('close-help').addEventListener('click',()=>document.getElementById('help-popover').classList.add('hidden'));
    this.commands.addEventListener('click',e=>{
      const category=e.target.closest('[data-build-category]');
      if(category){this.buildCategory=category.dataset.buildCategory;this.renderCommands();return;}
      const button=e.target.closest('[data-action]');if(!button||button.disabled)return;
      const action=button.dataset.action;const arg=button.dataset.arg;
      if(action==='build')game.beginBuild(arg);
      if(action==='train')game.trainUnit(arg);
      if(action==='train-worker')game.trainUnit('worker');
      if(action==='train-cancel'){const b=game.selection.find(e=>game.world.buildings.includes(e)&&['barracks','archery'].includes(e.type));if(b&&b.queue.length){const q=b.queue.pop();const cost=UNITS[q.type].cost;for(const [k,v] of Object.entries(cost))game.resources[k]+=v;}}
      if(action==='move')game.commandMove();
      if(action==='attack-move')game.commandAttackMove();
      if(action==='hold')game.commandHold();
      if(action==='gather')game.commandGatherClosest();
      if(action==='select-town')game.selectTown();
    });
    const own = FACTIONS[game.playerFaction]?.name || game.playerFaction;
    const rivals = game.world.opponentFactions.map(key => FACTIONS[key]?.name || key).join(', ');
    const ownLabel = document.getElementById('player-faction-label');
    const rivalsLabel = document.getElementById('opponent-factions-label');
    if (ownLabel) ownLabel.textContent = own;
    if (rivalsLabel) rivalsLabel.textContent = `Противники: ${rivals}`;
    const ownFlag=document.getElementById('player-faction-flag');
    if(ownFlag){ownFlag.src=FLAG_ASSETS[game.playerFaction]||FLAG_ASSETS.england;ownFlag.alt=`Знамя: ${own}`;}
    this.renderResources();this.renderSelection();this.renderCommands();
  }
  setStatus(message){this.status.textContent=message;}
  toast(message){
    const node=document.createElement('div');node.className='toast';node.textContent=message;this.toastStack.appendChild(node);
    setTimeout(()=>node.remove(),2600);
  }
  renderResources(){
    this.resources.innerHTML=Object.entries(RESOURCES).map(([key,r])=>`<div class="resource"><span class="resource-icon">${RESOURCE_ICON_ASSETS[key]?`<img src="${RESOURCE_ICON_ASSETS[key]}" alt="" loading="lazy">`:r.icon}</span><span class="resource-info"><strong id="res-${key}">${fmt(this.game.resources[key])}</strong><small>${r.label}</small></span></div>`).join('')+`<div class="resource"><span class="resource-icon">♟</span><span class="resource-info"><strong id="res-pop">0/0</strong><small>Население</small></span></div>`;
  }
  updateResources(){
    for(const key of Object.keys(RESOURCES)){const el=document.getElementById(`res-${key}`);if(el)el.textContent=fmt(this.game.resources[key]);}
    const p=document.getElementById('res-pop');if(p)p.textContent=`${this.game.population()}/${this.game.populationCap()}`;
    document.getElementById('season-label').textContent=`${this.game.season} · ${this.game.year}`;
    const weather = document.getElementById('weather-label');
    if (weather) weather.textContent = `${this.game.environment.weatherLabel} · ${this.game.environment.periodLabel}`;
    const weatherIcon=document.getElementById('weather-icon');
    if(weatherIcon){const key=this.game.environment.periodLabel==='Ночь'?'moon':(this.game.environment.weather==='clear'?'sun':this.game.environment.weather);weatherIcon.src=ENVIRONMENT_ICON_ASSETS[key]||ENVIRONMENT_ICON_ASSETS.cloud;weatherIcon.alt=this.game.environment.weatherLabel;}
    document.getElementById('world-clock').textContent=`ДЕНЬ ${this.game.day} · ${this.game.clockLabel()}`;
    document.getElementById('pause-button').textContent=this.game.paused?'▶':'Ⅱ';
    document.getElementById('speed-button').textContent=`×${this.game.speed}`;
  }
  renderSelection(){
    const list=this.game.selection;
    if(!list.length){
      this.selection.innerHTML='<div class="selection-empty"><div class="selection-emblem">✥</div><div><strong>Ничего не выбрано</strong><span>Выберите жителя, отряд или здание</span></div></div>';
      return;
    }
    if(list.length>1){
      const units=list.filter(e=>this.game.world.units.includes(e));
      const hp=units.reduce((a,u)=>a+u.hp,0),max=units.reduce((a,u)=>a+u.maxHp,0);
      this.selection.innerHTML=`<div class="selected-card"><div class="selected-portrait"><img src="./assets/icons/military/sword.png" alt=""></div><div class="selected-details"><h3>Группа: ${list.length}</h3><div class="role">${units.length} боевых/рабочих юнитов в выделении</div><div class="statline"><i style="width:${max?hp/max*100:100}%"></i></div><div class="stat-caption"><span>Суммарное здоровье</span><span>${Math.ceil(hp)} / ${max}</span></div></div></div>`;return;
    }
    const e=list[0];
    if(this.game.world.units.includes(e)){
      const d=UNITS[e.type];const hp=Math.max(0,e.hp/e.maxHp*100);
      const faction=factionName(e);
      const task=e.order?.type==='gather'?'Добыча ресурсов':e.order?.type==='move'?'Перемещение':e.order?.type==='attack'?'Атака цели':e.order?.type==='attackMove'?'Атака-марш':e.order?.type==='build'?'Строительство':'Ожидание приказа';
      this.selection.innerHTML=`<div class="selected-card"><div class="selected-portrait">${this.iconMarkup(UNIT_ICON_ASSETS[e.type],d.icon,d.name)}</div><div class="selected-details"><h3>${d.name}</h3><div class="role">${faction} · ${task}</div><div class="statline"><i style="width:${hp}%"></i></div><div class="stat-caption"><span>Здоровье</span><span>${Math.max(0,Math.ceil(e.hp))} / ${e.maxHp}</span></div></div></div>`;
    }else{
      const d=BUILDINGS[e.type];const hp=Math.max(0,e.hp/e.maxHp*100);const pct=Math.floor(e.progress*100);
      const state=e.complete?'Действует':`Строительство · ${pct}%`;
      const faction=factionName(e);
      this.selection.innerHTML=`<div class="selected-card"><div class="selected-portrait">${this.iconMarkup(BUILDING_ICON_ASSETS[e.type],d.icon,d.name)}</div><div class="selected-details"><h3>${d.name}</h3><div class="role">${faction} · ${state}</div><div class="statline"><i style="width:${e.complete?hp:pct}%"></i></div><div class="stat-caption"><span>${e.complete?'Прочность':'Готовность'}</span><span>${e.complete?`${Math.ceil(e.hp)} / ${e.maxHp}`:`${pct}%`}</span></div></div></div>`;
    }
  }
  renderCommands(){
    const list=this.game.selection;let html='';
    this.commands.classList.remove('build-mode');
    document.getElementById('build-mode-toggle')?.classList.toggle('active',this.showBuildCatalog);
    if(this.showBuildCatalog||!list.length){
      this.commandTitle.textContent='Строительство';
      this.commands.classList.add('build-mode');
      const categories=[['all',{name:'Все',icon:'▦'}],...Object.entries(BUILDING_CATEGORIES)];
      html+=`<div class="build-category-tabs">${categories.map(([key,value])=>`<button data-build-category="${key}" class="build-category-tab ${this.buildCategory===key?'active':''}" title="${value.name}">${value.icon}<span>${value.name}</span></button>`).join('')}</div>`;
      const types=this.buildCategory==='all'?Object.keys(BUILDINGS):BUILDING_CATEGORIES[this.buildCategory]?.types||[];
      html+=`<div class="build-catalog-grid">${types.map(type=>{const d=BUILDINGS[type];return this.button(d.icon,d.name,this.costText(d.cost),'build',type,this.game.canAfford(d.cost));}).join('')}</div>`;
    }else if(list.length===1&&this.game.world.buildings.includes(list[0])){
      const b=list[0];
      if(b.faction==='player'&&b.complete&&['barracks','archery'].includes(b.type)){
        this.commandTitle.textContent=b.type==='barracks'?'Казармы · пехота':'Стрельбище · стрелки';
        const types=b.type==='barracks'?['swordsman','spearman','heavyInfantry','shieldbearer']:['archer','crossbowman'];
        for(const type of types){const d=UNITS[type];html+=this.button(d.icon,d.name,this.costText(d.cost),'train',type,this.game.canAfford(d.cost));}
        if(b.queue.length)html+=this.button('⏳',`Очередь: ${b.queue.length}`,'Нажмите для отмены','train-cancel','',true);
      }else{
        this.commandTitle.textContent=BUILDINGS[b.type]?.name||'Постройка';
        if(b.faction==='player'){
          if(b.type==='town')html+=this.button('👥','Нанять рабочего','35 пищи','train-worker','',this.game.resources.food>=35&&this.game.population()+this.game.populationInQueue()<this.game.populationCap());
          if(b.type==='stable'||b.type==='cavalry')html+=this.button('🐎','Конница','В разработке','info','',false);
          html+=this.button('⌖','К центру','Переместить камеру','select-town','',true);
        }
      }
    }else if(list.length&&list.some(e=>this.game.world.units.includes(e))){
      const canCommand=list.every(e=>e.faction==='player');
      this.commandTitle.textContent=canCommand?(list.length>1?'Команды отряда':'Приказы подразделения'):'Сведения о подразделении';
      if(canCommand){
        html+=this.button('➤','Переместить','Указать точку на карте','move','',true);
        if(list.some(e=>e.type!=='worker'))html+=this.button('⚔','Атака-марш','Двигаться и атаковать врагов','attack-move','',true);
        html+=this.button('⚑','Удерживать','Остановить отряд','hold','',true);
        if(list.some(e=>e.type==='worker'))html+=this.button('🪓','Добывать','Найти ближайший ресурс','gather','',true);
      }
    }
    this.commands.innerHTML=html;
  }
  iconMarkup(path,fallback='',alt=''){
    return path?`<img src="${path}" alt="${alt}" loading="lazy">`:`<span>${fallback}</span>`;
  }
  button(icon,name,cost,action,arg,enabled){
    const asset=action==='build'?BUILDING_ICON_ASSETS[arg]:action==='train'?UNIT_ICON_ASSETS[arg]:ACTION_ICON_ASSETS[action];
    return `<button class="command-button" data-action="${action}" data-arg="${arg}" ${enabled?'':'disabled'}><span class="cmd-icon">${this.iconMarkup(asset,icon,name)}</span><span class="cmd-name">${name}</span><span class="cmd-cost">${cost}</span></button>`;
  }
  costText(cost){const parts=Object.entries(cost||{}).map(([k,v])=>`${v} ${({food:'🌾',wood:'🪵',stone:'🪨',gold:'🪙'})[k]}`);return parts.join(' · ')||'Бесплатно';}
  updateMinimap(){
    const c=this.ctx,w=this.minimap.width,h=this.minimap.height,mapSize=this.game.mapSize;
    c.clearRect(0,0,w,h);c.fillStyle='#285d72';c.fillRect(0,0,w,h);
    const map=(x,z)=>({x:w/2+x/mapSize*w,y:h/2+z/mapSize*h});
    c.fillStyle='#64724f';
    for(const land of this.game.terrain.landmasses){const p=map(land.x,land.z);c.beginPath();c.ellipse(p.x,p.y,land.rx/mapSize*w,land.rz/mapSize*h,0,0,Math.PI*2);c.fill();}
    if(!['island','archipelago','continents'].includes(this.game.terrain.generator))c.fillRect(0,0,w,h);
    c.fillStyle='#477f9a';
    for(const body of this.game.terrain.waterBodies){
      c.beginPath();
      if(Array.isArray(body.points)&&body.points.length>=3){body.points.forEach((point,i)=>{const p=map(point.x,point.z);if(i===0)c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y);});c.closePath();}
      else {const p=map(body.x,body.z);c.ellipse(p.x,p.y,body.rx/mapSize*w,body.rz/mapSize*h,0,0,Math.PI*2);}
      c.fill();
    }
    c.strokeStyle='#5595aa';c.lineWidth=2;
    for(const river of this.game.terrain.rivers){const points=river.points||[];if(points.length<2)continue;c.beginPath();points.forEach((point,i)=>{const p=map(point.x,point.z);if(i===0)c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y);});c.stroke();}
    c.fillStyle='#315942';
    for(const n of this.game.world.resources){if(!this.game.fog.isExplored(n.x,n.z))continue;const p=map(n.x,n.z);c.fillRect(p.x-1,p.y-1,2.5,2.5);}
    for(const b of this.game.world.buildings){if(b.faction==='enemy'&&!this.game.fog.isVisible(b.x,b.z))continue;const p=map(b.x,b.z);c.fillStyle=b.faction==='enemy'?'#d17868':'#e2c68e';c.fillRect(p.x-2.8,p.y-2.8,5.6,5.6);}
    for(const u of this.game.world.units){if(u.faction==='enemy'&&!this.game.fog.isVisible(u.x,u.z))continue;const p=map(u.x,u.z);c.fillStyle=u.faction==='enemy'?'#f07c6a':'#c5e0cc';c.fillRect(p.x-1.2,p.y-1.2,2.4,2.4);}
    this.game.fog.drawMinimap(c,w,h);
    const cp=map(this.game.cameraTarget.x,this.game.cameraTarget.z);c.strokeStyle='#f4e6c3';c.lineWidth=1;c.strokeRect(cp.x-9,cp.y-7,18,14);
  }
}
