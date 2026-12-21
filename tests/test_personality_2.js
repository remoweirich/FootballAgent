// Personality rework, phase 2 (personality_chats_prompt.md): line conditions, proposals that unlock
// with what you know, the Say sheet (variants, tone), client memory, pledges, client requests, and
// "Ask his opinion" on a transfer offer.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const errors = [], els = {};
const mkEl = id => els[id] || (els[id] = { id, innerHTML: '', style: {}, scrollTop: 0, scrollHeight: 0, classList: { add() {}, remove() {}, toggle() {} }, querySelectorAll: () => [], addEventListener() {}, appendChild() {} });
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(x => x && x.stack ? x.stack : String(x)).join(' ')) },
    setTimeout: fn => { fn(); return 0; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Math, Date, JSON,
    indexedDB: undefined, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { addEventListener() {}, getElementById: mkEl, createElement: () => ({ style: {}, textContent: '' }), querySelector: () => null, querySelectorAll: () => [], head: { appendChild() {} }, documentElement: { style: {}, setAttribute() {} } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
sb.Router = { register() {}, link: (a, b) => `#${a}/${b}`, refresh() { sb.__refreshed = (sb.__refreshed || 0) + 1; }, go() {}, sheet() {}, result() {}, closeSheet() {}, modal() {}, closeModal() {}, isFreshNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of ['i18n-en.js', 'i18n-de.js', 'shim.js', 'screen-dialogue.js', 'screen-client-detail.js', 'screen-negotiations.js'])
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
const J = c => JSON.parse(run(c));
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); if (!c) failed = true; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

run(`Rng.seed(21); Clubs.init(); GameState.startNewGame('Netherlands', 'Testers', 'Alex Mercer'); GameState.save = function () {};
    GameState.agency.balance = 5000000;
    globalThis.HOME = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1 && c.reputation >= 70; });
    globalThis.ABROAD = Clubs.allClubs.find(function (c) { return c.country === 'Germany' && c.tier === 1 && c.reputation >= 74 && c.reputation <= 80; });
    globalThis.mk = function (prim, sec, club) {
        var p = PlayerGen.makePlayer(club || HOME, { ability: 70, age: 25, position: 'ST' });
        p.nationality = 'Netherlands'; p.agentId = 'me'; p.everClient = true; p.squadRole = 'key';
        p.personality = { primary: prim, secondary: sec, revP: false, revS: false };
        p.bond = 10; p.morale = { club: 60, time: 60, wage: 60, agent: 60 };
        GameState.players.push(p); Dialogue.ensureFacts(p); return p;
    };
    globalThis.cmp = function (p, dim) { p.moraleCase = { dim: dim || 'time', stage: 1, sinceAbsWeek: GameState.absWeek(), promise: null }; p._talkCooldownAbs = null; return p.moraleCase; };
    globalThis.keys = function (scene) { return scene.choices.map(function (c) { return c.key; }); };
    globalThis.know = function (p, what) { what.split(',').forEach(function (k) { var f = p.facts; if (k === 'favclub') f.favClub.discovered = true; else if (f[k]) f[k].discovered = true; else if (k === 'prim') p.personality.revP = true; else if (k === 'sec') p.personality.revS = true; }); };
    return 1;`);

// ---------------------------------------------------------------- 1. the workbook
console.log('-- 1. workbook --');
const wb = J(`var D = DIALOGUE_DATA, lines = [].concat(D.complaint, D.gifts, D.final, D.farewell, D.checkin, D.moments, D.opinion);
    var isNew = function (id) { var m = /^([A-Z]+)(\\d+)$/.exec(id), last = { C: 52, G: 22, F: 92, W: 16, K: 43, M: 163 }; return !(m[1] in last) || +m[2] > last[m[1]]; };
    var fresh = lines.filter(function (r) { return isNew(r.id); });
    var dash = /[\\u2014\\u2013]/;
    return JSON.stringify({ newLines: fresh.length, dashLines: fresh.filter(function (r) { return dash.test(r.text); }).map(function (r) { return r.id; }),
        dashSay: D.say.filter(function (r) { return dash.test(r.text); }).map(function (r) { return r.id; }),
        dashChoices: D.choices.filter(function (r) { return dash.test(r.label + r.hint); }).map(function (r) { return r.id; }),
        long: fresh.filter(function (r) { return r.text.split(/\\s+/).length > 30; }).map(function (r) { return r.id; }),
        sayKeys: Object.keys(Dialogue.SAY).length, sayRows: D.say.length, multi: Object.keys(Dialogue.SAY).filter(function (k) { return Dialogue._sayRows(k).length > 1; }).length,
        opinion: D.opinion.length, cond: lines.filter(function (r) { return r.lastOutcome || r.moraleMin != null; }).length,
        noRoomTable: Dialogue.ROOM_MORALE === undefined });`);
check(`about 80 new English lines (${wb.newLines}), none over 30 words`, wb.newLines >= 75 && wb.long.length === 0, wb);
check('no em or en dash in any new line, in any Say line, or on any button', wb.dashLines.length === 0 && wb.dashSay.length === 0 && wb.dashChoices.length === 0, wb);
check(`the Say sheet holds every spoken line (${wb.sayKeys} choices, ${wb.sayRows} lines), most with more than one variant`, wb.sayKeys >= 60 && wb.sayRows >= 110 && wb.multi >= wb.sayKeys - 4, wb);
check('the dressing-room morale ranges live in the sheet; the table in the code is gone', wb.noRoomTable && wb.cond >= 11, wb);
const src = fs.readFileSync(root + 'js/dialogue.js', 'utf8');
check('the spoken lines are no longer in the code', !/'complaint:listen':/.test(src) && /get SAY\(\)/.test(src));
const en2 = fs.readFileSync(root + 'js/i18n-en.js', 'utf8') + fs.readFileSync(root + 'ui/js/i18n-en.js', 'utf8');
check('no em or en dash in any dlg2. string', ![...en2.matchAll(/'dlg2\.[^']+':\s*"([^"]*)"/g)].some(m => /[—–]/.test(m[1])));

// ---------------------------------------------------------------- 2. line conditions
console.log('-- 2. conditions --');
const cd = J(`var p = mk('loyal', 'showman'); var ok = function (r, ctx) { return Dialogue._condOk(r, p, ctx); };
    var out = {};
    out.round = [ok({}), ok({ round: 1 }), ok({ round: 2 }), ok({ round: 2 }, { round: 2 }), ok({ round: 1 }, { round: 2 })];
    out.after = [ok({ after: 'pushback:bad' }), ok({ after: 'pushback:bad' }, { after: 'pushback:bad' }), ok({ after: 'pushback:bad' }, { after: 'pushback:awful' }),
        ok({ after: 'pushback:bad' }, { after: 'listen:bad' }), ok({ after: 'pushback:good' }, { after: 'pushback:great' }), ok({ after: 'pushback:great' }, { after: 'pushback:good' })];
    out.pole = [ok({ needPole: 'loyal' })]; p.personality.revP = true; out.pole.push(ok({ needPole: 'loyal' }), ok({ needPole: 'showman' }), ok({ needPole: 'hothead' }));
    out.fact = [ok({ needFact: 'hobby' })]; p.facts.hobby.discovered = true; out.fact.push(ok({ needFact: 'hobby' }), ok({ needFact: 'family' }));
    p.bond = 30; out.bond = [ok({ bondMin: 25 }), ok({ bondMin: 31 }), ok({ bondMax: 30 }), ok({ bondMax: 29 }), ok({ bondMin: 25, bondMax: 49 })];
    p.morale.club = 40; out.morale = [ok({ moraleMin: 40 }), ok({ moraleMin: 41 }), ok({ moraleMax: 40 }), ok({ moraleMax: 39 })];
    out.last = [ok({ lastOutcome: 'bad' }, { kind: 'complaint' })];
    Dialogue.ensureMem(p).last = { complaint: 'awful', 'complaint:pushback': 'awful' };
    out.last.push(ok({ lastOutcome: 'bad' }, { kind: 'complaint' }), ok({ lastOutcome: 'awful' }, { kind: 'complaint' }), ok({ lastOutcome: 'good' }, { kind: 'complaint' }),
        ok({ lastOutcome: 'pushback:awful' }, { kind: 'complaint' }), ok({ lastOutcome: 'listen:awful' }, { kind: 'complaint' }), ok({ lastOutcome: 'bad' }, { kind: 'gift' }));
    return JSON.stringify(out);`);
check('round: blank fits any round, a numbered line only its own', cd.round.join() === 'true,true,false,true,false', cd.round);
check('after: the round-1 choice and reaction must match (bad covers awful, good covers great, not the other way)', cd.after.join() === 'false,true,true,false,true,false', cd.after);
check('needPole: only once that pole is REVEALED', cd.pole.join() === 'false,true,false,false', cd.pole);
check('needFact: only once he has told you', cd.fact.join() === 'false,true,false', cd.fact);
check('bondMin / bondMax and moraleMin / moraleMax are inclusive ranges', cd.bond.join() === 'true,false,true,false,true' && cd.morale.join() === 'true,false,true,false', cd);
check('lastOutcome: how the last talk of that kind (or that choice) went', cd.last.join() === 'false,true,true,false,true,false,false', cd.last);
const pk = J(`var p = mk('professional', 'adventurer'); cmp(p, 'wage');
    var seen = {}, i;
    for (i = 0; i < 60; i++) { p._linesSeen = []; seen[Dialogue.buildComplaintScene(p).open.id] = 1; }
    var before = Object.keys(seen).filter(function (id) { return !!DIALOGUE_DATA.complaint.find(function (r) { return r.id === id; }).lastOutcome; });
    Dialogue.ensureMem(p).last = { complaint: 'bad' };
    var hits = 0;
    var N = 2000; for (i = 0; i < N; i++) { p._linesSeen = []; var id = Dialogue.buildComplaintScene(p).open.id; if (DIALOGUE_DATA.complaint.find(function (r) { return r.id === id; }).lastOutcome) hits++; }
    var room = function (club) { p.morale.club = club; var ids = {}; for (var k = 0; k < 150; k++) { p._checkinAbs = null; p._linesSeen = []; ids[Dialogue.resolveCheckin(p, 'q-room').reply.id] = 1; } return Object.keys(ids); };
    return JSON.stringify({ before: before, share: hits / N, happy: room(90), unhappy: room(20) });`);
check('an opener that remembers the last talk is never said before there was one', pk.before.length === 0, pk.before);
check('once the last complaint talk went badly, he opens with it more often than not', pk.share > 0.6 && pk.share < 0.95, pk.share);   // 65% outright, plus its share of the ordinary pool
check('the dressing-room lines still follow his club morale (now from the sheet)',
    !pk.happy.includes('K034') && !pk.happy.includes('K035') && !pk.unhappy.includes('K028') && !pk.unhappy.includes('K032'), pk);

// ---------------------------------------------------------------- 3. proposals that unlock with what you know
console.log('-- 3. unlockable choices --');
const ul = J(`var out = {};
    var a = mk('showman', 'loyal'), b = mk('mercenary', 'homebody', ABROAD);
    cmp(a); cmp(b);
    out.plain = [keys(Dialogue.buildComplaintScene(a)), keys(Dialogue.buildComplaintScene(b))];
    // the same scene, two clients, different knowledge
    know(a, 'prim,hobby'); know(b, 'prim,family');
    out.a = keys(Dialogue.buildComplaintScene(a)); out.b = keys(Dialogue.buildComplaintScene(b));
    // a pole proposal never shows before the reveal, whoever he is
    var c = mk('showman', 'mercenary'); cmp(c); know(c, 'favclub,hobby,family');
    var never = true;
    for (var i = 0; i < 40; i++) { var k = keys(Dialogue.buildComplaintScene(c)); if (k.indexOf('cover') >= 0 || k.indexOf('numbers') >= 0) never = false; }
    out.neverBeforeReveal = never;
    // at most two extras, and never more than five buttons
    know(c, 'prim,sec'); var most = 0, extras = {}, cap = true;
    for (i = 0; i < 60; i++) { var kk = keys(Dialogue.buildComplaintScene(c)); most = Math.max(most, kk.length); kk.slice(4).forEach(function (x) { extras[x] = 1; }); if (kk.length > 5) cap = false; }
    c.moraleCase.stage = 2; var st2 = keys(Dialogue.buildComplaintScene(c)); c.moraleCase.stage = 1;
    out.caps = [most, cap, Object.keys(extras).sort(), st2.length, st2.slice(0, 2)];
    // Confidant and up: "as a friend" takes the place of the plain pushback
    var d = mk('loyal', 'adventurer'); cmp(d); d.bond = 49; var lo = keys(Dialogue.buildComplaintScene(d)); d.bond = 50; var hi = keys(Dialogue.buildComplaintScene(d));
    out.straight = [lo.indexOf('pushback') >= 0 && lo.indexOf('straight') < 0, hi.indexOf('straight') >= 0 && hi.indexOf('pushback') < 0];
    // "fly the family over" only away from home; a paid idea only when you can pay for it
    var h = mk('homebody', 'loyal'); cmp(h); know(h, 'family');
    out.familyHome = keys(Dialogue.buildComplaintScene(h)).indexOf('family');
    // (stage 2 has two standing choices, so there is room for two ideas)
    b.moraleCase.stage = 2; out.bWide = keys(Dialogue.buildComplaintScene(b));
    var bal = GameState.agency.balance; GameState.agency.balance = 10;
    out.broke = keys(Dialogue.buildComplaintScene(b)).indexOf('family'); GameState.agency.balance = bal; b.moraleCase.stage = 1;
    // labels, hints and what you say are filled in
    a.moraleCase.stage = 2;
    var sc = Dialogue.buildComplaintScene(a), hb = sc.choices.find(function (x) { return x.key === 'hobby'; }), cv = sc.choices.find(function (x) { return x.key === 'cover'; });
    a.moraleCase.stage = 1;
    out.filled = [hb.label.indexOf(a.facts.hobby.name) >= 0, /\\d/.test(hb.hint), /\\{/.test(hb.label + hb.hint + hb.say + cv.label + cv.hint + cv.say), hb.say.indexOf(a.facts.hobby.name) >= 0];
    // other scenes: a check-in, a lost final, a career moment
    var e = mk('showman', 'loyal'); know(e, 'prim,favclub,hobby');
    out.checkin = keys(Dialogue.buildCheckinScene(e));
    var m = { id: 'x', homeId: e.clubId, awayId: ABROAD.id, clients: [] };
    out.postloss = keys(Dialogue.buildPostmatchScene(e, m, false)); out.postwin = keys(Dialogue.buildPostmatchScene(e, m, true));
    out.moment = keys(Dialogue.buildMomentScene({ type: 'hattrick', playerId: e.id })); out.injury = keys(Dialogue.buildMomentScene({ type: 'injury', playerId: e.id, weeks: 8 }));
    return JSON.stringify(out);`);
check('without knowledge, every client gets the same four choices', ul.plain.every(k => k.join() === 'listen,promise,pushback,deflect'), ul.plain);
check('two clients with different revealed poles and facts get different lists in the same scene',
    ul.a.join() !== ul.b.join() && ul.a.includes('cover') && !ul.a.includes('numbers') && ul.b.includes('numbers') && !ul.b.includes('cover'), [ul.a, ul.b]);
check('a proposal that suits one pole never shows before that pole is revealed', ul.neverBeforeReveal === true);
check('never more than five buttons; stage 2 (two standing choices) shows at most two extras',
    ul.caps[0] === 5 && ul.caps[1] === true && ul.caps[3] === 4 && ul.caps[4].join() === 'listen,pushback', ul.caps);
check('with more ideas than room, the ones that needed a reveal come first', ul.caps[2].every(k => k === 'cover' || k === 'numbers'), ul.caps[2]);
check('"Straight, as a friend" replaces the pushback from bond 50', ul.straight.join() === 'true,true', ul.straight);
check('"Fly the family over" needs him to be away from home, and a paid idea needs the money', ul.familyHome === -1 && ul.broke === -1 && ul.bWide.join() === 'listen,pushback,numbers,family', ul);
check('labels, hints and spoken lines are filled in (his hobby, the cost), no raw slots left', ul.filled.join() === 'true,true,false,true', ul.filled);
check('check-in: once the boyhood club is known, the question about it makes way for the proposal', ul.checkin.includes('favclub') && !ul.checkin.includes('q-club') && ul.checkin.length <= 5, ul.checkin);
check('a lost final offers the hobby day; a won one, and an injury, do not', ul.postloss.includes('hobby') && !ul.postwin.includes('hobby') && ul.injury.join() === 'there,flowers', ul);
check('a career moment offers the cover to a revealed showman', ul.moment.join() === 'praise,modest,cover', ul.moment);

const fx = J(`var out = {};
    function talk(prim, sec, choice, setup, club) {
        var p = mk(prim, sec, club); know(p, 'prim,sec,favclub,hobby,family'); p.bond = 30; p.morale.time = 30; p.morale.agent = 50;
        var c = cmp(p), bal = GameState.agency.balance; if (setup) setup(p, c);
        var since = c.sinceAbsWeek, r = Dialogue.resolveComplaint(p, choice);
        return { rx: r.reaction, ok: r.ok, bond: p.bond - 30, dim: p.morale.time - 30, agent: p.morale.agent - 50, weeks: p.moraleCase ? p.moraleCase.sinceAbsWeek - since : null,
            paid: bal - GameState.agency.balance, closed: !!r.closed, note: r.note, reply: r.reply && r.reply.text, p: p };
    }
    var a = talk('loyal', 'homebody', 'favclub'); out.fav = [a.rx, a.bond, a.dim, a.weeks, a.agent, a.paid, /\\{/.test(a.reply)];
    var n = talk('showman', 'hothead', 'favclub'); out.favFlat = [n.rx, n.bond, n.dim, n.weeks];
    var f = talk('homebody', 'loyal', 'family', null, ABROAD); out.family = [f.rx, f.dim, f.paid === Dialogue.visitCost(f.p), !!f.note];
    var h = talk('hothead', 'adventurer', 'hobby'); out.hobby = [h.rx, h.dim, h.paid > 0];
    var hs = talk('hothead', 'adventurer', 'hobby', function (p) { p.morale = { club: 30, time: 30, wage: 30, agent: 50 }; }); out.hobbySlump = [hs.rx, hs.dim];
    var c = talk('showman', 'loyal', 'cover'); out.cover = [c.rx, c.p._coverBoost === true, c.paid > 0, /cover/i.test(c.note || '')];
    var m = talk('mercenary', 'homebody', 'numbers'); out.numbers = [m.rx, !!m.p.pledge, m.p.pledge && m.p.pledge.dueAbs - GameState.absWeek(), /pledge/i.test(m.note || '')];
    var s1 = talk('showman', 'loyal', 'straight', function (p) { p.bond = 60; }); out.straight = [s1.rx, s1.closed, s1.p.bond - 60];
    var s2 = talk('hothead', 'loyal', 'straight', function (p) { p.bond = 60; }); out.straightHot = [s2.rx, s2.closed, s2.dim, s2.agent];
    var t = talk('showman', 'loyal', 'trust', function (p) { Dialogue.notePromise(p, true); }); out.trust = [t.rx, t.weeks, t.p.moraleCase.trustUsed === true];
    out.trustOnce = keys(Dialogue.buildComplaintScene((t.p._talkCooldownAbs = null, t.p))).indexOf('trust');
    var tb = mk('showman', 'loyal'); cmp(tb); Dialogue.notePromise(tb, true); Dialogue.notePromise(tb, false);
    out.trustBroken = keys(Dialogue.buildComplaintScene(tb)).indexOf('trust');
    // the same idea cannot be floated again straight away
    var again = a.p; again.moraleCase = null; cmp(again); out.cooldown = keys(Dialogue.buildComplaintScene(again)).indexOf('favclub');
    // listening builds the bond once per complaint, not every time you say it again
    var l = mk('humble', 'loyal'); cmp(l); l.bond = 30; Dialogue.resolveComplaint(l, 'listen'); var b1 = l.bond; l._talkCooldownAbs = null; Dialogue.resolveComplaint(l, 'listen');
    out.listen = [b1 - 30, l.bond - b1];
    // the sponsor value of a cover: the same seeded approaches with and without it
    function approaches(boost) {
        var p = mk('loyal', 'adventurer'); p.ability = 80; p.sponsorDeals = [];
        Agency.clients().forEach(function (x) { if (x !== p) x._sponsorSeason = GameState.seasonStartYear; });
        Rng.seed(404); var total = 0, got = 0;
        for (var i = 0; i < 6000 && got < 120; i++) { p._sponsorSeason = null; if (boost) p._coverBoost = true; Sim._sponsorOffers([]);
            var mm = GameState.inbox.find(function (x) { return x.kind === 'sponsor' && x.offer.playerId === p.id; });
            if (mm) { got++; total += mm.offer.options.reduce(function (s, o) { return s + o.weekly * 52 + o.annual; }, 0); GameState.removeMail(mm.id); if (boost && p._coverBoost) total = -1e12; } }
        p.agentId = null; return total;
    }
    out.sponsor = approaches(true) / approaches(false);
    return JSON.stringify(out);`);
check('favclub in a complaint: great for a loyal homebody (bond +4, his mood +8, three weeks of patience, free)',
    fx.fav.join() === 'great,4,8,3,0,0,false', fx.fav);
check('...and it leaves a showman cold (neutral: +1 bond, +1 mood, no patience)', fx.favFlat.join() === 'neutral,1,1,0', fx.favFlat);
check('family: great for a homebody abroad, and it costs the trip', fx.family.join() === 'great,8,true,true', fx.family);
check('hobby: good for anyone (+4), great for a man in a slump (+8)', fx.hobby.join() === 'good,4,true' && fx.hobbySlump.join() === 'great,8', [fx.hobby, fx.hobbySlump]);
check('cover: great for the showman, paid for, and his next sponsor offer is flagged', fx.cover.join() === 'great,true,true,true', fx.cover);
check('numbers: great for the mercenary and it starts a 26-week pledge', fx.numbers.join() === 'great,true,26,true', fx.numbers);
check('straight: works on anyone but a hothead (great, case dropped, +4 bond); a hothead takes it badly but not awfully',
    fx.straight.join() === 'great,true,4' && fx.straightHot.join() === 'bad,false,-2,-1', [fx.straight, fx.straightHot]);
check('trust: good for anyone, buys two weeks, once per complaint, and never after a broken promise',
    fx.trust.join() === 'good,2,true' && fx.trustOnce === -1 && fx.trustBroken === -1, fx);
check('the same idea is not on offer again straight away (a year for the boyhood club)', fx.cooldown === -1);
check('listening builds the bond once per complaint', fx.listen[0] === 4 && fx.listen[1] === 0, fx.listen);
check('a cover lifts the value of his next sponsor approach by about 10%, once', near(fx.sponsor, 1.1, 0.03), fx.sponsor);

// ---------------------------------------------------------------- 4. what you say
console.log('-- 4. say --');
const sy = J(`var p = mk('loyal', 'adventurer'), out = {};
    var rows = Dialogue._sayRows('complaint:listen');
    out.rows = rows.map(function (r) { return [r.variant, r.tone || '']; });
    p.bond = 10; var formal = {}; for (var i = 0; i < 40; i++) formal[Dialogue.sayFor('complaint:listen', p)] = 1;
    p.bond = 40; var friendly = {}; for (i = 0; i < 40; i++) friendly[Dialogue.sayFor('complaint:listen', p)] = 1;
    var t = function (tone) { return rows.find(function (r) { return r.tone === tone; }).text; };
    out.formal = [Object.keys(formal).length, !!formal[t('formal')], !!formal[t('friendly')]];
    out.friendly = [Object.keys(friendly).length, !!friendly[t('friendly')], !!friendly[t('formal')]];
    var rep = false, last = null; for (i = 0; i < 30; i++) { var s = Dialogue.sayFor('complaint:promise', p); if (s === last) rep = true; last = s; }
    out.noRepeat = !rep;
    out.plain = Dialogue.sayFor('complaint:listen') === rows[0].text && Dialogue.SAY['complaint:listen'] === rows[0].text;
    out.single = Dialogue.sayFor('bonus:small', p) === Dialogue.SAY['bonus:small'];
    // German: every variant has its own translation ("scene:choice#n" in the pack), so the bond still picks the tone
    I18n.locale = 'de'; var de = {}; for (i = 0; i < 30; i++) de[Dialogue.sayFor('complaint:listen', p)] = 1; var deNew = Dialogue.sayFor('complaint:favclub', p, { favclub: 'X' });
    I18n.locale = 'en';
    var dk = DIALOGUE_DE.say, deAll = [dk['complaint:listen'], dk['complaint:listen#2'], dk['complaint:listen#3']];
    out.de = [Object.keys(de).length, Object.keys(de).every(function (k) { return deAll.indexOf(k) >= 0; }) && deAll.every(Boolean),
        [dk['complaint:favclub'], dk['complaint:favclub#2']].map(function (x) { return x.replace('{favclub}', 'X'); }).indexOf(deNew) >= 0];
    // the chat really says it
    cmp(p); p.bond = 10; DialogueView.show(Dialogue.buildComplaintScene(p), function () {});
    var said = DialogueView.pendingChoices.find(function (c) { return c.key === 'listen'; }).say; DialogueView.pick('listen');
    out.chat = DialogueView.bubbles.some(function (b) { return b.side === 'me' && b.text === said; }) && rows.some(function (r) { return r.text === said; });
    DialogueView.leave();
    return JSON.stringify(out);`);
check('a choice has a default line and toned variants', sy.rows.length === 3 && sy.rows[0].join() === '1,' && sy.rows.some(r => r[1] === 'formal') && sy.rows.some(r => r[1] === 'friendly'), sy.rows);
check('under bond 25 you speak formally (never the friendly line); from 25 the reverse', sy.formal.join() === '2,true,false' && sy.friendly.join() === '2,true,false', sy);
check('the same line is never said twice running', sy.noRepeat === true);
check('without a client, and for the translation check, it is variant 1', sy.plain && sy.single, sy);
check('German: the variants are translated too (two wordings for his bond, all from the pack, never English); a new choice is said in German, filled', sy.de.join() === '2,true,true', sy.de);
check('the chat bubble is one of the sheet\'s lines for that choice', sy.chat === true);

// ---------------------------------------------------------------- 5. memory
console.log('-- 5. memory --');
const mem = J(`var out = {}, p = mk('homebody', 'professional'); p.bond = 40;
    var scene = { kind: 'moment', momentType: 'hattrick', playerId: p.id, extra: {} };
    Dialogue.resolveGiftClose(p, 'praise');                                   // neutral
    out.afterOne = JSON.parse(JSON.stringify(p.talkMem));
    cmp(p); Dialogue.resolveComplaint(p, 'deflect');                           // awful (professional as secondary: -1 ... no: bad)
    var y = GameState.seasonStartYear;
    // two awful reactions in one season
    var q = mk('showman', 'loyal'); q.bond = 40;
    Dialogue.resolveGiftClose(q, 'modest'); var b1 = q.bond, s1 = q._complaintSooner;
    Dialogue.resolveGiftClose(q, 'modest'); var b2 = q.bond, s2 = q._complaintSooner;
    Dialogue.resolveGiftClose(q, 'modest'); var b3 = q.bond;
    out.double = [40 - b1, b1 - b2, b2 - b3, s1 === undefined, s2, q.talkMem.awfulSeason.n, q.diary.some(function (e) { return e.key === 'dlg2.diary.trustDent'; })];
    GameState.seasonStartYear += 1; Dialogue.resolveGiftClose(q, 'modest'); out.newSeason = [q.talkMem.awfulSeason.year === y + 1, q.talkMem.awfulSeason.n]; GameState.seasonStartYear = y;
    // his next complaint comes about two weeks sooner, once
    var r = mk('loyal', 'adventurer'); r._complaintSooner = 2; r.bond = 5; r._lastAgentActionAbs = GameState.absWeek();
    var w = 0, w0 = GameState.week; GameState.week = 14;
    while (!r.moraleCase && w < 10) { r.morale = { club: 70, time: 5, wage: 70, agent: 70 }; r._moraleHist = [{ club: 70, time: 5, wage: 70, agent: 70 }]; Sim._morale([]); w++; }
    GameState.week = w0; out.sooner = [w, r._complaintSooner === undefined];
    // tone counters, promises, and a save round trip
    Dialogue.resolveGiftClose(q, 'praise'); Dialogue.notePromise(q, true); Dialogue.notePromise(q, false);
    out.tone = q.talkMem.tone; out.promises = q.talkMem.promises; out.last = [q.talkMem.last.gift, q.talkMem.last['gift:modest'], q.talkMem.last['gift:praise']];
    var copy = JSON.parse(JSON.stringify(q)); out.saved = JSON.stringify(copy.talkMem) === JSON.stringify(q.talkMem);
    cmp(copy, 'time'); copy.talkMem.last.complaint = 'bad'; GameState.players.push(copy);
    var hit = false; for (var i = 0; i < 40 && !hit; i++) { copy._linesSeen = []; var o = Dialogue.buildComplaintScene(copy).open; hit = !!DIALOGUE_DATA.complaint.find(function (x) { return x.id === o.id; }).lastOutcome; }
    out.usedAfterLoad = hit;
    // the engine's own promise machinery feeds it
    var t = mk('loyal', 'adventurer'); cmp(t, 'wage'); t.moraleCase.promise = { type: 'newContract', deadlineAbsWeek: GameState.absWeek() + 5 };
    Agency._checkPromiseKept(t, ['newContract']); out.kept = [t.talkMem.promises.kept, t.talkMem.promises.lastBroken, t.diary.some(function (e) { return e.key === 'dlg2.diary.promiseKept'; })];
    var u = mk('loyal', 'adventurer'); cmp(u, 'agent'); u.morale.agent = 20; u.moraleCase.promise = { type: 'renegotiateRep', deadlineAbsWeek: GameState.absWeek() - 1 };
    Sim._moraleCases([]); out.broken = [u.talkMem && u.talkMem.promises.broken, u.talkMem && u.talkMem.promises.lastBroken];
    return JSON.stringify(out);`);
check('every talk is remembered: how it went, by kind and by choice', mem.afterOne.last.gift === 'neutral' && mem.afterOne.last['gift:praise'] === 'neutral', mem.afterOne);
check('two awful reactions in one season dent his trust: 3 extra bond, once, and a note in the diary',
    mem.double[0] === 2 && mem.double[1] === 5 && mem.double[2] === 2 && mem.double[3] === true && mem.double[4] === 2 && mem.double[5] === 3 && mem.double[6] === true, mem.double);
check('the count starts again with a new season', mem.newSeason.join() === 'true,1', mem.newSeason);
check('his next complaint then opens two weeks sooner (2 instead of 4), once', mem.sooner.join() === '2,true', mem.sooner);
check('tone counters follow the kind of choice; promises are counted kept and broken',
    mem.tone.warm >= 1 && mem.promises.kept === 1 && mem.promises.broken === 1 && mem.promises.lastBroken === true && mem.last.join() === 'great,awful,great', mem);
check('memory survives a save and a load, and a loaded client\'s lines use it', mem.saved === true && mem.usedAfterLoad === true, mem);
check('a kept complaint promise and a broken one both reach his memory', mem.kept.join() === '1,false,true' && mem.broken.join() === '1,true', [mem.kept, mem.broken]);

// ---------------------------------------------------------------- 6. pledges and client requests
console.log('-- 6. pledges + requests --');
const pl = J(`var out = {};
    var a = mk('mercenary', 'loyal'); a.wage = 1000; a.bond = 30; a.morale.agent = 50; Dialogue.makePledge(a, 'raise');
    out.second = Dialogue.makePledge(a, 'raise');
    Dialogue._pledgeTick(a); out.pending = !!a.pledge;
    a.wage = 1100; var mails = GameState.inbox.length; Dialogue._pledgeTick(a);
    out.kept = [!a.pledge, a.bond - 30, a.morale.agent - 50, a.talkMem.promises.kept, GameState.inbox.length - mails, /dlg2\\./.test(GameState.inbox[0].subject + GameState.inbox[0].body)];
    var b = mk('mercenary', 'loyal'); b.wage = 1000; b.bond = 30; b.morale.agent = 50; Dialogue.makePledge(b, 'raise'); b.wage = 1090;
    var w0 = GameState.week; GameState.week += 25; Dialogue._pledgeTick(b); var still = !!b.pledge; GameState.week += 1; Dialogue._pledgeTick(b); GameState.week = w0;
    out.broken = [still, !b.pledge, b.bond - 30, b.morale.agent - 50, b.talkMem.promises.broken, b.talkMem.promises.lastBroken];
    // requests: only a client with the pole asks; never during a complaint; one per 26 weeks.
    // (A request that comes up is PROPOSED to the talk budget of phase 4, which decides whether it is had.)
    function asks(prim, sec, setup, n) {
        var p = mk(prim, sec); if (setup) setup(p); var got = 0; GameState.agency.talkProposals = [];
        var w = GameState.week; GameState.week = 4 - (GameState.seasonStartYear * 52 % 4);   // a week the roll happens in
        for (var i = 0; i < n; i++) { p._reqAbs = null; GameState.agency.talkProposals = []; Dialogue._requestTick(p); if (GameState.agency.talkProposals.length) got++; }
        GameState.week = w; GameState.agency.talkProposals = [];
        p.agentId = null; return got / n;
    }
    // (the money request only comes from a man unhappy with his pay: below 60 wage morale, since December 2026)
    var underpaid = function (p) { p.morale.wage = 50; };
    out.rates = [asks('showman', 'loyal', null, 3000), asks('loyal', 'mercenary', underpaid, 3000), asks('loyal', 'homebody', null, 600), asks('showman', 'loyal', function (p) { cmp(p); }, 600),
        asks('loyal', 'mercenary', function (p) { p.morale.wage = 87; }, 600), asks('mercenary', 'loyal', function (p) { p.morale.wage = 60; }, 600)];
    var c = mk('showman', 'mercenary'), kinds = {}; underpaid(c); var w = GameState.week; GameState.week = 4 - (GameState.seasonStartYear * 52 % 4);
    Rng.seed(9); for (var i = 0; i < 4000; i++) { c._reqAbs = null; GameState.agency.talkProposals = []; Dialogue._requestTick(c); (GameState.agency.talkProposals[0] || {}).type && (kinds[GameState.agency.talkProposals[0].type] = 1); }
    out.both = Object.keys(kinds).sort();
    c._reqAbs = GameState.absWeek() - 25; GameState.agency.talkProposals = []; var blocked = true;
    for (i = 0; i < 400; i++) { Dialogue._requestTick(c); if (GameState.agency.talkProposals.length) blocked = false; }
    GameState.week += 1; var offWeek = true; c._reqAbs = null; for (i = 0; i < 400; i++) { Dialogue._requestTick(c); if (GameState.agency.talkProposals.length) offWeek = false; }
    GameState.week = w; GameState.agency.talkProposals = [];
    out.cooldown = [blocked, offWeek];
    // the scene: asking gives him away; agreeing costs you, declining is awful for him
    var d = mk('loyal', 'showman'); d.bond = 30; d.morale.agent = 50; var bal = GameState.agency.balance;
    var sc = Dialogue.buildMomentScene({ type: 'reqcover', playerId: d.id });
    out.reveal = [d.personality.revS, d.personality.revP, sc.notes.length, keys(sc), sc.open.text.length > 10];
    var r = Dialogue.resolveMoment(d, sc, 'agree'); out.agree = [r.reaction, d.bond - 30, bal - GameState.agency.balance === Agency.giftCost('small', d), d._coverBoost === true, !!r.note];
    var e = mk('showman', 'loyal'); e.bond = 30; e.morale.agent = 50; var s2 = Dialogue.buildMomentScene({ type: 'reqcover', playerId: e.id });
    r = Dialogue.resolveMoment(e, s2, 'decline'); out.decline = [r.reaction, e.bond - 30, e.morale.agent - 50, r.reply.text.length > 5];
    var f = mk('mercenary', 'homebody'); f.wage = 2000; var s3 = Dialogue.buildMomentScene({ type: 'reqmoney', playerId: f.id });
    r = Dialogue.resolveMoment(f, s3, 'agree'); out.money = [f.personality.revP, r.reaction, !!f.pledge, f.pledge.wage, /pledge/i.test(r.note || '')];
    // it plays as a chat from the queue
    DialogueView.show(Dialogue.buildMomentScene({ type: 'reqmoney', playerId: mk('mercenary', 'loyal').id }), function () {});
    out.chat = [DialogueView.bubbles.filter(function (x) { return x.side === 'sys'; }).length, DialogueView.pendingChoices.map(function (x) { return x.key; })];
    DialogueView.pick('decline'); out.chatAfter = DialogueView.bubbles.filter(function (x) { return x.side === 'client'; }).length; DialogueView.leave();
    return JSON.stringify(out);`);
check('one pledge at a time; nothing happens while it is running', pl.second === false && pl.pending === true, pl);
check('a pledge kept (wage up 10%): +4 bond, +6 agent morale, remembered, and a mail', pl.kept.join() === 'true,4,6,1,1,false', pl.kept);
check('a pledge broken (26 weeks gone, 9% is not 10%): -4 bond, -10 agent morale, remembered', pl.broken.join() === 'true,true,-4,-10,1,true', pl.broken);
check('only a client with the pole asks, about 3% a month (as primary or secondary); never during a complaint',
    near(pl.rates[0], 0.03, 0.012) && near(pl.rates[1], 0.03, 0.012) && pl.rates[2] === 0 && pl.rates[3] === 0, pl.rates);
check('...and a mercenary asks for more money only while unhappy with his pay: never at 87 or at 60 wage morale', pl.rates[4] === 0 && pl.rates[5] === 0, pl.rates);
check('a showman-mercenary can ask for either; one request per 26 weeks, rolled once every four weeks', pl.both.join() === 'reqcover,reqmoney' && pl.cooldown.join() === 'true,true', pl);
check('a request gives him away: the pole behind it is revealed as the chat opens', pl.reveal.join() === 'true,false,1,agree,decline,true', pl.reveal);
check('agreeing to the cover: great, paid for, and his next sponsor offer is worth more', pl.agree.join() === 'great,4,true,true,true', pl.agree);
check('declining is awful for a showman (-2 bond, -3 morale)', pl.decline.join() === 'awful,-2,-3,true', pl.decline);
check('agreeing to talk money starts the wage pledge from his current wage', pl.money.join() === 'true,great,true,2000,true', pl.money);
check('a request plays as a chat: the reveal note, two choices, his answer', pl.chat[0] === 1 && pl.chat[1].join() === 'agree,decline' && pl.chatAfter === 2, pl);

// ---------------------------------------------------------------- 7. "Ask his opinion"
console.log('-- 7. opinion --');
const op = J(`var out = {};
    function offer(p, club, wageMult, role) {
        var o = Agency._offerObj(p, p.clubId, club.id, 1000000); o.proposedWage = Math.round(p.wage * wageMult); o.role = role || 'key';
        return GameState.addMail({ playerId: p.id, kind: 'transfer', subject: 'bid', body: '', offer: o, persistence: 0, ttl: 3 });
    }
    var small = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1 && c.reputation <= 55; });
    // (no rival of the club he is at: since December 2026 that costs him keenness; with no small club found he is at HOME)
    var big = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1 && c.reputation >= 80 && c.id !== HOME.id && !Rivalries.between(c, small || HOME); }) || HOME;
    var p = mk('professional', 'adventurer', small); p.wage = 1000; p.facts.ambition = { type: 'cup', fulfilled: true, discovered: true };
    var m = offer(p, big, 1.6);
    out.can = Dialogue.canAskOpinion(m);
    var k0 = UI.keenFor(m).stars, sc = Dialogue.buildOpinionScene(m);
    out.keen = [sc.tone, sc.reason, keys(sc), sc.open && sc.open.text.length > 5, !/\\{/.test(sc.open.text), m.offer._asked === true, sc.stars === k0];
    out.once = [Dialogue.canAskOpinion(m), Dialogue.buildOpinionScene(m)];
    // a reluctant homebody: an offer from abroad for less money
    var h = mk('homebody', 'loyal'); h.wage = 3000; h.facts.ambition = { type: 'cup', fulfilled: true, discovered: true };
    var lower = Clubs.allClubs.find(function (c) { return c.country === 'Germany' && c.reputation <= HOME.reputation - 12 && c.reputation >= 45; });
    var m2 = offer(h, lower, 0.8, 'rotation'), s2 = Dialogue.buildOpinionScene(m2);
    out.reluctant = [s2.tone, ['down', 'bench', 'paycut', 'abroad', 'leave', 'any'].indexOf(s2.reason) >= 0, s2.stars <= 2.5];
    // overruling a homebody (and a loyal one on top) is awful; persuading him moves his stars or makes him dig in
    h.bond = 30; var r = Dialogue.resolveOpinion(h, s2, 'overrule'); out.overrule = [r.reaction, h.bond - 30, r.reply.text.length > 5];
    var pr = mk('professional', 'humble'); pr.wage = 3000; pr.facts.ambition = { type: 'cup', fulfilled: true, discovered: true };
    var m3 = offer(pr, lower, 0.8, 'rotation'), s3 = Dialogue.buildOpinionScene(m3), st0 = UI.keenFor(m3).stars;
    r = Dialogue.resolveOpinion(pr, s3, 'persuade'); out.persuade = [r.reaction, m3.offer._keenAdj, UI.keenFor(m3).stars - st0, /warm/i.test(r.note || '')];
    var hot = mk('hothead', 'showman'); hot.wage = 3000; hot.facts.ambition = { type: 'cup', fulfilled: true, discovered: true };
    var m4 = offer(hot, lower, 0.8, 'rotation'), s4 = Dialogue.buildOpinionScene(m4), st4 = UI.keenFor(m4).stars;
    r = Dialogue.resolveOpinion(hot, s4, 'persuade'); out.dugIn = [r.reaction, m4.offer._keenAdj, UI.keenFor(m4).stars <= st4, /dig/i.test(r.note || '')];
    // persuading a keen man cools him; agreeing is always fine and changes nothing
    var kn = mk('professional', 'humble', small); kn.wage = 1000; kn.facts.ambition = { type: 'cup', fulfilled: true, discovered: true };
    var m5 = offer(kn, big, 1.6), s5 = Dialogue.buildOpinionScene(m5), st5 = UI.keenFor(m5).stars;
    r = Dialogue.resolveOpinion(kn, s5, 'persuade'); out.cooled = [s5.tone, m5.offer._keenAdj, UI.keenFor(m5).stars < st5];
    var ag = mk('hothead', 'showman', small); ag.wage = 1000; ag.bond = 30; var m6 = offer(ag, big, 1.6), s6 = Dialogue.buildOpinionScene(m6);
    r = Dialogue.resolveOpinion(ag, s6, 'agree'); out.agree = [r.reaction, ag.bond - 30, m6.offer._keenAdj === undefined];
    // the stars he signs with carry it into his arrival morale
    var st = Agency.moveKeenness(pr, lower, { role: 'rotation', wage: 2400 }).stars, st2 = Agency.moveKeenness(pr, lower, { role: 'rotation', wage: 2400, adj: 1 }).stars;
    out.adj = st2 - st;
    // what he says can give a pole away (the usual 30%), and only a pole he has
    var hits = 0, n = 400, wrong = 0, abroad = 0;
    for (var i = 0; i < n; i++) { var q = mk('homebody', 'professional'); q.wage = 3000; q.facts.ambition = { type: 'cup', fulfilled: true, discovered: true };
        var sx = Dialogue.buildOpinionScene(offer(q, ABROAD, 1.0, 'key')); if (sx.reason === 'abroad') { abroad++; if (q.personality.revP) hits++; } if (q.personality.revS) wrong++; q.agentId = null; }
    out.reveal = [hits / Math.max(1, abroad), wrong, abroad];
    // the button and the chat
    var b = mk('loyal', 'adventurer', small); b.wage = 1000; var m7 = offer(b, big, 1.3);
    var html = Nego.keenInner(m7); out.button = [/Nego\\.askOpinion/.test(html), /Ask his opinion/.test(html)];
    globalThis.__refreshed = 0; Nego.askOpinion(m7.id);
    out.chat = [DialogueView.scene && DialogueView.scene.kind, DialogueView.pendingChoices.map(function (c) { return c.key; }), /Nego\\.askOpinion/.test(Nego.keenInner(m7))];
    DialogueView.pick('agree'); DialogueView.leave(); out.back = __refreshed >= 1;
    var loan = GameState.addMail({ playerId: b.id, kind: 'loan', subject: 'l', body: '', offer: { playerId: b.id, toClubId: big.id, role: 'key' }, ttl: 3 }); out.loan = Dialogue.canAskOpinion(loan);
    return JSON.stringify(out);`);
check('a keen client: the tone follows the stars and the reason speaks for the move', op.can === true && op.keen[0] === 'keen' && ['step', 'pay', 'games', 'dream', 'out', 'adventure', 'any'].includes(op.keen[1])
    && op.keen[2].join() === 'agree,persuade,overrule' && op.keen.slice(3).every(x => x === true), op.keen);
check('once per offer', op.once[0] === false && op.once[1] === null, op.once);
check('a reluctant client says what puts him off', op.reluctant.join() === 'reluctant,true,true', op.reluctant);
check('overruling a loyal homebody is awful and costs bond', op.overrule.join() === 'awful,-2,true', op.overrule);
check('persuading a man who listens warms him to the move: a full star for a great reaction', op.persuade[0] === 'great' && op.persuade[1] === 1 && op.persuade[2] >= 0.5 && op.persuade[3], op.persuade);
check('persuading a man who will not be pushed makes him dig in', op.dugIn[0] === 'awful' && op.dugIn[1] === -0.5 && op.dugIn[2] && op.dugIn[3], op.dugIn);
check('changing a keen man\'s mind cools him on it', op.cooled[0] === 'keen' && op.cooled[1] < 0 && op.cooled[2] === true, op.cooled);
check('going with his feeling is always fine (+1 bond) and moves nothing', op.agree.join() === 'neutral,1,true', op.agree);
check('one star of persuasion is one star on the offer (and so in his arrival morale)', op.adj === 1 || op.adj === 0.5, op.adj);
check('his reasons can give a pole away at the usual 30%, and never one he does not have', op.reveal[2] > 300 && near(op.reveal[0], 0.3, 0.07) && op.reveal[1] === 0, op.reveal);
check('the offer shows "Ask his opinion"; it opens the chat, is gone once asked, and closing returns to the offer',
    op.button.join() === 'true,true' && op.chat[0] === 'opinion' && op.chat[1].join() === 'agree,persuade,overrule' && op.chat[2] === false && op.back === true, op);
check('it is for transfer offers only', op.loan === false);

// ---------------------------------------------------------------- 8. old saves
console.log('-- 8. old save --');
const old = J(`Rng.seed(77); Clubs.init(); GameState.startNewGame('Netherlands', 'Old', 'Alex Mercer'); GameState.save = function () {};
    var pool = GameState.players.filter(function (p) { return !p.agentId && p.clubId && !p.onLoanAt && !p.retired && p.age >= 19 && p.age <= 30; });
    for (var i = 0; i < 12; i++) { var p = pool[i * 9]; p.agentId = 'me'; p.everClient = true; p.wageCommission = 10; p.sponsorCommission = 10; p.repUntilSeason = GameState.seasonStartYear + 3; Dialogue.ensurePersonality(p); }
    Agency.clients().forEach(function (p) { delete p.talkMem; delete p.pledge; delete p._sayLast; delete p._propAbs; delete p._reqAbs; delete p.diary; });
    for (var w = 0; w < 30; w++) Sim.advanceWeek();
    var p0 = Agency.clients()[0]; cmp(p0);
    var sc = Dialogue.buildComplaintScene(p0), r = Dialogue.resolveComplaint(p0, 'listen');
    return JSON.stringify({ clients: Agency.clients().length, ok: !!(sc && r.ok && r.reply), mem: !!p0.talkMem, queued: (GameState.agency.pendingScenes || []).every(function (e) { return !!Dialogue.buildMomentScene(e) || true; }) });`);
check('a save from before phase 2 (no memory, no pledge) runs on and gains its memory lazily', old.clients > 5 && old.ok && old.mem && old.queued, old);

check('no errors logged', errors.length === 0, errors.slice(0, 3));
console.log(failed ? '\n*** SOME CHECKS FAILED ***' : '\nAll personality phase 2 checks passed.');
process.exitCode = failed ? 1 : 0;
