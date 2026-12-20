// Playtest fixes of 20 December 2026.
//   1  a rotation player takes missing a big game more lightly (talk and morale)
//   2  moves to a rival of one of his clubs: a loyal man refuses, a mercenary does not care, the rest in between
//   3  each kind of summer event (wedding, christening, the restless talk) at most once a summer
//   5  "New game" asks to save first only when the game in progress is not saved under a name
//   6  real-world dates day first (19/12/2026)
const page = require('./mini-dom').open(), { run, $, $$, tap, wait } = page;
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 600) : '')); if (!c) failed = true; };
const J = s => JSON.parse(run(s));

run(`Storage.saveGame = function () {}; Clubs.init(); GameState.startNewGame('Spain', 'Mercer Sports', 'Alex Mercer', null, 'other'); I18n.locale = 'en'; Prefs.set('walkthroughDone', true);
    __pool = GameState.players.filter(function (p) { var c = Clubs.getClubById(p.clubId); return !p.agentId && c && c.country === 'Spain' && p.age > 21 && p.age < 30 && !p.injury; }); __n = 0;
    __sign = function (prim, sec) { var p = __pool[__n++]; Agency.signPlayer(p, 8, 8, 4); p.personality = { primary: prim, secondary: sec }; return p; };
    __realNext = Rng.next; __fix = function (v) { Rng.next = function () { return v; }; }; __unfix = function () { Rng.next = __realNext; };`);

// ---------------- 1: a rotation player and a big game ----------------
const b = J(`var key = __sign('loyal', 'humble'), rot = __sign('loyal', 'humble'); key.squadRole = 'key'; rot.squadRole = 'rotation';
    var club = Clubs.getClubById(key.clubId), opp = Clubs.allClubs.filter(function (c) { return c.id !== club.id && c.division === club.division; })[0];
    rot.clubId = key.clubId; __sqCacheWeek = -1;
    var cup = Object.keys(COMPETITIONS).find(function (k) { return COMPETITIONS[k].type === 'cup'; });
    GameState.agency.talkProposals = []; [key, rot].forEach(function (p) { p._lastTalkAbs = null; p.moraleCase = null; delete p._bigBench; p.morale.club = 80; });
    __fix(0.1);   // a draw between the rotation player's chance (0.15 x 0.3) and a key man's (0.15)
    Dialogue.onMatchPlayed(cup, club.id, opp.id, [], [], true);
    __unfix();
    var talks = GameState.agency.talkProposals.filter(function (e) { return e.type === 'benched'; }).map(function (e) { return e.playerId === key.id ? 'key' : 'rot'; });
    return JSON.stringify({ talks: talks, keyHit: 80 - key.morale.club, rotHit: 80 - rot.morale.club, share: MORALE.BIG_BENCH_ROLE.rotation, mult: Dialogue.TALKS.benchRotationTalk,
        expRot: 8 * MORALE.BIG_BENCH_ROLE.rotation * Agency.benchPatience(rot) * Dialogue.traitMult(rot, 'bigMomentMorale') });`);
check('left out of a final: the key man may raise it, a rotation player only a third as often', b.talks.join() === 'key' && b.mult === 0.3, b);
check('...and he feels a quarter of it, not a half (times how patient he is at his club)', b.share === 0.25 && Math.abs(b.rotHit - b.expRot) < 0.01, b);

// ---------------- 2: a rival of one of his clubs ----------------
const r = J(`var cl = Clubs.allClubs.filter(function (c) { return c.country === 'Spain'; });
    var pair = null;   // a former club F, a rival R of it, and a current club C that is no rival of R
    for (var i = 0; i < cl.length && !pair; i++) for (var j = 0; j < cl.length && !pair; j++) {
        if (Rivalries.between(cl[i], cl[j]) === 'classic') { var C = cl.find(function (c) { return c.id !== cl[i].id && c.id !== cl[j].id && !Rivalries.between(c, cl[j]) && c.division === cl[i].division; }); if (C) pair = { F: cl[i], R: cl[j], C: C }; }
    }
    var mk = function (prim, sec) { var p = __sign(prim, sec), y = GameState.seasonStartYear - 1; p.clubId = pair.C.id; p.stats = p.stats || {}; p.stats[y] = {};
        p.stats[y][pair.F.id] = { clubId: pair.F.id, loan: false, youth: false, order: 1, comps: {} }; p.stats[y][pair.F.id].comps[pair.F.division] = Object.assign(blankComp(), { apps: 20 }); return p; };
    var loyal = mk('loyal', 'humble'), merc = mk('mercenary', 'loyal'), hot = mk('hothead', 'humble'), pro = mk('professional', 'humble'), show = mk('showman', 'humble');
    var st = function (p) { var s = Agency.rivalStance(p, pair.R); return s ? (s.refuse ? 'no:' + s.refuse.kind : String(s.w)) : 'none'; };
    var mail = { offer: { playerId: loyal.id, fromClubId: loyal.clubId, toClubId: pair.R.id, transferFee: 1000000 } };
    var acc = Agency.acceptTransfer(mail, loyal.wage, 'starter', 3, 0);
    var shop = Agency.shopPlayer(loyal, pair.R.id);
    var keen = Agency.moveKeenness(loyal, pair.R, { wage: loyal.wage, role: 'starter', term: 3 });
    // the same men, the rival now of the club they are at
    [hot, pro].forEach(function (p) { p.clubId = pair.F.id; });
    return JSON.stringify({ found: !!pair, names: pair && [pair.F.name, pair.R.name, pair.C.name], loyal: st(loyal), merc: st(merc), hot: st(hot), pro: st(pro), show: st(show),
        acc: acc, shop: shop.ok === false && /refuses/.test(shop.message), keen: keen, otherClub: Agency.rivalStance(loyal, Clubs.allClubs.find(function (c) { return c.country === 'England'; })) });`);
check('setup: a former club, its classic rival and a third club', r.found, r);
check('a loyal man will not join a rival of a club he played for', /^no:/.test(r.loyal) && r.acc.ok === false && /refuses to join/.test(r.acc.message) && r.acc.message.indexOf(r.names[0]) >= 0, r);
check('...you cannot even offer him there, and the offer shows it (fewest stars, "he won\'t play for this rival")', r.shop && r.keen.stars === 2 && r.keen.reasons.indexOf('rivalNo') >= 0, r.keen);
check('a mercenary does not care, even with loyal as his second trait', r.merc === '0', r.merc);
check('a hothead: a former club\'s rival only puts him off; the rival of his current club he refuses', r.hot === 'no:current', r.hot);
check('a professional: a rival of his current club costs a star\'s worth, no more; a showman does not mind', r.pro === '-1' && r.show === '0', [r.pro, r.show]);
check('a club that is no rival of his clubs (another country) is no question at all', r.otherClub === null, r.otherClub);
check('the refusal and the reasons are in all 7 languages', run(`var ok = true; ['en','de','fr','es','it','nl','pt'].forEach(function (l) { I18n.locale = l; ['keen.r.rival', 'keen.r.rivalNo', 'ag.tr.rivalNo'].forEach(function (k) { var t = I18n.t(k, { name: 'A', club: 'B', old: 'C' }); if (!t || t === k || (l !== 'en' && t === (I18n.packs.en || {})[k])) ok = false; }); }); I18n.locale = 'en'; return ok;`));

// ---------------- 3: one of each summer event ----------------
const s = J(`GameState.agency.pendingScenes = []; GameState.agency.talkProposals = [];
    var kids = [], partners = [], long = [];
    for (var i = 0; i < 5; i++) { var p = __sign('loyal', 'humble'); var f = Dialogue.ensureFacts(p); f.family = { status: 'kids', discovered: true }; p.dialogue = p.dialogue || {}; Dialogue.addBond(p, 60); p._evChristening = false; kids.push(p); }
    for (var k = 0; k < 3; k++) { var q = __sign('adventurer', 'humble'); var g = Dialogue.ensureFacts(q); g.family = { status: 'partner', discovered: true }; Dialogue.addBond(q, 60); q._evWedding = false; partners.push(q); }
    var realSAC = Sim._seasonsAtClub; Sim._seasonsAtClub = function () { return 5; };
    Agency.clients().forEach(function (p) { p._lastTalkAbs = null; });
    // only the two family events here (the summer calendar of the later batch is tested in test_summer_events.js)
    var realKinds = Dialogue.SUMMER.kinds; Dialogue.SUMMER.kinds = {};
    __fix(0.01);
    Dialogue.onSeasonRollover();
    __unfix(); Sim._seasonsAtClub = realSAC; Dialogue.SUMMER.kinds = realKinds;
    // the summer's events come one a week: the first is waiting now, the rest in the summer queue
    var all = GameState.agency.pendingScenes.concat((GameState.agency.summerQueue || []).map(function (e) { return e.entry; }));
    var inv = all.filter(function (e) { return e.type === 'invite'; });
    return JSON.stringify({ christenings: inv.filter(function (e) { return /christening/.test(e.occasion); }).length, weddings: inv.filter(function (e) { return /wedding/.test(e.occasion); }).length,
        marked: kids.filter(function (p) { return p._evChristening; }).length, itchy: GameState.agency.talkProposals.filter(function (e) { return e.type === 'itchy'; }).length, bonds: kids.map(function (p) { return Dialogue.bondOf(p); }) });`);
check('five fathers you are close to: one christening this summer, not five', s.christenings === 1 && s.marked === 1, s);
check('three couples: one wedding', s.weddings === 1, s);
check('everybody long at his club: one "restless" talk, not one each', s.itchy === 1, s);

// ---------------- 5: New game ----------------
run(`__setup = 0; Setup.show = function () { __setup++; }; StartScreen._hasSave = true; StartScreen._auto = { name: '', week: 12, seasonLabel: '26/27', namedClean: false }; StartScreen.newGame();`);
const ng = J(`var o = document.getElementById('ssOverlay'); return JSON.stringify({ text: o ? o.textContent : '', setup: __setup });`);
check('a game in progress that is not saved under a name: save it first, start without saving, or cancel', /isn't saved to a slot\. A new game replaces it/.test(ng.text) && /Save current game first/.test(ng.text) && /Start without saving/.test(ng.text) && !/Until multiple save slots/.test(ng.text) && ng.setup === 0, ng);
tap('#ssOverlay button[onclick="StartScreen._startNew()"]'); wait(10);
check('..."Start without saving" starts the new game', run('return __setup;') === 1 && !$('#ssOverlay'));
run(`StartScreen._auto.namedClean = true; StartScreen.newGame();`);
check('saved under a name: nothing to lose, the new game starts at once', run('return __setup;') === 2 && !$('#ssOverlay'));

// ---------------- 6: dates ----------------
const d = J(`var t = new Date(2026, 11, 19, 15).getTime(), out = {};
    ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt'].forEach(function (l) { I18n.locale = l; out[l] = UI.date(t); }); I18n.locale = 'en';
    out.badge = BadgesScreen._first({ t: t, s: 'Kai Nakamura' }); return JSON.stringify(out);`);
check('dates day first: 19/12/2026 (German 19.12.2026, Dutch 19-12-2026)', d.en === '19/12/2026' && d.fr === '19/12/2026' && d.es === '19/12/2026' && d.it === '19/12/2026' && d.pt === '19/12/2026' && d.de === '19.12.2026' && d.nl === '19-12-2026', d);
check('...on a beaten record too', /19\/12\/2026/.test(d.badge), d.badge);

console.log(failed ? '\nFAILED' : '\nAll checks of the 20 December fixes passed.');
process.exit(failed ? 1 : 0);
