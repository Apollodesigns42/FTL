'use strict';
// ======================================================================
//  Vektor-Icons (24×24) – im Canvas als Path2D und im HTML als SVG nutzbar
// ======================================================================

function _circ(cx, cy, r, ccw) {
  const s = ccw ? 0 : 1;
  return `M${cx - r} ${cy}A${r} ${r} 0 1 ${s} ${cx + r} ${cy}A${r} ${r} 0 1 ${s} ${cx - r} ${cy}Z`;
}
function _poly(pts) { return 'M' + pts.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'Z'; }
function _rot(pts, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [12 + (x - 12) * c - (y - 12) * s, 12 + (x - 12) * s + (y - 12) * c]);
}
function _gear(n, ro, ri, hole) {
  const pts = [];
  const st = Math.PI * 2 / n;
  for (let k = 0; k < n; k++) {
    const b = k * st;
    for (const [da, r] of [[-0.5, ri], [-0.27, ro], [0.27, ro], [0.5, ri]]) {
      const a = b + da * st;
      pts.push([12 + Math.cos(a) * r, 12 + Math.sin(a) * r]);
    }
  }
  return _poly(pts) + _circ(12, 12, hole, true);
}

const ICON_PATHS = (() => {
  const P = {};
  P.shields = 'M12 1.6L20.6 4.9V11.2C20.6 16.6 17 20.5 12 22.4C7 20.5 3.4 16.6 3.4 11.2V4.9Z' +
    'M12 5L6.5 7.2V11.2C6.5 15 9 18 12 19.4C15 18 17.5 15 17.5 11.2V7.2Z' +
    'M12 7.8L15 9.1V11.4C15 13.6 13.8 15.4 12 16.3C10.2 15.4 9 13.6 9 11.4V9.1Z';
  P.engines = 'M12 1.5C13.2 5.5 18 8 18 14A6 6 0 0 1 6 14C6 10.8 8 9.2 8.6 6.6C10 8.4 10.4 9.8 10.8 10.8C12.2 8.2 12.6 5 12 1.5Z' +
    'M12 12.5C11 14 10 15 10 16.2A2 2 0 0 0 14 16.2C14 15 13 14 12 12.5Z';
  P.weapons = _circ(12, 12, 9.5) + _circ(12, 12, 6.8, true) +
    'M11 1H13V7H11Z M11 17H13V23H11Z M1 11H7V13H1Z M17 11H23V13H17Z' + _circ(12, 12, 1.8);
  const blade = [[11, 11], [10.6, 6], [12.5, 2.4], [16.5, 3.5], [15, 7.5], [13, 11]];
  P.oxygen = _circ(12, 12, 11.2) + _circ(12, 12, 9.8, true) + _circ(12, 12, 2.4) +
    [0, 1, 2].map(i => _poly(_rot(blade, i * Math.PI * 2 / 3))).join('');
  P.medbay = 'M9 3H15V9H21V15H15V21H9V15H3V9H9Z';
  P.teleporter = 'M3 6H14V2.5L20.5 8L14 13.5V10H3Z M21 14V18H10V21.5L3.5 16L10 10.5V14Z';
  P.cloak = 'M4.5 21.5V10A7.5 7.5 0 0 1 19.5 10V21.5L17 19.5L14.5 21.5L12 19.5L9.5 21.5L7 19.5Z' +
    _circ(9.3, 10.5, 1.7, true) + _circ(14.7, 10.5, 1.7, true);
  const spoke = [[11, 3], [13, 3], [13, 12], [11, 12]];
  P.pilot = _circ(12, 12, 10) + _circ(12, 12, 7.6, true) + _circ(12, 12, 2.8) +
    [0, 1, 2].map(i => _poly(_rot(spoke, i * Math.PI * 2 / 3))).join('');
  P.sensors = 'M1 12C4.6 5.2 19.4 5.2 23 12C19.4 18.8 4.6 18.8 1 12Z' + _circ(12, 12, 4.6, true) + _circ(12, 12, 2.3);
  P.reactor = 'M13.5 1.5L4 13.5H11L9.5 22.5L20 9.5H13Z';
  P.scrap = _gear(8, 10.5, 7.6, 3.2);
  P.fuel = 'M7 3H14L19 8V20A2 2 0 0 1 17 22H7A2 2 0 0 1 5 20V5A2 2 0 0 1 7 3Z' +
    'M12 9C10.5 11.5 9.5 12.8 9.5 14.3A2.5 2.5 0 0 0 14.5 14.3C14.5 12.8 13.5 11.5 12 9Z';
  P.missile = 'M12 1.5C14.8 4 15.5 8 15.5 13L18.5 17V21L15.3 18.8H8.7L5.5 21V17L8.5 13C8.5 8 9.2 4 12 1.5Z' + _circ(12, 8.5, 1.6, true);
  P.repair = 'M20.5 6.6A5.6 5.6 0 0 1 13.4 13.2L5.9 20.7A2.1 2.1 0 0 1 2.9 17.7L10.4 10.2A5.6 5.6 0 0 1 17 3.1L13.8 6.3L14.6 9L17.3 9.8Z';
  const sword = [[12, 1.5], [13, 3.5], [13, 15], [15.6, 15], [15.6, 16.6], [13, 16.6], [13, 21], [11, 21], [11, 16.6], [8.4, 16.6], [8.4, 15], [11, 15], [11, 3.5]];
  P.combat = _poly(_rot(sword, 0.72)) + _poly(_rot(sword, -0.72));
  P.bomb = _circ(10.5, 14, 7.2) + 'M13.5 7L16.5 4L18.5 6L15.5 9Z' + _circ(19.5, 3.5, 1.6);
  P.skull = 'M12 2C6.5 2 3 5.8 3 10.5C3 13.5 4.6 15.6 7 16.8V20.5C7 21.3 7.7 22 8.5 22H15.5C16.3 22 17 21.3 17 20.5V16.8C19.4 15.6 21 13.5 21 10.5C21 5.8 17.5 2 12 2Z' +
    _circ(8.5, 11, 2.4) + _circ(15.5, 11, 2.4);
  P.store = 'M5 8H19L18 21H6Z M8.5 8V6.5A3.5 3.5 0 0 1 15.5 6.5V8H14V6.5A2 2 0 0 0 10 6.5V8Z';
  P.exit = 'M3 10H14V5L21.5 12L14 19V14H3Z';
  P.hull = 'M12 1.8L21 7V17L12 22.2L3 17V7Z';
  P.laser = 'M3 9H14V11H3Z M6 13.5H19V15.5H6Z M10 4.5H21V6.5H10Z M2 18H10V20H2Z';
  P.ion = _circ(12, 12, 4.8) + _circ(12, 12, 10.5) + _circ(12, 12, 8.6, true);
  P.beam = 'M2 7H7V17H2Z M7 10.6H22V13.4H7Z';
  P.flak = _circ(6, 7, 2.3) + _circ(16, 5, 2.1) + _circ(18.5, 14, 2.5) + _circ(9, 17, 2.3) + _circ(12, 11, 1.9) + _circ(4, 13, 1.4);
  P.crew = _circ(12, 7, 4.5) + 'M3.5 21.5C3.5 15.5 7.5 13 12 13C16.5 13 20.5 15.5 20.5 21.5Z';
  P.evade = 'M3 18C8 18 9 6 15 6V2.5L21.5 8L15 13.5V10C11 10 11 22 3 22Z';
  P.oxygenDrop = 'M12 2C9 7 6 10.5 6 14.5A6 6 0 0 0 18 14.5C18 10.5 15 7 12 2Z';
  P.doors = 'M5 2H19V22H5Z M7.5 4.5V19.5H16.5V4.5Z M8.5 5.5H11.5V18.5H8.5Z M12.5 5.5H15.5V18.5H12.5Z';
  P.flag = 'M5 2H7V22H5Z M7 3H19L16 7.5L19 12H7Z';
  P.event = 'M8.5 8.5A3.5 3.5 0 1 1 13.5 11.7C12.6 12.2 12.3 12.8 12.3 13.9V15H10.7V13.6C10.7 12 11.4 11 12.6 10.3A2 2 0 1 0 10 8.5Z' + _circ(11.5, 18.5, 1.3);
  return P;
})();
const ICON_P2D = {};
function iconPath(name) {
  if (!ICON_P2D[name]) ICON_P2D[name] = new Path2D(ICON_PATHS[name] || ICON_PATHS.event);
  return ICON_P2D[name];
}
function drawIcon(g, name, x, y, size, color) {
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.scale(size / 24, size / 24);
  g.fillStyle = color;
  g.fill(iconPath(name));
  g.restore();
}
function icon(name, cls) {
  return `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON_PATHS[name] || ICON_PATHS.event}"/></svg>`;
}
const SKILL_ICON = { pilot: 'pilot', engines: 'engines', weapons: 'weapons', shields: 'shields', repair: 'repair', combat: 'combat' };
const WTYPE_ICON = { laser: 'laser', ion: 'ion', missile: 'missile', beam: 'beam', flak: 'flak' };
