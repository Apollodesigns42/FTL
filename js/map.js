'use strict';
// ======================================================================
//  Sternenkarte: Sektorgenerierung, Springen, Leuchtfeuer auflösen
// ======================================================================

const MAP_W = 860, MAP_H = 420;
const FRONT_STEP = 62;

function genSector(idx) {
  const nodes = [];
  const add = (x, y, type) => { const n = { id: nodes.length, x, y, type, visited: false, links: [] }; nodes.push(n); return n; };
  const start = add(40, randInt(120, MAP_H - 120), 'empty');
  const exit = add(MAP_W - 40, randInt(80, MAP_H - 80), SECTORS[idx - 1].final ? 'boss' : 'exit');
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
  const stores = mids.filter(n => n.x > 180 && n.x < MAP_W - 120).slice(0, 2);
  for (const s of stores) s.type = 'store';
  for (const n of nodes) {
    if (n.type) continue;
    n.type = weightedPick(['combat', 'event', 'empty'], t => ({ combat: 40, event: 46, empty: 10 }[t]));
  }
  for (const n of nodes) n.planet = chance(0.4) ? { hue: randInt(0, 360), r: randInt(40, 110), x: rand(0.6, 0.95), y: rand(0.2, 0.8) } : null;
  start.visited = true;
  return { nodes, current: start.id, frontX: -90, idx, exit: exit.id };
}

function currentNode() { return game.map.nodes[game.map.current]; }

function canSeeNode(n) {
  if (n.visited || n.type === 'store' || n.type === 'exit' || n.type === 'boss') return true;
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
  game.map.frontX += FRONT_STEP;
  game.map.current = id;
  game.stats.jumps++;
  if (game.hasModule('nano') && game.player.hull < game.player.maxHull) game.player.hull++;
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
  if (n.x < game.map.frontX) {
    showEvent({
      title: 'Hegemonie-Flotte!',
      text: 'Die Hegemonie-Flotte hat dieses Gebiet bereits erreicht! Ein schwer bewaffnetes Jagdschiff stellt euch sofort.',
      choices: [{ t: 'Kampf!', fn: () => { closeModal(); startCombat(genEnemy(game.sector, { elite: true, faction: 'Hegemonie', race: 'mensch', noFlee: true }), { elite: true }); } }],
    });
    return;
  }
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
        text: 'Vor euch liegt das Flaggschiff der Hegemonie, „Unerbittlich“. Wenn ihr es zerstört, bricht die Verfolgung zusammen und ihr seid frei.\n\nEs gibt kein Zurück.',
        choices: [{ t: 'Für die Freiheit!', fn: () => { closeModal(); startCombat(genBoss(), { boss: true }); } }],
      });
      break;
    }
    default:
      showEvent({ title: 'Leuchtfeuer', text: pick(EMPTY_TEXTS), choices: [{ t: 'Weiter', fn: closeModal }] });
  }
  if (n.type === 'store') game.atStore = n;
}

function offerExit() {
  showEvent({
    title: 'Sektorausgang',
    text: `Das Ausgangsleuchtfeuer von ${SECTORS[game.sector - 1].name}. Von hier aus könnt ihr in den nächsten Sektor springen: ${SECTORS[game.sector].name}.`,
    choices: [
      { t: `In den nächsten Sektor springen (1 ⛽)`, disabled: game.fuel <= 0, fn: nextSector },
      { t: 'Noch hierbleiben', fn: closeModal },
    ],
  });
}

function nextSector() {
  if (game.fuel <= 0) return;
  closeModal();
  game.fuel--;
  game.sector++;
  game.stats.sectors = game.sector;
  game.map = genSector(game.sector);
  game.warpT = 1.4;
  Sfx.play('jump');
  game.toast(`Sektor ${game.sector}: ${SECTORS[game.sector - 1].name}`, 'good');
  setTimeout(() => {
    showEvent({
      title: SECTORS[game.sector - 1].name,
      text: game.sector === SECTORS.length
        ? 'Der Kernraum der Hegemonie. Irgendwo hier wartet das Flaggschiff. Bereitet euch gut vor.'
        : `Ihr erreicht Sektor ${game.sector}: ${SECTORS[game.sector - 1].name}. Die Hegemonie-Flotte ist euch dicht auf den Fersen.`,
      choices: [{ t: 'Weiter', fn: closeModal }],
    });
  }, 700);
}

// Treiben ohne Treibstoff
function driftForHelp() {
  closeModal();
  game.map.frontX += FRONT_STEP * 1.5;
  if (chance(0.55)) {
    const f = randInt(2, 4);
    game.fuel += f;
    showEvent({ title: 'Notsignal', text: `Ein vorbeifliegender Händler hört euren Notruf und verkauft euch ${f} Treibstoff zum Freundschaftspreis.`, choices: [{ t: 'Danke!', fn: closeModal }] });
  } else {
    showEvent({ title: 'Notsignal', text: 'Euer Notruf lockt leider Piraten an!', choices: [{ t: 'Kampf!', fn: () => { closeModal(); startCombat(genEnemy(game.sector, {}), { driftFuel: true }); } }] });
  }
}
