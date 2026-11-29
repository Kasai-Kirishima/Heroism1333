export const RESOURCES = {
  food:  { label: 'Пища', icon: '🌾' },
  wood:  { label: 'Дерево', icon: '🪵' },
  stone: { label: 'Камень', icon: '🪨' },
  gold:  { label: 'Золото', icon: '🪙' }
};

// Все числовые значения — тестовый баланс вертикального среза.
export const BUILDINGS = {
  town: { name: 'Центр поселения', icon: '🏰', hp: 1800, size: 6.2, cost: {}, buildTime: 0, color: 0x9b8060 },
  house: { name: 'Дом', icon: '🏠', hp: 520, size: 3.8, cost: { wood: 55 }, buildTime: 10, housing: 5, color: 0x997b55 },
  farm: { name: 'Ферма', icon: '🌾', hp: 470, size: 4.8, cost: { wood: 65 }, buildTime: 12, color: 0x9d8c58 },
  barracks: { name: 'Казармы', icon: '⚔️', hp: 820, size: 5.0, cost: { wood: 105, stone: 35 }, buildTime: 18, color: 0x806b58 },
  storehouse: { name: 'Склад', icon: '📦', hp: 610, size: 4.1, cost: { wood: 75 }, buildTime: 13, color: 0x8e7658 }
};

export const UNITS = {
  worker: { name: 'Рабочий', icon: '🧑‍🌾', hp: 75, speed: 4.4, damage: 4, range: 1.7, attackRate: 1.25, cost: {}, population: 1, color: 0xd0b07a, role: 'civilian' },
  swordsman: { name: 'Мечник', icon: '⚔️', hp: 155, speed: 3.8, damage: 25, range: 2.0, attackRate: .82, cost: { food: 45, gold: 15 }, population: 1, color: 0x8da7a4, role: 'melee' },
  spearman: { name: 'Копейщик', icon: '🛡️', hp: 142, speed: 3.7, damage: 22, range: 2.8, attackRate: 1.0, cost: { food: 35, wood: 10 }, population: 1, color: 0x88a0a0, role: 'melee' },
  archer: { name: 'Лучник', icon: '🏹', hp: 105, speed: 3.75, damage: 19, range: 12, attackRate: 1.25, cost: { food: 40, wood: 20 }, population: 1, color: 0xb7a176, role: 'ranged' }
};

// Общие игровые классы доступны всем фракциям в прототипе. Названия и бонусы фракций сохранены из дизайн-библии.
export const FACTIONS = {
  england: { name: 'Англия', color: 0x4b7187, accent: 0xc1a36d, bonus: 'Лучники и дальняя стрельба', description: 'Сильная стрельба и надёжное ополчение.' },
  france: { name: 'Франция', color: 0x9b5548, accent: 0xd4b77e, bonus: 'Рыцари и замки', description: 'Крепкая оборона и дисциплинированная пехота.' },
  hre: { name: 'Священная Римская империя', color: 0x8b784e, accent: 0xd9c58a, bonus: 'Многочисленные силы', description: 'Универсальная армия и сильные городские центры.' },
  poland: { name: 'Польша', color: 0x9a4d52, accent: 0xdcb5a0, bonus: 'Кавалерия и ополчение', description: 'Мобильные отряды и многочисленные резервы.' },
  teutons: { name: 'Тевтонский орден', color: 0x555b62, accent: 0xd5d1c3, bonus: 'Тяжёлые рыцари', description: 'Сильные рыцари и укрепления при высокой цене войск.' },
  lithuania: { name: 'Литва', color: 0x526c4d, accent: 0xc7b477, bonus: 'Доступная армия', description: 'Сбалансированная армия и относительно дешёвые войска.' },
  novgorod: { name: 'Новгород', color: 0x7a5940, accent: 0xd0b47d, bonus: 'Экономика и торговля', description: 'Экономическая мощь при более слабой армии.' },
  horde: { name: 'Золотая Орда', color: 0x9a7540, accent: 0xe0c47c, bonus: 'Конные лучники и скорость', description: 'Мобильность, осады и многочисленные войска.' },
  venice: { name: 'Венеция', color: 0x9b4d45, accent: 0xe0c188, bonus: 'Флот и экономика', description: 'Сильная морская торговля и слабее сухопутная армия.' },
  genoa: { name: 'Генуя', color: 0x536f75, accent: 0xd7c69a, bonus: 'Арбалетчики и торговля', description: 'Качественные стрелки и развитая экономика.' },
  mamluks: { name: 'Мамлюки', color: 0x54765d, accent: 0xd1b06b, bonus: 'Кавалерия и пленение', description: 'Сильная кавалерия и города, ограниченный флот.' },
  byzantium: { name: 'Византия', color: 0x8d5a47, accent: 0xe0bd7e, bonus: 'Церковь и мораль', description: 'Широкий набор преимуществ, требующий баланса.' },
  yuan: { name: 'Юань', color: 0x9a473d, accent: 0xe2c889, bonus: 'Дешёвые многочисленные войска', description: 'Многочисленная армия и сильные стены.' },
  kamakura: { name: 'Сёгунат Камакура', color: 0x776047, accent: 0xd9c99b, bonus: 'Элитные войска и флот', description: 'Элитная армия и сильный флот.' },
  scotland: { name: 'Шотландия', color: 0x4f667a, accent: 0xc1b184, bonus: 'Мораль и копейщики', description: 'Стойкая пехота и крепкий строй.' },
  norway: { name: 'Норвегия', color: 0x536a70, accent: 0xd4c18c, bonus: 'Флот и рейдеры', description: 'Морские походы и быстрые налёты.' },
  brodniki: { name: 'Бродники', color: 0x69724a, accent: 0xc7aa70, bonus: 'Пограничные отряды', description: 'Мобильные степные и речные отряды.' },
  galicia: { name: 'Галиция', color: 0x725947, accent: 0xd0b67e, bonus: 'Замки и средняя армия', description: 'Надёжные укрепления и сбалансированные силы.' },
  serbia: { name: 'Сербия', color: 0x8f524d, accent: 0xd9c08a, bonus: 'Здания и технологии', description: 'Хорошая армия и развитые технологии.' },
  georgia: { name: 'Грузия', color: 0x6d5848, accent: 0xd6be8d, bonus: 'Горные бойцы и крепости', description: 'Защита горных рубежей, слабый флот.' },
  assassins: { name: 'Ассасины', color: 0x3d4e48, accent: 0xb9a576, bonus: 'Мобильная элита', description: 'Элитные мобильные отряды и крепости.' },
  switzerland: { name: 'Швейцария', color: 0x9b5349, accent: 0xe0d6c1, bonus: 'Копейщики и доступные здания', description: 'Строй копейщиков и выгодное строительство.' },
  pirates: { name: 'Пираты', color: 0x4c5b5c, accent: 0xb99c69, bonus: 'Рейдерский флот', description: 'Доступные корабли, средние войска и слабые здания.' }
};

export const FACTION_KEYS = Object.keys(FACTIONS);
