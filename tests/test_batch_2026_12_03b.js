// Batch 2026-12-03 (b): your clients in every fixture list (a count at each edge, a match sheet with a
// sliding team switch) from a per-match client log; group-phase cups in tabs (Group stage / Rounds /
// Bracket); play-offs inside each division; scores in the brackets; club and nation pages in tabs.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const errors = [];
const mkEl = () => ({ innerHTML: '', style: {}, classList: { add() {}, remove() {}, toggle() {} }, querySelectorAll: () => [], addEventListener() {}, appendChild() {} });
const els = {};
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Math, Date, JSON,
    indexedDB: undefined, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { addEventListener() {}, getElementById: id => els[id] || null, createElement: mkEl, querySelector: () => null, querySelectorAll: () => [], head: { appendChild() {} }, documentElement: { style: {}, setAttribute() {} } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb; sb.__els = els;
sb.Router = { register() {}, link: (a, b) => `#${a}/${encodeURIComponent(b).replace(/'/g, '%27')}`, refresh() {}, go() {}, sheet(h) { sb.__sheet = h; }, result() {}, closeSheet() {}, isFreshNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of ['i18n-en.js', 'shim.js', 'screen-leagues.js', 'screen-intl.js', 'screen-intl-americas.js', 'screen-intl-caf.js', 'screen-intl-asia.js', 'screen-nation.js', 'screen-clients.js', 'screen-club.js', 'screen-client-detail.js'])
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
const J = c => JSON.parse(run(c));
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); if (!c) failed = true; };

// a Belgian save (its cup has a group phase), clients spread over the top two divisions; play into the season
run(`Rng.seed(77); Clubs.init(); GameState.startNewGame('Belgium','B','A'); GameState.save = function () {};
    var pool = GameState.players.filter(function (p) { return !p.agentId && p.clubId && !p.onLoanAt && !p.retired && Clubs.getClubById(p.clubId) && ['JupilerProLeague', 'ChallengerProLeague', 'BelgianDivision2'].indexOf(Clubs.getClubById(p.clubId).division) >= 0 && ['key', 'starter'].indexOf(p.squadRole) >= 0; });
    for (var i = 0; i < 18; i++) { pool[i * 3].agentId = 'me'; pool[i * 3].everClient = true; }
    while (GameState.week < 9) Sim.advanceWeek();
    return 1;`);

// ---------------- 1. the per-match client log and the match sheet ----------------
console.log('-- 1. match log + sheet --');
const ml = J(`var L = GameState.league, keys = Object.keys(L.matchLog || {}), k = keys.find(function (x) { return x.split('|')[0] === 'JupilerProLeague'; }) || keys[0];
    var parts = k.split('|'), e = League.matchLog(parts[0], parts[1], parts[2]);
    var allMine = keys.every(function (x) { return L.matchLog[x][3].every(function (c) { var p = GameState.getPlayer(c[0]); return p && p.agentId === 'me'; }); });
    // the matchday fixtures of that division show the counts, and a tap opens the sheet on the chosen side
    var div = parts[0], S = L.schedule[div], md = -1, j = -1;
    S.forEach(function (m, i) { m.forEach(function (pr, jj) { if (pr[0] === parts[1] && pr[1] === parts[2]) { md = i; j = jj; } }); });
    LeaguesScreen.state.leagueMd = md + 1; var html = LeaguesScreen.leagueFixtures(div);
    var side = e.clients[0].side, n = e.clients.filter(function (c) { return c.side === side; }).length;
    var m = /MatchView\\.open\\((\\d+),'(home|away)'\\)/.exec(html), reg = m ? +m[1] : -1;
    MatchView.open(reg, side); var sheet = __sheet;
    var other = side === 'home' ? 'away' : 'home';
    __els.mvList = { innerHTML: '' }; __els.mvSwitch = { classList: { toggle: function (c, on) { __els.mvSwitch.on = on; } } };
    MatchView.setSide(other); var flipped = __els.mvList.innerHTML;
    return JSON.stringify({ n: keys.length, week: e.week, score: [e.hg, e.ag], sideCount: n, allMine: allMine, badge: html.indexOf('fx-cnt--on') >= 0,
        sheet: sheet.indexOf('mv-switch') >= 0 && sheet.indexOf(GameState.getPlayer(e.clients.find(function (c) { return c.side === side; }).id).name) >= 0,
        flipped: flipped.length > 0, knob: __els.mvSwitch.on === (other === 'away'),
        resultMatches: L.results[div][md][j][0] === e.hg && L.results[div][md][j][1] === e.ag, weekOk: League.mdWeek(S.length, md) === e.week });`.replace('__els', 'window.__els'));
check('every match a client played in is logged (week, 90-minute score, only your clients)', ml.n > 10 && ml.allMine && ml.resultMatches && ml.weekOk, ml);
check('the matchday list shows the count at the edge; tapping opens the sheet on that side, and the switch flips to the other side', ml.badge && ml.sheet && ml.flipped && ml.knob, ml);
const tap = J(`var c = Agency.clients()[0], h = c.clubId, a = Clubs.allClubs.find(function (x) { return x.id !== h && x.tier === 1; }).id;
    GameState.league.matchLog['TESTCOMP|' + h + '|' + a] = [10, 1, 0, [[c.id, 0, 0, 0, 70, 0, 1]]];   // a client on the AWAY side only
    var one = LeaguesScreen.fxRow({ m: { h: h, a: a, hg: 1, ag: 0, comp: 'TESTCOMP' }, home: 'H', away: 'A', score: '1–0' });
    GameState.league.matchLog['TESTCOMP|' + h + '|' + a] = [10, 1, 0, [[c.id, 0, 0, 0, 70, 0, 1], [Agency.clients()[1].id, 1, 0, 0, 70, 0, 1]]];
    var both = LeaguesScreen.fxRow({ m: { h: h, a: a, hg: 1, ag: 0, comp: 'TESTCOMP' }, home: 'H', away: 'A', score: '1–0' });
    var none = LeaguesScreen.fxRow({ m: { h: a, a: h, hg: 3, ag: 3, comp: 'NOPE' }, home: 'A', away: 'H', score: '3–3' });
    delete GameState.league.matchLog['TESTCOMP|' + h + '|' + a];
    // the side the score button opens: the text after "fx-score--tap" up to its first quoted side
    var sideOf = function (html) { var at = html.indexOf('fx-score--tap'); if (at < 0) return null; var rest = html.slice(at, at + 400); var ih = rest.indexOf("'home')"), ia = rest.indexOf("'away')"); return ih >= 0 && (ia < 0 || ih < ia) ? 'home' : ia >= 0 ? 'away' : null; };
    var badgeSides = (both.match(/fx-cnt--on/g) || []).length;
    return JSON.stringify({ oneSide: sideOf(one), bothSide: sideOf(both), badges: badgeSides, none: none.indexOf('fx-score--tap') < 0 });`);
const ord = J(`var cs = Agency.clients(), h = cs[0].clubId, a = Clubs.allClubs.find(function (x) { return x.id !== h && x.tier === 1; }).id;
    var pick = function (pos) { return GameState.players.find(function (q) { return q.agentId === 'me' && q.position === pos; }) || null; };
    var k = cs.slice(0, 6); k[0].position = 'ST'; k[1].position = 'GK'; k[2].position = 'CB'; k[3].position = 'LW'; k[4].position = 'CM'; k[5].position = 'RB';
    // the sub (k[4], CM) comes after every starter even though CM sorts before LW/ST
    GameState.league.matchLog['ORD|' + h + '|' + a] = [10, 2, 0, k.map(function (p, i) { return [p.id, 1, 0, 0, 70, 0, i === 4 ? 0 : 1]; })];
    var row = LeaguesScreen.fxRow({ m: { h: h, a: a, hg: 2, ag: 0, comp: 'ORD' }, home: 'H', away: 'A', score: '2–0' });
    var at = row.indexOf('MatchView.open('), i = parseInt(row.slice(at + 15), 10); window.__els.mvList = { innerHTML: '' };
    MatchView.open(i, 'home'); var html = __sheet; delete GameState.league.matchLog['ORD|' + h + '|' + a];
    var order = k.map(function (p) { return { n: p.name, at: html.indexOf(p.name) }; }).sort(function (x, y) { return x.at - y.at; }).map(function (x) { return x.n; });
    return JSON.stringify({ order: order, want: [k[1], k[2], k[5], k[3], k[0], k[4]].map(function (p) { return p.name; }) });`);
// the same two clubs at the same ground twice in a season (the Swiss league plays four rounds): every game
// is its own entry, and a fixture only ever opens the game it shows (score first, then its week)
const twice = J(`var c = Agency.clients()[0], h = c.clubId, a = Clubs.allClubs.find(function (x) { return x.id !== h && x.tier === 1; }).id;
    var L = GameState.league, keepWeek = GameState.week;
    var mk = function (wk, hg, ag, rating) { GameState.week = wk; League._logClients('TWICE', h, a, hg, ag, [{ p: c, g: hg, a: 0, rating: rating, full: true }], []); };
    mk(4, 5, 0, 9.1); mk(41, 0, 1, 5.9); mk(30, 1, 0, 7.2); mk(35, 1, 0, 6.4);
    GameState.week = keepWeek;
    var keys = Object.keys(L.matchLog).filter(function (k) { return k.indexOf('TWICE|') === 0; });
    var e4 = MatchView.clubEntry(h, a, 5, 0, 'TWICE', 4), e41 = MatchView.clubEntry(h, a, 0, 1, 'TWICE', 41);
    var noWeek = MatchView.clubEntry(h, a, 5, 0, 'TWICE'), wrongScore = MatchView.clubEntry(h, a, 2, 2, 'TWICE', 4);
    var same30 = MatchView.clubEntry(h, a, 1, 0, 'TWICE', 30), same35 = MatchView.clubEntry(h, a, 1, 0, 'TWICE', 35), sameNoWeek = MatchView.clubEntry(h, a, 1, 0, 'TWICE');
    // a log from the first test build: one entry under the old key (the week-41 game) must not show on the week-4 fixture
    L.matchLog['OLD|' + h + '|' + a] = [41, 0, 1, [[c.id, 1, 0, 0, 59, 0, 1]]];
    var old4 = MatchView.clubEntry(h, a, 5, 0, 'OLD', 4), old41 = MatchView.clubEntry(h, a, 0, 1, 'OLD', 41);
    keys.forEach(function (k) { delete L.matchLog[k]; }); delete L.matchLog['OLD|' + h + '|' + a];
    return JSON.stringify({ n: keys.length, r4: e4 && e4.clients[0].rating, r41: e41 && e41.clients[0].rating, noWeek: noWeek && noWeek.clients[0].rating, wrongScore: wrongScore,
        same30: same30 && same30.clients[0].rating, same35: same35 && same35.clients[0].rating, sameNoWeek: sameNoWeek, old4: old4, old41: old41 && old41.clients[0].rating });`);
check('two home games against the same club in one season are two entries, each fixture opening its own game (never the other one)',
    twice.n === 4 && twice.r4 === 9.1 && twice.r41 === 5.9 && twice.noWeek === 9.1 && twice.wrongScore === null && twice.same30 === 7.2 && twice.same35 === 6.4 && twice.sameNoWeek === null && twice.old4 === null && twice.old41 === 5.9, twice);
check('a match sheet lists your clients in the call-up order: starters GK, LB, CB, RB, CDM, CM, CAM, LW, ST, RW, then the subs', ord.order.join() === ord.want.join(), ord);
check('the score opens the match sheet: on the home side with clients on both sides, else on the side your clients are on; each edge box its own side', tap.oneSide === 'away' && tap.bothSide === 'home' && tap.badges === 2 && tap.none, tap);

const fut = J(`var L = GameState.league, div = 'JupilerProLeague', S = L.schedule[div];
    LeaguesScreen.state.leagueMd = S.length; var html = LeaguesScreen.leagueFixtures(div);
    return JSON.stringify({ soon: html.indexOf('fx-cnt--soon') >= 0, open: html.indexOf('MatchView.open') >= 0 });`);
check('a match still to come shows your clients at each club in grey, with nothing to open', fut.soon && !fut.open, fut);

const intl = J(`var I = GameState.intl || (GameState.intl = {}); I.res = I.res || [];
    var p = Agency.clients()[0]; var L = Internationals._absKey(GameState.seasonStartYear, 12);
    I.res.push([L, 'bel', 'ned', 2, 0, Internationals._compCode('INTL_NL'), 0, 0, 0, [[p.id, 1, 1, 0, 78, 0, 1]]]);
    var html = IntlScreen.match({ h: 'bel', a: 'ned', hg: 2, ag: 0, w: 12, y: GameState.seasonStartYear, c: 'INTL_NL' });
    var e = MatchView.intlEntry('bel', 'ned', 12, GameState.seasonStartYear);
    return JSON.stringify({ badge: html.indexOf('fx-cnt--on') >= 0, n: e && e.clients.length, g: e && e.clients[0].g });`);
check('international fixtures in the competition views show and open the same counts', intl.badge && intl.n === 1 && intl.g === 1, intl);

// ---------------- 2. group-phase cups in tabs ----------------
console.log('-- 2. cup phases --');
const cup = J(`var C = GameState.league.belgiancup; LeaguesScreen.state.country = 'Belgium'; LeaguesScreen.state.tab = 'belgiancup'; LeaguesScreen.state.cupViews = {};
    var body = { innerHTML: '' }; window.__els.lgSection = body; LeaguesScreen.renderSection(); var auto = body.innerHTML;
    LeaguesScreen.setCupView('groups', 'belgiancup'); var groups = body.innerHTML;
    LeaguesScreen.setCupView('rounds', 'belgiancup'); var rounds = body.innerHTML;
    // a pretend Round of 16 makes the bracket available, with each club's goals
    var ids = Clubs.getClubsByDivision('JupilerProLeague').map(function (c) { return c.id; });
    var keep = C.results; C.results = keep.concat([{ week: 26, round: 'Round of 16', ties: [0, 2, 4, 6, 8, 10, 12, 14].map(function (i) { return { h: ids[i], a: ids[i + 1], hg: 2, ag: 2, winner: ids[i], pens: { h: 4, a: 3 } }; }) }]);
    LeaguesScreen.setCupView('bracket', 'belgiancup'); var br = body.innerHTML; C.results = keep;
    return JSON.stringify({ groupsDone: !!C.groupDone, results: C.results.length, autoRounds: auto.indexOf('leagues.groupStage') < 0 && auto.indexOf(I18n.t('leagues.groupStageTab')) >= 0,
        tabs3: br.indexOf(I18n.t('leagues.groupStageTab')) >= 0 && br.indexOf(I18n.t('leagues.cupRoundsTab')) >= 0 && br.indexOf(I18n.t('leagues.bracketTab')) >= 0,
        groups: groups.indexOf(I18n.t('leagues.groupN', { n: 1 })) >= 0, rounds: rounds.indexOf('tie-block') >= 0 && rounds.indexOf(I18n.t('leagues.groupN', { n: 1 })) < 0,
        brScores: /br-g">2<small> \\(4\\)/.test(br) && br.indexOf('br-win') >= 0 });`);
check('a cup with a group phase has Group stage / Rounds tabs (and Bracket once a round of 16 is drawn)', cup.groupsDone && cup.tabs3 && cup.groups && cup.rounds, cup);
check('the bracket shows each club\'s goals and the shootout, the winner in green', cup.brScores, cup);

// ---------------- 3. play-offs inside each division ----------------
console.log('-- 3. play-offs --');
const po = J(`var el = { innerHTML: '' }; LeaguesScreen.state.country = 'Belgium'; LeaguesScreen.state.tab = 'tables';
    window.__els.lgSection = { innerHTML: '' };
    LeaguesScreen.render(el); var top = el.innerHTML;
    var before = { top: LeaguesScreen.divPlayoffBlocks('JupilerProLeague').length, second: LeaguesScreen.divPlayoffBlocks('ChallengerProLeague').length, third: LeaguesScreen.divPlayoffBlocks('BelgianDivision1').length };
    var L = GameState.league, keep = L.bePlayoffs, ids = Clubs.getClubsByDivision('JupilerProLeague').map(function (c) { return c.id; });
    var t = { a: ids[0], b: ids[1], leg1: { h: ids[1], a: ids[0], hg: 1, ag: 0 }, leg2: { h: ids[0], a: ids[1], hg: 2, ag: 0 }, aggA: 2, aggB: 1, winner: ids[0] };
    L.bePlayoffs = { proPlayoff: t, cplPlayoff: t, d1PO: { sfA: t, sfB: t, final: t, winner: ids[0] } };
    var after = { top: LeaguesScreen.divPlayoffBlocks('JupilerProLeague').length, second: LeaguesScreen.divPlayoffBlocks('ChallengerProLeague').length };
    LeaguesScreen.state.division = 'ChallengerProLeague'; LeaguesScreen.state.leagueView = 'po'; var body = window.__els.lgSection; LeaguesScreen.renderSection(); var secondHtml = body.innerHTML;
    L.bePlayoffs = keep; LeaguesScreen.state.leagueView = 'table';
    return JSON.stringify({ noTopTab: top.indexOf("setTab('po')") < 0, before: before, after: after,
        secondTabs: secondHtml.indexOf("setLeagueView('po')") >= 0 && secondHtml.indexOf(I18n.t('leagues.be.proLabel')) >= 0 && secondHtml.indexOf(I18n.t('leagues.be.cplLabel')) >= 0 });`);
check('the top-level Play-offs tab is gone', po.noTopTab, po);
check('the top division shows its relegation play-off only once it is played; the second division shows both play-offs it is part of', po.before.top === 0 && po.before.second === 2 && po.before.third === 2 && po.after.top === 1 && po.after.second === 2 && po.secondTabs, po);

// ---------------- 4. club and nation pages ----------------
console.log('-- 4. club + nation pages --');
const club = J(`var p = Agency.clients()[0], id = p.clubId, el = { innerHTML: '' };
    ClubScreen.state.tab = 'overview'; ClubScreen.render(el, id); var ov = el.innerHTML;
    ClubScreen.state.tab = 'fixtures'; ClubScreen.render(el, id); var fx = el.innerHTML;
    ClubScreen.state.tab = 'clients'; ClubScreen.render(el, id); var cl = el.innerHTML; ClubScreen.state.tab = 'overview';
    var list = ClubScreen.seasonFixtures(id), div = Clubs.getClubById(id).division, n = GameState.league.schedule[div].length;
    var league = list.filter(function (f) { return f.comp === div; }), played = league.filter(function (f) { return f.hg != null; });
    var cupRows = list.filter(function (f) { return f.comp === 'BELCUP'; });
    return JSON.stringify({ tabs: ov.indexOf("ClubScreen.setTab") >= 0 && ov.indexOf(I18n.t('club.honours')) >= 0 && ov.indexOf('gt-row') < 0,
        leagueN: league.length, rounds: n, played: played.length, md: GameState.league.mdIndex[div], sorted: list.every(function (f, i) { return !i || (list[i - 1].week || 0) <= (f.week || 0); }),
        cup: cupRows.length, fxBadge: fx.indexOf('fx-cnt') >= 0 && fx.indexOf('cf-meta') >= 0, clients: cl.indexOf('gt-row') >= 0 && cl.indexOf('ClubScreen.sortBy') >= 0 && cl.indexOf(p.name) >= 0 });`);
check('the club page has Overview / Fixtures / Clients tabs', club.tabs && club.fxBadge && club.clients, club);
check('its fixtures hold the whole league season (played ones with scores), the cup, in calendar order', club.leagueN === club.rounds && club.played === club.md && club.sorted && club.cup >= 1, club);
const nat = J(`var p = Agency.clients()[0]; p.intlNation = 'bel'; p.intlStats = {}; p.intlStats[GameState.seasonStartYear] = { INTL_NL: { apps: 3, goals: 1, assists: 0, cs: 0, yellow: 0, red: 0, ratingSum: 21 } };
    var el = { innerHTML: '' }; NationScreen.state.tab = 'clients'; NationScreen.render(el, 'bel'); var html = el.innerHTML; NationScreen.state.tab = 'overview';
    NationScreen.render(el, 'bel'); var ov = el.innerHTML;
    return JSON.stringify({ table: html.indexOf('gt-row') >= 0 && html.indexOf(p.name) >= 0, tab: html.indexOf("setTab('bel','clients')") >= 0, notInOverview: ov.indexOf('gt-row') < 0 });`);
check('a national team\'s clients have their own tab, in the same table', nat.table && nat.tab && nat.notInOverview, nat);

// ---------------- 5. follow-ups: extra-time scorers, play-offs once the season is over, bracket counts ----------------
console.log('-- 5. follow-ups --');
const et = J(`var c = Agency.clients().find(function (p) { return p.position === 'ST' || p.position === 'LW' || p.position === 'RW'; }) || Agency.clients()[1];
    var home = c.clubId, away = Clubs.allClubs.find(function (x) { return x.id !== home && x.tier === 1; }).id, y = GameState.seasonStartYear;
    var before = JSON.stringify(c.stats[y]), tries = 0, got = null;
    // a final level after 90 and decided in extra time: the extra goals are somebody's
    for (var k = 0; k < 400 && !got; k++) {
        var r = { hg: 1, ag: 1, homeAppear: [{ p: c, full: true, g: 0, a: 0, rating: 7 }], awayAppear: [] };
        var b0 = (seasonStints(c, y).reduce(function (t, st) { return t + ((st.comps.BELCUP || {}).goals || 0); }, 0));
        League._creditExtraTime('BELCUP', home, away, r, { hg: 2, ag: 0 });
        var b1 = (seasonStints(c, y).reduce(function (t, st) { return t + ((st.comps.BELCUP || {}).goals || 0); }, 0));
        if (r.homeAppear[0].g > 0) got = { g: r.homeAppear[0].g, booked: b1 - b0, rating: r.homeAppear[0].rating, log: League.matchLog('BELCUP', home, away) };
    }
    var drawn = { hg: 0, ag: 0, homeAppear: [{ p: c, full: true, g: 0, a: 0, rating: 7 }], awayAppear: [] };
    League._creditExtraTime('BELCUP', home, away, drawn, { hg: 1, ag: 1 });
    return JSON.stringify({ got: got, drawnNone: drawn.homeAppear[0].g === 0 });`);
check('a final decided in extra time credits its goals to players: season record, rating and the match sheet (full score)', !!et.got && et.got.booked === et.got.g && et.got.rating > 7 && et.got.log && et.got.log.hg === 3 && et.got.log.clients[0].g === et.got.g, et);
check('a drawn extra time (penalties next) never reaches the score, so nobody is credited', et.drawnNone, et);

const po2 = J(`var L = GameState.league, div = 'JupilerProLeague', keepMd = L.mdIndex[div], keepPo = L.bePlayoffs;
    L.bePlayoffs = null; L.mdIndex[div] = L.schedule[div].length - 1; var during = LeaguesScreen.divPlayoffBlocks(div).length;
    L.mdIndex[div] = L.schedule[div].length; var over = LeaguesScreen.divPlayoffBlocks(div).length;
    L.mdIndex[div] = keepMd; L.bePlayoffs = keepPo;
    return JSON.stringify({ during: during, over: over });`);
check('the top division shows its play-off as soon as its league season is over (before it is played)', po2.during === 0 && po2.over === 1, po2);

const bc = J(`var p = Agency.clients()[0], club = p.clubId, other = Clubs.allClubs.find(function (x) { return x.id !== club && x.tier === 1; }).id;
    var future = LeaguesScreen.bracketBox(null, club, other, null, null, 'BELCUP');
    var k = Object.keys(GameState.league.matchLog).find(function (x) { return x.split('|')[0] === 'JupilerProLeague'; }).split('|');
    var e = League.matchLog(k[0], k[1], k[2]);
    var played = LeaguesScreen.bracketBox({ h: k[1], a: k[2], hg: e.hg, ag: e.ag, winner: k[1] }, k[1], k[2], k[1], null, k[0]);
    return JSON.stringify({ future: future.indexOf('br-cnt--soon') >= 0 && future.indexOf('br-mine') >= 0 && future.indexOf('MatchView.open') < 0,
        played: played.indexOf('br-cnt--on') >= 0 && played.indexOf('br-mine') >= 0 && played.indexOf('MatchView.open') >= 0 && played.indexOf('<button') === 0 });`);
check('bracket boxes: a dashed count for a tie still to come, a gold count + outline for a played one, which opens the match sheet', bc.future && bc.played, bc);

check('no engine errors', !errors.length, errors.slice(0, 3));
if (failed) { console.log('\n*** SOME CHECKS FAILED ***'); process.exit(1); }
console.log('All batch 2026-12-03 (b) checks passed.');
