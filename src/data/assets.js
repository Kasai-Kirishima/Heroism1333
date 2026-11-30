/**
 * 2D UI asset registry. These images are interface icons, heraldic banners,
 * decorative frames and tiling textures; the scene geometry is still generated
 * by the game's Three.js models and is not replaced by pictures.
 */
export const FLAG_ASSETS = Object.freeze({
  england: './assets/flags/england.png', france: './assets/flags/france.png', hre: './assets/flags/hre.png',
  poland: './assets/flags/poland.png', teutons: './assets/flags/teutons.png', lithuania: './assets/flags/lithuania.png',
  novgorod: './assets/flags/novgorod.png', horde: './assets/flags/horde.png', venice: './assets/flags/venice.png',
  genoa: './assets/flags/genoa.png', mamluks: './assets/flags/mamluks.png', byzantium: './assets/flags/byzantium.png',
  yuan: './assets/flags/yuan.png', kamakura: './assets/flags/kamakura.png', scotland: './assets/flags/scotland.png',
  norway: './assets/flags/norway.png', brodniki: './assets/flags/brodniki.png', galicia: './assets/flags/galicia.png',
  serbia: './assets/flags/serbia.png', georgia: './assets/flags/georgia.png', assassins: './assets/flags/assassins.png',
  switzerland: './assets/flags/switzerland.png', pirates: './assets/flags/pirates.png'
});

export const RESOURCE_ICON_ASSETS = Object.freeze({
  food: './assets/icons/resources/food.png', wood: './assets/icons/resources/wood.png',
  stone: './assets/icons/resources/stone.png', gold: './assets/icons/resources/gold.png'
});

export const BUILDING_ICON_ASSETS = Object.freeze({
  town: './assets/sprites/buildings/castle-gatehouse.png', house: './assets/sprites/buildings/english-timber-house.png',
  storehouse: './assets/icons/resources/barrel.png', market: './assets/sprites/buildings/merchant-tent.png',
  diplomacy: './assets/sprites/ui/strategy-diplomacy.png', pigeonPost: './assets/icons/military/laurel.png',
  farm: './assets/sprites/buildings/farmstead.png', livestock: './assets/sprites/buildings/stable-building.png',
  mill: './assets/sprites/buildings/windmill.png', slaughterhouse: './assets/icons/resources/meat.png',
  smithy: './assets/sprites/buildings/blacksmith-workshop.png', mine: './assets/icons/resources/iron.png',
  quarry: './assets/icons/resources/stone.png', sawmill: './assets/icons/resources/wood.png',
  workshop: './assets/icons/military/gear.png', barracks: './assets/icons/military/sword.png',
  archery: './assets/icons/military/sword.png', stable: './assets/sprites/buildings/stable-building.png',
  cavalry: './assets/sprites/buildings/stable-building.png', recruitment: './assets/icons/military/helmet.png',
  officerAcademy: './assets/icons/military/laurel.png', factionHall: './assets/sprites/buildings/stone-watchtower.png',
  castle: './assets/sprites/buildings/blue-banner-keep.png', wall: './assets/icons/buildings/wall.png',
  gate: './assets/icons/buildings/wall.png', tower: './assets/sprites/buildings/stone-watchtower.png',
  camp: './assets/sprites/buildings/merchant-tent.png', institute: './assets/icons/military/scroll.png',
  temple: './assets/sprites/buildings/gothic-chapel.png', infirmary: './assets/icons/military/confirm.png',
  laboratory: './assets/icons/military/gear.png', port: './assets/sprites/buildings/harbour-dock.png',
  shipyard: './assets/sprites/buildings/harbour-dock.png', road: './assets/sprites/nature/dirt-path.png',
  bridge: './assets/sprites/bridges/stone-arched-bridge.png'
});

export const UNIT_ICON_ASSETS = Object.freeze({
  worker: './assets/sprites/units/worker.png', swordsman: './assets/sprites/units/swordsman.png',
  spearman: './assets/sprites/units/spearman.png', archer: './assets/sprites/units/archer.png',
  crossbowman: './assets/sprites/units/crossbowman.png', heavyInfantry: './assets/sprites/units/shieldbearer.png',
  shieldbearer: './assets/sprites/units/shieldbearer.png', lightCavalry: './assets/sprites/units/cavalry-scout.png',
  heavyCavalry: './assets/sprites/units/heavy-cavalry.png', horseArcher: './assets/sprites/units/mounted-archer.png',
  tradeShip: './assets/sprites/naval/merchant-carrack.png', transportShip: './assets/sprites/naval/coastal-sailing-ship.png',
  warGalley: './assets/sprites/naval/light-trading-ship.png'
});

export const ACTION_ICON_ASSETS = Object.freeze({
  build: './assets/sprites/buildings/english-timber-house.png', train: './assets/sprites/units/swordsman.png',
  'train-worker': './assets/sprites/units/worker.png', move: './assets/icons/military/star.png',
  'attack-move': './assets/icons/military/sword.png', hold: './assets/icons/military/shield.png',
  gather: './assets/icons/resources/wood.png', 'select-town': './assets/sprites/buildings/castle-gatehouse.png'
});

export const ENVIRONMENT_ICON_ASSETS = Object.freeze({
  sun: './assets/icons/environment/sun.png', moon: './assets/icons/environment/moon.png',
  cloud: './assets/icons/environment/cloud.png', rain: './assets/icons/environment/rain.png',
  snow: './assets/icons/environment/snow.png', fog: './assets/icons/environment/fog.png',
  fire: './assets/icons/environment/fire.png', water: './assets/icons/environment/water.png'
});
