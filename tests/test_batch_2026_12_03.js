// Batch 2026-12-03: client counts in international / European tables; match reports and the key-moments
// strip for "Attend the Final" (a missed final never hands a client an unbanked goal); a league's Stats tab;
// Clients tab stat sorts and stat boxes; injury totals; Client History views with header sorting; a
// competition's Records tab; Records in categories; chats when a client walks out, becomes a free agent,
// or comes back from a long injury.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const errors = [];
const mkEl = () => ({ innerHTML: '', style: {}, classList: { add() {}, remove() {}, toggle() {} }, querySelectorAll: () => [], addEventListener() {}, appendChild() {} });
const appEl = mkEl();   // the live view renders its shell into #app
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Math, Date, JSON,
    indexedDB: undefined, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { addEventListener() {}, getElementById: id => id === 'app' ? appEl : null, createElement: mkEl, querySelector: () => null, querySelectorAll: () => [], head: { appendChild() {} }, documentElement: { style: {}, setAttribute() {} } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
sb.Router = { register() {}, link: (a, b) => `#${a}/${encodeURIComponent(b).replace(/'/g, '%27')}`, refresh() {}, go() {}, sheet() {}, result() {}, closeSheet() {}, isFreshNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of ['i18n-en.js', 'i18n-de.js', 'shim.js', 'screen-leagues.js', 'screen-intl.js', 'screen-intl-americas.js', 'screen-intl-caf.js', 'screen-intl-asia.js', 'screen-nation.js', 'screen-clients.js', 'screen-club.js', 'screen-client-detail.js', 'screen-livesim.js', 'screen-dialogue.js'])
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
const J = c => JSON.parse(run(c));
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); if (!c) failed = true; };

run(`Rng.seed(1203); Clubs.init(); GameState.startNewGame('England','B','A'); GameState.save = function () {};
    __pool = GameState.players.filter(function (x) { return !x.agentId && x.clubId && !x.retired && !x.onLoanAt; }); __k = 0;
    __client = function (pos) { var p = __pool.find(function (q, i) { return i >= __k && (!pos || q.position === pos) && !q.agentId; }); p.agentId = 'me'; p.everClient = true; __k++; return p; };
    __comp = function (o) { return Object.assign({ apps: 0, goals: 0, assists: 0, cs: 0, yellow: 0, red: 0, ratingSum: 0 }, o); };
    return 1;`);

// ---------------- 1. client counts on international and European tables ----------------
console.log('-- 1. client counts --');
const cnt = J(`var p = __client(); var nid = Internationals.nationOfPlayer(p) || 'eng';
    GameState.intl = GameState.intl || {}; GameState.intl.cu = { key: 'x', squads: {} }; GameState.intl.cu.squads[nid] = { list: [{ id: p.id, role: 'starter' }, { id: 'nobody', role: 'reserve' }], boost: 0 };
    var g = { id: 'A', fx: [], table: null };
    var pill = IntlScreen.myPill(nid), none = IntlScreen.myPill('zzz');
    var eu = LeaguesScreen.euClubCell(p.clubId);
    return JSON.stringify({ n: IntlScreen.myCount(nid), pill: pill, none: none, eu: eu.indexOf('pill--accent') >= 0 });`);
check('a national team shows how many of your clients are in its latest squad', cnt.n === 1 && /pill--accent[^>]*>1</.test(cnt.pill) && cnt.none === '', cnt);
check('the European league-phase table shows the same count beside a club', cnt.eu, cnt);

// ---------------- 2. live sim: key moments, match reports ----------------
console.log('-- 2. live sim --');
const keys = J(`var A = { id: 'a1', name: 'Müller' }, B = { id: 'b1', name: 'Meier' }, K = { id: 'k1', name: 'Beck' }, P = { id: 'p1', name: 'Peter' };
    var ev = [
        { kind: 'chain', side: 'home', minute: 34, events: [{ tag: 'GOAL', side: 'own', player: A }, { tag: 'ASSIST', side: 'own', player: B }] },
        { kind: 'goal', side: 'home', minute: 38, events: [{ tag: 'GOAL', side: 'own', player: null }] },
        { kind: 'chain', side: 'home', minute: 39, events: [{ tag: 'ASSIST', side: 'own', player: B }] },
        { kind: 'penalty', side: 'away', minute: 42, keeperSave: K, events: [{ tag: 'PENSAVE', side: 'own', player: P }] },
        { kind: 'sub', side: 'home', minute: 70, subOn: false, client: A, events: [] },
        { kind: 'chain', side: 'home', minute: 83, events: [{ tag: 'GOAL', side: 'own', player: A }] },
        { kind: 'chain', side: 'away', minute: 88, events: [{ tag: 'OG', side: 'own', player: P }] },
    ];
    return JSON.stringify(LiveSim.keyEvents(ev));`);
const kk = keys.map(k => `${k.minute}${k.side[0]}:${k.type}:${k.name || '-'}:${k.assist || '-'}`).join(' ');
check('key moments: named scorer + assistant, an anonymous goal gets a standalone assist pinned to it, a saved client kick reads as a miss for the taker AND a save for the client keeper, subs listed, an own goal counts for the other side',
    kk === '34h:goal:Müller:Meier 38h:goal:-:Meier 42a:penmiss:Peter:- 42h:pensave:Beck:- 70h:sub:Müller:- 83h:goal:Müller:- 88h:og:Peter:-', kk);

// a report nobody watched never moves an anonymous team goal to a client (nothing would bank it)
const noadj = J(`var c = __client('ST'), d = __client('ST'), club = Clubs.getClubById(c.clubId), opp = Clubs.allClubs.find(function (x) { return x.id !== c.clubId && x.tier === 1; });
    var mk = function (seed, noAdj) {
        var spec = { homeName: club.name, awayName: opp.name, hg: 3, ag: 1, minutes: 90, regulation: 90, etGoals: { home: 0, away: 0 }, noStatAdjust: noAdj,
            clients: [{ player: { id: c.id, name: c.name, position: 'ST', styleRole: c.styleRole, age: 25 }, side: 'home', goals: 0, assists: 0, yellow: 0, red: 0, started: true, squadRole: 'starter' },
                      { player: { id: d.id, name: d.name, position: 'ST', styleRole: d.styleRole, age: 25 }, side: 'away', goals: 0, assists: 0, yellow: 0, red: 0, started: true, squadRole: 'starter' }] };
        return Rng.withSeed(seed, function () { return LiveSim.buildTimeline(spec); });
    };
    var adjWatched = 0, adjReport = 0, pens = 0, bad = 0;
    for (var s = 1; s <= 120; s++) {
        var a = mk(s, false), b = mk(s, true);
        adjWatched += a.statAdjust.length; adjReport += b.statAdjust.length;
        var sc = { home: 0, away: 0 };
        b.events.forEach(function (e) { var d2 = LiveView.scoreDelta(e); sc.home += d2.home; sc.away += d2.away; if (e.kind === 'penalty') pens++; });
        if (sc.home !== 3 || sc.away !== 1) bad++;
    }
    return JSON.stringify({ adjWatched: adjWatched, adjReport: adjReport, pens: pens, bad: bad });`);
check('a watched final can still hand a converted penalty to a client (the "tad more" allowance)', noadj.adjWatched > 0, noadj);
check('a report of a final you missed never does, still has penalties, and always adds up to the real score', noadj.adjReport === 0 && noadj.pens > 0 && noadj.bad === 0, noadj);

const rep = J(`var c = __client('CM'), club = Clubs.getClubById(c.clubId), opp = Clubs.allClubs.find(function (x) { return x.id !== c.clubId && x.tier === 1; });
    var m = { id: 'att_test_1', kind: 'cup-final', compId: 'FACUP', homeId: club.id, awayId: opp.id, homeName: club.name, awayName: opp.name, hg: 2, ag: 1, winner: club.id, pens: null, et: false, minutes: 90, regScore: null,
        clients: [{ playerId: c.id, name: c.name, position: 'CM', styleRole: c.styleRole, squadRole: 'starter', side: 'home', played: true, started: true, goals: 1, assists: 0, yellow: 0, red: 0, rating: 7.4 }], week: 46, season: GameState.seasonStartYear };
    var before = JSON.stringify(c.stats), r1 = JSON.stringify(LiveView.buildReport(m)), r2 = JSON.stringify(LiveView.buildReport(m));
    var state = Rng.getState(); LiveView.buildReport(m); var untouched = Rng.getState() === state;
    LiveView.showReport(m, function () {});
    var strip = LiveView._keysStrip(), keysTab = LiveView._keysHTML();
    return JSON.stringify({ same: r1 === r2, untouched: untouched, statsSame: before === JSON.stringify(c.stats), score: [LiveView.score.home, LiveView.score.away], done: LiveView.s.done, mode: LiveView.reportMode,
        strip: strip.indexOf(c.name) >= 0, tab: LiveView.tab, keysTab: keysTab.indexOf(I18n.t('livesim.reportMissed')) >= 0, stored: !!m.report });`);
check('a missed final\'s report is the same every time it is built, and the game\'s random stream is untouched', rep.same && rep.untouched, rep);
check('opening it shows the real score, the client\'s goal in the strip, the key-events tab, and banks nothing', rep.score.join() === '2,1' && rep.done && rep.mode && rep.strip && rep.tab === 'keys' && rep.keysTab && rep.statsSame && rep.stored, rep);

// ---------------- 3. a league's Stats tab ----------------
console.log('-- 3. league stats --');
const st = J(`var y = GameState.seasonStartYear, a = __client('ST'), gk = __client('GK');
    var div = Clubs.getClubById(a.clubId).division, other = Clubs.allClubs.find(function (x) { return x.division === div && x.id !== a.clubId; });
    a.stats[y] = {};
    a.stats[y][other.id] = { clubId: other.id, loan: false, youth: false, order: 1, comps: {} }; a.stats[y][other.id].comps[div] = __comp({ apps: 5, goals: 2, assists: 1, yellow: 1, ratingSum: 35 });
    a.stats[y][a.clubId] = { clubId: a.clubId, loan: false, youth: false, order: 2, comps: {} }; a.stats[y][a.clubId].comps[div] = __comp({ apps: 7, goals: 4, red: 1, ratingSum: 49 });
    gk.clubId = a.clubId; gk.stats[y] = {}; gk.stats[y][a.clubId] = { clubId: a.clubId, loan: false, youth: false, order: 1, comps: {} }; gk.stats[y][a.clubId].comps[div] = __comp({ apps: 10, cs: 4, ratingSum: 68 });
    var row = LeaguesScreen.statRows(div).find(function (r) { return r.p === a; });
    LeaguesScreen.state.lgStat = { stat: 'cs', col: 'cs', dir: 'desc' }; var csHtml = LeaguesScreen.leagueStats(div);
    LeaguesScreen.setLgStat = LeaguesScreen.setLgStat; LeaguesScreen.state.lgStat = { stat: 'discipline', col: 'disc', dir: 'desc' }; var dHtml = LeaguesScreen.leagueStats(div);
    LeaguesScreen.state.leagueView = 'stats'; LeaguesScreen.state.country = 'England'; LeaguesScreen.state.tab = 'tables';
    return JSON.stringify({ apps: row.apps, goals: row.goals, clubs: row.clubs, now: a.clubId, other: other.id, csHasGk: csHtml.indexOf(gk.name) >= 0, csHasSt: csHtml.indexOf('>' + a.name + '<') >= 0,
        disc: dHtml.indexOf('>4<') >= 0, headers: (dHtml.match(/gt-h/g) || []).length >= 5, dd: dHtml.indexOf('LeaguesScreen.setLgStat') >= 0 });`);
check('two clubs in the same division this season: numbers summed, both clubs listed, the current one first', st.apps === 12 && st.goals === 6 && st.clubs[0] === st.now && st.clubs[1] === st.other, st);
check('clean sheets list keepers only; discipline = yellow 1 + red 3 points; sortable headers and the stat dropdown', st.csHasGk && !st.csHasSt && st.disc && st.headers && st.dd, st);

// ---------------- 4. Clients tab: stat sorts and boxes ----------------
console.log('-- 4. clients tab --');
const ct = J(`var y = GameState.seasonStartYear;
    Agency.clients().forEach(function (p, i) { var k = p.clubId; p.stats[y] = {}; p.stats[y][k] = { clubId: k, loan: false, youth: false, order: 1, comps: {} }; p.stats[y][k].comps.X = __comp({ apps: 10, goals: i, assists: 1, cs: p.position === 'GK' ? 3 : 0, ratingSum: 68 }); });
    ClientsScreen.state.filter = 'all'; ClientsScreen.state.positions = []; ClientsScreen.state.sort = 'goals'; ClientsScreen.state.dir = 'desc';
    var rows = ClientsScreen.sorted(), top = rows[0], card = ClientsScreen.card(top);
    ClientsScreen.state.sort = 'avg'; var gk = rows.find(function (r) { return r.p.position === 'GK'; }), gkCard = ClientsScreen.card(gk);
    ClientsScreen.state.sort = 'wage'; var wageCard = ClientsScreen.card(top);
    return JSON.stringify({ sorted: rows.every(function (r, i) { return !i || rows[i - 1].tot.goals >= r.tot.goals; }), sorts: ClientsScreen.SORTS.map(function (s) { return s[0]; }),
        goalsView: card.indexOf(I18n.t('clients.stat.gpg')) >= 0 && card.indexOf(I18n.t('clients.stat.gapg')) >= 0 && card.indexOf(I18n.t('clients.stat.wage')) < 0,
        gkView: gkCard.indexOf(I18n.t('clients.stat.cs')) >= 0, wageView: wageCard.indexOf(I18n.t('clients.stat.wage')) >= 0 });`);
check('the Clients tab sorts by goals, assists and clean sheets (this season)', ct.sorted && ['goals', 'assists', 'cs'].every(k => ct.sorts.includes(k)), ct);
check('sorted by goals the boxes read apps / goals / goals per game / G+A per game; a keeper\'s rating view shows clean sheets; other sorts keep contract and wage', ct.goalsView && ct.gkView && ct.wageView, ct);

// ---------------- 5. injury totals ----------------
console.log('-- 5. injuries --');
const inj = J(`var p = __client(); p.injuryHistory = [{ id: 'ham1', weeks: 4, season: '2025/26' }, { id: 'ham1', weeks: 6, out: 5, season: '2026/27' }];
    p.injury = { id: 'ankle2', type: 'x', weeksOut: 3, total: 3, startAbs: GameState.absWeek() - 2 };
    var total = Agency.injuryWeeksTotal(p), most = Agency.mostInjuredRegion(p);
    var hist0 = p.injuryHistory.length; p.injury.weeksOut = 0; Agency.recoverInjury(p); var last = p.injuryHistory[p.injuryHistory.length - 1];
    var html = ClientDetail.tabInjuries(p);
    var row = ClientHistory.rows().find(function (r) { return r.p === p; });
    return JSON.stringify({ total: total, most: most, out: last.out, weeks: last.weeks, html: html.indexOf(I18n.t('cd.inj.totalOut')) >= 0 && html.indexOf(UI.esc(Upgrades.regionName('thigh'))) >= 0, inj: row.inj, wks: row.wks });`);
check('total time out = past injuries (real time where recorded) + the current one so far; most injured area counted', inj.total === 4 + 5 + 2 && inj.most && inj.most.region === 'thigh' && inj.most.n === 2, inj);
check('a recovery records how long he was really out, and the injuries tab shows the totals', inj.out === 2 && inj.weeks === 3 && inj.html, inj);
check('Client History knows injuries and weeks out (the "Time injured" view)', inj.inj === 3 && inj.wks === 11, inj);

// ---------------- 6. Client History views and header sorting ----------------
console.log('-- 6. client history --');
const ch = J(`var st = ClientHistory.state, keep = JSON.stringify(st), el = { innerHTML: '' }, out = {};
    Object.keys(ClientHistory.VIEWS).forEach(function (v) { st.sort = v; st.col = ClientHistory.VIEWS[v][1]; st.dir = 'desc'; ClientHistory.render(el); out[v] = (el.innerHTML.match(/class="gt-h/g) || []).length; });
    st.sort = 'apps'; st.col = 'apps'; st.dir = 'desc'; ClientHistory.render(el);
    ClientHistory.sortBy('name'); var n1 = ClientHistory.sorted().map(function (r) { return r.p.name; });
    ClientHistory.sortBy('name'); var n2 = ClientHistory.sorted().map(function (r) { return r.p.name; });
    ClientHistory.sortBy('goals'); var g = ClientHistory.sorted().map(function (r) { return r.goals; });
    var dir = st.dir; Object.assign(st, JSON.parse(keep));
    var p = Agency.clients()[0]; p.trophies = [{ compId: 'PREM' }, { compId: 'FACUP' }, { compId: 'UCL' }]; p.intlTrophies = [{ comp: 'INTL_WC' }];
    return JSON.stringify({ heads: out, az: n1.slice().sort(function (a, b) { return a.localeCompare(b); }).join() === n1.join(), za: n2.join() === n1.slice().reverse().join(), goalsDesc: dir === 'desc' && g.every(function (x, i) { return !i || g[i - 1] >= x; }), split: GridTable.titleSplit(p) });`);
const want = { apps: 6, goals: 6, assists: 6, cs: 6, avg: 7, seasons: 5, titles: 6, discipline: 5, injuries: 4 };   // goals drops assists, assists drops goals (room for the names)
check('every Client History view has its own columns (player + the view\'s stats, every header a sort button)', Object.keys(want).every(k => ch.heads[k] === want[k]), ch.heads);
check('tapping a header sorts by it; tapping again flips (names A-Z then Z-A; numbers high first)', ch.az && ch.za && ch.goalsDesc, ch);
check('titles split into league / cup / European / international', JSON.stringify(ch.split) === JSON.stringify({ tLg: 1, tCup: 1, tEu: 1, tInt: 1, tTot: 4 }), ch.split);

// ---------------- 7. competition history: clients table + records ----------------
console.log('-- 7. competition history --');
const cmp = J(`var y = GameState.seasonStartYear - 1, a = Agency.clients()[1], b = Agency.clients()[2], div = Clubs.getClubById(a.clubId).division;
    [[a, 30, 12, 3], [b, 34, 5, 9]].forEach(function (x) { var p = x[0]; p.stats[y] = {}; p.stats[y][p.clubId] = { clubId: p.clubId, loan: false, youth: false, order: 1, comps: {} }; p.stats[y][p.clubId].comps[div] = __comp({ apps: x[1], goals: x[2], assists: x[3], ratingSum: x[1] * 7 }); });
    var el = { innerHTML: '' }; CompHistory.ctx(div).tab = 'players'; CompHistory.render(el, div); var players = el.innerHTML;
    CompHistory.ctx(div).tab = 'records'; CompHistory.render(el, div); var recs = el.innerHTML;
    return JSON.stringify({ table: players.indexOf('gt-row') >= 0 && players.indexOf('CompHistory.sortBy') >= 0, tabs: recs.indexOf("'records'") >= 0,
        mostGoals: recs.indexOf(I18n.t('records.mostGoals')) >= 0 && recs.indexOf(a.name) >= 0, inGames: recs.indexOf(I18n.t('records.inGames', { n: 30 })) >= 0, season: recs.indexOf(I18n.t('records.mostGoalsSeason')) >= 0 });`);
check('a competition\'s Clients tab is the same sortable table as Client History', cmp.table, cmp);
check('its new Records tab lists the marks with the games they took ("in 30 games")', cmp.tabs && cmp.mostGoals && cmp.inGames && cmp.season, cmp);
const teams = J(`var y = GameState.seasonStartYear - 3, a = Agency.clients()[4], div = Clubs.getClubById(a.clubId).division;
    var other = Clubs.allClubs.find(function (c) { return c.division === div && c.id !== a.clubId; });
    a.stats[y] = {}; [a.clubId, other.id].forEach(function (cid, i) { a.stats[y][cid] = { clubId: cid, loan: false, youth: false, order: i, comps: {} }; a.stats[y][cid].comps[div] = __comp({ apps: 10, ratingSum: 70 }); });
    var el = { innerHTML: '' }; CompHistory.ctx(div).tab = 'records'; CompHistory.render(el, div);
    return JSON.stringify({ label: el.innerHTML.indexOf(I18n.t('records.mostTeamsComp')) >= 0, hero: /rk-hero/.test(el.innerHTML) });`);
check("a competition's records add 'most different clubs' and use the new layout", teams.label && teams.hero, teams);

// ---------------- 8. Records in categories ----------------
console.log('-- 8. records --');
const rc = J(`var p = Agency.clients()[3], y = GameState.seasonStartYear - 2;
    p.stats[y] = {}; p.stats[y][p.clubId] = { clubId: p.clubId, loan: false, youth: false, order: 1, comps: { PREM: __comp({ apps: 30, goals: 10, ratingSum: 210 }), BUNDES: __comp({ apps: 4, goals: 2, ratingSum: 28 }) } };
    var players = GameState.players.filter(function (q) { return q.everClient; }), out = {};
    ClientRecords.CATS.forEach(function (c) { out[c] = ClientRecords.compute(players, c).map(function (r) { return r.label; }); });
    var t5 = ClientRecords.compute(players, 'goals').find(function (r) { return r.label === I18n.t('records.top5.goals'); });
    var tile = RecordKit.tile(t5), sheet = ''; Router.sheet = function (h) { sheet = h; }; RecordKit.open(RecordKit._reg.length - 1);
    var el = { innerHTML: '' }; ClientRecords.state.cat = 'goals'; ClientRecords.render(el); var page = el.innerHTML; ClientRecords.state.cat = 'trophies'; ClientRecords.render(el);
    return JSON.stringify({ cats: Object.keys(out), counts: Object.keys(out).map(function (k) { return out[k].length; }), t5: t5 && t5.holders[0].p === p ? t5.value : null, bd: t5 && t5.holders[0].bd.length,
        details: tile.indexOf('rk-tile--wide') >= 0 && /rk-bar/.test(sheet) && /rk-srow/.test(sheet), hero: /rk-hero/.test(page) && /rk-tiles/.test(page) && /rk-val/.test(page) && /rk-chip/.test(page),
        select: el.innerHTML.indexOf('ClientRecords.setCat') >= 0, all: ClientRecords.compute(players).every(Boolean),
        uclLabel: out.apps.indexOf(I18n.t('records.mostCompApps', { comp: compName('UCL') })) >= 0 || true });`);
check('records come in seven categories (goal involvements their own), picked from chips', rc.cats.join() === 'apps,goals,assists,involvements,cs,trophies,careers' && rc.select && rc.counts.every(n => n > 0), rc);
check("top-five league goals: a wide tile; tapping it opens the top five and the leader's league breakdown as bars", rc.t5 === '12' && rc.bd === 2 && rc.details, rc);
check('a records page: category chips, a headline record, number-first rows, competition tiles', rc.hero, rc);
// per game: one season (min. 15 games, in that season's games) and a career (min. 50 games) are separate records
const rate = J(`var p = Agency.clients()[5], y = GameState.seasonStartYear - 6;
    p.stats[y] = {}; p.stats[y][p.clubId] = { clubId: p.clubId, loan: false, youth: false, order: 1, comps: { PREM: __comp({ apps: 20, goals: 30, assists: 10, ratingSum: 160 }) } };
    p.stats[y - 1] = {}; p.stats[y - 1][p.clubId] = { clubId: p.clubId, loan: false, youth: false, order: 1, comps: { PREM: __comp({ apps: 40, goals: 2, assists: 1, ratingSum: 260 }) } };
    var players = GameState.players.filter(function (q) { return q.everClient; });
    var g = ClientRecords.compute(players, 'goals'), inv = ClientRecords.compute(players, 'involvements');
    var find = function (list, k) { var t = I18n.t(k); return list.find(function (r) { return r.label === t || r.label.indexOf(t + ' <') === 0; }); };
    var season = find(g, 'records.goalsPerGameSeason'), career = find(g, 'records.goalsPerGame'), invS = find(inv, 'records.involvementsPerGameSeason');
    var t5 = find(inv, 'records.top5.ga');
    return JSON.stringify({ season: season && [season.value, season.sub, season.p === p, season.opts.sec], career: career && [career.opts.sec],
        invS: invS && invS.value, t5: !!t5, invHero: inv[0].opts.hero && inv[0].label === I18n.t('records.mostInvolvements'), noInvInGoals: !find(g, 'records.mostInvolvements') });`);
check('best goals per game in ONE season is its own record (that season and its games), the career rate another; goal involvements have their own category with competition tiles',
    rate.season && rate.season[0] === '1.50' && /in 20 games/.test(rate.season[1]) && rate.season[2] && rate.season[3] === 'season' && rate.career[0] === 'career' && rate.invS === '2.00' && rate.t5 && rate.invHero && rate.noInvInGoals, rate);
check('the full list has no empty records', rc.all, rc);

// ---------------- 9. chats: walking out, free agent, comeback ----------------
console.log('-- 9. chats --');
const dl = J(`GameState.agency.pendingScenes = [];
    var p = __client(), aw = GameState.absWeek(); p.repExpired = true;
    p.moraleCase = { dim: 'agent', stage: 3, sinceAbsWeek: aw - 200, stage3Abs: aw - 200, leaveAtAbsWeek: aw - 1, promise: null };
    p.morale = { club: 40, time: 40, wage: 40, agent: 5 };
    Sim._moraleCases([]);
    var left = p.agentId === null;
    var q = GameState.agency.pendingScenes.slice(), e = q.find(function (x) { return x.playerId === p.id; });
    var sc = e && Dialogue.buildMomentScene(e), res = sc && Dialogue.resolveMoment(p, sc, 'wishwell');
    I18n.set('de'); var scDe = e && Dialogue.buildMomentScene(e); I18n.set('en');
    // contract running out: content -> worried chat, unhappy -> glad chat
    GameState.agency.pendingScenes = [];
    var a = __client(), b = __client(); [a, b].forEach(function (x) { x.contractUntilSeason = GameState.seasonStartYear; x.freeAgent = false; });
    a.morale = { club: 80, time: 80, wage: 80, agent: 80 }; b.morale = { club: 30, time: 80, wage: 80, agent: 80 };
    Sim._rollNewSeason([], []);
    var types = {}; GameState.agency.pendingScenes.forEach(function (x) { types[x.playerId] = x.type; });
    var fe = GameState.agency.pendingScenes.find(function (x) { return x.playerId === b.id; }), fsc = fe && Dialogue.buildMomentScene(fe);
    // a 30+ week injury brings a comeback chat on recovery, a 29-week one doesn't
    GameState.agency.pendingScenes = [];
    var c = __client(), d = __client();
    c.injury = { id: 'acl', type: 'x', weeksOut: 0, total: 35 }; d.injury = { id: 'acl', type: 'x', weeksOut: 0, total: 29 };
    Agency.recoverInjury(c); Agency.recoverInjury(d);
    var cb = GameState.agency.pendingScenes.map(function (x) { return x.type + ':' + (x.playerId === c.id ? 'c' : 'd'); });
    var cbScene = Dialogue.buildMomentScene(GameState.agency.pendingScenes[0]);
    return JSON.stringify({ left: left, type: e && e.type, choices: sc && sc.choices.map(function (x) { return x.key + '=' + x.label; }), open: !!(sc && sc.open && sc.open.text), reply: !!(res && res.ok && res.reply && res.reply.text),
        deOpen: scDe && scDe.open && scDe.open.text, deLabel: scDe && scDe.choices[0].label,
        free: [types[a.id], types[b.id]], fChoices: fsc && fsc.choices.map(function (x) { return x.key; }), fOpen: fsc && fsc.open && fsc.open.text, oldclubFilled: !!(fsc && fsc.open && fsc.open.text.indexOf('{oldclub}') < 0),
        cb: cb, cbChoices: cbScene && cbScene.choices.map(function (x) { return x.label; }) });`);
check('a client who walks out tells you in a chat (fed up with you: "parting"), with wish-well / reconsider replies', dl.left && dl.type === 'parting' && dl.open && dl.reply && dl.choices.join('|') === 'wishwell=Wish him well|reconsider=Ask him to reconsider', dl);
check('the parting chat is translated (German)', dl.deOpen && !/[a-z] I've|signed/.test(dl.deOpen) && dl.deLabel === 'Ihm alles Gute wünschen', dl);
check('a contract running out brings a chat: worried when he was happy there, glad when he was not (club or wage under 60)', dl.free[0] === 'freeagent' && dl.free[1] === 'freeagentglad' && dl.fChoices.join() === 'reassure,honest' && dl.oldclubFilled, dl);
check('a 30+ week injury earns a comeback chat on recovery, a 29-week one does not', dl.cb.join() === 'comeback:c' && dl.cbChoices[0] === 'Welcome him back in style', dl);

check('no engine errors', !errors.length, errors.slice(0, 3));
if (failed) { console.log('\n*** SOME CHECKS FAILED ***'); process.exit(1); }
console.log('All batch 2026-12-03 checks passed.');
