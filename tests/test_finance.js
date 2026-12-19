// Finance (reworked December 2026): every money flow is kept week by week (GameState.finWeeks), each season's
// totals at the season change (finSeasons) and what each client earned you (p.earned). The screen
// (ui/js/screen-finance.js) shows them in three periods, as a running total, week by week or season by season,
// as a chart or a table. Played on the real screens (tests/mini-dom.js).
const fs = require('fs'), path = require('path');
const page = require('./mini-dom').open(), { run, $, $$, tap, wait } = page;
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 600) : '')); if (!c) failed = true; };
const J = s => JSON.parse(run(s));
const LANGS = ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt'];

run(`Storage.saveGame = function () {}; Clubs.init(); GameState.startNewGame('England', 'Mercer Sports', 'Alex Mercer', null, 'other'); I18n.locale = 'en'; Prefs.set('walkthroughDone', true); Router.start();
    var pool = GameState.players.filter(function (p) { var c = Clubs.getClubById(p.clubId); return !p.agentId && c && c.country === 'England' && p.age > 20 && p.age < 30; }).sort(function (a, b) { return b.ability - a.ability; });
    __c = [0, 4, 9, 20, 40].map(function (i) { Agency.signPlayer(pool[i], 8, 8, 4); return pool[i]; });
    __adv = function (n) { for (var w = 0; w < n; w++) { Sim.advanceWeek(); GameState.agency.pendingScenes = []; GameState.agency.talkProposals = []; Home._flowStep = null; } Router.closeModal(); };
    __net = function (led) { return Object.values(led || {}).reduce(function (s, v) { return s + v; }, 0); };`);

// ---------------- the record ----------------
run('__adv(12);');
const a = J(`var A = GameState.agency, W = A.finWeeks, sum = 0;
    for (var w = W.from; w <= GameState.week; w++) sum += (W.inc[w] || 0) + (W.out[w] || 0);
    var earned = Agency.clients().reduce(function (s, p) { return s + ((p.earned || {})[GameState.seasonStartYear] || 0); }, 0);
    var income = Object.keys(A.ledger).filter(function (k) { return A.ledger[k] > 0 && k !== 'Achievement reward'; }).reduce(function (s, k) { return s + A.ledger[k]; }, 0);
    return JSON.stringify({ season: W.season === GameState.seasonStartYear, from: W.from, base: W.base, weeks: W.base + sum, ledger: __net(A.ledger), earned: earned, income: income });`);
check('a new game is recorded from week 1', a.season && a.from === 1 && a.base === 0, a);
check('week by week it adds up to the season\'s ledger', Math.abs(a.weeks - a.ledger) <= 1, a);
check('what the clients earned adds up to the income they brought in', Math.abs(a.earned - a.income) <= a.income * 0.0001 + 5, a);

// a one-off booked for a client is named in its week
const n = J(`GameState.addFinance('Transfer & loan bonuses', 50000, __c[0]); GameState.agency.balance += 50000;
    GameState.addFinance('Scout reports', -3000); GameState.agency.balance -= 3000;
    var notes = GameState.agency.finWeeks.notes[GameState.week] || [];
    return JSON.stringify({ notes: notes, earned: __c[0].earned[GameState.seasonStartYear], all: __c[0].earnedAll });`);
check('a one-off is noted in its week, with the client it came from', n.notes.some(x => x[0] === 'Transfer & loan bonuses' && x[1] === 50000 && x[2] === run('return __c[0].name;')) && n.notes.some(x => x[0] === 'Scout reports' && x[1] === -3000 && x[2] === null), n.notes);
check('...and the bonus is credited to him, this season and in all', n.earned >= 50000 && n.all >= n.earned, n);
check('the weekly run itself (commission, wages, office) is not noted', run(`return (GameState.agency.finWeeks.notes[GameState.week - 1] || []).every(function (x) { return !GameState.FIN_RECURRING.has(x[0]) || x[2]; });`));

// ---------------- the screen ----------------
run(`Router.go('finance');`); wait(100);
const s1 = J(`return JSON.stringify({ tabs: Array.from(document.querySelectorAll('.tab-bar .tab')).map(function (t) { return t.textContent.trim(); }),
    hero: document.querySelector('.fin-hero__value').textContent, net: FinanceScreen.fmt(__net(GameState.agency.ledger), true),
    lines: document.querySelectorAll('#finChart path.fin-line').length, legend: document.querySelectorAll('.fin-legend span').length,
    earners: document.querySelectorAll('.fin-earner').length, top: (document.querySelector('.fin-earner__name') || {}).textContent,
    best: Agency.clients().slice().sort(function (p, q) { return ((q.earned || {})[GameState.seasonStartYear] || 0) - ((p.earned || {})[GameState.seasonStartYear] || 0); })[0].name,
    costLink: (document.querySelector('a.fin-row[href="#scouting"]') || {}).textContent ? true : false });`);
check('three periods: This season, Last season, All time', s1.tabs.join('|') === 'This season|Last season|All time', s1.tabs);
check('the big number is the season\'s net', s1.hero === s1.net, s1);
check('a running total, without last season in the first season (no legend)', s1.lines === 1 && s1.legend === 0, s1);
check('who earns you money: the clients, best first', s1.earners === 5 && s1.top === s1.best, s1);
check('a cost opens the screen where it is spent (scout reports: Scouting)', s1.costLink);

tap('.fin-seg button:last-child'.replace(':last-child', '[onclick*="weekly"]')); wait(50);
const s2 = J(`return JSON.stringify({ bars: document.querySelectorAll('#finChart path.fin-bar').length, ref: (document.querySelector('#finChart .fin-val--ref') || {}).textContent || '', weeks: FinanceScreen.seriesThis().length,
    labels: Array.from(document.querySelectorAll('#finChart text.fin-val')).filter(function (t) { return !/Average/.test(t.textContent); }).length });`);
check('week by week: a column a week so far, an average line, one label', s2.bars === s2.weeks && s2.weeks === 13 && /^Average \+/.test(s2.ref) && s2.labels === 1, s2);
run(`FinanceScreen.state.hover = 13; FinanceScreen._repaint();`);
const tip = run(`return (document.querySelector('.fin-tip') || {}).textContent || '';`);
check('pointing at a week shows it, and the one-offs booked in it', /Week 13/.test(tip) && /Transfer & loan bonuses: /.test(tip), tip);
run(`FinanceScreen.key({ key: 'ArrowLeft', preventDefault: function () {} });`);
check('the arrow keys step through the weeks', /Week 12/.test(run(`return (document.querySelector('.fin-tip') || {}).textContent || '';`)));
tap('.fin-link'); wait(50);
const t1 = J(`return JSON.stringify({ rows: document.querySelectorAll('#finChart .fin-table tbody tr').length, svg: !!document.querySelector('#finChart svg'), btn: document.querySelector('.fin-link').textContent });`);
check('"Show as table": the same weeks as a table, newest first', t1.rows === 13 && !t1.svg && t1.btn === 'Show as chart', t1);
tap('.fin-link'); wait(50);
run(`FinanceScreen.setMode('total');`);
tap('.tab-bar .tab[onclick*="\'last\'"]'); wait(50);
check('last season, in a first season: an empty state, not a broken chart', !!$('.empty') && !$('#finChart'));

// ---------------- over the season change ----------------
run(`__adv(52 - GameState.week + 3);`);   // into week 3 of the next season
const r = J(`var A = GameState.agency, S = A.finSeasons || [], L = A.finWeeksLast, last = 0;
    for (var w = L.from; w <= 52; w++) last += (L.inc[w] || 0) + (L.out[w] || 0);
    return JSON.stringify({ seasons: S.length, y: S[0] && S[0].y, sum: S[0] && S[0].inc + S[0].out, ledgerLast: __net(A.ledgerLast), weeksLast: L.base + last, lastSeason: L.season, now: A.finWeeks.season, from: A.finWeeks.from, base: A.finWeeks.base, cur: GameState.seasonStartYear });`);
check('the finished season is kept: its totals, and its weeks as "last season"', r.seasons === 1 && r.y === r.cur - 1 && Math.abs(r.sum - r.ledgerLast) <= 1 && Math.abs(r.weeksLast - r.ledgerLast) <= 1 && r.lastSeason === r.cur - 1, r);
check('...and the new season starts its own record at week 1', r.now === r.cur && r.from === 1 && r.base === 0, r);
run(`FinanceScreen.state.period = 'season'; Router.go('agency'); Router.go('finance');`); wait(50);
const s3 = J(`return JSON.stringify({ lines: document.querySelectorAll('#finChart path.fin-line').length, legend: Array.from(document.querySelectorAll('.fin-legend span')).map(function (s) { return s.textContent; }), cmp: (document.querySelector('.fin-cmp') || {}).textContent || '' });`);
check('this season now runs against last season (grey line, legend, comparison at the same week)', s3.lines === 2 && s3.legend.join() === 'This season,Last season' && /than last season at week 3/.test(s3.cmp), s3);
tap('.tab-bar .tab[onclick*="\'last\'"]'); wait(50);
const s4 = J(`return JSON.stringify({ hero: document.querySelector('.fin-hero__value').textContent, net: FinanceScreen.fmt(__net(GameState.agency.ledgerLast), true), title: document.querySelector('.fin-chart__title').textContent, note: document.querySelector('.fin-chart__foot span').textContent });`);
check('last season: its net and its chart, recorded from the start', s4.hero === s4.net && /^Season \d\d\/\d\d$/.test(s4.title) && /added up/.test(s4.note), s4);
tap('.tab-bar .tab[onclick*="\'all\'"]'); wait(50);
const s5 = J(`return JSON.stringify({ bars: document.querySelectorAll('#finChart path.fin-bar').length, hero: document.querySelector('.fin-hero__value').textContent, net: FinanceScreen.fmt(__net(GameState.agency.ledgerAll), true), modes: !!document.querySelector('.fin-seg') });`);
check('all time: one column a season, the all-time net, no running-total switch', s5.bars === 2 && s5.hero === s5.net && !s5.modes, s5);

// ---------------- a save from before the record ----------------
const o = J(`var A = GameState.agency; delete A.finWeeks; delete A.finWeeksLast; delete A.finSeasons; Agency.clients().forEach(function (p) { delete p.earned; delete p.earnedAll; });
    A.ledger = { 'Wage commission': 400000, 'Office': -2000 }; A.ledgerAll = { 'Wage commission': 9000000, 'Office': -50000 }; GameState.week = 20;
    var s = FinanceScreen.seriesThis(), list = FinanceScreen.seasons();
    return JSON.stringify({ from: s[0].w, first: s[0].cum, n: s.length, earlier: list[0].earlier === true, earlierNet: list[0].net, cols: list.length });`);
check('an older save starts its record in the current week, from the season so far', o.from === 20 && o.first === 398000 && o.n === 1, o);
check('...and All time folds what came before the record into "Earlier"', o.earlier && o.earlierNet === 9000000 - 50000 - 398000 && o.cols === 2, o);
run(`Router.go('agency'); FinanceScreen.state.period = 'season'; Router.go('finance');`); wait(50);
check('...with a note that the record began in week 20', /Recorded from week 20/.test(run(`return document.querySelector('.fin-chart__foot span').textContent;`)));

// ---------------- contracts that end this season ----------------
run(`Agency.clients().forEach(function (p) { if (p.contractUntilSeason === GameState.seasonStartYear) p.contractUntilSeason++; });
    __end = Agency.clients()[0]; __end.contractUntilSeason = GameState.seasonStartYear; __end.earned = {}; __end.earned[GameState.seasonStartYear] = 123456; Router.go('agency');`); wait(50);
run(`Router.go('finance');`); wait(50);
const k = J(`return JSON.stringify({ risk: (document.querySelector('.fin-risk') || {}).textContent || '', ends: document.querySelectorAll('.fin-ends').length, row: (Array.from(document.querySelectorAll('.fin-earner')).filter(function (r) { return r.querySelector('.fin-ends'); })[0] || { textContent: '' }).textContent, name: __end.name });`);
check('a contract that ends this season: the warning names what a week depends on, and his row says when it ends', /depends on one contract that ends this summer/.test(k.risk) && k.ends === 1 && k.row.indexOf(k.name) >= 0 && /Ends \d\d\/\d\d/.test(k.row), k);

// ---------------- texts ----------------
const keys = [...new Set((fs.readFileSync(path.join(__dirname, '..', 'ui/js/screen-finance.js'), 'utf8').match(/'finance\.[a-zA-Z0-9_.]+'/g) || []).map(x => x.slice(1, -1)))].filter(x => !/\.$/.test(x) && !/^finance\.vs(Last|Prev)$/.test(x));
['Up', 'Down', 'AmtUp', 'AmtDown'].forEach(s => keys.push('finance.vsLast' + s, 'finance.vsPrev' + s));
const missing = run(`var keys = ${JSON.stringify(keys)}, out = []; ${JSON.stringify(LANGS)}.forEach(function (l) { keys.forEach(function (k) { var v = I18n.packs[l][k]; if (!v || v.indexOf('\\u2014') >= 0) out.push(l + ':' + k); }); }); return out.join(' ');`);
check('every text of the screen is in all 7 languages (' + keys.length + ' keys), without an em dash', missing === '', missing);
check('every money category has a name in all 7 languages', run(`var miss = []; ${JSON.stringify(LANGS)}.forEach(function (l) { FinanceScreen.ORDER.forEach(function (c) { var k = 'finance.cat.' + c.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); if (!I18n.packs[l][k]) miss.push(l + ':' + k); }); }); return miss.join(' ');`) === '');
const loc = run(`var bad = []; ${JSON.stringify(LANGS)}.forEach(function (l) { I18n.locale = l; ['season', 'last', 'all'].forEach(function (P) { FinanceScreen.state.period = P; Router.go('agency'); Router.go('finance');
    var t = document.querySelector('#screenBody').textContent; if (/\\{[a-z]+\\}|finance\\./.test(t)) bad.push(l + '/' + P); }); }); I18n.locale = 'en'; return bad.join(' ');`);
check('in every language and period: no raw key, no open placeholder', loc === '', loc);

console.log(failed ? '\nFAILED' : '\nAll finance checks passed.');
process.exit(failed ? 1 : 0);
