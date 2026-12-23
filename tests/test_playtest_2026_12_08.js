// Playtest fixes 2026-12-08:
//   1. a substituted client never features after he has gone off (extra time included), nor before he comes on
//   2. spot kicks drawn as the woodwork with what happened inside it, coloured by whether it went your way
//   3. a talk opens with a grey line that says what it is about
//   4. (the bust-up rate: tests/test_personality_4.js)
//   5. an assist no chain could carry rides on its goal instead of standing alone half an hour later
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const LOCS = ['en', 'de', 'es', 'fr', 'it', 'nl', 'pt'];
const errors = [];
const mkEl = () => ({ innerHTML: '', style: {}, classList: { add() {}, remove() {}, toggle() {} }, querySelectorAll: () => [], addEventListener() {}, appendChild() {} });
const appEl = mkEl();
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Math, Date, JSON,
    indexedDB: undefined, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { addEventListener() {}, getElementById: id => id === 'app' ? appEl : null, createElement: mkEl, querySelector: () => null, querySelectorAll: () => [], head: { appendChild() {} }, documentElement: { style: {}, setAttribute() {} } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
sb.Router = { register() {}, link: (a, b) => `#${a}/${encodeURIComponent(b)}`, refresh() {}, go() {}, sheet() {}, result() {}, closeSheet() {}, isFreshNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of LOCS.map(l => 'i18n-' + l + '.js').concat(['shim.js', 'screen-livesim.js', 'screen-dialogue.js']))
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
const J = c => JSON.parse(run(c));
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 600) : '')); if (!c) failed = true; };

run(`Clubs.init(); GameState.startNewGame('Switzerland', 'T', 'Alex Mercer'); GameState.save = function () {}; I18n.locale = 'en';
    __pool = GameState.players.filter(function (x) { return !x.agentId && x.clubId && !x.retired && !x.onLoanAt; }); __k = 0;
    __client = function (pos) { var p = __pool.find(function (q, i) { return i >= __k && (!pos || q.position === pos) && !q.agentId; }); p.agentId = 'me'; p.everClient = true; __k = __pool.indexOf(p) + 1; return p; };
    __spec = function (o) {
        var cl = (o.clients || []).map(function (c) { return { player: { id: c.p.id, name: c.p.name, position: c.p.position, styleRole: c.p.styleRole, age: c.age || 27 },
            side: c.side, goals: c.goals || 0, assists: c.assists || 0, yellow: c.yellow || 0, red: c.red || 0, started: c.started !== false, squadRole: c.role || 'starter' }; });
        return { homeName: 'Home FC', awayName: 'Away FC', hg: o.hg, ag: o.ag, minutes: o.minutes || 90, regulation: Math.min(o.minutes || 90, 90),
            etGoals: o.et || { home: 0, away: 0 }, clients: cl };
    };
    return 1;`);

// ---------------- 1. substitutions ----------------
console.log('-- 1. substitutions --');
const subs = J(`
    var cm = __client('CM'), cam = __client('CAM'), st = __client('ST'), lw = __client('LW'), gk = __client('GK'), cb = __client('CB');
    var bad = [], offs = 0, ons = 0, etOff = 0, runs = 0, etRuns = 0, reds = 0;
    function look(tl, spec) {
        var w = tl.subs || {};
        spec.clients.forEach(function (c) {
            var win = w[c.player.id]; if (!win) return;
            tl.events.forEach(function (e) {
                if (e.kind === 'sub') return;
                if (!LiveSim._features(e, c.player)) return;
                if (win.off != null && e.minute >= win.off) bad.push(c.player.position + ' off ' + win.off + ' but in ' + e.minute + "'");
                if (win.on != null && e.minute <= win.on) bad.push(c.player.position + ' on ' + win.on + ' but in ' + e.minute + "'");
            });
            if (win.off != null) { offs++; if (tl.events.some(function (e) { return e.minute > 90 && LiveSim._features(e, c.player); })) etOff++; }
            if (win.on != null) ons++;
        });
        // and a man sent off is in nothing after his red
        tl.events.forEach(function (r) {
            (r.events || []).forEach(function (ev) {
                if ((ev.tag === 'RC' || ev.tag === 'Y2C') && ev.player) { reds++;
                    if (tl.events.some(function (e) { return e !== r && e.minute > r.minute && e.kind !== 'sub' && LiveSim._features(e, ev.player); })) bad.push('red ' + r.minute + ' then more'); }
            });
        });
    }
    for (var s = 1; s <= 260; s++) {
        var et = s % 2 === 0;
        var spec = __spec({ hg: et ? 2 : 2, ag: et ? 1 : 1, minutes: et ? 120 : 90, et: et ? { home: 1, away: 0 } : null, clients: [
            { p: cm, side: 'home', assists: 1 }, { p: cam, side: 'home', goals: 1, age: 33 }, { p: st, side: 'home', goals: s % 3 === 0 ? 1 : 0, started: s % 4 !== 0 },
            { p: lw, side: 'home', yellow: s % 5 === 0 ? 1 : 0, red: s % 11 === 0 ? 1 : 0 }, { p: gk, side: 'away' }, { p: cb, side: 'away', assists: 1 } ] });
        var tl = Rng.withSeed(9000 + s, function () { return LiveSim.buildTimeline(spec); });
        runs++; if (et) etRuns++;
        look(tl, spec);
    }
    return JSON.stringify({ bad: bad.slice(0, 8), nBad: bad.length, offs: offs, ons: ons, etOff: etOff, runs: runs, etRuns: etRuns, reds: reds });`);
check('across 260 matches (half of them won in extra time), no client features after he goes off or before he comes on', subs.nBad === 0, subs);
check('the test really saw substitutions both ways, and red cards', subs.offs > 100 && subs.ons > 30 && subs.reds > 10, subs);
check('a client taken off never appears in extra time', subs.etOff === 0, subs);
check('a move that names him in passing counts as featuring him', run(`
    var a = { id: 'x1', name: 'A' }, b = { id: 'x2', name: 'B' };
    var e = { kind: 'chain', client: a, events: [], chain: { pieces: [{ player: a }, { player: b }, { player: a }] } };
    return LiveSim._features(e, b) && LiveSim._features(e, a) && !LiveSim._features(e, { id: 'x3' }) && !LiveSim._features({ kind: 'corner', events: [] }, a);`) === true);
check('planning the subs leaves an extra-time unit where it is and keeps its man on', run(`
    var p = { id: 'q1', name: 'Q', position: 'CM' }, q = { id: 'q2', name: 'R', position: 'CM' };
    var reg = [[{ kind: 'chain', side: 'home', client: q, minute: 30, events: [] }]], et = [[{ kind: 'chain', side: 'home', client: p, minute: 110, events: [{ tag: 'ASSIST', player: p, side: 'own' }] }]];
    var saved = LIVE_SIM.SUB_OFF.CM; LIVE_SIM.SUB_OFF.CM = 1;   // every eligible starter would come off
    try {
        var r = LiveSim._planSubs(reg, [{ player: p, side: 'home', started: true, squadRole: 'starter' }, { player: q, side: 'home', started: true, squadRole: 'starter' }],
            new Set(), { hg: 1, ag: 0, regulation: 90, minutes: 120 }, function () { return 0.5; }, function () { return 'Home'; }, et);
    } finally { LIVE_SIM.SUB_OFF.CM = saved; }
    return !r.windows.q1 && !!r.windows.q2 && et[0][0].minute === 110;`) === true);

// ---------------- 5. a lone assist rides on its goal ----------------
console.log('\n-- 5. assists --');
const ast = J(`
    var scorer = __client('ST'), maker = __client('CB'), keeper = __client('GK');
    var lone = 0, plain = 0, apart = 0, total = 0, missing = 0, runs = 0, merged = 0, scoreOff = 0, pens = 0;
    for (var s = 1; s <= 300; s++) {
        // the reported match: one goal, scored by one client and set up by another, nothing anonymous left to carry it
        var spec = __spec({ hg: 1, ag: s % 3, clients: [{ p: scorer, side: 'home', goals: 1 }, { p: maker, side: 'home', assists: 1 }, { p: keeper, side: 'away' }] });
        var tl = Rng.withSeed(4400 + s, function () { return LiveSim.buildTimeline(spec); });
        runs++;
        var n = 0;
        tl.events.forEach(function (e) {
            var evs = e.events || [];
            var a = evs.filter(function (x) { return x.tag === 'ASSIST' && x.player && x.player.id === maker.id; });
            if (!a.length) return;
            n += a.length; total += a.length;
            if (!evs.some(function (x) { return x.tag === 'GOAL'; })) apart++;
            if ((e.lines || []).some(function (l) { return /^Assist —/.test(l); })) plain++;
            if ((e.lines || []).some(function (l) { return /^Laid on by /.test(l); })) merged++;
        });
        if (n !== 1) missing++;
        var sc = { home: 0, away: 0 };
        tl.events.forEach(function (e) { var d = LiveView.scoreDelta(e); sc.home += d.home; sc.away += d.away; if (e.kind === 'penalty') pens++; });
        if (sc.home !== spec.hg || sc.away !== spec.ag) scoreOff++;
        var keys = LiveSim.keyEvents(tl.events), g = keys.filter(function (k) { return k.type === 'goal' && k.side === 'home'; });
        var ev = tl.events.find(function (e) { return (e.events || []).some(function (x) { return x.tag === 'ASSIST' && x.player && x.player.id === maker.id; }); });
        if (g.length !== 1 || g[0].assist !== maker.name || !ev || ev.minute !== g[0].minute) lone++;
    }
    // a spot kick may not take the goal an assist is waiting for: with one goal and one assist owed it is never scored
    var ledger = { byClient: new Map(), anon: { home: 0, away: 0 } }, cl = [{ player: scorer, side: 'home' }, { player: maker, side: 'home' }];
    ledger.byClient.set(scorer, { GOAL: 1, ASSIST: 0 }); ledger.byClient.set(maker, { GOAL: 0, ASSIST: 1 });
    var noSpare = LiveSim._penSpare('home', ledger, cl);
    ledger.byClient.get(scorer).GOAL = 2; var spare = LiveSim._penSpare('home', ledger, cl);
    ledger.byClient.get(scorer).GOAL = 1; ledger.anon.home = 1; var anonSpare = LiveSim._penSpare('home', ledger, cl);
    return JSON.stringify({ runs: runs, total: total, missing: missing, apart: apart, plain: plain, lone: lone, merged: merged, scoreOff: scoreOff, pens: pens, rule: [noSpare, spare, anonSpare] });`);
check('a spot kick is only scored while its side has a goal to spare beyond the assists still owed', ast.rule.join() === 'false,true,true', ast.rule);
check('the assist is always narrated exactly once (the stored stats and the feed agree)', ast.missing === 0 && ast.total === ast.runs, ast);
check('and the score still adds up in every one of those matches', ast.scoreOff === 0, ast);
check('and never on its own: it sits in the same entry, and the same minute, as the goal it set up', ast.apart === 0 && ast.plain === 0 && ast.lone === 0, ast);
check('where no move could carry it, the goal entry itself names him ("Laid on by ...")', ast.merged > 0, ast);
check('the two lines that used to be English in every language are translated now', run(`
    var out = []; ['de', 'es', 'fr', 'it', 'nl', 'pt'].forEach(function (l) { ['ls.goalLaidOn', 'ls.assistBy', 'ls.penAwardAnon'].forEach(function (k) {
        var t = I18n.packs[l][k]; if (!t || t === I18n.packs.en[k]) out.push(l + ':' + k); }); });
    return out.join();`) === '');
check('...and the engine no longer writes them in English', !/Laid on by \$\{|PENALTY to \$\{/.test(fs.readFileSync(root + 'js/live-sim.js', 'utf8')));

// ---------------- 2. spot kicks ----------------
console.log('\n-- 2. penalty icons --');
const keys = J(`var T = { id: 't1', name: 'Taker' }, K = { id: 'k1', name: 'Keeper' }, O = { id: 'o1', name: 'Other' };
    var ev = [
        { kind: 'penalty', side: 'home', minute: 10, events: [{ tag: 'GOAL', side: 'own', player: T }] },
        { kind: 'penalty', side: 'home', minute: 20, events: [{ tag: 'PENMISS', side: 'own', player: T }] },
        { kind: 'penalty', side: 'home', minute: 30, events: [{ tag: 'PENSAVE', side: 'own', player: T }] },
        { kind: 'penalty', side: 'away', minute: 40, keeperSave: K, events: [{ tag: 'PENSAVE', side: 'opp', player: null }] },
        { kind: 'penalty', side: 'away', minute: 50, beatenKeeper: K, events: [{ tag: 'GOAL', side: 'own', player: null }] },
        { kind: 'goal', side: 'away', minute: 60, beatenKeeper: K, events: [{ tag: 'GOAL', side: 'own', player: null }] },
    ];
    return JSON.stringify(LiveSim.keyEvents(ev).map(function (k) { return k.minute + k.side[0] + ':' + k.type + ':' + (k.name || '-') + (k.pen ? ':pen' : ''); }));`);
check('key moments name each kind of spot kick: scored, missed, saved from your taker, saved by your keeper, scored past your keeper',
    keys.join(' ') === "10h:goal:Taker:pen 20h:penmiss:Taker 30h:pensaved:Taker 40h:pensave:Keeper 50a:goal:-:pen 50h:penconc:Keeper 60a:goal:-", keys);
const ico = J(`var o = {}; ['scored', 'missed', 'saved', 'keeperSaved', 'conceded', 'goal'].forEach(function (k) { o[k] = LiveView.pkIcon(k); }); return JSON.stringify(o);`);
const has = (h, re) => re.test(h);
check('scored: green woodwork, the ball inside', has(ico.scored, /lv-pk--good/) && has(ico.scored, /lv-pk-in">⚽</) && has(ico.scored, /M2\.5 17V2\.5h19V17/), ico.scored);
check('missed the target: red woodwork, a red cross inside', has(ico.missed, /lv-pk--bad/) && has(ico.missed, /M9 7\.5l6 6M15 7\.5l-6 6/) && !has(ico.missed, /lv-pk-in/), ico.missed);
check('saved by the other keeper: red woodwork, the ordinary gloves inside', has(ico.saved, /lv-pk--bad/) && has(ico.saved, /lv-pk-in">🧤</), ico.saved);
check('saved by your keeper: green woodwork, green gloves', has(ico.keeperSaved, /lv-pk--good/) && has(ico.keeperSaved, /scale\(\.68\)/) && !has(ico.keeperSaved, /🧤/), ico.keeperSaved);
check('conceded by your keeper: red woodwork, red gloves', has(ico.conceded, /lv-pk--bad/) && has(ico.conceded, /scale\(\.68\)/) && !has(ico.conceded, /🧤/), ico.conceded);
check('a penalty goal nobody of yours took: the woodwork in plain colours, the ball inside', has(ico.goal, /lv-pk--plain/) && has(ico.goal, /⚽/), ico.goal);
check('every icon has a spoken label', Object.values(ico).every(h => /aria-label="[^"]{4,}"/.test(h) && !/livesim\.pk/.test(h)), ico);
const strip = J(`LiveView.match = { homeName: 'Home FC', awayName: 'Away FC' };
    var K = function (t, name, pen) { return LiveView._keyLine({ minute: 5, side: 'home', type: t, name: name, pen: pen }); };
    return JSON.stringify({ goal: K('goal', 'Taker', true), anon: K('goal', null, true), open: K('goal', 'Taker', false), miss: K('penmiss', 'Taker'), saved: K('pensaved', 'Taker'), ks: K('pensave', 'Keeper'), kc: K('penconc', 'Keeper') });`);
check('the strip uses them: a penalty goal by a client green, an anonymous one plain, an open-play goal stays a ball',
    /lv-pk--good/.test(strip.goal) && /lv-pk--plain/.test(strip.anon) && !/lv-pk/.test(strip.open) && /⚽/.test(strip.open), strip);
check('...and the four outcomes of your own spot kicks', /M9 7\.5/.test(strip.miss) && /lv-pk--bad[^]*🧤/.test(strip.saved) && /lv-pk--good[^]*scale/.test(strip.ks) && /lv-pk--bad[^]*scale/.test(strip.kc), strip);
const feed = J(`var T = { id: 't1', name: 'Taker' }, K = { id: 'k1', name: 'Keeper' };
    LiveView.feed = [
        { kind: 'penalty', side: 'home', minute: 12, client: T, lines: ['a'], events: [{ tag: 'PENMISS', side: 'own', player: T }] },
        { kind: 'penalty', side: 'away', minute: 33, client: null, keeperSave: K, lines: ['b'], events: [{ tag: 'PENSAVE', side: 'opp', player: null }] },
        { kind: 'penalty', side: 'away', minute: 44, client: null, beatenKeeper: K, lines: ['c'], events: [{ tag: 'GOAL', side: 'own', player: null }] },
        { kind: 'chain', side: 'home', minute: 55, client: T, lines: ['d'], events: [{ tag: 'GOAL', side: 'own', player: T }] },
    ];
    var h = LiveView._feedHTML(), parts = h.split(/<div class="lv-ev(?: lv-ev--client)?">/);
    return JSON.stringify({ miss: parts[1], save: parts[2], conc: parts[3], goal: parts[4] });`);
check('in the feed a missed kick shows the red woodwork with the cross, not the old ❌', /lv-pk--bad/.test(feed.miss) && /M9 7\.5/.test(feed.miss) && !/❌/.test(feed.miss), feed.miss);
check('a kick only your keeper faced is headed by him: green gloves for the save, red for the goal', /Keeper/.test(feed.save) && /lv-pk--good/.test(feed.save) && /Keeper/.test(feed.conc) && /lv-pk--bad/.test(feed.conc), feed);
check('an open-play goal keeps its plain ball pill', /lv-tagpill">⚽</.test(feed.goal) && !/lv-pk/.test(feed.goal), feed.goal);
check('the icon labels exist in all seven languages, each its own',
    run(`var ks = ['scored', 'missed', 'saved', 'keeperSaved', 'conceded', 'goal'], bad = [];
        ['de', 'es', 'fr', 'it', 'nl', 'pt'].forEach(function (l) { ks.forEach(function (k) { var t = I18n.packs[l]['livesim.pk.' + k]; if (!t || t === I18n.packs.en['livesim.pk.' + k]) bad.push(l + ':' + k); }); });
        return bad.join();`) === '');

// ---------------- 3. what a talk is about ----------------
console.log('\n-- 3. talk context --');
const ctx = J(`
    var p = __client('ST'), club = Clubs.getClubById(p.clubId), opp = Clubs.allClubs.find(function (c) { return c.division === club.division && c.id !== club.id; });
    p.contractUntilSeason = GameState.seasonStartYear; p.settling = { age: 4, weeksLeft: 10 };
    var sc = function (entry) { var s = Dialogue.buildMomentScene(Object.assign({ playerId: p.id }, entry)); return s ? (s.notes || [])[0] || null : 'NO SCENE'; };
    var out = { name: p.name, club: club.name, opp: opp.name, by: {} }, L = ['en', 'de', 'es', 'fr', 'it', 'nl', 'pt'];
    var entries = {
        final: { type: 'benched', oppId: opp.id, bench: 'final' }, playoff: { type: 'benched', oppId: opp.id, bench: 'playoff' },
        decider: { type: 'benched', oppId: opp.id, bench: 'decider' }, derby: { type: 'benched', oppId: opp.id, bench: 'derby' },
        giant: { type: 'benched', oppId: opp.id, bench: 'giant' }, oldBench: { type: 'benched', oppId: opp.id },
        spFinal: { type: 'spotlight', why: 'final', oppId: opp.id, g: 1 }, spGoals: { type: 'spotlight', why: 'match', oppId: opp.id, g: 3 },
        spRating: { type: 'spotlight', why: 'match', oppId: opp.id, g: 0, rating: 8.43 }, spSponsor: { type: 'spotlight', why: 'sponsor' }, spOld: { type: 'spotlight', why: 'match' },
        bustup: { type: 'bustup' }, homesick: { type: 'homesick' }, contractyear: { type: 'contractyear' },
        callup: { type: 'callup', nation: 'Switzerland' }, rival: { type: 'rival', rival: 'Halden & Co' },
    };
    var loc0 = I18n.locale;
    L.forEach(function (l) { I18n.locale = l; out.by[l] = {}; Object.keys(entries).forEach(function (k) { out.by[l][k] = sc(entries[k]); }); });
    I18n.locale = loc0;
    // a talk that reaches the queue carries what its line needs
    GameState.agency.talkProposals = []; p._lastTalkAbs = null;
    Dialogue.proposeTalk(p, 'benched', { oppId: opp.id, bench: 'derby' }, { rolled: true });
    out.queued = GameState.agency.talkProposals[0];
    // and the scene still opens with his message after the line
    out.scene = Dialogue.buildMomentScene(Object.assign({ playerId: p.id }, entries.derby));
    return JSON.stringify(out);`);
const en = ctx.by.en;
check('benched: the line says which game, against whom', en.final === `${ctx.name} was left out of the final against ${ctx.opp}.` && en.derby === `${ctx.name} was left out of the derby against ${ctx.opp}.`
    && en.decider.includes('with the title still open') && en.playoff.includes('play-off') && en.giant.includes('one of the biggest clubs in the league') && en.oldBench === `${ctx.name} was left out of the game against ${ctx.opp}.`, en);
check('spotlight: the final, the goals, the rating, the sponsor, and a plain line when nothing more is known',
    en.spFinal === `${ctx.name} scored in the final against ${ctx.opp}.` && en.spGoals === `${ctx.name} scored 3 goals against ${ctx.opp}.`
    && en.spRating === `${ctx.name} was rated 8.4 for his game against ${ctx.opp}.` && en.spSponsor === `A big sponsorship offer has come in for ${ctx.name}.`
    && en.spOld === `${ctx.name} has been in the headlines all week.`, en);
check('the bust-up, homesickness and the contract year say what and where', en.bustup.includes(ctx.club) && /row/.test(en.bustup)
    && en.homesick === `${ctx.name} has been at ${ctx.club} for 4 weeks and is still settling in abroad.` && en.contractyear.includes(ctx.club), en);
check('call-ups get no line: their openers always name it', en.callup === null, en);
// (a rival agency got none either until 23 Dec 2026; now its line says what is at stake: test_batch_2026_12_23.js)
check('a rival agency names itself, the client and the stake', en.rival === `Halden & Co, another agency, have offered to represent ${ctx.name}. He wants to hear why he should stay with you. If you can't convince him, he leaves your agency.`, en.rival);
const missingLoc = [];
for (const l of LOCS) for (const [k, v] of Object.entries(ctx.by[l])) {
    if (k === 'callup') { if (v !== null) missingLoc.push(l + ':' + k + ':notnull'); continue; }
    if (!v || /\{|\}|dlg2\.|undefined|\u0001/.test(v)) missingLoc.push(l + ':' + k + ':' + v);
    else if (l !== 'en' && v === ctx.by.en[k]) missingLoc.push(l + ':' + k + ':english');
    else if (k !== 'spSponsor' && !v.includes(ctx.name)) missingLoc.push(l + ':' + k + ':noname');
}
check('every line renders in all seven languages, filled, translated, and with his name', missingLoc.length === 0, missingLoc);
check('a benched talk in the queue knows the occasion', ctx.queued && ctx.queued.bench === 'derby' && ctx.queued.oppId, ctx.queued);
check('the line comes first, then his own message', ctx.scene.notes[0] === en.derby && !!ctx.scene.open, ctx.scene.notes);
const live = J(`
    var p = __client('CM'); p.agentId = 'me'; p.squadRole = 'key'; var cid = p.clubId, club = Clubs.getClubById(cid);
    var other = Clubs.allClubs.find(function (c) { return c.division === club.division && c.id !== cid && c.region === club.region; })
        || Clubs.allClubs.find(function (c) { return c.division === club.division && c.id !== cid; });
    GameState.agency.talkProposals = []; p._lastTalkAbs = null; p.injury = null;
    var saved = Dialogue.TALKS.chance.benched; Dialogue.TALKS.chance.benched = { other: 1 };
    var cup = Object.keys(COMPETITIONS).find(function (k) { return COMPETITIONS[k].type === 'cup'; });
    try { Dialogue.onMatchPlayed(cup, cid, other.id, [], [], true); } finally { Dialogue.TALKS.chance.benched = saved; }
    var b = (GameState.agency.talkProposals || []).find(function (e) { return e.playerId === p.id; });
    GameState.agency.talkProposals = []; p._lastTalkAbs = null;
    var sv = Dialogue.TALKS.chance.spotlight; Dialogue.TALKS.chance.spotlight = { other: 1 };
    try { Dialogue.onMatchPlayed(club.division, other.id, cid, [], [{ p: p, g: 3, a: 0, rating: 8.1 }], false); } finally { Dialogue.TALKS.chance.spotlight = sv; }
    var s = (GameState.agency.talkProposals || []).find(function (e) { return e.playerId === p.id; });
    return JSON.stringify({ b: b, s: s, other: other.id });`);
check('the match engine hands over the occasion and the opponent when a client is left out of a final', live.b && live.b.bench === 'final' && live.b.oppId === live.other, live.b);
check('...and the opponent, goals and rating when he is in the spotlight', live.s && live.s.oppId === live.other && live.s.g === 3 && live.s.rating === 8.1, live.s);

check('no errors were logged', errors.length === 0, errors.slice(0, 3));
if (failed) { console.log('\nSome playtest 2026-12-08 checks FAILED.'); process.exit(1); }
console.log('\nAll playtest 2026-12-08 checks passed.');
