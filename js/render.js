'use strict';
// ======================================================================
//  Canvas-Darstellung
// ======================================================================

let VIEW_W = 1280, VIEW_H = 720;
let LOWFX = false; // reduzierte Effekte bei schwacher Leistung
let ctx, time = 0, RES = 1, frameDt = 0;
let liveStars = [];
let menuShip = null;
const MENU_PLANET = { hue: 205, r: 170, x: 0.84, y: 0.78 };

function initRender(canvas) {
  ctx = canvas.getContext('2d');
  liveStars = [];
  for (let i = 0; i < 160; i++) {
    liveStars.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, z: Math.random() * 0.9 + 0.1, tw: Math.random() * 6 });
  }
}
function setRenderRes(r) {
  RES = r;
  ctx.canvas.width = Math.round(VIEW_W * r);
  ctx.canvas.height = Math.round(VIEW_H * r);
}

function approachAngle(a, b, step) {
  let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  if (Math.abs(d) <= step) return b;
  return a + Math.sign(d) * step;
}

// ---------- Effekt-Erzeuger ----------
function addP(o) { if (game.particles.length < (LOWFX ? 450 : 1800)) game.particles.push(o); }
function spawnBurst(x, y, color, n, speed) {
  speed = speed || 120;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, v = Math.random() * speed;
    addP({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.3, 0.8), max: 0.8, size: rand(1, 2.2), color });
  }
}
function spawnSmoke(x, y, n, size) {
  for (let i = 0; i < n; i++) {
    addP({ k: 'smoke', x: x + rand(-4, 4), y: y + rand(-4, 4), vx: rand(-12, 12), vy: rand(-22, -4), life: rand(1.0, 2.2), max: 2.2, size: (size || 5) * rand(0.7, 1.3), grow: 16 });
  }
}
function spawnExplosion(x, y, big) {
  const s = big ? 2.3 : 1;
  game.flashes.push({ x, y, r: big ? 120 : 36, life: 0.35, max: 0.35 });
  game.rings.push({ x, y, r0: 6, r1: big ? 170 : 48, t: 0, dur: big ? 0.7 : 0.4 });
  for (let i = 0; i < (big ? 26 : 9); i++) {
    const a = Math.random() * TAU, v = Math.random() * 60 * s;
    addP({ k: 'flame', x: x + rand(-6, 6) * s, y: y + rand(-6, 6) * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.35, 0.8) * (big ? 1.4 : 1), max: 0.8 * (big ? 1.4 : 1), size: rand(5, 11) * s, grow: 10 * s });
  }
  for (let i = 0; i < (big ? 60 : 18); i++) {
    const a = Math.random() * TAU, v = rand(80, 280) * (big ? 1.4 : 1);
    addP({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.7), max: 0.7, size: rand(1, 2), color: pick(['#ffd27a', '#ff9a3a', '#fff3c0']) });
  }
  spawnSmoke(x, y, big ? 16 : 5, big ? 10 : 5);
  for (let i = 0; i < (big ? 18 : 5); i++) {
    const a = Math.random() * TAU, v = rand(40, 160) * s;
    addP({ k: 'debris', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.8, 1.8), max: 1.8, size: rand(1.8, 4), rot: Math.random() * TAU, vr: rand(-12, 12), color: pick(['#3a3f46', '#5a616b', '#2a2e34']) });
  }
}
function spawnTeleport(x, y, col) {
  for (let i = 0; i < 26; i++) {
    addP({ k: 'glow', x: x + rand(-7, 7), y: y + rand(-14, 14), vx: 0, vy: rand(-60, -20), life: rand(0.4, 0.9), max: 0.9, size: rand(1.5, 3), color: col });
  }
  game.flashes.push({ x, y, r: 26, life: 0.3, max: 0.3, col });
}
function spawnMuzzle(x, y, a, col) {
  game.flashes.push({ x, y, r: 16, life: 0.12, max: 0.12, col });
  for (let i = 0; i < 6; i++) {
    const aa = a + rand(-0.4, 0.4), v = rand(60, 180);
    addP({ k: 'spark', x, y, vx: Math.cos(aa) * v, vy: Math.sin(aa) * v, life: rand(0.1, 0.25), max: 0.25, size: 1.4, color: col });
  }
}

// ---------- Hauptfunktion ----------
function render(dt) {
  time += dt; frameDt = dt;
  ctx.setTransform(RES, 0, 0, RES, 0, 0);
  let sx = 0, sy = 0;
  if (game.shake > 0) {
    sx = rand(-1, 1) * game.shake; sy = rand(-1, 1) * game.shake;
    game.shake = Math.max(0, game.shake - dt * 30);
  }
  ctx.save();
  ctx.translate(sx, sy);
  const inGame = game.player && (game.mode === 'play' || game.mode === 'over');
  drawBackground(dt, inGame);
  if (inGame) {
    drawShip(game.player);
    if (game.enemy) drawShip(game.enemy);
    drawBeams();
    drawProjectiles(dt);
    drawParticles(dt);
    drawRings(dt);
    drawTexts(dt);
    drawTargeting();
    drawSelectionBox();
    drawIntruderAlert(dt);
  } else {
    drawMenuScene(dt);
    drawParticles(dt);
  }
  ctx.restore();
  if (game.paused && game.mode === 'play') {
    ctx.fillStyle = 'rgba(0,10,25,0.3)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.font = '900 26px Orbitron, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillText('PAUSE', VIEW_W / 2 + 2, 94);
    ctx.fillStyle = '#cfe8ff';
    ctx.fillText('PAUSE', VIEW_W / 2, 92);
    ctx.font = '600 14px Rajdhani, sans-serif';
    ctx.fillText(IS_TOUCH ? 'Pause-Knopf zum Fortsetzen – Befehle gehen auch pausiert' : 'Leertaste zum Fortsetzen – Befehle können auch pausiert gegeben werden', VIEW_W / 2, VIEW_H - 150);
  }
}

// ---------- Enter-Alarm ----------
function drawIntruderAlert(dt) {
  const p = game.player;
  if (!p || game.mode !== 'play') return;
  const intr = game.crew.filter(c => !c.dead && c.side === 'enemy' && c.ship === p);
  if (game.boardAlertT > 0) game.boardAlertT -= dt;
  if (!intr.length) return;
  const pulse = 0.5 + 0.5 * Math.sin(time * 7);
  // Räume mit Eindringlingen
  const rooms = new Set(intr.map(c => c.room));
  ctx.save();
  for (const id of rooms) {
    const r = p.rooms[id];
    const x = p.ox + r.x * TILE, y = p.oy + r.y * TILE;
    ctx.strokeStyle = `rgba(255,60,40,${0.5 + 0.5 * pulse})`;
    ctx.lineWidth = 3;
    ctx.shadowColor = '#ff3020'; ctx.shadowBlur = 14;
    ctx.strokeRect(x + 1.5, y + 1.5, r.w * TILE - 3, r.h * TILE - 3);
  }
  ctx.restore();
  // Rote Bildschirmränder
  const a = (game.boardAlertT > 0 ? 0.45 : 0.18) * pulse;
  const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.45, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.72);
  g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(255,30,20,${a})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Banner
  const txt = `EINDRINGLINGE AN BORD (${intr.length})`;
  ctx.save();
  ctx.font = '900 20px Orbitron, sans-serif';
  const w = ctx.measureText(txt).width + 40;
  const bx = VIEW_W / 2 - w / 2, by = VIEW_H - 184;
  ctx.fillStyle = `rgba(120,10,10,${0.75 + 0.2 * pulse})`;
  ctx.fillRect(bx, by, w, 34);
  ctx.strokeStyle = '#ff6a5a'; ctx.lineWidth = 2; ctx.strokeRect(bx, by, w, 34);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(txt, VIEW_W / 2, by + 18);
  ctx.restore();
}

// ---------- Hintergrund ----------
function drawBackground(dt, inGame) {
  const sector = inGame ? curSec().neb + 1 : 3;
  ctx.drawImage(getBackground(sector, RES), -16, -10, VIEW_W + 32, VIEW_H + 20);
  const pl = inGame ? game.bgPlanet : MENU_PLANET;
  if (pl) {
    const pc = getPlanetCanvas(pl);
    const px = pl.x * VIEW_W + 40, py = pl.y * VIEW_H;
    ctx.drawImage(pc.canvas, px - pc.size / 2, py - pc.size / 2, pc.size, pc.size);
  }
  const warp = game.warpT > 0 ? game.warpT : 0;
  if (game.warpT > 0) game.warpT -= dt;
  for (const s of liveStars) {
    s.x -= (5 + warp * 1800) * s.z * dt;
    if (s.x < -80) { s.x = VIEW_W + Math.random() * 40; s.y = Math.random() * VIEW_H; }
    const b = 0.5 + 0.5 * Math.sin(time * 2 + s.tw);
    if (warp > 0) {
      const len = 2 + warp * 120 * s.z;
      const lg = ctx.createLinearGradient(s.x, s.y, s.x + len, s.y);
      lg.addColorStop(0, 'rgba(200,230,255,0.9)'); lg.addColorStop(1, 'rgba(200,230,255,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(s.x, s.y, len, 1.4);
    } else {
      ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.6 * s.z * b})`;
      ctx.fillRect(s.x, s.y, s.z * 1.8, s.z * 1.8);
    }
  }
  if (warp > 0.75) {
    ctx.fillStyle = `rgba(190,225,255,${(warp - 0.75) * 1.6})`;
    ctx.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);
  }
}

function drawMenuScene(dt) {
  if (game.mode !== 'menu') return;
  const key = typeof hangarSel !== 'undefined' && PLAYER_SHIPS[hangarSel] && meta.ships[PLAYER_SHIPS[hangarSel].base] ? hangarSel : 'aurora';
  if (!menuShip || menuShip.key !== key) {
    const def = PLAYER_SHIPS[key];
    menuShip = new Ship({ side: 'player', name: def.name, layout: def.layout, mirror: !!def.mirror, color: def.color, systems: def.systems, reactor: 30, hull: def.hull, weapons: def.weapons });
    menuShip.key = key;
    menuShip.autoPower();
    menuShip.shieldLayers = menuShip.maxShieldLayers();
  }
  menuShip.ox = Math.round(285 - menuShip.W * TILE / 2);
  menuShip.oy = Math.round(VIEW_H * 0.56 - menuShip.H * TILE / 2 + Math.sin(time * 0.8) * 6);
  drawShip(menuShip);
}

// ---------- Schiff ----------
function enemyVisible(ship) {
  if (ship.side === 'player') return true;
  if (game.player && game.player.eff('sensors') >= 1) return true;
  return game.crew.some(c => !c.dead && c.side === 'player' && c.ship === ship);
}
function shieldEllipse(ship) {
  const c = shipCenter(ship);
  return { cx: c.x, cy: c.y, rx: ship.W * TILE / 2 + 78, ry: ship.H * TILE / 2 + 58 };
}

function drawShip(ship) {
  const gfx = getShipGfx(ship);
  if (ship.dead) { drawWreck(ship, gfx); return; }
  ctx.save();
  if (ship.cloakT > 0) ctx.globalAlpha = 0.35 + 0.08 * Math.sin(time * 8);
  drawPlumes(ship, gfx);
  ctx.drawImage(gfx.canvas, ship.ox - gfx.P, ship.oy - gfx.P, gfx.cw, gfx.ch);
  drawDecals(ship);
  drawNavLights(ship, gfx);
  const visible = enemyVisible(ship);
  if (visible) drawRoomsLive(ship, gfx); else drawHiddenRooms(ship);
  drawDoors(ship);
  drawRoomBadges(ship);
  if (visible) for (const c of game.crew) if (!c.dead && c.ship === ship) drawCrew(c);
  drawTurrets(ship, gfx);
  drawHover(ship);
  if (ship.flash > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,90,60,${ship.flash * 0.5})`;
    for (const r of ship.rooms) ctx.fillRect(ship.ox + r.x * TILE, ship.oy + r.y * TILE, r.w * TILE, r.h * TILE);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
  drawShield(ship);
  if (ship.cloakT > 0) {
    const e = shieldEllipse(ship);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(190,140,255,${0.25 + 0.15 * Math.sin(time * 6)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = -time * 30;
    ctx.beginPath(); ctx.ellipse(e.cx, e.cy, e.rx - 10, e.ry - 8, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
}

function drawPlumes(ship, gfx) {
  const eng = ship.eff('engines');
  const on = eng > 0;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const n of gfx.nozzles) {
    const x = ship.ox - gfx.P + n.x, y = ship.oy - gfx.P + n.y;
    const dir = -ship.facing;
    const len = (on ? 26 + eng * 8 : 8) + Math.sin(time * 40 + n.y) * 3 + (game.warpT > 0 ? game.warpT * 90 : 0);
    const g1 = ctx.createLinearGradient(x, y, x + dir * len, y);
    g1.addColorStop(0, on ? 'rgba(210,245,255,0.95)' : 'rgba(120,160,200,0.35)');
    g1.addColorStop(0.25, on ? 'rgba(90,180,255,0.7)' : 'rgba(80,120,200,0.2)');
    g1.addColorStop(1, 'rgba(60,110,255,0)');
    ctx.fillStyle = g1;
    ctx.beginPath();
    ctx.moveTo(x, y - 10);
    ctx.quadraticCurveTo(x + dir * len * 0.45, y - 7, x + dir * len, y);
    ctx.quadraticCurveTo(x + dir * len * 0.45, y + 7, x, y + 10);
    ctx.fill();
    if (on) {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.moveTo(x, y - 4); ctx.quadraticCurveTo(x + dir * len * 0.25, y - 2, x + dir * len * 0.45, y);
      ctx.quadraticCurveTo(x + dir * len * 0.25, y + 2, x, y + 4); ctx.fill();
    }
    const rg = ctx.createRadialGradient(x, y, 0, x, y, 20);
    rg.addColorStop(0, on ? 'rgba(120,200,255,0.5)' : 'rgba(80,120,200,0.15)');
    rg.addColorStop(1, 'rgba(80,140,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - 20, y - 20, 40, 40);
  }
  ctx.restore();
}

function drawNavLights(ship, gfx) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  gfx.lights.forEach((l, i) => {
    const on = l.slow ? Math.sin(time * 1.6 + i) > 0.8 : Math.sin(time * 3 + i * 1.3) > 0.35;
    if (!on) return;
    const x = ship.ox - gfx.P + l.x, y = ship.oy - gfx.P + l.y;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, 10);
    rg.addColorStop(0, l.col); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = rg; ctx.fillRect(x - 10, y - 10, 20, 20);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff'; ctx.fillRect(x - 1, y - 1, 2, 2);
  });
  ctx.restore();
}

function drawDecals(ship) {
  if (!ship.decals || !ship.decals.length) return;
  const n = Math.round(ship.decals.length * clamp((1 - ship.hull / ship.maxHull) * 1.8, 0, 1));
  const list = ship.decals.slice(ship.decals.length - n);
  for (const d of list) {
    const x = ship.ox + d.x, y = ship.oy + d.y;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, d.r);
    rg.addColorStop(0, 'rgba(8,6,4,0.75)'); rg.addColorStop(0.6, 'rgba(20,14,8,0.35)'); rg.addColorStop(1, 'rgba(20,14,8,0)');
    ctx.fillStyle = rg; ctx.fillRect(x - d.r, y - d.r, d.r * 2, d.r * 2);
    const age = time - d.born;
    if (age < 4) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,120,40,${(1 - age / 4) * 0.6})`;
      for (let k = 0; k < 3; k++) ctx.fillRect(x + Math.sin(k * 7 + d.r) * d.r * 0.5, y + Math.cos(k * 5 + d.r) * d.r * 0.5, 1.5, 1.5);
      ctx.restore();
    }
  }
}

function sysPowered(ship, k) {
  return SYSTEMS[k].powered ? ship.eff(k) > 0 : ship.sysCap(k) > 0;
}

function drawRoomsLive(ship, gfx) {
  const T = TILE;
  const lox = ship.ox - gfx.P, loy = ship.oy - gfx.P;
  for (const r of ship.rooms) {
    const x = ship.ox + r.x * T, y = ship.oy + r.y * T, w = r.w * T, h = r.h * T;
    const s = r.sys ? ship.systems[r.sys] : null;
    const powered = s && sysPowered(ship, r.sys);
    if (s && !powered) { ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.fillRect(x, y, w, h); }
    if (r.o2 < 40) {
      ctx.fillStyle = `rgba(255,40,30,${(40 - r.o2) / 40 * 0.28 * (0.6 + 0.4 * Math.sin(time * 5))})`;
      ctx.fillRect(x, y, w, h);
    }
    if (r.o2 < 8) { ctx.fillStyle = `rgba(150,200,255,${(8 - r.o2) / 8 * 0.18})`; ctx.fillRect(x, y, w, h); }
    if (s) {
      if (s.damage >= s.level) {
        ctx.fillStyle = `rgba(220,40,30,${0.2 + 0.1 * Math.sin(time * 7)})`; ctx.fillRect(x, y, w, h);
        if (Math.random() < frameDt * 3) spawnBurst(x + rand(5, w - 5), y + rand(5, h - 5), '#ffd27a', 6, 90);
      } else if (s.damage > 0) {
        ctx.fillStyle = 'rgba(255,150,40,0.14)'; ctx.fillRect(x, y, w, h);
        if (Math.random() < frameDt * 1.2) spawnBurst(x + rand(5, w - 5), y + rand(5, h - 5), '#ffd27a', 3, 60);
      }
      if (s.ion > 0) {
        ctx.fillStyle = 'rgba(70,160,255,0.16)'; ctx.fillRect(x, y, w, h);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(140,210,255,0.8)'; ctx.lineWidth = 1;
        for (let k = 0; k < 2; k++) {
          ctx.beginPath();
          let px = x + Math.random() * w, py = y + Math.random() * h;
          ctx.moveTo(px, py);
          for (let j = 0; j < 4; j++) { px = clamp(px + rand(-9, 9), x, x + w); py = clamp(py + rand(-9, 9), y, y + h); ctx.lineTo(px, py); }
          ctx.stroke();
        }
        ctx.restore();
      }
      if (powered && s.damage < s.level) liveDecor(ship, gfx, r, s, lox, loy);
    }
    if (r.fire > 0) drawFire(r, x, y, w, h);
    if (r.breach > 0) drawBreach(r, x, y, w, h);
  }
  // Bildschirme
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const sc of gfx.screens) {
    const r = ship.rooms[sc.room];
    const s = r.sys && ship.systems[r.sys];
    if (!s || s.damage >= s.level) continue;
    const fl = 0.45 + 0.25 * Math.sin(time * 9 + sc.x) + (Math.random() < 0.03 ? 0.3 : 0);
    ctx.globalAlpha = fl;
    ctx.fillStyle = sc.col;
    ctx.fillRect(lox + sc.x - sc.w / 2, loy + sc.y - sc.h / 2, sc.w, sc.h);
  }
  ctx.restore();
}

function liveDecor(ship, gfx, r, s, lox, loy) {
  const c = gfx.centers[r.id];
  if (!c) return;
  const cx = lox + c.x, cy = loy + c.y;
  const e = ship.eff(r.sys);
  ctx.save();
  switch (r.sys) {
    case 'shields': {
      ctx.globalCompositeOperation = 'lighter';
      const pr = 5 + e * 0.8 + Math.sin(time * 4) * 1.2;
      const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, pr * 2.4);
      rg.addColorStop(0, 'rgba(220,250,255,0.95)'); rg.addColorStop(0.35, 'rgba(90,200,255,0.6)'); rg.addColorStop(1, 'rgba(60,150,255,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx, cy, pr * 2.4, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(120,220,255,0.6)'; ctx.lineWidth = 1.2;
      for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.arc(cx, cy, 9.5, time * (2 + k) + k * 2, time * (2 + k) + k * 2 + 1.6); ctx.stroke(); }
      break;
    }
    case 'engines': {
      ctx.globalCompositeOperation = 'lighter';
      for (const co of gfx.coils) {
        if (co.room !== r.id) continue;
        const x = lox + co.x, y = loy + co.y;
        const pr = 7 + Math.sin(time * 6 + co.x) * 1.5 + e * 0.5;
        const rg = ctx.createRadialGradient(x, y, 0, x, y, pr);
        rg.addColorStop(0, 'rgba(255,240,200,0.95)'); rg.addColorStop(0.4, 'rgba(255,150,50,0.6)'); rg.addColorStop(1, 'rgba(255,90,20,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y, pr, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'oxygen': {
      ctx.translate(cx, cy);
      ctx.rotate(time * (3 + e * 2.5));
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = '#5d6b78';
        ctx.beginPath(); ctx.moveTo(0, -1.5); ctx.quadraticCurveTo(6, -4.5, 10.5, -1); ctx.lineTo(10.5, 1.5); ctx.quadraticCurveTo(5, 1, 0, 1.5); ctx.fill();
      }
      ctx.fillStyle = '#c3ccd6'; ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, TAU); ctx.fill();
      break;
    }
    case 'sensors': {
      ctx.translate(cx, cy + 3);
      const a = time * 1.6;
      ctx.globalCompositeOperation = 'lighter';
      const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, 13);
      sg.addColorStop(0, 'rgba(120,255,190,0.35)'); sg.addColorStop(1, 'rgba(120,255,190,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 13, a - 0.8, a); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.rotate(a);
      ctx.fillStyle = '#c3ccd6';
      ctx.beginPath(); ctx.ellipse(3, 0, 2.5, 6.5, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#3a424c'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(7, 0); ctx.stroke();
      break;
    }
    case 'medbay': {
      const healing = ship.crewIn(r.id).some(cc => cc.hp < cc.maxHp && cc.side === ship.side);
      ctx.globalCompositeOperation = 'lighter';
      const al = healing ? 0.45 + 0.3 * Math.sin(time * 6) : 0.18;
      ctx.fillStyle = `rgba(90,255,140,${al})`;
      ctx.fillRect(cx - 3, cy - 10, 6, 20); ctx.fillRect(cx - 10, cy - 3, 20, 6);
      if (healing && Math.random() < frameDt * 8) addP({ k: 'glow', x: cx + rand(-14, 14), y: cy + rand(-8, 8), vx: 0, vy: -20, life: 0.8, max: 0.8, size: 1.6, color: '#7fff9f' });
      break;
    }
    case 'teleporter': {
      const ready = ship.teleCd <= 0;
      ctx.globalCompositeOperation = 'lighter';
      for (const co of gfx.coils) {
        if (co.room !== r.id) continue;
        const x = lox + co.x, y = loy + co.y;
        const al = ready ? 0.45 + 0.25 * Math.sin(time * 4 + co.x) : 0.12;
        ctx.strokeStyle = `rgba(100,230,255,${al})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 9.5, 0, TAU); ctx.stroke();
        const rg = ctx.createRadialGradient(x, y, 0, x, y, 9);
        rg.addColorStop(0, `rgba(100,230,255,${al * 0.6})`); rg.addColorStop(1, 'rgba(100,230,255,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'cloak': {
      ctx.globalCompositeOperation = 'lighter';
      const strong = ship.cloakT > 0;
      const pr = strong ? 16 : 8 + Math.sin(time * 3) * 1.5;
      const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, pr);
      rg.addColorStop(0, `rgba(220,180,255,${strong ? 0.9 : 0.5})`); rg.addColorStop(1, 'rgba(150,80,255,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx, cy, pr, 0, TAU); ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function drawFire(r, x, y, w, h) {
  const it = r.fire / 100;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < r.w; i++) for (let j = 0; j < r.h; j++) {
    const fx = x + (i + 0.5) * TILE, fy = y + (j + 0.5) * TILE;
    const rr = 14 + 8 * it + Math.sin(time * 12 + i + j) * 2;
    const rg = ctx.createRadialGradient(fx, fy, 0, fx, fy, rr);
    rg.addColorStop(0, `rgba(255,150,50,${0.25 + 0.2 * it})`); rg.addColorStop(1, 'rgba(255,60,20,0)');
    ctx.fillStyle = rg; ctx.fillRect(fx - rr, fy - rr, rr * 2, rr * 2);
    if (Math.random() < frameDt * (14 + 18 * it)) {
      addP({ k: 'flame', x: fx + rand(-12, 12), y: fy + rand(-8, 12), vx: rand(-8, 8), vy: rand(-40, -18), life: rand(0.35, 0.7), max: 0.7, size: rand(3, 5.5) * (0.6 + it * 0.5), grow: -2.5 });
    }
    if (Math.random() < frameDt * 2.5) spawnSmoke(fx + rand(-8, 8), fy - 6, 1, 4);
  }
  ctx.restore();
}

function drawBreach(r, x, y, w, h) {
  if (!r.hole) {
    const pts = [];
    for (let k = 0; k < 10; k++) { const a = k * TAU / 10; const rad = rand(5.5, 10); pts.push([Math.cos(a) * rad, Math.sin(a) * rad]); }
    r.hole = { dx: rand(-0.2, 0.2) * w, dy: rand(-0.2, 0.2) * h, pts, stars: [[rand(-3, 3), rand(-3, 3)], [rand(-3, 3), rand(-3, 3)]] };
  }
  const hx = x + w / 2 + r.hole.dx, hy = y + h / 2 + r.hole.dy;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.fillStyle = '#9aa3ad';
  ctx.beginPath(); r.hole.pts.forEach(([px, py], i) => i ? ctx.lineTo(px * 1.3, py * 1.3) : ctx.moveTo(px * 1.3, py * 1.3)); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#01030a';
  ctx.beginPath(); r.hole.pts.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff';
  for (const [sx, sy] of r.hole.stars) ctx.fillRect(sx, sy, 1, 1);
  ctx.restore();
  if (Math.random() < frameDt * 16) {
    const px = x + rand(4, w - 4), py = y + rand(4, h - 4);
    const d = Math.hypot(hx - px, hy - py) || 1;
    addP({ k: 'vapor', x: px, y: py, vx: (hx - px) / d * 55, vy: (hy - py) / d * 55, life: Math.min(0.8, d / 55), max: 0.8, size: rand(1.2, 2.4) });
  }
}

function drawHiddenRooms(ship) {
  const T = TILE;
  ctx.save();
  for (const r of ship.rooms) {
    const x = ship.ox + r.x * T, y = ship.oy + r.y * T, w = r.w * T, h = r.h * T;
    ctx.fillStyle = 'rgba(12,16,24,0.88)';
    ctx.fillRect(x, y, w, h);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.strokeStyle = 'rgba(120,160,200,0.09)'; ctx.lineWidth = 1;
    for (let k = -h; k < w; k += 6) { ctx.beginPath(); ctx.moveTo(x + k, y + h); ctx.lineTo(x + k + h, y); ctx.stroke(); }
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(200,220,255,0.7)';
  ctx.font = '600 13px Rajdhani, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SENSOREN OFFLINE', ship.ox + ship.W * T / 2, ship.oy + ship.H * T + 30);
  ctx.restore();
}

const DOOR_COL = [['#8a8f96', '#4a4f56'], ['#f0c25a', '#9a7426'], ['#f0a040', '#9a5a1a'], ['#e07a50', '#8a3a20'], ['#c9d4e0', '#6a7888']];
function drawDoors(ship) {
  const T = TILE;
  const lvl = Math.min(4, ship.doorLevel ? ship.doorLevel() : 1);
  const hover = game.hoverDoor;
  for (const d of ship.doors) {
    const open = ship.doorOpen ? ship.doorOpen(d) : false;
    d.o = d.o == null ? 0 : d.o + clamp((open ? 1 : 0) - d.o, -frameDt * 6, frameDt * 6);
    const x = ship.ox + d.x * T, y = ship.oy + d.y * T;
    const len = T * (d.ext ? 0.84 : 0.78), th = d.ext ? 7 : 4 + lvl * 0.8;
    ctx.save();
    ctx.translate(x, y);
    if (!d.v) ctx.rotate(Math.PI / 2);
    // Rahmen
    ctx.fillStyle = '#0a0d12';
    ctx.fillRect(-th / 2 - 1.5, -len / 2 - 2, th + 3, len + 4);
    if (d.ext) {
      ctx.fillStyle = '#1a1d22';
      ctx.fillRect(-th / 2 - 1.5, -len / 2 - 2, th + 3, len + 4);
      for (let k = -len / 2; k < len / 2; k += 5) { ctx.fillStyle = '#e8c040'; ctx.fillRect(-th / 2 - 1.5, k, 1.5, 2.5); ctx.fillRect(th / 2, k + 2.5, 1.5, 2.5); }
    }
    const pl = len / 2 * (1 - d.o);
    if (d.broken > 0) {
      ctx.fillStyle = '#5a3020';
      ctx.fillRect(-th / 2, -len / 2, th, 3); ctx.fillRect(-th / 2, len / 2 - 3, th, 3);
      if (Math.random() < frameDt * 6) spawnBurst(x, y, '#ffb050', 2, 50);
    } else if (pl > 0.3) {
      const c = d.ext ? ['#d8dee6', '#7a8492'] : DOOR_COL[lvl];
      const dg = ctx.createLinearGradient(-th / 2, 0, th / 2, 0);
      dg.addColorStop(0, c[0]); dg.addColorStop(1, c[1]);
      ctx.fillStyle = dg;
      ctx.fillRect(-th / 2, -len / 2, th, pl);
      ctx.fillRect(-th / 2, len / 2 - pl, th, pl);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-th / 2, -len / 2 + pl - 1, th, 1);
      ctx.fillRect(-th / 2, len / 2 - pl, th, 1);
      if (!d.ext && lvl >= 2) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; for (let k = 1; k < lvl; k++) ctx.fillRect(-th / 2 + k * th / lvl - 0.4, -len / 2, 0.8, len); }
    }
    // Manuell geöffnet / Hover
    if (d.open && !d.broken && ship.side === 'player') {
      ctx.fillStyle = d.ext ? '#5fd0ff' : '#7dff9a';
      ctx.fillRect(-th / 2 - 1.5, -len / 2 - 3.5, th + 3, 2);
      ctx.fillRect(-th / 2 - 1.5, len / 2 + 1.5, th + 3, 2);
    }
    if (hover === d) {
      ctx.strokeStyle = '#6fe3ff'; ctx.lineWidth = 1.5;
      ctx.shadowColor = '#6fe3ff'; ctx.shadowBlur = 8;
      ctx.strokeRect(-th / 2 - 3.5, -len / 2 - 4, th + 7, len + 8);
    }
    ctx.restore();
    // Lebensbalken bei Angriff
    if (d.hp != null && ship.doorMaxHp && d.hp < ship.doorMaxHp() - 0.5 && !d.broken) bar(x - 10, y - 13, 20, 3, d.hp / ship.doorMaxHp(), '#f0c25a');
    // Ausströmende Luft
    if (d.ext && open && ship.rooms[d.a].o2 > 1 && Math.random() < frameDt * 25) {
      const r = ship.rooms[d.a];
      const sx = ship.ox + (r.x + Math.random() * r.w) * T, sy = ship.oy + (r.y + Math.random() * r.h) * T;
      const dx = x - sx, dy = y - sy, dd = Math.hypot(dx, dy) || 1;
      addP({ k: 'vapor', x: sx, y: sy, vx: dx / dd * 70, vy: dy / dd * 70, life: dd / 70 + 0.6, max: 1.2, size: rand(1.4, 2.6) });
    }
    if (d.ext && open && Math.random() < frameDt * 20) addP({ k: 'vapor', x: x + rand(-8, 8), y, vx: rand(-15, 15), vy: d.out * rand(40, 90), life: rand(0.5, 1), max: 1, size: rand(1.5, 3) });
  }
}

const BADGE_COL = { ok: '#2a8a44', dmg: '#d0802a', dead: '#c02c2c', ion: '#2a78cc', off: '#3e4654' };
function drawRoomBadges(ship) {
  const T = TILE;
  for (const r of ship.rooms) {
    if (!r.sys) continue;
    const s = ship.systems[r.sys];
    const x = ship.ox + r.x * T, y = ship.oy + r.y * T, w = r.w * T, h = r.h * T;
    let st = 'ok';
    if (s.damage >= s.level) st = 'dead';
    else if (s.damage > 0) st = 'dmg';
    else if (s.ion > 0) st = 'ion';
    else if (!sysPowered(ship, r.sys)) st = 'off';
    const bx = x + 3, by = y + 3, bs = 15;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(bx - 1, by - 1, bs + 2, bs + 2);
    ctx.fillStyle = BADGE_COL[st];
    ctx.fillRect(bx, by, bs, bs);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(bx, by, bs, 1.5);
    drawIcon(ctx, r.sys, bx + bs / 2, by + bs / 2, 11, '#fff');
    if (s.repair > 0 && s.damage > 0) bar(x + 3, y + h - 7, w - 6, 4, s.repair / 100, '#ffd84a');
    if (s.sabotage > 0 && s.damage < s.level && ship.crewIn(r.id).some(o => o.side !== ship.side)) bar(x + 3, y + h - 7, w - 6, 4, s.sabotage / 100, '#ff5050');
    ctx.restore();
  }
}

function bar(x, y, w, h, f, col) {
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w * clamp(f, 0, 1), h);
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(x, y, w * clamp(f, 0, 1), 1);
}

function drawHover(ship) {
  const hv = game.hover;
  if (!hv || hv.ship !== ship) return;
  if (!(game.targeting != null || game.selected.length || game.teleMode)) return;
  const r = ship.rooms[hv.room];
  const x = ship.ox + r.x * TILE, y = ship.oy + r.y * TILE, w = r.w * TILE, h = r.h * TILE;
  const col = game.targeting != null ? '#ff4a4a' : game.teleMode ? '#5fffb0' : '#6fe3ff';
  ctx.save();
  ctx.strokeStyle = col; ctx.lineWidth = 2;
  ctx.shadowColor = col; ctx.shadowBlur = 10;
  const c = 7;
  ctx.beginPath();
  for (const [px, py, dx, dy] of [[x + 2, y + 2, 1, 1], [x + w - 2, y + 2, -1, 1], [x + 2, y + h - 2, 1, -1], [x + w - 2, y + h - 2, -1, -1]]) {
    ctx.moveTo(px + dx * c, py); ctx.lineTo(px, py); ctx.lineTo(px, py + dy * c);
  }
  ctx.stroke();
  ctx.globalAlpha = 0.12; ctx.fillStyle = col; ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// ---------- Geschütztürme ----------
const TIP = { laser: 16, missile: 9, ion: 15, beam: 21, flak: 12 };
function weaponMuzzle(ship, w) {
  const gfx = getShipGfx(ship);
  const i = ship.weapons.indexOf(w);
  const m = gfx.mounts[i] || gfx.mounts[0];
  const x = ship.ox - gfx.P + m.x, y = ship.oy - gfx.P + m.y;
  const a = w.aim != null ? w.aim : (ship.facing > 0 ? 0 : Math.PI);
  const def = WEAPONS[w.key];
  const tip = def.type === 'laser' && def.dmg >= 2 ? 18 : TIP[def.type];
  return { x: x + Math.cos(a) * tip, y: y + Math.sin(a) * tip, a };
}

function drawTurrets(ship, gfx) {
  const other = ship === game.player ? game.enemy : game.player;
  ship.weapons.forEach((w, i) => {
    const m = gfx.mounts[i];
    if (!m) return;
    const x = ship.ox - gfx.P + m.x, y = ship.oy - gfx.P + m.y;
    let target = ship.facing > 0 ? 0 : Math.PI;
    if (game.inCombat && other && !other.dead && other !== ship) {
      const tp = w.target != null && other.rooms[w.target] ? roomCenter(other, w.target) : shipCenter(other);
      target = Math.atan2(tp.y - y, tp.x - x);
    }
    w.aim = w.aim == null ? target : approachAngle(w.aim, target, frameDt * 4);
    w.recoil = Math.max(0, (w.recoil || 0) - frameDt * 4);
    drawTurret(x, y, w.aim, WEAPONS[w.key], w);
  });
}

function drawTurret(x, y, a, def, w) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#0a0d12';
  ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, TAU); ctx.fill();
  const bg = ctx.createRadialGradient(-2, -2, 1, 0, 0, 8);
  bg.addColorStop(0, '#a7b0ba'); bg.addColorStop(1, '#3a414b');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(0, 0, 7.4, 0, TAU); ctx.fill();
  ctx.rotate(a);
  const rc = -(w.recoil || 0) * 4;
  const metal = w.powered ? '#2b3139' : '#1c2026';
  const hi = w.powered ? '#7d8691' : '#4a5058';
  ctx.fillStyle = metal;
  let tip = TIP[def.type];
  let glowCol = '#ff5040';
  switch (def.type) {
    case 'laser':
      if (w.key === 'plasma') { ctx.fillRect(rc + 3, -2.6, 14, 5.2); tip = 16; glowCol = '#d060ff'; ctx.fillStyle = '#a050d0'; for (const k of [7, 11]) ctx.fillRect(rc + k, -3, 1.5, 6); }
      else if (def.dmg >= 2) { ctx.fillRect(rc + 3, -2.3, 15, 4.6); tip = 18; ctx.fillStyle = hi; ctx.fillRect(rc + 3, -2.3, 15, 1); }
      else { ctx.fillRect(rc + 3, -3.3, 13, 2.2); ctx.fillRect(rc + 3, 1.1, 13, 2.2); ctx.fillStyle = hi; ctx.fillRect(rc + 3, -3.3, 13, 0.8); ctx.fillRect(rc + 3, 1.1, 13, 0.8); }
      break;
    case 'missile':
      ctx.fillRect(-5, -6, 14, 12);
      ctx.fillStyle = hi; ctx.fillRect(-5, -6, 14, 1.2);
      ctx.fillStyle = '#090b0e';
      for (const yy of [-2.8, 2.8]) { ctx.beginPath(); ctx.arc(7.5, yy, 2, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#c03030';
      for (const yy of [-2.8, 2.8]) { ctx.beginPath(); ctx.arc(7.5, yy, 1, 0, TAU); ctx.fill(); }
      glowCol = '#ffb050';
      break;
    case 'ion':
      ctx.fillRect(rc + 3, -2.2, 12, 4.4);
      ctx.fillStyle = w.powered ? '#5cc8ff' : '#2a4a5a';
      for (const k of [6, 9, 12]) ctx.fillRect(rc + k, -3.2, 1.4, 6.4);
      glowCol = '#5cc8ff';
      break;
    case 'beam':
      ctx.fillRect(rc + 3, -1.9, 17, 3.8);
      ctx.fillStyle = hi; ctx.fillRect(rc + 3, -1.9, 17, 0.8);
      ctx.fillStyle = w.powered ? '#ff6050' : '#552';
      ctx.beginPath(); ctx.arc(rc + 20, 0, 2.3, 0, TAU); ctx.fill();
      break;
    case 'flak':
      ctx.fillRect(rc + 3, -3.8, 9, 7.6);
      ctx.fillStyle = '#090b0e';
      for (const yy of [-2, 0, 2]) ctx.fillRect(rc + 10.5, yy - 0.6, 1.5, 1.2);
      glowCol = '#ffd27a';
      break;
  }
  // Gehäuse
  const hg = ctx.createLinearGradient(0, -5, 0, 5);
  hg.addColorStop(0, w.powered ? '#8d96a1' : '#565c64'); hg.addColorStop(1, w.powered ? '#3a414b' : '#25292f');
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.moveTo(-5, -4.6); ctx.lineTo(3, -4.6); ctx.lineTo(5.5, -2); ctx.lineTo(5.5, 2); ctx.lineTo(3, 4.6); ctx.lineTo(-5, 4.6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#0a0d12'; ctx.lineWidth = 1; ctx.stroke();
  // Ladeleuchten
  const frac = w.charge / def.charge;
  if (w.powered && frac > 0.02) {
    ctx.globalCompositeOperation = 'lighter';
    const full = frac >= 1;
    const rr = 2 + frac * 5 + (full ? Math.sin(time * 10) * 1.5 : 0);
    const tx = (def.type === 'missile' ? 9 : tip + rc);
    const rg = ctx.createRadialGradient(tx, 0, 0, tx, 0, rr);
    rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.3, glowCol); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = full ? 0.9 : frac * 0.8;
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(tx, 0, rr, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

// ---------- Schilde ----------
function drawShield(ship) {
  const L = ship.shieldLayers, maxL = ship.maxShieldLayers();
  const hits = game.shieldHits.filter(h => h.ship === ship);
  if (maxL <= 0 && !hits.length && L <= 0) return;
  const e = shieldEllipse(ship);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (L > 0) {
    ctx.save();
    ctx.translate(e.cx, e.cy);
    ctx.scale(1, e.ry / e.rx);
    const rg = ctx.createRadialGradient(0, 0, e.rx * 0.5, 0, 0, e.rx);
    rg.addColorStop(0, 'rgba(80,180,255,0)');
    rg.addColorStop(0.82, `rgba(80,180,255,${0.03 + 0.015 * L})`);
    rg.addColorStop(1, `rgba(130,220,255,${0.16 + 0.05 * L})`);
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(0, 0, e.rx, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(e.cx, e.cy, e.rx, e.ry, 0, 0, TAU); ctx.clip();
    const hp = getHexPattern();
    ctx.globalAlpha = 0.05 + 0.025 * L + 0.02 * Math.sin(time * 2);
    const off = (time * 8) % 36;
    ctx.drawImage(hp, e.cx - e.rx - off, e.cy - e.ry - 10, e.rx * 2 + 40, e.ry * 2 + 20);
    ctx.restore();
    for (let i = 0; i < L; i++) {
      ctx.strokeStyle = `rgba(140,225,255,${0.45 - i * 0.07 + 0.08 * Math.sin(time * 3 + i)})`;
      ctx.lineWidth = 2;
      if (!LOWFX) { ctx.shadowColor = '#5fd0ff'; ctx.shadowBlur = 12; }
      ctx.beginPath(); ctx.ellipse(e.cx, e.cy, e.rx - i * 6, e.ry - i * 5, 0, 0, TAU); ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }
  if (L < maxL && ship.shieldT > 0 && !ship.dead) {
    ctx.strokeStyle = 'rgba(140,225,255,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(e.cx, e.cy, e.rx - L * 6, e.ry - L * 5, 0, -Math.PI / 2, -Math.PI / 2 + TAU * ship.shieldT); ctx.stroke();
  }
  for (const h of hits) {
    h.t += frameDt;
    const k = h.t / 0.6;
    const th = Math.atan2(Math.sin(h.a) / e.ry, Math.cos(h.a) / e.rx);
    const px = e.cx + Math.cos(th) * e.rx, py = e.cy + Math.sin(th) * e.ry;
    ctx.strokeStyle = `rgba(200,245,255,${1 - k})`;
    ctx.lineWidth = 6 * (1 - k) + 1;
    ctx.beginPath(); ctx.ellipse(e.cx, e.cy, e.rx, e.ry, 0, th - 0.25 - k * 0.3, th + 0.25 + k * 0.3); ctx.stroke();
    const rr = 26 + k * 20;
    const rg = ctx.createRadialGradient(px, py, 0, px, py, rr);
    rg.addColorStop(0, `rgba(180,240,255,${0.7 * (1 - k)})`); rg.addColorStop(1, 'rgba(100,200,255,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(px, py, rr, 0, TAU); ctx.fill();
  }
  game.shieldHits = game.shieldHits.filter(h => h.t < 0.6);
  ctx.restore();
}

// ---------- Wrack ----------
function drawWreck(ship, gfx) {
  if (!ship.wreck) {
    const n = 4, pieces = [];
    const bounds = [0];
    for (let k = 1; k < n; k++) bounds.push(gfx.P + ship.W * TILE * k / n + rand(-14, 14));
    bounds.push(gfx.cw);
    const edge = bx => { const pts = []; for (let y = 0; y <= gfx.ch; y += 16) pts.push([bx + (bx === 0 || bx === gfx.cw ? 0 : rand(-12, 12)), y]); return pts; };
    const edges = bounds.map(edge);
    for (let k = 0; k < n; k++) {
      const poly = edges[k].concat(edges[k + 1].slice().reverse());
      const cx = (bounds[k] + bounds[k + 1]) / 2, cy = gfx.ch / 2;
      pieces.push({ poly, cx, cy, vx: (k - (n - 1) / 2) * 16 + rand(-6, 6), vy: rand(-12, 12), va: rand(-0.3, 0.3) });
    }
    ship.wreck = pieces;
    const dk = mkCanvas(gfx.canvas.width, gfx.canvas.height), dg = dk.getContext('2d');
    dg.drawImage(gfx.canvas, 0, 0);
    dg.globalCompositeOperation = 'source-atop';
    dg.fillStyle = 'rgba(25,12,6,0.55)';
    dg.fillRect(0, 0, dk.width, dk.height);
    ship.wreckImg = dk;
  }
  const t = ship.deadT;
  const alpha = clamp(1 - (t - 2.5) / 2, 0, 1);
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  for (const p of ship.wreck) {
    const px = ship.ox - gfx.P + p.cx + p.vx * t, py = ship.oy - gfx.P + p.cy + p.vy * t;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(p.va * t);
    ctx.translate(-p.cx, -p.cy);
    ctx.beginPath();
    p.poly.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(t < 0.4 ? gfx.canvas : ship.wreckImg, 0, 0, gfx.cw, gfx.ch);
    ctx.restore();
    if (t < 3 && Math.random() < frameDt * 5) {
      const ex = px + rand(-30, 30), ey = py + rand(-30, 30);
      if (Math.random() < 0.3) spawnExplosion(ex, ey, false); else spawnSmoke(ex, ey, 1, 6);
    }
  }
  ctx.restore();
}

// ---------- Crew ----------
function drawCrew(c) {
  const p = crewScreenPos(c);
  let target = c.ship.facing > 0 ? 0 : Math.PI;
  if (c.path.length) {
    const q = c.path[0];
    if (Math.hypot(q.x - c.x, q.y - c.y) > 0.01) target = Math.atan2(q.y - c.y, q.x - c.x);
  } else if (c.action === 'fight' && c.target && !c.target.dead) {
    target = Math.atan2(c.target.y - c.y, c.target.x - c.x);
  } else if (['repair', 'fire', 'breach', 'sabotage'].includes(c.action)) {
    const r = c.ship.rooms[c.room];
    const dx = r.x + r.w / 2 - c.x, dy = r.y + r.h / 2 - c.y;
    if (Math.hypot(dx, dy) > 0.1) target = Math.atan2(dy, dx);
  }
  c.ang = c.ang == null ? target : approachAngle(c.ang, target, frameDt * 9);
  const sel = game.selected.includes(c);
  ctx.save();
  if (sel) {
    ctx.strokeStyle = '#7dff9a'; ctx.lineWidth = 2;
    ctx.shadowColor = '#7dff9a'; ctx.shadowBlur = 8;
    ctx.setLineDash([5, 3]); ctx.lineDashOffset = -time * 12;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, 13.5, 12.5, 0, 0, TAU); ctx.stroke();
  } else if (c.side === 'enemy') {
    ctx.strokeStyle = 'rgba(255,70,60,0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, 12.5, 11.5, 0, 0, TAU); ctx.stroke();
  }
  ctx.restore();
  drawCrewSprite(ctx, c, p.x, p.y, c.ang, { walk: c.moving, walkPhase: c.walk, act: c.action, t: time + c.id * 0.37 });
  if (c.hitFlash > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,120,100,${c.hitFlash * 4})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, TAU); ctx.fill();
    ctx.restore();
  }
  if (c.hp < c.maxHp) {
    const f = c.hp / c.maxHp;
    bar(p.x - 11, p.y - 19, 22, 3, f, f > 0.6 ? '#5fe06a' : f > 0.3 ? '#f0c040' : '#ff4a3a');
  }
  const ic = { repair: 'repair', fire: 'engines', breach: 'hull', fight: 'combat', sabotage: 'bomb' }[c.action];
  if (ic) {
    const bx = p.x + 11, by = p.y - 12;
    ctx.fillStyle = 'rgba(8,12,18,0.85)';
    ctx.beginPath(); ctx.arc(bx, by, 6.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = c.action === 'fight' || c.action === 'sabotage' ? '#ff6a5a' : '#ffd86a';
    ctx.lineWidth = 1; ctx.stroke();
    drawIcon(ctx, ic, bx, by, 8.5, c.action === 'fire' ? '#7fd8ff' : '#fff');
  }
}

// ---------- Projektile & Strahlen ----------
function drawProjectiles(dt) {
  for (const p of game.projectiles) {
    if (p.t < 0) continue;
    const k = p.t / p.dur;
    const x = lerp(p.sx, p.tx, k), y = lerp(p.sy, p.ty, k);
    const ang = Math.atan2(p.ty - p.sy, p.tx - p.sx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    switch (p.type) {
      case 'laser': {
        const plasma = p.def === WEAPONS.plasma;
        const col = plasma ? '220,90,255' : p.from.side === 'player' ? '255,70,50' : '255,150,40';
        const len = plasma ? 20 : p.def.dmg >= 2 ? 32 : 24, wd = plasma ? 9 : p.def.dmg >= 2 ? 6 : 4.5;
        ctx.globalCompositeOperation = 'lighter';
        const lg = ctx.createLinearGradient(-len, 0, 4, 0);
        lg.addColorStop(0, `rgba(${col},0)`); lg.addColorStop(1, `rgba(${col},0.75)`);
        ctx.strokeStyle = lg; ctx.lineCap = 'round';
        ctx.lineWidth = wd * 2; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(2, 0); ctx.stroke();
        ctx.lineWidth = wd * 0.8; ctx.strokeStyle = `rgba(${col},1)`; ctx.beginPath(); ctx.moveTo(-len * 0.6, 0); ctx.lineTo(2, 0); ctx.stroke();
        ctx.lineWidth = wd * 0.35; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-len * 0.4, 0); ctx.lineTo(2, 0); ctx.stroke();
        break;
      }
      case 'flak': {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255,200,120,0.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(0, 0); ctx.stroke();
        ctx.fillStyle = '#fff1c8';
        ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, TAU); ctx.fill();
        break;
      }
      case 'ion': {
        ctx.globalCompositeOperation = 'lighter';
        const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 13);
        rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.25, 'rgba(120,220,255,0.9)'); rg.addColorStop(1, 'rgba(60,150,255,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(180,240,255,0.9)'; ctx.lineWidth = 1;
        for (let j = 0; j < 3; j++) {
          ctx.beginPath();
          let a = Math.random() * TAU; ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
          for (let s = 1; s < 4; s++) { a += rand(-0.7, 0.7); ctx.lineTo(Math.cos(a) * (4 + s * 3.5), Math.sin(a) * (4 + s * 3.5)); }
          ctx.stroke();
        }
        break;
      }
      case 'missile': {
        if (Math.random() < dt * 50) {
          const sx = x - Math.cos(ang) * 10, sy = y - Math.sin(ang) * 10;
          addP({ k: 'smoke', x: sx, y: sy, vx: rand(-8, 8), vy: rand(-8, 8), life: rand(0.5, 1), max: 1, size: 2.5, grow: 9 });
        }
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const fl = 14 + Math.random() * 8;
        const fg = ctx.createLinearGradient(-8, 0, -8 - fl, 0);
        fg.addColorStop(0, 'rgba(255,240,200,1)'); fg.addColorStop(0.4, 'rgba(255,150,40,0.8)'); fg.addColorStop(1, 'rgba(255,60,20,0)');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.moveTo(-8, -3); ctx.lineTo(-8 - fl, 0); ctx.lineTo(-8, 3); ctx.fill();
        ctx.restore();
        const big = p.def.dmg >= 3;
        const bl = big ? 18 : 14;
        const bg = ctx.createLinearGradient(0, -3, 0, 3);
        bg.addColorStop(0, '#e6ebf0'); bg.addColorStop(1, '#6a727c');
        ctx.fillStyle = '#2a2f36';
        ctx.beginPath(); ctx.moveTo(-8, -3); ctx.lineTo(-11, -6); ctx.lineTo(-6, -3); ctx.moveTo(-8, 3); ctx.lineTo(-11, 6); ctx.lineTo(-6, 3); ctx.fill();
        ctx.fillStyle = bg;
        ctx.fillRect(-8, -3, bl, 6);
        ctx.fillStyle = p.def.fire ? '#ff7a20' : '#d03030';
        ctx.beginPath(); ctx.moveTo(bl - 8, -3); ctx.quadraticCurveTo(bl - 2, -2, bl - 1, 0); ctx.quadraticCurveTo(bl - 2, 2, bl - 8, 3); ctx.fill();
        break;
      }
    }
    ctx.restore();
  }
}

function drawBeams() {
  for (const b of game.beams) {
    const r = b.to.rooms[b.room];
    const k = clamp(b.t / b.dur, 0, 1);
    const sx = b.to.ox + (r.x + r.w * 0.2) * TILE, sy = b.to.oy + (r.y + r.h * 0.25) * TILE;
    const ex = b.to.ox + (r.x + r.w * 0.8) * TILE, ey = b.to.oy + (r.y + r.h * 0.75) * TILE;
    const tx = lerp(sx, ex, k), ty = lerp(sy, ey, k);
    const f = Math.sin(k * Math.PI);
    const col = b.from.side === 'player' ? '255,80,60' : '255,160,50';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const [wd, al] of [[18, 0.12], [9, 0.35], [4, 0.8]]) {
      ctx.strokeStyle = `rgba(${col},${al * f})`;
      ctx.lineWidth = wd * (0.6 + 0.4 * b.def.dmg / 3) + Math.sin(time * 60) * 1.2;
      ctx.beginPath(); ctx.moveTo(b.src.x, b.src.y); ctx.lineTo(tx, ty); ctx.stroke();
    }
    ctx.strokeStyle = `rgba(255,255,255,${0.9 * f})`; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(b.src.x, b.src.y); ctx.lineTo(tx, ty); ctx.stroke();
    const rg = ctx.createRadialGradient(tx, ty, 0, tx, ty, 18);
    rg.addColorStop(0, `rgba(255,240,200,${f})`); rg.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(tx, ty, 18, 0, TAU); ctx.fill();
    ctx.restore();
    if (b.applied && Math.random() < frameDt * 30) spawnBurst(tx, ty, '#ffd27a', 2, 110);
  }
}

// ---------- Partikel ----------
const ADDITIVE = { spark: 1, flame: 1, glow: 1 };
function drawParticles(dt) {
  const ps = game.particles;
  for (const p of ps) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const drag = p.k === 'smoke' ? 0.6 : p.k === 'spark' ? 1.5 : 1.2;
    p.vx *= Math.max(0, 1 - drag * dt); p.vy *= Math.max(0, 1 - drag * dt);
    if (p.rot != null) p.rot += p.vr * dt;
  }
  for (const p of ps) {
    if (ADDITIVE[p.k] || p.life <= 0) continue;
    const f = clamp(p.life / p.max, 0, 1);
    if (p.k === 'smoke') {
      ctx.fillStyle = `rgba(42,42,48,${f * 0.38})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size + (1 - f) * p.grow, 0, TAU); ctx.fill();
    } else if (p.k === 'debris') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = Math.min(1, f * 2);
      ctx.fillStyle = p.color; ctx.fillRect(-p.size, -p.size * 0.6, p.size * 2, p.size * 1.2);
      ctx.restore();
    } else if (p.k === 'vapor') {
      ctx.fillStyle = `rgba(220,235,255,${f * 0.35})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
    }
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of ps) {
    if (!ADDITIVE[p.k] || p.life <= 0) continue;
    const f = clamp(p.life / p.max, 0, 1);
    if (p.k === 'spark') {
      ctx.strokeStyle = p.color; ctx.globalAlpha = f;
      ctx.lineWidth = p.size;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); ctx.stroke();
    } else if (p.k === 'flame') {
      const col = f > 0.7 ? '255,215,130' : f > 0.4 ? '255,140,40' : '200,60,15';
      const rr = Math.max(0.5, p.size + (1 - f) * (p.grow || 0));
      ctx.globalAlpha = Math.min(1, f * 1.3) * 0.6;
      ctx.fillStyle = `rgb(${col})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, TAU); ctx.fill();
      ctx.globalAlpha *= 0.35;
      ctx.beginPath(); ctx.arc(p.x, p.y, rr * 1.8, 0, TAU); ctx.fill();
    } else if (p.k === 'glow') {
      ctx.globalAlpha = f;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
      ctx.globalAlpha = f * 0.3;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 3, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
  game.particles = ps.filter(p => p.life > 0);
}

function drawRings(dt) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const f of game.flashes) {
    f.life -= dt;
    const k = clamp(f.life / f.max, 0, 1);
    const rr = f.r * (1.4 - k * 0.4);
    const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rr);
    g.addColorStop(0, f.col ? f.col : `rgba(255,240,200,${k})`);
    g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.globalAlpha = f.col ? k : 1;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(f.x, f.y, rr, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const r of game.rings) {
    r.t += dt;
    const k = clamp(r.t / r.dur, 0, 1);
    ctx.strokeStyle = `rgba(255,220,170,${(1 - k) * 0.7})`;
    ctx.lineWidth = 4 * (1 - k) + 0.5;
    ctx.beginPath(); ctx.arc(r.x, r.y, lerp(r.r0, r.r1, 1 - Math.pow(1 - k, 2)), 0, TAU); ctx.stroke();
  }
  ctx.restore();
  game.flashes = game.flashes.filter(f => f.life > 0);
  game.rings = game.rings.filter(r => r.t < r.dur);
}

function drawTexts(dt) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  for (const t of game.texts) {
    const age = 1.3 - t.life;
    t.life -= dt;
    t.y -= 20 * dt;
    const sc = age < 0.12 ? 1 + (0.12 - age) * 4 : 1;
    ctx.globalAlpha = clamp(t.life * 1.5, 0, 1);
    ctx.font = `700 ${Math.round(16 * sc)}px Rajdhani, sans-serif`;
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.restore();
  game.texts = game.texts.filter(t => t.life > 0);
}

function drawTargeting() {
  const e = game.enemy;
  if (!e || e.dead) return;
  game.player.weapons.forEach((w, i) => {
    if (w.target == null || !w.powered) return;
    const c = roomCenter(e, w.target);
    const off = (i - 1.5) * 5;
    const x = c.x + off, y = c.y + off;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#ff3a3a'; ctx.lineWidth = 2;
    ctx.shadowColor = '#ff2020'; ctx.shadowBlur = 8;
    const s = 11 + Math.sin(time * 4 + i) * 1.5;
    ctx.rotate(time * 0.8);
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(s, -4); ctx.lineTo(s, -s); ctx.lineTo(4, -s); ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#ff3a3a';
    ctx.beginPath(); ctx.arc(x + 15, y - 15, 6.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '700 10px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), x + 15, y - 14.5);
    ctx.restore();
  });
}

function drawSelectionBox() {
  const d = game.drag;
  if (!d || !d.active) return;
  ctx.save();
  ctx.strokeStyle = '#7dff9a';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  ctx.fillStyle = 'rgba(120,255,140,0.07)';
  const x = Math.min(d.x0, d.x1), y = Math.min(d.y0, d.y1), w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

// ---------- Schiffs-Vorschaubilder ----------
const _thumbCache = {};
function shipThumb(key) {
  if (_thumbCache[key]) return _thumbCache[key];
  const def = PLAYER_SHIPS[key];
  const s = new Ship({ side: 'player', name: def.name, layout: def.layout, mirror: !!def.mirror, color: def.color, systems: def.systems, reactor: 30, hull: def.hull, weapons: def.weapons });
  const gfx = getShipGfx(s);
  s.ox = gfx.P; s.oy = gfx.P;
  s.autoPower();
  const sc = 1.2;
  const cv = mkCanvas(gfx.cw * sc, gfx.ch * sc), g = cv.getContext('2d');
  g.scale(sc, sc);
  const oldCtx = ctx, oldDt = frameDt;
  ctx = g; frameDt = 0;
  try {
    drawPlumes(s, gfx);
    g.drawImage(gfx.canvas, 0, 0, gfx.cw, gfx.ch);
    drawDoors(s);
    drawRoomBadges(s);
    drawTurrets(s, gfx);
  } finally { ctx = oldCtx; frameDt = oldDt; }
  _thumbCache[key] = cv.toDataURL();
  return _thumbCache[key];
}
