// I18n.agree: the little word in front of an inserted name in Italian and French.
//   "il {club}" + Amsterdam  -> "l'Amsterdam"      "il {club}" + Stuttgart -> "lo Stuttgart"
//   "de {name}" + Alex       -> "d'Alex"           "du {club}" + Ajax      -> "de l'Ajax"
// The rules live in one place (js/i18n.js) and run wherever names are put into translated text:
// I18n.t, Dialogue.fill and LiveSim.renderPiece. This test pins the rules, the three call sites,
// and that no other language and no English fallback line is ever touched.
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

// ---------------------------------------------------------------- 1. the rules
console.log('-- 1. rules --');
// "@" stands for the mark in front of an inserted value
const CASES = {
    it: [
        ['Il @Amsterdam White ha vinto', "L'Amsterdam White ha vinto"], ['al @Eindhoven', "all'Eindhoven"], ['del @Ajax', "dell'Ajax"], ['dal @Utrecht', "dall'Utrecht"],
        ['nel @Arsenal', "nell'Arsenal"], ['sul @Inter', "sull'Inter"], ['col @Arnhem', "con l'Arnhem"], ['quel @Empoli', "quell'Empoli"], ['il @Hull City', "l'Hull City"],
        ['contro il @Stuttgart Red', 'contro lo Stuttgart Red'], ['Al @Schalke', 'Allo Schalke'], ['del @Sporting', 'dello Sporting'], ['dal @Zwolle', 'dallo Zwolle'],
        ['il @Sheffield', 'lo Sheffield'], ['il @Xamax', 'lo Xamax'], ['il @Young Boys', 'lo Young Boys'], ['il @Yverdon', "l'Yverdon"], ['un @Sporting', 'uno Sporting'],
        ['la @Atalanta', "l'Atalanta"], ['alla @Eerste Liga', "all'Eerste Liga"], ['della @Erste Liga', "dell'Erste Liga"], ['una @Atalanta', "un'Atalanta"],
        // nothing to do, or nothing it can know
        ['il @München Red', 'il München Red'], ['il @Sassuolo', 'il Sassuolo'], ['la @Premier', 'la Premier'], ['il @SC Freiburg', 'il SC Freiburg'], ['il @PSV', 'il PSV'],
        ['il @St. Gallen Green', 'il St. Gallen Green'], ['il @100', 'il 100'], ['il @€3,000', 'il €3,000'], ['un @Arsenal', 'un Arsenal'], ['tranquillo @Alex', 'tranquillo Alex'],
        // initials that start with a vowel sound are safe
        ['il @AZ', "l'AZ"], ['il @HSV', "l'HSV"],
        // several in one sentence, and markup around the value
        ['il @Sparta e il @Inter', "lo Sparta e l'Inter"], ['il <b>@Arnhem</b>', "l'<b>Arnhem</b>"], ['il @<span>Sporting</span>', 'lo <span>Sporting</span>'],
    ],
    fr: [
        ['le contrat de @Alex Mercer', "le contrat d'Alex Mercer"], ['que @Emre', "qu'Emre"], ['Que @Omar', "Qu'Omar"], ['le @Ajax', "l'Ajax"], ['la @Eredivisie', "l'Eredivisie"],
        ['du @Ajax', "de l'Ajax"], ['Du @Olympique', "De l'Olympique"], ['au @Inter', "à l'Inter"], ['Au @Inter', "À l'Inter"], ['près de @Amsterdam', "près d'Amsterdam"],
        ['puisque @Alex', "puisqu'Alex"], ['lorsque @Ivan', "lorsqu'Ivan"], ['de @Yverdon', "d'Yverdon"], ['de @Écosse', "d'Écosse"], ['de @Œuvre', "d'Œuvre"],
        ['de @Bruno', 'de Bruno'], ['la @Bundesliga', 'la Bundesliga'], ['de @Young Boys', 'de Young Boys'], ['de @Hambourg', 'de Hambourg'], ['de @8 buts', 'de 8 buts'],
        ['pour @le golf', 'pour le golf'], ['à @Amsterdam', 'à Amsterdam'], ['avec @Italie', 'avec Italie'],
        ['de @Ajax et de @Utrecht', "d'Ajax et d'Utrecht"], ['de <b>@Ivan</b>', "d'<b>Ivan</b>"], ['le @<i>Arsenal</i>', "l'<i>Arsenal</i>"],
    ],
};
for (const loc of Object.keys(CASES)) {
    const got = J(`var M = I18n.MARK; return JSON.stringify(${JSON.stringify(CASES[loc].map(c => c[0]))}.map(function (s) { return I18n.agree(s.split('@').join(M), '${loc}'); }));`);
    const bad = CASES[loc].map((c, i) => [c[0], got[i], c[1]]).filter(x => x[1] !== x[2]);
    check(`${loc}: ${CASES[loc].length} cases come out right` + (bad.length ? ` (wrong: ${bad.slice(0, 4).map(x => x[0] + ' -> ' + x[1] + ', want ' + x[2]).join(' || ')})` : ''), bad.length === 0);
}
const basics = J(`var M = I18n.MARK, out = {};
    out.marks = I18n.LANGS.map(function (l) { return l.code + ':' + (I18n.mark(l.code) ? 1 : 0); }).join();
    out.others = ['en', 'de', 'es', 'nl', 'pt'].map(function (l) { return I18n.agree('de ' + M + 'Ajax, il ' + M + 'Inter', l); });
    out.noMark = I18n.agree('de Ajax, il Inter', 'it') + ' | ' + I18n.agree('de Ajax', 'fr');
    out.clean = ['it', 'fr', 'en'].map(function (l) { return I18n.agree('il ' + M + 'Ajax ' + M + M + 'x', l).indexOf(M); });
    return JSON.stringify(out);`);
check('only Italian and French mark their values', basics.marks === 'en:0,de:0,es:0,fr:1,pt:0,it:1,nl:0', basics.marks);
check('another language is never changed (the marks are just removed)', basics.others.every(s => s === 'de Ajax, il Inter'), basics.others);
check('text without a mark is never changed: what the translator wrote stays', basics.noMark === 'de Ajax, il Inter | de Ajax', basics.noMark);
check('no mark is ever left in the result', basics.clean.every(i => i === -1), basics.clean);

// ---------------------------------------------------------------- 2. I18n.t
console.log('-- 2. I18n.t --');
const tt = J(`var out = {};
    I18n.register('it', { 'zz.a': 'Il {club} ha battuto il {opp}, e {name} era al {dest}.', 'zz.b': 'Offerta del {club}: {amt}' });
    I18n.register('fr', { 'zz.a': 'Le contrat de {name} à {club}, plus que {other} et que le {comp}.', 'zz.b': 'Offre de {club} : {amt}' });
    I18n.register('en', { 'zz.a': 'il {club} de {name} il {opp} al {dest} {other} le {comp}', 'zz.b': 'de {club} {amt}', 'zz.onlyEn': 'il {club} de {name}' });
    I18n.register('de', { 'zz.a': 'Der Vertrag von {name} bei {club}' });
    I18n.locale = 'it';
    out.it = [I18n.t('zz.a', { club: 'Amsterdam White', opp: 'Stuttgart Red', name: 'Alex Mercer', dest: 'Inter' }), I18n.t('zz.a', { club: 'München Red', opp: 'Bremen Green', name: 'X', dest: 'Milan' }),
        I18n.t('zz.b', { club: '<b>Ajax</b>', amt: '€1,000' }), I18n.t('zz.onlyEn', { club: 'Ajax', name: 'Alex' }), I18n.t('zz.b')];
    I18n.locale = 'fr';
    out.fr = [I18n.t('zz.a', { name: 'Alex Mercer', club: 'Amsterdam', other: 'Emre', comp: 'Eredivisie' }), I18n.t('zz.a', { name: 'Bruno', club: 'Paris', other: 'Luc', comp: 'Bundesliga' }),
        I18n.t('zz.b', { club: 'Utrecht', amt: '€8,000' }), I18n.t('zz.onlyEn', { club: 'Ajax', name: 'Alex' })];
    I18n.locale = 'de'; out.de = I18n.t('zz.a', { name: 'Alex', club: 'Ajax' });
    I18n.locale = 'en'; out.en = I18n.t('zz.a', { club: 'Ajax', name: 'Alex', opp: 'Inter', dest: 'Arsenal', other: 'Emre', comp: 'Eredivisie' });
    // every real string of the two packs, filled with awkward values: never a mark, never a lost value
    var leaks = [], lost = [], n = 0;
    ['it', 'fr'].forEach(function (loc) {
        I18n.locale = loc;
        Object.keys(I18n.packs[loc]).forEach(function (k) {
            var keys = (String(I18n.packs[loc][k]).match(/\\{(\\w+)\\}/g) || []).map(function (x) { return x.slice(1, -1); });
            if (!keys.length) return;
            var vars = {}; keys.forEach(function (x, i) { vars[x] = ['Amsterdam White', 'Stuttgart Red', 'Alex Mercer', 'Inter', 'Yverdon'][i % 5]; });
            var s = I18n.t(k, vars); n++;
            if (s.indexOf(I18n.MARK) >= 0) leaks.push(k);
            if (!keys.every(function (x) { return s.indexOf(vars[x]) >= 0; })) lost.push(k);
        });
    });
    I18n.locale = 'en';
    out.sweep = [n, leaks.length, lost.length, leaks.slice(0, 3), lost.slice(0, 3)];
    return JSON.stringify(out);`);
check('it: "Il {club}", "il {opp}", "al {dest}" bend to the names',
    tt.it[0] === "L'Amsterdam White ha battuto lo Stuttgart Red, e Alex Mercer era all'Inter." && tt.it[1] === 'Il München Red ha battuto il Bremen Green, e X era al Milan.', tt.it);
check('it: markup around a value is kept, and a string with no values is returned as it is', tt.it[2] === "Offerta dell'<b>Ajax</b>: €1,000" && tt.it[4] === 'Offerta del {club}: {amt}', tt.it);
check('fr: "de {name}", "que {other}", "le {comp}" bend to the names',
    tt.fr[0] === "Le contrat d'Alex Mercer à Amsterdam, plus qu'Emre et que l'Eredivisie." && tt.fr[1] === 'Le contrat de Bruno à Paris, plus que Luc et que le Bundesliga.' && tt.fr[2] === "Offre d'Utrecht : €8,000", tt.fr);
check('a line that fell back to English is not treated as Italian or French', tt.it[3] === 'il Ajax de Alex' && tt.fr[3] === 'il Ajax de Alex', [tt.it[3], tt.fr[3]]);
check('German and English come out exactly as before', tt.de === 'Der Vertrag von Alex bei Ajax' && tt.en === 'il Ajax de Alex il Inter al Arsenal Emre le Eredivisie', [tt.de, tt.en]);
check(`all ${tt.sweep[0]} Italian and French strings with values: no mark leaks and no value is lost`, tt.sweep[0] > 1500 && tt.sweep[1] === 0 && tt.sweep[2] === 0, tt.sweep);

// ---------------------------------------------------------------- 3. the chats and the live commentary
console.log('-- 3. Dialogue.fill and LiveSim.renderPiece --');
const dl = J(`var out = {};
    Rng.seed(8); Clubs.init(); GameState.startNewGame('Netherlands', 'Testers', 'Alex Mercer'); GameState.save = function () {};
    var club = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1; });
    var p = PlayerGen.makePlayer(club, { ability: 70, age: 25, position: 'ST' }); p.agentId = 'me'; p.name = 'Emre Aksoy'; p.bond = 60; GameState.players.push(p);
    var real = club.name; club.name = 'Amsterdam White';
    I18n.locale = 'it';
    out.it = [Dialogue.fill('Il {favclub}. Già.', p, { favclub: 'Eindhoven Blue' }), Dialogue.fill('dopo ogni partita del {favclub}', p, { favclub: 'Sporting' }),
        Dialogue.fill('Sono al {club} da un po\\'.', p, {}), Dialogue.fill('contro il {opponent}, per il {club}', p, { opponent: 'München Red' }),
        Dialogue.fill('una giornata per {hobby}', p, { hobby: 'chess' }), Dialogue.fill('{favclub}? Tutto.', p, { favclub: 'ajax' })];
    I18n.locale = 'fr';
    out.fr = [Dialogue.fill('après chaque match de {favclub}', p, { favclub: 'Eindhoven Blue' }), Dialogue.fill('plus que {newclub}, et de {name}', p, { newclub: 'Inter' }),
        Dialogue.fill('Je suis à {club}. Rien contre {club}.', p, {}), Dialogue.fill('une journée pour {hobby}', p, { hobby: 'chess' }), Dialogue.fill('de {favclub}', p, { favclub: 'Paris Red' })];
    I18n.locale = 'de'; out.de = Dialogue.fill('nach jedem Spiel von {favclub} bei {club}', p, { favclub: 'Eindhoven Blue' });
    I18n.locale = 'en'; out.en = Dialogue.fill('after every {favclub} game at {club}, de {name}', p, { favclub: 'Eindhoven Blue' });
    // the live commentary: a translated piece bends, an untranslated one is left as English
    var ctx = { oppName: 'Arnhem Yellow', teamName: 'Stuttgart Red' }, pl = { name: 'Emre Aksoy' };
    var piece = { text: 'XY for xy (player\\'s team) against yx (opposition team)', tr: { it: 'Il yx (opposition team) soffre, palla del xy (player\\'s team), tiro di XY', fr: 'Le yx (opposition team) recule, ballon du xy (player\\'s team), quel geste de XY' } };
    I18n.locale = 'it'; out.liveIt = LiveSim.renderPiece(piece, pl, ctx);
    I18n.locale = 'fr'; out.liveFr = LiveSim.renderPiece(piece, pl, ctx);
    I18n.locale = 'it'; out.liveNoTr = LiveSim.renderPiece({ text: 'il xy (player\\'s team) de XY' }, pl, ctx);
    I18n.locale = 'en'; out.liveEn = LiveSim.renderPiece(piece, pl, ctx);
    out.marks = JSON.stringify(out).indexOf(I18n.MARK);
    club.name = real;
    return JSON.stringify(out);`);
check('it chat: "Il {favclub}" -> "L\'Eindhoven", "del {favclub}" -> "dello Sporting", "al {club}" -> "all\'Amsterdam"; a consonant keeps "il"',
    dl.it[0] === "L'Eindhoven Blue. Già." && dl.it[1] === 'dopo ogni partita dello Sporting' && dl.it[2] === "Sono all'Amsterdam White da un po'." && dl.it[3] === "contro il München Red, per l'Amsterdam White", dl.it);
check('it chat: a hobby that brings its own article is left alone, and a value that opens a sentence still gets its capital', dl.it[4] === 'una giornata per gli scacchi' && dl.it[5] === 'Ajax? Tutto.', dl.it);
check('fr chat: "de {favclub}" -> "d\'Eindhoven", "que {newclub}" -> "qu\'Inter", "de {name}" -> "d\'Emre"; "à {club}" and a consonant are untouched',
    dl.fr[0] === "après chaque match d'Eindhoven Blue" && dl.fr[1] === "plus qu'Inter, et d'Emre Aksoy" && dl.fr[2] === 'Je suis à Amsterdam White. Rien contre Amsterdam White.' && dl.fr[3] === 'une journée pour les échecs' && dl.fr[4] === 'de Paris Red', dl.fr);
check('German and English chats come out exactly as before', dl.de === 'nach jedem Spiel von Eindhoven Blue bei Amsterdam White' && dl.en === 'after every Eindhoven Blue game at Amsterdam White, de Emre Aksoy', [dl.de, dl.en]);
check('it commentary: "Il yx" -> "L\'Arnhem", "del xy" -> "dello Stuttgart"', dl.liveIt === "L'Arnhem Yellow soffre, palla dello Stuttgart Red, tiro di Emre Aksoy", dl.liveIt);
check('fr commentary: "Le yx" -> "L\'Arnhem", "de XY" -> "d\'Emre"; "du Stuttgart" stays', dl.liveFr === "L'Arnhem Yellow recule, ballon du Stuttgart Red, quel geste d'Emre Aksoy", dl.liveFr);
check('a commentary piece without a translation is left as English', dl.liveNoTr === 'il Stuttgart Red de Emre Aksoy' && dl.liveEn === 'Emre Aksoy for Stuttgart Red against Arnhem Yellow', [dl.liveNoTr, dl.liveEn]);
check('no mark in anything the chats or the commentary return', dl.marks === -1, dl.marks);

check('no engine errors were logged', errors.length === 0, errors.slice(0, 3));
if (failed) { console.log('\nSome agreement checks FAILED.'); process.exit(1); }
console.log('\nAll agreement checks passed.');
