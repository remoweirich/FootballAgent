// ============================================================
//  Walkthrough — the first-run interactive tutorial.
//
//  It teaches one loop only, the one a new player starts with himself: find a talent, sign him,
//  make sure he plays (a loan). Everything else is explained by the one-time tips the first time
//  it matters (ui/js/tips.js). The long version of December 2026 (63 steps) is kept in
//  archive/onboarding-v1, with a README that says how to bring it back.
//
//  It runs on the REAL screens, not mock-ups: a scripted demo save is swapped into GameState for
//  the duration, so every screen renders through
//  the normal code and the tutorial can never drift out of sync with the UI.
//
//  Nothing is persisted while it runs. GameState.save() has ~66 call sites, so rather than guard
//  each one, GameState.demoMode short-circuits save() itself (see js/game-state.js) — the player's
//  own save cannot be touched. On finish/skip the snapshotted fields are put back verbatim.
//
//  A step highlights a DOM element by CSS selector and dims everything else with four backdrop
//  panes around it, which leaves the highlighted element genuinely tappable while the rest of the
//  screen is inert. That is how "tap the inbox" steps work: the player performs the real action.
// ============================================================
const Walkthrough = {
    KEY: 'walkthroughDone',       // Prefs flag: device-scoped, so it runs once per device
    EDGE: 14,                     // keep the card this far off the top/bottom of the screen
    _active: false,
    _i: 0,
    _saved: null,                 // snapshot of the real GameState fields we replace
    _tick: null,                  // reposition poll
    _steps: [],

    // ---- lifecycle -------------------------------------------------------------------------
    done() { return (typeof Prefs !== 'undefined') && Prefs.get(this.KEY, false) === true; },
    markDone() { if (typeof Prefs !== 'undefined') Prefs.set(this.KEY, true); },

    // Offered automatically the first time a new game reaches Home. Replayable from Settings.
    maybeOffer() {
        if (this.done() || this._active) return false;
        if (typeof GameState === 'undefined' || !GameState.agency) return false;
        this.start();
        return true;
    },

    start() {
        if (this._active) return;
        this._active = true;
        this._i = 0;
        // the header's weekly ± and a half-finished week's pop-ups belong to the real game
        this._savedNet = (typeof Router !== 'undefined') ? Router.lastWeekNet : null;
        this._savedFlow = (typeof Home !== 'undefined') ? Home._flowStep : null;
        if (typeof Router !== 'undefined') Router.lastWeekNet = null;
        if (typeof Home !== 'undefined') Home._flowStep = null;
        this._resetScreens();
        this._installDemo();
        this._steps = this.SCRIPT.slice();
        this._injectCSS();
        this._layer();
        if (typeof Router !== 'undefined') Router.go('home');
        // let the home render settle before measuring the first target
        setTimeout(() => this._show(), 60);
        this._tick = setInterval(() => { this._autoMin(); this._position(); }, 220);
    },

    // Leave the tutorial: put the player's own game back exactly as it was, then land on Home.
    finish(skipped) {
        if (!this._active) return;
        this._active = false;
        clearInterval(this._tick); this._tick = null;
        this._restore();
        if (typeof Router !== 'undefined') Router.lastWeekNet = this._savedNet;
        if (typeof Home !== 'undefined') Home._flowStep = this._savedFlow;
        this._resetScreens();
        this.markDone();
        const l = document.getElementById('wtLayer'); if (l) l.remove();
        this._room(false);
        if (typeof Router !== 'undefined') { Router.closeSheet(); Router.closeModal(); Router.go('home'); Router.refresh(); }
        if (!skipped && typeof Router !== 'undefined') Router.result(I18n.t('wt.finished'), 'ok');
    },
    skip() { this.finish(true); },
    // The Scouting screen remembers its tab. Both worlds start on the finds: an empty list in the
    // tour, and the young players he knows already in his own game.
    _resetScreens() { if (typeof ScoutingScreen !== 'undefined') ScoutingScreen.tab = 'finds'; },

    // ---- demo save -------------------------------------------------------------------------
    // Replace only the fields the tutorial shows. league and the rest stay as they are, so screens
    // that read them keep working; restoring puts the original references straight back.
    // `startYear` is swapped so that the demo reads as an agency in its first season, also when the
    // tour is replayed ten seasons into a game (seasonsCompleted() is the difference between the two).
    FIELDS: ['players', 'inbox', 'log', 'week', 'seasonStartYear', 'startYear', 'agency', 'homeCountry',
        'clubHistory', 'clubEuropeBest', 'attendWindow'],

    // The demo agency is the one a new player gets (Agency.init: no clients, the starting reputation),
    // with enough in the bank for Gemma. By the real rules a talent like Wayne would not talk to an
    // agency this small, so the script fixes his terms: see demoConcession in _demoProspect.
    DEMO_BALANCE: 50000,
    CLUB: 'Aston Villa',      // Birmingham Claret
    CLUB_REP: 83,             // the loan step argues with this number, so it is held for the tour

    _installDemo() {
        const G = GameState;
        this._saved = {};
        this.FIELDS.forEach(f => { this._saved[f] = G[f]; });
        G.demoMode = true;                     // blocks every save() while the tutorial runs
        // the demo draws from the same random stream; hand it back where it was
        this._savedRng = (typeof Rng !== 'undefined' && Rng.getState) ? Rng.getState() : null;

        G.startYear = G.seasonStartYear;
        G.week = 34;
        G.log = [];
        G.attendWindow = null;
        G.clubHistory = {}; G.clubEuropeBest = {};
        // Set in England: West Midlands scouting, Birmingham Claret, the Third Division.
        G.homeCountry = 'England';
        const mine = this._saved.agency || {};
        Agency.init();                         // a new object: the player's own agency is not touched
        Object.assign(G.agency, {
            name: mine.name || G.agency.name, agentName: mine.agentName || '', agentGender: mine.agentGender || '',
            homeCountry: 'England',
            balance: this.DEMO_BALANCE,
            // A fixed shortlist instead of the random catalogue. Wages come from the game's own
            // salaryFor(quality) so the tutorial never shows a price the real game couldn't produce.
            scoutMarket: this.DEMO_SCOUTS.map(sc => Object.assign({ region: null, maxTalentAge: 22 }, sc)),
            // parked far ahead so the two-weekly refresh can't swap the shortlist out mid-tutorial
            scoutMarketWeek: G.absWeek() + 500,
        });
        const club = this._club();
        this._savedRep = club ? { club, reputation: club.reputation } : null;
        if (club) club.reputation = this.CLUB_REP;
        G.players = [];
        G.inbox = [];
        // newest first, so the welcome sits on top
        const vars = { agency: G.agency.name };
        Walkthrough.STARTER_MAILS.forEach(m => G.addMail({ kind: m.kind, subject: I18n.t(m.subj, vars), body: I18n.t(m.body, vars), ttl: 99 }));
    },

    _restore() {
        const G = GameState;
        if (this._saved) this.FIELDS.forEach(f => { G[f] = this._saved[f]; });
        this._saved = null;
        if (this._savedRep) { this._savedRep.club.reputation = this._savedRep.reputation; this._savedRep = null; }
        if (this._savedRng != null && typeof Rng !== 'undefined') { Rng.setState(this._savedRng); this._savedRng = null; }
        G.demoMode = false;
    },
    // his club; a customised England may not have it, then the country's biggest one stands in
    _club() {
        return Clubs.getClubById(this.CLUB)
            || Clubs.allClubs.filter(c => c.country === 'England').sort((a, b) => b.reputation - a.reputation)[0] || Clubs.allClubs[0];
    },

    // A real scouting report (role label + written description), with the verdict pinned.
    // The verdict is pinned as POTENTIALS, not as finished strings: the report resolves its
    // ceiling/floor text through Scouting.tierLabel at read time now, so that it follows the
    // player's language and the current competition names. The tutorial narration describes the
    // verdict ("a floor of a solid English first-division regular") rather than quoting it, and is
    // itself translated, so nothing depends on the exact words.
    _report(p, quality, ceilingPot, floorPot) {
        if (typeof Scouting !== 'undefined' && Scouting.generateReport) Scouting.generateReport(p, quality);
        if (!p.report) p.report = { role: p.styleRole, scoutQuality: quality };
        p.report.estPotential = ceilingPot;
        p.report.floorPotential = floorPot;
        delete p.report.ceiling; delete p.report.floor;   // no stale resolved strings
    },

    // Quality drives both the title (>=70 Chief, >=52 Senior) and the wage, via Scouts.salaryFor.
    DEMO_SCOUTS: [
        { id: 'wt_wilson', name: 'James Wilson', title: 'Senior scout', quality: 61, weeklyCost: 1760 },
        { id: 'wt_harris', name: 'Gemma Harris', title: 'Chief scout', quality: 75, weeklyCost: 4590 },
        { id: 'wt_jackson', name: 'Mo Jackson', title: 'Chief scout', quality: 85, weeklyCost: 8200 },
    ],

    // ---- frozen-world advance ------------------------------------------------------------
    // Sim.advanceWeek() hands over to this while the tutorial is up. Nothing is simulated: the
    // week ticks, the books are settled, and whichever beat belongs to this week is played.
    demoAdvance() {
        const G = GameState;
        const events = [];
        G.week += 1;
        this._settleBooks(events);
        const beat = this.BEATS[G.week];
        if (beat) { try { this[beat](events); } catch (e) { /* a broken beat must not strand the player */ } }
        // `quiet`: nothing happened, so Home shows no weekly summary to click away (Home._doAdvance)
        return { events, quiet: !beat, spotlights: [], rolledSeason: false, seasonFinished: false, windowClosed: null, attend: [] };
    },
    // week the beat fires on (the demo starts on 34: two quiet weeks, then Gemma's report)
    BEATS: { 37: '_beatScoutReport' },

    // Wages out, commission in — so the header's weekly net and the Finance tab both mean something.
    _settleBooks(events) {
        const G = GameState, ag = G.agency;
        const scoutCost = (ag.scouts || []).reduce((n, s) => n + (s.weeklyCost || 0), 0);
        const office = (typeof Upgrades !== 'undefined' && Upgrades.office()) ? Upgrades.weeklyOfficeCost() : 0;
        // wageCommission is a PERCENTAGE — the real books divide by 100 (Agency.weeklyBreakdown).
        // Without it the tutorial paid 100x.
        const commission = (typeof Agency !== 'undefined' ? Agency.clients() : []).reduce(
            (n, p) => n + Math.round((p.wage || 0) * (p.wageCommission || 0) / 100), 0);
        if (commission) { ag.balance += commission; G.addFinance('Commission', commission); }
        if (scoutCost) { ag.balance -= scoutCost; G.addFinance('Scouts', -scoutCost); }
        if (office) { ag.balance -= office; G.addFinance('Office', -office); }
        const net = commission - scoutCost - office;
        events.push({ type: 'money', text: I18n.t('wt.ev.books', { net: UI.euro(Math.abs(net)), dir: I18n.t(net >= 0 ? 'wt.ev.up' : 'wt.ev.down') }) });
    },

    // Gemma's first report — one name.
    _beatScoutReport(events) {
        const wayne = this._demoProspect();
        GameState.players.push(wayne);
        // the scout the tour sent to the West Midlands (Gemma) made the find, not whoever was hired
        // first: hiring Mo as well used to credit him with her report
        const scouts = GameState.agency.scouts || [];
        const scout = scouts.find(s => s.region === 'west-midlands') || scouts.find(s => s.id === 'wt_harris');
        const who = scout ? scout.name : 'Gemma Harris';
        GameState.addMail({
            kind: 'news',
            subject: I18n.t('wt.mail.scout.subj', { scout: who }),
            playerId: wayne.id,
            body: I18n.t('wt.mail.scout.body', { scout: who, name: wayne.name, age: wayne.age, pos: wayne.position, club: UI.clubName(wayne.clubId) }),
            ttl: 6,
        });
        events.push({ type: 'scout', text: I18n.t('wt.ev.scout', { scout: who, name: wayne.name }) });
    },

    // Wayne Kane — 17, striker, Birmingham Claret. Built through PlayerGen for shape, then pinned
    // to the numbers the script quotes.
    _demoProspect() {
        const club = this._club();
        const p = PlayerGen.makePlayer(club, { ability: 56, age: 17, position: 'ST' });
        p.id = 'wt_wayne';
        p.name = 'Wayne Kane';
        p.nationality = 'England';
        p.nationalityFlag = (typeof getNationalityFlag === 'function') ? getNationalityFlag('England') : '';
        p.clubId = club.id;
        p.ability = 56; p.peakAbility = 56; p.potential = 83;
        p.wage = 5050;
        p.contractUntilSeason = GameState.seasonStartYear + 1;   // two seasons including this one
        p.squadRole = 'youth';
        p.agentId = null; p.repUntilSeason = null; p.repExpired = false;
        p.transferListed = false; p.loanListed = false;
        p.onLoanAt = null; p.loanUntilSeason = null;
        p.injury = null; p.injuryHistory = [];
        p.knownToAgent = true;
        p.discoveredWeek = GameState.absWeek();
        p.dismissedTalent = false; p.archived = false;
        p.styleRole = 'complete_forward';
        p.scoutQuality = 75;
        this._report(p, 75, 92, 79);        // England: 90+ international superstar, 77+ first-division regular
        p.stats = {};
        p.trophies = [];
        // the base cut he concedes to this agency (Agency.signConcession, demo only): with it his
        // answer to 14 / 12 over 4 seasons is the 11 / 12 of the second negotiation step
        p.demoConcession = 10;
        // ...and every club that wants him on loan promises him a place in the team (Agency.shopPlayerLoan)
        p.demoLoanRole = 'starter';
        return p;
    },

    // Two mails every new save starts with (also seeded in GameState.startNewGame).
    STARTER_MAILS: [
        { kind: 'news', subj: 'mail.welcome.subj', body: 'mail.welcome.body' },
        { kind: 'news', subj: 'mail.basics.subj', body: 'mail.basics.body' },
    ],

    // ---- the script ------------------------------------------------------------------------
    // target : CSS selector to highlight (null = narration over a dimmed screen)
    // tap    : the player must tap the target to advance (the real action happens)
    // until  : advance only once this predicate is true (free roam meanwhile)
    // go     : navigate here before showing the step
    // before : run this first (after `go`)
    // room   : the card sits at the bottom of a form: let the screen scroll clear of it
    // alt    : another text key for this step, or null to keep `key`; asked again while the step is up
    SCRIPT: [
        // ---------------- Home ----------------
        { key: 'wt.home.intro', go: 'home' },
        { key: 'wt.home.inbox', target: 'a.icon-btn[href="#inbox"]' },

        // ---------------- Scouting: hire and post a scout ----------------
        // `go`: he may have opened the inbox while it was being explained
        { key: 'wt.scout.tab', go: 'home', target: 'a.nav-item[href="#scouting"]', tap: true },
        { key: 'wt.scout.toHire', target: 'button.tab[onclick*="\'market\'"]', tap: true },
        { key: 'wt.scout.hireGemma', target: '[data-scout="wt_harris"] button', tap: true, scrollTo: true },
        // Hiring opens the contract negotiation. Without a step here the tour fences the player
        // behind the sheet: #wtLayer sits at z-index 150, above .sheet-backdrop at 100, so the
        // next target would be unreachable underneath it. Two taps (the length, then Hire), so it is
        // an `until` step: as a tap step it fenced off the list of lengths.
        {
            key: 'wt.scout.contract', target: '.sheet .btn--primary', place: 'top', gate: 'scoutTerm18',
            until: () => (GameState.agency.scouts || []).length > 0
        },
        // A region can only be set on the scout's own card, and the player has to find that card
        // again in his own game: two short taps instead of taking him there.
        {
            key: 'wt.scout.toYours', target: 'button.tab[onclick*="\'scouts\'"]', tap: true, scroll: 'top',
            before: () => Walkthrough._ensureGemma()
        },
        { key: 'wt.scout.openCard', target: 'a[data-scout-row="wt_harris"]', tap: true, scrollTo: true },
        {
            // the button that comes next: "Create assignment" on her overview, then "Set assignment"
            key: 'wt.scout.assign', target: '.btn[onclick*="\'assignment\'"], [id^="scSet_"]',
            place: 'bottom', room: true, gate: 'scoutBrief',
            until: () => (GameState.agency.scouts || []).some(s => s.region === 'west-midlands')
        },

        // ---------------- three weeks pass ----------------
        // He walks to Home himself, so that he finds it in his own game. Gemma's card has no bottom
        // menu, so it is two taps: the arrow back, then Home. The selector finds the one on screen.
        {
            key: 'wt.adv.home', target: '.push-bar__back, a.nav-item[href="#home"]',
            alt: () => document.querySelector('.push-bar__back') ? null : 'wt.adv.homeTab',
            until: () => /^#?home$/.test(location.hash || '')
        },
        // The two quiet weeks have no summary (demoAdvance: quiet), so nothing covers the button.
        {
            key: 'wt.adv.first', go: 'home', target: '.cta-dock button',
            before: () => Walkthrough._briefGemma(), until: () => GameState.week >= 37
        },
        {
            key: 'wt.adv.found', target: '.modal-card', place: 'top',
            // no Next: the player closes the weekly summary himself, so it cannot be skipped past
            until: () => !document.querySelector('.modal-card')
        },

        // ---------------- Wayne Kane: look him over and sign him ----------------
        {
            key: 'wt.found.toScouting', go: 'home', target: 'a.nav-item[href="#scouting"]', tap: true,
            // he was last on "Your scouts"; the find is on the Finds list
            before: () => { if (typeof ScoutingScreen !== 'undefined') ScoutingScreen.tab = 'finds'; }
        },
        { key: 'wt.found.tapWayne', go: 'scouting', target: 'a.cl-card[href*="wt_wayne"]', tap: true },
        { key: 'wt.wayne.toPotential', target: 'button.tab[onclick*="\'potential\'"]', tap: true },
        { key: 'wt.wayne.potential', place: 'bottom' },
        {
            key: 'wt.wayne.offerRep', target: 'button[onclick*="openSign"]', tap: true, scrollTo: true,
            // the button is on the Overview tab, and the player is still looking at Potential
            before: () => { if (typeof ClientDetail !== 'undefined') ClientDetail.setTab('wt_wayne', 'overview'); }
        },
        {
            key: 'wt.wayne.neg1', target: 'button[onclick*="proposeSign"]', place: 'top',
            waitFor: 'button[onclick*="proposeSign"]', gate: 'signTerms',
            until: () => {
                if (typeof ClientDetail === 'undefined') return false;
                const c = ClientDetail.ctx && ClientDetail.ctx('wt_wayne');
                return !!(c && c.sign && c.sign.round >= 2);
            }
        },
        {
            key: 'wt.wayne.neg2', target: 'button[onclick*="proposeSign"]', place: 'top',
            gate: 'signTerms',
            until: () => { const w = Walkthrough._wayne(); return !!(w && w.agentId === 'me'); }
        },

        // ---------------- he won't play at his club -> a loan ----------------
        // The player looks the club up himself: its name on Wayne's page is a link, and the
        // reputation he compares with is the one on the club page.
        { key: 'wt.loan.toClub', target: '#screenBody a[href^="#clubs/"]', tap: true, scrollTo: true, before: () => Walkthrough._be('client', 'wt_wayne') },
        { key: 'wt.loan.clubRep', target: '[data-wt="club-rep"]' },
        { key: 'wt.loan.back', target: '.push-bar__back', tap: true, before: () => Walkthrough._be('clubs', Walkthrough._club().id) },
        {
            key: 'wt.loan.request', target: 'button[onclick*="reqLoan"]', place: 'above', scrollTo: true,
            before: () => Walkthrough._be('client', 'wt_wayne'),
            until: () => { const w = Walkthrough._wayne(); return !!(w && w._loanOk); }
        },
        { key: 'wt.loan.agreed', target: 'button[onclick*="openShop"]', tap: true, scrollTo: true },
        // He is loan-listed, so the sheet opens on Loan by itself (ClientDetail.openShop).
        {
            key: 'wt.shop.pitchAll', target: 'button.gbtn[onclick*="toggleShopDivision"][onclick*="LEAGUE1"]', place: 'top', scrollTo: true,
            until: () => {
                if (typeof ClientDetail === 'undefined') return false;
                const c = ClientDetail.ctx && ClientDetail.ctx('wt_wayne');
                return !!(c && c.shop && c.shop.selected && c.shop.selected.size > 0);
            }
        },
        {
            key: 'wt.shop.send', target: '#shopPitchBtn', place: 'top',
            until: () => (GameState.inbox || []).some(m => m.kind === 'loan')
        },
        {
            key: 'wt.shop.offers', target: 'a.list-row[href*="mail/"]', place: 'top', scrollTo: true,
            // the answers are on his page, underneath the sheet he pitched from
            before: () => { if (typeof Router !== 'undefined') Router.closeSheet(); },
            until: () => Walkthrough._loaned() || !!Walkthrough._openLoan()
        },
        // The rival offers are linked below the one he is reading. Over at once when there are none
        // (he pitched to a single club), or when he takes the first offer without looking further.
        {
            key: 'wt.shop.others', target: '#negoOthers', scrollTo: true,
            before: () => { Walkthrough._firstLoan = Walkthrough._openLoan(); },
            until: () => {
                const open = Walkthrough._openLoan();
                return Walkthrough._loaned() || Walkthrough._loanMails().length < 2 || !!(open && open !== Walkthrough._firstLoan);
            }
        },
        { key: 'wt.shop.accept', target: '#negoAccept', place: 'top', until: () => Walkthrough._loaned() },
        // a brand-new game has his six contacts waiting; a replay in the middle of one does not
        { key: 'wt.outro', alt: () => Walkthrough._freshGame() ? null : 'wt.outroReplay' },
    ],
    // is the game waiting behind the tour the untouched one from setup?
    _freshGame() {
        const P = (this._saved && this._saved.players) || [];
        return !P.some(p => p.agentId === 'me' || p.everClient)
            && P.filter(p => p.knownToAgent && p.discoveredVia === 'contact' && !p.dismissedTalent).length === 6;
    },
    _wayne() { return (GameState.players || []).find(p => p.id === 'wt_wayne'); },
    _loaned() { const w = this._wayne(); return !!(w && w.onLoanAt); },
    _loanMails() { return (GameState.inbox || []).filter(m => m.kind === 'loan' && m.offer && m.offer.playerId === 'wt_wayne'); },
    // the loan offer on screen: its mail id, or null
    _openLoan() {
        const r = (typeof Router !== 'undefined') ? Router.parse() : { name: '', params: [] };
        const m = r.name === 'mail' && this._loanMails().find(x => x.id === r.params[0]);
        return m ? m.id : null;
    },
    // a step that is about one particular page: go there if the player has wandered off in between
    _be(name, id) {
        const r = Router.parse();
        if (r.name !== name || r.params[0] !== id) Router.go(Router.link(name, id).slice(1));
        else if (name === 'client' && typeof ClientDetail !== 'undefined' && ClientDetail.ctx(id).tab !== 'overview') ClientDetail.setTab(id, 'overview');
    },

    // A brand-new agency has room for one scout. If he hired somebody else, Gemma takes the place:
    // every step after this one needs her.
    _ensureGemma() {
        const ag = GameState.agency;
        if ((ag.scouts || []).some(s => s.id === 'wt_harris')) return;
        ag.scouts = [];
        Scouts.hire(Object.assign({}, this.DEMO_SCOUTS.find(s => s.id === 'wt_harris')), 78);
        if (typeof Router !== 'undefined') Router.refresh();
    },

    // Narrow her brief to the find that follows: a top-division prospect, nobody older than 19.
    // Applied without a word while he is on his way to Home.
    _briefGemma() {
        const sc = (GameState.agency.scouts || []).find(s => s.region === 'west-midlands');
        if (!sc) return;
        sc.maxTalentAge = 19;
        // targetPos / targetTier are what the engine reads (Scouts.rolledTalentFiltered)
        sc.targetPos = null;
        sc.targetTier = 'top';
        sc.weeksUntilFind = 3;   // the card must agree with the narration: three weeks, not a roll
    },

    // The tour cannot end unless Wayne actually goes somewhere, so while the loan offers are on
    // the table the last one is protected and "reject all" is refused outright. Outside the tour
    // this never fires.
    LOAN_STEPS: ['wt.shop.offers', 'wt.shop.others', 'wt.shop.accept'],
    blocksLoanReject(playerId, rejectingAll) {
        if (!this._active) return false;
        const step = this.step();
        if (!step || !this.LOAN_STEPS.includes(step.key)) return false;
        if (playerId && playerId !== 'wt_wayne') return false;
        const left = this._loanMails().length;
        return rejectingAll ? left > 0 : left <= 1;
    },
    // shared refusal, so all three reject paths say the same thing
    refuseLoanReject() {
        if (typeof Router !== 'undefined') Router.result(I18n.t('wt.mustAccept'), 'bad');
        return true;
    },

    // values the narration can interpolate
    vars() {
        const ag = (typeof GameState !== 'undefined' && GameState.agency) || {};
        const t = k => (typeof I18n !== 'undefined' && I18n.t) ? I18n.t(k) : k;
        const club = this._club(), w = this._wayne();
        return {
            agency: ag.name || 'your agency',
            // Real control labels, so an instruction can never name a button that does not exist.
            // They used to be typed into the texts and drifted: the German tour said "Anheuern"
            // where the tab reads "Anwerben", and "Braucht Aufmerksamkeit" for a heading that reads
            // "Erfordert Aufmerksamkeit".
            attention: t('home.needsAttention'),
            tabHome: t('nav.home'),
            tabScouting: t('nav.scouting'),
            tabHire: t('scouting.tab.market'),
            tabScouts: t('scouting.tab.scouts'),
            tabPotential: t('cd.tab.potential'),
            btnHire: t('agency.hire'),
            term: t('scouting.term.18m'),
            btnCreate: t('sc.createAssignment'),
            btnSetAssignment: t('sc.setAssignment'),
            btnContinue: t('common.continue'),
            btnOfferRep: t('cd.offerRep'),
            btnPropose: t('cd.proposeTerms'),
            btnReqLoan: t('cd.requestLoan'),
            btnShop: t('cd.shopToClubs'),
            modeLoan: t('cd.loan'),
            btnPitchAll: t('cd.pitchToAll'),
            btnAcceptLoan: t('nego.acceptLoan'),
            // and the facts of the demo world, so a sentence can never quote an old number
            club: club ? club.name : '',
            clubRep: club ? club.reputation : this.CLUB_REP,
            ability: w ? w.ability : 56,
            division: (typeof compName === 'function') ? compName('LEAGUE1') : '',
        };
    },

    // ---- step machinery --------------------------------------------------------------------
    step() { return this._steps[this._i]; },

    // Some steps teach by doing: the confirm button stays disabled until the player has actually
    // set what the narration asked for. The screens ask here rather than importing step keys.
    //
    // The NEXT step counts too. A gated control is usually created by the tap that advances into
    // the gated step — the hire sheet is built while "tap Hire" is still current — so checking
    // only the current step renders the button ungated and the gate never bites.
    gating(name) {
        if (!this._active) return false;
        const cur = this._steps && this._steps[this._i];
        const next = this._steps && this._steps[this._i + 1];
        return !!((cur && cur.gate === name) || (next && next.gate === name));
    },

    // At most this many clubs answer a tutorial pitch. In demo mode every club bites (so the tour
    // can never be stranded waiting for an offer), which turned "pitch to the whole division" into
    // 23 replies. See ClientDetail.doShop.
    DEMO_MAX_OFFERS: 4,

    // The terms the negotiation steps ask for, per round. Kept here beside the script so the
    // narration and the thing the button checks cannot drift apart; the sign sheet reads this and
    // leaves Propose disabled until the sliders match. Keyed by round rather than by step, because
    // the tour advances to the second step only after the first proposal has been rejected.
    SIGN_TERMS: {
        1: { wage: 14, sponsor: 12, term: 4 },
        2: { wage: 11, sponsor: 12, term: 4 },   // his own counter to round 1 (demoConcession 10): taking it signs him
    },
    signTerms(round) {
        if (!this.gating('signTerms')) return null;
        return this.SIGN_TERMS[round] || null;
    },

    next() {
        if (!this._active) return;
        this._i++;
        // the last card sends him to his own Scouting tab, so his own game is what he gets
        if (this._i >= this._steps.length) { this.finish(false); return; }
        this._show();
    },

    _show() {
        const s = this.step(); if (!s) { this.finish(false); return; }
        if (s.go && typeof Router !== 'undefined') {
            const cur = (location.hash || '').replace(/^#/, '').split('/')[0];
            if (cur !== s.go) Router.go(s.go);
        }
        if (typeof s.before === 'function') { try { s.before(); } catch (e) { /* never block the tour */ } }
        if (s.scrollTo) this._scrollIntoView(s.target);
        if (s.scroll === 'bottom' || s.scroll === 'top') {
            const scr = document.querySelector('.screen');
            if (scr) scr.scrollTo({ top: s.scroll === 'top' ? 0 : scr.scrollHeight, behavior: 'smooth' });
        }
        this._autoMinWas = null;   // re-evaluate the auto-minimise for the new step
        this._awaitTarget(s, 0);
    },

    // Bring a highlighted element back into view before talking about it — after a long scroll the
    // thing the step describes can otherwise be off-screen behind the card.
    _scrollIntoView(sel) {
        if (!sel) return;
        setTimeout(() => {
            const el = document.querySelector(sel);
            if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { el.scrollIntoView(); } }
        }, 120);
    },

    // Screens re-render asynchronously after navigation, so wait (briefly) for the target to exist
    // rather than measuring a node that is not in the DOM yet.
    _awaitTarget(s, tries) {
        if (!this._active || this.step() !== s) return;
        // waitFor is a HARD gate — don't speak until the sheet is open. A plain target is soft and
        // must not hold the text back: it used to, and while it waited (up to 60 x 60ms) the card
        // still showed the PREVIOUS step's words. Pressing Next then looked like the same box
        // appearing again and again. The ring and placement catch up on the next _position tick.
        if (!s.waitFor) { this._paint(); return; }
        if (document.querySelector(s.waitFor) || tries > 60) { this._paint(); return; }
        setTimeout(() => this._awaitTarget(s, tries + 1), 60);
    },

    // The "until" steps let the player roam freely; poll the predicate and move on when satisfied.
    _pollUntil() {
        const s = this.step();
        if (!s || !s.until) return;
        let ok = false;
        try { ok = !!s.until(); } catch (e) { ok = false; }
        if (ok) this.next();
    },

    // ---- rendering -------------------------------------------------------------------------
    _layer() {
        let l = document.getElementById('wtLayer');
        if (l) return l;
        l = document.createElement('div');
        l.id = 'wtLayer';
        l.innerHTML = `
            <div class="wt-pane" data-p="t" onclick="Walkthrough.collapse()"></div>
            <div class="wt-pane" data-p="b" onclick="Walkthrough.collapse()"></div>
            <div class="wt-pane" data-p="l" onclick="Walkthrough.collapse()"></div>
            <div class="wt-pane" data-p="r" onclick="Walkthrough.collapse()"></div>
            <div class="wt-safe"></div>
            <div class="wt-ring"></div>
            <div class="wt-tap"><span></span></div>
            <button class="wt-fab" onclick="Walkthrough.expand()" aria-label="${I18n.t('wt.reopen')}"><i class="ti ti-route"></i></button>
            <div class="wt-card">
                <div class="wt-progress"></div>
                <p class="wt-text"></p>
                <div class="wt-actions">
                    <button class="wt-skip" onclick="Walkthrough.skip()"></button>
                    <button class="wt-hide" onclick="Walkthrough.collapse()"></button>
                    <button class="wt-next btn btn--primary btn--sm" onclick="Walkthrough.next()"></button>
                </div>
            </div>`;
        document.body.appendChild(l);
        return l;
    },

    _paint() {
        const l = this._layer(), s = this.step(); if (!s) return;
        this._min = false;                       // every new step arrives open, ready to be read
        this._autoMinWas = null;
        this._said = null;
        this._say(s);
        l.querySelector('.wt-skip').textContent = I18n.t('wt.skip');
        l.querySelector('.wt-hide').textContent = I18n.t('wt.hide');
        const nextBtn = l.querySelector('.wt-next');
        const gated = !!(s.tap || s.until);
        // inline display beats the .btn class rule, which was keeping Next clickable on tap steps
        // and letting the player skip a step whose whole point was performing the action
        nextBtn.hidden = gated;
        nextBtn.style.display = gated ? 'none' : '';
        nextBtn.textContent = I18n.t(this._i >= this._steps.length - 1 ? 'wt.done' : 'wt.next');
        l.querySelector('.wt-progress').textContent = I18n.t('wt.step', { n: this._i + 1, total: this._steps.length });
        l.classList.toggle('wt-gated', gated);
        this._room(!!s.room);
        this._position();
    },

    // the step's text, written again only when `alt` has changed its mind
    _say(s) {
        const key = (s.alt && s.alt()) || s.key;
        if (key === this._said) return;
        this._said = key;
        this._layer().querySelector('.wt-text').innerHTML = I18n.t(key, this.vars());
    },

    _room(on) { const r = document.documentElement; if (r && r.classList) r.classList.toggle('wt-room', on); },

    // Tucking the card away to a handle on the right is what makes the tour usable: you can read
    // the step, put it aside, look at (or work with) whatever it just described, then bring it back.
    // A step may ask to tuck the card away while the player is somewhere it would be in the way
    // (reading a mail). Fired on the TRANSITION only, so he can still expand it by hand and it
    // will not fight him on the next tick.
    _autoMin() {
        const s = this.step(); if (!s || typeof s.autoMin !== 'function') return;
        let want = false;
        try { want = !!s.autoMin(); } catch (e) { return; }
        if (want === this._autoMinWas) return;
        this._autoMinWas = want;
        this._min = want;
    },
    collapse() { if (!this._active) return; this._min = true; this._position(); },
    expand() { if (!this._active) return; this._min = false; this._position(); },

    // Lay the four dim panes around the target's rect, leaving it exposed and tappable.
    _position() {
        if (!this._active) return;
        const l = document.getElementById('wtLayer'); const s = this.step();
        if (!l || !s) return;
        // done: the next step has painted itself, don't lay the screen out for this one again
        if (s.until) { this._pollUntil(); if (this.step() !== s) return; }
        if (s.alt) this._say(s);
        const el = s.target ? document.querySelector(s.target) : null;
        // a step may position its card against one element while highlighting another (or none)
        const anchorEl = s.anchor ? document.querySelector(s.anchor) : el;
        const ring = l.querySelector('.wt-ring'), tap = l.querySelector('.wt-tap'), card = l.querySelector('.wt-card');
        const W = window.innerWidth, H = window.innerHeight;
        const pane = (p, x, y, w, h) => {
            const d = l.querySelector(`.wt-pane[data-p="${p}"]`);
            d.style.cssText = `left:${x}px;top:${y}px;width:${Math.max(0, w)}px;height:${Math.max(0, h)}px`;
        };
        const hidePanes = () => { pane('t', 0, 0, 0, 0); pane('b', 0, 0, 0, 0); pane('l', 0, 0, 0, 0); pane('r', 0, 0, 0, 0); };

        // An "until" step is a job the player does across several screens (open both mails, post a
        // scout, haggle a deal). Fencing the screen there strands him — the target he is allowed to
        // touch disappears the moment he navigates. So those steps never block, and neither does a
        // step whose target is not on screen.
        const freeRoam = !!s.until || !el;
        const blocking = !!(s.tap && el && !this._min);
        l.classList.toggle('wt-block', blocking);
        l.classList.toggle('wt-free', freeRoam);
        l.classList.toggle('wt-min', !!this._min);

        if (this._min) {   // tucked away: nothing dimmed, nothing fenced, ring left as a breadcrumb
            hidePanes();
            if (el) {
                const r0 = el.getBoundingClientRect(), p0 = 6;
                ring.style.cssText = `display:block;left:${r0.left - p0}px;top:${r0.top - p0}px;width:${r0.width + p0 * 2}px;height:${r0.height + p0 * 2}px`;
            } else ring.style.display = 'none';
            tap.style.display = 'none';
            return;
        }

        if (!el) {   // narration with nothing to point at: dim gently, place the card
            pane('t', 0, 0, W, H); pane('b', 0, 0, 0, 0); pane('l', 0, 0, 0, 0); pane('r', 0, 0, 0, 0);
            ring.style.display = 'none'; tap.style.display = 'none';
            this._placeCard(card, s, anchorEl, H);
            return;
        }
        const r = el.getBoundingClientRect(), pad = 6;
        const x = r.left - pad, y = r.top - pad, w = r.width + pad * 2, h = r.height + pad * 2;
        if (freeRoam) hidePanes();   // keep the highlight, drop the shroud
        else {
            pane('t', 0, 0, W, y);
            pane('b', 0, y + h, W, H - (y + h));
            pane('l', 0, y, x, h);
            pane('r', x + w, y, W - (x + w), h);
        }
        ring.style.cssText = `display:block;left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
        if (s.tap) {
            tap.style.cssText = `display:block;left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px`;
        } else tap.style.display = 'none';
        this._placeCard(card, s, anchorEl, H);
    },

    // How much of the bottom of the screen belongs to the system (nav bar / home indicator).
    _safeBottom() {
        const l = document.getElementById('wtLayer');
        const probe = l && l.querySelector('.wt-safe');
        return probe ? (probe.offsetHeight || 0) : 0;
    },

    // Where the card sits. A step can pin it (the weekly summary and the negotiation sliders both
    // need it out of the way); otherwise it goes under its anchor when there is room, above it if not.
    _placeCard(card, s, anchorEl, H) {
        card.classList.toggle('wt-card--top', s.place === 'top');
        if (s.place === 'top') { card.style.cssText = 'left:50%;transform:translateX(-50%)'; return; }
        const CH = card.offsetHeight || 170;
        // keep clear of the nav bar / home indicator, which window.innerHeight counts as usable
        const safeB = this._safeBottom();
        const lo = this.EDGE, hi = Math.max(lo, H - CH - this.EDGE - safeB);
        const clamp = v => Math.max(lo, Math.min(hi, v));
        let top;
        if (!anchorEl) top = s.place === 'bottom' ? hi : Math.max(lo, (H - CH) / 2);
        else {
            const r = anchorEl.getBoundingClientRect(), pad = 6;
            const y = r.top - pad, h = r.height + pad * 2;
            if (s.place === 'bottom') top = hi;
            else if (s.place === 'above') top = clamp(y - CH - 14);
            else if (s.place === 'below') top = clamp(y + h + 14);
            else top = (H - (y + h) > CH + 30) ? clamp(y + h + 14) : clamp(y - CH - 14);
        }
        card.style.cssText = `left:50%;transform:translateX(-50%);top:${Math.round(top)}px`;
    },

    _injectCSS() {
        if (document.getElementById('wtCSS')) return;
        const css = `
        #wtLayer{position:fixed;inset:0;z-index:150;pointer-events:none}
        /* the shroud is only ever clickable on a single-tap step, and tapping it tucks the card
           away rather than swallowing the tap silently */
        .wt-pane{position:fixed;background:rgba(4,7,11,.58);pointer-events:none;transition:background .15s}
        #wtLayer.wt-block .wt-pane{pointer-events:auto}
        /* free-roam still dims — the panes are click-through there, so the shroud costs nothing
           and keeps the card legible. Only tucking it away clears the screen. */
        #wtLayer.wt-free .wt-pane{background:rgba(4,7,11,.5)}
        #wtLayer.wt-min .wt-card,#wtLayer.wt-min .wt-tap{display:none}
        .wt-room .screen{padding-bottom:280px}
        .wt-fab{position:fixed;right:10px;top:50%;transform:translateY(-50%);width:44px;height:44px;
            border-radius:50%;border:1px solid var(--accent);background:var(--surface);color:var(--accent);
            display:none;align-items:center;justify-content:center;pointer-events:auto;cursor:pointer;
            box-shadow:0 6px 18px rgba(0,0,0,.45);z-index:2}
        .wt-fab .ti{font-size:22px}
        #wtLayer.wt-min .wt-fab{display:flex}
        .wt-ring{position:fixed;display:none;border:2px solid var(--accent);border-radius:var(--radius-md);
            box-shadow:0 0 0 3px color-mix(in srgb, var(--accent) 28%, transparent);pointer-events:none;
            transition:left .18s,top .18s,width .18s,height .18s}
        .wt-tap{position:fixed;display:none;width:0;height:0;pointer-events:none}
        .wt-tap span{position:absolute;left:-19px;top:-19px;width:38px;height:38px;border-radius:50%;
            border:2px solid var(--accent);animation:wtPulse 1.4s ease-out infinite}
        @keyframes wtPulse{0%{transform:scale(.55);opacity:.95}100%{transform:scale(1.5);opacity:0}}
        .wt-card--top{top:calc(env(safe-area-inset-top,0px) + 14px)}
        /* The card is positioned in JS off window.innerHeight, which with viewport-fit=cover
           includes the strip behind the Android nav bar. This probe measures that inset so the
           bottom-pinned card can sit above it instead of having its buttons clipped. */
        .wt-safe{position:fixed;left:0;bottom:0;width:0;height:env(safe-area-inset-bottom,0px);
            pointer-events:none;visibility:hidden}
        .wt-card{position:fixed;width:min(92vw,400px);background:var(--surface);color:var(--text);
            border:1px solid var(--accent);border-radius:var(--radius-lg);padding:var(--space-5);
            box-shadow:0 0 0 9999px rgba(4,7,11,.18), 0 18px 48px rgba(0,0,0,.75);pointer-events:auto}
        .wt-progress{font-size:var(--fs-xs);color:var(--text-dim);text-transform:uppercase;
            letter-spacing:var(--tracking-caps);margin-bottom:6px}
        .wt-text{margin:0 0 var(--space-4);font-size:var(--fs-lg);line-height:1.55}
        .wt-actions{display:flex;align-items:center;justify-content:space-between;gap:10px}
        .wt-skip{background:none;border:none;color:var(--text-dim);font:inherit;font-size:var(--fs-sm);
            cursor:pointer;padding:6px 2px;text-decoration:underline}
        .wt-hide{background:none;border:1px solid var(--line-strong);color:var(--text-secondary);font:inherit;
            font-size:var(--fs-sm);cursor:pointer;padding:6px 12px;border-radius:var(--radius-sm);margin-left:auto;margin-right:8px}
        .wt-gated .wt-next{display:none}`;
        const st = document.createElement('style'); st.id = 'wtCSS'; st.textContent = css;
        document.head.appendChild(st);
    },
};

// A tap on a highlighted target advances the tutorial: the real click runs first (navigating,
// switching tab, opening the player), then the script moves to its next line.
document.addEventListener('click', (e) => {
    if (!Walkthrough._active) return;
    const s = Walkthrough.step();
    if (!s || !s.tap || !s.target) return;
    const el = document.querySelector(s.target);
    if (el && (e.target === el || el.contains(e.target))) setTimeout(() => Walkthrough.next(), 120);
}, true);

if (typeof module !== 'undefined' && module.exports) module.exports = Walkthrough;
