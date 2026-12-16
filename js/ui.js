'use strict';
// ======================================================================
//  Benutzeroberfläche: HUD, Dialoge, Laden, Werft, Karte, Menüs
// ======================================================================

const $ = id => document.getElementById(id);
let uiTimer = 0;

function initUi() {
  initTips();
  // HUD-Paneele nur neu aufbauen, wenn sich ihr Inhalt wirklich geändert hat (spart Leistung, v. a. auf Handys)
  const ih = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  for (const id of ['topbar', 'crewpanel', 'enemypanel', 'syspanel', 'weaponpanel', 'actionpanel']) {
    Object.defineProperty($(id), 'innerHTML', {
      get() { return ih.get.call(this); },
      set(v) { if (this._last === v) return; this._last = v; ih.set.call(this, v); },
    });
  }
  const hud = $('hud');
  hud.addEventListener('contextmenu', e => e.preventDefault());
  // Touch: kurzes Tippen = Linksklick, langes Drücken (≥ 0,45 s) = Rechtsklick
  let pendingTouch = null;
  hud.addEventListener('pointerdown', ev => {
    const el = ev.target.closest('[data-act]');
    if (!el || game.mode !== 'play') return;
    Sfx.unlock();
    ev.preventDefault();
    const data = Object.assign({}, el.dataset);
    if (ev.pointerType === 'touch') { pendingTouch = { data, t: performance.now(), id: ev.pointerId }; return; }
    hudAction(data, ev.button, ev.shiftKey);
  });
  window.addEventListener('pointerup', ev => {
    if (!pendingTouch || ev.pointerId !== pendingTouch.id) return;
    const p = pendingTouch; pendingTouch = null;
    hudAction(p.data, performance.now() - p.t >= 450 ? 2 : 0, false);
  });
  window.addEventListener('pointercancel', () => { pendingTouch = null; });
  $('modal').addEventListener('change', ev => {
    const sel = ev.target.closest('select[data-m="deft"]');
    if (sel && game.player) { const w = game.player.weapons[+sel.dataset.i]; if (w) w.defTarget = sel.value || null; }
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

function hudAction(data, button, shift) {
  const act = data.act;
  if (game.modal && act !== 'cmd') return;
  if (act === 'sys') {
    const k = data.k;
    const ok = button === 2 || shift ? game.player.removePower(k) : game.player.addPower(k);
    if (ok) Sfx.play('click');
  } else if (act === 'wpn') uiWeaponClick(+data.i, button);
  else if (act === 'wpnpin') uiWeaponClick(+data.i, 0, true);
  else if (act === 'crew') {
    const c = game.crew.find(x => x.id === +data.id);
    if (!c) return;
    if (shift || button === 2) game.selected = game.selected.includes(c) ? game.selected.filter(s => s !== c) : [...game.selected, c];
    else game.selected = [c];
  } else if (act === 'cmd') uiCommand(data.cmd);
  uiRefresh();
}

function uiCommand(cmd) {
  const p = game.player;
  switch (cmd) {
    case 'jump': uiJump(); break;
    case 'upgrade': openUpgrade(); break;
    case 'store': if (game.atStore && !game.inCombat) openStore(game.atStore); break;
    case 'pause': if (!game.modal) game.paused = !game.paused; break;
    case 'speed': game.speed = game.speed === 1 ? 2 : 1; break;
    case 'mute': Sfx.unlock(); Sfx.setMuted(!Sfx.muted); break;
    case 'music': Sfx.unlock(); Sfx.setMusic(!Sfx.musicOn); break;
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
    case 'deftargets': applyDefaultTargets(); break;
    case 'doorsin': setAllDoors(false, !p.doors.some(d => !d.ext && d.open)); break;
    case 'doorsout': setAllDoors(true, !p.airlocks.some(d => d.open)); break;
  }
}

function uiWeaponClick(i, button, pin) {
  const p = game.player;
  const w = p.weapons[i];
  if (!w) return;
  if (pin) {
    const e = game.enemy;
    if (w.target != null && e) { w.defTarget = e.rooms[w.target].sys || null; game.toast(w.defTarget ? `${WEAPONS[w.key].name}: Standardziel ${SYSTEMS[w.defTarget].name}` : 'Dieser Raum hat kein System – kein Standardziel gespeichert.', w.defTarget ? 'good' : ''); }
    else if (w.defTarget) { game.toast(`${WEAPONS[w.key].name}: Standardziel ${SYSTEMS[w.defTarget].name} entfernt.`, ''); w.defTarget = null; }
    else game.toast('Erst ein Ziel wählen, dann 📌 antippen, um es als Standard zu speichern.', '');
    return;
  }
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
  updateTip();
}

function pips(n, max, cls) {
  let s = '';
  for (let i = 0; i < max; i++) s += `<span class="pip ${i < n ? cls : ''}"></span>`;
  return s;
}

function uiRefresh() {
  const p = game.player;
  if (!p) return;
  const sec = curSec();
  // Obere Leiste
  const hullPct = p.hull / p.maxHull;
  const hcls = hullPct > 0.5 ? 'g' : hullPct > 0.25 ? 'y' : 'r';
  let hullSeg = '';
  const cap = p.hullCap();
  for (let i = 0; i < p.maxHull; i++) hullSeg += `<span class="hseg ${i < p.hull ? hcls : i >= cap ? 'lock' : ''}"></span>`;
  const free = p.free();
  $('topbar').innerHTML = `
    <div class="tb-block panel" data-tip="Rumpf\nDie Lebensenergie eures Schiffs. Fällt sie auf 0, ist der Flug vorbei. Reparatur im Laden oder durch Ereignisse.\nJede Hüllenbresche senkt das Maximum um 2, bis sie geflickt ist.">
      <div class="lbl">${icon('hull')} RUMPF <b>${p.hull}</b><small>/${cap < p.maxHull ? `<span class="bad">${cap}</span> (${p.maxHull})` : p.maxHull}</small></div>
      <div class="hull">${hullSeg}</div>
      <div class="sub">
        <span class="stat sh" data-tip="Schildschichten\nJede Schicht blockt einen Laser-, Splitter- oder Ionentreffer und lädt sich nach. Raketen ignorieren Schilde. 2 Energie im Schildsystem = 1 Schicht.">${icon('shields')} ${pips(p.shieldLayers, p.maxShieldLayers(), 'sh')}</span>
        <span class="stat" data-tip="Ausweichchance\nWahrscheinlichkeit, dass ein feindlicher Schuss danebengeht. Steigt mit Antriebsenergie und besetztem Cockpit/Antrieb. Ohne Pilot: 0 %.">${icon('evade')} <b>${p.evasion()}%</b></span>
        <span class="stat ${p.oxygen < 30 ? 'bad' : ''}" data-tip="Sauerstoff\nWird vom Sauerstoffsystem nachgefüllt. Breschen und Feuer verbrauchen ihn. Unter 15 % erleidet die Crew Schaden (außer Mechanoiden).">${icon('oxygenDrop')} <b>${Math.round(p.oxygen)}%</b></span>
        ${p.cloakT > 0 ? `<span class="stat cl">${icon('cloak')} GETARNT</span>` : ''}
      </div>
    </div>
    <div class="tb-res panel">
      <span class="res" data-tip="Schrott\nWährung für Läden, Reparaturen und Upgrades. Erhaltet ihr aus Kämpfen und Ereignissen.">${icon('scrap')}<b>${game.scrap}</b></span>
      <span class="res ${game.fuel <= 3 ? 'bad' : ''}" data-tip="Treibstoff\nJeder Sprung kostet 1. Ohne Treibstoff könnt ihr nur ein Notsignal senden.">${icon('fuel')}<b>${game.fuel}</b></span>
      <span class="res" data-tip="Raketen\nMunition für Raketenwaffen. Jeder Raketenschuss verbraucht 1.">${icon('missile')}<b>${game.missiles}</b></span>
    </div>
    <div class="tb-sector" data-tip="Sektor ${game.sector}: ${esc(sec.name)}\n${esc(sec.desc)}\nSchwierigkeit: ${diff().name}. Im ${NUM_SECTORS}. Sektor wartet das Flaggschiff der Hegemonie."><span>SEKTOR ${game.sector}/${NUM_SECTORS} · ${diff().name.toUpperCase()}</span><small>${esc(sec.name)}</small></div>
    <div class="tb-btns">
      <button data-act="cmd" data-cmd="jump" data-tip="Sternenkarte / Springen (J)\n${game.inCombat ? 'Im Kampf erst möglich, wenn der FTL-Antrieb voll geladen ist – dann könnt ihr fliehen.' : 'Wählt das nächste Leuchtfeuer.'}" class="${p.ftl >= 1 || !game.inCombat ? 'hl' : ''}">${icon('exit')} ${game.inCombat ? `FTL ${Math.floor(p.ftl * 100)}%` : 'Springen'} <kbd>J</kbd></button>
      <button data-act="cmd" data-cmd="upgrade" data-tip="Schiff (U)\nSysteme und Reaktor aufrüsten, Crew ansehen, Waffen tauschen. Nicht im Kampf." ${game.inCombat ? 'disabled' : ''}>${icon('repair')} Schiff <kbd>U</kbd></button>
      ${game.atStore && !game.inCombat ? `<button data-act="cmd" data-cmd="store" class="hl2" data-tip="Laden\nHandelsposten an diesem Leuchtfeuer öffnen.">${icon('store')} Laden</button>` : ''}
      <button data-act="cmd" data-cmd="pause" class="sq ${game.paused ? 'hl' : ''}" data-tip="Pause (Leertaste)\nBefehle können auch pausiert gegeben werden.">${game.paused ? '▶' : '❚❚'}</button>
      <button data-act="cmd" data-cmd="speed" class="sq" data-tip="Spielgeschwindigkeit (F)\nWechselt zwischen normal und doppelt.">${game.speed}×</button>
      <button data-act="cmd" data-cmd="mute" class="sq" data-tip="Ton an/aus">${Sfx.muted ? '🔇' : '🔊'}</button>
      <button data-act="cmd" data-cmd="music" class="sq ${Sfx.musicOn ? '' : 'off'}" data-tip="Musik an/aus">♪</button>
      <button data-act="cmd" data-cmd="help" class="sq" data-tip="Anleitung">?</button>
      <button data-act="cmd" data-cmd="menu" class="sq" data-tip="Menü\nFlug abbrechen und zum Hauptmenü.">☰</button>
    </div>`;

  // Crew
  const ACT = { door: 'bricht Tür auf', man: 'besetzt Station', repair: 'repariert', fire: 'löscht Feuer', breach: 'flickt Bresche', fight: 'kämpft', sabotage: 'sabotiert', walk: 'unterwegs', idle: 'bereit' };
  let ch = `<div class="ptitle" data-tip="Crew\nAnklicken zum Auswählen (Shift: mehrere), dann einen Raum anklicken. Fertigkeitssymbole zeigen erreichte Stufen.">${icon('crew')} CREW <small>${playerCrew().length}/${MAX_CREW}</small></div>`;
  for (const c of playerCrew()) {
    const sel = game.selected.includes(c);
    const sk = Object.keys(SKILLS).map(k => {
      const l = c.skill(k);
      return l ? `<span class="sk l${l}" data-tip="${SKILLS[k].name} Stufe ${l}">${icon(SKILL_ICON[k])}</span>` : '';
    }).join('');
    const away = c.ship !== p ? '<span class="away">AN BORD FEIND</span>' : '';
    const f = c.hp / c.maxHp;
    ch += `<div class="crew ${sel ? 'sel' : ''} act-${c.action} ${c.hp / c.maxHp < 0.35 ? 'lowhp' : ''}" data-act="crew" data-id="${c.id}" data-tip="${esc(crewTip(c))}">
      <img class="portrait" src="${crewPortrait(c)}" alt="">
      <div class="cinfo"><div class="cname">${esc(c.name)} <small>${c.R.name}</small></div>
      <div class="hpbar"><i style="width:${f * 100}%" class="${f > 0.6 ? 'g' : f > 0.3 ? 'y' : 'r'}"></i></div>
      <div class="cact">${away || ACT[c.action] || ''}<span class="sks">${sk}</span></div></div></div>`;
  }
  ch += `<div class="crewbtns"><button data-act="cmd" data-cmd="savepost" data-tip="Posten speichern\nMerkt sich die aktuelle Position jedes Crewmitglieds als Station.">Posten speichern</button><button data-act="cmd" data-cmd="gopost" data-tip="Auf Posten\nSchickt alle Crewmitglieder zu ihren gespeicherten Stationen.">Auf Posten</button></div>`;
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
      sys += `<span class="esys ${st}" data-tip="${SYSTEMS[k].name} (Feind)\nIntakt ${s.level - s.damage} von ${s.level}${s.ion ? ' · ionisiert' : ''}\n${SYSTEMS[k].desc}">${icon(k)}<small>${s.level - s.damage}</small></span>`;
    }
    let wp = '';
    if (sens >= 2) {
      wp = '<div class="ewp">' + e.weapons.map(w => `<div class="ew" data-tip="${WEAPONS[w.key].name}\n${esc(weaponInfo(w.key))}">${icon(WTYPE_ICON[WEAPONS[w.key].type])}<span>${WEAPONS[w.key].name}</span><div class="chg"><i style="width:${w.charge / WEAPONS[w.key].charge * 100}%"></i></div></div>`).join('') + '</div>';
    } else wp = '<div class="ewp dim">Waffenladung: Sensoren Stufe 2 nötig</div>';
    const ehp = e.hull / e.maxHull;
    let eseg = '';
    for (let i = 0; i < e.maxHull; i++) eseg += `<span class="hseg ${i < e.hull ? 'r' : ''}"></span>`;
    $('enemypanel').innerHTML = `<div class="ename" data-tip="${esc(e.name)}\nFeindliches Schiff. Rumpf ${e.hull}/${e.maxHull}, Schilde ${e.shieldLayers}/${e.maxShieldLayers()}, Ausweichen ${e.evasion()} %.">${icon(e.boss ? 'skull' : 'weapons')} ${esc(e.name)}${e.boss ? ` <small>Phase ${e.phase}</small>` : ''}</div>
      <div class="hull ehull">${eseg}</div>
      <div class="sub"><span class="stat sh">${icon('shields')} ${pips(e.shieldLayers, e.maxShieldLayers(), 'sh')}</span>
      <span class="stat">${icon('evade')} <b>${e.evasion()}%</b></span>
      <span class="stat">${icon('hull')} <b>${e.hull}/${e.maxHull}</b></span>
      ${e.cloakT > 0 ? `<span class="stat cl">${icon('cloak')} GETARNT</span>` : ''}</div>
      ${e.fleeing ? `<div class="flee">${icon('exit')} FTL lädt: ${Math.floor(e.ftl * 100)}%<div class="chg"><i style="width:${e.ftl * 100}%"></i></div></div>` : ''}
      <div class="esyslist">${sys}</div>${wp}`;
    $('enemypanel').classList.remove('hidden');
  } else $('enemypanel').classList.add('hidden');

  // Systeme
  let sh = `<div class="reactor" data-tip="Reaktor\nFreie Energie (grün), die ihr Systemen zuweisen könnt. Mehr Reaktorenergie gibt es in der Werft."><div class="bars">`;
  for (let i = p.reactor - 1; i >= 0; i--) sh += `<span class="bar ${i < free ? 'free' : 'usedr'}"></span>`;
  sh += `</div><div class="sicon">${icon('reactor')}</div><div class="slbl">${free}/${p.reactor}</div></div>`;
  for (const k of SYS_ORDER) {
    const s = p.systems[k];
    if (!s) continue;
    const L = s.level, D = s.damage, I = s.ion;
    const E = p.effBase(k), B = SYSTEMS[k].powered ? Math.min(p.bonus(k), E) : 0, MB = p.mannBonus(k);
    const usable = Math.max(0, L - D - I);
    let bars = MB ? '<span class="bar mannb"></span>' : '';
    for (let i = L - 1; i >= 0; i--) {
      let cls;
      if (i < E) cls = SYSTEMS[k].powered ? (i >= E - B ? 'bonus' : 'on') : 'on';
      else if (i < usable) cls = 'off';
      else if (i < usable + I) cls = 'ion';
      else cls = 'dmg';
      bars += `<span class="bar ${cls}"></span>`;
    }
    const st = D >= L ? 'dead' : D > 0 ? 'dmg' : I > 0 ? 'ion' : E > 0 || !SYSTEMS[k].powered ? 'ok' : 'off';
    const manned = p.manning[k] ? `<span class="mann" data-tip="Besetzt von ${esc(p.manning[k].name)}\n${k === 'weapons' ? 'Waffen laden schneller.' : 'Wirkt wie eine zusätzliche Stufe (hellblauer Balken).'}"></span>` : '';
    const clickable = SYSTEMS[k].powered && k !== 'weapons';
    sh += `<div class="sys ${clickable ? 'click' : ''} ${!SYSTEMS[k].powered ? 'subsys' : ''}" ${clickable ? `data-act="sys" data-k="${k}"` : ''}
      data-tip="${SYSTEMS[k].name} (Stufe ${L})\nEnergie ${E}/${L}${MB ? ' · besetzt: +1 Stufe' : ''}${D ? ` · ${D} beschädigt` : ''}${I ? ` · ${I} ionisiert` : ''}${clickable ? '\nLinksklick: +Energie · Rechtsklick: −Energie' : ''}\n${SYSTEMS[k].desc}">
      <div class="bars">${bars}</div><div class="sicon st-${st}">${icon(k)}${manned}</div></div>`;
  }
  $('syspanel').innerHTML = sh;

  // Waffen
  let wh = '';
  for (let i = 0; i < p.weaponSlots; i++) {
    const w = p.weapons[i];
    if (!w) { wh += '<div class="wpn empty"><span>Leerer Slot</span></div>'; continue; }
    const def = WEAPONS[w.key];
    const f = w.charge / def.charge;
    const tname = w.target != null && game.enemy ? (game.enemy.rooms[w.target].sys ? SYSTEMS[game.enemy.rooms[w.target].sys].name : 'Raum') : '';
    const status = !w.powered ? 'AUS' : game.targeting === i ? 'Ziel wählen…' : tname ? tname : (game.inCombat ? 'kein Ziel' : 'bereit');
    wh += `<div class="wpn t-${def.type} ${w.powered ? 'on' : ''} ${f >= 1 && w.powered ? 'ready' : ''} ${game.targeting === i ? 'tgt' : ''}" data-act="wpn" data-i="${i}"
      data-tip="${esc(def.name)}\n${esc(weaponInfo(w.key))}\nLadung ${Math.floor(f * 100)}%\nLinksklick: Energie an / Ziel wählen · Rechtsklick: Energie aus">
      <span class="wpin ${w.defTarget ? 'on' : ''}" data-act="wpnpin" data-i="${i}" data-tip="Standardziel${w.defTarget ? ': ' + SYSTEMS[w.defTarget].name : ''}\nAntippen: aktuelles Ziel als Standard speichern (oder entfernen). Taste Z: alle Waffen auf Standardziele.">📌</span>
      <div class="wtop"><span class="wkey">${i + 1}</span><span class="wico">${icon(WTYPE_ICON[def.type])}</span><span class="wname">${esc(def.name)}</span></div>
      <div class="wpow">${pips(w.powered ? def.power : 0, def.power, 'pw')}</div>
      <div class="chg"><i style="width:${f * 100}%"></i></div>
      <div class="wst">${w.target != null && w.powered ? icon('weapons') : ''}<span>${status}</span>${def.type === 'missile' ? `<span class="wam">${icon('missile')}${game.missiles}</span>` : ''}</div></div>`;
  }
  $('weaponpanel').innerHTML = wh;

  // Aktionen
  let ah = '';
  if (p.has('cloak')) {
    const lbl = p.cloakT > 0 ? `Getarnt ${p.cloakT.toFixed(1)}s` : p.cloakCd > 0 ? `Lädt ${Math.ceil(p.cloakCd)}s` : 'Tarnen <kbd>C</kbd>';
    ah += `<button data-act="cmd" data-cmd="cloak" class="act" data-tip="Tarnfeld (C)\nFür einige Sekunden unsichtbar: +60 % Ausweichen, feindliche Waffen laden nicht. Danach Abklingzeit." ${!game.inCombat || p.cloakT > 0 || p.cloakCd > 0 || p.eff('cloak') <= 0 ? 'disabled' : ''}>${icon('cloak')} ${lbl}</button>`;
  }
  if (p.has('teleporter')) {
    const away = playerCrew().some(c => c.ship !== p);
    const cd = p.teleCd > 0 ? ` (${Math.ceil(p.teleCd)}s)` : '';
    ah += `<button data-act="cmd" data-cmd="tele" data-tip="Entern (T)\nBeamt alle Crewmitglieder im Teleporterraum auf das Feindschiff. Danach einen Feindraum anklicken." class="act ${game.teleMode ? 'hl' : ''}" ${!game.inCombat || p.teleCd > 0 ? 'disabled' : ''}>${icon('teleporter')} Entern${cd} <kbd>T</kbd></button>`;
    if (away) ah += `<button data-act="cmd" data-cmd="recall" data-tip="Zurückholen\nHolt eure Enterer zurück an Bord." class="act" ${p.teleCd > 0 ? 'disabled' : ''}>${icon('teleporter')} Zurückholen${cd}</button>`;
  }
  if (game.inCombat && p.weapons.some(w => w.defTarget)) ah += `<button data-act="cmd" data-cmd="deftargets" class="act hl" data-tip="Standardziele (Z)\nAlle Waffen mit gespeichertem Standardziel schalten sich ein und zielen darauf.">${icon('weapons')} Standardziele <kbd>Z</kbd></button>`;
  if (p.has('doors')) {
    const inOpen = p.doors.some(d => !d.ext && d.open), outOpen = p.airlocks.some(d => d.open);
    ah += `<div class="doorbtns">
      <button data-act="cmd" data-cmd="doorsin" class="act ${inOpen ? 'hl' : ''}" data-tip="Innentüren ${inOpen ? 'schließen' : 'öffnen'}\nOffene Innentüren verteilen die Luft zwischen den Räumen – und lassen Feuer übergreifen. Einzelne Türen: direkt im Schiff anklicken." ${p.doorLevel() <= 0 ? 'disabled' : ''}>${icon('doors')} Innen ${inOpen ? 'zu' : 'auf'}</button>
      <button data-act="cmd" data-cmd="doorsout" class="act ${outOpen ? 'warnbtn' : ''}" data-tip="Luftschleusen ${outOpen ? 'schließen (wieder belüften)' : 'öffnen (entlüften)'}\nOffene Schleusen lassen die Luft der Räume ins All. Erstickt Feuer und Eindringlinge – aber auch eure Crew! Einzelne Schleusen: an der Außenwand anklicken." ${p.doorLevel() <= 0 ? 'disabled' : ''}>${icon('oxygenDrop')} ${outOpen ? 'Belüften' : 'Entlüften'}</button>
    </div>`;
  }
  if (game.inCombat) {
    if (!p.pilotOk()) ah += `<div class="warn">${icon('pilot')} Cockpit unbesetzt – kein Ausweichen, kein FTL!</div>`;
    ah += `<div class="ftl panel" data-tip="FTL-Antrieb\nLädt im Kampf, solange Antrieb und Cockpit funktionieren. Voll geladen könnt ihr über die Karte fliehen."><span>${icon('exit')} FTL-ANTRIEB</span><b>${Math.floor(p.ftl * 100)}%</b><div class="chg"><i style="width:${p.ftl * 100}%"></i></div></div>`;
  }
  const intruders = game.crew.some(c => c.side === 'enemy' && c.ship === p);
  if (intruders) ah += `<div class="warn">${icon('combat')} Eindringlinge an Bord!</div>`;
  if (p.rooms.some(r => r.fire > 0)) ah += `<div class="warn">${icon('engines')} Feuer an Bord!</div>`;
  if (p.rooms.some(r => r.breach > 0)) ah += `<div class="warn">${icon('oxygenDrop')} Hüllenbresche!</div>`;
  $('actionpanel').innerHTML = ah;
}

// ---------- Dialoge ----------
function showEvent(opts) {
  game.modal = { kind: 'event', choices: opts.choices, closable: !!opts.closable };
  const txt = esc(opts.text || '').replace(/\n/g, '<br>')
    .replace(/⚙/g, icon('scrap', 'inl')).replace(/⛽/g, icon('fuel', 'inl')).replace(/🚀/g, icon('missile', 'inl')).replace(/⚡/g, icon('reactor', 'inl'));
  const html = `<h2>${esc(opts.title || '')}</h2><div class="etext">${txt}</div>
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

const _mapBg = {};
function mapBackground(sector) {
  if (!_mapBg[sector]) {
    const c = mkCanvas(640, 360);
    c.getContext('2d').drawImage(getBackground(sector, 1), 0, 0, 640, 360);
    _mapBg[sector] = c.toDataURL('image/jpeg', 0.85);
  }
  return _mapBg[sector];
}
const NODE_ICON = { store: 'store', exit: 'exit', boss: 'skull', combat: 'weapons', event: 'event', conquered: 'flag' };
function renderMap() {
  const m = game.map;
  const cur = currentNode();
  const p = game.player;
  const inCombat = game.inCombat;
  const ready = !inCombat || p.ftl >= 1;
  let svg = `<svg viewBox="0 0 ${MAP_W} ${MAP_H}" class="map" style="background-image:url(${mapBackground(curSec().neb + 1)})">`;
  svg += `<defs>
    <linearGradient id="fg" x1="0" x2="1"><stop offset="0" stop-color="#ff2a2a" stop-opacity="0.5"/><stop offset="0.85" stop-color="#ff2a2a" stop-opacity="0.18"/><stop offset="1" stop-color="#ff2a2a" stop-opacity="0.05"/></linearGradient>
    <pattern id="hz" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="14" fill="#ff3030" fill-opacity="0.12"/></pattern>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <radialGradient id="ng"><stop offset="0" stop-color="#3a5070"/><stop offset="1" stop-color="#141c2a"/></radialGradient>
  </defs>`;
  if (m.frontX > 0) svg += `<rect x="0" y="0" width="${Math.min(MAP_W, m.frontX)}" height="${MAP_H}" fill="url(#fg)"/><rect x="0" y="0" width="${Math.min(MAP_W, m.frontX)}" height="${MAP_H}" fill="url(#hz)"/><line x1="${m.frontX}" y1="0" x2="${m.frontX}" y2="${MAP_H}" stroke="#ff4040" stroke-width="2" filter="url(#glow)"/>`;
  const nextFront = m.frontX + FRONT_STEP * diff().front;
  svg += `<line x1="${nextFront}" y1="0" x2="${nextFront}" y2="${MAP_H}" stroke="#ff4040" stroke-opacity="0.45" stroke-dasharray="3 6"/>`;
  const drawn = new Set();
  for (const n of m.nodes) for (const l of n.links) {
    const key = Math.min(n.id, l) + '-' + Math.max(n.id, l);
    if (drawn.has(key)) continue;
    drawn.add(key);
    const o = m.nodes[l];
    const active = (n.id === cur.id || l === cur.id);
    svg += `<line x1="${n.x}" y1="${n.y}" x2="${o.x}" y2="${o.y}" class="${active ? 'lk act' : 'lk'}"/>`;
  }
  for (const n of m.nodes) {
    const reach = cur.links.includes(n.id) && game.fuel > 0 && ready;
    const seen = canSeeNode(n);
    const behind = n.x < m.frontX;
    let ic = null;
    if (n.type === 'exit' || n.type === 'boss' || n.type === 'conquered') ic = NODE_ICON[n.type];
    else if (seen && !n.visited) ic = NODE_ICON[n.type] || null;
    else if (n.visited && n.type === 'store') ic = 'store';
    const big = n.type === 'exit' || n.type === 'boss';
    const r = big ? 16 : 12;
    const cls = ['node', n.visited ? 'vis' : '', reach ? 'reach' : '', n.id === cur.id ? 'cur' : '', behind ? 'behind' : '', n.type].join(' ');
    const ntip = nodeTip(n, ic, reach, behind, n.id === cur.id);
    svg += `<g class="${cls}" data-tip="${esc(ntip)}" ${reach ? `data-m="jump" data-id="${n.id}"` : ''}>`;
    if (reach) svg += `<circle cx="${n.x}" cy="${n.y}" r="${r + 6}" class="pulse"/>`;
    svg += `<circle cx="${n.x}" cy="${n.y}" r="${r}" class="nb"/>`;
    if (ic) { const s = big ? 18 : 14; svg += `<path class="nicon" d="${ICON_PATHS[ic]}" transform="translate(${n.x - s / 2},${n.y - s / 2}) scale(${s / 24})"/>`; }
    else if (!n.visited) svg += `<circle cx="${n.x}" cy="${n.y}" r="2.5" class="ndot"/>`;
    svg += '</g>';
    if (n.id === cur.id) svg += `<g class="curmark"><circle cx="${n.x}" cy="${n.y}" r="${r + 7}" class="curring"/><path d="M${n.x - 6} ${n.y - r - 18}L${n.x + 6} ${n.y - r - 18}L${n.x} ${n.y - r - 9}Z" class="curarrow"/></g>`;
  }
  svg += '</svg>';
  const away = playerCrew().filter(c => c.ship !== p).length;
  let warn = '';
  if (inCombat && !ready) warn = '<div class="warn">FTL-Antrieb lädt noch – ihr könnt erst springen, wenn er voll geladen ist.</div>';
  if (inCombat && ready) warn = '<div class="warn">Flucht aus dem Kampf möglich.</div>';
  if (away && inCombat) warn += `<div class="warn">Achtung: ${away} Crewmitglied(er) auf dem Feindschiff würden zurückgelassen!</div>`;
  if (game.fuel <= 0) warn += '<div class="warn">Kein Treibstoff! Ihr könnt ein Notsignal senden und auf Hilfe hoffen.</div>';
  const atExit = cur.type === 'exit' && !inCombat;
  const html = `<h2>${icon('exit')} Sternenkarte – ${esc(curSec().name)}</h2>
    <div class="maphead">${icon('fuel', 'inl')} Treibstoff: <b>${game.fuel}</b> · Jeder Sprung kostet 1 Treibstoff. ${m.final ? 'Das Flaggschiff (Totenkopf) zieht bei euren Sprüngen weiter und übernimmt Leuchtfeuer (Flaggen).' : 'Die rote Zone ist die heranrückende Hegemonie-Flotte (gestrichelt: nach dem nächsten Sprung).'} Läden sind erst mit Sensoren Stufe 3 sichtbar.${m.final ? '' : `<br>${icon('flag', 'inl')} ${esc(exploreText())}`}</div>
    ${warn}${svg}
    <div class="legend"><span>${icon('weapons')} Gegner</span><span>${icon('event')} Ereignis</span><span>${icon('store')} Laden</span><span>${icon('flag')} Übernommen</span><span>${icon('exit')} Sektorausgang</span><span>${icon('skull')} Flaggschiff</span><span class="dim">Unbekannte Leuchtfeuer: Sensoren 3 oder Fernscanner zeigen ihren Inhalt.</span></div>
    <div class="mapbtns">${atExit ? `<button data-m="next" class="hl">Nächster Sektor (1 ${icon('fuel', 'inl')})</button>` : ''}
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
    const btn = (id, cost, label, disabled) => `<button data-m="buy" data-id="${id}" ${disabled || game.scrap < cost ? 'disabled' : ''}><span>${label}</span><span class="price">${cost} ${icon('scrap', 'inl')}</span></button>`;
    let h = `<h2>${icon('store')} Handelsposten</h2><div class="maphead">${icon('scrap', 'inl')} Schrott: <b>${game.scrap}</b> · ${icon('fuel', 'inl')} ${game.fuel} · ${icon('missile', 'inl')} ${game.missiles} · ${icon('hull', 'inl')} Rumpf ${p.hull}/${p.maxHull}</div><div class="store">`;
    h += `<div class="scol"><h3>Vorräte</h3>
      ${btn('fuel', price(3), '+1 Treibstoff')}
      ${btn('fuel5', price(14), '+5 Treibstoff')}
      ${btn('missile', price(5), '+1 Rakete')}
      ${btn('missile4', price(18), '+4 Raketen')}
      <button data-m="sellmis" data-n="1" ${game.missiles < 1 ? 'disabled' : ''} data-tip="Rakete verkaufen\nDer Händler zahlt die Hälfte des Kaufpreises."><span>1 Rakete verkaufen</span><span class="price">+${Math.floor(price(5) / 2)} ${icon('scrap', 'inl')}</span></button>
      <button data-m="sellmis" data-n="4" ${game.missiles < 4 ? 'disabled' : ''}><span>4 Raketen verkaufen</span><span class="price">+${Math.floor(price(5) / 2) * 4} ${icon('scrap', 'inl')}</span></button>
      <button data-m="sellfuel" ${game.fuel < 1 ? 'disabled' : ''} data-tip="Treibstoff verkaufen\nDer Händler zahlt die Hälfte des Kaufpreises."><span>1 Treibstoff verkaufen</span><span class="price">+${Math.max(1, Math.floor(price(3) / 2))} ${icon('scrap', 'inl')}</span></button>
      ${btn('hull', price(2), '+1 Rumpf', p.hull >= p.hullCap())}
      ${btn('hull5', price(9), '+5 Rumpf', p.hullCap() - p.hull < 5)}
      ${p.hullCap() - p.hull > 0 ? btn('hullfull', price(2) * (p.hullCap() - p.hull), `Voll reparieren (+${p.hullCap() - p.hull})`) : ''}
      <h3>Systeme</h3>`;
    for (const k of st.systems) {
      const id = 'sys:' + k;
      h += st.sold[id] || p.has(k) ? `<div class="sold">${SYSTEMS[k].name} – installiert</div>`
        : `<div class="item"><b>${icon(k, 'inl')} ${SYSTEMS[k].name}</b><small>${SYSTEMS[k].desc}</small>${btn(id, price(SYSTEMS[k].install || 50), 'Installieren')}</div>`;
    }
    if (!st.systems.length) h += '<small>Keine Systeme im Angebot.</small>';
    h += '</div><div class="scol"><h3>Waffen</h3>';
    for (const k of st.weapons) {
      const id = 'wpn:' + k;
      h += st.sold[id] ? `<div class="sold">${WEAPONS[k].name} – verkauft</div>`
        : `<div class="item"><b>${icon(WTYPE_ICON[WEAPONS[k].type], 'inl')} ${WEAPONS[k].name}</b><small>${weaponInfo(k)}</small>${btn(id, price(WEAPONS[k].price), 'Kaufen', p.weapons.length >= p.weaponSlots && game.cargo.length >= MAX_CARGO)}</div>`;
    }
    h += '<h3>Verkaufen</h3>';
    const sellable = [...p.weapons.map((w, i) => ({ k: w.key, src: 'eq', i })), ...game.cargo.map((k, i) => ({ k, src: 'cargo', i }))];
    if (!sellable.length && !game.modules.length) h += '<small>Nichts zu verkaufen.</small>';
    for (const k of game.modules) h += `<button data-m="sellmod" data-k="${k}" data-tip="${esc(MODULES[k].name)}\n${esc(MODULES[k].desc)}">${esc(MODULES[k].name)} (Modul) verkaufen <span class="price">+${Math.round(MODULES[k].price / 2)} ${icon('scrap', 'inl')}</span></button>`;
    for (const s of sellable) h += `<button data-m="sell" data-src="${s.src}" data-i="${s.i}">${WEAPONS[s.k].name}${s.src === 'cargo' ? ' (Fracht)' : ''} verkaufen <span class="price">+${Math.round(WEAPONS[s.k].price / 2)} ${icon('scrap', 'inl')}</span></button>`;
    h += '</div><div class="scol"><h3>Crew</h3>';
    st.crew.forEach((r, i) => {
      const id = 'crew:' + i;
      h += st.sold[id] ? `<div class="sold">${RACES[r].name} – angeheuert</div>`
        : `<div class="item crewitem"><img class="portrait" src="${racePortrait(r)}" alt=""><b>${RACES[r].name}</b><small>${RACES[r].desc}</small>${btn(id, price(RACES[r].price), 'Anheuern', playerCrew().length >= MAX_CREW)}</div>`;
    });
    h += '<h3>Module</h3>';
    for (const k of st.mods) {
      const id = 'mod:' + k;
      h += st.sold[id] || game.modules.includes(k) ? `<div class="sold">${MODULES[k].name} – gekauft</div>`
        : `<div class="item"><b>${icon('reactor', 'inl')} ${MODULES[k].name}</b><small>${MODULES[k].desc}</small>${btn(id, price(MODULES[k].price), 'Kaufen', game.modules.length >= MAX_MODULES)}</div>`;
    }
    h += `<small>Module: ${game.modules.length}/${MAX_MODULES}</small></div></div>`;
    showPanel(h, { kind: 'store', onAction });
  };
  const onAction = (a, el) => {
    if (a === 'close') { closeModal(); return; }
    if (a === 'sellmod') {
      const k = el.dataset.k, i = game.modules.indexOf(k);
      if (i < 0) return;
      game.modules.splice(i, 1); game.scrap += Math.round(MODULES[k].price / 2);
      Sfx.play('buy'); render(); return;
    }
    if (a === 'sellmis') {
      const n = Math.min(+el.dataset.n, game.missiles);
      game.missiles -= n; game.scrap += Math.floor(price(5) / 2) * n;
      Sfx.play('buy'); render(); return;
    }
    if (a === 'sellfuel') {
      if (game.fuel < 1) return;
      game.fuel--; game.scrap += Math.max(1, Math.floor(price(3) / 2));
      Sfx.play('buy'); render(); return;
    }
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
    const simple = { fuel: 3, fuel5: 14, missile: 5, missile4: 18, hull: 2, hull5: 9 };
    if (simple[type]) cost = price(simple[type]);
    else if (type === 'sys') cost = price(SYSTEMS[key].install || 50);
    else if (type === 'wpn') cost = price(WEAPONS[key].price);
    else if (type === 'crew') cost = price(RACES[st.crew[+key]].price);
    else if (type === 'hullfull') cost = price(2) * Math.max(0, p.hullCap() - p.hull);
    else if (type === 'mod') cost = price(MODULES[key].price);
    if (game.scrap < cost) return;
    let ok = true;
    switch (type) {
      case 'fuel': game.fuel++; break;
      case 'fuel5': game.fuel += 5; break;
      case 'missile': game.missiles++; break;
      case 'missile4': game.missiles += 4; break;
      case 'hull': p.hull = Math.min(p.hullCap(), p.hull + 1); break;
      case 'hull5': if (p.hullCap() - p.hull < 5) return; p.hull += 5; break;
      case 'hullfull': p.hull = p.hullCap(); break;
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
      <div class="maphead">${icon('scrap', 'inl')} Schrott: <b>${game.scrap}</b></div>
      <div class="tabs">
        <button data-m="tab" data-t="sys" class="${upgradeTab === 'sys' ? 'hl' : ''}">Systeme</button>
        <button data-m="tab" data-t="crew" class="${upgradeTab === 'crew' ? 'hl' : ''}">Crew</button>
        <button data-m="tab" data-t="wpn" class="${upgradeTab === 'wpn' ? 'hl' : ''}">Waffen & Module</button>
      </div>`;
    const shopHere = !!game.atStore && !game.inCombat;
    if (upgradeTab === 'sys' && !shopHere) h += `<div class="warn">${icon('store')} Systeme und Reaktor können nur an einem Handelsposten aufgerüstet werden.</div>`;
    if (upgradeTab === 'sys') {
      const rc = reactorCost(p.reactor);
      h += `<div class="uprow"><div class="uname">${icon('reactor', 'inl')} Reaktor<small>Gesamtenergie für alle Systeme und Waffen.</small></div><div class="ubars">${pips(p.reactor, Math.max(p.reactor, 10), 'on')}</div>
        ${p.reactor >= 25 ? '<span class="max">MAX</span>' : `<button data-m="reactor" ${game.scrap < rc || !shopHere ? 'disabled' : ''}>+1 – ${rc} ${icon('scrap', 'inl')}</button>`}</div>`;
      for (const k of SYS_ORDER) {
        const s = p.systems[k];
        if (!s) continue;
        const max = SYSTEMS[k].max;
        const c = upgradeCost(k, s.level);
        h += `<div class="uprow"><div class="uname">${icon(k, 'inl')} ${SYSTEMS[k].name}<small>${SYSTEMS[k].desc}</small></div>
          <div class="ubars">${pips(s.level, max, 'on')}</div>
          ${s.level >= max ? '<span class="max">MAX</span>' : `<button data-m="up" data-k="${k}" ${game.scrap < c || !shopHere ? 'disabled' : ''}>Stufe ${s.level + 1} – ${c} ${icon('scrap', 'inl')}</button>`}</div>`;
      }
      const missing = SYS_ORDER.filter(k => !p.has(k));
      if (missing.length) h += `<small class="note">Nicht installiert: ${missing.map(k => SYSTEMS[k].name).join(', ')} – erhältlich in Läden.</small>`;
    } else if (upgradeTab === 'crew') {
      h += '<div class="crewgrid">';
      for (const c of playerCrew()) {
        h += `<div class="ccard"><div class="ch"><img class="portrait big" src="${crewPortrait(c)}" alt=""> <b>${esc(c.name)}</b> <small>${c.R.name}</small>
          <span class="hp">${Math.ceil(c.hp)}/${c.maxHp} HP</span></div><small>${esc(c.R.desc)}</small>
          <div class="skills">${Object.keys(SKILLS).map(k => {
            const th = SKILLS[k].th, xp = c.xp[k];
            return `<div class="skrow"><span>${icon(SKILL_ICON[k], 'inl')} ${SKILLS[k].name}</span><div class="skbar"><i style="width:${xp / th[1] * 100}%"></i><b style="left:${th[0] / th[1] * 100}%"></b></div><span>${c.skill(k)}</span></div>`;
          }).join('')}</div>
          ${playerCrew().length > 1 ? `<button data-m="dismiss" data-id="${c.id}" class="small">Entlassen</button>` : ''}</div>`;
      }
      h += '</div><small class="note">Fertigkeiten steigen durch Benutzung: Stationen besetzen, ausweichen, schießen, reparieren und kämpfen.</small>';
    } else {
      h += '<h3>Ausgerüstete Waffen</h3><div class="wlist">';
      p.weapons.forEach((w, i) => {
        h += `<div class="item"><b>${WEAPONS[w.key].name}</b><small>${weaponInfo(w.key)}</small>
          <button data-m="unequip" data-i="${i}" ${game.cargo.length >= MAX_CARGO ? 'disabled' : ''}>In den Frachtraum</button>
          <div class="wrow"><button data-m="left" data-i="${i}" class="small" ${i === 0 ? 'disabled' : ''} data-tip="Nach vorne (Taste ${i})">◀</button><button data-m="right" data-i="${i}" class="small" ${i >= p.weapons.length - 1 ? 'disabled' : ''} data-tip="Nach hinten">▶</button>
          <label class="deft" data-tip="Standardziel\nMit dem Knopf „Standardziele“ (Taste Z) feuern alle Waffen auf ihre gespeicherten Ziele.">Standardziel <select data-m="deft" data-i="${i}">${deftOptions(w.defTarget)}</select></label></div></div>`;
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
    if ((a === 'reactor' || a === 'up') && !(game.atStore && !game.inCombat)) return;
    if (a === 'reactor') {
      if (p.reactor >= 25) return;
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
      if (i > 0) [p.weapons[i - 1], p.weapons[i]] = [p.weapons[i], p.weapons[i - 1]];
    }
    if (a === 'right') {
      const i = +el.dataset.i;
      if (i < p.weapons.length - 1) [p.weapons[i + 1], p.weapons[i]] = [p.weapons[i], p.weapons[i + 1]];
    }
    if (a === 'deft') return;
    if (a === 'dismiss') {
      const c = game.crew.find(x => x.id === +el.dataset.id);
      if (c && playerCrew().length > 1) { c.dead = true; game.crew = game.crew.filter(x => !x.dead); game.selected = []; }
    }
    render();
  };
  render();
}

function deftOptions(cur) {
  const opts = [['', '– keins –'], ...['shields', 'weapons', 'pilot', 'engines', 'oxygen', 'medbay', 'teleporter', 'cloak', 'doors', 'sensors'].map(k => [k, SYSTEMS[k].name])];
  return opts.map(([k, n]) => `<option value="${k}" ${k === (cur || '') ? 'selected' : ''}>${n}</option>`).join('');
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
const hangarVar = {};
function showHangar() {
  if (!PLAYER_SHIPS[hangarSel] || !meta.ships[PLAYER_SHIPS[hangarSel].base]) hangarSel = 'aurora';
  const dk = normDiff(meta.lastDiff);
  let cards = '';
  for (const base of BASE_SHIPS) {
    const vars = Object.keys(PLAYER_SHIPS).filter(k => PLAYER_SHIPS[k].base === base).sort((x, y) => PLAYER_SHIPS[x].variant.localeCompare(PLAYER_SHIPS[y].variant));
    const k = hangarVar[base] || (PLAYER_SHIPS[hangarSel].base === base ? hangarSel : base);
    const s = PLAYER_SHIPS[k];
    const baseUn = !!meta.ships[base];
    const varUn = s.variant === 'A' || !!meta.variants[k];
    const un = baseUn && varUn;
    const tabs = vars.map(v => {
      const vv = PLAYER_SHIPS[v], vu = vv.variant === 'A' || meta.variants[v];
      return `<button class="vtab ${v === k ? 'on' : ''} ${vu ? '' : 'lockedv'}" data-s="var" data-k="${v}" data-b="${base}" data-tip="Variante ${vv.variant}: ${esc(vv.name)}${vu ? '' : '\nGesperrt – ' + esc(vv.quest.text)}">${vv.variant}${vu ? '' : ' 🔒'}</button>`;
    }).join('');
    const sysl = Object.keys(s.systems).filter(x => s.systems[x] > 0).map(x => `<span class="chip" data-tip="${SYSTEMS[x].name} Stufe ${s.systems[x]}\n${SYSTEMS[x].desc}">${icon(x, 'inl')}${s.systems[x]}</span>`).join('');
    let foot = '';
    if (!baseUn) foot = `<button data-s="buyship" data-k="${base}" ${meta.dust < PLAYER_SHIPS[base].cost ? 'disabled' : ''} data-tip="Gesperrt\nSchiffe werden mit Sternenstaub freigeschaltet (du hast ✦ ${meta.dust}). Sternenstaub gibt es am Ende jedes Flugs. Zum Ausprobieren: Forschung → Testmodus.">Schiff freischalten – ✦ ${PLAYER_SHIPS[base].cost}</button>`;
    else if (!varUn) {
      const best = meta.best[base] || {};
      const prog = Math.min(s.quest.n, s.quest.type === 'kills' ? best.kills || 0 : s.quest.type === 'captured' ? best.captured || 0 : s.quest.type === 'win' ? best.win || 0 : best.sector || 0);
      foot = `<div class="quest">${icon('event', 'inl')} <b>Quest:</b> ${esc(s.quest.text)} <span class="qprog">Bestwert ${prog}/${s.quest.n}</span></div>`;
    }
    cards += `<div class="shipcard ${un ? '' : 'locked'} ${hangarSel === k ? 'sel' : ''}" ${un ? `data-s="sel" data-k="${k}"` : ''}>
      <div class="vtabs">${tabs}</div>
      <img class="sthumb" src="${shipThumb(k)}" alt="">
      <div class="sname" style="color:${s.color}">${s.name}</div><div class="scls">${s.cls}</div>
      <div class="sdesc">${s.desc}</div>
      <div class="sstat">${icon('hull', 'inl')} ${s.hull} · ${icon('reactor', 'inl')} ${s.reactor} · ${icon('scrap', 'inl')} ${s.scrap} · ${icon('missile', 'inl')} ${s.missiles}</div>
      <div class="sstat">${sysl}</div>
      <div class="sstat">Waffen: ${s.weapons.map(w => WEAPONS[w].name).join(', ')}</div>
      <div class="sstat crewrow">${s.crew.map(c => `<img class="portrait sm" src="${racePortrait(c[0])}" alt="" data-tip="${RACES[c[0]].name}\n${RACES[c[0]].desc}">`).join('')}</div>
      ${foot}
    </div>`;
  }
  const dv = normDiff(dk), dd = diffFor(dv);
  const dbtns = `<div class="diffbox" data-tip="Schwierigkeit (1–10)\nHöher: stärkere Gegner, weniger Schrott, schnellere Flotte, höhere Preise – aber mehr Sternenstaub."><label>Schwierigkeit <b id="dval">${dd.name}</b> <small id="ddust">Sternenstaub ×${dd.dust.toFixed(1)}</small></label><input type="range" id="diffSlider" min="1" max="10" step="1" value="${dv}"></div>`;
  showScreen(`<div class="menu wide"><div class="mhead"><button data-s="back">Zurück</button><div><h1 class="small">Hangar</h1><div class="dust">✦ ${meta.dust} Sternenstaub</div><div class="hnote">Gesperrte Schiffe: mit Sternenstaub freischalten · zum Testen alles freischalten unter <b>Forschung → Testmodus</b></div></div>
    <div class="startcol"><div class="diffrow">${dbtns}</div><button data-s="start" class="hl startbtn">${icon('exit')} Mit ${PLAYER_SHIPS[hangarSel].name} starten</button></div></div>
    <div class="shipgrid">${cards}</div></div>`, (a, el) => {
    if (a === 'back') showMainMenu();
    if (a === 'sel') { hangarSel = el.dataset.k; showHangar(); }
    if (a === 'var') {
      hangarVar[el.dataset.b] = el.dataset.k;
      const v = PLAYER_SHIPS[el.dataset.k];
      if (meta.ships[v.base] && (v.variant === 'A' || meta.variants[el.dataset.k])) hangarSel = el.dataset.k;
      showHangar();
    }

    if (a === 'buyship') { if (buyShip(el.dataset.k)) { hangarSel = el.dataset.k; Sfx.play('buy'); } showHangar(); }
    if (a === 'start') startRun(hangarSel, normDiff(meta.lastDiff));
  });
  const sl = document.getElementById('diffSlider');
  if (sl) sl.addEventListener('input', () => {
    meta.lastDiff = +sl.value; saveMeta();
    const d = diffFor(+sl.value);
    document.getElementById('dval').textContent = d.name;
    document.getElementById('ddust').textContent = `Sternenstaub ×${d.dust.toFixed(1)}`;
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
    h += `<div class="ritem"><b><img class="portrait sm" src="${racePortrait(r)}" alt=""> ${RACES[r].name}</b><small>${RACES[r].desc}</small>
      ${meta.races[r] ? '<span class="max">FREIGESCHALTET</span>' : `<button data-s="race" data-k="${r}" ${meta.dust < RACE_UNLOCK_COST[r] ? 'disabled' : ''}>Freischalten – ✦ ${RACE_UNLOCK_COST[r]}</button>`}</div>`;
  }
  h += `</div><h3>Testmodus</h3><p class="note">Schaltet sofort alle Schiffe, Varianten und Völker frei – zum Ausprobieren, ohne erst Sternenstaub zu sammeln oder Quests zu erfüllen.</p>
    <div class="row"><button data-s="back">Zurück</button><button data-s="testall" class="hl2">Alles freischalten (Testmodus)</button><button data-s="reset" class="danger">Fortschritt zurücksetzen</button></div></div>`;
  showScreen(h, (a, el) => {
    if (a === 'back') showMainMenu();
    if (a === 'buy') { if (buyMetaUpgrade(el.dataset.k)) Sfx.play('buy'); showResearch(); }
    if (a === 'race') { if (buyRace(el.dataset.k)) Sfx.play('buy'); showResearch(); }
    if (a === 'testall') {
      for (const k of BASE_SHIPS) meta.ships[k] = true;
      for (const k in SHIP_VARIANTS) meta.variants[k] = true;
      for (const r in RACES) meta.races[r] = true;
      saveMeta(); Sfx.play('buy'); showResearch();
    }
    if (a === 'reset') {
      if (el.dataset.armed) { resetMeta(); showResearch(); }
      else { el.dataset.armed = '1'; el.textContent = 'Wirklich alles löschen? Nochmal klicken'; }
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
  <h3>Ziel</h3><p>Fliehe durch 6 Sektoren vor der Hegemonie-Flotte und besiege im letzten Sektor ihr Flaggschiff – zweimal: Nach dem ersten Gefecht flieht es zu einem anderen Leuchtfeuer und stellt sich dort neu bemannt und schwerer bewaffnet. Jeder Sprung kostet Treibstoff, und die rote Flottenfront rückt mit jedem Sprung vor. Erkunden lohnt sich trotzdem: Jedes Leuchtfeuer kann Beute bringen, Läden findest du oft erst unterwegs, und beim Sektorwechsel verkauft ihr die Kartendaten – je mehr Leuchtfeuer ihr besucht habt, desto mehr Schrott (ab 12 zusätzlich Treibstoff). Am Ausgang jedes Sektors wählst du zwischen zwei Routen mit unterschiedlichem Charakter.</p>
  <h3>Steuerung</h3><ul>
    <li><b>Leertaste</b>: Pause (Befehle gehen auch pausiert) · <b>F</b>: doppelte Geschwindigkeit</li>
    <li><b>Crew</b>: Linksklick wählt aus (Shift: mehrere, oder Rahmen ziehen). Dann Links- oder Rechtsklick auf einen Raum, um sie dorthin zu schicken.</li>
    <li><b>Energie</b>: Linksklick auf ein System gibt Reaktorenergie, Rechtsklick (oder Shift) nimmt sie weg.</li>
    <li><b>Waffen</b>: Klick auf eine Waffe schaltet sie ein, weiterer Klick wählt ein Ziel (Raum auf dem Feindschiff). Waffen feuern automatisch, sobald sie geladen sind. Rechtsklick: Waffe aus. Tasten <b>1–4</b>. Shift+Klick auf Ziel: direkt nächste Waffe zielen.</li>
    <li><b>Touch</b>: Tippen = Linksklick. Langes Drücken auf System, Waffe oder Crew = Rechtsklick (Energie weg, Waffe aus, Crew zur Auswahl hinzufügen). Langes Drücken auf dem Spielfeld zeigt Infos.</li>
    <li><b>Standardziele</b>: Im Waffenfeld 📌 antippen speichert das aktuelle Ziel als Standard (oder im Schiffsmenü unter „Waffen“ festlegen). <b>Z</b> oder der Knopf „Standardziele“ richtet alle Waffen darauf aus. Die Reihenfolge der Waffen änderst du im Schiffsmenü.</li>
    <li><b>J</b>: Sternenkarte / Springen · <b>U</b>: Schiff aufrüsten · <b>C</b>: Tarnen · <b>T</b>: Entern</li>
  </ul>
  <h3>Kampf</h3><ul>
    <li>Jede Schildschicht blockt einen Laser-, Splitter- oder Ionentreffer. Raketen ignorieren Schilde, Strahlen verlieren pro Schicht 1 Schaden.</li>
    <li>Ionen sperren Systemenergie für einige Sekunden.</li>
    <li>Treffer beschädigen den Rumpf und das System im getroffenen Raum. Crew repariert Systeme, löscht Feuer und flickt Breschen im eigenen Raum automatisch.</li>
    <li>Besetzte Stationen (Cockpit, Antrieb, Waffen, Schilde) geben Boni. Ohne Pilot im Cockpit: kein Ausweichen und kein FTL!</li>
    <li>Tötest du die gesamte feindliche Crew (per Teleporter), kaperst du das Schiff – mit besserer Beute.</li>
    <li>Verteidiger kämpfen auf dem eigenen Schiff 30 % stärker (Heimvorteil). Schicke mehrere Crewmitglieder gleichzeitig gegen Enterer.</li>
    <li>Ist der FTL-Antrieb geladen, kannst du jederzeit aus einem Kampf fliehen.</li>
    <li>Feuern beendet die eigene Tarnung. Jede Hüllenbresche senkt die maximalen Rumpfpunkte um 2, bis sie geflickt ist.</li>
    <li>Systeme und Reaktor lassen sich nur an Handelsposten aufrüsten. Läden erkennt ihr auf der Karte erst mit Sensoren Stufe 3 (oder Fernscanner).</li>
    <li>Im letzten Sektor gibt es keine Verfolgerflotte mehr: Das Flaggschiff zieht bei jedem eurer Sprünge weiter und übernimmt Leuchtfeuer, auf denen Garnisonen zurückbleiben.</li>
    <li><b>Türen & Luftschleusen</b>: Klicke eine Tür an, um sie zu öffnen oder zu schließen. Luftschleusen an den Längsseiten entlüften einzelne Räume – so erstickst du Feuer und Enterer (Vorsicht: auch deine Crew). Jeder Raum hat eigenen Sauerstoff, der durch offene Türen ausgeglichen wird. Höhere Stufen des Türsystems machen Türen stabiler; Feinde müssen geschlossene Türen aufbrechen.</li>
  </ul>
  <h3>Völker</h3><ul>${Object.values(RACES).map(r => `<li><b style="color:${r.color}">${r.name}</b>: ${r.desc}</li>`).join('')}</ul>
  <h3>Dauerhafter Fortschritt</h3><p>Am Ende jedes Fluges erhältst du Sternenstaub ✦. Damit erforschst du im Hauptmenü dauerhafte Verbesserungen, schaltest neue Schiffe und Völker frei. Jedes Schiff hat zwei weitere Varianten (B und C), die du über Quests freischaltest – die Aufgabe steht im Hangar. Die Schwierigkeit (Regler 1–10 im Hangar) verändert Gegner, Beute, Preise, Tempo der Flotte und den erhaltenen Sternenstaub.</p>`;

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
      <div>Erkundete Leuchtfeuer</div><b>${(s.explored || 0) + (game.map && !game.map.final ? exploredCount() : 0)}</b>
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

// ---------- Tooltips ----------
const ACT_NAMES = { door: 'bricht eine Tür auf', man: 'besetzt eine Station', repair: 'repariert', fire: 'löscht Feuer', breach: 'flickt eine Bresche', fight: 'kämpft', sabotage: 'sabotiert', walk: 'unterwegs', idle: 'bereit' };
function crewTip(c) {
  const sk = Object.keys(SKILLS).map(k => `${SKILLS[k].name} ${c.skill(k)}`).join(' · ');
  return `${c.name} (${c.R.name}${c.side === 'enemy' ? ', Feind' : ''})\nGesundheit ${Math.ceil(c.hp)}/${c.maxHp} · ${ACT_NAMES[c.action] || ''}\n${sk}\n${c.R.desc}`;
}
function nodeTip(n, ic, reach, behind, isCur) {
  const names = { conquered: 'Von der Hegemonie übernommen' + (n.garrison ? ' – Garnison!' : ''), store: 'Laden', exit: 'Sektorausgang', boss: 'Flaggschiff der Hegemonie', combat: 'Feindliches Schiff', event: 'Ereignis', empty: 'Leeres Leuchtfeuer' };
  let t = isCur ? 'Euer Standort' : n.visited ? 'Besucht: ' + (names[n.type] || 'Leuchtfeuer') : ic ? names[n.type] : 'Unbekanntes Leuchtfeuer';
  if (behind) t += '\nVon der Hegemonie-Flotte überrannt: Hier wartet ein Elite-Jäger!';
  if (reach) t += '\nKlicken zum Springen (1 Treibstoff).';
  else if (!isCur) t += '\nNicht direkt erreichbar.';
  return t;
}
function shipTip(ship) {
  const own = ship.side === 'player';
  return `${ship.name}${own ? '' : ' (Feind)'}\nRumpf ${ship.hull}/${ship.maxHull} · Schilde ${ship.shieldLayers}/${ship.maxShieldLayers()} · Ausweichen ${ship.evasion()} %\nSauerstoff ${Math.round(ship.oxygen)} %${ship.cloakT > 0 ? ' · getarnt' : ''}`;
}
function roomTip(ship, r) {
  const own = ship.side === 'player';
  const lines = [];
  if (r.sys) {
    const s = ship.systems[r.sys];
    lines.push(`${SYSTEMS[r.sys].name} (Stufe ${s.level})${own ? '' : ' – Feind'}`);
    let st = `Energie ${ship.eff(r.sys)}/${s.level}`;
    if (s.damage) st += ` · ${s.damage} beschädigt`;
    if (s.ion) st += ` · ${s.ion} ionisiert`;
    lines.push(st + ` · Luft ${Math.round(r.o2)} %`);
    const m = ship.manning[r.sys];
    if (m && enemyVisible(ship)) lines.push(`Besetzt von ${m.name}`);
    lines.push(SYSTEMS[r.sys].desc);
  } else if (r.slot) lines.push(`Leerer Raum`, `Hier kann ${SYSTEMS[r.slot].name} installiert werden (im Laden).`);
  else lines.push('Korridor', `Luft ${Math.round(r.o2)} %`);
  if (r.fire > 0) lines.push('FEUER: verletzt Crew und beschädigt Systeme. Crew im Raum löscht es.');
  if (r.breach > 0) lines.push('HÜLLENBRESCHE: Sauerstoff entweicht. Crew im Raum flickt sie.');
  if (!own && !enemyVisible(ship)) lines.push('Sensoren offline: Crew nicht sichtbar.');
  if (!own && game.targeting != null) lines.push('Klicken: Waffe auf diesen Raum richten.');
  else if (!own && game.teleMode) lines.push('Klicken: Enterkommando hierher beamen.');
  else if (game.selected.length && game.selected.some(c => c.ship === ship)) lines.push('Klicken: ausgewählte Crew hierher schicken.');
  else if (own) lines.push('Tipp: Crew auswählen und hier klicken, um sie herzuschicken.');
  else lines.push('Tipp: Waffe anklicken und dann diesen Raum, um ihn anzugreifen.');
  return lines.join('\n');
}
function doorTip(ship, d) {
  const own = ship.side === 'player';
  const lvl = ship.doorLevel();
  const state = d.broken > 0 ? `aufgebrochen (repariert sich in ${Math.ceil(d.broken)} s)` : ship.doorOpen(d) ? 'offen' : 'geschlossen';
  if (d.ext) {
    const r = ship.rooms[d.a];
    const rn = r.sys ? SYSTEMS[r.sys].name : 'Korridor';
    return `Luftschleuse – ${rn}${own ? '' : ' (Feind)'}\nZustand: ${state} · Luft im Raum ${Math.round(r.o2)} %\nOffen: Die Luft des Raums entweicht ins All. Feuer erstickt, Eindringlinge (und eigene Crew) ersticken.${own ? '\nKlicken: ' + (d.open ? 'schließen und wieder belüften' : 'öffnen und Raum entlüften') : ''}`;
  }
  return `Tür (Türsystem Stufe ${lvl})${own ? '' : ' (Feind)'}\nZustand: ${state} · Haltbarkeit ${Math.ceil(d.hp || 0)}/${ship.doorMaxHp()}\nGeschlossene Türen halten Luft und Feuer zurück. Feindliche Crew muss sie aufbrechen; eigene Crew geht einfach durch.${own ? '\nKlicken: ' + (d.open ? 'schließen' : 'dauerhaft öffnen') : ''}`;
}
function canvasTip(x, y) {
  // Crew
  let best = null, bd = 13;
  for (const c of game.crew) {
    if (c.dead || !c.ship || !enemyVisible(c.ship)) continue;
    const p = crewScreenPos(c), d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) { bd = d; best = c; }
  }
  if (best) return crewTip(best) + (best.side === 'player' ? '\nKlicken zum Auswählen.' : '');
  const hd = hitDoor(x, y);
  if (hd) return doorTip(hd.ship, hd.door);
  for (const ship of [game.player, game.enemy]) {
    if (!ship || ship.dead) continue;
    const gfx = getShipGfx(ship);
    for (let i = 0; i < ship.weapons.length; i++) {
      const m = gfx.mounts[i];
      if (!m) continue;
      const mx = ship.ox - gfx.P + m.x, my = ship.oy - gfx.P + m.y;
      if (Math.hypot(mx - x, my - y) < 11) {
        const w = ship.weapons[i], def = WEAPONS[w.key];
        const vis = ship.side === 'player' || game.player.eff('sensors') >= 2;
        return `${def.name}${ship.side === 'player' ? '' : ' (Feind)'}\n${weaponInfo(w.key)}${vis ? `\nLadung ${Math.floor(w.charge / def.charge * 100)} %${w.powered ? '' : ' · ohne Energie'}` : ''}`;
      }
    }
  }
  const hit = hitRoom(x, y);
  if (hit) return roomTip(hit.ship, hit.ship.rooms[hit.room]);
  for (const ship of [game.player, game.enemy]) {
    if (!ship || ship.dead) continue;
    const e = shieldEllipse(ship);
    if (((x - e.cx) / e.rx) ** 2 + ((y - e.cy) / e.ry) ** 2 <= 1) return shipTip(ship);
  }
  return null;
}
let tipPt = null, tipTouch = false, tipTimer = null, touchTipUntil = 0;
function initTips() {
  window.addEventListener('pointermove', ev => { tipTouch = ev.pointerType === 'touch'; tipPt = { x: ev.clientX, y: ev.clientY }; updateTip(); });
  window.addEventListener('pointerdown', ev => {
    tipTouch = ev.pointerType === 'touch';
    tipPt = { x: ev.clientX, y: ev.clientY };
    if (tipTouch) {
      clearTimeout(tipTimer);
      const id = ev.pointerId;
      tipTimer = setTimeout(() => { touchTipUntil = performance.now() + 3500; updateTip(); }, 450);
      const cancel = e => { if (e.pointerId === id) { clearTimeout(tipTimer); window.removeEventListener('pointerup', cancel); } };
      window.addEventListener('pointerup', cancel);
    }
  }, true);
  document.addEventListener('pointerleave', () => { tipPt = null; updateTip(); });
  window.addEventListener('blur', () => { tipPt = null; updateTip(); });
}
function updateTip() {
  const tip = $('tooltip');
  if (!tip) return;
  let text = null;
  if (tipPt && !(game.drag && game.drag.active) && (!tipTouch || performance.now() < touchTipUntil)) {
    const el = document.elementFromPoint(tipPt.x, tipPt.y);
    const t = el && el.closest && el.closest('[data-tip]');
    if (t) text = t.getAttribute('data-tip');
    else if (el && el.id === 'view' && game.mode === 'play' && !game.modal && game.player) {
      const m = canvasPos({ clientX: tipPt.x, clientY: tipPt.y });
      text = canvasTip(m.x, m.y);
    }
  }
  if (!text) { tip.hidden = true; return; }
  const lines = text.split('\n');
  const html = `<b>${esc(lines[0])}</b>` + lines.slice(1).map(l => `<div>${esc(l)}</div>`).join('');
  if (tip._h !== html) { tip.innerHTML = html; tip._h = html; }
  tip.hidden = false;
  const r = $('game').getBoundingClientRect();
  const sc = r.width / VIEW_W;
  let lx = (tipPt.x - r.left) / sc + 16, ly = (tipPt.y - r.top) / sc + 18;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  if (lx + w > VIEW_W - 8) lx = (tipPt.x - r.left) / sc - w - 12;
  if (ly + h > VIEW_H - 8) ly = (tipPt.y - r.top) / sc - h - 12;
  tip.style.left = Math.max(6, lx) + 'px';
  tip.style.top = Math.max(6, ly) + 'px';
}
