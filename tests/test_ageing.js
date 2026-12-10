// Ageing (Dec 2026): how a player's ability fades and when he stops. Numbers live in AGEING (js/players.js).
//   - four ageing groups: keepers, the spine (CB, CDM, CM, ST), the attacking midfielder, wide players
//   - decline speed depends on his age, playing time, morale, form and personality
//   - an injury no longer pauses it, and a long one takes points off for good
//   - the retirement age depends on the position and really spreads (SD 1.553)
//   - the farewell: +3 reputation only at the closest bond, +1 one tier below
//   - a save from before the change is brought across
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
function boot() {
    const errors = [], els = {};
    const mkEl = id => els[id] || (els[id] = { id, innerHTML: '', style: {}, scrollTop: 0, scrollHeight: 0, classList: { add() {}, remove() {}, toggle() {} }, querySelectorAll: () => [], addEventListener() {}, appendChild() {} });
    const sb = {
        console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(x => x && x.stack ? x.stack : String(x)).join(' ').slice(0, 400)) },
        setTimeout: fn => { fn(); return 0; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Math, Date, JSON,
        indexedDB: undefined, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
        document: { addEventListener() {}, getElementById: mkEl, createElement: () => ({ style: {}, textContent: '' }), querySelector: () => null, querySelectorAll: () => [], head: { appendChild() {} }, body: { appendChild() {} }, documentElement: { style: {}, setAttribute() {} } },
        addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
    };
    sb.window = sb;
    sb.Router = { register() {}, link: (a, b) => `#${a}/${b}`, refresh() {}, go() {}, sheet() {}, result() {}, closeSheet() {}, modal() {}, closeModal() {}, isFreshNav: false };
    vm.createContext(sb);
    for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
    for (const f of ['i18n-en.js', 'shim.js']) vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
    const run = c => vm.runInContext('(function(){' + c + '})()', sb);
    return { run, J: c => JSON.parse(run(c)), errors };
}
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); if (!c) failed = true; };
const near = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 1e-6 : tol);

const { run, J, errors } = boot();
run(`Rng.seed(1553); Clubs.init(); GameState.startNewGame('Netherlands', 'Testers', 'Alex Mercer'); GameState.save = function () {};
    globalThis.CLUB = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1 && c.reputation >= 60 && c.reputation <= 70; });
    // a veteran at ability 80: past his peak, with a set decline age and everything else neutral
    globalThis.vet = function (pos, age, declineAge) {
        var p = PlayerGen.makePlayer(CLUB, { ability: 80, age: age, position: pos });
        p.potential = 80; p.peakAge = 27; p.declineAge = declineAge; p.stats = {}; p._dev = 0; p.injury = null;
        p.morale = { club: 70, time: 70, wage: 70, agent: 70 };
        return p;
    };
    // exactly what one season (47 ticks) takes off, whole points and the fraction still owed
    globalThis.seasonLoss = function (p, apps) {
        var a0 = p.ability, d0 = p._dev || 0;
        for (var w = 0; w < 47; w++) PlayerDev.weeklyTick(p, apps);
        return +((a0 - p.ability) + (d0 - p._dev)).toFixed(4);
    };
    globalThis.rated = function (p, apps, avg) { var c = statBucket(p, GameState.seasonStartYear, CLUB.id, false, false, CLUB.division); c.apps += apps; c.ratingSum += apps * avg; return p; };
`);

// ---- 1. the groups ---------------------------------------------------------------------------
console.log('-- groups --');
const peaks = J(`var o = {}; POS_LIST.forEach(function (pos) { var lo = 99, hi = 0; for (var i = 0; i < 600; i++) { var a = PlayerGen.peakAgeFor(pos); lo = Math.min(lo, a); hi = Math.max(hi, a); } o[pos] = [lo, hi]; }); return JSON.stringify(o);`);
check('keepers peak at 30 to 34', peaks.GK.join() === '30,34', peaks.GK);
check('the spine peaks at 28 to 31, and the striker is part of it', ['CB', 'CDM', 'CM', 'ST'].every(k => peaks[k].join() === '28,31'), peaks);
check('the attacking midfielder peaks at 27 to 30, a year later than the wide players', peaks.CAM.join() === '27,30', peaks.CAM);
check('full-backs and wingers peak at 26 to 29', ['LB', 'RB', 'LW', 'RW'].every(k => peaks[k].join() === '26,29'), peaks);
const rates = J(`var o = {}; POS_LIST.forEach(function (pos) { o[pos] = PlayerDev.declineFactors(vet(pos, 34, 31), 1).perYear; }); return JSON.stringify(o);`);
check('the bare rate: keeper < spine < attacking midfielder < wide', rates.GK < rates.CB && rates.CB < rates.CAM && rates.CAM < rates.LB, rates);
check('the striker fades at the rate of the centre-back and the central midfielders', rates.ST === rates.CB && rates.ST === rates.CM && rates.ST === rates.CDM, rates);
check('both full-backs and both wingers share one rate', rates.LB === rates.RB && rates.LB === rates.LW && rates.LB === rates.RW, rates);
check('every position belongs to a group', run(`return POS_LIST.every(function (pos) { return !!AGE_GROUP[pos] && AGEING.PER_YEAR[AGE_GROUP[pos]] > 0 && AGEING.RETIRE_MEAN[pos] > 0; });`) === true);

// ---- 2. age ----------------------------------------------------------------------------------
console.log('\n-- age --');
const ages = J(`return JSON.stringify([PlayerDev.ageFactor(25), PlayerDev.ageFactor(30), PlayerDev.ageFactor(33), PlayerDev.ageFactor(38), PlayerDev.ageFactor(45)]);`);
check('the age factor is 1 at 33, below it for a younger player and above it for an older one', near(ages[2], 1) && near(ages[1], 0.79) && near(ages[3], 1.35), ages);
check('and it stays within its range at both ends', near(ages[0], 0.7) && near(ages[4], 1.6), ages);
const firstYear = J(`return JSON.stringify([seasonLoss(vet('CM', 30, 29), 1), seasonLoss(vet('CM', 34, 33), 1), seasonLoss(vet('CM', 38, 37), 1)]);`);
check('a first year of decline costs more at 38 than at 34, and more at 34 than at 30', firstYear[0] < firstYear[1] && firstYear[1] < firstYear[2], firstYear);
const yearsPast = J(`return JSON.stringify([PlayerDev.declineFactors(vet('CM', 34, 33), 1).years, PlayerDev.declineFactors(vet('CM', 34, 30), 1).years]);`);
check('at the same age, the one who has been declining for longer loses more', yearsPast[0] < yearsPast[1] && near(yearsPast[0], 1.08) && near(yearsPast[1], 1.32), yearsPast);
check('nobody loses anything before he is past his decline age', run(`var p = vet('LB', 33, 33); return seasonLoss(p, 0);`) === 0);
check('ability never falls below 20', run(`var p = vet('LB', 40, 30); p.ability = 21; p.potential = 21; for (var i = 0; i < 400; i++) PlayerDev.weeklyTick(p, 0); return p.ability;`) === 20);

// ---- 3. playing time --------------------------------------------------------------------------
console.log('\n-- playing time --');
const use = J(`return JSON.stringify([seasonLoss(vet('CM', 34, 31), 1), seasonLoss(vet('CM', 34, 31), 0.5), seasonLoss(vet('CM', 34, 31), 0), seasonLoss(vet('CM', 34, 31), 2)]);`);
check('a season of playing costs less than a season of sitting', use[0] < use[2], use);
check('coming off the bench sits in between', use[0] < use[1] && use[1] < use[2], use);
check('two matches in a week count no more than one', use[3] === use[0], use);
check('the size: sitting costs 1.3 / 0.75 of what playing does', near(use[2] / use[0], 1.3 / 0.75, 0.001), use[2] / use[0]);

// ---- 4. injuries no longer pause it -----------------------------------------------------------
console.log('\n-- injured weeks --');
const hurt = J(`var a = vet('CM', 34, 31); a.injury = { id: 'acl', weeksOut: 30, total: 30 }; var b = vet('CM', 34, 31);
    return JSON.stringify([seasonLoss(a, 0), seasonLoss(b, 0), seasonLoss(vet('CM', 34, 31), 1)]);`);
check('an injured veteran keeps declining', hurt[0] > 0, hurt);
check('faster than one who merely sits, and far faster than one who plays', hurt[0] > hurt[1] && hurt[0] > hurt[2] * 1.9, hurt);
check('a young player still does not develop while he is injured', run(`
    var p = PlayerGen.makePlayer(CLUB, { ability: 60, age: 20, position: 'CM' }); p.potential = 85; p.peakAge = 28;
    p.injury = { id: 'acl', weeksOut: 30, total: 30 }; var a0 = p.ability, d0 = p._dev || 0, sum = 0;
    for (var w = 0; w < 47; w++) sum += PlayerDev.weeklyTick(p, 0);
    return sum === 0 && p.ability === a0 && (p._dev || 0) === d0;`) === true);

// ---- 5. morale, form, personality -------------------------------------------------------------
console.log('\n-- morale, form, personality --');
const mor = J(`var hi = vet('CM', 34, 31), lo = vet('CM', 34, 31), mid = vet('CM', 34, 31);
    hi.morale = { club: 90, time: 90, wage: 90, agent: 90 }; lo.morale = { club: 40, time: 40, wage: 40, agent: 40 };
    return JSON.stringify([PlayerDev.declineFactors(hi, 1).morale, PlayerDev.declineFactors(mid, 1).morale, PlayerDev.declineFactors(lo, 1).morale, seasonLoss(hi, 1), seasonLoss(lo, 1)]);`);
check('a content player (70) is the neutral case', near(mor[1], 1), mor);
check('a happy one fades slower, an unhappy one faster', near(mor[0], 0.86) && near(mor[2], 1.21) && mor[3] < mor[4], mor);
check('morale stays within its range', run(`var a = vet('CM', 34, 31), b = vet('CM', 34, 31); a.morale = { club: 100, time: 100, wage: 100, agent: 100 }; b.morale = { club: 0, time: 0, wage: 0, agent: 0 };
    return PlayerDev.declineFactors(a, 1).morale + ',' + PlayerDev.declineFactors(b, 1).morale;`) === '0.85,1.25');
const form = J(`var good = rated(vet('CM', 34, 31), 20, 7.2), bad = rated(vet('CM', 34, 31), 20, 6.2), avg = rated(vet('CM', 34, 31), 20, FORM_PIVOT), few = rated(vet('CM', 34, 31), 3, 5.0);
    return JSON.stringify([PlayerDev.declineFactors(good, 1).form, PlayerDev.declineFactors(avg, 1).form, PlayerDev.declineFactors(bad, 1).form, PlayerDev.declineFactors(few, 1).form, seasonLoss(good, 1), seasonLoss(bad, 1)]);`);
check('an average season is the neutral case', near(form[1], 1), form);
check('a strong season slows the decline, a poor one speeds it', near(form[0], 0.8) && near(form[2], 1.2) && form[4] < form[5], form);
check('a handful of matches is not a season: under four appearances form does not count', form[3] === 1, form);
const pers = J(`function withP(prim, sec) { var p = vet('CM', 34, 31); p.personality = { primary: prim, secondary: sec, revP: false, revS: false }; return p; }
    return JSON.stringify([PlayerDev.declineFactors(withP('professional', 'loyal'), 1).trait, PlayerDev.declineFactors(withP('showman', 'loyal'), 1).trait,
        PlayerDev.declineFactors(withP('homebody', 'loyal'), 1).trait, PlayerDev.declineFactors(withP('loyal', 'professional'), 1).trait,
        PlayerDev.declineFactors(vet('CM', 34, 31), 1).trait, seasonLoss(withP('professional', 'loyal'), 1), seasonLoss(withP('showman', 'loyal'), 1)]);`);
check('a professional looks after himself: 10% slower', near(pers[0], 0.9), pers);
check('a showman lives a little too well: 10% faster', near(pers[1], 1.1), pers);
check('the other poles leave it alone, and so does having no personality yet', pers[2] === 1 && pers[4] === 1, pers);
check('a secondary pole counts for 60%', near(pers[3], 0.94), pers);
check('and it shows in the season', pers[5] < pers[6], pers);
check('the trait is read from the one table', run(`return JSON.stringify(PERSONALITY_EFFECTS.declineSpeed);`) === '{"professional":-0.1,"showman":0.1}');
const tot = J(`var p = rated(vet('LB', 35, 31), 20, 6.2); p.morale = { club: 40, time: 40, wage: 40, agent: 40 }; var f = PlayerDev.declineFactors(p, 0);
    return JSON.stringify([f.total, f.perYear * f.years * f.age * f.use * f.morale * f.form * f.trait]);`);
check('the factors multiply into one weekly figure', near(tot[0], tot[1]) && tot[0] > 0, tot);

// ---- 6. a long injury leaves its mark ----------------------------------------------------------
console.log('\n-- injury setback --');
const sb1 = J(`var E = _INJ_BY_ID, out = {};
    var d = vet('CM', 34, 31); out.decliner = PlayerDev.injurySetback(d, E.acl, 40); out.declinerOwed = +d._dev.toFixed(3); out.declinerAbility = d.ability;
    var pl = vet('CM', 30, 33); pl.peakAge = 28; out.plateau = PlayerDev.injurySetback(pl, E.acl, 40); out.plateauOwed = +pl._dev.toFixed(3);
    var y = PlayerGen.makePlayer(CLUB, { ability: 60, age: 24, position: 'CM' }); y.peakAge = 28; y.declineAge = 32; var yd = y._dev; out.young = PlayerDev.injurySetback(y, E.acl, 40); out.youngSame = y._dev === yd && y.ability === 60;
    out.short = PlayerDev.injurySetback(vet('CM', 34, 31), E.acl, 7);
    var ill = Object.keys(E).map(function (k) { return E[k]; }).filter(function (e) { return ['Bruise', 'Illness', 'Head'].indexOf(e.category) >= 0; });
    out.soft = ill.length + ':' + ill.map(function (e) { var p = vet('CM', 34, 31); PlayerDev.injurySetback(p, e, 40); return p.ability === 80 && p._dev === 0 ? 0 : 1; }).join('');
    out.achilles = PlayerDev.injurySetback(vet('CM', 34, 31), E.achilles, 40); out.fracture = PlayerDev.injurySetback(vet('CM', 34, 31), E.fracture, 40);
    out.old = PlayerDev.injurySetback(vet('CM', 38, 31), E.acl, 40); out.unknown = PlayerDev.injurySetback(vet('CM', 34, 31), null, 40);
    return JSON.stringify(out);`);
check('a cruciate ligament at 34 costs a declining player 3 points (40 weeks x 0.08 x 1.07 = 3.42)', sb1.decliner === 3 && sb1.declinerAbility === 77 && near(sb1.declinerOwed, -0.424, 0.002), sb1);
check('a player still at his peak takes half (1.26: one point now, the rest owed)', sb1.plateau === 1 && near(sb1.plateauOwed, -0.264, 0.002), sb1);
check('a player who is still growing loses nothing', sb1.young === 0 && sb1.youngSame === true, sb1);
check('under eight weeks out nothing is lost', sb1.short === 0, sb1);
check('bruises, illness and head injuries never cost ability, however long', /^[1-9]\d*:0+$/.test(sb1.soft), sb1.soft);
check('the kind of injury matters: an Achilles tendon costs more than a ligament, a broken bone less', sb1.achilles > sb1.decliner && sb1.fracture < sb1.decliner, sb1);
check('and so does his age: the same injury costs more at 38', sb1.old > sb1.decliner, sb1);
check('an injury the table does not know costs nothing', sb1.unknown === 0, sb1);
check('every structural category has a rate, and no other does', run(`return Object.keys(AGEING.SETBACK_PER_WEEK).sort().join();`) === 'Bone,Cartilage,Joint,Ligament,Muscle,Tendon');
const rec = J(`function client(age, declineAge) { var p = vet('CM', age, declineAge); p.agentId = 'me'; p.everClient = true; p.knownToAgent = true; GameState.players.push(p); return p; }
    function recover(p, id, weeksAgo) { p.injury = { id: id, type: _INJ_BY_ID[id].name, weeksOut: 0, total: 40, startAbs: GameState.absWeek() - weeksAgo }; var n0 = GameState.inbox.length; Agency.recoverInjury(p);
        var m = GameState.inbox.filter(function (x) { return x.playerId === p.id && x.cat === 'injury'; }).pop(); return { ability: p.ability, injury: p.injury, body: m ? m.body : '', points: (p.history && p.history.ability || []).length }; }
    var a = client(34, 31), b = client(34, 31), c = client(34, 31);
    return JSON.stringify({ full: recover(a, 'acl', 40), treated: recover(b, 'acl', 20), knock: recover(c, 'ham1', 2) });`);
check('coming back from a full 40-week lay-off, a client is 3 points down and fit', rec.full.ability === 77 && rec.full.injury === null, rec.full);
check('the mail that says he is fit says what it cost', /left its mark: his OVR is down by 3\./.test(rec.full.body), rec.full.body);
check('the drop is on his ability graph', rec.full.points >= 1, rec.full);
check('treatment that halves the lay-off halves the cost (20 weeks: 1 point)', rec.treated.ability === 79 && /down by 1\./.test(rec.treated.body), rec.treated);
check('a short strain costs nothing and the mail says nothing about it', rec.knock.ability === 80 && !/left its mark/.test(rec.knock.body) && /recovered/.test(rec.knock.body), rec.knock);
const packs = J(`var o = {}; ['en', 'de', 'es', 'fr', 'it', 'nl', 'pt'].forEach(function (l) { o[l] = I18n.packs[l] && I18n.packs[l]['ag.injury.setback']; }); return JSON.stringify(o);`);
check('the line exists in all seven languages, each with the number', Object.keys(packs).length === 7 && Object.values(packs).every(s => typeof s === 'string' && s.includes('{n}')), packs);
check('and each language has its own wording', new Set(Object.values(packs)).size === 7, packs);

// ---- 7. retirement age ------------------------------------------------------------------------
console.log('\n-- retirement age --');
const ret = J(`var o = {}; POS_LIST.forEach(function (pos) { var a = []; for (var i = 0; i < 6000; i++) a.push(PlayerGen.retireAgeFor(pos));
        var m = a.reduce(function (x, y) { return x + y; }, 0) / a.length, v = a.reduce(function (x, y) { return x + (y - m) * (y - m); }, 0) / a.length;
        o[pos] = { mean: +m.toFixed(2), sd: +Math.sqrt(v).toFixed(2), min: Math.min.apply(null, a), max: Math.max.apply(null, a), kinds: Object.keys(a.reduce(function (h, x) { h[x] = 1; return h; }, {})).length }; });
    return JSON.stringify(o);`);
const M = k => ret[k].mean;
check('keepers stop last (about 39)', near(M('GK'), 39, 0.15) && M('GK') > M('CB') + 0.6, ret.GK);
check('then centre-backs and defensive midfielders (about 38)', near(M('CB'), 38, 0.15) && near(M('CDM'), 38, 0.15) && M('CB') > M('CM') + 0.6, [ret.CB, ret.CDM]);
check('then central midfielders and strikers (about 37)', near(M('CM'), 37, 0.15) && near(M('ST'), 37, 0.15) && M('ST') > M('CAM') + 0.6, [ret.CM, ret.ST]);
check('then the attacking midfielder (about 36)', near(M('CAM'), 36, 0.15) && M('CAM') > M('LB') + 0.6, ret.CAM);
check('full-backs and wingers go first (about 35)', ['LB', 'RB', 'LW', 'RW'].every(k => near(M(k), 35, 0.15)), [ret.LB, ret.RB, ret.LW, ret.RW]);
check('the spread is the real thing now: a standard deviation near 1.553 (it was about 0.5)', Object.values(ret).every(r => r.sd > 1.4 && r.sd < 1.68), Object.values(ret).map(r => r.sd));
check('eight different ages occur for every position (it was three)', Object.values(ret).every(r => r.kinds === 8), Object.values(ret).map(r => r.kinds));
check('never more than 3 years under or 4 over the position\'s average', run(`return POS_LIST.every(function (pos) { var m = AGEING.RETIRE_MEAN[pos]; for (var i = 0; i < 3000; i++) { var a = PlayerGen.retireAgeFor(pos); if (a < m - 3 || a > m + 4) return false; } return true; });`) === true);
check('a new player gets his retirement age from his position', run(`
    for (var i = 0; i < 400; i++) { var g = PlayerGen.makePlayer(CLUB, { ability: 70, age: 25, position: 'GK' }), w = PlayerGen.makePlayer(CLUB, { ability: 70, age: 25, position: 'RW' });
        if (g.retireAge < 36 || g.retireAge > 43 || w.retireAge < 32 || w.retireAge > 39) return false; }
    return true;`) === true);
check('the roll takes exactly three draws, as the old one did (the background squads are dealt from the seed)', run(`
    var n = 0, orig = Rng.next, worst = 3;
    Rng.next = function () { n++; return orig.apply(Rng, arguments); };
    try { for (var i = 0; i < 200; i++) { n = 0; PlayerGen.retireAgeFor(POS_LIST[i % POS_LIST.length]); if (n !== 3) worst = n; } } finally { Rng.next = orig; }
    return worst;`) === 3);
check('the same seed still deals the same player', run(`
    var a = Rng.withSeed(4242, function () { return PlayerGen.makePlayer(CLUB, { ability: 70, age: 25, position: 'ST' }); });
    var b = Rng.withSeed(4242, function () { return PlayerGen.makePlayer(CLUB, { ability: 70, age: 25, position: 'ST' }); });
    return a.name === b.name && a.retireAge === b.retireAge && a.peakAge === b.peakAge && a.declineAge === b.declineAge && a.birthWeek === b.birthWeek;`) === true);

// ---- 8. the farewell ---------------------------------------------------------------------------
console.log('\n-- farewell reputation --');
const fw = J(`var BASE = Agency.repLimit() - 10;   // well under the limit, so nothing spills into Prestige
    function bye(bond) { var p = vet('CM', 37, 31); p.agentId = 'me'; p.everClient = true; p.bond = bond; GameState.agency.reputation = BASE;
        var r1 = Dialogue.resolveFarewell(p, 'career'), mid = GameState.agency.reputation, r2 = Dialogue.resolveFarewell(p, 'personal');
        return { gain: +(mid - BASE).toFixed(2), again: +(GameState.agency.reputation - mid).toFixed(2), note: r1.note || '', note2: r2.note || '', ok: r1.ok && r2.ok }; }
    return JSON.stringify({ family: bye(75), top: bye(100), confidant: bye(74), confidantLow: bye(50), trusted: bye(49), business: bye(5) });`);
check('the closest bond (Family, 75 and up) pays +3', fw.family.gain === 3 && fw.top.gain === 3, fw);
check('the tier below (Confidant, 50 to 74) pays +1', fw.confidant.gain === 1 && fw.confidantLow.gain === 1, fw);
check('anything under that pays nothing and says nothing', fw.trusted.gain === 0 && fw.business.gain === 0 && fw.trusted.note === '' && fw.business.note === '', fw);
check('the note names the amount that was paid', /\(\+3 reputation\)/.test(fw.family.note) && /\(\+1 reputation\)/.test(fw.confidant.note), [fw.family.note, fw.confidant.note]);
check('it is paid once, whichever way the talk is replayed', Object.values(fw).every(r => r.again === 0 && r.note2 === '' && r.ok), fw);
check('the tiers it pays for exist', run(`var names = Dialogue.TIERS.map(function (t) { return t[1]; }); return Object.keys(Dialogue.FAREWELL_REP).every(function (k) { return names.indexOf(k) >= 0; }) && Dialogue.TIERS[0][1] === 'Family' && Dialogue.FAREWELL_REP.Family === 3;`) === true);
const fwPacks = J(`var o = {}; ['en', 'de', 'es', 'fr', 'it', 'nl', 'pt'].forEach(function (l) { o[l] = I18n.packs[l]['dlg.note.farewellRep']; }); return JSON.stringify(o);`);
check('no language still promises a fixed +3', Object.values(fwPacks).every(s => s.includes('+{n}') && !/\+3/.test(s)), fwPacks);
check('in German the note reads with the number too', run(`var loc = I18n.locale; I18n.locale = 'de'; var p = vet('CM', 37, 31); p.agentId = 'me'; p.bond = 60; var r = Dialogue.resolveFarewell(p, 'career'); I18n.locale = loc; return r.note;`) === 'Es spricht sich herum: Sie halten bis zum Schluss zu Ihren Leuten. (+1 Ansehen)');

// ---- 9. a save from before ---------------------------------------------------------------------
console.log('\n-- migration --');
check('the save schema moved on (12)', run('return GameState.SCHEMA_VERSION;') >= 12 && run('return GameState.MIGRATIONS.some(function (m) { return m.to === 12; });') === true);
const mig = J(`function old(pos, age, peak, decl, extra) { var p = PlayerGen.makePlayer(CLUB, { ability: 75, age: age, position: pos }); p.agentId = 'me'; p.everClient = true; p.peakAge = peak; p.declineAge = decl; p.retireAge = 37;
        Object.keys(extra || {}).forEach(function (k) { p[k] = extra[k]; }); return p; }
    var keep = GameState.players;
    var st = old('ST', 27, 27, 30), stCap = old('ST', 33, 29, 36), cam = old('CAM', 27, 28, 31), cm = old('CM', 27, 29, 33), gk = old('GK', 30, 32, 36), rw = old('RW', 30, 27, 31);
    var said = old('LB', 36, 27, 30, { retiringThisSeason: true }), stayed = old('LB', 38, 27, 30, { retireDelays: 1, retireAge: 39 }), gone = old('ST', 38, 27, 30, { archived: true, retired: true });
    var many = []; for (var i = 0; i < 300; i++) many.push(old(i % 2 ? 'GK' : 'LW', 28, 27, 30));
    GameState.players = [st, stCap, cam, cm, gk, rw, said, stayed, gone].concat(many);
    GameState._runMigrations({ clubState: null, schemaVersion: 11 });
    var mean = function (pos) { var a = many.filter(function (p) { return p.position === pos; }); return a.reduce(function (x, p) { return x + p.retireAge; }, 0) / a.length; };
    var o = { st: [st.peakAge, st.declineAge], stCap: [stCap.peakAge, stCap.declineAge], cam: [cam.peakAge, cam.declineAge], cm: [cm.peakAge, cm.declineAge], gk: [gk.peakAge, gk.declineAge], rw: [rw.peakAge, rw.declineAge],
        said: said.retireAge, stayed: stayed.retireAge, gone: [gone.peakAge, gone.declineAge, gone.retireAge], gkMean: mean('GK'), lwMean: mean('LW'),
        inRange: many.every(function (p) { var m = AGEING.RETIRE_MEAN[p.position]; return p.retireAge >= m - 3 && p.retireAge <= m + 4; }),
        spread: Object.keys(many.reduce(function (h, p) { h[p.position + p.retireAge] = 1; return h; }, {})).length };
    var before = JSON.stringify([st.peakAge, st.declineAge, st.retireAge, cam.peakAge]);
    GameState._runMigrations({ clubState: null, schemaVersion: GameState.SCHEMA_VERSION });
    o.twice = before === JSON.stringify([st.peakAge, st.declineAge, st.retireAge, cam.peakAge]);
    GameState.players = keep;
    return JSON.stringify(o);`);
check('a striker\'s peak and decline move two years later', mig.st.join() === '29,32', mig.st);
check('but never past 37', mig.stCap.join() === '31,37', mig.stCap);
check('an attacking midfielder\'s move one year later', mig.cam.join() === '29,32', mig.cam);
check('the other positions keep theirs', mig.cm.join() === '29,33' && mig.gk.join() === '32,36' && mig.rw.join() === '27,31', [mig.cm, mig.gk, mig.rw]);
check('retirement ages are drawn again for the position: keepers late, wingers early', mig.gkMean > 38.3 && mig.gkMean < 39.7 && mig.lwMean > 34.3 && mig.lwMean < 35.7 && mig.inRange === true, [mig.gkMean, mig.lwMean]);
check('and they really differ from one player to the next', mig.spread >= 10, mig.spread);
check('a player who has announced his last season keeps his date', mig.said === 37, mig.said);
check('and so does one who has already played on past it', mig.stayed === 39, mig.stayed);
check('a retired player is left alone', mig.gone.join() === '27,30,37', mig.gone);
check('a save already on the new schema is not moved again', mig.twice === true);

// ---- 10. the season loop -----------------------------------------------------------------------
console.log('\n-- in the weekly simulation --');
const loop = J(`
    var a = vet('LB', 36, 30), b = vet('LB', 36, 30);
    [a, b].forEach(function (p) { p.agentId = 'me'; p.everClient = true; p.knownToAgent = true; p.clubId = CLUB.id; p.retireAge = 45; p.repUntilSeason = GameState.seasonStartYear + 5; p.contractUntilSeason = GameState.seasonStartYear + 3; GameState.players.push(p); });
    a.squadRole = 'key'; b.squadRole = 'key';
    b.injury = { id: 'acl', type: 'Cruciate ligament (ACL)', weeksOut: 12, total: 40, startAbs: GameState.absWeek() - 28 };
    var a0 = a.ability, b0 = b.ability;
    for (var i = 0; i < 6; i++) { Sim.advanceWeek(); GameState.agency.pendingScenes = []; }
    return JSON.stringify({ fitLost: a0 - a.ability + (0 - a._dev), hurtLost: b0 - b.ability + (0 - b._dev), hurtStill: !!b.injury });`);
check('through Sim.advanceWeek an injured veteran declines (he used to stand still)', loop.hurtStill === true && loop.hurtLost > 0.3, loop);
check('his fit team-mate declines as well (who of the two loses more over six weeks depends on form and morale: section 4 has the like-for-like comparison)', loop.fitLost > 0, loop);

check('no errors were logged', errors.length === 0, errors.slice(0, 3));
if (failed) { console.log('\nSome ageing checks FAILED.'); process.exit(1); }
console.log('\nAll ageing checks passed.');
