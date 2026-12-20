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
    Agency.signPlayer(p, 8, 8, 4); p.squadRole = 'key'; p.styleRole = null;
    var per = function (ab) { p.ability = ab; __sqCacheWeek = -1; var g = 0, apps = 0;
        for (var i = 0; i < 2000; i++) { p.injury = null; p._suspended = 0; var r = League.playMatch(club.id, opp.id, club.division); var me = (r.homeAppear || []).find(function (x) { return x.p === p; }); if (me) { apps++; g += me.g; } }
        return g / Math.max(1, apps) * 38; };
    return JSON.stringify({ club: club.name + ' ' + club.reputation, pos: p.position, g70: per(70), g80: per(80), g95: per(95) });`);
// (measured 1.9-2.2 times; the old rule gave about 1.1)
check('same club, same role: a 95 now clearly outscores an 80 (at least 1.4 times), and an 80 a 70', s.g95 >= 1.4 * s.g80 && s.g80 > 1.1 * s.g70, s);

// a national team the same way: the share is against the team's level (its reputation)
check('national teams use it too', /goalShare\(p\.ability, rep\)/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'js/intl-callups.js'), 'utf8')));

console.log(failed ? '\nFAILED' : '\nAll goal-share checks passed.');
process.exit(failed ? 1 : 0);
