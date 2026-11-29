import { FACTIONS, FACTION_KEYS } from './data/catalog.js';

const menu = document.getElementById('start-screen');
const gameShell = document.getElementById('game-shell');
const playerSelect = document.getElementById('faction-select');
const opponentList = document.getElementById('opponent-factions-list');
const opponentCount = document.getElementById('opponent-count');
const mainPanel = document.getElementById('party-main-panel');
const settingsPanel = document.getElementById('party-settings-panel');
const viewport = document.getElementById('viewport');
let activeGame = null;
let loadedMapData = null;

function fillFactionSelect(select, selected) {
  select.innerHTML = `<option value="random">Случайная фракция</option>` + FACTION_KEYS.map(key => `<option value="${key}">${FACTIONS[key].name}</option>`).join('');
  select.value = selected;
}

function randomFrom(items) { return items[Math.floor(Math.random() * items.length)]; }
function shuffled(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
fillFactionSelect(playerSelect, 'england');

document.getElementById('enemy-faction-select')?.remove();

function checkedOpponentKeys() {
  return [...opponentList.querySelectorAll('input[data-faction]:checked')].map(input => input.dataset.faction);
}

function renderOpponentFactions(preferred = null) {
  const current = preferred || checkedOpponentKeys();
  const options = FACTION_KEYS.filter(key => playerSelect.value === 'random' || key !== playerSelect.value);
  const max = Number(opponentCount.value) || 1;
  const chosen = current.filter(key => options.includes(key)).slice(0, max);
  for (const key of options) {
    if (chosen.length >= max) break;
    if (!chosen.includes(key)) chosen.push(key);
  }
  const randomMode = document.getElementById('random-opponents-check').checked;
  opponentList.innerHTML = options.map(key => {
    const faction = FACTIONS[key];
    return `<label class="opponent-faction"><input type="checkbox" data-faction="${key}" ${chosen.includes(key) ? 'checked' : ''} ${randomMode ? 'disabled' : ''}><span class="opponent-dot" style="--faction-color:#${Number(faction.color).toString(16).padStart(6,'0')}"></span><span>${faction.name}</span></label>`;
  }).join('');
}

function updateFactionDescription() {
  const faction = FACTIONS[playerSelect.value];
  document.getElementById('faction-description').textContent = playerSelect.value === 'random'
    ? 'Случайная фракция будет выбрана перед началом партии.'
    : `${faction.bonus} · ${faction.description}`;
}

function updateOpponentCountFromChecks() {
  if (document.getElementById('random-opponents-check').checked) return;
  const count = checkedOpponentKeys().length;
  opponentCount.value = String(Math.max(1, Math.min(8, count)));
  if (!count) renderOpponentFactions([]);
}

function syncSlider(id, outputId, suffix = '%') {
  const input = document.getElementById(id), output = document.getElementById(outputId);
  const update = () => { output.textContent = `${input.value}${suffix}`; };
  input.addEventListener('input', update);
  update();
}

playerSelect.addEventListener('change', () => {
  updateFactionDescription();
  renderOpponentFactions();
});
opponentCount.addEventListener('change', () => renderOpponentFactions());
opponentList.addEventListener('change', updateOpponentCountFromChecks);
document.getElementById('random-opponents-check').addEventListener('change', event => {
  const randomMode = event.target.checked;
  opponentList.querySelectorAll('input[data-faction]').forEach(input => { input.disabled = randomMode; });
  opponentList.classList.toggle('opponents-random-mode', randomMode);
});
renderOpponentFactions(['france']);
updateFactionDescription();

syncSlider('elevation-slider', 'elevation-value');
syncSlider('relief-slider', 'relief-value');
syncSlider('lake-count-slider', 'lake-count-value', '');
syncSlider('lake-size-slider', 'lake-size-value');
syncSlider('resources-slider', 'resources-value');
syncSlider('forest-slider', 'forest-value');

document.getElementById('open-party-settings').addEventListener('click', () => {
  mainPanel.classList.add('hidden');
  settingsPanel.classList.remove('hidden');
  renderOpponentFactions();
});
document.getElementById('back-to-factions').addEventListener('click', () => {
  settingsPanel.classList.add('hidden');
  mainPanel.classList.remove('hidden');
});

document.getElementById('random-seed-button').addEventListener('click', () => {
  loadedMapData = null;
  document.getElementById('map-file-input').value = '';
  document.getElementById('loaded-map-label').textContent = 'Будет создана новая карта с заданными параметрами.';
  document.getElementById('map-seed-input').value = String(Math.floor(10000 + Math.random() * 89990000));
});

document.getElementById('map-file-input').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const size = Number(parsed?.size);
    if (!Number.isFinite(size) || size < 256 || size > 4096 || !Array.isArray(parsed.water) || !Array.isArray(parsed.hills) || !Array.isArray(parsed.edits) || parsed.water.length > 100 || parsed.hills.length > 1000 || parsed.edits.length > 5000) {
      throw new Error('Неверный формат карты или превышен допустимый размер.');
    }
    loadedMapData = parsed;
    const sizeSelect = document.getElementById('map-size-select');
    const sizeValue = String(size);
    if (![...sizeSelect.options].some(option => option.value === sizeValue)) sizeSelect.add(new Option(`Своя карта · ${size} × ${size}`, sizeValue));
    sizeSelect.value = sizeValue;
    document.getElementById('map-seed-input').value = String(parsed.seed || 1333);
    if (parsed.generator) document.getElementById('map-generator-select').value = parsed.generator;
    if (Number.isFinite(parsed.elevation)) document.getElementById('elevation-slider').value = parsed.elevation;
    if (Number.isFinite(parsed.relief)) document.getElementById('relief-slider').value = parsed.relief;
    if (Number.isFinite(parsed.lakeSize)) document.getElementById('lake-size-slider').value = parsed.lakeSize;
    if (Number.isFinite(parsed.lakeCount)) document.getElementById('lake-count-slider').value = parsed.lakeCount;
    for (const [id, output, suffix] of [['elevation-slider','elevation-value','%'],['relief-slider','relief-value','%'],['lake-size-slider','lake-size-value','%'],['lake-count-slider','lake-count-value','']]) {
      document.getElementById(output).textContent = `${document.getElementById(id).value}${suffix}`;
    }
    if (FACTIONS[parsed.factions?.player]) playerSelect.value = parsed.factions.player;
    updateFactionDescription();
    const fromMap = (parsed.factions?.opponents || (FACTIONS[parsed.factions?.enemy] ? [parsed.factions.enemy] : ['france'])).filter(key => FACTIONS[key] && key !== playerSelect.value);
    opponentCount.value = String(Math.max(1, Math.min(8, fromMap.length || 1)));
    renderOpponentFactions(fromMap);
    document.getElementById('loaded-map-label').textContent = `Загружена карта: ${file.name} · ${size} × ${size}`;
  } catch (error) {
    loadedMapData = null;
    document.getElementById('loaded-map-label').textContent = `Ошибка: ${error.message}`;
  }
});

document.getElementById('start-game-button').addEventListener('click', async () => {
  if (activeGame) return;
  const playerFaction = playerSelect.value === 'random' ? randomFrom(FACTION_KEYS) : playerSelect.value;
  const opponentLimit = Number(opponentCount.value) || 1;
  const randomOpponents = document.getElementById('random-opponents-check').checked;
  let opponentFactions = randomOpponents
    ? shuffled(FACTION_KEYS.filter(key => key !== playerFaction)).slice(0, opponentLimit)
    : checkedOpponentKeys().filter(key => key !== playerFaction).slice(0, opponentLimit);
  if (!randomOpponents && opponentFactions.length < opponentLimit) {
    const remaining = shuffled(FACTION_KEYS.filter(key => key !== playerFaction && !opponentFactions.includes(key)));
    opponentFactions = [...opponentFactions, ...remaining.slice(0, opponentLimit - opponentFactions.length)];
  }
  if (!opponentFactions.length) {
    document.getElementById('start-error').textContent = 'Выберите хотя бы одного противника.';
    return;
  }
  const config = {
    playerFaction,
    enemyFaction: opponentFactions[0],
    opponentFactions,
    mapSize: Number(document.getElementById('map-size-select').value),
    generator: document.getElementById('map-generator-select').value,
    seed: Number(document.getElementById('map-seed-input').value) || 1333,
    elevation: Number(document.getElementById('elevation-slider').value),
    relief: Number(document.getElementById('relief-slider').value),
    lakeCount: Number(document.getElementById('lake-count-slider').value),
    lakeSize: Number(document.getElementById('lake-size-slider').value),
    resourceDensity: Number(document.getElementById('resources-slider').value),
    forestDensity: Number(document.getElementById('forest-slider').value),
    startHour: document.getElementById('start-time-select').value === 'random' ? Math.floor(Math.random() * 24) : Number(document.getElementById('start-time-select').value),
    startWeather: document.getElementById('start-weather-select').value,
    mapData: loadedMapData
  };
  document.getElementById('start-error').textContent = '';
  const startButton = document.getElementById('start-game-button');
  startButton.disabled = true;
  startButton.textContent = 'Загрузка…';
  try {
    const { Game } = await import('./core/game.js');
    menu.classList.add('start-screen-hidden');
    gameShell.classList.remove('game-shell-start-hidden');
    activeGame = new Game(viewport, config);
  } catch (error) {
    console.error('Heroism 1333 failed to start:', error);
    menu.classList.remove('start-screen-hidden');
    gameShell.classList.add('game-shell-start-hidden');
    document.getElementById('start-error').textContent = `Не удалось запустить игру: ${String(error?.message || error)}`;
    startButton.disabled = false;
    startButton.innerHTML = 'Начать игру <span>→</span>';
  }
});
