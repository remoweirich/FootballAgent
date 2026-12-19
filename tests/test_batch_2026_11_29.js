// Playtest batch 2026-11-29: free agents join at once and an agreed move stops all new offers, former
// clients earn no more achievements, dream clubs are clubs you can join, a game-time rule for listing,
// title-decider invites only for a contender's clients, no escalation while a bar is improving, the
// renewal give-up mail names the club, the boyhood-club question, and a beaten client keeper always
// gets one of the written goal-against scenarios.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const sb = { console: { log() {}, warn() {}, error() {} }, Math, JSON, Date, setTimeout: () => 0, clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: { addEventListener() {} }, addEventListener() {},
    UI: { money: n => String(n), eabbr: n => String(n), cur: () => '€', abbr: n => String(n), esc: s => s, clubName: id => id } };
sb.window = sb;
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x && !c ? '   ' + x : '')); if (!c) failed = true; };

run(`Rng.seed(3); Clubs.init(); GameState.startNewGame('Switzerland', 'T', 'A'); GameState.save = function () {};
  globalThis.CH = Clubs.allClubs.filter(function (c) { return c.country === 'Switzerland' && c.tier === 1; });
  globalThis.mk = function (club, o) { o = o || {}; var p = PlayerGen.makePlayer(club || CH[0], { ability: o.ab || 70, age: o.age || 26, position: o.pos || 'ST' });
    p.agentId = 'me'; p.everClient = true; p.morale = PlayerGen.freshMorale(); p.clubId = club ? club.id : null; GameState.players.push(p); return p; };`);

// ---- 2 / 9: a free agent signs and moves at once, any week; an agreed move shuts out every other offer ----
check('a free agent who agrees terms outside a window joins the club straight away', run(`
  GameState.week = 15;   // no window open
  var p = mk(null, { ab: 68 }); p.freeAgent = true; p.clubId = null;
  var to = CH[3], off = Agency._offerObj(p, null, to.id, 0, {});
  var mail = GameState.addMail({ playerId: p.id, kind: 'transfer', subject: 'x', offer: off, ttl: 3 });
  var r = Agency.acceptTransfer(mail, off.proposedWage, Agency.maxRoleAt(p, to), 2, 0);
  return r.ok && p.clubId === to.id && !p.pendingTransfer && !Agency.isFreeAgent(p);`));
check('...and free agents hear from clubs every week, not only in the windows', run(`
  GameState.week = 15;
  var p = mk(null, { ab: 70 }); p.freeAgent = true; p.clubId = null;
  for (var i = 0; i < 20 && !GameState.inbox.some(function (m) { return m.kind === 'transfer' && m.offer.playerId === p.id; }); i++) Sim._generateOffers([], { freeOnly: true });
  return GameState.inbox.some(function (m) { return m.kind === 'transfer' && m.offer.playerId === p.id; });`));
check('a player with a move (or pre-contract) agreed receives no new offers', run(`
  GameState.week = 3;   // window open: normally a busy week for offers
  var p = mk(CH[5], { ab: 80 }); Agency.setTransferListed(p, true);
  p.pendingTransfer = { toClubId: CH[1].id, wasFree: false }; p.joiningClubId = CH[1].id;
  for (var i = 0; i < 30; i++) Sim._generateOffers([]);
  return !GameState.inbox.some(function (m) { return (m.kind === 'transfer' || m.kind === 'loan') && m.offer.playerId === p.id; });`));
check('an older save: a free agent already waiting for the window joins this week', run(`
  GameState.week = 16;
  var p = mk(null, { ab: 66 }); p.freeAgent = true; p.clubId = null;
  p.pendingTransfer = { toClubId: CH[4].id, fromClubId: null, wage: 5000, role: 'rotation', term: 2, bonus: 0, fee: 0, wasFree: true, credited: true };
  var q = mk(CH[6], { ab: 75 }); q.pendingTransfer = { toClubId: CH[2].id, fromClubId: CH[6].id, wage: 9000, role: 'starter', term: 3, bonus: 0, fee: 100000, wasFree: false, credited: true };
  Agency.completePendingTransfers([], { freeOnly: true });
  return p.clubId === CH[4].id && !p.pendingTransfer && q.clubId === CH[6].id && !!q.pendingTransfer;`));

// ---- 3: a former client's achievement numbers stop the day he leaves ----
check('a released client no longer counts toward game milestones', run(`
  var p = mk(CH[0], { ab: 80 }); p.stats = {};
  statBucket(p, GameState.seasonStartYear, CH[0].id, false, false, 'SuperLeagueCH').apps = 300;
  var before = Achievements.ctx().maxApps;
  p.agentId = null;                                    // he leaves the agency
  Achievements.ctx();                                  // the weekly refresh sees him outside it
  statBucket(p, GameState.seasonStartYear, CH[0].id, false, false, 'SuperLeagueCH').apps = 900;   // plays on elsewhere
  return before >= 300 && Achievements.ctx().maxApps < 900 && p._achSnap && p._achSnap.apps === 300;`));

// ---- 4: a dream club is one he can join ----
check('a dream club is always a club in the game (a European-cup-only club can be his boyhood club, not his dream)', run(`
  var bad = 0;
  for (var i = 0; i < 300; i++) {
    var p = mk(CH[i % CH.length], { ab: 75, age: 21 }); p.nationality = 'Croatia'; delete p.facts;
    var f = Dialogue.ensureFacts(p), a = f.ambition;
    if (a.type === 'dreamclub' && !Dialogue._playableClub(a.clubId)) bad++;
  }
  // an old save's impossible dream is re-rolled
  var q = mk(CH[0], { ab: 75 }); Dialogue.ensureFacts(q); q.facts.ambition = { type: 'dreamclub', clubId: 'not-a-club', discovered: true, fulfilled: false };
  Dialogue.ensureFacts(q);
  return bad === 0 && !(q.facts.ambition.type === 'dreamclub' && q.facts.ambition.clubId === 'not-a-club');`));

// ---- 10: barely playing means the club lists him ----
check('game time: 10% or less of 20+ possible league games -> always listed; 20% -> 70%; 30% -> 40%', run(`
  var club = CH[2], y = GameState.seasonStartYear, rate = function (apps, played) {
    var ok = 0;
    for (var i = 0; i < 300; i++) {
      var p = mk(club, { ab: club.reputation + 8, age: 30 }); p.squadRole = 'key'; p.stats = {};
      statBucket(p, y, club.id, false, false, club.division).apps = apps;
      var row = GameState.league.tables[club.division].find(function (r) { return r.clubId === club.id; }); row.P = played;
      if (Agency.requestTransferListing(p).ok) ok++;
    }
    return ok / 300;
  };
  var r10 = rate(2, 20), r20 = rate(5, 25), r30 = rate(7, 25), rNone = rate(20, 25);
  return r10 === 1 && r20 >= 0.6 && r30 >= 0.32 && rNone < 0.3;`));

// ---- 12: a title decider is only one for a contender's clients ----
check("a title-decider invite goes to a contender's clients, not to his opponent's", run(`
  GameState._attend = [];
  var BE = Clubs.allClubs.filter(function (c) { return c.country === 'Belgium' && c.tier === 1; }), a = BE[0], b = BE[1];   // clubs with no other test clients
  var pa = mk(b, { ab: 70 });                          // your client plays for the side NOT in the race
  var m = Attend.consider('title-decider', a.division, a.id, b.id, { hg: 1, ag: 0, winner: a.id }, { minutes: 90, onlyClubs: new Set([a.id]) });
  var pb = mk(a, { ab: 70 });                          // ...and a client at the contender
  var m2 = Attend.consider('title-decider', a.division, a.id, b.id, { hg: 1, ag: 0, winner: a.id }, { minutes: 90, onlyClubs: new Set([a.id]) });
  return m === null && m2 && m2.clients.length === 1 && m2.clients[0].playerId === pb.id;`));

// ---- 14: no escalation while the bar it is about is improving ----
check('a complaint does not escalate (or open) in a week its morale bar is improving', run(`
  var p = mk(CH[0], { ab: 70 });
  p.morale.wage = 30; p._moraleHist = [{ club: 50, time: 50, wage: 20, agent: 50 }];   // up 10 on four weeks ago
  p.moraleCase = { dim: 'wage', stage: 2, sinceAbsWeek: 0, promise: null };
  Sim._escalateMoraleCase(p, []);
  var held = p.moraleCase.stage === 2;
  p._moraleHist = [{ club: 50, time: 50, wage: 40, agent: 50 }];                        // falling instead
  Sim._escalateMoraleCase(p, []);
  return held && p.moraleCase.dim === 'club' && p.moraleCase.from === 'wage';`));

// ---- 13: the renewal give-up mail names the club ----
check('"<club> end contract talks with <name>" names the club', !/\\{club\\}/.test(run(`return I18n.t('sim.clubGiveUpSubj', { name: 'X', club: 'FC Test' });`))
    && /clubGiveUpSubj', \{ name: p\.name, club: club\.name \}/.test(fs.readFileSync(root + 'js/simulation.js', 'utf8')));

check('a mail already stored with "{club}" is repaired when the save loads', run(`
  var p = mk(CH[4], { ab: 70 });
  GameState.addMail({ playerId: p.id, kind: 'news', subject: '{club} end contract talks with ' + p.name, body: 'x', ttl: 6 });
  var snap = GameState._snapshot(); GameState._applySaved(JSON.parse(JSON.stringify(snap)));
  return GameState.inbox.some(function (m) { return m.subject === CH[4].name + ' end contract talks with ' + p.name; });`));

// ---- 15: asking about his favourite club asks about his favourite club ----
check('the boyhood-club question is about his boyhood club', run(`
  var t = Dialogue.choiceLabel ? null : null;
  return !/settling in/i.test(JSON.stringify(Dialogue.LINES || {})) && /club did you support as a kid/.test(JSON.stringify(Dialogue));`)
    || /club did you support as a kid/.test(fs.readFileSync(root + 'js/dialogue.js', 'utf8')) && !/settling in at the club/.test(fs.readFileSync(root + 'js/dialogue.js', 'utf8')));

// ---- 6: a beaten client keeper always gets a written goal-against scenario ----
check('every open-play goal against a client keeper is a workbook goal-against chain', run(`
  var plain = 0, chains = 0;
  ['sweeper_keeper', 'shot_stopper', 'commanding_keeper'].forEach(function (role) {
    for (var i = 0; i < 150; i++) {
      var gk = { player: { id: 'g', name: 'Keeper', position: 'GK', styleRole: role }, side: 'home', goals: 0, assists: 0, yellow: 0, red: 0 };
      var t = LiveSim.buildTimeline({ clients: [gk], hg: 0, ag: 1 + (i % 4), homeName: 'H', awayName: 'A', minutes: 90 });
      t.events.forEach(function (e) { if (e.beatenKeeper && e.kind !== 'penalty') { if (e.chain) chains++; else plain++; } });
    }
  });
  return chains > 300 && plain === 0;`));

// ---- 1: international finals can be watched; their news waits until you have ---
check('an international final with your clients is an invite; its winner mail waits until you watch it', run(`
  GameState._attend = []; GameState.attendWindow = null;
  var a = mk(CH[0], { ab: 85, pos: 'ST' }), b = mk(CH[1], { ab: 80, pos: 'CB' });
  var squads = { sui: { list: [{ id: a.id, role: 'star' }, { id: b.id, role: 'reserve' }] } };
  var fx = { h: 'sui', a: 'fra', hg: 2, ag: 1, w: 51, c: 'INTL_EURO', st: 'final', et: 1, reg: { hg: 1, ag: 1 } };
  var appear = { sui: [{ p: a, g: 1, a: 0, rating: 8.1, full: true }] };
  var m = Attend.considerIntl(fx, squads, appear, GameState.seasonStartYear);
  var held = Attend.hold(m.id, { kind: 'news', subject: 'Switzerland win the EURO', body: 'x' }, 'x');
  Attend.openWindow(GameState._attend);
  var w = GameState.attendWindow, i = w.finals.indexOf(m);
  var leak = GameState.inbox.some(function (x) { return x.subject === 'Switzerland win the EURO'; });
  var ok = m.kind === 'intl-final' && m.clients.length === 2 && m.clients[0].played && !m.clients[1].played && m.clients[1].squadRole === 'fringe'
    && m.minutes === 120 && m.regScore.hg === 1 && m.day === 'Sunday' && held && !leak && Attend.isHidden(m.id);
  Attend.watch(i);
  return ok && !Attend.isHidden(m.id) && GameState.inbox.some(function (x) { return x.subject === 'Switzerland win the EURO'; });`));

// ---- 8: trophy pills on the club page: kind by shape + colour, name by abbreviation; the league shortens, never a pill ----
check('club season list: each trophy is a labelled pill; with several, the league name shortens instead of a pill hiding', (() => {
  sb.Router = { register() {}, link: (a, b) => '#' + a + '/' + b };
  vm.runInContext(fs.readFileSync(root + 'ui/js/shim.js', 'utf8'), sb, { filename: 'shim.js' });
  vm.runInContext(fs.readFileSync(root + 'ui/js/screen-clients.js', 'utf8'), sb, { filename: 'screen-clients.js' });   // PlayerTable
  for (const f of ['screen-leagues.js', 'screen-intl.js', 'screen-club.js'])   // compLink, trophyLink
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
  return run(`
    var c = Clubs.allClubs.find(function (x) { return x.division === 'BUNDES'; }), y = GameState.seasonStartYear - 1;
    GameState.clubHistory[c.id] = [{ year: y - 1, division: 'BUNDES', position: 3, trophies: ['DFB'] }, { year: y, division: 'BUNDES', position: 1, trophies: ['BUNDES', 'DFB', 'UCL'] }];
    var el = { innerHTML: '' }; try { ClubScreen.render(el, c.id); } catch (e) { return 'render threw ' + e.message; }
    var h = el.innerHTML, rows = h.split('<div class="frow');
    var treble = rows.find(function (r) { return r.indexOf('ch-tr--ucl') >= 0; }) || '', single = rows.find(function (r) { return r.indexOf('ch-tr--cup') >= 0 && r.indexOf('ch-tr--ucl') < 0; }) || '';
    var pills = (treble.match(/class="ch-tr /g) || []).length;
    return pills === 3 && treble.indexOf('>' + COMPETITIONS.UCL.short + '<') >= 0 && treble.indexOf('>' + COMPETITIONS.DFB.short + '<') >= 0
      && new RegExp('ch-league" title="' + compName('BUNDES') + '" data-short="' + COMPETITIONS.BUNDES.short + '"><a class="comp-link"[^>]*>' + COMPETITIONS.BUNDES.short + '<').test(treble)
      && single.indexOf('>' + compName('BUNDES') + '<') >= 0;`);
})() === true);

// ---- 11: substitutions in the live view ----
check('substitutions: nobody features outside his minutes, a Star Player never comes off, keepers (almost) never, goals keep you on', run(`
  var bad = [], offStar = 0, gkOff = 0, gkN = 0, stOffNoGoal = 0, stNoGoal = 0, stOffGoal = 0, stGoal = 0, subOn = 0, benchN = 0, perSide = 0;
  var involves = function (e, id) { return (e.client && e.client.id === id) || (e.beatenKeeper && e.beatenKeeper.id === id) || (e.keeperSave && e.keeperSave.id === id) || (e.events || []).some(function (ev) { return ev.player && ev.player.id === id; }); };
  for (var i = 0; i < 1500; i++) {
    var goals = i % 3 === 0 ? 1 : 0;
    var cl = [
      { player: { id: 'st', name: 'Striker', position: 'ST', styleRole: 'poacher', age: 26 }, side: 'home', goals: goals, assists: 0, yellow: 0, red: 0, started: true, squadRole: 'starter' },
      { player: { id: 'star', name: 'Star', position: 'LW', styleRole: 'winger', age: 26 }, side: 'home', goals: 0, assists: 0, yellow: 0, red: 0, started: true, squadRole: 'key' },
      { player: { id: 'gk', name: 'Keeper', position: 'GK', styleRole: 'shot_stopper', age: 26 }, side: 'home', goals: 0, assists: 0, yellow: 0, red: 0, started: true, squadRole: 'starter' },
      { player: { id: 'sub', name: 'Sub', position: 'CM', styleRole: 'playmaker', age: 24 }, side: 'home', goals: 0, assists: 0, yellow: 0, red: 0, started: false, squadRole: 'rotation' } ];
    var t = LiveSim.buildTimeline({ clients: cl, hg: 1 + goals, ag: 1, homeName: 'H', awayName: 'A', minutes: 90 });
    var w = t.subs || {};
    cl.forEach(function (c) {
      var win = w[c.player.id] || {}, from = win.on != null ? win.on : 0, to = win.off != null ? win.off : 999;
      t.events.forEach(function (e) { if (e.kind !== 'sub' && involves(e, c.player.id) && (e.minute < from || e.minute > to)) bad.push(c.player.id + '@' + e.minute + ' window ' + from + '-' + to); });
    });
    if (w.star && w.star.off != null) offStar++;
    gkN++; if (w.gk && w.gk.off != null) gkOff++;
    if (goals) { stGoal++; if (w.st && w.st.off != null) stOffGoal++; } else { stNoGoal++; if (w.st && w.st.off != null) stOffNoGoal++; }
    benchN++; if (w.sub && w.sub.on != null) subOn++;
    if (t.events.filter(function (e) { return e.kind === 'sub'; }).length > 5) perSide++;
  }
  var r = { bad: bad.slice(0, 3), offStar: offStar, gk: gkOff / gkN, stNoGoal: stOffNoGoal / stNoGoal, stGoal: stOffGoal / stGoal, subOn: subOn / benchN, perSide: perSide };
  globalThis.__subs = JSON.stringify(r);
  return !bad.length && offStar === 0 && r.gk < 0.01 && r.stNoGoal > 0.3 && r.stGoal < r.stNoGoal - 0.08 && r.subOn > 0.95 && perSide === 0;`), run('return globalThis.__subs;'));
check('the live view lists clients by team, starters before subs, then position: GK, LB, CB, RB, CDM, CM, CAM, LW, ST, RW', (() => {
  const src = fs.readFileSync(root + 'ui/js/screen-livesim.js', 'utf8');
  return /POS_ORDER: \['GK', 'LB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'ST', 'RW'\]/.test(src) && /side\(a\) - side\(b\) \|\| sub\(a\) - sub\(b\) \|\| ord\(a\) - ord\(b\)/.test(src);
})());

if (failed) process.exit(1);
console.log('All 2026-11-29 batch checks passed.');
