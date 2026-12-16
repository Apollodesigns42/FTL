'use strict';
// ======================================================================
//  Sternenkarte: Sektorgenerierung, Springen, Leuchtfeuer auflösen
// ======================================================================

const MAP_W = 860, MAP_H = 420;
const FRONT_STEP = 58;

function genSector(idx) {
  const nodes = [];
  const add = (x, y, type) => { const n = { id: nodes.length, x, y, type, visited: false, links: [] }; nodes.push(n); return n; };
  const start = add(40, randInt(120, MAP_H - 120), 'empty');
  const exit = add(MAP_W - 40, randInt(80, MAP_H - 80), idx >= NUM_SECTORS ? 'boss' : 'exit');
  let tries = 0;
  while (nodes.length < 22 && tries < 3000) {
    tries++;
    const x = rand(90, MAP_W - 90), y = rand(30, MAP_H - 30);
    if (nodes.every(n => Math.hypot(n.x - x, n.y - y) > 78)) add(x, y, null);
  }
  const link = (a, b) => { if (a !== b && !a.links.includes(b.id)) { a.links.push(b.id); b.links.push(a.id); } };
  for (const n of nodes) {
    const near = nodes.filter(o => o !== n).map(o => ({ o, d: Math.hypot(o.x - n.x, o.y - n.y) })).sort((a, b) => a.d - b.d);
    let k = 0;
    for (const { o, d } of near) {
      if (k >= 3 || d > 165) break;
      if (n.links.length >= 4 || o.links.length >= 4) continue;
      link(n, o); k++;
    }
    if (!n.links.length) link(n, near[0].o);
  }
  // Zusammenhang sicherstellen
  for (;;) {
    const seen = new Set([start.id]);
    const q = [start];
    while (q.length) { const n = q.shift(); for (const l of n.links) if (!seen.has(l)) { seen.add(l); q.push(nodes[l]); } }
    if (seen.size === nodes.length) break;
    let best = null;
    for (const a of nodes) if (seen.has(a.id)) for (const b of nodes) if (!seen.has(b.id)) {
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (!best || d < best.d) best = { a, b, d };
    }
    link(best.a, best.b);
  }
  // Typen verteilen
  const mids = shuffle(nodes.filter(n => n.type === null));
  const stores = mids.filter(n => n.x > 160 && n.x < MAP_W - 100).slice(0, curSec().stores || 3);
  for (const s of stores) s.type = 'store';
  for (const n of nodes) {
    if (n.type) continue;
    const cs = curSec();
    n.type = weightedPick(['combat', 'event', 'empty'], t => ({ combat: cs.combatW || 40, event: cs.eventW || 46, empty: 10 }[t]));
  }
  for (const n of nodes) n.planet = chance(0.4) ? { hue: randInt(0, 360), r: randInt(40, 110), x: rand(0.6, 0.95), y: rand(0.2, 0.8) } : null;
  start.visited = true;
  const final = idx >= NUM_SECTORS;
  if (final) { game.bossNode = exit.id; }
  return { nodes, current: start.id, frontX: final ? -1e9 : -90, idx, exit: exit.id, final };
}

function currentNode() { return game.map.nodes[game.map.current]; }

function canSeeNode(n) {
  // Läden erst mit vollen Sensoren (Stufe 3) oder Fernscanner sichtbar
  if (n.visited || n.type === 'exit' || n.type === 'boss' || n.type === 'conquered') return true;
  if (game.hasModule('scanner') || game.player.eff('sensors') >= 3) return true;
  return false;
}

function jumpTo(id) {
  const from = currentNode();
  if (!from.links.includes(id)) return;
  if (game.fuel <= 0) { game.toast('Kein Treibstoff!', 'bad'); return; }
  if (game.inCombat && game.player.ftl < 1) { game.toast('FTL-Antrieb ist noch nicht geladen.', 'bad'); return; }
  closeModal();
  game.jumping = true;
  if (game.inCombat) leaveCombat();
  if (!(game.hasModule('fuelrec') && chance(0.3))) game.fuel--;
  else game.toast('Treibstoffrecycler: kein Verbrauch!', 'good');
  if (!game.map.final) game.map.frontX += FRONT_STEP * diff().front;
  game.map.current = id;
  game.stats.jumps++;
  if (game.map.final) bossMove(id);
  if (game.hasModule('nano') && game.player.hull < game.player.hullCap()) game.player.hull++;
  game.player.ftl = 0;
  game.warpT = 1.0;
  Sfx.play('jump');
  // Crew-Gesundheit erholt sich leicht zwischen den Leuchtfeuern
  const n = game.map.nodes[id];
  setTimeout(() => arriveAt(n), 650);
}

function arriveAt(n) {
  game.jumping = false;
  if (game.mode !== 'play') return;
  const wasVisited = n.visited;
  n.visited = true;
  game.bgPlanet = n.planet;
  game.atStore = null;
  if (n.type !== 'boss' && n.x < game.map.frontX) {
    showEvent({
      title: 'Hegemonie-Flotte!',
      text: 'Die Hegemonie-Flotte hat dieses Gebiet bereits erreicht! Ein schwer bewaffnetes Jagdschiff stellt euch sofort.',
      choices: [{ t: 'Kampf!', fn: () => { closeModal(); startCombat(genEnemy(game.sector, { elite: true, faction: 'Hegemonie', race: 'mensch', noFlee: true }), { elite: true }); } }],
    });
    return;
  }
  if (n.type === 'conquered' && n.garrison) {
    n.garrison = false;
    showEvent({
      title: 'Hegemonie-Garnison',
      text: 'Dieses Leuchtfeuer wurde vom Flaggschiff übernommen. Eine schwer bewaffnete Garnison hält hier Wache.',
      choices: [{ t: 'Kampf!', fn: () => { closeModal(); startCombat(genEnemy(game.sector, { elite: true, faction: 'Hegemonie', race: 'mensch', noFlee: true, name: 'Hegemonie-Garnison' }), { elite: true }); } }],
    });
    return;
  }
  if (n.type === 'conquered') { showEvent({ title: 'Übernommenes Leuchtfeuer', text: 'Hier weht die Flagge der Hegemonie. Die Garnison ist zerstört – sonst ist nichts mehr zu holen.', choices: [{ t: 'Weiter', fn: closeModal }] }); return; }
  if (wasVisited) {
    if (n.type === 'store') openStore(n);
    else if (n.type === 'exit') offerExit();
    else game.toast('Hier wart ihr bereits.', '');
    return;
  }
  switch (n.type) {
    case 'combat': {
      const e = genEnemy(game.sector);
      showEvent({
        title: 'Feindkontakt', text: pick(COMBAT_INTROS) + `\n\nGegner: ${e.name}`,
        choices: [{ t: 'Gefechtsstationen!', fn: () => { closeModal(); startCombat(e); } }],
      });
      // Gegner wurde bereits erzeugt; Crew gehört zum Spiel – falls Modal anders geschlossen wird, egal.
      break;
    }
    case 'event': presentEvent(randomEvent()); break;
    case 'store': {
      showEvent({
        title: 'Handelsposten', text: 'Ein Handelsposten! Händler verschiedenster Völker bieten ihre Waren an.',
        choices: [{ t: 'Laden betreten', fn: () => openStore(n) }, { t: 'Später', fn: closeModal }],
      });
      game.atStore = n;
      break;
    }
    case 'exit': offerExit(); break;
    case 'boss': {
      showEvent({
        title: 'Das Flaggschiff',
        text: (game.bossPhase || 1) === 1
          ? 'Vor euch liegt das Flaggschiff der Hegemonie, „Unerbittlich“. Wenn ihr es zerstört, bricht die Verfolgung zusammen und ihr seid frei.\n\nEs gibt kein Zurück.'
          : 'Ihr habt die „Unerbittlich“ eingeholt. Neu bemannt, repariert und mit schwerer Zweitbewaffnung samt Tarnfeld stellt sie sich zum letzten Gefecht.',
        choices: [{ t: 'Für die Freiheit!', fn: () => { closeModal(); startCombat(genBoss(game.bossPhase || 1), { boss: true }); } }],
      });
      break;
    }
    default: {
      // Auch ruhige Leuchtfeuer lohnen sich manchmal
      const r = Math.random();
      let fx = null, extra = '';
      if (r < 0.25) { fx = { scrap: [6, 14] }; extra = 'Eure Sensoren orten treibende Trümmer – ihr sammelt sie ein.'; }
      else if (r < 0.40) { fx = { fuel: 1 }; extra = 'In einer verlassenen Tankboje findet ihr noch einen Rest Treibstoff.'; }
      else if (r < 0.50) { fx = { missiles: randInt(1, 2) }; extra = 'Ein Munitionscontainer treibt im All – noch versiegelt.'; }
      const sum = fx ? applyFx(fx) : [];
      showEvent({ title: 'Leuchtfeuer', text: pick(EMPTY_TEXTS) + (fx ? '\n\n' + extra + '\n\n' + sum.join('\n') : ''), choices: [{ t: 'Weiter', fn: closeModal }] });
    }
  }
  if (n.type === 'store') game.atStore = n;
}

// Erkundungsbonus: Kartendaten jedes besuchten Leuchtfeuers werden beim Sektorwechsel verkauft
function exploredCount() {
  const m = game.map;
  return m.nodes.filter(n => n.visited && n.id !== 0 && n.id !== m.exit).length;
}
const MAP_FULL = 12;
function exploreBonus() {
  const n = exploredCount();
  return { n, scrap: Math.round(n * 3 * scrapMult() * (1 + 0.1 * (game.sector - 1))), fuel: n >= MAP_FULL ? 2 : 0 };
}
function exploreText() {
  const b = exploreBonus();
  return `Kartendaten: ${b.n} Leuchtfeuer erkundet → +${b.scrap} ⚙ beim Sprung${b.fuel ? ` und +${b.fuel} ⛽ für die vollständige Kartierung` : ` (ab ${MAP_FULL} erkundeten zusätzlich +2 ⛽)`}.`;
}

function exitOptions() {
  if (!game.exitOpts || game.exitOpts.sector !== game.sector) {
    let opts;
    if (game.sector + 1 >= NUM_SECTORS) opts = ['hegemonie'];
    else {
      const pool = MID_SECTORS.filter(k => !(game.route || []).includes(k));
      opts = shuffle(pool.length >= 2 ? pool : MID_SECTORS.slice()).slice(0, 2);
    }
    game.exitOpts = { sector: game.sector, opts };
  }
  return game.exitOpts.opts;
}

function offerExit() {
  const opts = exitOptions();
  const choices = opts.map(k => ({
    t: `Sprung nach „${SECTOR_TYPES[k].name}“ (1 ⛽) – ${SECTOR_TYPES[k].desc}`,
    disabled: game.fuel <= 0, special: true, fn: () => nextSector(k),
  }));
  choices.push({ t: 'Noch hierbleiben', fn: closeModal });
  showEvent({
    title: 'Sektorausgang',
    text: `Das Ausgangsleuchtfeuer von ${curSec().name}. ${opts.length > 1 ? 'Eure Navigatorin hat zwei mögliche Subraumrouten berechnet. Wohin geht es weiter?' : 'Von hier führt nur noch eine Route in den Kernraum der Hegemonie.'}\n\n${exploreText()}`,
    choices,
  });
}

function nextSector(key) {
  if (game.fuel <= 0) return;
  key = key || exitOptions()[0];
  closeModal();
  game.fuel--;
  const eb = exploreBonus();
  game.scrap += eb.scrap; game.fuel += eb.fuel;
  game.stats.explored = (game.stats.explored || 0) + eb.n;
  game.sector++;
  game.sectorKey = key;
  (game.route = game.route || []).push(key);
  game.stats.sectors = game.sector;
  game.map = genSector(game.sector);
  game.warpT = 1.4;
  Sfx.play('jump');
  game.toast(`Sektor ${game.sector}: ${curSec().name}`, 'good');
  checkQuests();
  setTimeout(() => {
    showEvent({
      title: curSec().name,
      text: (curSec().final
        ? 'Der Kernraum der Hegemonie. Hier gibt es keine Verfolgerflotte mehr – stattdessen zieht das Flaggschiff „Unerbittlich“ von Leuchtfeuer zu Leuchtfeuer und übernimmt eines nach dem anderen: Läden verschwinden, Garnisonen bleiben zurück. Seine Position ist auf der Sternenkarte markiert. Stellt es, bevor es den ganzen Sektor kontrolliert!'
        : `Ihr erreicht Sektor ${game.sector}: ${curSec().name}. ${curSec().desc} Die Hegemonie-Flotte ist euch dicht auf den Fersen.`)
        + (eb.n ? `\n\nDie Kartendaten von ${eb.n} erkundeten Leuchtfeuern bringen +${eb.scrap} ⚙${eb.fuel ? ` und +${eb.fuel} ⛽` : ''}.` : ''),
      choices: [{ t: 'Weiter', fn: closeModal }],
    });
  }, 700);
}

// Letzter Sektor: Das Flaggschiff zieht umher und übernimmt Leuchtfeuer
function bossMove(playerDest) {
  const m = game.map;
  if (game.bossNode == null) return;
  const cur = m.nodes[game.bossNode];
  if (game.map.current === game.bossNode) return;
  if (!chance(0.75)) return;
  const opts = cur.links.map(id => m.nodes[id]).filter(n => n.id !== m.current || n.id === playerDest);
  if (!opts.length) return;
  const next = weightedPick(opts, n => (n.conquered ? 1 : 4) + (n.id === playerDest ? 2 : 0));
  cur.type = 'conquered'; cur.conquered = true; cur.garrison = true; cur.store = null;
  if (cur.id === m.current) cur.visited = true;
  next.orig = next.type; next.type = 'boss'; next.visited = false;
  game.bossNode = next.id;
  const conquered = m.nodes.filter(n => n.conquered).length;
  game.toast(`Das Flaggschiff hat ein weiteres Leuchtfeuer übernommen (${conquered} von ${m.nodes.length}).`, 'warn');
}

// Flaggschiff flieht nach Phase 1 zu einem anderen Leuchtfeuer
function bossRetreat(e) {
  const c = shipCenter(e);
  game.flashes.push({ x: c.x, y: c.y, r: 160, life: 0.5, max: 0.5, col: '#cfe6ff' });
  game.warpT = 0.5;
  Sfx.play('jump');
  teleportBack(true);
  clearEnemyCrew(e);
  game.enemy = null;
  game.inCombat = false;
  game.projectiles = []; game.beams = [];
  game.targeting = null; game.teleMode = false;
  for (const w of game.player.weapons) w.target = null;
  game.stats.kills++;
  game.bossPhase = 2;
  // Neues Ziel: ein entferntes, noch nicht überranntes Leuchtfeuer
  const m = game.map, cur = currentNode();
  cur.type = 'empty';
  const dist = new Map([[cur.id, 0]]); const q = [cur.id];
  while (q.length) { const id = q.shift(); for (const l of m.nodes[id].links) if (!dist.has(l)) { dist.set(l, dist.get(id) + 1); q.push(l); } }
  const safe = m.nodes.filter(n => n !== cur && n.x > m.frontX + FRONT_STEP * 3);
  const cands = (safe.length ? safe : m.nodes.filter(n => n !== cur)).sort((a, b) => Math.abs(dist.get(a.id) - 3) - Math.abs(dist.get(b.id) - 3));
  const target = cands[0];
  target.type = 'boss'; target.visited = false; target.store = null;
  game.bossNode = target.id;
  const fx = { scrap: [40, 60], fuel: 3, missiles: 3 };
  const sum = applyFx(fx);
  showEvent({
    title: 'Das Flaggschiff flieht!',
    text: 'Schwer getroffen zündet die „Unerbittlich“ ihren Notantrieb und springt davon. Ihre Reservecrew wird sie neu bemannen, die Schäden reparieren und eine zweite Waffenbatterie hochfahren.\n\nEure Sensoren haben den Zielpunkt erfasst – er ist auf der Sternenkarte markiert. Repariert euch, solange ihr könnt.\n\n' + sum.join('\n'),
    choices: [{ t: 'Verfolgung aufnehmen', fn: closeModal }],
  });
  checkQuests();
}

// Treiben ohne Treibstoff
function driftForHelp() {
  closeModal();
  if (!game.map.final) game.map.frontX += FRONT_STEP * 1.5 * diff().front;
  else bossMove(game.map.current);
  if (chance(0.55)) {
    const f = randInt(2, 4);
    game.fuel += f;
    showEvent({ title: 'Notsignal', text: `Ein vorbeifliegender Händler hört euren Notruf und verkauft euch ${f} Treibstoff zum Freundschaftspreis.`, choices: [{ t: 'Danke!', fn: closeModal }] });
  } else {
    showEvent({ title: 'Notsignal', text: 'Euer Notruf lockt leider Piraten an!', choices: [{ t: 'Kampf!', fn: () => { closeModal(); startCombat(genEnemy(game.sector, {}), { driftFuel: true }); } }] });
  }
}
