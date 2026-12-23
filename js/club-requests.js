// ============================================================
//  Club requests (December 2026)
//  A club that thinks highly of you (relationship 80+) now and then asks whether you have a client for
//  it, to buy or to borrow. Clubs ask in the run-up to each transfer window and while it is open (up to
//  one week before it closes), and the request lapses when the window closes. Propose a client and the
//  club answers with a real offer (the usual transfer or loan negotiation follows). Saying you have
//  nobody costs nothing; leaving the request unanswered costs a little goodwill. A deal that comes of it
//  adds FILL_REL when it is agreed (Agency.acceptTransfer / acceptLoanOffer, offer.requested).
//
//  A request is put together from building blocks (_wish), each one optional except the level:
//    level        always: someone who helps now, a Rotation player or better (or Starter / Star or better)
//    position     most of them; never one where you already have a client there (two for CB, CDM, CM, CAM)
//    style        only with a position: one of that position's scouting roles (pacey winger, sweeper keeper...)
//    age          under 21 / 23 / 25, or 26+ (experience), or an experienced back-up keeper (30+)
//    nationality  now and then: one of the club's own country (a domestic quota)
//    budget       sometimes, transfers only: what they will pay at most
//  So a request can be as specific as "a pacey English left-back under 23 for less than €50m" or as open as
//  "an English player who can help". It goes out whether or not you have anyone for it.
//
//  Who fits (fitOf): the position and the nationality decide who is in the frame at all; the rest are hard
//  requirements (level, age, budget, loan rules) with the reason shown when he misses one. Two things are
//  only "not ideal": a player from the other side (a right-back for a left-back request) and another style
//  than the one they asked for. Each halves the chance the club takes him (SOFT_YES).
// ============================================================
const ClubRequests = {
    REL_MIN: 80,
    // how often one club asks: once every 8 seasons at 80, once every 3 at 100, in a straight line between
    PER_SEASON_AT_MIN: 1 / 8, PER_SEASON_AT_MAX: 1 / 3,
    // the weeks clubs ask in: before and during each window, up to one week before it closes
    // (summer window 1-6: asks in 46-52 and 1-5; winter window 28-33: asks in 24-32)
    ASK_WEEKS: 21,
    isAskWeek(w) { return w >= 46 || (w >= 1 && w <= 5) || (w >= 24 && w <= 32); },
    MAX_OPEN: 2, MAX_SEASON: 3,          // across the agency; and one request per club per window season
    // the building blocks: how often each is part of a request
    LOAN_SHARE: 0.3,
    POSITION_SHARE: 0.8,
    STYLE_SHARE: 0.4,                    // of the requests that name a position
    AGE_SHARE: 0.3,
    AGE_BLOCKS: [[{ under: 21 }, 0.15], [{ under: 23 }, 0.25], [{ under: 25 }, 0.2], [{ minAge: 26 }, 0.3], [{ minAge: 30 }, 0.1]],
    BACKUP_GK_SHARE: 0.5,                // of the keeper requests: an experienced back-up (30+, Back Up)
    NATIONAL_SHARE: 0.1,
    BUDGET_SHARE: 0.5,                   // of the transfer requests
    ROLE_W: [['rotation', 0.35], ['starter', 0.45], ['key', 0.20]],
    SOFT_YES: 0.5,                       // each "not ideal" (other side, other style) halves the chance they take him
    POS_MAX: { CB: 2, CDM: 2, CM: 2, CAM: 2 },   // your clients a club may already have in that position (else 1)
    MIRROR: { LW: 'RW', RW: 'LW', LB: 'RB', RB: 'LB' },
    INJURY_WEEKS: 6,                     // out longer than this: he cannot help them now
    NEAR_SHOWN: 8,                       // near misses listed on the request (the rest are counted)
    FILL_REL: 5, IGNORE_REL: -3,

    _t(key, vars, en) { return (typeof I18n !== 'undefined' && I18n.t) ? I18n.t(key, vars) : en; },
    state() {
        const a = GameState.agency;
        if (!a.clubReq) a.clubReq = { n: {}, club: {} };
        return a.clubReq;
    },
    open() { return GameState.inbox.filter(m => m.kind === 'request' && m.request); },
    // the season a request counts against: the one whose window it is for
    seasonOf(dueAbs) { return Math.floor((dueAbs - 1) / 52); },
    // per-week chance for one club, set so that it asks at least once in a season with the chance the line
    // above gives (a club asks at most once a season, so a plain share of the weeks would come out low)
    weekChance(rel) {
        if (rel < this.REL_MIN) return 0;
        const f = Math.min(1, (rel - this.REL_MIN) / (100 - this.REL_MIN));
        const season = this.PER_SEASON_AT_MIN + (this.PER_SEASON_AT_MAX - this.PER_SEASON_AT_MIN) * f;
        return 1 - Math.pow(1 - season, 1 / this.ASK_WEEKS);
    },
    posName(pos) { return this._t('pos.name.' + pos, null, pos); },
    styleOf(p) { return (p.report && p.report.role) || p.styleRole || null; },
    styleLabel(pos, id) {
        if (!id || typeof Scouting === 'undefined' || !Scouting.roleById) return '';
        return Scouting.roleLabelOf(Scouting.roleById(pos, id), pos);
    },
    // how many of your clients play for this club in this position (a loan there counts)
    clientsAt(clubId, pos) { return Agency.clients().filter(q => effectiveClubId(q) === clubId && q.position === pos).length; },
    blocked(clubId, pos) { return this.clientsAt(clubId, pos) >= (this.POS_MAX[pos] || 1); },

    // Does this client answer the request? null when he is not in the frame at all (another position, another
    // nationality when they want a home player, or he is at the club already); otherwise
    // { ok, why, role, fee, side, style, soft }: `why` is the hard requirement he misses, `side` / `style` say
    // 'match' or 'other' (null when the request does not ask), `soft` counts the "not ideal" ones.
    fitOf(p, req) {
        const club = Clubs.getClubById(req.clubId);
        if (!p || !club) return null;
        if (req.pos && !(p.position === req.pos || this.MIRROR[req.pos] === p.position)) return null;
        if (req.national && p.nationality !== req.national) return null;
        if (effectiveClubId(p) === club.id || p.clubId === club.id) return null;
        const loan = req.kind === 'loan', free = Agency.isFreeAgent(p);
        const role = Agency.maxRoleAt(p, club);
        const side = req.pos ? (p.position === req.pos ? 'match' : 'other') : null;
        const style = req.style ? (this.styleOf(p) === req.style ? 'match' : 'other') : null;
        const out = { ok: false, why: null, role, fee: 0, side, style, soft: (side === 'other') + (style === 'other') };
        const no = why => { out.why = why; return out; };
        if (!req.pos && this.blocked(club.id, p.position)) return no('blocked');   // they have your men in his position already
        if (p.retiringThisSeason) return no('retiring');
        if (p.pendingTransfer) return no('moving');
        if (loan && free) return no('free');
        if (loan ? !!p.onLoanAt : awayOnLoan(p)) return no('onLoan');
        if (p.injury && (p.injury.weeksOut || 0) > this.INJURY_WEEKS) return no('injured');
        if (req.minAge && (p.age || 0) < req.minAge) return no('young');
        if (req.under && (p.age || 0) >= req.under) return no('old');
        if (ROLE_ORDER.indexOf(role) < ROLE_ORDER.indexOf(req.role)) return no('weak');
        if (Agency.rivalStance && Agency._rivalRefusal(p, club)) return no('rival');
        if (loan) {
            // his club must be able to spare him: not a starter there, or already up for a loan
            if (!(['youth', 'fringe', 'rotation'].includes(p.squadRole) || p.loanListed || p._loanOk)) return no('parent');
            if (!Agency.loanDurationOptions(p).length) return no('contract');
        } else {
            const winKey = GameState.transferWindowKey ? GameState.transferWindowKey() : null;
            if (winKey && p._txWindow === winKey) return no('justMoved');
            out.fee = free ? 0 : Agency.estimateFee(p, club);
            if (!free && req.budget != null && out.fee > req.budget) return no('budget');
        }
        out.ok = true;
        return out;
    },
    // every client in the frame: the full fits first (fewest "not ideal"), then the best
    candidates(req) {
        const tried = req.tried || {};
        return Agency.clients().map(p => ({ p, fit: this.fitOf(p, req), tried: tried[p.id] || null }))
            .filter(x => x.fit)
            .sort((a, b) => (b.fit.ok - a.fit.ok) || (a.fit.soft - b.fit.soft) || b.p.ability - a.p.ability);
    },
    anyFit(req) { return Agency.clients().some(p => { const f = this.fitOf(p, req); return f && f.ok; }); },

    _pick(table) {
        let r = Rng.next();
        for (const [v, w] of table) { if (r < w) return v; r -= w; }
        return table[table.length - 1][0];
    },
    _niceBudget(x) {
        if (!(x > 0)) return 0;
        const mag = Math.pow(10, Math.max(0, Math.floor(Math.log10(x)) - 1));
        return Math.floor(x / mag) * mag;
    },
    // What they will pay at most when they name a budget: about what a 26-year-old a little above the level
    // they want would cost them (a fair fee for him), anywhere from 60% to 130% of it, never more than they can
    // afford. A young talent with a big upside, or a man far above what they need, can then be over budget.
    BUDGET_ABOVE: { rotation: 0, starter: 3, key: 8 }, BUDGET_RANGE: [0.6, 1.3],
    budgetFor(club, role, f) {
        const ab = Math.max(1, Math.min(99, club.reputation + (this.BUDGET_ABOVE[role] || 0)));
        const fair = Agency.baseValue(ab) * (0.78 + 3 * 0.11) * Agency.buyerFactor(club.reputation);   // a 26-year-old with three years left
        return this._niceBudget(Math.min(Agency.buyerMaxFee(club), fair * (f == null ? this.BUDGET_RANGE[1] : f)));
    },
    // the club's country, when it is one the game has players from (a domestic quota)
    nationOf(club) {
        const c = club && (club.country || (typeof divCountry === 'function' ? divCountry(club.division) : null));
        return c && GameState.players.some(x => x.nationality === c) ? c : null;
    },
    // One request of this club, block by block. Combinations that cannot exist are never built: a style
    // without a position, a budget on a loan, a back-up keeper with another age.
    _wish(club, kind, dueAbs) {
        const req = { kind, clubId: club.id, role: this._pick(this.ROLE_W), pos: null, style: null, minAge: null, under: null, backup: false, national: null, budget: null, dueAbs };
        const free = POS_LIST.filter(pos => !this.blocked(club.id, pos));
        if (free.length && Rng.next() < this.POSITION_SHARE) req.pos = free[Math.floor(Rng.next() * free.length)];
        if (req.pos === 'GK' && Rng.next() < this.BACKUP_GK_SHARE) { req.role = 'rotation'; req.minAge = 30; req.backup = true; }
        else if (Rng.next() < this.AGE_SHARE) Object.assign(req, this._pick(this.AGE_BLOCKS));
        const styles = (req.pos && typeof POSITION_ROLES !== 'undefined' && POSITION_ROLES[req.pos]) || [];
        if (styles.length && Rng.next() < this.STYLE_SHARE) req.style = styles[Math.floor(Rng.next() * styles.length)].id;
        if (Rng.next() < this.NATIONAL_SHARE) req.national = this.nationOf(club);
        if (kind === 'transfer' && Rng.next() < this.BUDGET_SHARE)
            req.budget = this.budgetFor(club, req.role, this.BUDGET_RANGE[0] + Rng.next() * (this.BUDGET_RANGE[1] - this.BUDGET_RANGE[0]));
        return req;
    },
    build(club, dueAbs) { return this._wish(club, Rng.next() < this.LOAN_SHARE ? 'loan' : 'transfer', dueAbs); },
    // the subject names what defines the request: the position, else the nationality
    subjectOf(req) {
        const club = Clubs.getClubById(req.clubId), name = club ? club.name : '';
        const what = req.pos ? this.posName(req.pos) : req.national || null;
        if (req.kind === 'loan') return what ? this._t('creq.subjLoan', { club: name, pos: what }, '{club} want to borrow a player: {pos}') : this._t('creq.subjLoanAny', { club: name }, '{club} want to borrow a player');
        return what ? this._t('creq.subj', { club: name, pos: what }, '{club} are looking for a player: {pos}') : this._t('creq.subjAny', { club: name }, '{club} are looking for a player');
    },
    create(req, events) {
        const club = Clubs.getClubById(req.clubId), st = this.state(), season = this.seasonOf(req.dueAbs);
        req.id = 'cr_' + GameState.absWeek() + '_' + club.id;
        req.tried = {};
        const mail = GameState.addMail({ kind: 'request', cat: 'offer', subject: this.subjectOf(req), request: req, ttl: null });
        st.n[season] = (st.n[season] || 0) + 1;
        st.club[club.id] = season;
        if (events) events.push({ type: 'offer', text: mail.subject });
        GameState.addLog(mail.subject, 'offer');
        return mail;
    },

    // ---- the week (Sim.advanceWeek): lapse what was ignored, then perhaps a new request ----
    weekly(events) {
        if (!GameState.agency || GameState.demoMode) return;
        const aw = GameState.absWeek();
        this.open().forEach(m => {
            if (aw <= m.request.dueAbs) return;
            const club = Clubs.getClubById(m.request.clubId);
            GameState.removeMail(m.id);
            if (!club) return;
            // never answered: they had hoped to hear from you
            Agency.changeRelationship(club.id, this.IGNORE_REL);
            const vars = { club: club.name, pos: m.request.pos ? this.posName(m.request.pos) : (m.request.national || this._t('creq.anyPos', null, 'any position')), n: Math.abs(this.IGNORE_REL) };
            GameState.addMail({ kind: 'news', cat: 'offer', subject: this._t('creq.lapsedSubj', vars, '{club} have found someone elsewhere'), body: this._t('creq.lapsedBody', vars, '{club} asked you for a player ({pos}) and never heard back. They have found someone elsewhere. Relationship −{n}.'), ttl: 4 });
            if (events) events.push({ type: 'offer', text: this._t('creq.lapsedSubj', vars, '{club} have found someone elsewhere') });
        });
        if (!this.isAskWeek(GameState.week)) return;
        const open = this.open();
        if (open.length >= this.MAX_OPEN) return;
        const due = (typeof nextTransferWindowEndAbsWeek === 'function') ? nextTransferWindowEndAbsWeek() : aw + 6;
        const st = this.state(), season = this.seasonOf(due);
        if ((st.n[season] || 0) >= this.MAX_SEASON) return;
        const rel = GameState.agency.relationships || {};
        const asking = new Set(open.map(m => m.request.clubId));
        for (const id of Object.keys(rel)) {
            if (rel[id] < this.REL_MIN || asking.has(id) || st.club[id] === season) continue;
            if (Rng.next() >= this.weekChance(rel[id])) continue;
            const club = Clubs.getClubById(id); if (!club) continue;
            this.create(this.build(club, due), events);
            return;   // at most one new request a week
        }
    },

    // ---- your answer ----
    // Propose a client: a full fit is always taken; each "not ideal" (other side, other style) halves the
    // chance, and a man they pass on cannot be put forward to them again. Returns { ok, mailId, soft } or
    // { ok: false, why }.
    propose(mailId, pid) {
        const m = GameState.inbox.find(x => x.id === mailId && x.kind === 'request');
        const p = GameState.getPlayer(pid);
        if (!m || !p || p.agentId !== 'me') return { ok: false, why: 'gone' };
        const req = m.request, club = Clubs.getClubById(req.clubId);
        if (!club) return { ok: false, why: 'gone' };
        req.tried = req.tried || {};
        if (req.tried[pid] === 'no') return { ok: false, why: 'passed' };
        const fit = this.fitOf(p, req);
        if (!fit || !fit.ok) return { ok: false, why: fit ? fit.why : 'frame' };
        if (fit.soft && Rng.next() >= Math.pow(this.SOFT_YES, fit.soft)) { req.tried[pid] = 'no'; return { ok: false, why: 'soft' }; }
        const ttl = Math.max(2, req.dueAbs - GameState.absWeek() + 1);
        let mail;
        if (req.kind === 'loan') {
            mail = GameState.addMail({ playerId: p.id, kind: 'loan', subject: I18n.t('ag.mail.loanWantSubj', { target: club.name, name: p.name }),
                offer: { playerId: p.id, fromClubId: p.clubId, toClubId: club.id, role: fit.role, requested: true }, persistence: 0, ttl });
        } else {
            const free = Agency.isFreeAgent(p);
            const offer = Agency._offerObj(p, free ? null : p.clubId, club.id, fit.fee, { initiatedByAgent: true });
            offer.requested = true;
            mail = GameState.addMail({ playerId: p.id, kind: 'transfer', subject: free ? I18n.t('ag.mail.offerContractSubj', { target: club.name, name: p.name }) : I18n.t('ag.mail.offerWantSubj', { target: club.name, name: p.name }), offer, persistence: 1, ttl });
        }
        GameState.removeMail(m.id);
        GameState.addLog(this._t('creq.proposedLog', { club: club.name, name: p.name }, 'You put {name} forward to {club}.'), 'offer');
        return { ok: true, mailId: mail.id, soft: fit.soft, style: fit.style };
    },
    // "Nobody for them": the request closes, no hard feelings
    decline(mailId) {
        const m = GameState.inbox.find(x => x.id === mailId && x.kind === 'request');
        if (!m) return false;
        GameState.removeMail(m.id);
        return true;
    },
};
