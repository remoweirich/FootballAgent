// Where the back button lands (December 2026 rework). One press undoes one tap, except:
//  - mail (offers, news) is never kept in the trail, and
//  - coming to a screen already in the trail cuts the trail back to it.
// Plus: a page comes back on the tab it was left on, a sheet left through one of its links comes
// back with its screen, and a pop-up of the week left through a link comes back too.
// Drives the REAL router.js against a hash model whose hashchange fires at once (as test_router_trap).
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';

let hash = '#home';
const listeners = {};
const scr = { scrollTop: 0 };
const els = {};
// only the layers the shell really has; a loose overlay (artLightbox...) is absent unless a check opens one
function el(id) { if (!['app', 'screenBody', 'sheetLayer', 'modalLayer'].includes(id)) return null; return els[id] || (els[id] = { innerHTML: '', style: {} }); }
const doc = {
    addEventListener() {}, getElementById: el,
    querySelector: sel => sel === '.screen' ? scr : null,
    createElement: () => ({ style: {}, appendChild() {} }), head: { appendChild() {} }, body: {}
};
const win = { addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); }, matchMedia: () => ({ matches: false }), Capacitor: null, scrollTo() {} };
const locObj = {};
Object.defineProperty(locObj, 'hash', { get() { return hash; }, set(v) { const nv = v[0] === '#' ? v : '#' + v; if (nv !== hash) { hash = nv; (listeners.hashchange || []).forEach(f => f()); } } });
const sb = { console: { log() {}, warn() {}, error() {} }, Math, Date, JSON, setTimeout: fn => { fn(); return 0; }, clearTimeout() {}, document: doc, window: win, location: locObj };
sb.window.location = locObj;
// the week's pop-up flow (screen-home.js): resumeFlow counts how often back brought it back
sb.Home = { _flowStep: null, resumed: 0, resumeFlow() { this.resumed++; } };
vm.createContext(sb);
for (const f of ['i18n.js', 'i18n-en.js']) vm.runInContext(fs.readFileSync(path.join(root, 'js', f), 'utf8'), sb, { filename: f });
vm.runInContext(fs.readFileSync(path.join(root, 'ui', 'js', 'i18n-en.js'), 'utf8'), sb, { filename: 'ui-i18n-en.js' });
vm.runInContext(fs.readFileSync(path.join(root, 'ui', 'js', 'router.js'), 'utf8'), sb, { filename: 'router.js' });
const R = vm.runInContext('Router', sb);

const mails = { m1: true, m2: true, o1: true, o2: true, o3: true, o4: true };
const seen = [];   // [route name, isBackNav] per render
const reg = (name, def) => R.register(name, Object.assign({ isMain: false, title: name, render(e, p) { seen.push([name, R.isBackNav]); e.innerHTML = name; } }, def));
['home', 'clients', 'leagues', 'agency'].forEach(n => reg(n, { isMain: true }));
reg('inbox'); reg('client', { parent: 'clients' }); reg('clubs', { parent: 'leagues' }); reg('finance', { parent: 'agency' });
reg('mail', { parent: 'inbox', render(e, p) { if (!mails[p[0]]) { R.back('inbox'); return; } seen.push(['mail', R.isBackNav]); e.innerHTML = 'mail'; } });

let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (c || x == null ? '' : '  ' + x)); if (!c) failed = true; };
const at = () => hash.replace(/^#/, '');
const walk = (...hs) => hs.forEach(h => R.go(h));
const fresh = start => { R.navStack.length = 0; R._flowReturn = null; sb.Home._flowStep = null; el('sheetLayer').innerHTML = ''; el('modalLayer').innerHTML = ''; R.go(start); R.navStack.length = 0; };
const backs = n => { const out = []; for (let i = 0; i < n; i++) { R.hardwareBack(); out.push(at()); } return out.join(' > '); };

R.start();

console.log('--- the trail ---');
fresh('clients');
walk('client/A', 'mail/o1', 'client/A', 'mail/o2', 'mail/o3', 'mail/o4', 'client/A');
let got = backs(2);
check('Clients, player, offer 1, player, offers 2-4, player: back goes Clients, then Home', got === 'clients > home', got);
fresh('clients');
walk('client/A', 'mail/o1', 'mail/o2', 'mail/o3');
check('clicking through three offers: one back returns to the player', backs(1) === 'client/A', at());

fresh('leagues');
walk('clubs/Fulham', 'clubs/Arsenal');
check('club to club is remembered: back from the opponent lands on the first club', backs(1) === 'clubs/Fulham', at());
fresh('leagues');
walk('clubs/Fulham', 'client/A', 'client/B');
check('player to player is remembered: team-mate > player > club', backs(3) === 'client/A > clubs/Fulham > leagues', at());
fresh('leagues');
walk('clubs/Fulham', 'clubs/Arsenal', 'clubs/Fulham');
check('a loop leaves no duplicates: Fulham, Arsenal, Fulham again, back goes to Competitions', R.navStack.join() === 'leagues' && backs(1) === 'leagues', R.navStack.join());

fresh('agency');
walk('finance', 'client/C');
check('Agency > Finances > client: back walks it in reverse and then reaches Home', backs(3) === 'finance > agency > home', at());

fresh('leagues');
for (let i = 0; i < 45; i++) R.go('clubs/C' + i);
check('the trail is capped at ' + R.NAV_STACK_MAX + ' steps', R.navStack.length === R.NAV_STACK_MAX, R.navStack.length);
walk('client/A');
check('a main tab clears the trail', (R.go('clients'), R.navStack.length === 0));

console.log('\n--- mail ---');
fresh('home');
walk('inbox', 'mail/m1');
delete mails.m1; R.replace('client/A');   // an offer resolved: Nego.goPlayer
check('a resolved offer opens the player and keeps the trail: back goes Inbox, then Home', at() === 'client/A' && backs(2) === 'inbox > home', at());
fresh('home');
walk('client/C', 'mail/m2');
R.back('inbox');   // the mail's Close button
check('Close on a mail opened from a player returns to him', at() === 'client/C', at());
fresh('home');
R.navStack.length = 0; R._lastHash = null; hash = '#mail/m2'; R.route(true); R.navStack.length = 0;
R.back('inbox');
check('Close on a mail reached by a deep link falls back to the inbox', at() === 'inbox', at());
fresh('home');
walk('client/A', 'mail/m9');   // a link to a mail that no longer exists bounces straight back
check('a dead mail bounces back to where it was opened from', at() === 'client/A' && !R.navStack.some(h => /^mail/.test(h)), at());
fresh('clients');
walk('client/A', 'clubs/Fulham');
R.replace('client/B');
check('replace() swaps the screen it leaves out of the trail and keeps the rest', R.navStack.join() === 'clients,client/A', R.navStack.join());

console.log('\n--- tabs, sheets, pop-ups ---');
fresh('leagues');
seen.length = 0;
walk('clubs/Fulham', 'clubs/Arsenal'); R.hardwareBack(); R.refresh();
check('isBackNav: forward false, back true, refresh false',
    JSON.stringify(seen) === JSON.stringify([['clubs', false], ['clubs', false], ['clubs', true], ['clubs', false]]), JSON.stringify(seen));

fresh('leagues');
let reopened = 0;
walk('clubs/Fulham');
R.sheet('<div>match</div>', () => { reopened++; R.sheet('<div>match</div>', null); });
R.go('client/A');
check('leaving through a link in a sheet closes it', el('sheetLayer').innerHTML === '');
R.hardwareBack();
check('back brings the sheet back with its screen', at() === 'clubs/Fulham' && reopened === 1, reopened);
R.hardwareBack();   // the reopened sheet closes first, like a backdrop tap
check('the next press closes that sheet, the one after leaves the screen', el('sheetLayer').innerHTML === '' && at() === 'clubs/Fulham' && backs(1) === 'leagues', at());
fresh('leagues');
reopened = 0;
walk('clubs/Fulham');
R.sheet('<div>match</div>', () => { reopened++; });
R.go('client/A'); R.go('clubs/Fulham');
check('coming back by a forward tap does not reopen the sheet', reopened === 0);
fresh('leagues');
walk('clubs/Fulham');
R.sheet('<div>picker</div>');
R.go('client/A'); R.hardwareBack();
check('a sheet without a way to reopen it is not remembered', at() === 'clubs/Fulham' && el('sheetLayer').innerHTML === '');

fresh('home');
sb.Home.resumed = 0; sb.Home._flowStep = () => {};
el('modalLayer').innerHTML = '<div>spotlight</div>';   // a pop-up of the week shows on Home
walk('client/A', 'clubs/Fulham');
check('a pop-up of the week left through a link: back goes to the player first', backs(1) === 'client/A' && sb.Home.resumed === 0);
check('...and the next press brings the pop-up back on Home', backs(1) === 'home' && sb.Home.resumed === 1, sb.Home.resumed);
fresh('home');
sb.Home.resumed = 0; sb.Home._flowStep = () => {};
el('modalLayer').innerHTML = '<div>spotlight</div>';
walk('client/A');
sb.Home._flowStep = null;   // the flow was finished another way (the "Back to your messages" bar)
R.hardwareBack();
check('a finished flow is not resumed', at() === 'home' && sb.Home.resumed === 0, sb.Home.resumed);
fresh('home');
sb.Home.resumed = 0; sb.Home._flowStep = () => {};
walk('client/A');   // no pop-up was showing when he left
R.hardwareBack();
check('leaving Home without a pop-up open does not resume anything', at() === 'home' && sb.Home.resumed === 0, sb.Home.resumed);

console.log(failed ? '\n*** SOME CHECKS FAILED ***' : '\nAll back-navigation checks passed.');
process.exit(failed ? 1 : 0);
