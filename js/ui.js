'use strict';
// ======================================================================
//  Benutzeroberfläche: HUD, Dialoge, Laden, Werft, Karte, Menüs
// ======================================================================

const $ = id => document.getElementById(id);
let uiTimer = 0;

function initUi() {
  const hud = $('hud');
  hud.addEventListener('contextmenu', e => e.preventDefault());
  hud.addEventListener('pointerdown', ev => {
    const el = ev.target.closest('[data-act]');
    if (!el || game.mode !== 'play') return;
    Sfx.unlock();
    ev.preventDefault();
    const act = el.dataset.act;
    if (game.modal && act !== 'cmd') return;
    if (act === 'sys') {
      const k = el.dataset.k;
      const ok = ev.button === 2 || ev.shiftKey ? game.player.removePower(k) : game.player.addPower(k);
      if (ok) Sfx.play('click');
    } else if (act === 'wpn') uiWeaponClick(+el.dataset.i, ev.button);
    else if (act === 'crew') {
      const c = game.crew.find(x => x.id === +el.dataset.id);
      if (!c) return;
      if (ev.shiftKey) game.selected = game.selected.includes(c) ? game.selected.filter(s => s !== c) : [...game.selected, c];
      else game.selected = [c];
    } else if (act === 'cmd') uiCommand(el.dataset.cmd);
    uiRefresh();
  });
  $('modal').addEventListener('click', ev => {
    const el = ev.target.closest('[data-choice]');
    if (el && game.modal && game.modal.choices) {
      const ch = game.modal.choices[+el.dataset.choice];
      if (ch && !ch.disabled) { Sfx.play('click'); ch.fn(); }
      return;
    }
    const b = ev.target.closest('[data-m]');
    if (b && game.modal && game.modal.onAction) game.modal.onAction(b.dataset.m, b);
  });
  $('screen').addEventListener('click', ev => {
    const b = ev.target.closest('[data-s]');
    if (b && screenHandler) { Sfx.unlock(); Sfx.play('click'); screenHandler(b.dataset.s, b); }
  });
  window.addEventListener('keydown', ev => {
    if (!game.modal || !game.modal.choices) return;
    const n = parseInt(ev.key, 10);
    if (n >= 1 && n <= game.modal.choices.length) {
      const ch = game.modal.choices[n - 1];
      if (ch && !ch.disabled) ch.fn();
    }
  });
}

function uiCommand(cmd) {
  const p = game.player;
  switch (cmd) {
    case 'jump': uiJump(); break;
    case 'upgrade': openUpgrade(); break;
    case 'store': if (game.atStore && !game.inCombat) openStore(game.atStore); break;
    case 'pause': if (!game.modal) game.paused = !game.paused; break;
    case 'speed': game.speed = game.speed === 1 ? 2 : 1; break;
    case 'mute': Sfx.muted = !Sfx.muted; break;
    case 'menu': confirmAbandon(); break;
    case 'cloak': toggleCloak(); break;
    case 'tele': uiTeleport(); break;
    case 'recall': teleportBack(false); break;
    case 'savepost':
      for (const c of playerCrew()) if (c.ship === p) c.station = { room: c.droom, slot: c.dslot };
      game.toast('Posten gespeichert.', 'good'); break;
    case 'gopost':
      for (const c of playerCrew()) if (c.ship === p && c.station) moveCrew(c, c.station.room, true);
      break;
    case 'help': showHelp(true); break;
  }
}

function uiWeaponClick(i, button) {
  const p = game.player;
  const w = p.weapons[i];
  if (!w) return;
  if (button === 2) { if (w.powered) p.toggleWeapon(i); if (game.targeting === i) game.targeting = null; return; }
  if (!w.powered) { if (p.toggleWeapon(i)) Sfx.play('click'); return; }
  if (game.targeting === i) { w.target = null; game.targeting = null; return; }
  if (!game.inCombat) { game.toast('Kein Ziel in Reichweite.', ''); return; }
  game.targeting = i;
  game.teleMode = false;
}

function uiTeleport() {
  const p = game.player;
  if (!p.has('teleporter') || !game.inCombat) return;
  if (p.teleCd > 0) { game.toast('Teleporter lädt noch.', 'bad'); return; }
  if (p.eff('teleporter') <= 0) { game.toast('Teleporter hat keine Energie.', 'bad'); return; }
  game.teleMode = !game.teleMode;
  game.targeting = null;
  if (game.teleMode) game.toast('Wähle einen Raum auf dem Feindschiff.', '');
}

function confirmAbandon() {
  showEvent({
    title: 'Flug abbrechen?', text: 'Willst du den aktuellen Flug aufgeben? Du erhältst den bisher verdienten Sternenstaub.',
    choices: [
      { t: 'Flug aufgeben', fn: () => { closeModal(); gameOver(false, 'Ihr habt den Flug abgebrochen.'); } },
      { t: 'Weiterspielen', fn: closeModal },
    ], closable: true,
  });
}

// ---------- Toasts ----------
function uiToast(msg, type) {
  const box = $('toasts');
  if (!box) return;
  const d = document.createElement('div');
  d.className = 'toast ' + (type || '');
  d.textContent = msg;
  box.appendChild(d);
  while (box.children.length > 5) box.removeChild(box.firstChild);
  setTimeout(() => d.classList.add('fade'), 3200);
  setTimeout(() => d.remove(), 4000);
}

// ---------- HUD ----------
function uiBuildHud() {
  $('hud').classList.remove('hidden');
  uiRefresh();
}

function uiTick(dt) {
  uiTimer -= dt;
  if (uiTimer > 0) return;
  uiTimer = 0.1;
  if (game.mode === 'play') uiRefresh();
}

function pips(n, max, cls) {
  let s = '';
  for (let i = 0; i < max; i++) s += `<span class="pip ${i < n ? cls : ''}"></span>`;
  return s;
}

function uiRefresh() {
  const p = game.player;
  if (!p) return;
  const sec = SECTORS[game.sector - 1];
  // Obere Leiste
  const hullPct = p.hull / p.maxHull;
  let hullSeg = '';
  for (let i = 0; i < p.maxHull; i++) hullSeg += `<span class="hseg ${i < p.hull ? (hullPct > 0.5 ? 'g' : hullPct > 0.25 ? 'y' : 'r') : ''}"></span>`;
  const free = p.free();
  $('topbar').innerHTML = `
    <div class="tb-block">
      <div class="lbl">RUMPF ${p.hull}/${p.maxHull}</div>
      <div class="hull">${hullSeg}</div>
      <div class="sub">🛡️ ${pips(p.shieldLayers, p.maxShieldLayers(), 'sh')}
        <span class="sep">|</span> Ausweichen <b>${p.evasion()}%</b>
        <span class="sep">|</span> O₂ <b class="${p.oxygen < 30 ? 'bad' : ''}">${Math.round(p.oxygen)}%</b>
        ${p.cloakT > 0 ? '<span class="sep">|</span><b class="cl">GETARNT</b>' : ''}
      </div>
    </div>
    <div class="tb-res">
      <span title="Schrott">⚙ <b>${game.scrap}</b></span>
      <span title="Treibstoff" class="${game.fuel <= 3 ? 'bad' : ''}">⛽ <b>${game.fuel}</b></span>
      <span title="Raketen">🚀 <b>${game.missiles}</b></span>
    </div>
    <div class="tb-sector">Sektor ${game.sector}/${SECTORS.length}<br><small>${esc(sec.name)}</small></div>
    <div class="tb-btns">
      <button data-act="cmd" data-cmd="jump" class="${p.ftl >= 1 || !game.inCombat ? 'hl' : ''}">${game.inCombat ? `FTL ${Math.floor(p.ftl * 100)}%` : 'Springen'} <kbd>J</kbd></button>
      <button data-act="cmd" data-cmd="upgrade" ${game.inCombat ? 'disabled' : ''}>Schiff <kbd>U</kbd></button>
      ${game.atStore && !game.inCombat ? '<button data-act="cmd" data-cmd="store" class="hl2">Laden</button>' : ''}
      <button data-act="cmd" data-cmd="pause" title="Pause (Leertaste)">${game.paused ? '▶' : '⏸'}</button>
      <button data-act="cmd" data-cmd="speed" title="Geschwindigkeit (F)">${game.speed}×</button>
      <button data-act="cmd" data-cmd="mute" title="Ton">${Sfx.muted ? '🔇' : '🔊'}</button>
      <button data-act="cmd" data-cmd="help" title="Anleitung">?</button>
      <button data-act="cmd" data-cmd="menu" title="Flug abbrechen">☰</button>
    </div>`;

  // Crew
  const ACT = { man: 'besetzt Station', repair: 'repariert', fire: 'löscht Feuer', breach: 'flickt Bresche', fight: 'kämpft', sabotage: 'sabotiert', walk: 'unterwegs', idle: 'bereit' };
  let ch = '<div class="ptitle">CREW</div>';
  for (const c of playerCrew()) {
    const sel = game.selected.includes(c);
    const sk = Object.keys(SKILLS).map(k => {
      const l = c.skill(k);
      return l ? `<span class="sk l${l}" title="${SKILLS[k].name} Stufe ${l}">${SKILLS[k].icon}</span>` : '';
    }).join('');
    const away = c.ship !== p ? '<span class="away">FEINDSCHIFF</span>' : '';
    ch += `<div class="crew ${sel ? 'sel' : ''}" data-act="crew" data-id="${c.id}" title="${esc(c.R.desc)}">
      <span class="dot" style="background:${c.R.color}"></span>
      <div class="cinfo"><div class="cname">${esc(c.name)} <small>${c.R.name}</small> ${away}</div>
      <div class="hpbar"><i style="width:${c.hp / c.maxHp * 100}%;background:${c.hp / c.maxHp > 0.4 ? '#4c4' : '#e33'}"></i></div>
      <div class="cact">${ACT[c.action] || ''} ${sk}</div></div></div>`;
  }
  ch += `<div class="crewbtns"><button data-act="cmd" data-cmd="savepost">Posten speichern</button><button data-act="cmd" data-cmd="gopost">Auf Posten</button></div>`;
  $('crewpanel').innerHTML = ch;

  // Gegner
  const e = game.enemy;
  if (e && !e.dead) {
    const sens = p.eff('sensors');
    let sys = '';
    for (const k of SYS_ORDER) {
      const s = e.systems[k];
      if (!s) continue;
      const st = s.damage >= s.level ? 'dead' : s.damage > 0 ? 'dmg' : s.ion > 0 ? 'ion' : '';
      sys += `<span class="esys ${st}" title="${SYSTEMS[k].name}: ${s.level - s.damage}/${s.level}">${SYSTEMS[k].icon}<small>${s.level - s.damage}</small></span>`;
    }
    let wp = '';
    if (sens >= 2) {
      wp = '<div class="ewp">' + e.weapons.map(w => `<div class="ew"><span>${WEAPONS[w.key].name}</span><div class="chg"><i style="width:${w.charge / WEAPONS[w.key].charge * 100}%"></i></div></div>`).join('') + '</div>';
    }
    const ehp = e.hull / e.maxHull;
    $('enemypanel').innerHTML = `<div class="ename">${esc(e.name)}${e.boss ? ` – Phase ${e.phase}` : ''}</div>
      <div class="ehull"><i style="width:${ehp * 100}%"></i><span>${e.hull}/${e.maxHull}</span></div>
      <div class="sub">🛡️ ${pips(e.shieldLayers, e.maxShieldLayers(), 'sh')} <span class="sep">|</span> Ausweichen <b>${e.evasion()}%</b>
      ${e.cloakT > 0 ? ' <span class="sep">|</span> <b class="cl">GETARNT</b>' : ''}</div>
      ${e.fleeing ? `<div class="flee">FTL lädt: ${Math.floor(e.ftl * 100)}%<div class="chg"><i style="width:${e.ftl * 100}%"></i></div></div>` : ''}
      <div class="esyslist">${sys}</div>${wp}`;
    $('enemypanel').classList.remove('hidden');
  } else $('enemypanel').classList.add('hidden');

  // Systeme
  let sh = `<div class="reactor" title="Reaktor: freie Energie"><div class="bars">`;
  for (let i = p.reactor - 1; i >= 0; i--) sh += `<span class="bar ${i < free ? 'free' : 'usedr'}"></span>`;
  sh += `</div><div class="sicon">⚡</div><div class="slbl">${free}/${p.reactor}</div></div>`;
  for (const k of SYS_ORDER) {
    const s = p.systems[k];
    if (!s) continue;
    const L = s.level, D = s.damage, I = s.ion;
    const E = p.eff(k), B = SYSTEMS[k].powered ? Math.min(p.bonus(k), E) : 0;
    const usable = Math.max(0, L - D - I);
    let bars = '';
    for (let i = L - 1; i >= 0; i--) {
      let cls;
      if (i < E) cls = SYSTEMS[k].powered ? (i >= E - B ? 'bonus' : 'on') : 'on';
      else if (i < usable) cls = 'off';
      else if (i < usable + I) cls = 'ion';
      else cls = 'dmg';
      bars += `<span class="bar ${cls}"></span>`;
    }
    const manned = p.manning[k] ? '<span class="mann" title="besetzt">●</span>' : '';
    const clickable = SYSTEMS[k].powered && k !== 'weapons';
    sh += `<div class="sys ${clickable ? 'click' : ''} ${!SYSTEMS[k].powered ? 'subsys' : ''}" ${clickable ? `data-act="sys" data-k="${k}"` : ''}
      title="${SYSTEMS[k].name} (Stufe ${L})${clickable ? '\nLinksklick: +Energie · Rechtsklick: −Energie' : ''}\n${SYSTEMS[k].desc}">
      <div class="bars">${bars}</div><div class="sicon">${SYSTEMS[k].icon}${manned}</div></div>`;
  }
  $('syspanel').innerHTML = sh;

  // Waffen
  let wh = '';
  for (let i = 0; i < p.weaponSlots; i++) {
    const w = p.weapons[i];
    if (!w) { wh += '<div class="wpn empty">leerer Slot</div>'; continue; }
    const def = WEAPONS[w.key];
    const f = w.charge / def.charge;
    const tname = w.target != null && game.enemy ? (game.enemy.rooms[w.target].sys ? SYSTEMS[game.enemy.rooms[w.target].sys].name : 'Raum') : '';
    wh += `<div class="wpn ${w.powered ? 'on' : ''} ${f >= 1 && w.powered ? 'ready' : ''} ${game.targeting === i ? 'tgt' : ''}" data-act="wpn" data-i="${i}"
      title="${esc(weaponInfo(w.key))}\nLinksklick: Energie an / Ziel wählen · Rechtsklick: Energie aus">
      <div class="wtop"><span class="wkey">${i + 1}</span> ${esc(def.name)} <span class="wpow">${pips(w.powered ? def.power : 0, def.power, 'pw')}</span></div>
      <div class="chg"><i style="width:${f * 100}%"></i></div>
      <div class="wst">${!w.powered ? 'aus' : game.targeting === i ? 'Ziel wählen…' : tname ? '🎯 ' + tname : (game.inCombat ? 'kein Ziel' : 'bereit')}${def.type === 'missile' ? ' · 🚀' : ''}</div></div>`;
  }
  $('weaponpanel').innerHTML = wh;

  // Aktionen
  let ah = '';
  if (p.has('cloak')) {
    const lbl = p.cloakT > 0 ? `Getarnt ${p.cloakT.toFixed(1)}s` : p.cloakCd > 0 ? `Lädt ${Math.ceil(p.cloakCd)}s` : 'Tarnen <kbd>C</kbd>';
    ah += `<button data-act="cmd" data-cmd="cloak" ${!game.inCombat || p.cloakT > 0 || p.cloakCd > 0 || p.eff('cloak') <= 0 ? 'disabled' : ''}>◌ ${lbl}</button>`;
  }
  if (p.has('teleporter')) {
    const away = playerCrew().some(c => c.ship !== p);
    const cd = p.teleCd > 0 ? ` (${Math.ceil(p.teleCd)}s)` : '';
    ah += `<button data-act="cmd" data-cmd="tele" class="${game.teleMode ? 'hl' : ''}" ${!game.inCombat || p.teleCd > 0 ? 'disabled' : ''}>⇄ Entern${cd} <kbd>T</kbd></button>`;
    if (away) ah += `<button data-act="cmd" data-cmd="recall" ${p.teleCd > 0 ? 'disabled' : ''}>⇄ Zurückholen${cd}</button>`;
  }
  if (game.inCombat) {
    if (!p.pilotOk()) ah += '<div class="warn">⚠ Cockpit unbesetzt – kein Ausweichen, kein FTL!</div>';
    ah += `<div class="ftl">FTL-Antrieb<div class="chg"><i style="width:${p.ftl * 100}%"></i></div></div>`;
  }
  const intruders = game.crew.some(c => c.side === 'enemy' && c.ship === p);
  if (intruders) ah += '<div class="warn">⚠ Eindringlinge an Bord!</div>';
  if (p.rooms.some(r => r.fire > 0)) ah += '<div class="warn">🔥 Feuer an Bord!</div>';
  if (p.rooms.some(r => r.breach > 0)) ah += '<div class="warn">💨 Hüllenbresche!</div>';
  $('actionpanel').innerHTML = ah;
}

// ---------- Dialoge ----------
function showEvent(opts) {
  game.modal = { kind: 'event', choices: opts.choices, closable: !!opts.closable };
  const html = `<h2>${esc(opts.title || '')}</h2><div class="etext">${esc(opts.text || '').replace(/\n/g, '<br>')}</div>
    <div class="choices">${opts.choices.map((c, i) => `<button data-choice="${i}" class="choice ${c.special ? 'special' : ''}" ${c.disabled ? 'disabled' : ''}><span class="cn">${i + 1}.</span> ${esc(c.t)}</button>`).join('')}</div>`;
  openModal(html, '');
}

function openModal(html, cls) {
  const m = $('modal');
  m.className = '';
  m.innerHTML = `<div class="box ${cls || ''}">${html}</div>`;
}

function showPanel(html, opts) {
  game.modal = { kind: opts.kind, closable: true, onAction: opts.onAction };
  openModal(html + `<div class="pclose"><button data-m="close">Schließen</button></div>`, 'wide ' + (opts.cls || ''));
}

function closeModal() {
  game.modal = null;
  $('modal').className = 'hidden';
  $('modal').innerHTML = '';
}

// ---------- Sternenkarte ----------
function uiJump() {
  if (game.mode !== 'play' || game.modal || game.jumping) return;
  renderMap();
}

function renderMap() {
  const m = game.map;
  const cur = currentNode();
  const p = game.player;
  const inCombat = game.inCombat;
  const ready = !inCombat || p.ftl >= 1;
  let svg = `<svg viewBox="0 0 ${MAP_W} ${MAP_H}" class="map">`;
  svg += `<defs><linearGradient id="fg" x1="0" x2="1"><stop offset="0" stop-color="#ff2a2a" stop-opacity="0.45"/><stop offset="1" stop-color="#ff2a2a" stop-opacity="0.12"/></linearGradient></defs>`;
  if (m.frontX > 0) svg += `<rect x="0" y="0" width="${Math.min(MAP_W, m.frontX)}" height="${MAP_H}" fill="url(#fg)"/><line x1="${m.frontX}" y1="0" x2="${m.frontX}" y2="${MAP_H}" stroke="#ff4040" stroke-dasharray="6 4"/>`;
  const nextFront = m.frontX + FRONT_STEP;
  svg += `<line x1="${nextFront}" y1="0" x2="${nextFront}" y2="${MAP_H}" stroke="#ff4040" stroke-opacity="0.35" stroke-dasharray="2 6"/>`;
  const drawn = new Set();
  for (const n of m.nodes) for (const l of n.links) {
    const key = Math.min(n.id, l) + '-' + Math.max(n.id, l);
    if (drawn.has(key)) continue;
    drawn.add(key);
    const o = m.nodes[l];
    const active = (n.id === cur.id || l === cur.id);
    svg += `<line x1="${n.x}" y1="${n.y}" x2="${o.x}" y2="${o.y}" class="${active ? 'lk act' : 'lk'}"/>`;
  }
  const ICON = { store: '🏪', exit: 'EXIT', boss: '☠', combat: '⚔', event: '?', empty: '·' };
  for (const n of m.nodes) {
    const reach = cur.links.includes(n.id) && game.fuel > 0 && ready;
    const seen = canSeeNode(n);
    const behind = n.x < m.frontX;
    let label = '';
    if (n.type === 'store' || n.type === 'exit' || n.type === 'boss') label = ICON[n.type];
    else if (seen && !n.visited) label = ICON[n.type];
    const cls = ['node', n.visited ? 'vis' : '', reach ? 'reach' : '', n.id === cur.id ? 'cur' : '', behind ? 'behind' : '', n.type].join(' ');
    svg += `<g class="${cls}" ${reach ? `data-m="jump" data-id="${n.id}"` : ''}>
      <circle cx="${n.x}" cy="${n.y}" r="${n.type === 'exit' || n.type === 'boss' ? 15 : 11}"/>
      <text x="${n.x}" y="${n.y + 4}">${label}</text></g>`;
    if (n.id === cur.id) svg += `<circle cx="${n.x}" cy="${n.y}" r="19" class="curring"/>`;
  }
  svg += '</svg>';
  const away = playerCrew().filter(c => c.ship !== p).length;
  let warn = '';
  if (inCombat && !ready) warn = '<div class="warn">FTL-Antrieb lädt noch – ihr könnt erst springen, wenn er voll geladen ist.</div>';
  if (inCombat && ready) warn = '<div class="warn">Flucht aus dem Kampf möglich.</div>';
  if (away && inCombat) warn += `<div class="warn">Achtung: ${away} Crewmitglied(er) auf dem Feindschiff würden zurückgelassen!</div>`;
  if (game.fuel <= 0) warn += '<div class="warn">Kein Treibstoff! Ihr könnt ein Notsignal senden und auf Hilfe hoffen.</div>';
  const atExit = cur.type === 'exit' && !inCombat;
  const html = `<h2>Sternenkarte – ${esc(SECTORS[game.sector - 1].name)}</h2>
    <div class="maphead">⛽ Treibstoff: <b>${game.fuel}</b> · Jeder Sprung kostet 1 Treibstoff. Die rote Zone ist die heranrückende Hegemonie-Flotte (gestrichelt: nach dem nächsten Sprung).</div>
    ${warn}${svg}
    <div class="legend">⚔ Gegner · ? Ereignis · 🏪 Laden · EXIT Sektorausgang · ☠ Flaggschiff · Unbekannte Leuchtfeuer sind leer dargestellt (Sensoren 3 / Fernscanner zeigen sie).</div>
    <div class="mapbtns">${atExit ? '<button data-m="next" class="hl">Nächster Sektor (1 ⛽)</button>' : ''}
    ${game.fuel <= 0 && !inCombat ? '<button data-m="drift">Notsignal senden</button>' : ''}</div>`;
  showPanel(html, {
    kind: 'map', cls: 'mapbox',
    onAction: (a, el) => {
      if (a === 'close') closeModal();
      else if (a === 'jump') jumpTo(+el.dataset.id);
      else if (a === 'next') nextSector();
      else if (a === 'drift') driftForHelp();
    },
  });
}

// ---------- Laden ----------
function genStore() {
  const tierMax = Math.min(3, 1 + Math.floor((game.sector + 1) / 2));
  const wpool = Object.keys(WEAPONS).filter(k => WEAPONS[k].tier <= tierMax);
  const weapons = shuffle(wpool).slice(0, 3);
  const races = unlockedRaces();
  const crew = [pick(races), pick(races)].slice(0, randInt(1, 2));
  const sysOpts = ['medbay', 'teleporter', 'cloak', 'oxygen'].filter(k => !game.player.has(k));
  const systems = shuffle(sysOpts).slice(0, 2);
  const mods = shuffle(Object.keys(MODULES).filter(k => !game.modules.includes(k))).slice(0, 2);
  return { weapons, crew, systems, mods, sold: {} };
}

function openStore(node) {
  if (!node.store) node.store = genStore();
  const st = node.store;
  const pm = priceMult();
  const price = n => Math.max(1, Math.round(n * pm));
  const p = game.player;
  const render = () => {
    const btn = (id, cost, label, disabled) => `<button data-m="buy" data-id="${id}" ${disabled || game.scrap < cost ? 'disabled' : ''}>${label} – ${cost} ⚙</button>`;
    let h = `<h2>Handelsposten</h2><div class="maphead">⚙ Schrott: <b>${game.scrap}</b> · ⛽ ${game.fuel} · 🚀 ${game.missiles} · Rumpf ${p.hull}/${p.maxHull}</div><div class="store">`;
    h += `<div class="scol"><h3>Vorräte</h3>
      ${btn('fuel', price(3), '+1 Treibstoff')}
      ${btn('fuel5', price(14), '+5 Treibstoff')}
      ${btn('missile', price(6), '+1 Rakete')}
      ${btn('missile4', price(22), '+4 Raketen')}
      ${btn('hull', price(2), '+1 Rumpf', p.hull >= p.maxHull)}
      ${btn('hull5', price(9), '+5 Rumpf', p.hull >= p.maxHull)}
      <h3>Systeme</h3>`;
    for (const k of st.systems) {
      const id = 'sys:' + k;
      h += st.sold[id] || p.has(k) ? `<div class="sold">${SYSTEMS[k].name} – installiert</div>`
        : `<div class="item"><b>${SYSTEMS[k].icon} ${SYSTEMS[k].name}</b><small>${SYSTEMS[k].desc}</small>${btn(id, price(SYSTEMS[k].install || 50), 'Installieren')}</div>`;
    }
    if (!st.systems.length) h += '<small>Keine Systeme im Angebot.</small>';
    h += '</div><div class="scol"><h3>Waffen</h3>';
    for (const k of st.weapons) {
      const id = 'wpn:' + k;
      h += st.sold[id] ? `<div class="sold">${WEAPONS[k].name} – verkauft</div>`
        : `<div class="item"><b>${WEAPONS[k].name}</b><small>${weaponInfo(k)}</small>${btn(id, price(WEAPONS[k].price), 'Kaufen', p.weapons.length >= p.weaponSlots && game.cargo.length >= MAX_CARGO)}</div>`;
    }
    h += '<h3>Verkaufen</h3>';
    const sellable = [...p.weapons.map((w, i) => ({ k: w.key, src: 'eq', i })), ...game.cargo.map((k, i) => ({ k, src: 'cargo', i }))];
    if (!sellable.length) h += '<small>Nichts zu verkaufen.</small>';
    for (const s of sellable) h += `<button data-m="sell" data-src="${s.src}" data-i="${s.i}">${WEAPONS[s.k].name}${s.src === 'cargo' ? ' (Fracht)' : ''} verkaufen +${Math.round(WEAPONS[s.k].price / 2)} ⚙</button>`;
    h += '</div><div class="scol"><h3>Crew</h3>';
    st.crew.forEach((r, i) => {
      const id = 'crew:' + i;
      h += st.sold[id] ? `<div class="sold">${RACES[r].name} – angeheuert</div>`
        : `<div class="item"><b><span class="dot" style="background:${RACES[r].color}"></span> ${RACES[r].name}</b><small>${RACES[r].desc}</small>${btn(id, price(RACES[r].price), 'Anheuern', playerCrew().length >= MAX_CREW)}</div>`;
    });
    h += '<h3>Module</h3>';
    for (const k of st.mods) {
      const id = 'mod:' + k;
      h += st.sold[id] || game.modules.includes(k) ? `<div class="sold">${MODULES[k].name} – gekauft</div>`
        : `<div class="item"><b>${MODULES[k].name}</b><small>${MODULES[k].desc}</small>${btn(id, price(MODULES[k].price), 'Kaufen', game.modules.length >= MAX_MODULES)}</div>`;
    }
    h += `<small>Module: ${game.modules.length}/${MAX_MODULES}</small></div></div>`;
    showPanel(h, { kind: 'store', onAction });
  };
  const onAction = (a, el) => {
    if (a === 'close') { closeModal(); return; }
    if (a === 'sell') {
      const i = +el.dataset.i;
      let key;
      if (el.dataset.src === 'cargo') key = game.cargo.splice(i, 1)[0];
      else { key = p.weapons.splice(i, 1)[0].key; p.clampPower(); }
      game.scrap += Math.round(WEAPONS[key].price / 2);
      Sfx.play('buy');
      render();
      return;
    }
    if (a !== 'buy') return;
    const id = el.dataset.id;
    const [type, key] = id.split(':');
    let cost = 0;
    const simple = { fuel: 3, fuel5: 14, missile: 6, missile4: 22, hull: 2, hull5: 9 };
    if (simple[type]) cost = price(simple[type]);
    else if (type === 'sys') cost = price(SYSTEMS[key].install || 50);
    else if (type === 'wpn') cost = price(WEAPONS[key].price);
    else if (type === 'crew') cost = price(RACES[st.crew[+key]].price);
    else if (type === 'mod') cost = price(MODULES[key].price);
    if (game.scrap < cost) return;
    let ok = true;
    switch (type) {
      case 'fuel': game.fuel++; break;
      case 'fuel5': game.fuel += 5; break;
      case 'missile': game.missiles++; break;
      case 'missile4': game.missiles += 4; break;
      case 'hull': p.hull = Math.min(p.maxHull, p.hull + 1); break;
      case 'hull5': p.hull = Math.min(p.maxHull, p.hull + 5); break;
      case 'sys': ok = p.installSystem(key, 1); break;
      case 'wpn': giveWeapon(key); break;
      case 'crew': ok = !!addPlayerCrew(st.crew[+key]); break;
      case 'mod': game.modules.push(key); break;
    }
    if (!ok) return;
    if (!simple[type]) st.sold[id] = true;
    game.scrap -= cost;
    Sfx.play('buy');
    render();
  };
  render();
}

// ---------- Werft / Schiffsansicht ----------
let upgradeTab = 'sys';
function openUpgrade() {
  if (game.mode !== 'play' || game.modal) return;
  if (game.inCombat) { game.toast('Nicht während eines Kampfes.', 'bad'); return; }
  const p = game.player;
  const render = () => {
    let h = `<h2>${esc(p.name)} <small>${esc(PLAYER_SHIPS[game.shipKey].cls)}</small></h2>
      <div class="maphead">⚙ Schrott: <b>${game.scrap}</b></div>
      <div class="tabs">
        <button data-m="tab" data-t="sys" class="${upgradeTab === 'sys' ? 'hl' : ''}">Systeme</button>
        <button data-m="tab" data-t="crew" class="${upgradeTab === 'crew' ? 'hl' : ''}">Crew</button>
        <button data-m="tab" data-t="wpn" class="${upgradeTab === 'wpn' ? 'hl' : ''}">Waffen & Module</button>
      </div>`;
    if (upgradeTab === 'sys') {
      const rc = reactorCost(p.reactor);
      h += `<div class="uprow"><div class="uname">⚡ Reaktor</div><div class="ubars">${pips(p.reactor, Math.max(p.reactor, 10), 'on')}</div>
        <button data-m="reactor" ${game.scrap < rc || p.reactor >= 25 ? 'disabled' : ''}>+1 – ${rc} ⚙</button></div>`;
      for (const k of SYS_ORDER) {
        const s = p.systems[k];
        if (!s) continue;
        const max = SYSTEMS[k].max;
        const c = upgradeCost(k, s.level);
        h += `<div class="uprow"><div class="uname">${SYSTEMS[k].icon} ${SYSTEMS[k].name}<small>${SYSTEMS[k].desc}</small></div>
          <div class="ubars">${pips(s.level, max, 'on')}</div>
          ${s.level >= max ? '<span class="max">MAX</span>' : `<button data-m="up" data-k="${k}" ${game.scrap < c ? 'disabled' : ''}>Stufe ${s.level + 1} – ${c} ⚙</button>`}</div>`;
      }
      const missing = SYS_ORDER.filter(k => !p.has(k));
      if (missing.length) h += `<small class="note">Nicht installiert: ${missing.map(k => SYSTEMS[k].name).join(', ')} – erhältlich in Läden.</small>`;
    } else if (upgradeTab === 'crew') {
      h += '<div class="crewgrid">';
      for (const c of playerCrew()) {
        h += `<div class="ccard"><div class="ch"><span class="dot" style="background:${c.R.color}"></span> <b>${esc(c.name)}</b> <small>${c.R.name}</small>
          <span class="hp">${Math.ceil(c.hp)}/${c.maxHp} HP</span></div><small>${esc(c.R.desc)}</small>
          <div class="skills">${Object.keys(SKILLS).map(k => {
            const th = SKILLS[k].th, xp = c.xp[k];
            return `<div class="skrow"><span>${SKILLS[k].icon} ${SKILLS[k].name}</span><div class="skbar"><i style="width:${xp / th[1] * 100}%"></i><b style="left:${th[0] / th[1] * 100}%"></b></div><span>${c.skill(k)}</span></div>`;
          }).join('')}</div>
          ${playerCrew().length > 1 ? `<button data-m="dismiss" data-id="${c.id}" class="small">Entlassen</button>` : ''}</div>`;
      }
      h += '</div><small class="note">Fertigkeiten steigen durch Benutzung: Stationen besetzen, ausweichen, schießen, reparieren und kämpfen.</small>';
    } else {
      h += '<h3>Ausgerüstete Waffen</h3><div class="wlist">';
      p.weapons.forEach((w, i) => {
        h += `<div class="item"><b>${WEAPONS[w.key].name}</b><small>${weaponInfo(w.key)}</small>
          <button data-m="unequip" data-i="${i}" ${game.cargo.length >= MAX_CARGO ? 'disabled' : ''}>In den Frachtraum</button>
          ${i > 0 ? `<button data-m="left" data-i="${i}" class="small">◀</button>` : ''}</div>`;
      });
      h += `</div><small>Slots: ${p.weapons.length}/${p.weaponSlots}</small><h3>Frachtraum (${game.cargo.length}/${MAX_CARGO})</h3><div class="wlist">`;
      game.cargo.forEach((k, i) => {
        h += `<div class="item"><b>${WEAPONS[k].name}</b><small>${weaponInfo(k)}</small>
          <button data-m="equip" data-i="${i}" ${p.weapons.length >= p.weaponSlots ? 'disabled' : ''}>Ausrüsten</button></div>`;
      });
      if (!game.cargo.length) h += '<small>Leer.</small>';
      h += `</div><h3>Module (${game.modules.length}/${MAX_MODULES})</h3><div class="wlist">`;
      for (const k of game.modules) h += `<div class="item"><b>${MODULES[k].name}</b><small>${MODULES[k].desc}</small></div>`;
      if (!game.modules.length) h += '<small>Keine Module installiert.</small>';
      h += '</div>';
    }
    showPanel(h, { kind: 'upgrade', onAction });
  };
  const onAction = (a, el) => {
    if (a === 'close') { closeModal(); return; }
    if (a === 'tab') upgradeTab = el.dataset.t;
    if (a === 'reactor') {
      const c = reactorCost(p.reactor);
      if (game.scrap >= c) { game.scrap -= c; p.reactor++; Sfx.play('buy'); }
    }
    if (a === 'up') {
      const k = el.dataset.k, s = p.systems[k];
      const c = upgradeCost(k, s.level);
      if (game.scrap >= c && s.level < SYSTEMS[k].max) { game.scrap -= c; s.level++; Sfx.play('buy'); }
    }
    if (a === 'unequip') {
      const w = p.weapons.splice(+el.dataset.i, 1)[0];
      game.cargo.push(w.key);
      p.clampPower();
    }
    if (a === 'equip') {
      const k = game.cargo.splice(+el.dataset.i, 1)[0];
      p.weapons.push(newWeapon(k));
    }
    if (a === 'left') {
      const i = +el.dataset.i;
      [p.weapons[i - 1], p.weapons[i]] = [p.weapons[i], p.weapons[i - 1]];
    }
    if (a === 'dismiss') {
      const c = game.crew.find(x => x.id === +el.dataset.id);
      if (c && playerCrew().length > 1) { c.dead = true; game.crew = game.crew.filter(x => !x.dead); game.selected = []; }
    }
    render();
  };
  render();
}

// ---------- Bildschirme (Menüs) ----------
let screenHandler = null;
function showScreen(html, handler) {
  const s = $('screen');
  if (html == null) { s.className = 'hidden'; s.innerHTML = ''; screenHandler = null; return; }
  s.className = '';
  s.innerHTML = html;
  screenHandler = handler;
}

function showMainMenu() {
  game.mode = 'menu';
  closeModal();
  $('hud').classList.add('hidden');
  game.player = null; game.enemy = null; game.crew = [];
  showScreen(`<div class="menu">
    <h1>STERNENFLUCHT</h1>
    <div class="subtitle">Ein Weltraum-Roguelike</div>
    <div class="dust">✦ ${meta.dust} Sternenstaub</div>
    <button data-s="new" class="big">Neuer Flug</button>
    <button data-s="research" class="big">Forschung & Freischaltungen</button>
    <button data-s="help" class="big">Anleitung</button>
    <button data-s="stats" class="big">Statistik</button>
    <div class="foot">Flüge: ${meta.stats.runs} · Siege: ${meta.stats.wins} · Bester Sektor: ${meta.stats.bestSector}</div>
  </div>`, a => {
    if (a === 'new') showHangar();
    if (a === 'research') showResearch();
    if (a === 'help') showHelp(false);
    if (a === 'stats') showStats();
  });
}

let hangarSel = 'aurora';
function showHangar() {
  if (!meta.ships[hangarSel]) hangarSel = 'aurora';
  let cards = '';
  for (const k in PLAYER_SHIPS) {
    const s = PLAYER_SHIPS[k];
    const un = meta.ships[k];
    const sysl = Object.keys(s.systems).filter(x => s.systems[x] > 0).map(x => `${SYSTEMS[x].icon}${s.systems[x]}`).join(' ');
    cards += `<div class="shipcard ${un ? '' : 'locked'} ${hangarSel === k ? 'sel' : ''}" ${un ? `data-s="sel" data-k="${k}"` : ''}>
      <div class="sname" style="color:${s.color}">${s.name}</div><div class="scls">${s.cls}</div>
      <div class="sdesc">${s.desc}</div>
      <div class="sstat">Rumpf ${s.hull} · Reaktor ${s.reactor} · ⚙${s.scrap} · 🚀${s.missiles}</div>
      <div class="sstat">${sysl}</div>
      <div class="sstat">Waffen: ${s.weapons.map(w => WEAPONS[w].name).join(', ')}</div>
      <div class="sstat">Crew: ${s.crew.map(c => `<span class="dot" style="background:${RACES[c[0]].color}"></span>${RACES[c[0]].name}`).join(' ')}</div>
      ${un ? '' : `<button data-s="buyship" data-k="${k}" ${meta.dust < s.cost ? 'disabled' : ''}>Freischalten – ✦ ${s.cost}</button>`}
    </div>`;
  }
  showScreen(`<div class="menu wide"><h1 class="small">Hangar</h1><div class="dust">✦ ${meta.dust} Sternenstaub</div>
    <div class="shipgrid">${cards}</div>
    <div class="row"><button data-s="back">Zurück</button><button data-s="start" class="big hl">Mit ${PLAYER_SHIPS[hangarSel].name} starten</button></div></div>`, (a, el) => {
    if (a === 'back') showMainMenu();
    if (a === 'sel') { hangarSel = el.dataset.k; showHangar(); }
    if (a === 'buyship') { if (buyShip(el.dataset.k)) { hangarSel = el.dataset.k; Sfx.play('buy'); } showHangar(); }
    if (a === 'start') startRun(hangarSel);
  });
}

function showResearch() {
  let h = `<div class="menu wide"><h1 class="small">Forschung</h1><div class="dust">✦ ${meta.dust} Sternenstaub</div>
    <p class="note">Sternenstaub erhältst du am Ende jedes Fluges – für erreichte Sektoren, zerstörte Schiffe, besiegte Gegner und Sprünge. Forschung gilt dauerhaft für alle zukünftigen Flüge.</p>
    <div class="research">`;
  for (const u of META_UPGRADES) {
    const l = metaLvl(u.id), max = u.cost.length;
    h += `<div class="ritem"><b>${u.name}</b> <span class="rl">${pips(l, max, 'on')}</span><small>${u.desc}</small>
      ${l >= max ? '<span class="max">MAX</span>' : `<button data-s="buy" data-k="${u.id}" ${meta.dust < u.cost[l] ? 'disabled' : ''}>Stufe ${l + 1} – ✦ ${u.cost[l]}</button>`}</div>`;
  }
  h += '</div><h3>Völker freischalten</h3><p class="note">Freigeschaltete Völker können in Läden, Ereignissen und als Zusatz-Rekrut erscheinen.</p><div class="research">';
  for (const r in RACE_UNLOCK_COST) {
    h += `<div class="ritem"><b><span class="dot" style="background:${RACES[r].color}"></span> ${RACES[r].name}</b><small>${RACES[r].desc}</small>
      ${meta.races[r] ? '<span class="max">FREIGESCHALTET</span>' : `<button data-s="race" data-k="${r}" ${meta.dust < RACE_UNLOCK_COST[r] ? 'disabled' : ''}>Freischalten – ✦ ${RACE_UNLOCK_COST[r]}</button>`}</div>`;
  }
  h += `</div><div class="row"><button data-s="back">Zurück</button><button data-s="reset" class="danger">Fortschritt zurücksetzen</button></div></div>`;
  showScreen(h, (a, el) => {
    if (a === 'back') showMainMenu();
    if (a === 'buy') { if (buyMetaUpgrade(el.dataset.k)) Sfx.play('buy'); showResearch(); }
    if (a === 'race') { if (buyRace(el.dataset.k)) Sfx.play('buy'); showResearch(); }
    if (a === 'reset') {
      if (confirm('Wirklich allen dauerhaften Fortschritt löschen?')) { resetMeta(); showResearch(); }
    }
  });
}

function showStats() {
  const s = meta.stats;
  showScreen(`<div class="menu"><h1 class="small">Statistik</h1>
    <div class="stats">
      <div>Flüge gestartet</div><b>${s.runs}</b>
      <div>Siege</div><b>${s.wins}</b>
      <div>Bester Sektor</div><b>${s.bestSector}</b>
      <div>Zerstörte/gekaperte Schiffe</div><b>${s.kills}</b>
      <div>Sternenstaub gesamt</div><b>${s.totalDust}</b>
      <div>Freigeschaltete Schiffe</div><b>${Object.keys(meta.ships).filter(k => meta.ships[k]).length}/${Object.keys(PLAYER_SHIPS).length}</b>
    </div><button data-s="back">Zurück</button></div>`, a => { if (a === 'back') showMainMenu(); });
}

const HELP_HTML = `
  <h3>Ziel</h3><p>Fliehe durch 6 Sektoren vor der Hegemonie-Flotte und zerstöre im letzten Sektor ihr Flaggschiff. Jeder Sprung kostet Treibstoff, und die rote Flottenfront rückt mit jedem Sprung vor – trödle nicht!</p>
  <h3>Steuerung</h3><ul>
    <li><b>Leertaste</b>: Pause (Befehle gehen auch pausiert) · <b>F</b>: doppelte Geschwindigkeit</li>
    <li><b>Crew</b>: Linksklick wählt aus (Shift: mehrere, oder Rahmen ziehen). Dann Links- oder Rechtsklick auf einen Raum, um sie dorthin zu schicken.</li>
    <li><b>Energie</b>: Linksklick auf ein System gibt Reaktorenergie, Rechtsklick (oder Shift) nimmt sie weg.</li>
    <li><b>Waffen</b>: Klick auf eine Waffe schaltet sie ein, weiterer Klick wählt ein Ziel (Raum auf dem Feindschiff). Waffen feuern automatisch, sobald sie geladen sind. Rechtsklick: Waffe aus. Tasten <b>1–4</b>. Shift+Klick auf Ziel: direkt nächste Waffe zielen.</li>
    <li><b>J</b>: Sternenkarte / Springen · <b>U</b>: Schiff aufrüsten · <b>C</b>: Tarnen · <b>T</b>: Entern</li>
  </ul>
  <h3>Kampf</h3><ul>
    <li>Jede Schildschicht blockt einen Laser-, Splitter- oder Ionentreffer. Raketen ignorieren Schilde, Strahlen verlieren pro Schicht 1 Schaden.</li>
    <li>Ionen sperren Systemenergie für einige Sekunden.</li>
    <li>Treffer beschädigen den Rumpf und das System im getroffenen Raum. Crew repariert Systeme, löscht Feuer und flickt Breschen im eigenen Raum automatisch.</li>
    <li>Besetzte Stationen (Cockpit, Antrieb, Waffen, Schilde) geben Boni. Ohne Pilot im Cockpit: kein Ausweichen und kein FTL!</li>
    <li>Tötest du die gesamte feindliche Crew (per Teleporter), kaperst du das Schiff – mit besserer Beute.</li>
    <li>Ist der FTL-Antrieb geladen, kannst du jederzeit aus einem Kampf fliehen.</li>
  </ul>
  <h3>Völker</h3><ul>${Object.values(RACES).map(r => `<li><b style="color:${r.color}">${r.name}</b>: ${r.desc}</li>`).join('')}</ul>
  <h3>Dauerhafter Fortschritt</h3><p>Am Ende jedes Fluges erhältst du Sternenstaub ✦. Damit erforschst du im Hauptmenü dauerhafte Verbesserungen, schaltest neue Schiffe und Völker frei.</p>`;

function showHelp(inGame) {
  if (inGame) {
    showPanel(`<h2>Anleitung</h2><div class="help">${HELP_HTML}</div>`, { kind: 'help', onAction: a => { if (a === 'close') closeModal(); } });
    return;
  }
  showScreen(`<div class="menu wide"><h1 class="small">Anleitung</h1><div class="help">${HELP_HTML}</div><button data-s="back">Zurück</button></div>`,
    a => { if (a === 'back') showMainMenu(); });
}

function showGameOver(win, reason, dust) {
  $('hud').classList.add('hidden');
  const s = game.stats;
  showScreen(`<div class="menu ${win ? 'win' : 'lose'}"><h1 class="small">${win ? 'SIEG!' : 'FLUG BEENDET'}</h1>
    <p>${esc(reason)}</p>
    <div class="stats">
      <div>Schiff</div><b>${esc(game.player ? game.player.name : '')}</b>
      <div>Erreichter Sektor</div><b>${game.sector}</b>
      <div>Sprünge</div><b>${s.jumps}</b>
      <div>Zerstörte Schiffe</div><b>${s.kills}</b>
      <div>Gekaperte Schiffe</div><b>${s.captured}</b>
      <div>Besiegte Feinde</div><b>${s.crewKills}</b>
    </div>
    <div class="dust big">+ ✦ ${dust} Sternenstaub</div>
    <div class="row"><button data-s="menu">Hauptmenü</button><button data-s="research">Forschung</button><button data-s="again" class="hl">Neuer Flug</button></div></div>`, a => {
    if (a === 'menu') showMainMenu();
    if (a === 'research') showResearch();
    if (a === 'again') showHangar();
  });
}
