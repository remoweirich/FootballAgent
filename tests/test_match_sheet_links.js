// The match sheet (MatchView, screen-leagues.js: tap a result in any fixture list or bracket): both team
// names open the team's page, a club's or a nation's, and look like the plain names they were. The
// competition still opens the competition, no longer blue and underlined. Played on the real screens
// (tests/mini-dom.js).
const fs = require('fs'), path = require('path');
const page = require('./mini-dom').open(), { run, $, $$, tap, wait } = page;
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 500) : '')); if (!c) failed = true; };
const hash = () => run('return location.hash;');
const sheetOpen = () => !!$('#sheetLayer .sheet');
const links = () => $$('#sheetLayer .sheet__title a.mv-link');

run(`Storage.saveGame = function () {}; Clubs.init(); GameState.startNewGame('England', 'Mercer Sports', 'Alex Mercer', null, 'other'); I18n.locale = 'en'; Prefs.set('walkthroughDone', true); Router.start();
    var p = GameState.players.filter(function (x) { var c = Clubs.getClubById(x.clubId); return !x.agentId && c && c.country === 'England' && x.age > 20 && !x.injury; })[0];
    Agency.signPlayer(p, 8, 8, 4); __p = p;
    __club = Clubs.getClubById(p.clubId);
    __opp = Clubs.allClubs.filter(function (c) { return c.division === __club.division && c.id !== __club.id; })[0];
    // a played league game and a played international, as the fixture lists register them
    var line = function (side) { return { clients: [{ id: p.id, side: side, g: 1, a: 0, rating: 7.4, full: true }], hg: 2, ag: 1 }; };
    __clubMatch = MatchView._reg1({ h: __club.id, a: __opp.id, hg: 2, ag: 1, comp: __club.division, week: 5, entry: Object.assign(line('home'), { comp: __club.division }) });
    __intlMatch = MatchView._reg1({ h: 'sui', a: 'ger', hg: 2, ag: 1, intl: true, week: 30, entry: line('home') });
    Router.go('leagues');`);
wait(50);

// ---------------- a club match ----------------
run('MatchView.open(__clubMatch, "home");');
let L = links();
const clubNames = run('return [UI.clubName(__club.id), UI.clubName(__opp.id)];');
check('club match: both names are links to the clubs, in the title',
    L.length === 2 && L[0].attrs.href === run(`return Router.link('clubs', __club.id);`) && L[1].attrs.href === run(`return Router.link('clubs', __opp.id);`), L.map(a => a.attrs.href));
check('...showing the same names as before', L.map(a => a.textContent).join('|') === clubNames.join('|'), L.map(a => a.textContent));
check('the competition is still a link, in the meta line', !!$('#sheetLayer p.mv-meta a.comp-link'));
check('the team switch below stays two plain buttons', $$('#sheetLayer .mv-switch a').length === 0 && $$('#sheetLayer .mv-switch button').length === 2);
const oppHref = run(`return Router.link('clubs', __opp.id);`);
tap(`#sheetLayer .sheet__title a.mv-link[href="${oppHref}"]`); wait(50);
check('tapping the away club opens its page and closes the sheet', hash() === run(`return Router.link('clubs', __opp.id);`) && !sheetOpen(), hash());

// on the page of a club in the match: its own name closes the sheet (the address does not change)
run('MatchView.open(__clubMatch, "home");');
tap(`#sheetLayer .sheet__title a.mv-link[href="${oppHref}"]`); wait(50);
check('on that club\'s own page, tapping its name just closes the sheet', hash() === run(`return Router.link('clubs', __opp.id);`) && !sheetOpen());

// ---------------- an international ----------------
run('MatchView.open(__intlMatch, "home");');
L = links();
check('international: both names link to the nations\' pages', L.length === 2 && L[0].attrs.href === '#nation/sui' && L[1].attrs.href === '#nation/ger', L.map(a => a.attrs.href));
check('...showing the nations\' names', L.map(a => a.textContent).join('|') === 'Switzerland|Germany', L.map(a => a.textContent));
tap('#sheetLayer .sheet__title a.mv-link[href="#nation/sui"]'); wait(50);
check('tapping Switzerland opens its page', hash() === '#nation/sui' && !sheetOpen() && run('return Router.current;') === 'nation', hash());

// a team without a page of its own stays plain text
run(`__ghost = MatchView._reg1({ h: 'sui', a: 'zz_nowhere', hg: 1, ag: 0, intl: true, week: 30, entry: { clients: [{ id: __p.id, side: 'home', g: 0, a: 0, rating: 6.8, full: true }], hg: 1, ag: 0 } }); MatchView.open(__ghost, 'home');`);
check('a team with no page of its own stays plain text', links().length === 1);
run('Router.closeSheet();');

// ---------------- the look ----------------
const css = fs.readFileSync(path.join(__dirname, '..', 'ui', 'app.css'), 'utf8');
check('the names and the competition look like the text around them: no blue, no underline',
    /\.mv-link, \.mv-meta \.comp-link \{ color: inherit; text-decoration: none; \}/.test(css));
check('...and competition links elsewhere keep their own look', /\n\.comp-link \{ color: var\(--info-text\); text-decoration: underline;/.test(css));

console.log(failed ? '\nFAILED' : '\nAll match-sheet link checks passed.');
process.exit(failed ? 1 : 0);
