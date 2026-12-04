// Injury prevention by body part (Dec 2026, injury-equipment-changes.md): equipment protects body areas
// (stacking multiplicatively, capped at 40%), the Gym makes it 25% stronger, the Pool shortens muscle and
// back injuries by 10%, contact injuries (bruises, fractures) can't be prevented, and only the First-Aid
// Kit, physios, Training Ground and Medical Center keep a flat bonus.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const sb = { console: { log() {}, warn() {}, error() {} }, Math, JSON, Date, setTimeout: () => 0, clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: { addEventListener() {} }, addEventListener() {},
    UI: { money: n => String(n), euro: n => String(n), eabbr: n => String(n), cur: () => '€', abbr: n => String(n), esc: s => s } };
sb.window = sb;
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
let failed = false;
const check = (l, c, d) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (c || d === undefined ? '' : '   ' + JSON.stringify(d))); if (!c) failed = true; };
const run = code => JSON.parse(vm.runInContext(`JSON.stringify((function () { ${code} })())`, sb));
run(`Rng.seed(9); Clubs.init(); GameState.startNewGame('Germany', 'T', 'A'); GameState.save = function () {}; GameState.agency.balance = 1e9;
    window._own = function (ids) { var st = Upgrades.facState(); st.items = ids.map(function (id) { return { id: id, expiresWeek: null }; }); st.physios = 0; st.trainers = 0; };
    window._EQ = EQUIPMENT.filter(function (e) { return !e.facility && e.protect; }).map(function (e) { return e.id; });
    return 1;`);

// 1. protection values, all ten items, without and with the Gym
const pv = run(`var r = {}; _own(_EQ); INJ_REGIONS.forEach(function (g) { r[g] = [Upgrades.regionProtection(g)]; });
    _own(_EQ.concat(['gym'])); INJ_REGIONS.forEach(function (g) { r[g].push(Upgrades.regionProtection(g)); }); r.none = Upgrades.regionProtection(null); return r;`);
const want = { thigh: [23.3, 28.6], knee: [21.3, 26.2], 'hip-groin': [18.8, 23.1], back: [18.8, 23.1], 'upper-body': [15.0, 18.8], ankle: [14.5, 18.0], 'lower-leg': [10.0, 12.5], foot: [0, 0], head: [0, 0] };
const bad = Object.keys(want).filter(g => want[g].some((v, i) => Math.abs(pv[g][i] * 100 - v) > 0.06));
check('protection per body area matches the table (all equipment, without / with the Gym)', !bad.length && pv.none === 0, { bad, pv });
const prev = run(`_own(_EQ); var a = Upgrades.protectionList(true), b = Upgrades.protectionList(false); return { gymPreview: a[0], now: b[0], order: b.map(function (x) { return x.region; }) };`);
check('the "With a Gym" preview uses the 1.25 boost before you own it', prev.gymPreview.pct === 29 && prev.now.pct === 23, prev);
check('the summary is sorted highest first', prev.order[0] === 'thigh' && prev.order[prev.order.length - 1] === 'lower-leg', prev.order);

// 2. the weekly pass: prevention by region, never for bruises and fractures; the Pool shortens muscle/back
const sim = run(`var p = GameState.players.find(function (q) { return !q.archived && q.agentId !== 'me'; });
    p.knownToAgent = true; p.injProne = 0;
    var keep = GameState.players; GameState.players = [p];
    var realChance = Sim._injuryChance; Sim._injuryChance = function () { return 1; };
    function trial(ids, N) {
        _own(ids); var byCat = {}, n = 0, lens = {};
        for (var i = 0; i < N; i++) {
            p.injury = null; p.lastInjury = null; Sim._injuries([], 10);
            if (!p.injury) continue;
            n++; var e = _INJ_BY_ID[p.injury.id]; byCat[e.category] = (byCat[e.category] || 0) + 1;
            (lens[e.id] = lens[e.id] || []).push(p.injury.weeksOut);
        }
        return { n: n, byCat: byCat, lens: lens };
    }
    var N = 40000, none = trial([], N), all = trial(_EQ, N), pool = trial(['pool'], N);
    Sim._injuryChance = realChance; GameState.players = keep; p.injury = null;
    function avg(t, id) { var l = t.lens[id] || []; return l.reduce(function (s, x) { return s + x; }, 0) / l.length; }
    function mn(t, id) { return Math.min.apply(null, t.lens[id] || [99]); }
    var expect = INJURIES.reduce(function (s, e) { return s + (e.region && INJ.NO_PREVENT.indexOf(e.category) < 0 ? e.weight * (function () { _own(_EQ); return Upgrades.regionProtection(e.region); })() : 0); }, 0) / 182;
    var musc = INJURIES.filter(function (e) { return e.category === 'Muscle' || e.region === 'back'; });
    var ratioNum = 0, ratioDen = 0;
    musc.forEach(function (e) { ratioNum += avg(pool, e.id) * (pool.lens[e.id] || []).length; ratioDen += avg(none, e.id) * (pool.lens[e.id] || []).length; });
    return { prevented: 1 - all.n / none.n, expect: expect, none: none.n, bruiseNone: none.byCat.Bruise / none.n, bruiseAll: all.byCat.Bruise / none.n,
        boneNone: none.byCat.Bone / none.n, boneAll: all.byCat.Bone / none.n, ratio: ratioNum / ratioDen,
        minMuscle: Math.min.apply(null, musc.map(function (e) { return mn(pool, e.id); })),
        ankle: [avg(none, 'ankle2'), avg(pool, 'ankle2')], disc: [avg(none, 'diskhernia'), avg(pool, 'diskhernia')] };`);
check(`all equipment prevents ${(sim.prevented * 100).toFixed(1)}% of injuries (expected ${(sim.expect * 100).toFixed(1)}%)`, Math.abs(sim.prevented - sim.expect) < 0.012, sim);
check('bruises and fractures are never prevented', Math.abs(sim.bruiseAll - sim.bruiseNone) < 0.01 && Math.abs(sim.boneAll - sim.boneNone) < 0.01, sim);
check(`Pool: muscle and back injuries ${(sim.ratio * 100).toFixed(1)}% as long (about 90%; 1-week ones stay at 1)`, sim.ratio > 0.88 && sim.ratio < 0.93, sim);
check('Pool: no injury ever drops below 1 week', sim.minMuscle >= 1, sim);
check('Pool: an ankle sprain is unaffected, a herniated disc (back) is shortened',
    sim.ankle[1] && Math.abs(sim.ankle[1] - sim.ankle[0]) < 0.15 && sim.disc[1] && sim.disc[1] < sim.disc[0] * 0.95, sim);

// 3. expiry: Resistance Bands lapse without a Personal Trainer, never with one
const ex = run(`var st = Upgrades.facState(); st.items = [{ id: 'resistance_bands', expiresWeek: GameState.absWeek() }]; st.physios = 0; st.trainers = 0;
    var before = Upgrades.regionProtection('hip-groin'); Upgrades.facTick(); var lapsed = Upgrades.regionProtection('hip-groin');
    st.trainers = 1; Upgrades.facTick(); var trained = Upgrades.regionProtection('hip-groin');
    return { before: before, lapsed: lapsed, trained: trained };`);
check('Resistance Bands: groin protection lapses without a trainer, a trainer restocks it', ex.before > 0.09 && ex.lapsed === 0 && ex.trained > 0.09, ex);

// 4. the general multiplier
const gm = run(`_own(['first_aid', 'medical_center']); Upgrades.facState().physios = 5; var a = Upgrades.injuryRiskMult();
    _own(['first_aid', 'medical_center', 'training_ground']); Upgrades.facState().physios = 5; var b = Upgrades.injuryRiskMult();
    _own(_EQ.concat(['gym', 'pool'])); var c = Upgrades.injuryRiskMult(); return [a, b, c];`);
check('flat multiplier: First-Aid Kit + 5 physios + Medical Center 0.84, plus Training Ground 0.85; equipment, Gym and Pool add nothing flat',
    Math.abs(gm[0] - 0.84) < 1e-9 && Math.abs(gm[1] - 0.85) < 1e-9 && gm[2] === 1, gm);

// 5. texts: every card effect and region in all 7 languages, no raw keys
const langs = ['en', 'de', 'es', 'fr', 'it', 'nl', 'pt'];
const raw = [];
langs.forEach(l => {
    const t = run(`I18n.set('${l}'); var out = []; EQUIPMENT.concat(STAFF).forEach(function (e) { out = out.concat(Upgrades.injuryEffects(e)); });
        INJ_REGIONS.forEach(function (g) { out.push(Upgrades.regionName(g)); });
        var b = Upgrades.buyEquip ? null : null; return out;`);
    t.filter(x => /upg\.|inj\.region|\{/.test(x)).forEach(x => raw.push(l + ': ' + x));
    const ui = fs.readFileSync(root + `ui/js/i18n-${l}.js`, 'utf8');
    ['agency.prot.title', 'agency.prot.none', 'agency.prot.withGym', 'agency.prot.max', 'agency.prot.contact']
        .concat(run(`return EQUIPMENT.map(function (e) { return 'equip.desc.' + e.id; });`))
        .forEach(k => { if (!ui.includes(`'${k}'`)) raw.push(l + ' missing ' + k); });
});
run(`I18n.set('en'); return 1;`);
check('effect lines, body-area names, descriptions and summary texts exist in all 7 languages', !raw.length, raw.slice(0, 10));
const en = run(`return { bands: Upgrades.injuryEffects(Upgrades.equipById('resistance_bands')), physio: Upgrades.injuryEffects(Upgrades.staffById('physio')),
    tg: Upgrades.injuryEffects(Upgrades.equipById('training_ground')), gym: Upgrades.injuryEffects(Upgrades.equipById('gym')), pool: Upgrades.injuryEffects(Upgrades.equipById('pool')) };`);
check('English card lines read as in the proposal', en.bands.join(' · ') === 'Groin & hip injuries −10% · Ankle injuries −5%' && en.physio[0] === 'All injuries −1% per physio'
    && en.tg[0] === 'All injuries +1%' && en.gym[0] === 'All equipment protection +25%' && en.pool[0] === 'Muscle & back injuries heal 10% faster', en);
const buy = run(`_own([]); I18n.set('de'); var r = Upgrades.buyEquip('leg_curl'); I18n.set('en'); return r.message;`);
check('the purchase message is translated (German: no English left)', !/development|injury|rep limit/.test(buy) && /Oberschenkel/.test(buy), buy);

if (failed) process.exit(1);
console.log('All injury-equipment checks passed.');
