// ============================================================
//  Agency — negotiations (multi-step), clients, money, deals
// ============================================================
// Rough country centroids (lat, lon) for the leagues the game simulates — used to weight where
// loan interest comes from: mostly domestic, some from neighbours, rarely from a distant league.
const LOAN_COUNTRY_COORD = {
    England: [52.5, -1.5], Netherlands: [52.2, 5.3], Belgium: [50.6, 4.5], Germany: [51.0, 10.0],
    France: [46.6, 2.4], Switzerland: [46.8, 8.2], Italy: [43.0, 12.5], Spain: [40.2, -3.7], Portugal: [39.5, -8.0]
};
function loanCountryDist(a, b) {
    const A = LOAN_COUNTRY_COORD[a], B = LOAN_COUNTRY_COORD[b];
    if (!A || !B) return 14;   // unknown country -> treat as far away
    return Math.hypot(A[0] - B[0], A[1] - B[1]);
}
// ---- Negotiation dynamics (Phase 2 overhaul, see docs/negotiation-overhaul-spec.md) ----
// The keystone: wage and agent fee draw from ONE implicit budget, so a fatter fee visibly
// costs the player wage (which then erodes his morale on its own). Patience is a threat meter
// seeded by the relationship: each round the club has to push back it loses a little, and at
// 100 it walks. All values are calibration knobs to be tuned in playtest.
const NEGO = {
    FEE_TO_WAGE: 1.0,   // €1 of amortized annual fee costs ~€1 of annual wage room
    THREAT_BASE: 8,     // patience lost per haggling round at a neutral relationship
    THREAT_MAX: 100,    // at 100 the club walks away from the table
    ROUND_CAP: 8,       // hard safety net so nothing can loop forever
    WALKOUT_REL: -20,   // relationship hit when a club walks
    BAND_MED: 40, BAND_HIGH: 75,   // threat thresholds for the tension cue / final-offer tone
};
const Agency = {
    NEGO,
    init() {
        const relationships = {};
        Clubs.allClubs.forEach(c => {
            let base = 72 - (c.reputation - 38) * 0.5;
            relationships[c.id] = Math.round(Math.max(48, Math.min(75, base)));
        });
        GameState.agency = {
            name: 'Your Agency', agentName: '', reputation: 12, balance: 3000,
            homeCountry: GameState.homeCountry || 'Netherlands',
            scouts: [], relationships,
            intlLicenceUntil: null,   // absWeek until which an International Scouting Licence is valid
            intlSuspendedUntil: null, // absWeek until which scouting abroad is suspended (licence-lapse penalty)
            upgrades: { officeIndex: 0, vehicleIndex: -1, propertyIndex: -1 },
            facilities: { items: [], physios: 0, trainers: 0 },
            ledger: {}, ledgerLast: {}, ledgerAll: {}, ledgerSeason: GameState.seasonStartYear
        };
    },
    INTL_LICENCE_COST: 20000,   // the 1-season fee; also the reference for lapse fines (see Sim._scoutLicence)
    // buy/renew options: { weeks, cost, label }. Longer terms are a little cheaper per season.
    INTL_LICENCE_OPTIONS: [
        { weeks: 52, cost: 20000, label: '1 season' },
        { weeks: 104, cost: 37500, label: '2 seasons' },
        { weeks: 156, cost: 52500, label: '3 seasons' },
    ],
    hasIntlLicence() { const a = GameState.agency; return !!(a && a.intlLicenceUntil != null && GameState.absWeek() < a.intlLicenceUntil); },
    intlLicenceWeeksLeft() { const a = GameState.agency; return (a && a.intlLicenceUntil != null) ? Math.max(0, a.intlLicenceUntil - GameState.absWeek()) : 0; },
    // international scouting can be suspended for a year after repeatedly ignoring a lapsed licence
    intlSuspended() { const a = GameState.agency; return !!(a && a.intlSuspendedUntil != null && GameState.absWeek() < a.intlSuspendedUntil); },
    intlSuspendWeeksLeft() { const a = GameState.agency; return (a && a.intlSuspendedUntil != null) ? Math.max(0, a.intlSuspendedUntil - GameState.absWeek()) : 0; },
    buyIntlLicence(weeks) {
        const a = GameState.agency;
        if (this.intlSuspended()) return { ok: false, message: I18n.t('ag.lic.suspended', { n: this.intlSuspendWeeksLeft() }) };
        const opt = this.INTL_LICENCE_OPTIONS.find(o => o.weeks === weeks) || this.INTL_LICENCE_OPTIONS[0];
        if (a.balance < opt.cost) return { ok: false, message: I18n.t('ag.lic.cost', { amt: UI.money(opt.cost) }) };
        GameState.addFinance('International licence', -opt.cost);
        a.balance -= opt.cost;
        // extend from now, or from the current expiry if still valid
        const from = this.hasIntlLicence() ? a.intlLicenceUntil : GameState.absWeek();
        a.intlLicenceUntil = from + opt.weeks;
        GameState.addLog(I18n.t('ag.log.licence', { amt: UI.money(opt.cost), label: this.durLabel(opt.label) }), 'scout');
        return { ok: true, message: I18n.t('ag.lic.active', { label: this.durLabel(opt.label) }) };
    },
    data() { return GameState.agency; },
    clients() { return GameState.players.filter(p => p.agentId === 'me' && !p.archived); },
    isClient(p) { return p && p.agentId === 'me'; },
    capacity() { return 5 + Upgrades.playerBonus(); },
    repLimit() { return Upgrades.repLimit(); },
    // ================================================================= agency reputation: transfers
    // Full rules and reasoning: docs/reputation-design.md. Summary: the reward scales with the size
    // of the step, and every repeatable move that is not progress pays ~0 so nothing can be farmed.
    //
    // Bands are open-ended at both ends and tested with >= so there is never a gap between them.
    REP_BANDS: [
        { min: 31, gain: 6 },
        { min: 26, gain: 5 },
        { min: 21, gain: 4 },
        { min: 11, gain: 3 },
        { min: 4, gain: 1 },
        { min: -3, gain: 0.5 },      // sideways
        { min: -10, gain: 0.15 },
        { min: -Infinity, gain: 0.05 },
    ],
    REP_FREE_AGENT: 0.2,             // placing a client who had no club at all
    REP_DEST_86: 2, REP_DEST_76: 1,  // how big the new club is — only on a real step up
    REP_DEST_MIN_DELTA: 4,
    REP_FOREIGN: 0.1,                // crossing a border, away from home
    REP_FOREIGN_HOME: 0.05,          // ...and back to it, which is easier
    REP_TOPFIVE: 0.5,
    TOPFIVE_ELO: 1070,               // England 1090, DE/ES/IT 1080, FR 1070; everyone else 1000

    // Is this club in a top-five league — the FIRST division of a country strong enough to qualify?
    // Derived from LEAGUE_TIERS elo rather than a list of league names, so it survives rebalancing
    // and a country added through Customize qualifies on its own merit.
    isTopFiveClub(club) {
        if (!club || club.tier !== 1) return false;
        const t = (typeof LEAGUE_TIERS !== 'undefined') && LEAGUE_TIERS[club.country];
        return !!t && (t.elo || 0) >= this.TOPFIVE_ELO;
    },
    _homeCountry() {
        return (GameState.agency && GameState.agency.homeCountry) || GameState.homeCountry || null;
    },

    // What a completed move is worth, as a breakdown so it can be tested and explained.
    // `from` may be null (a free agent with no club); `lastFrom` is his remembered previous club,
    // used only to judge the border and top-five questions for such a placement.
    transferRepGain(from, to, player, lastFrom) {
        const parts = [];
        if (!to) return { total: 0, parts };
        const origin = from || lastFrom || null;   // for border / top-five purposes only

        if (from) {
            const d = (to.reputation || 0) - (from.reputation || 0);
            const band = this.REP_BANDS.find(b => d >= b.min);
            parts.push({ why: 'delta', d, gain: band.gain });
            // How big the new club is only counts on a genuine step up: without this, shuffling a
            // client between two elite clubs would pay +2.5 one way and +1.5 back, forever.
            if (d >= this.REP_DEST_MIN_DELTA) {
                if ((to.reputation || 0) >= 86) parts.push({ why: 'dest86', gain: this.REP_DEST_86 });
                else if ((to.reputation || 0) >= 76) parts.push({ why: 'dest76', gain: this.REP_DEST_76 });
            }
        } else {
            // no club at all: a flat fee, no band and no size bonus, but the border and top-five
            // questions still apply against the club he left
            parts.push({ why: 'freeAgent', gain: this.REP_FREE_AGENT });
        }

        // crossing a border. Coming home is easier, so it pays half.
        if (origin && origin.country && to.country && origin.country !== to.country) {
            const home = this._homeCountry();
            parts.push(to.country === home
                ? { why: 'foreignHome', gain: this.REP_FOREIGN_HOME }
                : { why: 'foreign', gain: this.REP_FOREIGN });
        }

        // first time this client is transferred INTO a top-five league. Needs both conditions:
        // the once-ever flag alone would wrongly pay a client signed while already at such a club,
        // and the origin check alone would pay every re-entry.
        if (this.isTopFiveClub(to) && !this.isTopFiveClub(origin) && !(player && player.topFiveBonusPaid)) {
            parts.push({ why: 'topFive', gain: this.REP_TOPFIVE });
        }

        const total = parts.reduce((a, p) => a + p.gain, 0);
        return { total: Math.round(total * 100) / 100, parts };
    },

    // Landing a sponsorship is worth a little reputation, but it is repeatable and largely a
    // function of having good clients, so it is capped per season rather than left to accumulate.
    REP_SPONSOR: 0.1, REP_SPONSOR_SEASON_CAP: 2,
    creditSponsorRep() {
        const a = GameState.agency; if (!a) return 0;
        const used = a.repFromSponsors || 0;
        const give = Math.min(this.REP_SPONSOR, Math.max(0, this.REP_SPONSOR_SEASON_CAP - used));
        if (give <= 0) return 0;
        a.repFromSponsors = Math.round((used + give) * 100) / 100;
        this.bumpRep(give);
        return give;
    },

    // The office/vehicle/property limit caps how far reputation can GROW — it must not drag an
    // already-higher reputation down to it. It used to: `min(limit, rep + d)` meant that if
    // reputation ever sat above the cap, the next +0.05 slammed it to the limit in one step. That
    // is reachable in the real game (downgrade an office) and it broke the tutorial outright, where
    // an established agency on 80 collapsed to its office cap the moment the player accepted a
    // sponsor, and could then no longer sign the prospect the tour hands him.
    // `src` names what earned it; only PRESTIGE_SOURCES feed Prestige (see below).
    bumpRep(d, src) {
        const a = GameState.agency, lim = this.repLimit();
        const next = d >= 0 ? Math.min(Math.max(a.reputation, lim), a.reputation + d) : a.reputation + d;
        if (d > 0 && src && this.PRESTIGE_SOURCES.includes(src)) this._addPrestige(a.reputation + d - next);
        a.reputation = Math.max(0, next);
        return a.reputation;
    },

    // ================= Prestige =================
    // What transfers, retirements, trophies and league records would have added to a reputation already at its limit
    // is kept as Prestige, up to 5. It never turns back into reputation (an office upgrade does not
    // absorb it) and it never fades: it is spent in the Prestige shop on the Reputation screen.
    PRESTIGE_CAP: 5,
    // A client's trophy reflects on his agent: per client who won it. Youth titles count for nothing.
    TROPHY_REP: { leagueTop: 0.5, league: 0.25, cup: 0.25, cont: 1, intl: 1 },
    trophyRep(compId) {
        const c = typeof COMPETITIONS !== 'undefined' ? COMPETITIONS[compId] : null;
        if (!c || (typeof isYouthComp === 'function' && isYouthComp(compId))) return 0;
        if (c.type === 'league') return (Clubs.DIV_TIERS && Clubs.DIV_TIERS[compId] === 1) ? this.TROPHY_REP.leagueTop : this.TROPHY_REP.league;
        if (c.type === 'cup') return this.TROPHY_REP.cup;
        if (c.type === 'cont') return this.TROPHY_REP.cont;
        return 0;
    },
    PRESTIGE_SOURCES: ['transfer', 'retirement', 'trophy', 'record'],   // 'record': a broken league record (js/league-records.js)
    PRESTIGE_ITEM_MAX: 2,   // stored items (everything with item: true below): at most 2 of each
    PRESTIGE_SHOP: {
        mediaDay: { cost: 2 },          // used at once: 3 clients, 1.5 weeks of each one's earnings
        kitSale: { cost: 1 },           // used at once: 1 client, 2 weeks of his earnings; fewer bids for a year
        favour: { cost: 1 },            // used at once: +10 relationship with one club
        insider: { cost: 5, item: true },   // stored: reveals one player's potential and injury proneness
        network: { cost: 5, item: true },   // stored: a guaranteed offer from a club at 100 relationship
        instant: { cost: 1, item: true },   // stored: one scout delivers his next report now
        postpone: { cost: 4, item: true },  // stored: a client who has announced his retirement plays one more season
        smooth: { cost: 5, item: true },    // stored: one morale bar of one client held at 70 for 26 weeks
    },
    prestige() { return (GameState.agency && GameState.agency.prestige) || 0; },
    _addPrestige(x) {
        const a = GameState.agency; if (!a || !(x > 0)) return 0;
        const before = a.prestige || 0;
        a.prestige = Math.round(Math.min(this.PRESTIGE_CAP, before + x) * 100) / 100;
        return a.prestige - before;
    },
    // (a save from before an item existed has no count for it: read it as 0)
    prestigeItems() { const a = GameState.agency; if (!a.prestigeItems) a.prestigeItems = {}; return a.prestigeItems; },
    prestigeItem(k) { return (GameState.agency && GameState.agency.prestigeItems && GameState.agency.prestigeItems[k]) || 0; },
    _spendPrestige(cost) {
        const a = GameState.agency;
        if ((a.prestige || 0) + 1e-9 < cost) return false;
        a.prestige = Math.max(0, Math.round(((a.prestige || 0) - cost) * 100) / 100);
        return true;
    },
    // why a shop entry can't be bought right now (null = it can)
    prestigeBlock(key) {
        const e = this.PRESTIGE_SHOP[key]; if (!e) return 'unknown';
        if (this.prestige() + 1e-9 < e.cost) return 'cost';
        if (e.item && this.prestigeItem(key) >= this.PRESTIGE_ITEM_MAX) return 'full';
        if (key === 'mediaDay' && this.clients().length < 3) return 'clients';
        if (key === 'kitSale' && !this.clients().length) return 'noClient';
        if (key === 'kitSale' && this.clients().every(p => this.kitSaleActive(p))) return 'kitBusy';
        return null;
    },
    buyPrestigeItem(key) {
        const e = this.PRESTIGE_SHOP[key];
        if (!e || !e.item || this.prestigeBlock(key)) return { ok: false };
        this._spendPrestige(e.cost);
        const it = this.prestigeItems(); it[key] = (it[key] || 0) + 1;
        return { ok: true };
    },
    _takeItem(key) { const it = this.prestigeItems(); if (!(it[key] > 0)) return false; it[key] -= 1; return true; },

    // ---- Media day and kit sale pay out of the client's own pull: weeks of what he earns a week, his
    // wage plus his sponsor deals (a free agent has no wage, so only his sponsors count). Until Dec 2026
    // they paid weeks of the office's rent, which came to about a quarter of one week's income at every
    // stage of a career: never worth a Prestige point. Now a kit sale is about 4-8 weeks of the agency's
    // whole weekly income and a media day about 8-15 (figures from a sampled agency at each stage).
    earnsWeekly(p) { return p ? (this.isFreeAgent(p) ? 0 : (p.wage || 0)) + (p.sponsorIncome || 0) : 0; },
    _payWeeks(p, weeks) { return Math.round(weeks * this.earnsWeekly(p) / 10) * 10; },
    // Media day: three clients face the press, each brings in 1.5 weeks of his earnings. They would
    // rather not: each one's opinion of you drops by 15.
    MEDIA_DAY_PAY_WEEKS: 1.5,
    MEDIA_DAY_MORALE: 15,
    mediaDayValue(p) { return this._payWeeks(p, this.MEDIA_DAY_PAY_WEEKS); },
    mediaDayQuote(ids) {
        const ps = ids.map(id => GameState.getPlayer(id)).filter(p => p && p.agentId === 'me');
        return { amount: ps.reduce((s, p) => s + this.mediaDayValue(p), 0) };
    },
    // Kit sale: one client's shirts sell, 2 weeks of his earnings. The flip side: clubs see him as the
    // shirt-seller, and bid half as often for 52 weeks.
    KIT_SALE_PAY_WEEKS: 2,
    KIT_SALE_BID_MULT: 0.5,
    KIT_SALE_WEEKS_LEN: 52,
    kitSaleValue(p) { return this._payWeeks(p, this.KIT_SALE_PAY_WEEKS); },
    kitSaleActive(p) { return !!(p && p._kitSaleUntil != null && GameState.absWeek() < p._kitSaleUntil); },
    kitSaleWeeksLeft(p) { return this.kitSaleActive(p) ? p._kitSaleUntil - GameState.absWeek() : 0; },
    // One sale per client while its malus runs: otherwise the same star could be sold five times over
    // for the price of one year of fewer bids.
    holdKitSale(id) {
        const p = GameState.getPlayer(id);
        if (!p || p.agentId !== 'me' || !(this.kitSaleValue(p) > 0)) return { ok: false, message: I18n.t('pr.kit.pick') };
        if (this.kitSaleActive(p)) return { ok: false, message: I18n.t('pr.kit.busy', { name: p.name, n: this.kitSaleWeeksLeft(p) }) };
        if (this.prestigeBlock('kitSale')) return { ok: false, message: I18n.t('pr.err.cost') };
        const amount = this.kitSaleValue(p);
        this._spendPrestige(this.PRESTIGE_SHOP.kitSale.cost);
        GameState.agency.balance += amount;
        GameState.addFinance('Kit sale', amount, p);
        p._kitSaleUntil = GameState.absWeek() + this.KIT_SALE_WEEKS_LEN;
        GameState.addLog(I18n.t('pr.kit.log', { name: p.name, amt: UI.money(amount) }), 'money');
        return { ok: true, amount, message: I18n.t('pr.kit.done', { name: p.name, amt: UI.money(amount) }) };
    },
    holdMediaDay(ids) {
        const uniq = Array.from(new Set(ids || []));
        if (uniq.length !== 3 || uniq.some(id => { const p = GameState.getPlayer(id); return !p || p.agentId !== 'me'; })) return { ok: false, message: I18n.t('pr.media.pick3') };
        if (this.prestigeBlock('mediaDay')) return { ok: false, message: I18n.t('pr.err.cost') };
        const q = this.mediaDayQuote(uniq);
        this._spendPrestige(this.PRESTIGE_SHOP.mediaDay.cost);
        GameState.agency.balance += q.amount;
        GameState.addFinance('Media day', q.amount, uniq.map(id => { const p = GameState.getPlayer(id); return [p, q.amount ? this.mediaDayValue(p) / q.amount : 1 / uniq.length]; }));
        uniq.forEach(id => { const p = GameState.getPlayer(id); if (p.morale) p.morale.agent = Math.max(0, p.morale.agent - this.MEDIA_DAY_MORALE); });
        GameState.addLog(I18n.t('pr.media.log', { amt: UI.money(q.amount) }), 'money');
        return { ok: true, amount: q.amount, message: I18n.t('pr.media.done', { amt: UI.money(q.amount) }) };
    },
    // ---- Call in a favour: +10 relationship with one club
    FAVOUR_REL: 10,
    callInFavour(clubId) {
        const club = Clubs.getClubById(clubId);
        if (!club || this.prestigeBlock('favour')) return { ok: false, message: I18n.t('pr.err.cost') };
        if (this.relationship(clubId) >= 100) return { ok: false, message: I18n.t('pr.favour.maxed', { club: club.name }) };
        this._spendPrestige(this.PRESTIGE_SHOP.favour.cost);
        this.changeRelationship(clubId, this.FAVOUR_REL);
        return { ok: true, message: I18n.t('pr.favour.done', { club: club.name, rel: Math.round(this.relationship(clubId)) }) };
    },
    // ---- Insider tip: reveals one player for the rest of the game (the same reveal a watched ad gives)
    useInsiderTip(p) {
        if (!p || p.insightAd === true || !this._takeItem('insider')) return { ok: false };
        p.insightAd = true;   // "revealed": shared with the rewarded-ad reveal
        return { ok: true };
    },
    // ---- Postpone retirement: for a client who has announced that this is his last season. He plays
    // one more; next summer he may well announce it again. At most POSTPONE_MAX times per player, and
    // on top of the change of heart he can have by himself after a season full of games
    // (Sim._endOfSeason), so it is a bit of a gamble: he might have carried on without it.
    POSTPONE_MAX: 3,
    // why it can't be used on him now (null = it can)
    postponeBlock(p) {
        if (!p || !this.isClient(p) || p.archived || !p.retiringThisSeason) return 'notRetiring';
        if ((p.retirePostponed || 0) >= this.POSTPONE_MAX) return 'used';
        return this.prestigeItem('postpone') > 0 ? null : 'stock';
    },
    postponeRetirement(p) {
        if (this.postponeBlock(p) || !this._takeItem('postpone')) return { ok: false };
        p.retirePostponed = (p.retirePostponed || 0) + 1;
        p.retiringThisSeason = false;
        p.retireAge = p.age + 1;
        GameState.addLog(I18n.t('sim.playsOnLog', { name: p.name }), 'contract');
        return { ok: true, moment: { type: 'playson', playerId: p.id } };   // the chat he has with you about it
    },
    // ---- Smooth talking: one morale bar goes to 70 and cannot fall below it for half a year (it may
    // rise above). p.moraleHold = { dim: the absolute week it ends }.
    SMOOTH_VALUE: 70,
    SMOOTH_WEEKS: 26,
    smoothLeft(p, dim) { return Math.max(0, ((p.moraleHold && p.moraleHold[dim]) || 0) - GameState.absWeek()); },
    smoothBlock(p, dim) {
        if (!p || !this.isClient(p) || !p.morale || p.moraleLock || p.morale[dim] == null) return 'no';
        if (this.smoothLeft(p, dim) > 0) return 'active';
        if (p.morale[dim] >= this.SMOOTH_VALUE) return 'high';
        return this.prestigeItem('smooth') > 0 ? null : 'stock';
    },
    useSmoothTalk(p, dim) {
        if (this.smoothBlock(p, dim) || !this._takeItem('smooth')) return { ok: false };
        (p.moraleHold = p.moraleHold || {})[dim] = GameState.absWeek() + this.SMOOTH_WEEKS;
        this.holdMorale(p);
        if (p._badStreak) p._badStreak[dim] = 0;
        // what he was complaining about is dealt with (the same test as the weekly pass, Sim._moraleCases)
        const c = p.moraleCase;
        if (c && c.dim === dim && !(c.from === 'wage' && p.morale.wage < MORALE.BAND_BAD)) {
            p.moraleCase = null;
            GameState.addLog(I18n.t('sim.resolvedEvent', { name: p.name }), 'contract');
        }
        return { ok: true };
    },
    // lift every held bar back to 70 and forget the holds that have run out (weekly: Sim._morale)
    holdMorale(p) {
        if (!p.moraleHold || !p.morale) return;
        Object.keys(p.moraleHold).forEach(dim => {
            if (this.smoothLeft(p, dim) > 0) p.morale[dim] = Math.max(p.morale[dim], this.SMOOTH_VALUE);
            else delete p.moraleHold[dim];
        });
        if (!Object.keys(p.moraleHold).length) delete p.moraleHold;
    },
    // ---- Network bonus: a club where your relationship is 100 makes an offer, guaranteed. The role is
    // still what he'd honestly get there (a 40-rated player at a giant only ever gets a squad place).
    NETWORK_REL: 100,
    canUseNetwork(p, clubId) {
        const club = Clubs.getClubById(clubId);
        return !!(club && this.isClient(p) && !p.onLoanAt && club.id !== p.clubId && this.prestigeItem('network') > 0 && this.relationship(clubId) >= this.NETWORK_REL);
    },
    useNetworkBonus(p, clubId) {
        if (!this.canUseNetwork(p, clubId) || !this._takeItem('network')) return { ok: false, message: I18n.t('pr.network.cant') };
        const target = Clubs.getClubById(clubId), parent = Clubs.getClubById(p.clubId), free = this.isFreeAgent(p);
        const fee = free ? 0 : this.estimateFee(p, target, { skipCaseDiscount: true });
        const offer = this._offerObj(p, parent ? parent.id : null, target.id, fee, { initiatedByAgent: true });
        offer.network = true;
        GameState.addMail({ playerId: p.id, kind: 'transfer', subject: free ? I18n.t('ag.mail.offerContractSubj', { target: target.name, name: p.name }) : I18n.t('ag.mail.offerWantSubj', { target: target.name, name: p.name }), offer, persistence: 1, ttl: 4 });
        GameState.addLog(I18n.t('pr.network.log', { target: target.name, name: p.name }), 'offer');
        return { ok: true, interested: true, message: I18n.t('pr.network.done', { target: target.name, name: p.name }) };
    },

    atCapacity() { return this.clients().length >= this.capacity(); },

    relationship(clubId) { const r = GameState.agency.relationships; if (r[clubId] == null) r[clubId] = 55; return r[clubId]; },
    changeRelationship(clubId, d) { const r = GameState.agency.relationships; r[clubId] = Math.max(0, Math.min(100, (r[clubId] ?? 55) + d)); return r[clubId]; },

    // ---------- negotiation patience (threat meter) ----------
    // warm clubs start relaxed, frosty ones already on edge
    threatInit(rel) { return rel >= 78 ? 0 : rel <= 30 ? 30 : 8; },
    // and lose patience slower / faster per round accordingly
    threatAccumMod(rel) { return rel >= 78 ? 0.7 : rel <= 30 ? 1.5 : 1.0; },
    threatBand(t) { return t >= NEGO.BAND_HIGH ? 'high' : t >= NEGO.BAND_MED ? 'med' : 'low'; },
    // Persisted per-deal negotiation state, carried on the mail's offer so it survives a reload.
    // profile/wInitial/history are recorded now but only consumed by the Pass-2 classifier.
    initNeg(neg, club, wInitial) {
        if (neg && neg._init) return neg;
        neg = neg || {};
        neg._init = true;
        neg.round = 1;
        neg.threat = this.threatInit(this.relationship(club ? club.id : null));
        neg.profile = 'NEUTRAL';
        neg.wInitial = wInitial || 0;
        neg.history = [];
        neg.lastCounter = null;
        return neg;
    },
    // advance patience after a round the club had to push back on; true => the club walks
    bumpThreat(neg, club) {
        neg.threat += NEGO.THREAT_BASE * (neg.profileMod || 1.0) * this.threatAccumMod(this.relationship(club ? club.id : null));
        neg.round += 1;
        return neg.threat >= NEGO.THREAT_MAX || neg.round > NEGO.ROUND_CAP;
    },

    // ---------- Pass 2: how the agent is playing this deal ----------
    // Four archetypes drawn from the fee/wage/concession shape of the offer. They never gate money
    // or trust directly (the keystone budget already does that) — they only modulate how fast the
    // club loses patience (profileMod), and the goodwill delta when the deal concludes.
    profileMod(profile) {
        return profile === 'Wildcat' ? 3.0 : profile === 'Champion' ? 0.5 : profile === 'Optimizer' ? 0.6 : 1.0;
    },
    // how far the agent has walked his wage ask down from the opening round (0 = stubborn, 1 = met them)
    _concession(neg) {
        const h = neg && neg.history;
        if (!h || h.length < 2) return 0;
        const first = h[0].w, last = h[h.length - 1].w;
        if (first <= 0) return 0;
        return Math.max(0, Math.min(1, ((first - last) / first) / 0.25));   // giving back ~25% reads as "met them"
    },
    // classify the CURRENT package -> { profile, rGreed, rWage, vConcess }. Only transfers carry a fee,
    // so this is a transfer-flow tool; renewals stay NEUTRAL.
    classifyOffer(p, club, pkg, neg) {
        const term = Math.max(1, Math.min(6, pkg.term || 3));
        const W = Math.max(1, pkg.wage || 0), F = pkg.bonus || 0;
        const rGreed = (F / term) / (W * 52);                              // amortized fee vs annual wage
        const rWage = W / Math.max(1, (neg && neg.wInitial) || W);         // how far above the club's opening wage
        const vConcess = this._concession(neg);
        const termOk = pkg.term >= 2 && pkg.term <= this.maxContractTerm(p, club);
        let profile = 'NEUTRAL';
        if (rGreed > 0.25 && rWage < 1.15) profile = 'Parasite';           // fat fee, take-home barely moves
        else if (rGreed < 0.08 && rWage > 1.25) profile = 'Champion';      // waives fee to push the player's wage
        else if (rWage > 1.35 && rGreed > 0.20 && vConcess < 0.1) profile = 'Wildcat';   // greedy AND stubborn
        else if (termOk && vConcess >= 0.3) profile = 'Optimizer';         // sensible length, willing to meet them
        return { profile, rGreed, rWage, vConcess };
    },
    // goodwill change when a deal is AGREED (walkout is handled inline at -20 / -15 after an ultimatum)
    concludeRelDelta(profile, rounds) {
        let d = profile === 'Champion' ? 6 : profile === 'Wildcat' ? -6 : profile === 'Parasite' ? 0 : 2;
        if (rounds <= 2) d += 4;   // a fast, clean deal is its own goodwill
        return d;
    },
    // Pass 3: data-driven club line for (profile × threat band × context), keyed nego.line.<ctx>.<profile>.<band>.
    // Returns '' when no line is authored for that cell, so callers fall back to the generic counter/final string.
    negLine(profile, band, context, vars) {
        const k = 'nego.line.' + context + '.' + profile + '.' + band;
        const v = I18n.t(k, vars || {});
        return v === k ? '' : v;
    },

    // ---------- request cooldowns: stop re-asking the same thing repeatedly to force a lucky roll ----------
    // one attempt per player+action per week; the answer stands until at least the next week
    onCooldown(p, action) {
        const cd = p._reqCd; if (!cd) return false;
        const last = cd[action];
        return last != null && GameState.absWeek() - last < 1;
    },
    setCooldown(p, action) { if (!p._reqCd) p._reqCd = {}; p._reqCd[action] = GameState.absWeek(); },

    // ---------- signing eligibility ----------
    canSign(p) {
        if (!p) return { ok: false, reason: I18n.t('ag.sign.noPlayer') };
        if (p.agentId === 'me') return { ok: false, reason: I18n.t('ag.sign.already') };
        if (p.agentId) return { ok: false, reason: I18n.t('ag.sign.otherAgent') };
        if (p.noTalkUntil && p.noTalkUntil > GameState.absWeek()) return { ok: false, reason: I18n.t('ag.sign.noTalkWeeks', { n: p.noTalkUntil - GameState.absWeek() }) };
        if (p.age >= 23) return { ok: false, code: 'age', reason: I18n.t('ag.sign.under23') };
        if (this.atCapacity()) return { ok: false, reason: I18n.t('ag.sign.capacity', { n: this.capacity() }) };
        // he won't sign if your agency's reputation is beneath his potential tier (see signConcession)
        if (this.signConcession(p) == null) return { ok: false, reason: I18n.t('ag.sign.lowRep') };
        return { ok: true };
    },

    // base commission ceiling (forward commissions on transfers/renewals). lev = how far the agency
    // out-ranks the player. A balanced matchup lands ~10-12%; standout talents give less; weaker players
    // tolerate more, but 25% stays out of reach (only very lopsided pairings approach the cap).
    // Phase 4 (morale rework): an existing client's tolerance for the agent's own cut moves
    // with how he feels about your representation — up to +3pp at GOOD, down to -3pp at BAD.
    // Note: the mobile UI has no "renegotiate representation cut" flow yet, so this currently
    // only affects the old desktop UI's equivalent screen (js/ui.js) — see the morale rework
    // report for detail.
    maxCommissions(p) {
        const lev = GameState.agency.reputation - p.ability;
        const band = p.morale ? moraleBand(moraleAvg(p)) : 'MID';
        const tol = band === 'GOOD' ? MORALE.COMMISSION_TOLERANCE_GOOD : band === 'BAD' ? MORALE.COMMISSION_TOLERANCE_BAD : 0;
        const wage = Math.max(5, Math.min(18, Math.round(10 + lev * 0.32 + tol)));
        return { wage, sponsor: Math.min(23, wage + this.SPONSOR_COMMISSION_EXTRA) };
    },
    // The concession a new client makes is driven by his POTENTIAL tier vs the AGENCY's reputation:
    // a future legend gives a big agency almost nothing and won't touch a small one at all, while a
    // fourth-division prospect concedes a large cut to anyone. Tier is his ceiling, not his current level
    // (you only ever sign U23 prospects), so a raw 60-rated wonderkid is judged on where he's headed.
    POTENTIAL_TIER(pot) {
        if (pot >= 91) return 'legend';           // legend of the game
        if (pot >= 86) return 'intlSuperstar';    // international superstar
        if (pot >= 81) return 'intlStar';         // top-flight (PL/La Liga/Bundesliga…) star
        if (pot >= 74) return 'div1Regular';      // top-flight regular
        if (pot >= 67) return 'div2Star';         // second-division star
        if (pot >= 57) return 'div3Star';         // third-division star
        return 'div4Star';                        // fourth-division star (and below)
    },
    // per tier: `floor` = the agency reputation below which he simply won't sign; `br` = reputation
    // brackets (high→low) → the base commission % he'll concede. See the design spec for the numbers.
    SIGN_CONCESSION: {
        legend: { floor: 65, br: [[90, 9], [80, 6], [70, 3], [65, 1]] },
        intlSuperstar: { floor: 60, br: [[90, 12], [80, 9], [70, 6], [65, 3], [60, 1]] },
        intlStar: { floor: 58, br: [[90, 13], [80, 10], [70, 7], [65, 4], [58, 2]] },
        div1Regular: { floor: 50, br: [[90, 15], [80, 12], [70, 9], [60, 6], [50, 3]] },
        div2Star: { floor: 40, br: [[90, 18], [80, 15], [70, 12], [60, 9], [50, 3], [40, 1]] },
        div3Star: { floor: 15, br: [[90, 25], [80, 21], [70, 18], [60, 13], [50, 10], [40, 8], [30, 5], [20, 2], [15, 1]] },
        div4Star: { floor: 0, br: [[90, 25], [80, 25], [70, 25], [60, 21], [50, 18], [40, 15], [30, 12], [20, 10], [10, 6]] },
    },
    // The base commission % this prospect will concede to your agency now, or null if your reputation
    // is beneath his tier (he won't sign at all). Used both for the sign gate and the sign ceiling.
    signConcession(p) {
        // The tutorial runs on a brand-new agency, which a talent like Wayne would turn away. Its script
        // fixes what he concedes, so the negotiation plays out as its texts say (ui/js/walkthrough.js).
        if (GameState.demoMode && p.demoConcession != null) return p.demoConcession;
        const cfg = this.SIGN_CONCESSION[this.POTENTIAL_TIER(p.potential || p.ability)];
        const rep = GameState.agency.reputation;
        if (rep < cfg.floor) return null;
        for (const [minRep, pct] of cfg.br) if (rep >= minRep) return pct;
        return cfg.br[cfg.br.length - 1][1];   // above the floor but below the lowest bracket
    },
    // signing ceiling: the tier/rep concession, plus a touch of extra tolerance for a longer commitment
    // A client gives up more of his sponsorships than of his wage: up to this many points more (2 until
    // Dec 2026, when sponsorships were made to count for more of an agency's income).
    SPONSOR_COMMISSION_EXTRA: 5,
    maxSignCommissions(p, term) {
        const base = this.signConcession(p);
        if (base == null) return { wage: 0, sponsor: 0, refuses: true };
        const wage = Math.round(base + Math.max(0, term - 1) * 0.4);   // up to +3.6 at a 10-year deal
        return { wage: Math.max(1, Math.min(25, wage)), sponsor: Math.max(1, Math.min(30, wage + this.SPONSOR_COMMISSION_EXTRA)) };
    },

    // multi-step representation negotiation. term 1..10; longer term => higher tolerance.
    negotiateSign(p, wage, sponsor, term, round = 1) {
        const aw = GameState.absWeek();
        if (p.noTalkUntil && p.noTalkUntil > aw) return { status: 'cold', message: I18n.t('ag.noTalk') };
        const max = this.maxSignCommissions(p, term);
        const wageOver = wage - max.wage, sponsorOver = sponsor - max.sponsor;
        if (wageOver <= 0 && sponsorOver <= 0) {
            const lines = [I18n.t('nego.sign.accept1'), I18n.t('nego.sign.accept2'), I18n.t('nego.sign.accept3')];
            return { status: 'accept', message: lines[Math.floor(Rng.next() * lines.length)] };
        }
        if (round >= 4) {
            const weeks = 5 + Math.floor(Rng.next() * 6);
            p.noTalkUntil = aw + weeks;
            return { status: 'walk', weeks, message: I18n.t('ag.walkAway') };
        }
        // a longer commitment lets him stomach a bigger cut
        const suggestTerm = Math.min(10, term + 2);
        const m2 = this.maxSignCommissions(p, suggestTerm);
        // worded reaction referencing the actual sticking point
        let msg;
        const shortTerm = term <= 4;
        if (wageOver > 0 && sponsorOver > 0)
            msg = shortTerm
                ? I18n.t('nego.sign.bothShort', { yrs: this.yrs(term) })
                : I18n.t('nego.sign.bothLong');
        else if (wageOver > 0)
            msg = shortTerm
                ? I18n.t('nego.sign.wageShort', { pct: Math.round(wage), yrs: this.yrs(term) })
                : I18n.t('nego.sign.wageLong');
        else
            msg = I18n.t('nego.sign.sponsorOnly');
        // He names the terms he WILL sign for at the length you offered, and means it: proposing
        // exactly these (or less) is accepted next round, since his ceiling is deterministic.
        const cw = Math.min(wage, Math.max(0, Math.round(max.wage))), cs = Math.min(sponsor, Math.max(0, Math.round(max.sponsor)));
        msg += ' ' + I18n.t('nego.sign.offer', { wage: cw, sponsor: cs, yrs: this.yrs(term) });
        return {
            status: 'counter', message: msg,
            counter: {
                wage: cw,
                sponsor: cs,
                term,
                suggestTerm,
                suggestWage: Math.min(wage, m2.wage),
                suggestSponsor: Math.min(sponsor, m2.sponsor)
            }
        };
    },

    // role the club will grant, by ability vs club reputation
    maxRoleAt(p, club) {
        const d = p.ability - (club ? club.reputation : 45);
        if (d >= -1 && this._xiBlocked(p, club)) return 'rotation';   // the club's starter places for his position are taken
        if (d >= 4) return 'key';
        if (d >= -1) return 'starter';
        if (d >= -8) return 'rotation';
        if (d >= -16) return 'fringe';
        return this.roleForAge('youth', p.age);
    },
    // a Youth role only exists up to 21: an older player the club barely rates is Fringe instead
    YOUTH_MAX_AGE: 21,
    roleForAge(role, age) { return (role === 'youth' && age != null && age > this.YOUTH_MAX_AGE) ? 'fringe' : role; },
    // Starters + stars among MY clients at a club follow the national-team limits (INTL_CONFIG
    // CALLUP_XI_*): per position (GK, RB, LB 1; ST, RW, LW, CAM, CDM 2; CM, CB 3), per line (5 defenders,
    // 4 midfielders, 3 attackers) and 10 outfielders. A club never has two star right-backs: once the
    // places are taken, another client can only join as rotation.
    XI_LINE: { GK: 'GK', CB: 'D', LB: 'D', RB: 'D', CDM: 'M', CM: 'M', CAM: 'M', LW: 'A', RW: 'A', ST: 'A' },
    _xiBlocked(p, club) {
        if (!club || typeof INTL_CONFIG === 'undefined' || !INTL_CONFIG.CALLUP_XI_POS) return false;
        const C = INTL_CONFIG, L = this.XI_LINE, line = L[p.position];
        const xi = q => { const r = q.onLoanAt === club.id ? (q.loanRole || 'starter') : q.squadRole; return r === 'key' || r === 'starter'; };
        let pos = 0, inLine = 0, outfield = 0;
        for (const q of GameState.players) {
            if (q.agentId !== 'me' || q === p || q.archived || (q.onLoanAt || q.clubId) !== club.id || !xi(q)) continue;
            if (q.position === p.position) pos++;
            if (L[q.position] === line) inLine++;
            if (q.position !== 'GK') outfield++;
        }
        if (pos >= (C.CALLUP_XI_POS[p.position] || 1)) return true;
        if (line === 'GK') return false;
        return inLine >= C.CALLUP_XI_GROUP[line] || outfield >= C.CALLUP_XI_OUTFIELD;
    },
    rolesUpTo(role) { const i = ROLE_ORDER.indexOf(role); return ROLE_ORDER.slice(0, i + 1); },
    // Does one of MY players already play this position at this club? Without an index this scans
    // every player in the world (~14k) to answer a question about ~18 clients — fine for a single
    // call, ruinous in a loop. _generateOffers asks it once per candidate club per client per week,
    // which made it ~80% of a transfer-window week. Pass an index from myPosIndex() in hot loops.
    clubHasMyPlayerAtPos(clubId, pos, excludeId, idx) {
        if (idx) { const ids = idx.get(clubId + '|' + pos); return !!ids && ids.some(id => id !== excludeId); }
        return GameState.players.some(p => p.agentId === 'me' && p.id !== excludeId && p.clubId === clubId && p.position === pos);
    },
    // One pass over the players, keyed "clubId|position" -> my player ids there. Uses EXACTLY the
    // predicate of the scan above (agentId 'me', archived included) rather than clients(), which
    // skips archived players — so a lookup answers the same question the scan would. Only valid
    // while nobody changes club, so build it per pass and never cache it across a transfer.
    myPosIndex() {
        const idx = new Map();
        for (const p of GameState.players) {
            if (p.agentId !== 'me' || p.clubId == null) continue;
            const k = p.clubId + '|' + p.position;
            const ids = idx.get(k);
            if (ids) ids.push(p.id); else idx.set(k, [p.id]);
        }
        return idx;
    },

    signPlayer(p, wage, sponsor, term) {
        p.agentId = 'me'; p.wageCommission = wage; p.sponsorCommission = sponsor;
        p.repUntilSeason = GameState.seasonStartYear + term; p.repExpired = false;
        p.knownToAgent = true; p.everClient = true; p.dismissedTalent = false;
        p._signedAbs = GameState.absWeek();   // his first 52 weeks with you: wage morale never dips (see Sim._morale)
        if (typeof Dialogue !== 'undefined' && Dialogue.rollHint) Dialogue.rollHint(p);   // the first impression (his diary)
        // was he already an international when he joined? (the call-up mail's NEW tag; js/intl-callups.js)
        if (p._intlPrior == null && typeof Internationals !== 'undefined' && Internationals.estimatePriorCaps) p._intlPrior = Internationals.estimatePriorCaps(p);
        if (!p.history) p.history = { ability: [], wage: [], fees: [] };
        recordAbilityPoint(p); recordWagePoint(p);
        Agency.bumpRep(0.3);
        p._lastAgentActionAbs = GameState.absWeek();   // the neglect clock starts fresh from day one
        // a referral arrives warm: his team-mate vouched for you, so he starts as a believer
        if (p._warmIntro) {
            if (p.morale) p.morale.agent = Math.max(p.morale.agent, 85);
            p.bond = Math.max(p.bond || 0, 12);
            delete p._warmIntro;
            GameState.addLog(I18n.t('ag.log.signWarm', { name: p.name }), 'sign');
        }
        GameState.addLog(I18n.t('ag.log.signed', { name: p.name, wage, sponsor, term }), 'sign');
    },

    // ---------- loans: interested clubs come to you ----------
    // Weight for a loan enquiry coming from `toCountry` given the player's club is in `fromCountry`.
    // Domestic dominates; neighbours are occasional; distant leagues rare. Better players (higher
    // ability) draw interest from further afield (flatter decay), but home still makes up the bulk.
    _loanCountryWeight(fromCountry, toCountry, ability) {
        if (fromCountry === toCountry) return 100;
        const d = loanCountryDist(fromCountry, toCountry);
        const scale = 2.2 + Math.max(0, (ability || 45) - 40) * 0.09;   // ~2.2 (steep) at 40, ~5.8 at 80
        return 26 * Math.exp(-d / scale);   // neighbour (d~3) -> a few; far league (d~11+) -> a fraction
    },
    // weighted sampling without replacement of `n` loan clubs, biased toward home/nearby countries
    _weightedLoanPicks(cands, fromCountry, ability, n) {
        const pool = cands.slice(), picks = [];
        while (pool.length && picks.length < n) {
            const weights = pool.map(c => Math.max(0.0005, this._loanCountryWeight(fromCountry, c.country || fromCountry, ability)));
            let total = weights.reduce((s, w) => s + w, 0), r = Rng.next() * total, idx = 0;
            for (; idx < pool.length - 1; idx++) { r -= weights[idx]; if (r <= 0) break; }
            picks.push(pool[idx]); pool.splice(idx, 1);
        }
        return picks;
    },

    requestLoan(p) {
        if (p.pendingTransfer) return { ok: false, message: I18n.t('ag.loan.pendingTransfer', { name: p.name }) };
        if (!this.isClient(p)) return { ok: false, message: I18n.t('ag.notClient') };
        if (p.onLoanAt && !isU21Loan(p)) return { ok: false, message: I18n.t('ag.alreadyAway', { name: p.name }) };
        if (this.onCooldown(p, 'loan')) return { ok: false, message: I18n.t('ag.loan.cooldown', { name: p.name }) };
        this.setCooldown(p, 'loan');
        const cands = Clubs.allClubs.filter(c => {
            if (c.id === p.clubId) return false;
            const role = this.maxRoleAt(p, c);
            if (!(role === 'key' || role === 'starter' || role === 'rotation')) return false; // must get minutes
            if (this.clubHasMyPlayerAtPos(c.id, p.position, p.id)) return false;
            return true;
        });
        if (!cands.length) {
            return { ok: false, message: I18n.t('ag.loan.noSenior', { name: p.name }) };
        }
        // the parent club must sanction the loan first
        const parent = Clubs.getClubById(p.clubId);
        // interest is weighted by geography: mostly his own country, some neighbours, rarely far away
        const parentCountry = (parent && parent.country) || GameState.homeCountry;
        const picks = this._weightedLoanPicks(cands, parentCountry, p.ability, 3 + Math.floor(Rng.next() * 2)).map(c => c.id);
        const rel = this.relationship(p.clubId);
        // clubs happily loan out youth/fringe/rotation for minutes, but a starter is a wrench and a
        // star player almost unthinkable — they're built around him, so he's kept regardless
        let sanction = 0.55 + (rel - 55) / 200 + (['youth', 'fringe', 'rotation'].includes(p.squadRole) ? 0.2 : p.squadRole === 'starter' ? -0.45 : -0.6);
        const floor = (p.squadRole === 'key' || p.squadRole === 'starter') ? 0.03 : 0.1;
        sanction = Math.max(floor, Math.min(0.95, sanction));
        // the tutorial leans on the club saying yes; outside it the roll stands
        if (!GameState.demoMode && Rng.next() > sanction) {
            this.changeRelationship(p.clubId, -1);
            GameState.addMail({ playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('ag.mail.loanRefusedSubj', { club: parent ? parent.name : I18n.t('ag.hisClub'), name: p.name }), body: I18n.t('ag.mail.loanRefusedBody', { club: parent ? parent.name : I18n.t('ag.hisClub'), name: p.name }), ttl: 4 });
            return { ok: false, message: I18n.t('ag.loan.refused', { club: parent ? parent.name : I18n.t('ag.hisClub'), name: p.name }) };
        }
        p._pendingLoan = { from: GameState.absWeek() + 1, picks };
        p._loanOk = true;   // the club has sanctioned a loan — you can now also shop him out on loan to clubs of your choosing
        p.loanListed = true; // reflected as a read-only "Loan-listed" indicator on his page
        GameState.addMail({ playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('ag.mail.loanOpenSubj', { club: parent ? parent.name : I18n.t('ag.hisClub'), name: p.name }), body: I18n.t('ag.mail.loanOpenBody', { club: parent ? parent.name : I18n.t('ag.hisClub'), name: p.name }), ttl: 5 });
        return { ok: true, message: I18n.t('ag.loan.sanctioned', { club: parent ? parent.name : I18n.t('ag.hisClub') }) };
    },
    _u21ClubReaction(p, clubName, dest) {
        const lines = [
            I18n.t('ag.mail.u21ok1', { name: p.name }),
            I18n.t('ag.mail.u21ok2', { name: p.name, dest }),
            I18n.t('ag.mail.u21ok3', { name: p.name, dest }),
            I18n.t('ag.mail.u21ok4', { name: p.name, dest }),
            I18n.t('ag.mail.u21ok5', { name: p.name })
        ];
        GameState.addMail({ playerId: p.id, kind: 'news', subject: I18n.t('ag.mail.onSubj', { club: clubName, name: p.name }), body: lines[Math.floor(Rng.next() * lines.length)], ttl: 3 });
    },
    _u21Consent(p) {
        const rel = this.relationship(p.clubId);
        // clubs happily send down fringe/youth players; they resist sending down players they rate/use
        let chance = 0.6 + (rel - 55) / 220
            + (['youth', 'fringe'].includes(p.squadRole) ? 0.25 : 0)
            - (['key', 'starter'].includes(p.squadRole) ? 0.30 : 0);
        return Math.max(0.08, Math.min(0.95, chance));
    },
    sendToU21(p) {
        if (!this.isClient(p)) return { ok: false, message: I18n.t('ag.notClient') };
        if (p.onLoanAt) return { ok: false, message: I18n.t('ag.alreadyAway', { name: p.name }) };
        if (isReserveClub(p.clubId)) return { ok: false, message: I18n.t('ag.u21.alreadyReserve', { name: p.name, club: Clubs.getClubById(p.clubId)?.name }) };
        const reserve = reserveClubFor(p.clubId);   // a REAL reserve/B side in the league pyramid, or null (only a synthetic U21 otherwise)
        // A player past the youth window (22+) can only drop to a reserve that ACTUALLY exists as a team,
        // never a virtual U21 — e.g. a 34yo at FC Basel can join Basel U21, but one at Thun cannot.
        if (p.age > 21 && !reserve) return { ok: false, message: I18n.t('ag.u21.tooOldNoReserve', { name: p.name, club: Clubs.getClubById(p.clubId)?.name || '' }) };
        if (this.onCooldown(p, 'u21send')) return { ok: false, message: I18n.t('ag.u21.cooldown') };
        this.setCooldown(p, 'u21send');
        const seniorName = Clubs.getClubById(p.clubId)?.name || '';
        // the club has to agree to drop him to the youth/reserve setup
        if (Rng.next() > this._u21Consent(p)) {
            this.changeRelationship(p.clubId, -1);
            const no = [
                I18n.t('ag.mail.u21no1', { name: p.name }),
                I18n.t('ag.mail.u21no2', { name: p.name }),
                I18n.t('ag.mail.u21no3', { name: p.name })
            ];
            GameState.addMail({ playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('ag.mail.onSubj', { club: seniorName, name: p.name }), body: no[Math.floor(Rng.next() * no.length)], ttl: 4 });
            return { ok: false, message: I18n.t('ag.u21.refused', { club: seniorName, name: p.name }) };
        }
        if (reserve) {
            p.onLoanAt = reserve.id; p.loanUntilSeason = GameState.seasonStartYear; p.loanMid = false; p.loanRole = 'starter';
            GameState.addLog(I18n.t('ag.log.sentReserves', { name: p.name, club: reserve.name }), 'loan');
            this._u21ClubReaction(p, seniorName, reserve.name);
            return { ok: true, message: I18n.t('ag.u21.joinedReserve', { name: p.name, club: reserve.name }) };
        }
        p.onLoanAt = 'u21:' + p.clubId; p.loanUntilSeason = GameState.seasonStartYear; p.loanMid = false; p.loanRole = 'starter';
        const jong = youthTeamName(p.clubId);
        GameState.addLog(I18n.t('ag.log.sentJong', { name: p.name, club: jong }), 'loan');
        this._u21ClubReaction(p, seniorName, jong);
        return { ok: true, message: I18n.t('ag.u21.joinedJong', { name: p.name, club: jong }) };
    },
    // Sub-professional youth wage: below this, a promotion earns a proper first-team contract; at or
    // above it he's already on pro money and is simply pulled up on his existing deal.
    PRO_WAGE_FLOOR: 2000,
    // Move a client up to the senior squad. Returns { pro, wage } describing whether a new professional
    // contract was handed out (only when he was on a sub-professional youth wage).
    _promoteToSenior(p, parent) {
        const wasWage = p.wage || 0;
        p.clubId = parent.id; p.clubTierAtJoin = parent.tier;
        p.onLoanAt = null; p.loanUntilSeason = null; p.loanMid = false; p.loanRole = null; p._loanOk = false;
        p.squadRole = 'fringe';
        if (wasWage < this.PRO_WAGE_FLOOR) {
            const pro = Math.max(2500, this.offeredWage(p, parent, { loyalty: false, jitter: false }));
            p.wage = pro; p.contractUntilSeason = GameState.seasonStartYear + 2; p._contractAbility = p.ability; delete p._oldWages;
            if (p.agentId === 'me' && typeof recordWagePoint === 'function') recordWagePoint(p);
            // his first professional contract is a life moment, not just a ledger entry
            if (p.agentId === 'me' && typeof Dialogue !== 'undefined') Dialogue.queueMoment({ type: 'procontract', playerId: p.id });
            return { pro: true, wage: pro };
        }
        return { pro: false, wage: wasWage };
    },
    // a client at a reserve side can ask to be pulled up to the senior team — possible any time of
    // year (an internal move within the same club family, nothing to do with the transfer window)
    requestPromotion(p) {
        if (!this.isClient(p)) return { ok: false, message: I18n.t('ag.notClient') };
        if (!isReserveClub(p.clubId)) return { ok: false, message: I18n.t('ag.promote.notReserve', { name: p.name }) };
        if (p.onLoanAt) return { ok: false, message: I18n.t('ag.promote.away', { name: p.name }) };
        const parent = parentClubForReserve(p.clubId);
        if (!parent) return { ok: false, message: I18n.t('ag.promote.noParent', { club: Clubs.getClubById(p.clubId)?.name }) };
        const res = this._promoteToSenior(p, parent);
        GameState.addLog(I18n.t('ag.log.promoted', { name: p.name, club: parent.name, pro: res.pro ? I18n.t('ag.log.promotedPro', { wage: UI.money(res.wage) }) : '' }), 'sign');
        GameState.addMail({
            playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('ag.mail.promoteSubj', { club: parent.name, name: p.name }),
            body: res.pro
                ? I18n.t('ag.mail.promoteBodyPro', { club: parent.name, name: p.name, wage: UI.money(res.wage) })
                : I18n.t('ag.mail.promoteBodyNoPro', { club: parent.name, name: p.name }), ttl: 4
        });
        return {
            ok: true, message: res.pro
                ? I18n.t('ag.promote.donePro', { name: p.name, club: parent.name, wage: UI.money(res.wage) })
                : I18n.t('ag.promote.doneNoPro', { name: p.name, club: parent.name })
        };
    },
    // ask the parent club to pull a player back up from the U21/reserves early (e.g. to loan him out properly)
    requestU21Recall(p) {
        if (!this.isClient(p)) return { ok: false, message: I18n.t('ag.notClient') };
        if (!p.onLoanAt || !(isU21Loan(p) || isReserveClub(p.onLoanAt))) return { ok: false, message: I18n.t('ag.recall.notYouth', { name: p.name }) };
        if (this.onCooldown(p, 'u21recall')) return { ok: false, message: I18n.t('ag.recall.cooldown') };
        this.setCooldown(p, 'u21recall');
        const club = Clubs.getClubById(p.clubId);
        const dest = Clubs.getClubById(p.onLoanAt);
        const destName = dest ? dest.name : youthTeamName(p.clubId);
        const clubName = club ? club.name : I18n.t('ag.hisClub');
        const rel = this.relationship(p.clubId);
        let chance = 0.35 + (rel - 55) / 200 + (['starter', 'key'].includes(p.squadRole) ? 0.15 : -0.1);
        chance = Math.max(0.08, Math.min(0.85, chance));
        if (Rng.next() < chance) {
            p.onLoanAt = null; p.loanUntilSeason = null; p.loanMid = false; p.loanRole = null;
            p.squadRole = 'fringe';
            // stepping up from the youth side on a sub-professional wage earns a proper first-team deal;
            // one already on pro money is just pulled up as he is
            let proNote = '';
            if ((p.wage || 0) < this.PRO_WAGE_FLOOR && club) {
                const pro = Math.max(2500, this.offeredWage(p, club, { loyalty: false, jitter: false }));
                p.wage = pro; p.contractUntilSeason = GameState.seasonStartYear + 2; p._contractAbility = p.ability; delete p._oldWages;
                if (p.agentId === 'me' && typeof recordWagePoint === 'function') recordWagePoint(p);
                if (p.agentId === 'me' && typeof Dialogue !== 'undefined') Dialogue.queueMoment({ type: 'procontract', playerId: p.id });
                proNote = I18n.t('ag.recall.proNote', { amt: UI.money(pro) });
            }
            GameState.addLog(I18n.t('ag.log.recalled', { club: clubName, name: p.name, dest: destName, pro: proNote }), 'info');
            GameState.addMail({ playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('ag.mail.recallSubj', { club: clubName, name: p.name }), body: I18n.t('ag.mail.recallBody', { club: clubName, name: p.name, dest: destName, pro: proNote }), ttl: 4 });
            return { ok: true, message: I18n.t('ag.recall.done', { club: clubName, name: p.name, dest: destName, pro: proNote }) };
        }
        this.changeRelationship(p.clubId, -1);
        return { ok: false, message: I18n.t('ag.recall.declined', { club: clubName, name: p.name, dest: destName }) };
    },
    // loan duration options depend on the open window (summer: any; winter: half-steps only).
    // Pass the player to also drop any duration that would run past his parent-club contract
    // (e.g. a 2-season loan when only 1 season remains on his deal) - he can't be out on loan
    // longer than he's actually contracted to the club doing the loaning.
    loanDurationOptions(p) {
        const w = GameState.week;
        let opts;
        if (w >= 1 && w <= 6) opts = [{ code: '0.5', label: 'Half season' }, { code: '1', label: '1 season' }, { code: '1.5', label: '1.5 seasons' }, { code: '2', label: '2 seasons' }];
        else if (w >= 28 && w <= 33) opts = [{ code: '0.5', label: 'Rest of season' }, { code: '1.5', label: '1.5 seasons' }];
        // loans can be arranged any time of year — offer sensible defaults outside the main windows
        else if (w >= 48) opts = [{ code: '1', label: 'Next season' }, { code: '2', label: '2 seasons' }];
        else opts = [{ code: '0.5', label: 'Rest of season' }, { code: '1.5', label: 'Through next season' }];
        if (p && p.contractUntilSeason != null) opts = opts.filter(o => this.computeLoanEnd(o.code).until < p.contractUntilSeason);
        return opts;
    },
    // localized label for a licence/loan duration option ('dur.<slug>'), falling back to the English label
    DUR_SLUG: { '1 season': 's1', '2 seasons': 's2', '3 seasons': 's3', 'Half season': 'half', '1.5 seasons': 's15', 'Rest of season': 'rest', 'Next season': 'next', 'Through next season': 'through' },
    durLabel(en) {
        const slug = this.DUR_SLUG[en];
        if (!slug || typeof I18n === 'undefined') return en;
        const s = I18n.t('dur.' + slug);
        return s === 'dur.' + slug ? en : s;
    },
    // localized "N year"/"N years" count phrase
    yrs(n) { return I18n.t(n === 1 ? 'unit.yr' : 'unit.yrs', { n }); },
    // returns { until, mid } describing when the loan ends
    computeLoanEnd(code) {
        const Y = GameState.seasonStartYear, w = GameState.week, summer = (w >= 1 && w <= 6);
        if (summer) {
            if (code === '0.5') return { until: Y, mid: true };       // ends winter of this season
            if (code === '1') return { until: Y, mid: false };        // ends at next summer
            if (code === '1.5') return { until: Y + 1, mid: true };   // ends winter of next season
            return { until: Y + 1, mid: false };                      // 2 seasons
        }
        // winter window
        if (code === '0.5') return { until: Y, mid: false };          // rest of this season
        return { until: Y + 1, mid: false };                          // 1.5 seasons
    },
    _findLoanClub(p, parent) {
        // clubs a rung or two below the parent that would actually give him a role; may be none
        const pool = Clubs.allClubs.filter(c => c.id !== parent.id && c.reputation <= parent.reputation + 2 && ROLE_ORDER.indexOf(this.maxRoleAt(p, c)) >= ROLE_ORDER.indexOf('fringe'));
        if (!pool.length) return null;
        // weighted toward the parent club's own country and its neighbours (item: domestic loans)
        const parentCountry = (parent && parent.country) || GameState.homeCountry;
        return this._weightedLoanPicks(pool, parentCountry, p.ability, 1)[0] || null;
    },

    // ---------- shop player to ANY club, in any country ----------
    shopPlayer(p, targetClubId) {
        if (!this.isClient(p)) return { ok: false, message: I18n.t('ag.notClient') };
        // out on loan: nobody talks about a permanent move until he's back (his own U21 / B team is no loan)
        if (awayOnLoan(p)) return { ok: false, message: I18n.t('ag.shop.awayLoan', { name: p.name, club: UI.clubName ? UI.clubName(p.onLoanAt) : I18n.t('ag.anotherClub') }) };
        const parent = Clubs.getClubById(p.clubId);
        const target = Clubs.getClubById(targetClubId);
        if (!target) return { ok: false, message: I18n.t('ag.unknownClub') };
        { const no = this._rivalRefusal(p, target); if (no) return no; }   // he will not even be offered there
        if (target.id === p.clubId) return { ok: true, interested: false, message: I18n.t('ag.alreadyHave', { target: target.name }) };
        if (this.onCooldown(p, 'shop:' + target.id)) return { ok: false, message: I18n.t('ag.shop.cooldown', { target: target.name, name: p.name }) };
        this.setCooldown(p, 'shop:' + target.id);

        const potRead = p.potential + Math.round((Rng.next() - 0.5) * 16);
        const perceived = p.ability + 0.5 * Math.max(0, potRead - p.ability);
        // a transfer-listed player is explicitly up for sale — shopping him around is
        // exactly what the club expects an agent to do, so it never offends them. Only
        // shopping a player who ISN'T listed (going behind the club's back) risks it.
        const discovered = !p.transferListed && Rng.next() < 0.5;
        // the parent club's betrayal hit lands only ONCE per shopping campaign, no matter how many clubs
        // you pitch him to — pitching 45 clubs and being rumbled by ten of them is still a single −15,
        // not −150. Keyed to the current transfer window so a fresh campaign later can sting again.
        const shopKey = GameState.transferWindowKey ? GameState.transferWindowKey() : GameState.seasonStartYear;
        const alreadyExposed = p._shopExposedWin === shopKey;
        let msg = '';
        if (discovered && parent && !alreadyExposed) { this.changeRelationship(parent.id, -15); p._shopExposedWin = shopKey; msg += `${parent.name} found out and feels betrayed (relationship −15). `; }
        else if (discovered && parent) { msg += `${parent.name} are aware you're shopping ${p.name} around. `; }

        const free = this.isFreeAgent(p);
        // A FREE AGENT has no fee — a club that can't take him on can't afford his WAGES, not a fee.
        // Even then most clubs will still table a low-wage contract rather than walk away; only a minority
        // decide the wages are out of reach and pass entirely.
        const wageTight = free && this.offeredWage(p, target, { loyalty: false, jitter: false }) > this.maxClubWage(p, target);
        // Affordability only bites at the very top of the market: below 94 ability essentially every
        // club that rates him can fund the deal (superclubs have near-bottomless wallets, see buyerMaxFee).
        const canPriceOut = p.ability >= 94;
        // even the friendliest fee estimate is beyond what this club/league can fund (permanent deals only)
        if (!free && canPriceOut && this.playerValue(p) * 0.6 > this.buyerMaxFee(target)) {
            return { ok: true, interested: false, message: msg + `${target.name} rate him but can't afford the fee.` };
        }
        // not good enough right now to dislodge their current XI
        if (perceived < target.reputation - 6) {
            return { ok: true, interested: false, message: msg + `${target.name} say they don't need a player like ${p.name} right now.` };
        }
        if (wageTight && canPriceOut && Rng.next() < 0.3) {
            return { ok: true, interested: false, message: msg + `${target.name} like ${p.name} but can't afford his wages.` };
        }
        // most clubs pass — only a minority bite on any given pitch. Being persistent (re-shopping
        // week after week) gives fresh rolls, so a club can still come round; blanket-pitching a whole
        // division no longer floods you with offers. Transfer-listed players draw clearly more interest.
        const biteChance = p.transferListed ? 0.42 : 0.20;
        if (Rng.next() >= biteChance) return { ok: true, interested: false, message: msg + `${target.name} didn't bite this time.` };

        // a stage-2+ club case means he's publicly known to want out — the club's own asking
        // price softens too (a smaller cut than the incoming-bid discount, since this is the
        // agent choosing to sell rather than the market pricing in his unhappiness)
        let fee = free ? 0 : this.estimateFee(p, target, { skipCaseDiscount: true });
        if (!free && p.moraleCase && p.moraleCase.dim === 'club' && p.moraleCase.stage >= 2) {
            fee = Math.max(500, Math.round(fee * MORALE.STAGE2_CLUB_ASK_MULT / 500) * 500);
        }
        const offer = this._offerObj(p, parent ? parent.id : null, target.id, fee, { initiatedByAgent: true });
        // a wage-tight club that still bites offers what it CAN pay — a low-wage contract
        if (wageTight) offer.proposedWage = Math.max(30, Math.round(this.maxClubWage(p, target) * (0.85 + Rng.next() * 0.1) / 10) * 10);
        GameState.addMail({ playerId: p.id, kind: 'transfer', subject: free ? I18n.t('ag.mail.offerContractSubj', { target: target.name, name: p.name }) : I18n.t('ag.mail.offerWantSubj', { target: target.name, name: p.name }), offer, persistence: 1, ttl: 2 });
        GameState.addLog(free ? I18n.t('ag.log.offerFree', { target: target.name, name: p.name, wage: UI.money(offer.proposedWage) }) : I18n.t('ag.log.offerFee', { target: target.name, fee: UI.money(fee), name: p.name }), 'offer');
        const tail = free ? `offering €${UI.money(offer.proposedWage)}/wk${wageTight ? ' (a reduced deal — his usual wages are a stretch for them)' : ''}` : `offer in your inbox (€${UI.money(fee)})`;
        return { ok: true, interested: true, message: msg + `${target.name} are interested — ${tail}.` };
    },

    // whether the "loan" mode is available in Shop-to-clubs: the parent club must first have
    // sanctioned a loan (via requestLoan), and he can't already be out or mid-transfer.
    canLoanShop(p) { return this.isClient(p) && !p.pendingTransfer && !(p.onLoanAt && !isU21Loan(p)) && !!p._loanOk; },

    // ---------- shop player OUT ON LOAN to a chosen club ----------
    shopPlayerLoan(p, targetClubId) {
        if (!this.isClient(p)) return { ok: false, message: I18n.t('ag.notClient') };
        if (p.pendingTransfer) return { ok: false, message: I18n.t('ag.loanShop.pendingTransfer', { name: p.name }) };
        if (p.onLoanAt && !isU21Loan(p)) return { ok: false, message: I18n.t('ag.loanShop.alreadyOut', { name: p.name }) };
        if (!p._loanOk) return { ok: false, message: I18n.t('ag.loanShop.notSanctioned', { club: Clubs.getClubById(p.clubId)?.name || I18n.t('ag.hisClub') }) };
        const target = Clubs.getClubById(targetClubId);
        if (!target) return { ok: false, message: I18n.t('ag.unknownClub') };
        { const no = this._rivalRefusal(p, target); if (no) return no; }
        if (target.id === p.clubId) return { ok: true, interested: false, message: I18n.t('ag.alreadyHave', { target: target.name }) };
        if (this.clubHasMyPlayerAtPos(target.id, p.position, p.id)) return { ok: true, interested: false, message: I18n.t('ag.loanShop.samePos', { target: target.name }) };
        if (this.onCooldown(p, 'loanshop:' + target.id)) return { ok: false, message: I18n.t('ag.loanShop.cooldown', { target: target.name, name: p.name }) };
        this.setCooldown(p, 'loanshop:' + target.id);
        const role = this.maxRoleAt(p, target);
        if (!(role === 'key' || role === 'starter' || role === 'rotation'))
            return { ok: true, interested: false, message: I18n.t('ag.loanShop.noGameTime', { target: target.name, name: p.name }) };
        // loans bite a little more readily than permanent deals (lower commitment), but still selective.
        // The walkthrough waits for an offer before it can continue, so during the tour every club bites —
        // otherwise a run where nobody fancied him would strand the player on that step for good.
        if (!GameState.demoMode && Rng.next() >= 0.42) return { ok: true, interested: false, message: I18n.t('ag.loanShop.passed', { target: target.name, name: p.name }) };
        if (GameState.inbox.find(m => m.kind === 'loan' && m.offer.playerId === p.id && m.offer.toClubId === target.id))
            return { ok: true, interested: false, message: I18n.t('ag.loanShop.existing', { target: target.name, name: p.name }) };
        // the walkthrough's player is promised a place in the team by whoever wants him (demoLoanRole)
        const promised = (GameState.demoMode && p.demoLoanRole) || role;
        GameState.addMail({ playerId: p.id, kind: 'loan', subject: I18n.t('ag.mail.loanWantSubj', { target: target.name, name: p.name }), offer: { playerId: p.id, fromClubId: p.clubId, toClubId: target.id, role: promised }, persistence: 0, ttl: 3 });
        GameState.addLog(I18n.t('ag.log.loanEnquiry', { target: target.name, name: p.name }), 'offer');
        return { ok: true, interested: true, message: I18n.t('ag.loanShop.want', { target: target.name, name: p.name }) };
    },

    // ---------- contract renewal request (to parent club) ----------
    requestRenewalTalks(p) {
        if (!this.isClient(p)) return { ok: false, message: I18n.t('ag.notClient') };
        const club = Clubs.getClubById(p.clubId);
        if (!club) return { ok: false, message: I18n.t('ag.noClub') };
        if (this.onCooldown(p, 'renewal')) return { ok: false, message: I18n.t('ag.renew.cooldown', { club: club.name }) };
        this.setCooldown(p, 'renewal');
        // a stage-2+ wage case means he's formally demanded this renewal — a refusal now visibly
        // sours his view of the club, on top of the normal rejection
        const wageCaseOpen = p.moraleCase && p.moraleCase.dim === 'wage' && p.moraleCase.stage >= 2;
        const refuse = (msg) => { if (wageCaseOpen) p.morale.club = Math.max(0, p.morale.club + MORALE.STAGE2_WAGE_CLUB_PENALTY); return { ok: false, message: msg }; };
        const seasonsLeft = (p.contractUntilSeason ?? GameState.seasonStartYear) - GameState.seasonStartYear;
        // a player who has outgrown his contract (see outgrownContract) always gets talks, and his new role
        const outgrown = this.outgrownContract(p, club);
        if (!outgrown) {
            if (seasonsLeft > 2 && Rng.next() < 0.7) return refuse(I18n.t('ag.renew.plentyLeft', { club: club.name }));
            if (Rng.next() < (this.RENEW_NOPLANS[p.squadRole] || 0) * this.renewFormMult(p).noPlans) return refuse(I18n.t('ag.renew.notPlanning', { club: club.name, name: p.name }));
            if (this.renewalStance(p, club) === 'release') return refuse(I18n.t('ag.renew.noPlans', { club: club.name, name: p.name }));
        }
        // a renewal reflects loyalty and recent form (and the club's stance and budget)
        const proposedWage = this.renewalWage(p, club);
        const proposedTermSeasons = Math.min(2 + Math.floor(Rng.next() * 2), this.maxContractTerm(p, club));
        const offer = { playerId: p.id, clubId: club.id, proposedWage, proposedTermSeasons };
        if (outgrown) offer.proposedRole = this.clubRoleCeiling(p, club);
        GameState.addMail({ playerId: p.id, kind: 'renewal', subject: I18n.t('ag.mail.renewalSubj', { name: p.name, club: club.name }), offer, persistence: 0, ttl: 3 });
        return { ok: true, message: outgrown ? I18n.t('ag.renew.outgrown', { club: club.name, name: p.name }) : I18n.t('ag.renew.open', { club: club.name }) };
    },

    // How much a raw ability-to-potential gap should move a price, scaled down for low-ability
    // players. An ability-24 kid with a 30-point gap to his cap is a hopeful punt — nobody has
    // seen him do anything yet — while an ability-60 player with the same gap has already shown
    // he can perform; the same gap shouldn't buy the same premium. Full weight from ability 60 up
    // (roughly "good enough to matter" on the game's own ability bands), tapering below that.
    potentialConfidence(ability) {
        return Math.max(0.3, Math.min(1, ability / 60));
    },
    // a wonderkid worth a huge fee should command a wage to match, not just one set by his current ability:
    // the same potential-gap/age logic behind playerValue(), scaled down to a sane wage multiplier
    wagePotentialFactor(p) {
        const potGap = Math.max(0, (p.potential || p.ability) - p.ability);
        const potWeight = p.age <= 21 ? 1.3 : p.age <= 25 ? 0.8 : p.age <= 28 ? 0.4 : 0.15;
        return 1 + potGap * 0.06 * potWeight * this.potentialConfidence(p.ability);
    },

    // ---------- wage market factors (loyalty · form · country · youth caps) ----------
    // The most recent MEANINGFUL season average — the current one once it has real minutes, else the
    // last completed campaign. Drives both the performance wage bonus and the higher-value transfer pull.
    // The season his form is judged on: this one once he has 10 games in it, otherwise last one.
    recentSeason(p) {
        const y = GameState.seasonStartYear;
        const cur = seasonTotals(p, y);
        if (cur.apps >= 10) return { avg: cur.avg, apps: cur.apps };
        const prev = seasonTotals(p, y - 1);
        if (prev.apps >= 10) return { avg: prev.avg, apps: prev.apps };
        return cur.apps > 0 ? { avg: cur.avg, apps: cur.apps } : { avg: prev.avg || 0, apps: prev.apps || 0 };
    },
    recentSeasonRating(p) { return this.recentSeason(p).avg; },
    // His form over roughly his last FORM_WINDOW club games: this season's, topped up with last season's
    // average to reach the window (stats are kept per season, not per game). { avg, apps }.
    FORM_WINDOW: 25,
    recentForm(p) {
        const y = GameState.seasonStartYear, cur = seasonTotals(p, y), prev = seasonTotals(p, y - 1);
        const take = Math.min(prev.apps, Math.max(0, this.FORM_WINDOW - cur.apps));
        const apps = cur.apps + take;
        return { apps, avg: apps ? (cur.ratingSum + prev.avg * take) / apps : 0 };
    },
    // Renewal refusals follow form (the same bands as a listing): an in-form player is never "not in
    // our plans" and rarely let go; a bad run makes both likelier. Under RENEW_FORM_MIN_APPS the club
    // has nothing to judge him on: x1.
    RENEW_RELEASE: { key: 0.01, starter: 0.05, youth: 0.10, rotation: 0.20, fringe: 0.45 },
    RENEW_NOPLANS: { fringe: 0.5, rotation: 0.2 },
    RENEW_FORM_MULT: { inForm: { noPlans: 0, release: 0.25 }, steady: { noPlans: 0.6, release: 0.6 }, poor: { noPlans: 1.3, release: 1.5 }, abysmal: { noPlans: 1.6, release: 2.2 } },
    RENEW_FORM_MIN_APPS: 8, RENEW_RELEASE_CAP: 0.8,
    renewFormMult(p) {
        const f = this.recentForm(p);
        if (f.apps < this.RENEW_FORM_MIN_APPS) return { noPlans: 1, release: 1 };
        const band = this.LIST_BANDS.find(b => f.avg >= b.from) || this.LIST_BANDS[this.LIST_BANDS.length - 1];
        return this.RENEW_FORM_MULT[band.key];
    },
    // ---- how much a club means to a player (patience on its bench; later also how keen he is on a move) ----
    // relief < 1 makes the bench hurt less: a clearly bigger or elite club, a club that serves his ambition
    // (whether or not he has told you), generous pay, a modest agreed role, and age 32+. That relief fades the
    // longer he sits there (full in his first season, half in the second, gone in the third; 20% slower at an
    // elite club). impatience > 1 makes it hurt more and never fades: a club below his level, age 21 or under.
    FIT: {
        statureElite: { rep: 85, gap: 10, f: 0.40 }, statureBig: { gap: 10, f: 0.60 }, statureUp: { gap: 5, f: 0.80 },
        statureDown: { gap: -5, f: 1.15 }, statureWayDown: { gap: -10, f: 1.30 },
        ambition: { dreamclub: 0.4, boyhood: 0.5, league: 0.6, europe: 0.6, title: 0.6, cup: 0.75 },
        payHigh: { ratio: 1.5, f: 0.80 }, payUp: { ratio: 1.2, f: 0.90 },
        role: { key: 1, starter: 1, rotation: 0.55, fringe: 0.5, youth: 0.5 },
        veteran: { age: 32, f: 0.7 }, youngster: { age: 21, f: 1.1 },
        fade: 0.5, fadeElite: 0.4,     // relief lost per season at the club
        floorElite: 0, floorVeteran: 1,   // share of the relief that never fades (at an elite club / at 32+): a veteran back-up stays content
        min: 0.1, max: 1.3,            // the bench multiplier: 0.1 very patient ... 1.3 very impatient
    },
    _inEuropeNow(clubId) {
        const ed = GameState.league && GameState.league.europe;
        if (!ed || !ed.comps) return false;
        return ['UCL', 'UEL', 'UECL'].some(k => { const c = ed.comps[k]; return c && (c.table || []).some(r => (r.clubId || r) === clubId); });
    },
    // seasons he has already completed at his current club (0 = this is his first season there)
    _seasonsHere(p, clubId) {
        if (p._clubSince != null && p.clubId === clubId) {
            const since = Math.floor((p._clubSince - 1) / 52), now = Math.floor((GameState.absWeek() - 1) / 52);   // weeks 1-52 are one season
            return Math.max(0, now - since);
        }
        let n = 0;
        Object.keys(p.stats || {}).forEach(y => { if (+y < GameState.seasonStartYear && Object.values(p.stats[y]).some(st => st.clubId === clubId && !st.loan)) n++; });
        return n;
    },
    // does this club serve the ambition he holds? (facts are only read, never created here)
    _ambitionFit(p, club) {
        const a = p.facts && p.facts.ambition; if (!a || a.fulfilled) return 1;
        const F = this.FIT.ambition;
        const rankInDiv = () => Clubs.getClubsByDivision(club.division).filter(c => c.reputation > club.reputation).length;   // 0 = the favourite
        const fav = p.facts.favClub && p.facts.favClub.clubId;
        if (a.type === 'dreamclub' && a.clubId === club.id) return F.dreamclub;
        if (a.type === 'boyhood' && fav === club.id) return F.boyhood;
        if (a.type === 'league' && a.div && club.division === a.div) return F.league;
        if (a.type === 'europe' && this._inEuropeNow(club.id)) return F.europe;
        if (a.type === 'title' && club.tier === 1 && rankInDiv() <= 2) return F.title;
        if (a.type === 'cup' && rankInDiv() <= 3) return F.cup;
        return 1;
    },
    clubFit(p, club, opts) {
        opts = opts || {};
        const F = this.FIT, out = { relief: 1, impatience: 1, reasons: [] };
        if (!p || !club) return Object.assign(out, { patience: 1 });
        const gap = club.reputation - p.ability, elite = club.reputation >= F.statureElite.rep && gap >= F.statureElite.gap;
        let stature = 1;
        if (elite) stature = F.statureElite.f; else if (gap >= F.statureBig.gap) stature = F.statureBig.f; else if (gap >= F.statureUp.gap) stature = F.statureUp.f;
        else if (gap <= F.statureWayDown.gap) stature = F.statureWayDown.f; else if (gap <= F.statureDown.gap) stature = F.statureDown.f;
        if (stature < 1) { out.relief *= stature; out.reasons.push(elite ? 'elite' : 'stepUp'); } else if (stature > 1) { out.impatience *= stature; out.reasons.push('stepDown'); }
        const amb = this._ambitionFit(p, club); if (amb < 1) { out.relief *= amb; out.reasons.push('ambition'); }
        const market = this.marketWage ? this.marketWage(p, club) : 0, ratio = market ? (opts.wage != null ? opts.wage : (p.wage || 0)) / market : 1;
        if (ratio >= F.payHigh.ratio) { out.relief *= F.payHigh.f; out.reasons.push('pay'); } else if (ratio >= F.payUp.ratio) { out.relief *= F.payUp.f; out.reasons.push('pay'); }
        const role = opts.role || (p.onLoanAt === club.id ? p.loanRole : p.squadRole) || 'starter';
        out.relief *= (F.role[role] != null ? F.role[role] : 1);
        if ((p.age || 0) >= F.veteran.age) out.relief *= F.veteran.f;
        else if ((p.age || 0) <= F.youngster.age) out.impatience *= F.youngster.f;
        const floor = Math.max(elite ? F.floorElite : 0, (p.age || 0) >= F.veteran.age ? F.floorVeteran : 0);
        const strength = opts.fresh ? 1 : Math.max(floor, 1 - (elite ? F.fadeElite : F.fade) * this._seasonsHere(p, club.id));
        out.elite = elite; out.strength = strength;
        out.patience = Math.max(F.min, Math.min(F.max, (1 - strength * (1 - out.relief)) * out.impatience));
        return out;
    },
    // ---- how keen he is on a move (the tag on transfer and loan offers) ----
    // A score from what the club means to him against where he is now: its stature, his ambition (the truth,
    // whether or not he has told you), the role offered (a bench role hurts less at a club he'd be patient at),
    // the pay, a move abroad for a homebody or an adventurer, and whether he wants out where he is.
    // Shown as 2 to 5 stars in half steps (below 2 a move would not be on the table): the score maps linearly,
    // -2.5 or lower = 2 stars, +0.5 = 3.5, +3.5 or higher = 5. reasons = the two strongest factors.
    KEEN: { ambition: { dreamclub: 4, boyhood: 3, league: 2.5, europe: 1.5, title: 1.5, cup: 0.8 }, leaveDream: -2,
        role: { key: 1.5, starter: 1, rotation: -1, fringe: -2, youth: -2.5 },
        stars: { lo: -2.5, hi: 3.5 },   // the score at 2 stars and at 5 stars
        // a LOAN is about playing time at a sensible level: the club is judged against his own ability (far below
        // him is unattractive even as a starter), and the role weighs more than in a transfer
        loanRole: { key: 2.5, starter: 2, rotation: -1, fringe: -2.5, youth: -3 }, loanUp: 6, loanDown: 6, loanDownCap: -4,
        stepUp: 4, stepDown: 8,        // reputation points per score point: a step up counts twice as much as a step down
        pay: 3, homebody: -1,          // +50% pay = +1.5, which can outweigh a homebody's reluctance to move abroad
        arrival: 10 },                  // club morale on arrival: -10 at 2 stars, 0 at 3.5, +10 at 5 stars
    // ---- a move to a rival ----
    // A rival (Rivalries.between: same country, a derby or an old rivalry) of a club he belongs to: the one he
    // is at, one he has played senior games for, or his boyhood club. Who he is decides how he takes it:
    // 'no' = he will not go (the deal cannot be agreed, and he never forces such a move himself), a number =
    // keenness he loses (moveKeenness). A mercenary as his main trait does not care, whatever his second.
    RIVAL_MOVE: {
        loyal: { current: 'no', former: 'no', boyhood: 'no' },
        hothead: { current: 'no', former: -1.5, boyhood: -1.5 },
        homebody: { current: -1.5, former: -1, boyhood: -1.5 },
        professional: { current: -1 },
        humble: { current: -1 },
        adventurer: { current: -0.5 },
        showman: {},
        mercenary: {},
    },
    rivalTies(p, toClub) {
        if (!p || !toClub || typeof Rivalries === 'undefined') return [];
        const ties = [], seen = new Set();
        const test = (id, kind) => {
            if (!id || id === toClub.id || seen.has(id)) return;
            seen.add(id);
            const c = Clubs.getClubById(id);
            if (c && Rivalries.between(c, toClub)) ties.push({ kind, club: c });
        };
        test(p.clubId, 'current');
        if (typeof careerByClub === 'function') careerByClub(p).forEach(m => { if (!m.youth && m.agg && m.agg.apps > 0) test(m.clubId, 'former'); });
        const fav = p.facts && p.facts.favClub;
        if (fav && fav.clubId) test(fav.clubId, 'boyhood');
        return ties;
    },
    // { tie, refuse (the tie he refuses over, or null), w (keenness, <= 0) } or null when no rival is involved
    rivalStance(p, toClub) {
        const ties = this.rivalTies(p, toClub); if (!ties.length) return null;
        const pe = (typeof Dialogue !== 'undefined' && Dialogue.ensurePersonality) ? Dialogue.ensurePersonality(p) : (p.personality || {});
        if (pe.primary === 'mercenary') return { tie: ties[0], refuse: null, w: 0 };
        let refuse = null, w = 0;
        ties.forEach(t => [pe.primary, pe.secondary].forEach(tr => {
            const r = ((tr && this.RIVAL_MOVE[tr]) || {})[t.kind];
            if (r === 'no') refuse = refuse || t; else if (typeof r === 'number') w = Math.min(w, r);
        }));
        return { tie: refuse || ties[0], refuse, w };
    },
    _rivalRefusal(p, toClub) {
        const rv = this.rivalStance(p, toClub);
        return rv && rv.refuse ? { ok: false, rival: true, message: I18n.t('ag.tr.rivalNo', { name: p.name, club: toClub.name, old: rv.refuse.club.name }) } : null;
    },
    moveKeenness(p, toClub, offer) {
        offer = offer || {};
        const K = this.KEEN, cur = Clubs.getClubById(p.clubId), parts = [];
        if (!p || !toClub) return { stars: 3.5, score: 0, reasons: [] };
        const add = (key, w) => { if (w) parts.push({ key, w }); };
        // stature: a transfer against his current club (a free agent against his own level); a loan against his own level
        const curRep = offer.loan ? (p.ability || 50) : cur ? cur.reputation : (p.ability || 50) - 10;
        const dRep = toClub.reputation - curRep;
        if (offer.loan) add(dRep >= 0 ? 'stepUp' : 'stepDown', dRep >= 0 ? Math.min(2, dRep / K.loanUp) : Math.max(K.loanDownCap, dRep / K.loanDown));
        else add(dRep >= 0 ? 'stepUp' : 'stepDown', dRep >= 0 ? Math.min(3, dRep / K.stepUp) : Math.max(-2.5, dRep / K.stepDown));
        const elite = toClub.reputation >= this.FIT.statureElite.rep && toClub.reputation >= curRep;
        if (elite) add('elite', 1.5);   // one of the giants: worth a lot even from a big club
        // his ambition
        const a = p.facts && p.facts.ambition, fav = p.facts && p.facts.favClub;
        let servesAmbition = false;
        if (a && !a.fulfilled) {
            const told = !!a.discovered;
            const hit = servesAmbition = this._ambitionFit(p, toClub) < 1;
            if (hit) {
                const w = K.ambition[a.type] || 1;
                const key = !told && !(a.type === 'boyhood' && fav && fav.discovered) ? 'secret'
                    : a.type === 'dreamclub' ? 'dreamClub' : a.type === 'boyhood' ? 'boyhood' : a.type === 'league' ? 'dreamLeague' : a.type;
                add(key, w);
            }
            if (cur && (a.type === 'dreamclub' && a.clubId === cur.id || a.type === 'boyhood' && fav && fav.clubId === cur.id)) add('leaveDream', K.leaveDream);
        }
        // the role: a bench role hurts less at a club he'd be patient at
        const role = offer.role || 'starter', RT = offer.loan ? K.loanRole : K.role, rw = RT[role] != null ? RT[role] : 0;
        if (rw < 0) add('bench', rw * this.clubFit(p, toClub, { role, wage: offer.wage, fresh: true }).patience);
        else if (rw > 0 && (offer.loan || !['key', 'starter'].includes(p.squadRole))) add('starter', rw);   // a loan is for games
        // the pay (a loan doesn't change it); it weighs a little more with a man who plays for the money
        const D = (typeof Dialogue !== 'undefined') ? Dialogue : null;
        if (!offer.loan && offer.wage && p.wage) {
            const ratio = offer.wage / Math.max(1, p.wage), pw = D ? D.traitMult(p, 'offerPayWeight') : 1;
            add(ratio >= 1 ? 'payUp' : 'payDown', (ratio >= 1 ? Math.min(2.5, (ratio - 1) * K.pay) : Math.max(-3, (ratio - 1) * K.pay)) * pw);
        }
        // the length of the deal, when one is on the table: a long contract suits a man who wants to put
        // down roots and ties down one who wants to keep moving; a short one the reverse. Counted in the
        // stars but never named among the reasons (the key starts with an underscore).
        if (!offer.loan && offer.term && D) {
            const pref = D.traitDelta(p, 'contractLengthLong'), T = (typeof PERSONALITY !== 'undefined') ? PERSONALITY : { TERM_LONG: 4, TERM_SHORT: 2, TERM_SCORE: 6 };
            if (pref) add('_term', (offer.term >= T.TERM_LONG ? pref : offer.term <= T.TERM_SHORT ? -pref : 0) * T.TERM_SCORE);
        }
        // abroad
        const home = cur ? cur.country : (p.facts && p.facts.home);
        // abroad: a homebody would rather not (half as much for a giant), unless it is exactly where his dream points
        if (home && toClub.country !== home && !servesAmbition && D) {
            // (the numbers live in PERSONALITY_EFFECTS.abroadOffer; a harness without that table keeps the old rule)
            const ab = D._effect('abroadOffer') ? D.traitFlat(p, 'abroadOffer') : (D.hasTrait(p, 'homebody') ? K.homebody : D.hasTrait(p, 'adventurer') ? 1 : null);
            if (ab != null && ab < 0) add('abroad', elite ? ab / 2 : ab);
            else if (ab != null && ab > 0) add('adventure', ab);
        }
        // he wants out where he is
        if (p.morale && (p.morale.club < 35 || p.morale.time < 35)) add('wantsOut', 1);
        // a rival of one of his clubs: he will not go, or likes it less
        const rv = this.rivalStance(p, toClub);
        if (rv && rv.refuse) add('rivalNo', -10); else if (rv && rv.w) add('rival', rv.w);
        // you talked to him about it ("Ask his opinion", Dialogue.resolveOpinion): stars he warmed or cooled by
        if (offer.adj) add('_talk', offer.adj * (K.stars.hi - K.stars.lo) / 3);
        const score = parts.reduce((s, x) => s + x.w, 0);
        const S = K.stars, t = Math.max(0, Math.min(1, (score - S.lo) / (S.hi - S.lo)));
        const stars = Math.round((2 + t * 3) * 2) / 2;
        const reasons = parts.filter(x => Math.abs(x.w) >= 0.4 && x.key.charAt(0) !== '_').sort((x, y) => Math.abs(y.w) - Math.abs(x.w)).slice(0, 2).map(x => x.key);
        return { stars, score: Math.round(score * 10) / 10, reasons };
    },
    // the multiplier on a week on the bench at his current club (1 = as before)
    // A humble man takes the bench a little better (PERSONALITY_EFFECTS.benchPatience): more patience
    // is a SMALLER multiplier on the weekly bench tick, so the trait divides.
    benchPatience(p) {
        const base = this.clubFit(p, Clubs.getClubById(effectiveClubId(p))).patience;
        const t = (typeof Dialogue !== 'undefined') ? Dialogue.traitMult(p, 'benchPatience') : 1;
        return t === 1 ? base : Math.max(this.FIT.min, Math.min(this.FIT.max, base / t));
    },
    // Transfer-listed: his club will sell, and the market reads his recent season (rating). The band sets how
    // much likelier a bid is (x the normal weekly chance, during the windows), which clubs bid (relative to his
    // ability; hi null = the usual ceiling) and the price his club accepts (x his value). Too few games for a
    // rating counts as steady.
    LIST_BANDS: [
        { key: 'inForm', from: 6.995, bidMult: 5.5, lo: -6, hi: null, feeMult: 0.90 },
        { key: 'steady', from: 6.505, bidMult: 4.0, lo: -10, hi: 10, feeMult: 0.75 },
        { key: 'poor', from: 6.005, bidMult: 3.0, lo: -13, hi: 2, feeMult: 0.60 },
        { key: 'abysmal', from: -Infinity, bidMult: 2.5, lo: -18, hi: -1, feeMult: 0.40 },
    ],
    LIST_BID_CAP: 0.6,          // the weekly bid chance of a listed player never goes above this
    LIST_WINDOWS: 2,            // a listing ends after this many transfer windows without a sale
    listBand(p) {
        const s = this.recentSeason(p);
        if (!s.avg || s.apps < this.FORM_MIN_APPS) return this.LIST_BANDS[1];
        return this.LIST_BANDS.find(b => s.avg >= b.from) || this.LIST_BANDS[this.LIST_BANDS.length - 1];
    },
    // put on / taken off the transfer list: one place, so the window count always starts fresh
    setTransferListed(p, on) {
        p.transferListed = !!on;
        if (on) { p._listedAbs = GameState.absWeek(); p._listWins = 0; } else { delete p._listedAbs; delete p._listWins; }
    },
    // ---------- form ----------
    // One table drives everything form touches: how many clubs come calling, WHICH clubs they are,
    // what they pay, and what wage they put on the table.
    //
    // `up` / `level` / `down` are weights on the three kinds of buyer, relative to the player:
    //   up    = club rated FORM_TIER_GAP or more ABOVE his ability (he'd be a squad/rotation man)
    //   level = within FORM_TIER_GAP either way (he'd walk into the side)
    //   down  = FORM_TIER_GAP or more BELOW him (he'd be their star)
    //
    // The weights are not just a preference ordering — because the roll's chance is scaled by the
    // MEAN weight across the candidate pool and the buyer is then drawn in proportion to its own
    // weight, each tier's absolute rate of approaches ends up directly proportional to its weight.
    // So `down: 1.15` on a bad season really does mean smaller clubs circle 15% MORE than normal
    // while the clubs above him (`up: 0.10`) all but vanish. See Sim._generateOffers.
    //
    // `widen` stretches the top of the eligible-buyer window (normally ability+16). Only the very
    // best season opens it: clubs plainly too good for him will take him as a squad player.
    // `cool` shortens the quiet period after a bidding round. Without it the form weights barely
    // changed how MANY offers arrive: a client is untouchable for 7-15 weeks afterwards, and with
    // only 17 rollable weeks in a season that ceiling swallowed the whole effect — a hotter player
    // just reached the same cap sooner. Measured before adding it, a 7.3 season drew FEWER bids
    // than a 6.8 one. Clubs come back around faster for a man in form.
    //
    // It only ever shortens, never lengthens: it applies to EVERY tier at once, so a bad season
    // slowing the clock down would have dragged the smaller clubs down with the big ones. Measured
    // at cool 1.30, a bad season cut interest from lesser clubs by 36% when the table promises a
    // 15% RISE. Below steady the clock is left alone and the weights do the work on their own.
    FORM_TIER_GAP: 5,
    FORM_BANDS: [
        //  rating over      up   level  down  value  wage  widen  cool
        { min: 8.00, key: 'outstanding', up: 3.20, level: 1.70, down: 0.80, value: 1.30, wage: 1.60, widen: 10, cool: 0.45 },
        { min: 7.50, key: 'excellent', up: 2.20, level: 1.40, down: 0.90, value: 1.18, wage: 1.30, widen: 0, cool: 0.60 },
        { min: 7.00, key: 'good', up: 1.35, level: 1.15, down: 1.00, value: 1.08, wage: 1.10, widen: 0, cool: 0.80 },
        { min: 6.50, key: 'steady', up: 1.00, level: 1.00, down: 1.00, value: 1.00, wage: 1.00, widen: 0, cool: 1.00 },
        { min: 6.00, key: 'poor', up: 0.55, level: 0.80, down: 1.00, value: 0.92, wage: 0.95, widen: 0, cool: 1.00 },
        { min: -Infinity, key: 'bad', up: 0.10, level: 0.35, down: 1.15, value: 0.80, wage: 0.88, widen: 0, cool: 1.00 },
    ],
    FORM_MIN_APPS: 5,
    NEUTRAL_BAND: null,      // resolved lazily below
    // No real sample yet — a new youth player, a signing who has not featured, a season not under
    // way — reads as STEADY, never as bad. The bands now carry a penalty as well as a bonus, so a
    // rating of 0 or a single-game cameo must not drag his value, wage and suitors down with it.
    formBand(p) {
        const s = this.recentSeason(p);
        if (!this.NEUTRAL_BAND) this.NEUTRAL_BAND = this.FORM_BANDS.filter(b => b.key === 'steady')[0];
        if (!s.avg || s.apps < this.FORM_MIN_APPS) return this.NEUTRAL_BAND;
        for (const b of this.FORM_BANDS) if (s.avg > b.min) return b;
        return this.FORM_BANDS[this.FORM_BANDS.length - 1];
    },
    // A season of >8.00 is worth +60% wage, >7.50 +30%, >7.00 +10% — and a bad one now COSTS him.
    perfWageMult(p) { return this.formBand(p).wage; },
    // In form also lifts a player's market value; out of form it drags it down.
    perfValueMult(p) { return this.formBand(p).value; },
    // Loyalty: +5% per season at the club, growing until 32; from 33 on it sheds 15 points a year down
    // to a 5%-above-normal floor. Only meaningful when re-signing at the SAME club.
    loyaltyMult(p) {
        const years = (typeof Sim !== 'undefined' && Sim._seasonsAtClub) ? Sim._seasonsAtClub(p) : 0;
        let bonus = 0.05 * years;
        if (p.age > 32 && bonus > 0) bonus = Math.max(0.05, bonus - 0.15 * (p.age - 32));
        return 1 + Math.max(0, bonus);
    },
    // A club's wage budget for him, with long service on top: the budget caps what he is worth on the
    // market, and loyalty is paid above it (bounded: at most the budget x his loyalty multiplier), so a
    // player who outgrew his club keeps climbing a little each season instead of flatlining.
    loyalWageCap(p, club) {
        const cap = this.clubWageCap(club);
        return (club && p.clubId === club.id) ? Math.round(cap * this.loyaltyMult(p) / 10) * 10 : cap;
    },
    // 8+ seasons at the club and still in the XI: a renewal holds his wage, it is never cut
    LOYAL_VETERAN_SEASONS: 8,
    loyalVeteran(p, club) {
        return !!club && p.clubId === club.id && ['key', 'starter'].includes(p.squadRole)
            && typeof Sim !== 'undefined' && Sim._seasonsAtClub && Sim._seasonsAtClub(p) >= this.LOYAL_VETERAN_SEASONS;
    },
    // Country pay tendency, with a per-offer jitter so it's a likelihood rather than a fixed law: an
    // English suitor USUALLY outpays a Portuguese one for the same player, but not on literally every bid.
    countryWageMult(club, jitter) {
        let m = clubWageMult(club);   // league tendency, with the super-club override
        if (jitter) m *= 0.9 + Rng.next() * 0.28;
        return m;
    },
    // The wage a club would put on the table for `p`: ability/reputation base × wonderkid premium ×
    // country tendency × recent-form bonus × (loyalty, only when re-signing) — then teenage caps.
    offeredWage(p, club, opts = {}) {
        const rep = club ? club.reputation : 45;
        let w = PlayerGen.wageFor(p.ability, rep) * this.wagePotentialFactor(p);
        w *= this.countryWageMult(club, opts.jitter !== false);
        w *= this.perfWageMult(p);
        w *= this.intlBoost(p);   // a current international
        if (opts.loyalty && club && p.clubId === club.id) w *= this.loyaltyMult(p);
        w = PlayerGen.capYouthWage(w, p.age, rep, p.potential);
        // a club never OPENS at its whole wage budget: it keeps room to be haggled up (see maxClubWage)
        // the teenage hard cap (PlayerGen.YOUTH_WAGE_CAP) is a ceiling too: open below it as well
        const teenCap = PlayerGen.capYouthWage(Infinity, p.age, rep, p.potential);
        const budget = opts.loyalty ? this.loyalWageCap(p, club) : this.clubWageCap(club);   // loyalty is paid on top of the budget
        w = Math.min(w, Math.min(budget, teenCap) * (opts.full ? 1 : this.OPENING_SHARE));   // opts.full: his worth to them, not an opening offer
        return Math.max(30, Math.round(w / 10) * 10);
    },
    // the most of its per-player wage budget a club puts in its OPENING offer; the rest is haggling room
    OPENING_SHARE: 0.8,
    // What a player thinks he is worth (wage morale): what a club at HIS level in his own league would
    // pay, so a strong player at a weak club still knows he is underpaid. It includes the league's wage
    // level (a Swiss player does not measure himself against English wages) and never exceeds what
    // such a club can afford (its wage budget), so it lines up with the offers clubs actually make.
    marketWage(p, club) {
        const lvl = Math.max(club ? club.reputation : 0, p.ability);
        const like = { id: '', reputation: lvl, country: club ? club.country : GameState.homeCountry };
        const w = PlayerGen.wageFor(p.ability, lvl) * clubWageMult(like);
        return Math.max(30, Math.min(w, this.clubWageCap(like)));
    },
    // What HE thinks he is worth, which is what his wage morale measures his pay against: the market wage,
    // shaded by temperament (PERSONALITY_EFFECTS.wageAsk: a showman or a mercenary rates himself higher,
    // a humble man lower) and, at the club he is already at, by loyalty (renewalAtClub: a loyal man asks
    // less of his own club).
    wageAskMult(p, club) {
        if (typeof Dialogue === 'undefined') return 1;
        return Dialogue.traitMult(p, 'wageAsk') * ((club && p.clubId === club.id) ? Dialogue.traitMult(p, 'renewalAtClub') : 1);
    },
    wageExpect(p, club) { return this.marketWage(p, club) * this.wageAskMult(p, club); },
    // A club's wage budget for ONE player: what its reputation (and its league's money) can pay,
    // however good he becomes. A level-wage multiple: 2x below rep 70 (squads top out at ~1.4x),
    // climbing to 3.5x at 80 and 4.5x at 90, so the elite clubs have far deeper pockets. It follows
    // the club's CURRENT reputation, so a club lifted by a squad of good players can pay more.
    clubWageCap(club) {
        if (!club) return Infinity;
        const r = club.reputation;
        const m = r < 70 ? 2.0 : r < 80 ? 2.0 + (r - 70) * 0.15 : Math.min(4.5, 3.5 + (r - 80) * 0.1);
        return Math.max(500, Math.round(PlayerGen.wageFor(r, r) * m * clubWageMult(club) / 10) * 10);
    },
    // How far below the club's level he may still be, by age, before they stop believing he'll make
    // it there (18 and under: always given time; 23+: 10 points)
    RENEW_BELIEF_GAP: { 19: 30, 20: 25, 21: 20, 22: 15 },
    RENEW_HOLD_CHANCE: 0.15,   // a club that could give a raise but would rather just extend on the same wage
    lostBelief(p, club) {
        if (!club || p.age <= 18) return false;
        if (p.squadRole === 'key' || p.squadRole === 'starter') return false;   // he plays: they clearly still rate him
        const allowed = p.age >= 23 ? 10 : this.RENEW_BELIEF_GAP[p.age];
        return club.reputation - p.ability > allowed;
    },
    // What his OWN club makes of a new deal, decided once a season (so asking again changes nothing):
    //   'release' - they let the contract run out: they no longer believe in him, or he costs far more
    //               than he is worth to them, or (sometimes) they simply don't need to
    //   'hold'    - they'd extend, but not spend a cent more than he already earns
    //   'cut'     - a key man paid far over his worth: they'd keep him on what he is worth now
    //   'raise'   - a normal renewal on the market rate
    // `worth` is the market wage there (loyalty and form included), never above the club's budget.
    // A wage only rises while it is below his worth, so renewing on short deals every year can't
    // ratchet it up for ever.
    // Outgrown his contract: +OUTGROWN_GAIN rating since he signed it, or the club would now give him a
    // role OUTGROWN_ROLE_STEPS above the one he has. A club that won't loan or sell him because it rates
    // him has to pay and play him: talks always open, a raise, and the new role.
    OUTGROWN_GAIN: 10, OUTGROWN_ROLE_STEPS: 2,
    contractAbility(p) {
        if (p._contractAbility != null) return p._contractAbility;
        // older saves: his rating when his wage was last set (each contract records a wage point)
        const h = p.history || {}, w = (h.wage || [])[(h.wage || []).length - 1];
        if (!w || !h.ability || !h.ability.length) return null;
        let v = null;
        for (const a of h.ability) { if (a.t <= w.t) v = a.value; else break; }
        return v;
    },
    outgrownContract(p, club) {
        if (!p || !club || awayOnLoan(p) || p.clubId !== club.id) return false;
        const base = this.contractAbility(p);
        if (base != null && p.ability - base >= this.OUTGROWN_GAIN) return true;
        return ROLE_ORDER.indexOf(this.maxRoleAt(p, club)) - ROLE_ORDER.indexOf(p.squadRole) >= this.OUTGROWN_ROLE_STEPS;
    },
    renewalStance(p, club) {
        if (!club) return 'release';
        if (this.outgrownContract(p, club)) return 'raise';
        const y = GameState.seasonStartYear, st = p._renewStance;
        if (st && st.y === y && st.c === club.id) return st.s;
        const worth = this.offeredWage(p, club, { loyalty: true, jitter: false, full: true });
        const role = p.squadRole;
        // a contract signed before the Dec 2026 wage rebalance is judged on the old wage level when it
        // comes to letting him go: wages fell under him, he did not get greedy (_oldWages, set on load)
        const legacy = p._oldWages ? 1 / PlayerGen.wageScale(club.reputation) : 1;
        let s;
        if (this.lostBelief(p, club)) s = 'release';
        else if (p.wage > worth * 1.6 * legacy) s = (role === 'key' || role === 'starter') ? (this.loyalVeteran(p, club) ? 'hold' : 'cut') : 'release';
        else if (p.wage > worth * 1.01) s = 'hold';   // already paid above what he is worth to them
        else {
            const r = Rng.next(), drop = Math.min(this.RENEW_RELEASE_CAP, (this.RENEW_RELEASE[role] ?? 0.45) * this.renewFormMult(p).release);
            s = r < drop ? 'release' : r < drop + this.RENEW_HOLD_CHANCE ? 'hold' : 'raise';
        }
        p._renewStance = { y, c: club.id, s };
        return s;
    },
    // the wage a club opens a renewal at, by its stance
    renewalWage(p, club, bump = 1) {
        const s = this.renewalStance(p, club), cap = this.loyalWageCap(p, club);
        const worth = this.offeredWage(p, club, { loyalty: true, jitter: false, full: true });
        if (s === 'hold') return this.loyalVeteran(p, club) ? p.wage : Math.min(p.wage, cap);   // a loyal veteran keeps his wage
        if (s === 'cut') return worth;
        return Math.min(cap, Math.round(Math.max(p.wage + 10, worth * bump) / 10) * 10);
    },
    // club willingness to pay wage (for renewal/transfer negotiation)
    maxClubWage(p, club) {
        const rep = club ? club.reputation : 45;
        let base = PlayerGen.wageFor(p.ability, rep) * 1.6 * this.wagePotentialFactor(p);   // clear room to push the wage up
        base *= this.countryWageMult(club, false) * this.perfWageMult(p) * this.intlBoost(p);   // country tendency + recent form + international
        if (club && p.clubId === club.id) base *= this.loyaltyMult(p);                      // long service pays, when he stays
        base *= 1 + Math.max(-0.08, Math.min(0.25, (this.relationship(club ? club.id : null) - 55) / 220));
        base = PlayerGen.capYouthWage(base, p.age, rep, p.potential);
        const cap = this.loyalWageCap(p, club);
        let max = Math.min(cap, Math.round(base / 10) * 10);
        // At his OWN club the renewal stance rules: no raise when they'd only hold his wage, his worth
        // when they'd cut it. (There used to be a guaranteed raise on his current wage here, which let a
        // string of one-season deals compound the wage without limit.)
        if (club && p.clubId === club.id) {
            const s = this.renewalStance(p, club);
            if (s === 'hold') max = this.loyalVeteran(p, club) ? p.wage : Math.min(p.wage, cap);   // a loyal veteran keeps his wage
            else if (s === 'cut') max = this.offeredWage(p, club, { loyalty: true, jitter: false });
        }
        return max;
    },
    // clubs won't lock up an ageing player for years — unless he clearly outclasses the level he's at
    // Longest deal a club will offer, by the role the player would hold THERE and his age.
    // Importance beats age: a star gets any length anywhere, and a 34-year-old fringe body at
    // Bayern can still sign long at a club where he'd be the main man. Under 32 nobody is
    // age-capped at all.
    maxContractTerm(p, club) {
        const role = this.maxRoleAt(p, club);
        if (role === 'key') return 6;                    // stars are never age-capped
        if (p.age <= 31) return 6;
        if (role === 'starter' || role === 'rotation') return p.age === 32 ? 4 : p.age === 33 ? 3 : 2;   // 34+ -> 2
        return p.age === 32 ? 3 : p.age === 33 ? 2 : 1;  // fringe/youth: 34+ -> 1
    },
    contractSeasonsLeft(p) { return (p.contractUntilSeason != null ? p.contractUntilSeason : GameState.seasonStartYear) - GameState.seasonStartYear; },
    isFreeAgent(p) { return !!p.freeAgent || p.clubId == null; },
    // Bosman: once the winter window shuts in a player's final contract season, other clubs can agree a
    // free pre-contract and he moves for nothing. Before that he still commands a fee; after the season
    // rolls over he'd be a plain free agent anyway once the deal lapses.
    isPreContractFree(p) {
        return !!p && !this.isFreeAgent(p) && p.contractUntilSeason != null
            && p.contractUntilSeason <= GameState.seasonStartYear && GameState.week > 33;
    },
    // ---------- what a client has just done, and who it impresses ----------
    // A medal or a relegation counts for 52 WEEKS from the day it happened, then stops mattering.
    // Entries written before this feature carry no `aw`, so fall back to the end of that season.
    BOOST_WEEKS: 52,
    REGULAR_APPS: 20,        // senior league games in the season -> he was genuinely part of it
    HON_LEAGUE: 1.15,        // a league title makes bigger clubs look
    HON_CUP: 1.10,           // a domestic cup, a little less
    HON_EURO: 1.15,          // a European trophy, on TOP of either (a double is ~1.32)
    RELEG_POOL: 5.0,         // clubs in the division he just dropped out of, if he's their level
    // ...and more approaches overall. The pool weight alone barely moves the total: pickBuyer already
    // favours his own country, so most of his suitors were in that division anyway. Without this the
    // rule only RESHUFFLES who bids, when what it should mean is that a player too good for the tier
    // he has just dropped into is suddenly a wanted man.
    RELEG_INTEREST: 1.45,
    _boostFresh(entry) {
        if (!entry) return false;
        const aw = entry.aw != null ? entry.aw : (entry.year + 1) * 52;
        return GameState.absWeek() - aw < this.BOOST_WEEKS;
    },
    _seniorLeagueApps(p, year) {
        if (typeof Sim !== 'undefined' && Sim._seasonLeagueApps) return Sim._seasonLeagueApps(p, year);
        return seasonTotals(p, year).apps || 0;   // no Sim (tests): senior totals already exclude youth
    },
    // Was he a regular that season? Reserve football never counts — and neither does a season spent
    // on the bench of a winning side, which is the whole point of the threshold.
    playedRegularly(p, year) { return this._seniorLeagueApps(p, year) >= this.REGULAR_APPS; },
    // Trophies won in the last 52 weeks, as a single multiplier on how interesting he is to a
    // BIGGER club. League and cup do not stack with each other (the bigger one wins); Europe does.
    honoursMult(p) {
        let best = 1, euro = 1;
        (p.trophies || []).forEach(t => {
            if (!this._boostFresh(t)) return;
            if (!this.playedRegularly(p, t.year)) return;
            const comp = (typeof COMPETITIONS !== 'undefined') ? COMPETITIONS[t.compId] : null;
            const type = comp ? comp.type : null;
            if (type === 'cont') euro = this.HON_EURO;
            else if (type === 'league') best = Math.max(best, this.HON_LEAGUE);
            else if (type === 'cup') best = Math.max(best, this.HON_CUP);
        });
        return best * euro;
    },
    // Relegated in the last 52 weeks, as a regular, and at least as good as the club he went down
    // with -> the division he just left comes looking, because that is demonstrably his level.
    // Returns that division's id, or null.
    relegatedFrom(p) {
        const club = Clubs.getClubById(p.clubId);
        if (!club || p.ability < club.reputation) return null;
        const hit = (p.movements || []).filter(m => m.type === 'releg' && this._boostFresh(m) && this.playedRegularly(p, m.year));
        return hit.length ? hit[hit.length - 1].division : null;
    },
    // A current international (in his nation's latest squad) is worth more: higher wage offers, more
    // transfer interest and richer sponsorships, by the role he holds there.
    INTL_BOOST: { star: 0.10, starter: 0.08, rotation: 0.06, reserve: 0.05 },
    intlBoost(p) {
        if (typeof Internationals === 'undefined' || !Internationals.callupOf || !p) return 1;
        const cu = Internationals.callupOf(p);
        return cu ? 1 + (this.INTL_BOOST[cu.role] || 0) : 1;
    },
    // Everything that shapes WHICH club bids, resolved once per roll.
    interestWeights(p) {
        const band = this.formBand(p);
        const hon = this.honoursMult(p);
        const relegDiv = this.relegatedFrom(p);
        return {
            up: band.up * hon,          // honours only impress clubs above him
            level: band.level,
            down: band.down,
            widen: band.widen,
            relegDiv,
            boost: (relegDiv ? this.RELEG_INTEREST : 1) * this.intlBoost(p) * (this.kitSaleActive(p) ? this.KIT_SALE_BID_MULT : 1),   // straight onto the chance of any bid
            cool: band.cool,
        };
    },
    buyerTier(p, club) {
        const d = (club ? club.reputation : 45) - p.ability;
        return d >= this.FORM_TIER_GAP ? 'up' : d <= -this.FORM_TIER_GAP ? 'down' : 'level';
    },
    // How likely this particular club is to be the one that bids.
    buyerWeight(p, club, w) {
        let weight = w[this.buyerTier(p, club)];
        // his old division: weighted hard, and tilted toward its MODEST clubs — the ones who need a
        // ready-made player at that level and can realistically get him, not its title contenders
        if (w.relegDiv && club.division === w.relegDiv) {
            const over = Math.max(0, club.reputation - p.ability);
            weight *= this.RELEG_POOL / (1 + over * 0.12);
        }
        return Math.max(0.001, weight);
    },
    // pick a bidding club, strongly preferring the player's own country; cross-border bids are
    // rare and rarer the lower the player's level (Urk bids for a TEC player far sooner than Carlisle).
    // `w` (optional) weights the pick by club quality — see interestWeights/buyerWeight. Without it
    // the pick is uniform, which is what the free-agent and loan paths still do.
    pickBuyer(cands, p, w) {
        if (!cands || !cands.length) return null;
        const draw = pool => {
            if (!w) return pool[Math.floor(Rng.next() * pool.length)];
            const ws = pool.map(c => this.buyerWeight(p, c, w));
            let r = Rng.next() * ws.reduce((s, x) => s + x, 0);
            for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) return pool[i]; }
            return pool[pool.length - 1];
        };
        const home = (Clubs.getClubById(p.clubId) || {}).country || p._lastCountry || null;
        if (!home) return draw(cands);
        const same = cands.filter(c => c.country === home);
        const cross = cands.filter(c => c.country !== home);
        const crossProb = Math.max(0.02, Math.min(0.35, ((p.ability || 50) - 45) / 120));
        let pool;
        if (same.length && cross.length) pool = (Rng.next() < crossProb) ? cross : same;
        else pool = same.length ? same : cross;
        return draw(pool);
    },
    // The mean buyer weight across the pool. Scaling the roll's chance by this is what turns the
    // per-tier weights into per-tier RATES: chance × (share of picks going to tier t) works out to
    // base × n_t × w_t / N, i.e. proportional to that tier's own weight and nothing else.
    meanBuyerWeight(p, cands, w) {
        if (!cands || !cands.length) return 1;
        let s = 0;
        for (const c of cands) s += this.buyerWeight(p, c, w);
        return s / cands.length;
    },

    // greeting reflects how the club feels about you
    greetingFor(clubId) {
        const rel = this.relationship(clubId);
        if (rel >= 75) return I18n.t('nego.greet.warm');
        if (rel >= 55) return I18n.t('nego.greet.friendly');
        if (rel >= 35) return I18n.t('nego.greet.neutral');
        if (rel >= 18) return I18n.t('nego.greet.cool');
        return I18n.t('nego.greet.cold');
    },
    // Hidden-ceiling wage bargaining (the real negotiation). The club has a true max but reveals only
    // 80–95% of it as its opening line; it inches that standing offer UP toward the max as you concede
    // (drop your ask) or simply persist. A wildly greedy ask (>30% over its true max) is held off
    // WITHOUT revealing the ceiling. Mutates neg.woffer/wmax/wprev; returns { result, offer }.
    // `floor` is a wage the club has already put on the table (its own opening offer): it never
    // opens the bargain below that, so asking for exactly what it offered is always a yes.
    _wageBargain(neg, max, requested, floor) {
        if (neg.wmax == null) {
            neg.wmax = max;
            neg.woffer = Math.max(floor || 0, Math.round(max * (0.80 + Rng.next() * 0.15) / 10) * 10);   // open at 80–95% of the true max
            neg.wprev = null;
        }
        neg.wmax = Math.max(neg.woffer, max);   // the true max can drift (form/rel) but never below the standing offer
        const A = requested;
        if (A <= neg.woffer) { neg.wprev = A; return { result: 'accept', offer: neg.woffer }; }
        if (A > neg.wmax * 1.30) { neg.wprev = A; return { result: 'reject', offer: neg.woffer }; }   // too greedy: hold, don't reveal
        const conceded = neg.wprev != null && A < neg.wprev;
        const step = (neg.wmax - neg.woffer) * (conceded ? 0.55 : 0.28);   // meeting them halfway moves them more
        neg.woffer = Math.min(neg.wmax, Math.round((neg.woffer + step) / 10) * 10);
        neg.wprev = A;
        return { result: A <= neg.woffer ? 'accept' : 'counter', offer: neg.woffer };
    },
    // `neg` is the persisted patience/threat state (see initNeg), created lazily and mutated in place.
    negotiateWage(p, club, requested, neg, floor) {
        const max = this.maxClubWage(p, club);
        neg = this.initNeg(neg, club, max);
        const b = this._wageBargain(neg, max, requested, floor);
        neg.lastCounter = b.offer;
        if (b.result === 'accept')
            return { status: 'accept', neg, message: neg.round === 1 ? I18n.t('nego.wage.acceptR1', { amt: UI.money(requested) }) : I18n.t('nego.wage.acceptRn', { amt: UI.money(requested) }) };

        // pushed back — record it and lose patience; a greedy over-ask burns it faster, and at the
        // ceiling the club walks
        neg.history.push({ w: requested, f: 0 });
        if (b.result === 'reject') neg.threat += NEGO.THREAT_BASE * 0.8;
        const walk = this.bumpThreat(neg, club);
        if (walk) {
            this.changeRelationship(club.id, neg._ultimatum ? -15 : NEGO.WALKOUT_REL);
            return { status: 'walkout', neg, message: I18n.t('nego.wage.walkout', { name: p.name }) };
        }
        if (b.result === 'reject')   // won't show its hand for a greedy ask
            return { status: 'counter', counter: b.offer, neg, message: I18n.t('nego.wage.counterHigh', { amt: UI.money(b.offer) }) };
        const band = this.threatBand(neg.threat);
        const flavor = this.negLine('NEUTRAL', band, 'renewal', { amt: UI.money(b.offer) });
        return { status: 'counter', counter: b.offer, neg, message: flavor || I18n.t('nego.wage.close', { amt: UI.money(b.offer) }) };
    },
    // A renewal judged as ONE package, the way a transfer is: the wage through the bargain above,
    // the role against the club's ceiling, the length against its cap. Whatever comes back as
    // `counter` is a package the club has agreed to — the only thing the agent may then sign.
    // `floor` is the club's own opening wage (see _wageBargain).
    evaluateRenewal(p, club, pkg, neg, floor) {
        const term = Math.max(1, Math.min(this.maxContractTerm(p, club), pkg.term || 2));
        const ceil = this.clubRoleCeiling(p, club);
        const roleOk = !pkg.role || this.roleAcceptable(p, club, pkg.role);
        const role = roleOk ? pkg.role : ceil;
        const w = this.negotiateWage(p, club, pkg.wage, neg, floor);
        if (w.status === 'walkout') return { status: 'walkout', neg: w.neg, message: w.message };
        const wage = w.status === 'accept' ? pkg.wage : w.counter;
        const roleMsg = roleOk ? '' : I18n.t('nego.loanRole.counter', { name: p.name, role: roleLabel(ceil, p.age, p.position), reqRole: roleLabel(pkg.role, p.age, p.position) });
        const status = (w.status === 'accept' && roleOk) ? 'accept' : 'counter';
        // "agreed" followed by a pushback reads as a contradiction, so a yes on the wage stays quiet
        // when the role is what the club is pushing back on
        const message = w.status === 'accept' ? (roleMsg || w.message) : w.message + (roleMsg ? ' ' + roleMsg : '');
        return { status, counter: { wage, role, term }, neg: w.neg, message };
    },
    // negotiate loan game time: ask above the club's comfort level and they may dig in — or, with a good
    // relationship and persistence, eventually relent. Sometimes they stay stubborn.
    negotiateLoanRole(p, club, requested, round = 1) {
        const ceil = this.clubRoleCeiling(p, club);
        const reqIdx = ROLE_ORDER.indexOf(requested), ceilIdx = ROLE_ORDER.indexOf(ceil);
        if (reqIdx <= ceilIdx) return { status: 'accept', role: requested, message: I18n.t('nego.loanRole.accept', { name: p.name, role: roleLabel(requested, p.age, p.position) }) };
        const rel = this.relationship(club ? club.id : null);
        const concede = Math.max(0, Math.min(0.85, 0.12 + (rel - 55) / 200 + (round - 1) * 0.22 - (reqIdx - ceilIdx - 1) * 0.28));
        if (Rng.next() < concede) return { status: 'accept', role: requested, message: I18n.t('nego.loanRole.relent', { name: p.name, role: roleLabel(requested, p.age, p.position) }) };
        if (round >= 4) return { status: 'final', role: ceil, message: I18n.t('nego.loanRole.final', { role: roleLabel(ceil, p.age, p.position), name: p.name }) };
        return { status: 'counter', role: ceil, message: I18n.t('nego.loanRole.counter', { name: p.name, role: roleLabel(ceil, p.age, p.position), reqRole: roleLabel(requested, p.age, p.position) }) };
    },
    // A Star Player / First Choice at his own club who has been left out for weeks on end (his
    // playing-time bar has sat in BAD long enough to open a complaint), not through injury.
    frozenOut(p) {
        return !!p && !p.onLoanAt && !p.injury && ['key', 'starter'].includes(p.squadRole)
            && !!p._badStreak && (p._badStreak.time || 0) >= MORALE.CASE_OPEN_BAD_STREAK;
    },
    // the club can't refuse to list a player it won't play: it lists him itself, and tells you
    listFrozenOut(p, events) {
        const club = Clubs.getClubById(p.clubId); if (!club) return;
        this.setTransferListed(p, true);
        p._txOffersFrom = GameState.absWeek() + 1;
        GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('ag.mail.frozenListSubj', { club: club.name, name: p.name }),
            body: I18n.t('ag.mail.frozenListBody', { club: club.name, name: p.name, role: roleLabel(p.squadRole, p.age, p.position) }), ttl: 6 });
        if (events) events.push({ type: 'morale', text: I18n.t('ag.log.frozenList', { club: club.name, name: p.name }) });
    },
    // How much of his club's league football he actually played: { apps, possible }. This season once
    // the club has played LIST_GAMETIME_MIN league games, otherwise last season (whole-season estimate
    // from the division's size). null when there is too little to judge.
    LIST_GAMETIME_MIN: 20,
    // share of the possible games -> the club agrees to list him at least this often
    LIST_GAMETIME_FLOOR: [[0.10, 1], [0.20, 0.7], [0.30, 0.4]],
    gameTimeShare(p) {
        const club = Clubs.getClubById(p.clubId); if (!club) return null;
        const y = GameState.seasonStartYear, isLeague = cid => (COMPETITIONS[cid] || {}).type === 'league';
        const apps = yr => seasonStints(p, yr).reduce((n, st) => (st.youth || st.loan || st.clubId !== club.id) ? n
            : n + Object.entries(st.comps).reduce((m, [cid, c]) => m + (isLeague(cid) ? (c.apps || 0) : 0), 0), 0);
        const row = ((GameState.league && GameState.league.tables && GameState.league.tables[club.division]) || []).find(r => r.clubId === club.id);
        if (row && row.P >= this.LIST_GAMETIME_MIN) return { apps: apps(y), possible: row.P };
        const h = ((GameState.clubHistory || {})[club.id] || []).find(e => e.year === y - 1 && isLeague(e.division));
        if (!h) return null;
        const possible = Math.max(0, (Clubs.getClubsByDivision(h.division).length - 1) * 2);
        return possible >= this.LIST_GAMETIME_MIN ? { apps: apps(y - 1), possible } : null;
    },
    // ask the club to transfer-list your player; they may agree (more offers) or keep him
    requestTransferListing(p) {
        if (!this.isClient(p)) return { ok: false, message: I18n.t('ag.notClient') };
        if (awayOnLoan(p)) return { ok: false, message: I18n.t('ag.txlist.away', { name: p.name }) };
        const club = Clubs.getClubById(p.clubId);
        if (!club) return { ok: false, message: I18n.t('ag.txlist.noClub', { name: p.name }) };
        if (p.transferListed) return { ok: false, message: I18n.t('ag.txlist.already', { name: p.name }) };
        if (this.onCooldown(p, 'txlist')) return { ok: false, message: I18n.t('ag.txlist.cooldown', { club: club.name }) };
        this.setCooldown(p, 'txlist');
        const rel = this.relationship(club.id);
        const surplus = club.reputation - p.ability;     // >0 => player below club level (easier to release)
        let chance = 0.35 + surplus * 0.03 + (rel - 55) / 250
            + (['youth', 'fringe'].includes(p.squadRole) ? 0.15 : 0)
            - (['key', 'starter'].includes(p.squadRole) ? 0.20 : 0);
        // C2: a club that isn't building around him (fringe/youth — the same standing on which it refuses
        // a renewal, "not in our plans") has no grounds to call him too important to list. So listing him
        // is all but guaranteed for those roles — the two stances can't contradict each other.
        if (['youth', 'fringe'].includes(p.squadRole)) chance = Math.max(chance, 0.9);
        chance = Math.max(0.05, Math.min(0.95, chance));
        if (this.frozenOut(p)) chance = 1;   // they won't play him, so they can't claim he's too important to sell
        // ...nor can they rate a man they barely pick: at 10% of the games or fewer they always list him
        const gt = this.gameTimeShare(p);
        if (gt) { const share = gt.apps / gt.possible, f = this.LIST_GAMETIME_FLOOR.find(([s]) => share <= s); if (f) chance = Math.max(chance, f[1]); }
        if (Rng.next() < chance) {
            this.setTransferListed(p, true);
            p._txOffersFrom = GameState.absWeek() + 1;
            GameState.addLog(I18n.t('ag.log.txlistAgreed', { club: club.name, name: p.name }), 'info');
            GameState.addMail({ playerId: p.id, kind: 'news', subject: I18n.t('ag.mail.txlistSubj', { name: p.name }), body: I18n.t('ag.mail.txlistBody', { club: club.name, name: p.name }), ttl: 5 });
            return { ok: true, message: I18n.t('ag.txlist.agreed', { club: club.name, name: p.name }) };
        }
        this.changeRelationship(club.id, -1);
        return { ok: false, message: I18n.t('ag.txlist.refused', { club: club.name, name: p.name }) };
    },
    // highest role the club will hand this player (relationship nudges it by up to one step)
    clubRoleCeiling(p, club) {
        const base = this.maxRoleAt(p, club);
        const rel = this.relationship(club ? club.id : null);
        let idx = ROLE_ORDER.indexOf(base);
        if (rel >= 80 && idx < ROLE_ORDER.length - 1) idx += 1;     // a great relationship earns a little extra
        // ...but never past the club's starter limits (a great relationship doesn't make room for a second star RB)
        if (idx > ROLE_ORDER.indexOf('rotation') && this._xiBlocked(p, club)) idx = ROLE_ORDER.indexOf('rotation');
        // the walkthrough: a club does not take back the role it promised (shopPlayerLoan)
        if (GameState.demoMode && p.demoLoanRole) idx = Math.max(idx, ROLE_ORDER.indexOf(p.demoLoanRole));
        return ROLE_ORDER[idx];
    },
    roleAcceptable(p, club, role) {
        if (!role) return true;
        return ROLE_ORDER.indexOf(role) <= ROLE_ORDER.indexOf(this.clubRoleCeiling(p, club));
    },
    // largest signing bonus the club will stomach. On a TRANSFER this is an agent's fee that scales with the
    // transfer fee (up to €5m); for renewals (no transferFee passed) it stays the modest wage-based figure.
    clubBonusWillingness(p, club, wage, transferFee) {
        const rel = this.relationship(club ? club.id : null);
        const fit = p.ability - (club ? club.reputation : 45);
        const f = Math.max(0.08, Math.min(1, 0.42 + fit / 60 + (rel - 55) / 280));
        if (transferFee != null) {
            const cap = Math.max(this.maxSigningBonus(p, wage), this.agentFeeCap(transferFee));
            return Math.round(cap * f / 1000) * 1000;
        }
        const fair = this.maxSigningBonus(p, wage);
        return Math.round(fair * f / 10) * 10;
    },

    // ---------- transfer commission ----------
    maxTransferCommission(p) {
        const lev = GameState.agency.reputation - p.ability;
        return Math.max(0, Math.min(15, Math.round(5 + lev * 0.5)));
    },
    // agent signing bonus on a transfer: at most one-tenth of the player's annual wage
    maxSigningBonus(p, wage) { return Math.round((wage != null ? wage : p.wage) * 52 / 10); },

    // commission is FIXED at what you originally negotiated. You agree wage, role, term and your signing bonus.
    // the club weighs the WHOLE package (wage, role, term, signing bonus) at once and answers with one improved counter.
    // `neg` is the persisted patience/threat state (see initNeg); it is created lazily and mutated in place.
    // `floor` is the club's own opening wage (the offer's proposedWage): a counter never goes below it.
    evaluateTransfer(p, club, pkg, neg, floor) {
        const term = Math.max(1, Math.min(6, pkg.term || 3));
        const termFactor = 1 + (3 - term) * 0.05;                 // a shorter deal -> they'll stretch the wage
        const baseMaxWage = Math.round(this.maxClubWage(p, club) * termFactor / 10) * 10;
        const roleCeil = this.clubRoleCeiling(p, club);
        const roleOk = ROLE_ORDER.indexOf(pkg.role) <= ROLE_ORDER.indexOf(roleCeil);
        const feeCeil = this.clubBonusWillingness(p, club, Math.min(pkg.wage, baseMaxWage), pkg.fee);

        neg = this.initNeg(neg, club, baseMaxWage);
        neg.history.push({ w: pkg.wage, f: pkg.bonus || 0 });     // recorded before we classify this round
        const cls = this.classifyOffer(p, club, pkg, neg);
        neg.profile = cls.profile;
        neg.profileMod = this.profileMod(cls.profile);

        // Champion generosity (Part C): waive the fee to push the player's wage and the club flexes the pool
        const maxWage = cls.profile === 'Champion' ? Math.round(baseMaxWage * 1.08 / 10) * 10 : baseMaxWage;
        // KEYSTONE (A.1): the agent fee is amortized over the deal and eats into the wage room —
        // one implicit budget, so asking a fat fee visibly lowers the wage the club will accept.
        const feeAnnual = (pkg.bonus || 0) / term;
        // A club is NOT obliged to match his current wage: an ageing player dropping to a smaller-rep
        // club (e.g. a 35yo going back home) may well have to take a pay cut, so the floor is only a
        // sane minimum — the club's real ceiling (maxWage, from its reputation) governs from there.
        const wageFloor = 30;
        const effMaxWage = Math.round(Math.max(wageFloor, maxWage - NEGO.FEE_TO_WAGE * feeAnnual / 52) / 10) * 10;
        // A wage the club has already countered with stands for the rest of the talks (so long as you
        // don't ask a bigger fee than you did then): coming down towards it must never make it drop.
        // Its own opening wage is always a yes.
        const st = neg.standing, held = st && (pkg.bonus || 0) <= st.bonus ? st.wage : 0;
        const floorNow = Math.max(floor || 0, held);
        const wageOk = pkg.wage <= Math.max(effMaxWage, floorNow), bonusOk = (pkg.bonus || 0) <= feeCeil;
        // The counter is a package the club will sign, so its fee must also clear the club's
        // willingness AT THE COUNTERED WAGE (what acceptTransfer checks), not only at the wage
        // asked: a big fee ask can drag the countered wage down, and the fee room with it.
        const counterWage = Math.max(floorNow, Math.min(pkg.wage, effMaxWage));   // never below its opening offer or an earlier counter
        const counter = { wage: counterWage, role: roleOk ? pkg.role : roleCeil, term, bonus: Math.min(pkg.bonus || 0, feeCeil, this.clubBonusWillingness(p, club, counterWage, pkg.fee)) };
        if (!st || counterWage > st.wage) neg.standing = { wage: counterWage, bonus: pkg.bonus || 0 };

        if (wageOk && roleOk && bonusOk) {
            const lines = [I18n.t('nego.tr.accept1', { name: p.name }), I18n.t('nego.tr.accept2', { name: p.name }), I18n.t('nego.tr.accept3')];
            return { status: 'accept', counter, neg, message: lines[Math.floor(Rng.next() * lines.length)] };
        }

        // the club had to push back — it loses patience; at the ceiling it walks. Walking away from an
        // ultimatum the club had already spelled out stings a little less than a cold walkout.
        if (this.bumpThreat(neg, club)) {
            this.changeRelationship(club.id, neg._ultimatum ? -15 : NEGO.WALKOUT_REL);
            return { status: 'walkout', counter, neg, message: I18n.t('nego.tr.walkout', { name: p.name }) };
        }

        const bits = [];
        if (!wageOk) bits.push(I18n.t('nego.tr.bitWage', { req: UI.money(pkg.wage), max: UI.money(effMaxWage) }));
        if (!roleOk) bits.push(I18n.t('nego.tr.bitRole', { ceil: roleLabel(roleCeil, p.age, p.position), role: roleLabel(pkg.role, p.age, p.position) }));
        if (!bonusOk) bits.push(I18n.t('nego.tr.bitBonus', { bonus: UI.money(pkg.bonus || 0), max: UI.money(feeCeil) }));
        const hint = (!wageOk && term > 1) ? I18n.t('nego.tr.hint') : '';
        const vars = { bits: bits.join('; '), hint, wage: UI.money(counter.wage), role: roleLabel(counter.role, p.age, p.position), term, bonus: UI.money(counter.bonus) };
        // out of patience -> a take-it-or-leave-it final package instead of another soft counter
        if (this.threatBand(neg.threat) === 'high') {
            neg._ultimatum = true;
            return { status: 'final', counter, neg, message: this.negLine(cls.profile, 'high', 'transfer', vars) || I18n.t('nego.tr.final', vars) };
        }
        // Pass 3: the club's counter takes on the profile's tone where a line is authored, else stays generic
        const flavor = this.negLine(cls.profile, 'med', 'transfer', vars);
        const wageClose = pkg.wage <= effMaxWage * 1.08, bonusClose = (pkg.bonus || 0) <= feeCeil * 1.12;
        if (roleOk && wageClose && bonusClose) return { status: 'close', counter, neg, message: I18n.t('nego.tr.close', vars) };
        return { status: 'counter', counter, neg, message: flavor || I18n.t('nego.tr.counter', vars) };
    },

    // Phase 2 (morale rework): a transfer/renewal/loan/sponsor deal concluded by the agent is
    // what keeps the "You" morale dimension from decaying (see MORALE.NEGLECT_* in
    // simulation.js) — every completion path below touches _lastAgentActionAbs regardless of
    // whether it also earns the flat AGENT_DEAL_BONUS.
    _creditAgentAction(p, bonus) {
        p._lastAgentActionAbs = GameState.absWeek();
        p._neglectWarned = false;
        if (bonus && p.morale) p.morale.agent = Math.min(100, p.morale.agent + bonus);
    },
    // closes an open moraleCase if its promise matches one of the just-fulfilled types
    _checkPromiseKeptBondHook(p) {
        // a promise kept is the quiet backbone of a long relationship (see js/dialogue.js)
        if (typeof Dialogue !== 'undefined') { Dialogue.addBond(p, 4, 'keptWord'); if (Dialogue.notePromise) Dialogue.notePromise(p, true); }
    },
    _checkPromiseKept(p, fulfillTypes) {
        const c = p.moraleCase;
        if (!c || !c.promise || !fulfillTypes.includes(c.promise.type)) return;
        p.morale[c.dim] = Math.min(100, p.morale[c.dim] + MORALE.PROMISE_KEPT_DIM);
        p.morale.agent = Math.min(100, p.morale.agent + MORALE.PROMISE_KEPT_AGENT);
        GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('ag.mail.promiseKeptSubj', { name: p.name }), body: I18n.t('ag.mail.promiseKeptBody', { name: p.name }), ttl: 4 });
        p.moraleCase = null;
        this._checkPromiseKeptBondHook(p);
    },

    acceptTransfer(mail, agreedWage, role, termSeasons, signingBonus, opts = {}) {
        const o = mail.offer, p = GameState.getPlayer(o.playerId);
        if (!p) return { ok: false, message: I18n.t('ag.playerGone') };
        const toClub = Clubs.getClubById(o.toClubId), fromClub = Clubs.getClubById(o.fromClubId);
        if (!toClub) return { ok: false, message: I18n.t('ag.clubGone') };
        if (!opts.forced) { const no = this._rivalRefusal(p, toClub); if (no) return no; }
        if (awayOnLoan(p)) return { ok: false, message: I18n.t('ag.tr.onLoan', { name: p.name }) };
        if (p.pendingTransfer) return { ok: false, message: I18n.t('ag.tr.pending', { name: p.name, club: Clubs.getClubById(p.pendingTransfer.toClubId)?.name || I18n.t('ag.anotherClub') }) };
        const term = Math.max(1, Math.min(6, termSeasons || 3));

        // deals can be AGREED any week, but the move itself only happens inside a transfer
        // window: agreed while the window is shut -> he sees out the current stretch at his
        // club and the switch completes the week the next window opens (so the per-window and
        // two-clubs-a-season limits, which are about actual moves, don't bind at agreement)
        const windowOpen = GameState.isTransferWindowOpen();
        // a free agent is bound to no window: he joins the moment terms are agreed (a player under
        // contract agreeing a pre-contract still waits for the window)
        const wasFree = this.isFreeAgent(p), movesNow = windowOpen || wasFree;

        // at most one actual transfer per transfer window
        const winKey = GameState.transferWindowKey ? GameState.transferWindowKey() : null;
        if (movesNow && winKey && p._txWindow === winKey)
            return { ok: false, message: I18n.t('ag.tr.windowUsed', { name: p.name }) };

        // max two senior clubs per season
        const yr = GameState.seasonStartYear;
        const seniorSet = new Set();
        Object.values(p.stats[yr] || {}).forEach(st => { if (!st.youth && !isReserveClub(st.clubId)) seniorSet.add(st.clubId); });
        if (p.clubId && !isReserveClub(p.clubId)) seniorSet.add(p.clubId);
        if (movesNow && !o.internal && !isReserveClub(toClub.id) && !seniorSet.has(toClub.id) && seniorSet.size >= 2)
            return { ok: false, message: I18n.t('ag.tr.twoClubs', { name: p.name }) };

        // clubs won't commit long term to an ageing player unless he clearly outclasses the squad
        const termCap = this.maxContractTerm(p, toClub);
        if (term > termCap)
            return { ok: false, message: I18n.t('ag.deal.termTooLong', { club: toClub.name, term, cap: termCap }) };

        // the club won't hand out any role / signing bonus you ask for
        if (role && !this.roleAcceptable(p, toClub, role))
            return { ok: false, message: I18n.t('ag.deal.roleTooHigh', { club: toClub.name, name: p.name, role: roleLabel(role, p.age, p.position), ceil: roleLabel(this.clubRoleCeiling(p, toClub), p.age, p.position) }) };
        const reqBonus = Math.max(0, Math.round(signingBonus || 0));
        const okBonus = this.clubBonusWillingness(p, toClub, agreedWage, o.transferFee);
        if (reqBonus > okBonus)
            return { ok: false, message: I18n.t('ag.tr.bonusTooHigh', { club: toClub.name, bonus: UI.money(reqBonus), name: p.name, ok: UI.money(okBonus) }) };

        const pkg = {
            toClubId: toClub.id, fromClubId: o.fromClubId || p.clubId || null,
            wage: agreedWage, role: role || null, term, bonus: reqBonus,
            fee: wasFree ? 0 : o.transferFee, wasFree, initiatedByAgent: !!o.initiatedByAgent,
            // a keeper signed as Back Up can be earmarked the Cup Goalkeeper (plays the cup ties)
            cupKeeper: !!opts.cupKeeper && p.position === 'GK' && role === 'rotation',
            forced: !!opts.forced, credited: false,
            // how keen he was when he agreed (shapes his club morale on arrival; not for a forced move)
            keen: opts.forced ? null : this.moveKeenness(p, toClub, { role: role || null, wage: agreedWage, term, adj: o._keenAdj }).stars
        };

        // the signing bonus is banked at signature, not when he reports for duty
        GameState.agency.balance += reqBonus; GameState.addFinance('Transfer & loan bonuses', reqBonus, p);

        // Pass 2: goodwill at conclusion reflects HOW the deal was struck (profile + speed). Forced
        // moves went over the agent's head, so they carry no negotiated goodwill (finalize gives them
        // the old flat +4 instead).
        if (!opts.forced) {
            const neg = o.neg;
            this.changeRelationship(toClub.id, this.concludeRelDelta(neg ? neg.profile : 'NEUTRAL', neg ? neg.round : 1));
        }
        // they asked you for a player and you found them one (js/club-requests.js)
        if (o.requested && typeof ClubRequests !== 'undefined') this.changeRelationship(toClub.id, ClubRequests.FILL_REL);

        GameState.removeMail(mail.id);
        // agreeing a move kills every other open approach for him: rival bids, loan offers, AND any
        // contract-renewal proposal from the club he's leaving (that deal is moot the moment he's agreed to go)
        GameState.inbox = GameState.inbox.filter(m => !(['transfer', 'loan', 'renewal'].includes(m.kind) && m.offer && m.offer.playerId === p.id));

        if (!movesNow) {
            // agreed outside a window: park the package, complete it when the window opens
            p.pendingTransfer = pkg;
            p.joiningClubId = toClub.id;   // shows the "Joining X" tag in the UI
            // agreeing a move ahead of the window: his wage and club morale are frozen where they are now
            // and he stops complaining about either until the move (see Sim._morale). Wage morale is fully
            // resolved (-> 100) when the transfer completes in _finalizeTransfer.
            // the season the move actually completes in (winter window = this season; otherwise next) —
            // used to label "Joining 26/27" instead of the old undefined -> "NaN/NaN"
            p._joinSeason = (GameState.week >= 7 && GameState.week <= 27) ? GameState.seasonStartYear : GameState.seasonStartYear + 1;
            p.transferListed = false; delete p._listedAbs; delete p._listWins; p.loanListed = false; p._loanOk = false;
            // the agent's work ends at the handshake: promises count as kept and the deal
            // credits his standing now (finalize skips both via pkg.credited)
            this._checkPromiseKept(p, ['move', 'renegotiateRep']);
            if (!opts.forced) this._creditAgentAction(p, MORALE.AGENT_DEAL_BONUS);
            pkg.credited = true;
            const openWk = (GameState.week >= 7 && GameState.week <= 27) ? 28 : 1;
            const myCut = Math.round(agreedWage * p.wageCommission / 100);
            GameState.addLog(I18n.t('ag.log.moveAgreed', { name: p.name, club: toClub.name, week: openWk }), 'transfer');
            return { ok: true, message: I18n.t('ag.tr.agreed', { name: p.name, club: toClub.name, week: openWk, from: fromClub ? fromClub.name : I18n.t('ag.currentClub'), free: wasFree ? I18n.t('ag.freeTransfer') : '', bonus: UI.money(reqBonus), cut: UI.money(myCut) }), bonus: reqBonus };
        }
        return this._finalizeTransfer(p, pkg);
    },

    // The actual club switch and everything that hangs off it. Runs immediately for deals
    // agreed inside a window, or from completePendingTransfers() the week a window opens.
    _finalizeTransfer(p, pkg) {
        const toClub = Clubs.getClubById(pkg.toClubId), fromClub = pkg.fromClubId ? Clubs.getClubById(pkg.fromClubId) : null;
        if (!toClub) { delete p.pendingTransfer; delete p.joiningClubId; return { ok: false, message: I18n.t('ag.clubGone') }; }
        if (!p.history) p.history = { ability: [], wage: [], fees: [] };
        p.history.fees.push({ t: GameState.absWeek(), age: careerAge(p), value: pkg.fee, fromId: pkg.fromClubId, toId: pkg.toClubId });

        p.clubId = toClub.id; p.onLoanAt = null; p.loanUntilSeason = null; p.loanRole = null; p.freeAgent = false;
        p._clubSince = GameState.absWeek();   // his patience on the bench is fullest in his first season here (clubFit)
        const winKey = GameState.transferWindowKey ? GameState.transferWindowKey() : null;
        if (winKey) p._txWindow = winKey;
        p.wage = pkg.wage; p.contractUntilSeason = GameState.seasonStartYear + pkg.term;
        p.transferListed = false; delete p._listedAbs; delete p._listWins; p.loanListed = false; p._loanOk = false;
        delete p.pendingTransfer; delete p.joiningClubId; delete p._joinSeason;
        p.squadRole = this.roleForAge((pkg.role && ROLE_ORDER.includes(pkg.role)) ? pkg.role : this.maxRoleAt(p, toClub), p.age);
        p.cupKeeper = p.position === 'GK' && !!pkg.cupKeeper;   // the negotiated Cup Goalkeeper flag (GK only)
        recordWagePoint(p); p._contractAbility = p.ability; delete p._oldWages;   // his rating when this contract was signed (outgrownContract)

        if (fromClub) this.changeRelationship(fromClub.id, pkg.initiatedByAgent ? +1 : +3);
        // agent-negotiated deals already booked their conclusion goodwill in acceptTransfer (profile-based);
        // forced moves never passed through it, so they keep the old flat handshake bump here
        if (pkg.forced) this.changeRelationship(toClub.id, +4);
        // reputation for the move — see Agency.transferRepGain / docs/reputation-design.md
        {
            const rep = Agency.transferRepGain(fromClub, toClub, p, fromClub ? null : Clubs.getClubById(p.lastClubId));
            Agency.bumpRep(rep.total, 'transfer');
            if (rep.parts.some(x => x.why === 'topFive')) p.topFiveBonusPaid = true;
        }
        // Where he is moving FROM, captured before lastClubId is overwritten below. Settling in is
        // about changing COUNTRY, so a move inside one country must not restart it.
        const fromCountry = (fromClub && fromClub.country)
            || (Clubs.getClubById(p.lastClubId) || {}).country || p._lastCountry || null;
        p.lastClubId = toClub.id;   // remembered so a later free-agent spell can still judge the move
        // his call after signing — and if this is the club he supported as a boy, THE call (js/dialogue.js)
        if (typeof Dialogue !== 'undefined') Dialogue.onTransferCompleted(p, toClub.id, fromCountry);
        // the club's reputation promptly rises to what its roster of agent clients justifies:
        // anchor + Σ max(0, ability − anchor)/11 (uncapped). It never snaps DOWN here — once
        // players leave, League.normalizeReputations fades it by 1–5 per season instead.
        {
            const anchor = toClub.anchorRep != null ? toClub.anchorRep : toClub.reputation;
            let boost = 0;
            GameState.players.forEach(pp => {
                if (pp.agentId === 'me' && !pp.archived && (pp.onLoanAt || pp.clubId) === toClub.id)
                    boost += Math.max(0, pp.ability - anchor) / 11;
            });
            const target = Math.round(Math.max(20, Math.min(95, anchor + boost)));
            if (target > toClub.reputation) toClub.reputation = target;
        }
        // he had to agree to sign, so he's happy at the club he just joined — club morale resets high
        p.morale.club = MORALE.CLUB_RESET_ON_MOVE;
        // ...more so after a move he was keen on, less after one he was reluctant about
        if (pkg.keen != null) p.morale.club = Math.max(0, Math.min(100, Math.round(p.morale.club + (pkg.keen - 3.5) / 1.5 * this.KEEN.arrival)));
        // a move — any move — is a fresh start for how he feels about playing time
        p.morale.time = MORALE.TIME_RESET_ON_MOVE; p._playStreak = 0; p._benchStreak = 0;
        // the new deal settles his wage for good: he agreed to it, so any wage grievance is resolved
        p.morale.wage = 100; p._badStreak && (p._badStreak.wage = 0);
        if (!pkg.credited) {
            this._checkPromiseKept(p, ['move', 'renegotiateRep']);
            // stage-3 forced moves went over the agent's head — no credit for doing nothing,
            // and _lastAgentActionAbs deliberately stays untouched (see _creditAgentAction)
            if (!pkg.forced) this._creditAgentAction(p, MORALE.AGENT_DEAL_BONUS);
        }
        GameState.addLog(I18n.t('ag.log.moveDone', { name: p.name, club: toClub.name, fee: UI.money(pkg.fee), bonus: UI.money(pkg.bonus) }), 'transfer');
        if (p.agentId === 'me' && typeof Dialogue !== 'undefined' && Dialogue.settleKeptPledge) Dialogue.settleKeptPledge(p);   // a pledged move is kept now
        const myCut = Math.round(pkg.wage * p.wageCommission / 100);
        return { ok: true, message: I18n.t('ag.tr.completed', { name: p.name, club: toClub.name, role: roleLabel(p.squadRole, p.age, p.position, p.cupKeeper), until: GameState.seasonLabelFor(p.contractUntilSeason), free: pkg.wasFree ? I18n.t('ag.freeTransfer') : '', bonus: UI.money(pkg.bonus), cut: UI.money(myCut) }), bonus: pkg.bonus };
    },

    // called by Sim.advanceWeek the week a transfer window opens
    // opts.freeOnly: just the moves of free agents (run every week: they were never bound to a window;
    // a save from before that rule may hold one parked until the next window)
    completePendingTransfers(events, opts = {}) {
        GameState.players.forEach(p => {
            if (!p.pendingTransfer) return;
            const pkg = p.pendingTransfer;
            if (opts.freeOnly && !(pkg.wasFree && this.isFreeAgent(p))) return;
            if (p.archived) { delete p.pendingTransfer; delete p.joiningClubId; return; }   // retired before it completed
            const toClub = Clubs.getClubById(pkg.toClubId);
            const r = this._finalizeTransfer(p, pkg);
            if (r.ok && p.agentId === 'me') {
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('ag.mail.moveDoneSubj', { name: p.name }), body: I18n.t('ag.mail.moveDoneBody', { name: p.name, msg: r.message }), ttl: 4 });
                if (events) events.push({ type: 'transfer', text: `${p.name}'s move to ${toClub ? toClub.name : 'his new club'} is complete.` });
            }
        });
    },

    acceptRenewal(mail, agreedWage, role, termSeasons, opts = {}) {
        const o = mail.offer, p = GameState.getPlayer(o.playerId);
        const club = Clubs.getClubById(o.clubId);
        if (!p || !club) return { ok: false, message: I18n.t('ag.gone') };
        if (p.pendingTransfer) return { ok: false, message: I18n.t('ag.renew.movingAway', { name: p.name }) };
        const term = Math.max(1, Math.min(6, termSeasons || o.proposedTermSeasons || 2));
        if (p._renewSeason === GameState.seasonStartYear)
            return { ok: false, message: I18n.t('ag.renew.alreadyDone', { name: p.name }) };
        const termCap = this.maxContractTerm(p, club);
        if (term > termCap)
            return { ok: false, message: I18n.t('ag.deal.termTooLong', { club: club.name, term, cap: termCap }) };
        if (role && !this.roleAcceptable(p, club, role))
            return { ok: false, message: I18n.t('ag.deal.roleTooHigh', { club: club.name, name: p.name, role: roleLabel(role, p.age, p.position), ceil: roleLabel(this.clubRoleCeiling(p, club), p.age, p.position) }) };
        p.wage = agreedWage; p.contractUntilSeason = GameState.seasonStartYear + term; p.freeAgent = false; p._renewSeason = GameState.seasonStartYear;
        p._clubSince = GameState.absWeek();   // he signed up for this role again: his patience on the bench starts afresh (clubFit)
        // ...and he agreed to it, so he is content with it: a fresh start for playing time, as after a move
        p.morale.time = Math.max(p.morale.time, MORALE.TIME_RESET_ON_MOVE); p._benchStreak = 0;
        p.transferListed = false; delete p._listedAbs; delete p._listWins; p.loanListed = false; p._loanOk = false;   // committing to a new deal takes him off the market
        if (role && ROLE_ORDER.includes(role)) p.squadRole = this.roleForAge(role, p.age);
        p.cupKeeper = p.position === 'GK' && !!opts.cupKeeper && role === 'rotation';   // Cup Goalkeeper (GK Back Up only)
        recordWagePoint(p); p._contractAbility = p.ability; delete p._oldWages;
        // renewals stay NEUTRAL (no fee to weigh), so goodwill is the neutral +2, plus the fast-deal
        // bonus when it was wrapped up inside the first couple of rounds (see concludeRelDelta)
        this.changeRelationship(club.id, this.concludeRelDelta('NEUTRAL', o.neg ? o.neg.round : 1));
        // a renewal only fully settles his wage grievance if it actually clears "underpaid"; if he
        // re-signs for love of the club but is still below market, the raise is only a small comfort
        const mkt = PlayerGen.wageFor(p.ability, Math.max(club.reputation, p.ability)) * this.wageAskMult(p, club);
        p.morale.wage = (agreedWage / Math.max(1, mkt) >= MORALE.WAGE_FAIR_FROM)
            ? Math.max(p.morale.wage, 85)
            : Math.min(100, p.morale.wage + 8);
        // staying lifts how he feels about the club: more for a loyal man (renewalAtClub), and more or
        // less by whether the length of the deal is the kind he likes (contractLengthLong)
        let renewBoost = MORALE.CLUB_RENEW_BOOST;
        if (typeof Dialogue !== 'undefined') {
            const T = (typeof PERSONALITY !== 'undefined') ? PERSONALITY : { TERM_LONG: 4, TERM_SHORT: 2 };
            const pref = Dialogue.traitDelta(p, 'contractLengthLong');
            renewBoost *= (2 - Dialogue.traitMult(p, 'renewalAtClub')) * (1 + (term >= T.TERM_LONG ? pref : term <= T.TERM_SHORT ? -pref : 0));
        }
        p.morale.club = Math.min(100, p.morale.club + Math.round(renewBoost));
        this._checkPromiseKept(p, ['newContract', 'renegotiateRep']);
        if (typeof Dialogue !== 'undefined' && Dialogue.settleKeptPledge) Dialogue.settleKeptPledge(p);   // a pledged raise is kept now
        this._creditAgentAction(p, MORALE.AGENT_DEAL_BONUS);
        GameState.removeMail(mail.id);
        // He has just committed: every bid on the table dies with the signature. Clubs that still
        // want him have to come back with a fresh (and better) offer.
        GameState.inbox = GameState.inbox.filter(m => !(m.kind === 'transfer' && m.offer && m.offer.playerId === p.id));
        GameState.addLog(I18n.t('ag.log.renewed', { name: p.name, club: club.name, wage: UI.money(agreedWage), until: GameState.seasonLabelFor(p.contractUntilSeason), role: roleLabel(p.squadRole, p.age, p.position, p.cupKeeper) }), 'contract');
        return { ok: true, message: I18n.t('ag.renew.done', { wage: UI.money(agreedWage), role: roleLabel(p.squadRole, p.age, p.position, p.cupKeeper), until: GameState.seasonLabelFor(p.contractUntilSeason) }) };
    },

    acceptLoanOffer(mail, role, durationCode, cupKeeper) {
        const o = mail.offer, p = GameState.getPlayer(o.playerId);
        const borrower = Clubs.getClubById(o.toClubId);
        if (!p || !borrower) return { ok: false, message: I18n.t('ag.gone') };
        { const no = this._rivalRefusal(p, borrower); if (no) return no; }
        if (p.pendingTransfer) return { ok: false, message: I18n.t('ag.loan.acceptPending', { name: p.name }) };
        const r = role || o.role || 'starter';
        const opts = this.loanDurationOptions(p);
        if (!opts.length) return { ok: false, message: I18n.t('ag.loan.noRoom', { name: p.name }) };
        const code = (durationCode && opts.find(o2 => o2.code === durationCode)) ? durationCode : opts[0].code;
        const end = this.computeLoanEnd(code);
        // capture BEFORE the move resets his playing-time context — the bonus is for fixing a
        // genuine problem, not for a loan that changed nothing he was unhappy about
        const timeWasBelowGood = p.morale && moraleBand(p.morale.time) !== 'GOOD';
        const hadPlayingTimeCase = !!(p.moraleCase && p.moraleCase.promise && p.moraleCase.promise.type === 'playingTime');
        p.onLoanAt = borrower.id; p.loanUntilSeason = end.until; p.loanMid = end.mid; p.loanListed = false; p.loanRole = r; p._loanOk = false;
        // scoped to the loan spell (auto-ignored once he's back home): a keeper loaned in as Back Up who takes the cup ties
        p.loanCupKeeper = p.position === 'GK' && !!cupKeeper && r === 'rotation';
        // a (shorter) settling-in at the loan club; an immediate loan cancels any settling at the parent club
        if (typeof Dialogue !== 'undefined') Dialogue.onLoanStarted(p, borrower.id);
        if (p.morale) { p.morale.time = MORALE.TIME_RESET_ON_MOVE; }
        p._playStreak = 0; p._benchStreak = 0;
        this.changeRelationship(borrower.id, +2);
        if (o.requested && typeof ClubRequests !== 'undefined') this.changeRelationship(borrower.id, ClubRequests.FILL_REL);   // the player they asked you for
        this._checkPromiseKept(p, ['playingTime', 'renegotiateRep']);
        if (timeWasBelowGood) this._creditAgentAction(p, hadPlayingTimeCase ? MORALE.AGENT_LOAN_BONUS_OPEN_CASE : MORALE.AGENT_LOAN_BONUS);
        else this._creditAgentAction(p, 0);   // still counts as contact for the neglect clock, just no bonus
        GameState.removeMail(mail.id);
        // a loan agreed: the other loan offers AND any transfer bids go; a contract offer from his own club stays
        GameState.inbox = GameState.inbox.filter(m => !(['loan', 'transfer'].includes(m.kind) && m.offer && m.offer.playerId === p.id));
        const durLabel = this.durLabel((opts.find(o2 => o2.code === code) || {}).label || code);
        GameState.addLog(I18n.t('ag.log.loaned', { name: p.name, club: borrower.name, role: roleLabel(r, p.age, p.position, p.loanCupKeeper), dur: durLabel }), 'loan');
        return { ok: true, message: I18n.t('ag.loan.done', { name: p.name, club: borrower.name, role: roleLabel(r, p.age, p.position, p.loanCupKeeper), dur: durLabel }) };
    },

    // sponsor deals still running this season or later
    activeSponsorCount(p) { return (p.sponsorDeals || []).filter(d => d.untilSeason >= GameState.seasonStartYear).length; },
    MAX_SPONSORS: 2,
    acceptSponsor(mail, optionIndex = 0) {
        const o = mail.offer, p = GameState.getPlayer(o.playerId);
        if (!p) return { ok: false, message: I18n.t('ag.gone') };
        if (this.activeSponsorCount(p) >= this.MAX_SPONSORS) return { ok: false, message: I18n.t('ag.sponsor.max', { name: p.name, n: this.MAX_SPONSORS }) };
        const opt = (o.options && o.options[optionIndex]) || (o.weeklyAmount != null ? { company: o.sponsorName, weekly: o.weeklyAmount, annual: 0, termSeasons: o.termSeasons || 1 } : null);
        if (!opt) return { ok: false, message: I18n.t('ag.sponsor.expired') };
        // never two active deals from the same brand (a stale offer could name one he has since signed)
        if ((p.sponsorDeals || []).some(d => d.company === opt.company && d.untilSeason >= GameState.seasonStartYear))
            return { ok: false, message: I18n.t('ag.sponsor.dupe', { name: p.name, company: opt.company }) };
        p.sponsorIncome += opt.weekly;
        if (!p.sponsorDeals) p.sponsorDeals = [];
        p.sponsorDeals.push({ company: opt.company, weekly: opt.weekly, annual: opt.annual, untilSeason: GameState.seasonStartYear + opt.termSeasons });
        // pay the first annual instalment now (your sponsor cut on it goes to the agency)
        const annualCut = Math.round((opt.annual || 0) * p.sponsorCommission / 100);
        if (annualCut) { GameState.agency.balance += annualCut; GameState.addFinance('Sponsoring', annualCut, p); }
        this._creditAgentAction(p, 6);   // unchanged +6 bump, now also resets the neglect clock (Phase 2)
        this.creditSponsorRep();         // a little reputation, capped per season (docs/reputation-design.md)
        GameState.removeMail(mail.id);
        const weeklyCut = Math.round(opt.weekly * p.sponsorCommission / 100);
        GameState.addLog(I18n.t('ag.log.sponsorSigned', { name: p.name, company: opt.company, weekly: UI.money(opt.weekly), annual: opt.annual ? I18n.t('ag.log.plusAnnual', { amt: UI.money(opt.annual) }) : '', terms: opt.termSeasons }), 'sign');
        return { ok: true, message: I18n.t('ag.sponsor.signed', { name: p.name, company: opt.company, weekly: UI.money(opt.weekly), lump: opt.annual ? I18n.t('ag.sponsor.lump', { amt: UI.money(opt.annual) }) : '', terms: opt.termSeasons, pct: p.sponsorCommission, cut: UI.money(weeklyCut), annualCut: annualCut ? I18n.t('ag.sponsor.annualCut', { amt: UI.money(annualCut) }) : '' }) };
    },

    declineMail(mail) { GameState.removeMail(mail.id); },

    // ---- injury treatments ----
    // The ONE place a player comes back from an injury (the weekly countdown, off-season healing, and a
    // treatment that ends it): his history, what he had (for the re-injury window), and your mail.
    recoverInjury(p) {
        if (!p.injury) return;
        const inj = p.injury;
        // weeks: how long it was diagnosed at; out: how long he was really out (treatment shortens it).
        // Injuries from before startAbs existed have only `weeks`.
        const h = { id: inj.id, type: inj.type, weeks: inj.total, season: GameState.seasonLabel() };
        if (inj.startAbs != null) h.out = Math.max(0, GameState.absWeek() - inj.startAbs);
        (p.injuryHistory = p.injuryHistory || []).push(h);
        // old saves stored only the English name: find the entry (and its body area) by that
        const entry = (typeof _INJ_BY_ID !== 'undefined' && inj.id && _INJ_BY_ID[inj.id])
            || (typeof _INJ_BY_NAME !== 'undefined' && _INJ_BY_NAME[String(inj.type || '').toLowerCase()]) || null;
        p.lastInjury = { id: (entry && entry.id) || inj.id || null, region: (entry && entry.region) || null, fitAbsWeek: GameState.absWeek() };
        // a long lay-off costs a player who has stopped growing some ability for good (players.js AGEING),
        // judged on the weeks he was really out: bringing him back sooner saves some of it
        const lost = (typeof PlayerDev !== 'undefined' && PlayerDev.injurySetback) ? PlayerDev.injurySetback(p, entry, h.out != null ? h.out : inj.total) : 0;
        if (p.agentId === 'me') {
            let t = I18n.t('ag.log.recovered', { name: p.name, type: (typeof injuryName === 'function' ? injuryName(inj) : inj.type) });
            if (lost) t += ' ' + I18n.t('ag.injury.setback', { n: lost });
            GameState.addLog(t, 'info'); GameState.addMail({ playerId: p.id, kind: 'news', cat: 'injury', subject: I18n.t('ag.mail.fitSubj', { name: p.name }), body: t, ttl: 2 });
            // back from a long layoff (judged on its ORIGINAL length): he gets in touch himself
            if (typeof Dialogue !== 'undefined' && Dialogue.onComeback) Dialogue.onComeback(p, inj.total);
        }
        p.injury = null;
    },
    // Weeks a player has spent injured over his career: every past injury (the real time out where it
    // was recorded, else its diagnosed length) plus the weeks of the current one so far.
    injuryWeeksTotal(p) {
        let n = 0;
        (p.injuryHistory || []).forEach(h => { n += (h.out != null ? h.out : (h.weeks || 0)); });
        if (p.injury) {
            const i = p.injury;
            n += i.startAbs != null ? Math.max(0, GameState.absWeek() - i.startAbs) : Math.max(0, Math.round((i.total || 0) - (i.weeksOut || 0)));
        }
        return n;
    },
    // The body area he has hurt most often, counting the current injury: { region, n } or null. Injuries
    // with no body area (illness, a bruise) don't count; a tie goes to the most recent.
    mostInjuredRegion(p) {
        const list = (p.injuryHistory || []).concat(p.injury ? [p.injury] : []);
        const count = {}, last = {};
        list.forEach((h, i) => {
            const e = (typeof _INJ_BY_ID !== 'undefined' && h.id && _INJ_BY_ID[h.id])
                || (typeof _INJ_BY_NAME !== 'undefined' && _INJ_BY_NAME[String(h.type || '').toLowerCase()]) || null;
            if (!e || !e.region) return;
            count[e.region] = (count[e.region] || 0) + 1; last[e.region] = i;
        });
        const best = Object.keys(count).sort((a, b) => count[b] - count[a] || last[b] - last[a])[0];
        return best ? { region: best, n: count[best] } : null;
    },
    // Treatment that can't change anything is refused (and costs nothing). He loses a whole week each week
    // and is fit at 0, so with exactly 1 week left neither treatment brings him back sooner; with half a
    // week left a physio session (0.5 -> 0) still helps, a specialist (rounds back to 0.5) does not.
    treatmentUseful(p, kind) {
        if (!p || !p.injury) return false;
        const w = p.injury.weeksOut;
        return kind === 'physio' ? w !== 1 : w > 1;
    },
    // priced on the ORIGINAL length, so waiting for an injury to drop below a tier never pays
    specialistCost(p) {
        const t = (p.injury && (p.injury.total || Math.ceil(p.injury.weeksOut))) || 0;   // old saves without total
        return INJ.SPEC_PRICE.find(s => t >= s.minTotal).price;
    },
    treatPhysio(p) {
        if (!p.injury) return { ok: false, message: I18n.t('ag.fullyFit', { name: p.name }) };
        const aw = GameState.absWeek();
        if (p.injury.treatedWeek === aw) return { ok: false, message: I18n.t('ag.physio.treated', { name: p.name }) };
        if (!this.treatmentUseful(p, 'physio')) return { ok: false, message: I18n.t('ag.treat.noEffect', { name: p.name }) };
        const cost = INJ.PHYSIO_PRICE;
        if (GameState.agency.balance < cost) return { ok: false, message: I18n.t('ag.physio.cost', { cost: UI.money(cost) }) };
        GameState.agency.balance -= cost; GameState.addFinance('Physio treatments', -cost, p);
        p.injury.weeksOut = Math.max(0, p.injury.weeksOut - 0.5);
        p.injury.treatedWeek = aw;
        GameState.addLog(I18n.t('ag.log.physio', { name: p.name, cost: UI.money(cost) }), 'money');
        if (p.injury.weeksOut <= 0) { this.recoverInjury(p); return { ok: true, message: I18n.t('ag.physio.doneFit', { name: p.name }) }; }
        return { ok: true, message: I18n.t('ag.physio.doneOut', { name: p.name, wk: this._wk(p.injury.weeksOut) }) };
    },
    treatSpecialist(p) {
        if (!p.injury) return { ok: false, message: I18n.t('ag.fullyFit', { name: p.name }) };
        if (p.injury.specialistUsed) return { ok: false, message: I18n.t('ag.spec.used', { name: p.name }) };
        const aw = GameState.absWeek();
        if (p.injury.treatedWeek === aw) return { ok: false, message: I18n.t('ag.spec.sameWeek') };
        if (!this.treatmentUseful(p, 'specialist')) return { ok: false, message: I18n.t('ag.treat.noEffect', { name: p.name }) };
        const cost = this.specialistCost(p);
        if (GameState.agency.balance < cost) return { ok: false, message: I18n.t('ag.spec.cost', { cost: UI.money(cost) }) };
        GameState.agency.balance -= cost; GameState.addFinance('Specialists', -cost, p);
        // half the remaining time, but never more than SPEC_MAX_CUT weeks
        const cut = Math.min(p.injury.weeksOut / 2, INJ.SPEC_MAX_CUT);
        p.injury.weeksOut = Math.round((p.injury.weeksOut - cut) / 0.5) * 0.5;
        p.injury.specialistUsed = true;
        p.injury.treatedWeek = aw;
        GameState.addLog(I18n.t('ag.log.specialist', { name: p.name, cost: UI.money(cost) }), 'money');
        if (p.injury.weeksOut <= 0) { this.recoverInjury(p); return { ok: true, message: I18n.t('ag.spec.doneFit', { name: p.name }) }; }
        return { ok: true, message: I18n.t('ag.spec.doneOut', { name: p.name, wk: this._wk(p.injury.weeksOut) }) };
    },
    _wk(w) { return (Math.round(w * 2) / 2) + ' week(s)'; },

    // ---------- gifts / release / listing ----------
    // gift cost scales with the player's wage — better-paid players have pricier tastes
    giftCost(tier, p) {
        const wage = p ? (p.wage || 0) : 1000;
        const mult = MORALE.GIFT_COST_MULT[tier] || MORALE.GIFT_COST_MULT.small;
        return Math.max(MORALE.GIFT_COST_MIN, Math.round(wage * mult / 10) * 10);
    },
    giftBoost(tier) { return MORALE.GIFT_BOOST[tier] || MORALE.GIFT_BOOST.small; },
    // a given tier is off cooldown once 2 full seasons have passed since it was last given
    giftTierReady(p, tier) {
        const last = p._giftLog && p._giftLog[tier];
        return last == null || GameState.absWeek() - last >= MORALE.GIFT_TIER_COOLDOWN_WEEKS;
    },
    giveGift(p, tier) {
        if (!p._giftLog) p._giftLog = { small: null, medium: null, large: null, lastAny: null };
        if (p.moraleCase && p.moraleCase.dim === 'agent' && p.moraleCase.stage >= 3)
            return { ok: false, message: I18n.t('ag.gift.refuses', { name: p.name }) };
        if (!this.giftTierReady(p, tier)) {
            const weeksLeft = MORALE.GIFT_TIER_COOLDOWN_WEEKS - (GameState.absWeek() - p._giftLog[tier]);
            return { ok: false, message: I18n.t('ag.gift.recent', { name: p.name, n: Math.ceil(weeksLeft / 52) }) };
        }
        const cost = this.giftCost(tier, p);
        if (GameState.agency.balance < cost) return { ok: false, message: I18n.t('ag.gift.cost', { amt: UI.money(cost) }) };
        GameState.addFinance('Gifts & relationships', -cost, p);
        GameState.agency.balance -= cost;
        const aw = GameState.absWeek();
        // gifts too close together (any tier) ring hollow — halved effect within the window
        const diminished = p._giftLog.lastAny != null && (aw - p._giftLog.lastAny) < MORALE.GIFT_DIMINISH_WEEKS;
        const boost = this.giftBoost(tier) * (diminished ? MORALE.GIFT_DIMINISH_FACTOR : 1);
        const strained = p.morale.agent < 50;   // read BEFORE the boost: was this a peace offering?
        p.morale.agent = Math.min(100, p.morale.agent + boost);
        p._giftLog[tier] = aw; p._giftLog.lastAny = aw;
        const lines = {
            small: ['“Cheers — appreciate the thought.”', '“Nice of you, thanks.”', '“A little something, eh? Ta.”'],
            medium: ['“Now that’s a proper gift — thank you!”', '“Really generous of you, cheers.”', '“You’ve got good taste, I’ll give you that.”'],
            large: ['“Wow — you didn’t have to! I won’t forget this.”', '“This is incredible, thank you so much!”', '“Now we’re talking — you look after me and I’ll repay it on the pitch.”']
        };
        const arr = lines[tier] || lines.small;
        const quote = arr[Math.floor(Rng.next() * arr.length)];
        GameState.addLog(I18n.t('ag.log.gift', { name: p.name, tier, amt: UI.money(cost), dim: diminished ? I18n.t('ag.log.giftDim') : '' }), 'info');
        // a gift lands hardest when things between you are strained (see js/dialogue.js)
        if (typeof Dialogue !== 'undefined') Dialogue.addBond(p, strained ? 2 : 1);
        // `scene` lets the UI play the reaction as a short conversation instead of a banner
        return { ok: true, quote, scene: true, tier, diminished, message: I18n.t('ag.gift.result', { name: p.name, quote, note: diminished ? I18n.t('ag.gift.diminishedNote') : '' }), cost };
    },

    // ---------- morale case actions ----------
    // (the "Talk to him" flow is now the Dialogue complaint scene — see js/dialogue.js /
    // ui/js/screen-dialogue.js; the old flat-bonus Agency.talkToClient it replaced is gone)

    // ---- the promise notebook (Clients > Promises, and the client's Morale tab) ----
    // Everything you have given a client your word on and not yet kept: the promise made over a
    // complaint (moraleCase.promise; kept by the deal its type names, see _checkPromiseKept) and a
    // pledge given in a chat (p.pledge; js/dialogue.js, kept the week it happens). Each falls due at
    // dueAbs and is broken then. One made over a wage complaint on hold (Sim.wageCaseOnHold) waits with it.
    promisesOf(p) {
        const out = [];
        if (!p || p.agentId !== 'me') return out;
        const c = p.moraleCase;
        if (c && c.promise) out.push({ p, src: 'case', type: c.promise.type, dueAbs: c.promise.deadlineAbsWeek, held: typeof Sim !== 'undefined' && !!Sim.wageCaseOnHold && Sim.wageCaseOnHold(p) });
        const g = p.pledge, P = typeof Dialogue !== 'undefined' && g ? Dialogue.PLEDGE[g.type] : null;
        if (P) {
            const e = { p, src: 'pledge', type: g.type, dueAbs: g.dueAbs, held: false };
            if (g.type === 'raise') { e.target = Math.ceil(g.wage * (1 + P.rise) - 0.5); e.now = p.wage || 0; }
            if (g.type === 'home') e.country = (p.facts && p.facts.home) || Dialogue._homeCountryOf(p);
            out.push(e);
        }
        return out;
    },
    openPromises() { return this.clients().reduce((all, p) => all.concat(this.promisesOf(p)), []).sort((a, b) => a.dueAbs - b.dueAbs); },
    // which promise types make sense for the player's currently open case
    validPromiseTypes(p) {
        if (!p.moraleCase || p.moraleCase.stage !== 1) return [];
        return MORALE_PROMISE_TYPES[p.moraleCase.dim] || [];
    },
    makePromise(p, type) {
        if (!this.isClient(p)) return { ok: false, message: I18n.t('ag.notClient') };
        const c = p.moraleCase;
        if (!c || c.stage !== 1) return { ok: false, message: I18n.t('ag.promise.noCase') };
        if (!this.validPromiseTypes(p).includes(type)) return { ok: false, message: I18n.t('ag.promise.badFit') };
        c.promise = { type, deadlineAbsWeek: moralePromiseDeadline(type) };
        GameState.addLog(I18n.t('ag.log.promised', { name: p.name }), 'morale');
        return { ok: true, message: I18n.t('ag.promise.made', { name: p.name }) };
    },

    repRemainingWeeks(p) {
        if (p.repExpired) return 0;
        const seasonsLeft = Math.max(0, (p.repUntilSeason ?? GameState.seasonStartYear) - GameState.seasonStartYear);
        const weeksThisSeason = Math.max(0, 45 - GameState.week);
        return seasonsLeft * 45 + weeksThisSeason;
    },
    releaseFee(p) { return p.repExpired ? 0 : Math.round(p.wage * this.repRemainingWeeks(p) * p.wageCommission / 100); },
    releasePlayer(p) {
        const fee = this.releaseFee(p);
        if (GameState.agency.balance < fee) return { ok: false, message: I18n.t('ag.release.cost', { amt: UI.money(fee) }) };
        GameState.addFinance('Release pay-outs', -fee, p);
        GameState.agency.balance -= fee;
        p.agentId = null; p.wageCommission = 0; p.sponsorCommission = 0; p.repUntilSeason = null;
        p.transferListed = false; delete p._listedAbs; delete p._listWins; p.loanListed = false; p.dismissedTalent = true;   // ex-client: out of clients & talent, kept in Client History
        GameState.addLog(I18n.t('ag.log.released', { name: p.name, amt: UI.money(fee) }), 'warn');
        if (typeof Achievements !== 'undefined') Achievements.noteRelease();
        return { ok: true, message: I18n.t('ag.release.done', { name: p.name, amt: UI.money(fee) }) };
    },
    toggleTransferList(p) { this.setTransferListed(p, !p.transferListed); GameState.addLog(I18n.t(p.transferListed ? 'ag.log.txlistAdded' : 'ag.log.txlistRemoved', { name: p.name }), 'info'); return p.transferListed; },
    toggleLoanList(p) { p.loanListed = !p.loanListed; if (p.loanListed) p._loanOffersFrom = GameState.absWeek() + 1; GameState.addLog(I18n.t(p.loanListed ? 'ag.log.loanlistAdded' : 'ag.log.loanlistRemoved', { name: p.name }), 'info'); return p.loanListed; },

    // ---------- helpers ----------
    // the most a club will spend on a single player, driven by its league's wealth and its own standing.
    // the Premier League can bankroll huge fees; the Eredivisie and lower leagues simply cannot.
    _leagueCap(div) {
        // DRD is the Dutch amateur bottom rung (Derde Divisie) — nowhere near as well-funded as other
        // countries' tier-4 leagues (League Two is fully pro, Regionalliga/Primera Inferior semi-pro)
        // Swiss transfer/wage ceilings sit a notch under the Dutch ladder at every tier (Super League
        // clubs' reputations run neck-and-neck with the Eredivisie's, but real budgets fall a bit short)
        // Italy mirrors the Spanish ladder (Serie A≈La Liga money): A↔LaLiga, B↔LaLiga2, C↔PrimeraSup, D↔PrimeraInf
        const CAP = { PREM: 95000000, CHAMP: 32000000, LEAGUE1: 11000000, LEAGUE2: 4000000, Natleague: 1500000, ERE: 24000000, EED: 8000000, TWD: 3000000, DRD: 60000, BUNDES: 60000000, '2BUNDES': 18000000, '3LIGA': 6000000, REGIONAL1: 2500000, REGIONAL2: 1000000, REGIONAL3: 500000, LaLiga: 75000000, LaLiga2: 14000000, PrimeraSup: 5000000, PrimeraInf: 2000000, Segunda: 800000, SuperLeagueCH: 20000000, ChallengeLeague: 6500000, PromotionLeague: 2200000, '1.LigaCH': 45000, '2.LigaCH': 15000, SerieA: 75000000, SerieB: 14000000, SerieC: 5000000, SerieD: 2000000, Ligue1: 70000000, Ligue2: 13000000, Ligue3: 4500000, Ligue4: 1800000, Ligue5: 700000, LigaPortugal: 24000000, LigaPortugal2: 8000000, Liga3: 3000000, Liga4: 60000, JupilerProLeague: 24000000, ChallengerProLeague: 8000000, BelgianDivision1: 3000000, BelgianDivision2: 60000 };
        return CAP[div] != null ? CAP[div] : 6000000;
    },
    buyerMaxFee(club) {
        if (!club) return 6000000;
        let factor = Math.max(0.04, 0.5 + (club.reputation - 45) / 55);
        // genuine superclubs (Premier League giants, PSG, …) have near-bottomless wallets: from rep ~80
        // up the ceiling escalates sharply so a marquee 94+ signing is comfortably within reach.
        if (club.reputation > 80) factor *= 1 + (club.reputation - 80) * 0.4;
        return Math.round(this._leagueCap(club.division) * factor);
    },
    // intrinsic value of a player, independent of any particular buyer
    // the value curve by ability alone (before potential, age, form and contract): see playerValue
    baseValue(ability) {
        const v = 380 * Math.pow(1.15, ability);                       // steep in current ability
        // Soft-cap the very top of the ability curve so elite fees don't run away: it barely touches
        // players below ~80, but bends the 90+ range down hard (to a giant club a 99 tops out around
        // €250m, a 91 around €130m). Michaelis-style saturation toward a ~€300m asymptote.
        return 300e6 * v / (v + 317e6);
    },
    playerValue(p) {
        let v = this.baseValue(p.ability);
        const potGap = Math.max(0, (p.potential || p.ability) - p.ability);
        const potWeight = p.age <= 21 ? 1.3 : p.age <= 25 ? 0.8 : p.age <= 28 ? 0.4 : 0.15;
        v *= 1 + potGap * 0.045 * potWeight * this.potentialConfidence(p.ability);   // upside is worth most in the young — but muted for unproven low-ability players, see potentialConfidence()
        // age curve: young premium, then a steep, explicit decline from 31 so ageing players slide down
        // the market and become affordable to lower clubs. Relative to a 26-year-old of the same ability,
        // a 31yo is worth 35% less, 32→45%, 33→55%, 34→65%, 35→80%, 36→90%, 37+→95% less.
        const ageMult = p.age <= 19 ? 1.35 : p.age <= 21 ? 1.25 : p.age <= 23 ? 1.12 : p.age <= 26 ? 1.0
            : p.age <= 28 ? 0.80 : p.age <= 30 ? 0.72
            : p.age === 31 ? 0.65 : p.age === 32 ? 0.55 : p.age === 33 ? 0.45 : p.age === 34 ? 0.35
            : p.age === 35 ? 0.20 : p.age === 36 ? 0.10 : 0.05;
        v *= ageMult;
        v *= this.perfValueMult(p);   // a red-hot season pulls higher bids (up to +25%)
        const yrsLeft = Math.max(0, (p.contractUntilSeason || GameState.seasonStartYear) - GameState.seasonStartYear);
        v *= 0.78 + Math.min(4, yrsLeft) * 0.11;                       // longer deal left -> pricier
        return v;
    },
    // buyer-quality premium: from mid-table up this is unchanged, but it falls away steeply for genuinely
    // weak/amateur clubs (Dutch Derde Divisie, deep regional leagues abroad) instead of flooring at 72% of
    // "full value" for literally any buyer, however small
    buyerFactor(rep) { return rep >= 45 ? (0.72 + rep / 150) : Math.max(0.04, Math.pow(rep / 45, 4.5) * 1.02); },
    estimateFee(p, targetClub, opts = {}) {
        if (this.isPreContractFree(p)) return 0;   // a pre-contract signing costs no transfer fee (Bosman)
        let v = this.playerValue(p);
        if (targetClub) {
            v *= this.buyerFactor(targetClub.reputation);
            v = Math.min(v, this.buyerMaxFee(targetClub));            // but never beyond what they can afford
        }
        // a formal (stage 2+) transfer request is public knowledge — incoming bids come in lower.
        // Skipped by callers that apply their own case-discount (shopPlayer's smaller ask-price cut,
        // and stage-3 forced moves, which discount uniformly regardless of which dimension escalated).
        if (!opts.skipCaseDiscount && p.moraleCase && p.moraleCase.dim === 'club' && p.moraleCase.stage >= 2) {
            v *= MORALE.STAGE2_CLUB_FEE_MULT;
        }
        // transfer-listed: his club wants him gone, at a price that reflects how he's playing (LIST_BANDS)
        if (p.transferListed) v *= this.listBand(p).feeMult;
        const step = v < 50000 ? 1000 : 10000;                         // finer granularity for small, low-league fees
        return Math.max(500, Math.round(v / step) * step);
    },
    // agent's fee on a transfer scales with the size of the deal, up to €5m on a €100m+ move
    agentFeeCap(transferFee) {
        return Math.min(5000000, Math.round((transferFee || 0) * 0.05 / 1000) * 1000);
    },
    _offerObj(p, fromId, toId, fee, opts = {}) {
        const toClub = Clubs.getClubById(toId);
        return {
            playerId: p.id, fromClubId: fromId, toClubId: toId, transferFee: fee,
            proposedWage: this.offeredWage(p, toClub, { loyalty: false }),   // includes country tendency + form (item: cross-country payrise)
            role: this.maxRoleAt(p, toClub),
            initiatedByAgent: !!opts.initiatedByAgent
        };
    },
    _expiry(weeks) { return ((GameState.week + weeks - 1) % 52) + 1; },

    weeklyIncome() {
        return this.clients().reduce((s, p) => s + Math.round(p.wage * p.wageCommission / 100) + Math.round(p.sponsorIncome * p.sponsorCommission / 100), 0);
    },
    weeklyExpenses() { return GameState.agency.scouts.reduce((s, sc) => s + sc.weeklyCost, 0) + Upgrades.weeklyOfficeCost() + Upgrades.weeklyFacCost(); },
    weeklyBreakdown() {
        const cl = this.clients();
        return {
            wageComm: cl.reduce((s, p) => s + (this.isFreeAgent(p) ? 0 : Math.round(p.wage * p.wageCommission / 100)), 0),
            sponsorComm: cl.reduce((s, p) => s + Math.round(p.sponsorIncome * p.sponsorCommission / 100), 0),
            scoutWages: GameState.agency.scouts.reduce((s, sc) => s + sc.weeklyCost, 0),
            office: Upgrades.weeklyOfficeCost(),
            facilities: Upgrades.weeklyFacCost()
        };
    }
};
