// The personality rework in every language, played THROUGH THE ENGINE rather than read off the packs:
// a complete pack is no proof that its strings reach the screen (a call site that reads the English
// sheet directly, a hardcoded note, a placeholder nobody fills). The same seeded scenes are played
// in English and in each locale; every string the player would see must then
//   - differ from its English counterpart (nothing fell back to English),
//   - carry no {placeholder}, no raw i18n key and no "undefined".
// Generic over locales: the list comes from I18n.LANGS, so a new language is gated without edits.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const errors = [];
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(x => x && x.stack ? x.stack : String(x)).join(' ').slice(0, 400)) },
    setTimeout: fn => { fn(); return 0; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Math, Date, JSON,
    indexedDB: undefined, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: { language: 'en' },
    document: { addEventListener() {}, getElementById: () => null, createElement: () => ({ style: {}, textContent: '' }), querySelector: () => null, querySelectorAll: () => [], head: { appendChild() {} }, body: { appendChild() {} }, documentElement: { style: {}, setAttribute() {} } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
sb.Router = { register() {}, link: (a, b) => `#${a}/${b}`, refresh() {}, go() {}, sheet() {}, result() {}, closeSheet() {}, modal() {}, closeModal() {}, isFreshNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
const LANGS = JSON.parse(vm.runInContext('JSON.stringify(I18n.LANGS.map(function(l){return l.code;}))', sb));
for (const c of LANGS) { const p = root + 'ui/js/i18n-' + c + '.js'; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: 'ui-i18n-' + c }); }
vm.runInContext(fs.readFileSync(root + 'ui/js/shim.js', 'utf8'), sb, { filename: 'shim.js' });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
const J = c => JSON.parse(run(c));
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); if (!c) failed = true; };

run(`Rng.seed(52); Clubs.init(); GameState.startNewGame('Netherlands', 'Testers', 'Alex Mercer'); GameState.save = function () {};
    GameState.week = 14;
    globalThis.HOME = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1 && c.reputation >= 60 && c.reputation <= 70; });
    globalThis.ABROAD = Clubs.allClubs.find(function (c) { return c.country === 'Germany' && c.tier === 1 && c.reputation >= 74 && c.reputation <= 80; });
    globalThis.FAV = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1 && c.id !== HOME.id; });
    // One seeded play-through of everything the rework shows, as [tag, text] pairs.
    globalThis.scenario = function (loc) {
        var out = [], add = function (tag, t) { if (t != null && t !== '') out.push([tag, String(t)]); };
        Rng.seed(909); I18n.locale = loc; GameState.agency.balance = 50000000; GameState.inbox = [];
        var mk = function (prim, sec, club, bond) {
            var p = PlayerGen.makePlayer(club || HOME, { ability: 70, age: 25, position: 'ST' });
            p.nationality = 'Netherlands'; p.agentId = 'me'; p.everClient = true; p.squadRole = 'key'; p.wageCommission = 10; p.sponsorCommission = 10; p.wage = 3000;
            p.personality = { primary: prim, secondary: sec, revP: true, revS: true };
            p.bond = bond == null ? 60 : bond; p.morale = { club: 60, time: 60, wage: 60, agent: 60 }; p.contractUntilSeason = GameState.seasonStartYear + 3;
            GameState.players.push(p); Dialogue.ensureFacts(p);
            p.facts.home = 'Netherlands';
            p.facts.hobby = { name: 'classic cars', discovered: true }; p.facts.favClub = { clubId: FAV.id, discovered: true };
            p.facts.family = { status: 'kids', discovered: true }; p.facts.ambition = { type: 'cup', fulfilled: true, discovered: true };
            return p;
        };
        var choices = function (tag, sc) { (sc.choices || []).forEach(function (c) { add(tag + ':label:' + c.key, c.label); add(tag + ':hint:' + c.key, c.hint); add(tag + ':say:' + c.key, c.say); }); };
        var done = function (tag, r) { if (!r) return; if (r.reply) add(tag + ':reply', r.reply.text); add(tag + ':note', r.note); add(tag + ':message', r.ok === false ? r.message : null); };
        var park = function (p) { p.agentId = null; };
        // --- the nine talks and the two requests: opener, buttons, your words, his reply, the grey note ---
        (DIALOGUE_DATA.talkKinds || []).concat(['reqcover', 'reqmoney']).forEach(function (k) {
            var prim = k === 'bustup' ? 'hothead' : k === 'rival' || k === 'reqmoney' ? 'mercenary' : k === 'reqcover' ? 'showman' : 'loyal';
            var make = function () { var p = mk(prim, 'humble', k === 'homesick' ? ABROAD : null, 30);
                if (k === 'homesick') p.settling = { weeksLeft: 12, morale: true, knowsLang: false, lang: 'de', services: {} };
                if (k === 'reqmoney') p.morale.wage = 50;   // he only asks for more money while unhappy with his pay
                return p; };
            var entry = function (p) { return { type: k, playerId: p.id, talk: true, oppId: ABROAD.id, nation: 'Netherlands', rival: 'Northgate Sports' }; };
            var p = make(), sc = Dialogue.buildMomentScene(entry(p));
            add(k + ':open', sc.open && sc.open.text); choices(k, sc);
            (sc.choices || []).forEach(function (c) { var q = make(); done(k + ':' + c.key, Dialogue.resolveMoment(q, Dialogue.buildMomentScene(entry(q)), c.key, 2)); park(q); });
            park(p);
        });
        // --- a complaint with every proposal unlocked, each answer, and the second round both ways ---
        var cmp = function (p) { p.moraleCase = { dim: 'time', stage: 1, sinceAbsWeek: GameState.absWeek(), promise: null }; p._talkCooldownAbs = null; p._propAbs = {}; return p; };
        var seen = {};
        for (var i = 0; i < 12; i++) {
            var c0 = cmp(mk('showman', 'mercenary', ABROAD)), sc = Dialogue.buildComplaintScene(c0);
            if (i === 0) add('complaint:open', sc.open && sc.open.text);
            (sc.choices || []).forEach(function (c) {
                if (seen[c.key]) return; seen[c.key] = 1;
                add('complaint:label:' + c.key, c.label); add('complaint:hint:' + c.key, c.hint); add('complaint:say:' + c.key, c.say);
                if (c.key === 'promise') return;
                var q = cmp(mk('showman', 'mercenary', ABROAD)), r = Dialogue.resolveComplaint(q, c.key);
                done('complaint:' + c.key, r);
                if (r && r.round2) {
                    r.round2.choices.forEach(function (x) { add('complaint:' + c.key + ':r2label:' + x.key, x.label); add('complaint:' + c.key + ':r2hint:' + x.key, x.hint); add('complaint:' + c.key + ':r2say:' + x.key, x.say); });
                    var two = r.round2.choices.filter(function (x) { return x.key === 'apologise' || x.key === 'stand'; })[0];
                    if (two) done('complaint:' + c.key + ':r2:' + two.key, Dialogue.resolveRound2(q, { kind: 'complaint' }, r.round2, two.key));
                }
                park(q);
            });
            park(c0);
        }
        var hot = cmp(mk('hothead', 'showman', null, 10)), r1 = Dialogue.resolveComplaint(hot, 'pushback');
        done('complaint:pushback:hothead', r1);
        if (r1 && r1.round2) ['apologise', 'stand'].forEach(function (k) { var h2 = cmp(mk('hothead', 'showman', null, 10)), rr = Dialogue.resolveComplaint(h2, 'pushback'); if (rr.round2) done('complaint:pushback:r2:' + k, Dialogue.resolveRound2(h2, { kind: 'complaint' }, rr.round2, k)); park(h2); });
        park(hot);
        // --- a check-in, with the boyhood-club follow-up ---
        var ck = mk('loyal', 'homebody'), cs = Dialogue.buildCheckinScene(ck);
        add('checkin:open', cs.open && cs.open.text); choices('checkin', cs);
        (cs.choices || []).forEach(function (c) { var q = mk('loyal', 'homebody'); done('checkin:' + c.key, Dialogue.resolveCheckin(q, c.key)); park(q); });
        park(ck);
        // --- "Ask his opinion" on a transfer offer ---
        var offer = function (p, club, mult, role) { var o = Agency._offerObj(p, p.clubId, club.id, 1000000); o.proposedWage = Math.round(p.wage * mult); o.role = role || 'key';
            return GameState.addMail({ playerId: p.id, kind: 'transfer', subject: 'bid', body: '', offer: o, persistence: 0, ttl: 3 }); };
        [['agree', 1.6, 'key'], ['persuade', 0.8, 'rotation'], ['overrule', 0.8, 'rotation']].forEach(function (a) {
            var p = mk('homebody', 'loyal'), m = offer(p, ABROAD, a[1], a[2]), os = Dialogue.buildOpinionScene(m);
            if (!os) return;
            add('opinion:' + a[0] + ':open', os.open && os.open.text); choices('opinion:' + a[0], os);
            done('opinion:' + a[0], Dialogue.resolveOpinion(p, os, a[0])); park(p);
        });
        // --- the diary on the client page, and what a hobby or boyhood-club button reads like in it ---
        var d = mk('showman', 'loyal'); d.personality.revS = false; d.personality.hint = { axis: 1 };
        Dialogue.addDiary(d, 'dlg2.diary.great', { scene: 'complaint', choice: 'hobby' });
        Dialogue.addDiary(d, 'dlg2.diary.awful', { scene: 'checkin', choice: 'favclub' });
        Dialogue.addDiary(d, 'dlg2.diary.great', { scene: 'benched', choice: 'earn' });
        Dialogue.addDiary(d, 'dlg2.diary.ignored', { talk: 'homesick' });
        var dd = Dialogue.diary(d);
        dd.notes.forEach(function (t, i) { add('diary:note:' + i, t); }); dd.facts.forEach(function (t, i) { add('diary:fact:' + i, t); }); add('diary:hint', dd.hint);
        var all = ['dlg2.diary.reveal', 'dlg2.diary.trustDent', 'dlg2.diary.promiseKept', 'dlg2.diary.promiseBroken', 'dlg2.diary.rivalStayed'];
        d.diary = []; all.forEach(function (k) { Dialogue.addDiary(d, k, k === 'dlg2.diary.reveal' ? { pole: 'showman' } : {}); });
        d.diary.forEach(function (e) { add('diary:' + e.key, Dialogue.diaryText(e, d)); });
        out.hobby = [dd.notes.join(' | '), Dialogue.locVocab('classic cars'), FAV.name];
        park(d);
        // --- the notes the engine mails on its own ---
        var b = mk('loyal', 'adventurer'); b.ability = HOME.reputation; b._clubSince = GameState.absWeek() - 200;
        var cup = Object.keys(COMPETITIONS).find(function (k) { return COMPETITIONS[k].type === 'cup'; });
        [['final', cup, true, null], ['playoff', 'PO', true, null], ['decider', HOME.division, false, new Set([HOME.id])]].forEach(function (a) {
            delete b._bigBench; b.morale.club = 60; GameState.inbox = [];
            Dialogue.onMatchPlayed(a[1], HOME.id, ABROAD.id, [], [], a[2], a[3]);
            var m = GameState.inbox.find(function (x) { return x.playerId === b.id && x.cat === 'morale'; });
            add('mail:bench:' + a[0] + ':subject', m && m.subject); add('mail:bench:' + a[0] + ':body', m && m.body);
        });
        GameState.inbox = []; Dialogue._bustup(b, HOME); add('mail:bustup:subject', GameState.inbox[0] && GameState.inbox[0].subject); add('mail:bustup:body', GameState.inbox[0] && GameState.inbox[0].body);
        park(b);
        I18n.locale = 'en';
        return out.map(function (x) { return x; }).concat([['@hobby'].concat(out.hobby)]);
    };
    return 1;`);

const play = loc => { const rows = J(`return JSON.stringify(scenario('${loc}'));`); const meta = rows.pop(); return { map: new Map(rows), order: rows.map(r => r[0]), hobby: meta.slice(1) }; };
const en = play('en');
const BAD = /\{|\}|dlg2\.|dlg\.|undefined|\[object/;
console.log('-- English baseline --');
check(`the scenario produces a broad sample (${en.map.size} strings: talks, complaint, round 2, check-in, opinion, diary, mails)`,
    en.map.size > 180 && ['homesick:open', 'rival:open', 'complaint:open', 'checkin:open', 'diary:note:0', 'mail:bench:final:body', 'mail:bustup:body'].every(k => en.map.has(k))
    && [...en.map.keys()].some(k => /^opinion:.*:open$/.test(k)) && [...en.map.keys()].some(k => /:r2:/.test(k)) && [...en.map.keys()].some(k => /:note$/.test(k)),
    [en.map.size, [...en.map.keys()].filter(k => /open$/.test(k))]);
{
    const bad = [...en.map].filter(([, t]) => BAD.test(t));
    check('en: no placeholder, raw key or "undefined" reaches the screen', bad.length === 0, bad.slice(0, 4));
    check('en: a diary entry quotes a hobby or boyhood-club button with his hobby and his club filled in',
        en.hobby[0].includes('classic cars') && en.hobby[0].includes(en.hobby[2]), en.hobby);
}

// Strings that may legitimately read the same in a language and in English (a name, a loanword).
const SAME_OK = { de: [], fr: [], es: [], it: [], nl: [], pt: [] };
for (const loc of LANGS.filter(c => c !== 'en')) {
    console.log('-- ' + loc + ' --');
    const t = play(loc);
    const shared = [...t.map.keys()].filter(k => en.map.has(k));
    check(`${loc}: the same scenes play out (${shared.length} of ${en.map.size} strings line up with the English run)`, shared.length >= en.map.size * 0.9, [shared.length, en.map.size]);
    const same = shared.filter(k => t.map.get(k) === en.map.get(k) && !(SAME_OK[loc] || []).includes(k));
    check(`${loc}: nothing falls back to English` + (same.length ? `: ${same.length}, e.g. ${same.slice(0, 5).map(k => k + ' = ' + t.map.get(k).slice(0, 60)).join(' || ')}` : ''), same.length === 0);
    const bad = [...t.map].filter(([, s]) => BAD.test(s));
    check(`${loc}: no placeholder, raw key or "undefined" reaches the screen`, bad.length === 0, bad.slice(0, 4));
    check(`${loc}: a diary entry quotes a hobby or boyhood-club button with his hobby (in this language) and his club`,
        t.hobby[0].includes(t.hobby[1]) && t.hobby[0].includes(t.hobby[2]) && t.hobby[1] !== 'classic cars', t.hobby);
}

check('no engine errors were logged', errors.length === 0, errors.slice(0, 3));
if (failed) { console.log('\nSome locale checks FAILED.'); process.exit(1); }
console.log('\nAll personality locale checks passed.');
