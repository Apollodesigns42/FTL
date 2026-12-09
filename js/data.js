'use strict';
// ======================================================================
//  Spieldaten: Völker, Fertigkeiten, Systeme, Waffen, Module, Schiffe
// ======================================================================

const TILE = 34;

const RACES = {
  mensch: {
    name: 'Mensch', color: '#f0c896', hp: 100, speed: 1.0, repair: 1.0, combat: 1.0, xp: 1.5, price: 45,
    desc: 'Anpassungsfähig. Lernen alle Fertigkeiten 50 % schneller.'
  },
  kryll: {
    name: 'Kryll', color: '#8fd14f', hp: 100, speed: 1.35, repair: 0.6, combat: 1.4, xp: 1, price: 55,
    desc: 'Insektoide Krieger. Schnell und brutal im Nahkampf, aber miserable Techniker.'
  },
  sylphe: {
    name: 'Sylphe', color: '#5ee0b8', hp: 90, speed: 1.0, repair: 1.3, combat: 0.7, xp: 1, regen: 1.5, price: 50,
    desc: 'Pflanzenwesen. Regenerieren ständig Gesundheit und sind geschickte Techniker.'
  },
  voltari: {
    name: 'Voltari', color: '#ffe066', hp: 70, speed: 1.0, repair: 1.0, combat: 0.8, xp: 1, power: 1, explode: true, price: 60,
    desc: 'Energiewesen. Versorgen das System in ihrem Raum mit +1 Energie. Entladen sich beim Tod und verletzen Feinde.'
  },
  golemit: {
    name: 'Golemit', color: '#c08a5a', hp: 160, speed: 0.6, repair: 0.9, combat: 1.2, xp: 1, fireImmune: true, price: 55,
    desc: 'Lebender Fels. Sehr robust und immun gegen Feuer, aber langsam.'
  },
  mechanoid: {
    name: 'Mechanoid', color: '#9ab8e0', hp: 110, speed: 0.9, repair: 2.0, combat: 0.9, xp: 0.5, noO2: true, regen: 0.4, price: 50,
    desc: 'Roboter. Brauchen keinen Sauerstoff, reparieren doppelt so schnell und sich selbst langsam, lernen aber langsam.'
  },
};
const BASE_RACES = ['mensch', 'kryll', 'sylphe'];

const NAMES = {
  generic: ['Ada', 'Bram', 'Cora', 'Dex', 'Elin', 'Falk', 'Gwen', 'Hiro', 'Ilka', 'Jaro', 'Kira', 'Lio', 'Mara', 'Nils',
    'Oda', 'Pax', 'Quin', 'Rhea', 'Sven', 'Tara', 'Ulf', 'Vega', 'Wim', 'Xara', 'Yuri', 'Zoe', 'Ari', 'Bex', 'Dorn',
    'Fenn', 'Juna', 'Kael', 'Lumi', 'Mika', 'Nova', 'Orin', 'Pia', 'Rune', 'Sola', 'Tilo', 'Vik', 'Wren', 'Ilse', 'Jonas'],
  kryll: ['Kzzt', 'Rrik', "Tchak", 'Ixil', 'Zzra', 'Krrn', "Vex'k", 'Skrii', 'Tikk', 'Zarrk'],
  voltari: ['Ohm', 'Volta', 'Ampera', 'Flux', 'Ion', 'Lumen', 'Funke', 'Arc', 'Tesla', 'Kilo'],
  golemit: ['Granit', 'Basalt', 'Obsid', 'Quarz', 'Feldspat', 'Schiefer', 'Gneis', 'Marmor', 'Onyx', 'Jaspis'],
  mechanoid: ['M-7', 'KX-3', 'Einheit 9', 'RX-12', 'B-0T', 'Servo', 'Q-11', 'Zahnrad', 'V-42', 'Logik'],
  sylphe: ['Liriel', 'Moos', 'Farn', 'Ysa', 'Blattwind', 'Tau', 'Mistel', 'Efeu', 'Linde', 'Salbei'],
};
function randomName(race) {
  const pool = NAMES[race] || NAMES.generic;
  return pick(race === 'mensch' ? NAMES.generic : pool);
}

const SKILLS = {
  pilot:   { name: 'Steuern',   icon: '🧭', th: [5, 15] },
  engines: { name: 'Antrieb',   icon: '🔥', th: [5, 15] },
  weapons: { name: 'Waffen',    icon: '⚔️', th: [6, 18] },
  shields: { name: 'Schilde',   icon: '🛡️', th: [8, 24] },
  repair:  { name: 'Reparatur', icon: '🔧', th: [6, 18] },
  combat:  { name: 'Kampf',     icon: '✊', th: [5, 15] },
};

const SYSTEMS = {
  shields:    { name: 'Schilde',        icon: '🛡️', max: 8, base: 28, mann: true,  powered: true,  desc: 'Je 2 Energie = 1 Schildschicht. Blockt Laser, Splitter und Ionen.' },
  engines:    { name: 'Antrieb',        icon: '🔥', max: 8, base: 18, mann: true,  powered: true,  desc: 'Erhöht Ausweichchance und FTL-Ladegeschwindigkeit.' },
  weapons:    { name: 'Waffen',         icon: '⚔️', max: 8, base: 32, mann: true,  powered: true,  desc: 'Kapazität für Waffen. Besetzt: Waffen laden schneller.' },
  oxygen:     { name: 'Sauerstoff',     icon: '💨', max: 3, base: 25, mann: false, powered: true,  desc: 'Füllt den Sauerstoff an Bord nach.' },
  medbay:     { name: 'Krankenstation', icon: '✚',  max: 3, base: 30, mann: false, powered: true,  desc: 'Heilt Crew im Raum. Höhere Stufen heilen schneller.', install: 60 },
  teleporter: { name: 'Teleporter',     icon: '⇄',  max: 3, base: 40, mann: false, powered: true,  desc: 'Beamt Crew aus dem Teleporterraum auf das Feindschiff. Höhere Stufen: kürzere Abklingzeit.', install: 85 },
  cloak:      { name: 'Tarnfeld',       icon: '◌',  max: 3, base: 45, mann: false, powered: true,  desc: 'Kurzzeitig getarnt: +60 % Ausweichen, Feindwaffen laden nicht.', install: 95 },
  doors:      { name: 'Türsystem',      icon: '🚪', max: 4, base: 22, mann: false, powered: false, desc: 'Steuert Türen und Luftschleusen. Jede Stufe macht die Türen stabiler – Eindringlinge brauchen länger, um sie aufzubrechen.' },
  pilot:      { name: 'Cockpit',        icon: '🧭', max: 3, base: 25, mann: true,  powered: false, desc: 'Muss besetzt sein, um auszuweichen und zu springen. Ab Stufe 2: Autopilot (halbe Ausweichchance).' },
  sensors:    { name: 'Sensoren',       icon: '👁️', max: 3, base: 25, mann: false, powered: false, desc: '1: feindliche Crew sichtbar · 2: feindliche Waffenladung · 3: Leuchtfeuer auf der Karte.' },
};
const SYS_ORDER = ['shields', 'engines', 'weapons', 'oxygen', 'medbay', 'teleporter', 'cloak', 'doors', 'pilot', 'sensors'];
const ENGINE_EVADE = [0, 5, 10, 15, 20, 25, 28, 31, 35];

function upgradeCost(key, lvl) { return Math.round(SYSTEMS[key].base * (0.5 + lvl * 0.4)); }
function reactorCost(r) { return 18 + r * 2; }

// type: laser | ion | missile | beam | flak
const WEAPONS = {
  pulse1:  { name: 'Pulslaser I',      type: 'laser',   power: 1, charge: 9, shots: 2, dmg: 1, price: 40, tier: 1 },
  heavy:   { name: 'Schwerer Laser',   type: 'laser',   power: 1, charge: 9,  shots: 1, dmg: 2, fire: 0.1, price: 50, tier: 1 },
  ion1:    { name: 'Ionenstoß',        type: 'ion',     power: 1, charge: 8,  shots: 1, dmg: 1, price: 35, tier: 1 },
  dart:    { name: 'Pfeilrakete',      type: 'missile', power: 1, charge: 9,  shots: 1, dmg: 2, breach: 0.15, price: 40, tier: 1 },
  beam1:   { name: 'Fokusstrahl',      type: 'beam',    power: 1, charge: 12, dmg: 2, price: 30, tier: 1 },
  pulse2:  { name: 'Pulslaser II',     type: 'laser',   power: 2, charge: 12, shots: 3, dmg: 1, price: 65, tier: 2 },
  flak:    { name: 'Splitterkanone',   type: 'flak',    power: 2, charge: 14, shots: 3, dmg: 1, price: 65, tier: 2 },
  incend:  { name: 'Brandrakete',      type: 'missile', power: 2, charge: 14, shots: 1, dmg: 2, fire: 0.8, price: 55, tier: 2 },
  beam2:   { name: 'Lanzenstrahl',     type: 'beam',    power: 3, charge: 17, dmg: 4, fire: 0.25, price: 85, tier: 3 },
  burst:   { name: 'Salvenlaser',      type: 'laser',   power: 3, charge: 13, shots: 4, dmg: 1, price: 90, tier: 3 },
  heavy2:  { name: 'Schwerer Laser II',type: 'laser',   power: 2, charge: 13, shots: 2, dmg: 2, fire: 0.15, price: 85, tier: 3 },
  ion2:    { name: 'Ionenhammer',      type: 'ion',     power: 3, charge: 12, shots: 2, dmg: 1, price: 70, tier: 2 },
  torpedo: { name: 'Breschtorpedo',    type: 'missile', power: 3, charge: 18, shots: 1, dmg: 4, breach: 0.6, fire: 0.2, price: 80, tier: 3 },
  plasma:  { name: 'Plasmawerfer',     type: 'laser',   power: 2, charge: 15, shots: 1, dmg: 3, fire: 0.3, breach: 0.3, price: 75, tier: 2 },
};
const WEAPON_TYPE_NAMES = { laser: 'Laser', ion: 'Ionen', missile: 'Rakete', beam: 'Strahl', flak: 'Splitter' };
function weaponInfo(key) {
  const w = WEAPONS[key];
  const parts = [WEAPON_TYPE_NAMES[w.type], `⚡${w.power}`, `⏱${w.charge}s`];
  if (w.type === 'ion') parts.push(`${w.shots || 1}× Ionen`);
  else if (w.type === 'beam') parts.push(`${w.dmg} Schaden (minus Schilde)`);
  else parts.push(`${w.shots || 1}× ${w.dmg} Schaden`);
  if (w.type === 'missile') parts.push('ignoriert Schilde, braucht Raketen');
  if (w.fire) parts.push(`🔥${Math.round(w.fire * 100)}%`);
  if (w.breach) parts.push(`Bresche ${Math.round(w.breach * 100)}%`);
  return parts.join(' · ');
}

const MODULES = {
  scrap:     { name: 'Schrottmagnet',      price: 50, desc: '+15 % Schrott aus allen Quellen.' },
  loader:    { name: 'Autolader',          price: 60, desc: 'Waffen laden 10 % schneller.' },
  shieldamp: { name: 'Schildverstärker',   price: 55, desc: 'Schilde laden 25 % schneller.' },
  evade:     { name: 'Gyro-Stabilisator',  price: 55, desc: '+7 % Ausweichen.' },
  nano:      { name: 'Nanoreparatur',      price: 65, desc: 'Repariert bei jedem Sprung 1 Rumpfpunkt.' },
  scanner:   { name: 'Fernscanner',        price: 40, desc: 'Zeigt den Inhalt aller Leuchtfeuer auf der Karte.' },
  fuelrec:   { name: 'Treibstoffrecycler', price: 45, desc: '30 % Chance, beim Sprung keinen Treibstoff zu verbrauchen.' },
  ftlboost:  { name: 'FTL-Booster',        price: 50, desc: 'FTL-Antrieb lädt im Kampf 30 % schneller.' },
  armor:     { name: 'Reaktive Panzerung', price: 70, desc: '15 % Chance, einen Rumpftreffer abzulenken.' },
  medic:     { name: 'Nanomediziner',      price: 50, desc: 'Deine Crew regeneriert überall langsam Gesundheit.' },
};
const MAX_MODULES = 3;
const MAX_CREW = 8;
const MAX_CARGO = 4;

// ---------- Grundrisse (Spielerschiffe zeigen nach rechts) ----------
const LAYOUTS = {
  A: [
    { x: 0, y: 1, w: 2, h: 2, slot: 'engines' },
    { x: 2, y: 0, w: 2, h: 1, slot: 'oxygen' },
    { x: 2, y: 1, w: 2, h: 2, slot: 'doors' },
    { x: 2, y: 3, w: 2, h: 1, slot: 'medbay' },
    { x: 4, y: 0, w: 2, h: 1, slot: 'sensors' },
    { x: 4, y: 1, w: 2, h: 2, slot: 'shields' },
    { x: 4, y: 3, w: 2, h: 2, slot: 'teleporter' },
    { x: 6, y: 0, w: 2, h: 1, slot: 'cloak' },
    { x: 6, y: 1, w: 2, h: 2, slot: 'weapons' },
    { x: 6, y: 3, w: 2, h: 1, slot: null },
    { x: 8, y: 1, w: 1, h: 2, slot: 'pilot' },
  ],
  B: [
    { x: 0, y: 1, w: 2, h: 2, slot: 'engines' },
    { x: 2, y: 0, w: 2, h: 1, slot: 'medbay' },
    { x: 2, y: 1, w: 2, h: 2, slot: 'doors' },
    { x: 2, y: 3, w: 2, h: 2, slot: 'teleporter' },
    { x: 4, y: 0, w: 2, h: 2, slot: 'shields' },
    { x: 4, y: 2, w: 2, h: 1, slot: 'oxygen' },
    { x: 4, y: 3, w: 2, h: 1, slot: 'sensors' },
    { x: 6, y: 0, w: 2, h: 1, slot: 'cloak' },
    { x: 6, y: 1, w: 3, h: 2, slot: 'weapons' },
    { x: 6, y: 3, w: 2, h: 1, slot: null },
    { x: 9, y: 1, w: 1, h: 2, slot: 'pilot' },
  ],
  // Kompakter Grundriss (zeigt nach links) für Gegner
  C: [
    { x: 0, y: 1, w: 1, h: 2, slot: 'pilot' },
    { x: 1, y: 1, w: 2, h: 2, slot: 'weapons' },
    { x: 1, y: 0, w: 2, h: 1, slot: 'medbay' },
    { x: 1, y: 3, w: 2, h: 1, slot: 'sensors' },
    { x: 3, y: 0, w: 2, h: 1, slot: 'shields' },
    { x: 3, y: 1, w: 2, h: 2, slot: 'doors' },
    { x: 3, y: 3, w: 2, h: 1, slot: 'oxygen' },
    { x: 5, y: 1, w: 2, h: 2, slot: 'engines' },
    { x: 5, y: 0, w: 2, h: 1, slot: 'teleporter' },
    { x: 5, y: 3, w: 2, h: 1, slot: 'cloak' },
  ],
  // Flaggschiff
  D: [
    { x: 0, y: 1, w: 1, h: 2, slot: 'pilot' },
    { x: 1, y: 0, w: 3, h: 1, slot: 'weapons' },
    { x: 1, y: 1, w: 2, h: 2, slot: 'doors' },
    { x: 1, y: 3, w: 3, h: 1, slot: 'shields' },
    { x: 3, y: 1, w: 2, h: 2, slot: 'sensors' },
    { x: 4, y: 0, w: 2, h: 1, slot: 'medbay' },
    { x: 4, y: 3, w: 2, h: 1, slot: 'oxygen' },
    { x: 5, y: 1, w: 2, h: 2, slot: null },
    { x: 6, y: 0, w: 2, h: 1, slot: 'teleporter' },
    { x: 6, y: 3, w: 2, h: 1, slot: 'cloak' },
    { x: 7, y: 1, w: 2, h: 2, slot: 'engines' },
  ],
};

// ---------- Spielerschiffe ----------
const PLAYER_SHIPS = {
  aurora: {
    name: 'Aurora', cls: 'Forschungskreuzer', layout: 'A', color: '#4f7fd6', hull: 32, reactor: 9, cost: 0,
    systems: { shields: 2, engines: 2, weapons: 3, oxygen: 1, medbay: 1, pilot: 1, sensors: 1, doors: 1 },
    weapons: ['pulse2', 'dart'], crew: [['mensch', 'pilot'], ['mensch', 'engines'], ['kryll', 'weapons']],
    missiles: 8, fuel: 16, scrap: 50, desc: 'Ausgewogenes Allzweckschiff mit Laser und Raketen.'
  },
  bastion: {
    name: 'Bastion', cls: 'Schwerer Geleitkreuzer', layout: 'B', color: '#8a96a0', hull: 34, reactor: 9, cost: 120,
    systems: { shields: 4, engines: 1, weapons: 2, oxygen: 1, medbay: 1, pilot: 1, sensors: 1, doors: 2 },
    weapons: ['heavy', 'pulse1'], crew: [['golemit', 'pilot'], ['golemit', 'shields'], ['mensch', 'weapons']],
    missiles: 4, fuel: 16, scrap: 35, desc: 'Zwei Schildschichten ab Start und eine felsenfeste Golemiten-Crew – aber nur leichte Bewaffnung und langsame Triebwerke.'
  },
  hammer: {
    name: 'Hammer', cls: 'Raketenfregatte', layout: 'A', color: '#c0603a', hull: 28, reactor: 10, cost: 150,
    systems: { shields: 2, engines: 2, weapons: 4, oxygen: 1, medbay: 1, pilot: 1, sensors: 1, doors: 1 },
    weapons: ['dart', 'incend', 'pulse1'], crew: [['mensch', 'pilot'], ['mechanoid', 'engines'], ['mensch', 'weapons']],
    missiles: 18, fuel: 14, scrap: 15, desc: 'Viele Raketen, die Schilde ignorieren – plus ein leichter Laser als Reserve.'
  },
  konstrukt: {
    name: 'Konstrukt', cls: 'Automatenschiff', layout: 'B', color: '#6ca0b8', hull: 30, reactor: 8, cost: 180,
    systems: { shields: 2, engines: 2, weapons: 3, pilot: 2, sensors: 2, doors: 1 },
    weapons: ['ion1', 'heavy', 'pulse1'], crew: [['mechanoid', 'pilot'], ['mechanoid', 'weapons'], ['mechanoid', 'engines']],
    missiles: 6, fuel: 16, scrap: 40, desc: 'Kein Sauerstoff, keine Krankenstation – nur Mechanoiden an Bord. Autopilot ab Start.'
  },
  phantom: {
    name: 'Phantom', cls: 'Tarnfregatte', layout: 'B', color: '#7a5fc0', hull: 26, reactor: 10, cost: 200,
    systems: { shields: 2, engines: 3, weapons: 3, oxygen: 1, medbay: 1, pilot: 1, sensors: 2, cloak: 1, doors: 1 },
    weapons: ['beam1', 'pulse1'], crew: [['sylphe', 'pilot'], ['voltari', 'shields'], ['mensch', 'weapons']],
    missiles: 4, fuel: 16, scrap: 20, desc: 'Tarnfeld und schnelle Triebwerke. Schlag zu und verschwinde.'
  },
  schwarm: {
    name: 'Schwarmträger', cls: 'Enterschiff', layout: 'A', color: '#7fae3a', hull: 30, reactor: 9, cost: 220,
    systems: { shields: 2, engines: 2, weapons: 2, oxygen: 1, medbay: 1, pilot: 1, sensors: 1, teleporter: 1, doors: 1 },
    weapons: ['ion1', 'pulse1'], crew: [['kryll', 'pilot'], ['kryll', 'teleporter'], ['kryll', 'teleporter'], ['mensch', 'weapons']],
    missiles: 4, fuel: 16, scrap: 40, desc: 'Teleporter und drei Kryll-Krieger. Kapere Schiffe, statt sie zu zerstören.'
  },
};

// ---------- Sektoren ----------
const SECTORS = [
  { name: 'Grenzkolonien',       races: ['mensch', 'mensch', 'kryll'],      bg: ['#0b1424', '#1a2850'], faction: 'Piraten' },
  { name: 'Kryll-Brutwelten',    races: ['kryll', 'kryll', 'mensch'],       bg: ['#0f1a10', '#244a22'], faction: 'Kryll' },
  { name: 'Orun-Nebel',          races: ['sylphe', 'mensch', 'voltari'],    bg: ['#1a0f24', '#4a2460'], faction: 'Schmuggler' },
  { name: 'Maschinenfriedhof',   races: ['mechanoid', 'voltari'],           bg: ['#10161c', '#2e4250'], faction: 'Automaten' },
  { name: 'Glutzone',            races: ['golemit', 'kryll', 'mensch'],     bg: ['#200d08', '#5a2410'], faction: 'Söldner' },
  { name: 'Hegemonie-Kernraum',  races: ['mensch', 'golemit', 'voltari'],   bg: ['#140a0a', '#4a1418'], faction: 'Hegemonie', final: true },
];

const ENEMY_NAMES = {
  Piraten: ['Piratenkutter', 'Piratenkorvette', 'Freibeuter-Jäger', 'Plünderbarke'],
  Kryll: ['Kryll-Jäger', 'Kryll-Schwarmschiff', 'Kryll-Räuber', 'Brutwächter'],
  Schmuggler: ['Schmugglerbarke', 'Nebelläufer', 'Schattenfrachter', 'Blockadebrecher'],
  Automaten: ['Automatische Drohne', 'Wächtereinheit', 'Bergungsautomat', 'Verwaister Kreuzer'],
  'Söldner': ['Söldnerkorvette', 'Kopfgeldjäger', 'Glutfregatte', 'Lavabrecher'],
  Hegemonie: ['Hegemonie-Abfangjäger', 'Hegemonie-Fregatte', 'Hegemonie-Zerstörer', 'Hegemonie-Wachschiff'],
};
