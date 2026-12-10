// Personality rework, phase 3 (personality_chats_prompt.md): the second round of a complaint, a
// check-in and the talk after a cup final (build on a good reaction, repair a bad one), and the
// opening lines by bond tier.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
const errors = [], els = {};
const mkEl = id => els[id] || (els[id] = { id, innerHTML: '', style: {}, scrollTop: 0, scrollHeight: 0, classList: { add() {}, remove() {}, toggle() {} }, querySelectorAll: () => [], addEventListener() {}, appendChild() {} });
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(x => x && x.stack ? x.stack : String(x)).join(' ')) },
    setTimeout: fn => { fn(); return 0; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Math, Date, JSON,
    indexedDB: undefined, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { addEventListener() {}, getElementById: mkEl, createElement: () => ({ style: {}, textContent: '' }), querySelector: () => null, querySelectorAll: () => [], head: { appendChild() {} }, documentElement: { style: {}, setAttribute() {} } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), location: { hash: '' },
};
sb.window = sb;
sb.Router = { register() {}, link: (a, b) => `#${a}/${b}`, refresh() {}, go() {}, sheet() {}, result() {}, closeSheet() {}, modal() {}, closeModal() {}, isFreshNav: false };
vm.createContext(sb);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of ['i18n-en.js', 'shim.js', 'screen-dialogue.js', 'screen-client-detail.js'])
    vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
const J = c => JSON.parse(run(c));
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); if (!c) failed = true; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

run(`Rng.seed(33); Clubs.init(); GameState.startNewGame('Netherlands', 'Testers', 'Alex Mercer'); GameState.save = function () { globalThis.__saves = (globalThis.__saves || 0) + 1; };
    GameState.agency.balance = 5000000;
    globalThis.HOME = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1 && c.reputation >= 70; });
    globalThis.OPP = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1 && c.id !== HOME.id; });
    globalThis.mk = function (prim, sec) {
        var p = PlayerGen.makePlayer(HOME, { ability: 70, age: 25, position: 'ST' });
        p.nationality = 'Netherlands'; p.agentId = 'me'; p.everClient = true; p.squadRole = 'key';
        p.personality = { primary: prim, secondary: sec, revP: false, revS: false };
        p.bond = 30; p.morale = { club: 60, time: 30, wage: 60, agent: 50 };
        GameState.players.push(p); Dialogue.ensureFacts(p); return p;
    };
    globalThis.cmp = function (p, dim, stage) { p.moraleCase = { dim: dim || 'time', stage: stage || 1, sinceAbsWeek: GameState.absWeek(), promise: null }; p._talkCooldownAbs = null; return p.moraleCase; };
    globalThis.keys = function (list) { return list.map(function (c) { return c.key; }); };
    globalThis.knowAll = function (p) { var f = p.facts; f.family.discovered = f.hobby.discovered = f.favClub.discovered = f.ambition.discovered = true; };
    globalThis.MATCH = { id: 'fin', homeId: HOME.id, awayId: OPP.id, clients: [] };
    return 1;`);

// ---------------------------------------------------------------- 1. which round follows
console.log('-- 1. routing --');
const rt = J(`var out = {};
    function complaint(prim, sec, choice, setup) { var p = mk(prim, sec); cmp(p); if (setup) setup(p); var r = Dialogue.resolveComplaint(p, choice, choice === 'promise' ? Agency.validPromiseTypes(p)[0] : null);
        return [r.reaction, r.round2 ? r.round2.mode : null, r.round2 ? keys(r.round2.choices) : null, r.round2 ? r.round2.after : null]; }
    out.listenGreat = complaint('humble', 'loyal', 'listen');                     // great -> build
    out.listenNeutral = complaint('showman', 'mercenary', 'listen');              // neutral -> the talk ends
    out.deflectBad = complaint('adventurer', 'professional', 'deflect');          // bad -> repair
    out.pushAwful = complaint('hothead', 'loyal', 'pushback');                    // awful -> repair
    out.pushGreat = complaint('professional', 'loyal', 'pushback');               // great, complaint dropped -> build without a promise
    out.promise = complaint('humble', 'loyal', 'promise');                        // a promise is not a reaction: nothing follows
    out.knowsAll = complaint('humble', 'loyal', 'listen', function (p) { knowAll(p); Agency.validPromiseTypes = (function (o) { return function (q) { return q === p ? [] : o.call(Agency, q); }; })(Agency.validPromiseTypes); });
    function final(prim, sec, choice, won) { var p = mk(prim, sec); var r = Dialogue.resolvePostmatch(p, choice, won, { opponent: 'X' });
        return [r.reaction, r.round2 ? r.round2.mode : null, r.round2 ? keys(r.round2.choices) : null, r.round2 ? r.round2.after : null]; }
    out.sitGreat = final('humble', 'loyal', 'sit', false); out.spaceAwful = final('homebody', 'loyal', 'space', false);
    out.toastAwful = final('humble', 'loyal', 'toast', true); out.spaceNeutral = final('humble', 'loyal', 'space', false);
    function checkin(q, setup) { var p = mk('loyal', 'adventurer'); if (setup) setup(p); var r = Dialogue.resolveCheckin(p, q);
        return [r.round2 ? r.round2.mode : null, r.round2 ? r.round2.choices.map(function (c) { return c.q; }) : null]; }
    out.ckLife = checkin('q-life'); out.ckClub = checkin('q-club'); out.ckAll = checkin('q-none', knowAll);
    out.ckOnlyLife = checkin('q-life', function (p) { p.facts.favClub.discovered = p.facts.ambition.discovered = true; });
    // scenes that stay at one round
    var g = mk('showman', 'loyal'); out.gift = Dialogue.resolveGiftClose(g, 'praise').round2;
    out.moment = Dialogue.resolveMoment(g, { kind: 'moment', momentType: 'hattrick', playerId: g.id, extra: {} }, 'praise').round2;
    out.prematch = Dialogue.resolvePrematch(g, Dialogue.buildPrematchScene(g, MATCH), 'fireup').round2;
    return JSON.stringify(out);`);
check('a good or great reaction opens a BUILD round: a promise and something personal',
    rt.listenGreat[0] === 'great' && rt.listenGreat[1] === 'build' && rt.listenGreat[2].join() === 'promise,personal' && rt.listenGreat[3] === 'listen:great', rt.listenGreat);
check('a neutral reaction ends the talk', rt.listenNeutral[0] === 'neutral' && rt.listenNeutral[1] === null, rt.listenNeutral);
check('a bad or awful reaction opens a REPAIR round: apologise or stand your ground',
    rt.deflectBad[0] === 'bad' && rt.deflectBad[1] === 'repair' && rt.deflectBad[2].join() === 'apologise,stand' && rt.deflectBad[3] === 'deflect:bad'
    && rt.pushAwful[0] === 'awful' && rt.pushAwful[1] === 'repair' && rt.pushAwful[3] === 'pushback:awful', [rt.deflectBad, rt.pushAwful]);
check('a complaint he has dropped leaves no promise to make, only the personal question', rt.pushGreat[1] === 'build' && rt.pushGreat[2].join() === 'personal', rt.pushGreat);
check('a promise is followed by nothing; and with nothing left to push for, a good talk simply ends', rt.promise[1] === null && rt.knowsAll[1] === null, [rt.promise, rt.knowsAll]);
check('the cup final talk: build after a great call, repair after an awful one (won or lost), nothing after a neutral one',
    rt.sitGreat[1] === 'build' && rt.sitGreat[2].join() === 'personal' && rt.spaceAwful[1] === 'repair' && rt.spaceAwful[3] === 'space:awful'
    && rt.toastAwful[1] === 'repair' && rt.spaceNeutral[1] === null, rt);
check('a check-in: he answered, so you may ask one thing more, and never the same thing',
    rt.ckLife[0] === 'build' && rt.ckLife[1][0] === 'q-club' && rt.ckClub[1][0] === 'q-life' && rt.ckOnlyLife[0] === null, [rt.ckLife, rt.ckClub, rt.ckOnlyLife]);
check('a check-in with nothing left to learn has no second round', rt.ckAll[0] === null, rt.ckAll);
check('gifts, small moments and the dressing-room word stay at one round', rt.gift === undefined && rt.moment === undefined && rt.prematch === undefined, [rt.gift, rt.moment, rt.prematch]);

// ---------------------------------------------------------------- 2. repair
console.log('-- 2. repair --');
const rp = J(`var out = {};
    // a failed pushback costs: time morale -4, agent morale -3, and (hothead) bond -2
    var p = mk('hothead', 'loyal'); cmp(p); var r = Dialogue.resolveComplaint(p, 'pushback');
    out.cost = [p.bond - 30, p.morale.time - 30, p.morale.agent - 50];
    var a = Dialogue.resolveRound2(p, { kind: 'complaint' }, r.round2, 'apologise');
    out.apologise = [a.ok, p.bond - 30, p.morale.time - 30, p.morale.agent - 50, a.reply && a.reply.text.length > 3, a.round, a.round2 === undefined];
    out.apoLine = DIALOGUE_DATA.complaint.find(function (x) { return x.id === a.reply.id; });
    // standing your ground: by who he is, one step better from bond 50
    function stand(prim, sec, bond) { var q = mk(prim, sec); cmp(q); q.bond = bond; var r1 = Dialogue.resolveComplaint(q, 'deflect'); if (!r1.round2) return ['no round 2', r1.reaction];
        q.talkMem = null;   // (a second awful talk in a season costs extra: phase 2)
        var b0 = q.bond, m0 = q.morale.agent, s = Dialogue.resolveRound2(q, { kind: 'complaint' }, r1.round2, 'stand');
        return [s.reaction, q.bond - b0, q.morale.agent - m0, Dialogue.poleKnown(q, prim === 'adventurer' ? sec : prim), DIALOGUE_DATA.complaint.find(function (x) { return x.id === s.reply.id; }).outcome]; }
    out.standPro = stand('professional', 'adventurer', 30); out.standHot = stand('hothead', 'adventurer', 30);
    out.standProSec = stand('adventurer', 'professional', 30); out.standHotSec = stand('adventurer', 'hothead', 30);
    out.standProTrust = stand('adventurer', 'professional', 60); out.standHotTrust = stand('hothead', 'adventurer', 60);
    // after a lost final
    var f = mk('homebody', 'mercenary'); var r1 = Dialogue.resolvePostmatch(f, 'space', false, { opponent: 'X' });
    out.finalCost = [f.bond - 30, f.morale.agent - 50];
    var scene = { kind: 'postmatch', won: false, extra: { opponent: 'X' } };
    var fa = Dialogue.resolveRound2(f, scene, r1.round2, 'apologise');
    out.finalApo = [f.bond - 30, f.morale.agent - 50, DIALOGUE_DATA.final.find(function (x) { return x.id === fa.reply.id; })];
    var f2 = mk('humble', 'mercenary'); r1 = Dialogue.resolvePostmatch(f2, 'toast', true, { opponent: 'X' });
    var fs2 = Dialogue.resolveRound2(f2, { kind: 'postmatch', won: true, extra: { opponent: 'X' } }, r1.round2, 'stand');
    out.winStand = [fs2.reaction, DIALOGUE_DATA.final.find(function (x) { return x.id === fs2.reply.id; }).beat];
    // which lines: only round-2 lines, the exact branch most of the time, any:bad otherwise
    var n = 300, exact = 0, anyBad = 0, wrong = 0;
    for (var i = 0; i < n; i++) { var q = mk('showman', 'mercenary'); cmp(q); q.bond = 30; var rr = Dialogue.resolveComplaint(q, 'pushback');
        var rid = Dialogue.resolveRound2(q, { kind: 'complaint' }, rr.round2, 'apologise').reply.id;
        var line = DIALOGUE_DATA.complaint.find(function (x) { return x.id === rid; });
        if (line.round !== 2 || line.choice !== 'apologise') wrong++; else if (line.after === 'pushback:bad') exact++; else if (line.after === 'any:bad') anyBad++; else wrong++; q.agentId = null; }
    out.lines = [exact / n, anyBad / n, wrong];
    // a round-2 line is never said in round 1
    var leak = 0; for (i = 0; i < 200; i++) { var z = mk('adventurer', 'professional'); cmp(z); var id = Dialogue.resolveComplaint(z, 'deflect').reply.id; if (DIALOGUE_DATA.complaint.find(function (x) { return x.id === id; }).round === 2) leak++; z.agentId = null; }
    out.leak = leak;
    return JSON.stringify(out);`);
check('the failed pushback cost him: -2 bond, -4 on the complaint, -3 on you', rp.cost.join() === '-2,-4,-3', rp.cost);
check('an apology takes back about half of it (bond -1, complaint -2, you -1 or -2), and nothing follows',
    rp.apologise[0] === true && rp.apologise[1] === -1 && rp.apologise[2] === -2 && (rp.apologise[3] === -1 || rp.apologise[3] === -2) && rp.apologise[4] && rp.apologise[5] === 2 && rp.apologise[6], rp.apologise);
check('his answer is a round-2 line for that branch (pushback gone wrong, or the any:bad fallback)',
    rp.apoLine.round === 2 && rp.apoLine.choice === 'apologise' && ['pushback:bad', 'any:bad'].includes(rp.apoLine.after), rp.apoLine);
check('standing your ground pays off with a professional (great: +3 bond, +3 morale, revealed) and backfires with a hothead (awful: -3, -3)',
    rp.standPro.join() === 'great,3,3,true,good' && rp.standHot.join() === 'awful,-3,-3,true,bad', [rp.standPro, rp.standHot]);
check('the fit is strong (+2 / -2), so it is great or awful even as his secondary pole', rp.standProSec.slice(0, 4).join() === 'great,3,3,true' && rp.standHotSec.slice(0, 4).join() === 'awful,-3,-3,true', [rp.standProSec, rp.standHotSec]);
check('from bond 50 the same words land one step better (good becomes great, awful becomes bad)',
    rp.standProTrust[0] === 'great' && rp.standHotTrust[0] === 'bad' && rp.standHotTrust[1] === -1, [rp.standProTrust, rp.standHotTrust]);
check('after a lost final: leaving a homebody alone costs -2 bond, -3 morale; the apology takes back half',
    rp.finalCost.join() === '-2,-3' && rp.finalApo[0] === -1 && (rp.finalApo[1] === -1 || rp.finalApo[1] === -2) && rp.finalApo[2].beat === 'loss-reply' && rp.finalApo[2].round === 2, rp);
check('after a won final the round-2 lines come from the win side', rp.winStand[1] === 'win-reply', rp.winStand);
check('a line written for exactly that round-1 choice is preferred, the any:bad lines fill in', rp.lines[0] > 0.6 && rp.lines[1] > 0.05 && rp.lines[2] === 0, rp.lines);
check('a round-2 line is never said in round 1', rp.leak === 0);

// ---------------------------------------------------------------- 3. build
console.log('-- 3. build --');
const bd = J(`var out = {};
    var p = mk('humble', 'loyal'); var c = cmp(p); var r = Dialogue.resolveComplaint(p, 'listen');
    var b0 = p.bond, pr = Dialogue.resolveRound2(p, { kind: 'complaint' }, r.round2, 'promise', Agency.validPromiseTypes(p)[0]);
    out.promise = [pr.ok, !!p.moraleCase.promise, pr.reply && pr.reply.text.length > 3, DIALOGUE_DATA.complaint.find(function (x) { return x.id === pr.reply.id; }).choice];
    var q = mk('humble', 'loyal'); cmp(q); r = Dialogue.resolveComplaint(q, 'listen'); b0 = q.bond;
    var qq = r.round2.choices.find(function (x) { return x.key === 'personal'; });
    var pe = Dialogue.resolveRound2(q, { kind: 'complaint' }, r.round2, 'personal');
    out.personal = [qq.q, qq.label.length > 5, qq.say.length > 5, q.facts.family.discovered, q.bond - b0, !!pe.note, DIALOGUE_DATA.checkin.some(function (x) { return x.id === pe.reply.id; }), q._checkinAbs === undefined];
    // a check-in's second question tells you one more thing
    var k = mk('loyal', 'adventurer'); var r1 = Dialogue.resolveCheckin(k, 'q-club'); var kb = k.bond;
    var k2 = Dialogue.resolveRound2(k, { kind: 'checkin' }, r1.round2, 'personal');
    out.checkin = [k.facts.favClub.discovered, k.facts.family.discovered, k.bond - kb, !!k2.note, k2.round2 === undefined];
    // stage 2 has no promise to offer, in either round
    var s2 = mk('humble', 'loyal'); cmp(s2, 'time', 2); r = Dialogue.resolveComplaint(s2, 'listen'); out.stage2 = r.round2 ? keys(r.round2.choices) : null;
    // a bad promise type is refused without ending the talk
    var bad = mk('humble', 'loyal'); cmp(bad); r = Dialogue.resolveComplaint(bad, 'listen'); out.badPromise = Dialogue.resolveRound2(bad, { kind: 'complaint' }, r.round2, 'promise', 'nonsense').ok;
    return JSON.stringify(out);`);
check('build: the promise is made in round 2 and answered with a promise line', bd.promise.join() === 'true,true,true,promise', bd.promise);
check('build: the personal question is a check-in question; he tells you something new (+1 bond) without using up the check-in',
    bd.personal[0] === 'q-life' && bd.personal.slice(1).join() === 'true,true,true,1,true,true,true', bd.personal);
check('a check-in can teach you two things: the question you asked and one more', bd.checkin.join() === 'true,true,1,true,true', bd.checkin);
check('a stage-2 complaint offers no promise in the second round either', bd.stage2 && bd.stage2.join() === 'personal', bd.stage2);
check('a promise that cannot be made is refused, not swallowed', bd.badPromise === false);

// ---------------------------------------------------------------- 4. the chat
console.log('-- 4. chat flow --');
const ui = J(`var out = {};
    var p = mk('adventurer', 'professional'); cmp(p); globalThis.__saves = 0;
    DialogueView.show(Dialogue.buildComplaintScene(p), function () { out.closed = (out.closed || 0) + 1; });
    out.r1 = keys(DialogueView.pendingChoices);
    DialogueView.pick('deflect');
    out.r2 = keys(DialogueView.pendingChoices); out.savedAfterR1 = __saves;
    out.leaveLabel = DialogueView.pendingChoices[DialogueView.pendingChoices.length - 1].label;
    DialogueView.pick('apologise');
    out.end = keys(DialogueView.pendingChoices); out.savedAfterR2 = __saves;
    out.bubbles = DialogueView.bubbles.filter(function (b) { return b.side !== 'sys'; }).map(function (b) { return b.side; });
    DialogueView.pick('leave'); out.closedOnce = out.closed === 1 && DialogueView.scene === null;
    // leaving after round 1 is "leave it there": nothing more happens
    var q = mk('adventurer', 'professional'); cmp(q);
    DialogueView.show(Dialogue.buildComplaintScene(q), function () { out.closed2 = (out.closed2 || 0) + 1; });
    DialogueView.pick('deflect'); var snap = JSON.stringify([q.bond, q.morale]);
    DialogueView.pick('leave'); out.leftAfterR1 = [out.closed2, JSON.stringify([q.bond, q.morale]) === snap, DialogueView.r2];
    // the promise in round 2 goes through its sub-menu, and "on second thought" returns to round 2
    var h = mk('humble', 'loyal'); cmp(h);
    DialogueView.show(Dialogue.buildComplaintScene(h), function () {});
    DialogueView.pick('listen'); var top = keys(DialogueView.pendingChoices);
    DialogueView.pick('promise'); var sub = keys(DialogueView.pendingChoices);
    DialogueView.pick('back'); var back = keys(DialogueView.pendingChoices);
    DialogueView.pick('promise'); DialogueView.pick(sub[0]);
    out.promise = [top, sub.length >= 2 && sub[sub.length - 1] === 'back', back.join() === top.join(), !!h.moraleCase.promise, keys(DialogueView.pendingChoices)];
    DialogueView.leave();
    // cut off between the rounds: round 1 is banked, the next talk starts clean
    var z = mk('adventurer', 'professional'); cmp(z);
    DialogueView.show(Dialogue.buildComplaintScene(z), function () {}); DialogueView.pick('deflect');
    var saved = JSON.parse(JSON.stringify(z)); DialogueView.scene = null; DialogueView.r2 = null;   // the app is closed here
    out.banked = [saved.talkMem.last.complaint, saved._talkCooldownAbs === GameState.absWeek(), Object.keys(saved).some(function (k) { return /round2|r2/i.test(k); })];
    GameState.players.push(saved); saved._talkCooldownAbs = null;
    DialogueView.show(Dialogue.buildComplaintScene(saved), function () {}); out.fresh = [DialogueView.r2, keys(DialogueView.pendingChoices).slice(0, 2)]; DialogueView.leave();
    // a check-in in the chat: question, answer, one more question, done
    var k = mk('loyal', 'adventurer'); DialogueView.show(Dialogue.buildCheckinScene(k), function () {});
    DialogueView.pick('q-club'); var ck2 = keys(DialogueView.pendingChoices); DialogueView.pick('personal');
    out.checkin = [ck2, keys(DialogueView.pendingChoices), k.facts.favClub.discovered && k.facts.family.discovered]; DialogueView.leave();
    // after the final
    var f = mk('homebody', 'mercenary'); DialogueView.show(Dialogue.buildPostmatchScene(f, MATCH, false), function () {});
    DialogueView.pick('space'); var fr2 = keys(DialogueView.pendingChoices); DialogueView.pick('stand');
    out.final = [fr2, keys(DialogueView.pendingChoices)]; DialogueView.leave();
    return JSON.stringify(out);`);
check('round 1 then round 2 in the same chat: two repair choices and "Leave it there"',
    ui.r1.slice(0, 4).join() === 'listen,promise,pushback,deflect' && ui.r2.join() === 'apologise,stand,leave' && ui.leaveLabel === 'Leave it there', ui);
check('after round 2 only the way out is left, and the chat reads you, him, you, him', ui.end.join() === 'leave' && ui.bubbles.join() === 'client,me,client,me,client', ui);
check('each round is saved as it happens', ui.savedAfterR1 === 1 && ui.savedAfterR2 === 2, [ui.savedAfterR1, ui.savedAfterR2]);
check('closing ends the chat once', ui.closedOnce === true);
check('leaving after round 1 changes nothing more ("leave it there")', ui.leftAfterR1[0] === 1 && ui.leftAfterR1[1] === true, ui.leftAfterR1);
check('the round-2 promise opens its sub-menu, "on second thought" returns to round 2, and the promise is made',
    ui.promise[0].join() === 'promise,personal,leave' && ui.promise[1] && ui.promise[2] && ui.promise[3] && ui.promise[4].join() === 'leave', ui.promise);
check('cut off between the rounds: round 1 is in the save, nothing of round 2 is, and the next talk starts at round 1',
    ui.banked[0] === 'bad' && ui.banked[1] === true && ui.banked[2] === false && ui.fresh[0] === null && ui.fresh[1].join() === 'listen,promise', [ui.banked, ui.fresh]);
check('a check-in in the chat: your question, his answer, one more question, done', ui.checkin[0].join() === 'personal,leave' && ui.checkin[1].join() === 'leave' && ui.checkin[2] === true, ui.checkin);
check('the cup final talk runs to a second round too', ui.final[0].join() === 'apologise,stand,leave' && ui.final[1].join() === 'leave', ui.final);

// ---------------------------------------------------------------- 5. openers by bond tier
console.log('-- 5. bond-tier openers --');
const bt = J(`var D = DIALOGUE_DATA, out = {};
    var tierOf = function (id, rows) { var r = rows.find(function (x) { return x.id === id; }); return r.bondMax != null ? 'formal' : r.bondMin != null ? 'family' : 'plain'; };
    function opens(bond, n) { var p = mk('loyal', 'adventurer'); p.bond = bond; var c = { formal: 0, family: 0, plain: 0 }, ids = [];
        for (var i = 0; i < n; i++) { p._linesSeen = []; cmp(p, ['time', 'club', 'wage', 'agent'][i % 4]); var id = Dialogue.buildComplaintScene(p).open.id; c[tierOf(id, D.complaint)]++; }
        p.agentId = null; return c; }
    out.business = opens(10, 400); out.trusted = opens(40, 200); out.family = opens(80, 400);
    function ck(bond, n) { var p = mk('showman', 'mercenary'); p.bond = bond; var c = { formal: 0, family: 0, plain: 0 };
        for (var i = 0; i < n; i++) { p._linesSeen = []; c[tierOf(Dialogue.buildCheckinScene(p).open.id, D.checkin)]++; } p.agentId = null; return c; }
    out.ckBusiness = ck(5, 300); out.ckFamily = ck(90, 300);
    // never a loop: with the tier line just said, the next opener is another one
    var p = mk('loyal', 'adventurer'); p.bond = 10; cmp(p, 'wage'); var run = [], rep = false, formal = 0;
    for (var i = 0; i < 12; i++) { var id = Dialogue.buildComplaintScene(p).open.id; if (run.length && run[run.length - 1] === id) rep = true; if (tierOf(id, D.complaint) === 'formal') formal++; run.push(id); }
    out.noLoop = [rep, new Set(run).size, formal];
    // moments: the same idea
    var m = mk('loyal', 'adventurer'); m.bond = 80; var fam = 0;
    for (i = 0; i < 200; i++) { m._linesSeen = []; var s = Dialogue.buildMomentScene({ type: 'hattrick', playerId: m.id }); if (tierOf(s.open.id, D.moments) === 'family') fam++; }
    m.bond = 40; var none = 0; for (i = 0; i < 100; i++) { m._linesSeen = []; if (tierOf(Dialogue.buildMomentScene({ type: 'hattrick', playerId: m.id }).open.id, D.moments) !== 'plain') none++; }
    out.moment = [fam / 200, none];
    // below Trusted he says Mr / Mrs surname, so the formal line reads formal
    var b = mk('loyal', 'adventurer'); b.bond = 10; GameState.agency.agentGender = 'male'; cmp(b, 'agent'); var formalText = null;
    for (i = 0; i < 80 && !formalText; i++) { b._linesSeen = []; var o = Dialogue.buildComplaintScene(b).open; if (tierOf(o.id, D.complaint) === 'formal') formalText = o.text; }
    out.address = formalText;
    return JSON.stringify(out);`);
check('at Business (bond under 25) he can open formally, never the Family way', bt.business.formal > 60 && bt.business.family === 0 && bt.business.plain > 100, bt.business);
check('at Family (75 and up) he can open the personal way, never formally', bt.family.family > 60 && bt.family.formal === 0 && bt.family.plain > 100, bt.family);
check('in between, only the plain openers', bt.trusted.formal === 0 && bt.trusted.family === 0, bt.trusted);
check('check-ins follow the same rule', bt.ckBusiness.formal > 40 && bt.ckBusiness.family === 0 && bt.ckFamily.family > 40 && bt.ckFamily.formal === 0, [bt.ckBusiness, bt.ckFamily]);
check('openers never loop: no line twice running, and the one formal wage line at most twice in a dozen talks', bt.noLoop[0] === false && bt.noLoop[1] >= 6 && bt.noLoop[2] <= 2, bt.noLoop);
check('moments have tier openers too (Family), and none in between', bt.moment[0] > 0.2 && bt.moment[1] === 0, bt.moment);
check('a formal opener addresses you as Mr Mercer', typeof bt.address === 'string' && /Mr Mercer/.test(bt.address), bt.address);

check('no errors logged', errors.length === 0, errors.slice(0, 3));
console.log(failed ? '\n*** SOME CHECKS FAILED ***' : '\nAll personality phase 3 checks passed.');
process.exitCode = failed ? 1 : 0;
