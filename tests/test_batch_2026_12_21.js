// Playtest batch 2026-12-21: a wage complaint waits while the client is away on loan (you can't list,
// shop or recall him, so nothing could be done about it); a scout's History tab lists every player he
// has found, and the list goes with him; the promise notebook (Clients > Promises) and the money
// request only from a client unhappy with his pay. (Currency in whole units: test_currency.js. Kit sale and media
// day paid from the client's earnings: test_prestige.js.)
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const errors = [];
const mkEl = () => ({ innerHTML: '', style: {}, querySelectorAll: () => [], addEventListener() {} });
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) }, setTimeout: () => 0, clearTimeout() {}, Math, Date, JSON,
    indexedDB: undefined, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { addEventListener() {}, getElementById: () => null, createElement: mkEl, querySelector: () => null, documentElement: { style: {}, setAttribute() {} } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
sb.Router = { register() {}, link: (a, b) => `#${a}/${encodeURIComponent(b).replace(/'/g, '%27')}`, refresh() {}, go() {}, sheet() {}, result() {}, closeSheet() {}, isFreshNav: false, isBackNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of ['i18n-en.js', 'shim.js', 'prefs.js', 'screen-leagues.js', 'screen-home.js', 'screen-clients.js', 'screen-club.js', 'screen-client-detail.js', 'screen-scout.js', 'screen-scouting.js'])
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
let failed = false;
const I18n_t = k => run(`return I18n.t(${JSON.stringify(k)});`);
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x && !c ? '   ' + x : '')); if (!c) failed = true; };

run(`Rng.seed(57); Clubs.init(); GameState.startNewGame('England','B','A'); GameState.save = function () {};
    GameState.week = 8;
    __pool = GameState.players.filter(function (x) { return !x.agentId && x.clubId && !x.retired && x.age >= 22 && x.age <= 30; }); __k = 0;
    // an underpaid senior client of long standing, with an even temper and no bond perks, so the clocks are the plain ones
    // (every client is given a temperament, and a hothead or a humble man moves these clocks by a week: pinned to 1 here)
    Dialogue.traitMult = function () { return 1; };
    __client = function () { var p = __pool[__k++]; p.agentId = 'me'; p.everClient = true; p.wageCommission = 10; p.sponsorCommission = 10;
        p.injury = null; p.wage = 10; p.morale = { club: 70, time: 70, wage: 20, agent: 70 }; p._badStreak = { club: 0, time: 0, wage: 0, agent: 0 };
        p._signedAbs = GameState.absWeek() - 300; p._lastAgentActionAbs = GameState.absWeek(); p.personality = null; p.bond = 0; return p; };
    __loanTo = function (p) { var c = Clubs.allClubs.find(function (x) { return x.id !== p.clubId && !isReserveClub(x.id); }); p.onLoanAt = c.id; p.loanUntilSeason = GameState.seasonStartYear; p.loanRole = 'starter'; p.loanMid = false; };
    // one calendar week of morale for everyone (the agent keeps in touch, so no neglect decay muddies the agent bar)
    __week = function () { GameState.week += 1; Agency.clients().forEach(function (q) { q._lastAgentActionAbs = GameState.absWeek(); }); Sim._morale([]); Sim._moraleCases([]); };`);

// ---------------- 1. a wage complaint waits while he is on loan ----------------
console.log('-- wage complaint on loan --');
const hold = JSON.parse(run(`var aw = GameState.absWeek();
    var held = __client(), ctrl = __client();
    __loanTo(held);
    [held, ctrl].forEach(function (p) { p.moraleCase = { dim: 'wage', stage: 1, sinceAbsWeek: aw - 4, promise: null }; });
    var onHold = Sim.wageCaseOnHold(held), ctrlHold = Sim.wageCaseOnHold(ctrl);
    var card = ClientDetail.moraleCaseCard(held).indexOf(I18n.t('cd.caseLoanHold')) >= 0, ctrlCard = ClientDetail.moraleCaseCard(ctrl).indexOf(I18n.t('cd.caseLoanHold')) >= 0;
    for (var i = 0; i < 12; i++) __week();
    var out = { onHold: onHold, ctrlHold: ctrlHold, card: card, ctrlCard: ctrlCard, heldStage: held.moraleCase.stage, heldWeeks: held.moraleCase.heldWeeks, heldAgent: held.morale.agent,
        ctrlStage: ctrl.moraleCase && ctrl.moraleCase.stage, ctrlAgent: ctrl.morale.agent };
    // back from the loan: the clock picks up at 4 weeks in, so it is not taken further at once
    held.onLoanAt = null; held.loanRole = null; held.loanUntilSeason = null;
    __week(); out.firstWeekBack = held.moraleCase.stage;
    var n = 1; while (held.moraleCase.stage === 1 && n < 20) { __week(); n++; }
    out.weeksBack = n; out.stageBack = held.moraleCase.stage;
    return JSON.stringify(out);`));
check('away on a real loan, a wage complaint is on hold (at home it is not), and the client card says so', hold.onHold && !hold.ctrlHold && hold.card && !hold.ctrlCard, JSON.stringify(hold));
check('12 weeks on loan: it stays at the first stage, and the clock stopped (12 held weeks)', hold.heldStage === 1 && hold.heldWeeks === 12, JSON.stringify(hold));
check('...the same complaint at home is taken further in that time', hold.ctrlStage >= 2, JSON.stringify(hold));
check('...and on loan it costs nothing in his opinion of you, at home it does', hold.heldAgent === 70 && hold.ctrlAgent < 70, JSON.stringify(hold));
check('back from the loan it picks up where it stopped: not at once, but after the 2 weeks it had left', hold.firstWeekBack === 1 && hold.stageBack === 2 && hold.weeksBack === 2, JSON.stringify(hold));

const open = JSON.parse(run(`var p = __client(); __loanTo(p); p.moraleCase = null;
    for (var i = 0; i < 10; i++) __week();
    var onLoan = { cased: !!p.moraleCase, streak: p._badStreak.wage, wage: Math.round(p.morale.wage) };
    p.onLoanAt = null; p.loanRole = null; p.loanUntilSeason = null;
    var n = 0; while (!p.moraleCase && n < 12) { __week(); n++; }
    return JSON.stringify({ onLoan: onLoan, weeksToOpen: n, dim: p.moraleCase && p.moraleCase.dim });`));
check('on loan, no new wage complaint opens (the bar still shows he is underpaid)', !open.onLoan.cased && open.onLoan.streak === 0 && open.onLoan.wage < 35, JSON.stringify(open));
check('...it opens once he is back, after the usual 4 bad weeks', open.dim === 'wage' && open.weeksToOpen === 4, JSON.stringify(open));

const promise = JSON.parse(run(`var aw = GameState.absWeek(), p = __client(); __loanTo(p);
    p.moraleCase = { dim: 'wage', stage: 1, sinceAbsWeek: aw, promise: { type: 'newContract', deadlineAbsWeek: aw + 3 } };
    for (var i = 0; i < 6; i++) __week();
    var kept = !!p.moraleCase.promise, left = p.moraleCase.promise ? p.moraleCase.promise.deadlineAbsWeek - GameState.absWeek() : null, agent = p.morale.agent;
    return JSON.stringify({ kept: kept, left: left, agent: agent });`));
check('a promise made over it waits too: its deadline moves with the loan (still 3 weeks left, not broken)', promise.kept && promise.left === 3 && promise.agent === 70, JSON.stringify(promise));

const transferReq = JSON.parse(run(`var aw = GameState.absWeek(), p = __client(); __loanTo(p);
    p.moraleCase = { dim: 'club', from: 'wage', stage: 2, sinceAbsWeek: aw - 30, promise: null };
    var held = Sim.wageCaseOnHold(p); for (var i = 0; i < 8; i++) __week();
    var stage = p.moraleCase.stage;
    var q = __client(); q.onLoanAt = 'u21:' + q.clubId; q.moraleCase = { dim: 'wage', stage: 1, sinceAbsWeek: aw, promise: null };
    return JSON.stringify({ held: held, stage: stage, u21: Sim.wageCaseOnHold(q), clubCase: (function () { var r = __client(); __loanTo(r); r.moraleCase = { dim: 'club', stage: 1, sinceAbsWeek: aw }; return Sim.wageCaseOnHold(r); })() });`));
check('a transfer request that grew out of his wage waits as well', transferReq.held && transferReq.stage === 2, JSON.stringify(transferReq));
check('...but a spell with his own U21 side is no loan (you can recall him), and a complaint about the club itself is not held', !transferReq.u21 && !transferReq.clubCase, JSON.stringify(transferReq));

// ---------------- 2. every player a scout has found ----------------
console.log('-- scout finds --');
const finds = JSON.parse(run(`var a = GameState.agency; a.balance = 1e7; a.scouts = [];
    var offer = Scouts.market()[0]; var r = Scouts.hire(offer, 52); var s = a.scouts[0];
    var fresh = Array.isArray(s.finds) && s.finds.length === 0;
    s.region = (REGIONS_BY_COUNTRY[GameState.homeCountry] || [])[0].id; s.quality = 80;
    var got = []; for (var i = 0; i < 6; i++) { var f = Scouts.findFor(s); if (f && f.players) got = got.concat(f.players); }
    var first = got[0], rec = s.finds[0];
    // one of them drops off the radar (cleared from your finds and gone from the world)
    var goneId = got[got.length - 1].id; GameState.players = GameState.players.filter(function (p) { return p.id !== goneId; });
    s.finds.find(function (x) { return x.i === goneId; }).r = 99;   // (the best of his age, so he is among the unsigned that are listed)
    // another signs with you
    got[0].agentId = 'me'; got[0].everClient = true;
    var el = { innerHTML: '' }; ScoutCard.ctx(s.id).tab = 'history'; ScoutCard.render(el, s.id); var h = el.innerHTML;
    // (since 23 Dec 2026 the finds who signed come first, then only the two best unsigned of each age: test_batch_2026_12_23.js)
    var shown = got.filter(function (p) { return h.indexOf(UI.esc(p.name)) >= 0; });
    var clientFirst = shown.every(function (p) { return p === got[0] || h.indexOf(UI.esc(got[0].name)) < h.indexOf(UI.esc(p.name)); });
    var out = { ok: r.ok, fresh: fresh, n: got.length, listed: s.finds.length, ids: s.finds.map(function (x) { return x.i; }).join() === got.map(function (p) { return p.id; }).join(),
        snap: rec.n === first.name && rec.p === first.position && rec.a === first.age && rec.r === first.ability && rec.t === GameState.absWeek(),
        title: h.indexOf(I18n.t('sc.foundTitle', { n: got.length })) >= 0, someNamed: shown.length >= 3,
        link: h.indexOf('#client/' + got[1].id) >= 0, goneShown: h.indexOf(I18n.t('sc.found.gone')) >= 0 && h.indexOf('#client/' + goneId) < 0,
        client: h.indexOf(I18n.t('sc.found.client')) >= 0, clientFirst: clientFirst, chart: h.indexOf(I18n.t('sc.chartAbility')) >= 0 && h.indexOf(I18n.t('sc.chartAbility')) < h.indexOf(I18n.t('sc.foundTitle', { n: got.length })) };
    Scouts.release(s.id);
    out.released = a.scouts.length === 0 && !a.scouts.some(function (x) { return x.finds; });
    return JSON.stringify(out);`));
check('a newly hired scout starts with an empty list', finds.ok && finds.fresh, JSON.stringify(finds));
check('every player he finds is recorded, in order, with name, position, age, rating and week', finds.n >= 6 && finds.listed === finds.n && finds.ids && finds.snap, JSON.stringify(finds));
check('the History tab lists them under his rating, the one who signed with you first', finds.chart && finds.title && finds.someNamed && finds.clientFirst, JSON.stringify(finds));
check('...a player still around links to his page; one who became a client is marked so; one off your radar stays listed, unlinked', finds.link && finds.client && finds.goneShown, JSON.stringify(finds));
check('releasing the scout wipes the list with him', finds.released, JSON.stringify(finds));

const old = JSON.parse(run(`var a = GameState.agency; a.scouts = [];
    var s = { id: 'scOld', name: 'Old Hand', quality: 60, maxTalentAge: 21, weeklyCost: 0, history: { ability: [{ t: GameState.absWeek() - 20, value: 60 }] } }; a.scouts.push(s);
    var club = Clubs.allClubs[3];
    var mk = function (via, wk) { var p = PlayerGen.makeProspect(club, { ability: 30, age: 16 }); p.knownToAgent = true; p.discoveredVia = via; p.discoveredWeek = wk; GameState.players.push(p); return p; };
    var mine = mk('scout:Old Hand', GameState.absWeek() - 10), before = mk('scout:Old Hand', GameState.absWeek() - 40), other = mk('scout:Somebody Else', GameState.absWeek() - 5);
    var list = Scouts.finds(s).map(function (x) { return x.i; });
    s.region = (REGIONS_BY_COUNTRY[GameState.homeCountry] || [])[0].id;
    var f = null; for (var i = 0; i < 10 && !(f && f.players && f.players.length); i++) f = Scouts.findFor(s);
    var dup = s.finds.filter(function (x) { return x.i === f.players[0].id; }).length;
    return JSON.stringify({ list: list, mine: mine.id, before: before.id, other: other.id, after: s.finds.length, dup: dup, added: f.players.length });`));
check('an older save: what is still around under his name since he was hired fills his list (not an earlier namesake, not another scout)',
    old.list.join() === old.mine, JSON.stringify(old));
check('...and new finds add to it, each once', old.after === 1 + old.added && old.dup === 1, JSON.stringify(old));

// ---------------- 3. the money request follows his wage bar ----------------
console.log('-- money request --');
const req = JSON.parse(run(`var p = __client(); p.wage = 4000; p.personality = { primary: 'mercenary', secondary: 'loyal' }; p.moraleCase = null; delete p.pledge;
    p.morale.wage = 87; var happy = Dialogue._requestOk(p, 'reqmoney');
    p.morale.wage = 59; var unhappy = Dialogue._requestOk(p, 'reqmoney');
    // asked while unhappy, then his pay is sorted before you take the call: the talk goes, quietly
    var a = GameState.agency; a.pendingScenes = []; a.talkProposals = []; a.talkTokens = 3;
    Dialogue.proposeTalk(p, 'reqmoney', null, { rolled: true }); Dialogue.settleTalks();
    var queued = a.pendingScenes.filter(function (e) { return e.type === 'reqmoney'; }).length;
    var entry = a.pendingScenes.find(function (e) { return e.type === 'reqmoney'; });
    var sceneWhileUnhappy = !!Dialogue.buildMomentScene(entry);
    p.morale.wage = 80; var agentBefore = p.morale.agent;
    var sceneAfter = Dialogue.buildMomentScene(entry);
    Dialogue.settleTalks();
    return JSON.stringify({ happy: happy, unhappy: unhappy, queued: queued, sceneWhileUnhappy: sceneWhileUnhappy, sceneAfter: sceneAfter,
        left: a.pendingScenes.filter(function (e) { return e.type === 'reqmoney'; }).length, agent: p.morale.agent === agentBefore });`));
check('a mercenary asks for more money only below 60 wage morale (never at 87)', req.happy === false && req.unhappy === true, JSON.stringify(req));
check('...and if his pay is sorted before you take the call, the request is dropped, with no penalty for not having it',
    req.queued === 1 && req.sceneWhileUnhappy && req.sceneAfter === null && req.left === 0 && req.agent, JSON.stringify(req));

// ---------------- 4. the promise notebook ----------------
console.log('-- promises --');
const nb = JSON.parse(run(`var aw = GameState.absWeek();
    Agency.clients().forEach(function (q) { q.moraleCase = null; delete q.pledge; q.onLoanAt = null; });
    var a = __client(), b = __client(), c = __client(); a.wage = 5000; [a, b, c].forEach(function (q) { q.morale.wage = 70; });
    a.personality = { primary: 'mercenary', secondary: 'loyal' };
    // a pledge given in the money chat (the real choice), one given over itchy feet, and a promise made over a complaint
    var scene = { kind: 'moment', momentType: 'reqmoney' }; var r = Dialogue.resolveMoment(a, scene, 'agree');
    Dialogue.makePledge(b, 'move'); b.pledge.dueAbs = aw + 3;
    c.moraleCase = { dim: 'wage', stage: 1, sinceAbsWeek: aw, promise: null }; Agency.makePromise(c, 'newContract');
    var list = Agency.openPromises();
    var html = { innerHTML: '' }; PromisesScreen.render(html);
    var clients = { innerHTML: '' }; ClientsScreen.render(clients);
    ClientDetail.ctx(a.id).tab = 'morale'; var page = { innerHTML: '', parentElement: { classList: { add: function () {} } }, appendChild: function () {} }; ClientDetail.render(page, a.id);
    var attn = Home.needsAttention().filter(function (x) { return x.title === I18n.t('home.attn.promiseDeadline'); }).map(function (x) { return x.go; });
    return JSON.stringify({ note: r.note || '', types: list.map(function (e) { return e.src + ':' + e.type; }), order: list.map(function (e) { return e.p.id; }), ids: [a.id, b.id, c.id],
        target: list.find(function (e) { return e.type === 'raise'; }).target,
        names: [a, b, c].every(function (q) { return html.innerHTML.indexOf(UI.esc(q.name)) >= 0; }), raiseText: html.innerHTML.indexOf(I18n.t('prm.what.raise', { target: UI.euro(5500), now: UI.euro(5000) })) >= 0,
        howText: html.innerHTML.indexOf(I18n.t('prm.how.raise')) >= 0 && html.innerHTML.indexOf(I18n.t('prm.src.pledge')) >= 0 && html.innerHTML.indexOf(I18n.t('prm.src.case')) >= 0,
        button: clients.innerHTML.indexOf('href="#promises"') >= 0 && clients.innerHTML.indexOf(I18n.t('prm.open', { n: 3 })) >= 0 && clients.innerHTML.indexOf(I18n.t('cd.weeksLeft', { w: 3 })) >= 0,
        page: page.innerHTML.indexOf(I18n.t('prm.his')) >= 0 && page.innerHTML.indexOf(I18n.t('prm.how.raise')) >= 0, attn: attn });`));
check('agreeing in the money chat records the pledge, and the note says where to find it', nb.note.indexOf(I18n_t('dlg2.note.pledgeWhere')) >= 0, nb.note);
check('the notebook holds every open promise: chat pledges and complaint promises, soonest due first',
    nb.types.length === 3 && nb.types.includes('pledge:raise') && nb.types.includes('pledge:move') && nb.types.includes('case:newContract') && nb.order[0] === nb.ids[1], JSON.stringify(nb));
check('...each with the client, what you promised (a raise names the wage it needs: 5,000 -> 5,500) and what keeps it', nb.target === 5500 && nb.names && nb.raiseText && nb.howText, JSON.stringify(nb));
check('the Clients tab shows how many promises are open and when the next falls due (it opens the notebook); his Morale tab shows his pledge', nb.button && nb.page, JSON.stringify(nb));
check('Home warns 4 weeks before a pledge falls due (only that one)', nb.attn.length === 1 && nb.attn[0] === 'client/' + nb.ids[1], JSON.stringify(nb.attn));

const life = JSON.parse(run(`var a = Agency.clients().find(function (q) { return q.pledge && q.pledge.type === 'raise'; }), b = Agency.clients().find(function (q) { return q.pledge && q.pledge.type === 'move'; });
    GameState.inbox = []; var bondA = Dialogue.bondOf(a), agentB = b.morale.agent;
    a.wage = 5400; Dialogue._pledgeTick(a); var notYet = !!a.pledge;
    a.wage = 5500; Dialogue._pledgeTick(a);
    GameState.week += 3; Dialogue._pledgeTick(b); GameState.week -= 3;
    var subj = GameState.inbox.map(function (m) { return m.subject; });
    return JSON.stringify({ notYet: notYet, keptGone: !a.pledge, brokenGone: !b.pledge, subj: subj, kept: I18n.t('dlg2.pledge.keptSubj', { name: a.name }), broken: I18n.t('dlg2.pledge.brokenSubj', { name: b.name }),
        bondUp: Dialogue.bondOf(a) > bondA, agentDown: b.morale.agent < agentB, left: Agency.openPromises().map(function (e) { return e.src + ':' + e.type; }) });`));
check('a raise pledge is kept the week his wage reaches the mark (not a euro before), with a mail; he thinks more of you', life.notYet && life.keptGone && life.subj.includes(life.kept) && life.bondUp, JSON.stringify(life));
check('a pledge whose time runs out is broken, with a mail; it costs you', life.brokenGone && life.subj.includes(life.broken) && life.agentDown, JSON.stringify(life));
check('...and both leave the notebook (the complaint promise stays until its deal or deadline)', life.left.join() === 'case:newContract', JSON.stringify(life));

// ---------------- 5. itchy feet: a move right away ----------------
console.log('-- itchy feet --');
const soon = JSON.parse(run(`var out = {}, p = __client(); p.moraleCase = null; delete p.pledge; p.personality = { primary: 'hothead', secondary: 'adventurer' };
    var sc = Dialogue.buildMomentScene({ type: 'itchy', playerId: p.id, talk: true });
    out.choices = sc.choices.map(function (c) { return c.key; });
    out.label = (sc.choices.find(function (c) { return c.key === 'soon'; }) || {}).label;
    var y = GameState.seasonStartYear, at = function (w) { GameState.week = w; delete p.pledge; var r = Dialogue.resolveTalk(p, sc, 'soon'); return [p.pledge && p.pledge.type, p.pledge && p.pledge.dueAbs - y * 52, r.note || '']; };
    out.w2 = at(2); out.w5 = at(5); out.w12 = at(12); out.w40 = at(40);
    GameState.week = 12; delete p.pledge; Dialogue.resolveTalk(p, sc, 'soon');
    var e = Agency.promisesOf(p)[0]; out.nb = [e.type, I18n.t('prm.what.' + e.type) !== 'prm.what.' + e.type, I18n.t('prm.how.' + e.type) !== 'prm.how.' + e.type];
    var other = Clubs.allClubs.find(function (c) { return c.id !== p.clubId; }); GameState.inbox = []; p.clubId = other.id; Dialogue._pledgeTick(p);
    out.kept = !p.pledge && GameState.inbox.some(function (m) { return m.subject === I18n.t('dlg2.pledge.keptSubj', { name: p.name }); });
    return JSON.stringify(out);`));
check('the itchy-feet talk has a fourth choice: a move right away', soon.choices.join() === 'move,soon,stay,role' && soon.label === 'Find him a move right away', soon);
check('...a pledge due when the transfer window closes: this one if 3+ weeks are left, else the next (summer 6, winter 33, next summer 58)',
    soon.w2[0] === 'moveSoon' && soon.w2[1] === 6 && soon.w5[1] === 33 && soon.w12[1] === 33 && soon.w40[1] === 58, soon);
check('...the chat note names the weeks and where to find it; the notebook lists it; joining a new club keeps it',
    soon.w12[2].indexOf('21') >= 0 && soon.w12[2].indexOf(I18n_t('dlg2.note.pledgeWhere')) >= 0 && soon.nb.join() === 'moveSoon,true,true' && soon.kept, soon);

// ---------------- 6. every scouting role has its name and words in every language ----------------
const roleGaps = (() => {
    const src = fs.readFileSync(root + 'js/scouting.js', 'utf8'), box = {};
    vm.createContext(box); vm.runInContext('var R = ' + src.match(/const POSITION_ROLES = (\{[\s\S]*?\n\});/)[1], box);
    const miss = [];
    for (const lang of ['en', 'de', 'es', 'fr', 'it', 'nl', 'pt']) {
        const t = fs.readFileSync(root + 'js/i18n-' + lang + '.js', 'utf8'), has = k => t.indexOf("'" + k + "'") >= 0;
        for (const [pos, roles] of Object.entries(box.R)) for (const r of roles) {
            if (!has('scout.role.' + r.id + '.' + pos) && !has('scout.role.' + r.id)) miss.push(lang + ':scout.role.' + r.id);
            r.desc.forEach((d, i) => { if (!has('scout.desc.' + r.id + '.d' + (i + 1))) miss.push(lang + ':scout.desc.' + r.id + '.d' + (i + 1)); });
        }
    }
    return [...new Set(miss)];
})();
check('every scouting role has its name and both descriptions in all 7 languages (the Raumdeuter showed its key)', roleGaps.length === 0, roleGaps.join(', '));
check('...and the Raumdeuter reads as a name', run(`var p = { position: 'CAM', styleRole: 'Raumdeuter', report: { role: 'Raumdeuter', descIdx: 0 }, name: 'X' }; return Scouting.roleLabelFor(p);`) === 'Raumdeuter');

// ---------------- 7. Scouting > Finds: the New filter, a 5-week tag, Clear all ----------------
console.log('-- finds --');
const fd = JSON.parse(run(`var aw = GameState.absWeek(), club = Clubs.allClubs[4], out = {};
    GameState.players.forEach(function (p) { p.knownToAgent = false; });
    var mk = function (ago, ab) { var p = PlayerGen.makeProspect(club, { ability: ab, age: 17 }); p.knownToAgent = true; p.discoveredVia = 'contact'; p.discoveredWeek = aw - ago; GameState.players.push(p); return p; };
    var a = mk(0, 40), b = mk(4, 35), c = mk(5, 30);
    out.isNew = [a, b, c].map(function (p) { return ScoutingScreen.isNewFind(p); });
    ScoutingScreen.findsFilter = 'all'; var h = ScoutingScreen.finds();
    out.tags = (h.match(new RegExp('>' + I18n.t('scouting.new') + '<', 'g')) || []).length;
    out.chips = [h.indexOf(I18n.t('common.all') + ' <span class="cl-ct">3</span>') >= 0, h.indexOf(I18n.t('scouting.filter.new') + ' <span class="cl-ct">2</span>') >= 0];
    out.allNames = [a, b, c].every(function (p) { return h.indexOf(UI.esc(p.name)) >= 0; });
    ScoutingScreen.setFindsFilter('new'); h = ScoutingScreen.finds();
    out.newOnly = h.indexOf(UI.esc(a.name)) >= 0 && h.indexOf(UI.esc(b.name)) >= 0 && h.indexOf(UI.esc(c.name)) < 0;
    a.discoveredWeek = b.discoveredWeek = aw - 9; h = ScoutingScreen.finds();
    out.emptyNew = h.indexOf(I18n.t('scouting.noNewSub', { n: 5 })) >= 0 && h.indexOf(I18n.t('scouting.clearAll')) >= 0;
    var modal = ''; Router.modal = function (x) { modal = x; }; Router.closeModal = function () {};
    ScoutingScreen.confirmClear(); out.confirm = modal.indexOf(I18n.t('scouting.clearBody', { n: 3 })) >= 0;
    out.stillThere = ScoutingScreen.findsList().length;
    ScoutingScreen.clearAll();
    out.after = [ScoutingScreen.findsList().length, [a, b, c].every(function (p) { return p.dismissedTalent && !p.knownToAgent; }), ScoutingScreen.findsFilter];
    out.emptyAll = ScoutingScreen.finds().indexOf(I18n.t('scouting.noFinds')) >= 0;
    return JSON.stringify(out);`));
check('a find is new for 5 weeks (0 and 4 weeks ago: new; 5: not), and the NEW tag follows', fd.isNew.join() === 'true,true,false' && fd.tags === 2, fd);
check('Finds has All and New filters with counts; New shows only the last 5 weeks', fd.chips.join() === 'true,true' && fd.allNames && fd.newOnly, fd);
check('...with nothing new it says so, and Clear all stays at hand', fd.emptyNew, fd);
check('Clear all asks first (naming how many), and nothing goes until you confirm', fd.confirm && fd.stillThere === 3, fd);
check('...then every find is cleared (the same as its x), back to All, and the empty list shows', fd.after.join() === '0,true,all' && fd.emptyAll, fd);

check('no engine errors', errors.length === 0, JSON.stringify(errors.slice(0, 3)));
process.exitCode = failed ? 1 : 0;
if (failed) console.log('\n*** SOME CHECKS FAILED ***');
