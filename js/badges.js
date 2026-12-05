// ============================================================
//  Badges: the all-time collection behind the start screen.
//
//  Three kinds of collectable, each recorded per save AND in a device-wide ledger (AchLedger,
//  ui/js/prefs.js) so every save on the phone adds to one collection:
//    lr:<div>:<record>   a league record broken (js/league-records.js)
//    t:<compId>          a title won by a client (league, cup, European, international)
//    ach:<id>            a milestone achievement (js/achievements.js)
//  A country's BADGE (resources/Rewards/<code>.png) is unlocked when the ledger holds every league
//  record and every title of that country: all its divisions and its cups.
//
//  Within a save only that save counts (GameState.leagueRecords, GameState.titlesWon, the
//  achievements); the ledger is what any save contributed. It only ever grows.
//
//  A save stops feeding the ledger once the in-game editor is switched on (GameState.editorUsed):
//  its own achievements and records still unlock and pay out, but nothing new reaches the all-time
//  collection. Whatever it added before stays. A save started on a customization database that
//  changes play (club reputations, divisions, created countries) never feeds it
//  (GameState.customStart); one that only renames, recolours or adds logos does. The walkthrough's
//  demo save never feeds it.
// ============================================================
const Badges = {
    // the nine badges: one per featured country (code = the image name in resources/Rewards)
    COUNTRIES: [['EN', 'England'], ['DE', 'Germany'], ['ES', 'Spain'], ['IT', 'Italy'], ['FR', 'France'],
        ['NL', 'Netherlands'], ['PT', 'Portugal'], ['BE', 'Belgium'], ['CH', 'Switzerland']],
    // each country's cup competitions (COMPETITIONS ids; the national cup first)
    CUPS: {
        Netherlands: ['BEKER', 'KBEK'], England: ['FACUP', 'LLC'], Germany: ['DFB', 'LPOKAL'], Spain: ['CDR', 'CFED'],
        Switzerland: ['SCHWCUP', 'CUPABASS', 'LICHCUP'], Italy: ['COPPA', 'COPPACOMP'], Portugal: ['TACAPT', 'SEGTACA'],
        Belgium: ['BELCUP', 'NOTRECOUPE'], France: ['COUPEFR', 'COUPENAT'],
    },
    EURO: ['UCL', 'UEL', 'UECL'],
    INTL: ['INTL_WC', 'INTL_EURO', 'INTL_COPA', 'INTL_AFCON', 'INTL_AC', 'INTL_GOLD', 'INTL_ONC',
        'INTL_NL', 'INTL_CNL', 'INTL_ANL', 'INTL_AFCNL', 'INTL_FINALISSIMA'],

    country(code) { const c = this.COUNTRIES.find(x => x[0] === code); return c ? c[1] : null; },
    // every title a country offers: its league divisions top to bottom, then its cups
    titlesOf(country) {
        const divs = (typeof COUNTRY_DIVS !== 'undefined' && COUNTRY_DIVS[country]) || [];
        return divs.concat(this.CUPS[country] || []);
    },
    // every league record a country offers ("<div>:<key>")
    recordsOf(country) {
        if (typeof LeagueRecords === 'undefined') return [];
        const divs = (typeof COUNTRY_DIVS !== 'undefined' && COUNTRY_DIVS[country]) || [];
        return divs.filter(d => LeagueRecords.has(d)).flatMap(d => LeagueRecords.order().map(k => LeagueRecords.id(d, k)));
    },

    // ---- per save: the titles your clients won ----
    titles() { return GameState.titlesWon || (GameState.titlesWon = {}); },
    // re-read every client's honours (a former client only up to the day he left, as the milestones do)
    // and keep any title not seen before. Grows only, so a retired client's titles stay.
    refreshTitles() {
        const T = this.titles(), added = [];
        const add = (compId, year, p) => { if (compId && !T[compId]) { T[compId] = { year, pid: p.id, name: p.name }; added.push(compId); } };
        (GameState.players || []).forEach(p => {
            if (!p || !p.everClient) return;
            const r = (typeof Achievements !== 'undefined' && Achievements._record) ? Achievements._record(p)
                : { trophies: p.trophies || [], intlTrophies: p.intlTrophies || [] };
            (r.trophies || []).forEach(t => add(t.compId, t.year, p));
            (r.intlTrophies || []).forEach(t => add(t.comp, t.year, p));
        });
        return added;
    },

    // ---- the all-time ledger ----
    // false for the walkthrough's demo save, a save that switched the editor on, and a save on a
    // database that changes play (stored at the start, and re-checked whenever the database is applied)
    eligible() { return !GameState.demoMode && !GameState.editorUsed && !GameState.customStart && !this._dbAlters; },
    _dbAlters: false,   // set by Clubs.applyDatabase, cleared by Clubs.init
    // does a customization database change how the game plays? Names, short names, colours, logos,
    // competition names and record holders do not; reputations, divisions and created countries do.
    dbAltersPlay(db) {
        if (!db) return false;
        if (db.countries && Object.keys(db.countries).length) return true;
        return Object.values(db.overrides || {}).some(ov => ov && (ov.reputation != null || !!ov.division));
    },
    // the weekly pass (Sim.advanceWeek) and on load: record new titles, then feed the ledger
    refresh() {
        if (GameState.demoMode) return;
        this.refreshTitles();
        this.syncLedger();
    },
    syncLedger() {
        if (!this.eligible() || typeof AchLedger === 'undefined') return 0;
        const ids = [];
        if (typeof LeagueRecords !== 'undefined') Object.keys(LeagueRecords.state().broken).forEach(id => ids.push('lr:' + id));
        Object.keys(this.titles()).forEach(id => ids.push('t:' + id));
        if (typeof Achievements !== 'undefined') Object.keys(Achievements.state().unlocked || {}).forEach(id => ids.push('ach:' + id));
        return AchLedger.addAll(ids, GameState.agency && GameState.agency.name);
    },
    // switch the in-game editor on for this save (after the player confirmed the warning)
    useEditor() {
        if (GameState.editorUsed) return;
        this.syncLedger();   // everything earned so far still goes in
        GameState.editorUsed = { year: GameState.seasonStartYear, week: GameState.week };
    },

    // ---- progress from the ledger (start screen) ----
    _has(L, id) { return !!L[id]; },
    progress(code, ledger) {
        const L = ledger || (typeof AchLedger !== 'undefined' ? AchLedger.all() : {});
        const country = this.country(code);
        const recs = this.recordsOf(country), titles = this.titlesOf(country);
        const r = recs.filter(id => this._has(L, 'lr:' + id)).length, t = titles.filter(id => this._has(L, 't:' + id)).length;
        const total = recs.length + titles.length;
        return { code, country, records: { have: r, total: recs.length }, titles: { have: t, total: titles.length },
            have: r + t, total, done: total > 0 && r + t === total };
    },
    all(ledger) { return this.COUNTRIES.map(([code]) => this.progress(code, ledger)); },
    // the European and international titles: collected, but part of no badge (for now)
    extra(group, ledger) {
        const L = ledger || (typeof AchLedger !== 'undefined' ? AchLedger.all() : {});
        const ids = group === 'europe' ? this.EURO : this.INTL;
        return { ids, have: ids.filter(id => this._has(L, 't:' + id)).length, total: ids.length };
    },
    // everything at once, for the summary line
    totals(ledger) {
        const L = ledger || (typeof AchLedger !== 'undefined' ? AchLedger.all() : {});
        const recs = typeof LeagueRecords !== 'undefined' ? LeagueRecords.divisions().flatMap(d => LeagueRecords.order().map(k => LeagueRecords.id(d, k))) : [];
        const titles = this.COUNTRIES.flatMap(([, c]) => this.titlesOf(c)).concat(this.EURO, this.INTL);
        const defs = (typeof Achievements !== 'undefined' && Achievements._buildDefs) ? Achievements._buildDefs() : [];
        return {
            badges: this.unlocked(L).length, badgesTotal: this.COUNTRIES.length,
            records: recs.filter(id => this._has(L, 'lr:' + id)).length, recordsTotal: recs.length,
            titles: titles.filter(id => this._has(L, 't:' + id)).length, titlesTotal: titles.length,
            milestones: defs.filter(d => this._has(L, 'ach:' + d.id)).length, milestonesTotal: defs.length,
        };
    },
    unlocked(ledger) { return this.all(ledger).filter(p => p.done).map(p => p.code); },
};

if (typeof module !== 'undefined' && module.exports) module.exports = { Badges };
