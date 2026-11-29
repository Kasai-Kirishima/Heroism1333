import { FACTIONS, FACTION_KEYS } from './data/catalog.js';
import { FLAG_ASSETS } from './data/assets.js';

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

function fillFactionSelect(select,selected){
  select.innerHTML='<option value="random">Случайная фракция</option>'+FACTION_KEYS.map(key=>`<option value="${key}">${FACTIONS[key].name}</option>`).join('');
  select.value=selected;
}
function randomFrom(items){return items[Math.floor(Math.random()*items.length)];}
function shuffled(items){const result=[...items];for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;}
fillFactionSelect(playerSelect,'england');
function checkedOpponentKeys(){return [...opponentList.querySelectorAll('input[data-faction]:checked')].map(input=>input.dataset.faction);}
function renderOpponentFactions(preferred=null){
  const current=preferred||checkedOpponentKeys();
  const options=FACTION_KEYS.filter(key=>playerSelect.value==='random'||key!==playerSelect.value);
  const max=Number(opponentCount.value)||1;
  const chosen=current.filter(key=>options.includes(key)).slice(0,max);
  for(const key of options){if(chosen.length>=max)break;if(!chosen.includes(key))chosen.push(key);}
  const randomMode=document.getElementById('random-opponents-check').checked;
  opponentList.innerHTML=options.map(key=>{const f=FACTIONS[key];return `<label class="opponent-faction"><input type="checkbox" data-faction="${key}" ${chosen.includes(key)?'checked':''} ${randomMode?'disabled':''}><img class="opponent-flag" src="${FLAG_ASSETS[key]}" alt="" loading="lazy"><span>${f.name}</span></label>`;}).join('');
}
function updateFactionDescription(){
  const key=playerSelect.value;
  const f=FACTIONS[key];
  const preview=document.getElementById('faction-flag-preview');
  const name=document.getElementById('faction-name-preview');
  if(preview){preview.src=FLAG_ASSETS[key]||FLAG_ASSETS.england;preview.alt=key==='random'?'Случайное знамя':'Знамя '+(f?.name||'фракции');}
  if(name)name.textContent=key==='random'?'Случайная фракция':(f?.name||'Фракция');
  document.getElementById('faction-description').textContent=key==='random'?'Случайная фракция будет выбрана перед началом партии.':`${f.bonus} · ${f.description}`;
}
function updateOpponentCountFromChecks(){
  if(document.getElementById('random-opponents-check').checked)return;
  const count=checkedOpponentKeys().length;opponentCount.value=String(Math.max(1,Math.min(8,count)));if(!count)renderOpponentFactions([]);
}
function syncSlider(id,outputId,suffix='%'){
  const input=document.getElementById(id),output=document.getElementById(outputId);if(!input||!output)return;
  const update=()=>output.textContent=`${input.value}${suffix}`;input.addEventListener('input',update);update();
}
playerSelect.addEventListener('change',()=>{updateFactionDescription();renderOpponentFactions();});
opponentCount.addEventListener('change',()=>renderOpponentFactions());
opponentList.addEventListener('change',updateOpponentCountFromChecks);
document.getElementById('random-opponents-check').addEventListener('change',e=>{
  const mode=e.target.checked;opponentList.querySelectorAll('input[data-faction]').forEach(input=>input.disabled=mode);opponentList.classList.toggle('opponents-random-mode',mode);
});
renderOpponentFactions(['france']);updateFactionDescription();
for(const [id,output,suffix] of [['elevation-slider','elevation-value','%'],['relief-slider','relief-value','%'],['lake-count-slider','lake-count-value',''],['lake-size-slider','lake-size-value','%'],['river-count-slider','river-count-value',''],['resources-slider','resources-value','%'],['forest-slider','forest-value','%'],['ui-scale','ui-scale-value','%'],['ui-volume','ui-volume-value','%']])syncSlider(id,output,suffix);

document.getElementById('open-party-settings').addEventListener('click',()=>{mainPanel.classList.add('hidden');optionsPanel.classList.add('hidden');settingsPanel.classList.remove('hidden');renderOpponentFactions();});
document.getElementById('back-to-factions').addEventListener('click',()=>{settingsPanel.classList.add('hidden');mainPanel.classList.remove('hidden');});
document.getElementById('open-game-options').addEventListener('click',()=>{mainPanel.classList.add('hidden');settingsPanel.classList.add('hidden');optionsPanel.classList.remove('hidden');});
document.getElementById('back-from-options').addEventListener('click',()=>{optionsPanel.classList.add('hidden');mainPanel.classList.remove('hidden');});

function readClientSettings(){
  return {graphicsQuality:document.getElementById('graphics-quality').value,shadows:document.getElementById('graphics-shadows').checked,uiScale:Number(document.getElementById('ui-scale').value),uiVolume:Number(document.getElementById('ui-volume').value)};
}
function applyClientSettings(settings){
  document.documentElement.style.setProperty('--ui-scale',String((settings.uiScale||100)/100));
  const quality=settings.graphicsQuality||'medium';
  document.body.dataset.graphics=quality;
}
try{
  const saved=JSON.parse(localStorage.getItem('heroism1333-settings')||'null');
  if(saved){document.getElementById('graphics-quality').value=saved.graphicsQuality||'medium';document.getElementById('graphics-shadows').checked=saved.shadows!==false;document.getElementById('ui-scale').value=saved.uiScale||100;document.getElementById('ui-volume').value=saved.uiVolume??70;applyClientSettings(saved);}
}catch{}
document.getElementById('save-game-options').addEventListener('click',()=>{
  const settings=readClientSettings();try{localStorage.setItem('heroism1333-settings',JSON.stringify(settings));}catch{}
  applyClientSettings(settings);optionsPanel.classList.add('hidden');mainPanel.classList.remove('hidden');
});

document.getElementById('random-seed-button').addEventListener('click',()=>{
  loadedMapData=null;document.getElementById('map-file-input').value='';
  document.getElementById('loaded-map-label').textContent='Будет создана новая карта с новым сидом.';
  document.getElementById('random-seed-check').checked=true;
  document.getElementById('map-seed-input').value=String(Math.floor(10000+Math.random()*89990000));
});
document.getElementById('random-seed-check').addEventListener('change',e=>{document.getElementById('map-seed-input').disabled=e.target.checked;});
document.getElementById('map-seed-input').disabled=document.getElementById('random-seed-check').checked;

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
    const fromMap=(parsed.factions?.opponents||(FACTIONS[parsed.factions?.enemy]?[parsed.factions.enemy]:['france'])).filter(key=>FACTIONS[key]&&key!==playerSelect.value);
    opponentCount.value=String(Math.max(1,Math.min(8,fromMap.length||1)));renderOpponentFactions(fromMap);
    document.getElementById('loaded-map-label').textContent=`Загружена карта: ${file.name} · ${size} × ${size}`;
  }catch(error){loadedMapData=null;document.getElementById('loaded-map-label').textContent=`Ошибка: ${error.message}`;}
});

function currentPartyConfig(mapDataOverride=undefined){
  const playerFaction=playerSelect.value==='random'?randomFrom(FACTION_KEYS):playerSelect.value;
  const limit=Number(opponentCount.value)||1,randomOpponents=document.getElementById('random-opponents-check').checked;
  let opponentFactions=randomOpponents?shuffled(FACTION_KEYS.filter(k=>k!==playerFaction)).slice(0,limit):checkedOpponentKeys().filter(k=>k!==playerFaction).slice(0,limit);
  if(!randomOpponents&&opponentFactions.length<limit){const rest=shuffled(FACTION_KEYS.filter(k=>k!==playerFaction&&!opponentFactions.includes(k)));opponentFactions=[...opponentFactions,...rest.slice(0,limit-opponentFactions.length)];}
  const useRandomSeed=document.getElementById('random-seed-check').checked;
  const seed=useRandomSeed?Math.floor(10000+Math.random()*89990000):(Number(document.getElementById('map-seed-input').value)||1333);
  const clientSettings=(()=>{try{return JSON.parse(localStorage.getItem('heroism1333-settings')||'null')||readClientSettings();}catch{return readClientSettings();}})();
  return {
    playerFaction,enemyFaction:opponentFactions[0]||'france',opponentFactions,
    mapSize:Number(document.getElementById('map-size-select').value),generator:document.getElementById('map-generator-select').value,seed,
    elevation:Number(document.getElementById('elevation-slider').value),relief:Number(document.getElementById('relief-slider').value),
    lakeCount:Number(document.getElementById('lake-count-slider').value),lakeSize:Number(document.getElementById('lake-size-slider').value),
    riverCount:Number(document.getElementById('river-count-slider').value),resourceDensity:Number(document.getElementById('resources-slider').value),forestDensity:Number(document.getElementById('forest-slider').value),
    startHour:document.getElementById('start-time-select').value==='random'?Math.floor(Math.random()*24):Number(document.getElementById('start-time-select').value),
    startWeather:document.getElementById('start-weather-select').value,mapData:mapDataOverride===undefined?loadedMapData:mapDataOverride,clientSettings
  };
}
async function startGame(mapDataOverride=undefined){
  if(activeGame)return;
  const config=currentPartyConfig(mapDataOverride);
  if(!config.opponentFactions.length){document.getElementById('start-error').textContent='Выберите хотя бы одного противника.';return;}
  document.getElementById('start-error').textContent='';
  const button=document.getElementById('start-game-button');button.disabled=true;button.textContent='Загрузка…';
  try{
    const {Game}=await import('./core/game.js');menu.classList.add('start-screen-hidden');gameShell.classList.remove('game-shell-start-hidden');
    activeGame=new Game(viewport,config);
  }catch(error){console.error('Heroism 1333 failed to start:',error);menu.classList.remove('start-screen-hidden');gameShell.classList.add('game-shell-start-hidden');document.getElementById('start-error').textContent=`Не удалось запустить игру: ${String(error?.message||error)}`;button.disabled=false;button.innerHTML='Начать игру <span>→</span>';}
}
document.getElementById('start-game-button').addEventListener('click',()=>startGame());

async function openEditor(){
  if(activeEditor)return;
  try{
    const {MapEditor}=await import('./core/map-editor.js');
    const defaults={size:Number(document.getElementById('map-size-select').value),seed:Number(document.getElementById('map-seed-input').value)||1333,generator:document.getElementById('map-generator-select').value,elevation:Number(document.getElementById('elevation-slider').value),relief:Number(document.getElementById('relief-slider').value),lakeCount:Number(document.getElementById('lake-count-slider').value),lakeSize:Number(document.getElementById('lake-size-slider').value),riverCount:Number(document.getElementById('river-count-slider').value),mapData:loadedMapData};
    menu.classList.add('start-screen-hidden');mapEditorScreen.classList.remove('hidden');
    activeEditor=new MapEditor(mapEditorScreen,defaults,{
      onBack:()=>{activeEditor?.dispose();activeEditor=null;mapEditorScreen.classList.add('hidden');menu.classList.remove('start-screen-hidden');},
      onUseMap:data=>{loadedMapData=data;document.getElementById('loaded-map-label').textContent=`Карта готова: ${data.size} × ${data.size} · сид ${data.seed}`;document.getElementById('map-size-select').value=String(data.size);document.getElementById('map-seed-input').value=String(data.seed);document.getElementById('random-seed-check').checked=false;document.getElementById('map-seed-input').disabled=false;activeEditor?.dispose();activeEditor=null;mapEditorScreen.classList.add('hidden');menu.classList.remove('start-screen-hidden');settingsPanel.classList.remove('hidden');mainPanel.classList.add('hidden');startGame(data);}
    });
  }catch(error){menu.classList.remove('start-screen-hidden');mapEditorScreen.classList.add('hidden');document.getElementById('start-error').textContent=`Не удалось открыть редактор: ${error.message}`;}
}
document.getElementById('open-map-editor').addEventListener('click',openEditor);

// A loaded/custom map can also be saved in the menu and selected in a later party.
