'use strict';
// ======================================================================
//  Textereignisse
//  Ergebnis-Effekte (fx): scrap, fuel, missiles, hull, crew (Volk|'random'),
//  loseCrew, crewDmg, weapon ('random'|key), module ('random'), sysDmg,
//  combat ({...genEnemy-Optionen}), reactor, store
// ======================================================================

const hasRace = r => () => game.crew.some(c => !c.dead && c.side === 'player' && c.race === r);
const sysAtLeast = (k, n) => () => game.player.systems[k] && game.player.systems[k].level >= n;
const canPay = n => () => game.scrap >= n;

const EVENTS = [
  {
    id: 'distress', w: 3,
    text: 'Ein Notruf: Ein ziviler Frachter treibt mit ausgefallenem Antrieb im All. Die Besatzung fleht um Hilfe.',
    choices: [
      { t: 'Andocken und helfen.', res: [
        { w: 5, text: 'Ihr helft bei der Reparatur. Als Dank überlässt euch die Crew einen Teil der Ladung.', fx: { scrap: [15, 30], fuel: [1, 3] } },
        { w: 2, text: 'Ein Crewmitglied des Frachters möchte sich euch anschließen.', fx: { crew: 'random', scrap: [5, 10] } },
        { w: 3, text: 'Es war eine Falle! Piraten tauchen hinter dem Frachter auf.', fx: { combat: {} } },
      ] },
      { t: '[Krankenstation] Medizinische Hilfe anbieten.', req: sysAtLeast('medbay', 1), res: [
        { w: 1, text: 'Ihr versorgt die Verletzten. Ein dankbarer Arzt schließt sich euch an.', fx: { crew: 'random', scrap: [10, 20] } },
      ] },
      { t: 'Ignorieren und weiterfliegen.', res: [{ w: 1, text: 'Ihr lasst den Frachter hinter euch zurück.', fx: {} }] },
    ],
  },
  {
    id: 'trader', w: 2,
    text: 'Ein fliegender Händler kreuzt euren Weg. „Treibstoff gefällig? Frisch raffiniert!“',
    choices: [
      { t: '3 Treibstoff für 15 Schrott kaufen.', req: canPay(15), res: [{ w: 1, text: 'Handel abgeschlossen.', fx: { scrap: -15, fuel: 3 } }] },
      { t: '4 Raketen für 20 Schrott kaufen.', req: canPay(20), res: [{ w: 1, text: 'Handel abgeschlossen.', fx: { scrap: -20, missiles: 4 } }] },
      { t: 'Den Händler überfallen.', res: [
        { w: 1, text: 'Der Händler ist bewaffnet und wehrt sich!', fx: { combat: { name: 'Bewaffneter Händler', noFlee: true } } },
      ] },
      { t: 'Ablehnen.', res: [{ w: 1, text: 'Der Händler zuckt mit den Schultern und fliegt weiter.', fx: {} }] },
    ],
  },
  {
    id: 'station', w: 3,
    text: 'Eine verlassene Forschungsstation dreht sich langsam um einen toten Mond. Die Lichter flackern noch.',
    choices: [
      { t: 'Ein Erkundungsteam schicken.', res: [
        { w: 4, text: 'Das Team findet wertvolle Ersatzteile.', fx: { scrap: [20, 40] } },
        { w: 2, text: 'Im Labor liegt eine funktionstüchtige Waffe!', fx: { weapon: 'random' } },
        { w: 2, text: 'Eine Sicherheitsdrohne greift das Team an. Es entkommt verletzt.', fx: { crewDmg: 40 } },
        { w: 1, text: 'Eine Explosion erschüttert die Station – ein Crewmitglied kehrt nicht zurück.', fx: { loseCrew: 1 } },
      ] },
      { t: '[Mechanoid] Den Stationscomputer hacken.', req: hasRace('mechanoid'), res: [
        { w: 1, text: 'Der Mechanoid lädt die Datenbanken herunter und öffnet den Tresor.', fx: { scrap: [30, 45], module: 'random' } },
      ] },
      { t: 'Weiterfliegen.', res: [{ w: 1, text: 'Manche Geheimnisse sollten ruhen.', fx: {} }] },
    ],
  },
  {
    id: 'asteroids', w: 2,
    text: 'Euer Sprung endet mitten in einem dichten Asteroidenfeld!',
    choices: [
      { t: 'Vorsichtig hindurchmanövrieren.', res: [
        { w: 3, text: 'Ein paar Brocken streifen den Rumpf.', fx: { hull: -3 } },
        { w: 2, text: 'Ihr kommt unbeschadet durch und sammelt sogar etwas Erz ein.', fx: { scrap: [10, 20] } },
        { w: 1, text: 'Ein großer Asteroid trifft euch schwer.', fx: { hull: -6, sysDmg: 1 } },
      ] },
      { t: '[Antrieb 4] Mit Vollschub durch.', req: sysAtLeast('engines', 4), res: [
        { w: 1, text: 'Eure starken Triebwerke tragen euch mühelos hindurch. Unterwegs schürft ihr wertvolles Erz.', fx: { scrap: [25, 35] } },
      ] },
      { t: '[Schilde 4] Schilde voll aufladen.', req: sysAtLeast('shields', 4), res: [
        { w: 1, text: 'Die Brocken prallen an den Schilden ab.', fx: { scrap: [5, 15] } },
      ] },
    ],
  },
  {
    id: 'mercenary', w: 2,
    text: 'In einer Raumkneipe bietet ein abgehalfterter Söldner seine Dienste an.',
    choices: [
      { t: 'Für 35 Schrott anheuern.', req: canPay(35), res: [{ w: 1, text: 'Der Söldner packt seine Sachen und kommt an Bord.', fx: { scrap: -35, crew: 'random' } }] },
      { t: 'Ablehnen.', res: [{ w: 1, text: '„Euer Verlust.“', fx: {} }] },
    ],
  },
  {
    id: 'tribute', w: 2,
    text: 'Ein Kryll-Kriegsschiff versperrt den Weg. „Zahlt Tribut, Weichhäute – oder sterbt!“',
    choices: [
      { t: '25 Schrott zahlen.', req: canPay(25), res: [{ w: 1, text: 'Die Kryll nehmen den Tribut und ziehen ab.', fx: { scrap: -25 } }] },
      { t: '[Kryll] Euer Kryll fordert den Anführer zum Ehrenduell.', req: hasRace('kryll'), res: [
        { w: 3, text: 'Euer Kryll gewinnt das Duell! Die Kryll zollen Respekt und überlassen euch Beute.', fx: { scrap: [20, 35], missiles: 3 } },
        { w: 1, text: 'Euer Kryll verliert knapp, wird aber verschont. Die Kryll ziehen beeindruckt ab.', fx: { crewDmg: 60 } },
      ] },
      { t: 'Kämpfen!', res: [{ w: 1, text: 'Die Kryll kreischen vor Freude und greifen an!', fx: { combat: { race: 'kryll', faction: 'Kryll', noFlee: true } } }] },
    ],
  },
  {
    id: 'anomaly', w: 2,
    text: 'Eine schimmernde Raumanomalie pulsiert vor euch. Die Sensoren spielen verrückt.',
    choices: [
      { t: 'Näher heranfliegen.', res: [
        { w: 2, text: 'Die Anomalie lädt eure Reaktorkerne auf! +1 Reaktorenergie.', fx: { reactor: 1 } },
        { w: 3, text: 'Ein Energiestoß beschädigt eure Systeme.', fx: { sysDmg: 2, hull: -2 } },
        { w: 2, text: 'Nichts geschieht – bis auf ein seltsames Summen im Rumpf.', fx: {} },
      ] },
      { t: '[Sensoren 2] Die Anomalie zuerst scannen.', req: sysAtLeast('sensors', 2), res: [
        { w: 1, text: 'Eure Scans zeigen einen sicheren Weg ins Zentrum. Ihr erntet die Energie gefahrlos.', fx: { reactor: 1, fuel: 2 } },
      ] },
      { t: '[Voltari] Euer Voltari spricht mit der Anomalie.', req: hasRace('voltari'), res: [
        { w: 1, text: 'Die Anomalie ist ein uraltes Energiewesen. Es schenkt euch einen Teil seiner Kraft.', fx: { reactor: 2 } },
      ] },
      { t: 'Abstand halten.', res: [{ w: 1, text: 'Ihr fliegt einen weiten Bogen.', fx: {} }] },
    ],
  },
  {
    id: 'refugees', w: 2,
    text: 'Ein überfülltes Flüchtlingsschiff bittet um Treibstoff, um der Hegemonie zu entkommen.',
    choices: [
      { t: '2 Treibstoff abgeben.', req: () => game.fuel >= 3, res: [
        { w: 2, text: 'Die Flüchtlinge danken euch. Ein junger Freiwilliger schließt sich euch an.', fx: { fuel: -2, crew: 'random' } },
        { w: 1, text: 'Zum Dank bekommt ihr eine alte, aber brauchbare Waffe.', fx: { fuel: -2, weapon: 'random' } },
      ] },
      { t: 'Ablehnen.', res: [{ w: 1, text: 'Ihr könnt nicht jedem helfen.', fx: {} }] },
    ],
  },
  {
    id: 'wreck', w: 3,
    text: 'Ein ausgebranntes Kriegsschiffwrack treibt zwischen Trümmern.',
    choices: [
      { t: 'Das Wrack ausschlachten.', res: [
        { w: 4, text: 'Ihr bergt jede Menge Schrott.', fx: { scrap: [20, 35] } },
        { w: 2, text: 'Im Waffenraum findet ihr ein intaktes Geschütz und Raketen.', fx: { weapon: 'random', missiles: 2 } },
        { w: 2, text: 'Ein Reaktor des Wracks explodiert und setzt euer Schiff in Brand!', fx: { hull: -3, fire: 2 } },
      ] },
      { t: 'Weiterfliegen.', res: [{ w: 1, text: 'Ihr lasst das Wrack in Frieden.', fx: {} }] },
    ],
  },
  {
    id: 'flare', w: 2,
    text: 'Der nahe Stern ist instabil! Ein gewaltiger Sonnensturm rast auf euch zu.',
    choices: [
      { t: 'Den Sturm aussitzen.', res: [
        { w: 2, text: 'Die Strahlung setzt mehrere Räume in Brand.', fx: { fire: 3, hull: -2 } },
        { w: 1, text: 'Der Sturm verfehlt euch knapp.', fx: {} },
      ] },
      { t: '[Schilde 6] Die Schilde abfangen lassen.', req: sysAtLeast('shields', 6), res: [
        { w: 1, text: 'Die Schilde absorbieren die Energie und laden sogar eure Batterien.', fx: { fuel: 2, scrap: 10 } },
      ] },
      { t: '[Golemit] Golemiten löschen die Brände.', req: hasRace('golemit'), res: [
        { w: 1, text: 'Feuer ist euren Golemiten egal. Ihr kommt ohne Schaden davon.', fx: { scrap: 5 } },
      ] },
    ],
  },
  {
    id: 'miners', w: 2,
    text: 'Eine Golemiten-Minenkolonie auf einem Asteroiden sendet ein Handelssignal.',
    choices: [
      { t: '[Golemit] Beim Abbau helfen.', req: hasRace('golemit'), res: [
        { w: 1, text: 'Euer Golemit gräbt mit seinen Verwandten. Die Kolonie teilt den Ertrag.', fx: { scrap: [35, 50] } },
      ] },
      { t: 'Rumpfreparatur für 20 Schrott (bis zu 8).', req: canPay(20), res: [{ w: 1, text: 'Die Golemiten flicken euren Rumpf mit Felsplatten.', fx: { scrap: -20, hull: 8 } }] },
      { t: 'Weiterfliegen.', res: [{ w: 1, text: 'Die Golemiten winken träge.', fx: {} }] },
    ],
  },
  {
    id: 'plague', w: 1,
    text: 'Ein Schiff sendet eine Quarantänewarnung. An Bord grassiert eine Seuche.',
    choices: [
      { t: '[Krankenstation 2] Heilmittel herstellen.', req: sysAtLeast('medbay', 2), res: [
        { w: 1, text: 'Ihr rettet die Besatzung. Der Kapitän belohnt euch großzügig.', fx: { scrap: [40, 55], fuel: 2 } },
      ] },
      { t: 'Vorräte durch die Luftschleuse schicken.', res: [
        { w: 2, text: 'Die Besatzung bedankt sich mit etwas Schrott.', fx: { scrap: [10, 15] } },
        { w: 1, text: 'Die Seuche gelangt durch die Schleuse an Bord!', fx: { crewDmg: 35 } },
      ] },
      { t: 'Abstand halten.', res: [{ w: 1, text: 'Ihr fliegt weiter.', fx: {} }] },
    ],
  },
  {
    id: 'checkpoint', w: 2,
    text: 'Ein Hegemonie-Kontrollpunkt. „Unregistriertes Schiff, halten Sie an und bereiten Sie sich auf eine Inspektion vor!“',
    choices: [
      { t: '30 Schrott Bestechung.', req: canPay(30), res: [{ w: 1, text: 'Der Offizier steckt den Schrott ein. „Weiterfliegen.“', fx: { scrap: -30 } }] },
      { t: '[Tarnfeld] Unbemerkt vorbeischleichen.', req: sysAtLeast('cloak', 1), res: [
        { w: 1, text: 'Getarnt gleitet ihr vorbei und hackt dabei ein Versorgungsdepot.', fx: { fuel: 3, missiles: 2 } },
      ] },
      { t: 'Das Feuer eröffnen.', res: [{ w: 1, text: 'Alarmsirenen heulen – der Wachposten greift an!', fx: { combat: { faction: 'Hegemonie', name: 'Hegemonie-Wachposten', noFlee: true } } }] },
    ],
  },
  {
    id: 'slavers', w: 2,
    text: 'Sklavenhändler bieten euch einen Gefangenen an. „Starker Rücken, nur 30 Schrott!“',
    choices: [
      { t: 'Den Gefangenen freikaufen.', req: canPay(30), res: [{ w: 1, text: 'Der Befreite schwört euch ewige Treue.', fx: { scrap: -30, crew: 'random' } }] },
      { t: 'Die Sklavenhändler angreifen!', res: [{ w: 1, text: 'Die Sklavenhändler machen sich kampfbereit.', fx: { combat: { name: 'Sklavenhändler', noFlee: true, rewardCrew: true } } }] },
      { t: 'Weiterfliegen.', res: [{ w: 1, text: 'Ihr fliegt weiter. Das Bild bleibt im Kopf.', fx: {} }] },
    ],
  },
  {
    id: 'signal', w: 2,
    text: 'Ein seltsames, sich wiederholendes Signal kommt von einem kleinen Mond.',
    choices: [
      { t: 'Der Quelle folgen.', res: [
        { w: 2, text: 'Ein verstecktes Schmugglerversteck! Ihr findet eine Waffe.', fx: { weapon: 'random', scrap: [5, 15] } },
        { w: 1, text: 'Ein Prototyp-Modul liegt in einer versiegelten Kiste.', fx: { module: 'random' } },
        { w: 2, text: 'Ein Hinterhalt! Ein feindliches Schiff enttarnt sich.', fx: { combat: {} } },
      ] },
      { t: 'Ignorieren.', res: [{ w: 1, text: 'Vorsicht ist die Mutter der Porzellankiste.', fx: {} }] },
    ],
  },
  {
    id: 'scientists', w: 1,
    text: 'Sylphen-Forscher bieten an, eure Systeme zu verbessern – im Austausch für Schrott.',
    choices: [
      { t: 'Ein Systemupgrade für 30 Schrott.', req: canPay(30), res: [{ w: 1, text: 'Die Sylphen verbessern eure Triebwerke.', fx: { scrap: -30, upgrade: 'engines' } }] },
      { t: '[Sylphe] Euer Sylphe tauscht Wissen aus.', req: hasRace('sylphe'), res: [
        { w: 1, text: 'Die Forscher sind begeistert und schenken euch ein Modul.', fx: { module: 'random' } },
      ] },
      { t: 'Ablehnen.', res: [{ w: 1, text: 'Die Sylphen rascheln enttäuscht.', fx: {} }] },
    ],
  },
  {
    id: 'blackmarket', w: 1,
    text: 'Eine zwielichtige Gestalt funkt euch an: „Ich hab da was, frisch von einem Hegemonie-Konvoi … 45 Schrott.“',
    choices: [
      { t: 'Für 45 Schrott kaufen.', req: canPay(45), res: [
        { w: 3, text: 'Die Ware ist echt!', fx: { scrap: -45, weapon: 'tier3' } },
        { w: 1, text: 'Betrug! Die Kiste ist voller Steine.', fx: { scrap: -45 } },
      ] },
      { t: 'Ablehnen.', res: [{ w: 1, text: '„Wie ihr wollt.“', fx: {} }] },
    ],
  },
  {
    id: 'cryo', w: 2,
    text: 'Eine treibende Kryokapsel. Die Anzeige meldet: Lebenszeichen schwach.',
    choices: [
      { t: 'Die Kapsel öffnen.', res: [
        { w: 3, text: 'Ein verwirrter Raumfahrer erwacht und schließt sich euch dankbar an.', fx: { crew: 'random' } },
        { w: 1, text: 'Ein Kryll-Krieger erwacht – rasend vor Wut! Er verletzt eure Crew, bevor er flieht.', fx: { crewDmg: 45 } },
        { w: 1, text: 'Die Kapsel ist leer, aber sie enthält Wertsachen.', fx: { scrap: [15, 25] } },
      ] },
      { t: 'Liegen lassen.', res: [{ w: 1, text: 'Ihr lasst die Kapsel treiben.', fx: {} }] },
    ],
  },
  {
    id: 'pirates', w: 3,
    text: 'Ein Piratenschiff fällt aus dem Hyperraum direkt vor euch! „Her mit eurer Ladung!“',
    choices: [
      { t: '20 Schrott abgeben.', req: canPay(20), res: [{ w: 1, text: 'Die Piraten nehmen den Schrott und lachen.', fx: { scrap: -20 } }] },
      { t: 'Kämpfen!', res: [{ w: 1, text: 'Zu den Waffen!', fx: { combat: { faction: 'Piraten' } } }] },
    ],
  },
  {
    id: 'mechs', w: 1,
    text: 'Ein Schwarm defekter Wartungsroboter treibt im All. Einer funkt: „ZIEL. BENÖTIGT.“',
    choices: [
      { t: 'Einen Roboter reparieren.', res: [
        { w: 2, text: 'Der Mechanoid erwacht und meldet sich zum Dienst.', fx: { crew: 'mechanoid' } },
        { w: 1, text: 'Die Roboter erkennen euch als Bedrohung!', fx: { combat: { faction: 'Automaten', race: 'mechanoid' } } },
      ] },
      { t: 'Für Schrott zerlegen.', res: [{ w: 1, text: 'Ihr zerlegt die Roboter in ihre Einzelteile.', fx: { scrap: [20, 30] } }] },
    ],
  },
];

const EMPTY_TEXTS = [
  'Nur die Stille des Alls. Hier gibt es nichts.',
  'Ein ruhiges Leuchtfeuer. Eure Crew atmet kurz durch.',
  'Ferne Sterne funkeln. Keine Signale.',
  'Ein abgelegener Gasriese dreht sich träge. Sonst nichts.',
  'Das Leuchtfeuer ist verlassen.',
];

const COMBAT_INTROS = [
  'Ein feindliches Schiff fängt euch ab und lädt seine Waffen!',
  'Kaum aus dem Sprung, schlagen Alarmsirenen an – ein Feind auf Abfangkurs!',
  '„Ergebt euch oder sterbt!“ Ein feindliches Schiff eröffnet das Feuer.',
  'Ein Schiff ohne Kennung nähert sich mit aktivierten Waffen.',
];

// ---------- Ereignislogik ----------
function randomEvent() {
  const recent = game.recentEvents || [];
  const pool = EVENTS.filter(e => !recent.includes(e.id));
  const ev = weightedPick(pool.length ? pool : EVENTS, e => e.w);
  game.recentEvents = [ev.id, ...recent].slice(0, 6);
  return ev;
}

function presentEvent(ev) {
  const choices = ev.choices.map(ch => {
    const ok = !ch.req || ch.req();
    return {
      t: ch.t, disabled: !ok, special: !!ch.req && ch.t.startsWith('['),
      fn: () => resolveChoice(ch),
    };
  });
  // Bedingte Optionen nur zeigen, wenn verfügbar (Ausnahme: Kostenoptionen)
  const visible = choices.filter((c, i) => !c.disabled || !ev.choices[i].t.startsWith('['));
  showEvent({ title: 'Ereignis', text: ev.text, choices: visible });
}

function resolveChoice(ch) {
  const res = weightedPick(ch.res, r => r.w);
  const fx = res.fx || {};
  const summary = applyFx(fx);
  const text = res.text + (summary.length ? '\n\n' + summary.join('\n') : '');
  if (fx.combat) {
    showEvent({ title: 'Kampf!', text, choices: [{ t: 'Gefechtsstationen!', fn: () => { closeModal(); startCombat(genEnemy(game.sector, fx.combat), fx.combat); } }] });
  } else {
    showEvent({ title: 'Ereignis', text, choices: [{ t: 'Weiter', fn: closeModal }] });
  }
}

function rollRange(v) { return Array.isArray(v) ? randInt(v[0], v[1]) : v; }

function applyFx(fx) {
  const out = [];
  if (fx.scrapExact) {
    game.scrap += fx.scrapExact;
    out.push(`+${fx.scrapExact} ⚙ Schrott`);
  }
  if (fx.scrap) {
    let n = rollRange(fx.scrap);
    if (n > 0) n = Math.round(n * scrapMult() * (1 + 0.1 * (game.sector - 1)));
    n = Math.max(n, -game.scrap);
    game.scrap += n;
    out.push(n >= 0 ? `+${n} ⚙ Schrott` : `${n} ⚙ Schrott`);
  }
  if (fx.fuel) {
    let n = rollRange(fx.fuel);
    n = Math.max(n, -game.fuel);
    game.fuel += n;
    out.push(`${n >= 0 ? '+' : ''}${n} ⛽ Treibstoff`);
  }
  if (fx.missiles) {
    const n = rollRange(fx.missiles);
    game.missiles = Math.max(0, game.missiles + n);
    out.push(`${n >= 0 ? '+' : ''}${n} 🚀 Raketen`);
  }
  if (fx.hull) {
    const p = game.player;
    const before = p.hull;
    p.hull = clamp(p.hull + fx.hull, 1, p.hullCap());
    const d = p.hull - before;
    if (d) out.push(`${d > 0 ? '+' : ''}${d} Rumpf`);
    if (d < 0) shake(8);
  }
  if (fx.reactor) {
    game.player.reactor += fx.reactor;
    out.push(`+${fx.reactor} ⚡ Reaktor`);
  }
  if (fx.upgrade) {
    const s = game.player.systems[fx.upgrade];
    if (s && s.level < SYSTEMS[fx.upgrade].max) { s.level++; out.push(`${SYSTEMS[fx.upgrade].name} auf Stufe ${s.level}`); }
    else { game.scrap += 30; out.push('System bereits am Maximum – Schrott erstattet.'); }
  }
  if (fx.sysDmg) {
    const p = game.player;
    const keys = Object.keys(p.systems);
    for (let i = 0; i < fx.sysDmg; i++) {
      const k = pick(keys);
      const s = p.systems[k];
      if (s.damage < s.level) s.damage++;
    }
    p.clampPower();
    out.push(`${fx.sysDmg} Systemschaden`);
  }
  if (fx.fire) {
    const rooms = shuffle(game.player.rooms.slice()).slice(0, fx.fire);
    for (const r of rooms) r.fire = 50;
    out.push('Feuer an Bord!');
  }
  if (fx.crewDmg) {
    const cs = playerCrew();
    if (cs.length) {
      const c = pick(cs);
      c.hurt(Math.min(fx.crewDmg, c.hp - 1));
      out.push(`${c.name} wurde verletzt.`);
    }
  }
  if (fx.loseCrew) {
    const cs = playerCrew();
    if (cs.length > 1) {
      const c = pick(cs);
      killCrew(c);
      out.push(`${c.name} ist tot.`);
    }
  }
  if (fx.crew) {
    const race = fx.crew === 'random' ? pick(unlockedRaces()) : fx.crew;
    const c = addPlayerCrew(race);
    if (c) out.push(`Neues Crewmitglied: ${c.name} (${RACES[race].name})`);
    else { game.scrap += 15; out.push('Kein Platz an Bord – ihr erhaltet stattdessen 15 Schrott.'); }
  }
  if (fx.weapon) {
    let key = fx.weapon;
    if (key === 'random') key = pick(Object.keys(WEAPONS).filter(k => WEAPONS[k].tier <= Math.min(3, 1 + Math.floor(game.sector / 2))));
    if (key === 'tier3') key = pick(Object.keys(WEAPONS).filter(k => WEAPONS[k].tier >= 2));
    out.push(giveWeapon(key));
  }
  if (fx.module) {
    const avail = Object.keys(MODULES).filter(k => !game.modules.includes(k));
    if (avail.length && game.modules.length < MAX_MODULES) {
      const k = pick(avail);
      game.modules.push(k);
      out.push(`Neues Modul: ${MODULES[k].name}`);
    } else { game.scrap += 25; out.push('+25 ⚙ Schrott (kein Modulplatz frei)'); }
  }
  return out;
}

function giveWeapon(key) {
  const p = game.player;
  if (p.weapons.length < p.weaponSlots) {
    p.weapons.push(newWeapon(key));
    return `Neue Waffe installiert: ${WEAPONS[key].name}`;
  }
  if (game.cargo.length < MAX_CARGO) {
    game.cargo.push(key);
    return `Neue Waffe im Frachtraum: ${WEAPONS[key].name}`;
  }
  const v = Math.round(WEAPONS[key].price / 2);
  game.scrap += v;
  return `${WEAPONS[key].name} verkauft (Frachtraum voll): +${v} ⚙`;
}
