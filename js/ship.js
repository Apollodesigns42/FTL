'use strict';
// ======================================================================
//  Crew & Schiff
// ======================================================================

let CREW_ID = 1;

class Crew {
  constructor(race, side, name) {
    this.id = CREW_ID++;
    this.race = race;
    this.side = side; // 'player' | 'enemy'
    this.name = name || randomName(race);
    this.maxHp = RACES[race].hp;
    this.hp = this.maxHp;
    this.xp = { pilot: 0, engines: 0, weapons: 0, shields: 0, repair: 0, combat: 0 };
    this.ship = null;
    this.room = 0; this.slot = 0;
    this.droom = 0; this.dslot = 0;
    this.x = 0; this.y = 0;
    this.path = [];
    this.station = null; // {room, slot} – Posten
    this.action = 'idle';
    this.dead = false;
    this.aiT = Math.random();
    this.target = null;
    this.hitFlash = 0;
    this.walk = Math.random() * 10;
  }
  get R() { return RACES[this.race]; }
  get moving() { return this.path.length > 0; }
  skill(k) {
    const xp = this.xp[k], th = SKILLS[k].th;
    return xp >= th[1] ? 2 : xp >= th[0] ? 1 : 0;
  }
  addXp(k, n) {
    const before = this.skill(k);
    this.xp[k] = Math.min(SKILLS[k].th[1], this.xp[k] + n * this.R.xp);
    if (this.side === 'player' && this.skill(k) > before) {
      game.toast(`${this.name} erreicht ${SKILLS[k].name} Stufe ${this.skill(k)}!`, 'good');
    }
  }
  setSkillLevel(k, lvl) {
    if (lvl <= 0) return;
    this.xp[k] = Math.max(this.xp[k], SKILLS[k].th[lvl - 1]);
  }
  hurt(n, source) {
    if (this.dead) return;
    this.hp -= n;
    this.hitFlash = 0.15;
    if (this.hp <= 0) killCrew(this, source);
  }
}

class Ship {
  constructor(o) {
    this.side = o.side;
    this.name = o.name;
    this.cls = o.cls || '';
    this.color = o.color || '#667';
    this.layoutKey = o.layout;
    const L = LAYOUTS[o.layout];
    let W = 0, H = 0;
    for (const r of L) { W = Math.max(W, r.x + r.w); H = Math.max(H, r.y + r.h); }
    this.W = W; this.H = H; this.mirror = !!o.mirror;
    this.facing = o.facing || (this.side === 'player' ? 1 : -1);
    this.rooms = L.map((r, i) => ({
      id: i, x: o.mirror ? W - r.x - r.w : r.x, y: r.y, w: r.w, h: r.h,
      slot: r.slot, sys: null, fire: 0, fireT: 0, breach: 0, o2: 100,
    }));
    this.computeDoors();
    this.systems = {};
    for (const k in o.systems) if (o.systems[k] > 0) this.installSystem(k, o.systems[k]);
    this.reactor = o.reactor;
    this.maxHull = o.hull; this.hull = o.hull;
    this.weapons = (o.weapons || []).map(k => newWeapon(k));
    this.weaponSlots = o.weaponSlots || 4;
    this.oxygen = 100;
    this.shieldLayers = 0; this.shieldT = 0;
    this.ftl = 0; this.fleeing = false;
    this.cloakT = 0; this.cloakCd = 0; this.teleCd = 0;
    this.manning = {};
    this.ox = 0; this.oy = 0;
    this.missiles = o.missiles || 0;
    this.dead = false; this.deadT = 0;
    this.flash = 0;
    this.boss = !!o.boss;
    this.phase = 1;
  }

  installSystem(k, lvl) {
    const room = this.rooms.find(r => r.slot === k);
    if (!room) return false;
    room.sys = k;
    this.systems[k] = { key: k, level: lvl, power: 0, damage: 0, ion: 0, ionT: 0, repair: 0, sabotage: 0, room: room.id };
    return true;
  }

  computeDoors() {
    this.adj = this.rooms.map(() => []);
    this.doors = [];
    for (let i = 0; i < this.rooms.length; i++) {
      for (let j = i + 1; j < this.rooms.length; j++) {
        const a = this.rooms[i], b = this.rooms[j];
        let door = null;
        if (a.x + a.w === b.x || b.x + b.w === a.x) {
          const ex = a.x + a.w === b.x ? b.x : a.x;
          const lo = Math.max(a.y, b.y), hi = Math.min(a.y + a.h, b.y + b.h);
          if (hi - lo >= 1) door = { x: ex, y: lo + 0.5, v: true };
        } else if (a.y + a.h === b.y || b.y + b.h === a.y) {
          const ey = a.y + a.h === b.y ? b.y : a.y;
          const lo = Math.max(a.x, b.x), hi = Math.min(a.x + a.w, b.x + b.w);
          if (hi - lo >= 1) door = { x: lo + 0.5, y: ey, v: false };
        }
        if (door) {
          Object.assign(door, { a: i, b: j, open: false, passT: 0, broken: 0, hp: null });
          this.adj[i].push({ to: j, door });
          this.adj[j].push({ to: i, door });
          this.doors.push(door);
        }
      }
    }
    // Luftschleusen an den Längsseiten (oben/unten) jedes Raums mit Außenwand
    this.airlocks = [];
    const covered = (tx, ty) => this.rooms.some(o => tx >= o.x && tx < o.x + o.w && ty >= o.y && ty < o.y + o.h);
    for (const r of this.rooms) {
      const cols = [];
      for (let tx = r.x; tx < r.x + r.w; tx++) cols.push(tx);
      cols.sort((p, q) => Math.abs(p + 0.5 - (r.x + r.w / 2)) - Math.abs(q + 0.5 - (r.x + r.w / 2)));
      let al = null;
      for (const tx of cols) {
        if (!covered(tx, r.y - 1)) { al = { x: tx + 0.5, y: r.y, v: false, out: -1 }; break; }
        if (!covered(tx, r.y + r.h)) { al = { x: tx + 0.5, y: r.y + r.h, v: false, out: 1 }; break; }
      }
      if (al) {
        Object.assign(al, { ext: true, a: r.id, b: -1, open: false, passT: 0, broken: 0, hp: null });
        this.doors.push(al);
        this.airlocks.push(al);
      }
    }
  }

  // Breschen senken die maximalen Rumpfpunkte, bis sie geflickt sind
  hullCap() { return Math.max(1, this.maxHull - 2 * this.rooms.filter(r => r.breach > 0).length); }

  // ---------- Türen ----------
  doorLevel() { return this.eff('doors'); }
  doorMaxHp() { return [10, 30, 55, 90, 140, 190][Math.min(5, this.doorLevel())]; }
  doorOpen(d) { return d.open || d.broken > 0 || d.passT > 0; }
  setDoor(d, open) { if (d.broken > 0) return false; d.open = open; return true; }

  // ---------- Räume & Wege ----------
  slotPos(roomId, slot) {
    const r = this.rooms[roomId];
    const tx = slot % r.w, ty = Math.floor(slot / r.w);
    return { x: r.x + tx + 0.5, y: r.y + ty + 0.5 };
  }
  cap(roomId) { const r = this.rooms[roomId]; return r.w * r.h; }
  freeSlot(roomId, side, except) {
    const used = new Set();
    for (const c of game.crew) {
      if (!c.dead && c !== except && c.ship === this && c.side === side && c.droom === roomId) used.add(c.dslot);
    }
    for (let s = 0; s < this.cap(roomId); s++) if (!used.has(s)) return s;
    return -1;
  }
  // Freier Platz im Wunschraum oder dem nächstgelegenen Raum
  freeSlotNear(roomId, side, except) {
    const seen = new Set([roomId]);
    const q = [roomId];
    while (q.length) {
      const r = q.shift();
      const s = this.freeSlot(r, side, except);
      if (s >= 0) return { room: r, slot: s };
      for (const a of this.adj[r]) if (!seen.has(a.to)) { seen.add(a.to); q.push(a.to); }
    }
    return null;
  }
  findPath(from, to) {
    if (from === to) return [];
    const prev = new Map([[from, null]]);
    const q = [from];
    while (q.length) {
      const r = q.shift();
      if (r === to) break;
      for (const a of this.adj[r]) {
        if (!prev.has(a.to)) { prev.set(a.to, { from: r, door: a.door }); q.push(a.to); }
      }
    }
    if (!prev.has(to)) return null;
    const steps = [];
    let cur = to;
    while (cur !== from) {
      const p = prev.get(cur);
      steps.unshift({ to: cur, door: p.door });
      cur = p.from;
    }
    return steps;
  }
  crewIn(roomId) { return game.crew.filter(c => !c.dead && c.ship === this && c.room === roomId); }
  roomAt(tx, ty) {
    return this.rooms.find(r => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h) || null;
  }

  // ---------- Energie ----------
  has(k) { return !!this.systems[k]; }
  sysCap(k) {
    const s = this.systems[k];
    if (!s) return 0;
    return Math.max(0, s.level - s.damage - s.ion);
  }
  bonus(k) {
    const s = this.systems[k];
    if (!s) return 0;
    let b = 0;
    for (const c of game.crew) {
      if (!c.dead && c.R.power && c.ship === this && c.side === this.side && c.room === s.room && !c.moving) b += c.R.power;
    }
    return b;
  }
  weaponDemand() {
    let d = 0;
    for (const w of this.weapons) if (w.powered) d += WEAPONS[w.key].power;
    return d;
  }
  draw(k) {
    const s = this.systems[k];
    if (!s || !SYSTEMS[k].powered) return 0;
    if (k === 'weapons') return Math.max(0, this.weaponDemand() - this.bonus('weapons'));
    return s.power;
  }
  used() { let u = 0; for (const k in this.systems) u += this.draw(k); return u; }
  free() { return this.reactor - this.used(); }
  // Wirksame Stufe ohne Besetzungsbonus
  effBase(k) {
    const s = this.systems[k];
    if (!s) return 0;
    if (!SYSTEMS[k].powered) return this.sysCap(k);
    if (k === 'weapons') return Math.min(this.sysCap(k), this.weaponDemand());
    return Math.min(this.sysCap(k), s.power + this.bonus(k));
  }
  // Besetzte Station = +1 Stufe (Waffen: schnelleres Laden statt Stufe)
  mannBonus(k) {
    if (k === 'weapons' || !this.manning[k]) return 0;
    return this.effBase(k) > 0 ? 1 : 0;
  }
  eff(k) { return this.effBase(k) + this.mannBonus(k); }
  addPower(k) {
    const s = this.systems[k];
    if (!s || !SYSTEMS[k].powered || k === 'weapons') return false;
    if (s.power + this.bonus(k) >= this.sysCap(k)) return false;
    if (this.free() <= 0) return false;
    s.power++;
    s.want = s.power;
    return true;
  }
  removePower(k) {
    const s = this.systems[k];
    if (!s || k === 'weapons') return false;
    if (s.power > 0) { s.power--; s.want = s.power; return true; }
    return false;
  }
  toggleWeapon(i, quiet, keepWant) {
    const w = this.weapons[i];
    if (!w) return false;
    const def = WEAPONS[w.key];
    if (w.powered) { w.powered = false; w.target = null; w.want = false; return true; }
    if (!keepWant) w.want = true;
    if (!this.systems.weapons) return false;
    if (this.weaponDemand() + def.power > this.sysCap('weapons')) {
      if (!quiet) game.toast('Waffensystem hat nicht genug Kapazität.', 'bad');
      return false;
    }
    w.powered = true;
    if (this.used() > this.reactor) {
      w.powered = false;
      if (!quiet) game.toast('Nicht genug Reaktorenergie.', 'bad');
      return false;
    }
    return true;
  }
  clampPower() {
    for (const k in this.systems) {
      const s = this.systems[k];
      if (k === 'weapons') {
        for (let i = this.weapons.length - 1; i >= 0 && this.weaponDemand() > this.sysCap('weapons'); i--) {
          if (this.weapons[i].powered) { this.weapons[i].powered = false; }
        }
      } else if (SYSTEMS[k].powered && s.power > this.sysCap(k)) {
        s.power = this.sysCap(k);
      }
    }
    // Reaktor überlastet (z. B. Voltari hat den Raum verlassen)
    for (let i = this.weapons.length - 1; i >= 0 && this.used() > this.reactor; i--) {
      if (this.weapons[i].powered) this.weapons[i].powered = false;
    }
    const order = SYS_ORDER.slice().reverse();
    for (const k of order) {
      while (this.used() > this.reactor && this.systems[k] && this.systems[k].power > 0) this.systems[k].power--;
    }
  }
  // Nach Ionen-/Schadensausfall gewünschte Energie wiederherstellen
  restorePower() {
    for (const k of SYS_ORDER) {
      const s = this.systems[k];
      if (!s || !SYSTEMS[k].powered || k === 'weapons' || !s.want) continue;
      while (s.want > s.power && s.power + this.bonus(k) < this.sysCap(k) && this.free() > 0) s.power++;
    }
    this.weapons.forEach((w, i) => {
      if (w.want && !w.powered) {
        const t = w.target;
        if (this.toggleWeapon(i, true, true)) w.target = t;
      }
    });
  }
  autoPower() {
    for (const w of this.weapons) if (!w.powered) this.toggleWeapon(this.weapons.indexOf(w), true);
    for (const k of ['shields', 'engines', 'oxygen', 'medbay', 'cloak', 'teleporter']) {
      while (this.addPower(k)) { /* füllen */ }
    }
  }
  totalSysLevels() { let t = 0; for (const k in this.systems) t += this.systems[k].level; return t; }

  // ---------- Kampfwerte ----------
  pilotOk() {
    return this.eff('pilot') > 0 && (!!this.manning.pilot || this.eff('pilot') >= 2);
  }
  evasion() {
    if (this.dead) return 0;
    let e = 0;
    const eng = this.eff('engines');
    if (this.pilotOk() && eng > 0) {
      e = ENGINE_EVADE[Math.min(8, eng)];
      const pm = this.manning.pilot, em = this.manning.engines;
      if (pm) e += 5 + 2.5 * pm.skill('pilot'); else e *= 0.5;
      if (em) e += 2.5 * em.skill('engines');
      if (this.side === 'player' && game.hasModule('evade')) e += 7;
    }
    if (this.cloakT > 0) e += 60;
    return Math.min(Math.round(e), 95);
  }
  maxShieldLayers() { return Math.floor(this.eff('shields') / 2); }
  ftlRate() {
    const eng = this.eff('engines');
    if (eng <= 0 || !this.pilotOk()) return 0;
    let r = 0.012 + 0.008 * eng;
    const em = this.manning.engines;
    if (em) r *= 1 + 0.05 * em.skill('engines');
    if (this.side === 'player' && game.hasModule('ftlboost')) r *= 1.3;
    if (this.side === 'enemy') r *= 0.8;
    return r;
  }
  weaponChargeMult() {
    let m = 1;
    const wm = this.manning.weapons;
    if (wm) m *= 1.1 + 0.05 * wm.skill('weapons');
    if (this.side === 'player' && game.hasModule('loader')) m *= 1.1;
    return m;
  }
  teleCooldown() { return Math.max(8, 26 - 5 * this.eff('teleporter')); }
  cloakDuration() { return 3 + 2.5 * this.eff('cloak'); }

  // ---------- Update ----------
  update(dt, other) {
    if (this.dead) { this.deadT += dt; return; }
    if (this.flash > 0) this.flash -= dt;

    for (const k in this.systems) {
      const s = this.systems[k];
      if (s.ion > 0) {
        s.ionT -= dt;
        if (s.ionT <= 0) { s.ion--; s.ionT = s.ion > 0 ? 4 : 0; }
      }
    }
    this.clampPower();
    if (this.side === 'player') this.restorePower();

    // Schilde
    const maxL = this.maxShieldLayers();
    if (this.shieldLayers > maxL) this.shieldLayers = maxL;
    if (this.shieldLayers < maxL) {
      let rate = 0.5;
      const m = this.manning.shields;
      if (m) rate *= 1.15 + 0.1 * m.skill('shields');
      if (this.side === 'player') {
        if (game.hasModule('shieldamp')) rate *= 1.25;
        rate *= 1 + 0.1 * metaLvl('shield');
      }
      this.shieldT += dt * rate;
      if (this.shieldT >= 1) { this.shieldLayers++; this.shieldT = 0; }
    } else this.shieldT = 0;

    // Türen
    const dMax = this.doorMaxHp();
    for (const d of this.doors) {
      if (d.hp == null) d.hp = dMax;
      d.hp = Math.min(d.hp, dMax);
      if (d.passT > 0) d.passT -= dt;
      if (d.broken > 0) { d.broken -= dt; if (d.broken <= 0) { d.broken = 0; d.hp = dMax; } }
      else if (!d.attacked) d.hp = Math.min(dMax, d.hp + dMax * 0.08 * dt);
      d.attacked = false;
    }
    for (const c of game.crew) {
      if (c.dead || c.ship !== this || c.side !== this.side || !c.path.length) continue;
      for (const d of this.doors) if (!d.ext && Math.abs(c.x - d.x) < 0.7 && Math.abs(c.y - d.y) < 0.7) d.passT = 0.35;
    }

    if (this.hull > this.hullCap()) this.hull = this.hullCap();

    // Sauerstoff pro Raum
    const o2 = this.eff('oxygen');
    const gain = o2 > 0 ? o2 * 3 : -0.8;
    for (const r of this.rooms) {
      let rate = gain;
      if (r.breach > 0) rate -= 12;
      if (r.fire > 0) rate -= 1.2;
      r.o2 = clamp(r.o2 + rate * dt, 0, 100);
    }
    const k = Math.min(1, 2.5 * dt) * 0.5;
    for (const d of this.doors) {
      if (!this.doorOpen(d)) continue;
      const A = this.rooms[d.a];
      if (d.ext) { A.o2 = Math.max(0, A.o2 - 35 * dt); continue; }
      const B = this.rooms[d.b];
      const f = (A.o2 - B.o2) * k;
      A.o2 -= f; B.o2 += f;
    }
    let tot = 0, area = 0;
    for (const r of this.rooms) { tot += r.o2 * r.w * r.h; area += r.w * r.h; }
    this.oxygen = tot / area;

    // Feuer
    for (const r of this.rooms) {
      if (r.fire <= 0) continue;
      if (r.o2 < 12) r.fire -= 14 * dt;
      else r.fire = Math.min(100, r.fire + 2.5 * dt);
      if (r.fire <= 0) { r.fire = 0; continue; }
      if (r.sys) {
        r.fireT += dt * (r.fire / 100);
        if (r.fireT > 5) {
          r.fireT = 0;
          const s = this.systems[r.sys];
          if (s.damage < s.level) { s.damage++; s.repair = 0; this.clampPower(); }
        }
      }
      for (const c of this.crewIn(r.id)) if (!c.R.fireImmune) c.hurt(5 * dt * (0.5 + r.fire / 200), 'fire');
      if (Math.random() < 0.02 * dt * (r.fire / 100) * 3) {
        const n = pick(this.adj[r.id]);
        if (n && this.doorOpen(n.door) && this.rooms[n.to].o2 > 15) {
          const nr = this.rooms[n.to];
          if (nr.fire <= 0) nr.fire = 25;
        }
      }
    }

    // Tarnung & Teleporter
    if (this.cloakT > 0) {
      this.cloakT -= dt;
      if (this.cloakT <= 0 || this.eff('cloak') <= 0) { this.cloakT = 0; this.cloakCd = 18; }
    } else if (this.cloakCd > 0) this.cloakCd -= dt;
    if (this.teleCd > 0) this.teleCd -= dt;

    // Waffen
    const combat = game.inCombat && other && !other.dead;
    for (const w of this.weapons) {
      const def = WEAPONS[w.key];
      if (combat && w.powered && this.eff('weapons') > 0) {
        if (other.cloakT <= 0) w.charge = Math.min(def.charge, w.charge + dt * this.weaponChargeMult());
        if (w.charge >= def.charge) {
          if (this.side === 'enemy') enemyWeaponAI(this, w, other);
          if (w.target != null && other.cloakT <= 0) fireWeapon(this, w, other);
        }
      } else {
        w.charge = Math.max(0, w.charge - dt * (combat ? 3 : 6));
      }
    }

    // FTL
    if (game.inCombat && (this.side === 'player' || this.fleeing)) {
      this.ftl = Math.min(1, this.ftl + this.ftlRate() * dt);
    }
  }
}

function newWeapon(key) { return { key, charge: 0, powered: false, target: null }; }

// ---------- Crew-Bewegung ----------
function placeCrew(c, ship, room, slot) {
  c.ship = ship;
  c.room = c.droom = room;
  c.slot = c.dslot = slot;
  const p = ship.slotPos(room, slot);
  c.x = p.x; c.y = p.y;
  c.path = [];
}

function moveCrew(c, room, quiet) {
  const ship = c.ship;
  if (c.dead || !ship) return false;
  if (c.droom === room && !c.moving) return true;
  let slot = ship.freeSlot(room, c.side, c);
  if (slot < 0) {
    if (!quiet && c.side === 'player') game.toast('Raum ist voll.', 'bad');
    return false;
  }
  const steps = ship.findPath(c.room, room);
  if (steps === null) return false;
  c.path = steps.map(s => ({ x: s.door.x, y: s.door.y, room: s.to, door: s.door }));
  const sp = ship.slotPos(room, slot);
  c.path.push({ x: sp.x, y: sp.y, room });
  c.droom = room; c.dslot = slot;
  return true;
}

function moveGroup(list, ship, room) {
  let moved = 0, full = false;
  for (const c of list) {
    if (c.ship !== ship) continue;
    let target = room;
    if (ship.freeSlot(room, c.side, c) < 0) {
      const near = ship.freeSlotNear(room, c.side, c);
      if (!near) { full = true; continue; }
      target = near.room;
    }
    if (moveCrew(c, target, true)) moved++;
  }
  if (full) game.toast('Kein Platz mehr frei.', 'bad');
  return moved;
}

function killCrew(c, source) {
  if (c.dead) return;
  c.dead = true;
  c.hp = 0;
  const ship = c.ship;
  if (ship) {
    const pos = crewScreenPos(c);
    spawnBurst(pos.x, pos.y, c.R.color, 14);
    if (c.R.explode) {
      spawnBurst(pos.x, pos.y, '#fff7a0', 30);
      for (const o of ship.crewIn(c.room)) if (o.side !== c.side) o.hurt(30, 'explode');
    }
  }
  if (c.side === 'player') {
    game.toast(`${c.name} (${c.R.name}) ist gestorben.`, 'bad');
    game.selected = game.selected.filter(s => s !== c);
  } else {
    game.stats.crewKills++;
  }
}

function crewScreenPos(c) {
  return { x: c.ship.ox + c.x * TILE, y: c.ship.oy + c.y * TILE };
}

// ---------- Crew-Verhalten ----------
function updateCrew(c, dt) {
  if (c.dead || !c.ship) return;
  const ship = c.ship;
  if (c.hitFlash > 0) c.hitFlash -= dt;

  c.atDoor = false;
  const pd = c.path.length ? c.path[0] : null;
  if (pd && pd.door && c.side !== ship.side && !ship.doorOpen(pd.door) && Math.hypot(pd.x - c.x, pd.y - c.y) < 0.55) {
    // Geschlossene feindliche Tür: aufbrechen (oder Verteidiger bekämpfen)
    c.atDoor = true;
    const foes = ship.crewIn(c.room).filter(o => o.side !== c.side && (!o.moving || o.atDoor));
    if (foes.length) crewAct(c, dt);
    else {
      c.action = 'door';
      pd.door.attacked = true;
      pd.door.hp -= 7 * c.R.combat * (1 + 0.2 * c.skill('combat')) * dt;
      if (pd.door.hp <= 0) { pd.door.hp = 0; pd.door.broken = 15; }
    }
  } else if (c.path.length) {
    const p = c.path[0];
    const dx = p.x - c.x, dy = p.y - c.y;
    const d = Math.hypot(dx, dy);
    const sp = 2.3 * c.R.speed * dt;
    c.walk += dt * 10;
    if (d <= sp) {
      c.x = p.x; c.y = p.y; c.room = p.room;
      c.path.shift();
      if (!c.path.length) { c.slot = c.dslot; }
    } else { c.x += dx / d * sp; c.y += dy / d * sp; }
    c.action = 'walk';
  } else {
    crewAct(c, dt);
  }

  // Sauerstoff
  const ro2 = ship.rooms[c.room].o2;
  if (!c.R.noO2 && ro2 < 20) c.hurt((20 - ro2) / 20 * 12 * dt, 'o2');
  if (c.dead) return;
  // Regeneration & Heilung
  if (c.R.regen) c.hp = Math.min(c.maxHp, c.hp + c.R.regen * dt);
  if (c.side === 'player' && game.hasModule('medic')) c.hp = Math.min(c.maxHp, c.hp + 0.8 * dt);
  const med = ship.systems.medbay;
  if (med && c.side === ship.side && c.room === med.room && !c.moving) {
    const e = ship.eff('medbay');
    if (e > 0 && !ship.crewIn(c.room).some(o => o.side !== c.side)) {
      c.hp = Math.min(c.maxHp, c.hp + e * 6.5 * dt);
    }
  }
}

function crewAct(c, dt) {
  const ship = c.ship;
  const room = ship.rooms[c.room];
  const sys = room.sys ? ship.systems[room.sys] : null;
  const hostiles = ship.crewIn(c.room).filter(o => o.side !== c.side && (!o.moving || o.atDoor));
  const rep = c.R.repair * (1 + 0.2 * c.skill('repair'));

  if (hostiles.length) {
    c.action = 'fight';
    if (!c.target || c.target.dead || !hostiles.includes(c.target)) c.target = pick(hostiles);
    // Heimvorteil: Verteidiger auf dem eigenen Schiff kämpfen 30 % stärker
    const dps = 4.5 * c.R.combat * (1 + 0.2 * c.skill('combat')) * (c.side === ship.side ? 1.3 : c.side === 'player' ? 1.25 : 1);
    c.target.hurt(dps * dt, c);
    if (c.target.dead) c.addXp('combat', 2);
    else if (Math.random() < dt * 0.25) c.addXp('combat', 1);
    return;
  }
  c.target = null;

  if (c.side === ship.side) {
    if (room.fire > 0) {
      c.action = 'fire';
      room.fire -= 13 * rep * dt;
      if (room.fire <= 0) { room.fire = 0; room.fireT = 0; c.addXp('repair', 1); }
      return;
    }
    if (room.breach > 0) {
      c.action = 'breach';
      room.breach -= 11 * rep * dt;
      if (room.breach <= 0) { room.breach = 0; c.addXp('repair', 1); }
      return;
    }
    if (sys && sys.damage > 0) {
      c.action = 'repair';
      sys.repair += 15 * rep * dt;
      if (sys.repair >= 100) {
        sys.repair = 0;
        sys.damage--;
        c.addXp('repair', 1);
      }
      return;
    }
    if (sys && SYSTEMS[sys.key].mann && !ship.manning[sys.key]) {
      c.action = 'man';
      ship.manning[sys.key] = c;
      return;
    }
    c.action = 'idle';
  } else {
    // Eindringling: Sabotage
    if (sys && sys.damage < sys.level) {
      c.action = 'sabotage';
      sys.sabotage += 10 * c.R.combat * dt;
      if (sys.sabotage >= 100) {
        sys.sabotage = 0;
        sys.damage++;
        sys.repair = 0;
        ship.clampPower();
      }
      return;
    }
    c.action = 'idle';
  }
}

// ---------- KI für feindliche Crew ----------
function crewAI(c, dt) {
  if (c.dead || !c.ship) return;
  c.aiT -= dt;
  if (c.aiT > 0) return;
  c.aiT = 0.8 + Math.random() * 0.5;
  const ship = c.ship;
  if (c.side === 'player') {
    // Eigene Enterer: haben sie nichts mehr zu tun, suchen sie selbstständig Gegner
    if (ship.side === 'player' || c.moving || c.action !== 'idle') return;
    const foes = ship.rooms.filter(r => ship.crewIn(r.id).some(o => o.side !== c.side));
    const t = nearestRoom(ship, c.room, foes.map(r => r.id));
    if (t != null) moveCrew(c, t, true);
    return;
  }
  const own = c.side === ship.side;
  const roomHostile = r => ship.crewIn(r).some(o => o.side !== c.side);
  if (roomHostile(c.room) && !c.moving) return; // weiterkämpfen

  if (own) {
    const med = ship.systems.medbay;
    if (med && c.hp < c.maxHp * 0.35 && ship.eff('medbay') > 0 && c.droom !== med.room) {
      if (!roomHostile(med.room) && moveCrew(c, med.room, true)) return;
    }
    if (med && c.droom === med.room && c.hp < c.maxHp * 0.9 && ship.eff('medbay') > 0) return;

    // Eindringlinge
    const intr = ship.rooms.filter(r => roomHostile(r.id));
    if (intr.length && c.hp > c.maxHp * 0.45) {
      const isPilot = c.station && ship.systems.pilot && c.station.room === ship.systems.pilot.room;
      if (!isPilot || intr.length > 1 || !game.inCombat) {
        const t = nearestRoom(ship, c.room, intr.map(r => r.id));
        if (t != null && c.droom !== t) { moveCrew(c, t, true); return; }
        if (t != null) return;
      }
    }
    // Gefahren in aktuellem Raum: bleiben
    const here = ship.rooms[c.room];
    if (!c.moving && (here.fire > 0 || here.breach > 0 || (here.sys && ship.systems[here.sys].damage > 0))) return;
    // Gefahren anderswo
    const hazards = ship.rooms.filter(r => (r.fire > 0 || r.breach > 0 || (r.sys && ship.systems[r.sys].damage > 0)) &&
      !game.crew.some(o => o !== c && !o.dead && o.ship === ship && o.side === c.side && o.droom === r.id));
    if (hazards.length) {
      const isStation = c.station && c.droom === c.station.room;
      const keyStation = isStation && c.station && ['pilot'].includes(ship.rooms[c.station.room].sys);
      if (!keyStation) {
        const t = nearestRoom(ship, c.room, hazards.map(r => r.id));
        if (t != null) { moveCrew(c, t, true); return; }
      }
    }
    // Zurück auf Posten
    if (c.station && c.droom !== c.station.room) moveCrew(c, c.station.room, true);
  } else {
    // Enterer
    const here = ship.rooms[c.room];
    if (!c.moving && here.sys && ship.systems[here.sys].damage < ship.systems[here.sys].level) return;
    if (c.moving) return;
    const targets = ship.rooms.filter(r => r.sys && ship.systems[r.sys].damage < ship.systems[r.sys].level && r.id !== c.room);
    if (targets.length) {
      const t = weightedPick(targets, r => ({ weapons: 4, shields: 4, pilot: 3, oxygen: 3, engines: 2, medbay: 3 }[r.sys] || 1));
      moveCrew(c, t.id, true);
    }
  }
}

function nearestRoom(ship, from, ids) {
  const seen = new Set([from]);
  const q = [from];
  while (q.length) {
    const r = q.shift();
    if (ids.includes(r)) return r;
    for (const a of ship.adj[r]) if (!seen.has(a.to)) { seen.add(a.to); q.push(a.to); }
  }
  return null;
}
