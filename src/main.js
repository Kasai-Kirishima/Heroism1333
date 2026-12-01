import { FACTIONS, FACTION_KEYS } from './data/catalog.js';
import { FLAG_ASSETS } from './data/assets.js';
import { AchievementTracker, ACHIEVEMENT_DEFINITIONS } from './core/achievements.js';
import { getContrastingBotColor } from './core/observer-mode.js';

const menu=document.getElementById('start-screen');
const gameShell=document.getElementById('game-shell');
const playerSelect=document.getElementById('faction-select');
const opponentList=document.getElementById('opponent-factions-list');
const opponentCount=document.getElementById('opponent-count');
const mainPanel=document.getElementById('party-main-panel');
const settingsPanel=document.getElementById('party-settings-panel');
const optionsPanel=document.getElementById('game-options-panel');
const mapEditorScreen=document.getElementById('map-editor-screen');
const viewport=document.getElementById('viewport');
let activeGame=null,activeEditor=null,loadedMapData=null;
let opponentSlots=['france'];
let observerModePending=false;
const profileAchievements = new AchievementTracker();
let profileAchievementFilter = 'all';
function renderProfileAchievements() {
  const tracker = profileAchievements;
  const unlocked = new Set(tracker.unlocked);
  const summary = document.getElementById('achievement-summary');
  const percent = document.getElementById('achievement-overall-percent');
  const progress = document.getElementById('achievement-overall-progress');
  const list = document.getElementById('achievement-list');
  if (summary) summary.textContent = `${tracker.unlocked.length} из ${ACHIEVEMENT_DEFINITIONS.length} · ${tracker.points} очков`;
  if (percent) percent.textContent = `${tracker.percent}%`;
  if (progress) progress.style.width = `${tracker.percent}%`;
  const items = ACHIEVEMENT_DEFINITIONS.filter(item => profileAchievementFilter === 'all' || (profileAchievementFilter === 'unlocked' ? unlocked.has(item.id) : !unlocked.has(item.id)));
  if (list) list.innerHTML = items.map(item => {
    const done = unlocked.has(item.id), state = tracker.progress(item);
    const value = Math.min(state.value, state.total);
    const current = Number.isInteger(value) ? value.toLocaleString('ru-RU') : value.toFixed(1);
    return `<article class="achievement-card ${done ? 'unlocked' : ''}"><div class="achievement-emblem">${item.icon}</div><div><h3>${item.title}</h3><p>${item.description}</p><div class="achievement-meta"><span>${done ? 'Получено' : `${current} / ${state.total}`}</span><span>${item.points} очк.</span></div>${done ? '' : `<div class="achievement-progress"><i style="width:${Math.round(state.ratio * 100)}%"></i></div>`}</div></article>`;
  }).join('') || '<div class="achievement-empty">В этой категории пока нет достижений.</div>';
  document.querySelectorAll('[data-achievement-filter]').forEach(button => button.classList.toggle('active', button.dataset.achievementFilter === profileAchievementFilter));
}


function fillFactionSelect(select,selected){
  select.innerHTML='<option value="random">Случайная фракция</option>'+[...FACTION_KEYS].sort((a,b)=>FACTIONS[a].name.localeCompare(FACTIONS[b].name,'ru')).map(key=>`<option value="${key}">${FACTIONS[key].name}</option>`).join('');
  select.value=selected;
}
function randomFrom(items){return items[Math.floor(Math.random()*items.length)];}
function makeRandomSeed(){const values=new Uint32Array(1);if(globalThis.crypto?.getRandomValues)crypto.getRandomValues(values);else values[0]=(Date.now()^Math.floor(Math.random()*0xffffffff))>>>0;return 1+(values[0]%4294967294);}
function shuffled(items){const result=[...items];for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;}
fillFactionSelect(playerSelect,'england');
const opponentBotSettings=document.getElementById('opponent-bot-settings');
const opponentProfiles=new Map();
const botPalette=Array.from({length:16},(_,index)=>getContrastingBotColor(index));
let playerColorTouched=false;
const toHex=value=>`#${(Number(value)>>>0).toString(16).padStart(6,'0').slice(-6)}`;
function defaultBotProfile(key,index){return {difficulty:'normal',personality:['balanced','aggressor','economist','defender','opportunist'][index%5],color:botPalette[index%botPalette.length]};}
function readBotSettingsFromDOM(){
  opponentBotSettings.querySelectorAll('[data-bot-key]').forEach(card=>{
    const key=card.dataset.botKey;
    opponentProfiles.set(key,{difficulty:card.querySelector('[data-bot-difficulty]')?.value||'normal',personality:card.querySelector('[data-bot-personality]')?.value||'balanced',color:card.querySelector('[data-bot-color]')?.value||botPalette[0]});
  });
}
function checkedOpponentKeys(){return [...opponentList.querySelectorAll('select[data-opponent-faction]')].map(select=>select.value);}
function renderBotSettings(slots,randomMode){
  opponentBotSettings.innerHTML=slots.map((key,index)=>{
    const storeKey=`slot-${index+1}`;
    const profile=opponentProfiles.get(storeKey)||defaultBotProfile(randomMode?null:key,index);
    const isRandom=randomMode||key==='random';
    const name=isRandom?`Противник ${index+1} · случайная`:FACTIONS[key]?.name||'Противник';
    const flag=isRandom?'./assets/ui/minimap-frame.png':(FLAG_ASSETS[key]||FLAG_ASSETS.france);
    return `<section class="opponent-bot-card" data-bot-key="${storeKey}"><div class="opponent-bot-head"><img src="${flag}" alt=""><strong>${index+1}. ${name}</strong></div><div class="opponent-bot-fields"><label>СЛОЖНОСТЬ<select data-bot-difficulty><option value="easy" ${profile.difficulty==='easy'?'selected':''}>Лёгкая</option><option value="normal" ${profile.difficulty==='normal'?'selected':''}>Средняя</option><option value="hard" ${profile.difficulty==='hard'?'selected':''}>Сложная</option><option value="expert" ${profile.difficulty==='expert'?'selected':''}>Эксперт</option></select></label><label>ХАРАКТЕР ИИ<select data-bot-personality><option value="balanced" ${profile.personality==='balanced'?'selected':''}>Сбалансированный</option><option value="aggressor" ${profile.personality==='aggressor'?'selected':''}>Завоеватель</option><option value="defender" ${profile.personality==='defender'?'selected':''}>Защитник</option><option value="economist" ${profile.personality==='economist'?'selected':''}>Экономист</option><option value="opportunist" ${profile.personality==='opportunist'?'selected':''}>Тактик</option><option value="random" ${profile.personality==='random'?'selected':''}>Случайный ИИ</option></select></label><label class="bot-color-label">ЦВЕТ<input data-bot-color type="color" value="${profile.color}"></label></div></section>`;
  }).join('');
}
function renderOpponentFactions(preferred=null){
  readBotSettingsFromDOM();
  const count=Math.max(1,Math.min(16,Number(opponentCount.value)||1));
  const randomMode=document.getElementById('random-opponents-check').checked;
  const sortedKeys=[...FACTION_KEYS].sort((a,b)=>FACTIONS[a].name.localeCompare(FACTIONS[b].name,'ru'));
  const requested=Array.isArray(preferred)?preferred:[...opponentSlots];
  opponentSlots=Array.from({length:count},(_,i)=>(FACTIONS[requested[i]]||requested[i]==='random')?requested[i]:sortedKeys[(i+1)%sortedKeys.length]);
  if(opponentList){
    opponentList.innerHTML=opponentSlots.map((key,index)=>`<label class="opponent-faction opponent-slot"><span>${index+1}.</span><select data-opponent-faction="${index}" aria-label="Фракция противника ${index+1}" ${randomMode?'disabled':''}><option value="random" ${key==='random'?'selected':''}>Случайная фракция</option>${sortedKeys.map(id=>`<option value="${id}" ${id===key?'selected':''}>${FACTIONS[id].name}</option>`).join('')}</select></label>`).join('');
  }
  renderBotSettings(opponentSlots,randomMode);
  const mapSize=document.getElementById('map-size-select');
  if(count>=10&&Number(mapSize.value)<2048)mapSize.value='2048';
}
function updateFactionDescription(){
  const key=playerSelect.value;
  const f=FACTIONS[key];
  const preview=document.getElementById('faction-flag-preview');
  const name=document.getElementById('faction-name-preview');
  if(preview){preview.src=FLAG_ASSETS[key]||FLAG_ASSETS.england;preview.alt=key==='random'?'Случайное знамя':'Знамя '+(f?.name||'фракции');}
  if(name)name.textContent=key==='random'?'Случайная фракция':(f?.name||'Фракция');
  document.getElementById('faction-description').textContent=key==='random'?'Случайная фракция будет выбрана перед началом партии.':`${f.bonus} · ${f.description}`;
  const colorInput=document.getElementById('player-color-input');
  if(colorInput&&!playerColorTouched&&f)colorInput.value=toHex(f.color);
}
opponentCount.addEventListener('change',()=>renderOpponentFactions(opponentSlots));
opponentList.addEventListener('change',event=>{
  const select=event.target.closest('select[data-opponent-faction]');
  if(!select)return;
  readBotSettingsFromDOM();
  const index=Number(select.dataset.opponentFaction);
  if(!Number.isInteger(index)||index<0||index>=16)return;
  opponentSlots[index]=FACTIONS[select.value]||select.value==='random'?select.value:'random';
  // Keep the user's exact selection; renderBotSettings only refreshes the per-slot controls.
  renderOpponentFactions(opponentSlots);
});
opponentBotSettings.addEventListener('change',readBotSettingsFromDOM);
opponentBotSettings.addEventListener('input',readBotSettingsFromDOM);
document.getElementById('random-opponents-check').addEventListener('change',()=>renderOpponentFactions(opponentSlots));
document.getElementById('observer-location-count')?.addEventListener('change',event=>{const value=Math.max(2,Math.min(16,Number(event.target.value)||6));opponentCount.value=String(value);renderOpponentFactions(opponentSlots);const size=document.getElementById('map-size-select');if(value>=10&&Number(size.value)<2048)size.value='2048';});
document.getElementById('player-color-input').addEventListener('input',()=>{playerColorTouched=true;});
renderOpponentFactions(['france']);updateFactionDescription();
document.getElementById('all-ai-difficulty')?.addEventListener('change',event=>{
  const value=event.target.value;
  if(value==='individual')return;
  opponentBotSettings.querySelectorAll('[data-bot-difficulty]').forEach(select=>{select.value=value;});
  readBotSettingsFromDOM();
});
function syncSlider(id,outputId,suffix='%'){
  const input=document.getElementById(id),output=document.getElementById(outputId);if(!input||!output)return;
  const update=()=>output.textContent=`${input.value}${suffix}`;input.addEventListener('input',update);update();
}
playerSelect.addEventListener('change',()=>{updateFactionDescription();renderOpponentFactions(opponentSlots);});
for(const [id,output,suffix] of [['elevation-slider','elevation-value','%'],['relief-slider','relief-value','%'],['lake-count-slider','lake-count-value',''],['lake-size-slider','lake-size-value','%'],['river-count-slider','river-count-value',''],['resources-slider','resources-value','%'],['forest-slider','forest-value','%'],['ui-scale','ui-scale-value','%'],['ui-volume','ui-volume-value','%']])syncSlider(id,output,suffix);

document.getElementById('open-party-settings').addEventListener('click',()=>{observerModePending=false;document.getElementById('observer-mode-note').classList.add('hidden');document.getElementById('player-faction-settings').classList.remove('hidden');document.getElementById('player-start-settings').classList.remove('hidden');document.getElementById('opponent-count-setting').classList.remove('hidden');document.getElementById('opponent-count-label').textContent='КОЛИЧЕСТВО ПРОТИВНИКОВ';document.getElementById('start-game-button').innerHTML='Начать игру <span>→</span>';mainPanel.classList.add('hidden');optionsPanel.classList.add('hidden');settingsPanel.classList.remove('hidden');renderOpponentFactions(opponentSlots);});
document.getElementById('back-to-factions').addEventListener('click',()=>{observerModePending=false;settingsPanel.classList.add('hidden');mainPanel.classList.remove('hidden');document.getElementById('observer-mode-note').classList.add('hidden');document.getElementById('player-faction-settings').classList.remove('hidden');document.getElementById('player-start-settings').classList.remove('hidden');document.getElementById('opponent-count-setting').classList.remove('hidden');document.getElementById('opponent-count-label').textContent='КОЛИЧЕСТВО ПРОТИВНИКОВ';document.getElementById('start-game-button').innerHTML='Начать игру <span>→</span>';});
document.getElementById('open-game-options').addEventListener('click',()=>{mainPanel.classList.add('hidden');settingsPanel.classList.add('hidden');optionsPanel.classList.remove('hidden');});
document.getElementById('back-from-options').addEventListener('click',()=>{optionsPanel.classList.add('hidden');mainPanel.classList.remove('hidden');});
document.getElementById('open-achievements-from-menu').addEventListener('click',()=>{const overlay=document.getElementById('achievement-overlay');overlay.classList.remove('hidden');overlay.setAttribute('aria-hidden','false');renderProfileAchievements();});
document.getElementById('close-achievements').addEventListener('click',()=>{const overlay=document.getElementById('achievement-overlay');overlay.classList.add('hidden');overlay.setAttribute('aria-hidden','true');});
document.getElementById('achievement-overlay').addEventListener('click',event=>{if(event.target.id==='achievement-overlay'){event.currentTarget.classList.add('hidden');event.currentTarget.setAttribute('aria-hidden','true');}});
document.getElementById('achievement-overlay').addEventListener('click',event=>{const filter=event.target.closest('[data-achievement-filter]');if(!filter)return;profileAchievementFilter=filter.dataset.achievementFilter;renderProfileAchievements();});
window.addEventListener('keydown',event=>{const overlay=document.getElementById('achievement-overlay');if(event.code==='Escape'&&overlay&&!overlay.classList.contains('hidden')){overlay.classList.add('hidden');overlay.setAttribute('aria-hidden','true');event.preventDefault();event.stopImmediatePropagation();}});

function readClientSettings(){
  return {graphicsQuality:document.getElementById('graphics-quality').value,shadows:document.getElementById('graphics-shadows').checked,fpsLimit:Number(document.getElementById('fps-limit').value)||0,uiScale:Number(document.getElementById('ui-scale').value),uiVolume:Number(document.getElementById('ui-volume').value),cameraLayout:document.getElementById('camera-layout').value};
}
function applyClientSettings(settings){
  document.documentElement.style.setProperty('--ui-scale',String((settings.uiScale||100)/100));
  const quality=settings.graphicsQuality||'medium';
  document.body.dataset.graphics=quality;
}
try{
  const saved=JSON.parse(localStorage.getItem('heroism1333-settings')||'null');
  if(saved){document.getElementById('graphics-quality').value=saved.graphicsQuality||'medium';document.getElementById('graphics-shadows').checked=saved.shadows!==false;document.getElementById('ui-scale').value=saved.uiScale||100;document.getElementById('ui-volume').value=saved.uiVolume??70;document.getElementById('fps-limit').value=String(saved.fpsLimit??0);document.getElementById('camera-layout').value=saved.cameraLayout||'wasd';applyClientSettings(saved);}
}catch{}
document.getElementById('save-game-options').addEventListener('click',()=>{
  const settings=readClientSettings();try{localStorage.setItem('heroism1333-settings',JSON.stringify(settings));}catch{}
  applyClientSettings(settings);optionsPanel.classList.add('hidden');mainPanel.classList.remove('hidden');
});

document.getElementById('random-seed-button').addEventListener('click',()=>{
  loadedMapData=null;document.getElementById('map-file-input').value='';
  document.getElementById('loaded-map-label').textContent='Создан новый случайный сид.';
  document.getElementById('random-seed-check').checked=true;
  document.getElementById('map-seed-input').value=String(makeRandomSeed());
  document.getElementById('map-seed-input').disabled=true;
});
document.getElementById('random-seed-check').addEventListener('change',e=>{
  const seedInput=document.getElementById('map-seed-input');
  if(e.target.checked) seedInput.value=String(makeRandomSeed());
  seedInput.disabled=e.target.checked;
});
document.getElementById('map-seed-input').disabled=document.getElementById('random-seed-check').checked;
if(document.getElementById('random-seed-check').checked)document.getElementById('map-seed-input').value=String(makeRandomSeed());
document.getElementById('advanced-map-settings').addEventListener('change',e=>document.getElementById('advanced-map-options').classList.toggle('hidden',!e.target.checked));

document.getElementById('map-file-input').addEventListener('change',async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{
    const parsed=JSON.parse(await file.text()),size=Number(parsed?.size);
    if(!Number.isFinite(size)||size<256||size>4096||!Array.isArray(parsed.water)||!Array.isArray(parsed.hills)||!Array.isArray(parsed.edits)||(parsed.rivers!==undefined&&!Array.isArray(parsed.rivers)))throw new Error('Неверный формат карты.');
    loadedMapData=parsed;
    const sizeSelect=document.getElementById('map-size-select'),sizeValue=String(size);
    if(![...sizeSelect.options].some(option=>option.value===sizeValue))sizeSelect.add(new Option(`Своя карта · ${size} × ${size}`,sizeValue));
    sizeSelect.value=sizeValue;document.getElementById('map-seed-input').value=String(parsed.seed||1333);document.getElementById('random-seed-check').checked=false;document.getElementById('map-seed-input').disabled=false;
    if(parsed.generator)document.getElementById('map-generator-select').value=parsed.generator;
    for(const [field,id] of [['elevation','elevation-slider'],['relief','relief-slider'],['lakeSize','lake-size-slider'],['lakeCount','lake-count-slider'],['riverCount','river-count-slider']])if(Number.isFinite(parsed[field]))document.getElementById(id).value=parsed[field];
    for(const [id,output,suffix] of [['elevation-slider','elevation-value','%'],['relief-slider','relief-value','%'],['lake-size-slider','lake-size-value','%'],['lake-count-slider','lake-count-value',''],['river-count-slider','river-count-value','']])document.getElementById(output).textContent=`${document.getElementById(id).value}${suffix}`;
    if(FACTIONS[parsed.factions?.player])playerSelect.value=parsed.factions.player;updateFactionDescription();
    const fromMap=(parsed.factions?.opponents||(FACTIONS[parsed.factions?.enemy]?[parsed.factions.enemy]:['france'])).filter(key=>FACTIONS[key]).slice(0,16);
    opponentCount.value=String(Math.max(1,Math.min(16,fromMap.length||1)));renderOpponentFactions(fromMap.length?fromMap:['france']);
    document.getElementById('loaded-map-label').textContent=`Загружена карта: ${file.name} · ${size} × ${size}`;
  }catch(error){loadedMapData=null;document.getElementById('loaded-map-label').textContent=`Ошибка: ${error.message}`;}
});

function currentPartyConfig(mapDataOverride=undefined){
  const randomPlayer=playerSelect.value==='random';
  const selectedPlayerFaction=randomPlayer?randomFrom(FACTION_KEYS):playerSelect.value;
  const observerMode=observerModePending;
  const observerCount = Number(document.getElementById('observer-location-count')?.value) || 6;
  const limit=observerMode?Math.max(2,Math.min(16,observerCount)):Math.max(1,Math.min(16,Number(opponentCount.value)||1));
  const randomOpponents=document.getElementById('random-opponents-check').checked;
  const selectedFromUI=checkedOpponentKeys();
  const chosenSlots=selectedFromUI.length?selectedFromUI:opponentSlots;
  const slots=Array.from({length:limit},(_,i)=>chosenSlots[i]||opponentSlots[i]||'france');
  const opponentFactions=slots.map(slot=>(randomOpponents||slot==='random')?randomFrom(FACTION_KEYS):slot);
  const seed=Math.max(1,Math.floor(Number(document.getElementById('map-seed-input').value)||makeRandomSeed()));
  document.getElementById('map-seed-input').value=String(seed);
  const clientSettings=(()=>{try{return JSON.parse(localStorage.getItem('heroism1333-settings')||'null')||readClientSettings();}catch{return readClientSettings();}})();
  const globalDifficulty=document.getElementById('all-ai-difficulty')?.value||'individual';
  const opponentSettings=opponentFactions.map((factionId,index)=>{
    const wasRandom=randomOpponents||slots[index]==='random';
    const profile=opponentProfiles.get(`slot-${index+1}`)||defaultBotProfile(wasRandom?null:factionId,index);
    const randomAI=profile.personality==='random';
    const personality=randomAI?randomFrom(['balanced','aggressor','economist','defender','opportunist']):(profile.personality||'balanced');
    return {factionId,randomFaction:wasRandom,randomAI,difficulty:globalDifficulty==='individual'?profile.difficulty:globalDifficulty,personality,color:profile.color||botPalette[index%botPalette.length]};
  });
  const size=Math.max(Number(document.getElementById('map-size-select').value),limit>=10?2048:512);
  document.getElementById('map-size-select').value=String(size);
  return {
    observerMode,noFog:observerMode,playerFaction:observerMode?null:selectedPlayerFaction,playerColor:document.getElementById('player-color-input').value,
    enemyFaction:opponentFactions[0]||'france',opponentFactions,opponentSettings,
    mapSize:mapDataOverride?.size||size,generator:document.getElementById('map-generator-select').value,seed,
    elevation:Number(document.getElementById('elevation-slider').value),relief:Number(document.getElementById('relief-slider').value),
    lakeCount:Number(document.getElementById('lake-count-slider').value),lakeSize:Number(document.getElementById('lake-size-slider').value),
    riverCount:Number(document.getElementById('river-count-slider').value),resourceDensity:Number(document.getElementById('resources-slider').value),forestDensity:Number(document.getElementById('forest-slider').value),
    startHour:document.getElementById('start-time-select').value==='random'?Math.floor(Math.random()*24):Number(document.getElementById('start-time-select').value),
    startWeather:document.getElementById('start-weather-select').value,
    startArmy:!observerMode&&(document.getElementById('start-army-check').checked || document.getElementById('start-army-size-select').value!=='none'),
    startArmyLevel:observerMode?'none':(document.getElementById('start-army-size-select').value==='none'&&document.getElementById('start-army-check').checked?'small':document.getElementById('start-army-size-select').value),
    startWorkers:observerMode?2:(Number(document.getElementById('start-workers-select').value)||2),startBuildingPreset:observerMode?'minimal':document.getElementById('start-building-preset').value,startResources:observerMode?'normal':document.getElementById('start-resources-select').value,
    enemyStartWorkers:Number(document.getElementById('enemy-start-workers-select').value)||2,enemyStartBuildingPreset:document.getElementById('enemy-start-building-preset').value,enemyStartResources:document.getElementById('enemy-start-resources-select').value,enemyStartArmyLevel:document.getElementById('enemy-start-army-size-select').value,
    mapData:mapDataOverride===undefined?loadedMapData:mapDataOverride,clientSettings,opponentCount:limit
  };
}
let loadingTimer=null;
function showLoading(status='Подготовка мира…',stage='Создание локации',progress=8){
  const overlay=document.getElementById('loading-overlay');
  overlay.classList.remove('hidden');overlay.setAttribute('aria-busy','true');
  document.getElementById('loading-status').textContent=status;
  document.getElementById('loading-stage').textContent=stage;
  document.getElementById('loading-percent').textContent=`${progress}%`;
  document.getElementById('loading-progress').style.width=`${progress}%`;
  let value=progress;
  clearInterval(loadingTimer);
  loadingTimer=setInterval(()=>{value=Math.min(92,value+Math.max(.4,(92-value)*.07));document.getElementById('loading-progress').style.width=`${value}%`;document.getElementById('loading-percent').textContent=`${Math.round(value)}%`;},180);
}
function hideLoading(){clearInterval(loadingTimer);loadingTimer=null;const overlay=document.getElementById('loading-overlay');if(!overlay)return;document.getElementById('loading-progress').style.width='100%';document.getElementById('loading-percent').textContent='100%';overlay.setAttribute('aria-busy','false');window.setTimeout(()=>overlay.classList.add('hidden'),220);}
async function startGame(mapDataOverride=undefined, configOverride=null){
  if(activeGame){activeGame.dispose?.();activeGame=null;document.getElementById('continue-game-button').disabled=true;}
  const config=configOverride || currentPartyConfig(mapDataOverride);
  if(!config.opponentFactions?.length){document.getElementById('start-error').textContent='Выберите хотя бы одну фракцию.';return;}
  if(config.observerMode&&config.opponentFactions.length<2){document.getElementById('start-error').textContent='Для наблюдения нужны минимум две локации / фракции.';return;}
  document.getElementById('start-error').textContent='';
  const button=document.getElementById('start-game-button');button.disabled=true;button.textContent='Загрузка…';
  showLoading(config.observerMode?'Создаём локации и размещаем цивилизации…':'Подготавливаем поселение…','Загрузка мира',12);
  try{
    document.getElementById('loading-status').textContent='Подключение графического движка…';
    document.getElementById('loading-stage').textContent='Подготовка сцены';
    const {Game}=await import('./core/game.js');
    document.getElementById('loading-status').textContent='Генерация рельефа, водоёмов и ресурсов…';
    document.getElementById('loading-stage').textContent='Создание карты';
    document.getElementById('loading-progress').style.width='36%';document.getElementById('loading-percent').textContent='36%';
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    document.getElementById('loading-status').textContent='Размещение столиц, рабочих и инфраструктуры…';
    document.getElementById('loading-stage').textContent='Создание цивилизаций';
    document.getElementById('loading-progress').style.width='68%';document.getElementById('loading-percent').textContent='68%';
    menu.classList.add('start-screen-hidden');gameShell.classList.remove('game-shell-start-hidden');
    activeGame=new Game(viewport,config);
    document.getElementById('loading-status').textContent='Настройка интерфейса и тумана войны…';
    document.getElementById('loading-stage').textContent='Финальная подготовка';
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    document.getElementById('loading-status').textContent='Мир готов. Добро пожаловать!';
    document.getElementById('loading-stage').textContent='Запуск интерфейса';
    hideLoading();document.getElementById('continue-game-button').disabled=false;
  }catch(error){
    console.error('Heroizm 1333 failed to start:',error);activeGame?.dispose?.();activeGame=null;
    menu.classList.remove('start-screen-hidden');gameShell.classList.add('game-shell-start-hidden');
    const reason=String(error?.message||error||'неизвестная ошибка');
    document.getElementById('start-error').textContent=`Не удалось создать мир: ${reason}. Проверьте интернет-соединение (графический модуль загружается отдельно) и повторите запуск.`;
    hideLoading();button.disabled=false;button.innerHTML=config.observerMode?'Запустить наблюдение':'Начать игру <span>→</span>';
  }
}
document.getElementById('start-game-button').addEventListener('click',()=>startGame());

document.getElementById('start-observer-button').addEventListener('click',()=>{
  observerModePending=true;
  const countSelect=document.getElementById('observer-location-count');
  const initialCount=Math.max(2,Number(countSelect?.value)||6);
  opponentCount.value=String(initialCount);
  if(opponentSlots.length<initialCount) opponentSlots=[...opponentSlots,'france','hre','venice','horde','byzantium','yuan','england','novgorod','scotland','mamluks','serbia','georgia','norway','poland','genoa','kamakura'].slice(0,initialCount);
  // Keep the global random switch off: each location can be selected manually,
  // and individual slots still offer their own Random option.
  document.getElementById('random-opponents-check').checked=false;
  countSelect.value=String(initialCount);
  document.getElementById('observer-mode-note').classList.remove('hidden');
  document.getElementById('observer-mode-note').setAttribute('aria-live','polite');
  document.getElementById('player-faction-settings').classList.add('hidden');
  document.getElementById('player-start-settings').classList.add('hidden');
  document.getElementById('opponent-count-setting').classList.add('hidden');
  document.getElementById('opponent-count-label').textContent='КОЛИЧЕСТВО ЛОКАЦИЙ';
  document.getElementById('start-army-check').checked=false;
  document.getElementById('start-army-size-select').value='none';
  mainPanel.classList.add('hidden');settingsPanel.classList.remove('hidden');optionsPanel.classList.add('hidden');
  renderOpponentFactions(opponentSlots);
  document.getElementById('start-game-button').textContent='Запустить наблюдение';
});
document.getElementById('continue-game-button').addEventListener('click',()=>{
  if(!activeGame)return;
  menu.classList.add('start-screen-hidden');gameShell.classList.remove('game-shell-start-hidden');activeGame.paused=false;
});
document.getElementById('exit-game-button').addEventListener('click',()=>{
  if(!window.confirm('Выйти из Heroizm 1333?'))return;
  activeGame?.dispose?.();activeGame=null;window.close();
  document.getElementById('start-error').textContent='Браузер запретил закрытие вкладки. Её можно закрыть вручную.';
});

document.getElementById('training-mode-button').addEventListener('click',()=>{
  const base=currentPartyConfig();
  const training={...base,trainingMode:true,observerMode:false,noFog:true,opponentFactions:['france'],opponentSettings:[{factionId:'france',difficulty:'easy',personality:'balanced',color:'#9b5548'}],opponentCount:1,startArmy:true,startArmyLevel:'small',mapSize:1024};
  startGame(undefined,training);
});

async function openEditor(){
  if(activeEditor)return;
  try{
    const {MapEditor}=await import('./core/map-editor.js');
    const defaults={size:Number(document.getElementById('map-size-select').value),seed:Number(document.getElementById('map-seed-input').value)||makeRandomSeed(),generator:document.getElementById('map-generator-select').value,elevation:Number(document.getElementById('elevation-slider').value),relief:Number(document.getElementById('relief-slider').value),lakeCount:Number(document.getElementById('lake-count-slider').value),lakeSize:Number(document.getElementById('lake-size-slider').value),riverCount:Number(document.getElementById('river-count-slider').value),mapData:loadedMapData};
    menu.classList.add('start-screen-hidden');mapEditorScreen.classList.remove('hidden');
    activeEditor=new MapEditor(mapEditorScreen,defaults,{
      onBack:()=>{activeEditor?.dispose();activeEditor=null;mapEditorScreen.classList.add('hidden');menu.classList.remove('start-screen-hidden');},
      onUseMap:data=>{loadedMapData=data;document.getElementById('loaded-map-label').textContent=`Карта готова: ${data.size} × ${data.size} · сид ${data.seed}`;document.getElementById('map-size-select').value=String(data.size);document.getElementById('map-seed-input').value=String(data.seed);document.getElementById('random-seed-check').checked=false;document.getElementById('map-seed-input').disabled=false;activeEditor?.dispose();activeEditor=null;mapEditorScreen.classList.add('hidden');menu.classList.remove('start-screen-hidden');settingsPanel.classList.remove('hidden');mainPanel.classList.add('hidden');startGame(data);}
    });
  }catch(error){menu.classList.remove('start-screen-hidden');mapEditorScreen.classList.add('hidden');document.getElementById('start-error').textContent=`Не удалось открыть редактор: ${error.message}`;}
}
document.getElementById('open-map-editor').addEventListener('click',openEditor);

// A loaded/custom map can also be saved in the menu and selected in a later party.
