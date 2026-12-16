// League records (js/league-records.js, js/league-records-data.js, the league Achievements tab in
// ui/js/screen-leagues.js) and the all-time collection (js/badges.js, AchLedger in ui/js/prefs.js):
// the real-life records of 21 divisions, broken by clients (strictly more, only while a client; the
// client then holds the record and another client can take it), +1 Prestige each collected by hand once
// (never past the Prestige cap), titles won, the nine country badges, and the editor switch that stops
// a save feeding the device-wide ledger.
const vm = require('vm'), fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const errors = [];
const store = {};
const els = {};
const mkEl = () => ({ innerHTML: '', style: {}, querySelectorAll: () => [], addEventListener() {} });
class FakeReader { readAsText(f) { this.result = f.text; this.onload(); } }
const sb = {
    FileReader: FakeReader,
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) }, setTimeout: () => 0, clearTimeout() {}, Math, Date, JSON,
    indexedDB: undefined,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: { addEventListener() {}, getElementById: id => els[id] || null, createElement: mkEl, querySelector: () => null, documentElement: { style: {}, setAttribute() {} },
        head: { appendChild() {} }, body: { appendChild(el) { if (el.id) { els[el.id] = el; el.remove = () => { delete els[el.id]; }; } } } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
sb.Router = { register() {}, link: (a, b) => `#${a}/${b}`, refresh() {}, go(h) { sb.location.hash = h; }, sheet() {}, result() {}, closeSheet() {}, isFreshNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of ['i18n-en.js', 'shim.js', 'prefs.js', 'monetization.js', 'ads.js', 'screen-leagues.js', 'screen-home.js', 'screen-intl.js', 'screen-intl-americas.js', 'screen-intl-caf.js', 'screen-intl-asia.js', 'screen-nation.js', 'screen-clients.js', 'screen-club.js', 'screen-client-detail.js', 'screen-agency.js', 'screen-settings.js', 'screen-customize.js', 'screen-start.js', 'screen-badges.js'])
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x && !c ? '   ' + x : '')); if (!c) failed = true; };

// ---------------- data ----------------
const data = JSON.parse(run(`return JSON.stringify({ divs: Object.keys(LEAGUE_RECORDS_DATA), order: LEAGUE_RECORDS_ORDER,
    bad: Object.keys(LEAGUE_RECORDS_DATA).filter(function (d) { return ALL_LEAGUE_DIVS.indexOf(d) < 0 || !COMPETITIONS[d]; }),
    incomplete: Object.keys(LEAGUE_RECORDS_DATA).filter(function (d) { return LEAGUE_RECORDS_ORDER.some(function (k) { return !(LEAGUE_RECORDS_DATA[d][k] > 0); }); }),
    prem: LEAGUE_RECORDS_DATA.PREM, bundes: LEAGUE_RECORDS_DATA.BUNDES, cpl: LEAGUE_RECORDS_DATA.ChallengerProLeague });`));
check('21 divisions with records, every one a real league division of the game', data.divs.length === 21 && !data.bad.length, JSON.stringify(data.bad));
check('every division has all 8 records, each a positive number', data.order.length === 8 && !data.incomplete.length, JSON.stringify(data.incomplete));
check('values follow the workbook (PREM goals 260, season goals 36; Bundesliga season goals 41)', data.prem.goals === 260 && data.prem.goalsSeason === 36 && data.bundes.goalsSeason === 41, JSON.stringify(data.prem));
check('the gaps are closed: Challenger Pro League season goals 35, season assists 18 (real values, no placeholders left)', data.cpl.goalsSeason === 35 && data.cpl.assistsSeason === 18, JSON.stringify(data.cpl));
const dataSrc = fs.readFileSync(root + 'js/league-records-data.js', 'utf8');
check('the shipped data carries numbers only: no holder names', !/Haaland|Messi|Shearer|Buffon|Neuer|Mueller|Lewandowski/.test(dataSrc));
{
    const before = dataSrc;
    const out = cp.execFileSync(process.execPath, [root + 'scripts/parse-league-records-xlsx.mjs'], { encoding: 'utf8' });
    const after = fs.readFileSync(root + 'js/league-records-data.js', 'utf8');
    check('the parser reproduces the committed data file from league_records.xlsx, with 0 warnings and 0 placeholders', before === after && /0 warning\(s\)/.test(out) && /\(0 invented placeholders\)/.test(out), out);
}

// ---------------- engine ----------------
run(`Rng.seed(33); Clubs.init(); GameState.startNewGame('England','LR','A'); GameState.save = function () {}; Monetization.DEV_UNLOCK_ALL = false;
    __prem = GameState.players.filter(function (x) { return !x.agentId && x.clubId && !x.retired && (Clubs.getClubById(x.clubId) || {}).division === 'PREM'; });
    __k = 0;
    __client = function () { var p = __prem[__k++]; p.agentId = 'me'; p.everClient = true; p.morale = PlayerGen.freshMorale(); return p; };
    __set = function (p, year, div, f) { var c = statBucket(p, year, p.clubId, false, false, div); Object.keys(f).forEach(function (k) { c[k] = f[k]; }); return c; };`);

const e1 = JSON.parse(run(`var Y = GameState.seasonStartYear, a = __client(), b = __prem[__k++];
    __set(a, Y, 'PREM', { apps: 30, goals: 36 });           // ties the season record: not broken
    __set(b, Y, 'PREM', { apps: 30, goals: 45 });           // not a client: never counts
    var n0 = LeagueRecords.refresh().length;
    __set(a, Y, 'PREM', { apps: 31, goals: 37 });           // one more: broken
    var mails0 = GameState.inbox.length, newly = LeagueRecords.refresh();
    LeagueRecords.announce(newly, []);
    var br = GameState.leagueRecords.broken['PREM:goalsSeason'];
    return JSON.stringify({ n0: n0, newly: newly.map(function (x) { return x.id; }), br: br, a: a.id, mails: GameState.inbox.length - mails0,
        career: LeagueRecords.isBroken('PREM', 'goals'), subj: GameState.inbox[0] && GameState.inbox[0].subject });`));
check('equalling a record is not breaking it, and a non-client breaks nothing', e1.n0 === 0, JSON.stringify(e1));
check('one more than the record breaks it: the season-goals record, credited to the client with his tally', e1.newly.join() === 'PREM:goalsSeason' && e1.br.pid === e1.a && e1.br.v === 37, JSON.stringify(e1));
check('the career record is untouched (37 is far from 260)', e1.career === false, JSON.stringify(e1));
check('breaking it sends a mail naming the client', e1.mails === 1 && /Record broken/.test(e1.subj), JSON.stringify(e1));

const e2 = JSON.parse(run(`var Y = GameState.seasonStartYear, p = __client();
    // a whole career: 10 earlier seasons of 25 goals plus a loan stint and a youth stint
    for (var i = 1; i <= 10; i++) __set(p, Y - i, 'PREM', { apps: 34, goals: 25, assists: 5 });
    var loan = statBucket(p, Y - 11, p.clubId, true, false, 'PREM'); loan.goals = 11; loan.apps = 20;
    var yth = statBucket(p, Y - 12, p.clubId, false, true, 'PREM'); yth.goals = 50;
    var t = LeagueRecords.tally(p, 'PREM');
    var before = LeagueRecords.isBroken('PREM', 'goals');
    LeagueRecords.refresh();
    return JSON.stringify({ goals: t.goals, apps: t.apps, season: t.goalsSeason, before: before, after: LeagueRecords.isBroken('PREM', 'goals') });`));
check('career totals add up every season and loan stints, never youth stints (250 + 11 = 261); a season record takes his best season (25)', e2.goals === 261 && e2.apps === 360 && e2.season === 25, JSON.stringify(e2));
check('261 career goals break the 260 record', e2.before === false && e2.after === true, JSON.stringify(e2));

const e3 = JSON.parse(run(`var p = __client(), Y = GameState.seasonStartYear;
    for (var i = 0; i < 14; i++) p.trophies.push({ year: Y - i, compId: 'PREM', clubId: p.clubId });
    p.trophies.push({ year: Y, compId: 'FACUP', clubId: p.clubId });
    var t = LeagueRecords.tally(p, 'PREM'); LeagueRecords.refresh();
    return JSON.stringify({ titles: t.titles, broken: LeagueRecords.isBroken('PREM', 'titles') });`));
check("titles count only this division's league titles (14 > 13)", e3.titles === 14 && e3.broken, JSON.stringify(e3));

const e4 = JSON.parse(run(`var s = GameState.leagueRecords, holder = s.broken['PREM:goalsSeason'].pid, Y = GameState.seasonStartYear;
    var p = GameState.getPlayer(holder);
    __set(p, Y, 'PREM', { apps: 33, goals: 40 });                 // the holder adds to his own record
    var own = LeagueRecords.refresh().length, v1 = s.broken['PREM:goalsSeason'].v;
    p.agentId = null;                                             // he leaves the agency
    __set(p, Y, 'PREM', { apps: 34, goals: 55 });                 // ...and what he does now is not yours
    var gone = LeagueRecords.refresh().length, v2 = s.broken['PREM:goalsSeason'].v;
    var q = __client(); __set(q, Y, 'PREM', { apps: 34, goals: 41 });
    var mails0 = GameState.inbox.length, newly = LeagueRecords.refresh(); LeagueRecords.announce(newly, []);
    var br = s.broken['PREM:goalsSeason'];
    return JSON.stringify({ own: own, v1: v1, gone: gone, v2: v2, newly: newly.map(function (x) { return x.id + ':' + x.target + ':' + x.first; }),
        holder: br.pid === q.id, v: br.v, firstBy: br.first && br.first.pid === holder, mails: GameState.inbox.length - mails0,
        body: GameState.inbox[0] && GameState.inbox[0].body, rec: LeagueRecords.record('PREM', 'goalsSeason') });`));
check('the holder pushing his own record up moves it with him, quietly (37 -> 40)', e4.own === 0 && e4.v1 === 40, JSON.stringify(e4));
check('once he has left, his record stays where he left it', e4.gone === 0 && e4.v2 === 40, JSON.stringify(e4));
check('another client going past it is the new holder (41 over 40), with a mail saying so', e4.holder && e4.v === 41 && e4.newly.join() === 'PREM:goalsSeason:40:false' && e4.mails === 1 && /now holds/.test(e4.body), JSON.stringify(e4));
check("the record as shown is the client's number, the real one kept beside it", e4.rec.v === 41 && e4.rec.client && e4.rec.real === 36 && e4.firstBy, JSON.stringify(e4.rec));
const e5 = JSON.parse(run(`var p = __client(), Y = GameState.seasonStartYear;
    __set(p, Y - 3, 'CHAMP', { apps: 40, goals: 45 });              // a past season beats the Championship's 43
    var newly = LeagueRecords.refresh().filter(function (x) { return x.div === 'CHAMP'; });
    var br = GameState.leagueRecords.broken['CHAMP:goalsSeason'];
    return JSON.stringify({ n: newly.length, v: br && br.v, year: br && br.year, Y: Y, rec: LEAGUE_RECORDS_DATA.CHAMP.goalsSeason });`));
check('a past season counts too, credited to the season it came from', e5.n === 1 && e5.v === 45 && e5.year === e5.Y - 3 && e5.rec < 45, JSON.stringify(e5));

// ---------------- collecting: +1 reputation, overflow to Prestige, once ----------------
const c1 = JSON.parse(run(`var a = GameState.agency, lim = Agency.repLimit(); a.reputation = lim - 5; a.prestige = 0;
    var r1 = LeagueRecords.collect('PREM', 'goalsSeason'), rep1 = a.reputation, p1 = a.prestige;
    var r2 = LeagueRecords.collect('PREM', 'goalsSeason'), rep2 = a.reputation;
    var r3 = LeagueRecords.collect('PREM', 'apps');               // not broken
    a.reputation = lim;
    var r4 = LeagueRecords.collect('PREM', 'goals'), rep4 = a.reputation, p4 = a.prestige;
    a.prestige = 5;
    var r5 = LeagueRecords.collect('PREM', 'titles'), p5 = a.prestige, waiting = LeagueRecords.claimable('PREM').indexOf('PREM:titles') >= 0;
    a.reputation = lim - 3; var full6 = LeagueRecords.prestigeFull();       // room in the reputation: it goes there
    a.reputation = lim; a.prestige = 4.3; full6 = full6 || LeagueRecords.prestigeFull();   // room in the Prestige: it fills up to 5
    a.reputation = lim; a.prestige = 4;
    var r7 = LeagueRecords.collect('PREM', 'titles'), p7 = a.prestige;
    return JSON.stringify({ lim: lim, r1: r1.ok, rep1: rep1, p1: p1, r2: r2.ok, rep2: rep2, r3: r3.ok, r4: r4.ok, rep4: rep4, p4: p4, r5: r5, p5: p5, waiting: waiting, full6: full6, r7: r7.ok, p7: p7 });`));
check('collecting pays +1 reputation, once (no Prestige while under the limit)', c1.r1 && c1.rep1 === c1.lim - 4 && c1.p1 === 0 && !c1.r2 && c1.rep2 === c1.rep1 && !c1.r3, JSON.stringify(c1));
check('at the reputation limit the point becomes Prestige instead', c1.r4 && c1.rep4 === c1.lim && c1.p4 === 1, JSON.stringify(c1));
check('at the limit with Prestige full the reward waits instead of being lost', c1.r5.ok === false && c1.r5.full && c1.p5 === 5 && c1.waiting && c1.full6 === false, JSON.stringify(c1));
check('with Prestige room again it can be collected (4 -> 5)', c1.r7 && c1.p7 === 5, JSON.stringify(c1));
check("a broken league record is a Prestige source like trophies", JSON.parse(run(`return JSON.stringify(Agency.PRESTIGE_SOURCES.indexOf('record') >= 0);`)));

// ---------------- persistence and new games ----------------
const p1 = JSON.parse(run(`var snap = GameState._snapshot();
    var had = !!(snap.leagueRecords && snap.leagueRecords.broken['PREM:goals']);
    var copy = JSON.parse(JSON.stringify(snap));
    GameState.leagueRecords = null; GameState._applySaved(copy);
    var back = !!(GameState.leagueRecords && GameState.leagueRecords.collected['PREM:goals']);
    return JSON.stringify({ had: had, back: back });`));
check('league records ride along in the save and come back on load', p1.had && p1.back, JSON.stringify(p1));

// ---------------- titles and badges (js/badges.js) ----------------
const b1 = JSON.parse(run(`Badges.refresh();
    var T = GameState.titlesWon, L = AchLedger.all();
    return JSON.stringify({ titles: Object.keys(T).sort(), ledger: !!(L['t:PREM'] && L['t:FACUP']), snap: !!(GameState._snapshot().titlesWon || {}).FACUP,
        en: Badges.progress('EN'), all: Badges.all().map(function (b) { return b.code + ':' + b.records.total + '+' + b.titles.total; }) });`));
check('titles won by clients go into the save (GameState.titlesWon) and the device ledger', b1.titles.join() === 'FACUP,PREM' && b1.ledger && b1.snap, JSON.stringify(b1.titles));
check('nine badges, each = every league record + the 8 national team records + every division title + every cup of the country',
    b1.all.join() === 'EN:40+7,DE:32+8,ES:24+7,IT:24+6,FR:24+7,NL:24+6,PT:24+6,BE:24+6,CH:24+8', b1.all.join());
check('England progress reads the ledger: 4/32 records, 2/7 titles, not done', b1.en.records.have === 4 && b1.en.titles.have === 2 && !b1.en.done, JSON.stringify(b1.en));
const b2 = JSON.parse(run(`var L = {};
    Badges.recordsOf('Netherlands').forEach(function (id) { L['lr:' + id] = 1; });
    Badges.titlesOf('Netherlands').forEach(function (id) { L['t:' + id] = 1; });
    var nearly = JSON.parse(JSON.stringify(L)); delete nearly['t:KBEK'];
    return JSON.stringify({ done: Badges.progress('NL', L).done, un: Badges.unlocked(L), nearly: Badges.progress('NL', nearly).done });`));
check('a country with every record and title in the ledger unlocks its badge; one title short does not', b2.done && b2.un.join() === 'NL' && !b2.nearly, JSON.stringify(b2));

const l1 = JSON.parse(run(`Badges.refresh();
    var ids = Object.keys(AchLedger.all());
    var lr = ids.filter(function (i) { return i.indexOf('lr:') === 0; }).sort();
    GameState.startNewGame('Germany', 'Second', 'B');
    var fresh = LeagueRecords.counts().broken, ach = GameState.achievements;
    LeagueRecords.syncLedger();
    return JSON.stringify({ lr: lr, fresh: fresh, ach: ach, kept: AchLedger.count('lr:'), name: AchLedger.all()['lr:PREM:goals'].s });`));
check('the device ledger gets every broken record of the save, with the agency name', l1.lr.join() === 'lr:CHAMP:goalsSeason,lr:PREM:goals,lr:PREM:goalsSeason,lr:PREM:titles' && l1.name === 'LR', JSON.stringify(l1));
check('a new game starts with no broken records and no achievements of the old one', l1.fresh === 0 && l1.ach === null, JSON.stringify(l1));
check('...while the device ledger keeps what the old save earned', l1.kept === 4, JSON.stringify(l1));
const l2 = JSON.parse(run(`GameState.demoMode = true; GameState.leagueRecords = { broken: { 'BUNDES:goals': { pid: 'x', v: 400 } }, collected: {} };
    LeagueRecords.syncLedger(); var n = AchLedger.count('lr:'); GameState.demoMode = false; GameState.leagueRecords = null;
    return JSON.stringify({ n: n });`));
check('the walkthrough demo save never writes to the device ledger', l2.n === 4, JSON.stringify(l2));

// ---------------- the weekly check runs inside Sim.advanceWeek ----------------
const w1 = JSON.parse(run(`GameState.save = function () {};
    var p = GameState.players.filter(function (x) { return !x.agentId && x.clubId && !x.retired && (Clubs.getClubById(x.clubId) || {}).division === 'BUNDES'; })[0];
    p.agentId = 'me'; p.everClient = true; p.morale = PlayerGen.freshMorale();
    __set(p, GameState.seasonStartYear, 'BUNDES', { apps: 30, goals: 42 });
    var r = Sim.advanceWeek();
    return JSON.stringify({ broken: LeagueRecords.isBroken('BUNDES', 'goalsSeason'),
        ev: (r.events || []).some(function (e) { return /broke the/.test(e.text || ''); }),
        mail: GameState.inbox.some(function (m) { return /Record broken/.test(m.subject || ''); }) });`));
check('a week advance breaks the record and reports it (news line + mail)', w1.broken && w1.ev && w1.mail, JSON.stringify(w1));

// ---------------- the Achievements tab ----------------
els.lgSection = mkEl();
const u1 = JSON.parse(run(`LeaguesScreen.state = LeaguesScreen.state || {};
    LeaguesScreen.state.country = 'Germany'; LeaguesScreen.state.tab = 'tables'; LeaguesScreen.state.division = 'BUNDES'; LeaguesScreen.state.leagueView = 'ach';
    LeaguesScreen.renderSection(); var bun = document.getElementById('lgSection').innerHTML;
    LeaguesScreen.state.division = 'REGIONAL3'; LeaguesScreen.renderSection(); var reg = document.getElementById('lgSection').innerHTML;
    return JSON.stringify({ bun: bun, reg: reg });`));
check('a division with records shows an Achievements tab, open on its 8 records', /setLeagueView\('ach'\)/.test(u1.bun) && (u1.bun.match(/class="lr-row/g) || []).length === 8, u1.bun.slice(0, 300));
check('the broken record offers its +1 to collect, naming the client who holds it now', /collectRecord\('BUNDES','goalsSeason'\)/.test(u1.bun) && /Held by/.test(u1.bun) && /Real-life record: 41/.test(u1.bun));
check('a division without records has no Achievements tab and falls back to the table', !/setLeagueView\('ach'\)/.test(u1.reg) && !/lr-row/.test(u1.reg));
const u2 = JSON.parse(run(`GameState.agency.prestige = 0; GameState.agency.reputation = 10; LeaguesScreen.state.division = 'BUNDES';
    LeaguesScreen.collectRecord('BUNDES', 'goalsSeason');
    return JSON.stringify({ r: GameState.agency.reputation, html: document.getElementById('lgSection').innerHTML });`));
check('collecting from the tab adds the reputation and turns the row to Collected', u2.r === 11 && /lr-row--done/.test(u2.html) && !/collectRecord\('BUNDES','goalsSeason'\)/.test(u2.html), JSON.stringify(u2.r));
{
    // a broken record keeps the real holder beside the old number; the client's new number is never struck through
    const u3 = JSON.parse(run(`LeagueRecords.setRecordHolder('BUNDES:goalsSeason', 'Hans Muller'); LeaguesScreen.renderSection();
        var with1 = document.getElementById('lgSection').innerHTML;
        GameState.recordHolders = null; LeaguesScreen.renderSection();
        return JSON.stringify({ with1: with1, without: document.getElementById('lgSection').innerHTML });`));
    check('a broken record names the real holder after the old number: "Real-life record: 41 (Hans Muller)"',
        /Real-life record: 41 \(Hans Muller\)/.test(u3.with1) && /Real-life record: 41<\/span>/.test(u3.without), u3.with1.slice(0, 200));
    const css = fs.readFileSync(root + 'ui/app.css', 'utf8');
    check('a collected record\'s number is not struck through', !/\.lr-row--done \.lr-target[^}]*line-through/.test(css));
}

// ---------------- real holder names from a names pack ----------------
const h1 = JSON.parse(run(`GameState.recordHolders = null;
    CustomizeScreen._readNamesLive({ text: JSON.stringify({ 'record:BUNDES:goals': 'Gerd Holder', 'record:BUNDES:titles': 'Anna A, Bea B, Cem C, Dan D',
        'record:NOPE:goals': 'X', 'record:BUNDES:bogus': 'Y', 'bayern': 'Some Club' }) });
    var h = JSON.parse(JSON.stringify(GameState.recordHolders || {}));
    LeaguesScreen.renderSection(); var html = document.getElementById('lgSection').innerHTML;
    var snap = !!(GameState._snapshot().recordHolders || {})['BUNDES:goals'];
    GameState.clearImportedIdentity(); var cleared = GameState.recordHolders; GameState.genericIdentity = false;
    Clubs.applyDatabase({ records: { 'BUNDES:goals': 'Db Holder' } }); var db = LeagueRecords.holderName('BUNDES', 'goals');
    GameState.genericIdentity = true; var generic = LeagueRecords.holderName('BUNDES', 'goals'); GameState.genericIdentity = false;
    Clubs.init(); var reset = LeagueRecords.holderName('BUNDES', 'goals');
    return JSON.stringify({ h: h, html: /Gerd Holder/.test(html), short: html.indexOf('Anna A, Bea B +2') >= 0, snap: snap, cleared: cleared, db: db, generic: generic, reset: reset });`));
check('the names-pack import takes "record:<div>:<key>" holders, ignoring unknown divisions and records', Object.keys(h1.h).sort().join() === 'BUNDES:goals,BUNDES:titles', JSON.stringify(h1.h));
check('the tab shows an imported holder under the record, a long list cut to two names', h1.html && h1.short, JSON.stringify(h1));
check('holders ride in the save and go with Settings > Remove imported names', h1.snap && h1.cleared === null, JSON.stringify(h1));
check("a database's holders apply too, unless the save is set to generic names (and a fresh world drops them)", h1.db === 'Db Holder' && h1.generic === null && h1.reset === null, JSON.stringify(h1));
{
    const pack = fs.existsSync(root + 'real-club-names.json') ? JSON.parse(fs.readFileSync(root + 'real-club-names.json', 'utf8')) : null;
    const ign = fs.readFileSync(root + '.gitignore', 'utf8');
    check('the real-names pack stays git-ignored (holder names never ship)', /^real-club-names\.json$/m.test(ign));
    if (pack) {
        // national team holders (record:NT_<id>:<key>, from parse-nt-records-xlsx.mjs --pack) are counted apart
        const all = Object.keys(pack).filter(k => k.startsWith('record:')), nt = all.filter(k => k.startsWith('record:NT_'));
        const rec = all.filter(k => !k.startsWith('record:NT_')), intl = rec.filter(k => /^record:(INTL_|UCL:|UEL:|UECL:)/.test(k));
        check('the local real-names pack carries a holder for all 168 league records and all 96 competition records', rec.length - intl.length === 168 && intl.length === 96, rec.length + ' / ' + intl.length);
        if (nt.length) {
            const N = require(root + 'js/nt-records-data.js').NT_RECORDS_DATA, need = [];
            Object.keys(N).forEach(d => Object.keys(N[d]).forEach(k => { if (N[d][k] > 0) need.push('record:' + d + ':' + k); }));
            check('its national team holders cover exactly the records above 0 (' + need.length + ')', nt.length === need.length && need.every(k => pack[k]), nt.length + ' / ' + need.length);
        }
    }
}

// ---------------- the editor: no more all-time badges from this save ----------------
const d1 = JSON.parse(run(`var shown = 0; Sandbox = { show: function () { shown++; } };
    GameState.editorUsed = null; GameState.agency.prestige = 0;
    SettingsScreen.openSandbox();
    var ov = document.getElementById('setOverlay'), warn = ov ? ov.innerHTML : '', shown0 = shown;
    SettingsScreen._enableEditor();
    var on = !!GameState.editorUsed, closed = !document.getElementById('setOverlay'), shown1 = shown;
    SettingsScreen.openSandbox(); var again = !!document.getElementById('setOverlay'), shown2 = shown;
    var n0 = AchLedger.count();
    GameState.leagueRecords.broken['BUNDES:apps'] = { pid: 'x', name: 'X', v: 700, year: GameState.seasonStartYear };
    (GameState.titlesWon || (GameState.titlesWon = {})).DFB = { year: GameState.seasonStartYear, pid: 'x', name: 'X' };
    Badges.refresh(); var n1 = AchLedger.count();
    var col = LeagueRecords.collect('BUNDES', 'apps').ok;
    var snap = JSON.parse(JSON.stringify(GameState._snapshot())); GameState.editorUsed = null; GameState._applySaved(snap); var kept = !!GameState.editorUsed;
    GameState.startNewGame('Spain', 'E', 'C'); var fresh = GameState.editorUsed;
    return JSON.stringify({ warn: warn, shown0: shown0, on: on, closed: closed, shown1: shown1, again: again, shown2: shown2, n0: n0, n1: n1,
        hasApps: AchLedger.has('lr:BUNDES:apps'), hasDfb: AchLedger.has('t:DFB'), keptOld: AchLedger.has('lr:PREM:goals'), col: col, kept: kept, fresh: fresh });`));
check('opening the editor the first time warns that the save stops counting towards all-time badges', /does not count towards your all-time badges/.test(d1.warn) && d1.shown0 === 0, d1.warn.slice(0, 200));
check('switching it on marks the save and opens the editor; later it opens straight away', d1.on && d1.closed && d1.shown1 === 1 && !d1.again && d1.shown2 === 2, JSON.stringify(d1));
check('after that nothing new reaches the device ledger, while earlier entries stay', d1.n1 === d1.n0 && !d1.hasApps && !d1.hasDfb && d1.keptOld, JSON.stringify(d1));
check('the save itself still breaks and pays out its records', d1.col, JSON.stringify(d1));
check('the editor mark rides in the save; a new game starts without it', d1.kept && d1.fresh === null, JSON.stringify(d1));

// ---------------- a database that changes play shuts the save out ----------------
const db1 = JSON.parse(run(`var names = { overrides: { bayern: { name: 'Some Name', colors: { primary: '#000' }, logo: 'data:x' } }, competitions: { BUNDES: { name: 'X' } }, records: { 'BUNDES:goals': 'Y' } };
    var rep = { overrides: { bayern: { reputation: 99 } } }, div = { overrides: { bayern: { division: '2BUNDES' } } }, made = { countries: { Atlantis: {} } };
    var flags = [names, rep, div, made].map(function (d) { return Badges.dbAltersPlay(d); });
    GameState.startNewGame('Germany', 'Names', 'N', names); var elNames = Badges.eligible(), csNames = GameState.customStart;
    GameState.startNewGame('Germany', 'Rep', 'R', rep); var elRep = Badges.eligible(), csRep = GameState.customStart;
    var snap = JSON.parse(JSON.stringify(GameState._snapshot()));
    GameState.leagueRecords = { broken: { 'BUNDES:cs': { pid: 'x', name: 'X', v: 999, year: 2030 } }, collected: {} };
    var n0 = AchLedger.count(); Badges.refresh(); var n1 = AchLedger.count();
    Clubs.init(); var cleared = Badges._dbAlters; GameState.customStart = null; GameState._applySaved(snap); var kept = GameState.customStart;
    GameState.startNewGame('Spain', 'Plain', 'P', null); var elPlain = Badges.eligible();
    return JSON.stringify({ flags: flags, elNames: elNames, csNames: csNames, elRep: elRep, csRep: csRep, n0: n0, n1: n1, cleared: cleared, kept: kept, elPlain: elPlain });`));
check('reputations, divisions and created countries change play; names, colours, logos and competition names do not', db1.flags.join() === 'false,true,true,true', JSON.stringify(db1.flags));
check('a game started on a names-only database still counts towards the badges', db1.elNames && !db1.csNames, JSON.stringify(db1));
check('a game started on a database that changes play never feeds the device ledger', !db1.elRep && db1.csRep === true && db1.n1 === db1.n0, JSON.stringify(db1));
check('the mark rides in the save; a fresh world drops the database flag; a standard game counts again', db1.kept === true && db1.cleared === false && db1.elPlain, JSON.stringify(db1));

// ---------------- start screen: earned badges only, and the Badges screen ----------------
els.app = mkEl();
const s1 = JSON.parse(run(`localStorage.removeItem('fa_prefs'); Prefs._cache = null;
    var none = StartScreen._earnedHTML();
    var ids = [];
    Badges.recordsOf('Netherlands').forEach(function (id) { ids.push('lr:' + id); });
    Badges.titlesOf('Netherlands').forEach(function (id) { ids.push('t:' + id); });
    ids.push('lr:PREM:goals', 't:UCL', 't:INTL_WC', 'ach:sign1');
    AchLedger.addAll(ids, 'Northgate');
    var one = StartScreen._earnedHTML();
    BadgesScreen._tab = 'records'; BadgesScreen.show(null); var main = document.getElementById('app').innerHTML;
    BadgesScreen.setTab('titles'); var titles = document.getElementById('app').innerHTML;
    BadgesScreen.setTab('milestones'); var miles = document.getElementById('app').innerHTML;
    BadgesScreen.open('EN'); var en = document.getElementById('app').innerHTML;
    BadgesScreen.openDiv('PREM', 'EN'); var prem = document.getElementById('app').innerHTML;
    BadgesScreen.back(); var back1 = document.getElementById('app').innerHTML;
    BadgesScreen.back(); var back2 = BadgesScreen._view;
    var started = 0; var keep = StartScreen.show; StartScreen.show = function () { started++; }; BadgesScreen.back(); StartScreen.show = keep;
    return JSON.stringify({ none: none, one: one, main: main, titles: titles, miles: miles, en: en, prem: prem, back1: back1, back2: back2, started: started });`));
check('the Start screen shows nothing until a badge is earned', s1.none === '', s1.none);
check('...then only the earned badges, tapping through to the Badges screen', /badges\/NL\.webp/.test(s1.one) && !/badges\/EN\.webp/.test(s1.one) && /StartScreen\.badges\(\)/.test(s1.one), s1.one);
check('the Badges screen: the summary, nine badge cards (the Netherlands complete), three tabs',
    /data-screen="badges"/.test(s1.main) && (s1.main.match(/class="bdg-card/g) || []).length === 9 && (s1.main.match(/bdg-card--done/g) || []).length === 1
    && /1<span> \/ 9 badges/.test(s1.main) && /setTab\('titles'\)/.test(s1.main) && /setTab\('milestones'\)/.test(s1.main), s1.main.slice(0, 400));
check('Records tab: one row per league with records (21) and per badge country\'s national team (9), then the 3 European and 9 international competitions, each opening its records', (s1.main.match(/class="bdg-lg"/g) || []).length === 42 && /openDiv\('PREM'\)/.test(s1.main) && /openDiv\('NT_ned'\)/.test(s1.main) && /openDiv\('UCL'\)/.test(s1.main) && /openDiv\('INTL_WC'\)/.test(s1.main));
check('Titles tab: every country title, then European and international, with the first save named',
    /English Cup/.test(s1.titles) && /Lower Leagues Cup/.test(s1.titles) && /European Champions Cup/.test(s1.titles) && /World Nations Cup/.test(s1.titles) && /Northgate/.test(s1.titles)
    && (s1.titles.match(/class="bdg-it/g) || []).length === 61 + 15, String((s1.titles.match(/class="bdg-it/g) || []).length));
check('Milestones tab lists the milestones, the earned one ticked', /bdg-it bdg-it--on/.test(s1.miles) && /Not reached yet/.test(s1.miles));
check('a country shows what its badge still needs: 1/40 records (its leagues and its national team), its 7 titles', /English First Division/.test(s1.en) && /1<span> \/ 47/.test(s1.en) && (s1.en.match(/class="bdg-chip[ "]/g) || []).length === 7 && /openDiv\('PREM','EN'\)/.test(s1.en) && /openDiv\('NT_eng','EN'\)/.test(s1.en), s1.en.replace(/\s+/g, ' ').slice(0, 900));
check('a league lists its 8 records with the real values, the broken one naming its save', (s1.prem.match(/class="bdg-it/g) || []).length === 8 && />260</.test(s1.prem) && /Northgate/.test(s1.prem));
check('back goes league -> country -> Badges -> Start screen', /bdg-hero/.test(s1.back1) && s1.back2 === null && s1.started === 1, JSON.stringify({ b2: s1.back2, st: s1.started }));
check('a badge image ships for every country (small WebP)', ['EN', 'DE', 'ES', 'IT', 'FR', 'NL', 'PT', 'BE', 'CH'].every(c => fs.existsSync(root + 'ui/assets/img/badges/' + c + '.webp') && fs.statSync(root + 'ui/assets/img/badges/' + c + '.webp').size < 40000));
{
    const startSrc = fs.readFileSync(root + 'ui/js/screen-start.js', 'utf8'), router = fs.readFileSync(root + 'ui/js/router.js', 'utf8');
    const html = fs.readFileSync(root + 'ui/index.html', 'utf8'), bld = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
    check('the Start screen footer has the Badges button; back button and both file lists know the screen',
        /StartScreen\.badges\(\)/.test(startSrc) && /badges: \(\) =>/.test(router) && /screen-badges\.js/.test(html) && /'screen-badges\.js'/.test(bld) && /'badges\.js'/.test(bld));
}

// ---------------- strings ----------------
const keysOf = f => new Set([...fs.readFileSync(root + f, 'utf8').matchAll(/^\s*'((?:lr|leagues|settings|bdg|start|setup|pr)\.[A-Za-z.]+)'\s*:/gm)].map(m => m[1]));
const enEngine = [...keysOf('js/i18n-en.js')].filter(k => k.startsWith('lr.'));
const enUi = [...keysOf('ui/js/i18n-en.js')].filter(k => k.startsWith('lr.') || k.startsWith('bdg.') || ['leagues.achTab', 'start.badges', 'setup.dbNoBadges', 'pr.what'].includes(k) || k.startsWith('settings.editorWarn'));
const missing = [];
['de', 'es', 'fr', 'it', 'nl', 'pt'].forEach(l => {
    const e = keysOf('js/i18n-' + l + '.js'), u = keysOf('ui/js/i18n-' + l + '.js');
    enEngine.forEach(k => { if (!e.has(k)) missing.push(l + ' engine ' + k); });
    enUi.forEach(k => { if (!u.has(k)) missing.push(l + ' ui ' + k); });
});
check('every league-record string is in all 7 languages (engine and UI packs)', enEngine.length >= 11 && enUi.length >= 11 && !missing.length, missing.join(', '));
const em = ['js/i18n-en.js', 'ui/js/i18n-en.js'].some(f => [...fs.readFileSync(root + f, 'utf8').matchAll(/^\s*'(?:lr\.|bdg\.|start\.badges|setup\.dbNoBadges|pr\.what|settings\.editorWarn)[^']*':\s*(.*)$/gm)].some(m => m[1].includes('—')));
check('no em dashes in the new strings', !em);

check('no console errors', !errors.length, errors.slice(0, 3).join(' | '));
if (failed) { console.log('\nSome league-record checks FAILED.'); process.exit(1); }
console.log('\nAll league-record checks passed.');
