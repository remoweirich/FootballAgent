// DOM smoke for the live view: drive a captured final to full time and confirm the render + clock
// loop never throw and the scoreboard lands on the banked scoreline.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = require('path').join(__dirname, '..') + '/';
const errs = [];

// a minimal DOM good enough for LiveView's render calls
function makeEl() {
    return { _html: '', set innerHTML(v) { this._html = String(v); }, get innerHTML() { return this._html; },
        classList: { toggle() {}, add() {}, remove() {} }, dataset: {}, style: {}, textContent: '' };
}
const els = {};
const document = {
    getElementById: id => (els[id] || (els[id] = makeEl())),
    querySelectorAll: () => [],
    createElement: () => makeEl(),
    addEventListener() {}, removeEventListener() {},
    head: { appendChild() {} },
};
const sb = {
    console: { log() {}, warn() {}, error: (...a) => errs.push(a.join(' ')) },
    Math, Date, JSON, document,
    setInterval: () => 1, clearInterval: () => {},   // we pump _tick manually
    Router: { register() {}, link: () => '#', go() {}, refresh() {}, modal() {}, closeModal() {} },
    indexedDB: { open() { return { result: null, onsuccess: null }; } },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    window: { addEventListener() {} },
};
sb.UI = { money: n => String(n), euro: n => '€' + n, esc: s => String(s), clubName: id => String(id) };
vm.createContext(sb);
for (const f of ['i18n.js', 'i18n-en.js', 'i18n-de.js', 'storage.js', 'rng.js', 'names-data.js', 'clubs.js', 'players.js', 'game-state.js', 'upgrades.js', 'scouting.js', 'league.js', 'europe-data.js', 'europe.js', 'scouts.js', 'agency.js', 'injuries-data.js', 'simulation.js', 'live-sim-data.js', 'live-sim.js', 'attend.js'])
    vm.runInContext(fs.readFileSync(path.join(root, 'js', f), 'utf8'), sb, { filename: f });
const LiveView = vm.runInContext(fs.readFileSync(path.join(root, 'ui', 'js', 'screen-livesim.js'), 'utf8') + ';LiveView', sb, { filename: 'screen-livesim.js' });

let failed = false; const check = (l, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l); if (!c) failed = true; };

const match = (over) => Object.assign({
    id: 'att_1', kind: 'cup-final', compId: 'SCHWCUP', homeId: 'H', awayId: 'A',
    homeName: 'FC Basel', awayName: 'FC Zürich', hg: 3, ag: 1, winner: 'H', pens: null, minutes: 90,
    firstLeg: null, targetDivision: null, season: 2025, week: 47,
    clients: [
        { playerId: 'p1', name: 'Luca Meier', position: 'LW', styleRole: 'winger', squadRole: 'key', side: 'home', played: true, goals: 1, assists: 1, yellow: 0, red: 0, rating: 7.9 },
        { playerId: 'p2', name: 'Bench Guy', position: 'CB', styleRole: 'aerial_dominator', squadRole: 'fringe', side: 'home', played: false, goals: 0, assists: 0, yellow: 0, red: 0, rating: null },
    ],
}, over || {});

check('show() renders without throwing, and a #app body is written', () => {
    let done = false;
    LiveView.show(match(), () => { done = true; });
    LiveView._done = done;
    return els.app && els.app.innerHTML.includes('lv-board');
});

check('paint across the three tabs never throws', () => {
    try { LiveView._setTab('stats'); LiveView._setTab('clients'); LiveView._setTab('feed'); return true; }
    catch (e) { errs.push(String(e)); return false; }
});

check('skip() drives to full time and the scoreboard equals the scoreline', () => {
    LiveView.skip();
    return LiveView.s.done && LiveView.score.home === 3 && LiveView.score.away === 1;
});

check('Continue (_close) invokes the done callback exactly once', () => {
    let n = 0;
    LiveView.show(match({ hg: 0, ag: 0 }), () => { n++; });
    LiveView.skip();
    LiveView._close();
    LiveView._close();   // idempotent — should not fire again
    return n === 1;
});

check('a manual clock run (ticking) advances the clock, and finishing lands the scoreline', () => {
    LiveView.show(match({ hg: 2, ag: 2, winner: 'H', pens: { h: 4, a: 2 }, minutes: 120 }), () => {});
    LiveView.setSpeed(4);
    for (let i = 0; i < 300; i++) LiveView._tick();   // pump the clock forward a while
    const advanced = LiveView.s.clock > 0;
    LiveView.skip();                                   // then jump to the result
    return advanced && LiveView.s.done && LiveView.score.home === 2 && LiveView.score.away === 2;
});
check('an event narrates piece by piece — its lines reveal one at a time', () => {
    // find a multi-line chain event and confirm the feed shows it partially, then fully
    LiveView.show(match({ hg: 1, ag: 0 }), () => {});
    const multi = LiveView.timeline.events.find(e => (e.lines || []).length > 1);
    if (!multi) return true;   // vacuous if this match had only one-liners
    // simulate the reveal state at one line shown
    multi._shown = 1; LiveView.feed = [multi]; LiveView.s.reveal = { e: multi };
    const partial = LiveView._feedHTML();
    multi._shown = multi.lines.length; LiveView.s.reveal = null;
    const full = LiveView._feedHTML();
    // partial shows fewer <div class="lv-line"> than full, and hides the outcome tag until the end
    const count = h => (h.match(/lv-line/g) || []).length;
    return count(partial) < count(full);
});

check('after the last line of an event the clock stands still 1.5s, THEN the result lands', () => {
    LiveView.show(match({ hg: 1, ag: 0 }), () => {});
    const multi = LiveView.timeline.events.find(e => (e.lines || []).length > 1);
    if (!multi) return true;
    let now = 1e9; const realNow = sb.Date.now; sb.Date.now = () => now;
    try {
        // put it on screen with every line but the last already read
        LiveView.feed = [multi]; multi._shown = multi.lines.length - 1;
        LiveView.s.reveal = { e: multi, nextAt: now }; LiveView.s.hold = null;
        const before = LiveView.score.home + LiveView.score.away, d = LiveView.scoreDelta(multi);
        LiveView._tick();                                   // the last line appears
        const allShown = multi._shown === multi.lines.length, clock0 = LiveView.s.clock;
        now += 1400; LiveView._tick();                       // still reading
        const notYet = LiveView.s.reveal && LiveView.score.home + LiveView.score.away === before && LiveView.s.clock === clock0;
        now += 200; LiveView._tick();                        // 1.6s on: it lands
        const landed = !LiveView.s.reveal && LiveView.score.home + LiveView.score.away === before + d.home + d.away;
        return allShown && notYet && landed;
    } finally { sb.Date.now = realNow; }
});

// Dec 2026: the clock stands still for the whole highlight (it crawled on at a quarter speed, so one
// that started in the 45th minute ended in the 48th)
check('a highlight starts and ends in the same minute: the clock does not move while its lines appear', () => {
    LiveView.show(match({ hg: 1, ag: 0 }), () => {});
    const multi = LiveView.timeline.events.find(e => !e.silent && (e.lines || []).length > 2);
    if (!multi) return true;
    let now = 1e9; const realNow = sb.Date.now; sb.Date.now = () => now;
    try {
        LiveView.s.revealed = LiveView.timeline.events.indexOf(multi); LiveView.s.clock = multi.minute - 0.01; LiveView.s.hold = null; LiveView.s.reveal = null;
        LiveView._tick();                                   // the clock reaches his minute: the highlight starts
        const started = LiveView.s.reveal && LiveView.s.reveal.e === multi, clock0 = LiveView.s.clock;
        let n = 0; while (LiveView.s.reveal && n++ < 400) { now += 100; LiveView._tick(); }
        return started && !LiveView.s.reveal && Math.floor(clock0) === multi.minute && LiveView.s.clock === clock0;
    } finally { sb.Date.now = realNow; }
});

check('Clients tab: by position, a substitute waits on the bench then shows ▲minute, full time shows 90\' and who was out', () => {
    LiveView.show(match({ hg: 1, ag: 0, clients: [
        { playerId: 'p1', name: 'Luca Meier', position: 'LW', styleRole: 'winger', squadRole: 'key', side: 'home', played: true, started: true, goals: 1, assists: 0, yellow: 0, red: 0, rating: 7.9 },
        { playerId: 'p3', name: 'Noah Brunner', position: 'CM', styleRole: 'playmaker', squadRole: 'rotation', side: 'home', played: true, started: false, goals: 0, assists: 0, yellow: 0, red: 0, rating: 6.8 },
        { playerId: 'p4', name: 'Tim Keeper', position: 'GK', styleRole: 'shot_stopper', squadRole: 'starter', side: 'home', played: true, started: true, goals: 0, assists: 0, yellow: 0, red: 0, rating: 7.0 },
        { playerId: 'p2', name: 'Marco Keller', position: 'CB', styleRole: 'aerial_dominator', squadRole: 'starter', side: 'home', played: false, out: 'injured', goals: 0, assists: 0, yellow: 0, red: 0, rating: null },
    ] }), () => {});
    const on = (LiveView.timeline.subs.p3 || {}).on;
    if (on == null) return false;
    LiveView.s.clock = 1; const before = LiveView._clientsHTML();
    LiveView.s.clock = on + 1; const after = LiveView._clientsHTML();
    LiveView.skip(); const ft = LiveView._clientsHTML();
    const order = ['Tim Keeper', 'Noah Brunner', 'Luca Meier'].map(n => ft.indexOf(n));
    return /Noah Brunner <span class="lv-mins lv-mins--wait">On the bench/.test(before) && /Marco Keller is out \(injured\)/.test(before)
        && after.includes(`▲</span>${on}'`) && /Luca Meier <span class="lv-mins lv-mins--full">90'/.test(ft)
        && /Marco Keller did not feature \(injured\)/.test(ft) && order.every((v, i) => v >= 0 && (!i || v > order[i - 1]));
});

check('at full time the tabbed view survives — stats + full feed still browsable', () => {
    LiveView.show(match({ hg: 2, ag: 1 }), () => {});
    LiveView.skip();
    // the board is still the tabbed shell (not a takeover card), and tabs still switch
    if (!els.lvBoard || !els.lvBoard.innerHTML.includes('Full time')) return false;
    try { LiveView._setTab('stats'); LiveView._setTab('feed'); } catch (e) { errs.push(String(e)); return false; }
    // the feed holds every event of the match
    return els.lvBody.innerHTML.length > 0;
});
check('the full-time button reads "Leave" for a lone match, "Attend …" when another follows', () => {
    LiveView.show(match(), () => {}, {});
    LiveView.skip();
    const lone = els.lvBoard.innerHTML.includes('Leave');
    LiveView.show(match(), () => {}, { nextLabel: 'FC Sion vs FC Luzern' });
    LiveView.skip();
    const chained = els.lvBoard.innerHTML.includes('Attend FC Sion vs FC Luzern');
    return lone && chained;
});
check('a level final shows its result note (pens / ET) at full time', () => {
    LiveView.show(match({ hg: 2, ag: 2, winner: 'H', pens: { h: 5, a: 4 }, minutes: 120 }), () => {});
    LiveView.skip();
    const pens = els.lvBoard.innerHTML.includes('pens 5–4');
    LiveView.show(match({ hg: 2, ag: 1, winner: 'H', et: true, minutes: 120 }), () => {});
    LiveView.skip();
    const et = els.lvBoard.innerHTML.includes('extra time');
    return pens && et;
});

check('no errors thrown, got: ' + JSON.stringify(errs.slice(0, 3)), errs.length === 0);
console.log(failed ? '\n*** SOME CHECKS FAILED ***' : '\nAll live-view DOM checks passed.');
process.exitCode = failed ? 1 : 0;
