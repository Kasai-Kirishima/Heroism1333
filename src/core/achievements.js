const STORAGE_KEY = 'heroism1333-achievements-v1';

export const ACHIEVEMENT_DEFINITIONS = [
  { id: 'first-match', title: 'Первый поход', description: 'Начните свою первую партию.', category: 'Первые шаги', icon: '⚑', points: 5, progress: s => [Math.min(1, s.matchesStarted), 1], condition: s => s.matchesStarted >= 1 },
  { id: 'first-building', title: 'Крепкое основание', description: 'Завершите строительство первой постройки.', category: 'Развитие', icon: '⌂', points: 5, progress: s => [Math.min(1, s.buildingsBuilt), 1], condition: s => s.buildingsBuilt >= 1 },
  { id: 'first-recruit', title: 'Под знамёнами', description: 'Обучите первого боевого юнита.', category: 'Армия', icon: '⚔', points: 5, progress: s => [Math.min(1, s.combatUnitsRecruited), 1], condition: s => s.combatUnitsRecruited >= 1 },
  { id: 'first-blood', title: 'Первая кровь', description: 'Победите первого вражеского бойца.', category: 'Сражения', icon: '✦', points: 10, progress: s => [Math.min(1, s.enemyUnitsDefeated), 1], condition: s => s.enemyUnitsDefeated >= 1 },
  { id: 'first-victory', title: 'Победитель', description: 'Одержите победу в партии.', category: 'Сражения', icon: '♛', points: 20, progress: s => [Math.min(1, s.matchesWon), 1], condition: s => s.matchesWon >= 1 },
  { id: 'builder', title: 'Строитель', description: 'Завершите 10 построек.', category: 'Развитие', icon: '⚒', points: 10, progress: s => [s.buildingsBuilt, 10], condition: s => s.buildingsBuilt >= 10 },
  { id: 'settlement', title: 'Растущий город', description: 'Завершите 25 построек.', category: 'Развитие', icon: '🏰', points: 20, progress: s => [s.buildingsBuilt, 25], condition: s => s.buildingsBuilt >= 25 },
  { id: 'architect', title: 'Архитектор', description: 'Постройте 10 различных типов зданий.', category: 'Развитие', icon: '▦', points: 15, progress: s => [s.uniqueBuildings.length, 10], condition: s => s.uniqueBuildings.length >= 10 },
  { id: 'master-architect', title: 'Мастер зодчества', description: 'Постройте 20 различных типов зданий.', category: 'Развитие', icon: '⚜', points: 30, progress: s => [s.uniqueBuildings.length, 20], condition: s => s.uniqueBuildings.length >= 20 },
  { id: 'full-catalog', title: 'Город всех ремёсел', description: 'Постройте все 34 типа зданий из каталога.', category: 'Развитие', icon: '🏛', points: 50, progress: s => [s.uniqueBuildings.length, 34], condition: s => s.uniqueBuildings.length >= 34 },
  { id: 'quartermaster', title: 'Квартирмейстер', description: 'Соберите 1 000 единиц ресурсов.', category: 'Экономика', icon: '⚖', points: 10, progress: s => [s.resourcesGathered, 1000], condition: s => s.resourcesGathered >= 1000 },
  { id: 'treasury', title: 'Полная казна', description: 'Соберите 5 000 единиц ресурсов.', category: 'Экономика', icon: '🪙', points: 25, progress: s => [s.resourcesGathered, 5000], condition: s => s.resourcesGathered >= 5000 },
  { id: 'warband', title: 'Сильная дружина', description: 'Обучите 25 боевых юнитов.', category: 'Армия', icon: '🛡', points: 15, progress: s => [s.combatUnitsRecruited, 25], condition: s => s.combatUnitsRecruited >= 25 },
  { id: 'legion', title: 'Легион', description: 'Соберите армию из 50 боевых юнитов одновременно.', category: 'Армия', icon: '♜', points: 35, progress: s => [s.armyPeak, 50], condition: s => s.armyPeak >= 50 },
  { id: 'veterans', title: 'Закалённые битвой', description: 'Победите 25 вражеских бойцов.', category: 'Сражения', icon: '⚔', points: 20, progress: s => [s.enemyUnitsDefeated, 25], condition: s => s.enemyUnitsDefeated >= 25 },
  { id: 'conqueror', title: 'Покоритель королевств', description: 'Победите 100 вражеских бойцов.', category: 'Сражения', icon: '☠', points: 40, progress: s => [s.enemyUnitsDefeated, 100], condition: s => s.enemyUnitsDefeated >= 100 },
  { id: 'explorer', title: 'Разведчик', description: 'Исследуйте 25% территории карты.', category: 'Исследование', icon: '⌖', points: 10, progress: s => [s.exploredPercent, 25], condition: s => s.exploredPercent >= 25 },
  { id: 'cartographer', title: 'Картограф', description: 'Исследуйте 60% территории карты.', category: 'Исследование', icon: '◎', points: 30, progress: s => [s.exploredPercent, 60], condition: s => s.exploredPercent >= 60 },
  { id: 'rancher', title: 'Хозяин подворья', description: 'Постройте животноводческую ферму.', category: 'Экономика', icon: '♞', points: 10, progress: s => [Math.min(1, s.livestockFarms), 1], condition: s => s.livestockFarms >= 1 },
  { id: 'night-raid', title: 'Ночная вылазка', description: 'Победите врага в ночное время.', category: 'Сражения', icon: '☾', points: 15, progress: s => [Math.min(1, s.nightKills), 1], condition: s => s.nightKills >= 1 },
  { id: 'long-campaign', title: 'Долгая кампания', description: 'Проведите в партиях в сумме 30 минут.', category: 'Особые', icon: '⌛', points: 20, progress: s => [s.secondsPlayed, 1800], condition: s => s.secondsPlayed >= 1800 },
  { id: 'hard-won', title: 'Достойный противник', description: 'Победите партию против сложного или экспертного ИИ.', category: 'Особые', icon: '♛', points: 35, progress: s => [Math.min(1, s.hardWins), 1], condition: s => s.hardWins >= 1 },
  { id: 'without-army', title: 'Из ничего — в державу', description: 'Победите, начав без стартовой армии.', category: 'Особые', icon: '⚑', points: 40, progress: s => [Math.min(1, s.noArmyWins), 1], condition: s => s.noArmyWins >= 1 },
  { id: 'many-fronts', title: 'Война на многих фронтах', description: 'Победите в партии с тремя или более противниками.', category: 'Особые', icon: '♜', points: 30, progress: s => [Math.min(1, s.multiOpponentWins), 1], condition: s => s.multiOpponentWins >= 1 }
];

function freshStats() {
  return {
    matchesStarted: 0, matchesWon: 0, matchesLost: 0,
    buildingsBuilt: 0, uniqueBuildings: [], livestockFarms: 0,
    unitsRecruited: 0, combatUnitsRecruited: 0, armyPeak: 0,
    resourcesGathered: 0, enemyUnitsDefeated: 0, enemyBuildingsDestroyed: 0,
    exploredPercent: 0, nightKills: 0, secondsPlayed: 0,
    hardWins: 0, noArmyWins: 0, multiOpponentWins: 0
  };
}

export class AchievementTracker {
  constructor({ storage, onUnlock = () => {} } = {}) {
    this.storage = storage;
    if (!this.storage) { try { this.storage = globalThis.localStorage; } catch { this.storage = null; } }
    this.onUnlock = onUnlock;
    this.unlocked = [];
    this.stats = freshStats();
    this.saveTimer = 0;
    this.load();
  }

  load() {
    try {
      const saved = JSON.parse(this.storage?.getItem(STORAGE_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return;
      this.unlocked = Array.isArray(saved.unlocked) ? saved.unlocked.filter(id => ACHIEVEMENT_DEFINITIONS.some(a => a.id === id)) : [];
      this.stats = { ...freshStats(), ...(saved.stats || {}) };
      this.stats.uniqueBuildings = Array.isArray(this.stats.uniqueBuildings) ? this.stats.uniqueBuildings : [];
    } catch { this.stats = freshStats(); this.unlocked = []; }
  }

  save() {
    try { this.storage?.setItem(STORAGE_KEY, JSON.stringify({ unlocked: this.unlocked, stats: this.stats })); } catch { /* storage can be disabled */ }
  }

  record(event, payload = {}, context = {}) {
    switch (event) {
      case 'matchStarted': this.stats.matchesStarted += 1; break;
      case 'buildingCompleted':
        this.stats.buildingsBuilt += 1;
        if (payload.type && !this.stats.uniqueBuildings.includes(payload.type)) this.stats.uniqueBuildings.push(payload.type);
        if (payload.type === 'livestock') this.stats.livestockFarms += 1;
        break;
      case 'unitTrained':
        this.stats.unitsRecruited += 1;
        if (payload.type !== 'worker') this.stats.combatUnitsRecruited += 1;
        break;
      case 'resourcesGathered': this.stats.resourcesGathered += Math.max(0, Number(payload.amount) || 0); break;
      case 'enemyUnitDefeated':
        this.stats.enemyUnitsDefeated += 1;
        if (payload.isNight) this.stats.nightKills += 1;
        break;
      case 'enemyBuildingDestroyed': this.stats.enemyBuildingsDestroyed += 1; break;
      case 'matchWon':
        this.stats.matchesWon += 1;
        if (context.hardOpponent) this.stats.hardWins += 1;
        if (!context.startArmy) this.stats.noArmyWins += 1;
        if ((context.opponentCount || 0) >= 3) this.stats.multiOpponentWins += 1;
        break;
      case 'matchLost': this.stats.matchesLost += 1; break;
      default: return;
    }
    this.check(context);
    this.save();
  }

  tick(seconds, context = {}) {
    this.stats.secondsPlayed += Math.max(0, Number(seconds) || 0);
    this.saveTimer += Math.max(0, Number(seconds) || 0);
    if (this.saveTimer >= 5) { this.saveTimer = 0; this.check(context); this.save(); }
  }

  updateExploration(percent, context = {}) {
    const next = Math.max(this.stats.exploredPercent, Math.min(100, Number(percent) || 0));
    if (next <= this.stats.exploredPercent + .05) return;
    this.stats.exploredPercent = next;
    this.check(context);
    this.save();
  }

  updateArmyPeak(count, context = {}) {
    const next = Math.max(this.stats.armyPeak, Math.max(0, Math.floor(count || 0)));
    if (next === this.stats.armyPeak) return;
    this.stats.armyPeak = next;
    this.check(context);
    this.save();
  }

  check(context = {}) {
    for (const achievement of ACHIEVEMENT_DEFINITIONS) {
      if (this.unlocked.includes(achievement.id)) continue;
      let unlocked = false;
      try { unlocked = achievement.condition(this.stats, context); } catch { unlocked = false; }
      if (!unlocked) continue;
      this.unlocked.push(achievement.id);
      this.onUnlock(achievement);
    }
  }

  progress(achievement) {
    const [value, total] = achievement.progress(this.stats);
    return { value: Math.max(0, value), total, ratio: total > 0 ? Math.max(0, Math.min(1, value / total)) : 0 };
  }

  get points() { return ACHIEVEMENT_DEFINITIONS.filter(a => this.unlocked.includes(a.id)).reduce((sum, a) => sum + a.points, 0); }
  get percent() { return Math.round(this.unlocked.length / ACHIEVEMENT_DEFINITIONS.length * 100); }
}

export const ACHIEVEMENT_STORAGE_KEY = STORAGE_KEY;
