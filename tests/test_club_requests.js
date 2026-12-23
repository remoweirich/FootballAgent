// Club requests (js/club-requests.js, December 2026): a club at relationship 80+ now and then asks whether you
// have a client for it, to buy or to borrow. How often (once every 8 seasons at 80, every 3 at 100), when (before
// and during a window, up to one week before it closes), the caps (2 open, 3 a season, one per club), the building
// blocks of a request (level; position, style, age, nationality, budget), who fits and why not (the other side and
// another style are only "not ideal"), your answer (propose / nobody / ignore) and what it does.
const page = require('./mini-dom').open(), { run } = page;
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 700) : '')); if (!c) failed = true; };
const J = s => JSON.parse(run(s));

run(`Storage.saveGame = function () {}; Clubs.init(); GameState.startNewGame('England', 'Mercer Sports', 'Alex Mercer', null, 'other'); I18n.locale = 'en'; Prefs.set('walkthroughDone', true);
    GameState.week = 48;
    __lower = Clubs.allClubs.filter(function (c) { return c.country === 'England' && c.tier === 2; })[0];
    __sign = function (p, role) { Agency.signPlayer(p, 8, 8, 4); if (role) p.squadRole = role; p.contractUntilSeason = GameState.seasonStartYear + 3; p.injury = null; return p; };
    __reset = function () { GameState.inbox = []; GameState.agency.clubReq = { n: {}, club: {} }; };
    __drop = function () { Agency.clients().forEach(function (q) { q.agentId = null; }); };
    // a client made to measure: any unsigned player away from the asking club, given the profile the check needs
    __used = {};
    __mk = function (pos, ab, age, o) { o = o || {};
        var p = GameState.players.find(function (x) { return !x.agentId && x.clubId && x.clubId !== __lower.id && !x.retired && !__used[x.id] && (x.position === 'GK') === (pos === 'GK'); });
        __used[p.id] = 1; p.position = pos; p.ability = ab; p.age = age; p.potential = o.pot == null ? ab : o.pot;
        p.nationality = o.nat || 'Germany'; p.styleRole = o.style || null; if (p.report) p.report.role = o.style || null;
        p.transferListed = false; p.moraleCase = null; p.pendingTransfer = null; p.onLoanAt = null; p.retiringThisSeason = false;
        return __sign(p, o.role || 'starter'); };
    __req = function (o) { return Object.assign({ kind: 'transfer', clubId: __lower.id, role: 'rotation', pos: null, style: null, minAge: null, under: null, backup: false, national: null, budget: null, dueAbs: GameState.absWeek() + 10 }, o); };`);

// ---------------- how often, when ----------------
const f = J(`var C = ClubRequests, season = function (rel) { return 1 - Math.pow(1 - C.weekChance(rel), C.ASK_WEEKS); };
    var weeks = []; for (var w = 1; w <= 52; w++) if (C.isAskWeek(w)) weeks.push(w);
    return JSON.stringify({ below: C.weekChance(79), at80: season(80), at90: season(90), at100: season(100), weeks: weeks.join(), n: weeks.length, askN: C.ASK_WEEKS });`);
check('below 80 a club never asks; at 80 once every 8 seasons, at 100 once every 3 (the chance of asking in a season)',
    f.below === 0 && Math.abs(f.at80 - 1 / 8) < 1e-9 && Math.abs(f.at100 - 1 / 3) < 1e-9 && f.at90 > f.at80 && f.at90 < f.at100, f);
check('they ask before and during each window, up to one week before it closes (46-52, 1-5, 24-32)', f.weeks === '1,2,3,4,5,24,25,26,27,28,29,30,31,32,46,47,48,49,50,51,52' && f.n === f.askN, f);

// ---------------- caps; whether or not anyone fits ----------------
const caps = J(`__reset(); __drop(); var out = {}, rel = GameState.agency.relationships;
    var warm = Clubs.allClubs.filter(function (c) { return c.country === 'England' && c.tier === 2; }).slice(0, 7);
    var real = ClubRequests.weekChance; ClubRequests.weekChance = function () { return 1; };
    warm.forEach(function (c) { rel[c.id] = 95; });
    GameState.week = 47; ClubRequests.weekly([]); out.noClients = ClubRequests.open().length;
    __reset(); for (var w = 46; w <= 52; w++) { GameState.week = w; ClubRequests.weekly([]); }
    out.open = ClubRequests.open().length;
    out.oneAWeek = (function () { __reset(); GameState.week = 47; ClubRequests.weekly([]); return ClubRequests.open().length; })();
    __reset(); var made = 0;
    for (var w2 = 46; w2 <= 52; w2++) { GameState.week = w2; ClubRequests.weekly([]); ClubRequests.open().forEach(function (m) { made++; ClubRequests.decline(m.id); }); }
    out.season = made; out.perClub = Object.keys(GameState.agency.clubReq.club).length === made;
    ClubRequests.weekChance = real; GameState.week = 48; warm.forEach(function (c) { rel[c.id] = 60; }); __reset();
    return JSON.stringify(out);`);
check('a request goes out even when none of your clients fits it', caps.noClients === 1, caps);
check('at most 2 open at once, at most one new a week', caps.open === 2 && caps.oneAWeek === 1, caps);
check('at most 3 a season, and one per club', caps.season === 3 && caps.perClub, caps);

// ---------------- the building blocks ----------------
const w = J(`__reset(); __drop(); var club = __lower, N = 4000, due = GameState.absWeek() + 10;
    var o = { roles: {}, pos: {}, open: 0, styled: 0, styleNoPos: 0, styleOk: true, gk: 0, backup: 0, backupOk: true, minAge: 0, under: 0, both: 0, nat: 0, natOk: true, tBudget: 0, tN: 0, loanBudget: 0, natNoPos: 0, full: 0 };
    var cb = __mk('CB', club.reputation, 27), lb = __mk('LB', club.reputation, 27); cb.clubId = club.id; lb.clubId = club.id;
    for (var i = 0; i < N; i++) { var kind = i % 3 ? 'transfer' : 'loan', r = ClubRequests._wish(club, kind, due);
        o.roles[r.role] = 1; if (r.pos) o.pos[r.pos] = (o.pos[r.pos] || 0) + 1; else o.open++;
        if (r.pos === 'GK') o.gk++;
        if (r.style) { o.styled++; if (!r.pos) o.styleNoPos++; else if (!POSITION_ROLES[r.pos].some(function (x) { return x.id === r.style; })) o.styleOk = false; }
        if (r.backup) { o.backup++; if (r.role !== 'rotation' || r.minAge !== 30 || r.pos !== 'GK' || r.under) o.backupOk = false; }
        if (r.minAge && !r.backup) o.minAge++; if (r.under) o.under++; if (r.minAge && r.under) o.both++;
        if (r.national) { o.nat++; if (r.national !== club.country) o.natOk = false; if (!r.pos) o.natNoPos++; }
        if (kind === 'transfer') { o.tN++; if (r.budget) o.tBudget++; } else if (r.budget) o.loanBudget++;
        if (r.pos && r.style && r.under && r.national && r.budget) o.full++; }
    var cb2 = __mk('CB', club.reputation, 27); cb2.clubId = club.id;
    var cbAfter = 0; for (var j = 0; j < 1000; j++) if (ClubRequests._wish(club, 'transfer', due).pos === 'CB') cbAfter++;
    o.cbWith1 = o.pos.CB || 0; o.blockedLB = !o.pos.LB; o.cbAfter = cbAfter; o.N = N;
    return JSON.stringify(o);`);
check('the level is always there: Rotation, Starter or Star (or better), never a prospect or a squad player', Object.keys(w.roles).sort().join() === 'key,rotation,starter', w.roles);
check('most requests name a position (~80%); the rest are open ("a player who can help")', w.open > 0.15 * w.N && w.open < 0.25 * w.N, w);
check('never a position where you already have a client there; two for CB, CDM, CM and CAM', w.blockedLB && w.cbWith1 > 0 && w.cbAfter === 0, w);
check('a style only ever with a position, and one of that position\'s scouting roles', w.styleNoPos === 0 && w.styleOk && w.styled > 0.25 * w.N, w);
check('age: under 21 / 23 / 25 or 26+ / 30+, never both; half the keeper requests are an experienced back-up', w.both === 0 && w.under > 0 && w.minAge > 0 && w.backupOk && w.backup > 0.35 * w.gk && w.backup < 0.65 * w.gk, w);
check('now and then a home player (the club\'s own country), with or without a position', w.nat > 0.06 * w.N && w.nat < 0.14 * w.N && w.natOk && w.natNoPos > 0, w);
check('a budget on about half the transfer requests, never on a loan', w.tBudget > 0.4 * w.tN && w.tBudget < 0.6 * w.tN && w.loanBudget === 0, w);
check('all of them together can happen (position, style, age, nationality and budget in one request)', w.full > 0, w);

// ---------------- who fits, and why not ----------------
const fit = J(`__reset(); __drop(); var club = __lower, R = club.reputation, out = {};
    var good = __mk('ST', R + 3, 27), weak = __mk('ST', R - 12, 28), young = __mk('ST', R + 3, 21), old = __mk('ST', R + 3, 29);
    var req = __req({ pos: 'ST', role: 'starter', minAge: 26, budget: ClubRequests.budgetFor(club, 'starter') });
    out.good = ClubRequests.fitOf(good, req); out.weak = ClubRequests.fitOf(weak, req).why; out.young = ClubRequests.fitOf(young, req).why;
    out.old = ClubRequests.fitOf(old, __req({ pos: 'ST', under: 23 })).why;
    out.otherPos = ClubRequests.fitOf(__mk('CB', R + 3, 27), req);
    var star = __mk('ST', R + 8, 20, { pot: R + 22 });
    out.budget = ClubRequests.fitOf(star, __req({ pos: 'ST', budget: ClubRequests.budgetFor(club, 'rotation') })).why;
    star.pendingTransfer = { toClubId: 'x' }; out.moving = ClubRequests.fitOf(star, __req({ pos: 'ST' })).why; delete star.pendingTransfer;
    // the other side: still in the frame and a fit, but not ideal
    var rb = __mk('RB', R + 2, 25), lbReq = __req({ pos: 'LB' }), rbFit = ClubRequests.fitOf(rb, lbReq);
    out.side = [rbFit.ok, rbFit.side, rbFit.soft];
    // loans: his club must be able to spare him; a free agent has no club to borrow him from
    var loanReq = __req({ kind: 'loan', pos: 'ST' });
    var spare = __mk('ST', R + 2, 22, { pot: R + 8, role: 'fringe' }), regular = __mk('ST', R + 2, 25, { role: 'key' });
    out.loanSpare = ClubRequests.fitOf(spare, loanReq).ok; out.loanRegular = ClubRequests.fitOf(regular, loanReq).why;
    var free = __mk('ST', R + 2, 26); free.freeAgent = true; free.clubId = null; out.loanFree = ClubRequests.fitOf(free, loanReq).why;
    // an open request: anyone in the frame, except in a position where you have your men there already
    var mine = __mk('CDM', R, 27); mine.clubId = club.id; var mine2 = __mk('CDM', R, 27); mine2.clubId = club.id;
    out.blocked = ClubRequests.fitOf(__mk('CDM', R + 3, 26), __req({})).why;
    return JSON.stringify(out);`);
check('a good striker of the right age fits, with the role he would get there and the fee', fit.good && fit.good.ok && ['starter', 'key'].includes(fit.good.role) && fit.good.fee > 0 && fit.good.soft === 0, fit);
check('...not good enough, too young, too old, over budget, or already moving: in the frame, with the reason', fit.weak === 'weak' && fit.young === 'young' && fit.old === 'old' && fit.budget === 'budget' && fit.moving === 'moving', fit);
check('another position is not in the frame; a right-back for a left-back request fits, but not ideally', fit.otherPos === null && fit.side.join() === 'true,other,1', fit);
check('a loan: only a player his club can spare (not a star there), never a free agent', fit.loanSpare === true && fit.loanRegular === 'parent' && fit.loanFree === 'free', fit);
check('an open request: a client in a position where they have your men already does not fit', fit.blocked === 'blocked', fit);

// ---------------- the two requests Jens described ----------------
const ex = J(`__reset(); __drop(); var club = __lower, R = club.reputation, nat = club.country, out = {};
    var budget = 50e6;
    var specific = __req({ pos: 'LB', style: 'pace_fb', under: 23, national: nat, budget: budget, role: 'rotation' });
    var ideal = __mk('LB', R + 1, 21, { nat: nat, style: 'pace_fb' });
    var older = __mk('LB', R + 1, 24, { nat: nat, style: 'pace_fb' });
    var foreign = __mk('LB', R + 1, 21, { nat: 'Brazil', style: 'pace_fb' });
    var otherSide = __mk('RB', R + 1, 21, { nat: nat, style: 'pace_fb' });
    var otherStyle = __mk('LB', R + 1, 21, { nat: nat, style: 'defensive_fb' });
    var f1 = ClubRequests.fitOf(ideal, specific);
    out.specific = [f1.ok, f1.soft, f1.side, f1.style, f1.fee <= budget, ClubRequests.fitOf(older, specific).why, ClubRequests.fitOf(foreign, specific), ClubRequests.fitOf(otherSide, specific).soft, ClubRequests.fitOf(otherStyle, specific).soft];
    var open = __req({ national: nat });
    var home = __mk('ST', R + 1, 28, { nat: nat }), away = __mk('ST', R + 1, 28, { nat: 'Brazil' }), keeper = __mk('GK', R + 1, 30, { nat: nat });
    out.open = [ClubRequests.fitOf(home, open).ok, ClubRequests.fitOf(away, open), ClubRequests.fitOf(keeper, open).ok];
    // the mail: the subject says what defines it; the request lists only its own blocks
    var m1 = ClubRequests.create(specific, []), m2 = ClubRequests.create(Object.assign({}, open, { clubId: __lower.id }), []);
    var el = { innerHTML: '' }; Nego.request(el, m1); var h1 = el.innerHTML; Nego.request(el, m2); var h2 = el.innerHTML;
    out.subj = [m1.subject === I18n.t('creq.subj', { club: club.name, pos: I18n.t('pos.name.LB') }), m2.subject === I18n.t('creq.subj', { club: club.name, pos: nat })];
    out.rows1 = [I18n.t('creq.style'), I18n.t('creq.ageUnder', { n: 23 }), I18n.t('creq.nation'), I18n.t('creq.budget')].every(function (k) { return h1.indexOf(k) >= 0; });
    out.rows2 = h2.indexOf(I18n.t('creq.anyPos')) >= 0 && h2.indexOf(I18n.t('creq.nation')) >= 0 && h2.indexOf(I18n.t('creq.style')) < 0 && h2.indexOf(I18n.t('creq.budget')) < 0 && h2.indexOf('>' + I18n.t('creq.age') + '<') < 0;
    out.tags = h1.indexOf(I18n.t('creq.sideOther')) >= 0 && h1.indexOf(I18n.t('creq.styleOther')) >= 0 && h1.indexOf(I18n.t('creq.styleMatch')) >= 0;
    __reset();
    return JSON.stringify(out);`);
check('"a pacey English left-back under 23 for less than €50m": the ideal one fits fully; 24 is too old; a Brazilian is not in the frame',
    ex.specific.slice(0, 6).join() === 'true,0,match,match,true,old' && ex.specific[6] === null, ex);
check('...a pacey English right-back, or an English left-back of another style, fits but not ideally', ex.specific[7] === 1 && ex.specific[8] === 1, ex);
check('"an English player who can help": any English client who is good enough, the keeper too; a Brazilian is not in the frame', ex.open[0] === true && ex.open[1] === null && ex.open[2] === true, ex);
check('the subject names the position, else the nationality; the request lists only its own blocks, and tags who is not ideal', ex.subj.join() === 'true,true' && ex.rows1 && ex.rows2 && ex.tags, ex);

// ---------------- your answer ----------------
const ans = J(`__reset(); __drop(); var club = __lower, out = {}, rel = GameState.agency.relationships;
    var p = __mk('ST', club.reputation + 2, 27, { style: 'poacher' });
    var mkReq = function (extra) { return ClubRequests.create(__req(Object.assign({ pos: 'ST' }, extra || {})), []); };
    // not ideal, and they pass on him: he cannot be put forward again for this request
    var keep = ClubRequests.SOFT_YES; ClubRequests.SOFT_YES = 0;
    var m1 = mkReq({ style: 'no_such_style' }); out.pass = ClubRequests.propose(m1.id, p.id).why; out.again = ClubRequests.propose(m1.id, p.id).why;
    ClubRequests.SOFT_YES = keep;
    var el = { innerHTML: '' }; Nego.request(el, m1); out.passedShown = el.innerHTML.indexOf(I18n.t('creq.why.passed')) >= 0;
    // nobody for them: closed, nothing lost
    rel[club.id] = 85; ClubRequests.decline(m1.id); out.decline = [!GameState.inbox.some(function (x) { return x.id === m1.id; }), rel[club.id]];
    // a full fit: always yes, and a real offer
    var m2 = mkReq({ style: ClubRequests.styleOf(p) }); var r = ClubRequests.propose(m2.id, p.id);
    var offer = GameState.inbox.find(function (x) { return x.id === r.mailId; });
    out.yes = [r.ok, r.soft, offer && offer.kind, offer && offer.offer.requested, offer && offer.offer.toClubId === club.id, !GameState.inbox.some(function (x) { return x.id === m2.id; })];
    var v = { innerHTML: '' }; Nego.transfer(v, offer); out.askedLine = v.innerHTML.indexOf(I18n.t('creq.askedForHim', { n: 5 })) >= 0;
    // agreed: the usual goodwill and +5 on top
    rel[club.id] = 82; var before = rel[club.id];
    out.gain = (function () { var a = Agency.acceptTransfer(offer, offer.offer.proposedWage, offer.offer.role, 3, 0); return [a.ok, rel[club.id] - before]; })();
    // ignored until the window closes: -3 and a mail
    __mk('CB', club.reputation + 2, 27);
    rel[club.id] = 85; var m3 = ClubRequests.create(__req({ pos: 'CB', dueAbs: GameState.absWeek() + 1 }), []);
    var home = Home.needsAttention().some(function (x) { return x.go === 'mail/' + m3.id; });
    GameState.week += 2; ClubRequests.weekly([]); GameState.week -= 2;
    out.lapse = [home, !GameState.inbox.some(function (x) { return x.id === m3.id; }), rel[club.id], GameState.inbox.some(function (x) { return x.subject === I18n.t('creq.lapsedSubj', { club: club.name }); })];
    return JSON.stringify(out);`);
check('not ideal: they may pass on him, and he cannot be put forward to them again (the request says so)', ans.pass === 'soft' && ans.again === 'passed' && ans.passedShown, ans);
check('"Nobody for them" closes it and costs nothing', ans.decline.join() === 'true,85', ans);
check('a full fit: always yes, a real transfer offer marked as requested, the request closed, and the offer says they asked for him', ans.yes.join() === 'true,0,transfer,true,true,true' && ans.askedLine, ans);
check('a deal agreed: the usual goodwill plus 5 on top', ans.gain[0] === true && ans.gain[1] >= 5 + 2, ans);
check('left unanswered until the window closes: it shows on Home meanwhile, then lapses with relationship -3 and a mail', ans.lapse.join() === 'true,true,82,true', ans);

const loan = J(`__reset(); __drop(); var club = __lower, rel = GameState.agency.relationships;
    var p = __mk('CM', club.reputation + 3, 21, { pot: club.reputation + 9, role: 'fringe' });
    var m = ClubRequests.create(__req({ kind: 'loan', pos: 'CM', dueAbs: GameState.absWeek() + 8 }), []);
    var el = { innerHTML: '' }; Nego.request(el, m); var view = el.innerHTML.indexOf("proposeForRequest('" + m.id + "','" + p.id + "')") >= 0 && el.innerHTML.indexOf(I18n.t('creq.kindLoan')) >= 0;
    var r = ClubRequests.propose(m.id, p.id), mail = GameState.inbox.find(function (x) { return x.id === r.mailId; });
    rel[club.id] = 82; var a = Agency.acceptLoanOffer(mail, mail.offer.role, null, false);
    return JSON.stringify({ view: view, kind: mail.kind, requested: mail.offer.requested, ok: a.ok, gain: rel[club.id] - 82, at: p.onLoanAt === club.id, icon: UI.kindIcon('request') });`);
check('a loan request: the client his club can spare is offered, the club sends a loan offer, and agreeing it adds +2 and +5', loan.view && loan.kind === 'loan' && loan.requested && loan.ok && loan.at && loan.gain === 7 && loan.icon === 'ti-user-search', loan);

check('no errors logged', page.errors.length === 0, page.errors.slice(0, 3));
console.log(failed ? '\nFAILED' : '\nAll club-request checks passed.');
process.exit(failed ? 1 : 0);
