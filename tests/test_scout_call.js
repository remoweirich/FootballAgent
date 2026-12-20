// The scout's call and the reworked potential tab (December 2026).
//   Scouting.rollCall: does the scout think the man is generational or consistently excellent? Better scouts spot
//     more real ones (40 / 60 / 85%) and cry wolf less (1 in 150 / 250 / 500); a missed generational one is half
//     the time still called consistently excellent; a generational call needs his own estimate at 85+; real ones
//     come "convinced" 70% of the time, false alarms 30%.
//   Stored with the report; a report from before gets one on first sight, the same every time.
//   Scouting.callVerdict: after his first full season as your client, was the scout right?
//   The tab: byline, the call (only when there is one), the ladder, how he plays, the first impression.
const page = require('./mini-dom').open(), { run } = page;
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 700) : '')); if (!c) failed = true; };
const J = s => JSON.parse(run(s));

run(`Storage.saveGame = function () {}; Clubs.init(); GameState.startNewGame('England', 'Mercer Sports', 'Alex Mercer', null, 'other'); I18n.locale = 'en'; Prefs.set('walkthroughDone', true);`);

// ---------------- the odds ----------------
const o = J(`var mk = function (t) { return { id: 'x', formTrait: t, _formVal: 0, _formSeason: GameState.seasonStartYear }; };
    var N = 30000, out = {};
    [[40, 'weak'], [65, 'good'], [90, 'chief']].forEach(function (b) {
        var q = b[0], r = { genSpot: 0, genAsExc: 0, excSpot: 0, fa: 0, faGen: 0, faGenLowEst: 0, sureRight: 0, right: 0, sureWrong: 0, wrong: 0, genLow: 0 };
        for (var i = 0; i < N; i++) {
            var g = Scouting.rollCall(mk(1.62), q, 90), e = Scouting.rollCall(mk(0.98), q, 90), n = Scouting.rollCall(mk(0), q, 90), nl = Scouting.rollCall(mk(0), q, 70), gl = Scouting.rollCall(mk(1.62), q, 80);
            if (g && g.c === 'gen') { r.genSpot++; r.right++; r.sureRight += g.s; } if (g && g.c === 'exc') r.genAsExc++;
            if (e && e.c === 'exc') { r.excSpot++; r.right++; r.sureRight += e.s; }
            if (n) { r.fa++; r.wrong++; r.sureWrong += n.s; if (n.c === 'gen') r.faGen++; }
            if (nl && nl.c === 'gen') r.faGenLowEst++;
            if (gl && gl.c === 'gen') r.genLow++;
        }
        out[b[1]] = { genSpot: r.genSpot / N, genAsExc: r.genAsExc / N, excSpot: r.excSpot / N, fa: r.fa / N, faGen: r.faGen, faGenLowEst: r.faGenLowEst, genLow: r.genLow, sureRight: r.sureRight / r.right, sureWrong: r.sureWrong / Math.max(1, r.wrong) };
    });
    return JSON.stringify(out);`);
const near = (x, t, tol) => Math.abs(x - t) <= tol;
check('a weak scout (below 50) spots about 40% of the real ones, a good one 60%, a Chief scout (80+) 85%',
    near(o.weak.excSpot, 0.40, 0.02) && near(o.good.excSpot, 0.60, 0.02) && near(o.chief.excSpot, 0.85, 0.02) && near(o.chief.genSpot, 0.85, 0.02), o);
check('...a generational one he misses is half the time still called consistently excellent', near(o.weak.genAsExc, 0.6 * 0.5, 0.02) && near(o.chief.genAsExc, 0.15 * 0.5, 0.015), o);
check('...he cries wolf on about 1 in 150 / 250 / 500 ordinary players', near(o.weak.fa, 1 / 150, 0.002) && near(o.good.fa, 1 / 250, 0.0015) && near(o.chief.fa, 1 / 500, 0.001), o);
check('a generational call needs his own estimate at 85+ (a real one estimated at 80 is called consistently excellent)', o.weak.faGenLowEst === 0 && o.chief.genLow === 0 && o.weak.faGen > 0, o);
check('real ones come "convinced" about 70% of the time, false alarms about 30%', near(o.chief.sureRight, 0.7, 0.02) && near(o.weak.sureWrong, 0.3, 0.06), o);

// ---------------- stored with the report; old reports ----------------
const s = J(`var club = Clubs.getClubById('Fulham'), p = PlayerGen.makeProspect(club, { ability: 40, potential: 90, age: 17 });
    p.formTrait = 1.62; GameState.players.push(p); p.knownToAgent = true; p.discoveredVia = 'scout:Ana Ribeiro'; p.discoveredWeek = GameState.absWeek();
    Scouting.generateReport(p, 88); var stored = p.report.call !== undefined;
    delete p.report.call; var a = JSON.stringify(Scouting.callFor(p)); delete p.report.call; Rng.next(); var b = JSON.stringify(Scouting.callFor(p));
    var before = Rng.getState(); delete p.report.call; Scouting.callFor(p); var untouched = Rng.getState() === before;
    return JSON.stringify({ stored: stored, a: a, b: b, untouched: untouched });`);
check('the call is written with the report', s.stored, s);
check('a report from before gets one on first sight: the same every time, and the simulation\'s dice are left alone', s.a === s.b && s.untouched, s);

// ---------------- the verdict ----------------
const v = J(`var club = Clubs.getClubById('Fulham'), out = {};
    var mk = function (trait, call) { var p = PlayerGen.makeProspect(club, { ability: 60, potential: 88, age: 19 }); GameState.players.push(p);
        p.knownToAgent = true; p.discoveredVia = 'scout:Ana Ribeiro'; Scouting.generateReport(p, 88); p.report.call = call; p.formTrait = trait; return p; };
    var y0 = GameState.seasonStartYear;
    var play = function (p, year, apps, avg) { p.stats = p.stats || {}; p.stats[year] = { k: { clubId: 'Fulham', comps: { PREM: { apps: apps, goals: 0, assists: 0, cs: 0, yellow: 0, red: 0, ratingSum: apps * avg } } } }; };
    var right = mk(1.62, { c: 'gen', s: 1 }), under = mk(1.62, { c: 'exc', s: 0 }), over = mk(0.98, { c: 'gen', s: 1 }), wrong = mk(0, { c: 'exc', s: 0 }), none = mk(1.62, null), never = mk(1.62, { c: 'gen', s: 1 });
    [right, under, over, wrong, none].forEach(function (p) { Agency.signPlayer(p, 8, 8, 4); });
    out.early = Scouting.callVerdict(right);                         // nothing played yet
    [right, under, over, wrong, none, never].forEach(function (p) { play(p, y0, 30, 7.1); play(p, y0 + 1, 30, 8.4); });
    out.stillEarly = Scouting.callVerdict(right);                    // his first full season (y0 + 1) is still going on
    GameState.seasonStartYear = y0 + 2;
    out.right = Scouting.callVerdict(right); out.under = Scouting.callVerdict(under); out.over = Scouting.callVerdict(over); out.wrong = Scouting.callVerdict(wrong);
    out.none = Scouting.callVerdict(none); out.never = Scouting.callVerdict(never);
    var few = mk(1.62, { c: 'gen', s: 1 }); GameState.seasonStartYear = y0; Agency.signPlayer(few, 8, 8, 4); play(few, y0 + 1, 4, 8.0); play(few, y0 + 2, 25, 8.2); GameState.seasonStartYear = y0 + 3;
    out.few = Scouting.callVerdict(few);
    GameState.seasonStartYear = y0;
    return JSON.stringify(out);`);
check('no verdict before his first full season as your client is over', v.early === null && v.stillEarly === null, v);
check('then: right, even better (called excellent, is generational), close (called generational, is excellent), wrong',
    v.right && v.right.verdict === 'right' && Math.abs(v.right.avg - 8.4) < 1e-9 && v.under.verdict === 'under' && v.over.verdict === 'over' && v.wrong.verdict === 'wrong', v);
check('no call, no verdict; never your client, no verdict', v.none === null && v.never === null, v);
check('a first season with too few games does not count: the next full one does', v.few && v.few.year === v.right.year + 1 && Math.abs(v.few.avg - 8.2) < 1e-9, v);

// ---------------- the ladder ----------------
const l = J(`var p = { report: { estPotential: 86, floorPotential: 74, country: 'England' } }, old = { report: { ceiling: 'x', floor: 'y', country: 'England' } };
    var odd = { report: { estPotential: 70, floorPotential: 60, country: 'Atlantis' } };
    return JSON.stringify({ rows: Scouting.ladderFor(p), old: Scouting.ladderFor(old), odd: (Scouting.ladderFor(odd) || []).length });`);
const rows = l.rows || [];
const ci = rows.findIndex(r => r.ceiling), fi = rows.findIndex(r => r.floor);
check('the ladder runs from one above his ceiling to one below his floor, the range between marked', ci === 1 && fi === rows.length - 2 && rows.every((r, i) => r.inRange === (i >= ci && i <= fi)) && /First Division/.test(rows[ci].text), l);
check('...an older report without the estimates keeps the two plain rows; a country without its own ladder borrows the Dutch one', l.old === null && l.odd > 0, l);

// ---------------- the tab ----------------
const t = J(`var club = Clubs.getClubById('Fulham'), p = PlayerGen.makeProspect(club, { ability: 40, potential: 90, age: 17 }); GameState.players.push(p);
    p.knownToAgent = true; p.discoveredVia = 'scout:Ana Ribeiro'; p.discoveredWeek = GameState.absWeek(); Scouting.generateReport(p, 88);
    p.report.call = { c: 'gen', s: 1 }; p.report.hint = true; Dialogue.rollHint(p);
    var withCall = ClientDetail.tabPotential(p);
    p.report.call = null; var noCall = ClientDetail.tabPotential(p);
    p.report.call = { c: 'exc', s: 0 }; var hunch = ClientDetail.tabPotential(p);
    p.personality.revP = true; var revealed = ClientDetail.tabPotential(p);
    p.report.hint = false; var noHint = ClientDetail.tabPotential(p);
    p.insightAd = true; p.formTrait = 1.62; var insight = ClientDetail.tabPotential(p);
    var oldRep = { report: { ceiling: 'Regular', floor: 'Squad', country: 'England', scoutQuality: 50, call: null } };
    return JSON.stringify({ withCall: withCall, noCall: noCall, hunch: hunch, revealed: revealed, noHint: noHint, insight: insight, pole: Dialogue.poleLabel(p.personality.primary) });`);
check('the byline names the scout, his quality and when he found him', /pot-by__av">AR</.test(t.withCall) && /Ana Ribeiro · quality 88 · found \d\d\/\d\d\/\d{4}/.test(t.withCall), t.withCall.slice(0, 600));
check('a convinced generational call: the card, the title, "Convinced", the quote and "his first full season will tell"', /pot-call pot-call--gen/.test(t.withCall) && /Generational talent/.test(t.withCall) && /pot-pill--sure">Convinced</.test(t.withCall) && /once in a generation/.test(t.withCall) && /first full season will tell/.test(t.withCall));
check('no call: no card at all', !/pot-call/.test(t.noCall) && /pot-ladder/.test(t.noCall));
check('a hunch that he is consistently excellent', /pot-call--exc/.test(t.hunch) && /pot-pill--hunch">A hunch</.test(t.hunch) && /Consistently excellent/.test(t.hunch));
check('the ladder, how he plays (his role) and the first impression with both poles and a question mark', /Where he could end up/.test(t.noCall) && /pot-rung is-in is-ceil/.test(t.noCall) && /How he plays<\/span><span class="pot-chip">/.test(t.noCall) && /First impression/.test(t.noCall) && /pot-axis__knob--mid">\?</.test(t.noCall) && /Your chats will show/.test(t.noCall));
check('...once a chat has shown his side: that pole lit, "His character" and what it means', /His character/.test(t.revealed) && /pot-pole is-on">/.test(t.revealed) && new RegExp(t.pole + '\\. He showed you').test(t.revealed) && /pot-axis__knob--(left|right)/.test(t.revealed));
check('...and no impression card without the scout\'s impression', !/pot-axis/.test(t.noHint));
check('Enhanced Insights shows his real form class', /Form class<\/span><span class="frow__v"[^>]*>Generational</.test(t.insight), (t.insight.match(/Form class.{0,120}/) || [''])[0]);

// after his first full season the card says whether the scout was right
const pv = J(`var club = Clubs.getClubById('Fulham'), p = PlayerGen.makeProspect(club, { ability: 60, potential: 90, age: 19 }); GameState.players.push(p);
    p.knownToAgent = true; p.discoveredVia = 'scout:Ana Ribeiro'; p.discoveredWeek = GameState.absWeek(); Scouting.generateReport(p, 88);
    p.report.call = { c: 'gen', s: 1 }; p.formTrait = 1.62; Agency.signPlayer(p, 8, 8, 4);
    var y0 = GameState.seasonStartYear; p.stats = {}; p.stats[y0 + 1] = { k: { clubId: 'Fulham', comps: { PREM: { apps: 34, goals: 20, assists: 3, cs: 0, yellow: 0, red: 0, ratingSum: 34 * 8.41 } } } };
    GameState.seasonStartYear = y0 + 2; var html = ClientDetail.tabPotential(p);
    p.formTrait = 0; var miss = ClientDetail.tabPotential(p); GameState.seasonStartYear = y0;
    return JSON.stringify({ html: html, miss: miss });`);
check('after his first full season: "Proven right" and his average, in the scout\'s name', /pot-pill--good">Proven right</.test(pv.html) && /Averaged 8\.41 in his first full season\. Just as Ana Ribeiro said\./.test(pv.html), (pv.html.match(/pot-call[\s\S]{0,900}/) || [''])[0]);
check('...or "Not quite" when he was wrong', /pot-pill--bad">Not quite</.test(pv.miss) && /Not the player Ana Ribeiro saw/.test(pv.miss));

// every language has every new line
const fs = require('fs'), path = require('path');
const keys = (fs.readFileSync(path.join(__dirname, '..', 'ui/js/i18n-en.js'), 'utf8').match(/'cd\.(call|imp|formClass|byScout|byContacts|foundOn|scoutCall|howHePlays|whereEndUp)[\w.]*'/g) || []);
const missing = [];
['de', 'fr', 'es', 'it', 'nl', 'pt'].forEach(l => { const src = fs.readFileSync(path.join(__dirname, '..', 'ui/js/i18n-' + l + '.js'), 'utf8'); keys.forEach(k => { if (src.indexOf(k + ':') < 0) missing.push(l + ' ' + k); }); });
check('all ' + keys.length + ' new lines are in all seven languages', keys.length >= 38 && missing.length === 0, missing.slice(0, 10));

console.log(failed ? '\nFAILED' : '\nAll scout-call checks passed.');
process.exit(failed ? 1 : 0);
