// National team records (js/nt-records-data.js from national_team_records.xlsx, read by
// js/league-records.js as NT_<nation> divisions): the real-life records of every national team, broken
// by a current client who plays for it, +1 reputation collected once, shown in the Achievements tab
// of the Nation screen. The nine badge countries' national team records are part of their badges
// (js/badges.js), and a badge earned before they were added stays earned (b:<code> in the ledger).
const vm = require('vm'), fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const LOCS = ['en', 'de', 'es', 'fr', 'it', 'nl', 'pt'];
const errors = [];
const store = {};
const mkEl = () => ({ innerHTML: '', style: {}, querySelectorAll: () => [], addEventListener() {} });
const els = {};
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) }, setTimeout: () => 0, clearTimeout() {}, Math, Date, JSON,
    indexedDB: undefined,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: { addEventListener() {}, getElementById: id => els[id] || null, createElement: mkEl, querySelector: () => null, querySelectorAll: () => [], documentElement: { style: {}, setAttribute() {} },
        head: { appendChild() {} }, body: { appendChild() {} } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
let refreshes = 0;
sb.Router = { register() {}, link: (a, b) => `#${a}/${b}`, refresh() { refreshes++; }, go(h) { sb.location.hash = h; }, sheet() {}, result() {}, closeSheet() {}, isFreshNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of ['i18n-en.js', 'i18n-de.js', 'shim.js', 'prefs.js', 'monetization.js', 'ads.js', 'screen-leagues.js', 'screen-intl.js', 'screen-intl-americas.js', 'screen-intl-caf.js', 'screen-intl-asia.js', 'screen-nation.js', 'screen-clients.js', 'screen-start.js', 'screen-badges.js'])
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
const J = c => JSON.parse(run(c));
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 700) : '')); if (!c) failed = true; };

// ---------------- 1. the parser and its output ----------------
console.log('-- 1. data --');
const src = fs.readFileSync(root + 'js/nt-records-data.js', 'utf8');
const pack = path.join(os.tmpdir(), 'nt-records-pack-' + process.pid + '.json');
let out = '';
try {
    out = cp.execFileSync(process.execPath, [root + 'scripts/parse-nt-records-xlsx.mjs', '--pack', pack], { encoding: 'utf8' });
} catch (e) { out = String(e.stdout || e.message); }
const holders = fs.existsSync(pack) ? JSON.parse(fs.readFileSync(pack, 'utf8')) : {};
try { fs.unlinkSync(pack); } catch (e) { /* gone */ }
check('the parser reproduces the committed data file from national_team_records.xlsx, 0 warnings, 20 gaps reported',
    fs.readFileSync(root + 'js/nt-records-data.js', 'utf8') === src && /0 warning\(s\)/.test(out) && /20 gaps skipped/.test(out) && (out.match(/WARN gap, no record/g) || []).length === 20, out.slice(0, 400));
const d = J(`var D = NT_RECORDS_DATA, ids = Object.keys(D), order = NT_RECORDS_ORDER, n = 0, zero = 0, bad = [];
    ids.forEach(function (id) { Object.keys(D[id]).forEach(function (k) { n++; if (D[id][k] === 0) zero++; if (order.indexOf(k) < 0 || !(D[id][k] >= 0)) bad.push(id + ':' + k); }); });
    return JSON.stringify({ n: ids.length, recs: n, zero: zero, bad: bad, order: order, unknown: ids.filter(function (id) { return !NATIONS_BY_ID[id.slice(3)]; }),
        full: ids.filter(function (id) { return Object.keys(D[id]).length === 8; }).length, ger: D.NT_ger, wal: D.NT_wal, ncl: D.NT_ncl, all: LeagueRecords.divisions().length });`);
check('218 nations, every one a nation of the game (NT_<id>)', d.n === 218 && !d.unknown.length, d.unknown);
check('1724 records: 8 for each nation minus the 20 gaps, every key one of the eight', d.recs === 218 * 8 - 20 && !d.bad.length && d.order.join() === 'caps,goals,assists,titles,wcGoals,wcAssists,contGoals,contAssists', d);
check('"Never played" and "No title" ship as 0 (Wales: no title; New Caledonia: never at the finals)', d.wal.titles === 0 && d.ncl.wcGoals === 0 && d.ncl.wcAssists === 0 && d.zero > 300, d);
check('a gap is left out, not invented (Wales has no World Cup assists record; the 20 gaps fall on 15 nations)', !('wcAssists' in d.wal) && 'wcGoals' in d.wal && d.full === 218 - 15, { wal: d.wal, full: d.full });
check('values follow the workbook (Germany: 150 caps, 71 goals, 16 World Cup goals)', d.ger.caps === 150 && d.ger.goals === 71 && d.ger.wcGoals === 16, d.ger);
const names = Object.values(holders).flatMap(h => String(h).split(/\s*,\s*/)).filter(n => n.length > 3);
check('--pack writes the real holders (record:NT_ger:caps), only for a record above 0', !!holders['record:NT_ger:caps'] && !holders['record:NT_ncl:wcGoals'] && Object.keys(holders).every(k => /^record:NT_[a-z-]+:[a-zA-Z]+$/.test(k)), Object.keys(holders).slice(0, 5));
check('no holder name in the shipped file', names.length > 500 && !names.some(n => src.includes(n)), names.filter(n => src.includes(n)).slice(0, 5));
check('the data file is in both load lists, before the records engine', /'nt-records-data\.js', 'league-records\.js'/.test(build)
    && /nt-records-data\.js"><\/script>\s*<script src="\.\.\/js\/league-records\.js/.test(fs.readFileSync(root + 'ui/index.html', 'utf8')));

// ---------------- 2./3. the tally ----------------
console.log('\n-- 2. tally --');
run(`Rng.seed(81); Clubs.init(); GameState.startNewGame('Germany', 'NT', 'A'); GameState.save = function () {}; Monetization.DEV_UNLOCK_ALL = false;
    __pool = GameState.players.filter(function (x) { return !x.agentId && x.clubId && !x.retired; }); __k = 0;
    __client = function (nation) { var p = __pool[__k++]; p.agentId = 'me'; p.everClient = true; p.morale = PlayerGen.freshMorale(); p.intlStats = {}; p.intlTrophies = [];
        p.intlNation = null; p._intlPrior = null; p.nationality = NATIONS_BY_ID[nation].nationality; return p; };
    __intl = function (p, y, comp, f) { var s = p.intlStats[y] || (p.intlStats[y] = {}); s[comp] = Object.assign({ apps: 0, goals: 0, assists: 0, cs: 0, yellow: 0, red: 0, ratingSum: 0 }, f); };
    __Y = GameState.seasonStartYear; return 1;`);
const t1 = J(`var p = __client('ger');
    __intl(p, __Y - 1, 'INTL_FRIENDLY', { apps: 5, goals: 2, assists: 1 });
    __intl(p, __Y - 1, 'INTL_QUAL', { apps: 4, goals: 3 });
    __intl(p, __Y, 'INTL_WC', { apps: 6, goals: 4, assists: 2 });
    __intl(p, __Y, 'INTL_EURO', { apps: 5, goals: 2, assists: 3 });
    __intl(p, __Y, 'INTL_NL', { apps: 4, goals: 3, assists: 1 });
    __intl(p, __Y, 'INTL_WCPO', { apps: 2, goals: 1 });
    p.intlTrophies = [{ comp: 'INTL_WC', year: __Y, nation: 'ger' }, { comp: 'INTL_NL', year: __Y, nation: 'ger' }, { comp: 'INTL_EURO', year: __Y, nation: 'fra' }];
    p._intlPrior = 120;
    var t = LeagueRecords.tally(p, 'NT_ger'), other = LeagueRecords.tally(p, 'NT_fra');
    var caf = __client('sen'); caf.intlNation = 'sen';
    __intl(caf, __Y, 'INTL_EURO', { apps: 3, goals: 5, assists: 2 }); __intl(caf, __Y, 'INTL_AFCON', { apps: 6, goals: 2, assists: 1 }); __intl(caf, __Y, 'INTL_ANL', { apps: 4, goals: 3 });
    var c = LeagueRecords.tally(caf, 'NT_sen');
    return JSON.stringify({ t: t, other: other, c: c, nation: LeagueRecords.nationFor(p), cup: [LeagueRecords.contCupOf('ger'), LeagueRecords.contCupOf('sen'), LeagueRecords.contCupOf('bra'), LeagueRecords.contCupOf('usa'), LeagueRecords.contCupOf('jpn'), LeagueRecords.contCupOf('nzl')] });`);
check('caps, goals and assists add up every competition, friendlies, qualifiers and the Nations League included (26, 15, 7)', t1.t.caps === 26 && t1.t.goals === 15 && t1.t.assists === 7, t1.t);
check('World Cup records count the finals only (not its qualifiers or play-offs)', t1.t.wcGoals === 4 && t1.t.wcAssists === 2, t1.t);
check('continental cup records count the confederation\'s final tournament only (EURO for a UEFA client; his Nations League goals count for goals but not here)', t1.t.contGoals === 2 && t1.t.contAssists === 3, t1.t);
check('titles: every international title he won with this nation, not one won with another', t1.t.titles === 2, t1.t);
check('the estimate of his caps before he was yours is ignored', t1.t.caps === 26, t1.t);
check('a CAF client: the African Nations Cup counts, his EURO numbers and the African Nations Series do not', t1.c.contGoals === 2 && t1.c.contAssists === 1 && t1.c.goals === 10, t1.c);
check('each confederation has its own final tournament', t1.cup.join() === 'INTL_EURO,INTL_AFCON,INTL_COPA,INTL_GOLD,INTL_AC,INTL_ONC', t1.cup);
check('a client of another nation never touches NT_fra: all zeros', Object.keys(t1.other).filter(k => k !== 'seasonYear').every(k => t1.other[k] === 0) && t1.nation === 'ger', t1.other);
const t2 = J(`var p = __client('fra'); p.intlNation = 'fra'; __intl(p, __Y, 'INTL_WC', { apps: 7, goals: 30, assists: 20 });
    var ger = LeagueRecords.tally(p, 'NT_ger'), best = LeagueRecords.best('NT_ger');
    var q = __client('ger'); q.intlNation = 'fra';   // he has played for France: his record is France's, whatever his nationality says
    var by = LeagueRecords.nationFor(q);
    return JSON.stringify({ ger: ger.goals + ger.wcGoals + ger.caps, bestIds: Object.keys(best).map(function (k) { return best[k].p.id; }), fid: p.id, by: by });`);
check('a French client never counts for Germany, and is nobody\'s best for NT_ger', t2.ger === 0 && !t2.bestIds.includes(t2.fid), t2);
check('the nation he has played for decides, then his nationality', t2.by === 'fra', t2);

// ---------------- 4. a zero record, rewards ----------------
console.log('\n-- 4. breaking --');
const r1 = J(`GameState.players.forEach(function (x) { if (x.agentId === 'me') { x.agentId = null; } });
    var a = __client('ncl'), b = __client('ncl'); a.intlNation = 'ncl'; b.intlNation = 'ncl';
    var A = GameState.agency, lim = Agency.repLimit(); A.reputation = lim - 5;
    var before = LeagueRecords.refresh().filter(function (n) { return n.div === 'NT_ncl'; }).length;   // nothing yet
    __intl(a, __Y, 'INTL_WC', { apps: 3, goals: 1 });
    var n1 = LeagueRecords.refresh().filter(function (n) { return n.div === 'NT_ncl'; });
    var mails = GameState.inbox.length; LeagueRecords.announce(n1, []); var mail = GameState.inbox[0];
    var rep0 = A.reputation, c1 = LeagueRecords.collect('NT_ncl', 'wcGoals'), rep1 = A.reputation;
    __intl(b, __Y, 'INTL_WC', { apps: 3, goals: 2 });
    var n2 = LeagueRecords.refresh().filter(function (n) { return n.div === 'NT_ncl' && n.key === 'wcGoals'; });
    var c2 = LeagueRecords.collect('NT_ncl', 'wcGoals'), rep2 = A.reputation;
    return JSON.stringify({ before: before, n1: n1.map(function (n) { return n.key + ':' + n.first + ':' + n.target + '>' + n.v; }), mail: mail.body, subj: mail.subject, nm: GameState.inbox.length - mails,
        gain1: Math.round((rep1 - rep0) * 10) / 10, c1: c1.ok, n2: n2.map(function (n) { return n.first + ':' + n.v; }), c2: c2.ok, gain2: Math.round((rep2 - rep1) * 10) / 10,
        rec: LeagueRecords.record('NT_ncl', 'wcGoals'), counts: LeagueRecords.counts('NT_ncl') });`);
check('a 0 record is not broken by doing nothing', r1.before === 0, r1);
check('the first World Cup goal breaks it (0 -> 1)', r1.n1.join() === 'wcGoals:true:0>1', r1.n1);
check('the mail is the national team one, pointing to the Nation screen', r1.nm === 1 && /national team record/.test(r1.mail) && /New Caledonia/.test(r1.mail) && /World Nations Cup goals/.test(r1.mail) && /national team's page/.test(r1.mail), r1.mail);
check('collecting it pays +1 reputation once', r1.c1 && r1.gain1 === 1, r1);
check('another client taking it over is news, but pays nothing more', r1.n2.join() === 'false:2' && !r1.c2 && r1.gain2 === 0 && r1.rec.v === 2 && r1.rec.real === 0, r1);
check('the nation counts 7 records (its gap left out)', r1.counts.total === 7, r1.counts);

// ---------------- 5. the weekly cost ----------------
console.log('\n-- 5. performance --');
const p5 = J(`GameState.players.forEach(function (x) { if (x.agentId === 'me') x.agentId = null; });
    var cl = ['ger', 'fra', 'bra', 'jpn', 'ger', 'sen'].map(function (n) { var p = __client(n); p.intlNation = n; return p; });
    var none = __client('ger'); none.nationality = 'Atlantis'; none.intlNation = null;   // no national team at all
    var calls = [], orig = LeagueRecords.tally;
    LeagueRecords.tally = function (p, div) { if (/^NT_/.test(div)) calls.push(p.id + '|' + div); return orig.apply(LeagueRecords, arguments); };
    try { LeagueRecords.refresh(); LeagueRecords.best('NT_ger'); } finally { LeagueRecords.tally = orig; }
    var refreshCalls = calls.slice(0, calls.length), wrong = refreshCalls.filter(function (c) { var p = GameState.getPlayer(c.split('|')[0]); return 'NT_' + LeagueRecords.nationFor(p) !== c.split('|')[1]; });
    return JSON.stringify({ calls: calls.length, wrong: wrong, clients: Agency.clients().length });`);
check('the weekly check looks at each client\'s own national team only (6 clients with a nation + best() on NT_ger for its 2: 8 calls, not 218 x 7)', p5.calls === 8 && !p5.wrong.length, p5);

// ---------------- 6. badges ----------------
console.log('\n-- 6. badges --');
const b6 = J(`localStorage.removeItem('fa_prefs'); Prefs._cache = null;
    var ger = Badges.recordsOf('Germany'), old = Badges.recordsOf('Germany', true), nt = ger.filter(function (id) { return id.indexOf('NT_ger:') === 0; });
    var L = {}; old.forEach(function (id) { L['lr:' + id] = 1; }); Badges.titlesOf('Germany').forEach(function (id) { L['t:' + id] = 1; });
    var withoutNt = Badges.progress('DE', L).done;
    var L2 = JSON.parse(JSON.stringify(L)); nt.forEach(function (id) { L2['lr:' + id] = 1; });
    var withNt = Badges.progress('DE', L2).done;
    // a device whose ledger completed Germany before the update: the one-time check keeps it
    AchLedger.addAll(Object.keys(L), 'Old save');
    var kept = Badges.keepEarned(), mark = Prefs.get(Badges.KEEP_MARK, false), pg = Badges.progress('DE');
    // after that, completing another country under the old rules alone no longer earns it
    var NL = []; Badges.recordsOf('Netherlands', true).forEach(function (id) { NL.push('lr:' + id); }); Badges.titlesOf('Netherlands').forEach(function (id) { NL.push('t:' + id); });
    AchLedger.addAll(NL, 'Later'); var again = Badges.keepEarned(), nl = Badges.progress('NL');
    // and completing it in full writes its b: entry, so it can never be taken away either
    var ntNl = Badges.recordsOf('Netherlands').filter(function (id) { return id.indexOf('NT_ned:') === 0; }).map(function (id) { return 'lr:' + id; });
    AchLedger.addAll(ntNl, 'Later'); var wrote = Badges.recordEarned('Later'), nlFull = AchLedger.has('b:NL');
    var T = Badges.totals();
    return JSON.stringify({ ger: ger.length, old: old.length, nt: nt, withoutNt: withoutNt, withNt: withNt, kept: kept, mark: mark, de: { done: pg.done, kept: pg.kept, have: pg.have, total: pg.total },
        again: again, nl: { done: nl.done, kept: nl.kept }, wrote: wrote, nlFull: nlFull, unlocked: Badges.unlocked(), T: T });`);
check('recordsOf(Germany) = its league records + the 8 of NT_ger', b6.ger === b6.old + 8 && b6.nt.join() === ['caps', 'goals', 'assists', 'titles', 'wcGoals', 'wcAssists', 'contGoals', 'contAssists'].map(k => 'NT_ger:' + k).join(), b6);
check('a country is only complete with its national team records too', !b6.withoutNt && b6.withNt, b6);
check('a badge completed before the update (no national team records) stays earned through b:DE', b6.kept === 1 && b6.mark === true && b6.de.done && b6.de.kept && b6.de.have < b6.de.total, b6.de);
check('the one-time check runs once: completing the old requirements later earns nothing', b6.again === 0 && !b6.nl.done, b6.nl);
check('a badge completed in full is written too (b:NL)', b6.wrote === 1 && b6.nlFull && b6.unlocked.join() === 'DE,NL', b6);
check('the totals count every national team record', b6.T.recordsTotal === 168 + 96 + 1724 && b6.T.badges === 2, b6.T);
const k6 = J(`return JSON.stringify({ refresh: /keepEarned\\(\\)/.test(String(Badges.refresh)) });`);
check('the one-time check runs at boot and when a save loads', k6.refresh && /Badges\.keepEarned\(\)/.test(fs.readFileSync(root + 'ui/js/main.js', 'utf8')), k6);

// ---------------- 7. the badge screen ----------------
console.log('\n-- 7. badge screen --');
els.app = { innerHTML: '' };
const s7 = J(`AchLedger.addAll(['lr:NT_ncl:wcGoals', 'lr:NT_bra:caps', 'lr:UCL:goals'], 'X'); var L = AchLedger.all();
    BadgesScreen._tab = 'records'; var tab = BadgesScreen._recordsTab(L), comp = BadgesScreen._compRecords(L);
    var euro = comp.slice(comp.indexOf('European'), comp.indexOf('International')), natGrp = comp.slice(comp.indexOf('National teams'));
    var de = BadgesScreen._countryView('DE', L), nt = BadgesScreen._divView('NT_ger', L);
    var germany = tab.slice(tab.indexOf('>Germany<'), tab.indexOf('>Spain<'));
    return JSON.stringify({ euroNt: /NT_/.test(euro), nine: ['ger', 'eng', 'esp', 'ita', 'fra', 'ned', 'por', 'bel', 'sui'].every(function (n) { return tab.indexOf("openDiv('NT_" + n + "')") >= 0; }),
        inGermany: /openDiv\\('NT_ger'\\)/.test(germany), natRows: (natGrp.match(/openDiv\\('NT_[a-z-]+'\\)/g) || []).sort(), natCount: (natGrp.match(/<em>([^<]+)<\\/em>/) || [])[1], note: /belong to no badge/.test(natGrp),
        deHead: />Records</.test(de) && !/League records/.test(de), deRow: /openDiv\\('NT_ger','DE'\\)/.test(de), deKept: /stays yours/.test(de),
        ntGroups: ['All-time', 'World Nations Cup', 'European Nations Cup'].every(function (g) { return nt.indexOf('>' + g + '<') >= 0; }), ntRows: (nt.match(/class="bdg-it/g) || []).length, ntCaps: />150</.test(nt) && />Caps</.test(nt),
        title: (BadgesScreen.show({ div: 'NT_ger', from: 'DE' }), /set-title">Germany</.test(document.getElementById('app').innerHTML)) });`);
check('national team divisions never fall into the European group', !s7.euroNt, s7);
check('the nine badge nations sit under their own countries (NT_ger under Germany)', s7.nine && s7.inGermany, s7);
check('"National teams" lists only the other nations with a record in the ledger, counted over all 209', s7.natRows.join() === "openDiv('NT_bra'),openDiv('NT_ncl')" && s7.natCount === `2 / ${1724 - 9 * 8}` && s7.note, s7);
check('a country: "Records" (leagues and national team), its national team row, and the kept-badge note', s7.deHead && s7.deRow && s7.deKept, s7);
check('a national team: All-time, World Cup and its continental cup groups, 8 records with the real values, titled by its nation', s7.ntGroups && s7.ntRows === 8 && s7.ntCaps && s7.title, s7);

// ---------------- 8. names pack ----------------
console.log('\n-- 8. names --');
const n8 = J(`var ok = LeagueRecords.setRecordHolder('NT_ger:caps', 'A Holder'), rec = LeagueRecords.record('NT_ger', 'caps');
    var noKey = LeagueRecords.setRecordHolder('NT_ger:apps', 'X'), gap = LeagueRecords.setRecordHolder('NT_wal:wcAssists', 'X');
    var html = LeaguesScreen.leagueRecords('NT_ger');
    return JSON.stringify({ ok: ok, name: rec.name, noKey: noKey, gap: gap, shown: /A Holder/.test(html) });`);
check('a names pack entry record:NT_ger:caps is accepted and shows as the holder', n8.ok && n8.name === 'A Holder' && n8.shown, n8);
check('...a key the nation does not have, or a gap, is refused', !n8.noKey && !n8.gap, n8);

// ---------------- the Nation screen ----------------
console.log('\n-- Nation screen --');
sb.__rf = () => refreshes;
const u = J(`var el = { innerHTML: '' };
    var p = __client('ger'); p.intlNation = 'ger'; __intl(p, __Y, 'INTL_FRIENDLY', { apps: 200 });
    LeagueRecords.refresh();
    NationScreen.state.tab = 'ach'; Router.isFreshNav = false; NationScreen.render(el, 'ger'); var ger = el.innerHTML;
    NationScreen.state.tab = 'ach'; NationScreen.render(el, 'ncl'); var ncl = el.innerHTML;
    var r0 = __rf(); LeaguesScreen.collectRecord('NT_ger', 'caps'); var r1 = __rf();
    return JSON.stringify({ tabs: (ger.match(/NationScreen\\.setTab\\('ger','([a-z]+)'\\)/g) || []).length, pill: /Achievements <span class="pill pill--accent"/.test(ger),
        groups: ['All-time', 'World Nations Cup', 'European Nations Cup'].every(function (g) { return ger.indexOf(g) >= 0; }), intro: /real-life records of this national team/.test(ger),
        hint: /every international match, friendlies and qualifiers included/.test(ger) && /under World Nations Cup count that tournament only/.test(ger) && /European Nations Cup its final tournament only/.test(ger),
        held: /Held by/.test(ger), caps: />Caps</.test(ger), zero: /No record yet: the first one sets it/.test(ncl), oceania: /Oceania Nations Cup/.test(ncl), noClient: /has played for this national team yet/.test(ncl),
        refreshed: r1 - r0 });`);
check('the Nation screen has a fourth tab, Achievements, with the claim count', u.tabs === 4 && u.pill, u);
check('it is LeaguesScreen.leagueRecords: All-time, World Cup, continental cup, the national team texts', u.groups && u.intro && u.hint && u.caps && u.held, u);
check('a 0 record reads "No record yet: the first one sets it"; Oceania\'s cup is the Oceania Nations Cup', u.zero && u.oceania && u.noClient, u);
check('collecting there redraws the Nation screen (Router.refresh keeps its scroll)', u.refreshed === 1, u);

// ---------------- labels and texts ----------------
console.log('\n-- texts --');
const lb = J(`return JSON.stringify({ wc: LeagueRecords.typeLabel('NT_ger', 'wcGoals'), cont: LeagueRecords.typeLabel('NT_bra', 'contAssists'), caps: LeagueRecords.typeLabel('NT_ger', 'caps'),
    titles: LeagueRecords.typeKey('NT_ger', 'titles'), row: [LeagueRecords.rowKey('NT_ger', 'wcGoals'), LeagueRecords.rowKey('NT_ger', 'contAssists'), LeagueRecords.rowKey('NT_ger', 'caps')],
    name: LeagueRecords.divName('NT_ger'), comp: LeagueRecords.divName('INTL_WC'), keys: [LeagueRecords.keysOf('NT_wal').length, LeagueRecords.keysOf('PREM').length], order: LeagueRecords.order().length });`);
check('record names: "World Nations Cup goals", "South American Cup assists", "Caps", titles as a competition\'s', lb.wc === 'World Nations Cup goals' && lb.cont === 'South American Cup assists' && lb.caps === 'Caps' && lb.titles === 'lr.type.titlesComp', lb);
check('under a tournament heading the rows read just Goals / Assists', lb.row.join() === 'lr.type.goals,lr.type.assists,lr.type.caps', lb.row);
check('a national team is named by its nation, a competition by itself; keys per division, order() still the league keys', lb.name === 'Germany' && lb.comp === 'World Nations Cup' && lb.keys.join() === '7,8' && lb.order === 8, lb);
const keysIn = f => new Set([...fs.readFileSync(root + f, 'utf8').matchAll(/^\s*'([a-zA-Z.]+)'\s*:/gm)].map(m => m[1]));
const ENG = ['lr.type.caps', 'lr.type.wcGoals', 'lr.type.wcAssists', 'lr.type.contGoals', 'lr.type.contAssists', 'lr.eventNat', 'lr.eventNewNat', 'lr.mailBodyNat', 'lr.mailBodyNewNat'];
const UIK = ['lr.introNat', 'lr.hintNat', 'lr.zeroRecord', 'lr.noClientNat', 'bdg.recordsHead', 'bdg.grp.nat', 'bdg.natNote', 'bdg.natNone', 'bdg.earnedKept', 'bdg.intro', 'bdg.countryHint'];
const miss = [];
LOCS.forEach(l => { const e = keysIn('js/i18n-' + l + '.js'), ui = keysIn('ui/js/i18n-' + l + '.js'); ENG.forEach(k => { if (!e.has(k)) miss.push(l + ' ' + k); }); UIK.forEach(k => { if (!ui.has(k)) miss.push(l + ' ui ' + k); }); });
check('every new string is in all 7 languages (engine and UI packs)', !miss.length, miss);
const tr = J(`var out = {}; ${JSON.stringify(LOCS)}.forEach(function (l) { out[l] = {}; ${JSON.stringify(ENG.concat(UIK))}.forEach(function (k) { out[l][k] = (I18n.packs[l] || {})[k]; }); }); return JSON.stringify(out);`);
const same = [], dash = [], wcName = [];
Object.keys(tr).filter(l => l !== 'en' && Object.keys(tr[l]).some(k => tr[l][k])).forEach(l => ENG.concat(UIK).forEach(k => { if (tr[l][k] && tr[l][k] === tr.en[k] && !['lr.type.wcGoals'].includes(k)) same.push(l + ' ' + k); }));
LOCS.forEach(l => ['js/i18n-', 'ui/js/i18n-'].forEach(pre => {
    const s = fs.readFileSync(root + pre + l + '.js', 'utf8');
    ENG.concat(UIK).forEach(k => { const m = s.match(new RegExp(`^\\s*'${k.replace(/\./g, '\\.')}'\\s*:\\s*(.*)$`, 'm')); if (m && m[1].includes('—')) dash.push(l + ' ' + k); if (m && /World Cup|Weltmeisterschaft|Coupe du monde|Copa del Mundo|Mondiali|Wereldkampioenschap|Campeonato do Mundo/i.test(m[1])) wcName.push(l + ' ' + k); });
}));
check('translated, not English (German checked in this harness)', !same.length, same);
check('no em dashes in the new strings', !dash.length, dash);
check('no real competition name: the tournaments are named through {comp}, {wc} and {cup}', !wcName.length, wcName);

check('no errors logged', errors.length === 0, errors.slice(0, 3).join(' | '));
if (failed) { console.log('\nSome national-team record checks FAILED.'); process.exit(1); }
console.log('\nAll national-team record checks passed.');
