const NAMES = {
  england: [['Thomas','William','Edward','Henry','Richard','Geoffrey'], ['Fletcher','Miller','Baker','de Warenne','Percy','Beauchamp']],
  france: [['Jean','Pierre','Guillaume','Étienne','Hugues','Louis'], ['de Montfort','de Blois','Dufour','Leroy','de Brienne','Moreau']],
  hre: [['Heinrich','Konrad','Friedrich','Otto','Albrecht','Ulrich'], ['von Falken','Schneider','von Hohen','Müller','von Eber','Keller']],
  poland: [['Jan','Mikołaj','Władysław','Kazimierz','Piotr','Stanisław'], ['Kowal','Nowak','Łaski','Mazur','Czartoryski','Wojciech']],
  teutons: [['Dietrich','Werner','Siegfried','Ludwig','Hartmann','Günther'], ['von Rastenburg','von Elbing','Krause','von Thorn','Schulz','von Kulm']],
  lithuania: [['Algirdas','Kęstutis','Mindaugas','Vytautas','Dausprungas','Rimvydas'], ['Gedgaudas','Narbutas','Butrimas','Sakalauskas','Radvila','Vaidila']],
  novgorod: [['Иван','Михаил','Ярослав','Василий','Алексей','Гаврила'], ['Медведев','Остромиров','Лукич','Борецкий','Мстиславский','Захарьин']],
  horde: [['Temir','Batu','Ordu','Kulan','Sartaq','Berk'], ['Borjigin','Toghan','Mergen','Qutluq','Arslan','Suldus']],
  venice: [['Marco','Andrea','Lorenzo','Niccolò','Pietro','Giacomo'], ['Contarini','Morosini','Falier','Dandolo','Ziani','Loredan']],
  genoa: [['Guglielmo','Oberto','Simone','Lanfranco','Tommaso','Raffaele'], ['Doria','Spinola','Grimaldi','Fieschi','Cattaneo','di Negro']],
  mamluks: [['Aziz','Qutuz','Baybars','Nasir','Aybak','Tuman'], ['al-Masri','al-Dimashqi','al-Halabi','al-Kurdi','al-Qahiri','al-Turki']],
  byzantium: [['Alexios','Andronikos','Manuel','Theodoros','Konstantinos','Ioannes'], ['Palaiologos','Komnenos','Kantakouzenos','Laskaris','Doukas','Phokas']],
  yuan: [['Toghto','Bayan','Temür','Altan','Qubilai','Öljei'], ['Borjigin','Önggüd','Qonggirad','Barga','Tatar','Merkit']],
  kamakura: [['Yoshinari','Tadamori','Masatsura','Kiyomori','Yoshitada','Norimasa'], ['Mori','Saitō','Hōjō','Ashikaga','Nitta','Uesugi']],
  scotland: [['Alasdair','Duncan','Fergus','Ewan','Malcolm','Iain'], ['Campbell','Fraser','Douglas','Murray','MacLeod','Graham']],
  norway: [['Eirik','Magnus','Olav','Harald','Sigurd','Bjorn'], ['Håkonsson','Erlendsson','Arnesson','Torfinnsson','Guttormsen','Ragnvaldsson']],
  brodniki: [['Мирослав','Всеволод','Ростислав','Твердило','Добрыня','Ратибор'], ['Берест','Луговой','Соколов','Черниговец','Переправа','Долгий']],
  galicia: [['Данило','Лев','Роман','Мстислав','Василько','Олег'], ['Галицкий','Перемышльский','Волынец','Дорогичинский','Белзский','Звенигородец']],
  serbia: [['Stefan','Vukan','Miloš','Rastko','Uroš','Lazar'], ['Nemanjić','Branković','Vojinović','Mrnjavčević','Hrebeljanović','Obilić']],
  georgia: [['Giorgi','David','Demetre','Ivane','Zakaria','Tamar'], ['Dadiani','Jaqeli','Orbeliani','Amilakhvari','Toreli','Meskheti']],
  assassins: [['Rashid','Yusuf','Farhad','Nasir','Kamal','Hakim'], ['al-Razi','al-Kirmani','ibn Tahir','al-Mazandarani','al-Basri','al-Qazwini']],
  switzerland: [['Ulrich','Arnold','Werner','Kuno','Konrad','Rudolf'], ['von Uri','am Bach','von Schwyz','Müller','von Unterwalden','Imhof']],
  pirates: [['Bastian','Rui','Mateo','Sandro','Luca','Gaspar'], ['Blackwake','Redhand','Stormcrow','Saltborn','Marlowe','Vane']]
};

const hashString = value => {
  let h = 2166136261;
  for (const ch of String(value)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
};

export function generateUnitName(factionKey, unitId) {
  const key = String(factionKey || 'england').split('::').at(-1);
  const [given, family] = NAMES[key] || NAMES.england;
  const seed = hashString(`${key}:${unitId}`);
  return `${given[seed % given.length]} ${family[(seed >>> 8) % family.length]}`;
}

export const UNIT_NAME_FACTIONS = Object.freeze(Object.keys(NAMES));
