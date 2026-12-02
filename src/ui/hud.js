import { RESOURCES, BUILDINGS, BUILDING_CATEGORIES, UNITS, FACTIONS, getFactionBuildingName } from '../data/catalog.js';
import { rankScoreLedger, SCORE_EVENTS } from '../core/score-system.js';
import { FLAG_ASSETS, RESOURCE_ICON_ASSETS, BUILDING_ICON_ASSETS, UNIT_ICON_ASSETS, ACTION_ICON_ASSETS, ENVIRONMENT_ICON_ASSETS } from '../data/assets.js';
import { ACHIEVEMENT_DEFINITIONS } from '../core/achievements.js';
import { TECHNOLOGIES, canStartResearch } from '../core/research.js';
import { getDiplomacyPair, getDiplomacyStatusLabel } from '../core/diplomacy.js';
import { TOWN_SPECIALIZATIONS, canUpgradeBuilding, dynamicMarketPrice } from '../core/economy-systems.js';
import { ARMOR_TIERS, canUpgradeArmor } from '../core/field-systems.js';
import { FARM_CROPS } from '../core/farm-systems.js';
import { TIME_SPEEDS } from '../core/time-control.js';

const fmt = value => Math.floor(value).toLocaleString('ru-RU');
const esc = value => String(value ?? '').replace(/[&<>\"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[ch]));
const baseFactionKey = key => String(key || '').split('::').at(-1);
const factionName = entity => FACTIONS[baseFactionKey(entity.factionId || (entity.faction === 'enemy' ? 'france' : 'england'))]?.name || 'Неизвестная сторона';
const factionLabel = key => FACTIONS[baseFactionKey(key)]?.name || String(key);

export class HUD {
  constructor(game) {
    this.game = game;
    const speedSelect = document.getElementById('speed-button');
    if (speedSelect) speedSelect.innerHTML = TIME_SPEEDS.map(value => `<option value="${value}">×${String(value).replace('.', ',')}</option>`).join('');
    this.buildCategory = 'all';
    this.showBuildCatalog = false;
    this.resources = document.getElementById('resource-strip');
    this.selection = document.getElementById('selection-panel');
    this.commands = document.getElementById('command-buttons');
    this.commandTitle = document.getElementById('command-title');
    this.armyOrgHost = document.getElementById('army-org-host');
    this.armyManagerRoster = document.getElementById('army-manager-roster');
    this.armyManagerSummary = document.getElementById('army-manager-summary');
    this.armyManagerOverlay = document.getElementById('army-manager-overlay');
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
    document.getElementById('game-menu-button')?.addEventListener('click', () => game.openPauseMenu());
    const pauseOverlay = document.getElementById('pause-overlay');
    const optionsOverlay = document.getElementById('ingame-options-overlay');
    const resumeGame = () => { if (game.paused) game.togglePause(); else pauseOverlay?.classList.add('hidden'); };
    document.getElementById('pause-resume')?.addEventListener('click', resumeGame);
    document.getElementById('pause-close')?.addEventListener('click', resumeGame);
    document.getElementById('pause-main-menu')?.addEventListener('click', () => {
      game.paused=true;pauseOverlay?.classList.add('hidden');optionsOverlay?.classList.add('hidden');
      document.getElementById('game-shell')?.classList.add('game-shell-start-hidden');
      document.getElementById('start-screen')?.classList.remove('start-screen-hidden');
      document.getElementById('continue-game-button')?.removeAttribute('disabled');
    });
    document.getElementById('pause-options')?.addEventListener('click', () => {
      const settings = game.config.clientSettings || {};
      document.getElementById('ingame-graphics-quality').value = settings.graphicsQuality || 'medium';
      document.getElementById('ingame-graphics-shadows').checked = settings.shadows !== false;
      document.getElementById('ingame-fps-limit').value = String(settings.fpsLimit ?? 0);
      pauseOverlay?.classList.add('hidden'); optionsOverlay?.classList.remove('hidden');
    });
    const backToPause = () => { optionsOverlay?.classList.add('hidden'); pauseOverlay?.classList.remove('hidden'); };
    document.getElementById('ingame-options-close')?.addEventListener('click', backToPause);
    document.getElementById('ingame-options-back')?.addEventListener('click', backToPause);
    document.getElementById('ingame-options-apply')?.addEventListener('click', () => {
      const settings = {
        graphicsQuality: document.getElementById('ingame-graphics-quality').value,
        shadows: document.getElementById('ingame-graphics-shadows').checked,
        fpsLimit: Number(document.getElementById('ingame-fps-limit').value) || 0,
        uiScale: Number(game.config.clientSettings?.uiScale) || 100,
        uiVolume: Number(game.config.clientSettings?.uiVolume) || 70
      };
      game.applyGraphicsSettings(settings);
      try { localStorage.setItem('heroism1333-settings', JSON.stringify({ ...(game.config.clientSettings || {}), ...settings })); } catch {}
      optionsOverlay?.classList.add('hidden'); pauseOverlay?.classList.remove('hidden');
    });
    document.getElementById('speed-button')?.addEventListener('change', event => game.setSpeed(Number(event.target.value)));
    this.observerDashboard = document.getElementById('observer-dashboard');
    document.getElementById('observer-dashboard-open')?.addEventListener('click',()=>this.toggleObserverDashboard(true));
    document.getElementById('observer-dashboard-top-open')?.addEventListener('click',()=>this.toggleObserverDashboard(true));
    document.getElementById('observer-dashboard-close')?.addEventListener('click',()=>this.toggleObserverDashboard(false));
    this.observerDashboard?.addEventListener('click',event=>{if(event.target===this.observerDashboard)this.toggleObserverDashboard(false);});
    this.observerDashboard?.addEventListener('click',event=>{const row=event.target.closest('[data-observer-focus]');if(row){this.selectedObserverFaction=row.dataset.observerFocus;game.focusFaction(this.selectedObserverFaction);this.updateObserverDashboard();}});
    ['observer-sort','observer-filter'].forEach(id=>document.getElementById(id)?.addEventListener('change',()=>this.updateObserverDashboard()));
    document.getElementById('observer-search')?.addEventListener('input',()=>this.updateObserverDashboard());
    this.scoreboardOverlay=document.getElementById('scoreboard-overlay');
    document.getElementById('scoreboard-button')?.addEventListener('click',()=>this.toggleScoreboard(true));
    document.getElementById('scoreboard-close')?.addEventListener('click',()=>this.toggleScoreboard(false));
    this.scoreboardOverlay?.addEventListener('click',event=>{if(event.target===this.scoreboardOverlay)this.toggleScoreboard(false);});
    document.getElementById('help-button')?.addEventListener('click', () => document.getElementById('help-popover')?.classList.toggle('hidden'));
    document.getElementById('close-help')?.addEventListener('click', () => document.getElementById('help-popover')?.classList.add('hidden'));
    document.getElementById('achievements-button')?.addEventListener('click', () => this.toggleAchievements(true));
    document.getElementById('close-achievements')?.addEventListener('click', () => this.toggleAchievements(false));
    document.getElementById('achievement-overlay')?.addEventListener('click', event => { if (event.target.id === 'achievement-overlay') this.toggleAchievements(false); });
    document.getElementById('achievement-overlay')?.addEventListener('click', event => { const filter = event.target.closest('[data-achievement-filter]'); if (!filter) return; this.achievementFilter = filter.dataset.achievementFilter; this.renderAchievements(); });
    document.getElementById('army-manager-button')?.addEventListener('click', () => game.toggleArmyPanel());
    document.getElementById('army-manager-close')?.addEventListener('click', () => game.toggleArmyPanel(false));
    this.researchOverlay = document.getElementById('research-overlay');
    this.diplomacyOverlay = document.getElementById('diplomacy-overlay');
    document.getElementById('research-button')?.addEventListener('click', () => this.toggleResearch(true));
    document.getElementById('research-close')?.addEventListener('click', () => this.toggleResearch(false));
    this.researchOverlay?.addEventListener('click', event => { if (event.target === this.researchOverlay) this.toggleResearch(false); });
    this.researchOverlay?.addEventListener('click', event => { const button = event.target.closest('[data-research-start]'); if (!button || button.disabled) return; game.startResearch(button.dataset.researchStart); this.renderResearch(); });
    document.getElementById('diplomacy-button')?.addEventListener('click', () => this.toggleDiplomacy(true));
    document.getElementById('diplomacy-close')?.addEventListener('click', () => this.toggleDiplomacy(false));
    this.diplomacyOverlay?.addEventListener('click', event => { if (event.target === this.diplomacyOverlay) this.toggleDiplomacy(false); });
    this.diplomacyOverlay?.addEventListener('click', event => {
      const pigeon = event.target.closest('[data-pigeon-message]');
      if (pigeon && !pigeon.disabled) { game.sendPigeonMessage(pigeon.dataset.faction, pigeon.dataset.pigeonMessage); this.renderDiplomacy(); return; }
      const action = event.target.closest('[data-diplomacy-action]');
      if (action && !action.disabled) { game.proposeDiplomacy(action.dataset.faction, action.dataset.diplomacyAction); this.renderDiplomacy(); return; }
      const prisoner = event.target.closest('[data-prisoner-action]');
      if (!prisoner || prisoner.disabled) return;
      if (prisoner.dataset.prisonerAction === 'worker') game.recruitPrisoner(prisoner.dataset.prisonerId, true);
      else if (prisoner.dataset.prisonerAction === 'recruit') game.recruitPrisoner(prisoner.dataset.prisonerId, false);
      else game.releasePrisoner(prisoner.dataset.prisonerId);
    });
    this.armyManagerOverlay?.addEventListener('click', event => {
      if (event.target === this.armyManagerOverlay) game.toggleArmyPanel(false);
      const button = event.target.closest('[data-action]');
      if (!button || button.disabled) return;
      if (button.dataset.action === 'army-draft-select') game.selectArmyDraftUnits();
      else if (button.dataset.action === 'army-draft-create-squad') game.createArmySquadFromDraft();
      else if (button.dataset.action === 'army-draft-clear') { game.armyDraftSelection.clear(); this.renderArmyRoster(); }
    });
    this.armyManagerOverlay?.addEventListener('change', event => {
      const checkbox = event.target.closest('[data-army-draft-unit]');
      if (checkbox) game.toggleArmyDraftUnit(checkbox.dataset.armyDraftUnit);
    });

    this.commands.addEventListener('click', event => {
      const category = event.target.closest('[data-build-category]');
      if (category) { this.buildCategory = category.dataset.buildCategory; this.renderCommands(); return; }
      const button = event.target.closest('[data-action]');
      if (!button || button.disabled) return;
      const { action, arg } = button.dataset;
      if (action === 'build') game.beginBuild(arg);
      else if (action === 'train') game.trainUnit(arg);
      else if (action === 'repair-building') game.commandRepairBuilding();
      else if (action === 'assign-building-workers') game.assignSelectedWorkersToBuilding();
      else if (action === 'rotate-building') game.rotateSelectedBuilding();
      else if (action === 'transport-load') game.commandLoadTransport();
      else if (action === 'transport-unload') game.commandUnloadTransport();
      else if (action === 'upgrade-building') game.startBuildingUpgrade();
      else if (action === 'toggle-quarantine') game.toggleQuarantine();
      else if (action === 'armor-upgrade') game.upgradeSelectedArmor(arg);
      else if (action === 'town-specialization') game.setTownSpecialization(arg);
      else if (action === 'farm-crop') game.setFarmCrop(arg);
      else if (action === 'market-buy') game.marketTrade(arg, 'buy', 20);
      else if (action === 'market-sell') game.marketTrade(arg, 'sell', 20);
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
      else if (action === 'gather-selected') game.commandGatherClosest(this.commands.querySelector('[data-gather-kind]')?.value || 'any');
      else if (action === 'farm') game.commandFarmClosest();
      else if (action === 'flatten') game.commandFlatten();
      else if (action === 'select-town') game.selectTown();
      else if (action === 'formation') game.cycleFormation();
      else if (action === 'stance') game.cycleStance();
      else if (action === 'speed') game.cycleSpeed();
      else if (action === 'pause') game.togglePause();
      else if (action === 'group-save') game.saveControlGroup(Number(arg), false);
      else if (action === 'group-select') game.selectControlGroup(Number(arg));
      else if (action === 'promote-officer') game.promoteSelectedOfficer();
      else if (action === 'army-group-create-squad') game.createArmySquad();
      else if (action === 'army-group-create-company') game.createArmyParentGroup('company');
      else if (action === 'army-group-create-legion') game.createArmyParentGroup('legion');
      else if (action === 'army-group-select') game.selectArmyGroup(arg);
      else if (action === 'army-group-add-selection') game.addSelectedToArmyGroup(arg);
      else if (action === 'army-group-formation') game.cycleArmyGroupFormation(arg);
      else if (action === 'army-group-rename') game.renameArmyGroup(arg);
      else if (action === 'army-group-disband') game.disbandArmyGroup(arg);
      else if (action === 'army-group-remove-selection') game.removeSelectedFromArmyGroups();
      else if (action === 'army-panel-toggle') game.toggleArmyPanel();
      this.renderCommands();
    });

    this.selection.addEventListener('click', event => {
      const scopeButton = event.target.closest('[data-selection-scope]');
      if (scopeButton) { game.selectUnitScope(scopeButton.dataset.unitId, scopeButton.dataset.selectionScope); return; }
      const rosterButton = event.target.closest('[data-roster-select]');
      if (rosterButton) {
        const unit = game.world.units.find(item => String(item.id) === rosterButton.dataset.rosterSelect && item.alive !== false);
        if (unit) game.select([unit]);
      }
    });
    this.commands.addEventListener('change', event => {
      const gatherKind=event.target.closest('[data-gather-kind]');
      if(gatherKind){this.game.gatherPreference=gatherKind.value;return;}
      const mark = event.target.closest('[data-army-group-mark]');
      if (mark) game.toggleArmyGroupMark(mark.dataset.armyGroupMark);
    });
    this.armyOrgHost?.addEventListener('change', event => {
      const mark = event.target.closest('[data-army-group-mark]');
      if (mark) game.toggleArmyGroupMark(mark.dataset.armyGroupMark);
    });
    this.armyOrgHost?.addEventListener('click', event => {
      const button = event.target.closest('[data-action]');
      if (!button || button.disabled) return;
      const { action, arg } = button.dataset;
      if (action === 'army-group-create-squad') game.createArmySquad();
      else if (action === 'army-group-create-company') game.createArmyParentGroup('company');
      else if (action === 'army-group-create-legion') game.createArmyParentGroup('legion');
      else if (action === 'army-group-select') game.selectArmyGroup(arg);
      else if (action === 'army-group-add-selection') game.addSelectedToArmyGroup(arg);
      else if (action === 'army-group-formation') game.cycleArmyGroupFormation(arg);
      else if (action === 'army-group-rename') game.renameArmyGroup(arg);
      else if (action === 'army-group-disband') game.disbandArmyGroup(arg);
      else if (action === 'army-group-remove-selection') game.removeSelectedFromArmyGroups();
      else if (action === 'army-panel-toggle') game.toggleArmyPanel();
      this.renderCommands();
    });
    document.getElementById('mobile-control-dock')?.addEventListener('click', event => {
      const mode = event.target.closest('[data-touch-mode]');
      if (mode) { game.input.setTouchMode(mode.dataset.touchMode); return; }
      const action = event.target.closest('[data-touch-action]');
      if (action?.dataset.touchAction === 'stop') game.commandStop();
      if (action?.dataset.touchAction === 'build') game.openBuildMenu();
      if (action?.dataset.touchAction === 'army') game.toggleArmyPanel();
      if (event.target.closest('#touch-additive')) game.input.setTouchAdditive();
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
    if (topName) topName.textContent = observer ? `${game.world.opponentFactions.length} ИИ` : own;
    const colorDot = document.getElementById('top-faction-color-dot');
    if (colorDot) { colorDot.hidden = observer; if (!observer) colorDot.style.backgroundColor = `#${game.world.playerColor.toString(16).padStart(6, '0')}`; }
    const factionChip = document.querySelector('.player-faction-chip');
    factionChip?.classList.toggle('observer-faction-chip', observer);
    document.getElementById('achievements-button')?.classList.toggle('hidden', observer);
    document.getElementById('army-manager-button')?.classList.toggle('hidden', observer);
    document.getElementById('research-button')?.classList.toggle('hidden', observer);
    document.getElementById('diplomacy-button')?.classList.toggle('hidden', observer);
    document.querySelector('[data-touch-action=\"army\"]')?.classList.toggle('hidden', observer);
    document.getElementById('build-mode-toggle')?.classList.toggle('hidden', observer);
    this.observerPanel = document.getElementById('observer-panel');
    this.initObserverPanelDrag();
    this.observerPanel?.classList.toggle('hidden', !observer);
    const observerTopButton=document.getElementById('observer-dashboard-top-open');
    if(observerTopButton){observerTopButton.hidden=!observer;observerTopButton.classList.toggle('hidden',!observer);}
    document.getElementById('observer-pause')?.addEventListener('click',()=>{game.paused=!game.paused;this.updateObserverPlayback();game.hud.toast(game.paused?'Наблюдение остановлено.':'Наблюдение продолжается.');});
    document.getElementById('observer-step')?.addEventListener('click',()=>{if(!game.paused)return;game.stepSimulation(.25);this.updateObserverDashboard();this.updateObserverPlayback();});
    this.observerPanel?.addEventListener('click', event => {
      const row = event.target.closest('[data-observer-focus]');
      if (!row) return;
      this.selectedObserverFaction = row.dataset.observerFocus;
      game.focusFaction(this.selectedObserverFaction);
      this.updateObserverDashboard();
    });
    if (rivalsLabel) rivalsLabel.title = game.world.opponentSettings.map(bot => `${factionLabel(bot.factionId)} · ${{easy:'Лёгкая',normal:'Средняя',hard:'Сложная',expert:'Эксперт'}[bot.difficulty] || 'Средняя'}`).join('\n');
    const speedOptions = document.getElementById('speed-button');
    speedOptions?.querySelectorAll('option').forEach(option => { option.disabled = !observer && Number(option.value) > 8; });

    this.renderResources();
    this.renderSelection();
    this.renderCommands();
    this.updateResources();
    this.updateAchievementBadge(game.achievements);
  }

  initObserverPanelDrag(){
    const panel=this.observerPanel,handle=document.getElementById('observer-panel-drag-handle');
    if(!panel||!handle||handle.dataset.dragReady)return;
    handle.dataset.dragReady='1';
    const stage=panel.closest('.game-stage');
    try{const saved=JSON.parse(localStorage.getItem('h1333-observer-panel-position')||'null');if(saved&&Number.isFinite(saved.x)&&Number.isFinite(saved.y)){panel.style.left=`${saved.x}px`;panel.style.top=`${saved.y}px`;panel.style.right='auto';panel.style.bottom='auto';}}catch{}
    let drag=null;
    handle.addEventListener('pointerdown',event=>{
      if(event.target.closest('button,select,input,a'))return;
      const rect=panel.getBoundingClientRect(),bounds=stage.getBoundingClientRect();
      drag={id:event.pointerId,dx:event.clientX-rect.left,dy:event.clientY-rect.top,bounds};
      panel.style.left=`${rect.left-bounds.left}px`;panel.style.top=`${rect.top-bounds.top}px`;panel.style.right='auto';panel.style.bottom='auto';
      handle.setPointerCapture?.(event.pointerId);event.preventDefault();
    });
    handle.addEventListener('pointermove',event=>{
      if(!drag||event.pointerId!==drag.id)return;
      const maxX=Math.max(0,drag.bounds.width-panel.offsetWidth),maxY=Math.max(0,drag.bounds.height-panel.offsetHeight);
      const x=Math.max(0,Math.min(maxX,event.clientX-drag.bounds.left-drag.dx));
      const y=Math.max(0,Math.min(maxY,event.clientY-drag.bounds.top-drag.dy));
      panel.style.left=`${x}px`;panel.style.top=`${y}px`;
    });
    const finish=event=>{if(!drag||event.pointerId!==drag.id)return;const x=parseFloat(panel.style.left)||0,y=parseFloat(panel.style.top)||0;try{localStorage.setItem('h1333-observer-panel-position',JSON.stringify({x,y}));}catch{}drag=null;};
    handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);
  }

  updateObserverPlayback(){const paused=!!this.game.paused;const button=document.getElementById('observer-pause');if(button){button.textContent=paused?'▶ Продолжить':'Ⅱ Пауза';button.setAttribute('aria-pressed',String(paused));}const state=document.getElementById('observer-pause-state');if(state)state.textContent=paused?'Симуляция остановлена':'Симуляция идёт';}

  toggleObserverDashboard(open) {
    this.observerDashboard?.classList.toggle('hidden', !open);
    this.observerDashboard?.setAttribute('aria-hidden', String(!open));
    if (open) this.updateObserverDashboard();
  }

  updateObserverDashboard() {
    if (!this.game.config.observerMode || !this.observerPanel) return;
    this.updateObserverPlayback();
    const activeIds = this.game.world.opponentFactions.filter(id => this.game.world.buildings.some(b => b.type === 'town' && b.factionId === id && b.hp > 0));
    const allUnits = this.game.world.units.filter(unit => unit.alive);
    const allBuildings = this.game.world.buildings.filter(building => building.hp > 0);
    const summary = document.getElementById('observer-summary');
    if (summary) summary.textContent = `Активны: ${activeIds.length}/${this.game.world.opponentFactions.length} · Юниты: ${allUnits.length} · Постройки: ${allBuildings.length}`;
    const list = document.getElementById('observer-rank-list');
    const compactList = document.getElementById('observer-compact-list');
    const sort = document.getElementById('observer-sort')?.value || 'score';
    const filter = document.getElementById('observer-filter')?.value || 'all';
    const query = (document.getElementById('observer-search')?.value || '').trim().toLocaleLowerCase('ru');
    let rows = activeIds.map(factionId => {
      const bot = this.game.world.opponentSettings.find(entry => entry.factionId === factionId);
      const factionUnits = allUnits.filter(unit => unit.factionId === factionId);
      const combat = factionUnits.filter(unit => unit.type !== 'worker' && UNITS[unit.type]?.role !== 'naval').length;
      const ships = factionUnits.filter(unit => UNITS[unit.type]?.role === 'naval').length;
      const buildings = allBuildings.filter(building => building.factionId === factionId);
      const score = this.game.scores.get(factionId)?.total || 0;
      const strategy = this.game.world.aiByFaction.get(factionId)?.strategy || 'economy';
      const power = combat * 1.2 + ships * 2.8 + buildings.length * 2 + 18;
      return { factionId, bot, combat, ships, buildings: buildings.length, score, power, strategy };
    });
    if (filter === 'military') rows = rows.filter(row => row.combat > 0);
    if (filter === 'economy') rows = rows.filter(row => ['economy','expansion'].includes(row.strategy));
    if (filter === 'naval') rows = rows.filter(row => row.ships > 0 || row.strategy === 'naval');
    if (query) rows = rows.filter(row => factionLabel(row.bot?.factionKey || baseFactionKey(row.factionId)).toLocaleLowerCase('ru').includes(query));
    rows.sort((a,b)=>sort==='name'?factionLabel(a.bot?.factionKey||a.factionId).localeCompare(factionLabel(b.bot?.factionKey||b.factionId),'ru'):sort==='power'?b.power-a.power:sort==='buildings'?b.buildings-a.buildings:b.score-a.score);
    const selectedId=this.selectedObserverFaction&&activeIds.includes(this.selectedObserverFaction)?this.selectedObserverFaction:(rows[0]?.factionId||activeIds[0]||null);
    if(selectedId)this.selectedObserverFaction=selectedId;
    if(compactList) compactList.innerHTML = rows.map((row,index)=>{
      const key=row.bot?.factionKey||baseFactionKey(row.factionId);
      const color=`#${(Number(row.bot?.color??0x778899)>>>0).toString(16).padStart(6,'0').slice(-6)}`;
      const name=`${row.bot?.botName||'Правитель'} · ${row.bot?.randomFaction?'Случайная · ':''}${factionLabel(key)}`;
      return `<button type="button" class="observer-compact-row ${row.factionId===selectedId?'selected':''}" data-observer-focus="${esc(row.factionId)}"><i style="--faction-color:${color}"></i><span class="observer-compact-name"><strong>${esc(name)}</strong><small>${({expansion:'Развитие',economy:'Экономика',military:'Армия',defense:'Оборона',diplomacy:'Дипломатия',naval:'Морская'})[row.strategy]||'Баланс'}</small></span><b>${fmt(row.score)}</b></button>`;
    }).join('') || '<div class="observer-empty">Нет активных цивилизаций.</div>';
    if (!list) {
      const selectedCompact=document.getElementById('observer-selected-detail');
      if(selectedCompact&&!selectedId)selectedCompact.textContent='Нет действующих цивилизаций для просмотра.';
      return;
    }
    list.innerHTML = rows.map((row,index)=>{
      const color=`#${(Number(row.bot?.color??0x778899)>>>0).toString(16).padStart(6,'0').slice(-6)}`;
      const difficulty=({easy:'Лёгкая',normal:'Средняя',hard:'Сложная',expert:'Эксперт'})[row.bot?.difficulty]||'Средняя';
      const key=row.bot?.factionKey||baseFactionKey(row.factionId),flag=FLAG_ASSETS[key]||'';
      const label=`${row.bot?.botName||'Правитель'} · ${row.bot?.randomFaction?'Случайная фракция · ':''}${factionLabel(key)}`,strategyLabel=({expansion:'Экспансия',economy:'Экономика',military:'Военная',defense:'Оборона',diplomacy:'Дипломатия',naval:'Морская'})[row.strategy]||'Сбалансированная';
      return `<button type="button" class="observer-rank-row" data-observer-focus="${esc(row.factionId)}"><span class="observer-rank-number">${index+1}</span><span class="observer-rank-color" style="background:${color}"></span>${flag?`<img src="${flag}" alt="" loading="lazy">`:''}<span class="observer-rank-name"><strong>${esc(label)}</strong><small>${difficulty} · ${strategyLabel}</small></span><span class="observer-rank-power"><b>${fmt(row.score)}</b><small>очков</small></span><span class="observer-rank-power"><b>${row.combat}</b><small>войск · ${row.ships} суд.</small></span><span class="observer-rank-power"><b>${row.buildings}</b><small>зданий</small></span></button>`;
    }).join('') || '<div class="observer-empty">Нет активных фракций, подходящих под фильтр.</div>';
    const detail=document.getElementById('observer-dashboard-summary');
    if(detail)detail.textContent=`Активно ${activeIds.length} из ${this.game.world.opponentFactions.length} цивилизаций · выбери строку, чтобы следить за столицей и открыть сведения`;
    const selectedBot=this.game.world.opponentSettings.find(entry=>entry.factionId===selectedId);
    const selectedUnits=allUnits.filter(unit=>unit.factionId===selectedId);
    const selectedBuildings=allBuildings.filter(building=>building.factionId===selectedId);
    const selectedScore=this.game.scores.get(selectedId)?.total||0;
    const selectedAI=this.game.world.aiByFaction.get(selectedId);
    const selectedStrategy=({expansion:'Экспансия',economy:'Экономика',military:'Военная',defense:'Оборона',diplomacy:'Дипломатия',naval:'Морская'})[selectedAI?.strategy]||'Развитие';
    const selectedName=`${selectedBot?.botName||'Правитель'} · ${factionLabel(selectedBot?.factionKey||baseFactionKey(selectedId||''))}`;
    const selectedStock=selectedId?this.game.world.getAIStock(selectedId)||{}:{};
    const countBy=(items,keyFn)=>{const counts=new Map();for(const item of items){const key=keyFn(item);counts.set(key,(counts.get(key)||0)+1);}return [...counts.entries()].sort((a,b)=>b[1]-a[1]);};
    const unitCounts=countBy(selectedUnits,unit=>unit.type);
    const buildingCounts=countBy(selectedBuildings,building=>building.type);
    const resourceCounts=Object.entries(RESOURCES).map(([key,def])=>({label:def.label||key,value:Math.floor(Number(selectedStock[key])||0)})).sort((a,b)=>b.value-a.value);
    const unitLines=unitCounts.map(([type,count])=>`<li><span>${esc(UNITS[type]?.name||type)} · ${selectedUnits.length?Math.round(count/selectedUnits.length*100):0}%</span><b>${count}</b></li>`).join('')||'<li><span>Нет юнитов</span><b>0</b></li>';
    const buildingLines=buildingCounts.map(([type,count])=>`<li><span>${esc(BUILDINGS[type]?.name||type)}</span><b>${count}</b></li>`).join('')||'<li><span>Нет зданий</span><b>0</b></li>';
    const resourceLines=resourceCounts.map(item=>`<li><span>${esc(item.label)}</span><b>${fmt(item.value)}</b></li>`).join('')||'<li><span>Ресурсов нет</span><b>0</b></li>';
    const selectedWorkers=selectedUnits.filter(unit=>unit.type==='worker').length;
    const selectedCombat=selectedUnits.length-selectedWorkers;
    const detailHtml=selectedId?`<div class="observer-detail-head"><span class="observer-detail-flag"><img src="${FLAG_ASSETS[selectedBot?.factionKey]||''}" alt=""></span><div><small>ВЫБРАННАЯ ЦИВИЛИЗАЦИЯ</small><strong>${esc(selectedName)}</strong><span>${selectedBot?.difficulty==='expert'?'Эксперт':selectedBot?.difficulty==='hard'?'Сложная':selectedBot?.difficulty==='easy'?'Лёгкая':'Средняя'} · ${selectedStrategy}${selectedBot?.randomAI?' · случайный ИИ':''}</span></div></div><div class="observer-detail-stats"><div><b>${fmt(selectedScore)}</b><small>очков</small></div><div><b>${selectedUnits.length}</b><small>юнитов</small></div><div><b>${selectedBuildings.length}</b><small>построек</small></div><div><b>${selectedWorkers}</b><small>рабочих</small></div><div><b>${selectedCombat}</b><small>бойцов</small></div><div><b>${selectedBuildings.filter(building=>['wall','gate','tower','castle'].includes(building.type)).length}</b><small>укреплений</small></div></div><div class="observer-detail-columns"><section><h3>ЮНИТЫ ПО ТИПАМ</h3><ul>${unitLines}</ul></section><section><h3>ЗДАНИЯ ПО ТИПАМ</h3><ul>${buildingLines}</ul></section><section><h3>РЕСУРСЫ</h3><ul>${resourceLines}</ul></section></div><p>${esc(selectedAI?.personality?.label||selectedAI?.personality?.name||'Самостоятельная стратегия')}. Камера закреплена за столицей этой фракции.</p><button type="button" class="observer-focus-button" data-observer-focus="${esc(selectedId)}">⌖ Следить за столицей</button>`:'<div class="observer-detail-empty">Нет действующих цивилизаций для просмотра.</div>';
    const card=document.getElementById('observer-detail-card');if(card)card.innerHTML=detailHtml;
    const compact=document.getElementById('observer-selected-detail');if(compact)compact.textContent=selectedId?`Сейчас выбрана: ${selectedName} · ${selectedStrategy} · ${fmt(selectedScore)} очков`:'Активных фракций пока нет.';
    this.observerDashboard?.querySelectorAll('[data-observer-focus]')?.forEach(button=>button.classList.toggle('selected',button.dataset.observerFocus===selectedId));
  }

  toggleScoreboard(open) {
    this.scoreboardOverlay?.classList.toggle('hidden', !open);
    this.scoreboardOverlay?.setAttribute('aria-hidden', String(!open));
    if (open) this.updateScoreboard();
  }

  updateScoreboard() {
    const host=document.getElementById('scoreboard-list'); if(!host)return;
    const ids=[...(this.game.playerFaction?[this.game.playerFaction]:[]),...this.game.world.opponentFactions];
    const ranked=rankScoreLedger(this.game.scores,ids);
    host.innerHTML=ranked.map((row,index)=>{
      const bot=this.game.world.opponentSettings.find(entry=>entry.factionId===row.factionId);
      const player=row.factionId===this.game.playerFaction;
      const key=player?this.game.playerFaction:(bot?.factionKey||baseFactionKey(row.factionId));
      const positive=Object.entries(row.breakdown||{}).filter(([,value])=>value>0).sort((a,b)=>b[1]-a[1]).slice(0,3);
      const negative=Object.entries(row.breakdown||{}).filter(([,value])=>value<0).sort((a,b)=>a[1]-b[1]).slice(0,2);
      const recent=(row.events||[]).slice(-3).reverse().map(item=>`${esc(item.label)} <b class="${item.delta>=0?'score-plus':'score-minus'}">${item.delta>=0?'+':''}${item.delta}</b>`).join(' · ');
      return `<article class="score-row ${player?'score-player':''}"><div class="score-rank">${index+1}</div><div class="score-faction"><strong>${esc(factionLabel(key))}${player?' · Игрок':' · ИИ'}</strong><small>${positive.map(([event,value])=>`${esc(SCORE_EVENTS[event]?.label||event)} +${value}`).join(' · ')||'Пока нет наград'}${negative.length?` · ${negative.map(([event,value])=>`${esc(SCORE_EVENTS[event]?.label||event)} ${value}`).join(' · ')}`:''}</small><small class="score-recent">${recent||'История действий появится во время матча'}</small></div><div class="score-total">${fmt(row.total)}<small>очков</small></div></article>`;
    }).join('')||'<p class="observer-empty">Стороны пока не набрали очков.</p>';
    const summary=document.getElementById('score-summary'); if(summary)summary.textContent=`Суммарно: ${fmt(ranked.reduce((sum,row)=>sum+row.total,0))} · начисление за развитие, исследование, бой и территорию; штрафы за потери и долгую остановку`;
  }

  setStatus(message) { if (this.status) this.status.textContent = message; }

  toast(message) {
    if (!this.toastStack || this.game.config.observerMode) return;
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
        <div class="resource observer-resource"><span class="resource-icon">⚑</span><span class="resource-info"><strong id="observer-ai-alive">0/0</strong><small>Фракции</small></span></div>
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
      set('observer-ai-alive', `${alive}/${this.game.world.opponentFactions.length}`);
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
      this.selection.innerHTML = this.game.config.observerMode
        ? '<div class="selection-empty"><div class="selection-emblem">◉</div><div><strong>Наблюдение за ИИ</strong><span>Выберите любой отряд или постройку</span></div></div>'
        : '<div class="selection-empty"><div class="selection-emblem">✥</div><div><strong>Ничего не выбрано</strong><span>Выберите юнита или группу в списке</span></div></div>';
      return;
    }
    const units = list.filter(entity => this.game.world.units.includes(entity));
    if (list.length > 1) {
      const hp = units.reduce((sum, unit) => sum + unit.hp, 0);
      const max = units.reduce((sum, unit) => sum + unit.maxHp, 0);
      const workers = units.filter(unit => unit.type === 'worker').length;
      const combat = units.filter(unit => unit.type !== 'worker');
      const taskCounts = units.reduce((counts, unit) => { counts[unit.order?.type || 'idle'] = (counts[unit.order?.type || 'idle'] || 0) + 1; return counts; }, {});
      const taskText = Object.entries(taskCounts).map(([key, count]) => `${this.taskName(key)}: ${count}`).join(' · ');
      const roster = units.slice(0, 72).map(unit => {
        const def = UNITS[unit.type]; const pct = Math.max(0, Math.round(unit.hp / unit.maxHp * 100));
        const group = unit.squadId ? this.game.armyGroups.get(unit.squadId)?.name : '';
        return `<button class="selected-unit-chip" type="button" data-roster-select="${esc(unit.id)}" title="${esc(def.name)}${group ? ` · ${esc(group)}` : ''}"><img src="${UNIT_ICON_ASSETS[unit.type] || ''}" alt=""><span>${esc(unit.name || def.name)}</span><i style="--unit-hp:${pct}%"></i></button>`;
      }).join('');
      this.selection.innerHTML = `<div class="selection-summary"><div class="selected-card"><div class="selected-portrait"><img src="${UNIT_ICON_ASSETS.swordsman}" alt="Группа"></div><div class="selected-details"><h3>Выбрано: ${list.length}</h3><div class="role">${units.length} юнитов · ${combat.length} бойцов · ${workers} крестьян</div><div class="statline"><i style="width:${max ? hp / max * 100 : 100}%"></i></div><div class="stat-caption"><span>Суммарное здоровье</span><span>${Math.ceil(hp)} / ${max}</span></div><div class="role">${taskText}</div></div></div>${roster ? `<div class="selected-unit-roster" aria-label="Список выбранных юнитов">${roster}</div>` : ''}</div>`;
      return;
    }
    const entity = list[0];
    if (this.game.world.units.includes(entity)) {
      const def = UNITS[entity.type];
      const hp = Math.max(0, entity.hp / entity.maxHp * 100);
      const task = this.taskDescription(entity);
      const group = entity.squadId ? this.game.armyGroups.get(entity.squadId) : null;
      const company = group?.parentId ? this.game.armyGroups.get(group.parentId) : null;
      const legion = company?.parentId ? this.game.armyGroups.get(company.parentId) : null;
      const scopes = entity.type !== 'worker' && group ? `<div class="selection-scope-bar"><span>Выбрать:</span><button data-selection-scope="unit" data-unit-id="${esc(entity.id)}" class="active">Боец</button><button data-selection-scope="squad" data-unit-id="${esc(entity.id)}">Отделение (${this.game.getArmyGroupUnitIds(group.id).length})</button>${company ? `<button data-selection-scope="company" data-unit-id="${esc(entity.id)}">Рота (${this.game.getArmyGroupUnitIds(company.id).length})</button>` : ''}${legion ? `<button data-selection-scope="legion" data-unit-id="${esc(entity.id)}">Легион (${this.game.getArmyGroupUnitIds(legion.id).length})</button>` : ''}</div>` : '';
      this.selection.innerHTML = `<div class="selected-card"><div class="selected-portrait">${this.iconMarkup(UNIT_ICON_ASSETS[entity.type], def.icon, def.name)}</div><div class="selected-details"><h3>${esc(entity.name || def.name)}${entity.isOfficer ? ' · Офицер' : ''}</h3><div class="role">${def.name} · ${factionName(entity)} · ${task}</div><div class="statline"><i style="width:${hp}%"></i></div><div class="stat-caption"><span>Здоровье</span><span>${Math.max(0, Math.ceil(entity.hp))} / ${entity.maxHp}</span></div><div class="role">Опыт: ${Math.floor(entity.experience || 0)} · Мораль: ${Math.floor(entity.morale ?? 100)} · Броня: ${ARMOR_TIERS[entity.armorTier||'clothing']?.label||'Одежда'}${group ? ` · ${esc(group.name)}` : ''}</div></div></div>${scopes}`;
      return;
    }
    const def = BUILDINGS[entity.type];
    const ratio = Math.max(0, entity.hp / entity.maxHp * 100);
    const progress = Math.floor((entity.progress || 0) * 100);
    const state = entity.complete ? ({ normal:'Действует', damaged:'Повреждено', burning:'Горит', besieged:'Осаждено' }[entity.condition] || 'Действует') : `Строительство · ${progress}%`;
    const builders = entity.complete ? 0 : this.game.world.units.filter(unit => unit.order?.type === 'build' && unit.order.target === entity).length;
    const detail = entity.type === 'town' ? ` · ${TOWN_SPECIALIZATIONS[entity.specialization||'balanced']?.label||'Смешанный город'}` : '';
    const tier = entity.upgraded ? ' · Каменное здание' : '';
    this.selection.innerHTML = `<div class="selected-card"><div class="selected-portrait">${this.iconMarkup(BUILDING_ICON_ASSETS[entity.type], def.icon, def.name)}</div><div class="selected-details"><h3>${getFactionBuildingName(entity.factionId,entity.type)}</h3><div class="role">${factionName(entity)} · ${state}${esc(detail)}${tier}</div><div class="statline"><i style="width:${entity.complete ? ratio : progress}%"></i></div><div class="stat-caption"><span>${entity.complete ? 'Прочность' : `Рабочих: ${builders}`}</span><span>${entity.complete ? `${Math.ceil(entity.hp)} / ${entity.maxHp}` : `${progress}%`}</span></div>${!entity.complete ? `<div class="construction-progress"><i style="width:${progress}%"></i></div>` : ''}</div></div>`;
  }

  toggleResearch(open = true) {
    if (!this.researchOverlay) return;
    this.researchOverlay.classList.toggle('hidden', !open);
    this.researchOverlay.setAttribute('aria-hidden', String(!open));
    if (open) this.renderResearch();
  }
  renderResearchProgress() {
    if (this.researchOverlay && !this.researchOverlay.classList.contains('hidden')) this.renderResearch();
  }
  renderResearch() {
    const summary = document.getElementById('research-summary');
    const activeHost = document.getElementById('research-active');
    const list = document.getElementById('research-list');
    if (!list || this.game.config.observerMode) return;
    const state = this.game.researchStates.get(this.game.playerFaction);
    const instituteCount = this.game.getInstituteCount();
    const hasEnvoy = this.game.world.buildings.some(b => b.factionId === this.game.playerFaction && b.complete && b.type === 'institute');
    if (summary) summary.textContent = instituteCount ? `Институтов: ${instituteCount} · Активных исследований: ${state?.active.length || 0}/${instituteCount} · Завершено: ${state?.completed.length || 0}` : 'Постройте Институт. Каждое здание позволяет вести одно исследование.';
    if (activeHost) activeHost.innerHTML = (state?.active || []).map(item => {
      const tech = TECHNOLOGIES[item.techId]; if (!tech) return '';
      const pct = Math.min(100, Math.round(item.progress / item.duration * 100));
      return `<div class="research-active-row"><span>${tech.icon} ${esc(tech.name)}</span><b>${pct}%</b><i><b style="width:${pct}%"></b></i></div>`;
    }).join('');
    list.innerHTML = Object.values(TECHNOLOGIES).map(tech => {
      const complete = state?.completed.includes(tech.id);
      const active = state?.active.find(item => item.techId === tech.id);
      const gate = canStartResearch(state, tech.id, this.game.resources, instituteCount);
      const cost = Object.entries(tech.cost).map(([key, value]) => `${value} ${{food:'🌾',wood:'🪵',stone:'🪨',gold:'🪙'}[key] || key}`).join(' · ');
      const status = complete ? 'Изучено' : active ? `Изучается · ${Math.round(active.progress/active.duration*100)}%` : gate.ok ? `Стоимость: ${cost}` : gate.reason;
      return `<article class="research-card ${complete?'is-complete':''} ${active?'is-active':''}"><div class="research-card-top"><span class="research-icon">${tech.icon}</span><span class="research-category">${esc(tech.category)}</span></div><strong>${esc(tech.name)}</strong><p>${esc(tech.description)}</p><small>${esc(status)}</small><button type="button" data-research-start="${tech.id}" ${!gate.ok || complete || active ? 'disabled' : ''}>${complete?'Открыто':active?'Исследуется':'Начать'}</button></article>`;
    }).join('');
  }
  toggleDiplomacy(open = true) {
    if (!this.diplomacyOverlay) return;
    this.diplomacyOverlay.classList.toggle('hidden', !open);
    this.diplomacyOverlay.setAttribute('aria-hidden', String(!open));
    if (open) this.renderDiplomacy();
  }
  renderDiplomacy() {
    const list = document.getElementById('diplomacy-list');
    const prisonersHost = document.getElementById('prisoners-list');
    if (!list || this.game.config.observerMode) return;
    const factionId = this.game.playerFaction;
    const hasEnvoy = this.game.world.buildings.some(b => b.factionId === factionId && b.complete && ['diplomacy','pigeonPost'].includes(b.type));
    const hasPigeonPost = this.game.world.buildings.some(b => b.factionId === factionId && b.type === 'pigeonPost' && b.complete);
    list.innerHTML = this.game.world.opponentFactions.map(id => {
      const pair = getDiplomacyPair(this.game.diplomacy, factionId, id);
      const faction = this.game.world.opponentSettings.find(item => item.factionId === id);
      const status = getDiplomacyStatusLabel(pair.status);
      const actions = pair.status === 'war' ? ['truce','trade'] : pair.status === 'truce' ? ['trade','war'] : pair.status === 'trade' ? ['alliance','war'] : pair.status === 'alliance' ? ['vassal','war'] : ['war'];
      const labels = { truce:'Перемирие · 20 золота', trade:'Торговля · 35 золота', alliance:'Союз · 85 золота', vassal:'Вассалитет · 160 золота', war:'Объявить войну' };
      const supportButton = pair.status === 'alliance' ? `<button type="button" data-faction="${esc(id)}" data-pigeon-message="reinforcements" ${!hasPigeonPost?'disabled':''}>Запросить подкрепление</button>` : '';
      return `<article class="diplomacy-row"><span class="diplomacy-color" style="background:#${(Number(faction?.color||0x788899)>>>0).toString(16).padStart(6,'0')}"></span><div class="diplomacy-main"><strong>${esc(FACTIONS[faction?.factionKey||baseFactionKey(id)]?.name||id)}</strong><small>${esc(status)} · Отношения ${Math.round(pair.relation)}</small></div><div class="diplomacy-actions">${actions.map(action=>`<button type="button" data-faction="${esc(id)}" data-diplomacy-action="${action}" ${!hasEnvoy?'disabled':''}>${labels[action]}</button>`).join('')}${supportButton}</div></article>`;
    }).join('') || '<p>Нет других фракций.</p>';
    if (prisonersHost) prisonersHost.innerHTML = this.game.prisoners.map(prisoner => `<div class="prisoner-row"><span><strong>${esc(prisoner.name)}</strong><small>${esc(UNITS[prisoner.type]?.name||prisoner.type)} · ${esc(FACTIONS[baseFactionKey(prisoner.factionId)]?.name||prisoner.factionId)}</small></span><button data-prisoner-action="recruit" data-prisoner-id="${esc(prisoner.id)}">В армию</button><button data-prisoner-action="worker" data-prisoner-id="${esc(prisoner.id)}">В рабочие</button><button data-prisoner-action="release" data-prisoner-id="${esc(prisoner.id)}">Освободить</button></div>`).join('') || '<p class="muted">Пленных нет.</p>';
  }

  renderArmyRoster() {
    if (!this.armyManagerRoster) return;
    const units = this.game.world.units.filter(unit => unit.faction === 'player' && unit.type !== 'worker' && unit.alive !== false).sort((a,b) => (a.type || '').localeCompare(b.type || '') || String(a.id).localeCompare(String(b.id)));
    const marked = units.filter(unit => this.game.armyDraftSelection.has(unit.id)).length;
    const combatSelected = this.game.selectedCombatUnits().length;
    if (this.armyManagerSummary) this.armyManagerSummary.textContent = `Боевых юнитов: ${units.length} · отмечено: ${marked} · в текущем выделении: ${combatSelected}`;
    this.armyManagerRoster.innerHTML = units.map(unit => {
      const def = UNITS[unit.type] || { name: unit.type || 'Боец', icon: '⚔' };
      const pct = Math.max(0, Math.min(100, Math.round((unit.hp || 0) / Math.max(1, unit.maxHp || 1) * 100)));
      const squad = unit.squadId ? this.game.armyGroups.get(unit.squadId) : null;
      const company = squad?.parentId ? this.game.armyGroups.get(squad.parentId) : null;
      const legion = company?.parentId ? this.game.armyGroups.get(company.parentId) : null;
      const hierarchy = [squad?.name, company?.name, legion?.name].filter(Boolean).join(' › ') || 'Без отделения';
      const checked = this.game.armyDraftSelection.has(unit.id);
      return `<label class="army-roster-row ${checked ? 'marked' : ''}"><input type="checkbox" data-army-draft-unit="${esc(unit.id)}" ${checked ? 'checked' : ''}><img src="${UNIT_ICON_ASSETS[unit.type] || ''}" alt=""><span class="army-roster-main"><strong>${esc(unit.name || def.name)}${unit.isOfficer ? ' · Офицер' : ''}</strong><small>${esc(def.name)} · ${esc(hierarchy)}</small><i><b style="width:${pct}%"></b></i></span><span class="army-roster-hp">${Math.ceil(unit.hp || 0)} HP</span></label>`;
    }).join('') || '<div class="army-roster-empty">Бойцов пока нет. Постройте казармы и обучите войска.</div>';
  }

  renderArmyOrganization() {
    const groups = [...this.game.armyGroups.values()].sort((a,b) => ({legion:0,company:1,squad:2}[a.level]-{legion:0,company:1,squad:2}[b.level]) || a.name.localeCompare(b.name, 'ru'));
    const selectedCombat = this.game.selectedCombatUnits().length;
    const markedSquads = [...this.game.armyGroupSelection].filter(id => this.game.armyGroups.get(id)?.level === 'squad').length;
    const markedCompanies = [...this.game.armyGroupSelection].filter(id => this.game.armyGroups.get(id)?.level === 'company').length;
    const rows = groups.map(group => {
      const count = this.game.getArmyGroupUnitIds(group.id).length;
      const level = { squad: 'ОТД.', company: 'РОТА', legion: 'ЛЕГИОН' }[group.level];
      const marked = this.game.armyGroupSelection.has(group.id);
      const depth = group.level === 'legion' ? 0 : group.parentId ? (this.game.armyGroups.get(group.parentId)?.level === 'legion' ? 2 : 1) : 0;
      const formationName = ({ line: 'Линия', column: 'Колонна', wedge: 'Клин', square: 'Каре' })[group.formation] || 'Линия';
      return `<div class="army-org-row" style="--group-depth:${depth}"><label class="army-org-mark" title="Отметить для объединения"><input type="checkbox" data-army-group-mark="${esc(group.id)}" ${marked ? 'checked' : ''}></label><button class="army-org-select" data-action="army-group-select" data-arg="${esc(group.id)}"><b>${group.emblem || '⚔'}</b><span><strong>${esc(group.name)}</strong><small>${level} · ${count} бойц. · ${formationName}</small></span></button><button class="army-org-mini" data-action="army-group-add-selection" data-arg="${esc(group.id)}" title="Добавить выбранных бойцов" ${group.level === 'squad' && selectedCombat ? '' : 'disabled'}>＋</button><button class="army-org-mini" data-action="army-group-formation" data-arg="${esc(group.id)}" title="Сменить построение">▥</button><button class="army-org-mini" data-action="army-group-rename" data-arg="${esc(group.id)}" title="Переименовать">✎</button><button class="army-org-mini danger" data-action="army-group-disband" data-arg="${esc(group.id)}" title="Расформировать">×</button></div>`;
    }).join('');
    return `<section class="army-org-panel"><div class="army-org-heading"><strong>Организация армии</strong><button data-action="army-panel-toggle" type="button">${this.game.armyPanelOpen ? 'Закрыть штаб' : 'Открыть штаб'}</button></div>${this.game.armyPanelOpen ? `<div class="army-org-actions"><button data-action="army-group-create-squad" ${selectedCombat ? '' : 'disabled'}>＋ Отделение</button><button data-action="army-group-create-company" ${markedSquads >= 2 ? '' : 'disabled'}>＋ Рота (${markedSquads}/2)</button><button data-action="army-group-create-legion" ${markedCompanies >= 2 ? '' : 'disabled'}>＋ Легион (${markedCompanies}/2)</button><button data-action="army-group-remove-selection" ${selectedCombat ? '' : 'disabled'}>Вывести</button></div><div class="army-org-list">${rows || '<span class="army-org-empty">Создайте отделение из выбранных бойцов.</span>'}</div><small class="army-org-help">Отметьте 2+ отделения для роты или 2+ роты для легиона. Нажмите на строку, чтобы выбрать весь состав.</small>` : ''}</section>`;
  }

  taskDescription(entity) {
    const type = entity.order?.type || 'idle';
    if (type === 'deliver' && entity.carrying) return `Несёт: ${({wood:'древесину',stone:'камень',gold:'золото',iron:'железо',coal:'уголь',food:'пищу'})[entity.carrying.kind]||'ресурс'} · ${Math.floor(entity.carrying.amount)}`;
    if (type === 'gather' && entity.order?.target) {
      const names = { wood: 'древесина', stone: 'камень', gold: 'золото', food: 'пища' };
      return `Добывает: ${names[entity.order.target.kind] || 'ресурс'}`;
    }
    if (type === 'farm' && entity.order?.target) return `Ферма: ${BUILDINGS[entity.order.target.type]?.name || 'хозяйство'}`;
    if (type === 'build' && entity.order?.target) return `Строит: ${BUILDINGS[entity.order.target.type]?.name || 'постройку'}`;
    return this.taskName(type);
  }

  taskName(type) {
    return ({ gather: 'Добыча', deliver: 'Доставка ресурсов', move: 'Перемещение', attack: 'Бой', attackMove: 'Атака-марш', patrol: 'Патруль', build: 'Строительство', farm: 'Ферма', flatten: 'Разравнивание', idle: 'Ожидание' })[type] || 'Ожидание';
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
      if (this.armyOrgHost) this.armyOrgHost.innerHTML = '';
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
      html += `<div class="build-catalog-grid">${types.map(type => { const def = BUILDINGS[type]; return this.button(def.icon, getFactionBuildingName(this.game.playerFaction, type), this.costText(this.game.getBuildingCost(type)), 'build', type, this.game.canAfford(this.game.getBuildingCost(type))); }).join('')}</div>`;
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
      this.commandTitle.textContent = getFactionBuildingName(building.factionKey || building.factionId, building.type);
      if (building.faction === 'player' && building.complete) {
        const trainMap = {
          town: ['worker'],
          barracks: ['militia', 'swordsman', 'spearman', 'heavyInfantry', 'shieldbearer'],
          archery: ['archer', 'crossbowman'],
          recruitment: ['militia'],
          stable: ['lightCavalry', 'heavyCavalry', 'horseArcher'],
          cavalry: ['lightCavalry', 'heavyCavalry', 'horseArcher'],
          temple: ['monk', 'musician'],
          infirmary: ['medic'],
          workshop: ['catapult', 'ballista', 'trebuchet', 'batteringRam'],
          port: ['tradeShip','transportShip'], shipyard: ['tradeShip','transportShip','warGalley']
        };
        for (const type of trainMap[building.type] || []) {
          const def = UNITS[type];
          const unitCost = this.game.getUnitCost(type);
          const enough = this.game.canAfford(unitCost) && this.game.population() + this.game.populationInQueue() + (def.population || 1) <= this.game.populationCap();
          html += this.button(def.icon, def.name, `${this.costText(unitCost)} · ${def.trainTime || 12}с`, 'train', type, enough);
        }
        if (building.queue.length) {
          const queue = building.queue[0];
          const total = queue.total || UNITS[queue.type]?.trainTime || 12;
          const progress = Math.max(0, Math.min(100, (1 - queue.left / total) * 100));
          html += `<div class="queue-progress-card"><div><strong>Очередь · ${building.queue.length}</strong><span>${UNITS[queue.type]?.name || queue.type} · ${Math.ceil(queue.left)} сек.</span></div><div class="queue-progress"><i style="width:${progress}%"></i></div><button data-action="train-cancel">Отменить набор</button></div>`;
        }
        if (building.type === 'farm') {
          const cycle = building.farmCycle || { crop: building.cropType || 'wheat', phase: 'fallow', growProgress: 0 };
          const phaseLabel = ({ fallow: 'Ожидание рабочих', sowing: 'Посев', growing: 'Рост', ripe: 'Готово к сбору' })[cycle.phase] || 'Поле';
          const crop = FARM_CROPS[cycle.crop] || FARM_CROPS.wheat;
          html += `<section class="town-specialization-card"><strong>Поле · ${esc(crop.label)}</strong><small>Стадия: ${phaseLabel}${cycle.phase === 'growing' ? ` · ${Math.min(100, Math.round(cycle.growProgress / crop.growSeconds * 100))}%` : ''}</small><div class="town-specialization-grid">${Object.entries(FARM_CROPS).map(([key, value]) => `<button data-action="farm-crop" data-arg="${key}" class="${cycle.crop === key ? 'active' : ''}" ${cycle.phase !== 'fallow' ? 'disabled' : ''}>${esc(value.label)}</button>`).join('')}</div><small>Рабочие проводят посев и сбор. Сезон влияет на длительность и урожай.</small></section>`;
        }
        if (building.type === 'town') {
          html += `<section class="town-specialization-card"><strong>Специализация города</strong><div class="town-specialization-grid">${Object.entries(TOWN_SPECIALIZATIONS).filter(([key])=>key!=='balanced').map(([key,value])=>`<button data-action="town-specialization" data-arg="${key}" class="${(building.specialization||'balanced')===key?'active':''}" title="${esc(value.description)}">${esc(value.label)}</button>`).join('')}</div><small>${esc(TOWN_SPECIALIZATIONS[building.specialization||'balanced']?.description||'')}</small></section>`;
          html += this.button('⌖', 'К центру', 'F1', 'select-town', '', true);
        }
        if (building.factionId === this.game.playerFaction && ['farm','livestock','fishingHut','herbGarden','saltworks','slaughterhouse','mine','quarry','sawmill'].includes(building.type)) {
          const assigned=this.game.world.units.filter(unit=>unit.alive&&unit.factionId===building.factionId&&unit.type==='worker'&&unit.order?.type==='farm'&&unit.order.target===building).length;
          const nearbyAvailable=this.game.world.units.filter(unit=>unit.alive&&unit.factionId===building.factionId&&unit.type==='worker'&&!unit.carrying?.amount&&['idle','gather','farm'].includes(unit.order?.type||'idle')).length;
          html += this.button('♟', `Назначить рабочих · ${assigned}`, `Назначить до ${building.type==='farm'?4:3} ближайших свободных крестьян · доступно ${nearbyAvailable}`, 'assign-building-workers', '', nearbyAvailable>0 || assigned>0);
        }
        if (building.type === 'infirmary') html += this.button(building.quarantine ? '🟢' : '🚧', building.quarantine ? 'Снять карантин' : 'Ввести карантин', 'Изоляция больных и снижение распространения', 'toggle-quarantine', '', true);
        if (building.type === 'market') {
          const tradeGoods=['wood','stone','iron','coal','grain','meat','fish','vegetables','salt','leather'];
          html += `<section class="market-trade-card"><strong>Торговля · 20 ед.</strong><div class="market-trade-grid">${tradeGoods.map(key=>{const price=dynamicMarketPrice(this.game.resources,key);const have=this.game.resources[key]||0;return `<div><span>${esc(RESOURCES[key]?.label||key)} · ${price} зол./ед.</span><button data-action="market-buy" data-arg="${key}" ${this.game.resources.gold>=Math.ceil(price*20)?'':'disabled'}>Купить</button><button data-action="market-sell" data-arg="${key}" ${have>=20?'':'disabled'}>Продать</button></div>`;}).join('')}</div></section>`;
        }
        if (building.factionId === this.game.playerFaction && canUpgradeBuilding(building)) html += this.button('🧱', 'Улучшить до камня', '45 дерева · 55 камня · 14 золота', 'upgrade-building', '', this.game.canAfford({wood:45,stone:55,gold:14}));
        if (building.upgrade) html += `<div class="queue-progress-card"><div><strong>Каменное улучшение</strong><span>${Math.round(building.upgrade.progress*100)}% · нужны рабочие рядом</span></div><div class="queue-progress"><i style="width:${Math.round(building.upgrade.progress*100)}%"></i></div></div>`;
      }
      if (building.factionId === this.game.playerFaction) html += this.button('↻', 'Повернуть здание', '90° по часовой стрелке', 'rotate-building', '', true);
      if (building.factionId === this.game.playerFaction && building.hp < building.maxHp * .99 && building.complete) html += this.button('🔨', 'Ремонтировать', 'Дерево', 'repair-building', '', true);
      const conditionLabel = ({ normal:'Состояние: исправно', damaged:'Состояние: повреждено', burning:'Состояние: горит', besieged:'Состояние: осаждено', destroyed:'Разрушено' })[building.condition] || '';
      if (conditionLabel) html += `<div class="building-condition-note">${conditionLabel}</div>`;
      html += this.button('◎', 'К постройке', 'K', 'focus', '', true);
    } else if (list.some(entity => this.game.world.units.includes(entity))) {
      const units = list.filter(entity => this.game.world.units.includes(entity));
      const canCommand = units.length && units.every(entity => entity.faction === 'player');
      this.commandTitle.textContent = canCommand ? (units.length > 1 ? `Армия · ${units.length}` : 'Приказы') : 'Сведения о подразделении';
      if (canCommand) {
        const combatCount = units.filter(unit => unit.type !== 'worker').length;
        const workerCount = units.filter(unit => unit.type === 'worker').length;
        const transports = units.filter(unit=>unit.type==='transportShip');
        if(transports.length){const aboard=transports.reduce((sum,ship)=>sum+(ship.passengers?.length||0),0);html+=this.button('⚓','Погрузить рядом стоящих','Вместимость 6 на корабль','transport-load','',transports.some(ship=>(ship.passengers?.length||0)<(UNITS.transportShip.capacity||6)));if(aboard)html+=this.button('↗',`Высадить пассажиров · ${aboard}`,'Найти ближайший берег','transport-unload','',true);}
        if (list.some(entity => this.game.world.buildings.includes(entity) && entity.type === 'officerAcademy' && entity.complete) && units.some(unit => unit.type !== 'worker' && !unit.isOfficer)) html += this.button('🎖️', 'Повысить офицера', '50 золота', 'promote-officer', '', this.game.resources.gold >= 50);
        html += `<div class="army-command-meta"><span>Построение: ${this.game.formation}</span><button data-action="formation">Сменить · Q</button><span>Тактика: ${this.game.stance}</span><button data-action="stance">Сменить · C</button></div>`;
        if (combatCount && this.game.world.buildings.some(building => building.factionId === this.game.playerFaction && building.type === 'smithy' && building.complete)) {
          html += `<section class="town-specialization-card"><strong>Броня · Кузница</strong><div class="town-specialization-grid">${Object.entries(ARMOR_TIERS).filter(([key])=>key!=='clothing').map(([key,value])=>this.button('🛡', value.label, this.costText(Object.fromEntries(Object.entries(value.cost).map(([res,amt])=>[res,amt*units.filter(unit=>unit.type!=='worker'&&canUpgradeArmor(unit,key)).length]))), 'armor-upgrade', key, units.some(unit=>unit.type!=='worker'&&canUpgradeArmor(unit,key)) && this.game.canAfford(Object.fromEntries(Object.entries(value.cost).map(([res,amt])=>[res,amt*units.filter(unit=>unit.type!=='worker'&&canUpgradeArmor(unit,key)).length]))))).join('')}</div><small>Броня повышает защиту без штрафа к скорости.</small></section>`;
        }
        html += `<div class="army-group-row"><span>ГРУППЫ</span>${[1,2,3,4,5,6,7,8,9].map(n=>`<button data-action="group-select" data-arg="${n}" title="Выбрать группу ${n}">${n}</button>`).join('')}<small>Ctrl+цифра — сохранить</small></div>`;
        html += this.button('➤', 'Переместить', 'ПКМ · M', 'move', '', true);
        if (combatCount) {
          html += this.button('⚔', 'Атака-марш', 'F', 'attack-move', '', true);
          html += this.button('⚑', 'Патруль', 'V', 'patrol', '', true);
          html += this.button('⏹', 'Остановить', 'X', 'stop', '', true);
          html += this.button('⚐', 'Удерживать', 'H', 'hold', '', true);
        }
        if (workerCount) {
          html += `<section class="gather-preference"><label>Что добывать<select data-gather-kind aria-label="Тип ресурса для добычи"><option value="any" ${this.game.gatherPreference==='any'?'selected':''}>Ближайший ресурс</option><option value="wood" ${this.game.gatherPreference==='wood'?'selected':''}>Дерево</option><option value="stone" ${this.game.gatherPreference==='stone'?'selected':''}>Камень</option><option value="food" ${this.game.gatherPreference==='food'?'selected':''}>Пища</option><option value="gold" ${this.game.gatherPreference==='gold'?'selected':''}>Золото</option><option value="iron" ${this.game.gatherPreference==='iron'?'selected':''}>Железо</option><option value="coal" ${this.game.gatherPreference==='coal'?'selected':''}>Уголь</option></select></label><button type="button" data-action="gather-selected">Начать добычу</button><small>Груз доставляется в городской центр или склад.</small></section>`;
          html += this.button('🌾', 'На ферму', 'P', 'farm', '', true);
          html += this.button('▱', 'Разровнять', 'L · ПКМ', 'flatten', '', true);
        }
        html += this.button('◎', 'К отряду', 'K', 'focus', '', true);
        }
    }
    this.commands.innerHTML = html;
    if (this.armyOrgHost) this.armyOrgHost.innerHTML = this.game.config.observerMode || this.showBuildCatalog ? '' : this.renderArmyOrganization();
    this.renderArmyRoster();
  }

  iconMarkup(path, fallback = '', alt = '') {
    return path ? `<img src="${path}" alt="${alt}" loading="lazy">` : `<span>${fallback}</span>`;
  }

  button(icon, name, cost, action, arg, enabled) {
    const asset = action === 'build' ? BUILDING_ICON_ASSETS[arg] : action === 'train' ? UNIT_ICON_ASSETS[arg] : ACTION_ICON_ASSETS[action];
    return `<button class="command-button" data-action="${action}" data-arg="${arg}" ${enabled ? '' : 'disabled'}><span class="cmd-icon">${this.iconMarkup(asset, icon, name)}</span><span class="cmd-name">${name}</span><span class="cmd-cost">${cost}</span></button>`;
  }

  costText(cost) {
    const icons = { food: '🌾', wood: '🪵', stone: '🪨', gold: '🪙', iron:'⛓️', coal:'⚫', horses:'🐎', leather:'🟫' };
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
