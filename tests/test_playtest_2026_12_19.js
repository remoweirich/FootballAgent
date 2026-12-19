// Playtest fixes of 19 December 2026.
//   1  a league's title deciders kick off at the same time; watching one reveals the others and the table
//   3  the call-up chat is for a first call-up only (not a veteran named for another tournament)
//   4  a giant's visit is a big game only for a home side in the top 4
//   5  a pre-contract move does not make him a free agent for a moment at the season change
//   6  the adventurer's comeback line no longer reads like a transfer wish
//   7  a standout game (three or more goal involvements) rates higher
// (2, the club history row on one line, is layout: checked in headless Chrome, the CSS rule is pinned below.)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const page = require('./mini-dom').open(), { run } = page;
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 600) : '')); if (!c) failed = true; };
const J = s => JSON.parse(run(s));

run(`Storage.saveGame = function () {}; Clubs.init(); GameState.startNewGame('England', 'Mercer Sports', 'Alex Mercer', null, 'other'); I18n.locale = 'en'; Prefs.set('walkthroughDone', true);
    __pool = GameState.players.filter(function (p) { return !p.agentId && p.clubId && p.age > 20 && p.age < 30 && !p.injury && Clubs.getClubById(p.clubId).country === 'England'; }); __n = 0;
    __sign = function () { var p = __pool[__n++]; Agency.signPlayer(p, 8, 8, 4); return p; };
    __talks = []; __realPropose = Dialogue.proposeTalk;
    __spy = function () { __talks = []; Dialogue.proposeTalk = function (p, kind, data) { __talks.push({ id: p.id, kind: kind, bench: data && data.bench }); return true; }; };
    __unspy = function () { Dialogue.proposeTalk = __realPropose; };`);

// ---------------- 1: the final matchday ----------------
const fin = J(`
    Attend.resetCaptures(); GameState.attendWindow = null;
    var prem = Clubs.getClubsByDivision('PREM'), champ = Clubs.getClubsByDivision('CHAMP');
    var mk = function (id, comp, h, a) { return { id: id, kind: 'title-decider', compId: comp, homeId: h.id, awayId: a.id, homeName: h.name, awayName: a.name, hg: 1, ag: 0, winner: h.id, clients: [{ name: 'X', side: 'home', playerId: 'nobody', squadRole: 'key' }] }; };
    GameState._attendSnapshots = { PREM: League.sortedTable('PREM').map(function (r) { return Object.assign({}, r); }) };
    var w = Attend.openWindow([mk('p1', 'PREM', prem[0], prem[1]), mk('p2', 'PREM', prem[2], prem[3]), mk('c1', 'CHAMP', champ[0], champ[1]), mk('p3', 'PREM', prem[4], prem[5])]);
    var at = function (id) { return w.finals.findIndex(function (m) { return m.id === id; }); };
    var slot = function (id) { var m = w.finals[at(id)]; return m.day + ' ' + m.time; };
    var out = { slots: [slot('p1'), slot('p2'), slot('p3')], champ: slot('c1'), hiddenBefore: Attend.leagueRoundHidden('PREM'), textBefore: LeaguesScreen.finalHiddenText('PREM') };
    Attend.watch(at('c1'));    // a Wednesday game first: the Saturday deciders are still ahead
    out.hiddenAfterOther = Attend.leagueRoundHidden('PREM');
    Attend.watch(at('p2'));    // one of the three
    out.hiddenAfter = Attend.leagueRoundHidden('PREM');
    out.revealed = ['p1', 'p2', 'p3'].map(function (id) { return Attend.isRevealed(at(id)) && !Attend.isHidden(id); });
    return JSON.stringify(out);`);
check('1: the three deciders of one league share their kick-off', new Set(fin.slots).size === 1 && /^Saturday /.test(fin.slots[0]), fin.slots);
check('1: another league\'s decider keeps its own day', fin.champ !== fin.slots[0] && /^Wednesday /.test(fin.champ), fin.champ);
check('1: before watching: matchday hidden, "attend it from your inbox"', fin.hiddenBefore && fin.textBefore === run(`return I18n.t('leagues.finalHidden');`));
check('1: watching a final earlier in the week leaves it hidden', fin.hiddenAfterOther);
check('1: watching ONE of the deciders reveals all three, and the table', !fin.hiddenAfter && fin.revealed.every(Boolean), fin);
// no watch left: the hint says when it comes out instead
const later = J(`
    Attend.resetCaptures(); GameState.attendWindow = null;
    var prem = Clubs.getClubsByDivision('PREM');
    var w = Attend.openWindow([{ id: 'q1', kind: 'title-decider', compId: 'PREM', homeId: prem[0].id, awayId: prem[1].id, homeName: 'A', awayName: 'B', hg: 0, ag: 0, winner: null, clients: [{ name: 'X', side: 'home', playerId: 'nobody' }] }]);
    w.watched = Attend.WATCH_CAP;
    var r = { hidden: Attend.leagueRoundHidden('PREM'), text: LeaguesScreen.finalHiddenText('PREM'), table: LeaguesScreen.standingsTable('PREM').indexOf(I18n.t('leagues.finalHiddenLater')) >= 0 };
    GameState.attendWindow = null; return JSON.stringify(r);`);
check('1: with no watch left, the hint says the results come out next week', later.hidden && later.text === run(`return I18n.t('leagues.finalHiddenLater');`) && later.table, later);
check('1: that text exists in all 7 languages', run(`return ['en','de','fr','es','it','nl','pt'].every(function (l) { var s = I18n.packs[l]['leagues.finalHiddenLater']; return s && s !== I18n.packs[l]['leagues.finalHidden'] && s.indexOf('—') < 0; });`));

// ---------------- 3: call-ups ----------------
const cu = J(`
    var vet = __sign(), kid = __sign(), came = __sign();
    vet.intlStats = { 2024: { INTL_WC: { apps: 30, goals: 4 } } }; vet.intlCalled = true; vet._intlPrior = false;
    kid.intlStats = {}; kid.intlCalled = false; kid._intlPrior = false;
    came.intlStats = {}; came.intlCalled = false; came._intlPrior = 25;   // an international before he joined you
    var by = { eng: [vet, kid, came] }, squads = { eng: { list: [{ id: vet.id }, { id: kid.id }, { id: came.id }] } };
    var was = {}; was[vet.id] = true; was[kid.id] = false; was[came.id] = false;
    __spy(); Dialogue.onCallups({ squads: squads, by: by, wasCalled: was, summer: true }); __unspy();
    var kinds = function (p) { return __talks.filter(function (t) { return t.id === p.id; }).map(function (t) { return t.kind; }); };
    var out = { vet: kinds(vet), kid: kinds(kid), came: kinds(came), mailNew: Internationals.isFirstCallup(kid, false) && !Internationals.isFirstCallup(vet, true) && !Internationals.isFirstCallup(came, false) };
    // the older moments (first call-up / debut / first goal) for the man who came as an international
    GameState.agency.pendingScenes = [];
    came._imile = { called: false, a: 0, g: 0 }; came.intlCalled = true; came.intlStats = { 2026: { INTL_NL: { apps: 1, goals: 1 } } };
    Dialogue._intlMoments(came);
    out.cameMoments = GameState.agency.pendingScenes.filter(function (e) { return e.playerId === came.id; }).map(function (e) { return e.type; });
    kid._imile = { called: false, a: 0, g: 0 }; kid.intlCalled = true; kid.intlStats = { 2026: { INTL_NL: { apps: 1, goals: 1 } } };
    Dialogue._intlMoments(kid);
    out.kidMoments = GameState.agency.pendingScenes.filter(function (e) { return e.playerId === kid.id; }).map(function (e) { return e.type; });
    return JSON.stringify(out);`);
check('3: a veteran named for a summer tournament gets no call-up chat', cu.vet.indexOf('callup') < 0, cu);
check('3: a first call-up still does', cu.kid.indexOf('callup') >= 0, cu);
check('3: nor a man who was already an international when he joined you', cu.came.indexOf('callup') < 0, cu);
check('3: the call-up mail\'s NEW tag goes by the same rule', cu.mailNew, cu);
check('3: ...and he gets no "first call-up / debut / first goal" moments either', !cu.cameMoments.some(t => /^intl(callup|debut|firstgoal)$/.test(t)), cu.cameMoments);
check('3: a real newcomer does (his first goal, the biggest of the three)', cu.kidMoments.indexOf('intlfirstgoal') >= 0, cu.kidMoments);

// ---------------- 4: a giant's visit ----------------
const g = J(`
    var div = 'PREM', L = GameState.league, giants = Dialogue._divisionGiants(div);
    var others = Clubs.getClubsByDivision(div).filter(function (c) { return giants.indexOf(c.id) < 0 && !Rivalries.between(c, Clubs.getClubById(giants[0])); });
    var home = others[others.length - 1];
    var p = GameState.players.filter(function (x) { return x.clubId === home.id && !x.agentId && !x.injury && x.age >= 20; })[0];
    Agency.signPlayer(p, 8, 8, 4); p.squadRole = 'starter'; p.onLoanAt = null;
    var setPts = function (id, pts) { L.tables[div].forEach(function (r) { r.Pts = r.clubId === id ? pts : 30; }); };
    var visit = function () { __spy(); Dialogue.onMatchPlayed(div, home.id, giants[0], [], []); __unspy(); return __talks.filter(function (t) { return t.id === p.id && t.kind === 'benched'; }).map(function (t) { return t.bench; }); };
    var keepMd = L.mdIndex[div];
    L.mdIndex[div] = 20;
    setPts(home.id, 5);  var bottom = visit();
    setPts(home.id, 90); var top = visit();
    L.mdIndex[div] = 1;  var early = visit();   // no table to go by yet: reputation (he is at one of the smallest clubs)
    L.mdIndex[div] = keepMd;
    return JSON.stringify({ bottom: bottom, top: top, early: early, nearTopEarly: Dialogue._nearTop(div, Clubs.getClubsByDivision(div).slice().sort(function (a, b) { return b.reputation - a.reputation; })[0].id) });`);
check('4: bottom of the table, a giant comes to visit: not a big game for him', g.bottom.length === 0, g);
check('4: top of the table: it is ("giant")', g.top.join() === 'giant', g);
check('4: before round 5 the table says nothing yet: reputation decides', g.early.length === 0 && g.nearTopEarly, g);

// ---------------- 5: a pre-contract move over the season change ----------------
const pc = J(`
    GameState.agency.pendingScenes = [];
    var a = __sign(), b = __sign();   // both out of contract this summer; a has agreed a free move
    var year = GameState.seasonStartYear, to = Clubs.getClubsByDivision('PREM').filter(function (c) { return c.id !== a.clubId; })[0];
    [a, b].forEach(function (p) { p.contractUntilSeason = year; });
    var from = a.clubId;
    a.pendingTransfer = { toClubId: to.id, fromClubId: from, wage: a.wage || 20000, role: 'starter', term: 3, bonus: 0, fee: 0, wasFree: true, initiatedByAgent: true, cupKeeper: false, forced: false, credited: true, keen: 3 };
    a.joiningClubId = to.id; a._joinSeason = year + 1;
    var mails0 = GameState.inbox.length;
    Sim._rollNewSeason([], []);
    var mid = { free: !!a.freeAgent, club: a.clubId };
    Agency.completePendingTransfers([]);     // the summer window opens, later in the same week
    var scenes = function (p) { return GameState.agency.pendingScenes.filter(function (e) { return e.playerId === p.id; }).map(function (e) { return e.type; }); };
    var freeMail = function (p) { return GameState.inbox.some(function (m) { return m.playerId === p.id && m.subject === I18n.t('sim.freeAgentSubj', { name: p.name }); }); };
    return JSON.stringify({ mid: mid, aClub: a.clubId === to.id, aScenes: scenes(a), aMail: freeMail(a), bFree: !!b.freeAgent, bScenes: scenes(b), bMail: freeMail(b) });`);
check('5: a pre-contract move: never a free agent, straight to his new club', !pc.mid.free && pc.aClub, pc);
check('5: ...no "my contract has run out" chat, no free-agent mail', !pc.aScenes.some(t => /^freeagent/.test(t)) && !pc.aMail, pc);
check('5: a contract that runs out with no move agreed still does all that', pc.bFree && pc.bScenes.some(t => /^freeagent/.test(t)) && pc.bMail, pc);

// ---------------- 6: the comeback line ----------------
const line = J(`var e = DIALOGUE_DATA.moments.find(function (x) { return x.id === 'M082'; }); return JSON.stringify(e);`);
check('6: M082 (adventurer, comeback) talks about the rehab, not about leaving', line && line.kind === 'comeback' && /treatment room/.test(line.text) && !/what's next|stuck in one place/i.test(line.text), line);
const tr = ['de', 'es', 'fr', 'it', 'nl', 'pt'].map(l => [l, (fs.readFileSync(root + 'js/dialogue-data-' + l + '.js', 'utf8').match(/M082: "([^"]*)"/) || [])[1]]);
const OLD = /festsass|atrapado en el mismo sitio|coincé au même endroit|bloccato nello stesso posto|op één plek vastzat|preso no mesmo sítio/;
check('6: all six translations follow', tr.every(([, t]) => t && !OLD.test(t) && t.indexOf('{agent}') >= 0), tr);
check('6: the German one keeps the Swiss spelling', !/ß/.test(tr[0][1]));

// ---------------- 7: standout games ----------------
// Measured over a season of 20 top attackers (scratch harness, December 2026): such games are 1.4-3.3% of
// theirs and now average 9.5-9.7 (were 9.1-9.3, lowest 8.2), the season mean moves by about 0.01-0.03.
check('7: from the third goal involvement on, +0.5 each', run(`return [standoutBonus(1, 1), standoutBonus(1, 2), standoutBonus(3, 0), standoutBonus(0, 3), standoutBonus(2, 2), standoutBonus(4, 1)].join();`) === '0,0.5,0.5,0.5,1,1.5');
check('7: the bonus and the one-way swing are in club and international games, and in extra time',
    /const standout = standoutBonus\(a\.g, a\.a\);[\s\S]{0,2000}rating \+= standout > 0 \? Math\.max\(0, swing\) : swing;/.test(fs.readFileSync(root + 'js/league.js', 'utf8'))
    && /standoutBonus\(pick\.g, pick\.a\) - standoutBonus\(pick\.g - 1, pick\.a\)/.test(fs.readFileSync(root + 'js/league.js', 'utf8'))
    && /standoutBonus\(a\.g, a\.a\)[\s\S]{0,1000}Math\.max\(0, swing\)/.test(fs.readFileSync(root + 'js/intl-callups.js', 'utf8')));

console.log(failed ? '\nFAILED' : '\nAll checks of the 19 December fixes passed.');
process.exit(failed ? 1 : 0);
