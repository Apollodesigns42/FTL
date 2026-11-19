'use strict';
// ======================================================================
//  Canvas-Darstellung
// ======================================================================

const VIEW_W = 1280, VIEW_H = 720;
let ctx, stars = [], nebulae = [], time = 0;

function initRender(canvas) {
  ctx = canvas.getContext('2d');
  stars = [];
  for (let i = 0; i < 260; i++) {
    stars.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, z: Math.random() * 0.9 + 0.1, tw: Math.random() * 6 });
  }
  nebulae = [];
  for (let i = 0; i < 5; i++) nebulae.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, r: rand(180, 380), a: rand(0.08, 0.18) });
}

function render(dt) {
  time += dt;
  ctx.save();
  if (game.shake > 0) {
    ctx.translate(rand(-game.shake, game.shake), rand(-game.shake, game.shake));
    game.shake = Math.max(0, game.shake - dt * 30);
  }
  drawBackground(dt);
  if (game.player) {
    drawShip(game.player);
    if (game.enemy) drawShip(game.enemy);
    drawBeams();
    drawProjectiles();
    drawParticles(dt);
    drawTexts(dt);
    drawTargeting();
    drawSelectionBox();
  }
  ctx.restore();
  if (game.paused && game.mode === 'play') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px Orbitron, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSE', VIEW_W / 2, 120);
    ctx.font = '14px sans-serif';
    ctx.fillText('Leertaste zum Fortsetzen – Befehle können auch pausiert gegeben werden', VIEW_W / 2, 145);
  }
}

function drawBackground(dt) {
  const sec = SECTORS[(game.sector || 1) - 1];
  const g = ctx.createLinearGradient(0, 0, VIEW_W, VIEW_H);
  g.addColorStop(0, '#04060c');
  g.addColorStop(1, sec ? sec.bg[0] : '#04060c');
  ctx.fillStyle = g;
  ctx.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);
  for (const n of nebulae) {
    const rg = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    rg.addColorStop(0, hexA(sec ? sec.bg[1] : '#223', n.a * 2));
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
  }
  // Planet
  if (game.bgPlanet && !game.enemy) {
    const p = game.bgPlanet;
    const px = p.x * VIEW_W + 60, py = p.y * VIEW_H;
    const pg = ctx.createRadialGradient(px - p.r * 0.4, py - p.r * 0.4, p.r * 0.1, px, py, p.r);
    pg.addColorStop(0, `hsl(${p.hue},55%,60%)`);
    pg.addColorStop(1, `hsl(${p.hue},50%,12%)`);
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.arc(px, py, p.r, 0, Math.PI * 2); ctx.fill();
  }
  const warp = game.warpT > 0 ? game.warpT : 0;
  if (game.warpT > 0) game.warpT -= dt;
  for (const s of stars) {
    s.x -= (6 + warp * 1600) * s.z * dt;
    if (s.x < -60) { s.x = VIEW_W + Math.random() * 40; s.y = Math.random() * VIEW_H; }
    const b = 0.5 + 0.5 * Math.sin(time * 2 + s.tw);
    ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.6 * s.z * b})`;
    if (warp > 0) ctx.fillRect(s.x, s.y, 2 + warp * 90 * s.z, 1.2);
    else ctx.fillRect(s.x, s.y, s.z * 2, s.z * 2);
  }
}

function hexA(hex, a) {
  const h = hex.replace('#', '');
  const r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
  return `rgba(${r},${g},${b},${a})`;
}
function shade(hex, f) {
  const h = hex.replace('#', '');
  let r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
  r = clamp(Math.round(r * f), 0, 255); g = clamp(Math.round(g * f), 0, 255); b = clamp(Math.round(b * f), 0, 255);
  return `rgb(${r},${g},${b})`;
}
function rrect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function enemyVisible(ship) {
  if (ship.side === 'player') return true;
  if (game.player.eff('sensors') >= 1) return true;
  return game.crew.some(c => !c.dead && c.side === 'player' && c.ship === ship);
}

function drawShip(ship) {
  const T = TILE, ox = ship.ox, oy = ship.oy;
  ctx.save();
  let alpha = 1;
  if (ship.dead) {
    alpha = Math.max(0, 1 - ship.deadT / 1.6);
    if (alpha <= 0) { ctx.restore(); return; }
    ctx.translate(ship.deadT * 10 * ship.facing * -1, ship.deadT * 6);
  }
  if (ship.cloakT > 0) alpha *= 0.45;
  ctx.globalAlpha = alpha;
  const facing = ship.facing;
  const minX = Math.min(...ship.rooms.map(r => r.x)), maxX = Math.max(...ship.rooms.map(r => r.x + r.w));
  const minY = Math.min(...ship.rooms.map(r => r.y)), maxY = Math.max(...ship.rooms.map(r => r.y + r.h));
  const cy = oy + (minY + maxY) / 2 * T;

  // Triebwerke
  const rearX = facing > 0 ? ox + minX * T : ox + maxX * T;
  for (const dy of [-0.9, 0.9]) {
    const ey = cy + dy * T;
    ctx.fillStyle = shade(ship.color, 0.55);
    const ew = 30;
    rrect(facing > 0 ? rearX - ew - 6 : rearX + 6, ey - 12, ew, 24, 6);
    ctx.fill();
    if (!ship.dead) {
      const fl = 18 + Math.sin(time * 30 + dy) * 5 + ship.eff('engines') * 3;
      const gx = facing > 0 ? rearX - ew - 6 : rearX + ew + 6;
      const gg = ctx.createLinearGradient(gx, ey, gx - facing * fl, ey);
      gg.addColorStop(0, 'rgba(120,200,255,0.9)');
      gg.addColorStop(1, 'rgba(120,200,255,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.moveTo(gx, ey - 8); ctx.lineTo(gx - facing * fl, ey); ctx.lineTo(gx, ey + 8);
      ctx.fill();
    }
  }
  // Bug
  const noseX = facing > 0 ? ox + maxX * T : ox + minX * T;
  ctx.fillStyle = ship.color;
  ctx.beginPath();
  ctx.moveTo(noseX, cy - 1.6 * T);
  ctx.lineTo(noseX + facing * 44, cy);
  ctx.lineTo(noseX, cy + 1.6 * T);
  ctx.fill();

  // Rumpf-Silhouette
  ctx.fillStyle = ship.color;
  for (const r of ship.rooms) { rrect(ox + r.x * T - 14, oy + r.y * T - 14, r.w * T + 28, r.h * T + 28, 16); ctx.fill(); }
  ctx.fillStyle = shade(ship.color, 0.7);
  for (const r of ship.rooms) { rrect(ox + r.x * T - 6, oy + r.y * T - 6, r.w * T + 12, r.h * T + 12, 8); ctx.fill(); }
  if (ship.flash > 0) {
    ctx.fillStyle = `rgba(255,80,60,${ship.flash})`;
    for (const r of ship.rooms) { rrect(ox + r.x * T - 14, oy + r.y * T - 14, r.w * T + 28, r.h * T + 28, 16); ctx.fill(); }
  }

  const visible = enemyVisible(ship);
  // Räume
  for (const r of ship.rooms) {
    const x = ox + r.x * T, y = oy + r.y * T, w = r.w * T, h = r.h * T;
    const low = clamp(1 - ship.oxygen / 100, 0, 1);
    ctx.fillStyle = visible ? `rgb(${Math.round(lerp(196, 220, low))},${Math.round(lerp(200, 120, low))},${Math.round(lerp(206, 120, low))})` : '#6a6f78';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1;
    for (let i = 1; i < r.w; i++) { ctx.beginPath(); ctx.moveTo(x + i * T, y); ctx.lineTo(x + i * T, y + h); ctx.stroke(); }
    for (let i = 1; i < r.h; i++) { ctx.beginPath(); ctx.moveTo(x, y + i * T); ctx.lineTo(x + w, y + i * T); ctx.stroke(); }
    // Systemzustand
    if (r.sys) {
      const s = ship.systems[r.sys];
      if (s.damage >= s.level) { ctx.fillStyle = `rgba(220,40,40,${0.35 + 0.15 * Math.sin(time * 6)})`; ctx.fillRect(x, y, w, h); }
      else if (s.damage > 0) { ctx.fillStyle = 'rgba(240,140,40,0.3)'; ctx.fillRect(x, y, w, h); }
      if (s.ion > 0) { ctx.fillStyle = `rgba(80,170,255,${0.25 + 0.1 * Math.sin(time * 9)})`; ctx.fillRect(x, y, w, h); }
    }
    if (r.breach > 0) {
      ctx.strokeStyle = '#223';
      ctx.lineWidth = 2;
      const bx = x + w / 2, by = y + h / 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) { const a = i * 1.05; ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a) * 11, by + Math.sin(a) * 11); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(30,40,80,0.35)';
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeStyle = '#1a1e26';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
  }
  // Türen
  ctx.fillStyle = '#d0a63a';
  for (const d of ship.doors) {
    const x = ox + d.x * T, y = oy + d.y * T;
    if (d.v) ctx.fillRect(x - 3, y - 7, 6, 14); else ctx.fillRect(x - 7, y - 3, 14, 6);
  }
  // Systemsymbole
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const r of ship.rooms) {
    if (!r.sys) continue;
    const s = ship.systems[r.sys];
    const c = { x: ox + (r.x + r.w / 2) * T, y: oy + (r.y + r.h / 2) * T };
    let col = '#3c9a4a';
    if (s.damage >= s.level) col = '#c03030';
    else if (s.damage > 0) col = '#d08020';
    else if (s.ion > 0) col = '#3a8ad8';
    else if (SYSTEMS[r.sys].powered && ship.eff(r.sys) === 0) col = '#666';
    ctx.globalAlpha = alpha * 0.85;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(c.x, c.y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.font = '13px "Segoe UI Emoji","Noto Color Emoji",sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(SYSTEMS[r.sys].icon, c.x, c.y + 1);
    if (s.repair > 0 && s.damage > 0) bar(c.x - 14, c.y + 13, 28, 4, s.repair / 100, '#ffd84a');
    if (s.sabotage > 0 && s.damage < s.level && ship.crewIn(r.id).some(o => o.side !== ship.side)) bar(c.x - 14, c.y + 13, 28, 4, s.sabotage / 100, '#f55');
  }
  // Feuer
  for (const r of ship.rooms) {
    if (r.fire <= 0) continue;
    const n = r.w * r.h;
    for (let i = 0; i < n; i++) {
      const tx = i % r.w, ty = Math.floor(i / r.w);
      const fx = ox + (r.x + tx + 0.5) * T, fy = oy + (r.y + ty + 0.5) * T;
      const s = (0.4 + r.fire / 160) * (0.8 + 0.2 * Math.sin(time * 14 + i));
      ctx.fillStyle = 'rgba(255,120,20,0.75)';
      ctx.beginPath(); ctx.arc(fx, fy + 4, 11 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,80,0.85)';
      ctx.beginPath(); ctx.arc(fx + Math.sin(time * 20 + i) * 2, fy + 2, 6 * s, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Crew
  if (visible) {
    for (const c of game.crew) if (!c.dead && c.ship === ship) drawCrew(c);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '12px sans-serif';
    ctx.fillText('Sensoren offline', ox + ship.W * T / 2, oy + ship.H * T + 26);
  }
  // Hover-Raum
  if (game.hover && game.hover.ship === ship && (game.targeting != null || game.selected.length || game.teleMode)) {
    const r = ship.rooms[game.hover.room];
    ctx.strokeStyle = game.targeting != null || game.teleMode ? '#ff5050' : '#7fff7f';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + r.x * T + 2, oy + r.y * T + 2, r.w * T - 4, r.h * T - 4);
  }
  // Schilde
  if (ship.shieldLayers > 0 || (ship.has('shields') && ship.maxShieldLayers() > 0)) {
    const c = shipCenter(ship);
    const rx = ship.W * T / 2 + 62, ry = ship.H * T / 2 + 46;
    for (let i = 0; i < ship.shieldLayers; i++) {
      ctx.strokeStyle = `rgba(110,210,255,${0.35 + 0.1 * Math.sin(time * 3 + i)})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(c.x, c.y, rx + i * 7, ry + i * 6, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (ship.shieldLayers > 0) {
      ctx.fillStyle = 'rgba(110,200,255,0.05)';
      ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function bar(x, y, w, h, f, col) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w * clamp(f, 0, 1), h);
}

function drawCrew(c) {
  const p = crewScreenPos(c);
  const bob = c.moving ? Math.sin(c.walk) * 1.5 : 0;
  const x = p.x, y = p.y + bob;
  const col = c.hitFlash > 0 ? '#fff' : c.R.color;
  ctx.save();
  // Seitenring
  if (c.side === 'enemy') {
    ctx.strokeStyle = '#ff3b3b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.stroke();
  }
  if (game.selected.includes(c)) {
    ctx.strokeStyle = '#7fff7f'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = col;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.lineWidth = 1.5;
  switch (c.race) {
    case 'golemit':
      rrect(x - 9, y - 9, 18, 18, 4); ctx.fill(); ctx.stroke(); break;
    case 'mechanoid':
      rrect(x - 8, y - 8, 16, 16, 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x, y - 13); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y - 13, 1.8, 0, Math.PI * 2); ctx.fillStyle = '#f55'; ctx.fill(); break;
    case 'kryll':
      ctx.beginPath(); ctx.ellipse(x, y, 7, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 3, y - 9); ctx.lineTo(x - 7, y - 15); ctx.moveTo(x + 3, y - 9); ctx.lineTo(x + 7, y - 15); ctx.stroke(); break;
    case 'voltari':
      ctx.shadowColor = '#ffe066'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.stroke(); break;
    case 'sylphe':
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2f9a5a';
      ctx.beginPath(); ctx.ellipse(x + 4, y - 9, 3, 6, 0.7, 0, Math.PI * 2); ctx.fill(); break;
    default:
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // Augen
  ctx.fillStyle = '#111';
  const ex = c.ship.facing * 1.5;
  ctx.fillRect(x - 3.5 + ex, y - 2, 2, 2.5);
  ctx.fillRect(x + 1.5 + ex, y - 2, 2, 2.5);
  // HP
  if (c.hp < c.maxHp) bar(x - 10, y - 18, 20, 3, c.hp / c.maxHp, c.hp / c.maxHp > 0.4 ? '#5f5' : '#f44');
  // Aktion
  const icon = { repair: '🔧', fire: '🧯', breach: '🔩', fight: '⚔️', sabotage: '💣' }[c.action];
  if (icon) {
    ctx.font = '10px "Segoe UI Emoji","Noto Color Emoji",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(icon, x + 10, y - 10);
  }
  ctx.restore();
}

function drawProjectiles() {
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
        const big = p.def.dmg >= 2;
        ctx.fillStyle = p.from.side === 'player' ? '#ff4a4a' : '#ff9a2a';
        ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10;
        ctx.fillRect(-14, big ? -3 : -2, 28, big ? 6 : 4);
        break;
      }
      case 'flak':
        ctx.fillStyle = '#ddd';
        ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
        break;
      case 'ion':
        ctx.fillStyle = '#5cc8ff';
        ctx.shadowColor = '#5cc8ff'; ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
        break;
      case 'missile':
        ctx.fillStyle = 'rgba(255,170,60,0.6)';
        ctx.beginPath(); ctx.moveTo(-8, -3); ctx.lineTo(-24 - Math.random() * 6, 0); ctx.lineTo(-8, 3); ctx.fill();
        ctx.fillStyle = '#ccd';
        ctx.fillRect(-8, -3, 14, 6);
        ctx.fillStyle = '#e33';
        ctx.beginPath(); ctx.moveTo(6, -3); ctx.lineTo(11, 0); ctx.lineTo(6, 3); ctx.fill();
        break;
    }
    ctx.restore();
  }
}

function drawBeams() {
  for (const b of game.beams) {
    const tc = roomCenter(b.to, b.room);
    const f = 1 - Math.abs(b.t / b.dur - 0.5) * 2;
    ctx.save();
    ctx.strokeStyle = `rgba(255,${b.from.side === 'player' ? 80 : 160},80,${0.4 + 0.6 * f})`;
    ctx.shadowColor = '#ff6040'; ctx.shadowBlur = 20;
    ctx.lineWidth = 2 + f * (4 + b.def.dmg * 2);
    ctx.beginPath(); ctx.moveTo(b.src.x, b.src.y); ctx.lineTo(tc.x, tc.y); ctx.stroke();
    ctx.restore();
  }
}

function drawParticles(dt) {
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.96; p.vy *= 0.96;
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  game.particles = game.particles.filter(p => p.life > 0);
  for (const f of game.flashes) {
    f.life -= dt;
    const k = clamp(f.life / f.max, 0, 1);
    const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * (1.5 - k * 0.5));
    g.addColorStop(0, `rgba(255,230,150,${k})`);
    g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 1.5, 0, Math.PI * 2); ctx.fill();
  }
  game.flashes = game.flashes.filter(f => f.life > 0);
}

function drawTexts(dt) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px sans-serif';
  for (const t of game.texts) {
    t.life -= dt;
    t.y -= 22 * dt;
    ctx.globalAlpha = clamp(t.life, 0, 1);
    ctx.fillStyle = '#000';
    ctx.fillText(t.text, t.x + 1, t.y + 1);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
  game.texts = game.texts.filter(t => t.life > 0);
}

function drawTargeting() {
  const e = game.enemy;
  if (!e || e.dead) return;
  game.player.weapons.forEach((w, i) => {
    if (w.target == null || !w.powered) return;
    const c = roomCenter(e, w.target);
    const off = (i - 1.5) * 7;
    ctx.save();
    ctx.translate(c.x + off, c.y + off);
    ctx.rotate(time * 1.5);
    ctx.strokeStyle = '#ff3030';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.stroke();
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(16, 0); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#ff5050';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(String(i + 1), c.x + off + 14, c.y + off - 12);
  });
}

function drawSelectionBox() {
  const d = game.drag;
  if (!d || !d.active) return;
  ctx.strokeStyle = '#7fff7f';
  ctx.lineWidth = 1;
  ctx.fillStyle = 'rgba(120,255,120,0.08)';
  const x = Math.min(d.x0, d.x1), y = Math.min(d.y0, d.y1), w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
}
