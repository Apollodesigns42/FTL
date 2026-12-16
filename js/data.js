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
  oxygen:     { name: 'Sauerstoff',     icon: '💨', max: 3, base: 25, mann: true,  powered: true,  desc: 'Füllt den Sauerstoff an Bord nach.' },
  medbay:     { name: 'Krankenstation', icon: '✚',  max: 3, base: 30, mann: true,  powered: true,  desc: 'Heilt Crew im Raum. Höhere Stufen heilen schneller.', install: 60 },
  teleporter: { name: 'Teleporter',     icon: '⇄',  max: 3, base: 40, mann: true,  powered: true,  desc: 'Beamt Crew aus dem Teleporterraum auf das Feindschiff. Höhere Stufen: kürzere Abklingzeit.', install: 85 },
  cloak:      { name: 'Tarnfeld',       icon: '◌',  max: 3, base: 45, mann: true,  powered: true,  desc: 'Kurzzeitig getarnt: +60 % Ausweichen, Feindwaffen laden nicht.', install: 95 },
  doors:      { name: 'Türsystem',      icon: '🚪', max: 4, base: 22, mann: true,  powered: false, desc: 'Steuert Türen und Luftschleusen. Jede Stufe macht die Türen stabiler – Eindringlinge brauchen länger, um sie aufzubrechen.' },
  pilot:      { name: 'Cockpit',        icon: '🧭', max: 3, base: 25, mann: true,  powered: false, desc: 'Muss besetzt sein, um auszuweichen und zu springen. Ab Stufe 2: Autopilot (halbe Ausweichchance).' },
  sensors:    { name: 'Sensoren',       icon: '👁️', max: 3, base: 25, mann: true,  powered: false, desc: '1: feindliche Crew sichtbar · 2: feindliche Waffenladung · 3: Leuchtfeuer auf der Karte.' },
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
    name: 'Aurora', cls: 'Forschungskreuzer', layout: 'A', color: '#4f7fd6', hull: 32, reactor: 10, cost: 0,
    systems: { shields: 2, engines: 2, weapons: 3, oxygen: 1, medbay: 1, pilot: 1, sensors: 1, doors: 1 },
    weapons: ['pulse2', 'dart'], crew: [['mensch', 'pilot'], ['mensch', 'engines'], ['kryll', 'weapons']],
    missiles: 10, fuel: 16, scrap: 50, desc: 'Ausgewogenes Allzweckschiff mit Laser und Raketen.'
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

// ---------- Schiffsvarianten (per Quest freischaltbar) ----------
// quest.type: sector (Sektor erreichen), kills (Schiffe zerstört/gekapert in einem Flug),
// captured (gekaperte Schiffe in einem Flug), boss (Flaggschiff erreichen), win (Flug gewinnen)
const SHIP_VARIANTS = {
  aurora_b: { base: 'aurora', variant: 'B', name: 'Aurora-Späher', cls: 'Aufklärungskreuzer', layout: 'B', color: '#3fa0d8', hull: 30, reactor: 9,
    systems: { shields: 2, engines: 3, weapons: 3, oxygen: 1, medbay: 1, pilot: 1, sensors: 2, doors: 1 },
    weapons: ['heavy', 'beam1'], crew: [['mensch', 'pilot'], ['sylphe', 'engines'], ['mensch', 'weapons']],
    missiles: 4, fuel: 18, scrap: 45, desc: 'Schneller Aufklärer mit schwerem Laser, Strahlwaffe und besseren Sensoren.',
    quest: { type: 'sector', n: 4, text: 'Erreiche Sektor 4 mit der Aurora.' } },
  aurora_c: { base: 'aurora', variant: 'C', name: 'Aurora-Gesandte', cls: 'Diplomatenkreuzer', layout: 'A', color: '#d0b050', hull: 30, reactor: 10,
    systems: { shields: 2, engines: 2, weapons: 3, oxygen: 1, medbay: 2, pilot: 1, sensors: 1, teleporter: 1, doors: 1 },
    weapons: ['pulse2', 'ion1'], crew: [['mensch', 'pilot'], ['kryll', 'teleporter'], ['voltari', 'weapons'], ['golemit', 'teleporter']],
    missiles: 4, fuel: 16, scrap: 40, desc: 'Vier Völker an Bord, Teleporter und starke Krankenstation.',
    quest: { type: 'kills', n: 10, text: 'Zerstöre oder kapere 10 Schiffe in einem Flug mit einer Aurora.' } },
  bastion_b: { base: 'bastion', variant: 'B', name: 'Bastion-Festung', cls: 'Festungsschiff', layout: 'A', color: '#9a8a6a', hull: 38, reactor: 9,
    systems: { shields: 4, engines: 1, weapons: 2, oxygen: 1, medbay: 1, pilot: 1, sensors: 1, doors: 3 },
    weapons: ['heavy', 'heavy'], crew: [['golemit', 'pilot'], ['golemit', 'shields'], ['golemit', 'weapons']],
    missiles: 2, fuel: 16, scrap: 25, desc: 'Dicker Rumpf, Türsystem Stufe 3 und drei Golemiten. Kaum Ausweichen.',
    quest: { type: 'sector', n: 5, text: 'Erreiche Sektor 5 mit der Bastion.' } },
  bastion_c: { base: 'bastion', variant: 'C', name: 'Bastion-Ionenwall', cls: 'Störschiff', layout: 'B', color: '#5a8aa8', hull: 32, reactor: 10,
    systems: { shields: 4, engines: 2, weapons: 3, oxygen: 1, medbay: 1, pilot: 1, sensors: 1, doors: 2 },
    weapons: ['ion1', 'ion1', 'pulse1'], crew: [['mensch', 'pilot'], ['golemit', 'shields'], ['mechanoid', 'weapons']],
    missiles: 4, fuel: 16, scrap: 35, desc: 'Zwei Ionenstöße legen feindliche Schilde lahm.',
    quest: { type: 'boss', n: 6, text: 'Erreiche mit einer Bastion den Kernraum (Sektor 6).' } },
  hammer_b: { base: 'hammer', variant: 'B', name: 'Hammer-Breschbrecher', cls: 'Torpedoschiff', layout: 'A', color: '#b04a4a', hull: 28, reactor: 10,
    systems: { shields: 2, engines: 2, weapons: 4, oxygen: 1, medbay: 1, pilot: 1, sensors: 1, doors: 1 },
    weapons: ['torpedo', 'pulse1'], crew: [['mensch', 'pilot'], ['kryll', 'engines'], ['mensch', 'weapons']],
    missiles: 14, fuel: 14, scrap: 20, desc: 'Ein Breschtorpedo reißt Räume auf und setzt sie in Brand.',
    quest: { type: 'kills', n: 8, text: 'Zerstöre oder kapere 8 Schiffe in einem Flug mit einem Hammer.' } },
  hammer_c: { base: 'hammer', variant: 'C', name: 'Hammer-Brandstifter', cls: 'Brandfregatte', layout: 'C', mirror: true, color: '#d07a2a', hull: 28, reactor: 10,
    systems: { shields: 2, engines: 2, weapons: 4, oxygen: 1, medbay: 1, pilot: 1, sensors: 1, doors: 1 },
    weapons: ['incend', 'incend'], crew: [['mensch', 'pilot'], ['golemit', 'weapons'], ['golemit', 'engines']],
    missiles: 16, fuel: 14, scrap: 20, desc: 'Zwei Brandraketen und feuerfeste Golemiten. Lass sie brennen.',
    quest: { type: 'sector', n: 5, text: 'Erreiche Sektor 5 mit einem Hammer.' } },
  konstrukt_b: { base: 'konstrukt', variant: 'B', name: 'Konstrukt-Störer', cls: 'Ionenautomat', layout: 'A', color: '#5aa0a0', hull: 30, reactor: 9,
    systems: { shields: 2, engines: 2, weapons: 4, pilot: 2, sensors: 2, doors: 2 },
    weapons: ['ion2', 'heavy'], crew: [['mechanoid', 'pilot'], ['mechanoid', 'weapons'], ['voltari', 'shields']],
    missiles: 4, fuel: 16, scrap: 35, desc: 'Ionenhammer und schwerer Laser, ein Voltari als Energiequelle.',
    quest: { type: 'sector', n: 4, text: 'Erreiche Sektor 4 mit dem Konstrukt.' } },
  konstrukt_c: { base: 'konstrukt', variant: 'C', name: 'Konstrukt-Wächter', cls: 'Schwerer Automat', layout: 'D', mirror: true, color: '#7a8aa0', hull: 34, reactor: 10,
    systems: { shields: 4, engines: 1, weapons: 3, pilot: 2, sensors: 2, doors: 2 },
    weapons: ['beam1', 'beam1', 'ion1'], crew: [['mechanoid', 'pilot'], ['mechanoid', 'shields']],
    missiles: 4, fuel: 16, scrap: 35, desc: 'Zwei Schildschichten und Strahlwaffen, nur zwei Mechanoiden.',
    quest: { type: 'boss', n: 6, text: 'Erreiche mit einem Konstrukt den Kernraum (Sektor 6).' } },
  phantom_b: { base: 'phantom', variant: 'B', name: 'Phantom-Lanze', cls: 'Strahlenfregatte', layout: 'A', color: '#9a4ac0', hull: 26, reactor: 11,
    systems: { shields: 2, engines: 3, weapons: 4, oxygen: 1, medbay: 1, pilot: 1, sensors: 2, cloak: 1, doors: 1 },
    weapons: ['beam2', 'pulse1'], crew: [['sylphe', 'pilot'], ['voltari', 'weapons'], ['mensch', 'engines']],
    missiles: 2, fuel: 16, scrap: 20, desc: 'Lanzenstrahl und Tarnfeld – vernichtend, sobald die Schilde fallen.',
    quest: { type: 'sector', n: 5, text: 'Erreiche Sektor 5 mit dem Phantom.' } },
  phantom_c: { base: 'phantom', variant: 'C', name: 'Phantom-Schatten', cls: 'Infiltrator', layout: 'C', mirror: true, color: '#5a4a90', hull: 26, reactor: 11,
    systems: { shields: 2, engines: 3, weapons: 2, oxygen: 1, medbay: 1, pilot: 1, sensors: 2, cloak: 1, teleporter: 1, doors: 1 },
    weapons: ['ion1', 'pulse1'], crew: [['sylphe', 'pilot'], ['kryll', 'teleporter'], ['kryll', 'teleporter']],
    missiles: 2, fuel: 16, scrap: 30, desc: 'Getarnte Enterer: Tarnfeld und Teleporter in einem Schiff.',
    quest: { type: 'kills', n: 10, text: 'Zerstöre oder kapere 10 Schiffe in einem Flug mit einem Phantom.' } },
  schwarm_b: { base: 'schwarm', variant: 'B', name: 'Schwarm-Brut', cls: 'Massenenterer', layout: 'B', color: '#9ac03a', hull: 30, reactor: 9,
    systems: { shields: 2, engines: 2, weapons: 1, oxygen: 1, medbay: 2, pilot: 1, sensors: 1, teleporter: 2, doors: 1 },
    weapons: ['ion1'], crew: [['kryll', 'pilot'], ['kryll', 'teleporter'], ['kryll', 'teleporter'], ['kryll', 'teleporter'], ['kryll', 'medbay']],
    missiles: 2, fuel: 16, scrap: 40, desc: 'Fünf Kryll und ein schneller Teleporter – fast keine Waffen.',
    quest: { type: 'captured', n: 3, text: 'Kapere 3 Schiffe in einem Flug mit dem Schwarmträger.' } },
  schwarm_c: { base: 'schwarm', variant: 'C', name: 'Schwarm-Bollwerk', cls: 'Sturmschiff', layout: 'D', mirror: true, color: '#6a9a5a', hull: 32, reactor: 10,
    systems: { shields: 2, engines: 2, weapons: 3, oxygen: 1, medbay: 1, pilot: 1, sensors: 1, teleporter: 1, doors: 2 },
    weapons: ['heavy', 'pulse1'], crew: [['golemit', 'pilot'], ['golemit', 'teleporter'], ['kryll', 'teleporter'], ['mensch', 'weapons']],
    missiles: 4, fuel: 16, scrap: 35, desc: 'Golemiten als Enterkommando – langsam, aber kaum zu stoppen.',
    quest: { type: 'captured', n: 6, text: 'Kapere 6 Schiffe in einem Flug mit einem Schwarmträger.' } },
};
for (const k in PLAYER_SHIPS) Object.assign(PLAYER_SHIPS[k], { base: k, variant: 'A' });
Object.assign(PLAYER_SHIPS, SHIP_VARIANTS);
const BASE_SHIPS = ['aurora', 'bastion', 'hammer', 'konstrukt', 'phantom', 'schwarm'];
function questProgress(q, r) {
  if (q.type === 'sector' || q.type === 'boss') return r.sector;
  if (q.type === 'kills') return r.kills;
  if (q.type === 'captured') return r.captured;
  if (q.type === 'win') return r.win ? 1 : 0;
  return 0;
}

// ---------- Sektoren ----------
// Sektor 1 und der letzte Sektor sind fest, dazwischen wählt man an jedem Ausgang zwischen zwei Sektortypen.
const NUM_SECTORS = 6;
const SECTOR_TYPES = {
  grenz:     { name: 'Grenzkolonien',      races: ['mensch', 'mensch', 'kryll'],   faction: 'Piraten',    neb: 0, desc: 'Ruhige Randwelten mit Piratenbanden.' },
  kryll:     { name: 'Kryll-Brutwelten',   races: ['kryll', 'kryll', 'mensch'],    faction: 'Kryll',      neb: 1, desc: 'Viele Kämpfe gegen kampfstarke Kryll – gute Beute.', combatW: 52 },
  orun:      { name: 'Orun-Nebel',         races: ['sylphe', 'mensch', 'voltari'], faction: 'Schmuggler', neb: 2, desc: 'Dichter Nebel voller Schmuggler und seltsamer Ereignisse.', eventW: 56 },
  maschinen: { name: 'Maschinenfriedhof',  races: ['mechanoid', 'voltari'],        faction: 'Automaten',  neb: 3, desc: 'Verlassene Werften, Automatenschiffe und viel Schrott.', scrapMul: 1.15 },
  glut:      { name: 'Glutzone',           races: ['golemit', 'kryll', 'mensch'],  faction: 'Söldner',    neb: 4, desc: 'Söldnerreviere nahe einem sterbenden Stern.' },
  handel:    { name: 'Freihändlerzone',    races: ['mensch', 'sylphe', 'golemit'], faction: 'Piraten',    neb: 6, desc: 'Viele Handelsposten, aber Piraten lauern auf Händler.', stores: 4 },
  asteroid:  { name: 'Asteroidengürtel',   races: ['golemit', 'mensch'],           faction: 'Söldner',    neb: 7, desc: 'Bergbaukolonien, Schrottfelder und Söldnertrupps.', scrapMul: 1.1 },
  hegemonie: { name: 'Hegemonie-Kernraum', races: ['mensch', 'golemit', 'voltari'], faction: 'Hegemonie', neb: 5, desc: 'Das Herz des Feindes. Hier wartet das Flaggschiff.', final: true },
};
const MID_SECTORS = ['kryll', 'orun', 'maschinen', 'glut', 'handel', 'asteroid'];
function curSec() { return SECTOR_TYPES[(typeof game !== 'undefined' && game.sectorKey) || 'grenz']; }

// ---------- Schwierigkeit (stufenlos 1–10) ----------
const DIFF_NAMES = ['', 'Sehr leicht', 'Leicht', 'Leicht', 'Normal', 'Normal', 'Fordernd', 'Schwer', 'Schwer', 'Sehr schwer', 'Brutal'];
function diffFor(L) {
  L = clamp(Math.round(L || 5), 1, 10);
  const d = L - 4;
  return {
    level: L, name: `${DIFF_NAMES[L]} (${L})`,
    off: d * 0.25,            // Gegner wirken wie aus späteren Sektoren
    hull: 1 + d * 0.06,       // Gegnerrumpf
    scrap: 1 - d * 0.05,      // Beute
    front: 1 + d * 0.03,      // Tempo der Flotte
    price: 1 + d * 0.03,      // Ladenpreise
    dust: 0.6 + 0.1 * L,      // Sternenstaub
    startScrap: -d * 8,
  };
}
function normDiff(v) { return typeof v === 'number' ? clamp(Math.round(v), 1, 10) : ({ leicht: 2, normal: 5, schwer: 7 }[v] || 5); }
function diff() { return diffFor(normDiff(typeof game !== 'undefined' && game.diff)); }

const ENEMY_NAMES = {
  Piraten: ['Piratenkutter', 'Piratenkorvette', 'Freibeuter-Jäger', 'Plünderbarke'],
  Kryll: ['Kryll-Jäger', 'Kryll-Schwarmschiff', 'Kryll-Räuber', 'Brutwächter'],
  Schmuggler: ['Schmugglerbarke', 'Nebelläufer', 'Schattenfrachter', 'Blockadebrecher'],
  Automaten: ['Automatische Drohne', 'Wächtereinheit', 'Bergungsautomat', 'Verwaister Kreuzer'],
  'Söldner': ['Söldnerkorvette', 'Kopfgeldjäger', 'Glutfregatte', 'Lavabrecher'],
  Hegemonie: ['Hegemonie-Abfangjäger', 'Hegemonie-Fregatte', 'Hegemonie-Zerstörer', 'Hegemonie-Wachschiff'],
};
