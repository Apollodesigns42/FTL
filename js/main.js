'use strict';
// ======================================================================
//  Spielzustand, Hauptschleife, Eingabe
// ======================================================================

// Schiffspositionen hängen vom (flexiblen) Bildformat ab
function shipMidY() { return Math.round((66 + VIEW_H - 138) / 2 + 6); }
function playerPos() { return { x: Math.max(430, Math.round(VIEW_W * 0.33)), y: shipMidY() }; }
function enemyPos() { return { x: VIEW_W - 270, y: shipMidY() }; }

const game = {
  mode: 'menu', paused: false, speed: 1,
  player: null, enemy: null, crew: [], selected: [],
  projectiles: [], beams: [], particles: [], flashes: [], texts: [], rings: [], shieldHits: [],
  shake: 0, warpT: 0,
  scrap: 0, fuel: 0, missiles: 0, sector: 1, map: null, cargo: [], modules: [],
  stats: { kills: 0, crewKills: 0, jumps: 0, sectors: 1, captured: 0 },
  inCombat: false, targeting: null, teleMode: false, hover: null, drag: null, modal: null,
  pendingReward: null, atStore: null, bgPlanet: null, recentEvents: [],
  toasts: [],
  toast(msg, type) {
    this.toasts.push({ msg, type: type || '', t: 4 });
    if (this.toasts.length > 5) this.toasts.shift();
    if (typeof uiToast === 'function') uiToast(msg, type);
  },
  hasModule(k) { return this.modules.includes(k); },
};

function scrapMult() { return (game.hasModule('scrap') ? 1.15 : 1) * diff().scrap * (curSec().scrapMul || 1); }
function priceMult() { return (1 - 0.1 * metaLvl('trade')) * (1 + 0.06 * (game.sector - 1)) * diff().price; }
function playerCrew() { return game.crew.filter(c => !c.dead && c.side === 'player'); }

function placeShip(ship, pos) {
  ship.ox = Math.round(pos.x - ship.W * TILE / 2);
  ship.oy = Math.round(pos.y - ship.H * TILE / 2);
}

const STATION_SKILL = { pilot: 'pilot', engines: 'engines', weapons: 'weapons', shields: 'shields' };

function addPlayerCrew(race, stationKey) {
  const p = game.player;
  if (playerCrew().length >= MAX_CREW) return null;
  const c = new Crew(race, 'player');
  const used = new Set(playerCrew().map(x => x.name));
  for (let i = 0; i < 12 && used.has(c.name); i++) c.name = randomName(race);
  let room = 2;
  if (stationKey && p.systems[stationKey]) room = p.systems[stationKey].room;
  else {
    const corr = p.rooms.find(r => !r.slot);
    room = corr ? corr.id : 0;
  }
  const s = p.freeSlotNear(room, 'player', c);
  if (!s) return null;
  game.crew.push(c);
  placeCrew(c, p, s.room, s.slot);
  c.station = { room: s.room, slot: s.slot };
  return c;
}

// ---------- Neuer Flug ----------
function startRun(shipKey, diffKey) {
  const def = PLAYER_SHIPS[shipKey];
  Object.assign(game, {
    mode: 'play', paused: false, speed: 1, enemy: null, crew: [], selected: [],
    projectiles: [], beams: [], particles: [], flashes: [], texts: [], rings: [], shieldHits: [],
    sector: 1, cargo: [], modules: [], inCombat: false, targeting: null, teleMode: false,
    pendingReward: null, atStore: null, bgPlanet: null, recentEvents: [], toasts: [], jumping: false,
    stats: { kills: 0, crewKills: 0, jumps: 0, sectors: 1, captured: 0 },
    shipKey, diff: diffKey || (meta.lastDiff || 'normal'), sectorKey: 'grenz', route: ['grenz'], exitOpts: null, bossPhase: 1, bossNode: null, questsDone: [],
  });
  const p = new Ship({
    side: 'player', name: def.name, cls: def.cls, layout: def.layout, mirror: !!def.mirror, color: def.color,
    systems: Object.assign({}, def.systems),
    reactor: def.reactor + metaLvl('reactor'),
    hull: def.hull + 4 * metaLvl('hull'),
    weapons: def.weapons,
  });
  game.player = p;
  placeShip(p, playerPos());
  for (const [race, st] of def.crew) {
    const c = addPlayerCrew(race, st);
    if (!c) continue;
    if (metaLvl('veteran') >= 1) c.setSkillLevel(STATION_SKILL[st] || 'repair', 1);
    if (metaLvl('veteran') >= 2) { c.setSkillLevel('repair', 1); c.setSkillLevel('combat', 1); }
  }
  if (metaLvl('extracrew')) addPlayerCrew(pick(unlockedRaces()));
  game.scrap = Math.max(0, def.scrap + 20 * metaLvl('scrap') + diff().startScrap);
  game.fuel = def.fuel + 3 * metaLvl('fuel');
  game.missiles = def.missiles + 3 * metaLvl('missiles');
  if (metaLvl('module')) game.modules.push(pick(Object.keys(MODULES)));
  p.autoPower();
  p.shieldLayers = p.maxShieldLayers();
  game.map = genSector(1);
  meta.stats.runs++;
  saveMeta();
  showScreen(null);
  uiBuildHud();
  showEvent({
    title: 'Sternenflucht',
    text: `Die Hegemonie hat eure Heimatwelt besetzt. Mit der ${def.name} habt ihr als Einzige die Blockade durchbrochen – im Gepäck: Beweise, die das Regime stürzen könnten.\n\nDie Hegemonie-Flotte jagt euch. Durchquert sechs Sektoren und stellt euch im Kernraum ihrem Flaggschiff.\n\nTipp: Mit der Leertaste pausiert ihr das Spiel. Öffnet die Sternenkarte über „Springen“.`,
    choices: [{ t: 'Los geht\'s!', fn: closeModal }],
  });
}

// ---------- Kampf ----------
function startCombat(enemy, opts) {
  opts = opts || {};
  game.enemy = enemy;
  enemy.opts = opts;
  placeShip(enemy, enemyPos());
  enemy.autoPower();
  enemy.shieldLayers = enemy.maxShieldLayers();
  enemy.initialCrew = game.crew.filter(c => c.side === 'enemy' && c.ship === enemy).length;
  if (opts.elite) enemy.elite = true;
  game.inCombat = true;
  enemy.teleCd = 15; // erster Enterversuch frühestens nach 15 s
  game.player.ftl = 0;
  game.player.cloakT = 0;
  game.pendingReward = null;
  Sfx.play('alarm');
}

function clearEnemyCrew(ship) {
  for (const c of game.crew) if (c.side === 'enemy' && c.ship === ship) c.dead = true;
  game.crew = game.crew.filter(c => !c.dead);
}

function leaveCombat() {
  const e = game.enemy;
  const left = game.crew.filter(c => c.side === 'player' && c.ship === e);
  for (const c of left) { c.dead = true; game.toast(`${c.name} wurde auf dem Feindschiff zurückgelassen.`, 'bad'); }
  clearEnemyCrew(e);
  game.enemy = null;
  game.inCombat = false;
  game.projectiles = []; game.beams = [];
  for (const w of game.player.weapons) w.target = null;
  game.targeting = null; game.teleMode = false;
  game.selected = game.selected.filter(c => !c.dead);
}

function endCombat(kind, extra) {
  const e = game.enemy;
  game.inCombat = false;
  game.targeting = null; game.teleMode = false;
  for (const w of game.player.weapons) w.target = null;
  game.projectiles = [];
  game.beams = [];
  if (kind === 'destroyed') {
    e.dead = true;
    const c = shipCenter(e);
    spawnExplosion(c.x, c.y, true);
    for (let i = 0; i < 5; i++) setTimeout(() => spawnExplosion(c.x + rand(-90, 90), c.y + rand(-40, 40), false), i * 180);
    shake(8);
    Sfx.play('boom');
    for (const cr of game.crew) if (cr.side === 'player' && cr.ship === e) { cr.dead = true; game.toast(`${cr.name} starb an Bord des explodierenden Schiffs.`, 'bad'); }
    clearEnemyCrew(e);
    game.stats.kills++;
  } else {
    teleportBack(true);
    clearEnemyCrew(e);
    if (kind === 'captured') { game.stats.kills++; game.stats.captured++; }
  }
  if (e.boss && (kind === 'destroyed' || kind === 'captured')) {
    game.stats.won = true;
    checkQuests();
    game.pendingReward = { t: 2.2, kind: 'victory' };
    return;
  }
  checkQuests();
  game.pendingReward = { t: kind === 'destroyed' ? 1.3 : 0.2, kind, extra, enemy: e };
}

function showReward(r) {
  const e = r.enemy;
  let title = 'Sieg!', text = '';
  const fx = {};
  const s = game.sector;
  const base = randInt(15, 24) + s * 9; // Schwierigkeit und Sektor wirken über scrapMult() in applyFx
  if (r.kind === 'fled') {
    title = 'Gegner entkommen';
    text = 'Das feindliche Schiff ist in den Hyperraum gesprungen.';
  } else if (r.kind === 'surrender') {
    title = 'Kapitulation';
    text = 'Der Gegner übergibt seine Vorräte und zieht ab.';
    Object.assign(fx, r.extra);
  } else {
    const mult = r.kind === 'captured' ? 1.5 : 1;
    fx.scrap = Math.round(base * mult * (e && e.elite ? 0.6 : 1));
    if (chance(0.55)) fx.fuel = randInt(1, 2) + (r.kind === 'captured' ? 1 : 0);
    if (chance(0.55)) fx.missiles = randInt(1, 3);
    if (chance(r.kind === 'captured' ? 0.3 : 0.12)) fx.weapon = 'random';
    if (chance(r.kind === 'captured' ? 0.3 : 0.03) || (e && e.opts && e.opts.rewardCrew)) fx.crew = 'random';
    if (chance(0.04)) fx.module = 'random';
    text = r.kind === 'captured'
      ? 'Die feindliche Crew ist ausgeschaltet. Ihr plündert das Schiff in aller Ruhe.'
      : 'Das feindliche Schiff zerbricht in einem Feuerball. Ihr sammelt die Trümmer ein.';
    if (e && e.opts && e.opts.rewardCrew) text += '\n\nIn den Trümmern findet ihr einen befreiten Gefangenen, der sich euch anschließt.';
  }
  const summary = applyFx(fx);
  showEvent({
    title, text: text + (summary.length ? '\n\n' + summary.join('\n') : ''),
    choices: [{ t: 'Weiter', fn: () => { game.enemy = null; closeModal(); } }],
  });
}

// ---------- Quests ----------
function runRecord() {
  return { sector: game.sector, kills: game.stats.kills, captured: game.stats.captured, win: !!game.stats.won };
}
function checkQuests() {
  if (!game.shipKey) return;
  const base = PLAYER_SHIPS[game.shipKey].base;
  const r = runRecord();
  for (const k in SHIP_VARIANTS) {
    const v = SHIP_VARIANTS[k];
    if (v.base !== base || meta.variants[k]) continue;
    if (questProgress(v.quest, r) >= v.quest.n) {
      meta.variants[k] = true;
      saveMeta();
      game.toast(`Quest erfüllt! Neue Variante freigeschaltet: ${v.name}`, 'good');
    }
  }
  const b = meta.best[base] = meta.best[base] || { sector: 0, kills: 0, captured: 0, win: 0 };
  b.sector = Math.max(b.sector, r.sector); b.kills = Math.max(b.kills, r.kills); b.captured = Math.max(b.captured, r.captured); b.win = Math.max(b.win, r.win ? 1 : 0);
  saveMeta();
}

// ---------- Spielende ----------
function gameOver(win, reason) {
  if (game.mode !== 'play') return;
  if (win) game.stats.won = true;
  checkQuests();
  game.mode = 'over';
  game.inCombat = false;
  const dust = Math.round(((game.sector - 1) * 15 + game.stats.kills * 4 + game.stats.crewKills + game.stats.jumps + (win ? 150 : 0)) * (1 + 0.15 * metaLvl('salvage')) * diff().dust);
  meta.dust += dust;
  meta.stats.totalDust += dust;
  meta.stats.kills += game.stats.kills;
  meta.stats.bestSector = Math.max(meta.stats.bestSector, game.sector);
  if (win) meta.stats.wins++;
  saveMeta();
  closeModal();
  showGameOver(win, reason, dust);
}

// ---------- Hauptschleife ----------
let lastT = 0;
function loop(ts) {
  const raw = (ts - lastT) / 1000 || 0;
  const dt = Math.min(0.05, raw);
  lastT = ts;
  perfWatch(raw);
  if (game.mode === 'play' && !game.paused && !game.modal) step(dt * game.speed);
  render(dt);
  uiTick(dt);
  requestAnimationFrame(loop);
}

function step(dt) {
  const p = game.player, e = game.enemy;
  p.manning = {};
  if (e) e.manning = {};
  for (const c of game.crew) updateCrew(c, dt);
  for (const c of game.crew) crewAI(c, dt);
  p.update(dt, e);
  if (e) e.update(dt, p);
  if (game.inCombat && !e) game.inCombat = false; // Absicherung gegen inkonsistenten Zustand
  if (e && game.inCombat) enemyShipAI(e, p, dt);
  updateProjectiles(dt);
  game.crew = game.crew.filter(c => !c.dead);
  game.selected = game.selected.filter(c => !c.dead && c.side === 'player');

  if (game.pendingReward) {
    game.pendingReward.t -= dt;
    if (game.pendingReward.t <= 0) {
      const r = game.pendingReward;
      game.pendingReward = null;
      if (r.kind === 'victory') { gameOver(true, 'Das Flaggschiff der Hegemonie ist vernichtet. Ihr seid frei!'); return; }
      showReward(r);
    }
  }

  if (p.hull <= 0) { spawnExplosion(shipCenter(p).x, shipCenter(p).y, true); gameOver(false, 'Euer Schiff wurde zerstört.'); return; }
  if (!playerCrew().length) { gameOver(false, 'Eure gesamte Crew ist tot.'); return; }

  if (e && !e.dead && game.inCombat) {
    if (e.hull <= 0) {
      if (e.boss && e.phase === 1) bossRetreat(e);
      else endCombat('destroyed');
    } else if (e.initialCrew > 0 && !game.crew.some(c => c.side === 'enemy' && c.ship === e)) {
      if (e.boss && e.phase === 1) { game.stats.captured++; bossRetreat(e); }
      else endCombat('captured');
    } else if (e.fleeing && e.ftl >= 1) {
      endCombat('fled');
    }
  }
}

// ---------- Eingabe ----------
function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * VIEW_W / r.width, y: (ev.clientY - r.top) * VIEW_H / r.height };
}
function hitRoom(x, y) {
  for (const ship of [game.player, game.enemy]) {
    if (!ship || ship.dead) continue;
    const tx = (x - ship.ox) / TILE, ty = (y - ship.oy) / TILE;
    const r = ship.roomAt(tx, ty);
    if (r) return { ship, room: r.id };
  }
  return null;
}
function hitDoor(x, y, onlyPlayer) {
  let best = null, bd = 8;
  for (const ship of [game.player, game.enemy]) {
    if (!ship || ship.dead || (onlyPlayer && ship !== game.player)) continue;
    for (const d of ship.doors) {
      const dd = Math.hypot(ship.ox + d.x * TILE - x, ship.oy + d.y * TILE - y);
      if (dd < bd) { bd = dd; best = { ship, door: d }; }
    }
  }
  return best;
}
function toggleDoor(d) {
  const p = game.player;
  if (p.doorLevel() <= 0) { game.toast('Türsystem ausgefallen – Türen lassen sich nicht steuern.', 'bad'); return; }
  if (d.broken > 0) { game.toast('Diese Tür ist aufgebrochen und repariert sich gerade.', 'bad'); return; }
  p.setDoor(d, !d.open);
  Sfx.play('click');
}
function setAllDoors(ext, open) {
  const p = game.player;
  if (p.doorLevel() <= 0) { game.toast('Türsystem ausgefallen – Türen lassen sich nicht steuern.', 'bad'); return; }
  for (const d of p.doors) if (!!d.ext === ext) p.setDoor(d, open);
  Sfx.play('click');
}
function hitCrew(x, y) {
  let best = null, bd = 14;
  for (const c of game.crew) {
    if (c.dead || c.side !== 'player') continue;
    const p = crewScreenPos(c);
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

let canvas;
function initInput() {
  canvas = document.getElementById('view');
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', ev => {
    if (game.mode !== 'play' || game.modal) return;
    Sfx.unlock();
    const m = canvasPos(ev);
    const hit = hitRoom(m.x, m.y);
    if (ev.button === 2) {
      if (game.targeting != null || game.teleMode) { game.targeting = null; game.teleMode = false; return; }
      if (hit && game.selected.length) moveGroup(game.selected, hit.ship, hit.room);
      return;
    }
    if (ev.button !== 0) return;
    if (game.targeting != null) {
      if (hit && hit.ship === game.enemy && game.inCombat) {
        game.player.weapons[game.targeting].target = hit.room;
        Sfx.play('click');
        if (ev.shiftKey) {
          const next = game.player.weapons.findIndex((w, i) => i > game.targeting && w.powered && w.target == null);
          game.targeting = next >= 0 ? next : null;
        } else game.targeting = null;
      } else game.targeting = null;
      return;
    }
    if (game.teleMode) {
      if (hit && hit.ship === game.enemy) teleportOut(hit.room);
      game.teleMode = false;
      return;
    }
    const hd = hitDoor(m.x, m.y, true);
    if (hd && !hitCrew(m.x, m.y)) { toggleDoor(hd.door); return; }
    game.drag = { x0: m.x, y0: m.y, x1: m.x, y1: m.y, active: false, shift: ev.shiftKey };
    if (ev.pointerType === 'touch') {
      // Langes Drücken auf dem Spielfeld: nur Info (Tooltip), keine Aktion
      const d = game.drag;
      setTimeout(() => { if (game.drag === d && !d.active) { d.longPress = true; } }, 450);
    }
  });
  window.addEventListener('pointermove', ev => {
    if (!canvas) return;
    const m = canvasPos(ev);
    game.hover = hitRoom(m.x, m.y);
    const hd = game.mode === 'play' && !game.targeting && !game.teleMode ? hitDoor(m.x, m.y, true) : null;
    game.hoverDoor = hd ? hd.door : null;
    if (game.drag) {
      game.drag.x1 = m.x; game.drag.y1 = m.y;
      if (Math.hypot(m.x - game.drag.x0, m.y - game.drag.y0) > 6) game.drag.active = true;
    }
  });
  window.addEventListener('pointerup', ev => {
    const d = game.drag;
    if (!d || ev.button !== 0) return;
    game.drag = null;
    if (game.mode !== 'play' || d.longPress) return;
    if (d.active) {
      const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
      const inBox = playerCrew().filter(c => { const p = crewScreenPos(c); return p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1; });
      game.selected = d.shift ? [...new Set([...game.selected, ...inBox])] : inBox;
      return;
    }
    const c = hitCrew(d.x0, d.y0);
    if (c) {
      if (d.shift) game.selected = game.selected.includes(c) ? game.selected.filter(s => s !== c) : [...game.selected, c];
      else game.selected = [c];
      Sfx.play('click');
      return;
    }
    const hit = hitRoom(d.x0, d.y0);
    if (hit && game.selected.length && game.selected.some(s => s.ship === hit.ship)) {
      moveGroup(game.selected, hit.ship, hit.room);
      Sfx.play('click');
      return;
    }
    game.selected = [];
  });
  window.addEventListener('keydown', ev => {
    if (game.mode !== 'play') return;
    if (ev.target && ev.target.tagName === 'INPUT') return;
    const k = ev.key.toLowerCase();
    if (k === ' ') { ev.preventDefault(); if (!game.modal) game.paused = !game.paused; return; }
    if (game.modal) { if (k === 'escape' && game.modal.closable) closeModal(); return; }
    if (k === 'escape') { game.targeting = null; game.teleMode = false; game.selected = []; }
    if (k >= '1' && k <= '4') uiWeaponClick(parseInt(k, 10) - 1, 0);
    if (k === 'c') toggleCloak();
    if (k === 't') uiTeleport();
    if (k === 'j') uiJump();
    if (k === 'u') openUpgrade();
    if (k === 'f') game.speed = game.speed === 1 ? 2 : 1;
  });
}

// ---------- Ton ----------
const Sfx = {
  ac: null, muted: false,
  unlock() {
    if (this.ac) return;
    try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ac = null; }
  },
  tone(f0, f1, dur, type, vol) {
    const ac = this.ac;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, ac.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), ac.currentTime + dur);
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(); o.stop(ac.currentTime + dur);
  },
  noise(dur, vol, freq) {
    const ac = this.ac;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 1200;
    const g = ac.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(ac.destination);
    src.start();
  },
  play(kind) {
    if (this.muted || !this.ac) return;
    try {
      switch (kind) {
        case 'laser': case 'flak': this.tone(900, 200, 0.14, 'square', 0.04); break;
        case 'ion': this.tone(300, 900, 0.2, 'sine', 0.06); break;
        case 'missile': this.noise(0.35, 0.08, 700); break;
        case 'beam': this.tone(160, 120, 0.6, 'sawtooth', 0.04); break;
        case 'hit': this.noise(0.25, 0.12, 900); break;
        case 'ionhit': this.tone(600, 200, 0.2, 'sine', 0.05); break;
        case 'shield': this.tone(500, 900, 0.12, 'sine', 0.04); break;
        case 'boom': this.noise(1.0, 0.25, 500); break;
        case 'click': this.tone(1200, 1000, 0.04, 'square', 0.02); break;
        case 'jump': this.tone(100, 1400, 0.8, 'sawtooth', 0.04); break;
        case 'teleport': this.tone(400, 1600, 0.4, 'triangle', 0.05); break;
        case 'cloak': this.tone(800, 200, 0.5, 'triangle', 0.05); break;
        case 'alarm': this.tone(700, 500, 0.25, 'square', 0.03); setTimeout(() => this.tone(700, 500, 0.25, 'square', 0.03), 300); break;
        case 'buy': this.tone(800, 1300, 0.12, 'triangle', 0.05); break;
      }
    } catch (e) { /* ignorieren */ }
  },
};

window.addEventListener('load', () => {
  initRender(document.getElementById('view'));
  if (document.fonts) document.fonts.ready.then(() => { uiTimer = 0; });
  initInput();
  initUi();
  fitToWindow();
  window.addEventListener('resize', fitToWindow);
  showMainMenu();
  requestAnimationFrame(loop);
});

// Android-App: Zurück-Taste und Pausieren beim Verlassen der App
window.androidBack = function () {
  if (game.modal) { if (game.modal.closable) { closeModal(); return true; } return true; }
  if (game.mode === 'play') { game.paused = !game.paused; return true; }
  if (game.mode !== 'menu' || document.querySelector('#screen .menu.wide')) { showMainMenu(); return true; }
  return false;
};
window.androidPause = function () { if (game.mode === 'play') game.paused = true; };

// Flexibles Bildformat: nutzt die ganze Bildschirmbreite; auf Handys größere Darstellung
const IS_TOUCH = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
let quality = 1;
function fitToWindow() {
  const el = document.getElementById('game');
  const iw = Math.max(1, window.innerWidth), ih = Math.max(1, window.innerHeight);
  const compact = Math.min(iw, ih) < 520;
  const H = compact ? 560 : 720;
  const W = clamp(Math.round(H * iw / ih), 1280, Math.round(H * 2.4));
  if (W !== VIEW_W || H !== VIEW_H) {
    const ox = VIEW_W, oy = VIEW_H;
    VIEW_W = W; VIEW_H = H;
    el.style.width = W + 'px'; el.style.height = H + 'px';
    for (const s of liveStars) { s.x = s.x / ox * W; s.y = s.y / oy * H; }
    if (game.player) placeShip(game.player, playerPos());
    if (game.enemy) placeShip(game.enemy, enemyPos());
    game.projectiles = []; game.beams = [];
  }
  el.classList.toggle('compact', compact);
  const s = Math.min(iw / W, ih / H);
  el.style.transform = `translate(-50%,-50%) scale(${s})`;
  const maxRes = IS_TOUCH ? 1.5 : 2.5;
  const res = clamp(Math.round(s * (window.devicePixelRatio || 1) * quality * 4) / 4, 0.75, maxRes);
  if (res !== RES || ctx.canvas.width !== Math.round(VIEW_W * res) || ctx.canvas.height !== Math.round(VIEW_H * res)) setRenderRes(res);
}

// Automatische Qualitätsanpassung: bei niedriger Bildrate Auflösung und Effekte reduzieren
let perfT = 0, perfN = 0;
function perfWatch(rawDt) {
  if (rawDt <= 0 || rawDt > 0.25 || document.hidden) return;
  perfT += rawDt; perfN++;
  if (perfT < 2.5) return;
  const fps = perfN / perfT;
  perfT = 0; perfN = 0;
  if (fps < 40 && quality > 0.5) {
    quality = Math.max(0.5, quality - 0.25);
    LOWFX = true;
    fitToWindow();
  }
}
