export const RESOURCES = {
  food:  { label: 'Пища',  icon: '🌾' },
  wood:  { label: 'Дерево', icon: '🪵' },
  stone: { label: 'Камень', icon: '🪨' },
  gold:  { label: 'Золото', icon: '🪙' }
};

// Все значения ниже — тестовый баланс вертикального среза, не финальные числа GDD.
export const BUILDINGS = {
  town: { name: 'Центр поселения', icon: '🏰', hp: 1200, size: 5.2, cost: {}, buildTime: 0, color: 0x9b8060 },
  house: { name: 'Дом', icon: '🏠', hp: 420, size: 3.2, cost: { wood: 55 }, buildTime: 10, housing: 5, color: 0x997b55 },
  farm: { name: 'Ферма', icon: '🌾', hp: 360, size: 4.1, cost: { wood: 65 }, buildTime: 12, color: 0x9d8c58 },
  barracks: { name: 'Казармы', icon: '⚔️', hp: 650, size: 4.4, cost: { wood: 105, stone: 35 }, buildTime: 18, color: 0x806b58 },
  storehouse: { name: 'Склад', icon: '📦', hp: 500, size: 3.7, cost: { wood: 75 }, buildTime: 13, color: 0x8e7658 }
};

export const UNITS = {
  worker: { name: 'Рабочий', icon: '🧑‍🌾', hp: 65, speed: 4.2, damage: 3, range: 1.6, attackRate: 1.2, cost: {}, population: 1, color: 0xd0b07a },
  swordsman: { name: 'Мечник', icon: '⚔️', hp: 125, speed: 3.5, damage: 19, range: 1.8, attackRate: 1.0, cost: { food: 45, gold: 15 }, population: 1, color: 0x8da7a4 },
  spearman: { name: 'Копейщик', icon: '🛡️', hp: 105, speed: 3.4, damage: 16, range: 2.5, attackRate: 1.1, cost: { food: 35, wood: 10 }, population: 1, color: 0x88a0a0 },
  archer: { name: 'Лучник', icon: '🏹', hp: 78, speed: 3.6, damage: 13, range: 10, attackRate: 1.5, cost: { food: 40, wood: 20 }, population: 1, color: 0xb7a176 }
};

export const FACTIONS = {
  england: {
    name: 'Англия', color: 0x4b7187, accent: 0xc1a36d,
    bonus: 'Лучники и дальняя стрельба',
    units: ['worker', 'swordsman', 'spearman', 'archer'],
    description: 'Сильная стрельба и надёжное ополчение.'
  },
  france: {
    name: 'Франция', color: 0x9b5548, accent: 0xd4b77e,
    bonus: 'Рыцари и укреплённые города',
    units: ['worker', 'swordsman', 'spearman', 'archer'],
    description: 'Крепкая оборона и дисциплинированная пехота.'
  }
};
