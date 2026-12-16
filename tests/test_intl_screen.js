// Competitions > International (ui/js/screen-intl.js): every tab renders, at every phase of a
// four-season cycle, in English and German, without throwing and without a raw 'intl.' key showing.
// Plus: every national team has a flag (map entry, CSS rule and the image file itself).
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const noop = () => {};
const sb = { console: { log: noop, warn: noop, error: noop }, Math, Date, JSON, setTimeout: () => 0, clearTimeout: noop,
    setInterval: () => 0, clearInterval: noop, indexedDB: undefined, localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    document: { addEventListener: noop, getElementById: () => null, querySelector: () => null }, addEventListener: noop, removeEventListener: noop };
sb.window = sb; vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const l of ['en', 'de']) vm.runInContext(fs.readFileSync(root + `ui/js/i18n-${l}.js`, 'utf8'), sb, { filename: `ui-${l}` });
vm.runInContext(`
    var UI = { esc: s => (s == null ? '' : String(s)), euro: String, money: String, ordinal: n => n + '.', ratingText: v => (v || 0).toFixed(2), flag: n => '<span class="fi" data-n="' + n + '"></span>' };
    var Router = { register() {}, link: (n, id) => '#' + n + '/' + id, refresh() {}, go() {}, sheet(h) { __sheet = h; } };
    var LeaguesScreen = { renderSection() {}, compHistLink: c => '<a href="#comphist/' + c + '"></a>' };
    var compLink = (c, h) => '<a href="#leagues/' + c + '">' + h + '</a>';   // screen-leagues.js is not loaded here
    var MatchView = { _reg: [], _reg1(m) { this._reg.push(m); return this._reg.length - 1; }, intlEntry() { return null; } };`, sb);
vm.runInContext(fs.readFileSync(root + 'ui/js/screen-intl.js', 'utf8'), sb, { filename: 'screen-intl.js' });
vm.runInContext(fs.readFileSync(root + 'ui/js/screen-intl-americas.js', 'utf8'), sb, { filename: 'screen-intl-americas.js' });
vm.runInContext(fs.readFileSync(root + 'ui/js/screen-intl-caf.js', 'utf8'), sb, { filename: 'screen-intl-caf.js' });
vm.runInContext(fs.readFileSync(root + 'ui/js/screen-intl-asia.js', 'utf8'), sb, { filename: 'screen-intl-asia.js' });
vm.runInContext(fs.readFileSync(root + 'ui/js/screen-nation.js', 'utf8'), sb, { filename: 'screen-nation.js' });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x ? '   ' + x : '')); if (!c) failed = true; };

run(`Rng.seed(9); Clubs.init(); GameState.startNewGame('England','S','A'); GameState.save = function () {};
    __to = function (y, w) { while (GameState.seasonStartYear * 100 + GameState.week < y * 100 + w) {
        if (GameState.week >= 52) { GameState.seasonStartYear++; GameState.week = 1; } else GameState.week++; Internationals.sync(); } };`);
// every confederation tab, every picker entry and page, every view of every competition, with the
// in-view chips (Nations League leagues, qualifying leagues, AFC divisions, African zones)
run(`IntlScreen._strict = true;
    __renderAll = function () {
        var out = [], picks = {};
        IntlScreen.CONFS.forEach(function (conf) {
            IntlScreen.state.conf = conf; IntlScreen.resetPicks();
            picks[conf] = IntlScreen.pick(conf);
            try { out.push([conf + ':auto', IntlScreen.section()]); } catch (e) { out.push([conf + ':auto', 'THROW ' + e.message]); }
            IntlScreen.ENTRIES[conf].concat(IntlScreen.PAGES).forEach(function (code) {
                IntlScreen.state.pick[conf] = code;
                var ed = IntlScreen.PAGES.indexOf(code) < 0 ? Internationals.edition(code) : null;
                var views = ed ? IntlScreen.views(code, ed).map(function (v) { return v[0]; }) : [null];
                views.forEach(function (v) {
                    if (v) IntlScreen.state.view[code] = v;
                    [['A', 1, '1', 'NORTH'], ['B', 2, '2', 'WEST'], ['C', 1, '3', 'EAST'], ['A', 1, '1', 'CS']].forEach(function (c) {
                        IntlScreen.state.nlLeague = c[0]; IntlScreen.state.qLeague = c[1]; IntlScreen.state.afcView = c[2]; IntlScreen.state.anlView = c[3];
                        try { out.push([conf + ':' + code + '/' + v, IntlScreen.section()]); } catch (e) { out.push([conf + ':' + code + '/' + v, 'THROW ' + e.message]); }
                    });
                });
            });
        });
        IntlScreen.state.conf = 'UEFA'; IntlScreen.resetPicks();
        return { out: out, picks: picks };
    };`);
const moments = [[2026, 2], [2026, 12], [2026, 19], [2026, 37], [2026, 50], [2027, 2], [2027, 12], [2027, 19], [2027, 37], [2027, 50],
    [2028, 2], [2028, 20], [2029, 18], [2029, 37], [2029, 51], [2030, 1], [2030, 2], [2030, 40], [2031, 2], [2031, 20], [2032, 2], [2033, 20], [2033, 45]];
const problems = [];
let renders = 0;
for (const [y, w] of moments) {
    run(`__to(${y}, ${w});`);
    for (const lang of ['en', 'de']) {
        const r = JSON.parse(run(`I18n.locale = '${lang}'; var r = __renderAll(); I18n.locale = 'en'; return JSON.stringify(r);`));
        r.out.forEach(([t, html]) => {
            renders++;
            if (/^THROW/.test(html)) problems.push(`${y}/${w} ${lang} ${t}: ${html}`);
            const raw = html.match(/\b(intl|lr|leagues|bdg)\.[a-zA-Z]+/);
            if (raw) problems.push(`${y}/${w} ${lang} ${t}: raw key ${raw[0]}`);
            if (/undefined|NaN/.test(html)) problems.push(`${y}/${w} ${lang} ${t}: undefined/NaN in output`);
        });
    }
}
check(`every confederation, competition and view renders cleanly at ${moments.length} moments over eight seasons, en + de (${renders} renders)`, problems.length === 0, problems.slice(0, 4).join(' | '));

// the layout: World + six confederations as tabs; the picker lists the competitions, then Nations & ranking, Calendar, Honours
const lay = JSON.parse(run(`GameState.intl = null; GameState.seasonStartYear = 2026; GameState.week = 0; Rng.seed(9); __to(2031, 20); IntlScreen.state.conf = 'UEFA'; IntlScreen.resetPicks();
    var html = IntlScreen.section(), ed = Internationals.edition('INTL_EURO');
    var views = IntlScreen.views('INTL_EURO', ed).map(function (v) { return v[0]; });
    var nl = IntlScreen.views('INTL_NL', Internationals.edition('INTL_NL')).map(function (v) { return v[1]; });
    var qual = IntlScreen.views('INTL_QUAL', Internationals.edition('INTL_QUAL')).map(function (v) { return v[0]; });
    return JSON.stringify({ tabs: IntlScreen.tabs().map(function (t) { return t[1]; }), pick: IntlScreen.pick('UEFA'), views: views, nl: nl, qual: qual,
        picker: /<option value="INTL_EURO"[^>]*>European Nations Cup 2028 · Last edition/.test(html) && /<option value="INTL_QUAL" selected>European Qualifying 2032 · Live/.test(html)
            && /value="nations"[^>]*>Nations &amp; ranking|value="nations"[^>]*>Nations & ranking/.test(html) && /value="calendar"/.test(html) && /value="honours"/.test(html) });`));
check('the tab row is World and the six confederations (short names for the Americas)', lay.tabs.join() === 'World,Europe,S. America,N. America,Africa,Asia,Oceania', JSON.stringify(lay.tabs));
check('the picker lists each competition with its edition and state (Live / Last edition), then Nations & ranking, Calendar and Honours; it opens on what is being played', lay.picker && lay.pick === 'INTL_QUAL', JSON.stringify(lay));
check('a tournament: Groups, Knockouts, Stats, Achievements (it is in the records file), Nations', lay.views.join() === 'main,ko,stats,ach,nations', JSON.stringify(lay.views));
check('the Nations League starts with its Leagues; qualifying has no Achievements tab (no real records)', lay.nl[0] === 'Leagues' && lay.nl.includes('Knockouts') && !lay.qual.includes('ach'), JSON.stringify(lay));
const wk = JSON.parse(run(`__to(2035, 2); var a = IntlScreen.autoPick('UEFA'), qa = Internationals.edition('INTL_QUAL').year; __to(2035, 3); var b = IntlScreen.autoPick('UEFA'), qb = Internationals.edition('INTL_QUAL').year; return JSON.stringify([a, qa, b, qb]);`));
check('in week 3 the new qualifying takes over from the last one', wk[1] === 2033 && wk[2] === 'INTL_QUAL' && wk[3] === 2035, JSON.stringify(wk));

// the last edition of every competition stays until its next edition starts
const arc = JSON.parse(run(`GameState.intl = null; GameState.seasonStartYear = 2026; GameState.week = 0; Rng.seed(52);
    var out = {}; [[2029, 20], [2033, 20], [2033, 45]].forEach(function (m) { __to(m[0], m[1]);
        var e = {}; ['INTL_WC', 'INTL_EURO', 'INTL_COPA', 'INTL_AC', 'INTL_CMQ'].forEach(function (c) { var ed = Internationals.edition(c); e[c] = ed ? (ed.archived ? 'arc' : 'live') + ed.year : null; });
        out[m.join('/')] = { e: e, arc: Object.keys(GameState.intl.arc || {}).sort() }; });
    return JSON.stringify(out);`));
check('a finished EURO, Copa and Asian Cup stay viewable, archived, once their seasons are gone', arc['2029/20'].e.INTL_EURO === 'arc2027' && arc['2029/20'].e.INTL_COPA === 'arc2027' && arc['2029/20'].e.INTL_AC === 'arc2026', JSON.stringify(arc['2029/20']));
check('the last World Cup stays until the next one is drawn, then its details are discarded', arc['2033/20'].e.INTL_WC === 'arc2029' && arc['2033/45'].e.INTL_WC === 'live2033' && !arc['2033/45'].arc.includes('INTL_WC'), JSON.stringify(arc));
check('only one edition per competition is kept: a new EURO replaces the archived one', arc['2033/20'].e.INTL_EURO === 'arc2031' && arc['2033/20'].arc.filter(c => c === 'INTL_EURO').length === 1, JSON.stringify(arc['2033/20']));

// League 2 of qualifying: the button hands over '2' as TEXT
const l2 = JSON.parse(run(`__to(2035, 30); IntlScreen.state.conf = 'UEFA'; IntlScreen.state.pick.UEFA = 'INTL_QUAL'; IntlScreen.state.view.INTL_QUAL = 'main';
    IntlScreen.setQLeague('2'); var a = IntlScreen.section(); IntlScreen.setQLeague('1'); var b = IntlScreen.section(); IntlScreen.resetPicks();
    return JSON.stringify({ two: /L2-1/.test(a) && !/L1-1/.test(a), one: /L1-1/.test(b) });`));
check('the League 2 chip of qualifying opens League 2 (and League 1 back)', l2.two && l2.one, JSON.stringify(l2));
const confs = JSON.parse(run(`var teams = IntlScreen.confTeams('CAF'); return JSON.stringify({ teams: (teams.match(/<tr[ >]/g) || []).length });`));
check('Nations & ranking lists a confederation (Africa: 54 + the header row)', confs.teams === 55, JSON.stringify(confs));

// the Nations and Stats tabs of a finished tournament
const tabs = JSON.parse(run(`var ed = Internationals.edition('INTL_EURO'), w = Internationals.editionWinner('INTL_EURO', ed);
    var nat = IntlScreen.nationsView('INTL_EURO', ed);
    var p = GameState.players.find(function (x) { return !x.agentId && x.clubId && !x.retired; }); p.agentId = 'me'; p.intlNation = w;
    p.intlStats = {}; p.intlStats[ed.year] = { INTL_EURO: { apps: 6, goals: 4, assists: 2, cs: 0, yellow: 0, red: 0, ratingSum: 45 } };
    IntlScreen.state.stat = null; var st = IntlScreen.statsView('INTL_EURO', ed); IntlScreen.setIntlStat('nations'); var sn = IntlScreen.statsView('INTL_EURO', ed); IntlScreen.state.stat = null;
    var rows = IntlScreen.statRows('INTL_EURO', ed).filter(function (r) { return r.p === p; })[0];
    p.agentId = null; p.intlStats = null;
    var first = (nat.match(/<tr onclick="IntlScreen.openNation\\('([a-z]+)'\\)/) || [])[1];
    return JSON.stringify({ first: first, w: w, winner: /Winner/.test(nat), n: (nat.match(/openNation/g) || []).length, size: ed.E.tour.size, st: st.indexOf(p.name) >= 0, row: rows ? [rows.apps, rows.goals] : null,
        sn: (sn.match(/<tr><td>/g) || []).length });`));
check('Nations: every nation of the edition, the winner on top, with how far each got', tabs.first === tabs.w && tabs.winner && tabs.n === tabs.size, JSON.stringify(tabs));
check('Stats: your clients in that edition (from their international record) and every nation\'s goals', tabs.st && tabs.row && tabs.row.join() === '6,4' && tabs.sn === tabs.size, JSON.stringify(tabs));

// Asia and Oceania, Africa, the Americas: what each entry shows at a moment of each season type
const ao = JSON.parse(run(`GameState.intl = null; GameState.seasonStartYear = 2026; GameState.week = 0; Rng.seed(41);
    var ko = '', po = '', ac = '', acKo = '', onc = '', oncQ = '', hon = {}, have = {};
    var v = function (code, view) { var ed = Internationals.edition(code); if (!ed) return ''; return view === 'ko' ? IntlScreen.koView(code, ed.E) : IntlScreen.mainView(code, ed.E); };
    [[2027, 2], [2028, 20], [2029, 20], [2030, 20], [2031, 1]].forEach(function (m) { __to(m[0], m[1]); var k = m.join('/');
        have[k] = ['INTL_AC', 'INTL_AFCNL', 'INTL_AFCQ', 'INTL_ONC', 'INTL_ONCQ', 'INTL_OFCQ'].filter(function (c) { return !!Internationals.edition(c); });
        if (k === '2027/2') { ac = v('INTL_AC'); acKo = v('INTL_AC', 'ko'); }
        if (k === '2028/20') { onc = v('INTL_ONC', 'ko'); oncQ = v('INTL_ONCQ'); }
        if (k === '2029/20') po = v('INTL_AFCQ', 'ko');
        if (k === '2031/1') ko = v('INTL_AFCNL', 'ko'); });
    hon.AFC = IntlScreen.honours('AFC'); hon.OFC = IntlScreen.honours('OFC');
    return JSON.stringify({ have: have, ko: /Play-offs Division 1.2/.test(ko) && /Asian Nations Series winner/.test(ko), po: /AFC play-off/.test(po) && /Division 1 ranking/.test(po),
        ac: /the real draw/.test(ac) && /Asian Nations Cup 2027 winner/.test(acKo) && /br-box/.test(acKo), onc: /Oceania Nations Cup 2028 winner/.test(onc) && /br-box/.test(onc), oncQ: /class="standings"/.test(oncQ),
        info: /Asian Nations Cup/.test(hon.AFC) && /Asian Nations Series/.test(hon.AFC) && /Oceania Nations Cup/.test(hon.OFC) });`));
check('Asia and Oceania: the Asian Cup, the Nations Series (both editions) and the Nations Cup with its qualifying all have an edition to show from the start',
    ao.have['2028/20'].includes('INTL_AC') && ao.have['2029/20'].includes('INTL_AFCQ') && ao.have['2031/1'].includes('INTL_AFCNL') && ao.have['2028/20'].includes('INTL_ONC') && ao.have['2029/20'].includes('INTL_OFCQ'), JSON.stringify(ao.have));
check('Asia: knockouts with the Finals and the division play-offs; Asian Qualifying\'s play-off with the ranking; the Asian Cup 2027 from the real draw, its bracket in club boxes', ao.ko && ao.po && ao.ac, JSON.stringify({ ko: ao.ko, po: ao.po, ac: ao.ac }));
check('Oceania: the Nations Cup knockouts and its qualifying; the honours list the Asian Cup, the Nations Series and the Nations Cup', ao.onc && ao.oncQ && ao.info, JSON.stringify(ao));
const caf = JSON.parse(run(`GameState.intl = null; GameState.seasonStartYear = 2026; GameState.week = 0; Rng.seed(37);
    var have = {}, fin = ''; [[2026, 20], [2027, 2], [2028, 20], [2030, 20], [2031, 2]].forEach(function (m) { __to(m[0], m[1]);
        have[m.join('/')] = IntlScreen.ENTRIES.CAF.filter(function (c) { return !!Internationals.edition(c); });
        if (m[0] === 2031) { var ed = Internationals.edition('INTL_ANL'); fin = ed ? IntlScreen.koView('INTL_ANL', ed.E) : ''; } });
    var hon = IntlScreen.honours('CAF');
    return JSON.stringify({ have: have, honours: /African Nations Cup/.test(hon) && /African Nations Series/.test(hon), finals: /Through to the Finals/.test(fin) && /Finals venue/.test(fin) });`));
check('Africa: AFCON and its qualifying from 2026-27, World Cup qualifying from 2028, the Nations Series from 2030, each kept once played',
    caf.have['2027/2'].includes('INTL_AFCON') && caf.have['2027/2'].includes('INTL_AFCONQ') && caf.have['2028/20'].includes('INTL_CAFQ') && caf.have['2030/20'].includes('INTL_ANL') && caf.have['2031/2'].length === 4, JSON.stringify(caf.have));
check('Africa: AFCON and the Nations Series are on the honours; the Finals list who got there and where', caf.honours && caf.finals, JSON.stringify(caf));
const am = JSON.parse(run(`GameState.intl = null; GameState.seasonStartYear = 2026; GameState.week = 0; Rng.seed(31); var out = {};
    [[2027, 20], [2028, 40], [2029, 51]].forEach(function (m) { __to(m[0], m[1]);
        out[m.join('/')] = IntlScreen.ENTRIES.CONMEBOL.concat(IntlScreen.ENTRIES.CONCACAF).filter(function (c) { return !!Internationals.edition(c); }); });
    return JSON.stringify(out);`));
check('South America: its qualifying table and the Copa; North & Central America: its Nations Series, Gold Cup and qualifying',
    am['2027/20'].includes('INTL_CMQ') && am['2027/20'].includes('INTL_COPA') && am['2028/40'].includes('INTL_CNL') && am['2028/40'].includes('INTL_GOLD') && am['2029/51'].includes('INTL_CCQ'), JSON.stringify(am));

// a nation's page: overview (bands, titles with the real ones, best ever, tournaments) and its matches
const nat = JSON.parse(run(`var el = { innerHTML: '' }, out = {};
    ['bra', 'isl', 'fij', 'arg'].forEach(function (id) { ['overview', 'matches'].forEach(function (t) { NationScreen.state.tab = t; NationScreen.render(el, id); out[id + ':' + t] = el.innerHTML; }); });
    NationScreen.state.tab = 'overview';
    var bad = Object.keys(out).filter(function (k) { return /undefined|NaN|(^|[^a-z])(nat|intl)[.][a-z]/.test(out[k]); });
    var B = Internationals.callupBands('isl'); return JSON.stringify({ bad: bad, braTitles: /World Nations Cup ×5/.test(out['bra:overview']), islBands: !/Skill level/.test(out['isl:overview']) && out['isl:overview'].indexOf(B.star + '+') < 0,
        fijMatches: /frow/.test(out['fij:matches']) || /No matches/.test(out['fij:matches']), argBest: /Winner/.test(out['arg:overview']), link: /nation.fij/.test(IntlScreen.nation('fij')) });`));
check("a nation's page renders (overview + matches) for four nations, without raw keys", nat.bad.length === 0, nat.bad.join(', '));
check('Brazil shows its 5 real World Cups; no skill level or call-up bands on a nation page; nation names link to the page', nat.braTitles && nat.islBands && nat.argBest && nat.link, JSON.stringify(nat));
check('the confederations show under generic names', !/UEFA|CONMEBOL|CONCACAF/.test(run(`return IntlScreen.tabs().map(function (t) { return t[1]; }).join('|');`)));

// the South American qualifying fixtures in matchday order (they are stored 1, 10, 2, 11, ...);
// the Asian Cup bracket is the EURO 24 one (its quarter-finals pair R16 3+1, 5+6, 4+2, 7+8)
const order = JSON.parse(run(`GameState.intl = null; GameState.seasonStartYear = 2026; GameState.week = 0; Rng.seed(31); __to(2028, 2);
    var h = IntlScreen.cmqView(Internationals.edition('INTL_CMQ').E);
    var mds = (h.match(/Matchday [0-9]+/g) || []).map(function (x) { return +x.split(' ')[1]; });
    var S = GameState.intl.seasons[2026], T = S.ao.ac.tour, ac = IntlScreen.koView('INTL_AC', S);
    return JSON.stringify({ mds: mds, sorted: mds.every(function (v, i) { return i === 0 || mds[i - 1] < v; }), acBracket: ac.indexOf(IntlScreen.bracket(T)) >= 0 });`));
check('South American qualifying: matchdays listed in order', order.mds.length >= 8 && order.sorted, JSON.stringify(order.mds));
check('the Asian Cup uses the EURO 24 bracket (Round of 16 laid out by the quarter-final it feeds)', order.acBracket);
// knockout boxes look and work like the club brackets (LeaguesScreen.bracketBox): both nations named,
// goals, the winner in green, your clients counted before each nation, and a played box with your
// clients opens the match sheet
const ko = JSON.parse(run(`var S = GameState.intl.seasons[2026], T = S.ao.ac.tour, fin = T.ko.final;
    var html = IntlScreen.bracket(T);
    var nl = Object.keys(GameState.intl.seasons).map(function (y) { return GameState.intl.seasons[y]; }).filter(function (s) { return s.qf && s.qf.length; })[0];
    var tie = nl ? IntlScreen.tieBox(nl.qf[0]) : '';
    var keep = MatchView.intlEntry;
    MatchView.intlEntry = function (h, a) { return h === fin.h && a === fin.a ? { hg: fin.hg, ag: fin.ag, clients: [{ id: 'c1', side: 'away', g: 1, a: 0, rating: 7.5 }] } : null; };
    var mine = IntlScreen.koBox(fin), other = IntlScreen.koBox(T.ko.sf[0]);
    MatchView.intlEntry = keep;
    var later = IntlScreen.koBox(null, 'Winner QF 1');
    return JSON.stringify({ html: html, boxes: (html.match(/class="br-box/g) || []).length, wins: (html.match(/br-side br-win/g) || []).length,
        oldLook: /rgba\\(128,128,128,\\.28\\)/.test(html), tie: tie, mine: mine, other: other, later: later, finH: fin.h, finA: fin.a });`));
check('the international bracket uses the club bracket boxes: 15 ties (R16 to final), every played tie with a winner in green', ko.boxes === 15 && ko.wins === 15 && !ko.oldLook, JSON.stringify({ b: ko.boxes, w: ko.wins }));
check('each box names both nations and their goals', /class="br-name"/.test(ko.html) && /class="br-g"/.test(ko.html) && /class="fi"/.test(ko.html));
check('a box where your clients played is gold, counts them per nation and opens the match sheet', /br-box br-mine br-tap/.test(ko.mine) && /MatchView\.open\([0-9]+,'away'\)/.test(ko.mine) && /br-cnt br-cnt--on">1</.test(ko.mine), ko.mine);
check('...one without your clients stays a plain box', !/br-mine|MatchView\.open/.test(ko.other), ko.other);
check('a tie still to be drawn shows its placeholder', /br-tbd/.test(ko.later) && /Winner QF 1/.test(ko.later));
check('a two-legged Nations League tie is a club-style box too (aggregate goals)', /class="br-box/.test(ko.tie) && /class="br-g"/.test(ko.tie), ko.tie);

const past = JSON.parse(run(`var el = { innerHTML: '' }; NationScreen.state.tab = 'overview'; NationScreen.render(el, 'isl');
    var P = NationScreen.pastPerformances('isl'); return JSON.stringify({ rows: P.map(function (r) { return r.label + ' ' + r.text; }), shown: P.length > 0 && el.innerHTML.indexOf(P[0].text) >= 0 });`));
check("past performances: every Nations League edition with its league and position (like a club's league finishes)", past.shown && past.rows.some(r => /League [ABC] · [0-9]/.test(r)), JSON.stringify(past.rows));

// flags for every nation: map entry -> CSS rule -> file on disk
const shim = fs.readFileSync(root + 'ui/js/shim.js', 'utf8');
const isoSrc = shim.slice(shim.indexOf('const NATIONALITY_ISO'), shim.indexOf('};', shim.indexOf('const NATIONALITY_ISO')) + 2);
const ctx = {}; vm.createContext(ctx); vm.runInContext(isoSrc.replace('const NATIONALITY_ISO', 'this.ISO'), ctx);
const css = fs.readFileSync(root + 'ui/vendor/flag-icons/flag-icons.css', 'utf8');
const names = JSON.parse(run('return JSON.stringify(NATIONS.map(function (n) { return n.name; }));'));
const missing = names.filter(n => {
    const code = ctx.ISO[n]; if (!code) return true;
    const m = css.match(new RegExp('\\.fi-' + code + '\\{background-image:url\\(flags/4x3/([^)]+)\\)\\}'));
    return !m || !fs.existsSync(root + 'ui/vendor/flag-icons/flags/4x3/' + m[1]);
});
check(`all ${names.length} national teams have a flag (map, CSS rule, file)`, missing.length === 0, missing.join(', '));
check("Côte d'Ivoire players get their flag now", !!ctx.ISO["Côte d'Ivoire"]);

console.log(failed ? '\n*** FAIL ***' : '\nAll International screen checks passed.');
process.exit(failed ? 1 : 0);
