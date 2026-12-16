// Walkthrough test: the first-run tour runs on a scripted demo save swapped into GameState.
//   1. the long version it replaced is archived, complete and inert (archive/onboarding-v1)
//   2. the script: the steps, their texts in all 7 languages, no text left over
//   3. the demo world: a brand-new agency, and the numbers the texts quote
//   4. the tour is PLAYED end to end, by tapping through the real screens (tests/mini-dom.js), in
//      every language; the player's own save is untouched and never written meanwhile
//   5. skipping at every single step, and replaying it from Settings
//   6. the guards: nobody can get stuck, and nothing of the demo reaches the real game
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const LANGS = ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt'];
const page = require('./mini-dom').open(), { run, $, $$, tap, pick, wait } = page;
const J = c => JSON.parse(run(c));
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 600) : '')); if (!c) failed = true; };
const read = f => fs.readFileSync(root + f, 'utf8');

// ---------------- 1. the archive ----------------
console.log('-- the archived version --');
const AR = 'archive/onboarding-v1/';
const arch = JSON.parse(read(AR + 'wt-strings.json'));
check('the old tour is kept: script (63 steps), test, strings and a README', ['walkthrough.js', 'test_walkthrough.js', 'wt-strings.json', 'README.md'].every(f => fs.existsSync(root + AR + f))
    && (read(AR + 'walkthrough.js').match(/key: 'wt\./g) || []).length === 63);
check('...with its texts in all 7 languages, the same keys in each', LANGS.every(l => arch[l] && Object.keys(arch[l]).sort().join() === Object.keys(arch.en).sort().join()) && Object.keys(arch.en).length === 84);
check('...and nothing builds, loads or runs it', !/archive\//.test(read('scripts/build-mobile.js').replace(/^\s*\/\/.*$/gm, '')) && !/archive\//.test(read('ui/index.html')) && !/archive/.test(read('tests/run.js')));

// ---------------- 2. the script ----------------
console.log('-- the script --');
const KEYS = ['wt.home.intro', 'wt.home.inbox', 'wt.scout.tab', 'wt.scout.toHire', 'wt.scout.hireGemma', 'wt.scout.contract', 'wt.scout.toYours', 'wt.scout.openCard', 'wt.scout.assign',
    'wt.adv.home', 'wt.adv.first', 'wt.adv.found', 'wt.found.toScouting', 'wt.found.tapWayne', 'wt.wayne.toPotential', 'wt.wayne.potential', 'wt.wayne.offerRep', 'wt.wayne.neg1', 'wt.wayne.neg2',
    'wt.loan.toClub', 'wt.loan.clubRep', 'wt.loan.back', 'wt.loan.request', 'wt.loan.agreed', 'wt.shop.pitchAll', 'wt.shop.send', 'wt.shop.offers', 'wt.shop.others', 'wt.shop.accept', 'wt.outro'];
const N = KEYS.length, at = k => KEYS.indexOf(k);
const keys = J(`return JSON.stringify(Walkthrough.SCRIPT.map(function (s) { return s.key; }));`);
check('30 steps: find a talent, sign him, get him playing', keys.join() === KEYS.join() && N === 30, keys);
const OTHER = ['wt.skip', 'wt.hide', 'wt.reopen', 'wt.next', 'wt.done', 'wt.step', 'wt.finished', 'wt.adv.homeTab', 'wt.outroReplay', 'wt.mustAccept', 'wt.ev.books', 'wt.ev.up', 'wt.ev.down', 'wt.ev.scout', 'wt.mail.scout.subj', 'wt.mail.scout.body'];
const packs = {}; LANGS.forEach(l => { packs[l] = J(`var p = I18n.packs['${l}'], o = {}; Object.keys(p).forEach(function (k) { if (k.indexOf('wt.') === 0) o[k] = p[k]; }); return JSON.stringify(o);`); });
check('every step has its text in all 7 languages, and no text is left over from the old tour', LANGS.every(l => Object.keys(packs[l]).sort().join() === KEYS.concat(OTHER).sort().join()), LANGS.map(l => l + ':' + Object.keys(packs[l]).filter(k => !KEYS.concat(OTHER).includes(k))));
check('the texts stay short: at most 360 characters a step, under 4,500 altogether in English', LANGS.every(l => KEYS.every(k => packs[l][k].replace(/<[^>]+>/g, '').length <= 360)) && Object.values(packs.en).join('').length < 4500,
    LANGS.map(l => l + ' ' + KEYS.filter(k => packs[l][k].replace(/<[^>]+>/g, '').length > 360)));
const ph = s => (s.match(/\{(\w+)\}/g) || []).sort().join();
check('a translation names the same controls and numbers as the English text', LANGS.every(l => KEYS.concat('wt.outroReplay', 'wt.adv.homeTab').every(k => ph(packs[l][k]).replace(/\{(\w+)\},\{\1\}/g, '{$1}') === ph(packs.en[k]).replace(/\{(\w+)\},\{\1\}/g, '{$1}'))),
    LANGS.map(l => l + ' ' + KEYS.filter(k => ph(packs[l][k]) !== ph(packs.en[k]))));
check('the inbox is explained in one sentence', LANGS.every(l => (packs[l]['wt.home.inbox'].match(/[.!?](\s|$)/g) || []).length === 1), LANGS.map(l => packs[l]['wt.home.inbox']));
// the text calls it the "Advance button": the word it uses must be the one on the button
const ADV = { en: 'Advance', de: 'Weiter', fr: 'Avancer', es: 'Avanzar', it: 'Avanza', nl: 'Naar week', pt: 'Avançar' };
const advLabel = JSON.parse(run(`var o = {}; ${JSON.stringify(LANGS)}.forEach(function (l) { o[l] = I18n.packs[l]['home.advanceTo']; }); return JSON.stringify(o);`));
check('the Advance button is called what it says, in every language', LANGS.every(l => advLabel[l].startsWith(ADV[l]) && new RegExp('<b>[^<]*' + ADV[l]).test(packs[l]['wt.adv.first'])), advLabel);
check('only single-tap steps fence the screen: no step wants a tap and free hands at once', run(`return Walkthrough.SCRIPT.every(function (s) { return !(s.tap && s.until) && (!s.tap || !!s.target); });`));

// ---------------- 3. the demo world ----------------
console.log('-- the demo world --');
run(`__saves = 0; Storage.saveGame = function () { __saves++; }; Clubs.init(); GameState.startNewGame('Netherlands', 'Mercer Sports', 'Alex Mercer', null, 'other'); I18n.locale = 'en'; Router.start();`);
wait(50);
check('a new save opens with the two starter mails', run(`return GameState.inbox.length === 2 && GameState.inbox.every(function (m) { return !m.read; }) && GameState.inbox.some(function (m) { return m.subject === I18n.t('mail.welcome.subj', { agency: 'Mercer Sports' }); });`));
// what must be the same before and after: the very objects, their content, and the random stream
run(`__own = function () { return JSON.stringify([GameState.week, GameState.seasonStartYear, GameState.startYear, GameState.homeCountry, GameState.agency, GameState.inbox, GameState.log, GameState.clubHistory, GameState.clubEuropeBest,
        GameState.attendWindow, GameState.players.length, Clubs.allClubs.map(function (c) { return c.reputation + c.division; }), Router.lastWeekNet, Rng.getState(), GameState.demoMode]); };
    __ref = GameState.players; __real = __own(); __saves = 0; __freshRep = GameState.agency.reputation;`);
const same = () => run(`return __own() === __real && GameState.players === __ref && __saves === 0;`);
run('Walkthrough._active = true; Walkthrough._steps = Walkthrough.SCRIPT.slice(); Walkthrough._installDemo();');
const w0 = J(`var a = GameState.agency, u = a.upgrades; return JSON.stringify({ clients: Agency.clients().length, players: GameState.players.length, rep: a.reputation, fresh: __freshRep, bal: a.balance, name: a.name, agent: a.agentName,
    up: [u.officeIndex, u.vehicleIndex, u.propertyIndex], scouts: a.scouts.length, week: GameState.week, first: GameState.startYear === GameState.seasonStartYear, mails: GameState.inbox.length, hist: Object.keys(GameState.clubHistory).length,
    home: GameState.homeCountry, johan: /johan/i.test(Walkthrough._installDemo.toString() + JSON.stringify(Walkthrough.SCRIPT)) });`);
check('the demo agency looks like a fresh start: no clients, the reputation of a new game, nothing bought, two letters', !w0.clients && !w0.players && w0.rep === w0.fresh && w0.up.join() === '0,-1,-1' && !w0.scouts && w0.mails === 2 && !w0.hist && w0.first, w0);
check('...under his own name, in England, and no star at a giant club', w0.name === 'Mercer Sports' && w0.agent === 'Alex Mercer' && w0.home === 'England' && !w0.johan, w0);
check('the bank covers Gemma for the weeks of the tour with room to spare', run(`var g = Scouts.market().find(function (o) { return o.id === 'wt_harris'; }); return Scouts.quoteFor(g, 78) * 3 * 2 + Scouts.regionReportCost('west-midlands') < GameState.agency.balance;`));
check("the scout shortlist is the scripted three, at the game's own wages, and no refresh swaps it out", run(`var ids = function () { return Scouts.market().map(function (o) { return o.id; }).join(); }, a = ids(), ok = Scouts.market().every(function (o) { return o.weeklyCost === Scouts.salaryFor(o.quality) && o.title === Scouts.titleFor(o.quality); });
    GameState.week += 3; var b = ids(); GameState.week -= 3; return ok && a === 'wt_wilson,wt_harris,wt_jackson' && a === b;`));
run(`GameState.players.push(Walkthrough._demoProspect());`);
const wy = J(`var w = Walkthrough._wayne(), v = Walkthrough.vars(); var r1 = Agency.negotiateSign(w, 14, 12, 4, 1), r2 = Agency.negotiateSign(w, 11, 12, 4, 2);
    GameState.demoMode = false; var real = Agency.canSign(w); GameState.demoMode = true;
    return JSON.stringify({ w: [w.age, w.position, w.ability, w.squadRole, w.clubId], club: Clubs.getClubById(w.clubId).name, rep: v.clubRep, ab: v.ability, ceil: Scouting.ceilingFor(w), floor: Scouting.floorFor(w), desc: Scouting.descFor(w).length,
        gate: Agency.canSign(w).ok, r1: [r1.status, r1.counter && r1.counter.wage, r1.counter && r1.counter.sponsor, r1.counter && r1.counter.term], r2: r2.status, real: real.ok });`);
check('Wayne Kane: 17, striker, 56, youth at Birmingham Claret (83): the numbers the loan step quotes', wy.w.join() === '17,ST,56,youth,Aston Villa' && wy.club === 'Birmingham Claret' && wy.rep === 83 && wy.ab === 56, wy);
check("Gemma's verdict is the one the text gives: all the way, at worst a first-division regular", wy.ceil === 'International Superstar' && wy.floor === 'English First Division · Regular' && wy.desc > 20, wy);
check('he signs with this small agency in the tour only: 14/12/4 is countered with 11/12/4, and that is accepted', wy.gate === true && wy.r1.join() === 'counter,11,12,4' && wy.r2 === 'accept' && wy.real === false, wy);
const role = J(`var w = Walkthrough._wayne(), big = Clubs.allClubs.filter(function (c) { return c.division === 'LEAGUE1'; }).sort(function (a, b) { return b.reputation - a.reputation; })[0], low = Clubs.allClubs.filter(function (c) { return c.division === 'LEAGUE1'; }).sort(function (a, b) { return a.reputation - b.reputation; })[0];
    var out = { plain: Agency.maxRoleAt(w, big), tour: Agency.clubRoleCeiling(w, big), star: Agency.clubRoleCeiling(w, low) };
    GameState.demoMode = false; out.real = Agency.clubRoleCeiling(w, big); GameState.demoMode = true; return JSON.stringify(out);`);
check('a club he is not ready for still keeps its promise of a starting place, in the tour only', role.plain === 'rotation' && role.tour === 'starter' && role.real === 'rotation' && role.star === 'key', role);
const TERMS = J('return JSON.stringify(Walkthrough.SIGN_TERMS);');
check('the texts quote exactly the terms the button checks, in every language', LANGS.every(l => [['wt.wayne.neg1', TERMS[1]], ['wt.wayne.neg2', TERMS[2]]].every(([k, t]) => new RegExp(t.wage + '\\s?%').test(packs[l][k]) && new RegExp(t.sponsor + '\\s?%').test(packs[l][k]) && new RegExp('\\b' + t.term + ' ').test(packs[l][k]))));
run('Walkthrough._restore(); Walkthrough._active = false;');
check('putting the real game back leaves no trace', same());

// ---------------- 4. played end to end ----------------
console.log('-- played end to end --');
const info = () => J(`var s = Walkthrough.step(); if (!Walkthrough._active || !s) return 'null'; var t = document.querySelector('.wt-text');
    return JSON.stringify({ i: Walkthrough._i, key: s.key, has: !s.target || !!document.querySelector(s.target), text: t.textContent, next: document.querySelector('.wt-next').style.display !== 'none' });`);
const DO = {
    'wt.scout.contract': () => { const locked = !tap('.sheet .btn--primary'); tap($$('#hireSheet .frow').find(x => /,78\)/.test(x.getAttribute('onclick')))); return locked && tap('.sheet .btn--primary'); },
    'wt.scout.assign': () => {
        tap('.btn[onclick*="\'assignment\'"]'); wait(50);
        const locked = !tap('[id^="scSet_"]');
        pick('[id^="scRg_"]', 'west-midlands'); pick('select[onchange*="setAge"]', '19');
        return locked && tap('[id^="scSet_"]');
    },
    // two taps of his own: nothing takes him there, and Gemma's card has no bottom menu
    'wt.adv.home': () => { const stays = /^#scout\//.test(run('return location.hash;')); tap('.push-bar__back'); wait(300); const s = info(), home = run("return I18n.t('nav.home');"); return stays && s.key === 'wt.adv.home' && s.text.includes(home) && tap('a.nav-item[href="#home"]'); },
    'wt.adv.first': () => { for (let k = 0; k < 2; k++) { tap('.cta-dock button'); wait(40); if ($('.modal-card')) return 'a summary in a quiet week'; } return tap('.cta-dock button'); },
    'wt.adv.found': () => tap('.modal-card .btn--primary'),
    'wt.wayne.neg1': () => { const locked = !tap('#signProposeBtn'); $$('input[type="range"]').forEach((e, n) => pick(e, [14, 12, 4][n], 'input')); return locked && tap('#signProposeBtn'); },
    'wt.wayne.neg2': () => { const r = tap('#signProposeBtn'); wait(2100); return r; },
    'wt.loan.clubRep': () => { const r = $('[data-wt="club-rep"]').textContent.includes('83'); return r && tap('.wt-next'); },
    'wt.shop.others': () => { const names = $$('#negoOthers a'); return names.length === 3 && tap(names[1]); },
};
// taps through the steps; stops before step `until` (a number), or goes to the end
function play(until) {
    const bad = [], seen = [];
    for (let n = 0; n < 60; n++) {
        const s = info(); if (!s) break;
        if (s.i === until) return { bad, seen };
        if (seen[seen.length - 1] === s.key) { bad.push('stuck at ' + s.key); break; }
        seen.push(s.key);
        if (!s.has) bad.push(s.key + ': nothing to point at');
        if (/[{}]|undefined|NaN|wt\./.test(s.text)) bad.push(s.key + ': ' + s.text);
        const done = DO[s.key] ? DO[s.key]() : run('return !!(Walkthrough.step().tap || Walkthrough.step().until);') ? tap(run('return Walkthrough.step().target;')) : s.next && tap('.wt-next');
        if (done !== true) bad.push(s.key + ': could not be done (' + done + ')');
        wait(1200);
    }
    return { bad, seen };
}
const texts = {};
for (const l of LANGS) {
    run(`I18n.locale = '${l}'; Walkthrough.start();`); wait(400);
    texts[l] = run(`return document.querySelector('.wt-text').textContent;`);
    const r = play();
    check(`${l}: all 30 steps by tapping the real screens, no dead end`, !r.bad.length && r.seen.join() === KEYS.join(), r.bad.length ? r.bad : r.seen);
    check(`${l}: it ends on his own Home, his save untouched and never written`, run(`return !Walkthrough._active && !GameState.demoMode && location.hash === '#home' && !document.getElementById('wtLayer');`) && same());
}
check('...and it speaks the language', new Set(Object.values(texts)).size === 7, texts);
run(`I18n.locale = 'en';`);
tap('a.nav-item[href="#scouting"]'); wait(50);
check('the last card is true: his six contacts are the first thing on the Scouting tab, and each would sign', $$('#scoutSection a.cl-card').length === 6
    && run(`return GameState.players.filter(function (p) { return p.knownToAgent && p.discoveredVia === 'contact'; }).every(function (p) { return Agency.canSign(p).ok; });`));

// ---------------- 5. skip and replay ----------------
console.log('-- skip and replay --');
const left = [];
for (let i = 0; i < KEYS.length; i++) {
    run('Walkthrough.start();'); wait(400);
    const r = play(i); if (r.bad.length) left.push(...r.bad);
    tap('.wt-skip'); wait(100);
    if (!(same() && run(`return !Walkthrough._active && !document.getElementById('wtLayer') && location.hash === '#home' && ScoutingScreen.tab === 'finds' && !document.documentElement.classList.contains('wt-room');`))) left.push('after skipping at ' + KEYS[i]);
    wait(3000);   // a deal he was just closing must not land in the real game
    if (!same()) left.push('later, after skipping at ' + KEYS[i]);
}
check('skipped at any of the 30 steps, the real game is back as it was, and stays so', !left.length, left);
// he proposes the accepted terms and skips before the two-second "yes" is over
run('Walkthrough.start();'); wait(400); play(at('wt.wayne.neg2')); tap('#signProposeBtn'); wait(100); tap('.wt-skip'); wait(3000);
check('...also in the middle of signing him', same() && run(`return location.hash === '#home';`), run('return location.hash;'));
check('done once, it does not come up by itself again', run(`return Walkthrough.done() && !Walkthrough.maybeOffer();`));
run(`SettingsScreen.show('game');`);
const row = $$('.set-row').find(x => /walkthrough\(\)/.test(x.getAttribute('onclick') || ''));
tap(row); wait(400);
check('replayed from Settings it runs again, to the end', run('return Walkthrough._active;') && (r => !r.bad.length && r.seen.length === N)(play()) && same());
// in the middle of a game: the last card must not promise six contacts that are long gone
run(`var p = GameState.players.find(function (x) { return x.knownToAgent; }); p.agentId = 'me'; p.everClient = true; GameState.seasonStartYear += 6; Clubs.getClubById('Aston Villa').reputation = 61; __real = __own(); Walkthrough.start();`); wait(400);
const rp = play(N - 1), late = info();
check('replayed in season 7 it is still a brand-new agency at the same big club', !rp.bad.length && late && /just as you left it/.test(late.text) && !/six/.test(late.text) && run(`return GameState.startYear === GameState.seasonStartYear && Walkthrough.vars().clubRep === 83;`), rp.bad.concat(late));
tap('.wt-next'); wait(100);
check("...and his own season, clients and the club's real reputation come back", same() && run(`return Clubs.getClubById('Aston Villa').reputation === 61;`));
run(`GameState.players.forEach(function (x) { if (x.agentId === 'me') { x.agentId = null; x.everClient = false; } }); GameState.seasonStartYear -= 6; Clubs.getClubById('Aston Villa').reputation = 83; __real = __own();`);

// ---------------- 6. the guards ----------------
console.log('-- the guards --');
run(`Home._flowStep = function () {}; Router.lastWeekNet = 777; Walkthrough.start();`); wait(400);
check('unfinished pop-ups and the header of the real week stay out of the tour, and come back', run(`var ok = Home._flowStep === null && Router.lastWeekNet === null; Walkthrough.skip(); ok = ok && typeof Home._flowStep === 'function' && Router.lastWeekNet === 777; Home._flowStep = null; Router.lastWeekNet = null; return ok;`));
wait(100);
run('Walkthrough.start();'); wait(400); play(at('wt.scout.contract'));
run(`Router.closeSheet(); ScoutingScreen.openHire('wt_jackson');`); tap($$('#hireSheet .frow').find(x => /,78\)/.test(x.getAttribute('onclick')))); tap('.sheet .btn--primary'); wait(600);
check('hired somebody else by mistake: Gemma takes the one place, and the tour goes on to the end', run(`return GameState.agency.scouts.map(function (s) { return s.id; }).join();`) === 'wt_harris' && (r => !r.bad.length && r.seen[r.seen.length - 1] === 'wt.outro')(play()) && same());
run('Walkthrough.start();'); wait(400); play(at('wt.shop.offers'));
const offers = J(`return JSON.stringify(Walkthrough._loanMails().map(function (m) { return [m.offer.role, Agency.maxRoleAt(Walkthrough._wayne(), Clubs.getClubById(m.offer.toClubId))]; }));`);
check('every club that wants him promises a starting place, and the ones that answer really would start him', offers.length === 4 && offers.every(o => o[0] === 'starter' && ['starter', 'key'].includes(o[1])), offers);
const rj = J(`var n = function () { return GameState.inbox.filter(function (m) { return m.kind === 'loan'; }).length; }, all = n(); ClientDetail.rejectAll('wt_wayne'); var afterAll = n();
    var ids = GameState.inbox.filter(function (m) { return m.kind === 'loan'; }).map(function (m) { return m.id; }); ids.forEach(function (id) { Nego.reject(id); }); return JSON.stringify([all, afterAll, n()]);`);
check('the pitch brings four offers, "reject all" is refused and the last one cannot be turned down', rj.join() === '4,4,1', rj);
run('Walkthrough.skip();'); wait(100);
// he takes the first offer without looking at the others
run('Walkthrough.start();'); wait(400); play(at('wt.shop.others'));
tap('#negoAccept'); wait(1500);
check('taking the first offer straight away is fine: the tour goes on to its last card', (info() || {}).key === 'wt.outro', info());
run('Walkthrough.skip();'); wait(100);
// he pitches to one club only, and to one that is too big for him: one offer, so no others to show
run('Walkthrough.start();'); wait(400); play(at('wt.shop.pitchAll'));
run(`var c = Clubs.allClubs.filter(function (x) { return x.division === 'LEAGUE1'; }).sort(function (a, b) { return b.reputation - a.reputation; })[0]; ClientDetail.ctx('wt_wayne').shop.selected.add(c.id); ClientDetail.renderShop('wt_wayne');`); wait(600);
tap('#shopPitchBtn'); wait(600);
const single = J(`return JSON.stringify(Walkthrough._loanMails().map(function (m) { return m.offer.role; }));`);
tap('a.list-row[href*="mail/"]'); wait(600);
check('pitched to a single club: it promises a starting place too, and the step about the other clubs passes by', single.join() === 'starter' && (info() || {}).key === 'wt.shop.accept' && tap('#negoAccept') === true, [single, info()]);
wait(1500);
check('...and the tour still ends', (info() || {}).key === 'wt.outro');
run('Walkthrough.skip();'); wait(100);
// he wanders off while a step is about one page: the next step brings him back to it
run('Walkthrough.start();'); wait(400); play(at('wt.loan.clubRep'));
run(`Router.go('finance');`); wait(300); tap('.wt-next'); wait(300);
const wander = [run('return location.hash;')]; tap('.push-bar__back'); wait(600); wander.push(run('return location.hash;'), (info() || {}).key, run(`return !!document.querySelector(Walkthrough.step().target);`));
check('wandering off on the way leaves nobody stranded', /^#clubs\//.test(wander[0]) && wander[1] === '#client/wt_wayne' && wander[2] === 'wt.loan.request' && wander[3], wander);
run('Walkthrough.skip();'); wait(100);
check('outside the tour nothing is gated or refused', run(`return !Walkthrough.blocksLoanReject('wt_wayne', true) && Walkthrough.signTerms(1) === null && !Walkthrough.gating('scoutBrief');`) && same());
check('in the tour a save is never written; outside it is', run(`__saves = 0; GameState.demoMode = true; GameState.save(); var a = __saves; GameState.demoMode = false; GameState.save(); return a === 0 && __saves === 1;`));
// the instruction names the control by its real label: no language may type it out by hand
const NAMED = { 'wt.home.intro': ['attention'], 'wt.scout.tab': ['tabScouting'], 'wt.scout.toHire': ['tabHire'], 'wt.scout.hireGemma': ['btnHire'], 'wt.scout.contract': ['term', 'btnHire'], 'wt.scout.toYours': ['tabScouts'], 'wt.scout.assign': ['btnCreate', 'btnSetAssignment'],
    'wt.adv.found': ['btnContinue'], 'wt.wayne.toPotential': ['tabPotential'], 'wt.wayne.offerRep': ['btnOfferRep'], 'wt.wayne.neg1': ['btnPropose'], 'wt.wayne.neg2': ['btnPropose'], 'wt.adv.homeTab': ['tabHome'], 'wt.found.toScouting': ['tabScouting'], 'wt.loan.toClub': ['club'], 'wt.loan.clubRep': ['clubRep', 'ability'], 'wt.loan.request': ['btnReqLoan'], 'wt.shop.accept': ['btnAcceptLoan'], 'wt.loan.agreed': ['btnShop'], 'wt.shop.pitchAll': ['modeLoan', 'btnPitchAll'], 'wt.outro': ['tabScouting', 'tabPotential'] };
check('button and tab names are filled in from the real labels, never typed into a text', LANGS.every(l => Object.keys(NAMED).every(k => NAMED[k].every(v => packs[l][k].includes('{' + v + '}')))));

check('no engine or screen errors along the way', !page.errors.length, page.errors.slice(0, 3));
console.log(failed ? '\n*** SOME CHECKS FAILED ***' : '\nAll walkthrough checks passed.');
process.exit(failed ? 1 : 0);
