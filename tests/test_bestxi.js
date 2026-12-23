// Best XI (hall-of-fame line-ups), played on the real screens (tests/mini-dom.js). Since December 2026
// there can be up to 20 saved XIs, each with a name (always), its own formation, filters (nationality,
// league, club, era) and players. The XI's name sits on the top bar (no money strip on this screen) and
// opens the XI menu: new, open, rename, delete. A new formation keeps every player who fits it; a player
// who stops matching the filters stays, marked. Every rating shown is a career high.
const page = require('./mini-dom').open(), { run, $, $$, tap, wait } = page;
let failed = false;
const check = (l, c, x) => { const v = typeof c === 'function' ? c() : c; console.log((v ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !v ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 500) : '')); if (!v) failed = true; };
const J = c => JSON.parse(run(c));
const html = s => { const e = $(s); return e ? e.innerHTML : ''; };

run(`Storage.saveGame = function () {}; Clubs.init(); GameState.startNewGame('Netherlands', 'XI FC', 'Alex Mercer', null, 'other'); I18n.locale = 'en'; Prefs.set('walkthroughDone', true); Router.start();
    // made to measure: ever-clients with a career in the stats (league games for a club in a division and season)
    var y = GameState.seasonStartYear, n = 0;
    __mk = function (name, pos, peak, now, nat, clubId, div, year, arch) {
        var c = Clubs.getClubById(clubId); var p = PlayerGen.makePlayer(c, { ability: now, age: 27, position: pos });
        p.name = name; p.position = pos; p.nationality = nat; p.everClient = true; p.agentId = arch ? null : 'me'; p.archived = !!arch;
        p.ability = now; p.peakAbility = peak; p.stats = {}; p.history = { ability: [], wage: [], fees: [] };
        if (div) { var b = statBucket(p, year, clubId, false, false, div); b.apps = 12; }
        GameState.players.push(p); return p.id; };
    var nl = Clubs.allClubs.filter(function (c) { return c.country === 'Netherlands' && c.tier === 1; }), de = Clubs.allClubs.filter(function (c) { return c.country === 'Germany' && c.tier === 1; });
    __nlClub = nl[0].id; __deClub = de[0].id; __nlDiv = nl[0].division; __deDiv = de[0].division;
    __ids = {
        cm: __mk('Mid Maestro', 'CM', 84, 70, 'Netherlands', __nlClub, __nlDiv, 2031),
        cam: __mk('Archived Ten', 'CAM', 78, 78, 'Netherlands', __nlClub, __nlDiv, 2028, true),
        st: __mk('Poacher Nine', 'ST', 82, 82, 'Netherlands', __deClub, __deDiv, 2033),
        st2: __mk('Old Striker', 'ST', 88, 71, 'Netherlands', __nlClub, __nlDiv, 2029),
        br: __mk('Samba Nine', 'ST', 90, 90, 'Brazil', __deClub, __deDiv, 2034),
        rb: __mk('Right Back', 'RB', 76, 76, 'Netherlands', __nlClub, __nlDiv, 2032),
        lw: __mk('Left Winger', 'LW', 79, 79, 'Netherlands', __nlClub, __nlDiv, 2032),
    };
    Router.go('bestxi');`);
wait(50);
const ids = J(`return JSON.stringify(__ids);`);

// ---------------- the formations (unchanged) ----------------
const VALID = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
const info = J(`var out = {}; Object.keys(BestXI.FORMATIONS).forEach(function (k) { var f = BestXI.FORMATIONS[k];
        out[k] = { n: f.slots.length, gk: f.slots.filter(function (s) { return s.pos.length === 1 && s.pos[0] === 'GK'; }).length,
            bad: f.slots.some(function (s) { return s.pos.some(function (p) { return ${JSON.stringify(VALID)}.indexOf(p) < 0; }); }) }; });
    out._bench = BestXI.BENCH.map(function (s) { return s.pos.join(); }); return JSON.stringify(out);`);
check('six formations, each 11 slots with one keeper and only real positions', ['433', '343', '523', '4312', '442', '4231'].every(k => info[k] && info[k].n === 11 && info[k].gk === 1 && !info[k].bad));
check('the bench is 1 GK, 2 DEF, 2 MID, 2 FWD', JSON.stringify(info._bench) === JSON.stringify(['GK', 'CB,LB,RB', 'CB,LB,RB', 'CDM,CM,CAM', 'CDM,CM,CAM', 'LW,RW,ST', 'LW,RW,ST']));

// ---------------- the top bar, and a first XI that needs a name ----------------
check('the top bar carries the XI menu button and the inbox, but no money strip and no gear', !!$('.push-bar .bx-namebtn') && !$('.push-bar .hdr-finance') && !!$('.push-bar a[href="#inbox"]'), html('.push-bar'));
check('with no XI yet the screen offers to start one', html('#screenBody').includes(run(`return I18n.t('bestxi.none.title');`)) && !$('.bx-pitch'));
tap('.push-bar .bx-namebtn'); wait(20);
check('the name button opens the XI menu as a dropdown under the top bar, with New XI', !!$('#sheetLayer .sheet.bx-dd') && !!$('#sheetLayer .bx-mnew'));
tap('#sheetLayer .bx-mnew'); wait(20);
check('New XI asks for a name: Create stays off while it is empty', !!$('#modalLayer #bxName') && $('#bxNameOk').disabled === true);
page.pick('#bxName', '   ', 'input');
check('...blanks are no name', $('#bxNameOk').disabled === true);
page.pick('#bxName', '  Best   Dutch XI ', 'input');
check('...a name switches it on', $('#bxNameOk').disabled === false);
tap('#bxNameOk'); wait(20);
const s1 = J(`var s = GameState.bestXI; return JSON.stringify({ v: s.v, n: s.list.length, name: s.list[0].name, f: s.list[0].formation, open: s.open === s.list[0].id });`);
check('the XI is created with its name tidied, on 4-3-3, and opened', s1.v === 2 && s1.n === 1 && s1.name === 'Best Dutch XI' && s1.f === '433' && s1.open, s1);
check('...its name is on the top bar and the pitch is up', $('.push-bar .bx-namebtn').textContent.includes('Best Dutch XI') && !!$('.bx-pitch') && $$('.bx-pitch .bx-l').length >= 10);
check('a name over 30 characters is cut to 30; an empty one makes nothing', run(`return BestXI.createXI('x'.repeat(40)) && GameState.bestXI.list[1].name.length === 30 && BestXI.createXI('  ') === null && BestXI.deleteXI(GameState.bestXI.list[1].id) && GameState.bestXI.list.length === 1;`) === true);

// ---------------- picking: career highs, positions, no duplicates ----------------
run(`BestXI.openPicker('st');`);
let sh = html('#sheetLayer');
check('a striker slot lists every striker ever represented, best career high first (90, 88, 82)', sh.indexOf('Samba Nine') >= 0 && sh.indexOf('Samba Nine') < sh.indexOf('Old Striker') && sh.indexOf('Old Striker') < sh.indexOf('Poacher Nine') && !sh.includes('Mid Maestro'), sh.slice(0, 400));
check('...each with what he is to you, his main club and his seasons', sh.includes(run(`return I18n.t('bestxi.status.former');`)) || sh.includes(run(`return I18n.t('bestxi.status.client');`)));
run(`BestXI.pick('st', __ids.st2); BestXI.pick('m2', __ids.cm); BestXI.pick('rb', __ids.rb); BestXI.pick('lw', __ids.lw); BestXI.pick('bm1', __ids.cam);`);
check('the pitch shows a declined striker at his career high (88, not 71)', html('.bx-pitch').includes('>88<') && !html('.bx-pitch').includes('>71<'));
run(`BestXI.openPicker('m1');`);
check('a player already placed is not offered again', !html('#sheetLayer').includes('Mid Maestro'));

// ---------------- filters ----------------
tap($$('.bx-filters .bx-chip')[1]); wait(10);   // Nationality (after the formation)
sh = html('#sheetLayer');
check('the nationality sheet lists your clients\' nationalities with counts', sh.includes('Netherlands') && sh.includes('Brazil'), sh.slice(0, 300));
run(`BestXI.pickFilter('nat', 'Netherlands', 'openNatFilter'); Router.closeSheet();`);
run(`BestXI.openPicker('st');`);
sh = html('#sheetLayer');
check('with Netherlands on, the Brazilian is no longer offered, and the head says why and how many', !sh.includes('Samba Nine') && sh.includes('Poacher Nine') && sh.includes(run(`return I18n.t('bestxi.pickCount', { n: 2 });`)), sh.slice(0, 400));
run(`BestXI.openLeagueFilter();`);
sh = html('#sheetLayer');
check('the league sheet lists countries; the open one shows its divisions', sh.includes('Netherlands') && sh.includes('Germany'), sh.slice(0, 400));
run(`BestXI.toggleCountry('div', 'Germany');`);
check('...opening Germany shows its top division', html('#sheetLayer').includes(run(`return compName(__deDiv);`)));
run(`BestXI.pickFilter('div', __deDiv, 'openLeagueFilter'); Router.closeSheet(); BestXI.openPicker('st');`);
sh = html('#sheetLayer');
check('a league filter keeps only who played a league game there (the German-league Dutch striker)', sh.includes('Poacher Nine') && !sh.includes('Old Striker'), sh.slice(0, 400));
run(`Router.closeSheet();`);
check('the XI\'s own players who no longer match stay, marked, with a line saying so', $$('.bx-pitch .bx-miss').length >= 1 && html('#screenBody').includes(run(`return I18n.t('bestxi.mismatchMany', { n: 5 });`)), html('#screenBody').slice(-600));
run(`BestXI.clearFilter('div'); BestXI.setFilter('club', __nlClub); BestXI.openPicker('st');`);
check('a club filter keeps who played for that club', html('#sheetLayer').includes('Old Striker') && !html('#sheetLayer').includes('Poacher Nine'));
run(`Router.closeSheet(); BestXI.clearFilter('club'); BestXI.setFilter('era', 2030); BestXI.openPicker('st');`);
check('an era filter keeps who played league games in that decade', html('#screenBody').includes('2030s') && html('#sheetLayer').includes('Poacher Nine') && !html('#sheetLayer').includes('Old Striker'));
run(`Router.closeSheet(); BestXI.clearFilter('era'); BestXI.clearFilter('nat');`);
check('with the filters off, the marks and the line are gone', $$('.bx-miss').length === 0 && !$('.bx-warn'));

// ---------------- a new formation keeps who fits ----------------
run(`BestXI.selectFormation('442');`);
const f442 = J(`var x = BestXI._state(); return JSON.stringify(x.picks);`);
check('4-3-3 to 4-4-2: the striker, the central mid, the right-back and the winger keep a place, the bench too',
    (f442.st1 === ids.st2 || f442.st2 === ids.st2) && (f442.m1 === ids.cm || f442.m2 === ids.cm) && f442.rb === ids.rb && f442.lm === ids.lw && f442.bm1 === ids.cam, f442);

// ---------------- the menu: several XIs, a copy, rename, delete ----------------
run(`BestXI.setFilter('nat', 'Netherlands');`);
tap('.push-bar .bx-namebtn'); wait(10); tap('#sheetLayer .bx-mnew'); wait(10);
page.pick('#bxName', 'Dutch copy', 'input'); tap('#bxSegCopy'); wait(5); tap('#bxNameOk'); wait(20);
const cp = J(`var s = GameState.bestXI, a = s.list[0], b = s.list[1]; return JSON.stringify({ n: s.list.length, open: s.open === b.id, picks: JSON.stringify(a.picks) === JSON.stringify(b.picks), f: b.formation, nat: b.filters.nat });`);
check('a new XI can start as a copy of the open one: same formation, players and filters', cp.n === 2 && cp.open && cp.picks && cp.f === '442' && cp.nat === 'Netherlands', cp);
tap('.push-bar .bx-namebtn'); wait(10);
check('the menu lists both XIs with their formation and filters, the open one marked', $$('#sheetLayer .bx-mrow').length === 2 && $$('#sheetLayer .bx-mrow--on').length === 1 && html('#sheetLayer').includes('4-4-2'));
tap('#sheetLayer .bx-mrow .bx-mopen'); wait(20);
check('tapping one opens it (the first again) and the top bar follows', run(`return GameState.bestXI.open === GameState.bestXI.list[0].id;`) === true && $('.push-bar .bx-namebtn').textContent.includes('Best Dutch XI'));
tap('.push-bar .bx-namebtn'); wait(10); tap('#sheetLayer .bx-mrow .bx-mib'); wait(10);
page.pick('#bxName', 'All-time Dutch', 'input'); tap('#bxNameOk'); wait(20);
check('rename: the new name is saved and on the top bar', run(`return GameState.bestXI.list[0].name;`) === 'All-time Dutch' && $('.push-bar .bx-namebtn').textContent.includes('All-time Dutch'));
tap('.push-bar .bx-namebtn'); wait(10); tap('#sheetLayer .bx-mrow .bx-mib--del'); wait(10);
check('delete asks first', !!$('#modalLayer .btn--danger') && run(`return GameState.bestXI.list.length;`) === 2);
tap('#modalLayer .btn--danger'); wait(20);
check('...then the XI is gone and the other one opens', run(`return GameState.bestXI.list.length === 1 && GameState.bestXI.list[0].name === 'Dutch copy' && GameState.bestXI.open === GameState.bestXI.list[0].id;`) === true && $('.push-bar .bx-namebtn').textContent.includes('Dutch copy'));
check('at most 20 XIs: the 21st is refused and New XI is switched off in the menu', run(`for (var i = 0; i < 25; i++) BestXI.createXI('XI ' + i); return GameState.bestXI.list.length;`) === 20 && (tap('.push-bar .bx-namebtn'), wait(10), $('#sheetLayer .bx-mnew').disabled === true));
run(`Router.closeSheet();`);

// ---------------- saving, an older save, the achievement ----------------
check('every XI rides in the save', run(`var s = GameState._snapshot().bestXI; return s && s.v === 2 && s.list.length === 20;`) === true);
const mig = J(`GameState.bestXI = { formation: '442', picks: { st1: __ids.st } }; var x = BestXI._state(); return JSON.stringify({ name: x.name, f: x.formation, st: x.picks.st1 === __ids.st, n: GameState.bestXI.list.length, v: GameState.bestXI.v });`);
check('an older save\'s single XI becomes the first saved one, "My Best XI", players kept', mig.name === 'My Best XI' && mig.f === '442' && mig.st && mig.n === 1 && mig.v === 2, mig);
const ach = J(`var s = GameState.bestXI; var full = BestXI.createXI('Full'); var f = BestXI.FORMATIONS[full.formation];
    var pool = GameState.players.filter(function (p) { return !p.agentId; }).slice(0, 11);
    f.slots.forEach(function (sl, i) { var p = pool[i]; p.everClient = true; p.position = sl.pos[0]; p.peakAbility = 70; p.ability = 70; full.picks[sl.id] = p.id; });
    return JSON.stringify(Achievements._xi());`);
check('the Best XI achievement reads the best saved XI (a complete one counts as complete)', ach.complete === true && Math.round(ach.avg) === 70, ach);

check('no errors on the page: ' + page.errors.slice(0, 2).join(' | '), page.errors.length === 0);
console.log(failed ? '\n*** FAIL ***' : '\nAll Best XI checks passed.');
process.exit(failed ? 1 : 0);
