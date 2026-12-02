# Heroizm 1333 v0.12.5

## v0.12.5 — оптимизация больших сражений

- Проверка проходимости юнита обходит spatial grid напрямую и прекращает поиск на первом столкновении; больше не создаёт отдельные массивы соседних зданий и юнитов при каждом перемещении.
- Поиск ближайшей боевой цели выполняется одним проходом по соседним ячейкам: убраны временные списки, `map` и сортировка для каждого запроса.
- Лекари кэшируют выбранную цель на короткий интервал; выбор самого раненого союзника реализован одним проходом без `filter` и `sort`.
- Стратегический тик каждой фракции повторно использует один рассчитанный список вражеских бойцов для оценки угроз и контр-набора армии.
- В A* ключ ячейки заменён со строки координат на числовой индекс, сокращая строковые операции в поиске пути.
- Добавлены регрессионные тесты оптимизированного поиска цели, выбора цели лечения, столкновений и навигации.
- Автоматические тесты: 127/127 пройдены; синтаксическая проверка всех JS-файлов пройдена.

# Previous versions

# Heroizm 1333 v0.12.4

## v0.12.2 — производительность юнитов и баланс ИИ

- Оптимизирована работа отрядов: пространственная сетка юнитов перестраивается раз в 0,24 секунды, а не на каждом шаге симуляции; перемещения между обновлениями корректно обновляют ячейки сетки.
- Снижена частота индивидуальных проверок поведения вражеских юнитов (примерно раз в 0,92–1,34 секунды вместо 0,58–0,90), при этом движение, бой и выполнение приказов продолжаются каждый шаг.
- ИИ ослаблен без отключения базовых систем: меньше стартового преимущества в экономике и лимите армии, медленнее набор войск и реже волны атак; уровни сложности по-прежнему различаются.
- Сохранены функции v0.12.1: пауза и шаг в режиме наблюдения, имена правителей, скрытая полоса подсказок клавиш и выбор раскладки управления камерой.


## v0.12.4

- Added finer time-acceleration presets from ×0.25 to ×128, including intermediate rates such as ×1.25, ×1.75, ×2.25, ×2.75 and ×5.5.
- Observer mode is inspection-only: pause freezes simulation while the camera, faction selection, statistics panel and rendering remain available. Gameplay hotkeys are ignored; camera movement, pause, speed controls and the observer dashboard hotkey still work.
- Added a visible top-bar entry to the observer dashboard and a responsive modal layout. Faction details show unit composition with percentages, buildings by type and every resource balance (including zero values).
- Bot colours use a high-contrast, hue-separated palette. Added a random AI personality choice and a shared difficulty selector that applies one level to all computer factions.
- AI construction priorities now vary by strategy: defensive factions favour towers/castles, military factions favour barracks/workshops, economic factions favour markets/mills/storehouses, and naval factions prioritise ports/shipyards. Existing staged wall-and-gate construction remains active.
- Improved coastal route recovery with wider, coarser A* retries, a larger bounded search budget, correct bridge-cache completion handling, and a cooldown after repeated unreachable-route attempts.
- Selecting a completed production building now lets the player assign up to three nearby free workers (four for a farm) without selecting the workers separately. Touch targeting and right-click assignment cover all production buildings.
- Added a direct 90-degree rotate action to the selected-building panel. Clarified the observer setup control: one selected faction corresponds to one starting location.
- Automated verification: 122 tests passed; all JavaScript modules pass syntax checks. Full live WebGL match verification remains environment-dependent on the external Three.js CDN.

## v0.12.3
- Observer dashboard can be dragged around the game viewport; position persists locally and is clamped to the viewport.
- Clarified that the location/faction count setting controls the number of factions (one faction per starting location), not terrain features.
- Retained observer pause/step, bot ruler names, hidden-but-functional hotkeys, and selectable camera keyboard layouts.
- Retained AI pacing and unit spatial-index caching from v0.12.2.
