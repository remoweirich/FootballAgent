// Clients tab, Injury view (ui/js/screen-clients.js): only injured clients, the four boxes are
// appearances, rating, contract and weeks still out (instead of wage), and the list is always sorted
// longest lay-off first, whatever sort was picked before.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const errors = [], store = {};
const mkEl = () => ({ innerHTML: '', style: {}, querySelectorAll: () => [], addEventListener() {} });
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) }, setTimeout: () => 0, clearTimeout() {}, Math, Date, JSON,
    indexedDB: undefined,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: { addEventListener() {}, getElementById: () => null, createElement: mkEl, querySelector: () => null, documentElement: { style: {}, setAttribute() {} }, head: { appendChild() {} }, body: { appendChild() {} } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
sb.Router = { register() {}, link: (a, b) => `#${a}/${b}`, refresh() {}, go() {}, sheet() {}, result() {}, closeSheet() {}, isFreshNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of ['i18n-en.js', 'shim.js', 'prefs.js', 'monetization.js', 'ads.js', 'screen-clients.js'])
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x && !c ? '   ' + x : '')); if (!c) failed = true; };

const r = JSON.parse(run(`Rng.seed(7); Clubs.init(); GameState.startNewGame('England', 'Inj', 'I'); GameState.save = function () {};
    var pool = GameState.players.filter(function (x) { return !x.agentId && x.clubId && !x.retired; }).slice(0, 4);
    pool.forEach(function (p) { p.agentId = 'me'; p.everClient = true; p.morale = PlayerGen.freshMorale(); p.injury = null; });
    pool[0].injury = { id: 'a', type: 'x', weeksOut: 3, total: 6 };
    pool[1].injury = { id: 'b', type: 'x', weeksOut: 11.5, total: 12 };
    pool[2].injury = { id: 'c', type: 'x', weeksOut: 1, total: 2 };
    ClientsScreen.state.sort = 'wage'; ClientsScreen.state.dir = 'asc'; ClientsScreen.state.positions = [];
    ClientsScreen.state.filter = 'injury';
    var order = ClientsScreen.sorted().map(function (x) { return x.p.id; });
    var el = { innerHTML: '' }; ClientsScreen.render(el); var html = el.innerHTML;
    ClientsScreen.state.filter = 'all'; var el2 = { innerHTML: '' }; ClientsScreen.render(el2);
    return JSON.stringify({ order: order, want: [pool[1].id, pool[0].id, pool[2].id], html: html, all: el2.innerHTML });`));
check('the Injury view lists only injured clients, longest lay-off first (11.5, 3, 1), whatever sort was picked', r.order.join() === r.want.join(), JSON.stringify(r));
const cards = r.html.split('class="cl-card"').slice(1);
check('each card shows apps, rating, contract and weeks out, not wage', cards.length === 3 && cards.every(c => /apps/.test(c) && /rating/.test(c) && /contract/.test(c) && /wks out/.test(c) && !/>wage</.test(c)), cards[0] && cards[0].slice(-700));
check('the weeks out are the real remaining weeks, half weeks kept (11.5 first)', />11\.5</.test(cards[0] || ''));
check('the sort picker is replaced by a fixed "wks out" label in the Injury view', /disabled[^>]*><i class="ti ti-arrows-sort"><\/i>wks out/.test(r.html) && !/pickSort\(\)/.test(r.html));
check('other views keep the wage box and the sort picker', />wage</.test(r.all) && /pickSort\(\)/.test(r.all));
const missing = ['de', 'es', 'fr', 'it', 'nl', 'pt'].filter(l => !/'clients\.stat\.injLeft':/.test(fs.readFileSync(root + 'ui/js/i18n-' + l + '.js', 'utf8')));
check('the "weeks out" label is in all 7 languages', !missing.length, missing.join());
check('no console errors', !errors.length, errors.slice(0, 3).join(' | '));
if (failed) { console.log('\nSome client injury-view checks FAILED.'); process.exit(1); }
console.log('\nAll client injury-view checks passed.');
