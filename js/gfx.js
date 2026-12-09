'use strict';
// ======================================================================
//  Prozedurale Grafik: Rauschen, Nebel, Planeten, Schiffsrümpfe, Crew
// ======================================================================

const TAU = Math.PI * 2;

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function makeNoise(seed) {
  const rnd = mulberry32(seed);
  const perm = [];
  for (let i = 0; i < 256; i++) perm.push(i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  const p = new Uint8Array(512);
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const val = new Float32Array(256);
  for (let i = 0; i < 256; i++) val[i] = rnd();
  function n2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const X = xi & 255, Y = yi & 255;
    const a = val[p[p[X] + Y]], b = val[p[p[X + 1] + Y]], c = val[p[p[X] + Y + 1]], d = val[p[p[X + 1] + Y + 1]];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, oct) {
    let s = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < (oct || 5); i++) { s += amp * n2(x * f, y * f); norm += amp; amp *= 0.5; f *= 2.03; }
    return s / norm;
  }
  return { n2, fbm };
}

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}
function hexRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
}
function mixC(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function rgbS(c, a) { return a == null ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
function hsl2rgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const f = n => { const k = (n + h * 12) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
const WHITE = [255, 255, 255], BLACK = [0, 0, 0];

// ---------- Hintergrund ----------
const NEBULA = [
  [[40, 80, 190], [130, 60, 190], [30, 150, 190]],
  [[40, 140, 70], [130, 170, 40], [20, 90, 110]],
  [[170, 50, 190], [70, 40, 170], [230, 90, 150]],
  [[50, 100, 130], [90, 120, 150], [40, 160, 150]],
  [[210, 80, 30], [160, 40, 30], [240, 160, 60]],
  [[180, 30, 45], [100, 20, 80], [230, 90, 60]],
  [[40, 150, 160], [200, 150, 60], [60, 90, 180]],
  [[120, 100, 80], [70, 60, 110], [180, 140, 90]],
];
const bgCache = {};
function getBackground(sector, res) {
  const r = Math.min(1.5, res);
  const key = sector + '@' + r;
  if (!bgCache[key]) {
    for (const k in bgCache) delete bgCache[k];
    bgCache[key] = buildBackground(sector, r);
  }
  return bgCache[key];
}

function buildBackground(sector, R) {
  const W = 1280, H = 720;
  const c = mkCanvas(W * R, H * R), g = c.getContext('2d');
  g.scale(R, R);
  const pal = NEBULA[(sector - 1) % NEBULA.length];
  const bg = g.createRadialGradient(W * 0.55, H * 0.45, 40, W * 0.55, H * 0.45, W * 0.85);
  bg.addColorStop(0, rgbS(mixC([8, 10, 20], pal[0], 0.16)));
  bg.addColorStop(1, '#020308');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  // Nebel (niedrig aufgelöst, weich hochskaliert)
  const nw = 320, nh = 180;
  const nc = mkCanvas(nw, nh), ng = nc.getContext('2d');
  const img = ng.createImageData(nw, nh);
  const N = makeNoise(1000 + sector * 77), N2 = makeNoise(31 + sector * 13);
  const tilt = (sector % 2 ? 0.35 : -0.3);
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const u = x / nw * 3.2, v = y / nh * 1.8;
      const qx = N.fbm(u + 1.7, v + 9.2, 4), qy = N.fbm(u + 8.3, v + 2.8, 4);
      let d = N.fbm(u + 2.4 * qx, v + 2.4 * qy, 5);
      const band = 1 - Math.abs(y / nh - 0.5 - (x / nw - 0.5) * tilt) * 1.7;
      d = d * 0.72 + Math.max(0, band) * 0.28;
      let dens = Math.max(0, (d - 0.44) * 2.6);
      dens = Math.pow(Math.min(1, dens), 1.5);
      const t2 = N2.fbm(u * 1.5, v * 1.5, 3);
      let col = mixC(pal[0], pal[1], clamp(qx * 1.5 - 0.25, 0, 1));
      col = mixC(col, pal[2], clamp((t2 - 0.45) * 2.5, 0, 1));
      col = mixC(col, WHITE, Math.pow(dens, 3) * 0.4);
      const dust = N2.fbm(u * 2.6 + 3, v * 2.6 + 7, 4);
      const dk = clamp((dust - 0.52) * 3, 0, 0.9);
      const i = (y * nw + x) * 4;
      img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2];
      img.data[i + 3] = dens * (1 - dk) * 230;
    }
  }
  ng.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(nc, 0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.35;
  g.drawImage(nc, -20, -12, W + 40, H + 24);
  g.globalAlpha = 1;

  // Sterne
  const rnd = mulberry32(sector * 9973 + 7);
  const tints = [[255, 255, 255], [200, 220, 255], [255, 240, 210], [255, 210, 180], [180, 200, 255]];
  for (let i = 0; i < 1300; i++) {
    const x = rnd() * W, y = rnd() * H;
    const s = Math.pow(rnd(), 3) * 1.4 + 0.35;
    g.fillStyle = rgbS(tints[Math.floor(rnd() * tints.length)], 0.25 + rnd() * 0.7);
    g.fillRect(x, y, s, s);
  }
  for (let i = 0; i < 70; i++) {
    const x = rnd() * W, y = rnd() * H, r = 2 + rnd() * 4;
    const col = tints[Math.floor(rnd() * tints.length)];
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, rgbS(col, 0.9));
    rg.addColorStop(0.25, rgbS(col, 0.35));
    rg.addColorStop(1, rgbS(col, 0));
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 8; i++) {
    const x = rnd() * W, y = rnd() * H, len = 14 + rnd() * 26;
    const col = tints[Math.floor(rnd() * tints.length)];
    const rg = g.createRadialGradient(x, y, 0, x, y, len * 0.6);
    rg.addColorStop(0, rgbS(col, 1));
    rg.addColorStop(0.15, rgbS(col, 0.5));
    rg.addColorStop(1, rgbS(col, 0));
    g.fillStyle = rg;
    g.beginPath(); g.arc(x, y, len * 0.6, 0, TAU); g.fill();
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const lg = g.createLinearGradient(x - dx * len, y - dy * len, x + dx * len, y + dy * len);
      lg.addColorStop(0, rgbS(col, 0)); lg.addColorStop(0.5, rgbS(col, 0.9)); lg.addColorStop(1, rgbS(col, 0));
      g.strokeStyle = lg; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x - dx * len, y - dy * len); g.lineTo(x + dx * len, y + dy * len); g.stroke();
    }
  }
  g.globalCompositeOperation = 'source-over';
  // Vignette
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  return c;
}

// ---------- Planeten ----------
function getPlanetCanvas(pl) {
  if (pl._c) return pl._c;
  const R = 2, r = pl.r;
  const pad = r * 1.2;
  const size = 2 * (r + pad);
  const c = mkCanvas(size * R, size * R), g = c.getContext('2d');
  g.scale(R, R);
  const cx = size / 2, cy = size / 2;
  const seed = (pl.hue * 131 + pl.r * 7) | 0;
  const rnd = mulberry32(seed);
  const N = makeNoise(seed);
  const types = ['gas', 'terra', 'rock', 'ice', 'lava', 'gas'];
  const type = types[seed % types.length];
  const h = pl.hue;
  const c1 = hsl2rgb(h, 0.5, 0.55), c2 = hsl2rgb(h + 25, 0.45, 0.35), c3 = hsl2rgb(h - 30, 0.55, 0.7);
  const ring = (type === 'gas' && rnd() < 0.65) || (type === 'ice' && rnd() < 0.35);
  const tiltA = -0.35 + rnd() * 0.2;
  const ringCol = hsl2rgb(h + 40, 0.3, 0.75);
  const drawRing = front => {
    g.save();
    g.translate(cx, cy); g.rotate(tiltA);
    if (front) { g.beginPath(); g.rect(-r * 3, 0, r * 6, r * 2); g.clip(); }
    for (let i = 0; i < 26; i++) {
      const rr = r * (1.35 + i * 0.033);
      g.strokeStyle = rgbS(ringCol, (0.05 + rnd() * 0.22) * (i < 3 || i > 22 ? 0.4 : 1));
      g.lineWidth = r * 0.033;
      g.beginPath(); g.ellipse(0, 0, rr, rr * 0.24, 0, 0, TAU); g.stroke();
    }
    g.restore();
  };
  if (ring) drawRing(false);

  const dpx = Math.ceil(2 * r * R);
  const sc = mkCanvas(dpx, dpx), sg = sc.getContext('2d');
  const img = sg.createImageData(dpx, dpx);
  const L = [-0.55, -0.45, 0.7];
  const ln = Math.hypot(...L);
  const craters = [];
  for (let i = 0; i < 26; i++) craters.push([rand(-1.6, 1.6), rand(-1.6, 1.6), rand(0.05, 0.22)]);
  for (let py = 0; py < dpx; py++) {
    for (let px = 0; px < dpx; px++) {
      const nx = (px + 0.5) / dpx * 2 - 1, ny = (py + 0.5) / dpx * 2 - 1;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      const nz = Math.sqrt(1 - d2);
      const u = Math.atan2(nx, nz) * 1.1, v = Math.asin(ny) * 1.1;
      let col, emis = 0;
      if (type === 'gas') {
        const w = N.fbm(u * 1.2, v * 5, 4);
        const band = Math.sin(v * 13 + w * 6);
        col = mixC(c1, c2, band * 0.5 + 0.5);
        col = mixC(col, c3, clamp((N.fbm(u * 3 + 5, v * 8, 3) - 0.5) * 3, 0, 1) * 0.6);
      } else if (type === 'terra') {
        const hh = N.fbm(u * 1.6 + 3, v * 1.6 + 3, 5);
        if (hh < 0.5) col = mixC([10, 30, 80], [40, 110, 170], hh / 0.5);
        else col = mixC([60, 130, 60], [140, 120, 80], clamp((hh - 0.5) * 3, 0, 1));
        if (Math.abs(v) > 1.3) col = mixC(col, [235, 245, 255], 0.85);
        const cl = N.fbm(u * 2.5 + 9, v * 2.5, 4);
        col = mixC(col, WHITE, clamp((cl - 0.55) * 3, 0, 0.85));
      } else if (type === 'rock') {
        const hh = N.fbm(u * 2, v * 2, 5);
        col = mixC(mixC(c2, [60, 55, 50], 0.6), mixC(c3, [170, 160, 150], 0.6), hh);
        for (const [cu, cv, cr] of craters) {
          const dd = Math.hypot(u - cu, v - cv);
          if (dd < cr) col = mixC(col, BLACK, 0.25 * (1 - dd / cr));
          else if (dd < cr * 1.2) col = mixC(col, WHITE, 0.12);
        }
      } else if (type === 'ice') {
        const hh = N.fbm(u * 2, v * 2, 5);
        col = mixC([150, 185, 220], [240, 248, 255], hh);
        const cr = 1 - Math.abs(N.fbm(u * 3 + 2, v * 3 + 1, 4) - 0.5) * 18;
        if (cr > 0) col = mixC(col, [90, 150, 210], clamp(cr, 0, 1) * 0.6);
      } else {
        const hh = N.fbm(u * 2.2, v * 2.2, 5);
        col = mixC([35, 18, 16], [85, 50, 40], hh);
        const cr = 1 - Math.abs(N.fbm(u * 3 + 4, v * 3 + 4, 4) - 0.5) * 14;
        if (cr > 0) emis = clamp(cr, 0, 1);
      }
      const diff = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / ln);
      const shade = (0.05 + 0.95 * Math.pow(diff, 0.85)) * (0.65 + 0.35 * nz);
      col = [col[0] * shade, col[1] * shade, col[2] * shade];
      if (emis) col = mixC(col, [255, 130, 40], emis * 0.9);
      const i = (py * dpx + px) * 4;
      const edge = clamp((1 - Math.sqrt(d2)) * dpx * 0.5, 0, 1);
      img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255 * edge;
    }
  }
  sg.putImageData(img, 0, 0);
  g.drawImage(sc, cx - r, cy - r, 2 * r, 2 * r);
  // Atmosphäre
  const atmo = type === 'lava' ? [255, 120, 60] : type === 'terra' ? [110, 180, 255] : c3;
  g.globalCompositeOperation = 'lighter';
  const ag = g.createRadialGradient(cx - r * 0.08, cy - r * 0.06, r * 0.9, cx - r * 0.08, cy - r * 0.06, r * 1.16);
  ag.addColorStop(0, rgbS(atmo, 0));
  ag.addColorStop(0.3, rgbS(atmo, 0.35));
  ag.addColorStop(1, rgbS(atmo, 0));
  g.fillStyle = ag;
  g.beginPath(); g.arc(cx, cy, r * 1.2, 0, TAU); g.fill();
  g.globalCompositeOperation = 'source-over';
  if (ring) drawRing(true);
  pl._c = { canvas: c, size };
  return pl._c;
}

// ---------- Kleine Muster ----------
let _floorTile = null, _hexPat = null;
function getFloorTile() {
  if (_floorTile) return _floorTile;
  const R = 2, T = TILE;
  const c = mkCanvas(T * R, T * R), g = c.getContext('2d');
  g.scale(R, R);
  g.fillStyle = '#2e343d'; g.fillRect(0, 0, T, T);
  const gr = g.createLinearGradient(0, 0, T, T);
  gr.addColorStop(0, '#4b535f'); gr.addColorStop(1, '#353b45');
  g.fillStyle = gr; g.fillRect(1.5, 1.5, T - 3, T - 3);
  g.strokeStyle = 'rgba(255,255,255,0.09)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(2, T - 2); g.lineTo(2, 2); g.lineTo(T - 2, 2); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.beginPath(); g.moveTo(T - 2, 2); g.lineTo(T - 2, T - 2); g.lineTo(2, T - 2); g.stroke();
  // Riffelblech
  g.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 5; y < T - 3; y += 5) for (let x = 5 + (y % 10 ? 2.5 : 0); x < T - 3; x += 5) {
    g.save(); g.translate(x, y); g.rotate(((x + y) / 5) % 2 ? 0.7 : -0.7); g.fillRect(-1.5, -0.5, 3, 1); g.restore();
  }
  // Schrauben
  g.fillStyle = 'rgba(0,0,0,0.4)';
  for (const [x, y] of [[4, 4], [T - 4, 4], [4, T - 4], [T - 4, T - 4]]) { g.beginPath(); g.arc(x, y, 1, 0, TAU); g.fill(); }
  _floorTile = c;
  return c;
}
function getHexPattern() {
  if (_hexPat) return _hexPat;
  const c = mkCanvas(420, 300), g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 1.2;
  const s = 12, w = Math.sqrt(3) * s;
  for (let row = -1; row < 300 / (s * 1.5) + 1; row++) {
    for (let col = -1; col < 420 / w + 1; col++) {
      const x = col * w + (row % 2 ? w / 2 : 0), y = row * s * 1.5;
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 6 + k * Math.PI / 3;
        const px = x + Math.cos(a) * s, py = y + Math.sin(a) * s;
        if (k) g.lineTo(px, py); else g.moveTo(px, py);
      }
      g.closePath(); g.stroke();
    }
  }
  _hexPat = c;
  return c;
}

// ---------- Schiffsrumpf (gecacht) ----------
function addRRect(p, x, y, w, h, r) {
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y); p.arcTo(x + w, y, x + w, y + r, r);
  p.lineTo(x + w, y + h - r); p.arcTo(x + w, y + h, x + w - r, y + h, r);
  p.lineTo(x + r, y + h); p.arcTo(x, y + h, x, y + h - r, r);
  p.lineTo(x, y + r); p.arcTo(x, y, x + r, y, r);
  p.closePath();
}
function polyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}
function addPoly(p, pts) {
  if (polyArea(pts) < 0) pts = pts.slice().reverse();
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
  p.closePath();
}
function chaikin(pts, it) {
  for (let k = 0; k < it; k++) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    pts = out;
  }
  return pts;
}

function shipGfxKey(ship) {
  return ship.layoutKey + '|' + ship.color + '|' + ship.facing + '|' + Object.keys(ship.systems).sort().join(',');
}
function getShipGfx(ship) {
  const key = shipGfxKey(ship);
  if (!ship.gfx || ship.gfx.key !== key) ship.gfx = buildShipGfx(ship, key);
  return ship.gfx;
}

function buildShipGfx(ship, key) {
  const T = TILE, P = 100, RS = 2;
  const cw = ship.W * T + 2 * P, ch = ship.H * T + 2 * P;
  const c = mkCanvas(cw * RS, ch * RS), g = c.getContext('2d');
  g.scale(RS, RS);
  const flip = ship.facing < 0;
  if (flip) { g.translate(cw, 0); g.scale(-1, 1); }
  const rooms = ship.rooms.map(r => Object.assign({}, r, { x: flip ? ship.W - r.x - r.w : r.x }));
  const X = tx => P + tx * T, Y = ty => P + ty * T;
  const rnd = mulberry32(hashStr(key + ship.name));
  const base = hexRgb(ship.color);
  const minX = Math.min(...rooms.map(r => r.x)), maxX = Math.max(...rooms.map(r => r.x + r.w));
  const minY = Math.min(...rooms.map(r => r.y)), maxY = Math.max(...rooms.map(r => r.y + r.h));
  const colTop = col => Math.min(...rooms.filter(r => col >= r.x && col < r.x + r.w).map(r => r.y));
  const colBot = col => Math.max(...rooms.filter(r => col >= r.x && col < r.x + r.w).map(r => r.y + r.h));
  const noseRooms = rooms.filter(r => r.x + r.w === maxX);
  const nTop = Math.min(...noseRooms.map(r => r.y)), nBot = Math.max(...noseRooms.map(r => r.y + r.h));
  const rearRooms = rooms.filter(r => r.x === minX);
  const rTop = Math.min(...rearRooms.map(r => r.y)), rBot = Math.max(...rearRooms.map(r => r.y + r.h));
  const live = { nozzles: [], lights: [], screens: [], coils: [], centers: {}, mounts: [], canopy: null };
  const A = (x, y) => ({ x: flip ? cw - x : x, y }); // kanonisch → tatsächlich (lokal)

  const hullPath = pad => {
    const p = new Path2D();
    for (const r of rooms) addRRect(p, X(r.x) - pad, Y(r.y) - pad, r.w * T + 2 * pad, r.h * T + 2 * pad, pad);
    const ex = X(maxX) + pad, y0 = Y(nTop) - pad, y1 = Y(nBot) + pad, my = (y0 + y1) / 2;
    const len = 40 + (y1 - y0) * 0.22;
    addPoly(p, chaikin([[ex - 30, y0], [ex + len * 0.4, y0 + (y1 - y0) * 0.1], [ex + len, my - 3], [ex + len + 3, my], [ex + len, my + 3], [ex + len * 0.4, y1 - (y1 - y0) * 0.1], [ex - 30, y1]], 2));
    return p;
  };

  // Flügel
  const wx0 = minX + 0.5, wx1 = Math.min(maxX - 2.5, minX + 4.3);
  const cols = [];
  for (let col = Math.floor(wx0); col < Math.ceil(wx1); col++) cols.push(col);
  const topY = Y(Math.min(...cols.map(colTop))) - 14, botY = Y(Math.max(...cols.map(colBot))) + 14;
  const span = 24 + ship.H * 3;
  const wingTop = [[X(wx1), topY + 12], [X(wx0) - 4, topY + 12], [X(wx0) - 30, topY - span], [X(wx0) - 10, topY - span - 4], [X(wx1) - 20, topY - 2]];
  const wingBot = wingTop.map(([x, y]) => [x, botY + (topY - y)]);
  const wings = new Path2D();
  addPoly(wings, chaikin(wingTop, 1));
  addPoly(wings, chaikin(wingBot, 1));

  // Triebwerksgondeln
  const rx = X(minX) - 14;
  let podYs = [Y(rTop) + 14, Y(rBot) - 14];
  if (podYs[1] - podYs[0] < 22) podYs = [(podYs[0] + podYs[1]) / 2];
  const pods = new Path2D();
  for (const py of podYs) {
    addRRect(pods, rx - 40, py - 11, 56, 22, 8);
    addPoly(pods, [[rx - 38, py - 8], [rx - 52, py - 12.5], [rx - 52, py + 12.5], [rx - 38, py + 8]]);
  }
  const outer = hullPath(17), main = hullPath(14);

  // 1. Schatten
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 30; g.shadowOffsetY = 14;
  g.fillStyle = '#000';
  g.fill(outer); g.fill(wings); g.fill(pods);
  g.restore();

  // 2. Flügel
  g.save();
  g.fillStyle = '#0a0d12';
  g.lineWidth = 4; g.strokeStyle = '#0a0d12'; g.lineJoin = 'round';
  g.stroke(wings);
  const wg = g.createLinearGradient(0, topY - span, 0, botY + span);
  wg.addColorStop(0, rgbS(mixC(base, WHITE, 0.15)));
  wg.addColorStop(0.5, rgbS(mixC(base, BLACK, 0.35)));
  wg.addColorStop(1, rgbS(mixC(base, BLACK, 0.55)));
  g.fillStyle = wg; g.fill(wings);
  g.clip(wings);
  g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1;
  for (let y = topY - span; y < botY + span; y += 9) { g.beginPath(); g.moveTo(X(wx0) - 40, y); g.lineTo(X(wx1), y + 6); g.stroke(); }
  g.fillStyle = rgbS(mixC(base, WHITE, 0.55), 0.8);
  g.beginPath(); g.moveTo(X(wx0) - 30, topY - span); g.lineTo(X(wx0) - 10, topY - span - 4); g.lineTo(X(wx0) - 6, topY - span + 5); g.lineTo(X(wx0) - 27, topY - span + 8); g.fill();
  g.beginPath(); g.moveTo(X(wx0) - 30, botY + span); g.lineTo(X(wx0) - 10, botY + span + 4); g.lineTo(X(wx0) - 6, botY + span - 5); g.lineTo(X(wx0) - 27, botY + span - 8); g.fill();
  g.restore();
  live.lights.push(Object.assign(A(X(wx0) - 27, topY - span + 2), { col: '#ff3030' }));
  live.lights.push(Object.assign(A(X(wx0) - 27, botY + span - 2), { col: '#30ff60' }));

  // 3. Gondeln
  for (const py of podYs) {
    g.save();
    const pg = g.createLinearGradient(0, py - 12, 0, py + 12);
    pg.addColorStop(0, '#b9c2cc'); pg.addColorStop(0.35, '#7d8691'); pg.addColorStop(0.7, '#454c56'); pg.addColorStop(1, '#262a31');
    const one = new Path2D(); addRRect(one, rx - 40, py - 11, 56, 22, 8);
    g.fillStyle = '#0a0d12'; g.lineWidth = 3; g.strokeStyle = '#0a0d12'; g.stroke(one);
    g.fillStyle = pg; g.fill(one);
    // Düse
    const bell = new Path2D(); addPoly(bell, [[rx - 38, py - 8], [rx - 52, py - 12.5], [rx - 52, py + 12.5], [rx - 38, py + 8]]);
    const bg2 = g.createLinearGradient(0, py - 12, 0, py + 12);
    bg2.addColorStop(0, '#6b727c'); bg2.addColorStop(0.5, '#3a3f47'); bg2.addColorStop(1, '#1d2026');
    g.fillStyle = bg2; g.fill(bell);
    g.strokeStyle = '#0a0d12'; g.lineWidth = 1.5; g.stroke(bell);
    g.clip(one);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let k = 0; k < 4; k++) g.fillRect(rx - 34 + k * 9, py - 12, 2, 24);
    g.fillStyle = rgbS(mixC(base, WHITE, 0.2));
    g.fillRect(rx - 4, py - 12, 6, 24);
    g.fillStyle = 'rgba(255,220,80,0.85)';
    g.fillRect(rx + 4, py - 12, 2.5, 24);
    g.restore();
    live.nozzles.push(A(rx - 52, py));
  }

  // 4. Hauptrumpf
  g.fillStyle = '#090c11'; g.fill(outer);
  g.fillStyle = rgbS(mixC(base, WHITE, 0.5)); g.fill(main);
  g.save();
  g.clip(main);
  g.translate(0, 2.2);
  const hg = g.createLinearGradient(0, Y(minY) - 30, 0, Y(maxY) + 30);
  hg.addColorStop(0, rgbS(mixC(base, WHITE, 0.2)));
  hg.addColorStop(0.45, rgbS(base));
  hg.addColorStop(1, rgbS(mixC(base, BLACK, 0.5)));
  g.fillStyle = hg; g.fill(main);
  g.restore();

  // 5. Panzerplatten, Verwitterung, Markierungen
  g.save();
  g.clip(main);
  const x0 = X(minX) - 40, x1 = X(maxX) + 120;
  for (let y = Y(minY) - 24; y < Y(maxY) + 24; y += 12) {
    let x = x0 + rnd() * 20;
    while (x < x1) {
      const w = 16 + rnd() * 34;
      const tv = rnd();
      if (tv < 0.3) { g.fillStyle = `rgba(0,0,0,${0.04 + rnd() * 0.08})`; g.fillRect(x, y, w, 12); }
      else if (tv > 0.8) { g.fillStyle = `rgba(255,255,255,${0.03 + rnd() * 0.05})`; g.fillRect(x, y, w, 12); }
      g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 0.8; g.strokeRect(x, y, w, 12);
      g.strokeStyle = 'rgba(255,255,255,0.07)';
      g.beginPath(); g.moveTo(x + 1, y + 11); g.lineTo(x + 1, y + 1); g.lineTo(x + w - 1, y + 1); g.stroke();
      if (rnd() < 0.25) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 2, y + 2, 1.2, 1.2); g.fillRect(x + w - 3.2, y + 2, 1.2, 1.2); }
      x += w;
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = x0 + rnd() * (x1 - x0), y = Y(minY) - 20 + rnd() * ((maxY - minY) * T + 40), r = 6 + rnd() * 20;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(10,8,6,${0.1 + rnd() * 0.12})`); rg.addColorStop(1, 'rgba(10,8,6,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Warnstreifen am Bug
  const ex = X(maxX) + 14, my = (Y(nTop) + Y(nBot)) / 2;
  g.fillStyle = 'rgba(240,200,70,0.85)';
  for (let k = 0; k < 2; k++) {
    const sx = ex + 4 + k * 9;
    g.beginPath(); g.moveTo(sx, Y(nTop) - 20); g.lineTo(sx + 4, Y(nTop) - 20); g.lineTo(sx + 12, my); g.lineTo(sx + 4, Y(nBot) + 20); g.lineTo(sx, Y(nBot) + 20); g.lineTo(sx + 8, my); g.closePath(); g.fill();
  }
  g.restore();

  // Rumpfkanten-Glanz
  g.save();
  g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1;
  g.stroke(main);
  g.restore();

  // 6. Aufbauten (Greebles) im Rumpfrand
  const inRoom = (x, y, m) => rooms.some(r => x > X(r.x) - m && x < X(r.x + r.w) + m && y > Y(r.y) - m && y < Y(r.y + r.h) + m);
  for (let i = 0; i < 70; i++) {
    const r = rooms[Math.floor(rnd() * rooms.length)];
    const side = Math.floor(rnd() * 4);
    let x, y;
    if (side === 0) { x = X(r.x) + rnd() * r.w * T; y = Y(r.y) - 4 - rnd() * 7; }
    else if (side === 1) { x = X(r.x) + rnd() * r.w * T; y = Y(r.y + r.h) + 4 + rnd() * 7; }
    else if (side === 2) { x = X(r.x) - 4 - rnd() * 7; y = Y(r.y) + rnd() * r.h * T; }
    else { x = X(r.x + r.w) + 4 + rnd() * 7; y = Y(r.y) + rnd() * r.h * T; }
    if (inRoom(x, y, 2.5)) continue;
    const t = rnd();
    g.save(); g.translate(x, y);
    if (t < 0.35) { // Lüftung
      g.fillStyle = '#1b2027'; g.fillRect(-5, -2.5, 10, 5);
      g.fillStyle = 'rgba(255,255,255,0.18)'; for (let k = -4; k < 5; k += 2) g.fillRect(k, -1.8, 0.8, 3.6);
    } else if (t < 0.6) { // Kasten
      g.fillStyle = rgbS(mixC(base, BLACK, 0.3)); g.fillRect(-3.5, -3, 7, 6);
      g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(-3.5, -3, 7, 1);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(-3.5, 2, 7, 1);
    } else if (t < 0.75) { // Leitung
      g.strokeStyle = '#2a3038'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(-7, 0); g.lineTo(7, 0); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.15)'; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(-7, -0.6); g.lineTo(7, -0.6); g.stroke();
    } else if (t < 0.88) { // Fenster
      g.fillStyle = '#0b1622'; g.fillRect(-2, -2, 4, 4);
      g.fillStyle = rnd() < 0.6 ? 'rgba(255,230,160,0.85)' : 'rgba(150,210,255,0.8)'; g.fillRect(-1.3, -1.3, 2.6, 2.6);
    } else { // Kuppel
      const dg = g.createRadialGradient(-1, -1, 0, 0, 0, 3.5);
      dg.addColorStop(0, '#dfe6ee'); dg.addColorStop(1, '#4a525c');
      g.fillStyle = dg; g.beginPath(); g.arc(0, 0, 3.2, 0, TAU); g.fill();
    }
    g.restore();
  }
  // Antennen
  for (let i = 0; i < 2; i++) {
    const col = minX + 1 + Math.floor(rnd() * Math.max(1, maxX - minX - 2));
    const top = i === 0;
    const y = top ? Y(colTop(col)) - 14 : Y(colBot(col)) + 14;
    const x = X(col) + rnd() * T;
    g.strokeStyle = '#2b3139'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - 10, y + (top ? -14 : 14)); g.stroke();
    g.fillStyle = '#c9d2dc'; g.beginPath(); g.arc(x - 10, y + (top ? -14 : 14), 1.6, 0, TAU); g.fill();
    live.lights.push(Object.assign(A(x - 10, y + (top ? -14 : 14)), { col: '#ffffff', slow: true }));
  }
  // Cockpitkanzel
  const cnx = X(maxX) + 22, cny = my;
  g.save();
  g.translate(cnx, cny);
  g.fillStyle = '#0a0d12'; g.beginPath(); g.ellipse(0, 0, 13, 9.5, 0, 0, TAU); g.fill();
  const cg = g.createLinearGradient(0, -9, 0, 9);
  cg.addColorStop(0, '#5fb3e6'); cg.addColorStop(0.5, '#18405e'); cg.addColorStop(1, '#0a1a28');
  g.fillStyle = cg; g.beginPath(); g.ellipse(0, 0, 11, 7.5, 0, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(-2, -3.5, 5, 1.6, -0.15, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-3, -7); g.lineTo(-3, 7); g.stroke();
  g.restore();

  // 7. Deck-Rahmen
  g.fillStyle = '#12161d';
  for (const r of rooms) { const p = new Path2D(); addRRect(p, X(r.x) - 6, Y(r.y) - 6, r.w * T + 12, r.h * T + 12, 6); g.fill(p); }

  // 8. Böden
  const floor = getFloorTile();
  const tint = { shields: [60, 140, 255], engines: [255, 140, 40], weapons: [255, 70, 60], oxygen: [120, 210, 255], medbay: [80, 230, 120],
    teleporter: [90, 230, 255], cloak: [190, 110, 255], pilot: [255, 210, 90], sensors: [140, 255, 200], doors: [240, 190, 80] };
  for (const r of rooms) {
    for (let i = 0; i < r.w; i++) for (let j = 0; j < r.h; j++) g.drawImage(floor, X(r.x + i), Y(r.y + j), T, T);
    const tc = r.sys ? tint[r.sys] : null;
    if (tc) { g.fillStyle = rgbS(tc, 0.07); g.fillRect(X(r.x), Y(r.y), r.w * T, r.h * T); }
    else if (!r.slot) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(X(r.x), Y(r.y), r.w * T, r.h * T); }
    // Innenschatten
    const ig = g.createLinearGradient(0, Y(r.y), 0, Y(r.y) + 8);
    ig.addColorStop(0, 'rgba(0,0,0,0.35)'); ig.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = ig; g.fillRect(X(r.x), Y(r.y), r.w * T, 8);
  }

  // 9. Einrichtung
  for (const r of rooms) decorRoom(g, r, X(r.x), Y(r.y), r.w * T, r.h * T, rnd, live, A);

  // 10. Wände
  for (const r of rooms) {
    g.strokeStyle = '#0a0d12'; g.lineWidth = 3.5;
    g.strokeRect(X(r.x), Y(r.y), r.w * T, r.h * T);
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1;
    g.strokeRect(X(r.x) + 2.2, Y(r.y) + 2.2, r.w * T - 4.4, r.h * T - 4.4);
  }

  // Waffenhalterungen
  const wr = rooms.find(r => r.slot === 'weapons') || rooms[0];
  const front = wr.x + wr.w - 1, rear = wr.x;
  const mountCols = [front, front, Math.max(rear, front - 1), Math.max(rear, front - 1)];
  mountCols.forEach((col, i) => {
    const top = i % 2 === 0;
    const off = i >= 2 && rear === front ? -0.3 : 0;
    const cx = X(col + 0.5 + off);
    const cy = top ? Y(colTop(col)) - 12 : Y(colBot(col)) + 12;
    const a = A(cx, cy);
    live.mounts.push({ x: a.x, y: a.y, top });
  });

  return Object.assign({ canvas: c, P, RS, cw, ch, key }, live);
}

function decorConsole(g, x, y, w, h) {
  g.fillStyle = '#1c222b'; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x, y, w, 1);
  g.fillStyle = '#0b2433'; g.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
  g.fillStyle = 'rgba(120,220,255,0.35)';
  for (let k = 0; k < 3; k++) g.fillRect(x + 2.5, y + 3 + k * (h - 6) / 3, (w - 5) * (0.4 + 0.5 * ((k * 37) % 10) / 10), 1);
}
function decorCrate(g, x, y, s, rnd) {
  g.fillStyle = rnd() < 0.5 ? '#6b5236' : '#5a5f68';
  g.fillRect(x, y, s, s);
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
  g.beginPath(); g.moveTo(x + 1, y + 1); g.lineTo(x + s - 1, y + s - 1); g.moveTo(x + s - 1, y + 1); g.lineTo(x + 1, y + s - 1); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x, y, s, 1);
}

function decorRoom(g, r, rx, ry, rw, rh, rnd, live, A) {
  const T = TILE, cx = rx + rw / 2, cy = ry + rh / 2;
  const add = (list, x, y, extra) => { const a = A(x, y); list.push(Object.assign({ x: a.x, y: a.y, room: r.id }, extra || {})); };
  const addScr = (x, y, w, h, col) => add(live.screens, x + w / 2, y + h / 2, { w, h, col });
  live.centers[r.id] = A(cx, cy);
  const sys = r.sys;
  if (!sys) {
    if (r.slot) { // leerer Systemraum → Lager
      for (let i = 0; i < 3; i++) decorCrate(g, rx + 3 + rnd() * (rw - 16), ry + 3 + rnd() * (rh - 16), 8 + rnd() * 4, rnd);
    } else { // Korridor
      g.strokeStyle = 'rgba(240,200,70,0.18)'; g.lineWidth = 2;
      g.setLineDash([4, 4]); g.strokeRect(rx + 5, ry + 5, rw - 10, rh - 10); g.setLineDash([]);
      for (let i = 0; i < r.w; i++) { g.fillStyle = '#272d36'; g.fillRect(rx + i * T + 8, ry + 2.5, T - 16, 3); }
    }
    return;
  }
  switch (sys) {
    case 'pilot': {
      decorConsole(g, rx + rw - 10, ry + 5, 7, rh - 10);
      addScr(rx + rw - 8.5, ry + 6.5, 4, rh - 13, '#ffd86a');
      g.fillStyle = '#20262f';
      g.beginPath(); g.arc(rx + rw - 18, cy, 5, 0, TAU); g.fill();
      break;
    }
    case 'shields': {
      g.strokeStyle = '#1b2129'; g.lineWidth = 3;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + dx * (rw / 2 - 5), cy + dy * (rh / 2 - 5)); g.stroke(); }
      const bg = g.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, 12);
      bg.addColorStop(0, '#8a96a5'); bg.addColorStop(1, '#2a3038');
      g.fillStyle = bg; g.beginPath(); g.arc(cx, cy, 12, 0, TAU); g.fill();
      g.fillStyle = '#12161c'; g.beginPath(); g.arc(cx, cy, 7, 0, TAU); g.fill();
      decorConsole(g, rx + 4, ry + rh - 10, 14, 6);
      addScr(rx + 5.5, ry + rh - 8.5, 11, 3, '#6cd2ff');
      break;
    }
    case 'engines': {
      const pts = rw > T ? [[rx + rw * 0.3, cy], [rx + rw * 0.7, cy]] : [[cx, cy]];
      g.strokeStyle = '#1b2129'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(rx, cy); g.lineTo(rx + rw, cy); g.stroke();
      for (const [x, y] of pts) {
        const bg = g.createRadialGradient(x - 3, y - 3, 1, x, y, 11);
        bg.addColorStop(0, '#9aa3ad'); bg.addColorStop(1, '#2a3038');
        g.fillStyle = bg; g.beginPath(); g.arc(x, y, 11, 0, TAU); g.fill();
        g.strokeStyle = '#141820'; g.lineWidth = 1.5;
        for (const rr of [8, 5]) { g.beginPath(); g.arc(x, y, rr, 0, TAU); g.stroke(); }
        add(live.coils, x, y, { col: '#ff9a3a' });
      }
      decorConsole(g, rx + 4, ry + 4, 12, 6);
      addScr(rx + 5.5, ry + 5.5, 9, 3, '#ffb060');
      break;
    }
    case 'weapons': {
      for (let i = 0; i < r.w; i++) {
        for (const yy of [ry + 3, ry + rh - 9]) {
          g.fillStyle = '#2a3038'; g.fillRect(rx + i * T + 5, yy, T - 10, 6);
          for (let k = 0; k < 4; k++) {
            const sx = rx + i * T + 7 + k * ((T - 14) / 4);
            g.fillStyle = '#8a8f96'; g.fillRect(sx, yy + 1, 3, 4);
            g.fillStyle = '#e0b040'; g.fillRect(sx, yy + 1, 3, 1.3);
          }
        }
      }
      decorConsole(g, rx + 3, cy - 7, 6, 14);
      addScr(rx + 4.5, cy - 5.5, 3, 11, '#ff7060');
      break;
    }
    case 'oxygen': {
      g.fillStyle = '#1a1f26'; g.beginPath(); g.arc(cx, cy, 12, 0, TAU); g.fill();
      g.strokeStyle = '#3a424c'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 12, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1;
      for (let k = -9; k <= 9; k += 3) { g.beginPath(); g.moveTo(cx + k, cy - Math.sqrt(144 - k * k)); g.lineTo(cx + k, cy + Math.sqrt(144 - k * k)); g.stroke(); }
      for (const sx of [rx + 4, rx + rw - 10]) { g.fillStyle = '#4a5866'; g.fillRect(sx, ry + 4, 6, rh - 8); g.fillStyle = 'rgba(160,220,255,0.3)'; g.fillRect(sx + 1, ry + 5, 4, 3); }
      break;
    }
    case 'medbay': {
      g.fillStyle = 'rgba(90,230,120,0.18)';
      g.fillRect(cx - 3, cy - 10, 6, 20); g.fillRect(cx - 10, cy - 3, 20, 6);
      for (let i = 0; i < r.w; i++) {
        for (let j = 0; j < r.h; j++) {
          const bx = rx + i * T + 6, by = ry + j * T + 9;
          g.fillStyle = '#c9d2db'; g.fillRect(bx, by, T - 12, T - 18);
          g.fillStyle = '#eef3f7'; g.fillRect(bx + 1, by + 1, 6, T - 20);
          g.fillStyle = 'rgba(80,200,120,0.6)'; g.fillRect(bx + 9, by + 1, T - 22, T - 20);
        }
      }
      break;
    }
    case 'sensors': {
      decorConsole(g, rx + 4, ry + 3, rw - 8, 6);
      addScr(rx + 5.5, ry + 4.5, rw - 11, 3, '#8affc8');
      g.fillStyle = '#2a3038'; g.beginPath(); g.arc(cx, cy + 3, 7, 0, TAU); g.fill();
      break;
    }
    case 'teleporter': {
      for (let i = 0; i < r.w; i++) for (let j = 0; j < r.h; j++) {
        const px = rx + (i + 0.5) * T, py = ry + (j + 0.5) * T;
        const bg = g.createRadialGradient(px - 3, py - 3, 1, px, py, 13);
        bg.addColorStop(0, '#9aa6b4'); bg.addColorStop(1, '#2a323c');
        g.fillStyle = bg; g.beginPath(); g.arc(px, py, 13, 0, TAU); g.fill();
        g.fillStyle = '#0d1a22'; g.beginPath(); g.arc(px, py, 9.5, 0, TAU); g.fill();
        for (let k = 0; k < 3; k++) { const a = k * TAU / 3; g.fillStyle = '#6fd6ff'; g.beginPath(); g.arc(px + Math.cos(a) * 11.3, py + Math.sin(a) * 11.3, 1.2, 0, TAU); g.fill(); }
        add(live.coils, px, py, { col: '#5fe0ff', pad: true });
      }
      break;
    }
    case 'doors': {
      g.strokeStyle = 'rgba(240,200,70,0.18)'; g.lineWidth = 2;
      g.setLineDash([4, 4]); g.strokeRect(rx + 5, ry + 5, rw - 10, rh - 10); g.setLineDash([]);
      decorConsole(g, rx + 4, ry + rh - 11, 16, 7);
      addScr(rx + 5.5, ry + rh - 9.5, 13, 4, '#ffd060');
      g.fillStyle = '#2a3038'; g.fillRect(rx + rw - 12, ry + 6, 7, 12);
      g.fillStyle = '#d0a63a'; g.fillRect(rx + rw - 11, ry + 7, 5, 4);
      g.fillStyle = '#c03030'; g.fillRect(rx + rw - 11, ry + 12, 5, 4);
      break;
    }
    case 'cloak': {
      g.fillStyle = '#231a33';
      g.beginPath();
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; const px = cx + Math.cos(a) * 11, py = cy + Math.sin(a) * 11; if (k) g.lineTo(px, py); else g.moveTo(px, py); }
      g.closePath(); g.fill();
      g.strokeStyle = '#6a4a9a'; g.lineWidth = 1.5; g.stroke();
      break;
    }
  }
}

// ---------- Crew-Figuren ----------
const SKINS = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#d9a37a'];
const HAIRS = ['#2b1b0e', '#6b3e1e', '#d6b16c', '#a8402a', '#121212', '#c9c9c9', '#3a5a9a', '#7a2a6a'];
const UNIFORM = { player: [61, 114, 196], enemy: [184, 68, 58] };
function crewLook(c) {
  if (!c.look) c.look = { skin: pick(SKINS), hair: pick(HAIRS), seed: Math.floor(Math.random() * 1e6) };
  return c.look;
}

function drawCrewSprite(g, c, x, y, ang, st) {
  const L = crewLook(c);
  const uni = UNIFORM[c.side] || UNIFORM.player;
  const t = st.t || 0;
  const sc = st.scale || 1;
  g.save();
  g.translate(x, y);
  g.scale(sc, sc);
  g.fillStyle = 'rgba(0,0,0,0.38)';
  g.beginPath(); g.ellipse(1.5, 3, 10.5, 8, 0, 0, TAU); g.fill();
  g.rotate(ang);
  const sw = st.walk ? Math.sin(st.walkPhase || 0) * 3.4 : 0;
  let la = sw, ra = -sw;
  const act = st.act;
  if (act === 'repair' || act === 'fire' || act === 'breach' || act === 'sabotage') { la = 5 + Math.sin(t * 15) * 1.8; ra = 5 + Math.sin(t * 15 + 1.6) * 1.8; }
  else if (act === 'fight') { const p = Math.sin(t * 11); la = p > 0 ? 3 + p * 6 : 2; ra = p < 0 ? 3 - p * 6 : 2; }
  else if (act === 'man') { la = 5; ra = 5; }
  const hand = { mensch: L.skin, kryll: '#5f8a26', sylphe: '#43b88f', voltari: '#fff0a0', golemit: '#7a5e44', mechanoid: '#8d99a8' }[c.race];
  const body = c.race;

  // Arme
  g.fillStyle = body === 'mensch' || body === 'sylphe' ? rgbS(mixC(uni, BLACK, 0.2)) : hand;
  for (const [ax, ay] of [[la, -8.6], [ra, 8.6]]) { g.beginPath(); g.arc(ax, ay, 3.4, 0, TAU); g.fill(); }
  g.fillStyle = hand;
  for (const [ax, ay] of [[la + 2, -8.2], [ra + 2, 8.2]]) { g.beginPath(); g.arc(ax, ay, 2.2, 0, TAU); g.fill(); }
  if ((act === 'fire') && Math.sin(t * 30) > 0) { // Feuerlöscher-Nebel
    g.fillStyle = 'rgba(220,240,255,0.5)';
    g.beginPath(); g.arc(13, 0, 3 + Math.random() * 2, 0, TAU); g.fill();
  }

  // Körper
  switch (body) {
    case 'golemit': {
      const rr = mulberry32(L.seed);
      g.fillStyle = '#7d634b';
      g.beginPath();
      for (let k = 0; k < 7; k++) { const a = k * TAU / 7; const rad = 8.5 + rr() * 2.5; const px = Math.cos(a) * rad * 0.8, py = Math.sin(a) * rad * 1.1; if (k) g.lineTo(px, py); else g.moveTo(px, py); }
      g.closePath(); g.fill();
      g.strokeStyle = '#3d2e22'; g.lineWidth = 1.2; g.stroke();
      g.strokeStyle = rgbS(uni); g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(-6, -7); g.lineTo(5, 7); g.stroke();
      break;
    }
    case 'mechanoid': {
      const mg = g.createLinearGradient(-6, -9, 5, 9);
      mg.addColorStop(0, '#c3ccd6'); mg.addColorStop(1, '#5c6672');
      g.fillStyle = mg;
      g.beginPath(); g.moveTo(-6, -9); g.lineTo(4, -9); g.lineTo(6, -6); g.lineTo(6, 6); g.lineTo(4, 9); g.lineTo(-6, 9); g.lineTo(-7, 6); g.lineTo(-7, -6); g.closePath(); g.fill();
      g.strokeStyle = '#2a3038'; g.lineWidth = 1; g.stroke();
      g.fillStyle = rgbS(uni); g.fillRect(-5, -2, 3, 4);
      break;
    }
    case 'voltari': {
      g.globalCompositeOperation = 'lighter';
      const vg = g.createRadialGradient(0, 0, 0, 0, 0, 13);
      vg.addColorStop(0, `rgba(255,240,150,${0.55 + 0.15 * Math.sin(t * 6)})`); vg.addColorStop(1, 'rgba(255,200,60,0)');
      g.fillStyle = vg; g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.fill();
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = 'rgba(255,230,120,0.8)';
      g.beginPath(); g.ellipse(-1, 0, 6, 9, 0, 0, TAU); g.fill();
      g.strokeStyle = rgbS(uni); g.lineWidth = 2;
      g.beginPath(); g.arc(-1, 0, 6.5, -1.2, 1.2); g.stroke();
      break;
    }
    case 'kryll': {
      g.fillStyle = '#5c8a26';
      g.beginPath(); g.ellipse(-1.5, 0, 7.5, 9, 0, 0, TAU); g.fill();
      g.strokeStyle = '#2f4a12'; g.lineWidth = 1;
      for (const k of [-4, -1, 2]) { g.beginPath(); g.moveTo(k, -8); g.quadraticCurveTo(k + 1.5, 0, k, 8); g.stroke(); }
      g.strokeStyle = rgbS(uni); g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(-6, -6); g.lineTo(3, 6); g.stroke();
      break;
    }
    default: {
      const bg = g.createLinearGradient(-6, -9, 4, 9);
      bg.addColorStop(0, rgbS(mixC(uni, WHITE, 0.25))); bg.addColorStop(1, rgbS(mixC(uni, BLACK, 0.3)));
      g.fillStyle = bg;
      g.beginPath(); g.ellipse(-1, 0, 6.8, 9.6, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = body === 'sylphe' ? '#3fb46a' : rgbS(mixC(uni, WHITE, 0.45));
      g.beginPath(); g.ellipse(0, -6.5, 2.6, 2, 0, 0, TAU); g.ellipse(0, 6.5, 2.6, 2, 0, 0, TAU); g.fill();
    }
  }

  // Kopf
  switch (body) {
    case 'mensch': {
      g.fillStyle = L.skin;
      g.beginPath(); g.arc(1.5, 0, 5.6, 0, TAU); g.fill();
      g.fillStyle = L.hair;
      g.beginPath(); g.ellipse(-0.6, 0, 4.8, 5.8, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.beginPath(); g.ellipse(-1.5, -2, 2, 1.2, 0, 0, TAU); g.fill();
      break;
    }
    case 'kryll': {
      g.strokeStyle = '#4d7a1a'; g.lineWidth = 1.1;
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(0, s * 2.5); g.quadraticCurveTo(-5, s * 9, -11, s * 8 + Math.sin(t * 4) * s); g.stroke();
        g.beginPath(); g.moveTo(7, s * 1.6); g.quadraticCurveTo(10, s * 2.8, 10.5, s * 0.5); g.stroke();
      }
      const kg = g.createRadialGradient(3, -1.5, 0.5, 2.5, 0, 7);
      kg.addColorStop(0, '#b6e86a'); kg.addColorStop(1, '#5d9a22');
      g.fillStyle = kg;
      g.beginPath(); g.ellipse(2.5, 0, 6.3, 4.8, 0, 0, TAU); g.fill();
      g.fillStyle = '#16220a';
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(5, s * 2.6, 1.9, 1.4, s * 0.4, 0, TAU); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,0.6)';
      for (const s of [-1, 1]) g.fillRect(5.2, s * 2.6 - 0.9, 0.8, 0.8);
      break;
    }
    case 'sylphe': {
      const lv = ['#2f9a5a', '#43b86a', '#2a8a4e'];
      [[-4.5, -3.5, -0.7], [-6, 0, 0], [-4.5, 3.5, 0.7]].forEach(([lx, ly, la2], k) => {
        g.fillStyle = lv[k];
        g.beginPath(); g.ellipse(lx, ly, 5, 2.2, la2 + Math.sin(t * 2 + k) * 0.1, 0, TAU); g.fill();
      });
      g.fillStyle = '#62dcb4';
      g.beginPath(); g.arc(1.5, 0, 5.2, 0, TAU); g.fill();
      g.fillStyle = '#ff8ac0';
      g.beginPath(); g.arc(-1, -3.2, 1.5, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.beginPath(); g.ellipse(0, -1.8, 2, 1.1, 0, 0, TAU); g.fill();
      break;
    }
    case 'voltari': {
      g.globalCompositeOperation = 'lighter';
      const hg = g.createRadialGradient(2, 0, 0, 2, 0, 8);
      hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.4, '#fff3a0'); hg.addColorStop(1, 'rgba(255,210,60,0)');
      g.fillStyle = hg; g.beginPath(); g.arc(2, 0, 8, 0, TAU); g.fill();
      if (Math.sin(t * 9 + L.seed) > 0.6) {
        g.strokeStyle = 'rgba(255,255,200,0.9)'; g.lineWidth = 0.8;
        g.beginPath(); let a = Math.random() * TAU; g.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
        for (let k = 0; k < 3; k++) { a += rand(-0.6, 0.6); g.lineTo(Math.cos(a) * (8 + k * 2), Math.sin(a) * (8 + k * 2)); }
        g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
      break;
    }
    case 'golemit': {
      const rr = mulberry32(L.seed + 3);
      g.fillStyle = '#9a7d5e';
      g.beginPath();
      for (let k = 0; k < 6; k++) { const a = k * TAU / 6; const rad = 4.6 + rr() * 1.4; const px = 2 + Math.cos(a) * rad, py = Math.sin(a) * rad; if (k) g.lineTo(px, py); else g.moveTo(px, py); }
      g.closePath(); g.fill();
      g.strokeStyle = '#3d2e22'; g.lineWidth = 1; g.stroke();
      g.save();
      g.strokeStyle = '#ff9a3a'; g.shadowColor = '#ff7a1a'; g.shadowBlur = 5; g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(-3, -1); g.lineTo(0, 1); g.lineTo(2.5, -0.5); g.stroke();
      g.fillStyle = '#ffb050';
      g.fillRect(5, -2.6, 1.6, 1.4); g.fillRect(5, 1.2, 1.6, 1.4);
      g.restore();
      break;
    }
    case 'mechanoid': {
      const hg = g.createLinearGradient(-3, -5, 6, 5);
      hg.addColorStop(0, '#dbe2ea'); hg.addColorStop(1, '#7a8592');
      g.fillStyle = hg;
      g.beginPath(); g.moveTo(-2.5, -4.5); g.lineTo(5, -4.5); g.lineTo(6.5, -3); g.lineTo(6.5, 3); g.lineTo(5, 4.5); g.lineTo(-2.5, 4.5); g.closePath(); g.fill();
      g.strokeStyle = '#2a3038'; g.lineWidth = 0.8; g.stroke();
      g.save();
      const vis = c.side === 'player' ? '#6ff6ff' : '#ff5a5a';
      g.fillStyle = vis; g.shadowColor = vis; g.shadowBlur = 6;
      g.fillRect(4.6, -3.4, 1.8, 6.8);
      g.restore();
      g.strokeStyle = '#3a424c'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(-2.5, 0); g.lineTo(-7, -2); g.stroke();
      if (Math.sin(t * 4 + L.seed) > 0.3) { g.fillStyle = '#ff4040'; g.beginPath(); g.arc(-7, -2, 1.2, 0, TAU); g.fill(); }
      break;
    }
  }
  g.restore();
}

// Porträts für die Oberfläche
const _portraitCache = {};
function crewPortrait(c) {
  if (c._portrait) return c._portrait;
  const R = 2, S = 40;
  const cv = mkCanvas(S * R, S * R), g = cv.getContext('2d');
  g.scale(R, R);
  const col = hexRgb(RACES[c.race].color);
  const bg = g.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  bg.addColorStop(0, rgbS(mixC(col, BLACK, 0.45)));
  bg.addColorStop(1, rgbS(mixC(col, BLACK, 0.85)));
  g.fillStyle = bg; g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, TAU); g.fill();
  g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 1, 0, TAU); g.clip();
  drawCrewSprite(g, c, S / 2, S / 2 + 2, -Math.PI / 2, { t: 1, scale: 1.55 });
  g.restore();
  c._portrait = cv.toDataURL();
  return c._portrait;
}
function racePortrait(race) {
  if (!_portraitCache[race]) {
    const fake = { race, side: 'player', look: { skin: SKINS[1], hair: HAIRS[1], seed: 42 } };
    _portraitCache[race] = crewPortrait(fake);
  }
  return _portraitCache[race];
}
