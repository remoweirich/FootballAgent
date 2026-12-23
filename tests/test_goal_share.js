// Goals by position and level (js/league.js, December 2026).
//   goalShare: a man's share of his team's goals and assists, against his team's level: 15 points above it he
//     weighs twice an average team-mate, 15 below half, bounded 0.4..1.8. Before, it was 0.5 + ability / 100
//     for everyone, and a 95-rated striker at an 82 club scored barely more than an 80 there.
//   units: a team's attack, midfield and defence, each at the club's level unless a client in the XI who is
//     better lifts it; the goals come from attack against defence and the midfield battle, plus a mild style
//     effect (an attack far above its defence plays open, a defence far above its attack plays safe).
const page = require('./mini-dom').open(), { run } = page;
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 600) : '')); if (!c) failed = true; };
const J = s => JSON.parse(run(s));

run(`Storage.saveGame = function () {}; Clubs.init(); GameState.startNewGame('England', 'Mercer Sports', 'Alex Mercer', null, 'other'); I18n.locale = 'en'; Prefs.set('walkthroughDone', true);`);

const w = J(`return JSON.stringify({ at: goalShare(83, 83), cap: goalShare(140, 50), floor: goalShare(20, 90) });`);
check('at his team\'s level he weighs as much as an average team-mate', w.at === 1, w);
const w2 = J(`return JSON.stringify({ up9: goalShare(92, 83), down15: goalShare(68, 83), doubling: GOAL_SHARE.doubling });`);
check('the weight doubles every 15 points (9 above: 2^(9/15) = 1.52; 15 below: half)', Math.abs(w2.up9 - Math.pow(2, 9 / 15)) < 1e-9 && Math.abs(w2.down15 - 0.5) < 1e-9, w2);
check('...capped at 1.8 (a striker takes at most about 40-45% of his team\'s goals), and never below 0.4', w.cap === 1.8 && w.floor === 0.4 && Math.abs(w2.down15 - 0.5) < 1e-9 && w2.doubling === 15, [w, w2]);

// ---------------- units ----------------
const u = J(`var c = Clubs.getClubById('Fulham'), o = Clubs.getClubById('Arsenal'); c.seasonDelta = 0; o.seasonDelta = 0;
    var base = c.reputation, anchor = c.anchorRep != null ? c.anchorRep : base;
    var none = League.units('Fulham', null, 0), home = League.units('Fulham', null, 6), opp = League.units('Arsenal', null, 0);
    var mk = function (pos, ab, full) { return { p: { position: pos, ability: ab, agentId: 'me' }, full: full !== false }; };
    var st = League.units('Fulham', [mk('ST', 95)], 0), gk = League.units('Fulham', [mk('GK', 95)], 0), cm = League.units('Fulham', [mk('CM', 95)], 0);
    var sub = League.units('Fulham', [mk('ST', 95, false)], 0), weak = League.units('Fulham', [mk('ST', 60)], 0);
    var npc = League.units('Fulham', [{ p: { position: 'ST', ability: 95, agentId: null }, full: true }], 0);
    // with nobody standing out the goals come out exactly as the old club-against-club formula
    var same = Math.abs(League.unitGap(home, opp) - ((base + 6) - o.reputation)) < 1e-9 && Math.abs(League.unitGap(opp, home) - (o.reputation - (base + 6))) < 1e-9;
    return JSON.stringify({ base: base, anchor: anchor, none: none, same: same, st: st, gk: gk, cm: cm, sub: sub, weak: weak, npc: npc,
        stGap: League.unitGap(st, none) , gkGap: League.unitGap(none, gk), oppVsSt: League.unitGap(none, st), gkOwn: League.unitGap(gk, none) });`);
check('nobody standing out: all three units at the club\'s level, home advantage on each', u.none.att === u.base && u.none.mid === u.base && u.none.def === u.base, u.none);
check('...and the goals come out exactly as the old club-against-club formula', u.same, u);
check('a 95 striker lifts the attack only: (level x 1.5 + 95 x 1.5) / 3 over the anchor', Math.abs(u.st.att - (u.anchor + 1.5 * (95 - u.anchor) / 3)) < 1e-9 && u.st.mid === u.base && u.st.def === u.base, u.st);
check('a 95 keeper lifts the defence (counting double of six), a 95 midfielder the midfield', Math.abs(u.gk.def - (u.anchor + 2 * (95 - u.anchor) / 6)) < 1e-9 && Math.abs(u.cm.mid - (u.anchor + (95 - u.anchor) / 3)) < 1e-9, [u.gk, u.cm]);
check('only a client who starts counts; a weaker one never drags a unit down; a player the save does not follow counts nothing', u.sub.att === u.base && u.weak.att === u.base && u.npc.att === u.base, [u.sub, u.weak, u.npc]);
check('the style: a dominant attack plays open (concedes more), a dominant defence plays safe (scores less)', u.oppVsSt > 0 && u.gkOwn < 0, u);
check('...mildly: the striker\'s extra goals outweigh what his open play concedes', u.stGap > 2 * u.oppVsSt, u);
check('national teams get the same units from their called-up stars and starters', /units\[u\[0\]\] \+= Math\.max\(0, pl\.ability - rep\) \* u\[1\]/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'js/intl-callups.js'), 'utf8')) && /League\.unitGap\(dx, dy\)/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'js/internationals.js'), 'utf8')));

// ---------------- the line-up: a 4-3-3 ----------------
// Until December 2026 the ten best outfielders started whatever their position: Arsenal fielded four or five
// wingers, and its striker shared his goals with all of them.
const xi = J(`var out = { shapes: {}, gk: 0, n: 0, fillerPos: 0, fillers: 0 }, G = League.SHAPE_GROUP;
    ['Arsenal', 'Fulham', 'Aston Villa'].forEach(function (cid) {
        var c0 = GameState.players.filter(function (p) { return p.clubId === cid && !p.agentId && p.position !== 'GK'; })[0]; Agency.signPlayer(c0, 8, 8, 4); __sqCacheWeek = -1;   // (a client there: the squad is then followed player by player)
        for (var i = 0; i < 200; i++) { var x = League.pickLineup(cid, 'PREM', true) || []; var c = {};
            x.filter(function (a) { return a.full; }).forEach(function (a) {
                if (a.pos === 'GK') { out.gk++; return; }
                var g = G[a.pos]; c[g] = (c[g] || 0) + 1;
                if (G[a.p.position] !== g) { out.fillers++; if (g) out.fillerPos++; } });
            var k = ['fb', 'cb', 'mid', 'wing', 'st'].map(function (g) { return c[g] || 0; }).join('-'); out.shapes[k] = (out.shapes[k] || 0) + 1; out.n++; } });
    return JSON.stringify(out);`);
check('every club lines up as a 4-3-3: two full-backs, two centre-backs, three midfielders, two wingers, one striker', Object.keys(xi.shapes).join() === '2-2-3-2-1' && xi.gk === xi.n, xi);
check('a man filling a gap plays a place of the shape, and the goals go by that place', xi.fillers > 0 && xi.fillers === xi.fillerPos && /posW\[a\.pos \|\| a\.p\.position\]/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'js/league.js'), 'utf8')), xi);

// the same striker at the same club, only his rating changed: 2000 home games each
const s = J(`var club = Clubs.allClubs.filter(function (c) { return c.country === 'England' && c.tier === 1; }).sort(function (a, b) { return Math.abs(a.reputation - 82) - Math.abs(b.reputation - 82); })[0];
    var opp = Clubs.allClubs.filter(function (c) { return c.division === club.division && c.id !== club.id; }).sort(function (a, b) { return Math.abs(a.reputation - (club.reputation - 6)) - Math.abs(b.reputation - (club.reputation - 6)); })[0];
    var p = GameState.players.filter(function (x) { return x.clubId === club.id && /ST|LW|RW|CAM/.test(x.position) && !x.agentId; }).sort(function (a, b) { return b.ability - a.ability; })[0];
    Agency.signPlayer(p, 8, 8, 4); p.squadRole = 'key'; p.styleRole = null; p.formTrait = 0; p._formVal = 0; p._formSeason = GameState.seasonStartYear;   // (ordinary form: this is about his rating)
    var per = function (ab) { p.ability = ab; __sqCacheWeek = -1; var g = 0, apps = 0;
        for (var i = 0; i < 2000; i++) { p.injury = null; p._suspended = 0; var r = League.playMatch(club.id, opp.id, club.division); var me = (r.homeAppear || []).find(function (x) { return x.p === p; }); if (me) { apps++; g += me.g; } }
        return g / Math.max(1, apps) * 38; };
    return JSON.stringify({ club: club.name + ' ' + club.reputation, pos: p.position, g70: per(70), g80: per(80), g95: per(95) });`);
// (measured 1.9-2.2 times; the old rule gave about 1.1)
check('same club, same role: a 95 now clearly outscores an 80 (at least 1.4 times), and an 80 a 70', s.g95 >= 1.4 * s.g80 && s.g80 > 1.1 * s.g70, s);

// a national team the same way: the share is against the team's level (its reputation)
check('national teams use it too', /goalShare\(p\.ability, rep\)/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'js/intl-callups.js'), 'utf8')));

// ---------------- form ----------------
// his form class nudges his share: e^(GOAL_FORM x form); before form a dominant share above GOAL_SHARE.knee is
// squeezed (not cut, so a 95 still outscores a 90), and form is what lifts the elite past it, up to GOAL_SHARE.ceiling.
const f = J(`var mk = function (t) { return { formTrait: t, _formVal: 0, _formSeason: GameState.seasonStartYear }; };
    var gen = mk(1.62), exc = mk(0.98), avg = mk(0), poor = mk(-0.3);
    var share = function (w, a) { var s = 0; w.forEach(function (v) { s += v; }); return w.get(a) / (s + 2); };
    var A = { p: gen }, B = { p: avg }, C = { p: avg }, base = function (x) { return x === A ? 10 : 1; };
    var held = cappedWeights([A, B, C], base, 2), lifted = cappedWeights([A, B, C], base, 2, formShare), roof = cappedWeights([A, B, C], base, 2, function (q) { return q === gen ? 3 : 1; });
    var even = cappedWeights([A, B, C], function () { return 1; }, 2);
    return JSON.stringify({ gen: formShare(gen), exc: formShare(exc), avg: formShare(avg), poor: formShare(poor), knee: GOAL_SHARE.knee, squeeze: GOAL_SHARE.squeeze, ceiling: GOAL_SHARE.ceiling,
        held: share(held, A), lifted: share(lifted, A), roof: share(roof, A), even: [even.get(A), even.get(B)] });`);
check('form share: a generational player (+1.62) about 1.76, a consistently excellent one (+0.98) about 1.41, an average one 1, a poor season under 1',
    Math.abs(f.gen - Math.exp(0.35 * 1.62)) < 1e-9 && Math.abs(f.exc - Math.exp(0.35 * 0.98)) < 1e-9 && f.avg === 1 && f.poor < 1, f);
// (A weighs 10 against 4: 71% of the goals unsqueezed)
check('before form a share above ' + Math.round(f.knee * 100) + '% is squeezed, not cut; nobody standing out is left as he is', Math.abs(f.held - (f.knee + (10 / 14 - f.knee) * f.squeeze)) < 1e-9 && f.even[0] === 1 && f.even[1] === 1, f);
check('...form lifts the elite past it, never past ' + Math.round(f.ceiling * 100) + '%', f.lifted > f.held && f.lifted <= f.ceiling + 1e-9 && Math.abs(f.roof - f.ceiling) < 1e-9, f);
check('the league, extra time and national teams all count it', (() => { const L = require('fs').readFileSync(require('path').join(__dirname, '..', 'js/league.js'), 'utf8'), I = require('fs').readFileSync(require('path').join(__dirname, '..', 'js/intl-callups.js'), 'utf8');
    return /cappedWeights\(appear, wG, ghostG, formShare\)/.test(L) && (L.match(/formShare\(a\.p\)/g) || []).length >= 3 && /cappedWeights\(appear, wG, ghosts \* 0\.45 \* ghostAb, formOf\)/.test(I); })());

// the same striker at the same club, only his form class changed
const g = J(`var club = Clubs.getClubById('Aston Villa'), opp = Clubs.getClubById('Fulham'); club.seasonDelta = 0; opp.seasonDelta = 0;
    var p = GameState.players.filter(function (x) { return x.clubId === club.id && /ST|LW|RW|CAM/.test(x.position) && !x.agentId; }).sort(function (a, b) { return (b.position === 'ST') - (a.position === 'ST') || b.ability - a.ability; })[0];
    if (!p.agentId) Agency.signPlayer(p, 8, 8, 4); p.position = 'ST'; p.squadRole = 'key'; p.styleRole = null; p.ability = 90;
    var per = function (t) { p.formTrait = t; p._formVal = 0; p._formSeason = GameState.seasonStartYear; __sqCacheWeek = -1; var g = 0, apps = 0;
        for (var i = 0; i < 1500; i++) { p.injury = null; p._suspended = 0; var r = League.playMatch(club.id, opp.id, club.division); var me = (r.homeAppear || []).find(function (x) { return x.p === p; }); if (me) { apps++; g += me.g; } }
        return g / Math.max(1, apps) * 38; };
    return JSON.stringify({ normal: per(0), excellent: per(0.98), generational: per(1.62) });`);
// (measured about 1.2 and 1.35 times over a season)
check('a generational striker clearly outscores the same man in ordinary form, a consistently excellent one sits between', g.generational >= 1.2 * g.normal && g.excellent > g.normal && g.generational > g.excellent, g);

// ---------------- what the elite do for their team ----------------
// a generational or consistently excellent client in the starting XI lifts his team's goals or cuts what it
// concedes, by the place he plays (League.FORM_IMPACT); two of them multiply
const e = J(`var mk = function (t, pos) { return { formTrait: t, _formVal: 0, _formSeason: GameState.seasonStartYear, position: pos, ability: 70, agentId: 'me' }; };
    var F = League.FORM_IMPACT, imp = function (list) { return League.formImpact(list); };
    var gk = mk(1.62, 'GK'), cb = mk(1.62, 'CB'), cm = mk(0.98, 'CM'), st = mk(1.62, 'ST'), lw = mk(0.98, 'LW'), avg = mk(0.05, 'ST');
    var near = function (a, b) { return Math.abs(a - b) < 1e-9; };
    var cls = [PlayerGen.formClass(mk(1.62)), PlayerGen.formClass(mk(0.98)), PlayerGen.formClass(mk(0.09)), PlayerGen.formClass(mk(-0.09))];
    var byPlace = near(imp([['ST', st]]).score, 1 + F.att.gen[0]) && imp([['ST', st]]).concede === 1 && near(imp([['LW', lw]]).score, 1 + F.att.exc[0])
        && near(imp([['CM', cm]]).score, 1 + F.mid.exc[0]) && near(imp([['CM', cm]]).concede, 1 - F.mid.exc[1])
        && near(imp([['CB', cb]]).concede, 1 - F.def.gen[1]) && imp([['CB', cb]]).score === 1 && near(imp([['GK', gk]]).concede, 1 - F.gk.gen[1]);
    var both = near(imp([['GK', gk], ['CB', cb]]).concede, (1 - F.gk.gen[1]) * (1 - F.def.gen[1])), none = imp([['ST', avg]]);
    Clubs.getClubById('Fulham').seasonDelta = 0; Clubs.getClubById('Arsenal').seasonDelta = 0;
    var U = League.units('Fulham', [{ p: gk, full: true, pos: 'GK' }], 0), Usub = League.units('Fulham', [{ p: gk, full: false, pos: 'GK' }], 0);
    var Unpc = League.units('Fulham', [{ p: { formTrait: 1.62, _formVal: 0, _formSeason: GameState.seasonStartYear, position: 'GK', ability: 70, agentId: null }, full: true, pos: 'GK' }], 0);
    var V = League.units('Arsenal', null, 0), plain = Math.max(0.2, 1.3 + League.unitGap(V, U) / 22);
    return JSON.stringify({ cls: cls, byPlace: byPlace, both: both, none: none, U: [U.score, U.concede], sub: Usub.concede, npc: Unpc.concede, against: near(League.lambda(V, U), plain * (1 - F.gk.gen[1])), own: near(League.lambda(U, V), Math.max(0.2, 1.3 + League.unitGap(U, V) / 22)) });`);
check('the game tells the classes apart: generational, consistently excellent, everyone else', e.cls.join() === 'gen,exc,,' , e.cls);
check('by the place he plays: striker and wingers score, midfielders both, defenders and the keeper defend', e.byPlace, e);
check('two of them multiply; an ordinary player changes nothing', e.both && e.none.score === 1 && e.none.concede === 1, e);
check('in a match: only a client in the starting XI counts, and it cuts what the other side scores, not his own side\'s goals', e.U[1] < 1 && e.sub === 1 && e.npc === 1 && e.against && e.own, e);
check('national teams count their elite stars and starters the same way', (() => { const I = require('fs').readFileSync(require('path').join(__dirname, '..', 'js/intl-callups.js'), 'utf8'), N = require('fs').readFileSync(require('path').join(__dirname, '..', 'js/internationals.js'), 'utf8');
    return /League\.formImpact\(list\.filter/.test(I) && /\* \(dx\.score \|\| 1\) \* \(dy\.concede \|\| 1\)/.test(N); })());

// ---------------- form in the match rating (22 December 2026) ----------------
// The elite already rate higher through what they do (a bigger share of the goals, a lift for their team), so the
// rating keeps his season swing in full and only part of his class lift: keepers and defenders 0.45, midfield 0.40,
// attack 0.35 (FORM_RATING_SHARE). The goal share still reads the whole of his form.
const fr = J(`var mk = function (t, pos, sw) { return { formTrait: t, _formVal: sw, _formSeason: GameState.seasonStartYear, position: pos }; };
    var near = function (a, b) { return Math.abs(a - b) < 1e-9; };
    var st = mk(1.62, 'ST', 0.2), gk = mk(0.98, 'GK', -0.1), cm = mk(1.62, 'CM', 0), lw = mk(0.05, 'LW', 0.7);
    return JSON.stringify({ st: near(formRatingOf(st), 0.2 + 0.35 * 1.62), gk: near(formRatingOf(gk), -0.1 + 0.45 * 0.98), cm: near(formRatingOf(cm), 0.40 * 1.62),
        swing: near(formRatingOf(lw), 0.7 + 0.35 * 0.05), share: near(formShare(st), Math.exp(GOAL_FORM * (1.62 + 0.2))) });`);
fr.both = /rating \+= formRatingOf\(p\)/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'js/intl-callups.js'), 'utf8'));
check('the rating keeps his season swing and part of his class lift (attack 0.35, midfield 0.40, keepers and defenders 0.45)', fr.st && fr.gk && fr.cm && fr.swing, fr);
check('...his share of the goals still reads the whole of his form, and international matches rate the same way', fr.share && fr.both, fr);
// a striker five above a top club, his season swing held at 0, 10 league seasons per class in real fixtures
// (measured on 22 Dec 2026: normal ~7.5, excellent ~7.9, generational ~8.3; the whole lift gave 8.5 and 9.2)
const fx = J(`var club = Clubs.allClubs.filter(function (c) { return c.country === 'England' && c.tier === 1; }).sort(function (a, b) { return b.reputation - a.reputation; })[0];
    var opps = Clubs.getClubsByDivision(club.division).filter(function (c) { return c.id !== club.id; });
    Clubs.getClubsByDivision(club.division).forEach(function (c) { c.seasonDelta = 0; });
    var p = GameState.players.filter(function (x) { return x.clubId === club.id && !x.agentId && x.position !== 'GK'; }).sort(function (a, b) { return b.ability - a.ability; })[0];
    p.position = 'ST'; Agency.signPlayer(p, 8, 8, 4); p.styleRole = null; p.ability = club.reputation + 5;
    var avg = function (t) { p.formTrait = t; p._recent = []; __sqCacheWeek = -1; var rs = 0, n = 0;
        for (var s = 0; s < 10; s++) { p._formVal = 0; p._formSeason = GameState.seasonStartYear;
            opps.forEach(function (o) { [[club.id, o.id], [o.id, club.id]].forEach(function (pair) {
                p.injury = null; p._suspended = 0; p.squadRole = 'key';
                var r = League.playMatch(pair[0], pair[1], club.division, true), me = ((pair[0] === club.id ? r.homeAppear : r.awayAppear) || []).find(function (x) { return x.p === p; });
                if (me) { rs += me.rating; n++; } }); });
            GameState.agency.talkProposals = []; GameState.agency.pendingScenes = []; }
        return rs / n; };
    var out = { club: club.name + ' ' + club.reputation, normal: avg(0), exc: avg(0.98), gen: avg(1.62) };
    p.agentId = null; __sqCacheWeek = -1; return JSON.stringify(out);`);
check('a consistently excellent striker five above a top club averages under 8.15 (the whole lift gave ~8.5)', fx.exc < 8.15, fx);
check('...still clearly above a normal one (+0.2 to +0.75), and a generational one above him again, under 8.65 (was ~9.2)',
    fx.exc - fx.normal >= 0.2 && fx.exc - fx.normal <= 0.75 && fx.gen - fx.exc >= 0.15 && fx.gen - fx.exc <= 0.65 && fx.gen < 8.65, fx);

console.log(failed ? '\nFAILED' : '\nAll goal-share checks passed.');
process.exit(failed ? 1 : 0);
