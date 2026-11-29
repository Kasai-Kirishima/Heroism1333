import { FACTIONS, FACTION_KEYS } from './data/catalog.js';

const menu = document.getElementById('start-screen');
const gameShell = document.getElementById('game-shell');
const playerSelect = document.getElementById('faction-select');
const enemySelect = document.getElementById('enemy-faction-select');
const viewport = document.getElementById('viewport');

function fillFactionSelect(select, selected) {
  select.innerHTML = FACTION_KEYS.map(key => `<option value="${key}">${FACTIONS[key].name} — ${FACTIONS[key].bonus}</option>`).join('');
  select.value = selected;
}
fillFactionSelect(playerSelect, 'england');
fillFactionSelect(enemySelect, 'france');

function updateEnemyOptions() {
  const current = enemySelect.value;
  const options = FACTION_KEYS.filter(key => key !== playerSelect.value);
  enemySelect.innerHTML = options.map(key => `<option value="${key}">${FACTIONS[key].name}</option>`).join('');
  enemySelect.value = options.includes(current) ? current : options[0];
}
playerSelect.addEventListener('change', () => { updateEnemyOptions(); updateFactionDescription(); });
updateEnemyOptions();
function updateFactionDescription() { const f = FACTIONS[playerSelect.value]; document.getElementById('faction-description').textContent = `${f.bonus} · ${f.description}`; }
updateFactionDescription();

for (const [id, labelId] of [['relief-slider', 'relief-value'], ['water-slider', 'water-value']]) {
  document.getElementById(id).addEventListener('input', e => { document.getElementById(labelId).textContent = `${e.target.value}%`; });
}
document.getElementById('random-seed-button').addEventListener('click', () => {
  loadedMapData = null;
  document.getElementById('map-file-input').value = '';
  document.getElementById('loaded-map-label').textContent = 'Новая процедурная карта будет создана по выбранным настройкам.';
  document.getElementById('map-seed-input').value = String(Math.floor(10000 + Math.random() * 89990000));
  document.getElementById('start-game-button').textContent = 'Создать новую карту →';
});

let activeGame = null;
let loadedMapData = null;
document.getElementById('map-file-input').addEventListener('change', async e => {
  const file = e.target.files?.[0]; if (!file) return;
  try { loadedMapData = JSON.parse(await file.text());
    if (!loadedMapData || !Number.isFinite(Number(loadedMapData.size)) || Number(loadedMapData.size) < 180 || Number(loadedMapData.size) > 600 || !Array.isArray(loadedMapData.water) || !Array.isArray(loadedMapData.hills) || !Array.isArray(loadedMapData.edits) || loadedMapData.water.length > 14 || loadedMapData.hills.length > 100 || loadedMapData.edits.length > 250) throw new Error('Файл не похож на карту Heroism 1333 или превышает допустимые размеры.');
    const sizeSelect = document.getElementById('map-size-select');
    const sizeValue = String(loadedMapData.size);
    if (![...sizeSelect.options].some(option => option.value === sizeValue)) sizeSelect.add(new Option(`Пользовательская · ${sizeValue}×${sizeValue}`, sizeValue));
    sizeSelect.value = sizeValue;
    document.getElementById('map-seed-input').value = String(loadedMapData.seed || 1333);
    if (FACTIONS[loadedMapData.factions?.player]) playerSelect.value = loadedMapData.factions.player;
    updateEnemyOptions();
    if (FACTIONS[loadedMapData.factions?.enemy] && loadedMapData.factions.enemy !== playerSelect.value) enemySelect.value = loadedMapData.factions.enemy;
    updateFactionDescription();
    document.getElementById('loaded-map-label').textContent = `Загружена карта: ${file.name} · ${loadedMapData.size}×${loadedMapData.size}`;
  } catch (error) { loadedMapData = null; document.getElementById('loaded-map-label').textContent = `Ошибка файла: ${error.message}`; }
});
document.getElementById('start-game-button').addEventListener('click', async () => {
  if (activeGame) return;
  const config = {
    playerFaction: playerSelect.value,
    enemyFaction: enemySelect.value,
    mapSize: Number(document.getElementById('map-size-select').value),
    seed: Number(document.getElementById('map-seed-input').value) || 1333,
    relief: Number(document.getElementById('relief-slider').value),
    water: Number(document.getElementById('water-slider').value),
    mapData: loadedMapData
  };
  document.getElementById('start-error').textContent = '';
  menu.classList.add('start-screen-hidden');
  gameShell.classList.remove('game-shell-start-hidden');
  try {
    const { Game } = await import('./core/game.js');
    activeGame = new Game(viewport, config);
  } catch (error) {
    console.error('Heroism 1333 failed to start:', error);
    menu.classList.remove('start-screen-hidden');
    gameShell.classList.add('game-shell-start-hidden');
    const message = document.getElementById('start-error');
    if (message) message.textContent = `Не удалось запустить 3D-движок. Проверь интернет и загрузку Three.js. ${String(error?.message || error)}`;
  }
});
