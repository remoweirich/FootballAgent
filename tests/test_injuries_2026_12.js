// Injury recalibration (Dec 2026, injury-code.md): weekly chance from training + match exposure, keepers
// x0.55, proneness x(1 + x²/40), an 8-week re-injury window, the specialist capped at -10 weeks and priced
// by the ORIGINAL length, no treatment that can't help, and healing through the off-season.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const sb = { console: { log() {}, warn() {}, error() {} }, Math, JSON, Date, setTimeout: () => 0, clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: { addEventListener() {} }, addEventListener() {},
    UI: { money: n => String(n), eabbr: n => String(n), cur: () => '€', abbr: n => String(n), esc: s => s } };
sb.window = sb;
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
let failed = false;
const check = (l, c, d) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (c || d === undefined ? '' : '   ' + JSON.stringify(d))); if (!c) failed = true; };
const run = code => JSON.parse(vm.runInContext(`JSON.stringify((function () { ${code} })())`, sb));

run(`Rng.seed(5); Clubs.init(); GameState.startNewGame('Germany', 'T', 'A'); GameState.save = function () {}; GameState.agency.balance = 1e9; return 1;`);

// ---- data ----
const data = run(`return { n: INJURIES.length, w: INJURIES.reduce(function (s, x) { return s + x.weight; }, 0),
    noRegion: INJURIES.filter(function (x) { return !x.region; }).map(function (x) { return x.id; }).sort(),
    jk: (INJURIES.find(function (x) { return x.id === 'jumpers-knee'; }) || {}).category };`);
check(`35 injury types, weight 182 (${data.n}, ${data.w})`, data.n === 35 && data.w === 182);
check('only bruise, illness and appendicitis have no body area', JSON.stringify(data.noRegion) === JSON.stringify(['appendicitis', 'bruise', 'illness']), data.noRegion);
check("jumper's knee is a Tendon injury", data.jk === 'Tendon');

// ---- the weekly chance ----
const ch = run(`var p = GameState.players.find(function (q) { return q.position !== 'GK' && !q.archived; });
    var g = GameState.players.find(function (q) { return q.position === 'GK' && !q.archived; });
    p.injProne = 0; g.injProne = 0; p.lastInjury = null; g.lastInjury = null;
    var fac = Upgrades.injuryRiskMult(), r = {};
    p._weekApps = 0; r.train = Sim._injuryChance(p) / fac;
    p._weekApps = 1; r.match = Sim._injuryChance(p) / fac;
    g._weekApps = 1; r.gk = Sim._injuryChance(g) / fac;
    p.lastInjury = { id: 'hamstring-strain', region: 'thigh', fitAbsWeek: GameState.absWeek() - 3 }; r.win = Sim._injuryChance(p) / fac;
    p.lastInjury.fitAbsWeek = GameState.absWeek() - 9; r.after = Sim._injuryChance(p) / fac;
    p.injProne = 10; p.lastInjury = null; p._weekApps = 20; r.cap = Sim._injuryChance(p);
    return r;`);
const near = (a, b) => Math.abs(a - b) < 1e-9;
// the real-world rates (1.2% + 3.0%) cut by a third in the Dec 2026 playtest
check('no match: 0.8% a week (training only)', near(ch.train, 0.008), ch);
check('one appearance: 2.8% a week', near(ch.match, 0.028), ch);
check('a keeper with one appearance: 0.55x (1.54%)', near(ch.gk, 0.028 * 0.55), ch);
check('within 8 weeks of returning: x1.5; after that: back to normal', near(ch.win, 0.042) && near(ch.after, 0.028), ch);
check('the chance never goes above 50%', ch.cap === 0.5, ch);

// ---- the re-injury window favours the same body area ----
const rg = run(`var p = { lastInjury: { id: 'acl', region: 'knee', fitAbsWeek: GameState.absWeek() } }, n = 0, k = 0, N = 20000;
    for (var i = 0; i < N; i++) { var r = Sim._rollInjury(p); if ((_INJ_BY_ID[r.id] || {}).region === 'knee') k++; }
    p.lastInjury.fitAbsWeek -= 20;
    for (var j = 0; j < N; j++) { var r2 = Sim._rollInjury(p); if ((_INJ_BY_ID[r2.id] || {}).region === 'knee') n++; }
    var base = INJURIES.filter(function (x) { return x.region === 'knee'; }).reduce(function (s, x) { return s + x.weight; }, 0) / 182;
    return { inWin: k / N, outWin: n / N, base: base, expect: 3 * base / (1 + 2 * base) };`);
check(`in the window a knee injury is ~3x as likely (${(rg.inWin * 100).toFixed(1)}% vs ${(rg.outWin * 100).toFixed(1)}%)`,
    Math.abs(rg.inWin - rg.expect) < 0.015 && Math.abs(rg.outWin - rg.base) < 0.015, rg);

// ---- specialist price tiers on the ORIGINAL length ----
const tiers = run(`var out = {}; [1, 9, 10, 14, 15, 24, 25, 39, 40, 48].forEach(function (t) { out[t] = Agency.specialistCost({ injury: { total: t, weeksOut: 1.5 } }); });
    out.old = Agency.specialistCost({ injury: { weeksOut: 11.5 } }); return out;`);
check('price tiers: 9 15k, 10 20k, 14 20k, 15 35k, 24 35k, 25 50k, 39 50k, 40 75k',
    tiers[9] === 15000 && tiers[10] === 20000 && tiers[14] === 20000 && tiers[15] === 35000 && tiers[24] === 35000 && tiers[25] === 50000 && tiers[39] === 50000 && tiers[40] === 75000, tiers);
check('an old save without total is priced on the remaining weeks (11.5 -> 12 -> 20k)', tiers.old === 20000, tiers);

// ---- the worked examples (matches missed) ----
// specialist booked in the week of the injury, physio in every later week; natural recovery 1 week a week
const ex = run(`var p = GameState.players.find(function (q) { return !q.archived; }); p.agentId = 'me';
    function missed(L, spec, physio) {
        p.injury = { id: 'hamstring-strain', type: 'Hamstring strain', weeksOut: L, total: L };
        var m = 0, guard = 0, w0 = GameState.week;
        while (p.injury && guard++ < 80) {
            if (spec && !p.injury.specialistUsed) Agency.treatSpecialist(p);
            else if (physio) Agency.treatPhysio(p);
            if (!p.injury) break;
            m++; p.injury.weeksOut -= 1; if (p.injury.weeksOut <= 0) Agency.recoverInjury(p);
            GameState.week++;
        }
        GameState.week = w0; return m;
    }
    var out = {}; [1, 2, 4, 6, 10, 20, 30, 40, 48].forEach(function (L) { out[L] = [L, missed(L, false, true), missed(L, true, false), missed(L, true, true)]; });
    return out;`);
const want = { 1: [1, 1, 1, 1], 2: [2, 1, 1, 1], 4: [4, 3, 2, 2], 6: [6, 4, 3, 2], 10: [10, 7, 5, 4], 20: [20, 13, 10, 7], 30: [30, 20, 20, 14], 40: [40, 27, 30, 20], 48: [48, 32, 38, 26] };
check('matches missed (untreated / physio / specialist / both) match the table in injury-code.md', JSON.stringify(ex) === JSON.stringify(want), ex);

// ---- no treatment that can't help ----
const ne = run(`var p = GameState.players.find(function (q) { return !q.archived; }); p.agentId = 'me';
    var bal = GameState.agency.balance, r = {};
    p.injury = { id: 'bruise', type: 'Bruise', weeksOut: 1, total: 1 };
    r.ph = Agency.treatPhysio(p).ok; r.sp = Agency.treatSpecialist(p).ok;
    r.free = GameState.agency.balance === bal; r.flags = !p.injury.treatedWeek && !p.injury.specialistUsed;
    p.injury = { id: 'bruise', type: 'Bruise', weeksOut: 0.5, total: 2 };
    r.sp05 = Agency.treatSpecialist(p).ok; r.ph05 = Agency.treatPhysio(p).ok; r.fit = !p.injury;
    r.msg = I18n.t('ag.treat.noEffect', { name: 'X' });
    return r;`);
check('1 week left: physio and specialist both refused, nothing charged, no flags set', !ne.ph && !ne.sp && ne.free && ne.flags, ne);
check('half a week left: specialist refused, physio makes him fit', !ne.sp05 && ne.ph05 && ne.fit, ne);
const langs = ['en', 'de', 'es', 'fr', 'it', 'nl', 'pt'];
const missing = langs.filter(l => !/'ag\.treat\.noEffect'/.test(fs.readFileSync(root + `js/i18n-${l}.js`, 'utf8')));
check('ag.treat.noEffect exists in all 7 packs', !missing.length, missing);
const halved = langs.filter(l => /'ag\.spec\.doneOut':.*(halved|halbiert|mitad|moitié|dimezzato|gehalveerd|metade)/.test(fs.readFileSync(root + `js/i18n-${l}.js`, 'utf8')));
check('the specialist message no longer promises "halved"', !halved.length, halved);

// ---- one recovery path: history, lastInjury and mail ----
const rec = run(`var p = GameState.players.find(function (q) { return !q.archived; }); p.agentId = 'me'; p.injuryHistory = [];
    var top = GameState.inbox[0];
    p.injury = { type: 'Hamstring strain', weeksOut: 2, total: 2 };   // an old save: no id
    Agency.recoverInjury(p);
    return { hist: p.injuryHistory.length, li: p.lastInjury, mail: GameState.inbox[0] !== top && GameState.inbox[0].cat === "injury", aw: GameState.absWeek() };`);
check('an old-save injury (no id) still finds its body area on recovery', rec.hist === 1 && rec.li && rec.li.id === 'ham1' && rec.li.region === 'thigh' && rec.li.fitAbsWeek === rec.aw && rec.mail, rec);

// ---- the off-season: heal, but no new injuries ----
const off = run(`var me = GameState.players.filter(function (q) { return !q.archived && isSimRelevant(q); });
    var p = me[0]; p.agentId = 'me';
    GameState.week = 47; Sim.advanceWeek();                  // to week 48
    me.forEach(function (q) { q.injury = null; q.injProne = 10; });
    p.injury = { id: 'acl', type: 'ACL rupture', weeksOut: 10, total: 10 };
    var before = p.injury.weeksOut, fresh = 0;
    for (var i = 0; i < 4; i++) { Sim.advanceWeek(); me.forEach(function (q) { if (q !== p && q.injury) fresh++; }); }
    return { week: GameState.week, left: p.injury ? p.injury.weeksOut : 0, before: before, fresh: fresh, n: me.length };`);
check(`an injured player keeps healing in weeks 48-52 (10 -> ${off.left})`, off.left === off.before - 4, off);
check(`no new injuries in the off-season (${off.n} sim-relevant players, all +10 prone)`, off.fresh === 0, off);

if (failed) process.exit(1);
console.log('All injury checks passed.');
