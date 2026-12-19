// Leaving a watched final while a chat about it is waiting (Attend.sceneHeld). Played on the real
// screens (tests/mini-dom.js): open the finals from the inbox banner, attend, jump to the result,
// leave, and the chat must open on top of the overview and stay there.
// The bug (December 2026): the banner led to "#attendfinals/undefined", leaving the final changed the
// address to "#attendfinals", and the overview was drawn a moment AFTER the chat had opened, over it.
// "Back to your messages" then had no paused chat to go back to and did nothing, and neither did the
// Advance button: the game was stuck until it was restarted.
const page = require('./mini-dom').open(), { run, $, tap, wait } = page;
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 500) : '')); if (!c) failed = true; };
const hash = () => run('return location.hash;');
const chat = () => run('return $chat();');

run(`Storage.saveGame = function () {}; Clubs.init(); GameState.startNewGame('England', 'Mercer Sports', 'Alex Mercer', null, 'other'); I18n.locale = 'en'; Prefs.set('walkthroughDone', true); Router.start();
    $chat = function () { return document.querySelector('#app > .dlg-wrap') && DialogueView.scene ? (DialogueView.scene.momentType || DialogueView.scene.kind) : null; };`);
wait(50);

check('a link without an id is the plain screen, one with an id is unchanged',
    run(`return Router.link('attendfinals') === '#attendfinals' && Router.link('clubs', "Collina d'Oro") === '#clubs/Collina%20d%27Oro';`));

run(`Router.go('inbox');`); wait(50);
run(`__drawn = null; Router.go('clients', function () { __drawn = Router.current + '|' + !!document.querySelector('.screen'); });`);
const early = run('return __drawn;'); wait(50);
check('Router.go(…, after): to a new address, `after` waits until that screen is drawn', early === null && run('return __drawn;') === 'clients|true', [early, run('return __drawn;')]);
run(`__drawn = null; Router.go('clients', function () { __drawn = Router.current; });`);
check('...and on the same address it runs straight away', run('return __drawn;') === 'clients');

// a client of ours in a promotion final this week, and the chat about his first goal held back until it is seen
const ok = run(`
    Attend.resetCaptures(); GameState.attendWindow = null;
    var p = GameState.players.filter(function (x) { var c = Clubs.getClubById(x.clubId); return !x.agentId && c && c.country === 'England' && c.reputation >= 55 && x.age > 20 && x.age < 28 && !x.injury; })[0];
    Agency.signPlayer(p, 8, 8, 4); p.squadRole = 'key'; __sqCacheWeek = -1;
    var b = Clubs.allClubs.filter(function (c) { return c.country === 'England' && c.id !== p.clubId && c.reputation >= 50; })[0];
    League._twoLeggedFinal(p.clubId, b.id, 'PO');
    Attend.openWindow(GameState._attend);
    Dialogue.queueMoment({ type: 'firstgoal', playerId: p.id });
    Attend.holdSpoilers();
    __p = p; Home._flowStep = null; Router.go('inbox');
    var e = GameState.agency.pendingScenes[0];
    return Attend.window().finals.length === 1 && Attend.isWatchable(0) && !!e.afterFinal && Attend.sceneHeld(e);`);
wait(50);
check('setup: one final to watch, and the chat about his goal waits for it', ok);

tap('a.list-row[href^="#attendfinals"]'); wait(50);
check('the inbox banner leads to the plain #attendfinals', hash() === '#attendfinals', hash());

tap('.lv-ov-btn'); wait(50);
if (chat() === 'prematch') { wait(3000); tap('.dlg-head .icon-btn'); wait(50); }
check('the final is on', !!$('.lv-wrap'));
tap('button[onclick="LiveView.skip()"]'); wait(3000);
tap('button[onclick="LiveView._done()"]'); wait(50);
if (chat() === 'postmatch') { wait(3000); tap('.dlg-head .icon-btn'); }
wait(500);   // the redraw of the overview, if it were still late, lands in here

check('after the final, the chat that waited for it is open', chat() === 'firstgoal', chat());
check('...and the overview behind it is the one we came from', hash() === '#attendfinals', hash());
check('the final counts as watched', run('return Attend.isRevealed(0);'));
wait(3000); tap('.dlg-head .icon-btn'); wait(50);
check('closing the chat ends the messages: nothing waits, no "Back to your messages" bar, back on the overview',
    run('return Home._flowStep === null;') && !$('.flow-return') && !!$('.lv-ov-card') && !chat());

// ---------------- the button can never do nothing ----------------
// a chat of the week's messages with a screen drawn over it, without being paused first
run(`GameState.agency.pendingScenes = [{ type: 'debut', playerId: __p.id }]; Home._startMoments();`); wait(50);
check('a chat of the week is open', chat() === 'debut', chat());
run(`Router.go('inbox');`); wait(50);
check('a screen drawn over it shows "Back to your messages"', !chat() && !!$('.flow-return'));
tap('.flow-return'); wait(50);
check('...which brings that chat back', chat() === 'debut', chat());
// and with the chat lost altogether, the messages carry on instead
run(`Router.go('clients'); DialogueView.scene = null;`); wait(50);
tap('.flow-return'); wait(50);
check('with no chat left, the button carries on and ends the messages', run('return Home._flowStep === null;') && !$('.flow-return'));

console.log(failed ? '\nFAILED' : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
