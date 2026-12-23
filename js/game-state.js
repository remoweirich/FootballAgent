// ============================================================
//  Central Game State
// ============================================================
// The season the shipped squads represent. A full season played to its end rolls seasonStartYear on
// by one, so seasonsCompleted() = seasonStartYear - the year THIS game began in.
//
// That last part used to be this constant, which made the constant unbumpable: a save already at
// 2025 would have reported -1 seasons the moment the default moved to 2026, quietly suppressing
// ads and re-locking the five-season gate on the home screen. Each game now records its own
// starting year, which is also what lets a customization database start in 2005 for a historical
// save without the rest of the engine noticing.
const START_SEASON_YEAR = 2026;
// What a save that predates GameState.startYear must have begun in. Do not follow the constant
// above: every one of those saves really did start in 2025.
const LEGACY_START_YEAR = 2025;
// A custom database may start anywhere in here. Nothing in the engine reads the absolute year
// except absWeek(), so the bounds are about staying plausible rather than about safety.
const MIN_START_YEAR = 1950, MAX_START_YEAR = 2100;

const GameState = {
    // I18n when it is loaded, the English text otherwise, so the headless engine tests still read.
    _t(key, vars, en) {
        if (typeof I18n !== 'undefined' && I18n.t) return I18n.t(key, vars);
        return String(en).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? vars[k] : m));
    },

    week: 1,
    seasonStartYear: START_SEASON_YEAR,
    startYear: START_SEASON_YEAR,   // the season THIS game began in; a database may move it
    players: [],
    inbox: [],           // email messages (offers, news, summaries)
    log: [],             // short activity log
    agency: null,
    league: null,        // standings, schedules, cups (rebuilt each season)
    clubHistory: {},     // { clubId: [{year, division, position, trophies:[compId]}] }
    lastSeasonReport: null, // snapshot of finished-season cups/play-offs/promotions     // { clubId: [{year, division, position, trophies:[compId]}] }
    attendWindow: null,  // "Attend the Final" viewing window (finals to watch this week), or null
    intl: null,          // international football (js/internationals.js); null before 2026-27
    homeCountry: 'Netherlands', // chosen at the start: drives initial talents + domestic scouting regions
    needsSetup: false,
    databaseId: null,           // customization database this game was started on ('null' = Standard); see js/clubs.js applyDatabase
    clubLogos: null,            // { clubId: dataURI } logos added mid-save (Settings > Import logos); re-applied on load over the db
    genericIdentity: false,     // true after Settings > Remove imported names & logos: this save ignores a database's club names, logos and stock competition names
    clubNames: null,            // { clubId: name } names added mid-save (Settings > Import names — e.g. the real-names pack); re-applied on load
    compNames: null,            // { compId: name } competition names added mid-save (same real-names pack); re-applied on load
    clubShorts: null,           // { clubId: short } history-table short names from the same pack ("short:<id>"); re-applied on load
    compShorts: null,           // { compId: abbreviation } competition abbreviations from the same pack; re-applied on load
    canEditGameState: true,     // gate for reputation/starting-division edits in Customize (flipped by the future paid "Gamestate editor")

    // ---- season phase ----
    isTransferWindowOpen(w = this.week) { return (w >= 1 && w <= 6) || (w >= 28 && w <= 33); },
    absWeek() { return this.seasonStartYear * 52 + this.week; },
    // record a money flow by category for the Finance tab (positive = income, negative = expense).
    // `who`: the client it came from (or [[client, share], ...]): income is credited to him (Finance, "Who
    // earns you money"). Every flow is also kept week by week for this season and the last (the charts).
    addFinance(cat, amount, who) {
        if (!amount) return;
        const a = this.agency; if (!a) return;
        if (!a.ledger) a.ledger = {};
        if (!a.ledgerAll) a.ledgerAll = {};
        this._finWeek(cat, amount, who);   // first: a save's first recorded week starts from the season so far
        a.ledger[cat] = (a.ledger[cat] || 0) + amount;
        a.ledgerAll[cat] = (a.ledgerAll[cat] || 0) + amount;
        if (who && amount > 0) (Array.isArray(who) ? who : [[who, 1]]).forEach(([p, share]) => this.creditClient(p, amount * share));
    },
    // the weekly run of money (Sim's weekly pass); everything else is a one-off worth naming in the week's notes
    FIN_RECURRING: new Set(['Wage commission', 'Sponsoring', 'Scout wages', 'Office', 'Facilities & staff']),
    // This season's week-by-week record: inc/out indexed by week, notes per week ([category, amount, client]),
    // `from` the first week recorded and `base` the season's net before it (a save from before December 2026).
    finWeeks() {
        const a = this.agency; if (!a) return null;
        let W = a.finWeeks;
        if (!W || W.season !== this.seasonStartYear) {
            if (W && W.season === this.seasonStartYear - 1) a.finWeeksLast = W;
            const base = Object.values(a.ledger || {}).reduce((s, v) => s + v, 0);
            // nothing booked yet this season: the record covers it from week 1
            const from = Object.keys(a.ledger || {}).length ? this.week : 1;
            W = a.finWeeks = { season: this.seasonStartYear, from, base: Math.round(base), inc: [], out: [], notes: {} };
        }
        return W;
    },
    _finWeek(cat, amount, who) {
        const W = this.finWeeks(); if (!W) return;
        const w = this.week, k = amount > 0 ? 'inc' : 'out';
        W[k][w] = Math.round((W[k][w] || 0) + amount);
        if (!who && this.FIN_RECURRING.has(cat)) return;
        const list = who ? (Array.isArray(who) ? who : [[who, 1]]) : null;
        const name = list && list.length === 1 && list[0][0] ? list[0][0].name : null;
        const notes = W.notes[w] = W.notes[w] || [];
        const hit = notes.find(n => n[0] === cat && n[2] === name);
        if (hit) hit[1] = Math.round(hit[1] + amount); else notes.push([cat, Math.round(amount), name]);
        if (notes.length > 4) { notes.sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])); notes.length = 4; }
    },
    // what a client has earned the agency: per season, and in all
    creditClient(p, amount) {
        if (!p || !amount) return;
        const y = this.seasonStartYear;
        p.earned = p.earned || {};
        p.earned[y] = Math.round((p.earned[y] || 0) + amount);
        p.earnedAll = Math.round((p.earnedAll || 0) + amount);
    },
    transferWindowKey(w = this.week) {
        if (w >= 1 && w <= 6) return this.seasonStartYear + ':S';
        if (w >= 28 && w <= 33) return this.seasonStartYear + ':W';
        return this.seasonStartYear + ':' + w;   // outside windows (e.g. free-agent signings): per-week
    },
    isSeasonActive(w = this.week) { return w >= 1 && w <= 47; },
    isOffSeason(w = this.week) { return w >= 48 && w <= 52; },
    phaseLabel() {
        if (this.isOffSeason()) return 'Off-season';
        if (this.isTransferWindowOpen()) return 'Transfer window open';
        return 'Season — window closed';
    },
    seasonLabelFor(y) {
        const a = String(y % 100).padStart(2, '0');
        const b = String((y + 1) % 100).padStart(2, '0');
        return `${a}/${b}`;
    },
    seasonLabel() { return this.seasonLabelFor(this.seasonStartYear); },
    // full seasons the agent has played to the end (i.e. rolled over into the next one)
    // Measured against the year this particular game began in, not the shipped default, so a
    // historical save started in 2005 counts its own seasons and an old save keeps its progress.
    seasonsCompleted() { return this.seasonStartYear - this.gameStartYear(); },
    gameStartYear() { return this.startYear != null ? this.startYear : LEGACY_START_YEAR; },

    // ---- init ----
    // async now (IndexedDB has no synchronous read) — the only call sites are the two
    // app boot sequences (js/main.js, ui/js/main.js) and the old UI's reset button,
    // all of which already need to await this before deciding setup-vs-load anyway.
    async hasSave() { return Storage.hasSave(); },
    async init() {
        if (!(await this.load())) {
            // no save: generate a default game (the live app shows the setup screen first and calls startNewGame)
            this.startNewGame(this.homeCountry || 'Netherlands', (this.agency && this.agency.name) || 'Your Agency');
        }
    },
    // A database may carry its own startYear — the point of a historical save. Clamped and
    // integer-checked here rather than trusted, because it comes off disk and a bad value would
    // poison absWeek() for the whole game.
    startYearFor(database) {
        const y = database && database.startYear;
        if (typeof y !== 'number' || !isFinite(y)) return START_SEASON_YEAR;
        return Math.max(MIN_START_YEAR, Math.min(MAX_START_YEAR, Math.round(y)));
    },
    startNewGame(country, name, agentName, database, agentGender) {
        this.markUnsaved();   // a new game is in no slot yet (whatever was loaded before it)
        this.startYear = this.startYearFor(database);
        this.week = 1; this.seasonStartYear = this.startYear;
        // Fix this game's RNG seed up front so the very first pool is drawn from the seeded stream;
        // it rides along in every save (see save/load) and also anchors background-squad regen.
        this.rngSeed = (Date.now() >>> 0) || 1;
        Rng.seed(this.rngSeed);
        this.formOdds = 2;   // the rarer generational / consistently excellent odds (PlayerGen.formTraitRoll)
        // A new game is a new game: no prior save may bleed into it. Rebuild the club pyramid to its
        // day-one static layout (reputation/anchorRep/division/form all reset), and clear every
        // per-save trace — competition & club history, European best-runs, last-season report,
        // inbox, log and any live "Attend the Final" window.
        if (typeof Clubs !== 'undefined' && Clubs.init) Clubs.init();
        // apply the chosen customization database on top of the day-one pyramid, BEFORE squads are
        // generated (so they reflect custom reputations) and setupSeason builds tables (custom divisions)
        this.databaseId = (database && database.id) ? database.id : null;
        if (database && typeof Clubs.applyDatabase === 'function') Clubs.applyDatabase(database);
        // home country is validated AFTER the database is applied, so a created country (registered by
        // applyDatabase into REGIONS_BY_COUNTRY) can be chosen as the agent's base
        this.homeCountry = (country && REGIONS_BY_COUNTRY[country]) ? country : 'Netherlands';
        this.inbox = []; this.log = [];
        this.clubHistory = {}; this.clubEuropeBest = {};
        this.clubNames = null; this.clubLogos = null; this.compNames = null; this.clubShorts = null; this.compShorts = null;   // a fresh game carries no imported real names/logos
        this.genericIdentity = false;
        this.lastSeasonReport = null; this.attendWindow = null; this.league = null; this.intl = null;
        // per-save milestones too: reaching New game from the in-game menu keeps the old game in memory
        this.achievements = null; this.leagueRecords = null; this.bestXI = null;
        this.titlesWon = null; this.editorUsed = null; this.recordHolders = null;
        // started on a database that changes play: never counts towards the all-time badges (js/badges.js)
        this.customStart = (database && typeof Badges !== 'undefined' && Badges.dbAltersPlay(database)) ? true : null;
        this.players = PlayerGen.generatePool();
        Agency.init();
        this.agency.name = (name && name.trim()) ? name.trim() : 'Your Agency';
        this.agency.agentName = (agentName && agentName.trim()) ? agentName.trim() : '';
        this.agency.agentGender = ['male', 'female', 'other'].includes(agentGender) ? agentGender : '';
        this.agency.homeCountry = this.homeCountry;
        if (typeof SeasonReview !== 'undefined') SeasonReview.noteSeasonStart();   // the first review's "reputation before"
        PlayerGen.seedKnownProspects();
        League.setupSeason();
        // Season 1 has no finished campaign to seed European entrants from, so the UEFA competitions
        // don't run in the first season (the Leagues > Europe view shows a disclaimer). They are built
        // at the first rollover from season 1's final tables + cup winners (see Simulation._rollNewSeason).
        // (Europe.syntheticStandings() remains available if we ever want to pre-populate season 1 instead.)
        // Open every new save with a welcome + a short "how this works" note, so the inbox is
        // never empty on week 1 (the first-run Walkthrough also shows these two).
        this.addMail({ kind: 'news', subject: I18n.t('mail.welcome.subj', { agency: this.agency.name }), body: I18n.t('mail.welcome.body', { agency: this.agency.name }), ttl: 99 });
        this.addMail({ kind: 'news', subject: I18n.t('mail.basics.subj'), body: I18n.t('mail.basics.body'), ttl: 99 });
        // international football: nothing to play in week 1, but hosts and the starting Nations
        // League leagues are known from day one (no-op for a game starting before 2026-27)
        if (typeof Internationals !== 'undefined') { try { Internationals.sync({ silent: true }); } catch (e) { /* never block a new game */ } }
        this.needsSetup = false;
        this.save();
    },

    getPlayer(id) { return this.players.find(p => p.id === id); },

    // The agent's own name, for letters addressed to them (invitations). Empty on saves made before
    // the field existed — callers fall back to a neutral salutation.
    agentName() { return (this.agency && this.agency.agentName) || ''; },

    addLog(text, type = 'info') {
        this.log.unshift({ week: this.week, season: this.seasonLabel(), text, type });
        if (this.log.length > 60) this.log.length = 60;
    },

    // ---- inbox ----
    addMail(mail) {
        mail.id = mail.id || ('m_' + Rng.next().toString(36).slice(2, 9));
        mail.week = this.week;
        mail.abs = this.absWeek();
        mail.season = this.seasonLabel();
        mail.read = false;
        this.inbox.unshift(mail);
        if (this.inbox.length > 120) this.inbox.length = 120;
        return mail;
    },
    unreadCount() { return this.inbox.filter(m => !m.read).length; },
    markAllRead() { this.inbox.forEach(m => m.read = true); },
    dismissAllMail() { this.inbox = []; },
    removeMail(id) { this.inbox = this.inbox.filter(m => m.id !== id); },

    // ---- persistence ----
    // Fire-and-forget on purpose: every one of the ~80 call sites across the engine and
    // both UIs just calls GameState.save() synchronously, same as always. Storage.saveGame()
    // itself debounces the actual IndexedDB write (see js/storage.js) — advanceWeek() forces
    // an immediate flush (js/simulation.js), as does the app being backgrounded.
    // Build the persistable state object. Shared by the rolling autosave (save → Storage.saveGame) and
    // manual named saves (createNamedSave → Storage.putSlot), so both capture exactly the same shape.
    _snapshot() {
        // Clubs.init() rebuilds allClubs from static LEAGUES_DATA on every boot (hardcoded
        // division/reputation), so without saving the mutable bits here, every restart
        // silently reset the whole pyramid to its day-one layout and corrupted the next
        // promotion/relegation (clubs "promoted" from mid-table, league sizes drifting).
        // Static data (names/colours/etc.) stays in code - only what actually changes at
        // runtime is persisted here, keyed by club id so saves stay forward-compatible
        // with future club-list changes (a club present in code but absent from an old
        // save just keeps its static default - see _restoreClubState below).
        const clubState = {};
        (Clubs.allClubs || []).forEach(c => {
            clubState[c.id] = {
                division: c.division, reputation: c.reputation,
                anchorRep: c.anchorRep, repTemp: c.repTemp && c.repTemp.length ? c.repTemp : undefined,
                seasonDelta: c.seasonDelta, streakDir: c.streakDir, streakLen: c.streakLen
            };
        });
        return {
            week: this.week, seasonStartYear: this.seasonStartYear, startYear: this.startYear, homeCountry: this.homeCountry,
            // only the players the user can ever see are saved; the anonymous background squads
            // (~95% of the old save) are regenerated on load (see isPersistedPlayer / regenerateBackgroundSquads)
            players: this.players.filter(isPersistedPlayer), inbox: this.inbox, log: this.log,
            agency: this.agency, league: this.league, clubHistory: this.clubHistory,
            clubEuropeBest: this.clubEuropeBest, debug: this.debug,
            intl: this.intl || null,   // international football (js/internationals.js)
            attendWindow: this.attendWindow,   // open "Attend the Final" viewing window, if any
            lastSeasonReport: this.lastSeasonReport, clubState,
            saveName: this.saveName || null,  // player-given name for this game (Settings > Save game)
            bestXI: this.bestXI || null,      // the player's hall-of-fame XI (Clients > Best XI)
            achievements: this.achievements || null,   // unlocked/collected achievements + reward state (persist so rewards can't be re-collected each reload)
            leagueRecords: this.leagueRecords || null, // real-life league records your clients broke + collected rewards (js/league-records.js)
            titlesWon: this.titlesWon || null,         // every title a client won in this save (js/badges.js)
            editorUsed: this.editorUsed || undefined,  // the in-game editor was switched on: no more all-time badges from this save
            customStart: this.customStart || undefined, // started on a database that changes play: no all-time badges from this save
            recordHolders: this.recordHolders || null, // real record holders from an imported names pack ("record:<div>:<key>")
            namedClean: !!this.namedClean,    // true = this exact state is backed up to a named slot
            savedAt: Date.now(),              // when this snapshot was taken (shown in the Load list)
            rngSeed: this.rngSeed,            // this game's fixed seed (anchors background-squad regen)
            formOdds: this.formOdds || 1,     // 1 = begun before the rarer form classes: its squads are dealt with the old odds
            rngState: Rng.getState(),         // live stream position, so a reload keeps rolling from here
            databaseId: this.databaseId || null, // customization database to re-overlay on load (see _hydrateDatabase)
            clubLogos: this.clubLogos || null,   // mid-save logo additions (Settings > Import logos)
            clubNames: this.clubNames || null,   // mid-save name additions (Settings > Import names)
            compNames: this.compNames || null,   // mid-save competition-name additions (real-names pack)
            clubShorts: this.clubShorts || null, compShorts: this.compShorts || null,   // the pack's short names / abbreviations
            genericIdentity: this.genericIdentity || undefined,   // generic names & crests only (see clearImportedIdentity)
            schemaVersion: this.SCHEMA_VERSION   // ordered-migration pipeline (see _runMigrations)
        };
    },
    demoMode: false,            // true while the Walkthrough runs on its scripted demo save
    save() {
        // The tutorial swaps a demo state into GameState; save() is the single choke point every
        // one of its ~66 call sites goes through, so guarding here keeps the real save untouched.
        if (this.demoMode) return;
        try {
            const snap = this._snapshot();
            // an autosave of a game that has moved on since its named save: progress not yet in a slot.
            // One that is still exactly what went into the slot (leaving to the menu saves too) stays clean.
            if (this.namedClean && (this._cleanPrint == null || this._printOf(snap) !== this._cleanPrint)) this.markUnsaved();
            snap.namedClean = !!this.namedClean;
            Storage.saveGame(snap);
        }
        catch (e) { console.warn('Save failed', e); }
    },
    // "Saved to a slot" is kept as a print of the exact state that went into the slot (_printOf: the save
    // as text), taken at the named save or load and only compared while the game is still clean. Until
    // December 2026 any autosave cleared it, and leaving to the main menu autosaves, so a new game always
    // warned "isn't saved to a slot" even right after saving. The print leaves out the moment of saving,
    // the flag itself and the random stream's position (a screen may draw from it without changing the
    // game), and it ignores empty lists and objects: a screen may create one the first time it is opened
    // (the Reputation screen's item list), and an empty container is never progress (a list that empties
    // still reads as a change). About 10 ms a season into a game (1.1M characters); a hash of the text took
    // 60 more, so it is kept whole.
    _cleanPrint: null,
    _printOf(snap) {
        const o = Object.assign({}, snap);
        delete o.savedAt; delete o.namedClean; delete o.rngState;
        return JSON.stringify(o, (k, v) => (v && typeof v === 'object' && (Array.isArray(v) ? !v.length : !Object.keys(v).length)) ? undefined : v);
    },
    markClean(snap) { this.namedClean = true; this._cleanPrint = this._printOf(snap || this._snapshot()); },
    markUnsaved() { this.namedClean = false; this._cleanPrint = null; },
    async load() {
        const d = await Storage.loadGame();
        if (!d) return false;
        await this._hydrateDatabase(d, false);   // boot path: Clubs was just init()'d fresh in Main.boot
        const ok = this._applySaved(d);
        if (ok && this.namedClean) this.markClean();   // still the slot's state: fingerprint it as loaded
        else this._cleanPrint = null;
        return ok;
    },
    // Re-overlay the save's customization database onto Clubs BEFORE the save is applied, so club
    // identity (names/colours/logos) and day-one reputation/division come from the right db (the
    // save's own drifted division/reputation still win, applied afterwards in _restoreClubState).
    // `reinit` rebuilds the day-one pyramid first — used by mid-session named-save loads where Clubs
    // may already carry a different overlay; the boot autosave path skips it (Main.boot just init()'d).
    async _hydrateDatabase(d, reinit) {
        this.databaseId = (d && d.databaseId) ? d.databaseId : null;
        if (reinit && typeof Clubs !== 'undefined' && Clubs.init) Clubs.init();
        if (!this.databaseId || typeof Clubs === 'undefined' || typeof Clubs.applyDatabase !== 'function') return;
        try { const db = await Storage.getDatabase(this.databaseId); if (db) Clubs.applyDatabase(db, { identity: !(d && d.genericIdentity) }); }
        catch (e) { console.warn('Database overlay load failed', e); }
    },
    // Apply a loaded state object to the live GameState. Used by load() (autosave) and loadNamedSave().
    // Add a logo to a club mid-save (Settings > Import logos). Stored per-save so it survives reload
    // and overlays on top of whatever database the game was started on.
    setClubLogo(id, uri) {
        if (!id) return;
        if (!this.clubLogos) this.clubLogos = {};
        this.clubLogos[id] = uri;
        const c = (typeof Clubs !== 'undefined') ? Clubs.getClubById(id) : null;
        if (c) c.logo = uri;
    },
    // Set a club's display name mid-save (Settings > Import names). Stored per-save so it survives reload.
    setClubName(id, name) {
        if (!id || !name) return;
        if (!this.clubNames) this.clubNames = {};
        this.clubNames[id] = name;
        const c = (typeof Clubs !== 'undefined') ? Clubs.getClubById(id) : null;
        if (c) { c.name = name; c.short = (this.clubShorts && this.clubShorts[id]) || null; }   // a new name drops the generic short one
    },
    // A club's short name for the history tables, or a competition's abbreviation (the pack's "short:<id>")
    setClubShort(id, short) {
        if (!id || !short) return;
        (this.clubShorts || (this.clubShorts = {}))[id] = String(short).slice(0, typeof SHORT_NAME_MAX !== 'undefined' ? SHORT_NAME_MAX : 15);
        const c = (typeof Clubs !== 'undefined') ? Clubs.getClubById(id) : null;
        if (c) c.short = this.clubShorts[id];
    },
    setCompShort(id, short) {
        if (!id || !short || !localCompName(short)) return;
        (this.compShorts || (this.compShorts = {}))[id] = short;   // a string, or one per language
        if (typeof COMPETITIONS !== 'undefined' && COMPETITIONS[id]) COMPETITIONS[id].short = localCompName(short);
    },
    // Settings > Remove imported names & logos: back to the game's own generic club names, competition
    // names and crests in this save (e.g. for screenshots and videos). Drops everything imported mid-save
    // and makes the save ignore its database's club names, logos and stock competition names from now on
    // (created countries and club colours stay). Takes effect on the reload that follows; importing a
    // names pack or logos again brings them back.
    clearImportedIdentity() {
        this.clubNames = null; this.compNames = null; this.clubLogos = null; this.clubShorts = null; this.compShorts = null;
        this.recordHolders = null;
        this.genericIdentity = true;
    },
    _applyClubNames() {
        if (!this.clubNames || typeof Clubs === 'undefined') return;
        Object.entries(this.clubNames).forEach(([id, name]) => { const c = Clubs.getClubById(id); if (c && name) { c.name = name; c.short = null; } });
        // the pack's own short names (a renamed club with none falls back to its name, shortened if needed)
        Object.entries(this.clubShorts || {}).forEach(([id, sh]) => { const c = Clubs.getClubById(id); if (c && sh) c.short = sh; });
    },
    // Rename a competition mid-save (Settings > Import names — e.g. the real-names pack, which restores
    // the real league/cup/European names on top of the shipped generics). Stored per-save; re-applied on
    // load AFTER any database overlay so the import wins. COMPETITIONS is reset to generics in Clubs.init.
    setCompName(id, name) {
        if (!id || !name || !localCompName(name)) return;
        if (!this.compNames) this.compNames = {};
        this.compNames[id] = name;   // a string, or one name per language (see localCompName)
        if (typeof COMPETITIONS !== 'undefined' && COMPETITIONS[id]) COMPETITIONS[id].name = localCompName(name);
        if (typeof Clubs !== 'undefined' && Clubs.refreshDivisionNames) Clubs.refreshDivisionNames();
    },
    _applyCompNames() {
        if (!this.compNames || typeof COMPETITIONS === 'undefined') return;
        // drop names a pre-language build mangled to "[object Object]" (the generic name shows again,
        // and importing the pack once more restores the real one)
        Object.keys(this.compNames).forEach(id => { if (!localCompName(this.compNames[id])) delete this.compNames[id]; });
        Object.entries(this.compNames).forEach(([id, name]) => { const nm = localCompName(name); if (COMPETITIONS[id] && nm) COMPETITIONS[id].name = nm; });
        Object.entries(this.compShorts || {}).forEach(([id, sh]) => { const s = localCompName(sh); if (COMPETITIONS[id] && s) COMPETITIONS[id].short = s; });
        if (typeof Clubs !== 'undefined' && Clubs.refreshDivisionNames) Clubs.refreshDivisionNames();
    },
    _applyClubLogos() {
        if (!this.clubLogos || typeof Clubs === 'undefined') return;
        Object.entries(this.clubLogos).forEach(([id, uri]) => { const c = Clubs.getClubById(id); if (c && uri) c.logo = uri; });
        // let B-teams inherit a parent logo that was added mid-save
        Object.entries(Clubs.parentReserveId || {}).forEach(([parentId, reserveId]) => {
            const parent = Clubs.getClubById(parentId), reserve = Clubs.getClubById(reserveId);
            if (parent && parent.logo && reserve && !this.clubLogos[reserveId]) reserve.logo = parent.logo;
        });
    },
    _applySaved(d) {
        try {
            this.week = d.week; this.seasonStartYear = d.seasonStartYear;
            // Saves written before startYear existed all began in 2025 — never inherit today's
            // default here, or a veteran save would report negative seasons played.
            this.startYear = d.startYear != null ? d.startYear : LEGACY_START_YEAR;
            this.homeCountry = d.homeCountry || (d.agency && d.agency.homeCountry) || 'Netherlands';
            this.players = d.players || []; this.inbox = d.inbox || [];
            this.log = d.log || []; this.agency = d.agency; this.league = d.league;
            this.clubHistory = d.clubHistory || {};
            this.clubEuropeBest = d.clubEuropeBest || {};
            this.intl = d.intl || null;
            this.debug = !!d.debug;   // developer/debug mode (off by default)
            this.attendWindow = d.attendWindow || null;
            this.lastSeasonReport = d.lastSeasonReport || null;
            this.saveName = d.saveName || null;
            this.bestXI = d.bestXI || null;
            this.achievements = d.achievements || null;   // restore collected-reward state (Achievements.state() re-creates it if a legacy save lacks it)
            this.leagueRecords = d.leagueRecords || null;
            this.titlesWon = d.titlesWon || null;
            this.editorUsed = d.editorUsed || null;
            this.customStart = d.customStart || null;
            this.recordHolders = d.recordHolders || null;
            this.namedClean = !!d.namedClean;
            this.clubLogos = d.clubLogos || null;
            this.clubNames = d.clubNames || null;
            this.compNames = d.compNames || null;
            this.clubShorts = d.clubShorts || null; this.compShorts = d.compShorts || null;
            this.genericIdentity = !!d.genericIdentity;
            // Restore the RNG: legacy saves predate the seed, so fall back to one derived from the
            // save so a given save always regenerates the same background squads. rngState (the live
            // position) is preferred; without it we reseed from rngSeed.
            this.rngSeed = (d.rngSeed != null ? d.rngSeed : ((d.seasonStartYear || 2025) * 52 + (d.week || 1))) >>> 0 || 1;
            Rng.setState(d.rngState != null ? d.rngState : this.rngSeed);
            this.formOdds = d.formOdds || 1;   // (no field: a save from before the rarer odds)
            this._runMigrations(d);
            this._applyClubNames();   // overlay mid-save name additions (Settings > Import names — e.g. real-names pack)
            this._applyCompNames();   // overlay mid-save competition-name additions (real-names pack), on top of any db overlay
            // 1.0.40 and older wrote "{club} end contract talks with ..." without the club: name it now (his club)
            (this.inbox || []).forEach(m => {
                if (!m || typeof m.subject !== 'string' || m.subject.indexOf('{club}') < 0) return;
                const pl = m.playerId && this.getPlayer(m.playerId), c = pl && Clubs.getClubById(pl.clubId);
                if (c) m.subject = m.subject.split('{club}').join(c.name);
            });
            this._applyClubLogos();   // overlay mid-save logo additions on top of the db (Settings > Import logos)
            // the save holds only the players the user can see; rebuild the anonymous background
            // squads around them (a near no-op for old saves that still carry full squads)
            if (typeof regenerateBackgroundSquads === 'function') regenerateBackgroundSquads();
            return this.players.length > 0 && this.agency != null;
        } catch (e) { console.warn('Load failed', e); return false; }
    },

    // ---- manual named saves (Settings > Save game; Start > Load). The autosave above is separate. ----
    _slotSeq: 0,
    // summary shown in the Load list without reading a whole snapshot
    _metaOf(d, name) {
        return {
            name: (name != null ? name : (d.saveName || '')) || '',
            savedAt: d.savedAt || null,
            week: d.week || 1,
            seasonLabel: this.seasonLabelFor ? this.seasonLabelFor(d.seasonStartYear) : String(d.seasonStartYear || ''),
            agency: (d.agency && d.agency.name) || '',
            namedClean: !!d.namedClean,
        };
    },
    listNamedSaves() { return Storage.listSlots ? Storage.listSlots() : Promise.resolve([]); },
    // Snapshot the CURRENT game into a named slot. Reusing a name overwrites it; otherwise a free slot
    // is required (max 5). Returns { ok, message, id, overwritten }.
    async createNamedSave(name) {
        const nm = (name || '').trim();
        if (!nm) return { ok: false, message: this._t('save.err.needName', null, 'Give the save a name.') };
        if (!Storage.putSlot) return { ok: false, message: this._t('save.err.unavailable', null, 'Saving is unavailable here.') };
        const slots = await Storage.listSlots();
        const existing = slots.find(s => (s.name || '').toLowerCase() === nm.toLowerCase());
        if (!existing && slots.length >= Storage.MAX_SLOTS)
            return { ok: false, message: this._t('save.err.slotsFull', { max: Storage.MAX_SLOTS }, 'You already have {max} saves. Reuse a name to overwrite, or delete one first.'), full: true };
        const id = existing ? existing.id : 's' + Date.now().toString(36) + '-' + (++this._slotSeq);
        this.saveName = nm;    // the live game adopts the name too, so the autosave/Continue shows it
        this.namedClean = true;   // this exact state is now backed up to a slot
        const state = this._snapshot();
        this.markClean(state);
        const ok = await Storage.putSlot(id, state, this._metaOf(state, nm));
        if (!ok) { this.markUnsaved(); return { ok: false, message: this._t('save.err.failed', null, 'Save failed.') }; }
        Storage.saveGame(state);   // refresh the autosave so Continue/Load sees it as clean too
        return { ok: true, id, overwritten: !!existing, message: existing ? `Overwrote “${nm}”.` : `Saved as “${nm}”.` };
    },
    // ---- importing an exported .fam ----
    // Every created country stored on this device, across all databases. The conflict check needs
    // this rather than WorldExt.created: on the Start screen nothing is loaded, so the live
    // registry is empty and every country would look installable.
    async localCountries() {
        const out = {};
        if (!Storage.listDatabases) return out;
        const dbs = await Storage.listDatabases();
        for (const meta of dbs) {
            const db = await Storage.getDatabase(meta.id);
            for (const name in ((db && db.countries) || {})) if (!out[name]) out[name] = db.countries[name];
        }
        return out;
    },

    // Land an unpacked export as a NEW named slot. Never touches the running career — the player
    // loads it deliberately afterwards. Any created world it carries is written into a database
    // first, so the slot can be loaded now and after a restart.
    async importSave(unpacked) {
        if (!unpacked || !unpacked.ok || !unpacked.state) return { ok: false, error: 'baddata' };
        if (!Storage.putSlot) return { ok: false, error: 'unavailable' };
        const state = unpacked.state, world = unpacked.world;

        if (world && Object.keys(world).length) {
            const plan = SaveFile.planWorld(world, await this.localCountries());
            // a different country of the same name must refuse: registerCountry skips existing club
            // ids but overwrites COMPETITIONS, so merging gives local clubs in imported divisions
            if (plan.conflict.length) return { ok: false, error: 'worldconflict', countries: plan.conflict };
            if (plan.install.length) {
                const dbs = await Storage.listDatabases();
                // keep the save's own database id, so its databaseId still resolves on load
                const dbId = state.databaseId || ('db' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36));
                const existing = dbs.find(d => d.id === dbId);
                if (!existing && dbs.length >= (Storage.MAX_DBS || 5))
                    return { ok: false, error: 'dbsfull', max: Storage.MAX_DBS || 5 };
                const db = (existing && await Storage.getDatabase(dbId))
                    || { id: dbId, name: unpacked.env && unpacked.env.databaseName ? unpacked.env.databaseName : (state.saveName || 'Imported world'), createdAt: Date.now(), overrides: {}, competitions: {}, countries: {} };
                db.countries = db.countries || {};
                plan.install.forEach(n => { db.countries[n] = world[n]; });
                db.updatedAt = Date.now();
                const okDb = await Storage.putDatabase(dbId, db, { id: dbId, name: db.name, updatedAt: db.updatedAt, countries: Object.keys(db.countries).length });
                if (!okDb) return { ok: false, error: 'dbwrite' };
                state.databaseId = dbId;
            } else if (plan.reuse.length && !state.databaseId) {
                // the countries are already here under some database; nothing to write
            }
        }

        const slots = await Storage.listSlots();
        if (slots.length >= Storage.MAX_SLOTS) return { ok: false, error: 'slotsfull', max: Storage.MAX_SLOTS };
        // a name that does not collide with one already on the device
        const base = (state.saveName || (state.agency && state.agency.name) || 'Imported').trim() || 'Imported';
        let name = base, n = 2;
        while (slots.some(s => (s.name || '').toLowerCase() === name.toLowerCase())) name = base + ' (' + (n++) + ')';
        state.saveName = name;
        state.namedClean = true;
        const id = 's' + Date.now().toString(36) + '-' + (++this._slotSeq);
        const ok = await Storage.putSlot(id, state, this._metaOf(state, name));
        if (!ok) return { ok: false, error: 'slotwrite' };
        return { ok: true, id, name, installed: (world && Object.keys(world)) || [] };
    },

    // Load a named slot into the live game AND make it the rolling autosave, so Continue resumes it.
    async loadNamedSave(id) {
        if (!Storage.getSlot) return false;
        const d = await Storage.getSlot(id);
        if (!d) return false;
        await this._hydrateDatabase(d, true);    // may be a mid-session switch: re-init to a clean base first
        const ok = this._applySaved(d);
        if (ok) {
            this.namedClean = true;   // it came straight from a named slot — clean until you play on
            const snap = this._snapshot(); this.markClean(snap);
            Storage.saveGame(snap);   // becomes the rolling autosave (kept clean)
        } else this._cleanPrint = null;
        return ok;
    },
    deleteNamedSave(id) { return Storage.deleteSlot ? Storage.deleteSlot(id) : Promise.resolve(false); },
    // Summary of the rolling autosave for the Load list (null if there isn't one).
    async autosaveMeta() {
        const d = await (Storage.loadGame ? Storage.loadGame() : null);
        return d ? this._metaOf(d) : null;
    },

    // ---- save schema versioning ----
    // Bump SCHEMA_VERSION and append a MIGRATIONS entry when the save shape changes. Each entry's
    // run() upgrades a save from the previous version to its own `to`; the pipeline runs every entry
    // newer than the loaded save, in order. A legacy save with no schemaVersion is inferred from the
    // old `worldV` marker (v2) or treated as v1 otherwise, so the very first saves still upgrade cleanly.
    SCHEMA_VERSION: 13,
    MIGRATIONS: [
        { to: 2, run(gs, d) { gs._migrateWorldV2(d); } },     // frozen-NPC world model + anchor/reputation split
        { to: 3, run(gs) { gs._migrateScoutRegions(); } },    // reshaped Portugal/Belgium scouting regions
        { to: 4, run(gs) { gs._migrateScoutContracts(); } },  // scouts gained a negotiated minimum contract
        { to: 5, run(gs) { gs._migrateScoutAges(); } },       // scouts gained an age, growth and retirement
        { to: 6, run(gs) { gs._migrateStrengthMachine(); } }, // the Strength Machine became four machines
        { to: 7, run(gs) { gs._migrateCalendarV2(); } },      // international breaks moved; a season under way finishes on the old calendar
        { to: 8, run(gs) { gs._migrateInternationals(); } }, // official country spellings; international football state
        { to: 9, run(gs) { gs._migrateAmericas(); } },       // the Americas: their competitions for the current season, caught up silently
        { to: 10, run(gs) { gs._migrateAmericas(); } },      // Africa (CAF): same mechanism - Internationals.sync catches up any region a save lacks
        { to: 11, run(gs) { gs._migrateAmericas(); } },      // Asia and Oceania (AFC, OFC): the same
        { to: 12, run(gs) { gs._migrateAgeing(); } },        // ageing by position group; retirement age by position, with a real spread
        { to: 13, run(gs) { gs._migrateWageLevel(); } }      // Dec 2026 wage rebalance: running contracts keep their wage
    ],
    // Wages came down (PlayerGen.wageScale). A contract already running keeps its wage, and is marked so
    // that renewalStance does not read the gap as overpay and let him go; the mark goes at his next contract.
    _migrateWageLevel() {
        (this.players || []).forEach(p => { if (p && p.clubId && p.wage > 0 && !p.retired) p._oldWages = 1; });
    },
    _runMigrations(d) {
        // Structural defaults, not versioned steps: they must apply on EVERY load, because a save at
        // the current version can still lack a lazily-added field (see the corresponding weekly ensure
        // helpers). Both are idempotent and self-guarding.
        this._migrateMoraleFields();
        this._repairSponsorNames();
        this._youthDeals();
        this._restoreClubState(d.clubState);
        // versioned pipeline: infer the starting version, then run each newer migration in order
        let from = d.schemaVersion != null ? d.schemaVersion : (d.worldV >= 2 ? 2 : 1);
        for (const m of this.MIGRATIONS) if (m.to > from) { m.run(this, d); from = m.to; }
    },
    // One-time migration to the frozen-NPC world model (worldV 2). Pre-V2 saves carry a living
    // NPC pool that aged and decayed for every season played (a season-8 save's background
    // players average ~33 years old with visibly eroded ability), plus per-NPC stat buckets
    // nobody can ever view that make up the bulk of the save size. Since background players are
    // invisible by design, regenerating them fresh from their club's reputation is undetectable
    // in play — only sim-relevant players (clients, ex-clients, scouted prospects) are kept as
    // they are. Also splits the old single reputation into anchor + fading client legacy.
    _migrateWorldV2(d) {
        if (d && d.worldV >= 2) return;
        (Clubs.allClubs || []).forEach(c => {
            const anchor = c.anchorRep != null ? c.anchorRep : c.baseRep;   // static value from code
            if (c.reputation < anchor) {
                // old relegation drift belongs in the anchor under the new model
                c.anchorRep = Math.max(Math.max(20, c.baseRep - 10), c.reputation);
            }
            // reps inflated by stars the agent sent there are kept as-is: they now fade
            // naturally (1-5/season) via League.normalizeReputations once no longer justified
            c.reputation = Math.max(20, Math.min(95, Math.round(c.reputation)));
        });
        (this.players || []).forEach(p => {
            if (isSimRelevant(p) || p.archived) return;   // keep everyone the user can see
            const club = Clubs.getClubById(p.clubId);
            const rep = club ? club.reputation : 45;
            p.age = PlayerGen.randSquadAge();
            let ab = PlayerGen.gauss(rep, 7);
            if (p.age < 24) ab -= (24 - p.age) * 1.1;
            p.ability = Math.max(3, Math.min(99, Math.round(ab)));
            p.potential = p.ability;
            p.stats = {}; p.history = { ability: [], wage: [], fees: [] };
            p.injury = null; p.injuryHistory = []; p.trophies = [];
        });
        this.save();
    },
    // Club division/reputation persistence (see the comment in save()). Clubs.init() has
    // always already run by this point (both boot sequences call it before GameState.load() -
    // see js/main.js / ui/js/main.js), so this only overlays the mutable fields on top of a
    // fresh static club list. Idempotent: re-running it (e.g. a second load in the same
    // session) just reapplies the same values.
    // A sponsor name stored with an unfilled token ("{regio} à jour", a typo in the Swiss list):
    // fill it now, in signed deals and in pending offers. Every load; a no-op once clean.
    // Scouted youth talents you have not signed yet were paid like senior players; give them the youth
    // contract new finds get (PlayerGen.YOUTH_CONTRACT_SHARE). Clients keep their wage: cutting it would
    // only upset them. Runs once per player.
    _youthDeals() {
        if (typeof PlayerGen === 'undefined') return;
        (this.players || []).forEach(p => {
            if (p._youthDeal || p.agentId === 'me' || !p.knownToAgent || p.squadRole !== 'youth') return;
            p.wage = Math.max(30, Math.round((p.wage || 0) * PlayerGen.YOUTH_CONTRACT_SHARE / 10) * 10);
            p._youthDeal = true;
        });
    },
    _repairSponsorNames() {
        if (typeof Upgrades === 'undefined' || !Upgrades._fill) return;
        const fix = n => (typeof n === 'string' && n.includes('{')) ? Upgrades._fill(n, this.homeCountry || 'Netherlands') : n;
        (this.players || []).forEach(p => (p.sponsorDeals || []).forEach(d => { d.company = fix(d.company); }));
        (this.inbox || []).forEach(m => {
            const o = m && m.offer; if (!o) return;
            if (o.sponsorName) o.sponsorName = fix(o.sponsorName);
            (o.options || []).forEach(x => { x.company = fix(x.company); });
        });
    },
    _restoreClubState(clubState) {
        if (clubState) {
            Object.entries(clubState).forEach(([id, s]) => {
                const c = Clubs.getClubById(id);
                if (!s || !c) return;   // club removed from code since this save - keep its static default
                // only call setDivision when the division actually changed: it looks up
                // Clubs.DIV_TIERS/DIV_NAMES, which don't (yet) cover every division a club
                // can statically start in (e.g. Italy has no promotion/relegation wired up
                // at all) - calling it needlessly for a club whose division never moved
                // would blank out its tier/divisionName instead of leaving them alone
                if (s.division && s.division !== c.division) Clubs.setDivision(id, s.division);
                if (s.reputation != null) c.reputation = s.reputation;
                if (s.anchorRep != null) c.anchorRep = s.anchorRep;
                if (s.seasonDelta != null) c.seasonDelta = s.seasonDelta;
                if (s.streakDir !== undefined) c.streakDir = s.streakDir;
                if (s.streakLen != null) c.streakLen = s.streakLen;
                if (s.repTemp) c.repTemp = s.repTemp;
            });
            return;
        }
        // Repair path for saves written before this fix (no clubState at all): reconstruct
        // divisions from the season already in progress - every clubId listed in
        // league.tables[div] was playing in div this season, so that's authoritative for
        // where it belongs right now. Clubs in no table at all keep whatever Clubs.init()
        // gave them. Reputation has no equivalent record to recover, but division is the
        // field that actually corrupts promotion/relegation, and sizes fully renormalize at
        // the next rollover regardless. Persist the repair immediately so it only ever runs once.
        const tables = this.league && this.league.tables;
        if (!tables) return;
        let repaired = false;
        Object.entries(tables).forEach(([div, rows]) => {
            (rows || []).forEach(r => {
                if (Clubs.getClubById(r.clubId)) { Clubs.setDivision(r.clubId, div); repaired = true; }
            });
        });
        if (repaired) this.save();
    },
    // morale-rework save migration: old saves lack these fields entirely. Defensive defaults
    // only — never overwrites a field that's already there. Sim._ensureMoraleFields does the
    // same thing lazily every week, so this is belt-and-braces for the Morale tab/Home screen
    // being correct on the very first render after loading, before any week has been advanced.
    // Portugal/Belgium scouting regions were reshaped (Norte split off Noroeste; Alentejo+Algarve
    // merged into Sul; N-E Belgium split off Noord-België; E-Belgique+Sud Belgique merged into
    // S-E Belgique). Re-point any scout parked on a removed region id so old saves aren't stranded.
    _migrateScoutRegions() {
        const remap = { 'Alejento': 'Sul', 'Algarve': 'Sul', 'E-Belgique': 'S-E Belgique', 'Sud Belgique': 'S-E Belgique' };
        ((this.agency && this.agency.scouts) || []).forEach(s => { if (s && s.region && remap[s.region]) s.region = remap[s.region]; });
    },
    // Scouts gained a negotiated minimum contract. Everyone already on the books is marked
    // ALREADY EXPIRED rather than being handed a term retroactively: the player never agreed to
    // one, and inventing a year's deal would charge a pay-off for a decision they did not make.
    // They keep working at their current wage and are free to release.
    _migrateScoutContracts() {
        const now = this.absWeek();
        ((this.agency && this.agency.scouts) || []).forEach(s => {
            if (!s) return;
            if (s.contractUntil == null) { s.contractUntil = now; s.contractWeeks = 0; }
        });
    },
    // Scouts gained an age, a development curve and a retirement. Everyone already on the books
    // is given one now. Their CURRENT rating becomes the baseline the +15 growth cap is measured
    // from, so a long-serving scout can still improve from where he is rather than being treated
    // as having already spent growth he never had.
    // The Multifunctional Strength Machine was split into four machines. An owner keeps exactly
    // what he paid for and had: the Leg Curl Machine costs the same and does the same.
    // The calendar moved for international football (docs/international-football-spec.md). Up to
    // week 6 both calendars are identical, so only a season already past that point keeps the old
    // one until it ends (see LEGACY_CALENDAR in league.js; the flag lives on the season's league).
    // Five nationalities took their official spelling for international football; players keep
    // their flag emoji (same flag). Then international football is brought up to the current week
    // silently (Internationals.sync: nothing for a season before 2026-27, never a past season's
    // competitions, no notifications for the weeks caught up).
    NATIONALITY_RENAMES: { 'Turkey': 'Türkiye', 'Czech Republic': 'Czechia', 'Ireland': 'Republic of Ireland', 'Bosnia': 'Bosnia and Herzegovina', 'DRC': 'DR Congo' },
    _migrateInternationals() {
        const R = this.NATIONALITY_RENAMES;
        (this.players || []).forEach(p => { if (p && R[p.nationality] && !(typeof NAMES_DATABASE !== 'undefined' && NAMES_DATABASE[p.nationality])) p.nationality = R[p.nationality]; });
        if (typeof Internationals !== 'undefined') {
            try { Internationals.sync({ silent: true }); }
            catch (e) { if (typeof console !== 'undefined') console.error('[international] migration', e); }
        }
    },
    // The Americas (CONMEBOL + CONCACAF competitions, friendlies, reputation drift). Internationals.sync
    // notices the missing Americas state and plays the current season's passed weeks silently: no
    // past season, no backfilled friendlies, no mail.
    _migrateAmericas() {
        if (typeof Internationals === 'undefined' || !this.intl) return;
        try { Internationals.sync({ silent: true }); }
        catch (e) { if (typeof console !== 'undefined') console.error('[international] Americas migration', e); }
    },
    _migrateCalendarV2() {
        if (this.league && this.week >= 7 && this.week <= 47) this.league.legacyCalendar = true;
    },
    // Ageing was regrouped (Dec 2026, players.js AGEING): strikers now peak and fade with the
    // centre-backs and central midfielders, the attacking midfielder sits between them and the wide
    // players, and the retirement age depends on the position, with a real spread around it.
    // A player keeps his own roll where it still fits: a striker's peak and decline move two years
    // later, an attacking midfielder's one. The retirement age is drawn again for his position,
    // except for a player who has already announced his last season or has already played on past it.
    // Runs before the background squads are rebuilt, so on a current save it only meets the players
    // the game tracks; an old save that still carries whole squads gets them all.
    _migrateAgeing() {
        if (typeof PlayerGen === 'undefined' || !PlayerGen.retireAgeFor) return;
        (this.players || []).forEach(p => {
            if (!p || p.archived) return;
            const shift = p.position === 'ST' ? 2 : p.position === 'CAM' ? 1 : 0;
            if (shift && p.peakAge != null) {
                p.peakAge += shift;
                if (p.declineAge != null) p.declineAge = Math.min(37, p.declineAge + shift);
            }
            if (p.retireAge != null && !p.retiringThisSeason && !(p.retireDelays > 0)) p.retireAge = PlayerGen.retireAgeFor(p.position);
        });
    },
    _migrateStrengthMachine() {
        const st = this.agency && this.agency.facilities;
        if (!st || !st.items) return;
        const had = st.items.some(it => it.id === 'strength_machine');
        st.items = st.items.filter(it => it.id !== 'strength_machine');
        if (had && !st.items.some(it => it.id === 'leg_curl')) st.items.push({ id: 'leg_curl', expiresWeek: null });
    },
    _migrateScoutAges() {
        const now = this.absWeek();
        ((this.agency && this.agency.scouts) || []).forEach(s => {
            if (!s) return;
            if (s.age == null) s.age = Scouts._offerAge(s.quality);
            if (s.birthWeek == null) s.birthWeek = 1 + Math.floor(Rng.next() * 52);
            if (s.hireQuality == null) s.hireQuality = s.quality;
            // one anchor point, so the History graph has something to draw from day one
            if (!s.history || !s.history.ability) s.history = { ability: [{ t: now, value: s.quality }] };
        });
    },
    _migrateMoraleFields() {
        const aw = this.absWeek();
        (this.players || []).forEach(p => {
            if (!p.morale) p.morale = { club: 70, time: 70, wage: 70, agent: 70 };
            if (p.moraleCase === undefined) p.moraleCase = null;
            if (!p._badStreak) p._badStreak = { club: 0, time: 0, wage: 0, agent: 0 };
            if (p._playStreak == null) p._playStreak = 0;
            if (p._benchStreak == null) p._benchStreak = 0;
            if (p._lastAgentActionAbs == null) p._lastAgentActionAbs = aw;
            if (p._neglectWarned == null) p._neglectWarned = false;
            if (!p._moraleHist) p._moraleHist = [{ club: p.morale.club, time: p.morale.time, wage: p.morale.wage, agent: p.morale.agent }];
            if (!p._giftLog) p._giftLog = { small: null, medium: null, large: null, lastAny: null };
        });
    },
    // native-dialog version, kept for the old desktop UI's plain reset button
    async reset() {
        if (!confirm('Reset the game? All progress will be lost.')) return;
        await this.hardReset();
    },
    // no confirmation of its own — the caller (e.g. the mobile UI's "Reset save"
    // bottom sheet) is expected to have already confirmed with the player
    async hardReset() {
        await Storage.deleteSave();
        location.reload();
    }
};
