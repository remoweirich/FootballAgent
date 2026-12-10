// Season review (js/season-review.js, ui/js/screen-review.js): the end-of-season report mail carries
// structured data (`m.review`) built in week 48, the clients' promotions/relegations join it at the
// rollover, the "players back" mail folds into it, the verdict compares seasons via agency.seasonLog,
// and the report, the pinned inbox card and the five Season Wrapped cards render in every language.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const errors = [];
const store = {};
const els = {};
const mkEl = () => ({ innerHTML: '', style: {}, className: '', querySelectorAll: () => [], addEventListener() {} });
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) }, setTimeout: () => 0, clearTimeout() {}, Math, Date, JSON,
    indexedDB: undefined,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: { addEventListener() {}, getElementById: id => els[id] || null, createElement: mkEl, querySelector: () => null, documentElement: { style: {}, setAttribute() {} },
        head: { appendChild() {} }, body: { appendChild(el) { if (el.id) { els[el.id] = el; el.remove = () => { delete els[el.id]; }; } } } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
sb.Router = { register() {}, link: (a, b) => `#${a}/${b}`, refresh() {}, go(h) { sb.location.hash = h; }, sheet() {}, modal() {}, closeModal() {}, result() {}, closeSheet() {}, isFreshNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
const LANGS = ['en', 'de', 'es', 'fr', 'it', 'nl', 'pt'];
for (const f of LANGS.map(l => 'i18n-' + l + '.js').concat(['prefs.js', 'shim.js', 'monetization.js', 'ads.js', 'screen-finance.js', 'screen-client-detail.js', 'screen-negotiations.js', 'screen-home.js', 'screen-review.js']))
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x && !c ? '   ' + x : '')); if (!c) failed = true; };

// ---------------- the new files are wired in ----------------
const html = fs.readFileSync(root + 'ui/index.html', 'utf8');
check('season-review.js is an engine file and in index.html', ENGINE.includes('season-review.js') && html.includes('../js/season-review.js'));
check('screen-review.js is a UI file and in index.html', /'screen-review\.js'/.test(build) && html.includes('js/screen-review.js'));

// ---------------- every language has every string ----------------
const keysOf = lang => { const src = fs.readFileSync(root + 'ui/js/i18n-' + lang + '.js', 'utf8'); return [...src.matchAll(/'((?:srv\.|home\.attn\.review)[^']*)'\s*:/g)].map(m => m[1]); };
const enKeys = keysOf('en');
check('English pack has the season review strings', enKeys.length >= 100, enKeys.length);
LANGS.slice(1).forEach(l => { const k = keysOf(l), miss = enKeys.filter(x => !k.includes(x)); check(`${l}: every season review string present`, !miss.length, miss.join(', ')); });
const uiSrc = fs.readFileSync(root + 'ui/js/screen-review.js', 'utf8');
const used = new Set([...uiSrc.matchAll(/I18n\.t\('((?:srv)\.[^']+)'/g)].map(m => m[1]));
[...uiSrc.matchAll(/(?:S|this)\.n\('((?:srv)\.[^']+)'/g)].forEach(m => { used.add(m[1] + '1'); used.add(m[1] + 'N'); });
const unknown = [...used].filter(k => !enKeys.includes(k) && !/^srv\.v\.$/.test(k));
check('every srv.* key the interface asks for exists', !unknown.length, unknown.join(', '));
['best', 'first', 'trophies', 'income', 'rep', 'tough', 'steady'].forEach(v => check('verdict ' + v + ' has a string', enKeys.includes('srv.v.' + v)));

// ---------------- play a season with clients ----------------
run(`Rng.seed(71); Clubs.init(); GameState.startNewGame('England','Review FC','A'); GameState.save = function () {}; Monetization.DEV_UNLOCK_ALL = false;
    var prem = GameState.players.filter(function (x) { return !x.agentId && x.clubId && !x.retired && (Clubs.getClubById(x.clubId) || {}).division === 'PREM'; });
    var champ = GameState.players.filter(function (x) { return !x.agentId && x.clubId && !x.retired && (Clubs.getClubById(x.clubId) || {}).division === 'CHAMP'; });
    __clients = prem.slice(0, 5).concat(champ.slice(0, 5));
    __clients.forEach(function (p) { p.agentId = 'me'; p.everClient = true; p.morale = PlayerGen.freshMorale(); p.repUntilSeason = GameState.seasonStartYear + 2; p.contractUntilSeason = GameState.seasonStartYear + 3; recordAbilityPoint(p); });
    __clients[0].contractUntilSeason = GameState.seasonStartYear;     // runs out this summer
    __clients[1].repUntilSeason = GameState.seasonStartYear;          // representation ends
    __Y = GameState.seasonStartYear;`);
const start = JSON.parse(run(`return JSON.stringify(GameState.agency.repStart)`));
check('a new game remembers the season-start reputation', start && start.y === run(`return __Y`) && start.v === run(`return GameState.agency.reputation`), JSON.stringify(start));

// up to the season end (week 47 -> 48)
run(`for (var i = 0; i < 60 && GameState.week < 47; i++) Sim.advanceWeek();
    __clients[2].onLoanAt = Clubs.allClubs.find(function (c) { return c.division === 'LEAGUE1'; }).id; __clients[2].loanUntilSeason = __Y;
    GameState.agency.reputation += 1.5;
    __res = Sim.advanceWeek();`);
const r1 = JSON.parse(run(`var m = GameState.inbox.find(function (x) { return x.kind === 'summary'; });
    return JSON.stringify({ week: GameState.week, fin: __res.seasonFinished, has: !!m, review: m && m.review, body: m && m.body, id: m && m.id,
        pending: GameState.agency.pendingWrapped, log: GameState.agency.seasonLog,
        backMail: GameState.inbox.some(function (x) { return x.subject === I18n.t('sim.backSubj'); }) });`));
const R = r1.review || {};
check('the season ends in week 48 with a review mail', r1.week === 48 && r1.fin && r1.has);
check('the review carries structured data', R.v === 1 && R.year === run(`return __Y`) && R.kpi && Array.isArray(R.table) && R.money && R.league && R.todo, Object.keys(R).join(','));
check('the plain-text body stays as a fallback', typeof r1.body === 'string' && r1.body.length > 40);
check('first season: verdict "first"', R.verdict === 'first', R.verdict);
const repNow = run(`return GameState.agency.reputation`);
check('reputation before -> after', R.kpi.repFrom === start.v && Math.abs(R.kpi.repTo - repNow) < 0.01 && R.kpi.repTo - R.kpi.repFrom >= 1.5, JSON.stringify(R.kpi));
check('client table lists every client', R.table.length === 10 && R.table.every(t => typeof t.apps === 'number' && typeof t.abl === 'number'));
check('table sorted by appearances', R.table.every((t, i) => i === 0 || R.table[i - 1].apps >= t.apps));
check('money splits into income and expenses that add up to net', R.money.net === R.money.income + R.money.expense && R.kpi.net === R.money.net);
check('home champions and cups recorded', R.league.champs.length >= 4 && R.league.cups.length >= 1, JSON.stringify(R.league.champs));
check('before next season: expiring contract and ending rep deal', R.todo.expiring.includes(run(`return __clients[0].id`)) && R.todo.repEnding.includes(run(`return __clients[1].id`)), JSON.stringify(R.todo));
check('the loanee back home is in the review, not a separate mail', R.todo.back.includes(run(`return __clients[2].id`)) && !r1.backMail, JSON.stringify(R.todo.back));
check('moves are not known yet (null) in week 48', R.moves === null);
check('Season Wrapped is queued for this mail', r1.pending === r1.id);
check('the season log has this season', r1.log.length === 1 && r1.log[0].y === R.year && r1.log[0].trophies === R.kpi.trophies);
check('silverware entries name clients', R.silver.every(s => s.compId && s.clubId && s.clients.length));
check('client of the season: 10+ apps', !R.hi.star || R.hi.star.apps >= 10);

// ---------------- rendering, in every language ----------------
LANGS.forEach(l => {
    const out = JSON.parse(run(`I18n.locale = '${l}';
        var m = GameState.inbox.find(function (x) { return x.kind === 'summary'; });
        var h = SeasonReport.html(m), card = SeasonReport.inboxCard(m), cards = SeasonWrapped.cards(m.review);
        var all = h + card + cards.map(function (c) { return c.eye + c.body; }).join('');
        return JSON.stringify({ len: h.length, n: cards.length, braces: (all.match(/\\{[a-zA-Z]+\\}/g) || []), raw: (all.match(/srv\\.[a-zA-Z.]+/g) || []), und: /undefined|NaN/.test(all) });`));
    check(`${l}: report, inbox card and ${out.n} Wrapped cards render`, out.len > 1500 && out.n >= 4, out.len);
    check(`${l}: no unfilled placeholders, raw keys or undefined/NaN`, !out.braces.length && !out.raw.length && !out.und, JSON.stringify(out.braces.concat(out.raw)) + (out.und ? ' undefined/NaN' : ''));
});
const deHtml = run(`I18n.locale = 'de'; var m = GameState.inbox.find(function (x) { return x.kind === 'summary'; }); return SeasonReport.html(m);`);
check('the report really switches language (German)', deHtml.includes('Vor der neuen Saison') && !deHtml.includes('Before next season'));
run(`I18n.locale = 'en';`);

// the mail view and the inbox use it
const views = JSON.parse(run(`var m = GameState.inbox.find(function (x) { return x.kind === 'summary'; }); m.read = false;
    var el = { innerHTML: '' }; Nego.generic(el, m);
    var attn = Home.needsAttention();
    return JSON.stringify({ mail: el.innerHTML.indexOf('srv-hero') >= 0, attn: attn.some(function (a) { return a.go === 'mail/' + m.id; }) });`));
check('the mail view draws the report', views.mail);
check('Home lists the unread review under Needs attention', views.attn);

// Wrapped: plays from the flow, closes, clears the queue, and "Read the full review" opens the mail afterwards
const w = JSON.parse(run(`var done = 0; var m = SeasonWrapped.pendingMail();
    SeasonWrapped.show(m, function () { done++; });
    var open = SeasonWrapped.isOpen(), n = SeasonWrapped._cards.length;
    for (var i = 0; i < 10; i++) SeasonWrapped.next();
    var last = SeasonWrapped._i === n - 1;
    globalThis.innerWidth = 300;
    SeasonWrapped.tap({ clientX: 40 }); var backOne = SeasonWrapped._i === n - 2;
    SeasonWrapped.tap({ clientX: 260 }); var fwdOne = SeasonWrapped._i === n - 1;
    for (var j = 0; j < 10; j++) SeasonWrapped.tap({ clientX: 10 });
    var first = SeasonWrapped._i === 0;
    for (var k = 0; k < 10; k++) SeasonWrapped.next();
    SeasonWrapped.close(true);
    return JSON.stringify({ open: open, last: last, backOne: backOne, fwdOne: fwdOne, first: first, done: done, closed: !SeasonWrapped.isOpen(), pending: GameState.agency.pendingWrapped, after: Home._openAfter === m.id });`));
check('Wrapped opens, steps to the last card and closes', w.open && w.last && w.closed && w.done === 1);
check('a tap on the left goes back a card, on the right goes on', w.backOne && w.fwdOne);
check('going back stops at the first card', w.first);
check('Wrapped plays once (queue cleared)', w.pending === null);
check('"Read the full review" opens the mail when the flow ends', w.after);
run(`Home._openAfter = null;`);

// ---------------- the rollover adds promotions/relegations ----------------
run(`for (var i = 0; i < 10 && GameState.week !== 1; i++) Sim.advanceWeek();`);
const r2 = JSON.parse(run(`var m = GameState.inbox.find(function (x) { return x.kind === 'summary' && x.review; });
    var mv = []; GameState.players.forEach(function (p) { if (p.agentId === 'me') (p.movements || []).forEach(function (x) { if (x.year === __Y) mv.push(p.id); }); });
    return JSON.stringify({ has: !!m, moves: m && m.review.moves, expected: mv, repStart: GameState.agency.repStart, year: GameState.seasonStartYear,
        moveMail: GameState.inbox.some(function (x) { return x.subject === I18n.t('sim.rev.moveSubj'); }) });`));
check('the review survives to the rollover', r2.has);
check('the rollover fills the moves list (with the new division)', Array.isArray(r2.moves) && r2.moves.length === r2.expected.length && r2.moves.every(x => x.to), JSON.stringify(r2.moves));
check('no separate promotions/relegations mail while the review exists', !r2.moveMail);
check('the new season remembers its starting reputation', r2.repStart.y === r2.year);
if (r2.moves && r2.moves.length) {
    const t = run(`var m = GameState.inbox.find(function (x) { return x.kind === 'summary' && x.review; }); return SeasonReport.html(m);`);
    check('the report shows the ups and downs', t.includes('srv-move'));
}

// ---------------- the verdict against earlier seasons ----------------
const v = JSON.parse(run(`var a = GameState.agency; var out = {};
    a.seasonLog = [{ y: 1, trophies: 1, net: 100000, rep: 0.5 }];
    out.best = SeasonReview._verdict({ trophies: 2, net: 200000, rep: 0.4 }, SeasonReview._records({ trophies: 2, net: 200000, rep: 0.4 }, a.seasonLog), a.seasonLog);
    out.trophies = SeasonReview._verdict({ trophies: 2, net: 50000, rep: 0.1 }, SeasonReview._records({ trophies: 2, net: 50000, rep: 0.1 }, a.seasonLog), a.seasonLog);
    out.income = SeasonReview._verdict({ trophies: 0, net: 300000, rep: 0.1 }, SeasonReview._records({ trophies: 0, net: 300000, rep: 0.1 }, a.seasonLog), a.seasonLog);
    out.rep = SeasonReview._verdict({ trophies: 0, net: 10, rep: 0.9 }, SeasonReview._records({ trophies: 0, net: 10, rep: 0.9 }, a.seasonLog), a.seasonLog);
    out.tough = SeasonReview._verdict({ trophies: 0, net: -5, rep: -0.2 }, SeasonReview._records({ trophies: 0, net: -5, rep: -0.2 }, a.seasonLog), a.seasonLog);
    out.steady = SeasonReview._verdict({ trophies: 1, net: 50000, rep: 0.1 }, SeasonReview._records({ trophies: 1, net: 50000, rep: 0.1 }, a.seasonLog), a.seasonLog);
    out.tie = SeasonReview._records({ trophies: 1, net: 100000, rep: 0.5 }, a.seasonLog);
    out.unknownRep = SeasonReview._records({ trophies: 0, net: 0, rep: null }, a.seasonLog).rep;
    return JSON.stringify(out);`));
check('two records = "best season yet"', v.best === 'best', v.best);
check('one record names it (trophies / income / reputation)', v.trophies === 'trophies' && v.income === 'income' && v.rep === 'rep', JSON.stringify(v));
check('losing money and reputation = "a tough season"', v.tough === 'tough');
check('no record = a plain review', v.steady === 'steady');
check('equalling a record is not a record', !v.tie.trophies && !v.tie.net && !v.tie.rep);
check('unknown reputation gain is never a record', v.unknownRep === false);

// an old save's review (no structured data) keeps its plain body
const old = run(`var el = { innerHTML: '' }; Nego.generic(el, { id: 'x', kind: 'summary', week: 48, season: '25/26', subject: 'S', body: 'Plain old review text' }); return el.innerHTML;`);
check('a review without data shows its plain text', old.includes('Plain old review text') && !old.includes('srv-hero'));

check('no errors logged', !errors.length, errors.slice(0, 3).join(' | '));
if (failed) { console.log('*** FAILURES'); process.exit(1); }
console.log('all season review checks passed');
