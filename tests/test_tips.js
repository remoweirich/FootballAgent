// The one-time tips (ui/js/tips.js): each shows once per device, on the screen it is about, never
// over a pop-up and never in the walkthrough or its demo world; "Show tips again" brings them back.
// Played on the real screens (tests/mini-dom.js).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const page = require('./mini-dom').open(), { run, $, $$, tap, wait } = page;
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 500) : '')); if (!c) failed = true; };
const LANGS = ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt'], IDS = ['injuries', 'client', 'clients', 'filters'];

run(`Storage.saveGame = function () {}; Clubs.init(); GameState.startNewGame('England', 'Mercer Sports', 'Alex Mercer', null, 'other'); Rng.seed(77); I18n.locale = 'en'; Prefs.set('walkthroughDone', true); Router.start();
    __pool = GameState.players.filter(function (p) { return !p.agentId && p.clubId && p.age > 18 && p.age < 28 && !p.injury; }); __n = 0;
    __sign = function (k) { for (var i = 0; i < k; i++) { var p = __pool[__n++]; Agency.signPlayer(p, 8, 8, 4); __last = p; } return __last.id; };`);
wait(50);
const go = h => { run(`Router.go('${h}');`); wait(50); };
const card = () => { const t = $('#tipCard'); return t ? t.querySelector('.tip-card__text').textContent : null; };
const which = () => { const t = card(); return t == null ? null : run(`return Tips.LIST.map(function (t) { return t.id; }).filter(function (id) { return I18n.t('tip.' + id, Tips.vars()).replace(/<[^>]+>/g, '') === ${JSON.stringify(t)}; })[0] || '?';`); };

// ---------------- the texts ----------------
check('the module ships: in the build list and in index.html, before main.js', /'walkthrough\.js', 'tips\.js', 'main\.js'/.test(fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8')) && /js\/tips\.js"><\/script>[\s\S]*js\/main\.js/.test(fs.readFileSync(root + 'ui/index.html', 'utf8')));
check('four tips with a text in all 7 languages, and so does the row in Settings', run(`return Tips.LIST.map(function (t) { return t.id; }).join();`) === IDS.join()
    && LANGS.every(l => run(`var p = I18n.packs['${l}']; return ${JSON.stringify(IDS.map(i => 'tip.' + i).concat('settings.tipsAgain', 'settings.tipsReset'))}.every(function (k) { return p[k] && (k in I18n.packs.en); });`)));
check('no placeholder stays open in any language', LANGS.every(l => run(`var was = I18n.locale; I18n.locale = '${l}'; var ok = Tips.LIST.every(function (t) { return !/[{}]/.test(I18n.t('tip.' + t.id, Tips.vars())); }); I18n.locale = was; return ok;`)));

// ---------------- 1 and 2: the client list, the client card ----------------
check('nothing on Home, and nothing on an empty client list', card() == null && (go('clients'), card() == null));
const a = run('return __sign(1);');
go('home'); go('clients');
check('first visit with a client: the four morale dots', which() === 'clients', card());
run('Router.refresh();');
check('it stays while the screen only redraws', which() === 'clients');
tap('.tip-card__x');
check('the X puts it away, and a redraw does not bring it back', card() == null && (run('Router.refresh();'), card() == null));
go('home'); go('clients');
check('once is once', card() == null);
tap('a.cl-card'); wait(50);
check('first client card opened: check in, and the Morale tab', run('return location.hash;') === '#client/' + a && which() === 'client' && /Check in with him/.test(card()) && /Morale/.test(card()), card());
tap('button.tab[onclick*="\'morale\'"]'); check('it is still there on the Morale tab it names', which() === 'client');
tap('button.tab[onclick*="\'contract\'"]'); check('...and gone on a tab it is not about', card() == null);
tap('button.tab[onclick*="\'overview\'"]'); check('...for good', card() == null);

// ---------------- 3: injuries ----------------
tap('button.tab[onclick*="\'injuries\'"]');
check('a fit client on the Injuries tab: no tip, and it is not used up', card() == null && run(`return !Tips.seen('injuries');`));
run(`GameState.getPlayer('${a}').injury = { type: 'Ankle sprain', weeksOut: 4, total: 4, specialistUsed: false, treatedWeek: null };`);
go('home'); go('client/' + a); tap('button.tab[onclick*="\'injuries\'"]');
check('an injured one: physio and specialist', which() === 'injuries' && /physio/.test(card()) && /specialist/.test(card()), card());
go('home'); go('client/' + a); tap('button.tab[onclick*="\'injuries\'"]');
check('...once, also when it was never put away', card() == null);

// ---------------- 4: filters ----------------
run('__sign(6);'); go('home'); go('clients');
check('seven clients: nothing about filters yet', card() == null && run(`return Agency.clients().length === 7 && !Tips.seen('filters');`));
run('__sign(1);'); go('home'); go('clients');
check('eight: filters and sorting', which() === 'filters' && /sort/.test(card()), card());
check('only clients count: a prospect or a former client shows no tip', (run('Tips.reset();'), go('home'), go('client/' + run(`return GameState.players.find(function (p) { return p.knownToAgent && !p.agentId; }).id;`)), card() == null));

// ---------------- never in the way ----------------
run('Tips.reset();'); go('home'); go('clients');
check('two would fit on this screen: one at a time', which() === 'clients' && $$('#tipCard').length === 1);
tap('.tip-card__x'); run('Router.refresh();');
check('...and the second waits for the next visit', card() == null && (go('home'), go('clients'), which() === 'filters'));
const css = fs.readFileSync(root + 'ui/app.css', 'utf8'), z = c => +(new RegExp('\\' + c + ' \\{[^}]*z-index: (\\d+)').exec(css) || [])[1];
check('the card lies below sheets, pop-ups and the tour', z('.tip-card') > 0 && z('.tip-card') < z('.sheet-backdrop') && z('.tip-card') < z('.modal-backdrop'), [z('.tip-card'), z('.sheet-backdrop'), z('.modal-backdrop')]);
run('Tips.reset();'); go('home');
run(`Home._flowStep = function () {};`); go('clients');
check('not while the week\'s pop-ups wait to be finished; it comes the next time', card() == null && run(`return !Tips.seen('clients');`) && (run('Home._flowStep = null;'), go('home'), go('clients'), which() === 'clients'));
run('Tips.reset();'); go('home');
run(`GameState.demoMode = true;`); go('clients');
check('never in the demo world', card() == null && run(`return !Tips.seen('clients');`));
run(`GameState.demoMode = false;`);
go('home'); go('client/' + a); check('(a tip is open)', which() === 'client');
run('Walkthrough.start();'); wait(400);
check('never during the tour, and one that is open goes when it starts', card() == null && run('return Walkthrough._active;'));
for (const h of ['clients', 'scouting', 'home']) { go(h); if (card() != null) check('no tip on #' + h + ' in the tour', false); }
check('...nor does the tour use one up', run(`return !Tips.seen('clients') && !Tips.seen('filters');`));
run('Walkthrough.skip();'); wait(100);
go('clients'); check('after the tour they are there', which() === 'clients');

// ---------------- Settings ----------------
IDS.forEach(i => run(`Prefs.set('tip.${i}', true);`));
go('home'); go('clients'); check('all four seen: quiet', card() == null);
run(`SettingsScreen.show('game');`);
const rows = $$('.set-row').map(x => x.getAttribute('onclick') || ''), at = rows.findIndex(x => /tipsAgain/.test(x));
check('"Show tips again" sits right below "Replay the walkthrough"', at > 0 && /walkthrough\(\)/.test(rows[at - 1]) && /Show tips again/.test($$('.set-row')[at].textContent), rows.slice(0, 5));
tap($$('.set-row')[at]);
check('tapping it makes all four new again, and says so', run(`return Tips.LIST.every(function (t) { return !Tips.seen(t.id); });`) && /once more/.test(($('#setOverlay') || { textContent: '' }).textContent));
run(`var o = document.getElementById('setOverlay'); if (o) o.remove(); SettingsScreen.close();`); wait(50);
check('...and they show again, starting with the screen he comes back to', which() === 'clients');
check('what was seen is kept on the device, not in the save', /"tip\.clients":true/.test(page.store.fa_prefs || '') && !/tip\./.test(run(`return JSON.stringify(GameState.agency);`)), page.store.fa_prefs);

check('no engine or screen errors', !page.errors.length, page.errors.slice(0, 3));
console.log(failed ? '\n*** FAIL ***' : '\nAll tip checks passed.');
process.exit(failed ? 1 : 0);
