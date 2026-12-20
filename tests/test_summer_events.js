// The summer calendar (December 2026, Dialogue.SUMMER): housewarming, a 30th birthday, a charity match, a football
// camp, a restaurant or a business opening, a postcard from an adventurer, a coaching badge at 30 or older; plus
// the wedding and the christening. Each kind at most once a summer, at most four in all, one per client, one a week.
const page = require('./mini-dom').open(), { run } = page;
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x !== undefined && !c ? '   ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 600) : '')); if (!c) failed = true; };
const J = s => JSON.parse(run(s));

run(`Storage.saveGame = function () {}; Clubs.init(); GameState.startNewGame('Spain', 'Mercer Sports', 'Alex Mercer', null, 'other'); I18n.locale = 'en'; Prefs.set('walkthroughDone', true);
    __pool = GameState.players.filter(function (p) { var c = Clubs.getClubById(p.clubId); return !p.agentId && c && c.country === 'Spain' && p.age > 21 && p.age < 30 && !p.injury; }); __n = 0;
    __sign = function (prim, sec, age) { var p = __pool[__n++]; Agency.signPlayer(p, 8, 8, 4); p.personality = { primary: prim, secondary: sec }; if (age) p.age = age; Dialogue.addBond(p, 60 - Dialogue.bondOf(p)); return p; };
    __realNext = Rng.next; __fix = function (v) { Rng.next = function () { return v; }; }; __unfix = function () { Rng.next = __realNext; };`);

// ---------------- who can have which event ----------------
const e = J(`var y = GameState.seasonStartYear, ok = function (p, k) { return Dialogue._summerOk(p, k, y, Dialogue.bondOf(p)); };
    var a = __sign('professional', 'loyal', 29), b = __sign('humble', 'homebody', 30), c = __sign('adventurer', 'showman', 25), d = __sign('mercenary', 'hothead', 23);
    var out = {};
    out.bday = [ok(a, 'birthday30'), ok(b, 'birthday30'), ok(c, 'birthday30')];
    a._ev = { birthday30: y }; out.bdayOnce = ok(a, 'birthday30'); a._ev = {};
    out.coach = [ok(a, 'coaching'), ok(b, 'coaching')];
    out.post = [ok(c, 'postcard'), ok(a, 'postcard'), ok(d, 'postcard')];
    c._ev = { postcard: y - 1 }; out.postLast = ok(c, 'postcard'); c._ev = { postcard: y - 2 }; out.postTwoAgo = ok(c, 'postcard'); c._ev = {};
    out.age = [ok(d, 'charity'), ok(c, 'charity'), ok(c, 'restaurant'), ok(b, 'restaurant'), ok(d, 'business')];
    // a housewarming needs a move to his club or a 30% raise in the last year, once per club
    d.history = { ability: [], wage: [], fees: [] }; out.houseNone = ok(d, 'housewarming');
    d.history.fees.push({ t: GameState.absWeek() - 10, toId: d.clubId }); out.houseMove = ok(d, 'housewarming');
    d.history.fees[0].t = GameState.absWeek() - 80; out.houseOld = ok(d, 'housewarming');
    d.history.wage = [{ t: GameState.absWeek() - 60, value: 1000 }, { t: GameState.absWeek() - 5, value: 1400 }]; out.houseRaise = ok(d, 'housewarming');
    d.history.wage[1].value = 1200; out.houseSmallRaise = ok(d, 'housewarming');
    d.history.wage[1].value = 1400; d._ev = { housewarming: d.clubId }; out.houseSameClub = ok(d, 'housewarming'); d._ev = {};
    // closeness: Trusted (25) is enough for a charity match or a coaching badge, a party at home wants a Confidant (50)
    Dialogue.addBond(b, 30 - Dialogue.bondOf(b)); out.bond30 = [ok(b, 'coaching'), ok(b, 'camp')]; Dialogue.addBond(d, 30 - Dialogue.bondOf(d)); out.bond30house = ok(d, 'housewarming');
    Dialogue.addBond(b, 20 - Dialogue.bondOf(b)); out.bond20 = ok(b, 'coaching');
    // the chance follows who he is
    out.chance = { humbleCharity: Dialogue._summerChance(b, Dialogue.SUMMER.kinds.charity), proCharity: Dialogue._summerChance(a, Dialogue.SUMMER.kinds.charity),
        proCoach: Dialogue._summerChance(a, Dialogue.SUMMER.kinds.coaching), otherCoach: Dialogue._summerChance(b, Dialogue.SUMMER.kinds.coaching) };
    return JSON.stringify(out);`);
check('a 30th birthday: only in the season he turns thirty (29 now), and once', e.bday.join() === 'true,false,false' && e.bdayOnce === false, e);
check('a coaching badge: 30 and over', e.coach.join() === 'false,true', e.coach);
check('a postcard: adventurers only, and not two summers running', e.post.join() === 'true,false,false' && e.postLast === false && e.postTwoAgo === true, e);
check('ages: charity and camp from 24, restaurant and business from 26', e.age.join() === 'false,true,false,true,false', e.age);
check('housewarming: after a move or a 30% raise in the last year, once per club', !e.houseNone && e.houseMove && !e.houseOld && e.houseRaise && !e.houseSmallRaise && !e.houseSameClub, e);
check('closeness: Trusted is enough for a coaching badge or a camp; a housewarming wants a Confidant', e.bond30.join() === 'true,true' && e.bond30house === false && e.bond20 === false, e);
check('the chance follows the man: a humble man\'s charity match, a professional\'s coaching badge', e.chance.humbleCharity === 0.1 && e.chance.proCharity === 0.03 && e.chance.proCoach === 0.25 && e.chance.otherCoach === 0.1, e.chance);

// ---------------- one summer: at most four, each kind once, one per client, one a week ----------------
const s = J(`GameState.agency.pendingScenes = []; GameState.agency.talkProposals = [];
    Agency.clients().forEach(function (p) { p.agentId = null; });   // a fresh agency for this
    var many = [];
    [['showman', 'humble', 29], ['humble', 'loyal', 31], ['adventurer', 'mercenary', 27], ['professional', 'homebody', 33], ['mercenary', 'showman', 28],
     ['homebody', 'humble', 26], ['adventurer', 'loyal', 24], ['loyal', 'professional', 29], ['showman', 'mercenary', 32]].forEach(function (t) {
        var p = __sign(t[0], t[1], t[2]); var f = Dialogue.ensureFacts(p); f.family = { status: t[0] === 'humble' ? 'kids' : 'partner', discovered: true };
        p.history = p.history || { ability: [], wage: [], fees: [] }; p.history.fees.push({ t: GameState.absWeek() - 4, toId: p.clubId }); p._ev = {}; p._evWedding = false; p._evChristening = false; many.push(p); });
    var now = GameState.absWeek();
    GameState.agency.pendingScenes = [];   // (the bond set above can bring a thank-you gift; not a summer event)
    __fix(0.001);   // every roll succeeds: every kind has candidates
    Dialogue.onSeasonRollover();
    __unfix();
    var q = GameState.agency.summerQueue || [], first = GameState.agency.pendingScenes.filter(function (e) { return e.type !== 'itchy'; });
    var all = first.concat(q.map(function (e) { return e.entry; }));
    var kindOf = function (e) { return e.type === 'invite' ? (/wedding/.test(e.occasion) ? 'wedding' : 'christening') : e.type; };
    var res = { n: all.length, kinds: all.map(kindOf), players: all.map(function (e) { return e.playerId; }), first: first.length, due: q.map(function (e) { return e.due - now; }) };
    // a week later the next one comes, and only that one
    GameState.agency.pendingScenes = [];
    q.forEach(function (e) { e.due -= 1; });   // (as if a week had passed)
    Dialogue._summerTick(); res.afterWeek = GameState.agency.pendingScenes.length; res.leftInQueue = q.length;
    Dialogue._summerTick(); res.afterTwoTicks = GameState.agency.pendingScenes.length;
    // a client who has left the agency by then gets no chat
    var nxt = q[0]; if (nxt) { nxt.due = 0; GameState.getPlayer(nxt.entry.playerId).agentId = null; GameState.agency.pendingScenes = []; Dialogue._summerTick(); res.goneDropped = GameState.agency.pendingScenes.length === 0; GameState.getPlayer(nxt.entry.playerId).agentId = 'me'; }
    // the picked are marked, the others can come up next summer
    res.marked = many.filter(function (p) { return p._ev && Object.keys(p._ev).length; }).length + many.filter(function (p) { return p._evWedding || p._evChristening; }).length;
    return JSON.stringify(res);`);
check('a summer with every kind possible: four events, no more', s.n === 4, s);
check('...four different kinds', new Set(s.kinds).size === 4, s.kinds);
check('...four different clients', new Set(s.players).size === 4, s.players);
check('...the first one now, the others one a week after it', s.first === 1 && s.due.join() === '1,2,3', s);
check('a week later the next one arrives, and only one', s.afterWeek === 1 && s.leftInQueue === 2 && s.afterTwoTicks === 1, s);
check('a client who has left the agency before his week gets no chat', s.goneDropped === true, s);
check('only the four who were picked are marked', s.marked === 4, s);

// over many summers every new kind turns up, wedding and christening still do too
const v = J(`var seen = {}, per = [];
    for (var y = 0; y < 60; y++) {
        GameState.agency.pendingScenes = []; GameState.agency.talkProposals = [];
        Agency.clients().forEach(function (p) { p._ev = {}; p._evWedding = false; p._evChristening = false; var f = Dialogue.ensureFacts(p); f.family = { status: p.personality.primary === 'humble' ? 'kids' : 'partner', discovered: true };
            p.history.fees = [{ t: GameState.absWeek() - 4, toId: p.clubId }]; Dialogue.addBond(p, 60 - Dialogue.bondOf(p)); });
        Dialogue.onSeasonRollover();
        var all = GameState.agency.pendingScenes.filter(function (e) { return e.type !== 'itchy'; }).concat((GameState.agency.summerQueue || []).map(function (e) { return e.entry; }));
        per.push(all.length);
        all.forEach(function (e) { var k = e.type === 'invite' ? (/wedding/.test(e.occasion) ? 'wedding' : 'christening') : e.type; seen[k] = (seen[k] || 0) + 1; });
    }
    return JSON.stringify({ seen: seen, max: Math.max.apply(null, per) });`);
check('60 summers of the same nine clients: every kind of event turns up, never more than four a summer',
    ['wedding', 'christening', 'housewarming', 'birthday30', 'charity', 'camp', 'restaurant', 'business', 'postcard', 'coaching'].every(k => v.seen[k] > 0) && v.max <= 4, v);

// ---------------- the chats ----------------
const c = J(`var p = Agency.clients()[0]; p.agentId = 'me'; GameState.agency.balance = 100000; var b0 = Dialogue.bondOf(p), m0 = GameState.agency.balance;
    var sc = Dialogue.buildMomentScene({ type: 'housewarming', playerId: p.id });
    var kinds = function (k) { return DIALOGUE_DATA.moments.filter(function (r) { return r.kind === k; }).map(function (r) { return Dialogue.fill(r.text, p, sc.extra); }); };
    var out = { keys: sc.choices.map(function (x) { return x.key; }), openOk: kinds('housewarming').indexOf(sc.open.text) >= 0, say: sc.choices[0].say, label: sc.choices[0].label };
    var r = Dialogue.resolveMoment(p, sc, 'attend');
    out.reply = r.reply && r.reply.text; out.replyOk = kinds('housewarming').indexOf(out.reply) >= 0; out.cost = m0 - GameState.agency.balance; out.bond = Dialogue.bondOf(p) - b0;
    var pc = Dialogue.buildMomentScene({ type: 'postcard', playerId: p.id });
    out.pc = { keys: pc.choices.map(function (x) { return x.key; }), labels: pc.choices.map(function (x) { return x.label; }), openOk: kinds('postcard').indexOf(pc.open.text) >= 0 };
    var pr = Dialogue.resolveMoment(p, pc, 'banter'); out.pc.replyOk = kinds('postcard').indexOf(pr.reply.text) >= 0;
    var co = Dialogue.buildMomentScene({ type: 'coaching', playerId: p.id });
    out.co = { keys: co.choices.map(function (x) { return x.key; }), labels: co.choices.map(function (x) { return x.label; }) };
    var cr = Dialogue.resolveMoment(p, co, 'praise'); out.co.replyOk = kinds('coaching').indexOf(cr.reply.text) >= 0;
    // every new invitation has its own opening line, its own replies and its own words for you
    out.inv = ['birthday30', 'charity', 'camp', 'restaurant', 'business'].map(function (k) { var x = Dialogue.buildMomentScene({ type: k, playerId: p.id });
        return x && kinds(k).indexOf(x.open.text) >= 0 && x.choices.map(function (y) { return y.key; }).join() === 'attend,gift,decline'
            && x.choices.every(function (y) { return Dialogue._sayRows(k + ':' + y.key).some(function (r) { return y.say === Dialogue.fill(r.text, p, x.extra); }); }); });
    // in German the whole chat is German
    I18n.locale = 'de'; var de = Dialogue.buildMomentScene({ type: 'charity', playerId: p.id }); I18n.locale = 'en';
    out.de = { open: de.open.text, say: de.choices[0].say, label: de.choices[0].label };
    out.scenes = ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt'].map(function (l) { I18n.locale = l; var a = I18n.t('dlg2.scene.postcard'), b = I18n.t('dlg2.scene.coaching'); I18n.locale = 'en'; return a !== 'dlg2.scene.postcard' && b !== 'dlg2.scene.coaching' ? a + ' / ' + b : null; });
    return JSON.stringify(out);`);
check('a housewarming: the invitation\'s three buttons, its own opening line', c.keys.join() === 'attend,gift,decline' && c.openOk, c);
check('...you say something that fits a housewarming, not "in the stands"', /new home deserves|tour of the new place/.test(c.say) && !/stands/.test(c.say), c.say);
check('...attending costs the weekend (2,000) and brings +4 bond, his reply is a housewarming reply', c.cost === 2000 && c.bond === 4 && c.replyOk, c);
check('a postcard: "Pin it on the office wall" or "Some of us have to work", and his reply fits', c.pc.keys.join() === 'cherish,banter' && /office wall/.test(c.pc.labels[0]) && c.pc.openOk && c.pc.replyOk, c.pc);
check('a coaching badge: "A manager in the making" or "Plenty of playing left first"', c.co.keys.join() === 'praise,modest' && /manager in the making/.test(c.co.labels[0]) && c.co.replyOk, c.co);
check('birthday, charity match, camp, restaurant, business: own opener, the three buttons, own words for you', c.inv.every(Boolean), c.inv);
check('in German: opener, your words and the button are German', /Benefizspiel/.test(c.de.open) && /dabei|Spende|schaffe|komme/.test(c.de.say) && /Termine/.test(c.de.label) && !/ß/.test(c.de.open + c.de.say), c.de);
check('the diary names the postcard and the coaching badge in all 7 languages', c.scenes.every(Boolean), c.scenes);

// ---------------- the gift's price is on its button, and it has to be affordable ----------------
const g = J(`var p = Agency.clients()[0]; p.agentId = 'me'; p.wage = 38660; var price = Agency.giftCost('small', p);
    var sc = Dialogue.buildMomentScene({ type: 'charity', playerId: p.id }), gift = sc.choices.find(function (x) { return x.key === 'gift'; });
    var w = Dialogue.buildMomentScene({ type: 'invite', playerId: p.id, occasion: 'my wedding' }).choices.find(function (x) { return x.key === 'gift'; });
    var langs = ['de', 'fr', 'es', 'it', 'nl', 'pt'].map(function (l) { I18n.locale = l; var x = Dialogue.buildMomentScene({ type: 'camp', playerId: p.id }).choices.find(function (y) { return y.key === 'gift'; }); I18n.locale = 'en'; return x.hint; });
    GameState.agency.balance = price - 1; var b0 = Dialogue.bondOf(p);
    var poor = Dialogue.resolveMoment(p, sc, 'gift'), poorBal = GameState.agency.balance, poorBond = Dialogue.bondOf(p) - b0;
    GameState.agency.balance = price + 500;
    var rich = Dialogue.resolveMoment(p, sc, 'gift');
    return JSON.stringify({ price: price, money: UI.money(price), hint: gift.hint, wedding: w.hint, langs: langs, poor: poor, poorBal: poorBal - (price - 1), poorBond: poorBond, rich: rich.ok, left: GameState.agency.balance });`);
check('the gift button says what it costs (1.5 x his weekly wage: ' + g.money + ')', g.price === 57990 && g.hint.indexOf(g.money) >= 0 && /Costs/.test(g.hint), g);
check('...at a wedding too', g.wedding === g.hint, g.wedding);
check('...in all six other languages', g.langs.every(h => h.indexOf(g.money) >= 0 && !/\{cost\}/.test(h)), g.langs);
check('short of the money: no gift, nothing taken, no bond', g.poor.ok === false && /57,990|57.990/.test(g.poor.message) && g.poorBal === 0 && g.poorBond === 0, g);
check('with the money: it is sent and the price is taken', g.rich === true && g.left === 500, g);

console.log(failed ? '\nSOME CHECKS FAILED' : '\nall summer-event checks passed');
process.exit(failed ? 1 : 0);
