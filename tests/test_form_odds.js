// The rarer form classes (December 2026): generational 1 in 200 of the highest potentials (was 1 in 100),
// consistently excellent 1 in 65 (was 1 in 40). Players who already exist keep what they were dealt: the
// anonymous squads are not saved but dealt again from the seed on every load, so a save begun before the
// change (no formOdds in it) deals them with the old odds. Only players made from now on get the new ones.
const page = require('./mini-dom').open(), { run } = page;
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 600) : '')); if (!c) failed = true; };
const J = s => JSON.parse(run(s));

run(`Storage.saveGame = function () {}; Clubs.init(); GameState.startNewGame('England', 'Mercer Sports', 'Alex Mercer', null, 'other'); I18n.locale = 'en'; Prefs.set('walkthroughDone', true);`);

const r = J(`var snap = JSON.parse(JSON.stringify(GameState._snapshot()));
    var fresh = GameState.formOdds;
    // the anonymous squads as a load deals them: who they are, and their form traits
    var world = function () { var bg = GameState.players.filter(function (p) { return !isPersistedPlayer(p); });
        return { who: bg.map(function (p) { return p.clubId + '|' + p.name + '|' + p.age + '|' + p.ability + '|' + p.position; }).join(';'),
                 traits: bg.map(function (p) { return p.formTrait; }), gen: bg.filter(function (p) { return PlayerGen.formClass(p) === 'gen'; }).length,
                 exc: bg.filter(function (p) { return PlayerGen.formClass(p) === 'exc'; }).length, n: bg.length }; };
    var seen = [], real = PlayerGen.formTraitRoll;
    PlayerGen.formTraitRoll = function (pot) { seen.push(PlayerGen._oddsV1); return real.call(PlayerGen, pot); };
    var load = function (odds) { var d = JSON.parse(JSON.stringify(snap)); if (odds) d.formOdds = odds; else delete d.formOdds; GameState._applySaved(d); return world(); };
    seen = []; var old1 = load(null), oldOdds = GameState.formOdds, seenOld = seen.slice(), flagAfter = PlayerGen._oddsV1;
    var old2 = load(null);
    seen = []; var now = load(2), seenNew = seen.slice(), newOdds = GameState.formOdds;
    PlayerGen.formTraitRoll = real;
    var same = function (a, b) { return a.length === b.length && a.every(function (x, i) { return x === b[i]; }); };
    return JSON.stringify({ fresh: fresh, savedOdds: snap.formOdds, oldOdds: oldOdds, newOdds: newOdds, n: old1.n,
        oldAllV1: seenOld.length > 0 && seenOld.every(Boolean), newNoV1: seenNew.length > 0 && !seenNew.some(Boolean), flagAfter: flagAfter,
        oldStable: same(old1.traits, old2.traits), samePeople: old1.who === now.who && old1.who === old2.who,
        oldGen: old1.gen, oldExc: old1.exc, newGen: now.gen, newExc: now.exc });`);
check('a new game uses the rarer odds and saves that it does', r.fresh === 2 && r.savedOdds === 2, r);
check('a save from before (no formOdds) is read as the old odds', r.oldOdds === 1 && r.newOdds === 2, r);
check('...and deals its anonymous squads with the old odds, every one of them; nothing made later does', r.oldAllV1 && r.newNoV1 && r.flagAfter === false, r);
check('...the same traits on every load', r.oldStable, r);
check('the same people either way (as many draws under both odds): only who is generational or excellent can differ', r.samePeople && r.n > 10000, r);
// (a world of ~14,000: the old odds made about 360 consistently excellent, the new about 220)
check('the old odds made more of both than the new', r.oldExc > r.newExc && r.oldGen >= r.newGen, r);

// the odds themselves, with the draw that decides (Rng stubbed): 0.007 was generational, is not any more
const o = J(`var real = Rng.next, out = {};
    var roll = function (v1, first, second) { var q = [first, second, 0.5, 0.5, 0.5]; var i = 0; Rng.next = function () { return q[i++ % q.length]; }; PlayerGen._oddsV1 = v1; try { return PlayerGen.formClass({ formTrait: PlayerGen.formTraitRoll(95) }); } finally { PlayerGen._oddsV1 = false; Rng.next = real; } };
    out.oldGen = roll(true, 0.007, 0.9); out.newGen = roll(false, 0.007, 0.9); out.bothGen = [roll(true, 0.004, 0.9), roll(false, 0.004, 0.9)];
    out.oldExc = roll(true, 0.5, 0.02); out.newExc = roll(false, 0.5, 0.02); out.bothExc = [roll(true, 0.5, 0.01), roll(false, 0.5, 0.01)];
    return JSON.stringify(out);`);
check('a roll of 0.007 made a generational one under the old odds (1 in 100), not under the new (1 in 200); 0.004 does under both', o.oldGen === 'gen' && o.newGen !== 'gen' && o.bothGen.join() === 'gen,gen', o);
check('a roll of 0.02 made a consistently excellent one under the old odds (1 in 40), not under the new (1 in 65); 0.01 does under both', o.oldExc === 'exc' && o.newExc === null && o.bothExc.join() === 'exc,exc', o);

// a talent a scout finds: his class from his REAL potential (it used to read a throwaway one, so weaker scouts never
// found a generational one and those found could be potential 66). 1 in 65 of the 85+ finds; excellent 1 in 40 of all.
const s = J(`var club = Clubs.getClubById('Fulham'), N = 60000, out = { low: 0, lowExc: 0, nLow: 0, hi: 0, hiExc: 0, nHi: 0, minGenPot: 99 };
    for (var i = 0; i < N; i++) { var hi = i % 2 === 0, pot = hi ? 85 + (i % 15) : 40 + (i % 45);
        var p = PlayerGen.makeProspect(club, { ability: Math.min(pot, 30), potential: pot, age: 17 }), c = PlayerGen.formClass(p);
        if (hi) { out.nHi++; if (c === 'gen') { out.hi++; out.minGenPot = Math.min(out.minGenPot, p.potential); } if (c === 'exc') out.hiExc++; }
        else { out.nLow++; if (c === 'gen') out.low++; if (c === 'exc') out.lowExc++; } }
    return JSON.stringify(out);`);
check('a scouted talent below potential 85 is never generational', s.low === 0, s);
check('...one with 85+ is, about 1 in 65 of them', s.hi / s.nHi > 1 / 95 && s.hi / s.nHi < 1 / 45 && s.minGenPot >= 85, s);
check('...and about 1 in 40 of every find is consistently excellent', s.lowExc / s.nLow > 1 / 52 && s.lowExc / s.nLow < 1 / 31 && s.hiExc / s.nHi > 1 / 52 && s.hiExc / s.nHi < 1 / 31, s);

console.log(failed ? '\nFAILED' : '\nAll form-odds checks passed.');
process.exit(failed ? 1 : 0);
