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
  town: './assets/icons/buildings/castle.png', house: './assets/icons/buildings/house.png',
  storehouse: './assets/icons/resources/barrel.png', market: './assets/icons/military/scales.png',
  diplomacy: './assets/icons/military/scroll.png', pigeonPost: './assets/icons/military/laurel.png',
  farm: './assets/icons/buildings/field.png', livestock: './assets/icons/resources/meat.png',
  mill: './assets/icons/buildings/mill.png', slaughterhouse: './assets/icons/resources/meat.png',
  smithy: './assets/icons/buildings/smithy.png', mine: './assets/icons/resources/iron.png',
  quarry: './assets/icons/resources/stone.png', sawmill: './assets/icons/resources/wood.png',
  workshop: './assets/icons/military/gear.png', barracks: './assets/icons/military/sword.png',
  archery: './assets/icons/military/sword.png', stable: './assets/icons/military/shield.png',
  cavalry: './assets/icons/military/crown.png', recruitment: './assets/icons/military/helmet.png',
  officerAcademy: './assets/icons/military/laurel.png', factionHall: './assets/icons/military/shield.png',
  castle: './assets/icons/buildings/castle.png', wall: './assets/icons/buildings/wall.png',
  gate: './assets/icons/buildings/wall.png', tower: './assets/icons/buildings/cathedral.png',
  camp: './assets/icons/military/shield.png', institute: './assets/icons/military/scroll.png',
  temple: './assets/icons/buildings/temple.png', infirmary: './assets/icons/military/confirm.png',
  laboratory: './assets/icons/military/gear.png', port: './assets/icons/buildings/port.png',
  shipyard: './assets/icons/buildings/port.png', road: './assets/icons/buildings/field.png'
});

export const UNIT_ICON_ASSETS = Object.freeze({
  worker: './assets/icons/buildings/field.png', swordsman: './assets/icons/military/sword.png',
  spearman: './assets/icons/military/shield.png', archer: './assets/icons/military/sword.png',
  crossbowman: './assets/icons/military/sword.png', heavyInfantry: './assets/icons/military/helmet.png',
  shieldbearer: './assets/icons/military/shield.png'
});

export const ACTION_ICON_ASSETS = Object.freeze({
  build: './assets/icons/military/gear.png', train: './assets/icons/military/helmet.png',
  'train-worker': './assets/icons/buildings/field.png', move: './assets/icons/military/star.png',
  'attack-move': './assets/icons/military/sword.png', hold: './assets/icons/military/shield.png',
  gather: './assets/icons/resources/wood.png', 'select-town': './assets/icons/buildings/castle.png'
});

export const ENVIRONMENT_ICON_ASSETS = Object.freeze({
  sun: './assets/icons/environment/sun.png', moon: './assets/icons/environment/moon.png',
  cloud: './assets/icons/environment/cloud.png', rain: './assets/icons/environment/rain.png',
  snow: './assets/icons/environment/snow.png', fog: './assets/icons/environment/fog.png',
  fire: './assets/icons/environment/fire.png', water: './assets/icons/environment/water.png'
});
