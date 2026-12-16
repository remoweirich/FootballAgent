// The six young players a new agency knows through contacts (PlayerGen.CONTACTS), and the prompt to
// look at a talent's potential before signing him (ClientDetail.potentialPrompt).
// Played on the real screens (tests/mini-dom.js).
const page = require('./mini-dom').open(), { run, $, $$, tap, wait } = page;
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 500) : '')); if (!c) failed = true; };
const LANGS = ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt'];

run(`Storage.saveGame = function () {}; Clubs.init(); I18n.locale = 'en'; Prefs.set('walkthroughDone', true);`);

// ---------------- the six ----------------
console.log('-- who they are --');
// [ability from, to, potential from, to]: one big talent, one solid, three long shots, one not worth it
const SPEC = [[13, 18, 50, 56], [16, 22, 36, 45], [10, 16, 25, 36], [10, 16, 25, 36], [10, 16, 25, 36], [10, 19, 20, 24]];
for (const c of ['Netherlands', 'England', 'Switzerland']) {
    const R = JSON.parse(run(`GameState.startNewGame('${c}', 'Mercer Sports', 'Alex Mercer', null, 'other'); Rng.seed(2026); var out = [], keep = GameState.players;
        for (var i = 0; i < 500; i++) { GameState.players = []; PlayerGen.seedKnownProspects(); out.push(GameState.players.map(function (p) { var k = Clubs.getClubById(p.clubId);
            return { ab: p.ability, pot: p.potential, age: p.age, pos: p.position, name: p.name, club: p.clubId, ok: k.country === '${c}' && k.tier >= 3 && p.squadRole === 'youth' && p.knownToAgent && p.agentId == null, sign: Agency.canSign(p).ok }; })); }
        GameState.players = keep; return JSON.stringify(out);`));
    const range = (i, k) => { const v = R.map(g => g[i][k]); return [Math.min(...v), Math.max(...v)].join('-'); };
    check(`${c}: six of them, each within his own range of ability and potential, the ends included`, R.every(g => g.length === 6) && SPEC.every((s, i) => range(i, 'ab') === s[0] + '-' + s[1] && range(i, 'pot') === s[2] + '-' + s[3]), SPEC.map((s, i) => range(i, 'ab') + ' ' + range(i, 'pot')));
    check(`${c}: 15 to 18, in the youth of a club of the country from the third tier down, and each would sign with a new agency`, R.every(g => g.every(p => p.age >= 15 && p.age <= 18 && p.ok && p.sign)));
    const kees = R.every(g => g[0].name === 'Kees Peters' && g[0].club === 'tec');
    check(`${c}: the big talent is 16 and a CAM` + (c === 'Netherlands' ? ', Kees Peters of TEC' : ', and not Kees Peters'), R.every(g => g[0].age === 16 && g[0].pos === 'CAM') && kees === (c === 'Netherlands'));
}
// the estimate on the Potential tab has to be worth the look: the ability alone points at the wrong one
const V = JSON.parse(run(`var n = 600, best = 0, top = 0, keep = GameState.players; Rng.seed(4); for (var i = 0; i < n; i++) { GameState.players = []; PlayerGen.seedKnownProspects(); var s = GameState.players;
        var up = s.map(function (p) { Scouting.ensureReport(p); return Scouting.ceilingRange(p).upper; }); if (up.every(function (u) { return u <= up[0]; })) best++; if (s.every(function (p) { return p.ability <= s[0].ability; })) top++; }
    GameState.players = keep; return JSON.stringify([best / n, top / n]);`));
check('the Potential tab shows the big talent as the best or joint best nine times out of ten; the ability hardly ever does', V[0] > 0.9 && V[1] < 0.2, V);

// ---------------- the prompt before signing ----------------
console.log('-- look at his potential first --');
run(`GameState.startNewGame('England', 'Mercer Sports', 'Alex Mercer', null, 'other'); Router.start(); Router.go('scouting');`); wait(50);
check('a new game: six in the Scouting tab', $$('#scoutSection a.cl-card').length === 6);
tap('#scoutSection a.cl-card'); wait(50);
const id = run(`return Router.parse().params[0];`);
tap('button[onclick*="openSign"]');
check('offering terms without having seen his Potential tab: the window says so first', !!$('.sheet #signPotPrompt') && /haven't looked at his potential/.test($('#signPotPrompt').textContent));
check('...it only reminds: he can still be signed right away', !$('#signProposeBtn').disabled);
tap('#signPotPrompt button');
check('its button closes the window and opens the Potential tab', !$('.sheet') && run(`return ClientDetail.ctx('${id}').tab;`) === 'potential' && /Scouting report/.test($('#screenBody').textContent));
run(`ClientDetail.setTab('${id}', 'overview');`); tap('button[onclick*="openSign"]');
check('now he has seen it: no more prompt for this player', !!$('.sheet') && !$('#signPotPrompt'));
run('Router.closeSheet();'); run(`Router.go('scouting');`); wait(50);
tap($$('#scoutSection a.cl-card')[1]); wait(50);
const id2 = run(`return Router.parse().params[0];`);
tap('button.tab[onclick*="\'potential\'"]'); tap('button.tab[onclick*="\'overview\'"]'); tap('button[onclick*="openSign"]');
check('who looks by himself is never asked', id2 !== id && !!$('.sheet') && !$('#signPotPrompt'));
run('Router.closeSheet();'); run(`Router.go('scouting');`); wait(50);
tap($$('#scoutSection a.cl-card')[2]); wait(50); tap('button[onclick*="openSign"]');
const id3 = run(`return Router.parse().params[0];`);
check('the next one is a new question', !!$('#signPotPrompt'));
run(`var c = ClientDetail.ctx('${id3}').sign; c.wage = 25; c.sponsor = 25; c.term = 1; ClientDetail.proposeSign('${id3}');`);
check('...but it does not come back while the two of you haggle', !!$('.sheet') && !$('#signPotPrompt') && run(`return ClientDetail.ctx('${id3}').sign.round;`) === 2);
check('that he was looked at is saved with the player', run(`return JSON.parse(JSON.stringify(GameState.getPlayer('${id}')))._potSeen === true && isPersistedPlayer(GameState.getPlayer('${id}'));`));
check('the prompt and its button are there in all 7 languages', LANGS.every(l => run(`var p = I18n.packs['${l}']; return !!p['cd.signPotential'] && !!p['cd.signPotentialBtn'];`)) && new Set(LANGS.map(l => run(`return I18n.packs['${l}']['cd.signPotential'];`))).size === 7);
check('the button is not mistaken for "See potential", the ad on the next screen', LANGS.every(l => run(`var p = I18n.packs['${l}'], w = function (s) { return s.toLowerCase().replace(/ (his|su|son|suo|zijn|dele)\\b/g, ''); }; return w(p['cd.signPotentialBtn']) !== w(p['cd.seePotential']) && !/poten/i.test(p['cd.signPotentialBtn']);`)));
check('the last card of the walkthrough says it too, in all 7: six players, and the Potential tab before signing', LANGS.every(l => run(`var t = I18n.packs['${l}']['wt.outro']; return t.indexOf('{tabPotential}') > 0 && t.indexOf('{tabScouting}') > 0;`))
    && run(`return PlayerGen.CONTACTS.length === 6 && /six young players/.test(I18n.packs.en['wt.outro']);`));

check('no engine or screen errors', !page.errors.length, page.errors.slice(0, 3));
console.log(failed ? '\n*** FAIL ***' : '\nAll contact checks passed.');
process.exit(failed ? 1 : 0);
