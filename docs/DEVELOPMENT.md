# Техническое устройство прототипа 0.2

## Запуск

`index.html` загружает `src/main.js`. Главное меню создаётся до инициализации 3D-сцены. По нажатию «Начать игру» параметры выбранных фракций и карты передаются в `Game`. Three.js 0.170.0 подключается через import map из jsDelivr CDN.

## Модули

- `main.js` — стартовое меню, 23 фракции, параметры генерации, загрузка JSON-карты и запуск партии.
- `menu.css` — оформление меню и панели редактора.
- `core/scene.js` — WebGL renderer, камера, свет, heightfield terrain и трава.
- `core/terrain.js` — процедурная высота карты, холмы, вода, sculpt кисти, координатная проверка проходимости и экспорт карты.
- `core/world.js` — сущности, стартовые поселения, генерация ресурсных узлов, строительство и простая логика ИИ-состояния.
- `core/models.js` — временные процедурные модели зданий, бойцов и ресурсов.
- `core/input.js` — выбор, рамка выделения, клики по целям, атака-марш, камера и клавиши.
- `core/game.js` — игровой цикл, перемещение, атака, снаряды, экономика, строительство, тренировка войск и стратегические тики ИИ.
- `core/time-control.js` — допустимые скорости симуляции и разбиение ускоренного шага на безопасные подшаги.
- `data/catalog.js` — фракции, здания, классы войск и тестовый баланс.
- `ui/hud.js` — ресурсы, сведения о выбранном объекте, команды и мини-карта.

## Боевая логика

Правый клик по противнику задаёт прямую атаку. Режим атаки-марша (F) задаёт точку продвижения и периодически ищет в радиусе ближайшие вражеские отряды/постройки. Юниты подходят к цели через индивидуальные позиции вокруг неё, чтобы не складываться в одну точку. Бездействующая боевая пехота отвечает на близкие угрозы. Лучники используют движущиеся снаряды.

ИИ защищает область базы, содержит рабочих, добывающих локальные ресурсы, пополняет очередь казарм и периодически отправляет наступательные группы. Он выбирает цели вблизи наступающего отряда и может переключаться между вражескими юнитами и постройками. Сложных фланговых приказов, формаций, осадного поведения и долгосрочной дипломатии пока нет.

## Карта

`Terrain` хранит высотную сетку на основе процедурной функции, seeded hills, списка водоёмов и списка изменений кистью. Пользовательский JSON включает размер, сид, параметры рельефа, холмы, озёра и изменения. Экспортированный файл может быть загружен из главного меню.

## Известные ограничения

- Three.js загружается с CDN; для игры требуется интернет.
- Навигация пока использует прямое движение с локальным обходом воды/крутых перепадов; полноценный A* отсутствует.
- Экономика использует абстрактное добавление ресурсов, а не физические обозы.
- ИИ имеет базовую экономику и волновые атаки, но не строит осадные планы и не выполняет сложные тактические обходы.
- Фракции выбираются из полного списка, но уникальные войска/бонусы пока не подключены.
- Модели геометрические, без финальных анимаций, аудио и оптимизации под армии тысяч юнитов.

## Проверка перед расширением

После каждой системной правки проверять: запуск из GitHub Pages, стартовую генерацию трёх размеров карты, загрузку экспортированного JSON, строительство на разной высоте, проходимость возле озёр, выделение отряда, атаку по клику, атаку-марш и одну волну ИИ. Числа баланса считать тестовыми до игровых испытаний.


## Achievements profile (0.8.3)

`src/core/achievements.js` owns the browser-local profile, unlock conditions, progress counters and localStorage persistence. `HUD` shows the achievement library and unlock notifications. `Game` records the gameplay events. Keep unlock conditions in the tracker and record events at the source of truth (construction completion, unit completion, resource gather, target destruction, victory/defeat). This is intentionally independent of Steamworks so GitHub Pages remains a static web deployment. A future native Steam build can map the same achievement IDs to Steamworks definitions.


## Скорость времени и кадры

Рендер выполняется через `requestAnimationFrame` и не имеет программного лимитера FPS; фактическая частота кадров зависит от браузера и частоты обновления дисплея. Для устойчивости симуляция ограничивает реальный delta time при резком переключении вкладки и разбивает ускоренные игровые шаги на отрезки не более 1/30 секунды. Это ограничивает величину игрового шага, а не количество кадров рендера. Допустимые скорости хранятся в `core/time-control.js`; пауза остаётся отдельным флагом.


## Performance hot paths (0.12.5)

The highest-frequency unit routines must avoid allocating neighbour arrays. `Game.canOccupyUnitPosition()` now scans only nearby spatial-grid buckets and exits on the first collision. `Game.findHostileFor()` scores candidates during one pass rather than building/filtering/sorting temporary arrays. Healers cache an injured ally briefly and select a replacement in one pass. `strategyTick()` reuses the computed hostile combat roster for nearby threat pressure and recruitment. A* uses numeric local cell IDs for its `best`, `came`, and `closed` collections to avoid string key creation/parsing. Preserve these properties when extending unit movement or tactical AI.
