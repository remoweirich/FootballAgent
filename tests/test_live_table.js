// The live table of a title decider (LiveView, ui/js/screen-livesim.js). Played on the real screens
// (tests/mini-dom.js): every league at its final round, a three-way title race in the top division with
// clients at two of the contenders; the week is played, the decider watched from the overview.
const page = require('./mini-dom').open(), { run, $, $$, tap, wait } = page;
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 600) : '')); if (!c) failed = true; };
const J = s => JSON.parse(run(s));
const closeChat = () => { if ($('.dlg-wrap')) { wait(4000); tap('.dlg-head .icon-btn'); wait(100); } };

run(`Storage.saveGame = function () {}; Clubs.init(); GameState.startNewGame('England', 'Mercer Sports', 'Alex Mercer', null, 'other'); I18n.locale = 'en'; Prefs.set('walkthroughDone', true); Router.start();
    var L = GameState.league, div = 'PREM'; __div = div;
    ALL_LEAGUE_DIVS.forEach(function (d) { var s = L.schedule[d]; if (s && s.length) L.mdIndex[d] = s.length - 1; });
    var n = L.schedule[div].length - 1;
    __top = Clubs.getClubsByDivision(div).slice().sort(function (a, b) { return b.reputation - a.reputation; }).slice(0, 3).map(function (c) { return c.id; });
    L.tables[div].forEach(function (r, i) { var k = __top.indexOf(r.clubId); r.P = n; r.W = 0; r.D = 0; r.L = 0; r.GF = 50 + (k < 0 ? 0 : 10); r.GA = 40; r.Pts = k === 0 ? 80 : k === 1 ? 79 : k === 2 ? 78 : 60 - i; });
    var sign = function (cid) { var p = GameState.players.filter(function (x) { return x.clubId === cid && !x.agentId && !x.injury && x.position !== 'GK'; }).sort(function (a, b) { return b.ability - a.ability; })[0]; Agency.signPlayer(p, 8, 8, 4); p.squadRole = 'key'; return p.id; };
    sign(__top[0]); sign(__top[1]);
    GameState.week = 44; Sim.advanceWeek();
    GameState.agency.pendingScenes = []; Home._flowStep = null; Router.closeModal();`);
wait(50);
const w = J(`var w = Attend.window(); return JSON.stringify(w ? w.finals.map(function (m) { return { kind: m.kind, comp: m.compId, at: m.day + ' ' + m.time, contenders: m.contenders }; }) : null);`);
check('setup: the title deciders of the race are invited, at one kick-off, with the contenders on record',
    w && w.length >= 1 && w.every(m => m.kind === 'title-decider' && m.comp === 'PREM' && m.at === w[0].at) && w[0].contenders && w[0].contenders.slice().sort().join() === run('return __top.slice().sort().join();'), w);

// ---------------- watch it ----------------
run(`Router.go('attendfinals');`); wait(50);
tap('.lv-ov-btn'); wait(50); closeChat();
check('the match is on, with a Table tab beside Feed, Stats and Clients', !!$('.lv-wrap') && $$('.lv-tab').map(b => b.attrs['data-t']).join() === 'feed,stats,clients,table', $$('.lv-tab').map(b => b.attrs['data-t']));
tap('.lv-tab[data-t="table"]'); wait(50);
const k0 = J(`var T = LiveView.tbl; return JSON.stringify({ order: Array.from(document.querySelectorAll('.lv-tbl tbody tr')).length, head: document.querySelector('.lv-tblhead').textContent,
    rows: LiveView._liveRows(0, false).map(function (r) { return r.clubId + ':' + r.P + ':' + r.Pts; }).join(), snap: T.snap.map(function (r) { return r.clubId + ':' + r.P + ':' + r.Pts; }).join(),
    race: document.querySelectorAll('.lv-elserow').length, raceGames: T.games.filter(function (g) { return !g.mine && g.race; }).length, mine: document.querySelectorAll('.lv-trow--mine').length });`);
check('at kick-off it is the table before the matchday, all of it, our two clubs marked', k0.rows === k0.snap && k0.order === 20 && k0.mine === 2 && /Live table/.test(k0.head), k0);
check('"The title race": the contenders\' other games, live', k0.race === k0.raceGames && k0.race >= 1, k0);

wait(25000);
const k1 = J(`var c = LiveView.s.clock, rows = LiveView._liveRows(c, false); return JSON.stringify({ clock: c, allPlayed: rows.every(function (r) { return r.P === GameState.league.schedule[__div].length; }),
    head: document.querySelector('.lv-tblhead') ? document.querySelector('.lv-tblhead').textContent : null });`);
check('once the game is under way every club has a game more, and the minute shows', k1.clock > 1 && k1.allPlayed && /\d+'/.test(k1.head), k1);

// ---------------- the result ----------------
const rng0 = run('return JSON.stringify(Rng.getState ? Rng.getState() : null);');
tap('button[onclick="LiveView.skip()"]'); wait(50);
tap('.lv-tab[data-t="table"]'); wait(50);
const ft = J(`var T = LiveView.tbl, real = League.sortedTable(__div), live = LiveView._liveRows(LiveView.timeline.minutes, true);
    var pts = {}; live.forEach(function (r) { pts[r.clubId] = r.Pts + '/' + (r.GF - r.GA); });
    var trs = Array.from(document.querySelectorAll('.lv-tbl tbody tr'));
    var goalsElsewhere = T.games.filter(function (g) { return !g.mine && g.race; }).reduce(function (s, g) { return s + g.hg + g.ag; }, 0);
    var lines = LiveView.feed.filter(function (e) { return e.kind === 'elsewhere'; });
    var mins = LiveView.feed.map(function (e) { return e.minute; });
    return JSON.stringify({ head: document.querySelector('.lv-tblhead').textContent, firstRow: trs[0] ? trs[0].textContent : '', champ: real[0].clubId, champName: UI.clubShort(real[0].clubId),
        same: real.every(function (r) { return pts[r.clubId] === r.Pts + '/' + (r.GF - r.GA); }),
        shown: trs.length === real.length && real.every(function (r, i) { var t = trs[i].querySelector('.club-cell').textContent; return t.indexOf(UI.clubShort(r.clubId)) >= 0 && (i === 0) === (t.indexOf('🏆') >= 0); }),
        elsewhere: lines.length, goalsElsewhere: goalsElsewhere, text: lines.every(function (e) { return /^Goal elsewhere: .+ \\d+–\\d+ .+$/.test(e.lines[0]); }),
        sorted: mins.every(function (m, i) { return i === 0 || mins[i - 1] >= m; }) });`);
check('at full time: "Final table", the real one, the champion with the trophy', /Final table/.test(ft.head) && ft.shown && ft.firstRow.indexOf(ft.champName) >= 0 && ft.firstRow.indexOf('🏆') >= 0, ft);
check('...and the live count arrives at exactly the real points and goal difference for every club', ft.same, ft);
check('every goal of the contenders\' other games reached the ticker, worded "Goal elsewhere: A 1–0 B"', ft.elsewhere === ft.goalsElsewhere && ft.text, ft);
check('...in minute order with the rest, after jumping to the result', ft.sorted);
const det = J(`var a = JSON.stringify(LiveView.tbl.games.map(function (g) { return g.goals; })); var keep = LiveView.tbl;
    LiveView._initTable(LiveView.match); var b = JSON.stringify(LiveView.tbl.games.map(function (g) { return g.goals; })); LiveView.tbl = keep;
    return JSON.stringify({ same: a === b, rng: JSON.stringify(Rng.getState ? Rng.getState() : null) });`);
check('the other games\' goals fall the same way every time, and the game\'s own random numbers are untouched', det.same && det.rng === rng0, det);

// ---------------- leave; the report ----------------
tap('button[onclick="LiveView._done()"]'); wait(50); closeChat(); wait(200);
check('back on the overview, the matchday is out', !!$('.lv-ov-card') && run(`return !Attend.leagueRoundHidden(__div);`));
const rep = J(`var w = Attend.window(), i = w.finals.findIndex(function (m, k) { return k !== w.attended[0]; });
    if (i < 0) i = w.attended[0];
    AttendOverview.report(i);
    return JSON.stringify({ tabs: Array.from(document.querySelectorAll('.lv-tab')).map(function (b) { return b.getAttribute('data-t'); }).join() });`);
check('a match report of a decider of that matchday has the table too', rep.tabs === 'keys,stats,clients,table', rep);
tap('.lv-tab[data-t="table"]'); wait(50);
check('...the final one', /Final table/.test(($('.lv-tblhead') || { textContent: '' }).textContent));
tap('button[onclick="LiveView._done()"]'); wait(100);

// ---------------- only for a title decider; never giving a round away ----------------
check('no table for any other final', run(`LiveView._initTable({ kind: 'cup-final', compId: 'FAC', homeId: 'x', awayId: 'y' }); var t = LiveView.tbl; return t === null;`));
check('a report of a decider whose matchday is still hidden has none', run(`var w = Attend.window(), keep = w.pointer, m = w.finals[0]; w.pointer = -1;
    LiveView.reportMode = true; LiveView._initTable(m); var t = LiveView.tbl; w.pointer = keep; LiveView.reportMode = false; return t === null;`));
check('the texts are in all 7 languages', run(`return ['en','de','fr','es','it','nl','pt'].every(function (l) { var p = I18n.packs[l];
    return ['livesim.tab.table','livesim.table.live','livesim.table.final','livesim.table.race','livesim.table.goalElsewhere'].every(function (k) { return p[k] && p[k].indexOf('\\u2014') < 0; })
        && /\\{home\\}/.test(p['livesim.table.goalElsewhere']) && /\\{score\\}/.test(p['livesim.table.goalElsewhere']) && /\\{away\\}/.test(p['livesim.table.goalElsewhere']); });`));

console.log(failed ? '\nFAILED' : '\nAll live-table checks passed.');
process.exit(failed ? 1 : 0);
