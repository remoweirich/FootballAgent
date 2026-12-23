// ============================================================
//  Call-ups (docs/international.md, "Call-ups"): your clients in their national teams.
//
//  Before every window (weeks 10, 16, 35, 48) each national team with an eligible client names
//  its squad. A client's role comes from his rating against the team's skill level (reputation
//  + 2), bands scaled by population; position and group caps then push extra clients down. The
//  rest of every squad is virtual, at the team's reputation, so only clients are modelled.
//  Called-up starters and stars lift the team like clients lift a club: rep + sum(ability - rep)/11.
//
//  State on GameState.intl:
//    cu    { key: '2027:1', squads: { nationId: { list: [{ id, role }], boost } } } the current window
//    res   [[L, home, away, hg, ag, comp code, stage, neutral, tag]] every match of the last 104 weeks
//    fin   { nationId: [[comp, year, stage]] } how far a nation got at every tournament it played
//  On a player: intlStats { [season]: { [comp]: blankComp } }, intlNation.
// ============================================================
Object.assign(Internationals, {
    ROLE_RANK: { star: 0, starter: 1, rotation: 2, reserve: 3 },
    POS_GROUP: { GK: 'GK', CB: 'D', LB: 'D', RB: 'D', CDM: 'M', CM: 'M', CAM: 'M', LW: 'A', RW: 'A', ST: 'A' },

    // the national team a player can play for (by his nationality), or null
    nationOfPlayer(p) {
        if (!p || !p.nationality) return null;
        if (!this._natMap) { this._natMap = {}; NATIONS.forEach(n => { if (n.nationality && !n.suspended) this._natMap[n.nationality] = n.id; }); }
        return this._natMap[p.nationality] || null;
    },
    skillLevel(nid, y) { const C = INTL_CONFIG; return Math.min(C.REP_CAP, this.repAt(nid, y != null ? y : GameState.seasonStartYear)) + C.CALLUP_SKILL_OFFSET; },
    // the bands for a nation: { star, starter, rotation, reserve } = the lowest rating of each
    callupBands(nid, y) {
        const C = INTL_CONFIG, n = NATIONS_BY_ID[nid], S = this.skillLevel(nid, y);
        const pop = (n && n.population) || 0;
        const [, rot, res] = C.CALLUP_BANDS_BY_POP.find(b => pop < b[0]) || C.CALLUP_BANDS_BY_POP[C.CALLUP_BANDS_BY_POP.length - 1];
        return { skill: S, star: S + C.CALLUP_STAR_FROM, starter: S + C.CALLUP_STARTER_FROM, rotation: S - rot, reserve: S - res };
    },
    _naturalRole(ability, B) {
        return ability >= B.star ? 'star' : ability >= B.starter ? 'starter' : ability >= B.rotation ? 'rotation' : ability >= B.reserve ? 'reserve' : null;
    },
    _lower(a, b) { if (!a || !b) return null; return this.ROLE_RANK[a] >= this.ROLE_RANK[b] ? a : b; },
    // A nation's squad from its eligible clients: [{ id, role }]. Exposed for tests and the UI.
    pickSquad(nid, players, y) {
        const C = INTL_CONFIG, B = this.callupBands(nid, y);
        const XI = r => r === 'star' || r === 'starter';
        let cand = players.map(p => ({ p, role: this._naturalRole(p.ability, B) })).filter(c => c.role);
        // rated in the reserve band: picked by chance (a talent usually, an older player rarely)
        const RC = C.CALLUP_RESERVE_CHANCE;
        cand = cand.filter(c => c.role !== 'reserve' || Rng.next() < ((c.p.age || 0) <= C.CALLUP_YOUNG_MAX_AGE ? RC.young : c.p.intlCalled ? RC.capped : RC.uncapped));
        // within a position: the first (cap) keep their role, the next is rotation at best, the
        // one after reserve at best, anyone further misses out
        const byPos = {};
        cand.forEach(c => (byPos[c.p.position] = byPos[c.p.position] || []).push(c));
        Object.keys(byPos).forEach(pos => {
            const cap = C.CALLUP_XI_POS[pos] || 1;
            byPos[pos].sort((a, b) => b.p.ability - a.p.ability || (a.p.id < b.p.id ? -1 : 1)).forEach((c, i) => {
                if (i < cap) return;
                c.role = i === cap ? this._lower(c.role, 'rotation') : i === cap + 1 ? this._lower(c.role, 'reserve') : null;
            });
        });
        cand = cand.filter(c => c.role);
        // at most CALLUP_RESERVE_PER_LINE reserve per line, the best-rated
        ['GK', 'D', 'M', 'A'].forEach(g => cand.filter(c => c.role === 'reserve' && this.POS_GROUP[c.p.position] === g)
            .sort((a, b) => b.p.ability - a.p.ability || (a.p.id < b.p.id ? -1 : 1)).slice(C.CALLUP_RESERVE_PER_LINE).forEach(c => { c.role = null; }));
        cand = cand.filter(c => c.role);
        // starters + stars per group, then outfield in total: the lowest-rated drop to rotation
        const demote = (list, max) => list.filter(c => XI(c.role)).sort((a, b) => a.p.ability - b.p.ability).slice(0, Math.max(0, list.filter(c => XI(c.role)).length - max)).forEach(c => { c.role = 'rotation'; });
        ['D', 'M', 'A'].forEach(g => demote(cand.filter(c => this.POS_GROUP[c.p.position] === g), C.CALLUP_XI_GROUP[g]));
        demote(cand.filter(c => c.p.position !== 'GK'), C.CALLUP_XI_OUTFIELD);
        // squad limits: per position, per group (the wildcards: a group may take what the other
        // groups' minimums leave), 23 in all; the weakest role / rating misses out
        const M = C.CALLUP_GROUP_MIN, total = C.CALLUP_SQUAD_MAX;
        const groupMax = { GK: M.GK, D: total - M.GK - M.M - M.A, M: total - M.GK - M.D - M.A, A: total - M.GK - M.D - M.M };
        cand.sort((a, b) => this.ROLE_RANK[a.role] - this.ROLE_RANK[b.role] || b.p.ability - a.p.ability || (a.p.id < b.p.id ? -1 : 1));
        const nPos = {}, nGrp = {}, out = [];
        cand.forEach(c => {
            const pos = c.p.position, g = this.POS_GROUP[pos];
            if ((nPos[pos] || 0) >= (C.CALLUP_POS_MAX[pos] || 0) || (nGrp[g] || 0) >= groupMax[g] || out.length >= total) return;
            nPos[pos] = (nPos[pos] || 0) + 1; nGrp[g] = (nGrp[g] || 0) + 1;
            out.push({ id: c.p.id, role: c.role });
        });
        return out;
    },
    // clients who may be called up: by nation
    _eligibleClients() {
        const C = INTL_CONFIG, by = {};
        if (typeof Agency === 'undefined') return by;
        Agency.clients().forEach(p => {
            if (p.retired || p.injury || (p.age || 0) < C.CALLUP_MIN_AGE) return;
            const nid = this.nationOfPlayer(p); if (!nid) return;
            (by[nid] = by[nid] || []).push(p);
        });
        return by;
    },
    // the window a week belongs to: index into CALLUP_WINDOWS and the season it belongs to
    callupWindow(y, w) {
        const W = INTL_CONFIG.CALLUP_WINDOWS;
        for (let i = 0; i < W.length; i++) if (W[i].weeks.includes(w)) return { i, season: w <= 2 ? y - 1 : y, key: (w <= 2 ? y - 1 : y) + ':' + i };
        return null;
    },
    // name every squad for window `i` of season y (and tell the agent who made it)
    _callups(y, i, notify) {
        const I = this.state(), key = y + ':' + i, by = this._eligibleClients(), squads = {}, wasCalled = {};
        const prev = this._year; this._year = y;
        const summer = i === INTL_CONFIG.CALLUP_WINDOWS.length - 1 ? this._summerNations(y) : null;
        Object.keys(by).forEach(nid => {
            if (summer && !summer.has(nid)) return;   // no match this summer: no squad
            const list = this.pickSquad(nid, by[nid], y);
            if (!list.length) return;
            list.forEach(e => { const p = GameState.getPlayer(e.id); if (p) { wasCalled[e.id] = !!p.intlCalled; p.intlCalled = true; p.intlNation = nid; } });
            const rep = Math.min(INTL_CONFIG.REP_CAP, this.repAt(nid, y));
            const boost = list.filter(e => e.role === 'star' || e.role === 'starter').reduce((s, e) => s + Math.max(0, (GameState.getPlayer(e.id) || {}).ability - rep || 0) / 11, 0);
            // ...and by unit, as in club games (League.units): what the called-up stars and starters lift
            const units = { att: 0, mid: 0, def: 0 };
            if (typeof League !== 'undefined' && League.UNIT_OF) list.forEach(e => {
                const pl = GameState.getPlayer(e.id), u = pl && League.UNIT_OF[pl.position];
                if (u && (e.role === 'star' || e.role === 'starter')) units[u[0]] += Math.max(0, pl.ability - rep) * u[1];
            });
            Object.keys(units).forEach(k => { units[k] = Math.round(units[k] / League.UNIT_SLOTS[k] * 100) / 100; });
            // a generational or consistently excellent star or starter lifts it further (League.FORM_IMPACT)
            if (typeof League !== 'undefined' && League.formImpact) {
                const fx = League.formImpact(list.filter(e => e.role === 'star' || e.role === 'starter').map(e => GameState.getPlayer(e.id)).filter(Boolean).map(pl => [pl.position, pl]));
                if (fx.score !== 1) units.score = Math.round(fx.score * 10000) / 10000;
                if (fx.concede !== 1) units.concede = Math.round(fx.concede * 10000) / 10000;
            }
            squads[nid] = { list, boost: Math.round(boost * 100) / 100, units };
        });
        this._year = prev;
        I.cu = { key, squads };
        // a first call-up, or a regular left out: he may want to talk about it
        if (notify && !this._silent && typeof Dialogue !== 'undefined' && Dialogue.onCallups) Dialogue.onCallups({ squads, by, wasCalled, summer: !!summer });
        if (notify && !this._silent) {
            const groups = this.callupGroups(squads, y, i, wasCalled);
            const total = groups.reduce((s, g) => s + g.players.length, 0);
            if (total) {
                // the mail carries the squads (the mail screen draws them grouped by nation, with the
                // window's fixtures); the body is the plain-text fallback, grouped the same way
                const lines = groups.map(g => I18n.t('intl.cu.lineNation', { nation: this.name(g.nid), names: g.players.map(r => r.name + ' (' + r.pos + ')').join(', ') }));
                const subject = I18n.t('intl.cu.subjX', { clients: this.countText(total, 'Client'), nations: this.countText(groups.length, 'Nation') });
                GameState.addMail({ kind: 'news', cat: 'callup', subject, body: I18n.t('intl.cu.body') + '\n' + lines.join('\n'), callup: { y, i, groups }, ttl: 3 });
                this._weekCallups = [this.callupSummary(groups)];   // the week summary (Sim.advanceWeek): one grouped line
            }
        }
        return I.cu;
    },
    // "7 clients" / "1 nation": the count with its noun (keys intl.cu.n<Kind>s / intl.cu.one<Kind>)
    countText(n, kind) { return n === 1 ? I18n.t('intl.cu.one' + kind) : I18n.t('intl.cu.n' + kind + 's', { n }); },
    // the call-up mail's content: one group per nation (most of your clients first), its players
    // GK -> DEF -> MID -> ATT then by squad role, and the nation's fixtures in that window
    CU_LINE: { GK: 0, CB: 1, LB: 1, RB: 1, CDM: 2, CM: 2, CAM: 2, LW: 3, RW: 3, ST: 3 },
    CU_ROLE: ['star', 'starter', 'rotation', 'reserve'],
    CU_POS_ORDER: ['GK', 'LB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'ST', 'RW'],
    _cuTier(role) { return role === 'star' || role === 'starter' ? 0 : 1; },
    _cuPos(pos) { const i = this.CU_POS_ORDER.indexOf(pos); return i < 0 ? 99 : i; },
    // Call-ups are only recorded while a player is your client, so when he becomes one we estimate
    // once whether he had been capped before: 24 or older and already good enough for at least a
    // rotation place in his country's squad. A player you sign young, or before he was good enough,
    // gets NEW at his first call-up at any age; an established international you sign does not.
    CU_PRIOR_MIN_AGE: 24, CU_PRIOR_RECENT_WEEKS: 26,
    estimatePriorCaps(p) {
        if (!p || (p.age || 0) < this.CU_PRIOR_MIN_AGE) return false;
        const nid = this.nationOfPlayer(p); if (!nid) return false;
        const role = this._naturalRole(p.ability || 0, this.callupBands(nid));
        return role === 'star' || role === 'starter' || role === 'rotation';
    },
    _capsOf(p) {
        let caps = 0;
        Object.values(p.intlStats || {}).forEach(s => Object.values(s).forEach(c => { caps += c.apps || 0; }));
        return caps;
    },
    // A first ever call-up: never called while with you, no caps, and not already an international when he
    // joined you (estimated at signing). A client from an older save without the estimate: a recent signing
    // is estimated now; one with you for longer, never called up meanwhile, was clearly not an international.
    // The call-up mail's NEW tag and the call-up chat (Dialogue.onCallups) both go by this.
    isFirstCallup(p, wasCalled) {
        if (p._intlPrior == null) p._intlPrior = p._signedAbs != null && GameState.absWeek() - p._signedAbs < this.CU_PRIOR_RECENT_WEEKS ? this.estimatePriorCaps(p) : false;
        return !wasCalled && !this._capsOf(p) && !p._intlPrior;
    },
    callupGroups(squads, y, i, wasCalled) {
        const win = INTL_CONFIG.CALLUP_WINDOWS[i], keys = new Set((win ? win.weeks : []).map(w => this._absKey(y, w)));
        const line = pos => this.CU_LINE[pos] != null ? this.CU_LINE[pos] : 9;
        return Object.keys(squads).map(nid => {
            const players = squads[nid].list.map(e => {
                const p = GameState.getPlayer(e.id); if (!p) return null;
                return { id: p.id, name: p.name, pos: p.position, role: e.role, caps: this._capsOf(p), isNew: this.isFirstCallup(p, (wasCalled || {})[p.id]) };
            // the likely XI first (star players and starters), then rotation and reserves; each group by position
            }).filter(Boolean).sort((a, b) => this._cuTier(a.role) - this._cuTier(b.role) || this._cuPos(a.pos) - this._cuPos(b.pos)
                || this.CU_ROLE.indexOf(a.role) - this.CU_ROLE.indexOf(b.role) || b.caps - a.caps);
            let fixtures = [];
            try { fixtures = (this.nationSchedule ? this.nationSchedule(nid) : []).filter(f => keys.has(f.L)).slice(0, 6).map(f => ({ comp: f.comp, week: f.week, opp: f.opp, venue: f.venue, year: this.TOUR_COMPS[f.comp] ? f.season + 1 : null })); } catch (e) { fixtures = []; }
            return { nid, players, fixtures };
        }).filter(g => g.players.length)
            .sort((a, b) => b.players.length - a.players.length || String(this.name(a.nid)).localeCompare(String(this.name(b.nid))));
    },
    // "Switzerland 3 · Germany 2 · first call-ups: 2"
    callupSummary(groups) {
        const fresh = groups.reduce((s, g) => s + g.players.filter(r => r.isNew).length, 0);
        return groups.map(g => this.name(g.nid) + ' ' + g.players.length).join(' · ') + (fresh ? ' · ' + I18n.t('intl.cu.newN', { n: fresh }) : '');
    },
    // the role's name, as for clubs (Star Player, Starter, ...; keepers: First Choice, Back Up, Third Keeper)
    ROLE_EN: { star: 'Star Player', starter: 'Starter', rotation: 'Rotation', reserve: 'Reserve', firstChoice: 'First Choice', backUp: 'Back Up', thirdKeeper: 'Third Keeper' },
    // every nation with a match in the summer window of season y: the tournaments, the Nations
    // League Finals (UEFA, AFC) and the Finalissima
    _summerNations(y) {
        const I = this.state(), S = I && I.seasons[y], out = new Set();
        if (!S) return out;
        const tour = T => { if (T) (T.groups || []).forEach(g => g.teams.forEach(id => out.add(id))); };
        const four = F => { if (F && F.sf) F.sf.forEach(m => { out.add(m.h); out.add(m.a); }); };
        tour(S.tour); four(S.finals);
        if (S.am) { tour(S.am.gold && S.am.gold.tour); tour(S.am.copa && S.am.copa.tour); }
        if (S.caf) { tour(S.caf.afq && S.caf.afq.tour); tour(S.caf.anl && S.caf.anl.tour); }
        if (S.ao) { tour(S.ao.ac && S.ao.ac.tour); tour(S.ao.onc && S.ao.onc.tour); four(S.ao.nl && S.ao.nl.finals); }
        // the Finalissima (week 50 of a season before a World Cup): last summer's EURO and Copa winners
        const P = I.seasons[y - 1];
        if (this.cyclePos && this.cyclePos(y) === 'NL_BEFORE' && P) {
            if (P.tour && P.tour.winner) out.add(P.tour.winner);
            if (P.am && P.am.copa && P.am.copa.tour && P.am.copa.tour.winner) out.add(P.am.copa.tour.winner);
        }
        return out;
    },
    // is he with his national team right now? Only during a window's weeks (11-12, 17-18, 36-37,
    // 49-2), never in between: that is all the game ever shows of a squad
    withSquadNow(p) {
        const I = this.state(); if (!I || !I.cu || !p) return false;
        const win = this.callupWindow(GameState.seasonStartYear, GameState.week);
        if (!win || win.key !== I.cu.key) return false;
        return Object.values(I.cu.squads).some(sq => sq.list.some(e => e.id === p.id));
    },
    roleName(role, pos) {
        const k = pos === 'GK' ? ({ star: 'star', starter: 'firstChoice', rotation: 'backUp', reserve: 'thirdKeeper' })[role] : role;
        return typeof tRole === 'function' ? tRole(k, this.ROLE_EN[k] || k) : (this.ROLE_EN[k] || k);
    },
    // the squads for the window a match is in (named now if a save never got them)
    _squadsFor(season, w) {
        const I = this.state(), win = this.callupWindow(w <= 2 ? season + 1 : season, w);
        if (!win) return null;
        if (!I.cu || I.cu.key !== win.key) this._callups(win.season, win.i, false);
        return I.cu.squads;
    },
    // a client's call-up right now: { nation, role } or null
    callupOf(p) {
        const I = this.state(); if (!I || !I.cu || !p) return null;
        for (const nid of Object.keys(I.cu.squads)) { const e = I.cu.squads[nid].list.find(x => x.id === p.id); if (e) return { nation: nid, role: e.role, key: I.cu.key }; }
        return null;
    },
    // what the called-up stars and starters lift each unit by this window ({ att, mid, def } over the reputation)
    _unitsOf(id) {
        const I = this.state(), none = { att: 0, mid: 0, def: 0 };
        if (!I || this._matchWeek == null || !I.cu || !I.cu.squads[id]) return none;
        const season = this._year != null ? this._year : GameState.seasonStartYear;
        const win = this.callupWindow(this._matchWeek <= 2 ? season + 1 : season, this._matchWeek);
        return win && win.key === I.cu.key && I.cu.squads[id].units ? I.cu.squads[id].units : none;
    },
    // match strength: the reputation, lifted by called-up starters and stars
    _strength(id) {
        const base = this.rep(id), I = this.state();
        if (!I || this._matchWeek == null || !I.cu || !I.cu.squads[id]) return base;
        const season = this._year != null ? this._year : GameState.seasonStartYear;
        const win = this.callupWindow(this._matchWeek <= 2 ? season + 1 : season, this._matchWeek);
        return win && win.key === I.cu.key ? base + I.cu.squads[id].boost : base;
    },

    // ------------------------------------------------------------ the call-up week + each match
    _callupWeek(y, w) {
        const W = INTL_CONFIG.CALLUP_WINDOWS;
        W.forEach((win, i) => { if (win.announce === w) this._callups(y, i, true); });
        this._pruneResults(this._absKey(y, w));   // match lists: only the last RESULTS_KEEP_WEEKS
    },
    // every international match (Internationals._record): results log, then the clients' minutes
    onInternationalMatch(fx) {
        const season = this._year != null ? this._year : GameState.seasonStartYear;
        this._logResult(fx, season);
        const squads = this._squadsFor(season, fx.w);
        if (!squads) return;
        const appear = {};
        [[fx.h, fx.hg, fx.ag], [fx.a, fx.ag, fx.hg]].forEach(([nid, gf, ga]) => { if (squads[nid]) appear[nid] = this._clientsPlay(nid, squads[nid], fx, season, gf, ga); });
        // a final with your clients in either squad can be watched live, like a club final (js/attend.js)
        if (fx.st === 'final' && this.WATCHABLE_FINALS[fx.c] && typeof Attend !== 'undefined') {
            const m = Attend.considerIntl(fx, squads, appear, season);
            if (m) {
                fx._attendId = m.id; this._heldFinal = m.id;
                const I = this.state(), e = I.res && I.res[I.res.length - 1];
                if (e && e[1] === fx.h && e[2] === fx.a) { while (e.length < 10) e.push(0); e[10] = m.id; }   // the nation page hides it too
            }
        }
    },
    _clientsPlay(nid, sq, fx, season, gf, ga) {
        const C = INTL_CONFIG, comp = fx.c === 'INTL_WC' && fx.st === 'ic' ? 'INTL_WCPO' : (fx.c || 'INTL_FRIENDLY');
        const squadMembers = sq.list.map(e => ({ e, p: GameState.getPlayer(e.id) })).filter(m => m.p && !m.p.injury && !m.p.retired && m.p.agentId === 'me');
        // a red card in an international: he serves the ban at his nation's next match (with the squad, not playing)
        const banned = new Set();
        squadMembers.forEach(m => { if ((m.p._intlBan || 0) > 0) { banned.add(m.p.id); m.p._intlBan -= 1; m.p._banServedAbs = GameState.absWeek(); } });
        const members = squadMembers.filter(m => !banned.has(m.p.id));
        const appear = [];
        // goalkeepers: one keeper plays; client keepers take their share of the slot in role order
        let u = Rng.next(), at = 0;
        const starGK = (fx.st && fx.st !== 'group' && fx.st !== 'friendly') && members.find(m => m.p.position === 'GK' && m.e.role === 'star');
        if (starGK) { appear.push({ p: starGK.p, full: true, g: 0, a: 0 }); u = 2; }   // u past every share: no other keeper
        members.filter(m => m.p.position === 'GK').sort((a, b) => this.ROLE_RANK[a.e.role] - this.ROLE_RANK[b.e.role]).forEach(m => {
            const sh = C.CALLUP_PLAY_GK[m.e.role] || 0;
            if (u >= at && u < at + sh && !appear.some(a => a.p.position === 'GK')) appear.push({ p: m.p, full: true, g: 0, a: 0 });
            at += sh;
        });
        // a knockout game: the stars always start (nobody rests his best players with elimination at stake)
        const ko = !!fx.st && fx.st !== 'group' && fx.st !== 'friendly';
        members.filter(m => m.p.position !== 'GK').forEach(m => {
            const star = ko && m.e.role === 'star';
            if (!star && Rng.next() >= (C.CALLUP_PLAY[m.e.role] || 0)) return;
            appear.push({ p: m.p, role: m.e.role, full: star || Rng.next() < (C.CALLUP_START[m.e.role] ?? 0.4), g: 0, a: 0 });
        });
        this._fitXI(appear);
        // the whole squad is with its national team this week, playing or not: not available to his club (the European qualifiers
        // in weeks 1-2 run while the summer tournaments finish)
        const I = this.state();
        const t = this._absKey(season, fx.w);
        if (!I.away || I.away.t !== t) I.away = { t, ids: [] };
        squadMembers.forEach(m => { if (!I.away.ids.includes(m.p.id)) I.away.ids.push(m.p.id); });
        if (!appear.length) return appear;
        // goals and assists: the clients on the pitch against the virtual rest of the XI
        const posW = { ST: 1.0, LW: 0.8, RW: 0.8, CAM: 0.7, CM: 0.4, CDM: 0.2, LB: 0.15, RB: 0.15, CB: 0.12, GK: 0.0 };
        const posWA = { ST: 1.0, LW: 0.95, RW: 0.95, CAM: 1.0, CM: 0.55, CDM: 0.3, LB: 0.4, RB: 0.4, CB: 0.12, GK: 0.015 };
        // his share against the national team's level, as in club games (goalShare, js/league.js)
        const rep = this.rep(nid), ghostAb = 1, ghosts = Math.max(0, 11 - appear.length);
        const share = p => typeof goalShare === 'function' ? goalShare(p.ability, rep) : 0.5 + p.ability / 100;
        const formOf = p => typeof formShare === 'function' ? formShare(p) : 1;
        const wG = a => (posW[a.p.position] ?? 0.3) * share(a.p), wA = a => (posWA[a.p.position] ?? 0.3) * share(a.p) * formOf(a.p);
        const gw = typeof cappedWeights === 'function' ? cappedWeights(appear, wG, ghosts * 0.45 * ghostAb, formOf) : new Map(appear.map(a => [a, wG(a)]));
        for (let k = 0; k < gf; k++) {
            const tot = appear.reduce((s, a) => s + gw.get(a), 0) + ghosts * 0.45 * ghostAb;
            let r = Rng.next() * tot, pick = null;
            for (const a of appear) { r -= gw.get(a); if (r <= 0) { pick = a; break; } }
            if (!pick) continue;
            pick.g += 1;
            if (Rng.next() < 0.7) {
                const others = appear.filter(a => a !== pick), t2 = others.reduce((s, a) => s + wA(a) + 0.05, 0) + ghosts * 0.5 * ghostAb;
                let r2 = Rng.next() * t2;
                for (const a of others) { r2 -= wA(a) + 0.05; if (r2 <= 0) { a.a += 1; break; } }
            }
        }
        const yellowRate = { GK: 0.02, CB: 0.15, LB: 0.13, RB: 0.13, CDM: 0.15, CM: 0.11, CAM: 0.08, LW: 0.06, RW: 0.06, ST: 0.06 };
        const resultBonus = gf > ga ? 0.55 : gf === ga ? 0.05 : -0.4;
        appear.forEach(a => {
            const p = a.p;
            p.intlNation = nid;
            p.intlStats = p.intlStats || {};
            const sy = p.intlStats[season] || (p.intlStats[season] = {});
            const c = sy[comp] || (sy[comp] = blankComp());
            c.apps += 1; c.goals += a.g; c.assists += a.a;
            if (p.position === 'GK' && ga === 0) c.cs = (c.cs || 0) + 1;
            const rr = Rng.next(), yr = yellowRate[p.position] ?? 0.1;
            if (rr < yr * (typeof RED_SHARE !== 'undefined' ? RED_SHARE.base : 0.06)) { c.red += 1; a.card = 2; p._intlBan = (p._intlBan || 0) + 1; } else if (rr < yr) { c.yellow += 1; a.card = 1; }
            let rating = (typeof RATING_BASE !== 'undefined' ? RATING_BASE : 6.35) + (typeof levelGapRating === 'function' ? levelGapRating(p.ability - rep) : 0)
                + resultBonus + a.g * (typeof RATING_PER_GOAL !== 'undefined' ? RATING_PER_GOAL : 0.75) + a.a * (typeof RATING_PER_ASSIST !== 'undefined' ? RATING_PER_ASSIST : 0.5);
            const standout = typeof standoutBonus === 'function' ? standoutBonus(a.g, a.a) : 0;   // as in club games (js/league.js)
            rating += standout;
            if (ga === 0 && ['GK', 'CB', 'LB', 'RB'].includes(p.position)) rating += 0.6;
            if (ga >= 3 && ['GK', 'CB'].includes(p.position)) rating -= 0.45;
            if (typeof PlayerGen !== 'undefined' && PlayerGen.gauss) { const swing = PlayerGen.gauss(0, 0.62); rating += standout > 0 ? Math.max(0, swing) : swing; }
            if (typeof formRatingOf === 'function') rating += formRatingOf(p);
            rating = Math.max(4.0, Math.min(10, rating));
            c.ratingSum += rating; a.rating = rating;
            p._weekApps = (p._weekApps || 0) + (a.full ? 1 : 0.5);   // international minutes count for development too
        });
        // the match in the nation's list keeps what each client did in it (the nation page shows it):
        // [player, side (1 home), goals, assists, rating x10, card (1 yellow, 2 red), started]
        const I2 = this.state(), e = I2.res && I2.res[I2.res.length - 1];
        if (e && e[1] === fx.h && e[2] === fx.a) {
            while (e.length < 9) e.push(0);
            e[9] = (e[9] || []).concat(appear.map(a => [a.p.id, nid === fx.h ? 1 : 0, a.g, a.a, Math.round(a.rating * 10), a.card || 0, a.full ? 1 : 0]));
        }
        return appear;
    },
    // The clients who start have to make a real XI: the call-up limits (CALLUP_XI_POS / _GROUP /
    // _OUTFIELD) and room left for at least 3 defenders, 2 midfielders and 1 attacker. Picked in role
    // order (stars first, then ability); the rest come off the bench, at most XI_SUBS of them.
    XI_LINE: { CB: 'D', LB: 'D', RB: 'D', CDM: 'M', CM: 'M', CAM: 'M', LW: 'A', RW: 'A', ST: 'A' },
    XI_MIN: { D: 3, M: 2, A: 1 }, XI_SUBS: 5,
    _fitXI(appear) {
        const C = INTL_CONFIG, L = this.XI_LINE, MIN = this.XI_MIN, rank = a => this.ROLE_RANK[a.role] ?? 4;
        const pos = {}, line = { D: 0, M: 0, A: 0 };
        let out = 0;
        appear.filter(a => a.p.position !== 'GK' && a.full).sort((x, y) => rank(x) - rank(y) || y.p.ability - x.p.ability).forEach(a => {
            const ps = a.p.position, ln = L[ps] || 'M';
            const need = Object.keys(MIN).reduce((s, k) => s + Math.max(0, MIN[k] - line[k] - (k === ln ? 1 : 0)), 0);
            const fits = (pos[ps] || 0) < (C.CALLUP_XI_POS[ps] || 1) && line[ln] < (C.CALLUP_XI_GROUP[ln] || 4)
                && out < C.CALLUP_XI_OUTFIELD && need <= C.CALLUP_XI_OUTFIELD - (out + 1);
            if (!fits) { a.full = false; return; }
            pos[ps] = (pos[ps] || 0) + 1; line[ln]++; out++;
        });
        // the bench: at most XI_SUBS come on, the best-ranked first; the rest don't play
        const subs = appear.filter(a => !a.full).sort((x, y) => rank(x) - rank(y) || y.p.ability - x.p.ability);
        subs.slice(this.XI_SUBS).forEach(a => appear.splice(appear.indexOf(a), 1));
    },
    // is a client with his national team this week (and so missing his club's match)?
    clientAway(p) {
        const I = this.state(); if (!I || !I.away || !p) return false;
        const y = GameState.seasonStartYear, w = GameState.week;
        return I.away.t === this._absKey(w <= 2 ? y - 1 : y, w) && I.away.ids.includes(p.id);
    },

    // ------------------------------------------------------------ results + finishes
    // a linear week number: season * 52 + week, weeks 1-2 counting as 53-54 of the season before
    _absKey(season, w) { return season * 52 + (w <= 2 ? w + 52 : w); },
    // one shared list, each match once: [L, home, away, hg, ag, comp code, stage, neutral, tag]
    // competition codes: a table kept in the save, append-only, so a later build adding a competition never shifts them
    _compCode(c) { const I = this.state(), T = I.rc || (I.rc = []); let i = T.indexOf(c); if (i < 0) { T.push(c); i = T.length - 1; } return i; },
    _compOf(code) { const T = (this.state() || {}).rc || []; return typeof code === 'number' ? (T[code] || 'INTL_FRIENDLY') : code; },
    _logResult(fx, season) {
        const I = this.state(); if (!I) return;
        if (!Array.isArray(I.res)) I.res = [];   // (an object per nation in the first builds of this)
        const tag = fx.pens ? fx.pens.h + '-' + fx.pens.a : fx.et ? 'e' : 0;
        const e = [this._absKey(season, fx.w || 0), fx.h, fx.a, fx.hg, fx.ag, this._compCode(fx.c || 'INTL_FRIENDLY'), fx.st || 0, fx.n ? (fx.hv === 'h' ? 0 : fx.hv === 'a' ? 2 : 1) : 0, tag];
        while (e.length > 5 && !e[e.length - 1]) e.pop();
        I.res.push(e);
    },
    _pruneResults(L) {
        const I = this.state(); if (!I || !Array.isArray(I.res)) { if (I && I.res) I.res = []; return; }
        const cut = L - INTL_CONFIG.RESULTS_KEEP_WEEKS;
        if (I.res.some(e => e[0] < cut)) I.res = I.res.filter(e => e[0] >= cut);
    },
    // venue flag: 1 neutral, 2 the AWAY side is at home (a tournament host), else the home side is
    venueOf(n, home) { return n === 1 ? 'N' : n === 2 ? (home ? 'A' : 'H') : (home ? 'H' : 'A'); },
    // tournaments get their year in labels ("EURO 2048"): played at the end of season S, so S + 1
    TOUR_COMPS: { INTL_EURO: 1, INTL_WC: 1, INTL_COPA: 1, INTL_GOLD: 1, INTL_AFCON: 1, INTL_AC: 1, INTL_ONC: 1 },
    // finals you can be invited to: the tournaments, the nations-league finals and the Finalissima (a qualifying
    // round's last match is called a final too, but it is no final to attend)
    WATCHABLE_FINALS: { INTL_EURO: 1, INTL_WC: 1, INTL_COPA: 1, INTL_GOLD: 1, INTL_AFCON: 1, INTL_AC: 1, INTL_ONC: 1,
        INTL_NL: 1, INTL_CNL: 1, INTL_AFCNL: 1, INTL_ANL: 1, INTL_FINALISSIMA: 1 },
    // a nation's matches, newest first: { L, season, week, opp, gf, ga, comp, stage, venue: 'H'|'A'|'N', tag }
    nationResults(nid) {
        const I = this.state(), list = (I && Array.isArray(I.res)) ? I.res.slice().sort((a, b) => a[0] - b[0]) : [], out = [];
        for (let k = list.length - 1; k >= 0; k--) {
            const [L, h, a, hg, ag, cc, st, n, tg, cl, att] = list[k];
            if (h !== nid && a !== nid) continue;
            const home = h === nid, season = Math.floor((L - 3) / 52), wk = L - season * 52;
            const pens = typeof tg === 'string' && tg !== 'e' ? tg.split('-') : null;
            const tag = pens ? 'p' + (home ? pens[0] + '-' + pens[1] : pens[1] + '-' + pens[0]) : tg === 'e' ? 'e' : '';
            const clients = (cl || []).filter(c => c[1] === (home ? 1 : 0)).map(([id, side, g, as, r, card, full]) => ({ id, g, a: as, rating: r / 10, card, full: !!full }));
            out.push({ L, season, week: wk > 52 ? wk - 52 : wk, opp: home ? a : h, gf: home ? hg : ag, ga: home ? ag : hg, comp: this._compOf(cc), stage: st || '', venue: this.venueOf(n, home), tag, clients, attendId: att || null });
        }
        return out;
    },
    // how far every team got: W, F, SF, QF, R16, R32, GS (best = lowest index)
    FINISH_ORDER: ['W', 'F', 'SF', 'QF', 'R16', 'R32', 'GS'],
    _recordFinishes(comp, year, T) {
        const I = this.state(); if (!I || !T) return;
        const F = I.fin || (I.fin = {}), K = T.ko || {}, stage = {};
        (T.groups || []).forEach(g => g.teams.forEach(id => { stage[id] = 'GS'; }));
        [['r32', 'R32'], ['r16', 'R16'], ['qf', 'QF'], ['sf', 'SF']].forEach(([k, code]) => [].concat(K[k] || []).forEach(m => {
            if (!m || m.hg == null) return;
            const lo = this.loserOf(m); if (lo) stage[lo] = code;
            const wi = this.winnerOf(m); if (wi && (!stage[wi] || stage[wi] === 'GS')) stage[wi] = code;
        }));
        if (T.winner) stage[T.winner] = 'W';
        if (T.runnerUp) stage[T.runnerUp] = 'F';
        Object.keys(stage).forEach(id => (F[id] = F[id] || []).push([comp, year, stage[id]]));
        if (T.winner) this._intlTrophy(T.winner, comp, year);
    },
    // every client in the winner's squad gets the title (p.intlTrophies)
    _intlTrophy(nid, comp, year) {
        const I = this.state(), sq = I && I.cu && I.cu.squads[nid]; if (!sq) return;
        sq.list.forEach(e => { const p = GameState.getPlayer(e.id); if (p && p.agentId === 'me' && typeof Agency !== 'undefined') Agency.bumpRep(Agency.TROPHY_REP.intl, 'trophy'); });
        sq.list.forEach(e => { const p = GameState.getPlayer(e.id); if (p && p.agentId === 'me') (p.intlTrophies = p.intlTrophies || []).push({ comp, year, nation: nid, season: this._year != null ? this._year : GameState.seasonStartYear }); });
    },
    // a four-team Finals (Nations League): winner, runner-up, the two semi-final losers
    _recordFinals4(comp, season, Fin) {
        if (!Fin || !Fin.final) return;
        this._recordFinishes(comp, season, { groups: [], ko: { sf: Fin.sf }, winner: this.winnerOf(Fin.final), runnerUp: this.loserOf(Fin.final) });
    },
    nationFinishes(nid) { const I = this.state(); return ((I && I.fin && I.fin[nid]) || []).map(([comp, year, stage]) => ({ comp, year, stage })); },
});
