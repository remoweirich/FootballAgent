// Playtest batch 2026-12-23: a scout's History lists the finds who signed with you first (best career
// high first) and only the two best unsigned of each age; a client's shirts can't be sold again while
// his kit sale's malus runs; a rival agency's approach says what is at stake; the Best XI shows a
// player's career high everywhere, so a hall of fame never ages.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const errors = [];
const mkEl = () => ({ innerHTML: '', style: {}, querySelectorAll: () => [], addEventListener() {} });
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) }, setTimeout: () => 0, clearTimeout() {}, Math, Date, JSON,
    indexedDB: undefined, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { addEventListener() {}, getElementById: () => null, createElement: mkEl, querySelector: () => null, head: { appendChild() {} }, documentElement: { style: {}, setAttribute() {} } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
sb.Router = { register() {}, link: (a, b) => `#${a}/${encodeURIComponent(b).replace(/'/g, '%27')}`, refresh() {}, go() {}, sheet: h => { sb.lastSheet = h; }, result() {}, closeSheet() {}, isFreshNav: false, isBackNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of ['i18n-en.js', 'shim.js', 'prefs.js', 'screen-scout.js', 'screen-scouting.js', 'screen-agency.js', 'screen-bestxi.js', 'screen-clients.js'])
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x && !c ? '   ' + x : '')); if (!c) failed = true; };

run(`Clubs.init(); GameState.startNewGame('England','B','A'); GameState.save = function () {};
    GameState.week = 8;
    __pool = GameState.players.filter(function (x) { return !x.agentId && x.clubId && !x.retired && x.age >= 20 && x.age <= 30; }); __k = 0;
    __next = function () { var p = __pool[__k++]; p.history = { ability: [], wage: [], fees: [] }; return p; };`);

// ---------------- 1. a scout's finds: clients first, then the two best unsigned of each age ----------------
console.log('-- scout finds --');
const sf = JSON.parse(run(`var a = GameState.agency, aw = GameState.absWeek(); a.scouts = [];
    var s = { id: 'scX', name: 'Finder', quality: 70, maxTalentAge: 21, weeklyCost: 0, history: { ability: [{ t: aw - 100, value: 70 }] }, finds: [] }; a.scouts.push(s);
    var mk = function (o) { var p = __next(); p.agentId = o.mine ? 'me' : null; p.everClient = !!o.client; p.retired = !!o.retired;
        p.ability = o.now; p.peakAbility = o.peak; s.finds.push({ i: p.id, n: p.name, p: p.position, c: p.nationality, a: o.age, r: o.r, t: aw - o.ago }); return p; };
    var ex = mk({ client: true, now: 70, peak: 80, age: 17, r: 45, ago: 300 });          // a former client, declined from 80
    var cur = mk({ client: true, mine: true, now: 75, peak: 75, age: 18, r: 50, ago: 100 });
    var ret = mk({ client: true, retired: true, now: 60, peak: 85, age: 16, r: 40, ago: 500 });
    var u1 = mk({ now: 50, peak: 50, age: 17, r: 50, ago: 50 }), u2 = mk({ now: 60, peak: 60, age: 17, r: 52, ago: 40 }), u3 = mk({ now: 55, peak: 55, age: 17, r: 51, ago: 30 });
    var u4 = mk({ now: 40, peak: 40, age: 18, r: 40, ago: 20 });
    s.finds.push({ i: 'gone-1', n: 'Gone Player', p: 'ST', c: 'England', a: 17, r: 58, t: aw - 60 });   // off your radar, rated 58 when found
    var el = { innerHTML: '' }; ScoutCard.ctx(s.id).tab = 'history'; ScoutCard.render(el, s.id); var h = el.innerHTML;
    var at = function (n) { return h.indexOf(UI.esc(n)); };
    var order = [ret, ex, cur, u2, { name: 'Gone Player' }, u4].map(function (p) { return at(p.name); });
    var inOrder = order.every(function (x, i) { return x >= 0 && (i === 0 || x > order[i - 1]); });
    // the cap: the oldest find you never signed drops off first, never a client
    var max = Scouts.FINDS_MAX; Scouts.FINDS_MAX = s.finds.length;
    var fresh = __next(); Scouts.noteFind(s, fresh); Scouts.FINDS_MAX = max;
    var ids = s.finds.map(function (f) { return f.i; });
    return JSON.stringify({ inOrder: inOrder, order: order, hidden: [u1, u3].map(function (p) { return at(p.name); }),
        signedHead: h.indexOf(I18n.t('sc.foundSigned', { n: 3 })) >= 0, unsignedHead: h.indexOf(I18n.t('sc.foundUnsigned', { n: 2 })) >= 0,
        hiddenLine: h.indexOf(I18n.t('sc.foundHidden', { n: 2 })) >= 0, title: h.indexOf(I18n.t('sc.foundTitle', { n: 8 })) >= 0,
        exBadge: h.slice(at(ex.name), at(cur.name)).indexOf('>80<') >= 0, exNow: h.slice(at(ex.name), at(cur.name)).indexOf('>70<') < 0,
        kept: [ex.id, cur.id, ret.id].every(function (i) { return ids.indexOf(i) >= 0; }), dropped: ids.indexOf(u1.id) < 0, added: ids.indexOf(fresh.id) >= 0, len: ids.length, max: Scouts.FINDS_MAX });`));
check('clients first by career high (retired 85, ex-client 80, current 75), then the unsigned best first (60, the one off your radar 58, 40)', sf.inOrder, JSON.stringify(sf));
check('...each age keeps its two best unsigned: the 17-year-olds rated 55 and 50 are left out, and a line counts them', sf.hidden.every(x => x < 0) && sf.hiddenLine, JSON.stringify(sf));
check('...under a title with every find counted, and two headed parts', sf.title && sf.signedHead && sf.unsignedHead, JSON.stringify(sf));
check('...a former client shows his career high (80), not his declined rating (70)', sf.exBadge && sf.exNow, JSON.stringify(sf));
check('a full list drops its oldest unsigned find, never one who signed with you', sf.kept && sf.dropped && sf.added && sf.len === 8 && sf.max === 300, JSON.stringify(sf));

// ---------------- 2. one kit sale per client while its malus runs ----------------
console.log('-- kit sale --');
const ks = JSON.parse(run(`var a = GameState.agency; a.prestige = 5;
    Agency.clients().forEach(function (q) { q.agentId = null; });
    var p = __next(), q = __next(); [p, q].forEach(function (x) { x.agentId = 'me'; x.everClient = true; x.wage = 20000; x.sponsorIncome = 0; x._kitSaleUntil = null; x.archived = false; x.retired = false; });
    var first = Agency.holdKitSale(p.id), bal = a.balance, pr = a.prestige;
    var again = Agency.holdKitSale(p.id), prAgain = a.prestige, balAgain = a.balance;
    ReputationScreen.openKitSale(); var sheet = lastSheet;
    var row = sheet.slice(sheet.indexOf(UI.esc(p.name)) - 300, sheet.indexOf(UI.esc(p.name)) + 300);
    var other = Agency.prestigeBlock('kitSale');
    var second = Agency.holdKitSale(q.id), allBusy = Agency.prestigeBlock('kitSale');
    p._kitSaleUntil = GameState.absWeek(); var later = Agency.holdKitSale(p.id);
    return JSON.stringify({ first: first.ok, again: again.ok, msg: again.message, want: I18n.t('pr.kit.busy', { name: p.name, n: 52 }), pr: pr, prAgain: prAgain, sameBal: balAgain === bal,
        greyed: row.indexOf('disabled') >= 0 && row.indexOf(I18n.t('pr.kit.onSale', { n: 52 })) >= 0, qFirst: sheet.indexOf(UI.esc(q.name)) < sheet.indexOf(UI.esc(p.name)),
        other: other, second: second.ok, allBusy: allBusy, later: later.ok });`));
check('a second kit sale for the same client is refused while the first one\'s malus runs (52 weeks), and costs nothing', ks.first && !ks.again && ks.msg === ks.want && ks.pr === 4 && ks.prAgain === 4 && ks.sameBal, JSON.stringify(ks));
check('...in the sheet he is greyed out with the weeks left, below the clients who can still sell', ks.greyed && ks.qFirst, JSON.stringify(ks));
check('...another client can still sell; once every client is on sale the shop says so', ks.other === null && ks.second && ks.allBusy === 'kitBusy', JSON.stringify(ks));
check('...and once the malus is over he can sell again', ks.later, JSON.stringify(ks));

// ---------------- 3. a rival agency says what is at stake ----------------
console.log('-- rival agency --');
const rv = JSON.parse(run(`var p = __next(); p.agentId = 'me'; p.everClient = true;
    var entry = { type: 'rival', playerId: p.id, rival: 'Northgate Sports', talk: true };
    var scene = Dialogue.buildMomentScene(entry);
    return JSON.stringify({ note: scene && scene.notes && scene.notes[0], want: I18n.t('dlg2.ctx.rival', { rival: 'Northgate Sports', name: p.name }), title: I18n.t('dlg2.talk.rival') });`));
check('the rival-agency chat opens with a line naming the agency, the client and the stake (he leaves if not convinced)',
    rv.note === rv.want && /Northgate Sports/.test(rv.note) && /leaves your agency/.test(rv.note), JSON.stringify(rv));
check('...and its title says another agency wants him', rv.title === 'Another agency wants him', rv.title);
const packs = ['de', 'es', 'fr', 'it', 'nl', 'pt'].map(l => [l, fs.readFileSync(root + 'js/i18n-' + l + '.js', 'utf8')]);
check('...in all 7 languages, with the agency and the client in it', packs.every(([, s]) => /'dlg2\.ctx\.rival': "[^"]*\{rival\}[^"]*\{name\}[^"]*"/.test(s)) && packs.every(([, s]) => /'pr\.kit\.busy':/.test(s)), packs.filter(([, s]) => !/'dlg2\.ctx\.rival'/.test(s)).map(x => x[0]).join());

// ---------------- 4. the Best XI shows the career high ----------------
console.log('-- Best XI --');
const bx = JSON.parse(run(`GameState.bestXI = { formation: '433', picks: {} };
    var old = __next(), young = __next();
    [old, young].forEach(function (x) { x.everClient = true; x.agentId = null; x.position = 'ST'; x.archived = true; });
    old.ability = 70; old.peakAbility = 88;                        // declined from 88
    young.ability = 82; young.peakAbility = 82;
    var legacy = __next(); legacy.everClient = true; legacy.position = 'ST'; legacy.ability = 72; legacy.peakAbility = 72;   // a save older than peakAbility
    legacy.history.ability = [{ t: 1, value: 79 }, { t: 2, value: 74 }];
    BestXI.openPicker('st'); var pick = lastSheet;
    BestXI.pick('st', old.id);
    var el = { innerHTML: '' }; BestXI.render(el); var h = el.innerHTML;
    return JSON.stringify({ order: pick.indexOf(UI.esc(old.name)) < pick.indexOf(UI.esc(young.name)) && pick.indexOf(UI.esc(young.name)) < pick.indexOf(UI.esc(legacy.name)),
        shows88: pick.slice(pick.indexOf(UI.esc(old.name))).indexOf('88') >= 0 && pick.slice(pick.indexOf(UI.esc(old.name)), pick.indexOf(UI.esc(young.name))).indexOf('70') < 0,
        pitch: h.indexOf('>88<') >= 0, avg: h.indexOf('88.0') >= 0, legacy: peakAbilityOf(legacy), plain: peakAbilityOf({ ability: 61 }) });`));
check('the picker sorts by career high and shows it: a striker who peaked at 88 and has fallen to 70 tops one at 82', bx.order && bx.shows88, JSON.stringify(bx));
check('...and on the pitch and in the XI average he stays 88', bx.pitch && bx.avg, JSON.stringify(bx));
check('...a player from an older save takes his career high from his rating history (79, not 72)', bx.legacy === 79 && bx.plain === 61, JSON.stringify(bx));

// ---------------- 5. sponsorships count for more, wages a little less ----------------
console.log('-- sponsorships and wages --');
const ec = JSON.parse(run(`var out = {};
    // the wage level: 90% everywhere, less again below club reputation 58
    out.scale = [70, 58, 50, 40, 30].map(function (r) { return Math.round(PlayerGen.wageScale(r) * 1000) / 1000; });
    var old = function (a, rep) { var w = 1.4 * Math.pow(a, 2) * Math.pow(1.024, Math.max(0, a - 50)); if (a > 76) w *= Math.pow(1.12, a - 76); w *= Math.max(0.4, Math.min(3.0, Math.pow(rep / 58, 1.1))); return w; };
    out.ratio = [[80, 80], [60, 50], [45, 30]].map(function (x) { return Math.round(PlayerGen.wageFor(x[0], x[1]) / old(x[0], x[1]) * 100) / 100; });
    // a client concedes up to 5 points more of his sponsorships than of his wage
    var p = __next(); p.potential = 70; GameState.agency.reputation = 60;
    var m = Agency.maxSignCommissions(p, 3); out.sign = [m.wage, m.sponsor];
    var mc = Agency.maxCommissions(p); out.rep = [mc.wage, mc.sponsor];
    // a third-division regular draws a sponsor after 10 league games (25 until now)
    var c3 = Clubs.allClubs.find(function (c) { return c.country === 'England' && c.tier === 3; });
    var q = __next(); q.clubId = c3.id; q.ability = 55; q.potential = 60; q.age = 25;
    var apps = Sim._seasonLeagueApps; Sim._seasonLeagueApps = function () { return 11; };
    var ui = Upgrades.state(), oi = ui.officeIndex; ui.officeIndex = OFFICES.findIndex(function (o) { return o.sponsor === 'national'; });
    out.level11 = Sim._sponsorLevelFor(q);
    Sim._seasonLeagueApps = function () { return 9; }; out.level9 = Sim._sponsorLevelFor(q);
    // a national deal is worth about 1,300 a week (it was 1,000): per year 1300 x 84, give or take the spread
    var tm = Dialogue.traitMult; Dialogue.traitMult = function () { return 1; };
    Sim._seasonLeagueApps = function () { return 0; };
    var c1 = Clubs.allClubs.find(function (c) { return c.country === 'England' && c.tier === 1; });
    var r = __next(); Agency.signPlayer(r, 10, 15, 3); r.clubId = c1.id; r.ability = 70; r.age = 24; r.injury = null; r.onLoanAt = null; r.sponsorDeals = []; r.sponsorIncome = 0; r._sponsorLead = true;
    GameState.inbox = GameState.inbox.filter(function (x) { return x.kind !== 'sponsor'; });
    Sim._sponsorOffers([]);
    var mail = GameState.inbox.find(function (x) { return x.kind === 'sponsor' && x.offer.playerId === r.id; });
    out.level = mail && mail.offer.level;
    out.perYear = mail ? mail.offer.options.map(function (o) { return o.weekly * 52 + o.annual; }) : [];
    Sim._seasonLeagueApps = apps; Dialogue.traitMult = tm; ui.officeIndex = oi;
    // a contract from before the rebalance is not read as overpay: a bench player at a small club, paid 1.7x his new worth
    var club = Clubs.allClubs.filter(function (c) { return c.reputation <= 32 && !isReserveClub(c.id); })[0];
    var b = __next(); Agency.signPlayer(b, 10, 15, 3); b.clubId = club.id; b.squadRole = 'rotation'; b.ability = club.reputation; b.age = 26; b._contractAbility = b.ability;
    b.morale = { club: 70, time: 70, wage: 70, agent: 70 }; b._renewStance = null;
    b.wage = Math.round(Agency.offeredWage(b, club, { loyalty: true, jitter: false, full: true }) * 1.7);
    out.clubRep = club.reputation; out.lostBelief = Agency.lostBelief(b, club);
    out.fresh = Agency.renewalStance(b, club);
    b._renewStance = null; GameState._migrateWageLevel.call({ players: [b] }); out.marked = b._oldWages === 1;
    out.legacy = Agency.renewalStance(b, club);
    return JSON.stringify(out);`));
check('wages: 90% of what they were, less again at small clubs (rep 50: -16%, 40: -25%, 30: -35%)',
    JSON.stringify(ec.scale) === JSON.stringify([0.9, 0.9, 0.836, 0.747, 0.647]) && ec.ratio[0] > 0.88 && ec.ratio[0] < 0.92 && ec.ratio[2] < 0.67, JSON.stringify(ec));
check('a client concedes up to 5 points more of his sponsorships than of his wage (at signing and after)', ec.sign[1] === ec.sign[0] + 5 && ec.rep[1] === ec.rep[0] + 5, JSON.stringify(ec));
check('a third-division regular draws a sponsor after 10 league games, not 25', ec.level11 === 'regional' && ec.level9 === null, JSON.stringify(ec));
check('a national deal is worth about 1,300 a week now (per year 80k-175k, was ~65k-130k)', ec.level === 'national' && ec.perYear.length > 0 && ec.perYear.every(v => v > 80000 && v < 175000), JSON.stringify(ec));
check('a bench player paid 1.7x his worth is let go, but not on a contract from before the wage rebalance (he is held)',
    !ec.lostBelief && ec.fresh === 'release' && ec.marked && ec.legacy === 'hold', JSON.stringify(ec));
const ag = fs.readFileSync(root + 'js/agency.js', 'utf8');
check('...and every new contract drops that mark', (ag.match(/p\._contractAbility = p\.ability; delete p\._oldWages;/g) || []).length === 4);

// ---------------- 6. second round: finds sort, promises kept at once, the morale sort ----------------
console.log('-- finds sort, promises, morale sort --');
const r2 = JSON.parse(run(`var out = {};
    // the finds list sorts by the scout's potential verdict, as on the Clients tab
    var a = __next(), b = __next(), c = __next();
    var rng = { }; rng[a.id] = { upper: 70, lower: 60 }; rng[b.id] = { upper: 85, lower: 75 }; rng[c.id] = { upper: 85, lower: 80 };
    var cr = Scouting.ceilingRange, er = Scouting.ensureReport;
    Scouting.ceilingRange = function (p) { return rng[p.id] || null; }; Scouting.ensureReport = function () {};
    a.ability = 60; b.ability = 50; c.ability = 40;
    ScoutingScreen.findsSort = 'ability'; ScoutingScreen.findsDir = 'desc';
    out.byAbility = ScoutingScreen.sortFinds([c, a, b]).map(function (p) { return p.id; }).join() === [a.id, b.id, c.id].join();
    ScoutingScreen.setFindsSort('potential');
    out.byPot = ScoutingScreen.sortFinds([a, b, c]).map(function (p) { return p.id; }).join() === [c.id, b.id, a.id].join();
    ScoutingScreen.setFindsSort('potential');   // again: turned round
    out.byPotAsc = ScoutingScreen.sortFinds([a, b, c]).map(function (p) { return p.id; }).join() === [a.id, b.id, c.id].join();
    out.label = ScoutingScreen.findsSortRows().indexOf(I18n.t('clients.sort.potential')) >= 0;
    Scouting.ceilingRange = cr; Scouting.ensureReport = er; ScoutingScreen.findsSort = 'ability'; ScoutingScreen.findsDir = 'desc';
    // a pledged move is kept, and leaves the notebook, the moment the move goes through
    var p = __next(); Agency.signPlayer(p, 10, 15, 3); p.morale = { club: 70, time: 70, wage: 70, agent: 70 }; p.injury = null;
    Dialogue.makePledge(p, 'moveSoon');
    var before = Agency.openPromises().filter(function (e) { return e.p === p; }).length;
    var to = Clubs.allClubs.find(function (x) { return x.id !== p.clubId && !isReserveClub(x.id); });
    var mails = GameState.inbox.length;
    var r = Agency._finalizeTransfer(p, { toClubId: to.id, fromClubId: p.clubId, fee: 0, wage: p.wage, term: 3, role: 'rotation', bonus: 0, credited: true });
    out.moved = r.ok && p.clubId === to.id; out.before = before;
    out.after = Agency.openPromises().filter(function (e) { return e.p === p; }).length;
    out.mail = GameState.inbox.slice(0, GameState.inbox.length - mails + 1).some(function (m) { return m.playerId === p.id && m.subject === I18n.t('dlg2.pledge.keptSubj', { name: p.name }); });
    // morale: a player with one bar in the red is the unhappier one, whatever the average
    Agency.clients().forEach(function (q) { q.agentId = null; });
    var young = __next(), red = __next(); [young, red].forEach(function (q) { q.agentId = 'me'; q.everClient = true; q.archived = false; q.retired = false; });
    young.morale = { club: 80, time: 70, wage: 70, agent: 70 }; red.morale = { club: 95, time: 15, wage: 95, agent: 95 };
    ClientsScreen.state = { filter: 'all', sort: 'morale', dir: 'asc', positions: [] };
    out.asc = ClientsScreen.sorted().map(function (x) { return x.p.id; }).join() === [red.id, young.id].join();
    ClientsScreen.state.dir = 'desc';
    out.desc = ClientsScreen.sorted().map(function (x) { return x.p.id; }).join() === [young.id, red.id].join();
    return JSON.stringify(out);`));
check('the finds list sorts by scouted potential (top of the range, then the bottom), and turns round on a second tap', r2.byAbility && r2.byPot && r2.byPotAsc && r2.label, JSON.stringify(r2));
check('a pledged move is kept the moment it goes through: gone from the notebook, with its mail', r2.moved && r2.before === 1 && r2.after === 0 && r2.mail, JSON.stringify(r2));
check('the morale sort ranks a player with a bar in the red as unhappier than a settled youngster (average 72 against 75)', r2.asc && r2.desc, JSON.stringify(r2));

// ---------------- 7. scouts: a minimum level, editing a running assignment, the trip home ----------------
console.log('-- scouts: minimum level, edits, recall --');
const sc = JSON.parse(run(`var out = {};
    // the level is a minimum: a top-division brief keeps the internationals a great scout turns up
    var top = [], weak = [], second = [];
    for (var i = 0; i < 400; i++) { var r = Scouts.rolledTalentFiltered(95, 18, { targetTier: 'top' }); if (r.ability != null) top.push(r.potential); }
    for (var j = 0; j < 400; j++) { var w = Scouts.rolledTalentFiltered(40, 18, { targetTier: 'top' }); if (w.ability != null) weak.push(w.potential); }
    for (var k = 0; k < 400; k++) { var t2 = Scouts.rolledTalentFiltered(60, 18, { targetTier: 'second' }); if (t2.ability != null) second.push(t2.potential); }
    out.topMin = Math.min.apply(null, top); out.top85 = top.filter(function (v) { return v >= 85; }).length / top.length;
    out.weakRate = weak.length / 400; out.weakMin = weak.length ? Math.min.apply(null, weak) : 99;
    out.secondMin = second.length ? Math.min.apply(null, second) : 0; out.secondN = second.length;
    out.order = Object.keys(Scouts.TIERS).join(); out.secondLabel = Scouts.tierLabel('second');
    // editing a running assignment at home: the talent attributes change, the clock restarts
    var a = GameState.agency; a.scouts = [];
    var s = { id: 'scE', name: 'Editor', quality: 70, maxTalentAge: 22, weeklyCost: 0, history: { ability: [] }, finds: [], region: (REGIONS_BY_COUNTRY[GameState.homeCountry] || [])[0].id, weeksUntilFind: 1 };
    a.scouts.push(s);
    var e1 = Scouts.editAssignment('scE', { maxTalentAge: 18, targetPos: 'ST', targetTier: 'second' });
    out.edited = e1.ok && e1.changed && s.maxTalentAge === 18 && s.targetPos === 'ST' && s.targetTier === 'second' && s.weeksUntilFind >= 6;
    s.weeksUntilFind = 2; var e2 = Scouts.editAssignment('scE', { maxTalentAge: 18, targetPos: 'ST', targetTier: 'second' });
    out.noChange = e2.ok && !e2.changed && s.weeksUntilFind === 2;
    out.noLeagueAtHome = Scouts.editAssignment('scE', { league: (COUNTRY_DIVS.Germany || [])[0] }).ok === false;
    // home recall: idle at once
    out.homeRecall = Scouts.setIdle('scE').ok && s.returnUntil == null && !s.region;
    // abroad: another league in the same country is fine, another country needs a recall
    var g = (COUNTRY_DIVS.Germany || []), sp = (COUNTRY_DIVS.Spain || []);
    s.league = g[0]; s.country = 'Germany'; s.quality = 99; s.weeksUntilFind = 1;
    var e3 = Scouts.editAssignment('scE', { league: g[1] });
    out.sameCountry = e3.ok && e3.changed && s.league === g[1] && s.weeksUntilFind >= 6;
    out.otherCountry = Scouts.editAssignment('scE', { league: sp[0] }).ok === false && s.league === g[1];
    // recalled from abroad: a week on the road, no new assignment until home, then a mail
    var aw = GameState.absWeek(), rc = Scouts.setIdle('scE');
    out.abroadRecall = rc.ok && rc.returning && s.returnUntil === aw + 1 && Scouts.returning(s);
    out.blocked = Scouts.assignRegion('scE', (REGIONS_BY_COUNTRY[GameState.homeCountry] || [])[0].id).ok === false;
    var rn = Rng.next; Rng.next = function () { return 0; };   // (the idle scout's stray find would fire on a 0)
    var mid = Scouts.tick(); Rng.next = rn;
    out.quietOnTheWay = mid.length === 0 && s.returnUntil === aw + 1;
    GameState.week += 1;
    var inb = GameState.inbox.length; Scouts.tick();
    out.home = s.returnUntil == null && !Scouts.returning(s) && GameState.inbox.length === inb + 1 && GameState.inbox.some(function (m) { return m.subject === I18n.t('scouts.backSubj', { name: 'Editor' }); });
    out.canGo = Scouts.assignRegion('scE', (REGIONS_BY_COUNTRY[GameState.homeCountry] || [])[0].id).ok === true;
    return JSON.stringify(out);`));
check('the level is a minimum: a quality-95 scout on a top-division brief still finds internationals (85+), never below 70', sc.topMin >= 70 && sc.top85 > 0.5, JSON.stringify(sc));
check('...a weak scout on the same brief rarely finds anyone, and never below it', sc.weakRate < 0.25 && sc.weakMin >= 70, JSON.stringify(sc));
check('a 2nd-division step sits between the 3rd tier and the top division (63+)', sc.order === 'any,dev,pro,second,top,elite,legend' && sc.secondN > 0 && sc.secondMin >= 63 && sc.secondLabel === '2nd-division talent', JSON.stringify(sc));
check('a running assignment at home: max age, position and minimum level change, and the report clock restarts', sc.edited && sc.noChange, JSON.stringify(sc));
check('...the region cannot change without a recall; a recall at home is immediate', sc.noLeagueAtHome && sc.homeRecall, JSON.stringify(sc));
check('abroad: another league in the same country needs no recall (clock restarts), another country does', sc.sameCountry && sc.otherCountry, JSON.stringify(sc));
check('recalled from abroad: a week on the way back, no new assignment, no finds', sc.abroadRecall && sc.blocked && sc.quietOnTheWay, JSON.stringify(sc));
check('...then home, with a mail, and free to be posted again', sc.home && sc.canGo, JSON.stringify(sc));

// ---------------- 8. the Assignment tab, World Class, sharper elite scouts ----------------
console.log('-- assignment tab, World Class --');
const at = JSON.parse(run(`var out = {}, a = GameState.agency; a.scouts = [];
    var reg = (REGIONS_BY_COUNTRY[GameState.homeCountry] || [])[0].id, g = COUNTRY_DIVS.Germany;
    var s = { id: 'scT', name: 'Tabby', quality: 99, maxTalentAge: 22, weeklyCost: 0, history: { ability: [] }, finds: [], region: reg, weeksUntilFind: 2 };
    a.scouts.push(s); ScoutCard.state = {};
    var h = ScoutCard.tabAssignment(s);
    out.parts = h.indexOf(I18n.t('sc.where')) >= 0 && h.indexOf(I18n.t('sc.talentAttrs')) >= 0 && h.indexOf(I18n.t('sc.talentAttrsHint')) >= 0 && h.indexOf(I18n.t('sc.lockedRegion')) >= 0;
    out.orBetter = h.indexOf('Top-division talent or better') >= 0 && h.indexOf('Minimum level') >= 0;
    out.saveOff = /<button[^>]*disabled[^>]*>Save changes/.test(h);
    ScoutCard.draft('scT', 'targetPos', 'ST');
    var h2 = ScoutCard.tabAssignment(s);
    out.draft = s.targetPos == null && ScoutCard.ctx('scT').draft.targetPos === 'ST' && h2.indexOf(I18n.t('sc.changed')) >= 0 && !/<button[^>]*disabled[^>]*>Save changes/.test(h2);
    ScoutCard.saveChanges('scT');
    out.saved = s.targetPos === 'ST' && s.weeksUntilFind >= 6 && !ScoutCard.ctx('scT').draft;
    // abroad: the league is open, the country locked
    s.region = null; s.league = g[0]; s.country = 'Germany'; s.weeksUntilFind = 2; ScoutCard.ctx('scT').scope = 'international';
    Agency.hasIntlLicence = function () { return true; };
    var h3 = ScoutCard.tabAssignment(s);
    var lsel = (h3.match(/<select[^>]*id="scIntlL_scT"[^>]*>/) || [''])[0], csel = (h3.match(/<select[^>]*id="scIntlC_scT"[^>]*>/) || [''])[0];
    out.abroadOpen = lsel.indexOf("ScoutCard.draft('scT','league'") >= 0 && lsel.indexOf('disabled') < 0 && csel.indexOf('disabled') >= 0 && h3.indexOf(I18n.t('sc.recallAbroad')) >= 0;
    ScoutCard.draft('scT', 'league', g[1]); ScoutCard.saveChanges('scT');
    out.leagueSaved = s.league === g[1] && s.country === 'Germany' && s.weeksUntilFind >= 6;
    ScoutCard.recall('scT');
    var h4 = ScoutCard.tabAssignment(s);
    out.backCard = h4.indexOf(I18n.t('sc.returningTitle', { country: 'Germany' })) >= 0 && /<button[^>]*disabled[^>]*>Set assignment/.test(h4) && ScoutCard.statusText(s) === I18n.t('sc.statusReturning', { country: 'Germany' });
    // World Class 95-99 above International Superstar 90-94, everywhere
    out.wc = Scouting.tierLabel(97, 'England') + '|' + Scouting.tierLabel(92, 'England') + '|' + Scouting.tierLabel(96, 'Switzerland');
    var p = { report: { estPotential: 96, country: 'England' } }, q = { report: { estPotential: 91, country: 'Netherlands' } };
    out.range = JSON.stringify(Scouting.ceilingRange(p)) + JSON.stringify(Scouting.ceilingRange(q));
    out.err = [70, 80, 90, 99].map(function (x) { return Math.round(Scouting.errorMargin(x) * 1000) / 1000; });
    out.pro = Scouts.tierLabel('pro');
    return JSON.stringify(out);`));
check('the tab has "Where to scout" and "Talent attributes" with the narrow-the-search note; the region lock is explained', at.parts, JSON.stringify(at));
check('..."Minimum level" with "or better" levels; Save changes is off until something changes', at.orBetter && at.saveOff, JSON.stringify(at));
check('...a change waits in a draft, marked, until Save changes, which restarts the report clock', at.draft && at.saved, JSON.stringify(at));
check('abroad the league stays open and the country locked; saving another league keeps the country', at.abroadOpen && at.leagueSaved, JSON.stringify(at));
check('recalled from abroad, the tab says so and is shut for the week', at.backCard, JSON.stringify(at));
check('World Class (95-99) sits above International Superstar (90-94) in every country', at.wc === 'World Class|International Superstar|World Class' && at.range === '{"lower":95,"upper":99}{"lower":90,"upper":94}', JSON.stringify(at));
check('elite scouts read sharper: ±10.8% at 80 narrowing to ±5% at 99 (70 unchanged)', JSON.stringify(at.err) === JSON.stringify([0.134, 0.108, 0.078, 0.05]), JSON.stringify(at.err));
check('the 3rd-tier level is just "3rd tier"', at.pro === '3rd tier', at.pro);

check('no engine errors: ' + errors.slice(0, 3).join(' | '), errors.length === 0);
if (failed) process.exit(1);
