// ============================================================
//  League records: the real-life records of each league (js/league-records-data.js, generated from
//  league_records.xlsx) for your clients to break. Shown in the league's Achievements tab.
//
//  - A record is BROKEN when a client goes past it (strictly more) while he is your client. The
//    check runs every week (Sim.advanceWeek) over current clients only, so it falls on the matchday
//    it happens, mid-season included. What a player did for another agent never earns you anything,
//    and a former client's mark stays where he left it.
//  - The record is the record: once broken, the client's number IS the record. He keeps pushing it
//    up while he plays on, and another client who goes past it becomes the new holder.
//  - Career records (apps, goals, assists, clean sheets, titles) add up the player's whole career in
//    that division in this save. Season records take his best season there in this save, past
//    seasons included, so the current one can still fall mid-season.
//  - Each record pays +1 reputation ONCE, the first time it falls (taking it from another client pays
//    nothing more). Like a trophy, whatever would pass the reputation limit becomes Prestige
//    (Agency.bumpRep, source 'record'). It is collected by hand in the tab: an uncollected record pays
//    nothing, and while reputation is at its limit AND Prestige is full it waits rather than be lost.
//  - Holder names are real people, so none ship. A names pack (Settings > Import names) can add them
//    as "record:<division>:<record>" entries: GameState.recordHolders, or a database's `records`.
//  - Per save: GameState.leagueRecords. Across saves: the device-wide ledger (js/badges.js).
//  - The same records exist for the international tournaments and the UEFA club competitions
//    (js/intl-records-data.js, from international_records.xlsx): a "division" id is then a
//    competition id (INTL_WC, UCL, ...). A national-team competition reads the player's international
//    record (p.intlStats, p.intlTrophies; its season records = one edition, which the game files
//    under one season); a club competition his club seasons, like a league.
//  - And every national team has its own (js/nt-records-data.js, from national_team_records.xlsx):
//    division id NT_<nation id> (NT_ger), with its own eight keys (NT_RECORDS_ORDER: caps, goals,
//    assists, titles, and the goals and assists at the World Cup and at the confederation's own
//    final tournament). Only a client who plays for that nation counts (nationFor); caps, goals and
//    assists add up every international match of this save, friendlies and qualifiers included, never
//    the estimate of his caps from before he was yours (_intlPrior). No single-season records. A real
//    value of 0 means nobody has done it yet: the first client to do it sets the record. keysOf(div)
//    gives a division's own keys; order() stays the league keys.
// ============================================================
const LeagueRecords = {
    REWARD: 1,   // reputation per broken record (overflow past the limit -> Prestige)
    SEASON_KEYS: { goalsSeason: 'goals', assistsSeason: 'assists', csSeason: 'cs' },
    // the leagues', the competitions' and the national teams' records, as one table (rebuilt only when
    // a source changes)
    data() {
        const L = typeof LEAGUE_RECORDS_DATA !== 'undefined' ? LEAGUE_RECORDS_DATA : null;
        const X = typeof INTL_RECORDS_DATA !== 'undefined' ? INTL_RECORDS_DATA : null;
        const N = typeof NT_RECORDS_DATA !== 'undefined' ? NT_RECORDS_DATA : null;
        const c = this._merged;
        if (c && c.L === L && c.X === X && c.N === N) return c.D;
        const D = Object.assign({}, L || {}, X || {}, N || {});
        this._merged = { L, X, N, D };
        return D;
    },
    _merged: null,
    // a national-team competition (its stats live on the player's international record)
    isIntl(div) { return /^INTL_/.test(div || ''); },
    // a national team's own records (NT_<nation id>), and that nation
    isNation(div) { return /^NT_/.test(div || ''); },
    nationOf(div) { return this.isNation(div) ? String(div).slice(3) : null; },
    // the national team a client's international record belongs to: the one he has played for, else
    // the one his nationality lets him play for. A player has one nationality in this game (a
    // "secondary" nationality is the background a generated player is drawn from, not a second
    // passport), so p.intlStats has no nation key: all of it is this nation's.
    nationFor(p) {
        if (!p) return null;
        if (p.intlNation) return p.intlNation;
        return (typeof Internationals !== 'undefined' && Internationals.nationOfPlayer) ? Internationals.nationOfPlayer(p) : null;
    },
    // each confederation's own final tournament: its goals and assists are the "continental cup" records
    CONT_CUP: { UEFA: 'INTL_EURO', CONMEBOL: 'INTL_COPA', CONCACAF: 'INTL_GOLD', AFC: 'INTL_AC', CAF: 'INTL_AFCON', OFC: 'INTL_ONC' },
    contCupOf(nid) {
        const n = typeof NATIONS_BY_ID !== 'undefined' ? NATIONS_BY_ID[nid] : null;
        return (n && this.CONT_CUP[n.confederation]) || null;
    },
    // a division's display name: the nation for a national team, the competition otherwise
    divName(div) {
        if (this.isNation(div)) {
            const nid = this.nationOf(div);
            return (typeof Internationals !== 'undefined' && Internationals.name) ? Internationals.name(nid) : nid;
        }
        return typeof compName === 'function' ? compName(div) : div;
    },
    // a league division, as opposed to a cup-style competition (records of the international file)
    isLeague(div) { return typeof LEAGUE_RECORDS_DATA !== 'undefined' && !!LEAGUE_RECORDS_DATA[div]; },
    // the record's name: "League titles" for a league, "Titles" for a competition; a tournament's
    // season record is "in one tournament"
    typeKey(div, k) {
        if (k === 'titles') return this.isLeague(div) ? 'lr.type.titles' : 'lr.type.titlesComp';
        if (this.isIntl(div) && k in this.SEASON_KEYS) return 'lr.type.' + k.replace('Season', 'Edition');
        return 'lr.type.' + k;
    },
    // what fills a record name: a national team's World Cup and continental cup records name the
    // tournament ({comp}), which keeps the game's generic names (and a names pack's real ones)
    typeVars(div, k) {
        if (!this.isNation(div)) return null;
        const comp = k === 'wcGoals' || k === 'wcAssists' ? 'INTL_WC' : k === 'contGoals' || k === 'contAssists' ? this.contCupOf(this.nationOf(div)) : null;
        return comp ? { comp: typeof compName === 'function' ? compName(comp) : comp } : null;
    },
    // the record's name as a sentence part ("Goals in one tournament", "World Nations Cup goals")
    typeLabel(div, k) { return I18n.t(this.typeKey(div, k), this.typeVars(div, k) || undefined); },
    // the label of a row under its group heading ("All-time" / "In one season" / a tournament): the bare stat
    rowKey(div, k) {
        if (k === 'titles') return this.typeKey(div, k);
        if (k === 'wcGoals' || k === 'contGoals') return 'lr.type.goals';
        if (k === 'wcAssists' || k === 'contAssists') return 'lr.type.assists';
        return 'lr.type.' + (this.SEASON_KEYS[k] || k);
    },
    // the heading of the single-season group: one season, or one edition of a tournament
    seasonGroupKey(div) { return this.isIntl(div) ? 'lr.grp.edition' : 'lr.grp.season'; },
    // how a division's records are grouped on screen: [{ id, label, keys }] (keys present only)
    groups(div) {
        const D = this.data()[div] || {}, keep = keys => keys.filter(k => k in D);
        const comp = id => typeof compName === 'function' ? compName(id) : id;
        let G;
        if (this.isNation(div)) {
            const cup = this.contCupOf(this.nationOf(div));
            G = [{ id: 'allTime', label: I18n.t('lr.grp.allTime'), keys: ['caps', 'goals', 'assists', 'titles'] },
                { id: 'wc', label: comp('INTL_WC'), keys: ['wcGoals', 'wcAssists'] },
                { id: 'cont', label: cup ? comp(cup) : '', keys: ['contGoals', 'contAssists'] }];
        } else {
            G = [{ id: 'allTime', label: I18n.t('lr.grp.allTime'), keys: ['apps', 'goals', 'assists', 'cs', 'titles'] },
                { id: 'season', label: I18n.t(this.seasonGroupKey(div)), keys: ['goalsSeason', 'assistsSeason', 'csSeason'] }];
        }
        return G.map(g => Object.assign(g, { keys: keep(g.keys) })).filter(g => g.keys.length);
    },
    order() { return (typeof LEAGUE_RECORDS_ORDER !== 'undefined') ? LEAGUE_RECORDS_ORDER : []; },
    // the record keys of one division, in order: a national team's own eight, the league keys for the
    // rest; only those the division really has (a gap in the national team workbook is left out)
    keysOf(div) {
        const base = this.isNation(div) ? ((typeof NT_RECORDS_ORDER !== 'undefined') ? NT_RECORDS_ORDER : []) : this.order();
        const D = this.data()[div];
        return D ? base.filter(k => k in D) : base;
    },
    has(div) { return !!this.data()[div]; },
    divisions() { return Object.keys(this.data()); },
    id(div, key) { return div + ':' + key; },

    state() {
        if (!GameState.leagueRecords) GameState.leagueRecords = { broken: {}, collected: {} };
        const s = GameState.leagueRecords;
        if (!s.broken) s.broken = {};
        if (!s.collected) s.collected = {};
        return s;
    },

    // a client's numbers in one division: career totals over every season of this save (senior
    // stints only; a loan counts where he played), his best single season, and his titles there.
    // `seasonYear` says which season each season number comes from.
    tally(p, div) {
        if (this.isNation(div)) return this._tallyNation(p, this.nationOf(div));
        const t = { apps: 0, goals: 0, assists: 0, cs: 0, goalsSeason: 0, assistsSeason: 0, csSeason: 0, titles: 0, seasonYear: {} };
        if (this.isIntl(div)) return this._tallyIntl(p, div, t);
        Object.keys(p.stats || {}).forEach(y => {
            const yr = { goals: 0, assists: 0, cs: 0 };   // one season can hold two stints in the same league
            Object.values(p.stats[y] || {}).forEach(st => {
                if (!st || st.youth || !st.comps) return;
                const c = st.comps[div]; if (!c) return;
                t.apps += c.apps || 0; t.goals += c.goals || 0; t.assists += c.assists || 0; t.cs += c.cs || 0;
                yr.goals += c.goals || 0; yr.assists += c.assists || 0; yr.cs += c.cs || 0;
            });
            Object.entries(this.SEASON_KEYS).forEach(([k, base]) => {
                if (yr[base] > t[k]) { t[k] = yr[base]; t.seasonYear[k] = +y; }
            });
        });
        (p.trophies || []).forEach(tr => { if (tr && tr.compId === div) t.titles++; });
        return t;
    },
    // a national-team competition: p.intlStats { season: { comp: {apps, goals, ...} } } (one edition of
    // a tournament sits in one season) and his titles in it (p.intlTrophies)
    _tallyIntl(p, div, t) {
        Object.keys(p.intlStats || {}).forEach(y => {
            const c = p.intlStats[y] && p.intlStats[y][div]; if (!c) return;
            t.apps += c.apps || 0; t.goals += c.goals || 0; t.assists += c.assists || 0; t.cs += c.cs || 0;
            Object.entries(this.SEASON_KEYS).forEach(([k, base]) => {
                if ((c[base] || 0) > t[k]) { t[k] = c[base] || 0; t.seasonYear[k] = +y; }
            });
        });
        (p.intlTrophies || []).forEach(tr => { if (tr && tr.comp === div) t.titles++; });
        return t;
    },
    // a national team: his whole international record in this save, if it is this nation's (zeros
    // otherwise). Caps, goals and assists: every competition, friendlies and qualifiers included (real
    // caps count them). World Cup: the finals only (INTL_WC, not its qualifiers or play-offs).
    // Continental cup: his confederation's final tournament only (no qualifiers, no Nations League).
    // Titles: every international title he won with this nation.
    _tallyNation(p, nid) {
        const t = { caps: 0, goals: 0, assists: 0, titles: 0, wcGoals: 0, wcAssists: 0, contGoals: 0, contAssists: 0, seasonYear: {} };
        if (!p || !nid || this.nationFor(p) !== nid) return t;
        const cup = this.contCupOf(nid);
        Object.keys(p.intlStats || {}).forEach(y => {
            Object.entries(p.intlStats[y] || {}).forEach(([comp, c]) => {
                if (!c) return;
                t.caps += c.apps || 0; t.goals += c.goals || 0; t.assists += c.assists || 0;
                if (comp === 'INTL_WC') { t.wcGoals += c.goals || 0; t.wcAssists += c.assists || 0; }
                if (cup && comp === cup) { t.contGoals += c.goals || 0; t.contAssists += c.assists || 0; }
            });
        });
        (p.intlTrophies || []).forEach(tr => { if (tr && tr.nation === nid) t.titles++; });
        return t;
    },

    // the record as it stands in this save: the real one until a client breaks it, then his
    record(div, key) {
        const D = this.data()[div]; if (!D || !(key in D)) return null;
        const br = this.state().broken[this.id(div, key)];
        if (br) return { v: br.v, name: br.name, pid: br.pid, year: br.year, client: true, real: D[key] };
        return { v: D[key], name: this.holderName(div, key), client: false, real: D[key] };
    },
    // a real holder's name from an imported names pack (none ship with the game)
    holderName(div, key) {
        const id = this.id(div, key);
        const own = GameState.recordHolders && GameState.recordHolders[id];
        if (own) return own;
        const db = !GameState.genericIdentity && this._dbHolders;
        return (db && db[id]) || null;
    },
    _dbHolders: null,   // set by Clubs.applyDatabase from a database's `records`
    setRecordHolder(id, name) {
        const [div, key] = String(id || '').split(':');
        if (!this.has(div) || !(key in this.data()[div]) || !name) return false;
        (GameState.recordHolders || (GameState.recordHolders = {}))[id] = String(name).slice(0, 200);
        return true;
    },

    // the clients a division's records can concern: for a national team only the ones who play for it
    _clientsFor(div, clients) {
        if (!this.isNation(div)) return clients;
        const nid = this.nationOf(div);
        return clients.filter(p => this.nationFor(p) === nid);
    },
    // the client closest to (or holding) each record in a division: { key: { p, v } }
    best(div) {
        const out = {};
        if (!this.has(div) || typeof Agency === 'undefined') return out;
        const keys = this.keysOf(div);
        this._clientsFor(div, Agency.clients()).forEach(p => {
            const t = this.tally(p, div);
            keys.forEach(k => {
                const v = t[k] || 0;
                if (v > 0 && (!out[k] || v > out[k].v)) out[k] = { p, v };
            });
        });
        return out;
    },

    // re-check every record against the current clients. Returns the records that changed hands this
    // week (first breaks and new holders); a holder simply adding to his own record is not news.
    refresh() {
        const s = this.state(), newly = [], D = this.data();
        if (typeof Agency === 'undefined') return newly;
        const clients = Agency.clients();
        const check = (div, p) => {
            const t = this.tally(p, div);
            this.keysOf(div).forEach(k => {
                const id = this.id(div, k), br = s.broken[id];
                const cur = br ? br.v : D[div][k], v = t[k] || 0;
                if (v <= cur) return;
                const year = (k in this.SEASON_KEYS) ? (t.seasonYear[k] || GameState.seasonStartYear) : GameState.seasonStartYear;
                s.broken[id] = { pid: p.id, name: p.name, v, year, week: GameState.week, first: br ? br.first : { pid: p.id, year: GameState.seasonStartYear } };
                if (!br || br.pid !== p.id) newly.push({ div, key: k, id, p, v, target: cur, first: !br });
            });
        };
        if (clients.length) {
            // the leagues and the competitions: every client against every one
            Object.keys(D).forEach(div => { if (!this.isNation(div)) clients.forEach(p => check(div, p)); });
            // the national teams: each client against his own nation only (218 x every client would be
            // a needless weekly cost, and nobody else's international record can count)
            clients.forEach(p => { const nid = this.nationFor(p), div = nid ? 'NT_' + nid : null; if (div && D[div]) check(div, p); });
        }
        this.syncLedger();
        return newly;
    },

    isBroken(div, key) { return !!this.state().broken[this.id(div, key)]; },
    isCollected(div, key) { return !!this.state().collected[this.id(div, key)]; },
    claimable(div) {
        const s = this.state();
        return Object.keys(s.broken).filter(id => !s.collected[id] && (!div || id.split(':')[0] === div) && this.data()[id.split(':')[0]]);
    },
    counts(div) {
        const s = this.state();
        const ids = div ? this.keysOf(div).map(k => this.id(div, k)) : this.divisions().flatMap(d => this.keysOf(d).map(k => this.id(d, k)));
        return { total: ids.length, broken: ids.filter(id => s.broken[id]).length, claimable: ids.filter(id => s.broken[id] && !s.collected[id]).length };
    },
    // Nowhere at all for the reward to go: reputation at its limit AND Prestige at 5.0 (as shown, to two
    // decimals). With any room left in either, a claim simply fills it up.
    prestigeFull() {
        if (typeof Agency === 'undefined' || !GameState.agency) return false;
        return (GameState.agency.reputation || 0) > Agency.repLimit() - 0.005 && Agency.prestige() > Agency.PRESTIGE_CAP - 0.005;
    },
    // waste: claim it although the reward is lost (the player was warned, LeaguesScreen.collectRecord)
    collect(div, key, waste) {
        const s = this.state(), id = this.id(div, key);
        if (!s.broken[id] || s.collected[id]) return { ok: false };
        const full = this.prestigeFull();
        if (full && !waste) return { ok: false, full: true };
        if (!full) Agency.bumpRep(this.REWARD, 'record');
        s.collected[id] = true;
        return { ok: true, reward: full ? 0 : this.REWARD };
    },

    // the weekly heads-up: one news line and one mail per record that changed hands
    announce(newly, events) {
        newly.forEach(n => {
            const vars = { name: n.p.name, league: this.divName(n.div), rec: this.typeLabel(n.div, n.key), v: n.v, target: n.target };
            // a national team gets its own lines: the league ones put an article in front of the name
            // ("the record of the {league}"), which no country name takes in every language
            const nat = this.isNation(n.div), sfx = nat ? 'Nat' : '';
            const first = nat ? 'lr.mailBodyNat' : this.isLeague(n.div) ? 'lr.mailBody' : 'lr.mailBodyComp';
            const mail = { kind: 'news', cat: 'general', subject: I18n.t('lr.mailSubj', vars), body: I18n.t(n.first ? first : 'lr.mailBodyNew' + sfx, vars), ttl: 8 };
            // he may have broken it in a final you have not watched yet: then it waits until you have
            if (typeof Attend !== 'undefined' && Attend.holdMail(mail, n.p.id)) return;
            if (events) events.push({ type: 'info', text: I18n.t((n.first ? 'lr.event' : 'lr.eventNew') + sfx, vars) });
            GameState.addMail(mail);
        });
    },

    // the device-wide ledger lives in js/badges.js (records, titles and milestones together)
    syncLedger() { if (typeof Badges !== 'undefined') Badges.syncLedger(); },
};

if (typeof module !== 'undefined' && module.exports) module.exports = { LeagueRecords };
