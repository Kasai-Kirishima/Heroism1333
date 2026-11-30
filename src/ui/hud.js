import { RESOURCES, BUILDINGS, BUILDING_CATEGORIES, UNITS, FACTIONS } from '../data/catalog.js';
import { FLAG_ASSETS, RESOURCE_ICON_ASSETS, BUILDING_ICON_ASSETS, UNIT_ICON_ASSETS, ACTION_ICON_ASSETS, ENVIRONMENT_ICON_ASSETS } from '../data/assets.js';
import { ACHIEVEMENT_DEFINITIONS } from '../core/achievements.js';

const fmt = value => Math.floor(value).toLocaleString('ru-RU');
const factionName = entity => FACTIONS[entity.factionId || (entity.faction === 'enemy' ? 'france' : 'england')]?.name || 'Неизвестная сторона';
const factionLabel = key => FACTIONS[key]?.name || key;

export class HUD {
  constructor(game) {
    this.game = game;
    this.buildCategory = 'all';
    this.showBuildCatalog = false;
    this.resources = document.getElementById('resource-strip');
    this.selection = document.getElementById('selection-panel');
    this.commands = document.getElementById('command-buttons');
    this.commandTitle = document.getElementById('command-title');
    this.status = document.getElementById('status-message');
    this.toastStack = document.getElementById('toast-stack');
    this.minimap = document.getElementById('minimap');
    this.ctx = this.minimap.getContext('2d');
    this.achievementFilter = 'all';

    document.getElementById('build-mode-toggle')?.addEventListener('click', () => {
      this.showBuildCatalog = !this.showBuildCatalog;
      this.renderCommands();
    });
    document.getElementById('pause-button')?.addEventListener('click', () => game.togglePause());
    document.getElementById('speed-button')?.addEventListener('change', event => game.setSpeed(Number(event.target.value)));
    document.getElementById('help-button')?.addEventListener('click', () => document.getElementById('help-popover')?.classList.toggle('hidden'));
    document.getElementById('close-help')?.addEventListener('click', () => document.getElementById('help-popover')?.classList.add('hidden'));
    document.getElementById('achievements-button')?.addEventListener('click', () => this.toggleAchievements(true));
    document.getElementById('close-achievements')?.addEventListener('click', () => this.toggleAchievements(false));
    document.getElementById('achievement-overlay')?.addEventListener('click', event => { if (event.target.id === 'achievement-overlay') this.toggleAchievements(false); });
    document.getElementById('achievement-overlay')?.addEventListener('click', event => { const filter = event.target.closest('[data-achievement-filter]'); if (!filter) return; this.achievementFilter = filter.dataset.achievementFilter; this.renderAchievements(); });

    this.commands.addEventListener('click', event => {
      const category = event.target.closest('[data-build-category]');
      if (category) { this.buildCategory = category.dataset.buildCategory; this.renderCommands(); return; }
      const button = event.target.closest('[data-action]');
      if (!button || button.disabled) return;
      const { action, arg } = button.dataset;
      if (action === 'build') game.beginBuild(arg);
      else if (action === 'train') game.trainUnit(arg);
      else if (action === 'train-cancel') this.cancelQueue();
      else if (action === 'move') game.commandMove();
      else if (action === 'attack-move') game.commandAttackMove();
      else if (action === 'hold') game.commandHold();
      else if (action === 'patrol') game.commandPatrol();
      else if (action === 'stop') game.commandStop();
      else if (action === 'select-army') game.selectArmy();
      else if (action === 'select-workers') game.selectWorkers();
      else if (action === 'select-all-units') game.selectAllUnits();
      else if (action === 'build-menu') game.openBuildMenu();
      else if (action === 'focus') game.focusSelection();
      else if (action === 'gather') game.commandGatherClosest();
      else if (action === 'farm') game.commandFarmClosest();
      else if (action === 'select-town') game.selectTown();
      else if (action === 'formation') game.cycleFormation();
      else if (action === 'stance') game.cycleStance();
      else if (action === 'speed') game.cycleSpeed();
      else if (action === 'pause') game.togglePause();
      else if (action === 'group-save') game.saveControlGroup(Number(arg), false);
      else if (action === 'group-select') game.selectControlGroup(Number(arg));
      else if (action === 'promote-officer') game.promoteSelectedOfficer();
      this.renderCommands();
    });

    const observer = game.config.observerMode === true;
    const own = observer ? 'Наблюдатель' : factionLabel(game.playerFaction);
    const rivals = game.world.opponentFactions.map(factionLabel).join(', ');
    const ownLabel = document.getElementById('player-faction-label');
    const rivalsLabel = document.getElementById('opponent-factions-label');
    const ownFlag = document.getElementById('player-faction-flag');
    const topFlag = document.getElementById('top-faction-flag');
    const topName = document.getElementById('top-faction-name');
    if (ownLabel) ownLabel.textContent = observer ? 'РЕЖИМ НАБЛЮДАТЕЛЯ' : own;
    if (rivalsLabel) rivalsLabel.textContent = observer ? `Фракций в матче: ${game.world.opponentFactions.length}` : `Противники: ${rivals}`;
    if (ownFlag) { ownFlag.hidden = observer; if (!observer) { ownFlag.src = FLAG_ASSETS[game.playerFaction] || FLAG_ASSETS.england; ownFlag.alt = `Знамя: ${own}`; } }
    if (topFlag) { topFlag.hidden = observer; if (!observer) { topFlag.src = FLAG_ASSETS[game.playerFaction] || FLAG_ASSETS.england; topFlag.alt = `Знамя: ${own}`; } }
    if (topName) topName.textContent = observer ? '10 ИИ' : own;
    const colorDot = document.getElementById('top-faction-color-dot');
    if (colorDot) { colorDot.hidden = observer; if (!observer) colorDot.style.backgroundColor = `#${game.world.playerColor.toString(16).padStart(6, '0')}`; }
    const factionChip = document.querySelector('.player-faction-chip');
    factionChip?.classList.toggle('observer-faction-chip', observer);
    document.getElementById('achievements-button')?.classList.toggle('hidden', observer);
    document.getElementById('build-mode-toggle')?.classList.toggle('hidden', observer);
    this.observerPanel = document.getElementById('observer-panel');
    this.observerPanel?.classList.toggle('hidden', !observer);
    this.observerPanel?.addEventListener('click', event => {
      const row = event.target.closest('[data-observer-focus]');
      if (row) game.focusFaction(row.dataset.observerFocus);
    });
    if (rivalsLabel) rivalsLabel.title = game.world.opponentSettings.map(bot => `${factionLabel(bot.factionId)} · ${{easy:'Лёгкая',normal:'Средняя',hard:'Сложная',expert:'Эксперт'}[bot.difficulty] || 'Средняя'}`).join('\n');
    const speedSelect = document.getElementById('speed-button');
    speedSelect?.querySelectorAll('option').forEach(option => { option.disabled = !observer && Number(option.value) > 8; });

    this.renderResources();
    this.renderSelection();
    this.renderCommands();
    this.updateResources();
    this.updateAchievementBadge(game.achievements);
  }

  updateObserverDashboard() {
    if (!this.game.config.observerMode || !this.observerPanel) return;
    const alive = this.game.world.opponentFactions.filter(key => this.game.world.buildings.some(b => b.type === 'town' && b.factionId === key));
    const units = this.game.world.units.length;
    const buildings = this.game.world.buildings.length;
    const summary = document.getElementById('observer-summary');
    if (summary) summary.textContent = `В строю: ${alive.length}/10 · Юниты: ${units} · Постройки: ${buildings}`;
    const list = document.getElementById('observer-rank-list');
    if (!list) return;
    const rows = this.game.world.opponentFactions.map(factionId => {
      const bots = this.game.world.opponentSettings.find(entry => entry.factionId === factionId);
      const factionUnits = this.game.world.units.filter(unit => unit.factionId === factionId && unit.alive);
      const combat = factionUnits.filter(unit => unit.type !== 'worker').length;
      const town = this.game.world.buildings.some(building => building.type === 'town' && building.factionId === factionId);
      const buildingsCount = this.game.world.buildings.filter(building => building.factionId === factionId).length;
      const power = combat * 1.2 + buildingsCount * 2 + (town ? 18 : 0);
      return { factionId, bots, combat, town, buildingsCount, power };
    }).sort((a, b) => Number(b.town) - Number(a.town) || b.power - a.power);
    list.innerHTML = rows.map((row, index) => {
      const color = `#${(Number(row.bots?.color ?? 0x778899) >>> 0).toString(16).padStart(6,'0').slice(-6)}`;
      const difficulty = ({easy:'Лёгкая',normal:'Средняя',hard:'Сложная',expert:'Эксперт'})[row.bots?.difficulty] || 'Средняя';
      const flag = FLAG_ASSETS[row.factionId] || '';
      return `<button type="button" class="observer-rank-row ${row.town ? '' : 'eliminated'}" data-observer-focus="${row.factionId}" ${row.town ? '' : 'disabled'}><span class="observer-rank-number">${index + 1}</span><span class="observer-rank-color" style="background:${color}"></span>${flag ? `<img src="${flag}" alt="" loading="lazy">` : ''}<span class="observer-rank-name"><strong>${factionLabel(row.factionId)}</strong><small>${row.town ? difficulty : 'Выбыла'}</small></span><span class="observer-rank-power"><b>${row.combat}</b><small>войск</small></span></button>`;
    }).join('');
  }

  setStatus(message) { if (this.status) this.status.textContent = message; }

  toast(message) {
    if (!this.toastStack) return;
    const node = document.createElement('div');
    node.className = 'toast';
    node.textContent = message;
    this.toastStack.appendChild(node);
    window.setTimeout(() => node.remove(), 2600);
  }

  updateAchievementBadge(tracker = this.game.achievements) {
    const button = document.getElementById('achievement-count');
    if (button && tracker) button.textContent = `${tracker.unlocked.length}/${ACHIEVEMENT_DEFINITIONS.length}`;
  }

  showAchievement(achievement) {
    if (!this.toastStack) return;
    const node = document.createElement('div');
    node.className = 'achievement-unlock-toast';
    const icon = document.createElement('div'); icon.className = 'unlock-icon'; icon.textContent = achievement.icon;
    const body = document.createElement('div');
    const kicker = document.createElement('small'); kicker.textContent = 'ДОСТИЖЕНИЕ ПОЛУЧЕНО';
    const title = document.createElement('strong'); title.textContent = achievement.title;
    const detail = document.createElement('span'); detail.textContent = `+${achievement.points} очков · ${achievement.description}`;
    body.append(kicker, title, detail); node.append(icon, body); this.toastStack.appendChild(node);
    window.setTimeout(() => node.remove(), 5600);
    this.updateAchievementBadge();
    if (!document.getElementById('achievement-overlay')?.classList.contains('hidden')) this.renderAchievements();
  }

  toggleAchievements(open) {
    const overlay = document.getElementById('achievement-overlay');
    if (!overlay) return;
    overlay.classList.toggle('hidden', !open);
    overlay.setAttribute('aria-hidden', String(!open));
    if (open) this.renderAchievements();
  }

  renderAchievements() {
    const tracker = this.game.achievements;
    const list = document.getElementById('achievement-list');
    if (!tracker || !list) return;
    const unlocked = new Set(tracker.unlocked);
    const items = ACHIEVEMENT_DEFINITIONS.filter(item => this.achievementFilter === 'all' || (this.achievementFilter === 'unlocked' ? unlocked.has(item.id) : !unlocked.has(item.id)));
    const summary = document.getElementById('achievement-summary');
    const percent = document.getElementById('achievement-overall-percent');
    const progress = document.getElementById('achievement-overall-progress');
    if (summary) summary.textContent = `${tracker.unlocked.length} из ${ACHIEVEMENT_DEFINITIONS.length} · ${tracker.points} очков`;
    if (percent) percent.textContent = `${tracker.percent}%`;
    if (progress) progress.style.width = `${tracker.percent}%`;
    document.querySelectorAll('[data-achievement-filter]').forEach(button => button.classList.toggle('active', button.dataset.achievementFilter === this.achievementFilter));
    list.innerHTML = items.map(item => {
      const done = unlocked.has(item.id), p = tracker.progress(item);
      const value = Math.min(p.value, p.total);
      const current = Number.isInteger(value) ? value.toLocaleString('ru-RU') : value.toFixed(1);
      return `<article class="achievement-card ${done ? 'unlocked' : ''}"><div class="achievement-emblem">${item.icon}</div><div><h3>${item.title}</h3><p>${item.description}</p><div class="achievement-meta"><span>${done ? 'Получено' : `${current} / ${p.total}`}</span><span>${item.points} очк.</span></div>${done ? '' : `<div class="achievement-progress"><i style="width:${Math.round(p.ratio * 100)}%"></i></div>`}</div></article>`;
    }).join('') || '<div class="achievement-empty">В этой категории пока нет достижений.</div>';
  }

  updateFps(fps) {
    const el = document.getElementById('fps-counter');
    if (!el) return;
    const rounded = Math.max(0, Math.round(fps));
    el.textContent = `FPS: ${rounded}`;
    el.classList.toggle('low', rounded < 28);
    el.classList.toggle('good', rounded >= 55);
  }

  renderResources() {
    if (this.game.config.observerMode) {
      this.resources.innerHTML = `
        <div class="resource observer-resource"><span class="resource-icon">⚑</span><span class="resource-info"><strong id="observer-ai-alive">10/10</strong><small>Фракции</small></span></div>
        <div class="resource observer-resource"><span class="resource-icon">⚔</span><span class="resource-info"><strong id="observer-unit-total">0</strong><small>Юниты</small></span></div>
        <div class="resource observer-resource"><span class="resource-icon">⌂</span><span class="resource-info"><strong id="observer-building-total">0</strong><small>Постройки</small></span></div>`;
      return;
    }
    this.resources.innerHTML = Object.entries(RESOURCES).map(([key, resource]) => `
      <div class="resource">
        <span class="resource-icon">${RESOURCE_ICON_ASSETS[key] ? `<img src="${RESOURCE_ICON_ASSETS[key]}" alt="" loading="lazy">` : resource.icon}</span>
        <span class="resource-info"><strong id="res-${key}">${fmt(this.game.resources[key])}</strong><small>${resource.label}</small></span>
      </div>`).join('') + `
      <div class="resource"><span class="resource-icon">♟</span><span class="resource-info"><strong id="res-pop">0/0</strong><small>Население</small></span></div>`;
  }

  updateResources() {
    if (this.game.config.observerMode) {
      const alive = this.game.world.opponentFactions.filter(key => this.game.world.buildings.some(b => b.type === 'town' && b.factionId === key)).length;
      const set = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = String(value); };
      set('observer-ai-alive', `${alive}/10`);
      set('observer-unit-total', this.game.world.units.length);
      set('observer-building-total', this.game.world.buildings.length);
      this.updateObserverDashboard();
    } else {
      for (const key of Object.keys(RESOURCES)) {
        const el = document.getElementById(`res-${key}`);
        if (el) el.textContent = fmt(this.game.resources[key]);
      }
    }
    const population = document.getElementById('res-pop');
    const selectedBuilding = this.game.selection.length === 1 && this.game.world.buildings.includes(this.game.selection[0]) ? this.game.selection[0] : null;
    if (selectedBuilding?.queue?.length) this.renderCommands();
    if (population && !this.game.config.observerMode) population.textContent = `${this.game.population()}/${this.game.populationCap()}`;
    const season = document.getElementById('season-label');
    if (season) season.textContent = `${this.game.season} · ${this.game.year}`;
    const weather = document.getElementById('weather-label');
    if (weather) weather.textContent = `${this.game.environment.weatherLabel} · ${this.game.environment.periodLabel}`;
    const weatherIcon = document.getElementById('weather-icon');
    if (weatherIcon) {
      const key = this.game.environment.periodLabel === 'Ночь' ? 'moon' : (this.game.environment.weather === 'clear' ? 'sun' : this.game.environment.weather);
      weatherIcon.src = ENVIRONMENT_ICON_ASSETS[key] || ENVIRONMENT_ICON_ASSETS.cloud;
      weatherIcon.alt = this.game.environment.weatherLabel;
    }
    const clock = document.getElementById('world-clock');
    if (clock) clock.textContent = `ДЕНЬ ${this.game.day} · ${this.game.clockLabel()}`;
    const pause = document.getElementById('pause-button');
    const speed = document.getElementById('speed-button');
    if (pause) pause.textContent = this.game.paused ? '▶' : 'Ⅱ';
    if (speed) speed.value = String(this.game.speed);
  }

  renderSelection() {
    const list = this.game.selection;
    if (!list.length) {
      this.selection.innerHTML = this.game.config.observerMode ? '<div class="selection-empty"><div class="selection-emblem">◉</div><div><strong>Наблюдение за ИИ</strong><span>Нажмите на юнита, здание или фракцию в таблице, чтобы изучить её</span></div></div>' : '<div class="selection-empty"><div class="selection-emblem">✥</div><div><strong>Ничего не выбрано</strong><span>Выберите жителя, отряд или здание</span></div></div>';
      return;
    }
    if (list.length > 1) {
      const units = list.filter(entity => this.game.world.units.includes(entity));
      const hp = units.reduce((sum, unit) => sum + unit.hp, 0);
      const max = units.reduce((sum, unit) => sum + unit.maxHp, 0);
      const workers = units.filter(unit => unit.type === 'worker').length;
      const taskCounts = units.reduce((counts, unit) => { counts[unit.order?.type || 'idle'] = (counts[unit.order?.type || 'idle'] || 0) + 1; return counts; }, {});
      const taskText = Object.entries(taskCounts).map(([key, count]) => `${this.taskName(key)}: ${count}`).join(' · ');
      this.selection.innerHTML = `<div class="selected-card"><div class="selected-portrait"><img src="${UNIT_ICON_ASSETS.swordsman}" alt="Группа"></div><div class="selected-details"><h3>Выбрано: ${list.length}</h3><div class="role">${units.length} юнитов · ${workers} крестьян</div><div class="statline"><i style="width:${max ? hp / max * 100 : 100}%"></i></div><div class="stat-caption"><span>Здоровье</span><span>${Math.ceil(hp)} / ${max}</span></div><div class="role">${taskText}</div></div></div>`;
      return;
    }
    const entity = list[0];
    if (this.game.world.units.includes(entity)) {
      const def = UNITS[entity.type];
      const hp = Math.max(0, entity.hp / entity.maxHp * 100);
      const task = this.taskDescription(entity);
      this.selection.innerHTML = `<div class="selected-card"><div class="selected-portrait">${this.iconMarkup(UNIT_ICON_ASSETS[entity.type], def.icon, def.name)}</div><div class="selected-details"><h3>${def.name}</h3><div class="role">${factionName(entity)} · ${task}</div><div class="statline"><i style="width:${hp}%"></i></div><div class="stat-caption"><span>Здоровье</span><span>${Math.max(0, Math.ceil(entity.hp))} / ${entity.maxHp}</span></div>${entity.order?.type === 'build' && entity.order.target ? `<div class="role">Строит: ${BUILDINGS[entity.order.target.type].name}</div>` : ''}</div></div>`;
      return;
    }
    const def = BUILDINGS[entity.type];
    const ratio = Math.max(0, entity.hp / entity.maxHp * 100);
    const progress = Math.floor((entity.progress || 0) * 100);
    const state = entity.complete ? 'Действует' : `Строительство · ${progress}%`;
    const builders = entity.complete ? 0 : this.game.world.units.filter(unit => unit.order?.type === 'build' && unit.order.target === entity).length;
    this.selection.innerHTML = `<div class="selected-card"><div class="selected-portrait">${this.iconMarkup(BUILDING_ICON_ASSETS[entity.type], def.icon, def.name)}</div><div class="selected-details"><h3>${def.name}</h3><div class="role">${factionName(entity)} · ${state}</div><div class="statline"><i style="width:${entity.complete ? ratio : progress}%"></i></div><div class="stat-caption"><span>${entity.complete ? 'Прочность' : `Рабочих: ${builders}`}</span><span>${entity.complete ? `${Math.ceil(entity.hp)} / ${entity.maxHp}` : `${progress}%`}</span></div>${!entity.complete ? `<div class="construction-progress"><i style="width:${progress}%"></i></div>` : ''}</div></div>`;
  }

  taskDescription(entity) {
    const type = entity.order?.type || 'idle';
    if (type === 'gather' && entity.order?.target) {
      const names = { wood: 'древесина', stone: 'камень', gold: 'золото', food: 'пища' };
      return `Добывает: ${names[entity.order.target.kind] || 'ресурс'}`;
    }
    if (type === 'farm' && entity.order?.target) return `Ферма: ${BUILDINGS[entity.order.target.type]?.name || 'хозяйство'}`;
    if (type === 'build' && entity.order?.target) return `Строит: ${BUILDINGS[entity.order.target.type]?.name || 'постройку'}`;
    return this.taskName(type);
  }

  taskName(type) {
    return ({ gather: 'Добыча', move: 'Перемещение', attack: 'Бой', attackMove: 'Атака-марш', patrol: 'Патруль', build: 'Строительство', farm: 'Ферма', idle: 'Ожидание' })[type] || 'Ожидание';
  }

  renderCommands() {
    const list = this.game.selection;
    let html = '';
    if (this.game.config.observerMode) {
      this.showBuildCatalog = false;
      this.commandTitle.textContent = 'Инспектор мира';
      html = '<div class="observer-command-note">Свободное наблюдение: приказы отключены. Выберите любой отряд или постройку, чтобы посмотреть состояние.</div>';
      this.commands.classList.remove('build-mode');
      this.commands.innerHTML = html;
      return;
    }
    this.commands.classList.remove('build-mode');
    document.getElementById('build-mode-toggle')?.classList.toggle('active', this.showBuildCatalog);

    if (this.showBuildCatalog) {
      this.commandTitle.textContent = 'Строительство';
      this.commands.classList.add('build-mode');
      const categories = [['all', { name: 'Все', icon: '▦' }], ...Object.entries(BUILDING_CATEGORIES)];
      html += `<div class="build-category-tabs">${categories.map(([key, value]) => `<button data-build-category="${key}" class="build-category-tab ${this.buildCategory === key ? 'active' : ''}" title="${value.name}">${value.icon}<span>${value.name}</span></button>`).join('')}</div>`;
      const types = this.buildCategory === 'all' ? Object.keys(BUILDINGS) : BUILDING_CATEGORIES[this.buildCategory]?.types || [];
      html += `<div class="build-catalog-grid">${types.map(type => { const def = BUILDINGS[type]; return this.button(def.icon, def.name, this.costText(def.cost), 'build', type, this.game.canAfford(def.cost)); }).join('')}</div>`;
    } else if (!list.length) {
      // The empty state is a command palette, not the full building catalogue.
      this.commandTitle.textContent = 'Управление поселением';
      html += this.button('⌖', 'Центр города', 'F1', 'select-town', '', true);
      html += this.button('⚔', 'Боевая армия', 'F2', 'select-army', '', true);
      html += this.button('♟', 'Крестьяне', 'F3', 'select-workers', '', true);
      html += this.button('◈', 'Все юниты', 'F4', 'select-all-units', '', true);
      html += this.button('⌂', 'Строительство', 'B', 'build-menu', '', true);
      html += this.button('◎', 'Пауза', 'Space', 'pause', '', true);
    } else if (list.length === 1 && this.game.world.buildings.includes(list[0])) {
      const building = list[0];
      this.commandTitle.textContent = BUILDINGS[building.type]?.name || 'Постройка';
      if (building.faction === 'player' && building.complete) {
        const trainMap = {
          town: ['worker'],
          barracks: ['militia', 'swordsman', 'spearman', 'heavyInfantry', 'shieldbearer'],
          archery: ['archer', 'crossbowman'],
          recruitment: ['militia'],
          stable: ['lightCavalry', 'heavyCavalry', 'horseArcher'],
          cavalry: ['lightCavalry', 'heavyCavalry', 'horseArcher']
        };
        for (const type of trainMap[building.type] || []) {
          const def = UNITS[type];
          const enough = this.game.canAfford(def.cost) && this.game.population() + this.game.populationInQueue() + (def.population || 1) <= this.game.populationCap();
          html += this.button(def.icon, def.name, `${this.costText(def.cost)} · ${def.trainTime || 12}с`, 'train', type, enough);
        }
        if (building.queue.length) {
          const queue = building.queue[0];
          const total = queue.total || UNITS[queue.type]?.trainTime || 12;
          const progress = Math.max(0, Math.min(100, (1 - queue.left / total) * 100));
          html += `<div class="queue-progress-card"><div><strong>Очередь · ${building.queue.length}</strong><span>${UNITS[queue.type]?.name || queue.type} · ${Math.ceil(queue.left)} сек.</span></div><div class="queue-progress"><i style="width:${progress}%"></i></div><button data-action="train-cancel">Отменить набор</button></div>`;
        }
        if (building.type === 'town') html += this.button('⌖', 'К центру', 'F1', 'select-town', '', true);
      }
      html += this.button('◎', 'К постройке', 'K', 'focus', '', true);
    } else if (list.some(entity => this.game.world.units.includes(entity))) {
      const units = list.filter(entity => this.game.world.units.includes(entity));
      const canCommand = units.length && units.every(entity => entity.faction === 'player');
      this.commandTitle.textContent = canCommand ? (units.length > 1 ? `Армия · ${units.length}` : 'Приказы') : 'Сведения о подразделении';
      if (canCommand) {
        const combatCount = units.filter(unit => unit.type !== 'worker').length;
        const workerCount = units.filter(unit => unit.type === 'worker').length;
        if (list.some(entity => this.game.world.buildings.includes(entity) && entity.type === 'officerAcademy' && entity.complete) && units.some(unit => unit.type !== 'worker' && !unit.isOfficer)) html += this.button('🎖️', 'Повысить офицера', '50 золота', 'promote-officer', '', this.game.resources.gold >= 50);
        html += `<div class="army-command-meta"><span>Построение: ${this.game.formation}</span><button data-action="formation">Сменить · Q</button><span>Тактика: ${this.game.stance}</span><button data-action="stance">Сменить · C</button></div>`;
        html += `<div class="army-group-row"><span>ГРУППЫ</span>${[1,2,3,4,5,6,7,8,9].map(n=>`<button data-action="group-select" data-arg="${n}" title="Выбрать группу ${n}">${n}</button>`).join('')}<small>Ctrl+цифра — сохранить</small></div>`;
        html += this.button('➤', 'Переместить', 'ПКМ · M', 'move', '', true);
        if (combatCount) {
          html += this.button('⚔', 'Атака-марш', 'F', 'attack-move', '', true);
          html += this.button('⚑', 'Патруль', 'V', 'patrol', '', true);
          html += this.button('⏹', 'Остановить', 'X', 'stop', '', true);
          html += this.button('⚐', 'Удерживать', 'H', 'hold', '', true);
        }
        if (workerCount) {
          html += this.button('🪓', 'Добывать', 'G', 'gather', '', true);
          html += this.button('🌾', 'На ферму', 'P', 'farm', '', true);
        }
        html += this.button('◎', 'К отряду', 'K', 'focus', '', true);
      }
    }
    this.commands.innerHTML = html;
  }

  iconMarkup(path, fallback = '', alt = '') {
    return path ? `<img src="${path}" alt="${alt}" loading="lazy">` : `<span>${fallback}</span>`;
  }

  button(icon, name, cost, action, arg, enabled) {
    const asset = action === 'build' ? BUILDING_ICON_ASSETS[arg] : action === 'train' ? UNIT_ICON_ASSETS[arg] : ACTION_ICON_ASSETS[action];
    return `<button class="command-button" data-action="${action}" data-arg="${arg}" ${enabled ? '' : 'disabled'}><span class="cmd-icon">${this.iconMarkup(asset, icon, name)}</span><span class="cmd-name">${name}</span><span class="cmd-cost">${cost}</span></button>`;
  }

  costText(cost) {
    const icons = { food: '🌾', wood: '🪵', stone: '🪨', gold: '🪙' };
    return Object.entries(cost || {}).map(([key, value]) => `${value} ${icons[key] || key}`).join(' · ') || 'Бесплатно';
  }

  cancelQueue() {
    const producer = this.game.selection.find(entity => this.game.world.buildings.includes(entity) && entity.queue?.length);
    if (!producer) return;
    const item = producer.queue.pop();
    const cost = UNITS[item.type]?.cost || {};
    for (const [key, value] of Object.entries(cost)) this.game.resources[key] += value * .75;
    this.toast('Набор отменён. Возвращено 75% ресурсов.');
    this.updateResources();
    this.renderCommands();
  }

  updateMinimap() {
    const c = this.ctx, w = this.minimap.width, h = this.minimap.height, mapSize = this.game.mapSize;
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#285d72'; c.fillRect(0, 0, w, h);
    const map = (x, z) => ({ x: w / 2 + x / mapSize * w, y: h / 2 + z / mapSize * h });
    c.fillStyle = '#64724f';
    for (const land of this.game.terrain.landmasses) { const point = map(land.x, land.z); c.beginPath(); c.ellipse(point.x, point.y, land.rx / mapSize * w, land.rz / mapSize * h, 0, 0, Math.PI * 2); c.fill(); }
    if (!['island', 'archipelago', 'continents'].includes(this.game.terrain.generator)) c.fillRect(0, 0, w, h);
    c.fillStyle = '#477f9a';
    for (const body of this.game.terrain.waterBodies) {
      c.beginPath();
      if (Array.isArray(body.points) && body.points.length >= 3) { body.points.forEach((point, i) => { const p = map(point.x, point.z); if (!i) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); }); c.closePath(); }
      else { const point = map(body.x, body.z); c.ellipse(point.x, point.y, body.rx / mapSize * w, body.rz / mapSize * h, 0, 0, Math.PI * 2); }
      c.fill();
    }
    c.strokeStyle = '#5595aa'; c.lineWidth = 2;
    for (const river of this.game.terrain.rivers) { const points = river.points || []; if (points.length < 2) continue; c.beginPath(); points.forEach((point, i) => { const p = map(point.x, point.z); if (!i) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); }); c.stroke(); }
    c.fillStyle = '#315942';
    for (const node of this.game.world.resources) { if (!this.game.fog.isExplored(node.x, node.z) || node.amount<=0) continue; const point = map(node.x, node.z); c.fillRect(point.x - 1, point.y - 1, 2.5, 2.5); }
    const sideColor = factionId => {
      const raw = factionId === this.game.playerFaction
        ? this.game.world.playerColor
        : (this.game.world.opponentByFaction.get(factionId)?.color ?? 0xd17868);
      return `#${(Number(raw) >>> 0).toString(16).padStart(6, '0').slice(-6)}`;
    };
    for (const building of this.game.world.buildings) {
      if (!this.game.config.observerMode && building.faction === 'enemy' && !this.game.fog.isVisible(building.x, building.z)) continue;
      const point = map(building.x, building.z); c.fillStyle = sideColor(building.factionId);
      c.fillRect(point.x - 2.8, point.y - 2.8, 5.6, 5.6);
    }
    for (const unit of this.game.world.units) {
      if (!this.game.config.observerMode && unit.faction === 'enemy' && !this.game.fog.isVisible(unit.x, unit.z)) continue;
      const point = map(unit.x, unit.z); c.fillStyle = sideColor(unit.factionId);
      c.fillRect(point.x - 1.2, point.y - 1.2, 2.4, 2.4);
    }
    this.game.fog.drawMinimap(c, w, h);
    const camera = map(this.game.cameraTarget.x, this.game.cameraTarget.z); c.strokeStyle = '#f4e6c3'; c.lineWidth = 1; c.strokeRect(camera.x - 9, camera.y - 7, 18, 14);
  }
}
