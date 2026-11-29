// The week's pop-up flow (ui/js/screen-home.js + screen-dialogue.js): you can step out of a pop-up chat
// to look at the player (or his club), the chat is only paused, a "Back to your messages" bar leads back,
// the chats after it are not dropped, and the week does not advance until every pop-up is done.
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
const els = {};
const mkEl = id => els[id] || (els[id] = { id, innerHTML: '', style: {}, scrollTop: 0, scrollHeight: 0, querySelectorAll: () => [], addEventListener() {}, appendChild() {} });
const sb = {
    console: { log() {}, warn() {}, error() {} }, setTimeout: fn => { fn(); return 0; }, clearTimeout() {}, Math, Date, JSON,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { addEventListener() {}, getElementById: mkEl, createElement: () => ({ style: {}, textContent: '' }), head: { appendChild() {} }, querySelector: () => null },
    window: { addEventListener() {}, matchMedia: () => ({ matches: false }) }, location: { hash: '' },
};
const nav = [];
sb.Router = { register() {}, link: (a, b) => '#' + a + '/' + b, refresh() { nav.push('refresh'); }, go(r) { nav.push(r); }, modal() {}, closeModal() {}, sheet() {}, closeSheet() {}, result() {} };
vm.createContext(sb);
const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
const ENGINE = [...build.match(/ENGINE_FILES\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
for (const f of ENGINE) { const p = root + 'js/' + f; if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f }); }
for (const f of ['i18n-en.js', 'shim.js', 'screen-dialogue.js', 'screen-home.js']) vm.runInContext(fs.readFileSync(root + 'ui/js/' + f, 'utf8'), sb, { filename: f });
const run = c => vm.runInContext('(function(){' + c + '})()', sb);
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x && !c ? '   ' + x : '')); if (!c) failed = true; };

const r = JSON.parse(run(`
  Rng.seed(2); Clubs.init(); GameState.startNewGame('Netherlands', 'T', 'A'); GameState.save = function () {};
  var club = Clubs.allClubs.find(function (c) { return c.country === 'Netherlands' && c.tier === 1; });
  var mk = function (n) { var p = PlayerGen.makePlayer(club, { ability: 70, age: 25, position: 'CM' }); p.agentId = 'me'; p.everClient = true; p.name = n; GameState.players.push(p); Dialogue.ensureFacts(p); return p; };
  var a = mk('First Client'), b = mk('Second Client');
  var finished = 0; var fin = Home._finishAdvance; Home._finishAdvance = function () { finished++; Home._flowStep = null; };
  GameState.agency.pendingScenes = [{ type: 'hattrick', playerId: a.id }, { type: 'hattrick', playerId: b.id }];
  Home._startMoments();                                 // the first chat is up
  var firstUp = DialogueView.scene && DialogueView.scene.playerId === a.id;
  DialogueView.viewPlayer();                            // step out to his player card
  var paused = DialogueView._suspended && DialogueView.scene && DialogueView.scene.playerId === a.id && !!Home._flowStep;
  var wentTo = Router;
  // a check-in opened meanwhile does not wipe the paused chat
  DialogueView.show(Dialogue.buildCheckinScene(b), function () {});
  DialogueView.leave();
  var restored = DialogueView._suspended && DialogueView.scene && DialogueView.scene.playerId === a.id;
  // advancing the week leads back to the chat instead
  var adv = Sim.advanceWeek, advanced = 0; Sim.advanceWeek = function () { advanced++; return adv.apply(this, arguments); };
  Home.advance();
  var backInChat = !DialogueView._suspended && DialogueView.scene && DialogueView.scene.playerId === a.id && advanced === 0;
  // finish both chats
  DialogueView.leave();
  var secondUp = DialogueView.scene && DialogueView.scene.playerId === b.id;
  DialogueView.leave();
  Sim.advanceWeek = adv; Home._finishAdvance = fin;
  return JSON.stringify({ firstUp: firstUp, paused: paused, restored: restored, backInChat: backInChat, secondUp: secondUp, finished: finished, flowDone: !Home._flowStep });
`));
check('a pop-up chat opens from the queue', r.firstUp);
check('looking at the player only PAUSES the chat (it keeps its place, the flow stays open)', r.paused);
check('a chat opened meanwhile (a check-in) does not wipe the paused one', r.restored);
check('advancing the week leads back to the paused chat instead of advancing', r.backInChat);
check('the next chat in the queue still comes after it (nothing silently dropped)', r.secondUp);
check('the flow ends only once every chat is done', r.finished === 1 && r.flowDone);
check('every screen shows the way back while the flow is unfinished',
    /Home\._flowStep\)[^\n]*flow-return[^\n]*Home\.resumeFlow\(\)/.test(fs.readFileSync(root + 'ui/js/router.js', 'utf8')));
if (failed) process.exit(1);
console.log('All pop-up flow checks passed.');
