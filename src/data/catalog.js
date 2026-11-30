export const RESOURCES = {
  food:  { label: 'Пища', icon: '🌾' },
  wood:  { label: 'Дерево', icon: '🪵' },
  stone: { label: 'Камень', icon: '🪨' },
  gold:  { label: 'Золото', icon: '🪙' },
  iron:  { label: 'Железо', icon: '⛓️' },
  coal:  { label: 'Уголь', icon: '⚫' },
  horses:{ label: 'Лошади', icon: '🐎' },
  grain: { label: 'Зерно', icon: '🌾' },
  meat: { label: 'Мясо', icon: '🥩' },
  milk: { label: 'Молоко', icon: '🥛' },
  fish: { label: 'Рыба', icon: '🐟' },
  vegetables: { label: 'Овощи', icon: '🥕' },
  herbs: { label: 'Травы', icon: '🌿' },
  salt: { label: 'Соль', icon: '🧂' },
  leather: { label: 'Кожа', icon: '🟫' }
};

// Все числовые значения — тестовый баланс вертикального среза.
export const BUILDINGS = {
  // Администрация и жильё
  town: { name: 'Центр города', icon: '🏰', hp: 1800, size: 6.2, cost: {}, buildTime: 0, category: 'admin', color: 0x9b8060, description: 'Создаёт рабочих и управляет поселением.' },
  house: { name: 'Жилой дом', icon: '🏠', hp: 520, size: 3.8, cost: { wood: 55 }, buildTime: 10, housing: 6, category: 'admin', color: 0x997b55, description: 'Увеличивает вместимость населения.' },
  storehouse: { name: 'Склад', icon: '📦', hp: 610, size: 4.1, cost: { wood: 75 }, buildTime: 13, category: 'admin', color: 0x8e7658, description: 'Место хранения и распределения запасов.' },
  market: { name: 'Базар', icon: '⚖️', hp: 580, size: 4.5, cost: { wood: 90, stone: 20 }, buildTime: 16, category: 'admin', color: 0x9b7650, description: 'Торговля и обмен ресурсов.' },
  diplomacy: { name: 'Дом международных отношений', icon: '🕊️', hp: 650, size: 4.6, cost: { wood: 95, stone: 55, gold: 25 }, buildTime: 20, category: 'admin', color: 0x9b8b68, description: 'Открывает дипломатические действия.' },
  pigeonPost: { name: 'Голубиная почта', icon: '🕊️', hp: 340, size: 2.8, cost: { wood: 45 }, buildTime: 9, category: 'admin', color: 0x9b8b68, description: 'Передача сообщений союзникам.' },

  // Сельское хозяйство и производство
  farm: { name: 'Полевое хозяйство', icon: '🌾', hp: 470, size: 4.8, cost: { wood: 65 }, buildTime: 12, category: 'economy', color: 0x9d8c58, description: 'Производит зерно и пищу.' },
  livestock: { name: 'Животноводческая ферма', icon: '🐄', hp: 540, size: 5.2, cost: { wood: 80 }, buildTime: 14, category: 'economy', color: 0x9d8c58, description: 'Разведение скота и производство пищи.' },
  fishingHut: { name: 'Рыбацкая пристань', icon: '🎣', hp: 480, size: 4.1, cost: { wood: 75, stone: 12 }, buildTime: 13, category: 'economy', color: 0x7b887e, description: 'Добыча рыбы у берега.' },
  herbGarden: { name: 'Сад лекарственных трав', icon: '🌿', hp: 420, size: 3.8, cost: { wood: 55 }, buildTime: 11, category: 'economy', color: 0x7d895d, description: 'Выращивание трав для лазарета.' },
  saltworks: { name: 'Соляная варница', icon: '🧂', hp: 500, size: 4.2, cost: { wood: 80, stone: 20 }, buildTime: 15, category: 'economy', color: 0x827c6a, description: 'Добыча соли у побережья.' },
  mill: { name: 'Мельница', icon: '⚙️', hp: 560, size: 4.4, cost: { wood: 100 }, buildTime: 16, category: 'economy', color: 0xa18b5a, description: 'Повышает отдачу ближайших ферм.' },
  slaughterhouse: { name: 'Бойня', icon: '🥩', hp: 580, size: 4.2, cost: { wood: 80, stone: 25 }, buildTime: 15, category: 'economy', color: 0x8c6b55, description: 'Переработка животноводческой продукции.' },
  smithy: { name: 'Кузница', icon: '⚒️', hp: 720, size: 4.5, cost: { wood: 85, stone: 70, gold: 10 }, buildTime: 18, category: 'economy', color: 0x70635a, description: 'Оружие, броня и инструменты.' },
  mine: { name: 'Шахта', icon: '⛏️', hp: 560, size: 3.9, cost: { wood: 70, stone: 35 }, buildTime: 14, category: 'economy', color: 0x746c60, description: 'Добыча полезных ископаемых на месторождении.' },
  quarry: { name: 'Каменоломня', icon: '🪨', hp: 620, size: 4.4, cost: { wood: 60 }, buildTime: 13, category: 'economy', color: 0x77766d, description: 'Организует добычу камня.' },
  sawmill: { name: 'Лесопилка', icon: '🪵', hp: 590, size: 4.4, cost: { wood: 70, stone: 15 }, buildTime: 14, category: 'economy', color: 0x8d6a49, description: 'Обработка древесины.' },
  workshop: { name: 'Мастерская', icon: '🛠️', hp: 700, size: 4.8, cost: { wood: 100, stone: 45 }, buildTime: 18, category: 'economy', color: 0x806d59, description: 'Осадная техника и механизмы.' },

  // Военные здания
  barracks: { name: 'Казармы', icon: '⚔️', hp: 820, size: 5.0, cost: { wood: 105, stone: 35 }, buildTime: 18, category: 'military', color: 0x806b58, description: 'Набор пехоты.' },
  archery: { name: 'Стрельбище', icon: '🏹', hp: 650, size: 4.6, cost: { wood: 95, stone: 20 }, buildTime: 16, category: 'military', color: 0x8c775b, description: 'Подготовка лучников и арбалетчиков.' },
  stable: { name: 'Конюшня', icon: '🐎', hp: 700, size: 5.0, cost: { wood: 115, stone: 30 }, buildTime: 18, category: 'military', color: 0x8b684e, description: 'Содержание и разведение лошадей.' },
  cavalry: { name: 'Кавалерийский двор', icon: '🐴', hp: 760, size: 5.2, cost: { wood: 120, stone: 50, gold: 15 }, buildTime: 20, category: 'military', color: 0x8b684e, description: 'Подготовка конных подразделений.' },
  recruitment: { name: 'Вербовочный пункт', icon: '📯', hp: 430, size: 3.4, cost: { wood: 55 }, buildTime: 10, category: 'military', color: 0x987b5b, description: 'Формирование ополчения.' },
  officerAcademy: { name: 'Офицерская академия', icon: '🎖️', hp: 720, size: 4.8, cost: { wood: 95, stone: 80, gold: 30 }, buildTime: 22, category: 'military', color: 0x766b5c, description: 'Подготовка офицеров из опытных солдат.' },
  factionHall: { name: 'Уникальное здание армии', icon: '🛡️', hp: 850, size: 5.2, cost: { wood: 130, stone: 100, gold: 45 }, buildTime: 24, category: 'military', color: 0x82745a, description: 'Доступ к особым войскам фракции.' },

  // Оборона
  castle: { name: 'Замок', icon: '🏯', hp: 2600, size: 7.8, cost: { wood: 180, stone: 260, gold: 65 }, buildTime: 48, category: 'defense', color: 0x8c8270, description: 'Главное укрепление и гарнизон.' },
  wall: { name: 'Сегмент стены', icon: '🧱', hp: 780, size: 2.1, cost: { stone: 28 }, buildTime: 7, category: 'defense', color: 0x89867a, description: 'Участок оборонительной линии.' },
  gate: { name: 'Ворота', icon: '🚪', hp: 950, size: 3.2, cost: { wood: 70, stone: 35 }, buildTime: 12, category: 'defense', color: 0x806346, description: 'Проход в оборонительной стене.' },
  tower: { name: 'Сторожевая башня', icon: '🗼', hp: 1150, size: 3.5, cost: { wood: 80, stone: 95 }, buildTime: 22, category: 'defense', color: 0x858174, description: 'Усиленное оборонительное сооружение.' },
  camp: { name: 'Палатка / лагерь', icon: '⛺', hp: 360, size: 3.1, cost: { wood: 35 }, buildTime: 7, category: 'defense', color: 0x95815e, description: 'Полевой лагерь для войск.' },

  // Наука, религия и медицина
  institute: { name: 'Институт', icon: '📚', hp: 780, size: 4.8, cost: { wood: 90, stone: 80, gold: 25 }, buildTime: 24, category: 'civic', color: 0x88745d, description: 'Исследование технологий.' },
  temple: { name: 'Храм / церковь', icon: '⛪', hp: 920, size: 5.2, cost: { wood: 80, stone: 120, gold: 25 }, buildTime: 28, category: 'civic', color: 0x9b8a71, description: 'Поддержка морали и религиозные службы.' },
  infirmary: { name: 'Лазарет', icon: '✚', hp: 620, size: 4.3, cost: { wood: 75, stone: 35 }, buildTime: 17, category: 'civic', color: 0xa18c78, description: 'Лечение раненых и заболевших.' },
  laboratory: { name: 'Лаборатория', icon: '⚗️', hp: 690, size: 4.5, cost: { wood: 100, stone: 70, gold: 35 }, buildTime: 23, category: 'civic', color: 0x7b8173, description: 'Специальные исследования и химия.' },

  // Морские сооружения и инфраструктура
  port: { name: 'Порт', icon: '⚓', hp: 900, size: 5.5, cost: { wood: 150, stone: 45 }, buildTime: 25, category: 'naval', color: 0x82684e, description: 'Морская логистика и стоянка кораблей.' },
  shipyard: { name: 'Верфь', icon: '🚢', hp: 850, size: 5.4, cost: { wood: 170, stone: 55 }, buildTime: 26, category: 'naval', color: 0x82684e, description: 'Строительство и ремонт кораблей.' },
  road: { name: 'Дорожный участок', icon: '🛤️', hp: 220, size: 1.6, cost: { wood: 4 }, buildTime: 2, category: 'infrastructure', color: 0x75644c, description: 'Упрощённый участок дороги.' },
  bridge: { name: 'Мост', icon: '🌉', hp: 1800, size: 5.8, cost: { wood: 110, stone: 55 }, buildTime: 38, category: 'infrastructure', color: 0x806346, description: 'Переход через реку или озеро. Требует сушу с двух сторон.' }
};

export const BUILDING_CATEGORIES = {
  admin: { name: 'Город', icon: '🏘️', types: ['town','house','storehouse','market','diplomacy','pigeonPost'] },
  economy: { name: 'Экономика', icon: '🌾', types: ['farm','livestock','fishingHut','herbGarden','saltworks','mill','slaughterhouse','smithy','mine','quarry','sawmill','workshop'] },
  military: { name: 'Армия', icon: '⚔️', types: ['barracks','archery','stable','cavalry','recruitment','officerAcademy','factionHall'] },
  defense: { name: 'Оборона', icon: '🏰', types: ['castle','wall','gate','tower','camp'] },
  civic: { name: 'Наука и вера', icon: '📜', types: ['institute','temple','infirmary','laboratory'] },
  naval: { name: 'Море', icon: '⚓', types: ['port','shipyard'] },
  infrastructure: { name: 'Дороги и мосты', icon: '🛤️', types: ['road','bridge'] }
};

export const UNITS = {
  worker: { name: 'Рабочий', icon: '🧑‍🌾', hp: 75, speed: 4.4, damage: 4, range: 1.7, attackRate: 1.25, cost: { food: 35 }, trainTime: 8, population: 1, color: 0xd0b07a, role: 'civilian' },
  swordsman: { name: 'Мечник', icon: '⚔️', hp: 155, speed: 3.8, damage: 25, range: 2.0, attackRate: .82, cost: { food: 45, gold: 15 }, population: 1, color: 0x8da7a4, role: 'melee' },
  spearman: { name: 'Копейщик', icon: '🛡️', hp: 142, speed: 3.7, damage: 22, range: 2.8, attackRate: 1.0, cost: { food: 35, wood: 10 }, population: 1, color: 0x88a0a0, role: 'melee' },
  archer: { name: 'Лучник', icon: '🏹', hp: 105, speed: 3.75, damage: 19, range: 12, attackRate: 1.25, cost: { food: 40, wood: 20 }, population: 1, color: 0xb7a176, role: 'ranged' },
  crossbowman: { name: 'Арбалетчик', icon: '🎯', hp: 118, speed: 3.35, damage: 31, range: 15, attackRate: 1.7, cost: { food: 50, wood: 18, gold: 8 }, population: 1, color: 0x9e8a65, role: 'ranged' },
  heavyInfantry: { name: 'Тяжёлый пехотинец', icon: '🛡️', hp: 225, speed: 3.0, damage: 31, range: 2.0, attackRate: 1.05, cost: { food: 65, stone: 10, gold: 16 }, population: 1, color: 0x84918f, role: 'melee' },
  shieldbearer: { name: 'Щитоносец', icon: '🛡️', hp: 190, speed: 3.2, damage: 14, range: 2.0, attackRate: 1.25, cost: { food: 55, wood: 12 }, trainTime: 12, population: 1, color: 0x84918f, role: 'defense' },
  militia: { name: 'Ополченец', icon: '⚒️', hp: 95, speed: 3.6, damage: 13, range: 1.8, attackRate: 1.15, cost: { food: 22 }, trainTime: 6, population: 1, color: 0x9a8a6a, role: 'melee' },
  lightCavalry: { name: 'Лёгкий всадник', icon: '🐎', hp: 165, speed: 5.8, damage: 24, range: 2.1, attackRate: .95, cost: { food: 65, gold: 18, wood: 8 }, trainTime: 16, population: 2, color: 0x9a7657, role: 'cavalry' },
  heavyCavalry: { name: 'Тяжёлый всадник', icon: '♞', hp: 255, speed: 4.8, damage: 38, range: 2.1, attackRate: 1.1, cost: { food: 85, gold: 35, stone: 12 }, trainTime: 23, population: 2, color: 0x858d92, role: 'cavalry' },
  horseArcher: { name: 'Конный лучник', icon: '🏹', hp: 125, speed: 6.4, damage: 16, range: 10, attackRate: 1.4, cost: { food: 58, wood: 20, gold: 12, horses: 1 }, trainTime: 19, population: 2, color: 0x9c8053, role: 'ranged' },
  musician: { name: 'Музыкант', icon: '🥁', hp: 82, speed: 3.6, damage: 4, range: 1.7, attackRate: 1.4, cost: { food: 38, gold: 8 }, trainTime: 14, population: 1, color: 0xb49c6b, role: 'support' },
  monk: { name: 'Монах / капеллан', icon: '✚', hp: 96, speed: 3.2, damage: 7, range: 2, attackRate: 1.5, cost: { food: 45, gold: 18 }, trainTime: 18, population: 1, color: 0xd0c4a6, role: 'support' },
  medic: { name: 'Полевой медик', icon: '⚕️', hp: 90, speed: 3.8, damage: 3, range: 1.5, attackRate: 1.5, cost: { food: 42, wood: 12, gold: 12 }, trainTime: 16, population: 1, color: 0xbfc2b2, role: 'support' },
  trebuchet: { name: 'Требушет', icon: '🏹', hp: 430, speed: 1.35, damage: 120, range: 32, attackRate: 5.2, cost: { food: 90, wood: 145, stone: 70, gold: 35 }, trainTime: 42, population: 3, color: 0x806448, role: 'siege' },
  catapult: { name: 'Катапульта', icon: '🪨', hp: 350, speed: 1.7, damage: 85, range: 25, attackRate: 4.2, cost: { food: 65, wood: 105, stone: 55 }, trainTime: 32, population: 3, color: 0x806448, role: 'siege' },
  ballista: { name: 'Баллиста', icon: '➶', hp: 310, speed: 2.0, damage: 62, range: 28, attackRate: 2.8, cost: { food: 55, wood: 85, stone: 30 }, trainTime: 28, population: 2, color: 0x806448, role: 'siege' },
  batteringRam: { name: 'Таран', icon: '🪵', hp: 520, speed: 1.55, damage: 145, range: 2.6, attackRate: 3.4, cost: { food: 70, wood: 160, stone: 35 }, trainTime: 34, population: 3, color: 0x806448, role: 'siege' },
  tradeShip: { name: 'Торговое судно', icon: '⛵', hp: 420, speed: 3.8, damage: 0, range: 0, attackRate: 2, cost: { wood: 125, gold: 25 }, trainTime: 28, population: 2, color: 0x8c6b49, role: 'naval' },
  transportShip: { name: 'Транспортный корабль', icon: '🚢', hp: 650, speed: 3.1, damage: 0, range: 0, attackRate: 2, cost: { wood: 165, gold: 25 }, trainTime: 36, population: 3, capacity: 6, color: 0x806448, role: 'naval' },
  warGalley: { name: 'Боевая галера', icon: '⚓', hp: 820, speed: 4.2, damage: 38, range: 18, attackRate: 2.4, cost: { wood: 190, gold: 55, iron: 12 }, trainTime: 42, population: 4, color: 0x806448, role: 'naval' }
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

export const FACTION_KEYS = Object.keys(FACTIONS).sort((a,b)=>FACTIONS[a].name.localeCompare(FACTIONS[b].name,'ru'));


const FACTION_BUILDING_NAMES = {
  england: { town:'Ратуша королевства', house:'Фахверковый коттедж', farm:'Английская усадьба', storehouse:'Каменный амбар', barracks:'Королевские казармы', temple:'Приходская церковь', castle:'Нормандский замок', port:'Королевская гавань', shipyard:'Королевская верфь', stable:'Королевские конюшни', market:'Рыночная площадь', tower:'Дозорная башня' },
  france: { town:'Сеньориальный двор', house:'Каменный бург', farm:'Мануар', storehouse:'Зерновой склад', barracks:'Рыцарские казармы', temple:'Готическое аббатство', castle:'Феодальный замок', port:'Королевская пристань', shipyard:'Верфь короны', stable:'Конюшни сеньора', market:'Бургундский рынок', tower:'Донжон' },
  hre: { town:'Имперский ландфогт', house:'Альпийский фахверк', farm:'Горное подворье', storehouse:'Шпайхер', barracks:'Имперский арсенал', temple:'Имперская капелла', castle:'Кайзербург', port:'Речной торговый порт', shipyard:'Имперская верфь', stable:'Конный двор', market:'Цеховой рынок', tower:'Башня бургграфа' },
  poland: { town:'Княжий двор', house:'Польская усадьба', farm:'Шляхетский фольварк', storehouse:'Зерновой гумно', barracks:'Двор дружины', temple:'Костёл', castle:'Пограничный замок', port:'Речной причал', shipyard:'Корабельная мастерская', stable:'Конюшня шляхты', market:'Торговый ряд', tower:'Стражная башня' },
  teutons: { town:'Орденская комтурия', house:'Дом крестоносцев', farm:'Монастырское хозяйство', storehouse:'Орденский склад', barracks:'Дом рыцарей', temple:'Орденская кирха', castle:'Орденская крепость', port:'Балтийская пристань', shipyard:'Орденская верфь', stable:'Рыцарские конюшни', market:'Торговая комендатура', tower:'Башня комтура' },
  lithuania: { town:'Княжеский град', house:'Балтийская изба', farm:'Двор земледельца', storehouse:'Амбар-поветь', barracks:'Княжеская дружина', temple:'Деревянная церковь', castle:'Городище', port:'Речной торговый двор', shipyard:'Балтийская верфь', stable:'Конный двор', market:'Купеческая площадь', tower:'Часовая башня' },
  novgorod: { town:'Новгородский детинец', house:'Северная рубленая изба', farm:'Поместье посадника', storehouse:'Клетский амбар', barracks:'Вечевая рать', temple:'Посадская церковь', castle:'Каменный детинец', port:'Гостиный причал', shipyard:'Ладейная верфь', stable:'Княжеская конюшня', market:'Гостиный двор', tower:'Новгородская башня' },
  horde: { town:'Ставка хана', house:'Кочевой аил', farm:'Скотный улус', storehouse:'Кочевой склад', barracks:'Ордынский тумен', temple:'Священное святилище', castle:'Крепость ставки', port:'Речной причал Орды', shipyard:'Верфь улуса', stable:'Табунный загон', market:'Караванный базар', tower:'Сторожевая башня' },
  venice: { town:'Дворец дожа', house:'Венецианский палаццо', farm:'Лагунное поместье', storehouse:'Купеческий фондего', barracks:'Арсенал республики', temple:'Базилика', castle:'Морская цитадель', port:'Арсенал Венеции', shipyard:'Верфь лагуны', stable:'Конюшни дожа', market:'Риальто', tower:'Кампанила' },
  genoa: { town:'Дворец коммуны', house:'Лигурийский дом', farm:'Террасное поместье', storehouse:'Купеческий склад', barracks:'Городская стража', temple:'Лигурийская церковь', castle:'Башенная цитадель', port:'Порт Генуи', shipyard:'Лигурийская верфь', stable:'Конный двор коммуны', market:'Пьяцца торговли', tower:'Башня семейства' },
  mamluks: { town:'Эмирский диван', house:'Мамлюкский двор', farm:'Оазисное хозяйство', storehouse:'Зерновая кладовая', barracks:'Казармы мамлюков', temple:'Медресе', castle:'Цитадель эмира', port:'Красноморская гавань', shipyard:'Верфь эмира', stable:'Конюшня бахрийцев', market:'Караван-сарай', tower:'Минарет-дозор' },
  byzantium: { town:'Стратегион', house:'Византийский дом', farm:'Фемное поместье', storehouse:'Хореум', barracks:'Тагма', temple:'Купольная базилика', castle:'Кастрон', port:'Императорская гавань', shipyard:'Дромонная верфь', stable:'Конюшни стратига', market:'Агора', tower:'Круглая башня' },
  yuan: { town:'Ямэнь · двор управления', house:'Сыхэюань · внутренний двор', farm:'Сельское поместье', storehouse:'Лянцан · зернохранилище', barracks:'Военный гарнизон', temple:'Многоярусная пагода', castle:'Крепость Поднебесной', port:'Императорская гавань', shipyard:'Верфь великого канала', stable:'Конный двор', market:'Шицзин · рынок', tower:'Сторожевая пагода' },
  kamakura: { town:'Дзинъя · резиденция даймё', house:'Минка · деревянный дом', farm:'Сёэн · поместье', storehouse:'Кура · амбар', barracks:'Бугёдокоро · военный двор', temple:'Дзиндзя · синтоистское святилище', castle:'Ямасиро · горная крепость', port:'Футо · гавань', shipyard:'Сэнбоку-дзё · верфь', stable:'Умагоя · конюшня', market:'Итиба · торжище', tower:'Ягура · дозорная башня' },
  scotland: { town:'Бург клана', house:'Шотландский каменный коттедж', farm:'Хайлендская ферма', storehouse:'Каменный амбар', barracks:'Казармы клана', temple:'Кирк', castle:'Крепость Хайленда', port:'Северная гавань', shipyard:'Клановая верфь', stable:'Конюшни клана', market:'Бургский рынок', tower:'Пограничный пеле' },
  norway: { town:'Хёвдингссет', house:'Норвежский длинный дом', farm:'Фьордовая усадьба', storehouse:'Склад длинного дома', barracks:'Дом хирда', temple:'Ставкирка', castle:'Фьордовая крепость', port:'Драккарная гавань', shipyard:'Верфь викингов', stable:'Конюшня ярла', market:'Пристанский торг', tower:'Сигнальная башня' },
  brodniki: { town:'Пограничный острог', house:'Рубленая слободская изба', farm:'Речное подворье', storehouse:'Засечный амбар', barracks:'Сторожевая слобода', temple:'Деревянная церковь', castle:'Пограничная крепь', port:'Пристань бродников', shipyard:'Ладейная мастерская', stable:'Табунный двор', market:'Перевозный торг', tower:'Засечная башня' },
  galicia: { town:'Галицкий княжий двор', house:'Галицкая боярская усадьба', farm:'Подольское поместье', storehouse:'Княжеский амбар', barracks:'Боярская дружина', temple:'Каменная церковь', castle:'Галицкий детинец', port:'Днестровская пристань', shipyard:'Речная верфь', stable:'Княжеский конный двор', market:'Соляной торг', tower:'Каменная башня' },
  serbia: { town:'Жупанский двор', house:'Балканский двор', farm:'Жупанское поместье', storehouse:'Житница', barracks:'Двор стражи', temple:'Православный монастырь', castle:'Сербская крепость', port:'Речной порт', shipyard:'Моравская верфь', stable:'Конюшни жупана', market:'Торговый трг', tower:'Крепостная кула' },
  georgia: { town:'Саэрисаво · княжий двор', house:'Картлийский дом', farm:'Горное поместье', storehouse:'Марани · амбар', barracks:'Двор азнауров', temple:'Грузинский монастырь', castle:'Горная крепость', port:'Черноморская пристань', shipyard:'Верфь Колхиды', stable:'Конюшня князя', market:'Торговая площадь', tower:'Сванская башня' },
  assassins: { town:'Горная резиденция', house:'Персидский двор', farm:'Садовый диван', storehouse:'Кладовая караванов', barracks:'Дом фидаинов', temple:'Медресе ордена', castle:'Крепость Аламут', port:'Каспийская пристань', shipyard:'Горная верфь', stable:'Конюшня разведчиков', market:'Караванный базар', tower:'Башня наблюдения' },
  switzerland: { town:'Кантонский ратхаус', house:'Альпийский шале', farm:'Горная ферма', storehouse:'Шпайхер кантона', barracks:'Пехотный арсенал', temple:'Горная кирха', castle:'Альпийская цитадель', port:'Речной причал', shipyard:'Озерная верфь', stable:'Конный двор кантона', market:'Кантонский торг', tower:'Перевальная башня' },
  pirates: { town:'Каперская бухта', house:'Портовая таверна', farm:'Островное хозяйство', storehouse:'Контрабандный склад', barracks:'Пиратский лагерь', temple:'Морская часовня', castle:'Форт в бухте', port:'Пиратская гавань', shipyard:'Верфь корсаров', stable:'Пристанский загон', market:'Торговый рынок', tower:'Маячная башня' }
};
export function getFactionBuildingName(factionKey, type) {
  const key = String(factionKey || '').split('::').at(-1);
  return FACTION_BUILDING_NAMES[key]?.[type] || BUILDINGS[type]?.name || String(type || 'Постройка');
}
