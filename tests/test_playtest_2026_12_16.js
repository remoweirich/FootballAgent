// Playtest fixes 2026-12-16 (the 13-point list):
//   1. spotlight talk from 9.0 / a hat-trick, and a hat-trick gets one chat, never two
//   2. real rivalries (js/rivalries-data.js): every id exists, no derby by region
//   3. a chat only says what he really did
//   4. nothing about a final before you have seen it (chats, mails, achievements)
//   5. an injury is about last week: a player reported hurt does not play this week
//   6. "push the deal" brings a real sponsor offer
//   7. Prestige shop: Postpone retirement, Smooth talking
//   8. Client History: the Clients tab's position filter
//   9. competition names open the competition, trophies its history; the history button comes first
//  10. claiming a broken record with reputation and Prestige full: a warning, then your choice
//  11. the win-bonus notes, the career line of the farewell and the international final, in every language
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const errors = [];
const mkEl = () => ({ innerHTML: '', style: {}, classList: { add() {}, remove() {}, toggle() {} }, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, appendChild() {} });
const els = { app: mkEl(), lgSection: mkEl() };
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Math, Date, JSON,
    indexedDB: undefined, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { addEventListener() {}, getElementById: id => els[id] || null, createElement: mkEl, querySelector: () => null, querySelectorAll: () => [], head: { appendChild() {} }, documentElement: { style: {}, setAttribute() {} } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
sb.__sheet = ''; sb.__went = []; sb.__said = []; sb.__result = [];
sb.Router = { register() {}, link: (a, b) => `#${a}/${encodeURIComponent(b).replace(/'/g, '%27')}`, refresh() {}, go: h => sb.__went.push(h), sheet: h => { sb.__sheet = h; },
    result: t => sb.__result.push(t), closeSheet() { sb.__sheet = ''; }, isFreshNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of ['en', 'de', 'es', 'fr', 'it', 'nl', 'pt'].map(l => 'i18n-' + l + '.js').concat(['shim.js', 'screen-leagues.js', 'screen-intl.js', 'screen-intl-americas.js', 'screen-intl-caf.js', 'screen-intl-asia.js',
    'screen-nation.js', 'screen-clients.js', 'screen-club.js', 'screen-agency.js', 'screen-client-detail.js', 'screen-livesim.js', 'screen-dialogue.js']))
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
const J = c => JSON.parse(run(c));
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 700) : '')); if (!c) failed = true; };

run(`Clubs.init(); GameState.startNewGame('England', 'T', 'Alex Mercer'); Rng.seed(1612); GameState.save = function () {}; I18n.locale = 'en';
    __pool = GameState.players.filter(function (x) { return !x.agentId && x.clubId && !x.retired && !x.onLoanAt && x.age > 20 && x.age < 29; }); __k = 0;
    __client = function (pos, clubId) { var p = __pool.find(function (q, i) { return i >= (clubId ? 0 : __k) && (!pos || q.position === pos) && (!clubId || q.clubId === clubId) && !q.agentId; });
        p.agentId = 'me'; p.everClient = true; p.morale = PlayerGen.freshMorale(); p.contractUntilSeason = GameState.seasonStartYear + 3; if (!clubId) __k = __pool.indexOf(p) + 1; return p; };
    __clean = function () { var a = GameState.agency; a.talkProposals = []; a.pendingScenes = []; a.talkTokens = 3; GameState.attendWindow = null; Agency.clients().forEach(function (p) { p._lastTalkAbs = null; p.moraleCase = null; }); };
    __chance = Dialogue._talkChance;
    return 1;`);

// ---------------- 1. spotlight and hat-trick ----------------
console.log('-- 1. spotlight and hat-trick --');
const sp = J(`var p = __client('ST'), club = Clubs.getClubById(p.clubId), opp = Clubs.allClubs.find(function (c) { return c.division === club.division && c.id !== club.id && !Rivalries.between(club, c); });
    var play = function (x, chance, big, tokens) { __clean(); if (tokens != null) GameState.agency.talkTokens = tokens; Dialogue._talkChance = function () { return chance; };
        Dialogue.onMatchPlayed(club.division, club.id, opp.id, [Object.assign({ p: p, g: 0, a: 0, rating: 7, full: true }, x)], [], !!big);
        var props = GameState.agency.talkProposals.map(function (e) { return e.type; }), q = GameState.agency.pendingScenes.map(function (e) { return e.type; }); Dialogue.settleTalks();
        return [props.join(), q.join(), GameState.agency.pendingScenes.map(function (e) { return e.type; }).join()]; };
    var refill = Dialogue.TALKS.refill;
    var out = { r85: play({ rating: 8.5 }, 1), r90: play({ rating: 9.0 }, 1), two: play({ g: 2, rating: 8.9 }, 1), three: play({ g: 3, rating: 8.9 }, 1), threeNo: play({ g: 3, rating: 9.6 }, 0) };
    Dialogue.TALKS.refill = 0; out.threeBroke = play({ g: 3, rating: 9.6 }, 1, false, 0); Dialogue.TALKS.refill = refill;
    // two games in one week: a great rating, then the hat-trick. One chat, and it is about the hat-trick
    __clean(); Dialogue._talkChance = function () { return 1; };
    [[0, 9.2], [3, 9.4]].forEach(function (g) { Dialogue.onMatchPlayed(club.division, club.id, opp.id, [{ p: p, g: g[0], a: 0, rating: g[1], full: true }], [], false); });
    var e = GameState.agency.talkProposals; out.both = [e.length, e[0] && e[0].g, GameState.agency.pendingScenes.length];
    Dialogue._talkChance = __chance; __clean();
    return JSON.stringify(out);`);
check('an 8.5 or two goals are a good day at the office: no talk', sp.r85[0] === '' && sp.two[0] === '' && sp.two[1] === '', sp);
check('a 9.0 or a hat-trick is one', sp.r90[0] === 'spotlight' && sp.three[0] === 'spotlight', sp);
check('a hat-trick gets the big talk OR the short call, never both', sp.three[1] === '' && sp.three[2] === 'spotlight' && sp.threeNo[0] === '' && sp.threeNo[2] === 'hattrick', sp);
check('...also when the talk budget is empty, and with two games in a week', sp.threeBroke[0] === 'spotlight' && sp.threeBroke[2] === 'hattrick' && sp.both.join() === '1,3,0', sp);

// ---------------- 2. rivalries ----------------
console.log('-- 2. rivalries --');
const rv = J(`var bad = [], n = 0, dup = [];
    Object.keys(RIVALRIES).forEach(function (c) { ['derby', 'classic'].forEach(function (k) { (RIVALRIES[c][k] || []).forEach(function (row) {
        if (row.length < 2 || new Set(row).size !== row.length) dup.push(row.join('/'));
        row.forEach(function (id) { n++; var cl = Clubs.getClubById(id); if (!cl) bad.push(c + ': ' + id); else if (cl.country !== c) bad.push(id + ' plays in ' + cl.country + ', not ' + c); }); }); }); });
    var b = function (x, y) { return Rivalries.between(Clubs.getClubById(x), Clubs.getClubById(y)); };
    return JSON.stringify({ bad: bad, dup: dup, n: n, countries: Object.keys(RIVALRIES).length, everton: b('Liverpool', 'Everton'), united: b('Manchester United', 'Liverpool'), leeds: b('Liverpool', 'Leeds'),
        volendam: b('ajax', 'volendam'), klassieker: b('feyenoord', 'ajax'), abroad: b('ajax', 'Liverpool'), self: b('ajax', 'ajax'),
        made: [Rivalries.between({ id: 'x1', country: 'Nowhere', region: 'r', reputation: 60 }, { id: 'x2', country: 'Nowhere', region: 'r', reputation: 62 }), Rivalries.between({ id: 'x1', country: 'Nowhere', region: 'r', reputation: 60 }, { id: 'x3', country: 'Nowhere', region: 'r', reputation: 40 })] });`);
check('every club in the rivalry lists exists and plays in that country, in all nine countries', !rv.bad.length && !rv.dup.length && rv.countries === 9 && rv.n > 300, rv);
check('neighbours are a derby, old rivals a classic, either way round', rv.everton === 'derby' && rv.united === 'classic' && rv.klassieker === 'classic', rv);
check('Liverpool against Leeds and Ajax against Volendam are ordinary games', rv.leeds === null && rv.volendam === null && rv.abroad === null && rv.self === null, rv);
check('a created country: same region and about the same size', rv.made.join() === 'derby,', rv.made);
const bn = J(`Dialogue._talkChance = function () { return 1; };
    var div = Clubs.getClubById('Liverpool').division, giants = Dialogue._divisionGiants(div), big = giants[0];
    var small = Clubs.allClubs.find(function (c) { return c.division === div && giants.indexOf(c.id) < 0 && !Rivalries.between(c, Clubs.getClubById(big)); });
    var p = __client(null, small.id); p.squadRole = 'starter'; var out = {};
    var bench = function (h, a) { __clean(); p.morale.club = 80; p._lastBigBench = null; p.injury = null; Dialogue.onMatchPlayed(div, h, a, [], [], false); var e = GameState.agency.talkProposals.filter(function (x) { return x.playerId === p.id; })[0]; return e ? e.bench : null; };
    out.visit = bench(small.id, big); out.away = bench(big, small.id);
    Dialogue._talkChance = __chance; __clean(); return JSON.stringify(out);`);
check('a giant is a big game when it comes to his ground, not when he goes there', bn.visit === 'giant' && bn.away === null, bn);

// ---------------- 3. the chat says what happened ----------------
console.log('-- 3. true to the game --');
const tr = J(`var gk = __client('GK'), st = Agency.clients().find(function (p) { return p.position === 'ST'; }), opp = Clubs.allClubs.find(function (c) { return c.id !== gk.clubId; }).id;
    var line = function (p, e) { var s = Dialogue.buildMomentScene(Object.assign({ playerId: p.id, oppId: opp, talk: true }, e)); return (s.notes || []).join(' | '); };
    return JSON.stringify({ gk: line(gk, { type: 'spotlight', why: 'final', g: 0, rating: 9.4 }), goal: line(st, { type: 'spotlight', why: 'final', g: 1, rating: 8 }), three: line(st, { type: 'spotlight', why: 'match', g: 3, rating: 8 }), hat: line(st, { type: 'hattrick', g: 4 }),
        rated: line(gk, { type: 'spotlight', why: 'match', g: 0, rating: 9.1 }) });`);
check('a keeper with a great final is announced with his rating, not as a scorer', /rated 9\.4 in the final/.test(tr.gk) && !/scored/.test(tr.gk), tr);
check('a scorer with his goal, a hat-trick with its goals', /scored in the final/.test(tr.goal) && /3 goals/.test(tr.three) && /4 goals/.test(tr.hat) && /9\.1/.test(tr.rated), tr);

// ---------------- 4. no spoilers ----------------
console.log('-- 4. finals you have not watched --');
const hd = J(`__clean(); GameState.inbox = [];
    var p = Agency.clients()[0], q = Agency.clients()[1], aw = GameState.absWeek();
    GameState.attendWindow = { week: GameState.week, pointer: -1, watched: 0, finals: [{ id: 'f1', clients: [{ playerId: p.id }] }, { id: 'f2', clients: [{ playerId: q.id }, { playerId: p.id }] }, { id: 'f3', clients: [] }] };
    GameState.agency.pendingScenes = [{ type: 'benched', playerId: p.id, talk: true }, { type: 'hattrick', playerId: q.id }, { type: 'invite', playerId: p.id }, { type: 'spotlight', why: 'sponsor', playerId: p.id, talk: true }];
    GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: 'left out', body: '', ttl: 4, matchNews: true });
    GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: 'other', body: '', ttl: 4 });
    Attend.holdSpoilers();
    var held = function () { return GameState.agency.pendingScenes.map(function (e) { return Attend.sceneHeld(e) ? 1 : 0; }).join(''); }, subj = function () { return GameState.inbox.map(function (m) { return m.subject; }).sort().join(); };
    var out = { before: held(), mails: subj(), ach: Attend.holdMail({ kind: 'news', subject: 'achievement', body: '' }) };
    Attend.watch(0); out.one = held(); out.mailsOne = subj(); out.mine = Attend.holdMail({ kind: 'news', subject: 'record', body: '' }, p.id);
    Attend.watch(1); out.two = held(); out.mailsTwo = subj(); out.free = Attend.holdMail({ kind: 'news', subject: 'x', body: '' }, p.id);
    Attend.finalizeWindow(); out.all = subj(); out.end = held();
    __clean(); return JSON.stringify(out);`);
check('chats about the week\'s games wait for the final he is in; an invitation or a sponsor does not', hd.before === '1100', hd);
check('the "left out" mail waits with them, other mail comes through', hd.mails === 'other', hd);
check('he is in a later final too: both must be seen first', hd.one === '1100' && hd.mailsOne === 'other' && hd.two === '0000' && hd.mailsTwo.includes('left out'), hd);
check('achievements wait for the last final, records for his', hd.ach && hd.mine && !hd.free && /record/.test(hd.mailsTwo) && !/achievement/.test(hd.mailsTwo) && /achievement/.test(hd.all) && hd.end === '0000', hd);
const real = J(`['Arsenal', 'Liverpool', 'Manchester City', 'Barcelona', 'Real Madrid', 'Bayern Munich', 'PSG'].forEach(function (c) { for (var i = 0; i < 3; i++) __client(null, c); });
    GameState.agency.balance = 1e9; var bad = [], hidden = 0, inj = 0, injBad = [], early = [];
    var apps = function (p) { return seasonTotals(p, GameState.seasonStartYear).apps; };
    for (var w = 0; w < 46; w++) {
        var a0 = {}, i0 = {}; Agency.clients().forEach(function (p) { a0[p.id] = apps(p); i0[p.id] = !!p.injury; });
        GameState.agency.pendingScenes = []; var r = Sim.advanceWeek();
        Agency.clients().forEach(function (p) { if (p.injury && !i0[p.id] && a0[p.id] != null) { inj++; if (apps(p) !== a0[p.id]) injBad.push(GameState.week + ' ' + p.name + ' ' + a0[p.id] + '>' + apps(p)); } });
        var W = GameState.attendWindow; if (!W) continue;
        hidden++; var inIt = {}; W.finals.forEach(function (m) { m.clients.forEach(function (c) { inIt[c.playerId] = 1; }); });
        GameState.agency.pendingScenes.forEach(function (e) { if (Attend.MATCH_SCENES.has(e.type) && e.why !== 'sponsor' && inIt[e.playerId] && !Attend.sceneHeld(e)) bad.push(GameState.week + ' ' + e.type); });
        GameState.inbox.forEach(function (m) { if (m.matchNews && m.abs === GameState.absWeek() && inIt[m.playerId]) bad.push(GameState.week + ' mail'); });
    }
    return JSON.stringify({ bad: bad, hidden: hidden, inj: inj, injBad: injBad, week: GameState.week });`);
check('a season played through: not one chat or mail about an unwatched final gets out', real.hidden > 0 && !real.bad.length, real);

// ---------------- 5. injuries ----------------
console.log('-- 5. injuries --');
check('a player reported hurt on Monday was hurt last week: he plays no game in the week that follows', real.inj > 5 && !real.injBad.length, real);

// ---------------- 6. the sponsor you were promised ----------------
console.log('-- 6. sponsors --');
const so = J(`var p = Agency.clients()[0], aw = GameState.absWeek(); GameState.inbox = []; p.injury = null; p.onLoanAt = null; p.sponsors = []; p.moraleCase = null; p.retiringThisSeason = false;
    p._sponsorSeason = GameState.seasonStartYear;   // he has had this season's approach
    var mine = function () { return GameState.inbox.filter(function (m) { return m.kind === 'sponsor' && m.offer.playerId === p.id; }); };
    var out = { n1: Dialogue._pushSponsors(p), lead: !!p._sponsorLead }; Agency.clients().forEach(function (x) { if (x !== p) x._sponsorSeason = GameState.seasonStartYear; });
    Sim._sponsorOffers([]); out.offers = mine().length; out.used = !p._sponsorLead;
    var before = mine()[0] && mine()[0].offer.options.map(function (o) { return o.weekly; }); out.n2 = Dialogue._pushSponsors(p); out.up = before && mine()[0].offer.options.every(function (o, i) { return o.weekly > before[i] || before[i] < 100; });
    GameState.inbox = []; p.injury = { name: 'x', weeksOut: 3 }; p._sponsorLead = false; out.n3 = Dialogue._pushSponsors(p); out.later = p._coverBoost === true && !p._sponsorLead; p.injury = null; p._coverBoost = false;
    return JSON.stringify(out);`);
check('"push the deal": a sponsor offer is in the inbox a week later, even after this season\'s approach', so.lead && so.offers === 1 && so.used && /next week/.test(so.n1), so);
check('...with an offer on the desk its terms go up instead; a man who cannot sign one gets a better one next time', so.up && /gone up/.test(so.n2) && so.later, so);

// ---------------- 7. Prestige shop ----------------
console.log('-- 7. prestige shop --');
const pr = J(`var a = GameState.agency, out = {}; a.prestigeItems = { insider: 1, network: 0, instant: 0 };   // a save from before these items
    a.prestige = 5; out.buy = [Agency.buyPrestigeItem('postpone').ok, a.prestige, Agency.prestigeItem('postpone'), Agency.buyPrestigeItem('postpone').ok];
    a.prestige = 5; Agency.buyPrestigeItem('postpone'); a.prestige = 5; out.full = [Agency.prestigeItem('postpone'), Agency.prestigeBlock('postpone')];
    out.smooth = [Agency.buyPrestigeItem('smooth').ok, a.prestige, Agency.prestigeItem('smooth'), Agency.prestigeItem('insider')];
    var el = { innerHTML: '' }; ReputationScreen.render(el); out.ui = ['postpone', 'smooth'].every(function (k) { return el.innerHTML.indexOf(I18n.t('pr.shop.' + k)) >= 0 && el.innerHTML.indexOf(I18n.t('pr.where.' + k)) >= 0; }) && !/pr\\.(shop|item|where|desc)\\./.test(el.innerHTML);
    return JSON.stringify(out);`);
check('Postpone retirement costs 4, at most 2 in stock, older saves included', pr.buy.join() === 'true,1,1,false' && pr.full.join() === '2,full', pr);
check('Smooth talking costs 5; both are in the shop and the item list', pr.smooth.join() === 'true,0,1,1' && pr.ui, pr);
const pp = J(`var p = Agency.clients()[2], out = {}; p.retireDelays = 0; p.age = 35; p.retireAge = 36; p.retiringThisSeason = false;
    out.not = [Agency.postponeBlock(p), ClientDetail.retireCard(p)]; p.retiringThisSeason = true;
    out.card = /openPostpone/.test(ClientDetail.retireCard(p)); ClientDetail.openPostpone(p.id); out.sheet = /doPostpone/.test(__sheet) && /gamble/.test(__sheet);
    __said = null; var show = DialogueView.show; DialogueView.show = function (s, done) { __said = s; if (done) done(); };
    ClientDetail.doPostpone(p.id); DialogueView.show = show;
    out.after = [p.retiringThisSeason, p.retireAge, p.retirePostponed, p.retireDelays, Agency.prestigeItem('postpone'), __sheet];
    out.chat = !!__said && __said.momentType === 'playson' && !!__said.open.text && __said.choices.length === 2; out.label = I18n.t('dlg2.scene.playson');
    // he is on the pitch next season, and announces it again (Sim._rollNewSeason: age >= retireAge - 1)
    out.again = p.age >= p.retireAge - 1;
    GameState.agency.prestigeItems.postpone = 9; p.retiringThisSeason = true; Agency.postponeRetirement(p); p.retiringThisSeason = true; Agency.postponeRetirement(p); p.retiringThisSeason = true;
    out.max = [p.retirePostponed, Agency.postponeBlock(p), Agency.postponeRetirement(p).ok, /openPostpone/.test(ClientDetail.retireCard(p)), Agency.prestigeItem('postpone')];
    GameState.agency.prestigeItems.postpone = 0; p.retirePostponed = 0; out.none = /#reputation/.test(ClientDetail.retireCard(p)); p.retiringThisSeason = false;
    return JSON.stringify(out);`);
check('only for a client who has announced it: the card, the question, then one more season', pp.not.join() === 'notRetiring,' && pp.card && pp.sheet && pp.after.join() === 'false,36,1,0,1,', pp);
check('he tells you himself that he wants to go on, and may announce it again next summer', pp.chat && pp.label === 'One more season' && pp.again, pp);
check('three times per player and no more; without one in stock the card points to the shop', pp.max.join() === '3,used,false,false,7' && pp.none, pp);
const sm = J(`var p = Agency.clients()[3], out = {}; p.onLoanAt = null; p.pendingTransfer = null; p.moraleLock = null; p.injury = null; p._signedAbs = null; p.wage = 100; p.morale = { club: 80, time: 80, wage: 4, agent: 80 };
    p.moraleCase = { dim: 'wage', stage: 2, sinceAbsWeek: GameState.absWeek() - 5, promise: null }; GameState.agency.prestigeItems.smooth = 1;
    out.bars = (ClientDetail.tabMorale(p).match(/openMoraleBar/g) || []).length; out.high = Agency.smoothBlock(p, 'club');
    ClientDetail.openMoraleBar(p.id, 'wage'); out.sheet = /doSmooth/.test(__sheet) && !/disabled/.test(__sheet);
    ClientDetail.openMoraleBar(p.id, 'club'); out.greyed = /disabled/.test(__sheet);
    ClientDetail.doSmooth(p.id, 'wage'); out.now = [p.morale.wage, p.moraleCase === null, Agency.prestigeItem('smooth'), Agency.smoothLeft(p, 'wage'), Agency.smoothBlock(p, 'wage')];
    out.pill = /held at 70, 26 wk/.test(ClientDetail.tabMorale(p));
    var y0 = GameState.seasonStartYear, w0 = GameState.week, low = 100, opened = false;
    for (var i = 0; i < 25; i++) { GameState.week++; if (GameState.week > 52) { GameState.week = 1; GameState.seasonStartYear++; } p.contractUntilSeason = GameState.seasonStartYear + 3; Sim._morale([]); low = Math.min(low, p.morale.wage); if (p.moraleCase && p.moraleCase.dim === 'wage') opened = true; }
    out.held = [low, opened, Agency.smoothLeft(p, 'wage')];
    for (var j = 0; j < 6; j++) { GameState.week++; if (GameState.week > 52) { GameState.week = 1; GameState.seasonStartYear++; } Sim._morale([]); }
    out.over = [p.morale.wage < 70, p.moraleHold === undefined]; GameState.week = w0; GameState.seasonStartYear = y0;
    ClientDetail.openMoraleBar(p.id, 'wage'); out.shop = /#reputation/.test(__sheet) && !/doSmooth/.test(__sheet);
    // it is a floor: morale may still rise above
    GameState.agency.prestigeItems.smooth = 1; p.morale.wage = 10; Agency.useSmoothTalk(p, 'wage'); p.morale.wage = 88; Agency.holdMorale(p); out.floor = p.morale.wage; delete p.moraleHold;
    return JSON.stringify(out);`);
check('every morale bar can be tapped; Smooth talking is offered on a low one, greyed out on one at 70 or more', sm.bars === 4 && sm.sheet && sm.high === 'high' && sm.greyed, sm);
check('wage morale 4 becomes 70 and the complaint about it is settled', sm.now.join() === '70,true,0,26,active' && sm.pill, sm);
check('it holds for 26 weeks on a wage he would hate, then slides again', sm.held[0] === 70 && sm.held[1] === false && sm.held[2] === 1 && sm.over.join() === 'true,true', sm);
check('none in stock: the sheet points to the shop. The hold is a floor, not a ceiling', sm.shop && sm.floor === 88, sm);

// ---------------- 8. Client History filter ----------------
console.log('-- 8. client history --');
const ch = J(`__client('GK'); __client('CB'); __client('ST'); var st = ClientHistory.state, el = { innerHTML: '' }, pos = function () { return Array.from(new Set(ClientHistory.sorted().map(function (r) { return r.p.position; }))).sort().join(); }, out = {};
    ClientHistory.render(el); out.btn = /ClientHistory\\.pickPositions/.test(el.innerHTML) && !/>DEF</.test(el.innerHTML) && !/>ATT</.test(el.innerHTML);
    ClientHistory.pickPositions(); out.sheet = ClientHistory.POSITIONS.every(function (x) { return __sheet.indexOf("ClientHistory.togglePos('" + x + "')") >= 0; });
    out.all = ClientHistory.sorted().length === ClientHistory.rows().length; ClientHistory.togglePos('CB'); out.cb = pos(); ClientHistory.togglePos('GK'); out.two = pos(); ClientHistory.togglePos('CB'); out.gk = pos();
    ClientHistory.clearPos(); out.clear = st.positions.length; out.own = ClientsScreen.state.positions.length; ClientsScreen.togglePos('ST'); out.apart = st.positions.length; ClientsScreen.clearPos();
    return JSON.stringify(out);`);
check('the Client History has the Clients tab\'s position picker instead of GK / DEF / MID / ATT', ch.btn && ch.sheet, ch);
check('one position, several, or all; the two screens keep their own choice', ch.all && ch.cb === 'CB' && ch.two === 'CB,GK' && ch.gk === 'GK' && ch.clear === 0 && ch.own === 0 && ch.apart === 0, ch);

// ---------------- 9. links and the history button ----------------
console.log('-- 9. competition links --');
const ln = J(`var out = {}, S = LeaguesScreen.state, open = function (c, club) { __went.length = 0; LeaguesScreen.openComp(c, club); return [__went.join(), S.country, S.tab, S.division, S.euComp].join('/'); };
    S.leagueView = 'ach'; out.league = open('CHAMP') + '/' + S.leagueView; out.cup = open('DFB'); out.eu = open('UEL'); out.intl = open('INTL_COPA') + '/' + IntlScreen.state.pick.CONMEBOL;
    var club = Clubs.getClubById('Liverpool'); out.po = open('PO', club.id) + '/' + S.leagueView; out.none = [compLink('U21', 'x'), compLink('INTL_FRIENDLY', 'x'), compLink('PO', 'x'), compLink(null, 'x')].join('');
    out.allPages = Object.keys(COMPETITIONS).filter(function (c) { return ['league', 'cup', 'cont'].indexOf(COMPETITIONS[c].type) >= 0 && !LeaguesScreen.hasPage(c); });
    GameState.clubHistory = { Liverpool: [{ year: 2026, division: 'PREM', position: 1, trophies: ['PREM', 'FACUP'] }] }; GameState.clubEuropeBest = { Liverpool: { UCL: { stage: 7, year: 2026 }, UEL: { stage: 4, year: 2027 } } };
    var el = { innerHTML: '' }; ClubScreen.state.tab = 'overview'; ClubScreen.render(el, 'Liverpool'); var h = el.innerHTML, best = h.slice(h.indexOf(I18n.t('club.bestEurope')));
    out.finishes = /class="ch-league"[^>]*><a class="comp-link"[^>]*openComp\\('PREM'\\)/.test(h) && h.indexOf('href="#comphist/FACUP"') >= 0;
    out.best = /openComp\\('UCL'\\)/.test(best) && best.indexOf('href="#comphist/UCL"') >= 0 && /openComp\\('UEL'\\)/.test(best);
    // the match sheet under a fixture
    var sheet = function (m, e) { var i = MatchView._reg1(Object.assign(m, { entry: Object.assign({ hg: 2, ag: 1, clients: [{ id: Agency.clients()[0].id, side: 'home', g: 1, a: 0, rating: 7.5, card: 0, full: true }] }, e) })); MatchView.open(i, 'home'); return __sheet; };
    var s1 = sheet({ h: 'Liverpool', a: 'Everton', hg: 2, ag: 1, comp: 'FACUP', label: compName('FACUP') + ' · Final', week: 46 });
    out.sheetCup = s1.indexOf("openComp('FACUP')") >= 0 && s1.indexOf(compName('FACUP') + '</a> · Final') >= 0;
    out.sheetPo = /openComp\\('PO','Liverpool'\\)/.test(sheet({ h: 'Liverpool', a: 'Everton', hg: 2, ag: 1, label: I18n.t('leagues.playoffs'), week: 46 }, { comp: 'PO' }));
    out.sheetIntl = /openComp\\('INTL_WC'\\)/.test(sheet({ intl: true, h: 'eng', a: 'ger', hg: 2, ag: 1, comp: 'INTL_WC', label: compName('INTL_WC'), week: 50 }));
    NationScreen.state.tab = 'overview'; NationScreen.render(el, 'bra'); out.nation = el.innerHTML.indexOf("openComp('INTL_WC')") >= 0 && el.innerHTML.indexOf('href="#comphist/INTL_WC"') >= 0;
    return JSON.stringify(out);`);
check('a league, a cup, a European and an international competition open at their current season', ln.league === 'leagues/England/tables/CHAMP/UCL/table' && /^leagues\/Germany\/dfb/.test(ln.cup) && /^leagues\/Europe\/.*UEL$/.test(ln.eu) && /^leagues\/International.*INTL_COPA$/.test(ln.intl), ln);
check('play-offs open in the club\'s division; what has no page of its own stays text', ln.po === 'leagues/England/tables/PREM/UEL/po' && ln.none === 'xxxx' && !ln.allPages.length, ln);
check('club page: competition names open the competition, trophies the history ("Best in Europe" too)', ln.finishes && ln.best, ln);
check('the match sheet\'s competition name opens the competition (cup, play-offs, international)', ln.sheetCup && ln.sheetPo && ln.sheetIntl, ln);
check('national team page: the same', ln.nation, ln);
const hb = J(`var out = {}, html = function () { LeaguesScreen.renderSection(); return document.getElementById('lgSection').innerHTML; }, first = function (c) { return html().replace(/^\\s+/, '').indexOf('<a class="gbtn" style="margin-bottom:var(--space-3)" href="#comphist/' + c + '"') === 0; };
    LeaguesScreen.openComp('PREM'); out.league = first('PREM'); LeaguesScreen.setLeagueView('fixtures'); out.fixtures = first('PREM'); LeaguesScreen.openComp('FACUP'); out.cup = first('FACUP');
    if (!LeaguesScreen.currentEurope()) GameState.league.europe = Europe.seed ? Europe.seed() : null;
    LeaguesScreen.openComp('UEL'); out.eu = LeaguesScreen.currentEurope() ? first('UEL') : 'n/a'; LeaguesScreen.openComp('INTL_NL'); out.intl = GameState.intl ? first('INTL_NL') : 'n/a';
    out.once = (html().match(/#comphist\\//g) || []).length; return JSON.stringify(out);`);
check('the history button is the first thing on every competition, same place and look', hb.league && hb.fixtures && hb.cup && hb.eu !== false && hb.intl !== false, hb);

// ---------------- 10. claiming at the limit ----------------
console.log('-- 10. claiming at the limit --');
const cl = J(`var LR = LeagueRecords, a = GameState.agency, lim = Agency.repLimit(), out = {}, s = LR.state(), p = Agency.clients()[0];
    // a clean record book: the weeks played above can hand a client a real record in this league, which
    // would still wait to be claimed and throw the counts below (this check failed now and then on that)
    Object.keys(s.broken).forEach(function (id) { if (id.indexOf('PREM:') === 0) { delete s.broken[id]; delete s.collected[id]; } });
    var put = function (k) { s.broken['PREM:' + k] = { pid: p.id, name: p.name, v: 999, year: GameState.seasonStartYear }; delete s.collected['PREM:' + k]; };
    var go = function (rep, pre, keys) { keys.forEach(put); a.reputation = rep; a.prestige = pre; __sheet = ''; if (keys.length > 1) LeaguesScreen.collectAllRecords('PREM'); else LeaguesScreen.collectRecord('PREM', keys[0]); return [Math.round(a.reputation * 100) / 100 - lim, a.prestige, LR.claimable('PREM').length, __sheet ? 1 : 0].join(); };
    out.room = go(lim - 3, 5, ['goals']); out.top = go(lim, 4.3, ['goals']);
    out.full = go(lim, 5, ['goals']); out.sheet = __sheet; out.tab = LeaguesScreen.leagueRecords('PREM'); out.pill = LR.counts('PREM').claimable;
    Router.closeSheet(); out.cancelled = LR.claimable('PREM').length;
    LeaguesScreen.collectRecord('PREM', 'goals', true); out.claimed = [LR.claimable('PREM').length, a.reputation === lim, a.prestige, LR.counts('PREM').claimable].join();
    out.all = go(lim, 4, ['goals', 'apps', 'assists']); out.allSheet = __sheet; LeaguesScreen.collectAllRecords('PREM', true); out.allDone = [LR.claimable('PREM').length, a.prestige].join();
    return JSON.stringify(out);`);
check('room in the reputation or in the Prestige: paid without a question (93/93 and 4.3 fills up to 5.0)', cl.room === '-2,5,0,0' && cl.top === '0,5,0,0', cl);
check('both full: the warning, with Claim in grey and Cancel in gold; nothing is taken yet', cl.full === '0,5,1,1' && /you will waste 1 prestige/.test(cl.sheet) && /btn--ghost"[^>]*collectRecord\('PREM','goals',true\)/.test(cl.sheet) && /btn--primary"[^>]*closeSheet\(\)[^>]*>Cancel/.test(cl.sheet) && cl.cancelled === 1, cl);
check('the button stays usable, and claiming clears the notification', /collectRecord\('PREM','goals'\)/.test(cl.tab) && !/lr-collect" disabled/.test(cl.tab) && cl.pill === 1 && cl.claimed === '0,true,5,0', cl);
check('"Collect all" pays what fits and asks once about the rest', cl.all === '0,5,2,1' && /waste 2 prestige/.test(cl.allSheet) && cl.allDone === '0,5', cl);

// ---------------- 11. final notes and career line in every language ----------------
console.log('-- 11. final notes, career line --');
const fn = J(`var out = { paid: [], kept: [], cv: [], cv1: [], bad: [] }, p = Agency.clients()[0], c = { playerId: p.id, side: 'away', played: true };
    var cup = { id: 'f1', homeId: 'Everton', awayId: p.clubId, homeName: 'A', awayName: 'B', hg: 1, ag: 2, compId: 'FACUP', clients: [c] }, real = careerTotal, one = null;
    careerTotal = function (x) { return one || { apps: 345, goals: 102, assists: 9 }; };
    var rs = seasonsActiveLeague, rb = careerByClub, tr = p.trophies; seasonsActiveLeague = function () { return one ? 1 : 12; };
    careerByClub = function () { return [1, 2, 3].slice(0, one ? 1 : 3).map(function () { return { agg: { apps: 5 } }; }); };
    ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt'].forEach(function (l) {
        I18n.locale = l;
        ['small', 'medium', 'large'].forEach(function (t) { GameState.agency.balance = 1e8;
            p._finalTalk = { matchId: 'f1', choice: 'bonus', reaction: 'good', bonusTier: t }; var n = Dialogue.buildPostmatchScene(p, cup, true).notes; if (t === 'small') out.paid.push(n[n.length - 1]);
            if (/[{}]|dlg2?\\./.test(n.join())) out.bad.push(l + n.join()); });
        p._finalTalk = { matchId: 'f1', choice: 'bonus', reaction: 'good', bonusTier: 'small' }; var k = Dialogue.buildPostmatchScene(p, cup, false).notes; out.kept.push(k[k.length - 1]);
        p.trophies = [1, 2]; one = null; out.cv.push(Dialogue.careerMontage(p)); p.trophies = [1]; one = { apps: 1, goals: 1, assists: 0 }; out.cv1.push(Dialogue.careerMontage(p));
    });
    one = { apps: 1, goals: 0, assists: 0 }; I18n.locale = 'fr'; out.fr0 = Dialogue.careerMontage(p); I18n.locale = 'en';
    careerTotal = real; seasonsActiveLeague = rs; careerByClub = rb; p.trophies = tr; return JSON.stringify(out);`);
const uniq = a => new Set(a).size === 7;
check('the paid and the kept win bonus are told in each of the 7 languages', uniq(fn.paid) && uniq(fn.kept) && !fn.bad.length && /^You kept your promise: the small gift is his/.test(fn.paid[0]) && /kleines Geschenk/.test(fn.paid[1]), fn);
check('the career line of the farewell too, with the singular where it is one', uniq(fn.cv) && uniq(fn.cv1) && fn.cv[0] === '12 seasons · 3 clubs · 345 appearances · 102 goals · 2 trophies'
    && fn.cv1[0] === '1 season · 1 club · 1 appearance · 1 goal · 1 trophy' && fn.cv[1] === '12 Saisons · 3 Klubs · 345 Einsätze · 102 Tore · 2 Titel' && /· 0 but ·/.test(fn.fr0), fn);
const nf = J(`var out = { club: 0, opp: {}, n: 0 }, p = Agency.clients()[0], poles = ['professional', 'loyal', 'mercenary'], per = p.personality;
    var m = { id: 'f2', kind: 'intl-final', homeId: 'bra', awayId: 'ger', homeName: 'Brazil', awayName: 'Germany', hg: 0, ag: 1, compId: 'INTL_WC', clients: [{ playerId: p.id, side: 'away', played: true }] };
    for (var i = 0; i < 400; i++) { p._linesSeen = []; var a = Dialogue.buildPrematchScene(p, m), b = Dialogue.buildPostmatchScene(p, m, true); out.n++; out.opp[a.extra.opponent] = 1; out.opp[b.extra.opponent] = 1;
        if (/\\bclub\\b/i.test(a.open.text + b.open.text)) out.club++; }
    var rows = Dialogue._finalRows('pre-open', m), all = Dialogue._finalRows('pre-open', { kind: 'cup' });
    out.rows = [all.length - rows.length, rows.some(function (r) { return /opponent|club/.test(r.text); })].join(); return JSON.stringify(out);`);
check('an international final: the opponent is the other nation, and nobody plays it "for this club"', !nf.club && Object.keys(nf.opp).join() === 'Brazil' && nf.rows === '2,false', nf);
// the reason in the "your bond has grown" mail is a key, never an English sentence in the code
const whys = new Set();
for (const f of ENGINE) for (const l of fs.readFileSync(root + 'js/' + f, 'utf8').split('\n').filter(l => /addBond\(|_applyReaction\(/.test(l)))
    for (const m of l.matchAll(/(?:addBond\([^']*|why:[^']*|\? |: )'([^']+)'/g)) if (/addBond\(p|why:/.test(m[0]) || /why:/.test(l)) whys.add(m[1]);
const lost = J(`return JSON.stringify(${JSON.stringify([...whys])}.filter(function (w) { return ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt'].some(function (l) { return !I18n.packs[l]['dlg.why.' + w]; }); }));`);
check('every reason for a stronger bond has its text in the 7 languages', ['celebrated', 'consoled', 'keptWord', 'hisFinal', 'winBonus', 'bigDay'].every(w => whys.has(w)) && !lost.filter(w => !/^(push|stra)/.test(w) || w === 'straightAnswer').length, [[...whys], lost]);

check('no engine errors', !errors.length, errors.slice(0, 3));
console.log(failed ? '\n*** FAIL ***' : '\nAll playtest 2026-12-16 checks passed.');
process.exit(failed ? 1 : 0);
