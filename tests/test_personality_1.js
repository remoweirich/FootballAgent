// Personality rework, phase 1 (personality_chats_prompt.md): what a pole changes outside the chat
// (js/personality-data.js through Dialogue.traitMult), choice fit and the five reactions, earned
// reveals, first impressions, the diary, and an old save running a season.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const errors = [];
const mkEl = () => ({ innerHTML: '', style: {}, classList: { add() {}, remove() {}, toggle() {} }, querySelectorAll: () => [], addEventListener() {}, appendChild() {} });
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(x => x && x.stack ? x.stack : String(x)).join(' ')) },
    setTimeout: fn => { fn(); return 0; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Math, Date, JSON,
    indexedDB: undefined, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { addEventListener() {}, getElementById: () => mkEl(), createElement: mkEl, querySelector: () => null, querySelectorAll: () => [], head: { appendChild() {} }, documentElement: { style: {}, setAttribute() {} } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
sb.Router = { register() {}, link: (a, b) => `#${a}/${b}`, refresh() {}, go() {}, sheet() {}, result() {}, closeSheet() {}, isFreshNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of ['i18n-en.js', 'shim.js', 'screen-dialogue.js', 'screen-client-detail.js'])
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
const J = c => JSON.parse(run(c));
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); if (!c) failed = true; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

check('the effects table is shipped: listed in the build and in index.html, before dialogue.js',
    ENGINE.indexOf('personality-data.js') >= 0 && ENGINE.indexOf('personality-data.js') < ENGINE.indexOf('dialogue.js')
    && /src="\.\.\/js\/personality-data\.js"/.test(fs.readFileSync(root + 'ui/index.html', 'utf8')));

run(`Rng.seed(11); Clubs.init(); GameState.startNewGame('Netherlands', 'Testers', 'Alex Mercer'); GameState.save = function () {};
    globalThis.HOME = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1 && c.reputation >= 70; });
    // a foreign club about as big (not one of the giants: those halve a homebody's reluctance)
    globalThis.ABROAD = Clubs.allClubs.find(function (c) { return c.country === 'Germany' && c.tier === 1 && c.reputation >= 74 && c.reputation <= 80; });
    // a club of his own level where nobody else of yours plays (the match checks)
    globalThis.QUIET = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1 && c.reputation >= 58 && c.reputation <= 66; });
    // a client with a chosen personality; everything else about him is the same every time
    globalThis.mk = function (prim, sec, club) {
        var p = PlayerGen.makePlayer(club || HOME, { ability: 70, age: 25, position: 'ST' });
        p.nationality = 'Netherlands'; p.agentId = 'me'; p.everClient = true; p.squadRole = 'key';
        p.personality = { primary: prim, secondary: sec, revP: false, revS: false };
        p.bond = 10; p.morale = { club: 60, time: 60, wage: 60, agent: 60 };
        GameState.players.push(p); return p;
    };
    globalThis.setP = function (p, prim, sec) { p.personality = { primary: prim, secondary: sec, revP: false, revS: false }; };
    return 1;`);

// ---------------------------------------------------------------- 1. traitMult
console.log('-- 1. traitMult --');
const tm = J(`var p = mk('hothead', 'loyal'), q = mk('loyal', 'hothead'), r = mk('showman', 'mercenary');
    var bg = GameState.players.find(function (x) { return !x.agentId && !x.personality && !x.everClient; });
    PERSONALITY_EFFECTS.__up = { hothead: 0.5, loyal: 0.5 }; PERSONALITY_EFFECTS.__down = { hothead: -0.5, loyal: -0.5 };
    var out = { prim: Dialogue.traitMult(p, 'moraleSwing'), sec: Dialogue.traitMult(q, 'moraleSwing'), unknown: Dialogue.traitMult(p, 'noSuchKey'),
        stack: Dialogue.traitMult(r, 'wageAsk'), delta: Dialogue.traitDelta(r, 'wageAsk'), hi: Dialogue.traitMult(p, '__up'), lo: Dialogue.traitMult(p, '__down'),
        other: Dialogue.traitMult(mk('adventurer', 'mercenary'), 'moraleSwing'),
        bg: Dialogue.traitMult(bg, 'moraleSwing'), bgRolled: !!bg.personality,
        flatSec: Dialogue.traitFlat(mk('loyal', 'homebody'), 'abroadOffer'), flatNone: Dialogue.traitFlat(p, 'abroadOffer') };
    delete PERSONALITY_EFFECTS.__up; delete PERSONALITY_EFFECTS.__down;
    return JSON.stringify(out);`);
check('the primary pole counts in full (hothead: moraleSwing 1.10)', near(tm.prim, 1.10, 1e-9), tm);
check('the secondary pole counts at 60% (1.06)', near(tm.sec, 1.06, 1e-9), tm);
check('two poles pushing the same way add up (showman + mercenary wageAsk = 1.11)', near(tm.stack, 1.11, 1e-9) && near(tm.delta, 0.11, 1e-9), tm);
check('the multiplier is clamped to 0.8 .. 1.2', tm.hi === 1.2 && tm.lo === 0.8, tm);
check('an unknown key is 1, and so is a pole the effect does not name', tm.unknown === 1 && tm.other === 1, tm);
check('a background player has no personality: 1, and asking never rolls one', tm.bg === 1 && tm.bgRolled === false, tm);
check('a flat effect counts either pole in full (homebody as secondary: -1), null when neither carries it', tm.flatSec === -1 && tm.flatNone === null, tm);
const rw = J(`var a = [], n = 4000, sum = 0, lo = 9, hi = 0;
    for (var i = 0; i < n; i++) { var w = Dialogue.rollWeeks(4 / 1.1); sum += w; lo = Math.min(lo, w); hi = Math.max(hi, w); }
    var s0 = Rng.next; var calls = 0; Rng.next = function () { calls++; return s0.call(Rng); };
    var whole = Dialogue.rollWeeks(4); Rng.next = s0;
    return JSON.stringify({ mean: sum / n, lo: lo, hi: hi, whole: whole, calls: calls });`);
check('rollWeeks averages out to the fraction (3.64 weeks: only ever 3 or 4)', near(rw.mean, 4 / 1.1, 0.04) && rw.lo === 3 && rw.hi === 4, rw);
check('a whole number of weeks never touches the random stream', rw.whole === 4 && rw.calls === 0, rw);

// ---------------------------------------------------------------- 2. choice fit and the five reactions
console.log('-- 2. choice fit --');
const bands = J(`return JSON.stringify([3, 2, 1, 0, -1, -2, -3].map(function (s) { return Dialogue.reactionFor(s); }));`);
check('the five bands: +2 or more great, +1 good, 0 neutral, -1 bad, -2 or less awful',
    bands.join(',') === 'great,great,good,neutral,bad,awful,awful', bands);
const R = J(`return JSON.stringify(Dialogue.REACTION);`);
check('REACTION carries the brief\'s numbers',
    R.great.bond === 4 && R.great.agent === 3 && R.good.bond === 2 && R.good.agent === 1 && R.neutral.bond === 1 && R.neutral.agent === 0
    && R.bad.bond === 0 && R.bad.agent === -1 && R.awful.bond === -2 && R.awful.agent === -3
    && R.great.lines.join() === 'great,good,any' && R.good.lines.join() === 'good,any' && R.neutral.lines.join() === 'neutral,any,good'
    && R.bad.lines.join() === 'bad,any' && R.awful.lines.join() === 'awful,bad,any', R);
// the brief's table: scene/choice -> [poles it suits, poles it rubs]
const FIT = {
    'gift/praise': [['showman', 'mercenary'], ['humble']], 'gift/modest': [['professional', 'humble'], ['showman']],
    'prematch/calm': [['professional', 'humble', 'homebody'], ['showman']], 'prematch/fireup': [['showman', 'hothead', 'adventurer'], ['humble', 'professional']],
    'prematch/bonus': [['mercenary', 'showman'], ['loyal', 'humble']],
    'postwin/toast': [['showman', 'adventurer', 'hothead'], ['humble']], 'postwin/quiet': [['humble', 'professional', 'homebody', 'loyal'], ['showman']],
    'postwin/tab': [['mercenary', 'showman'], []],
    'postloss/sit': [['humble', 'loyal', 'homebody'], ['hothead']], 'postloss/space': [['hothead', 'adventurer'], ['homebody']],
    'postloss/speech': [['professional', 'showman', 'mercenary'], ['humble']],
    'moment/praise': [['showman', 'mercenary', 'hothead'], ['humble']], 'moment/modest': [['professional', 'humble', 'homebody'], ['showman']],
    'comeback/praise': [['showman', 'mercenary', 'hothead'], ['humble']], 'comeback/modest': [['professional', 'humble', 'homebody'], ['showman']],
    'thanks/cherish': [['loyal', 'homebody', 'humble'], []], 'thanks/banter': [['showman', 'hothead', 'mercenary'], ['humble']],
    'freeagent/reassure': [['hothead', 'showman', 'homebody', 'loyal'], ['professional']], 'freeagent/honest': [['professional', 'humble', 'adventurer', 'mercenary'], ['hothead']],
    'parting/wishwell': [['loyal', 'professional', 'humble', 'homebody'], []],
    'complaint/listen': [['homebody', 'humble', 'loyal'], []], 'complaint/deflect': [[], ['hothead', 'professional']],
};
const POLES = ['hothead', 'professional', 'showman', 'humble', 'homebody', 'adventurer', 'loyal', 'mercenary'];
const AX = [['hothead', 'professional'], ['showman', 'humble'], ['homebody', 'adventurer'], ['loyal', 'mercenary']];
const axis = p => AX.findIndex(a => a.includes(p));
const got = J(`var P = mk('hothead', 'loyal'), out = {};
    var FIT = ${JSON.stringify(FIT)}, POLES = ${JSON.stringify(POLES)};
    Object.keys(FIT).forEach(function (k) {
        var sc = k.split('/'), row = {};
        POLES.forEach(function (prim) { POLES.forEach(function (sec) {
            if (Dialogue.axisOf(prim) === Dialogue.axisOf(sec)) return;
            setP(P, prim, sec); var r = Dialogue.react(P, sc[0], sc[1]);
            row[prim + '+' + sec] = [r.reaction, r.score, r.drove];
        }); });
        out[k] = row;
    });
    return JSON.stringify(out);`);
const fitBad = [];
for (const [k, [plus, minus]] of Object.entries(FIT)) {
    const v = p => plus.includes(p) ? 1 : minus.includes(p) ? -1 : 0;
    for (const prim of POLES) for (const sec of POLES) {
        if (axis(prim) === axis(sec)) continue;
        const score = v(prim) * 2 + v(sec);
        const want = score >= 2 ? 'great' : score === 1 ? 'good' : score === 0 ? 'neutral' : score === -1 ? 'bad' : 'awful';
        const drove = !v(prim) && !v(sec) ? null : Math.abs(v(sec)) > Math.abs(v(prim) * 2) ? sec : prim;
        const g = got[k][prim + '+' + sec];
        if (g[0] !== want || g[1] !== score || g[2] !== drove) fitBad.push(`${k} ${prim}+${sec}: got ${g} want ${want},${score},${drove}`);
    }
}
check(`every row of the fit table gives the expected reaction for every pair of poles (${Object.keys(FIT).length} choices x 48 pairs)`, fitBad.length === 0, fitBad.slice(0, 4));
const listed = Object.entries(FIT).every(([k, [plus, minus]]) =>
    plus.every(p => got[k][p + '+' + POLES.find(s => axis(s) !== axis(p) && !plus.includes(s) && !minus.includes(s))][0] === 'great')
    && minus.every(p => got[k][p + '+' + POLES.find(s => axis(s) !== axis(p) && !plus.includes(s) && !minus.includes(s))][0] === 'awful'));
check('a client whose PRIMARY is a listed pole reacts great (suits) or awful (rubs)', listed);
check('choices without a fit (a check-in question, a visit) are neutral and name no pole',
    J(`var P = mk('hothead', 'loyal'); return JSON.stringify([Dialogue.react(P, 'checkin', 'q-life'), Dialogue.react(P, 'injury', 'there')]);`)
        .every(r => r.reaction === 'neutral' && r.score === 0 && r.drove === null));
check('the old tables are gone: no MATCH_SETS, no choiceMatches',
    run(`return Dialogue.MATCH_SETS === undefined && Dialogue.choiceMatches === undefined;`));

// what a reaction does to the relationship, scene by scene
const fx = J(`var out = {};
    var P = mk('showman', 'loyal'); P.bond = 30; P.morale.agent = 60;
    var r = Dialogue.resolveGiftClose(P, 'modest');                                   // modest rubs a showman: awful
    out.giftAwful = [r.reaction, P.bond, P.morale.agent];
    setP(P, 'hothead', 'adventurer'); P.bond = 30; P.morale.agent = 60;
    r = Dialogue.resolveGiftClose(P, 'modest'); out.giftNeutral = [r.reaction, P.bond, P.morale.agent];
    // complaint: listen and deflect move ONLY the bond; their own morale effects stay
    setP(P, 'humble', 'loyal'); P.bond = 30; P.morale.agent = 50; P._talkCooldownAbs = null;
    P.moraleCase = { dim: 'time', stage: 1, sinceAbsWeek: GameState.absWeek(), promise: null };
    r = Dialogue.resolveComplaint(P, 'listen'); out.listen = [r.reaction, P.bond, P.morale.agent, r.outcome];
    setP(P, 'professional', 'homebody'); P.bond = 30; P.morale.agent = 50; P._talkCooldownAbs = null; P.talkMem = null;   // (the second awful talk of a season costs extra: phase 2)
    P.moraleCase = { dim: 'time', stage: 1, sinceAbsWeek: GameState.absWeek(), promise: null };
    r = Dialogue.resolveComplaint(P, 'deflect'); out.deflectPro = [r.reaction, P.bond, P.morale.agent, r.outcome];
    setP(P, 'showman', 'homebody'); P.bond = 30; P.morale.agent = 50; P._talkCooldownAbs = null;
    P.moraleCase = { dim: 'time', stage: 1, sinceAbsWeek: GameState.absWeek(), promise: null };
    r = Dialogue.resolveComplaint(P, 'deflect'); out.deflectAny = [r.reaction, P.bond, P.morale.agent];
    // pushback keeps its gate: professional great, hothead awful, anyone else by the bond
    function push(prim, sec, bond) { setP(P, prim, sec); P.bond = bond; P.morale.agent = 50; P.morale.time = 30; P._talkCooldownAbs = null; P.talkMem = null;
        P.moraleCase = { dim: 'time', stage: 1, sinceAbsWeek: GameState.absWeek(), promise: null };
        var x = Dialogue.resolveComplaint(P, 'pushback'); return [x.reaction, P.bond - bond, x.closed, x.revealed]; }
    out.pushPro = push('professional', 'loyal', 30); out.pushHot = push('loyal', 'hothead', 30);
    out.pushTrust = push('showman', 'loyal', 60); out.pushNoTrust = push('showman', 'loyal', 30);
    // a walk-out: the rep bump for a gracious goodbye needs a good reaction or better
    var rep0 = GameState.agency.reputation;
    setP(P, 'loyal', 'showman'); var gone = { kind: 'moment', momentType: 'parting', playerId: P.id, extra: {} };
    P.agentId = null; r = Dialogue.resolveMoment(P, gone, 'wishwell'); out.wishGood = [r.reaction, GameState.agency.reputation - rep0, !!r.note];
    rep0 = GameState.agency.reputation; setP(P, 'showman', 'mercenary');
    r = Dialogue.resolveMoment(P, gone, 'wishwell'); out.wishFlat = [r.reaction, GameState.agency.reputation - rep0, !!r.note];
    P.agentId = 'me';
    return JSON.stringify(out);`);
check('gift close: the reaction replaces the old +1 (awful: -2 bond, -3 morale; neutral: +1 bond, no morale)',
    fx.giftAwful.join() === 'awful,28,57' && fx.giftNeutral.join() === 'neutral,31,60', fx);
check('complaint listen: a great read moves the bond +4 and leaves the choice\'s own morale gain alone',
    fx.listen[0] === 'great' && fx.listen[1] === 34 && fx.listen[2] === 56 && fx.listen[3] === 'good', fx.listen);
check('complaint deflect: awful on a professional (-3 bond on top of its -2 morale); never a kindness for anyone',
    fx.deflectPro[0] === 'awful' && fx.deflectPro[1] === 27 && fx.deflectPro[2] === 48 && fx.deflectPro[3] === 'bad'
    && fx.deflectAny[0] === 'neutral' && fx.deflectAny[1] === 30 && fx.deflectAny[2] === 48, fx);
check('pushback: great on a professional (+4 bond, case dropped), awful on a hothead (-2 bond), both revealed',
    fx.pushPro.join() === 'great,4,true,Professional' && fx.pushHot.join() === 'awful,-2,false,Hothead', fx);
check('pushback on anyone else: good at bond 50+ (+2), bad below (0)',
    fx.pushTrust[0] === 'good' && fx.pushTrust[1] === 2 && fx.pushTrust[2] === true && fx.pushNoTrust[0] === 'bad' && fx.pushNoTrust[1] === 0 && fx.pushNoTrust[2] === false, fx);
check('parting wishwell: the reputation bump needs a good reaction or better',
    fx.wishGood[0] === 'great' && fx.wishGood[1] > 0 && fx.wishGood[2] && fx.wishFlat[0] === 'neutral' && fx.wishFlat[1] === 0 && !fx.wishFlat[2], fx);

// ---------------------------------------------------------------- 3. earned reveals
console.log('-- 3. reveals --');
const rv = J(`var out = {};
    var P = mk('showman', 'loyal'); var r = Dialogue.resolveGiftClose(P, 'praise');
    out.great = [r.reaction, r.revealed, P.personality.revP, P.personality.revS, (P.diary || []).map(function (e) { return e.key; })];
    var Q = mk('loyal', 'homebody'); Q.personality.revP = true;                       // the secondary causes it
    r = Dialogue.resolvePostmatch(Q, 'space', false, { opponent: 'X' });              // space rubs a homebody: bad, not awful
    out.secBad = [r.reaction, Q.personality.revS];
    var H = mk('homebody', 'loyal'); r = Dialogue.resolvePostmatch(H, 'space', false, { opponent: 'X' });
    out.awful = [r.reaction, r.revealed, H.personality.revP];
    // the fallback: 30% for the primary while hidden, then 30% for the secondary; nothing once both are known
    var n = 6000, prim = 0, sec = 0, both = 0;
    for (var i = 0; i < n; i++) {
        var a = { personality: { primary: 'hothead', secondary: 'loyal', revP: false, revS: false } };
        if (Dialogue._maybeReveal(a)) prim += a.personality.revP ? 1 : 0;
        var b = { personality: { primary: 'hothead', secondary: 'loyal', revP: true, revS: false } };
        if (Dialogue._maybeReveal(b)) sec += b.personality.revS ? 1 : 0;
        var c = { personality: { primary: 'hothead', secondary: 'loyal', revP: true, revS: true } };
        if (Dialogue._maybeReveal(c)) both++;
    }
    out.rates = [prim / n, sec / n, both];
    // a hidden primary is never skipped for the secondary
    var d = { personality: { primary: 'hothead', secondary: 'loyal', revP: false, revS: false } }, skipped = false;
    for (var j = 0; j < 400; j++) { d.personality.revP = false; d.personality.revS = false; Dialogue._maybeReveal(d); if (d.personality.revS) skipped = true; }
    out.skipped = skipped;
    return JSON.stringify(out);`);
check('a great reaction reveals the pole that drove it, and both go into the diary',
    rv.great[0] === 'great' && rv.great[1] === 'Showman' && rv.great[2] === true && rv.great[3] === false
    && rv.great[4].join() === 'dlg2.diary.great,dlg2.diary.reveal', rv.great);
check('an awful reaction reveals its pole too', rv.awful.join() === 'awful,Homebody,true', rv.awful);
check('a merely bad reaction forces nothing', rv.secBad[0] === 'bad', rv.secBad);
check('the random fallback is 30%: primary while hidden, then the secondary, then nothing',
    near(rv.rates[0], 0.3, 0.025) && near(rv.rates[1], 0.3, 0.025) && rv.rates[2] === 0 && rv.skipped === false, rv.rates);
check('one rule everywhere: no separate pre-roll left in the gift and moment scenes',
    !/Rng\.next\(\) < 0\.35/.test(fs.readFileSync(root + 'js/dialogue.js', 'utf8')));

// ---------------------------------------------------------------- 4. first impressions and the diary
console.log('-- 4. hints + diary --');
const hint = J(`var out = {};
    var p = PlayerGen.makePlayer(HOME, { ability: 60, age: 19, position: 'CM' }); GameState.players.push(p);
    p.personality = { primary: 'mercenary', secondary: 'showman', revP: false, revS: false };
    Scouting.generateReport(p, 45); out.lowScout = [!!p.personality.hint, !!p.report.hint];
    delete p.report; Scouting.generateReport(p, 82); var h1 = JSON.stringify(p.personality.hint);
    out.chief = [p.personality.hint.axis, !!p.report.hint, Dialogue.hintText(p)];
    GameState.week += 3; Agency.signPlayer(p, 10, 10, 2);
    out.sameAfterSigning = JSON.stringify(p.personality.hint) === h1;
    var q = PlayerGen.makePlayer(HOME, { ability: 60, age: 19, position: 'CM' }); GameState.players.push(q);
    Agency.signPlayer(q, 10, 10, 2);
    out.signed = [!!q.personality.hint, q.personality.hint.axis === Dialogue.axisOf(q.personality.primary), typeof Dialogue.hintText(q)];
    q.personality.revP = true; out.afterReveal = Dialogue.hintText(q);
    var old = mk('hothead', 'loyal'); out.oldSave = [Dialogue.hintText(old), Dialogue.diary(old).hint];
    out.texts = [0, 1, 2, 3].map(function (a) { return I18n.t('dlg2.hint.' + a); });
    out.poleWords = ['Hothead', 'Professional', 'Showman', 'Humble', 'Homebody', 'Adventurer', 'Loyal', 'Mercenary'];
    return JSON.stringify(out);`);
check('a scout below Chief level gives no first impression', hint.lowScout.join() === 'false,false', hint.lowScout);
check('a Chief scout\'s report carries the hint for the axis of his PRIMARY pole (loyal/mercenary = 3)',
    hint.chief[0] === 3 && hint.chief[1] === true && hint.chief[2] === hint.texts[3], hint.chief);
check('the stored roll is kept when he signs', hint.sameAfterSigning === true);
check('signing rolls the hint; it shows while the pole behind it is hidden and goes once it is revealed',
    hint.signed.join() === 'true,true,string' && hint.afterReveal === null, hint);
check('an old save has no hint, and nothing is rolled in retrospect', hint.oldSave[0] === null && hint.oldSave[1] === null, hint.oldSave);
check('a hint names the axis, never a pole',
    hint.texts.every(t => t && t.indexOf('dlg2.') !== 0 && !hint.poleWords.some(w => t.toLowerCase().includes(w.toLowerCase()))), hint.texts);

const dy = J(`var p = mk('showman', 'homebody');
    for (var i = 0; i < 20; i++) Dialogue.addDiary(p, i % 2 ? 'dlg2.diary.great' : 'dlg2.diary.awful', { scene: 'postloss', choice: 'speech', i: i });
    var out = { len: p.diary.length, first: p.diary[0].vars.i, last: p.diary[11].vars.i, keysOnly: p.diary.every(function (e) { return Object.keys(e).sort().join() === 'abs,key,vars' && typeof e.key === 'string'; }) };
    Dialogue.ensureFacts(p); p.facts.family.discovered = true; p.facts.hobby.discovered = true; p.facts.favClub.discovered = true;
    p.personality.revP = true; Dialogue.rollHint(p);
    var d = Dialogue.diary(p); out.diary = d;
    var copy = JSON.parse(JSON.stringify(p)); out.sameAfterSave = JSON.stringify(Dialogue.diary(copy)) === JSON.stringify(d);
    p.personality.revP = false; out.hintWhileHidden = Dialogue.diary(p).hint;
    out.label = Dialogue.choiceLabel('postloss', 'speech').label;
    out.empty = Dialogue.diary(mk('hothead', 'loyal'));
    return JSON.stringify(out);`);
check('the diary is capped at 12 and drops the oldest', dy.len === 12 && dy.first === 8 && dy.last === 19, dy);
check('notes are stored as keys plus variables, never as sentences', dy.keysOnly === true);
check('the block shows revealed poles by name, the known facts, and the last 4 notes newest first',
    dy.diary.poles.join() === 'Showman' && dy.diary.facts.length === 3 && dy.diary.notes.length === 4
    && dy.diary.notes[0].includes(dy.label) && dy.diary.notes[0].includes('After the final') && !/dlg2\./.test(JSON.stringify(dy.diary)), dy.diary);
check('the hint line shows only while the pole behind it is hidden', dy.diary.hint === null && typeof dy.hintWhileHidden === 'string' && dy.hintWhileHidden.length > 5, dy);
check('the diary survives a save and a load unchanged', dy.sameAfterSave === true);
check('nothing known yet: an empty diary, not an error', dy.empty.poles.length === 0 && dy.empty.hint === null && dy.empty.facts.length === 0 && dy.empty.notes.length === 0, dy.empty);
const ui = J(`var p = mk('showman', 'homebody'); p.personality.revP = true;
    for (var i = 0; i < 5; i++) Dialogue.addDiary(p, 'dlg2.diary.great', { scene: 'gift', choice: 'praise' });
    var folded = UI.diaryBlock(p, { toggle: 'X()' }), open = UI.diaryBlock(p, { toggle: 'X()', open: true }), page = UI.diaryBlock(p, { facts: false });
    var count = function (h) { return (h.match(/dry__note/g) || []).length; };
    var card = ClientDetail.bondBlock(p);
    return JSON.stringify({ folded: count(folded), open: count(open), page: count(page), more: /\\+3/.test(folded), pole: /dry__pole">Showman</.test(folded),
        card: /dry__pole">Showman</.test(card), noMarker: !/suits|rubs|right choice/i.test(folded + card), empty: /dry__line--empty/.test(UI.diaryBlock(mk('hothead', 'loyal'), {})) });`);
check('the chat diary folds to two lines and opens on a tap; the client page shows it in full',
    ui.folded === 1 && ui.open === 4 && ui.page === 4 && ui.more && ui.pole && ui.card && ui.empty, ui);
check('the block names poles only: nothing says what suits him', ui.noMarker === true);

// ---------------------------------------------------------------- 5. the effect hooks, one per key
console.log('-- 5. effect hooks --');
// (a) complaintSpeed: weeks of BAD morale before a complaint opens
const cs = J(`function weeksToOpen(prim, sec, trials) {
        var p = mk(prim, sec), sum = 0, min = 99, max = 0;
        for (var t = 0; t < trials; t++) {
            p.moraleCase = null; p._badStreak = null; delete p._badNeed; p._moraleHist = null; p.bond = 5; p._lastAgentActionAbs = GameState.absWeek();
            var w = 0;
            while (!p.moraleCase && w < 12) { p.morale = { club: 70, time: 5, wage: 70, agent: 70 }; p._moraleHist = [{ club: 70, time: 5, wage: 70, agent: 70 }]; Sim._morale([]); w++; }
            sum += w; min = Math.min(min, w); max = Math.max(max, w);
        }
        p.agentId = null;   // out of the client list again
        return [sum / trials, min, max];
    }
    return JSON.stringify({ hot: weeksToOpen('hothead', 'loyal', 400), humble: weeksToOpen('humble', 'loyal', 400), even: weeksToOpen('loyal', 'adventurer', 40) });`);
check('complaintSpeed: an even-tempered client complains after exactly 4 bad weeks', cs.even.join() === '4,4,4', cs.even);
check('complaintSpeed: a hothead about 10% sooner (3 or 4 weeks, 3.64 on average)', near(cs.hot[0], 4 / 1.1, 0.12) && cs.hot[1] === 3 && cs.hot[2] === 4, cs.hot);
check('complaintSpeed: a humble man about 10% later (4 or 5 weeks, 4.44 on average)', near(cs.humble[0], 4 / 0.9, 0.12) && cs.humble[1] === 4 && cs.humble[2] === 5, cs.humble);
const esc = J(`function weeksToEscalate(prim, sec, trials) {
        var p = mk(prim, sec), sum = 0; p.bond = 5;
        for (var t = 0; t < trials; t++) {
            var aw = GameState.absWeek();
            p.moraleCase = { dim: 'agent', stage: 1, sinceAbsWeek: aw, promise: null }; p.morale = { club: 70, time: 70, wage: 70, agent: 5 }; p._moraleHist = [{ club: 70, time: 70, wage: 70, agent: 5 }];
            var w = 0, w0 = GameState.week, y0 = GameState.seasonStartYear;
            while (p.moraleCase.stage === 1 && w < 14) { GameState.week++; w++; Sim._moraleCases([]); }
            GameState.week = w0; GameState.seasonStartYear = y0; sum += w;
        }
        p.agentId = null; return sum / trials;
    }
    return JSON.stringify({ hot: weeksToEscalate('hothead', 'loyal', 300), humble: weeksToEscalate('humble', 'loyal', 300), even: weeksToEscalate('loyal', 'adventurer', 20) });`);
check('complaintSpeed: an open complaint escalates after 6 weeks, about 10% sooner for a hothead and later for a humble man',
    esc.even === 6 && near(esc.hot, 6 / 1.1, 0.15) && near(esc.humble, 6 / 0.9, 0.15), esc);

// (b) moraleSwing, homeCountryMorale, agentNeglect, benchPatience: one week of Sim._morale on the same man
const wk = J(`function week(prim, sec, club, setup) {
        var p = mk(prim, sec, club); p.morale = { club: 50, time: 50, wage: 50, agent: 80 };
        p._lastAgentActionAbs = GameState.absWeek(); p._weekApps = 1; p.wage = 20;   // badly underpaid: the wage bar falls
        if (setup) setup(p);
        Sim._morale([]);
        var m = { club: p.morale.club, time: p.morale.time, wage: p.morale.wage, agent: p.morale.agent, bench: Agency.benchPatience(p) };
        p.agentId = null; return m;
    }
    var neglect = function (p) { p._lastAgentActionAbs = GameState.absWeek() - 40; };
    var benched = function (p) { p._weekApps = 0; p._benchStreak = 7; p.squadRole = 'key'; };
    var w0 = GameState.week; GameState.week = 14;   // a normal league week (not a break: the bench counts)
    var out = { even: week('loyal', 'adventurer'), hot: week('hothead', 'adventurer'), pro: week('professional', 'adventurer'),
        home: week('homebody', 'mercenary'), homeAbroad: week('homebody', 'mercenary', ABROAD), evenAbroad: week('mercenary', 'showman', ABROAD), merc: week('mercenary', 'showman'),
        nEven: week('mercenary', 'adventurer', null, neglect), nLoyal: week('loyal', 'adventurer', null, neglect), nLoyalSec: week('adventurer', 'loyal', null, neglect),
        bEven: week('mercenary', 'adventurer', null, benched), bHumble: week('humble', 'adventurer', null, benched) };
    GameState.week = w0;
    return JSON.stringify(out);`);
const d = (m, k) => m[k] - 50;
check('moraleSwing: a hothead\'s club, time and wage morale move 1.1x as far in a week, a professional\'s 0.9x',
    near(d(wk.hot, 'club') / d(wk.merc, 'club'), 1.1, 0.02) && near(d(wk.pro, 'club') / d(wk.merc, 'club'), 0.9, 0.02)
    && near(d(wk.hot, 'time') / d(wk.merc, 'time'), 1.1, 0.02) && near(d(wk.pro, 'time') / d(wk.merc, 'time'), 0.9, 0.02)
    && d(wk.hot, 'wage') < d(wk.merc, 'wage') * 1.0 && Math.abs(d(wk.hot, 'wage')) > Math.abs(d(wk.pro, 'wage')), wk);
check('moraleSwing leaves the agent bar alone', wk.hot.agent === wk.merc.agent && wk.pro.agent === wk.merc.agent, wk);
check('homeCountryMorale: a homebody\'s club morale climbs faster at a club in his own country, and not abroad',
    wk.home.club > wk.merc.club && wk.homeAbroad.club === wk.evenAbroad.club, [wk.home.club, wk.merc.club, wk.homeAbroad.club, wk.evenAbroad.club]);
check('agentNeglect: a neglected loyal client loses agent morale 10% slower (6% as his secondary)',
    near(80 - wk.nEven.agent, 0.25, 1e-9) && near(80 - wk.nLoyal.agent, 0.225, 1e-9) && near(80 - wk.nLoyalSec.agent, 0.235, 1e-9), [wk.nEven.agent, wk.nLoyal.agent, wk.nLoyalSec.agent]);
check('benchPatience: a humble man takes a week on the bench 1.1x better',
    near(wk.bEven.bench / wk.bHumble.bench, 1.1, 1e-6) && d(wk.bHumble, 'time') > d(wk.bEven, 'time') && d(wk.bEven, 'time') < 0, [wk.bEven, wk.bHumble]);

// (c) wageAsk, renewalAtClub
const wg = J(`var p = mk('loyal', 'adventurer'), base = Agency.marketWage(p, HOME), out = {};
    var ask = function (prim, sec, club) { setP(p, prim, sec); return Agency.wageExpect(p, club) / Agency.marketWage(p, club); };
    out.even = ask('adventurer', 'hothead', HOME); out.showman = ask('showman', 'adventurer', HOME); out.humble = ask('humble', 'adventurer', HOME);
    out.merc = ask('mercenary', 'adventurer', HOME); out.loyalHere = ask('loyal', 'adventurer', HOME); out.loyalElsewhere = ask('loyal', 'adventurer', ABROAD);
    p.agentId = null; return JSON.stringify(out);`);
check('wageAsk: a showman rates himself 5% higher, a humble man 5% lower, a mercenary 10% higher',
    wg.even === 1 && near(wg.showman, 1.05, 1e-9) && near(wg.humble, 0.95, 1e-9) && near(wg.merc, 1.10, 1e-9), wg);
check('renewalAtClub: a loyal man asks 10% less of the club he is at, and nothing less of anyone else',
    near(wg.loyalHere, 0.9, 1e-9) && wg.loyalElsewhere === 1, wg);
const rn = J(`function renew(prim, sec, term) {
        var p = mk(prim, sec); p.clubId = HOME.id; p.morale.club = 40; p.contractUntilSeason = GameState.seasonStartYear + 1; p._renewSeason = null;
        var mail = GameState.addMail({ playerId: p.id, kind: 'renewal', subject: 'x', body: 'x', offer: { playerId: p.id, clubId: HOME.id, proposedWage: p.wage, proposedTermSeasons: term }, ttl: 4 });
        var r = Agency.acceptRenewal(mail, p.wage, null, term);
        var gain = p.morale.club - 40; p.agentId = null; return r.ok ? gain : -1;
    }
    return JSON.stringify({ even: renew('mercenary', 'showman', 3), loyal: renew('loyal', 'showman', 3), homeLong: renew('homebody', 'showman', 5), homeShort: renew('homebody', 'showman', 1),
        advLong: renew('adventurer', 'showman', 5), advShort: renew('adventurer', 'showman', 2), homeMid: renew('homebody', 'showman', 3) });`);
check('renewing lifts club morale by 20; 22 for a loyal man (he signs more gladly)', rn.even === 20 && rn.loyal === 22, rn);
check('contractLengthLong: a long renewal suits a homebody (+10%) and a short one does not; the reverse for an adventurer; 3 years is neutral',
    rn.homeLong === 22 && rn.homeShort === 18 && rn.advLong === 18 && rn.advShort === 22 && rn.homeMid === 20, rn);

// (d) offerPayWeight, contractLengthLong and abroadOffer in the offer stars
const kn = J(`var p = mk('loyal', 'hothead'); p.wage = 1000; Dialogue.ensureFacts(p); p.facts.ambition = { type: 'cup', fulfilled: true };
    var k = function (prim, sec, club, offer) { setP(p, prim, sec); var r = Agency.moveKeenness(p, club, offer); return [r.score, r.reasons.join()]; };
    var base = { role: 'key', wage: 1500 };
    var out = { even: k('loyal', 'hothead', HOME, base), merc: k('mercenary', 'hothead', HOME, base), mercSec: k('hothead', 'mercenary', HOME, base),
        t3: k('homebody', 'hothead', HOME, { role: 'key', wage: 1000, term: 3 }), t5: k('homebody', 'hothead', HOME, { role: 'key', wage: 1000, term: 5 }), t1: k('homebody', 'hothead', HOME, { role: 'key', wage: 1000, term: 1 }),
        a5: k('adventurer', 'hothead', HOME, { role: 'key', wage: 1000, term: 5 }), a1: k('adventurer', 'hothead', HOME, { role: 'key', wage: 1000, term: 1 }), e5: k('loyal', 'hothead', HOME, { role: 'key', wage: 1000, term: 5 }),
        e3: k('loyal', 'hothead', HOME, { role: 'key', wage: 1000, term: 3 }),
        abEven: k('loyal', 'hothead', ABROAD, { role: 'key', wage: 1000 }), abHome: k('homebody', 'hothead', ABROAD, { role: 'key', wage: 1000 }), abHomeSec: k('hothead', 'homebody', ABROAD, { role: 'key', wage: 1000 }),
        abAdv: k('adventurer', 'hothead', ABROAD, { role: 'key', wage: 1000 }) };
    p.agentId = null; return JSON.stringify(out);`);
check('offerPayWeight: a 50% rise is worth 1.5 points, 1.65 to a mercenary (1.59 as his secondary)',
    near(kn.merc[0] - kn.even[0], 0.15, 0.051) && kn.merc[0] > kn.mercSec[0] && kn.mercSec[0] >= kn.even[0], [kn.even, kn.merc, kn.mercSec]);
check('contractLengthLong: 5 years lifts a homebody\'s stars and lowers an adventurer\'s by 0.6 points; 1 year the reverse; 3 years nothing',
    near(kn.t5[0] - kn.t3[0], 0.6, 0.051) && near(kn.t1[0] - kn.t3[0], -0.6, 0.051) && near(kn.a5[0] - kn.e5[0], -0.6, 0.051) && near(kn.a1[0] - kn.e3[0], 0.6, 0.051) && kn.e5[0] === kn.e3[0], kn);
check('the length of the deal is never named among the reasons', !Object.values(kn).some(v => /_term/.test(v[1])), kn);
check('abroadOffer reproduces the old rule: a homebody -1 abroad (primary or secondary alike), an adventurer +1',
    near(kn.abHome[0] - kn.abEven[0], -1, 0.051) && kn.abHomeSec[0] === kn.abHome[0] && near(kn.abAdv[0] - kn.abEven[0], 1, 0.051)
    && /abroad/.test(kn.abHome[1]) && /adventure/.test(kn.abAdv[1]), [kn.abEven, kn.abHome, kn.abHomeSec, kn.abAdv]);

// (e) bigMomentMorale and goodSeasonWageJump: the season-end lift
const hf = J(`function season(prim, sec) {
        var p = mk(prim, sec), y = GameState.seasonStartYear;
        var c = statBucket(p, y, p.clubId, false, false, Clubs.getClubById(p.clubId).division); c.apps = 30; c.ratingSum = 30 * 7.8;
        p.morale = { club: 30, time: 30, wage: 60, agent: 30 }; p._hotFormSeason = null;
        Sim._hotForm(y, []);
        var m = { club: p.morale.club - 30, time: p.morale.time - 30, wage: p.morale.wage - 60, agent: p.morale.agent - 30 };
        p.agentId = null; return m;
    }
    return JSON.stringify({ even: season('loyal', 'adventurer'), show: season('showman', 'adventurer'), pro: season('professional', 'adventurer') });`);
check('bigMomentMorale: a season to remember lifts a showman 1.1x as much (club +33, time +17, agent +7)',
    hf.even.club === 30 && hf.even.time === 15 && hf.even.agent === 6 && hf.show.club === 33 && hf.show.time === 17 && hf.show.agent === 7 && hf.show.wage === hf.even.wage, hf);
check('goodSeasonWageJump: the "I could earn more" dip is 10 points, 9 for a professional (and his other gains are untouched)',
    hf.even.wage === -10 && hf.pro.wage === -9 && hf.pro.club === 30 && hf.pro.time === 15, hf);

// (f) cardChance and ratingVariance
// The youth-side sim draws the same rolls whatever comes of them, so the same seed gives the same
// matches roll for roll: the hothead's cards must be the other man's cards plus some, exactly.
const yt = J(`var P = mk('loyal', 'adventurer'); P.onLoanAt = 'u21:' + P.clubId; P.position = 'CB';
    Agency.clients().forEach(function (x) { if (x !== P) x.agentId = null; });
    function youth(prim, sec, n) {
        setP(P, prim, sec); P.stats = {}; Rng.seed(606);
        var got = [];
        for (var i = 0; i < n; i++) {
            var c = statBucket(P, GameState.seasonStartYear, P.onLoanAt, true, true, 'U21'), y0 = c.yellow, r0 = c.red, s0 = c.ratingSum;
            Sim._simU21(); got.push([c.yellow - y0 + c.red - r0, c.ratingSum - s0]);
        }
        return got;
    }
    var e = youth('loyal', 'adventurer', 6000), h = youth('hothead', 'adventurer', 6000), pr = youth('professional', 'adventurer', 6000), hs = youth('adventurer', 'hothead', 6000);
    var cards = function (a) { return a.reduce(function (s, x) { return s + x[0]; }, 0); };
    var sd = function (a) { var m = a.reduce(function (s, x) { return s + x[1]; }, 0) / a.length; return Math.sqrt(a.reduce(function (s, x) { return s + (x[1] - m) * (x[1] - m); }, 0) / a.length); };
    var superset = e.every(function (x, i) { return h[i][0] >= x[0]; });
    P.onLoanAt = null; P.agentId = null;
    return JSON.stringify({ even: cards(e), hot: cards(h), hotSec: cards(hs), pro: cards(pr), superset: superset, sdEven: sd(e), sdPro: sd(pr), sdHot: sd(h) });`);
check('cardChance (youth side): every card the even-tempered man gets, the hothead gets too, and about 10% more',
    yt.superset && yt.hot > yt.even && near(yt.hot / yt.even, 1.1, 0.04) && yt.pro === yt.even && yt.hotSec > yt.even && yt.hotSec < yt.hot, yt);
// (the random term is a bounded draw with a true spread of sd/3; narrowing it to 0.9x removes 19% of ITS
//  variance, which is what must be missing from the total)
check("ratingVariance (youth side): the random part of a professional's rating is 0.9x as wide; a hothead's is untouched",
    yt.sdPro < yt.sdEven && near(yt.sdEven * yt.sdEven - yt.sdPro * yt.sdPro, 0.19 * Math.pow(0.5 / 3, 2), 0.0008) && yt.sdHot === yt.sdEven, yt);
// The league engine: one man at a club where nobody else of yours plays, in seeded matches. The runs are
// not roll-for-roll identical here (his form feeds his selection).
const mt = J(`var P = mk('loyal', 'adventurer', QUIET); P.squadRole = 'key'; P.position = 'CB'; P.ability = 74;
    GameState.week += 1;   // a new week: the squads are indexed again, with him in
    var squad = GameState.players.filter(function (x) { return effectiveClubId(x) === QUIET.id; }).map(function (x) { return [x, JSON.stringify(x)]; });
    function matches(prim, sec, n) {
        squad.forEach(function (s) { var x = s[0]; Object.keys(x).forEach(function (k) { delete x[k]; }); Object.assign(x, JSON.parse(s[1])); });
        setP(P, prim, sec);
        var div = QUIET.division, cards = 0, apps = 0, sum = 0, sq = 0, fresh = JSON.stringify(P);
        Rng.seed(4242);
        for (var i = 0; i < n; i++) {
            // he starts every match as the same man (no ban, no form run carried over)
            Object.keys(P).forEach(function (k) { delete P[k]; }); Object.assign(P, JSON.parse(fresh));
            var ap = League.assignStats(QUIET.id, div, 1, 1) || [];
            var me = ap.find(function (a) { return a.p === P; });
            if (!me) continue;
            apps++; cards += (me.yellow || 0) + (me.red || 0);
        }
        return { apps: apps, cards: cards / apps };
    }
    // Read off totals, a 10% effect drowns in the noise of who gets picked. So the effect is turned up
    // until it cannot be missed: at ten times the card rate a centre-back is carded in every match.
    var even = matches('loyal', 'adventurer', 400);
    var clamp0 = PERSONALITY.CLAMP, hot0 = PERSONALITY_EFFECTS.cardChance.hothead;
    PERSONALITY.CLAMP = [0, 20]; PERSONALITY_EFFECTS.cardChance.hothead = 9;
    var out = { even: even, hot: matches('hothead', 'adventurer', 400), other: matches('professional', 'adventurer', 400) };
    PERSONALITY.CLAMP = clamp0; PERSONALITY_EFFECTS.cardChance.hothead = hot0;
    // the spread the engine asks for in one match, per temperament (the draw itself is watched)
    var g0 = PlayerGen.gauss, seen = [];
    PlayerGen.gauss = function (m, sd) { seen.push(Math.round(sd * 1000) / 1000); return g0.call(PlayerGen, m, sd); };
    // (a match he plays in: since the 4-3-3 line-ups he is sometimes left out of one, so it is replayed until he is in)
    var spread = function (prim) { setP(P, prim, 'adventurer'); for (var t = 0; t < 30; t++) { P._suspended = 0; P.injury = null; seen = []; var ap = League.assignStats(QUIET.id, QUIET.division, 1, 1) || []; if (ap.some(function (a) { return a.p === P; })) break; } return seen.filter(function (x) { return x === 0.558; }).length + '/' + seen.filter(function (x) { return x === 0.62; }).length; };
    out.spread = { even: spread('loyal'), pro: spread('professional'), hot: spread('hothead') };
    PlayerGen.gauss = g0;
    P.agentId = null; Rng.seed(99);
    return JSON.stringify(out);`);
check('the league harness really plays him', mt.even.apps > 250 && mt.hot.apps > 250 && mt.other.apps > 250, mt);
check('cardChance (league matches): the multiplier reaches the card roll (turned up to 10x, a hothead is carded every match; nobody else is)',
    mt.hot.cards === 1 && mt.even.cards < 0.3 && mt.other.cards < 0.3, mt);
check("ratingVariance (league matches): only the professional's match-to-match draw is narrowed (0.62 -> 0.558), nobody else's",
    /^0\//.test(mt.spread.even) && /^1\//.test(mt.spread.pro) && /^0\//.test(mt.spread.hot)
    && +mt.spread.pro.split('/')[1] >= 8 && +mt.spread.even.split('/')[1] >= 9, mt.spread);

// (g) sponsorValue: the same seeded approach, with and without the pole
// (small deals are rounded to the nearest 10 a week, so the 10% is read off many approaches)
const sp = J(`function approaches(prim, sec, n) {
        var p = mk(prim, sec); p.ability = 80; p.age = 26; p.sponsorDeals = [];
        Agency.clients().forEach(function (x) { if (x !== p) x._sponsorSeason = GameState.seasonStartYear; });
        Rng.seed(777); var total = 0, got = 0;
        for (var i = 0; i < 40 * n && got < n; i++) {
            p._sponsorSeason = null; Sim._sponsorOffers([]);
            var m = GameState.inbox.find(function (x) { return x.kind === 'sponsor' && x.offer.playerId === p.id; });
            if (m) { got++; total += m.offer.options.reduce(function (s, o) { return s + o.weekly * 52 + o.annual; }, 0); GameState.removeMail(m.id); }
        }
        p.agentId = null;
        return [got, total];
    }
    return JSON.stringify({ even: approaches('loyal', 'adventurer', 150), show: approaches('showman', 'adventurer', 150) });`);
check('sponsorValue: the same approaches are worth about 10% more for a showman',
    sp.even[0] === 150 && sp.show[0] === 150 && near(sp.show[1] / sp.even[1], 1.1, 0.03), sp);

// ---------------------------------------------------------------- 6. an old save runs a season
console.log('-- 6. old save --');
const old = J(`Rng.seed(31); Clubs.init(); GameState.startNewGame('Netherlands', 'Old', 'Alex Mercer'); GameState.save = function () {};
    var pool = GameState.players.filter(function (p) { return !p.agentId && p.clubId && !p.onLoanAt && !p.retired && p.age >= 19 && p.age <= 30; });
    for (var i = 0; i < 14; i++) { var p = pool[i * 7]; p.agentId = 'me'; p.everClient = true; p.wageCommission = 10; p.sponsorCommission = 10; p.repUntilSeason = GameState.seasonStartYear + 3; Dialogue.ensurePersonality(p); }
    // what a save from before this work looks like: a personality, but no hint, no diary, and a
    // dressing-room word stored the old way
    Agency.clients().forEach(function (p) { delete p.personality.hint; delete p.diary; delete p._badNeed; });
    var first = Agency.clients()[0]; first._finalTalk = { matchId: 'old', choice: 'calm', matched: true };
    var s0 = GameState.seasonStartYear, weeks = 0;
    while (!(GameState.seasonStartYear === s0 + 1 && GameState.week >= 2) && weeks < 60) { Sim.advanceWeek(); weeks++; }
    var cl = Agency.clients(), p0 = cl[0];
    var out = { weeks: weeks, clients: cl.length, rolled: GameState.seasonStartYear === s0 + 1, noHint: cl.every(function (p) { return !p.personality.hint; }),
        diaryOk: cl.every(function (p) { return p.diary === undefined || Array.isArray(p.diary); }) };
    // and every kind of chat still works on such a client
    p0.moraleCase = { dim: 'time', stage: 1, sinceAbsWeek: GameState.absWeek(), promise: null }; p0._talkCooldownAbs = null;
    var sc = Dialogue.buildComplaintScene(p0), rc = Dialogue.resolveComplaint(p0, 'listen');
    var g = Dialogue.buildGiftScene(p0, 'small', false), rg = Dialogue.resolveGiftClose(p0, 'praise');
    var ck = Dialogue.buildCheckinScene(p0), rk = Dialogue.resolveCheckin(p0, 'q-none');
    var mo = Dialogue.buildMomentScene({ type: 'hattrick', playerId: p0.id }), rm = Dialogue.resolveMoment(p0, mo, 'praise');
    out.chats = !!(sc && rc.ok && rc.reply && g && rg.ok && rg.reply && ck && rk.ok && rk.reply && mo && rm.ok && rm.reply);
    out.block = UI.diaryBlock(p0, {}).length > 20;
    return JSON.stringify(out);`);
check('an old save (no hint, no diary) runs a whole season and rolls over', old.rolled && old.weeks <= 56 && old.clients > 5, old);
check('nothing is invented in retrospect: still no hint, and any diary is a real one', old.noHint && old.diaryOk, old);
check('every kind of chat still works on a client from an old save', old.chats && old.block, old);

check('no errors logged', errors.length === 0, errors.slice(0, 3));
console.log(failed ? '\n*** SOME CHECKS FAILED ***' : '\nAll personality phase 1 checks passed.');
process.exitCode = failed ? 1 : 0;
