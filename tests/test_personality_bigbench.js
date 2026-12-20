// Personality rework, the last hook of PERSONALITY_EFFECTS.bigMomentMorale: a client who was fit,
// available and expected to play, and was left out of a match that mattered, loses club morale.
//   - the occasions and their sizes (final, title decider, play-off, derby), by squad role
//   - scaled by what the club means to him (Agency.benchPatience) and by the showman pole
//   - who feels nothing (played, hurt, banned, fringe, loanee, pinned club morale)
//   - one hit a week, the note in the inbox
//   - the league engine really reports the occasions: the last-day title decider is the same test
//     that sends out the invitations (League._lastDayTitleDeciders), and the play-off phase is big
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
function boot() {
    const errors = [], els = {};
    const mkEl = id => els[id] || (els[id] = { id, innerHTML: '', style: {}, scrollTop: 0, scrollHeight: 0, classList: { add() {}, remove() {}, toggle() {} }, querySelectorAll: () => [], addEventListener() {}, appendChild() {} });
    const sb = {
        console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(x => x && x.stack ? x.stack : String(x)).join(' ').slice(0, 400)) },
        setTimeout: fn => { fn(); return 0; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Math, Date, JSON,
        indexedDB: undefined, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
        document: { addEventListener() {}, getElementById: mkEl, createElement: () => ({ style: {}, textContent: '' }), querySelector: () => null, querySelectorAll: () => [], head: { appendChild() {} }, body: { appendChild() {} }, documentElement: { style: {}, setAttribute() {} } },
        addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
    };
    sb.window = sb;
    sb.Router = { register() {}, link: (a, b) => `#${a}/${b}`, refresh() {}, go() {}, sheet() {}, result() {}, closeSheet() {}, modal() {}, closeModal() {}, isFreshNav: false };
    vm.createContext(sb);
    for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
    for (const f of ['i18n-en.js', 'shim.js']) vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
    const run = c => vm.runInContext('(function(){' + c + '})()', sb);
    return { run, J: c => JSON.parse(run(c)), errors };
}
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); if (!c) failed = true; };
const near = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 1e-6 : tol);

const { run, J, errors } = boot();
run(`Rng.seed(71); Clubs.init(); GameState.startNewGame('Netherlands', 'Testers', 'Alex Mercer'); GameState.save = function () {};
    GameState.week = 20;
    globalThis.HOME = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1 && c.reputation >= 60 && c.reputation <= 70
        && Clubs.allClubs.some(function (x) { return x.division === c.division && Rivalries.between(c, x) === 'derby'; }); });   // a club with a derby to play
    globalThis.FAR = Clubs.allClubs.find(function (c) { return c.division === HOME.division && c.id !== HOME.id && !Rivalries.between(HOME, c) && Dialogue._divisionGiants(HOME.division).indexOf(c.id) < 0; });
    globalThis.NEAR = Clubs.allClubs.find(function (c) { return c.division === HOME.division && Rivalries.between(HOME, c) === 'derby'; });
    globalThis.GIANT = Clubs.getClubById(Dialogue._divisionGiants(HOME.division).find(function (id) { return id !== HOME.id && !Rivalries.between(HOME, Clubs.getClubById(id)); }));
    globalThis.CUP = Object.keys(COMPETITIONS).find(function (k) { return COMPETITIONS[k].type === 'cup'; });
    globalThis.mk = function (prim, sec, role, club) {
        var p = PlayerGen.makePlayer(club || HOME, { ability: 70, age: 25, position: 'ST' });
        p.nationality = 'Netherlands'; p.agentId = 'me'; p.everClient = true; p.squadRole = role || 'key';
        p.personality = { primary: prim || 'loyal', secondary: sec || 'adventurer', revP: false, revS: false };
        p.bond = 30; p.morale = { club: 60, time: 60, wage: 60, agent: 60 };
        GameState.players.push(p); Dialogue.ensureFacts(p); return p;
    };
    globalThis.off = function () { Agency.clients().forEach(function (p) { p.agentId = null; }); };
    // one match, the client left out (nobody of his in the line-up); returns what it did to his club morale
    globalThis.miss = function (p, opp, comp, big, deciders, appear) {
        off(); p.agentId = 'me'; GameState.agency.talkProposals = []; p._lastTalkAbs = null; delete p._bigBench; p.morale.club = 60;
        Dialogue.onMatchPlayed(comp, HOME.id, opp.id, appear || [], [], big, deciders || null);
        return Math.round((p.morale.club - 60) * 1000) / 1000;
    };
    globalThis.REAL_PATIENCE = Agency.benchPatience; globalThis.PAT = 1;
    Agency.benchPatience = function () { return PAT; };   // the club means nothing special to him, unless a block says so
    return 1;`);

// ---------------------------------------------------------------- 1. the occasions
console.log('-- 1. occasions and sizes --');
const oc = J(`var out = {}, key = mk('loyal', 'adventurer', 'key'), st = mk('loyal', 'adventurer', 'starter'), rot = mk('loyal', 'adventurer', 'rotation');
    out.have = [!!HOME, !!FAR, !!NEAR, !!GIANT, !!CUP];
    out.table = MORALE.BIG_BENCH_CLUB; out.roles = MORALE.BIG_BENCH_ROLE;
    out.key = [miss(key, FAR, CUP, true), miss(key, FAR, 'UCL', true), miss(key, FAR, HOME.division, false, new Set([HOME.id, FAR.id])), miss(key, FAR, 'PO', true), miss(key, NEAR, HOME.division, false)];
    out.starter = miss(st, FAR, CUP, true);
    out.rotation = [miss(rot, FAR, CUP, true), miss(rot, FAR, HOME.division, false, new Set([HOME.id])), miss(rot, FAR, 'PO', true), miss(rot, NEAR, HOME.division, false)];
    out.nothing = [miss(key, FAR, HOME.division, false), miss(key, GIANT, HOME.division, false), miss(key, FAR, CUP, false)];
    // a decider is one for the club still in the race, not for the side it happens to be playing
    out.notMine = miss(key, FAR, HOME.division, false, new Set([FAR.id]));
    return JSON.stringify(out);`);
check('the harness has a far club, a derby rival, a giant of the division and a cup', oc.have.every(Boolean), oc.have);
check('the table: a final -8, the title decider -6, a play-off -5, a derby -3; a rotation player takes a quarter (December 2026)',
    JSON.stringify(oc.table) === '{"final":-8,"decider":-6,"playoff":-5,"derby":-3}' && JSON.stringify(oc.roles) === '{"key":1,"starter":1,"rotation":0.25}', [oc.table, oc.roles]);
check('a key man left out: cup final -8, European final -8, title decider -6, play-off -5, derby -3', oc.key.join() === '-8,-8,-6,-5,-3', oc.key);
check('a starter takes it in full as well', oc.starter === -8, oc.starter);
check('a rotation player takes a quarter: -2, -1.5, -1.25, -0.75', oc.rotation.join() === '-2,-1.5,-1.25,-0.75', oc.rotation);
check('an ordinary league game, the visit of a giant and an early cup round cost nothing', oc.nothing.join() === '0,0,0', oc.nothing);
check('the decider only counts for the club still in the title race', oc.notMine === 0, oc.notMine);

// ---------------------------------------------------------------- 2. what scales it
console.log('-- 2. the club and the showman --');
const sc = J(`var out = {};
    var show = mk('showman', 'loyal'), half = mk('loyal', 'showman'), plain = mk('loyal', 'adventurer');
    out.show = [miss(show, FAR, CUP, true), miss(half, FAR, CUP, true), miss(plain, FAR, CUP, true)];
    out.mult = [Dialogue.traitMult(show, 'bigMomentMorale'), Dialogue.traitMult(half, 'bigMomentMorale')];
    PAT = 0.5; out.patient = miss(plain, FAR, CUP, true); PAT = 1.3; out.impatient = miss(plain, FAR, CUP, true); PAT = 1;
    // the real thing: a veteran understudy shrugs it off, a man who has outgrown the club does not
    Agency.benchPatience = REAL_PATIENCE;
    var vet = mk('loyal', 'adventurer', 'rotation'); vet.age = 34; vet.ability = HOME.reputation;
    var big = mk('loyal', 'adventurer', 'key'); big.ability = HOME.reputation + 12; big.facts.ambition = null;
    out.real = [Agency.benchPatience(vet), Agency.benchPatience(big), miss(vet, FAR, CUP, true), miss(big, FAR, CUP, true)];
    out.realExact = [-8 * 0.25 * Agency.benchPatience(vet), -8 * Agency.benchPatience(big)];   // a rotation player: a quarter (December 2026)
    Agency.benchPatience = function () { return PAT; };
    // club morale never goes below zero
    off(); plain.agentId = 'me'; delete plain._bigBench; plain.morale.club = 3; Dialogue.onMatchPlayed(CUP, HOME.id, FAR.id, [], [], true); out.floor = plain.morale.club;
    return JSON.stringify(out);`);
check('a showman takes it 10% harder (-8.8), 6% as his second trait (-8.48); anyone else -8',
    near(sc.show[0], -8.8) && near(sc.show[1], -8.48) && sc.show[2] === -8 && near(sc.mult[0], 1.1) && near(sc.mult[1], 1.06), [sc.show, sc.mult]);
check('it follows what the club means to him: half at patience 0.5 (-4), more at 1.3 (-10.4)', near(sc.patient, -4) && near(sc.impatient, -10.4), [sc.patient, sc.impatient]);
check('a veteran understudy barely feels it; a key man who has outgrown the club feels it most',
    sc.real[0] < 0.75 && sc.real[1] > 1.2 && near(sc.real[2], sc.realExact[0], 0.001) && near(sc.real[3], sc.realExact[1], 0.001) && sc.real[2] > -3 && sc.real[3] < -9.5, [sc.real, sc.realExact]);
check('club morale stops at zero', sc.floor === 0, sc.floor);

// ---------------------------------------------------------------- 3. who feels nothing
console.log('-- 3. who feels nothing --');
const no = J(`var out = {}, p = mk('showman', 'hothead');
    out.played = miss(p, FAR, CUP, true, null, [{ p: p, g: 0, a: 0, rating: 6.5, full: false }]);
    p.injury = { weeksOut: 2 }; out.injured = miss(p, FAR, CUP, true); p.injury = null;
    p._banServedAbs = GameState.absWeek(); out.banned = miss(p, FAR, CUP, true); p._banServedAbs = null;
    var away = Internationals.clientAway; Internationals.clientAway = function () { return true; }; out.away = miss(p, FAR, CUP, true); Internationals.clientAway = away;
    p.squadRole = 'fringe'; out.fringe = miss(p, FAR, CUP, true); p.squadRole = 'youth'; out.youth = miss(p, FAR, CUP, true); p.squadRole = 'key';
    // on loan at HOME from another club: the club that left him out is not the club his morale is about
    var loan = mk('showman', 'hothead', 'key', FAR); loan.onLoanAt = HOME.id; loan.loanRole = 'key';
    out.loan = miss(loan, NEAR, CUP, true); out.loanTalkStillPossible = (function () { var n = 0; for (var i = 0; i < 60; i++) { miss(loan, NEAR, CUP, true); if (GameState.agency.talkProposals.length) n++; } return n > 0; })();
    p.pendingTransfer = { toClubId: FAR.id }; out.pending = miss(p, FAR, CUP, true); delete p.pendingTransfer;
    p.moraleLock = { club: 60, time: 60, wage: 60, agent: 60 }; out.locked = miss(p, FAR, CUP, true); delete p.moraleLock;
    p.age = 17; out.u18 = miss(p, FAR, CUP, true); p.age = 25;
    GameState.demoMode = true; out.demo = miss(p, FAR, CUP, true); GameState.demoMode = false;
    out.control = miss(p, FAR, CUP, true);
    return JSON.stringify(out);`);
check('not if he played (even as a substitute), was hurt, suspended or away with his country',
    no.played === 0 && no.injured === 0 && no.banned === 0 && no.away === 0, no);
check('not a fringe or a youth player: he never expected to play', no.fringe === 0 && no.youth === 0, no);
check('not a loanee (it was not his own club), though he may still want a word', no.loan === 0 && no.loanTalkStillPossible === true, no);
check('not while his club morale is pinned: a move agreed, a sandbox lock, under 18; and never in the walkthrough',
    no.pending === 0 && no.locked === 0 && no.u18 === 0 && no.demo === 0, no);
check('...and the same client otherwise takes the full hit (showman: -8.8)', near(no.control, -8.8), no.control);

// ---------------------------------------------------------------- 4. once a week, the note, the talk
console.log('-- 4. once a week, the note, the talk --');
const wk = J(`var out = {}, p = mk('loyal', 'adventurer'), q = GameState.agency;
    function again(opp, comp, big, dec) { Dialogue.onMatchPlayed(comp, HOME.id, opp.id, [], [], big, dec || null); return Math.round((p.morale.club - 60) * 1000) / 1000; }
    // the play-off legs and the final fall in one week: one hit, the biggest
    miss(p, FAR, 'PO', true); out.twoLegs = again(FAR, 'PO', true); out.thenFinal = again(FAR, CUP, true); out.thenDerby = again(NEAR, HOME.division, false);
    GameState.week += 1; out.nextWeek = again(NEAR, HOME.division, false); GameState.week -= 1;
    // the note in the inbox
    function mails(fire) { GameState.inbox = []; fire(); return GameState.inbox.filter(function (m) { return m.playerId === p.id && m.cat === 'morale'; }); }
    var mf = mails(function () { miss(p, FAR, CUP, true); }), mp = mails(function () { miss(p, FAR, 'PO', true); }), md = mails(function () { miss(p, FAR, HOME.division, false, new Set([HOME.id])); });
    out.mail = [mf.length, mp.length, md.length];
    out.text = [mf[0], mp[0], md[0]].map(function (m) { return m ? [m.subject.indexOf(p.name) >= 0, m.body.indexOf(HOME.name) >= 0 && m.body.indexOf(FAR.name) >= 0, /\\{|dlg2\\./.test(m.subject + m.body), /—/.test(m.subject + m.body)] : null; });
    out.words = [/final/.test(mf[0].body), /play-off/.test(mp[0].body), /title/.test(md[0].body)];
    out.derbyMail = mails(function () { miss(p, NEAR, HOME.division, false); }).length;
    out.onceMail = mails(function () { miss(p, FAR, 'PO', true); again(FAR, 'PO', true); again(FAR, CUP, true); }).length;
    PAT = 0.2; out.smallMail = mails(function () { out.small = miss(p, FAR, CUP, true); }).length; PAT = 1;
    // the talk: a play-off and the title decider rank with a final; a derby does not. A giant's visit is a big
    // game only for a home side in the top 4 (Dialogue._nearTop), so HOME is put there for that one.
    function atTop(fn) { var L = GameState.league, d = HOME.division, km = L.mdIndex[d], kp = L.tables[d].map(function (x) { return x.Pts; });
        L.mdIndex[d] = 10; L.tables[d].forEach(function (x) { x.Pts = x.clubId === HOME.id ? 99 : 10; });
        try { return fn(); } finally { L.mdIndex[d] = km; L.tables[d].forEach(function (x, i) { x.Pts = kp[i]; }); } }
    function pri(opp, comp, big, dec) { var g = 0; do { miss(p, opp, comp, big, dec); } while (!q.talkProposals.length && g++ < 300); var e = q.talkProposals[0] || {}; return [e.type, e.pri, e.oppId === opp.id].join(':'); }
    out.pri = [pri(FAR, CUP, true), pri(FAR, 'PO', true), pri(FAR, HOME.division, false, new Set([HOME.id])), pri(NEAR, HOME.division, false), atTop(function () { return pri(GIANT, HOME.division, false); })];
    // a goal in a European final is a goal in a final
    var s = mk('showman', 'loyal'), n = 0; for (var i = 0; i < 400; i++) { off(); s.agentId = 'me'; q.talkProposals = []; s._lastTalkAbs = null; Dialogue.onMatchPlayed('UCL', HOME.id, FAR.id, [{ p: s, g: 1, a: 0, rating: 7 }], [], true); if (q.talkProposals.some(function (e) { return e.type === 'spotlight' && e.why === 'final'; })) n++; }
    out.euroGoal = n / 400;
    return JSON.stringify(out);`);
check('one hit a week, the biggest: two play-off legs -5, the final on top makes it -8, a derby adds nothing', wk.twoLegs === -5 && wk.thenFinal === -8 && wk.thenDerby === -8, wk);
check('...and a new week counts again (-8 and a derby: -11)', wk.nextWeek === -11, wk.nextWeek);
check('a final, a play-off and the title decider each send one note', wk.mail.join() === '1,1,1', wk.mail);
check('the note names him, his club and the opponent, with no raw key, no open placeholder and no em dash',
    wk.text.every(t => t && t[0] === true && t[1] === true && t[2] === false && t[3] === false) && wk.words.every(Boolean), [wk.text, wk.words]);
check('a derby sends no note, a week with several big games sends one, and a hit under 2 points sends none',
    wk.derbyMail === 0 && wk.onceMail === 1 && wk.smallMail === 0 && near(wk.small, -1.6), wk);
check('the talk: a final, a play-off and the title decider get the top priority; a derby and a giant do not',
    wk.pri.join() === 'benched:3:true,benched:3:true,benched:3:true,benched:1:true,benched:1:true', wk.pri);
check('a goal in a European final puts a showman in the spotlight (35%)', near(wk.euroGoal, 0.35, 0.08), wk.euroGoal);

// ---------------------------------------------------------------- 5. the league engine reports them
console.log('-- 5. the league engine --');
const lg = J(`var out = {}, L = GameState.league, div = HOME.division, calls = [];
    Agency.benchPatience = REAL_PATIENCE; off();
    var orig = Dialogue.onMatchPlayed;
    Dialogue.onMatchPlayed = function (comp, h, a, ha, aa, big, dec) {
        var sch = L.schedule[comp];
        calls.push({ comp: comp, h: h, a: a, big: !!big, dec: dec ? Array.from(dec).sort() : null, lastRound: !!sch && L.mdIndex[comp] === sch.length - 1 });
        return orig.apply(this, arguments);
    };
    // a real season, up to the week HOME's division plays its last round
    var s = L.schedule[div], last = s[s.length - 1], w = 0;
    var lastWeek = function (week) { return week >= 45 || League.roundsByWeek(s.length, week) >= s.length; };
    while (!lastWeek(w + 1)) { w += 1; GameState.week = w; League.simulateWeek(); }
    out.week = w + 1; out.roundsLeft = s.length - L.mdIndex[div];
    var lg = calls.filter(function (c) { return (COMPETITIONS[c.comp] || {}).type === 'league' || !!L.schedule[c.comp]; });
    out.before = [lg.length > 500, calls.filter(function (c) { return c.dec && !c.lastRound; }).length, calls.filter(function (c) { return c.dec && !L.schedule[c.comp]; }).length];
    // two clubs level on points, far ahead of the rest
    var T = L.tables[div]; T.forEach(function (r) { r.Pts = Math.min(r.Pts, 30); });
    var A1 = last[0][0], B1 = last[1][0], both = [A1, B1].sort().join();
    T.find(function (r) { return r.clubId === A1; }).Pts = 80; T.find(function (r) { return r.clubId === B1; }).Pts = 80;
    // another division that ends in the same week, its title long settled
    var other = Object.keys(L.schedule).find(function (d) { return d !== div && L.schedule[d] && L.tables[d] && L.schedule[d].length === s.length && L.mdIndex[d] === L.mdIndex[div]; });
    if (other) L.tables[other].forEach(function (r, i) { r.Pts = i === 0 ? 150 : Math.min(r.Pts, 30); });
    // a key client at one contender, left out of the line-up by the manager (not hurt, not suspended)
    var club = Clubs.getClubById(A1), p = mk('showman', 'loyal', 'key', club); p.facts.ambition = null; p.ability = club.reputation;
    var assign = League.assignStats;
    League.assignStats = function (clubId) { var r = assign.apply(this, arguments); return r && clubId === A1 ? r.filter(function (x) { return x.p !== p; }) : r; };
    calls.length = 0; GameState.week = w + 1; GameState.inbox = []; var before = p.morale.club, pat = Agency.benchPatience(p);
    League.simulateWeek();
    League.assignStats = assign;
    var fin = calls.filter(function (c) { return c.comp === div && c.lastRound; }), mine = fin.filter(function (c) { return c.h === A1 || c.a === A1 || c.h === B1 || c.a === B1; });
    out.round = [fin.length === last.length, mine.length, mine.every(function (c) { return c.dec && c.dec.join() === both; }),
        fin.filter(function (c) { return mine.indexOf(c) < 0; }).every(function (c) { return c.dec === null; }),
        calls.filter(function (c) { return c.comp === div && !c.lastRound; }).every(function (c) { return c.dec === null; })];
    out.settled = !!other && calls.some(function (c) { return c.comp === other && c.lastRound; }) && calls.filter(function (c) { return c.comp === other; }).every(function (c) { return c.dec === null; });
    out.elsewhere = calls.filter(function (c) { return !L.schedule[c.comp]; }).every(function (c) { return c.dec === null; });
    out.cleared = League._titleDeciders == null;
    out.hit = [Math.round((p.morale.club - before) * 100) / 100, Math.round(-6 * pat * 1.1 * 100) / 100];
    out.mail = GameState.inbox.filter(function (m) { return m.playerId === p.id && /title/.test(m.body || ''); }).length;
    // on to the play-off phase (week 46): every play-off match is reported as a big one
    off(); calls.length = 0;
    for (w = w + 2; w <= 46; w++) { GameState.week = w; League.simulateWeek(); }
    var po = calls.filter(function (c) { return c.comp === 'PO'; });
    out.playoffs = [po.length, po.every(function (c) { return c.big === true; }), calls.filter(function (c) { return c.dec && !c.lastRound; }).length];
    Dialogue.onMatchPlayed = orig;
    return JSON.stringify(out);`);
console.log('   HOME division: last round in week ' + lg.week + ', ' + lg.roundsLeft + ' round(s) left going into it; play-off matches reported: ' + lg.playoffs[0]);
check('a real season up to there: no league match outside a final round is ever called a decider, and no cup or European match is',
    lg.before[0] === true && lg.before[1] === 0 && lg.before[2] === 0, lg.before);
check('the last round tells the hook which matches decide the title: the two contenders\' games (the invitation test), nobody else\'s',
    lg.round[0] === true && lg.round[1] === 2 && lg.round[2] === true && lg.round[3] === true && lg.round[4] === true, lg.round);
check('a division whose title is settled, the cups and Europe report no decider; the flag is cleared after the round',
    lg.settled === true && lg.elsewhere === true && lg.cleared === true, lg);
check('a fit key client the manager leaves out of the decider loses club morale (-6 x what the club means to him x 1.1 for a showman) and you get the note',
    lg.hit[0] < 0 && near(lg.hit[0], lg.hit[1], 0.011) && lg.mail === 1, [lg.hit, lg.mail]);
check('every match of the play-off phase is reported as a big one (and still no stray decider)', lg.playoffs[0] > 0 && lg.playoffs[1] === true && lg.playoffs[2] === 0, lg.playoffs);

check('no errors were logged', errors.length === 0, errors.slice(0, 3));
if (failed) { console.log('\nSome big-bench checks FAILED.'); process.exit(1); }
console.log('\nAll big-bench checks passed.');
