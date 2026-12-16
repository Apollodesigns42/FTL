'use strict';
// ======================================================================
//  Kampf: Waffen, Treffer, Effekte, Gegnergenerierung, Entern
// ======================================================================

function roomCenter(ship, roomId) {
  const r = ship.rooms[roomId];
  return { x: ship.ox + (r.x + r.w / 2) * TILE, y: ship.oy + (r.y + r.h / 2) * TILE };
}
function shipCenter(ship) { return { x: ship.ox + ship.W * TILE / 2, y: ship.oy + ship.H * TILE / 2 }; }
// ---------- Effekte (Partikel siehe render.js) ----------
function floatText(x, y, text, color) {
  game.texts.push({ x, y, text, color: color || '#fff', life: 1.3 });
}
function shake(n) { game.shake = Math.max(game.shake, n); }

// ---------- Feuern ----------
function fireWeapon(ship, w, target) {
  const def = WEAPONS[w.key];
  if (def.type === 'missile') {
    if (ship.side === 'player') {
      if (game.missiles <= 0) {
        if (!w.noAmmo) { game.toast('Keine Raketen mehr!', 'bad'); w.noAmmo = true; }
        return;
      }
      game.missiles--;
    } else {
      if (ship.missiles <= 0) { w.powered = false; return; }
      ship.missiles--;
    }
  }
  w.noAmmo = false;
  if (ship.cloakT > 0) { ship.cloakT = 0; ship.cloakCd = 18; } // Feuern hebt die Tarnung auf
  w.charge = 0;
  const m = ship.manning.weapons;
  if (m) m.addXp('weapons', 1);
  const src = weaponMuzzle(ship, w);
  w.recoil = 1;
  spawnMuzzle(src.x, src.y, src.a, def.type === 'ion' ? '#8fdcff' : def.type === 'missile' ? '#ffb060' : '#ff8a6a');
  Sfx.play(def.type === 'laser' && def.dmg >= 2 ? 'heavy' : def.type, { pan: ship.side === 'player' ? -0.35 : 0.35 });
  if (def.type === 'beam') {
    game.beams.push({ from: ship, to: target, room: w.target, def, t: 0, dur: 0.7, applied: false, src });
    return;
  }
  const shots = def.shots || 1;
  for (let i = 0; i < shots; i++) {
    let room = w.target;
    if (def.type === 'flak' && i > 0) {
      const n = target.adj[room];
      room = n.length && chance(0.7) ? pick(n).to : randInt(0, target.rooms.length - 1);
    }
    const tc = roomCenter(target, room);
    game.projectiles.push({
      from: ship, to: target, room, def, type: def.type,
      sx: src.x, sy: src.y + (i - (shots - 1) / 2) * 6,
      tx: tc.x + rand(-6, 6), ty: tc.y + rand(-6, 6),
      t: -i * 0.18, dur: def.type === 'missile' ? 1.3 : 0.85, checked: false, miss: false, done: false,
    });
  }
}

function updateProjectiles(dt) {
  for (const p of game.projectiles) {
    p.t += dt;
    if (p.t < 0) continue;
    const k = p.t / p.dur;
    const tgt = p.to;
    let crossing = k >= 0.92;
    if (!p.checked && !crossing && k > 0.4) {
      const e = shieldEllipse(tgt);
      const x = lerp(p.sx, p.tx, k), y = lerp(p.sy, p.ty, k);
      crossing = ((x - e.cx) / e.rx) ** 2 + ((y - e.cy) / e.ry) ** 2 <= 1;
    }
    if (!p.checked && crossing) {
      p.checked = true;
      if (tgt.dead) { p.done = true; continue; }
      if (Math.random() * 100 < tgt.evasion()) {
        p.miss = true;
        const c = roomCenter(tgt, p.room);
        floatText(c.x, c.y - 16, 'VERFEHLT', '#9cf');
        if (tgt.manning.pilot) tgt.manning.pilot.addXp('pilot', 1);
        if (tgt.manning.engines) tgt.manning.engines.addXp('engines', 1);
        continue;
      }
      if (p.type !== 'missile' && tgt.shieldLayers > 0) {
        tgt.shieldLayers--;
        tgt.shieldT = 0;
        const x = lerp(p.sx, p.tx, k), y = lerp(p.sy, p.ty, k);
        const se = shieldEllipse(tgt);
        game.shieldHits.push({ ship: tgt, a: Math.atan2(y - se.cy, x - se.cx), t: 0 });
        spawnBurst(x, y, p.type === 'ion' ? '#8fdcff' : '#bff4ff', 14, 140);
        Sfx.play('shield', { pan: tgt.side === 'player' ? -0.4 : 0.4 });
        if (p.type === 'ion' && tgt.systems.shields) {
          tgt.systems.shields.ion++;
          tgt.systems.shields.ionT = 5;
        }
        if (tgt.manning.shields) tgt.manning.shields.addXp('shields', 1);
        floatText(x, y - 10, 'BLOCKIERT', '#8ff');
        p.done = true;
        continue;
      }
    }
    if (k >= 1 && !p.done && !p.miss) {
      p.done = true;
      if (!tgt.dead) applyWeaponHit(tgt, p.room, p.def);
    }
    if (p.miss && k >= 1.7) p.done = true;
  }
  game.projectiles = game.projectiles.filter(p => !p.done);

  for (const b of game.beams) {
    b.t += dt;
    if (!b.applied && b.t >= 0.25) {
      b.applied = true;
      if (b.to.dead) continue;
      const dmg = Math.max(0, b.def.dmg - b.to.shieldLayers);
      const c = roomCenter(b.to, b.room);
      if (dmg > 0) damageRoom(b.to, b.room, dmg, b.def);
      else floatText(c.x, c.y - 14, 'ABGEWEHRT', '#8ff');
    }
  }
  game.beams = game.beams.filter(b => b.t < b.dur);
}

function applyWeaponHit(ship, roomId, def) {
  if (def.type === 'ion') {
    const r = ship.rooms[roomId];
    const c = roomCenter(ship, roomId);
    spawnBurst(c.x, c.y, '#6cf', 16, 100);
    Sfx.play('ionhit');
    if (r.sys) {
      const s = ship.systems[r.sys];
      s.ion += def.dmg;
      s.ionT = 5;
      ship.clampPower();
      floatText(c.x, c.y - 14, 'IONISIERT', '#6cf');
    }
    return;
  }
  damageRoom(ship, roomId, def.dmg, def);
}

function damageRoom(ship, roomId, dmg, def) {
  const c = roomCenter(ship, roomId);
  if (ship.side === 'player' && game.hasModule('armor') && chance(0.15)) {
    floatText(c.x, c.y - 14, 'ABGELENKT', '#ccc');
    spawnBurst(c.x, c.y, '#ccc', 8);
    return;
  }
  ship.hull = Math.max(0, ship.hull - dmg);
  ship.flash = 0.25;
  const r = ship.rooms[roomId];
  if (!ship.decals) ship.decals = [];
  for (let i = 0; i < dmg; i++) ship.decals.push({ x: (r.x + Math.random() * r.w) * TILE, y: (r.y + Math.random() * r.h) * TILE, r: rand(8, 14), born: time });
  if (ship.decals.length > 40) ship.decals.splice(0, ship.decals.length - 40);
  if (r.sys) {
    const s = ship.systems[r.sys];
    s.damage = Math.min(s.level, s.damage + dmg);
    s.repair = 0;
    ship.clampPower();
  }
  for (const cr of ship.crewIn(roomId)) cr.hurt(dmg * 15, 'weapon');
  if (def && def.fire && chance(def.fire)) r.fire = Math.max(r.fire, 50);
  if (def && def.breach && chance(def.breach)) r.breach = 100;
  spawnExplosion(c.x, c.y, false);
  floatText(c.x, c.y - 14, `-${dmg}`, '#ff7060');
  Sfx.play('hit', { pan: ship.side === 'player' ? -0.4 : 0.4 });
  if (ship.side === 'player') shake(6 + dmg * 2);
}

// ---------- Gegner-Waffen-KI ----------
function enemyWeaponAI(ship, w, target) {
  const def = WEAPONS[w.key];
  // Laser auf Schilde warten lassen, wenn andere Waffen gleich bereit sind (Salve)
  if (w.target == null || chance(0.6)) {
    const rooms = target.rooms.filter(r => r.sys);
    if (chance(0.15) || !rooms.length) w.target = randInt(0, target.rooms.length - 1);
    else {
      const wts = { shields: 4, weapons: 3.5, pilot: 2, engines: 2, oxygen: 1.5, medbay: 1.5, teleporter: 1, cloak: 1.5, sensors: 0.7 };
      w.target = weightedPick(rooms, r => wts[r.sys] || 1).id;
    }
  }
  if (def.type !== 'missile' && target.shieldLayers > 0 && ship.salvo) {
    const others = ship.weapons.filter(o => o !== w && o.powered);
    const soon = others.some(o => o.charge / WEAPONS[o.key].charge > 0.8 && o.charge < WEAPONS[o.key].charge);
    w.waitT = (w.waitT || 0) + 1 / 60;
    if (soon && w.waitT < 3) { w.target = null; w.charge = def.charge; return; }
  }
  w.waitT = 0;
}

// Enter-Alarm: Spiel pausiert, Banner und Sirene
function boardingAlert() {
  game.boardAlertT = 5;
  Sfx.play('alarm');
  if (game.autoPauseBoard !== false && game.mode === 'play') {
    game.paused = true;
    game.toast('Spiel pausiert: Enterer an Bord! Schickt Crew in den markierten Raum.', 'warn');
  }
}

// ---------- Feindliche Schiffs-KI (Energie, Tarnung, Entern, Flucht) ----------
function enemyShipAI(ship, player, dt) {
  if (ship.dead) return;
  ship.aiT = (ship.aiT || 0) - dt;
  if (ship.aiT > 0) return;
  ship.aiT = 0.5;
  ship.autoPower();
  // Tarnung
  if (ship.has('cloak') && ship.eff('cloak') > 0 && ship.cloakT <= 0 && ship.cloakCd <= 0) {
    const danger = player.weapons.some(w => w.powered && w.target != null && w.charge / WEAPONS[w.key].charge > 0.92);
    if (danger) { ship.cloakT = ship.cloakDuration(); floatText(shipCenter(ship).x, ship.oy - 10, 'GETARNT', '#c9f'); }
  }
  // Entern
  if (ship.has('teleporter') && ship.eff('teleporter') > 0 && ship.teleCd <= 0 && game.inCombat) {
    const home = game.crew.filter(c => !c.dead && c.side === 'enemy' && c.ship === ship && !c.moving &&
      !(ship.systems.pilot && c.room === ship.systems.pilot.room));
    if (home.length >= 3 && game.crew.filter(c => !c.dead && c.side === 'enemy' && c.ship === ship).length >= 4) {
      const group = home.sort((a, b) => b.R.combat - a.R.combat).slice(0, 2);
      const rooms = player.rooms.filter(r => r.sys);
      const tr = pick(rooms).id;
      for (const c of group) {
        const s = player.freeSlotNear(tr, 'enemy', c);
        if (!s) continue;
        const p0 = crewScreenPos(c);
        spawnTeleport(p0.x, p0.y, '#ff7aa8');
        placeCrew(c, player, s.room, s.slot);
        const p1 = crewScreenPos(c);
        spawnTeleport(p1.x, p1.y, '#ff7aa8');
      }
      game.toast('Feindliche Enterer an Bord!', 'bad');
      boardingAlert();
      Sfx.play('teleport');
      ship.teleCd = 45;
    }
  }
  // Türen: Räume mit Feuer oder Eindringlingen ohne eigene Crew entlüften
  if (ship.doorLevel() > 0) {
    for (const d of ship.airlocks) {
      const here = ship.crewIn(d.a);
      const own = here.some(c => c.side === ship.side) || game.crew.some(c => !c.dead && c.ship === ship && c.side === ship.side && c.droom === d.a);
      const foes = here.some(c => c.side !== ship.side);
      ship.setDoor(d, !own && (ship.rooms[d.a].fire > 0 || foes));
    }
  }
  // Flucht
  if (!ship.boss && ship.canFlee && !ship.fleeing && ship.hull <= ship.maxHull * 0.35) {
    ship.fleeing = true;
    game.toast('Der Gegner lädt seinen FTL-Antrieb – er will fliehen!', 'warn');
  }
  // Kapitulation
  if (!ship.boss && !ship.surrenderAsked && ship.hull <= ship.maxHull * 0.45 && ship.hull > 0) {
    ship.surrenderAsked = true;
    if (chance(0.35)) offerSurrender(ship);
  }
}

// ---------- Entern (Spieler) ----------
function teleportOut(roomId) {
  const p = game.player, e = game.enemy;
  const s = p.systems.teleporter;
  if (!s || !e || e.dead) return false;
  if (p.eff('teleporter') <= 0) { game.toast('Teleporter hat keine Energie.', 'bad'); return false; }
  if (p.teleCd > 0) { game.toast('Teleporter lädt noch.', 'bad'); return false; }
  if (e.cloakT > 0) { game.toast('Ziel ist getarnt.', 'bad'); return false; }
  const group = game.crew.filter(c => !c.dead && c.side === 'player' && c.ship === p && c.room === s.room && !c.moving);
  if (!group.length) { game.toast('Niemand steht im Teleporterraum.', 'bad'); return false; }
  for (const c of group) {
    const slot = e.freeSlotNear(roomId, 'player', c);
    if (!slot) continue;
    const p0 = crewScreenPos(c);
    spawnTeleport(p0.x, p0.y, '#7dffb0');
    placeCrew(c, e, slot.room, slot.slot);
    const p1 = crewScreenPos(c);
    spawnTeleport(p1.x, p1.y, '#7dffb0');
  }
  p.teleCd = p.teleCooldown();
  Sfx.play('teleport');
  return true;
}

function teleportBack(force) {
  const p = game.player;
  const s = p.systems.teleporter;
  const away = game.crew.filter(c => !c.dead && c.side === 'player' && c.ship !== p);
  if (!away.length) return false;
  if (!force) {
    if (!s || p.eff('teleporter') <= 0) { game.toast('Teleporter hat keine Energie.', 'bad'); return false; }
    if (p.teleCd > 0) { game.toast('Teleporter lädt noch.', 'bad'); return false; }
  }
  const home = s ? s.room : 0;
  for (const c of away) {
    const slot = p.freeSlotNear(home, 'player', c) || { room: 0, slot: 0 };
    placeCrew(c, p, slot.room, slot.slot);
    const p1 = crewScreenPos(c);
    spawnTeleport(p1.x, p1.y, '#7dffb0');
  }
  if (!force) p.teleCd = p.teleCooldown();
  Sfx.play('teleport');
  return true;
}

function toggleCloak() {
  const p = game.player;
  if (!p.has('cloak') || !game.inCombat) return;
  if (p.cloakT > 0) return;
  if (p.eff('cloak') <= 0) { game.toast('Tarnfeld hat keine Energie.', 'bad'); return; }
  if (p.cloakCd > 0) { game.toast('Tarnfeld lädt noch.', 'bad'); return; }
  p.cloakT = p.cloakDuration();
  Sfx.play('cloak');
}

// ---------- Gegner erzeugen ----------
const WEAPON_POOLS = {
  1: ['pulse1', 'heavy', 'dart', 'ion1', 'beam1', 'pulse1'],
  2: ['pulse1', 'heavy', 'dart', 'ion1', 'pulse2', 'flak', 'incend', 'beam1', 'plasma', 'ion2'],
  3: ['pulse2', 'heavy', 'flak', 'incend', 'plasma', 'ion2', 'heavy2', 'burst', 'beam2', 'torpedo', 'dart'],
};

function genEnemy(sector, opts) {
  opts = opts || {};
  const sec = curSec();
  const s = Math.max(0.6, sector + (opts.elite ? 1 : 0) + diff().off);
  const race = opts.race || pick(sec.races);
  const faction = opts.faction || sec.faction;
  const layout = s < 2.5 ? (chance(0.75) ? 'C' : pick(['A', 'B'])) : pick(['A', 'B', 'C']);
  const mirror = layout !== 'C';

  let shields = s < 1.5 ? (chance(0.45) ? 0 : 2) : s < 3.5 ? 2 : s < 5.5 ? (chance(0.5) ? 4 : 2) : 4;
  if (opts.elite) shields = Math.min(6, shields + 2);
  const engines = clamp(1 + Math.floor(s / 2) + randInt(0, 1), 1, 7);
  const budget = clamp(Math.floor(1 + (s - 1) * 0.55 + Math.random() * 1.2), 1, 8);
  const tier = s < 2.5 ? 1 : s < 5 ? 2 : 3;
  const pool = WEAPON_POOLS[tier];
  const weapons = [];
  const maxW = s < 4 ? 3 : 4;
  let used = 0;
  for (let i = 0; i < 12 && weapons.length < maxW; i++) {
    const k = pick(pool);
    const p = WEAPONS[k].power;
    if (used + p <= budget) { weapons.push(k); used += p; }
    if (used >= budget) break;
  }
  if (!weapons.length) weapons.push('pulse1');
  const systems = { shields, engines, weapons: Math.max(used, 1), oxygen: 1, pilot: s >= 4 ? 2 : 1, sensors: 1, doors: clamp(1 + Math.floor(s / 2.5), 1, 3) };
  const automated = faction === 'Automaten' && chance(0.6) && !opts.crewed;
  if (automated) { delete systems.oxygen; systems.pilot = 2; } // Drohnen brauchen keine Luft
  else if (s >= 2 || chance(0.5)) systems.medbay = 1;
  if (s >= 3 && chance(0.2)) systems.teleporter = 1;
  if (s >= 4 && chance(0.25)) systems.cloak = 1;
  if (opts.teleporter) systems.teleporter = 1;
  const reactor = shields + engines + used + 1 + (systems.medbay || 0) + (systems.teleporter || 0) + (systems.cloak || 0);
  const hull = Math.round((6 + s * 2.8 + randInt(0, 3) + (opts.elite ? 4 : 0)) * diff().hull);
  const hue = { Piraten: '#9a5a4a', Kryll: '#6c8a3a', Schmuggler: '#7a5a8a', Automaten: '#5a7080', 'Söldner': '#a0703a', Hegemonie: '#a03a3a' }[faction] || '#888';

  const ship = new Ship({
    side: 'enemy', name: opts.name || pick(ENEMY_NAMES[faction] || ENEMY_NAMES.Piraten), layout, mirror,
    systems, reactor, hull, weapons, color: hue, missiles: 4 + Math.floor(s * 2), facing: -1,
  });
  ship.salvo = s >= 3 && chance(0.6);
  ship.canFlee = !opts.noFlee && chance(0.4);
  ship.faction = faction;
  const nCrew = automated ? 0 : clamp(2 + Math.floor(s / 2) + randInt(0, 1), 1, 7);
  spawnEnemyCrew(ship, nCrew, race === 'mechanoid' ? ['mechanoid'] : sec.races, Math.floor((s - 1) / 2));
  if (automated) { ship.automated = true; ship.name = ship.name.includes('Drohne') ? ship.name : 'Automatische Drohne'; }
  return ship;
}

function spawnEnemyCrew(ship, n, races, skillLvl) {
  const stations = ['pilot', 'weapons', 'shields', 'engines'].filter(k => ship.systems[k]);
  for (let i = 0; i < n; i++) {
    const race = pick(races);
    const c = new Crew(race, 'enemy');
    for (const k in c.xp) if (skillLvl > 0) c.setSkillLevel(k, Math.min(2, skillLvl));
    let room;
    if (i < stations.length) room = ship.systems[stations[i]].room;
    else room = ship.systems.medbay && chance(0.3) ? ship.systems.medbay.room : randInt(0, ship.rooms.length - 1);
    const s = ship.freeSlotNear(room, 'enemy', c) || { room: 0, slot: 0 };
    game.crew.push(c);
    placeCrew(c, ship, s.room, s.slot);
    c.station = { room: s.room, slot: s.slot };
  }
}

function genBoss(phase) {
  phase = phase || 1;
  const p2 = phase === 2;
  const ship = new Ship({
    side: 'enemy', name: 'Flaggschiff „Unerbittlich“', layout: 'D', mirror: false, facing: -1,
    systems: p2 ? { shields: 6, engines: 2, weapons: 8, oxygen: 2, pilot: 3, sensors: 3, medbay: 2, teleporter: 1, cloak: 1, doors: 4 }
                : { shields: 6, engines: 2, weapons: 8, oxygen: 2, pilot: 3, sensors: 3, medbay: 2, teleporter: 1, cloak: 0, doors: 3 },
    reactor: p2 ? 24 : 22, hull: Math.round((p2 ? 20 : 24) * diff().hull),
    weapons: p2 ? ['burst', 'beam2', 'dart'] : ['heavy', 'pulse2', 'ion1', 'dart'],
    color: '#8a2a30', missiles: 30, boss: true,
  });
  ship.phase = phase;
  ship.salvo = true;
  ship.faction = 'Hegemonie';
  spawnEnemyCrew(ship, 6, ['mensch', 'golemit', 'voltari', 'kryll'], 1);
  return ship;
}

// ---------- Kapitulation ----------
function offerSurrender(ship) {
  // Exakter Betrag: wird ohne weitere Multiplikatoren gutgeschrieben
  const scrap = Math.round((8 + game.sector * 4) * scrapMult() * (1 + 0.1 * (game.sector - 1)));
  const fuel = randInt(0, 2), missiles = randInt(0, 2);
  game.paused = true;
  showEvent({
    title: 'Kapitulationsangebot',
    text: `„Halt! Wir ergeben uns! Nehmt unsere Vorräte, aber lasst uns ziehen.“\n\nDie ${esc(ship.name)} bietet ${scrap} Schrott${fuel ? `, ${fuel} Treibstoff` : ''}${missiles ? `, ${missiles} Raketen` : ''}.`,
    choices: [
      { t: 'Kapitulation annehmen.', fn: () => { game.paused = false; closeModal(); if (game.inCombat) endCombat('surrender', { scrapExact: scrap, fuel, missiles }); } },
      { t: 'Ablehnen und weiterkämpfen.', fn: () => { game.paused = false; closeModal(); } },
    ],
  });
}
