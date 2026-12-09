'use strict';
// ======================================================================
//  Dauerhafte Fortschritte (Sternenstaub, Forschung, Freischaltungen)
// ======================================================================

const META_KEY = 'sternenflucht_meta_v1';

const META_UPGRADES = [
  { id: 'hull',      name: 'Verstärkter Rumpf',    desc: '+4 maximaler Rumpf pro Stufe.',                         cost: [40, 80, 140] },
  { id: 'scrap',     name: 'Startkapital',         desc: '+20 Schrott zu Beginn pro Stufe.',                      cost: [30, 60, 100] },
  { id: 'fuel',      name: 'Treibstoffreserve',    desc: '+3 Treibstoff zu Beginn pro Stufe.',                    cost: [25, 50] },
  { id: 'missiles',  name: 'Munitionslager',       desc: '+3 Raketen zu Beginn pro Stufe.',                       cost: [25, 50] },
  { id: 'reactor',   name: 'Überladener Reaktor',  desc: '+1 Reaktorenergie pro Stufe.',                          cost: [60, 120] },
  { id: 'shield',    name: 'Schildkalibrierung',   desc: 'Schilde laden 10 % schneller pro Stufe.',               cost: [50, 100] },
  { id: 'veteran',   name: 'Veteranenausbildung',  desc: 'Start-Crew beginnt mit Stufe 1 in ihrer Stationsfertigkeit (Stufe 2: auch Reparatur & Kampf).', cost: [80, 140] },
  { id: 'extracrew', name: 'Zusätzlicher Rekrut',  desc: 'Ein zusätzliches Crewmitglied (freigeschaltetes Volk) zu Beginn.', cost: [100] },
  { id: 'trade',     name: 'Händlerkontakte',      desc: '−10 % Ladenpreise pro Stufe.',                          cost: [50, 100] },
  { id: 'module',    name: 'Prototyp-Modul',       desc: 'Beginne jeden Flug mit einem zufälligen Modul.',        cost: [90] },
  { id: 'salvage',   name: 'Bergungsexperten',     desc: '+15 % Sternenstaub pro Stufe.',                         cost: [60, 120] },
];

const RACE_UNLOCK_COST = { voltari: 60, golemit: 60, mechanoid: 70 };

function defaultMeta() {
  return {
    dust: 0,
    upgrades: {},
    ships: { aurora: true },
    races: { mensch: true, kryll: true, sylphe: true },
    variants: {}, best: {}, lastDiff: 'normal',
    stats: { runs: 0, wins: 0, bestSector: 0, kills: 0, totalDust: 0 },
  };
}

let meta = loadMeta();

function loadMeta() {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (raw) {
      const m = JSON.parse(raw);
      const d = defaultMeta();
      return Object.assign(d, m, {
        upgrades: Object.assign({}, m.upgrades),
        ships: Object.assign(d.ships, m.ships),
        races: Object.assign(d.races, m.races),
        variants: Object.assign({}, m.variants), best: Object.assign({}, m.best),
        stats: Object.assign(d.stats, m.stats),
      });
    }
  } catch (e) { /* Speicher nicht verfügbar */ }
  return defaultMeta();
}
function saveMeta() {
  try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { /* ignorieren */ }
}
function metaLvl(id) { return meta.upgrades[id] || 0; }
function unlockedRaces() { return Object.keys(RACES).filter(r => meta.races[r]); }

function buyMetaUpgrade(id) {
  const u = META_UPGRADES.find(x => x.id === id);
  const lvl = metaLvl(id);
  if (!u || lvl >= u.cost.length) return false;
  const c = u.cost[lvl];
  if (meta.dust < c) return false;
  meta.dust -= c;
  meta.upgrades[id] = lvl + 1;
  saveMeta();
  return true;
}
function buyShip(key) {
  const s = PLAYER_SHIPS[key];
  if (meta.ships[key] || meta.dust < s.cost) return false;
  meta.dust -= s.cost;
  meta.ships[key] = true;
  saveMeta();
  return true;
}
function buyRace(key) {
  const c = RACE_UNLOCK_COST[key];
  if (meta.races[key] || meta.dust < c) return false;
  meta.dust -= c;
  meta.races[key] = true;
  saveMeta();
  return true;
}
function resetMeta() {
  meta = defaultMeta();
  saveMeta();
}
