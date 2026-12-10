// The records of the international tournaments and the UEFA club competitions (js/intl-records-data.js
// from international_records.xlsx, read by js/league-records.js): the same rules as the league records
// (broken by a current client, +1 reputation collected once), counted from the player's international
// record for a national-team competition (a "season" record = one edition, qualifiers never count) and
// from his club seasons for UCL / UEL / UECL. Shown in each competition's Achievements tab
// (Competitions > International, Competitions > Europe) and in the Badges screen.
const vm = require('vm'), fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const errors = [];
const store = {};
const mkEl = () => ({ innerHTML: '', style: {}, querySelectorAll: () => [], addEventListener() {} });
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) }, setTimeout: () => 0, clearTimeout() {}, Math, Date, JSON,
    indexedDB: undefined,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: { addEventListener() {}, getElementById: () => null, createElement: mkEl, querySelector: () => null, documentElement: { style: {}, setAttribute() {} },
        head: { appendChild() {} }, body: { appendChild() {} } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
sb.Router = { register() {}, link: (a, b) => `#${a}/${b}`, refresh() {}, go(h) { sb.location.hash = h; }, sheet() {}, result() {}, closeSheet() {}, isFreshNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of ['i18n-en.js', 'shim.js', 'prefs.js', 'monetization.js', 'ads.js', 'screen-leagues.js', 'screen-intl.js', 'screen-intl-americas.js', 'screen-intl-caf.js', 'screen-intl-asia.js', 'screen-nation.js', 'screen-clients.js', 'screen-start.js', 'screen-badges.js'])
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x && !c ? '   ' + x : '')); if (!c) failed = true; };

// ---------------- data ----------------
const data = JSON.parse(run(`return JSON.stringify({ comps: Object.keys(INTL_RECORDS_DATA), bad: Object.keys(INTL_RECORDS_DATA).filter(function (c) { return !COMPETITIONS[c]; }),
    incomplete: Object.keys(INTL_RECORDS_DATA).filter(function (c) { return LEAGUE_RECORDS_ORDER.some(function (k) { return !(INTL_RECORDS_DATA[c][k] > 0); }); }),
    wc: INTL_RECORDS_DATA.INTL_WC, ucl: INTL_RECORDS_DATA.UCL, all: LeagueRecords.divisions().length });`));
check('12 competitions (9 national-team, 3 UEFA club), each a competition of the game, each with all 8 records', data.comps.length === 12 && !data.bad.length && !data.incomplete.length, JSON.stringify(data));
check('values follow the workbook (World Cup goals 22, one-tournament goals 13; UCL appearances 183)', data.wc.goals === 22 && data.wc.goalsSeason === 13 && data.ucl.apps === 183, JSON.stringify(data));
check('the records engine reads leagues, competitions and national teams as one table (21 + 12 + 218)', data.all === 251, data.all);
const src = fs.readFileSync(root + 'js/intl-records-data.js', 'utf8');
check('the shipped data carries numbers only: no holder names', !/Messi|Mbapp|Ronaldo|Fontaine|Pele|Donovan|Neuer/.test(src));
{
    const out = cp.execFileSync(process.execPath, [root + 'scripts/parse-intl-records-xlsx.mjs'], { encoding: 'utf8' });
    check('the parser reproduces the committed data file from international_records.xlsx, 0 warnings, 0 placeholders', fs.readFileSync(root + 'js/intl-records-data.js', 'utf8') === src && /0 warning\(s\)/.test(out) && /\(0 invented placeholders\)/.test(out), out);
}

// ---------------- engine ----------------
run(`Rng.seed(71); Clubs.init(); GameState.startNewGame('England','IR','A'); GameState.save = function () {}; Monetization.DEV_UNLOCK_ALL = false;
    __pool = GameState.players.filter(function (x) { return !x.agentId && x.clubId && !x.retired; }); __k = 0;
    __client = function () { var p = __pool[__k++]; p.agentId = 'me'; p.everClient = true; p.morale = PlayerGen.freshMorale(); return p; };
    __intl = function (p, y, comp, f) { p.intlStats = p.intlStats || {}; var s = p.intlStats[y] || (p.intlStats[y] = {}); s[comp] = Object.assign({ apps: 0, goals: 0, assists: 0, cs: 0, yellow: 0, red: 0, ratingSum: 0 }, f); };`);

const i1 = JSON.parse(run(`var p = __client(), Y = GameState.seasonStartYear;
    __intl(p, Y - 4, 'INTL_WC', { apps: 7, goals: 10 });
    __intl(p, Y, 'INTL_WC', { apps: 7, goals: 12 });              // 22 in all: equals the record
    __intl(p, Y, 'INTL_QUAL', { apps: 10, goals: 15 });           // qualifiers never count
    p.intlTrophies = [{ comp: 'INTL_WC', year: Y, nation: 'fra', season: Y - 1 }, { comp: 'INTL_EURO', year: Y + 1, nation: 'fra', season: Y }];
    var t = LeagueRecords.tally(p, 'INTL_WC'), n0 = LeagueRecords.refresh().filter(function (x) { return x.div === 'INTL_WC'; }).length;
    __intl(p, Y, 'INTL_WC', { apps: 7, goals: 14 });              // 24 in all, 14 in one tournament: both broken
    var mails0 = GameState.inbox.length, newly = LeagueRecords.refresh().filter(function (x) { return x.div === 'INTL_WC'; });
    LeagueRecords.announce(newly, []);
    return JSON.stringify({ t: [t.apps, t.goals, t.goalsSeason, t.seasonYear.goalsSeason, t.titles], Y: Y, n0: n0, newly: newly.map(function (x) { return x.key; }).sort(),
        body: GameState.inbox[0] && GameState.inbox[0].body, mails: GameState.inbox.length - mails0, rec: LeagueRecords.record('INTL_WC', 'goalsSeason') });`));
check('a national-team competition counts his international record: every World Cup adds up, the best one is the one-tournament mark, titles from his international honours', i1.t.join() === `14,22,12,${i1.Y},1`, JSON.stringify(i1.t));
check('qualifiers never count, and equalling a record does not break it', i1.n0 === 0, JSON.stringify(i1));
check('going past breaks both the career and the one-tournament record', i1.newly.join() === 'goals,goalsSeason' && i1.rec.v === 14 && i1.rec.client && i1.rec.real === 13, JSON.stringify(i1));
check("the mail names the tournament record and points to the competition's Achievements tab", i1.mails === 2 && /Goals in one tournament|Goals/.test(i1.body) && /competition's Achievements tab/.test(i1.body), i1.body);

const i2 = JSON.parse(run(`var p = __client(), Y = GameState.seasonStartYear;
    for (var i = 0; i < 4; i++) { var c = statBucket(p, Y - i, p.clubId, false, false, 'UCL'); c.apps = 13; c.goals = 18; }
    p.trophies.push({ year: Y, compId: 'UCL', clubId: p.clubId });
    var t = LeagueRecords.tally(p, 'UCL'); var newly = LeagueRecords.refresh().filter(function (x) { return x.div === 'UCL'; }).map(function (x) { return x.key; });
    return JSON.stringify({ t: [t.apps, t.goals, t.goalsSeason, t.titles], newly: newly });`));
check('a club competition (UCL) counts his club seasons, like a league: 18 goals in a season beat the 17', i2.t.join() === '52,72,18,1' && i2.newly.join() === 'goalsSeason', JSON.stringify(i2));

const i3 = JSON.parse(run(`var a = GameState.agency, lim = Agency.repLimit(); a.reputation = lim - 3; a.prestige = 0;
    var r = LeagueRecords.collect('INTL_WC', 'goals'), rep = a.reputation, again = LeagueRecords.collect('INTL_WC', 'goals').ok;
    return JSON.stringify({ ok: r.ok, gain: Math.round((rep - (lim - 3)) * 10) / 10, again: again, claim: LeagueRecords.claimable('INTL_WC'),
        labels: [LeagueRecords.typeKey('INTL_WC', 'goalsSeason'), LeagueRecords.typeKey('INTL_WC', 'titles'), LeagueRecords.typeKey('PREM', 'titles'), LeagueRecords.typeKey('UCL', 'goalsSeason'), LeagueRecords.seasonGroupKey('INTL_EURO'), LeagueRecords.seasonGroupKey('UCL')] });`));
check('collecting pays +1 reputation once', i3.ok && i3.gain === 1 && !i3.again && i3.claim.join() === 'INTL_WC:goalsSeason', JSON.stringify(i3));
check('labels: a tournament\'s single-season records read "in one tournament", a competition\'s titles "Titles", a league\'s "League titles"',
    i3.labels.join() === 'lr.type.goalsEdition,lr.type.titlesComp,lr.type.titles,lr.type.goalsSeason,lr.grp.edition,lr.grp.season', JSON.stringify(i3.labels));
const i4 = JSON.parse(run(`var ok = LeagueRecords.setRecordHolder('INTL_WC:apps', 'A, B, C'), rec = LeagueRecords.record('INTL_WC', 'apps');
    var bad = LeagueRecords.setRecordHolder('INTL_QUAL:apps', 'X');
    return JSON.stringify({ ok: ok, name: rec.name, bad: bad });`));
check('an imported names pack can name the real holder (record:INTL_WC:apps); a competition without records takes none', i4.ok && i4.name === 'A, B, C' && !i4.bad, JSON.stringify(i4));

// ---------------- screens ----------------
const s1 = JSON.parse(run(`var wc = LeaguesScreen.leagueRecords('INTL_WC'), ucl = LeaguesScreen.leagueRecords('UCL');
    LeaguesScreen.state.euComp = 'UCL'; var tabs = LeaguesScreen.euTabs({}).map(function (t) { return t[0]; });
    LeaguesScreen.state.euComp = 'UEL'; var uel = LeaguesScreen.euTabs({ table: [] }).map(function (t) { return t[0]; });
    var ed = { code: 'INTL_WC', E: { year: 2029, type: 'WORLD_CUP', tour: { size: 48, hosts: [], groups: [], ko: {} } } };
    var views = IntlScreen.views('INTL_WC', ed).map(function (v) { return v[0]; }), nl = IntlScreen.views('INTL_ANL', { E: { caf: { anl: { zones: [] } } } }).map(function (v) { return v[0]; });
    return JSON.stringify({ wc: { edition: /In one tournament/.test(wc), intro: /this competition/.test(wc), hint: /Qualifiers do not count/.test(wc), titles: />Titles</.test(wc), held: /Held by/.test(wc), collected: /Collected/.test(wc) },
        ucl: { season: /In one season/.test(ucl), hint: /in this competition/.test(ucl), titles: />Titles</.test(ucl) }, tabs: tabs, uel: uel, views: views, anl: nl });`));
check("the World Cup's Achievements tab: its records in one tournament, the competition texts, a client's record collected", Object.values(s1.wc).every(Boolean), JSON.stringify(s1.wc));
check('UCL / UEL / UECL have an Achievements tab in Competitions > Europe, at every stage', s1.ucl.season && s1.ucl.hint && s1.ucl.titles && s1.tabs.includes('ach') && s1.uel.includes('ach'), JSON.stringify(s1));
check('in International the Achievements tab is there only for a competition in the records file (World Cup yes, African Nations Series no)', s1.views.includes('ach') && !s1.anl.includes('ach'), JSON.stringify(s1));
const b1 = JSON.parse(run(`LeagueRecords.syncLedger(); var L = AchLedger.all(); BadgesScreen._tab = 'records'; var main = BadgesScreen._main(L), div = BadgesScreen._divView('INTL_WC', L);
    var T = Badges.totals(L);
    return JSON.stringify({ ledger: !!L['lr:INTL_WC:goals'] && !!L['lr:UCL:goalsSeason'], europe: /European/.test(main) && /openDiv\\('UCL'\\)/.test(main), intl: /openDiv\\('INTL_EURO'\\)/.test(main),
        note: /no badge yet/.test(main), div: /In one tournament/.test(div), total: T.recordsTotal, badge: Badges.progress('EN', L).records.total });`));
check('a broken competition record reaches the all-time ledger; the Badges Records tab lists the European and international competitions after the leagues', b1.ledger && b1.europe && b1.intl && b1.note && b1.div, JSON.stringify(b1));
check('they count in the records total (264, plus the 1724 national team records) but in no country badge (England = its league records + its national team)', b1.total === 264 + 1724 && b1.badge === 40, JSON.stringify(b1));

check('no errors logged', errors.length === 0, errors.slice(0, 3).join(' | '));
if (failed) { console.log('\nSome international-record checks FAILED.'); process.exit(1); }
console.log('\nAll international-record checks passed.');
