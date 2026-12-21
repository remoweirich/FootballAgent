// Personality rework, phase 4 (personality_chats_prompt.md): the talk budget (tokens, one talk per
// client in 16 weeks, priority, lapsing), the triggers of the eight new talks, the talks themselves,
// the rival agent, and the pace over three seasons at 5, 20 and 65 clients.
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
    sb.Router = { register() {}, link: (a, b) => `#${a}/${b}`, refresh() { sb.__refreshed = (sb.__refreshed || 0) + 1; }, go() {}, sheet() {}, result() {}, closeSheet() {}, modal() {}, closeModal() {}, isFreshNav: false };
    vm.createContext(sb);
    for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
    for (const f of ['i18n-en.js', 'shim.js', 'screen-dialogue.js', 'screen-client-detail.js', 'screen-home.js'])
        vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
    const run = c => vm.runInContext('(function(){' + c + '})()', sb);
    return { run, J: c => JSON.parse(run(c)), errors };
}
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); if (!c) failed = true; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const { run, J, errors } = boot();
run(`Rng.seed(44); Clubs.init(); GameState.startNewGame('Netherlands', 'Testers', 'Alex Mercer'); GameState.save = function () {};
    GameState.agency.balance = 5000000; GameState.week = 14;
    globalThis.HOME = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1 && c.reputation >= 60 && c.reputation <= 70
        && Clubs.allClubs.some(function (x) { return x.division === c.division && Rivalries.between(c, x) === 'derby'; }); });   // a club with a derby to play
    globalThis.ABROAD = Clubs.allClubs.find(function (c) { return c.country === 'Germany' && c.tier === 1 && c.reputation >= 74 && c.reputation <= 80; });
    globalThis.mk = function (prim, sec, club) {
        var p = PlayerGen.makePlayer(club || HOME, { ability: 70, age: 25, position: 'ST' });
        p.nationality = 'Netherlands'; p.agentId = 'me'; p.everClient = true; p.squadRole = 'key'; p.wageCommission = 10; p.sponsorCommission = 10;
        p.personality = { primary: prim, secondary: sec, revP: false, revS: false };
        p.bond = 30; p.morale = { club: 60, time: 60, wage: 60, agent: 60 }; p.contractUntilSeason = GameState.seasonStartYear + 3;
        GameState.players.push(p); Dialogue.ensureFacts(p); return p;
    };
    globalThis.A = function () { return GameState.agency; };
    // a clean budget: no proposals, nothing waiting, n tokens
    globalThis.clean = function (tokens) { A().talkProposals = []; A().pendingScenes = []; A().talkTokens = tokens == null ? 3 : tokens; };
    globalThis.off = function () { Agency.clients().forEach(function (p) { p.agentId = null; }); };   // put every test client aside
    globalThis.talksOf = function () { return (A().pendingScenes || []).filter(function (e) { return e.talk; }); };
    return 1;`);

// ---------------------------------------------------------------- 1. the budget
console.log('-- 1. budget --');
const bg = J(`var out = {}, T = Dialogue.TALKS; off();
    for (var i = 0; i < 4; i++) mk('loyal', 'adventurer');
    clean(0); delete A().talkTokens; Dialogue.settleTalks(); out.first = A().talkTokens;                       // 1 to start with, plus the week's refill
    clean(0); Dialogue.settleTalks(); out.refill4 = A().talkTokens;
    for (i = 0; i < 12; i++) mk('loyal', 'adventurer'); clean(0); Dialogue.settleTalks(); out.refill16 = A().talkTokens;
    clean(2.9); Dialogue.settleTalks(); out.cap = A().talkTokens;
    // a proposal is granted for a token and becomes a waiting talk
    var p = Agency.clients()[0]; clean(1); var aw = GameState.absWeek();
    out.proposed = Dialogue.proposeTalk(p, 'spotlight', { why: 'x' }, { rolled: true });
    var before = A().talkTokens; Dialogue.settleTalks(); var e = talksOf()[0];
    out.granted = [talksOf().length, e && e.type, e && e.expiresAbs - aw, e && e.why, e && e.pri === undefined, +(before + T.refill * 4 - A().talkTokens).toFixed(3), p._lastTalkAbs === aw, A().talkProposals.length];
    // no token: dropped, not kept for later
    var q = Agency.clients()[1]; clean(0); A().talkTokens = 0.2; Dialogue.proposeTalk(q, 'spotlight', null, { rolled: true }); Dialogue.settleTalks();
    out.noToken = [talksOf().length, A().talkProposals.length, q._lastTalkAbs === undefined];
    // per client: one in 16 weeks; never during a complaint; never while another scene waits; one proposal a week
    clean(3); var r = Agency.clients()[2];
    r._lastTalkAbs = aw - 15; var a1 = Dialogue.proposeTalk(r, 'spotlight', null, { rolled: true }); r._lastTalkAbs = aw - 16; var a2 = Dialogue.proposeTalk(r, 'spotlight', null, { rolled: true });
    var a3 = Dialogue.proposeTalk(r, 'benched', null, { rolled: true });
    out.perClient = [a1, a2, a3];
    clean(3); r._lastTalkAbs = null; r.moraleCase = { dim: 'time', stage: 1, sinceAbsWeek: aw, promise: null }; var c1 = Dialogue.proposeTalk(r, 'spotlight', null, { rolled: true }); r.moraleCase = null;
    Dialogue.queueMoment({ type: 'hattrick', playerId: r.id }); var c2 = Dialogue.proposeTalk(r, 'spotlight', null, { rolled: true });
    out.blocked = [c1, c2];
    // a complaint that opens later in the same week still stops the grant
    clean(3); var s = Agency.clients()[3]; Dialogue.proposeTalk(s, 'spotlight', null, { rolled: true }); s.moraleCase = { dim: 'time', stage: 1, sinceAbsWeek: aw, promise: null };
    Dialogue.settleTalks(); out.lateComplaint = talksOf().length; s.moraleCase = null;
    // priority when tokens are short: a rival first, then tournament call-ups / bust-ups / a missed final, then homesick and itchy feet, then the rest
    function order(kinds) { clean(0); var cl = Agency.clients(); cl.forEach(function (x) { x._lastTalkAbs = null; x.repExpired = true; });
        kinds.forEach(function (k, i) { Dialogue.proposeTalk(cl[i], k[0], null, { rolled: true, pri: k[1] }); });
        var max0 = T.maxTokens; T.maxTokens = 99; A().talkTokens = kinds.length; delete A()._rivalSeason;   // (room for all nine, to see the order)
        Dialogue.settleTalks(); T.maxTokens = max0; return talksOf().map(function (x) { return x.type; }); }
    out.order = order([['spotlight'], ['itchy'], ['benched'], ['callup'], ['homesick'], ['rival'], ['bustup'], ['benched', T.priorityFinal], ['contractyear']]);
    clean(0); var cl = Agency.clients(); cl.forEach(function (x) { x._lastTalkAbs = null; });
    Dialogue.proposeTalk(cl[0], 'spotlight', null, { rolled: true }); Dialogue.proposeTalk(cl[1], 'homesick', null, { rolled: true }); Dialogue.proposeTalk(cl[2], 'callup', null, { rolled: true });
    A().talkTokens = 1 - T.refill * Math.sqrt(cl.length); Dialogue.settleTalks(); out.oneToken = talksOf().map(function (x) { return x.type; });
    // the chance by pole: either of his poles counts, the higher one wins
    out.chance = [Dialogue._talkChance(mk('homebody', 'loyal'), 'homesick'), Dialogue._talkChance(mk('loyal', 'homebody'), 'homesick'), Dialogue._talkChance(mk('loyal', 'showman'), 'homesick'),
        Dialogue._talkChance(mk('showman', 'hothead'), 'benched'), Dialogue._talkChance(mk('humble', 'loyal'), 'spotlight'), Dialogue._talkChance(mk('loyal', 'adventurer'), 'callup'), Dialogue._talkChance(mk('loyal', 'adventurer'), 'snub')];
    out.api = [typeof Dialogue.talks.propose, typeof Dialogue.talks.settle, Dialogue.talks.tokens() === A().talkTokens];
    out.consts = [T.refill, T.maxTokens, T.perClientWeeks, T.expireWeeks];
    return JSON.stringify(out);`);
check('tokens refill by 0.15 x sqrt(clients) a week: 0.3 at 4 clients, 0.6 at 16', near(bg.refill4, 0.3, 1e-9) && near(bg.refill16, 0.6, 1e-9) && near(bg.first, 1.3, 1e-9), bg);
check('never more than 3 tokens stored', bg.cap === 3, bg.cap);
check('a granted talk costs one token and waits for 3 weeks with its data', bg.proposed === true && bg.granted.join() === '1,spotlight,3,x,true,1,true,0', bg.granted);
check('no token: the proposal is dropped, not saved up', bg.noToken.join() === '0,0,true', bg.noToken);
check('one unprompted talk per client in 16 weeks, and one proposal a week', bg.perClient.join() === 'false,true,false', bg.perClient);
check('none while he has a complaint open or another scene waiting (also if the complaint opens later that week)', bg.blocked.join() === 'false,false' && bg.lateComplaint === 0, bg);
check('priority: rival, then call-up / bust-up / a missed final, then homesick and itchy feet, then the rest in the order they happened',
    bg.order.join() === 'rival,callup,bustup,benched,itchy,homesick,spotlight,benched,contractyear', bg.order);
check('with one token and three proposals the call-up wins', bg.oneToken.join() === 'callup', bg.oneToken);
check('the chance is shaped by personality, primary or secondary alike', bg.chance.join() === '0.3,0.3,0.05,0.4,0.25,1,0.5', bg.chance);
check('the budget is reachable as Dialogue.talks, and its numbers sit in one TALKS constant', bg.api.join() === 'function,function,true' && bg.consts.join() === '0.15,3,16,3', bg);

const lp = J(`var out = {}; off(); clean(3);
    function lapse(prim, sec) { clean(3); var p = mk(prim, sec); p.morale.agent = 60; Dialogue.proposeTalk(p, 'spotlight', null, { rolled: true }); Dialogue.settleTalks();
        var e = talksOf()[0]; e.shown = true; var w0 = GameState.week;
        GameState.week += 2; Dialogue.settleTalks(); var still = talksOf().length;
        GameState.week += 1; Dialogue.settleTalks(); var gone = talksOf().length; GameState.week = w0;
        return [still, gone, p.morale.agent - 60, (p.diary || []).some(function (d) { return d.key === 'dlg2.diary.ignored'; }), Dialogue.diary(p).notes[0]]; }
    out.plain = lapse('loyal', 'adventurer'); out.homebody = lapse('loyal', 'homebody'); out.hothead = lapse('hothead', 'loyal');
    // the week's pop-ups: a talk is shown once; closed without an answer it waits; answered it is gone. An ordinary moment plays once.
    off(); clean(3); var p = mk('showman', 'loyal'), q = mk('loyal', 'adventurer');
    Dialogue.proposeTalk(p, 'spotlight', null, { rolled: true }); Dialogue.settleTalks(); Dialogue.queueMoment({ type: 'hattrick', playerId: q.id });
    var shown = [], fin = 0; var show0 = DialogueView.show, finish0 = Home._finishAdvance;
    Home._finishAdvance = function () { fin++; };
    DialogueView.show = function (scene, done) { shown.push(scene.momentType); done(); };           // closed without choosing anything
    Home._startMoments();
    out.popup = [shown.join(), fin, A().pendingScenes.length, talksOf()[0] && talksOf()[0].shown, Dialogue.waitingTalks(p).length];
    shown = []; fin = 0; Home._startMoments(); out.notAgain = [shown.length, fin];
    // it waits on his page and on Home; answering there ends it
    var attn = Home.needsAttention().filter(function (i) { return i.go === 'client/' + p.id && /word/i.test(i.title); });
    var card = ClientDetail.talkCard(p);
    out.waiting = [attn.length, /spotlight/i.test(attn[0] ? attn[0].sub : ''), /ClientDetail\\.openTalk/.test(card), /3 weeks left/.test(card), ClientDetail.talkCard(q)];
    DialogueView.show = show0; ClientDetail.openTalk(p.id);
    out.open = [DialogueView.scene && DialogueView.scene.momentType, DialogueView.pendingChoices.map(function (c) { return c.key; })];
    DialogueView.pick('push'); DialogueView.leave();
    out.answered = [talksOf().length, Dialogue.waitingTalks(p).length, ClientDetail.talkCard(p)];
    // answered straight away in the pop-up: gone at once
    clean(3); p._lastTalkAbs = null; Dialogue.proposeTalk(p, 'spotlight', null, { rolled: true }); Dialogue.settleTalks();
    DialogueView.show = function (scene, done) { scene.answered = true; done(); }; Home._startMoments(); out.answeredInPopup = talksOf().length;
    DialogueView.show = show0; Home._finishAdvance = finish0;
    return JSON.stringify(out);`);
check('a talk you never answer lapses after 3 weeks: -2 agent morale and a note in his diary',
    lp.plain[0] === 1 && lp.plain[1] === 0 && lp.plain[2] === -2 && lp.plain[3] === true && /no answer/.test(lp.plain[4]) && /spotlight/i.test(lp.plain[4]), lp.plain);
check('a homebody or a hothead takes being ignored harder (-4)', lp.homebody[2] === -4 && lp.hothead[2] === -4, [lp.homebody, lp.hothead]);
check('after the week: the talk pops up once and an ordinary moment plays once; unanswered, the talk stays and waits',
    lp.popup.join() === 'spotlight,hattrick,1,1,true,1' && lp.notAgain.join() === '0,1', [lp.popup, lp.notAgain]);
check('a waiting talk shows on Home and on his page with the weeks left', lp.waiting.join() === '1,true,true,true,', lp.waiting);
check('answering it from his page ends it', lp.open[0] === 'spotlight' && lp.open[1].join() === 'push,lowkey' && lp.answered.join() === '0,0,', [lp.open, lp.answered]);
check('answered in the pop-up, it is gone at once', lp.answeredInPopup === 0);

// ---------------------------------------------------------------- 2. the triggers
console.log('-- 2. triggers --');
const tg = J(`var out = {}, T = Dialogue.TALKS; off();
    // count how often an event becomes a proposal for one client
    function rate(p, fire, n) { var got = 0; for (var i = 0; i < n; i++) { clean(3); p._lastTalkAbs = null; fire(p); if (A().talkProposals.length) got++; } clean(3); return got / n; }
    // homesick: rolled once, four weeks into settling in
    var settle = function (p) { p.settling = { weeksLeft: 12, morale: false, knowsLang: false, lang: 'de', services: {}, age: T.homesickWeek - 1 }; Dialogue._settleTick(p); };
    var early = function (p) { p.settling = { weeksLeft: 12, morale: false, knowsLang: false, lang: 'de', services: {}, age: 1 }; Dialogue._settleTick(p); };
    out.homesick = [rate(mk('homebody', 'loyal', ABROAD), settle, 1500), rate(mk('loyal', 'showman', ABROAD), settle, 1500), rate(mk('homebody', 'loyal', ABROAD), early, 100)];
    // itchy feet: at the rollover, three seasons or more at the club
    var seasons = 3, sc = Sim._seasonsAtClub; Sim._seasonsAtClub = function () { return seasons; };
    var roll = function (p) { off(); p.agentId = 'me'; Dialogue.onSeasonRollover(); };
    var adv = mk('adventurer', 'loyal'), other = mk('loyal', 'showman');
    out.itchy = [rate(adv, roll, 1200), rate(other, roll, 1200)]; seasons = 2; out.itchy.push(rate(adv, roll, 100)); Sim._seasonsAtClub = sc;
    // contract-year nerves: in the final season of his contract, at his week, once a season
    off(); var loyal = mk('loyal', 'showman'), merc = mk('mercenary', 'showman'), plain = mk('showman', 'adventurer');
    var w0 = GameState.week, y = GameState.seasonStartYear;
    var cy = function (p) { p.contractUntilSeason = y; p._renewSeason = null; p._cyTalk = null; GameState.week = Dialogue._talkWeek(p, T.contractWeeks); Dialogue._talkTick(p); };
    out.contract = [rate(loyal, cy, 1500), rate(merc, cy, 1500), rate(plain, cy, 1500)];
    out.contractWeek = [Dialogue._talkWeek(loyal, T.contractWeeks) >= 8 && Dialogue._talkWeek(loyal, T.contractWeeks) <= 40, Dialogue._talkWeek(loyal, T.contractWeeks) === Dialogue._talkWeek(loyal, T.contractWeeks)];
    out.contractNot = [rate(loyal, function (p) { cy(p); }, 1) >= 0,
        rate(loyal, function (p) { p.contractUntilSeason = y + 1; p._cyTalk = null; GameState.week = Dialogue._talkWeek(p, T.contractWeeks); Dialogue._talkTick(p); }, 200),
        rate(loyal, function (p) { p.contractUntilSeason = y; p._renewSeason = y; p._cyTalk = null; GameState.week = Dialogue._talkWeek(p, T.contractWeeks); Dialogue._talkTick(p); }, 200),
        rate(loyal, function (p) { p.contractUntilSeason = y; p._renewSeason = null; p._cyTalk = null; GameState.week = Dialogue._talkWeek(p, T.contractWeeks) + 1; Dialogue._talkTick(p); }, 200)];
    loyal.contractUntilSeason = y; loyal._renewSeason = null; loyal._cyTalk = null; GameState.week = Dialogue._talkWeek(loyal, T.contractWeeks); var twice = 0;
    for (var i = 0; i < 300; i++) { clean(3); loyal._lastTalkAbs = null; Dialogue._talkTick(loyal); if (i > 0 && A().talkProposals.length) twice++; }
    out.contractOnce = twice; GameState.week = w0;
    // the bust-up: hotheads only, about once in five seasons (a secondary hothead 60% of that), twice as
    // likely when he is out of the team, and never twice within a season
    off(); var hot = mk('hothead', 'loyal'), sec = mk('loyal', 'hothead'), cool = mk('loyal', 'showman'); var mails = 0, n = 46 * 1500, hits = 0, bench = 0, secHits = 0, coolHits = 0;
    hot.repExpired = false; sec.repExpired = false; cool.repExpired = false;
    for (i = 0; i < n; i++) { clean(3); hot._lastTalkAbs = null; hot._bustupAbs = null; hot._benchStreak = 0; hot.morale.club = 60; Dialogue._talkTick(hot); if (hot.morale.club < 60) hits++; }
    for (i = 0; i < n; i++) { clean(3); hot._lastTalkAbs = null; hot._bustupAbs = null; hot._benchStreak = 5; hot.morale.club = 60; Dialogue._talkTick(hot); if (hot.morale.club < 60) bench++; }
    for (i = 0; i < n; i++) { clean(3); sec._lastTalkAbs = null; sec._bustupAbs = null; sec._benchStreak = 0; sec.morale.club = 60; Dialogue._talkTick(sec); if (sec.morale.club < 60) secHits++; }
    for (i = 0; i < 4000; i++) { clean(3); cool.morale.club = 60; Dialogue._talkTick(cool); if (cool.morale.club < 60 || A().talkProposals.length) coolHits++; }
    // the gap: right after one, a whole season of ticks brings no second; a week after the gap, they can come again
    var gapHits = 0; hot._bustupAbs = GameState.absWeek() - 10; hot._benchStreak = 5;
    for (i = 0; i < 4000; i++) { clean(3); hot._lastTalkAbs = null; hot.morale.club = 60; Dialogue._talkTick(hot); if (hot.morale.club < 60) gapHits++; }
    var after = 0; for (i = 0; i < 4000; i++) { clean(3); hot._lastTalkAbs = null; hot._bustupAbs = GameState.absWeek() - T.bustupGapWeeks; hot.morale.club = 60; Dialogue._talkTick(hot); if (hot.morale.club < 60) after++; }
    clean(3); hot.morale = { club: 60, time: 60, wage: 60, agent: 60 }; hot._bustupAbs = null; GameState.inbox = []; var inbox = GameState.inbox.length; Dialogue._bustup(hot, HOME);
    out.bustup = [hits / 1500, bench / hits, coolHits, hot.morale.club - 60, hot.morale.time - 60, GameState.inbox.length - inbox, (A().talkProposals[0] || {}).type, /dlg2\\./.test(GameState.inbox[0].subject + GameState.inbox[0].body), hot._bustupAbs === GameState.absWeek()];
    out.bustupMore = [secHits / 1500, gapHits, after];
    return JSON.stringify(out);`);
check('homesick: 30% for a homebody, 5% for anyone else, rolled once (four weeks into settling in)',
    near(tg.homesick[0], 0.30, 0.04) && near(tg.homesick[1], 0.05, 0.02) && tg.homesick[2] === 0, tg.homesick);
check('itchy feet: 35% for an adventurer, 5% for anyone else, only after three seasons at the club',
    near(tg.itchy[0], 0.35, 0.045) && near(tg.itchy[1], 0.05, 0.022) && tg.itchy[2] === 0, tg.itchy);
check('contract-year nerves: 25% for a loyal or a mercenary client, 10% for anyone else',
    near(tg.contract[0], 0.25, 0.04) && near(tg.contract[1], 0.25, 0.04) && near(tg.contract[2], 0.10, 0.03), tg.contract);
check('...only in the final season, only while it is not renewed, in his own week (8 to 40), once a season',
    tg.contractWeek.join() === 'true,true' && tg.contractNot.slice(1).join() === '0,0,0' && tg.contractOnce === 0, tg);
check('the bust-up: about once in five seasons for a primary hothead, twice as often while he is out of the team, never for anyone else',
    near(tg.bustup[0], 0.2, 0.04) && near(tg.bustup[1], 2, 0.35) && tg.bustup[2] === 0, tg.bustup);
check('...60% of that when hothead is only his secondary pole', near(tg.bustupMore[0], 0.12, 0.035), tg.bustupMore);
check('...never a second one within a season of the first, and possible again once the season has passed', tg.bustupMore[1] === 0 && tg.bustupMore[2] > 0, tg.bustupMore);
check('...and the incident itself: club morale -8, playing-time morale -4, a mail, the talk proposed, the date kept', tg.bustup.slice(3).join() === '-8,-4,1,bustup,false,true', tg.bustup);

const mt = J(`var out = {}, T = Dialogue.TALKS; off();
    function rate(p, fire, n) { var got = {}; for (var i = 0; i < n; i++) { clean(3); p._lastTalkAbs = null; fire(p); (A().talkProposals || []).forEach(function (e) { got[e.type] = (got[e.type] || 0) + 1; }); } clean(3); return got; }
    var rival = Clubs.allClubs.find(function (c) { return c.division === HOME.division && Rivalries.between(HOME, c) === 'derby'; });
    var far = Clubs.allClubs.find(function (c) { return c.division === HOME.division && c.id !== HOME.id && !Rivalries.between(HOME, c) && Dialogue._divisionGiants(HOME.division).indexOf(c.id) < 0; });
    var giant = Clubs.getClubById(Dialogue._divisionGiants(HOME.division).find(function (id) { return id !== HOME.id && !Rivalries.between(HOME, Clubs.getClubById(id)); }));
    var cup = Object.keys(COMPETITIONS).find(function (k) { return COMPETITIONS[k].type === 'cup'; });
    out.have = [!!rival, !!far, !!giant, !!cup, Dialogue._divisionGiants(HOME.division).length];
    var show = mk('showman', 'loyal'), plain = mk('loyal', 'adventurer');
    var N = 1500, play = function (opp, comp, big, appear) { return function (p) { off(); p.agentId = 'me'; Dialogue.onMatchPlayed(comp, HOME.id, opp.id, appear ? appear(p) : [], [], big); }; };
    var r = function (p, opp, comp, big, appear) { return (rate(p, play(opp, comp, big, appear), N).benched || 0) / N; };
    out.derby = [r(show, rival || far, HOME.division, false), r(plain, rival || far, HOME.division, false)];
    out.ordinary = r(show, far, HOME.division, false);
    out.final = r(plain, far, cup, true);
    // a giant's visit is a big game for a home side in the top 4 itself (Dialogue._nearTop), not for one at the bottom
    var Lg = GameState.league, dv = HOME.division, keepMd = Lg.mdIndex[dv], keepPts = Lg.tables[dv].map(function (x) { return x.Pts; });
    Lg.mdIndex[dv] = 10; Lg.tables[dv].forEach(function (x) { x.Pts = x.clubId === HOME.id ? 99 : 10; });
    out.giant = r(plain, giant, dv, false);
    Lg.tables[dv].forEach(function (x) { x.Pts = x.clubId === HOME.id ? 0 : 10; });
    out.giantLow = r(plain, giant, dv, false);
    Lg.mdIndex[dv] = keepMd; Lg.tables[dv].forEach(function (x, i) { x.Pts = keepPts[i]; });
    out.played = r(show, rival || far, HOME.division, false, function (p) { return [{ p: p, g: 0, a: 0, rating: 6.8 }]; });
    show.injury = { weeksOut: 3 }; out.injured = r(show, rival || far, HOME.division, false); show.injury = null;
    show._banServedAbs = GameState.absWeek(); out.banned = r(show, rival || far, HOME.division, false); show._banServedAbs = null;
    show.squadRole = 'fringe'; out.fringe = r(show, rival || far, HOME.division, false); show.squadRole = 'key';
    // priority and the name of the opponent
    off(); plain.agentId = 'me'; clean(3); plain._lastTalkAbs = null; var guard = 0;
    while (!A().talkProposals.length && guard++ < 200) Dialogue.onMatchPlayed(cup, HOME.id, far.id, [], [], true);
    out.finalEntry = [A().talkProposals[0].pri, A().talkProposals[0].oppId === far.id];
    var scene = Dialogue.buildMomentScene(Object.assign({}, A().talkProposals[0])); out.opponent = scene.extra.opponent === far.name;
    // the spotlight: a hat-trick, a rating of 9.0, a goal in a final, a big sponsor approach
    var sp = function (x, comp, big) { return (rate(show, function (p) { off(); p.agentId = 'me'; Dialogue.onMatchPlayed(comp || HOME.division, HOME.id, far.id, [Object.assign({ p: p, g: 0, a: 0, rating: 7 }, x)], [], !!big); }, N).spotlight || 0) / N; };
    out.spot = [sp({ g: 3 }), sp({ rating: 9.0 }), sp({ g: 2 }), sp({ rating: 8.9 }), sp({ g: 1 }, cup, true)];
    out.spotPlain = (rate(plain, function (p) { off(); p.agentId = 'me'; Dialogue.onMatchPlayed(HOME.division, HOME.id, far.id, [{ p: p, g: 3, a: 0, rating: 7 }], [], false); }, N).spotlight || 0) / N;
    var sponsor = function (level, standout) { return (rate(show, function (p) { off(); p.agentId = 'me'; Dialogue.onSponsorApproach(p, { level: level, standout: standout }); }, 600).spotlight || 0) / 600; };
    out.sponsor = [sponsor('national'), sponsor('local'), sponsor('local', true)];
    // call-ups: a first call-up always (since December 2026 no longer every tournament squad); a regular who is left out half the time
    off(); var a = mk('loyal', 'adventurer'), b = mk('loyal', 'adventurer'), c = mk('loyal', 'adventurer');
    clean(3); Dialogue.onCallups({ squads: { NED: { list: [{ id: a.id }, { id: b.id }] } }, by: { NED: [a, b, c] }, wasCalled: (function () { var o = {}; o[b.id] = true; return o; })(), summer: false });
    out.first = A().talkProposals.map(function (e) { return [e.playerId === a.id ? 'a' : e.playerId === b.id ? 'b' : 'c', e.type, e.why].join(':'); });
    out.streaks = [a._cuStreak, b._cuStreak, c._cuStreak];
    clean(3); a._lastTalkAbs = null; Dialogue.onCallups({ squads: { NED: { list: [{ id: a.id }, { id: b.id }] } }, by: { NED: [a, b, c] }, wasCalled: (function () { var o = {}; o[a.id] = o[b.id] = true; return o; })(), summer: true });
    out.summer = A().talkProposals.map(function (e) { return e.type + ':' + e.why; });
    var snub = 0, n = 800; for (var i = 0; i < n; i++) { clean(3); a._lastTalkAbs = null; a._cuStreak = 3; Dialogue.onCallups({ squads: { NED: { list: [{ id: b.id }] } }, by: { NED: [a, b] }, wasCalled: {}, summer: false }); if (A().talkProposals.some(function (e) { return e.type === 'snub' && e.playerId === a.id; })) snub++; }
    clean(3); a._cuStreak = 2; Dialogue.onCallups({ squads: { NED: { list: [{ id: b.id }] } }, by: { NED: [a, b] }, wasCalled: {}, summer: false });
    out.snub = [snub / n, A().talkProposals.filter(function (e) { return e.type === 'snub'; }).length, a._cuStreak];
    // his first call-up: the new talk when the budget has room, the old call when it has not; never both, never neither
    function firstCall(tokens) { off(); var p = mk('loyal', 'adventurer'); p._imile = { called: false, a: 0, g: 0 }; clean(tokens);
        p.intlCalled = true; Dialogue.onCallups({ squads: { NED: { list: [{ id: p.id }] } }, by: { NED: [p] }, wasCalled: {}, summer: false });
        A().talkTokens = tokens - T.refill;   // (the week's refill is added back when the budget settles)
        Dialogue._intlMoments(p); Dialogue.settleTalks(); var w1 = A().pendingScenes.map(function (e) { return e.type; });
        GameState.week += 1; A().pendingScenes = A().pendingScenes.filter(function (e) { return !e.talk; }); Dialogue._intlMoments(p); var w2 = A().pendingScenes.map(function (e) { return e.type; });
        Dialogue._intlMoments(p); var w3 = A().pendingScenes.length; GameState.week -= 1; return [w1.join(), w2.join(), w3]; }
    out.firstRoom = firstCall(2); out.firstNoRoom = firstCall(0);
    return JSON.stringify(out);`);
check('the harness has a derby, an ordinary fixture, a giant of the division and a cup', mt.have.slice(0, 4).every(Boolean) && mt.have[4] === 2, mt.have);
check('left out of a derby: 40% for a showman (or a hothead), 15% for anyone else; an ordinary league game is not a big game',
    near(mt.derby[0], 0.40, 0.045) && near(mt.derby[1], 0.15, 0.035) && mt.ordinary === 0, [mt.derby, mt.ordinary]);
check('a final and the visit of one of the division\'s giants are big games too', near(mt.final, 0.15, 0.035) && near(mt.giant, 0.15, 0.035), [mt.final, mt.giant]);
check('...the giant\'s visit only for a home side in the top 4 (December 2026: not for one at the bottom)', mt.giantLow === 0, mt.giantLow);
check('not if he played, was hurt or suspended, or is a fringe player who never expected to', mt.played === 0 && mt.injured === 0 && mt.banned === 0 && mt.fringe === 0, mt);
check('a missed FINAL gets the top priority, and the talk names the opponent', mt.finalEntry.join() === '3,true' && mt.opponent === true, mt);
check('spotlight: a hat-trick or a rating of 9.0 (35% for a showman, 10% for others), a goal in a final; not two goals or an 8.9',
    near(mt.spot[0], 0.35, 0.045) && near(mt.spot[1], 0.35, 0.045) && mt.spot[2] === 0 && mt.spot[3] === 0 && near(mt.spot[4], 0.35, 0.045) && near(mt.spotPlain, 0.10, 0.03), [mt.spot, mt.spotPlain]);
check('spotlight: a sponsor approach at national level or a standout offer; not a small local one', near(mt.sponsor[0], 0.35, 0.07) && mt.sponsor[1] === 0 && near(mt.sponsor[2], 0.35, 0.07), mt.sponsor);
check('a first call-up always starts the call-up talk; an old hand in an ordinary window does not', mt.first.join() === 'a:callup:first' && mt.streaks.join() === '1,1,0', [mt.first, mt.streaks]);
check('a squad for a summer tournament no longer does: the chat is about a first call-up (December 2026)', mt.summer.length === 0, mt.summer);
check('a regular (three call-ups running) left out: a snub talk half the time; not after two', near(mt.snub[0], 0.5, 0.06) && mt.snub[1] === 0 && mt.snub[2] === 0, mt.snub);
check('his first call-up is the new talk when the budget has room (and the old call stays quiet)', mt.firstRoom.join() === 'callup,,0', mt.firstRoom);
check('...and the old call when it has not: a first call-up is never passed over in silence', mt.firstNoRoom.join() === ',intlcallup,1', mt.firstNoRoom);

// ---------------------------------------------------------------- 3. the talks themselves
console.log('-- 3. talks --');
const tk = J(`var out = {}; off(); clean(3);
    var kinds = DIALOGUE_DATA.talkKinds, all = {};
    kinds.forEach(function (k) {
        var p = mk(k === 'bustup' ? 'hothead' : k === 'rival' ? 'mercenary' : 'loyal', 'showman', k === 'homesick' ? ABROAD : null);
        p.settling = k === 'homesick' ? { weeksLeft: 12, morale: true, knowsLang: false, lang: 'de', services: {} } : undefined;
        var entry = { type: k, playerId: p.id, talk: true, oppId: ABROAD.id, nation: 'Netherlands', rival: 'Northgate Sports' };
        var sc = Dialogue.buildMomentScene(entry), res = [];
        sc.choices.forEach(function (c) {
            var q = mk(p.personality.primary, 'showman', k === 'homesick' ? ABROAD : null); q.settling = p.settling ? JSON.parse(JSON.stringify(p.settling)) : undefined;
            var s2 = Dialogue.buildMomentScene({ type: k, playerId: q.id, talk: true, oppId: ABROAD.id, nation: 'Netherlands', rival: 'Northgate Sports' });
            var r = Dialogue.resolveMoment(q, s2, c.key, 2);
            res.push([c.key, r.ok, !!(r.reply && r.reply.text), /\\{/.test((r.reply || {}).text || '') || /\\{/.test(c.label + c.hint + c.say), c.say.length > 5]);
            q.agentId = null;
        });
        all[k] = { keys: sc.choices.map(function (c) { return c.key; }), open: !!sc.open && !/\\{/.test(sc.open.text), res: res, scene: Dialogue.momentScene(k) };
        p.agentId = null;
    });
    out.all = all; out.want = DIALOGUE_DATA.talkChoices;
    // a few effects of their own
    function talk(kind, prim, sec, key, setup, club) { off(); clean(3); var p = mk(prim, sec, club); if (setup) setup(p);
        var bal = A().balance, m0 = JSON.parse(JSON.stringify(p.morale)), b0 = p.bond;
        var sc = Dialogue.buildMomentScene({ type: kind, playerId: p.id, talk: true, oppId: ABROAD.id, nation: 'X', rival: 'Y' }), r = Dialogue.resolveMoment(p, sc, key);
        return { r: r, p: p, paid: bal - A().balance, club: p.morale.club - m0.club, time: p.morale.time - m0.time, agent: p.morale.agent - m0.agent, bond: p.bond - b0 }; }
    var st = function (p) { p.settling = { weeksLeft: 12, morale: true, knowsLang: false, lang: 'de', services: {} }; };
    var a = talk('homesick', 'homebody', 'loyal', 'family', st, ABROAD); out.family = [a.r.reaction, a.p.settling.weeksLeft, a.paid === Dialogue.visitCost(a.p), a.club, a.bond];
    var b = talk('homesick', 'professional', 'loyal', 'language', st, ABROAD); out.language = [b.r.reaction, b.p.settling.weeksLeft, b.paid, b.p.settling.services.language];
    var c = talk('homesick', 'homebody', 'loyal', 'time', st, ABROAD); out.time = [c.r.reaction, c.paid, c.bond];
    var d = talk('homesick', 'homebody', 'showman', 'home', st, ABROAD); out.home = [d.r.reaction, d.p.pledge && d.p.pledge.type, d.p.pledge && d.p.pledge.dueAbs - GameState.absWeek(), /pledge/i.test(d.r.note || '')];
    var e = talk('itchy', 'adventurer', 'showman', 'move'); out.move = [e.r.reaction, e.p.pledge && e.p.pledge.type];
    var f = talk('itchy', 'loyal', 'showman', 'stay'); var f2 = talk('itchy', 'adventurer', 'showman', 'stay'); out.stay = [f.r.reaction, f.club, f2.r.reaction, f2.club];
    var asked = 0, rr = Agency.requestRenewalTalks; Agency.requestRenewalTalks = function (p) { asked++; return { ok: true, message: 'The club agrees to talk.' }; };
    var g = talk('contractyear', 'loyal', 'showman', 'renew'); Agency.requestRenewalTalks = rr; out.renew = [g.r.reaction, asked, g.r.note];
    var rel0 = Agency.relationship(HOME.id); var h = talk('bustup', 'hothead', 'showman', 'back'); out.back = [h.r.reaction, Agency.relationship(HOME.id) - rel0, h.agent];
    var i = talk('bustup', 'hothead', 'loyal', 'apologise'); out.apologise = [i.r.reaction, i.club];
    var j = talk('spotlight', 'showman', 'loyal', 'push'); var j2 = talk('spotlight', 'humble', 'loyal', 'push'); out.push = [j.r.reaction, j.p._sponsorLead === true && /next week/.test(j.r.note || ''), j2.r.reaction, j2.p._sponsorLead === undefined && j2.p._coverBoost === undefined];
    var k = talk('spotlight', 'showman', 'loyal', 'cover', function (p) { p.personality.revP = true; }); out.cover = [k.r.ok, k.r.reaction, k.paid > 0, k.p._coverBoost === true];
    var l = talk('callup', 'loyal', 'adventurer', 'honour'); var l2 = talk('callup', 'hothead', 'adventurer', 'honour'); out.callup = [l.r.reaction, l.bond, l2.r.reaction, l2.bond];
    var m = talk('benched', 'hothead', 'showman', 'earn'); out.earn = [m.r.reaction, m.bond, m.p.personality.revP];
    // pledges: a move, a move home
    function pledge(type, moveTo, weeks) { off(); var p = mk('loyal', 'adventurer', ABROAD); p.bond = 30; p.morale.agent = 50; Dialogue.makePledge(p, type); var w0 = GameState.week;
        if (moveTo) p.clubId = moveTo.id; GameState.week += weeks; Dialogue._pledgeTick(p); GameState.week = w0;
        return [!p.pledge, p.bond - 30, p.talkMem ? p.talkMem.promises.kept : 0, p.talkMem ? p.talkMem.promises.broken : 0]; }
    out.pledges = { moveKept: pledge('move', HOME, 10), moveOpen: pledge('move', null, 51), moveBroken: pledge('move', null, 52),
        homeKept: pledge('home', HOME, 10), homeWrong: pledge('home', Clubs.allClubs.find(function (x) { return x.country === 'Germany' && x.id !== ABROAD.id; }), 52) };
    return JSON.stringify(out);`);
const kinds = Object.keys(tk.all);
check('nine talk kinds, each with its own choices from the workbook', kinds.length === 9 && kinds.every(k => tk.all[k].keys.join() === tk.want[k].join() && tk.all[k].scene === k), kinds.map(k => [k, tk.all[k].keys]));
check('every talk opens with a filled line and every choice gets an answer, with no slot left open',
    kinds.every(k => tk.all[k].open && tk.all[k].res.every(r => r[1] === true && r[2] === true && r[3] === false && r[4] === true)),
    kinds.filter(k => !(tk.all[k].open && tk.all[k].res.every(r => r[1] && r[2] && !r[3] && r[4]))).map(k => [k, tk.all[k]]));
check('homesick, family: great for a homebody, halves what is left of settling in, costs the trip', tk.family.join() === 'great,6,true,4,4', tk.family);
check('homesick, language course: great for a professional, halves it too, costs the course', tk.language[0] === 'great' && tk.language[1] === 6 && tk.language[2] === 5000 && tk.language[3] === true, tk.language);
check('homesick, "give it time": awful for a homebody, and free', tk.time.join() === 'awful,0,-2', tk.time);
check('homesick, a move home: a one-year pledge', tk.home.join() === 'great,home,52,true', tk.home);
check('itchy feet: a move next summer is a pledge; selling him on staying works on the loyal and backfires on the adventurer',
    tk.move.join() === 'great,move' && tk.stay[0] === 'great' && tk.stay[1] === 6 && tk.stay[2] === 'awful' && tk.stay[3] === -4, [tk.move, tk.stay]);
check('contract-year, "push the club": the club is really asked for talks', tk.renew[0] === 'great' && tk.renew[1] === 1 && tk.renew[2] === 'The club agrees to talk.', tk.renew);
check('bust-up: backing him publicly costs you with the club; an apology (if he takes it) mends his mood about it',
    tk.back[1] === -3 && tk.back[2] > 0 && tk.apologise[0] === 'great' && tk.apologise[1] === 8, [tk.back, tk.apologise]);
check('spotlight: pushing the deal brings a showman a sponsor next week and is awful for a humble man; the cover proposal works here too',
    tk.push.join() === 'great,true,awful,true' && tk.cover.join() === 'true,great,true,true', [tk.push, tk.cover]);
check('call-up: "a true honour" is great for the loyal (+4 bond) and leaves a hothead cold (+1)', tk.callup.join() === 'great,4,neutral,1', tk.callup);
check('an awful reaction in a talk reveals the pole behind it, as everywhere', tk.earn[0] === 'awful' && tk.earn[2] === true, tk.earn);
check('a move pledge is kept by a new club within a year, broken after 52 weeks without one',
    tk.pledges.moveKept.join() === 'true,4,1,0' && tk.pledges.moveOpen[0] === false && tk.pledges.moveBroken.join() === 'true,-4,0,1', tk.pledges);
check('a move home is only kept by a club in his own country', tk.pledges.homeKept.join() === 'true,5,1,0' && tk.pledges.homeWrong.join() === 'true,-4,0,1', tk.pledges);

// ---------------------------------------------------------------- 4. the rival agent
console.log('-- 4. rival agent --');
const rv = J(`var out = {}, R = Dialogue.TALKS.rival; off(); clean(3); delete A()._rivalSeason;
    var y = GameState.seasonStartYear;
    function el(prim, sec, setup) { var p = mk(prim, sec); p.repExpired = true; if (setup) setup(p); var r = Dialogue._rivalEligible(p); p.agentId = null; return r; }
    out.eligible = [el('mercenary', 'showman'), el('showman', 'mercenary'), el('loyal', 'showman'), el('mercenary', 'showman', function (p) { p.repExpired = false; }),
        el('mercenary', 'showman', function (p) { p.bond = 50; }), el('mercenary', 'showman', function (p) { p.bond = 49; }),
        el('mercenary', 'showman', function (p) { p._rivalSeason = y - 2; }), el('mercenary', 'showman', function (p) { p._rivalSeason = y - 3; })];
    A()._rivalSeason = y; out.oncePerSeason = el('mercenary', 'showman'); delete A()._rivalSeason;
    // about 5% a season, only ever for the eligible
    off(); var m = mk('mercenary', 'loyal'); m.repExpired = true; var no = mk('mercenary', 'loyal'); no.repExpired = false; var hits = 0, wrong = 0, n = 46 * 2500;
    for (var i = 0; i < n; i++) { clean(3); m._lastTalkAbs = null; Dialogue._talkTick(m); Dialogue._talkTick(no);
        (A().talkProposals || []).forEach(function (e) { if (e.type === 'rival') { if (e.playerId === m.id) hits++; else wrong++; } }); }
    out.rate = [hits / 2500, wrong];
    clean(3); m._lastTalkAbs = null; var g = 0; while (!A().talkProposals.some(function (e) { return e.type === 'rival'; }) && g++ < 60000) { A().talkProposals = []; Dialogue._talkTick(m); }   // about 0.1% a tick: 5000 tries came up empty once in 200 runs
    var pr = A().talkProposals.find(function (e) { return e.type === 'rival'; }); out.entry = [pr.pri, Dialogue.RIVAL_AGENCIES.indexOf(pr.rival) >= 0];
    // at most one a season across the agency, and he is not asked again for three seasons
    off(); var a = mk('mercenary', 'loyal'), b = mk('mercenary', 'loyal'); a.repExpired = b.repExpired = true; clean(3);
    Dialogue.proposeTalk(a, 'rival', { rival: 'X' }, { rolled: true }); Dialogue.proposeTalk(b, 'rival', { rival: 'X' }, { rolled: true }); Dialogue.settleTalks();
    out.oneAgency = [talksOf().filter(function (e) { return e.type === 'rival'; }).length, A()._rivalSeason === y, a._rivalSeason === y, Dialogue._rivalEligible(b)];
    delete A()._rivalSeason;
    // his chance to stay
    function rec(ratio, deals, sponsors) { var p = mk('mercenary', 'loyal'); p._fairPay = { sum: ratio * 40, n: 40 }; p._signedAbs = 10;
        p.history = { ability: [], wage: [], fees: [] }; for (var i = 0; i < (deals || 0); i++) p.history.fees.push({ t: 20, value: 1 }); p.sponsorDeals = []; for (i = 0; i < (sponsors || 0); i++) p.sponsorDeals.push({});
        p.agentId = null; return p; }
    var fair = rec(1.0), rich = rec(1.2), poor = rec(0.8), mid = rec(1.1), top = rec(1.5, 3, 3), busy = rec(1.0, 1, 1), worst = rec(0.3);
    out.record = [Dialogue.trackRecord(fair), Dialogue.trackRecord(rich), Dialogue.trackRecord(poor), Dialogue.trackRecord(mid), Dialogue.trackRecord(top), Dialogue.trackRecord(busy), Dialogue.trackRecord(worst)];
    var old = rec(1.0); delete old._fairPay; old.clubId = HOME.id; old.wage = Math.round(Agency.marketWage(old, HOME) * 1.2); out.oldSave = Dialogue.trackRecord(old);
    var ch = function (p, k, c) { return +Dialogue.rivalStayChance(p, k, c).toFixed(3); };
    out.chance = { bluff: [ch(fair, 'bluff'), ch(rich, 'bluff'), ch(poor, 'bluff')], remind: [ch(fair, 'remind'), ch(rich, 'remind'), ch(poor, 'remind')],
        cut: [ch(fair, 'cut', 1), ch(fair, 'cut', 3), ch(fair, 'cut', 5), ch(rich, 'cut', 5), ch(top, 'cut', 5)], floor: ch(worst, 'remind') };
    var lo = rec(1.0); lo.wageCommission = 3; var one = rec(1.0); one.wageCommission = 1; out.maxCut = [Dialogue.rivalMaxCut(fair), Dialogue.rivalMaxCut(lo), Dialogue.rivalMaxCut(one)];
    // the weekly fair-pay record
    off(); var fp = mk('mercenary', 'loyal'); fp.wage = Math.round(Agency.marketWage(fp, HOME) * 1.1); delete fp._fairPay; fp.repExpired = false;
    for (i = 0; i < 10; i++) Dialogue._talkTick(fp); out.fairPay = [fp._fairPay.n, +(fp._fairPay.sum / fp._fairPay.n).toFixed(2)];
    fp.wage = Agency.marketWage(fp, HOME) * 9; fp._fairPay = { sum: 0, n: 0 }; Dialogue._talkTick(fp); out.fairCap = fp._fairPay.sum;
    // the outcome: he stays or he leaves, nothing else
    function decide(key, cut, n, setup) { var stay = 0, leave = 0, last = null;
        for (var i = 0; i < n; i++) { off(); var p = mk('mercenary', 'loyal'); p.repExpired = true; p._fairPay = { sum: 40, n: 40 }; p.history = { ability: [], wage: [], fees: [] }; p.sponsorDeals = []; if (setup) setup(p);
            var s = Dialogue._rivalDecide(p, key, cut, true); if (s) stay++; else leave++; last = p; }
        return [stay / n, leave / n, last]; }
    var d1 = decide('bluff', 0, 1500), d2 = decide('cut', 5, 1500), d3 = decide('cut', 2, 1500);
    out.decide = [d1[0], d2[0], d3[0], d1[0] + d1[1]];
    // stays on a lower commission: it holds, +3 bond, a note in the diary
    off(); var s = mk('mercenary', 'loyal'); s.repExpired = true; s._fairPay = { sum: 60, n: 40 }; var r0 = Rng.next; Rng.next = function () { return 0.01; };
    var rep0 = A().reputation; Dialogue._rivalDecide(s, 'cut', 3, false); Rng.next = r0;
    out.stays = [s.agentId, s.wageCommission, s.sponsorCommission, s.bond - 30, s.diary.some(function (e) { return e.key === 'dlg2.diary.rivalStayed'; }), A().reputation === rep0];
    var low = mk('mercenary', 'loyal'); low.wageCommission = 2; low.sponsorCommission = 3; Rng.next = function () { return 0.01; }; Dialogue._rivalDecide(low, 'cut', 5, false); Rng.next = r0;
    out.floorCommission = [low.wageCommission, low.sponsorCommission];
    // leaves: the same way out as a client who walks at breaking point, without the second call
    off(); var l = mk('mercenary', 'loyal'); l.pledge = { type: 'raise', wage: 1, dueAbs: 1e9 }; clean(3); A().pendingScenes.push({ type: 'rival', playerId: l.id, talk: true, shown: true, expiresAbs: 1e9 });
    GameState.inbox = []; A().reputation = 50; var mails = GameState.inbox.length; rep0 = A().reputation; Rng.next = function () { return 0.999; }; var stayed = Dialogue._rivalDecide(l, 'bluff', 0, false); Rng.next = r0;
    out.leaves = [stayed, l.agentId, GameState.inbox.length - mails, GameState.inbox[0].subject === I18n.t('sim.leftSubj', { name: l.name }), +(A().reputation - rep0).toFixed(2) < 0, A().pendingScenes.length, l.pledge === undefined, /dlg2\\./.test(GameState.inbox[0].body)];
    return JSON.stringify(out);`);
check('only a mercenary (primary or secondary) whose term with you has run out, below bond 50, not asked in the last three seasons',
    rv.eligible.join() === 'true,true,false,false,false,true,false,true', rv.eligible);
check('at most one rival approach a season across the agency', rv.oncePerSeason === false && rv.oneAgency.join() === '1,true,true,false', [rv.oncePerSeason, rv.oneAgency]);
check('about 5% a season for an eligible client, never before his term has run out', near(rv.rate[0], 0.05, 0.02) && rv.rate[1] === 0, rv.rate);
check('it goes before everything else that week, and the rival is a name from the list', rv.entry.join() === '4,true', rv.entry);
check('track record: fair pay 0, 20% over +10, 20% under -10, linear between; up to +5 for transfers and sponsors; never beyond 15 either way',
    rv.record[0] === 0 && near(rv.record[1], 10, 1e-6) && near(rv.record[2], -10, 1e-6) && near(rv.record[3], 5, 1e-6) && rv.record[4] === 15 && rv.record[5] === 3 && rv.record[6] === -10, rv.record);
check('an old save without the weekly record starts from his pay today', near(rv.oldSave, 10, 0.6), rv.oldSave);
check('calling his bluff: 25%, moved by the record (35% when well paid, 15% when badly)', rv.chance.bluff.join() === '0.25,0.35,0.15', rv.chance.bluff);
check('reminding him counts the record twice: 45% with a strong one, 5% with a weak one', rv.chance.remind.join() === '0.25,0.45,0.05', rv.chance.remind);
check('each point of commission adds 10 points, capped at 90%', rv.chance.cut.join() === '0.35,0.55,0.75,0.85,0.9' && rv.chance.floor >= 0.02, rv.chance);
check('you can give up 1 to 5 points, never past 1% commission', rv.maxCut.join() === '5,2,0', rv.maxCut);
check('his pay against the market is recorded week by week, capped at 1.5', rv.fairPay[0] === 10 && near(rv.fairPay[1], 1.1, 0.02) && rv.fairCap === 1.5, [rv.fairPay, rv.fairCap]);
check('he stays or he leaves, nothing else, at the rate the chance says (25% / 75% / 45%)',
    near(rv.decide[0], 0.25, 0.04) && near(rv.decide[1], 0.75, 0.04) && near(rv.decide[2], 0.45, 0.045) && rv.decide[3] === 1, rv.decide);
check('if he stays for a cut, the new commission holds on wages and sponsors, +3 bond, a diary note, no reputation change',
    rv.stays.join() === 'me,7,7,3,true,true' && rv.floorCommission.join() === '1,2', [rv.stays, rv.floorCommission]);   // (2% can only give up one point)
check('if he leaves: no longer yours, the departure mail, the reputation hit, his waiting talk and pledge gone',
    rv.leaves.join() === 'false,,1,true,true,0,true,false', rv.leaves);

const rc = J(`var out = {}; off(); clean(3); delete A()._rivalSeason;
    // the chat: the cut opens a menu of points; the outcome is shown, the odds never are
    var p = mk('mercenary', 'loyal'); p.repExpired = true; p._fairPay = { sum: 40, n: 40 };
    var entry = { type: 'rival', playerId: p.id, talk: true, rival: 'Halden & Co', shown: true, expiresAbs: GameState.absWeek() + 3 }; A().pendingScenes.push(entry);
    var r0 = Rng.next; ClientDetail.openTalk(p.id);
    out.open = [DialogueView.pendingChoices.map(function (c) { return c.key; }), /Halden & Co/.test(DialogueView.bubbles[0].text)];
    DialogueView.pick('cut'); out.menu = DialogueView.pendingChoices.map(function (c) { return c.key; }); out.label = DialogueView.pendingChoices[2].label;
    DialogueView.pick('back'); out.back = DialogueView.pendingChoices.map(function (c) { return c.key; });
    DialogueView.pick('cut'); Rng.next = function () { return 0.01; }; DialogueView.pick('cut:3'); Rng.next = r0;
    var notes = DialogueView.bubbles.filter(function (b) { return b.side === 'sys'; }).map(function (b) { return b.text; });
    out.after = [p.wageCommission, notes.some(function (t) { return /7%/.test(t) && /10%/.test(t); }), DialogueView.bubbles.some(function (b) { return /\\d+\\s?%.*chance|chance.*\\d+\\s?%|probab/i.test(b.text); })];
    DialogueView.leave(); out.done = A().pendingScenes.length;
    // a man with 1% commission is not offered the cut
    var q = mk('mercenary', 'loyal'); q.wageCommission = 1; out.noCut = Dialogue.buildMomentScene({ type: 'rival', playerId: q.id, rival: 'X' }).choices.map(function (c) { return c.key; });
    // never answered: he decides without you
    off(); clean(3); var z = mk('mercenary', 'loyal'); z.repExpired = true; Dialogue.proposeTalk(z, 'rival', { rival: 'X' }, { rolled: true }); Dialogue.settleTalks();
    var w0 = GameState.week; GameState.week += 3; Rng.next = function () { return 0.999; }; Dialogue.settleTalks(); Rng.next = r0; GameState.week = w0;
    out.lapsed = [z.agentId, talksOf().length];
    // the shared way out is the old breaking-point walkout, to the letter
    off(); var a = mk('loyal', 'adventurer'); a.repExpired = true; a.morale.agent = 5;
    var aw = GameState.absWeek(); a.moraleCase = { dim: 'agent', stage: 3, sinceAbsWeek: aw - 60, stage3Abs: aw - 60, leaveAtAbsWeek: aw - 1, promise: null };
    A().pendingScenes = []; GameState.inbox = []; A().reputation = 50; var mails = GameState.inbox.length, rep = A().reputation, ev = [];
    Sim._moraleCases(ev);
    var viaSim = { agent: a.agentId, mcase: a.moraleCase, mail: GameState.inbox.length - mails, subj: GameState.inbox[0].subject === I18n.t('sim.leftSubj', { name: a.name }), body: GameState.inbox[0].body === I18n.t('sim.partingAgent', { name: a.name }),
        ttl: GameState.inbox[0].ttl, cat: GameState.inbox[0].cat, moment: A().pendingScenes.map(function (e) { return e.type; }).join(), rep: +(A().reputation - rep).toFixed(3), ev: ev.length === 1 && ev[0].text === I18n.t('sim.leftEvent', { name: a.name }) };
    var b = mk('loyal', 'adventurer'); A().pendingScenes = []; GameState.inbox = []; A().reputation = 50; mails = GameState.inbox.length; rep = A().reputation; ev = [];
    Sim.clientWalksOut(b, { body: I18n.t('sim.partingAgent', { name: b.name }), moment: 'parting', events: ev });
    var viaHelper = { agent: b.agentId, mcase: b.moraleCase, mail: GameState.inbox.length - mails, subj: GameState.inbox[0].subject === I18n.t('sim.leftSubj', { name: b.name }), body: GameState.inbox[0].body === I18n.t('sim.partingAgent', { name: b.name }),
        ttl: GameState.inbox[0].ttl, cat: GameState.inbox[0].cat, moment: A().pendingScenes.map(function (e) { return e.type; }).join(), rep: +(A().reputation - rep).toFixed(3), ev: ev.length === 1 && ev[0].text === I18n.t('sim.leftEvent', { name: b.name }) };
    out.same = JSON.stringify(viaSim) === JSON.stringify(viaHelper); out.viaSim = viaSim;
    out.source = /this\\.clientWalksOut\\(p, \\{ body: parting/.test(${JSON.stringify(fs.readFileSync(root + 'js/simulation.js', 'utf8'))});
    return JSON.stringify(out);`);
check('the rival chat names the agency and offers three choices', rc.open[0].join() === 'cut,remind,bluff' && rc.open[1] === true, rc.open);
check('"offer a lower commission" opens a menu of 1 to 5 points, and "on second thought" goes back', rc.menu.join() === 'cut:1,cut:2,cut:3,cut:4,cut:5,back' && /3 points/.test(rc.label) && /10% to 7%/.test(rc.label) && rc.back.join() === 'cut,remind,bluff', rc);
check('the outcome is shown honestly (the new rate), the percentage behind it never', rc.after[0] === 7 && rc.after[1] === true && rc.after[2] === false && rc.done === 0, rc.after);
check('a client already at 1% is not offered the cut', rc.noCut.join() === 'remind,bluff', rc.noCut);
check('a rival talk you never answer is decided without you', rc.lapsed.join() === ',0', rc.lapsed);
check('the departure helper behaves exactly like the old breaking-point walkout (mail, the parting call, reputation, event)',
    rc.same === true && rc.source === true && rc.viaSim.agent === null && rc.viaSim.mcase === null && rc.viaSim.mail === 1 && rc.viaSim.subj && rc.viaSim.body && rc.viaSim.moment === 'parting' && rc.viaSim.rep < 0 && rc.viaSim.ev, rc.viaSim);

// ---------------------------------------------------------------- 5. the pace over three seasons
console.log('-- 5. pace --');
function pace(n, seed) {
    const g = boot();
    const out = g.J(`Rng.seed(${seed}); Clubs.init(); GameState.startNewGame('England', 'Pace', 'Alex Mercer'); GameState.save = function () {};
      var pool = GameState.players.filter(function (p) { return !p.agentId && p.clubId && !p.onLoanAt && !p.retired && p.age >= 18 && p.age <= 31 && Clubs.getClubById(p.clubId) && Clubs.getClubById(p.clubId).tier <= 3; });
      var step = Math.max(1, Math.floor(pool.length / ${n}));
      for (var i = 0; i < ${n}; i++) { var p = pool[i * step]; p.agentId = 'me'; p.everClient = true; p.wageCommission = 10; p.sponsorCommission = 10; p.repUntilSeason = GameState.seasonStartYear + (i % 3); p.morale = PlayerGen.freshMorale(); p._signedAbs = GameState.absWeek(); }
      var weeks = 0, grants = [], kinds = {}, last = {}, viol = 0, tokMax = 0, clients = 0, y0 = GameState.seasonStartYear;
      while (GameState.seasonStartYear < y0 + 3 && weeks < 170) {
        Sim.advanceWeek(); weeks++;
        var aw = GameState.absWeek(), nw = 0;
        (GameState.agency.pendingScenes || []).filter(function (e) { return e.talk; }).forEach(function (e) { nw++; kinds[e.type] = (kinds[e.type] || 0) + 1;
          if (last[e.playerId] != null && aw - last[e.playerId] < 16) viol++; last[e.playerId] = aw; });
        GameState.agency.pendingScenes = [];   // every scene is played and answered straight away
        GameState.agency.balance = Math.max(GameState.agency.balance, 5000000);
        // an attentive agent settles complaints as they come (an open complaint silences the talks)
        Agency.clients().forEach(function (c) { if (c.moraleCase) { c.moraleCase = null; ['club', 'time', 'wage', 'agent'].forEach(function (d) { c.morale[d] = Math.max(c.morale[d], 62); }); } });
        grants.push(nw); tokMax = Math.max(tokMax, GameState.agency.talkTokens || 0); clients += Agency.clients().length;
      }
      var total = grants.reduce(function (a, b) { return a + b; }, 0);
      return JSON.stringify({ weeks: weeks, talks: total, perWeek: total / weeks, cap: 0.15 * Math.sqrt(clients / weeks), zero: grants.filter(function (x) { return !x; }).length,
        max: Math.max.apply(null, grants), viol: viol, tokMax: tokMax, kinds: kinds });`);
    out.errors = g.errors.slice(0, 2);
    return out;
}
const p5 = pace(5, 5), p20 = pace(20, 5), p65 = pace(65, 5);
console.log(`   measured talks per week: 5 clients ${p5.perWeek.toFixed(2)} (token rate ${p5.cap.toFixed(2)}), 20 clients ${p20.perWeek.toFixed(2)} (${p20.cap.toFixed(2)}), 65 clients ${p65.perWeek.toFixed(2)} (${p65.cap.toFixed(2)})`);
console.log('   65 clients, by talk: ' + JSON.stringify(p65.kinds));
for (const [n, p] of [[5, p5], [20, p20], [65, p65]]) {
    check(`${n} clients, three seasons: never faster than the tokens refill (${p.perWeek.toFixed(2)} a week, the tokens allow ${p.cap.toFixed(2)})`, p.weeks >= 150 && p.perWeek <= p.cap + 0.02, p);
    check(`${n} clients: no client has two talks within 16 weeks`, p.viol === 0, p.viol);
    check(`${n} clients: there are weeks with no talk at all, never more than 3 in one, never more than 3 tokens stored`, p.zero > 0 && p.max <= 3 && p.tokMax <= 3.0001, p);
    check(`${n} clients: the run logged no errors`, p.errors.length === 0, p.errors);
}
// (about 0.3-0.5 a week since December 2026: real derbies only, a 9.0 or a hat-trick for the spotlight, rotation
// players complaining less about big games. Ten runs on 20 December measured 0.29-0.47, hence the floor.)
check('a big agency (65 clients) has a new talk about every other to every third week, never more than the token rate', p65.perWeek >= 0.25 && p65.perWeek <= p65.cap + 0.02, p65.perWeek);
// Since 19 December 2026 there are fewer talks (no call-up talk for every summer tournament, and a giant's visit
// only counts for a home side in the top 4). Measured over 6-14 runs: a mid-sized agency 0.14-0.23 a week before,
// 0.07-0.20 since; a small one 4-9 talks in three seasons before, 1-10 since. On 21 December 2026, 8 runs with the
// money request only below 60 wage morale and 8 with the old rule both measured 0.04-0.15 for a mid-sized one and
// failed the old floor (0.05, small strictly below mid) once each: the floor was noise, so it is 0.03 now and a
// small agency may tie a mid-sized one.
check('a mid-sized one (20) has fewer, a small one (5) only now and then, and never none at all in three seasons',
    p20.perWeek < p65.perWeek && p20.perWeek >= 0.03 && p5.perWeek <= p20.perWeek && p5.talks >= 1, [p5.perWeek, p20.perWeek, p65.perWeek]);
check('a big agency sees several kinds of talk, not one', Object.keys(p65.kinds).length >= 5, p65.kinds);

check('no errors logged', errors.length === 0, errors.slice(0, 3));
console.log(failed ? '\n*** SOME CHECKS FAILED ***' : '\nAll personality phase 4 checks passed.');
process.exitCode = failed ? 1 : 0;
