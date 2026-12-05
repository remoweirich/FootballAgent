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
// ============================================================
const LeagueRecords = {
    REWARD: 1,   // reputation per broken record (overflow past the limit -> Prestige)
    SEASON_KEYS: { goalsSeason: 'goals', assistsSeason: 'assists', csSeason: 'cs' },
    data() { return (typeof LEAGUE_RECORDS_DATA !== 'undefined') ? LEAGUE_RECORDS_DATA : {}; },
    order() { return (typeof LEAGUE_RECORDS_ORDER !== 'undefined') ? LEAGUE_RECORDS_ORDER : []; },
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
        const t = { apps: 0, goals: 0, assists: 0, cs: 0, goalsSeason: 0, assistsSeason: 0, csSeason: 0, titles: 0, seasonYear: {} };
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

    // the client closest to (or holding) each record in a division: { key: { p, v } }
    best(div) {
        const out = {};
        if (!this.has(div) || typeof Agency === 'undefined') return out;
        Agency.clients().forEach(p => {
            const t = this.tally(p, div);
            this.order().forEach(k => {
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
        if (clients.length) {
            Object.keys(D).forEach(div => {
                clients.forEach(p => {
                    const t = this.tally(p, div);
                    this.order().forEach(k => {
                        const id = this.id(div, k), br = s.broken[id];
                        const cur = br ? br.v : D[div][k], v = t[k] || 0;
                        if (v <= cur) return;
                        const year = (k in this.SEASON_KEYS) ? (t.seasonYear[k] || GameState.seasonStartYear) : GameState.seasonStartYear;
                        s.broken[id] = { pid: p.id, name: p.name, v, year, week: GameState.week, first: br ? br.first : { pid: p.id, year: GameState.seasonStartYear } };
                        if (!br || br.pid !== p.id) newly.push({ div, key: k, id, p, v, target: cur, first: !br });
                    });
                });
            });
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
        const s = this.state(), keys = this.order();
        const ids = div ? keys.map(k => this.id(div, k)) : this.divisions().flatMap(d => keys.map(k => this.id(d, k)));
        return { total: ids.length, broken: ids.filter(id => s.broken[id]).length, claimable: ids.filter(id => s.broken[id] && !s.collected[id]).length };
    },
    // nowhere for the reward to go (reputation at its limit, Prestige full): keep it waiting rather than lose it
    prestigeFull() {
        if (typeof Agency === 'undefined' || !GameState.agency) return false;
        const room = Math.max(0, Agency.repLimit() - (GameState.agency.reputation || 0));
        return room + 1e-9 < this.REWARD && Agency.prestige() + (this.REWARD - room) > Agency.PRESTIGE_CAP + 1e-9;
    },
    collect(div, key) {
        const s = this.state(), id = this.id(div, key);
        if (!s.broken[id] || s.collected[id]) return { ok: false };
        if (this.prestigeFull()) return { ok: false, full: true };
        Agency.bumpRep(this.REWARD, 'record');
        s.collected[id] = true;
        return { ok: true, reward: this.REWARD };
    },

    // the weekly heads-up: one news line and one mail per record that changed hands
    announce(newly, events) {
        newly.forEach(n => {
            const vars = { name: n.p.name, league: (typeof compName === 'function' ? compName(n.div) : n.div),
                rec: I18n.t('lr.type.' + n.key), v: n.v, target: n.target };
            if (events) events.push({ type: 'info', text: I18n.t(n.first ? 'lr.event' : 'lr.eventNew', vars) });
            GameState.addMail({ kind: 'news', cat: 'general', subject: I18n.t('lr.mailSubj', vars), body: I18n.t(n.first ? 'lr.mailBody' : 'lr.mailBodyNew', vars), ttl: 8 });
        });
    },

    // the device-wide ledger lives in js/badges.js (records, titles and milestones together)
    syncLedger() { if (typeof Badges !== 'undefined') Badges.syncLedger(); },
};

if (typeof module !== 'undefined' && module.exports) module.exports = { LeagueRecords };
