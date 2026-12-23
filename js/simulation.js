// ============================================================
//  Simulation — advancing one calendar week
// ============================================================
const INJURY_TYPES = ['Knock', 'Muscle strain', 'Ankle sprain', 'Hamstring', 'Knee ligament'];

// ============================================================
//  INJURIES — every tunable number. Calibrated (Dec 2026) to men's professional football (~1.3
//  injuries costing a week or more per player per season), then cut by a third (playtest, Dec 2026:
//  with a full stable, treatment crowded out everything else). Now, in weekly terms (proneness 0, no
//  facilities): ~0.87 injuries per player per season, ~58% hurt at least once, ~3 weeks out.
//  Lengths, treatment and equipment are unchanged. See injury-code.md.
// ============================================================
const INJ = {
    TRAIN_RATE: 0.008,          // per week, every fit sim-relevant player (training risk); real-world 0.012
    MATCH_RATE: 0.020,          // added per match appearance this week (p._weekApps: a start 1, a sub 0.5); real-world 0.030
    FLAT_RATE: 0.0187,          // what a typical squad player averages; kept for the verification script
    GK_MULT: 0.55,              // keepers are injured about half as often as outfield players
    PRONE_DIV: 40,              // proneness curve: x 1 + x²/40 (players.js injuryProneMult)
    REINJ_WEEKS: 8,             // re-injury window after returning to fitness...
    REINJ_MULT: 1.5,            // ...when the weekly chance is x1.5
    REINJ_REGION_WEIGHT: 3,     // ...and an injury to the same body area is x3 as likely
    SPEC_MAX_CUT: 10,           // a specialist removes half the remaining time, at most 10 weeks
    SPEC_PRICE: [               // specialist price by ORIGINAL injury length (p.injury.total), first match wins
        { minTotal: 40, price: 75000 },
        { minTotal: 25, price: 50000 },
        { minTotal: 15, price: 35000 },
        { minTotal: 10, price: 20000 },
        { minTotal: 0, price: 15000 },
    ],
    PHYSIO_PRICE: 1000,
    // equipment protects body areas (Upgrades.regionProtection), but contact injuries can't be trained away
    NO_PREVENT: ['Bruise', 'Bone'],
};

// ============================================================
//  MORALE — every tunable number for the morale system lives here so it can
//  be balanced without hunting through the engine. Bands are aligned with
//  the UI's own morale-dot colours (see UI.moraleVar in ui/js/shim.js):
//  GOOD >=60, MID 35-59, BAD <35. "avg" = mean of club/time/wage/agent.
// ============================================================
const MORALE = {
    BAND_GOOD: 60, BAND_BAD: 35,
    NEW_CLIENT_WAGE_WEEKS: 52,   // a new client's wage morale cannot fall for this long

    // ---- Phase 1: passive effects ----
    // match-rating modifier: linear from avg, kinked at the "0" point (55) —
    // NOT one straight line corner-to-corner (see simulation.js moraleRatingMod)
    RATING_MOD_HI_AVG: 85, RATING_MOD_HI: 0.10,
    RATING_MOD_ZERO_AVG: 55,
    RATING_MOD_LO_AVG: 25, RATING_MOD_LO: -0.30,
    RATING_MOD_CAP_HI: 0.1, RATING_MOD_CAP: 0.3,

    DEV_MULT_GOOD: 1.15, DEV_MULT_MID: 1.0, DEV_MULT_BAD: 0.8,

    MAX_WEEKLY_DIM_DRIFT: 5,   // anti-spiral: caps the weekly drift-to-target step, per dimension
    CLUB_DOWN_MULT: 0.25,      // club morale DECAYS at quarter speed (recovery runs full speed)
    WAGE_FAIR_FROM: 0.9,       // at/above this fraction of his market-for-ability wage he feels fairly paid
    WAGE_UNDERPAID_DECAY: 2.2, // weekly wage-morale erosion when underpaid, scaled by how far below fair he is
    CLUB_LOCK_UNDER_AGE: 18, CLUB_LOCK_VALUE: 80,   // U18s don't resent their club yet: pinned at 80

    TROPHY_CLUB: 12, TROPHY_AGENT: 3, TROPHY_TIME: 6,   // a medal also eases the bench a little   // a trophy is his club's doing more than his agent's
    PROMOTION_CLUB: 10, RELEGATION_CLUB: -12,
    // Left out of a match that mattered, fit and available (Dialogue._bigBench): a one-off drop in club
    // morale by the occasion, in full for a key man or a starter and by half for a rotation player. The
    // decider is the last league round for a club still in the title race. Scaled by Agency.benchPatience
    // and PERSONALITY_EFFECTS.bigMomentMorale; from BIG_BENCH_NOTE points the agent gets a note (not after a derby).
    BIG_BENCH_CLUB: { final: -8, decider: -6, playoff: -5, derby: -3 },
    // a rotation player misses many games anyway, a big one among them (a half until December 2026)
    BIG_BENCH_ROLE: { key: 1, starter: 1, rotation: 0.25 },
    BIG_BENCH_NOTE: 2,
    // The season-end "what a year he's had" bonus: +15 time, +30 club, +6 agent, -10 wage (agent was +20, but
    // a good season is little of his agent's doing, and it kept the You bar pinned near the top). It is a
    // large injection, so what matters is how OFTEN it fires, and that depends on the SPREAD of
    // season ratings. Measured: narrowing the form swing dropped the share of seasons clearing 7.50
    // from 29.5% to 22.5%, and end-of-career morale fell nearly five points with it. Anything that
    // changes the rating distribution has to be checked against this number.
    HOT_FORM_AVG_RATING: 7.5, HOT_FORM_MIN_APPS: 10, HOT_FORM_MSG_MIN_APPS: 30,
    // A good season, short of a remarkable one: the same lift at GOOD_FORM_SHARE strength. Pitched
    // so the two tiers together fire about as often as 7.50 alone used to, which is what keeps the
    // morale economy where it was while leaving "season to remember" genuinely rare.
    GOOD_FORM_AVG_RATING: 7.05, GOOD_FORM_SHARE: 0.60,
    HOT_FORM_TIME: 15, HOT_FORM_WAGE: -10, HOT_FORM_CLUB: 30, HOT_FORM_AGENT: 6,

    // playing-time weekly ticks, keyed by how many consecutive weeks he has (not) played
    PLAY_TICK: { base: 1, mid: 3, long: 5 },        // streak 1-2 / 3-5 / 6-25+ weeks played
    BENCH_TICK: { base: -1, mid: -2.5, long: -5 },  // streak 1-2 / 3-5 / 6-25+ weeks NOT played (halved: was -2/-5/-10)
    TIME_STREAK_MID_FROM: 3, TIME_STREAK_LONG_FROM: 6,
    TIME_RESET_ON_MOVE: 70,
    CLUB_RESET_ON_MOVE: 90,      // he has to agree to sign, so he starts happy at a club he just joined
    CLUB_RENEW_BOOST: 20,        // re-signing a contract at a club he's already at lifts club morale
    // no "didn't play" penalty in weeks where matches aren't really available: the off-season
    // (48-52) and every week without league fixtures (League.noLeagueWeeks(): pre-season, the
    // international breaks, the winter break). Streaks are frozen in these weeks, not reset.
    benchExempt(week) { return week >= 48 || League.noLeagueWeeks().has(week); },

    // ---- Phase 2: agent dimension (earn-and-neglect, replaces the old flat decay) ----
    AGENT_DEAL_BONUS: 25,                                    // transfer/renewal concluded by the agent (never a stage-3 forced move)
    AGENT_LOAN_BONUS: 12, AGENT_LOAN_BONUS_OPEN_CASE: 18,    // proactive loan while time morale is below GOOD
    NEGLECT_GRACE_WEEKS: 26,     // no decay for this long after the last agent action
    NEGLECT_DECAY_1: 0.25,       // per week, weeks 26-104 of neglect
    NEGLECT_DECAY_2: 0.5,        // per week, beyond 104 weeks (2 seasons)
    NEGLECT_SEASON2_WEEKS: 104,
    // spillover: while a club/time/wage complaint is open and that bar sits in BAD, he blames his agent
    // for not fixing it. Per week by complaint stage, weighted by how much it is the agent's job.
    // "Listen" in the complaint talk pauses it for SPILL_LISTEN_PAUSE_WEEKS.
    SPILL_STAGE: [0, 0.5, 1, 1.5], SPILL_WEIGHT: { wage: 1, time: 0.7, club: 0.5 }, SPILL_LISTEN_PAUSE_WEEKS: 4,

    // ---- Phase 3: escalation ladder ----
    CASE_OPEN_BAD_STREAK: 4,     // consecutive weeks a dimension must sit in BAD before a case opens
    TALK_AGENT_BONUS: 6, TALK_AGENT_REPEAT: 2, TALK_COOLDOWN_WEEKS: 4,   // "Listen": +6 the first time per complaint, +2 after
    PROMISE_EXTRA_WEEKS: 8,      // deadline for newContract/renegotiateRep (move/playingTime use next transfer window)
    PROMISE_KEPT_DIM: 20, PROMISE_KEPT_AGENT: 10,
    PROMISE_BROKEN_AGENT: -20, PROMISE_BROKEN_REP: -1,      // docs/reputation-design.md
    STAGE2_UNRESOLVED_WEEKS: 6, STAGE3_UNRESOLVED_WEEKS: 6,
    STAGE2_TIME_ATTRACT: 25, STAGE2_CLUB_ATTRACT: 35,
    STAGE2_WAGE_CLUB_PENALTY: -20,
    STAGE2_CLUB_FEE_MULT: 0.85, STAGE2_CLUB_ASK_MULT: 0.9,
    STAGE3_AGENT_LEAVE_WEEKS: 8,   // grace between the breaking-point warning and actually walking out
    DEPARTURE_AGENCY_REP: -5,      // a walkout follows ~half a season of warnings — see the spec
    CONTRACT_LAPSED_REP: -0.5,     // a contract allowed to run out with no new club lined up

    // ---- Phase 4: gifts + market coupling ----
    GIFT_BOOST: { small: 10, medium: 30, large: 60 },
    GIFT_COST_MULT: { small: 1.5, medium: 5, large: 15 },
    GIFT_COST_MIN: 50,
    GIFT_DIMINISH_WEEKS: 12, GIFT_DIMINISH_FACTOR: 0.5,
    GIFT_TIER_COOLDOWN_WEEKS: 104,   // 2 seasons, per tier

    COMMISSION_TOLERANCE_GOOD: 3, COMMISSION_TOLERANCE_BAD: -3,
    SPONSOR_APPROACH_GOOD_BONUS: 0.05
};

// ---- core morale helpers (used by simulation.js, league.js, players.js, agency.js) ----
function moraleAvg(p) {
    const m = p.morale || {};
    return ((m.club || 0) + (m.time || 0) + (m.wage || 0) + (m.agent || 0)) / 4;
}
function moraleBand(avg) { return avg >= MORALE.BAND_GOOD ? 'GOOD' : avg >= MORALE.BAND_BAD ? 'MID' : 'BAD'; }
const SPONSOR_COVER_BOOST = 1.10;   // a magazine cover lifts the value of his next sponsor approach
// A personality multiplier (js/personality-data.js, through Dialogue.traitMult): what his temperament does
// to a number outside the chat. 1 when the dialogue engine is not loaded, and for anyone without a personality.
function traitMult(p, key) { return (typeof Dialogue !== 'undefined' && Dialogue.traitMult) ? Dialogue.traitMult(p, key) : 1; }
// match-rating modifier: two straight segments meeting at (55, 0) — NOT one line corner to
// corner (that would put avg 55 at -0.05, not 0). Hard-capped either way as a safety net.
function moraleRatingMod(avg) {
    const M = MORALE;
    let mod;
    if (avg >= M.RATING_MOD_ZERO_AVG) {
        const t = Math.max(0, Math.min(1, (avg - M.RATING_MOD_ZERO_AVG) / (M.RATING_MOD_HI_AVG - M.RATING_MOD_ZERO_AVG)));
        mod = t * M.RATING_MOD_HI;
    } else {
        const t = Math.max(0, Math.min(1, (M.RATING_MOD_ZERO_AVG - avg) / (M.RATING_MOD_ZERO_AVG - M.RATING_MOD_LO_AVG)));
        mod = t * M.RATING_MOD_LO;
    }
    // asymmetric on purpose: a happy player gets a nudge, an unhappy one can genuinely sulk
    return Math.max(-M.RATING_MOD_CAP, Math.min(M.RATING_MOD_CAP_HI, mod));
}
function moraleDevMult(avg) {
    const band = moraleBand(avg);
    return band === 'GOOD' ? MORALE.DEV_MULT_GOOD : band === 'BAD' ? MORALE.DEV_MULT_BAD : MORALE.DEV_MULT_MID;
}
// end of the current transfer window, or the next one if none is open right now —
// windows are weeks 1-6 (summer) and 28-33 (winter), matching GameState.isTransferWindowOpen
function nextTransferWindowEndAbsWeek() {
    const year = GameState.seasonStartYear, week = GameState.week;
    if (week <= 6) return year * 52 + 6;
    if (week <= 33) return year * 52 + 33;
    return (year + 1) * 52 + 6;
}
// Club/playing-time complaints may only escalate after the player has genuinely had a chance
// to be moved: at least one transfer window must have CLOSED between the complaint (or the
// previous escalation) and now. Without this, a week-10 complaint could hit stage 2 by week 16
// with every window shut in between - nothing the agent could possibly have done.
function transferWindowPassedBetween(fromAbs, toAbs) {
    for (let y = Math.floor(fromAbs / 52) - 1; y <= Math.floor(toAbs / 52) + 1; y++) {
        for (const end of [y * 52 + 6, y * 52 + 33]) if (end > fromAbs && end <= toAbs) return true;
    }
    return false;
}
// The saving grace: a WHOLE transfer window (weeks 1-6 or 28-33) opened on or after fromAbs and was
// over by toAbs (inclusive: its last week counts as reached). Nothing drastic (a walkout, a move forced
// over your head) happens until the agent has had a full window to move the client himself.
function fullWindowSince(fromAbs, toAbs, inclusive) {
    for (let y = Math.floor(fromAbs / 52) - 1; y <= Math.floor(toAbs / 52) + 1; y++)
        for (const [s, e] of [[1, 6], [28, 33]])
            if (y * 52 + s >= fromAbs && (inclusive ? y * 52 + e <= toAbs : y * 52 + e < toAbs)) return true;
    return false;
}
// promise types a "Make a promise" action can offer, by which dimension the case is about
const MORALE_PROMISE_TYPES = { club: ['move'], time: ['playingTime', 'move'], wage: ['newContract'], agent: ['renegotiateRep'] };
function moralePromiseDeadline(type) {
    return (type === 'move' || type === 'playingTime') ? nextTransferWindowEndAbsWeek() : GameState.absWeek() + MORALE.PROMISE_EXTRA_WEEKS;
}

const Sim = {
    advanceWeek() {
        // The walkthrough runs on a frozen world: advancing plays its three scripted beats instead
        // of simulating, so the tutorial's weeks are identical every time it is taken. Guarded on
        // demoMode + the UI object being present, so headless tests never take this path.
        if (GameState.demoMode && typeof Walkthrough !== 'undefined' && Walkthrough.demoAdvance) {
            return Walkthrough.demoAdvance();
        }
        const events = [];
        // richer one-off "spotlight" moments (e.g. a client retiring) that deserve their own
        // pop-up after the week summary, instead of just another line in it
        const spotlights = [];
        if (typeof Attend !== 'undefined') {
            Attend.finalizeWindow();   // last week's invited finals are now in the past — reveal them all
            Attend.resetCaptures();    // fresh capture list for this week's finals
        }
        GameState.players.forEach(p => { if (p._finalTalk) delete p._finalTalk; });   // any unsettled dressing-room promise lapses with the week

        // ---- detect season-end / rollover ----
        let rolledSeason = false, seasonFinished = false, windowClosed = null;
        const prevWeek = GameState.week;
        GameState.week += 1;

        if (prevWeek === 47) { // finals (wk47) + play-offs (wk46) done -> crown season
            seasonFinished = true;
            this._endOfSeason(events, spotlights);
        }
        if (GameState.week > 52) {
            GameState.week = 1;
            this._rollNewSeason(events, spotlights);
            rolledSeason = true;
        }
        const week = GameState.week;
        // individual birthdays (week 1 = 1 July): a player ages on his birth week.
        // World model: only sim-relevant players (clients, ex-clients, scouted prospects) age —
        // the invisible background squads are frozen, so the world never grows old or decays.
        GameState.players.forEach(p => { if (isSimRelevant(p) && (p.birthWeek || 0) === week) p.age += 1; });

        // ---- last week's injuries ----
        // You always stand at a Monday morning: what you hear about today happened last week. So the
        // injuries of the week just gone are rolled now, from the games he played in it, BEFORE this
        // week's matches, and an injured man misses them. (Rolled after the matches until Dec 2026, the
        // mail came first and the final he "missed" could then be watched with him in it.)
        // They heal every week, the off-season included (rehab goes on through the summer); new ones
        // only come out of the match weeks (1-47), so the last can reach you in week 48.
        this._injuries(events, prevWeek);
        GameState.players.forEach(p => { p._weekApps = 0; });   // a fresh count for this week's games

        // ---- transfer window just opened: complete moves agreed while it was shut ----
        if (!GameState.isTransferWindowOpen(prevWeek) && GameState.isTransferWindowOpen(week)) Agency.completePendingTransfers(events);
        else Agency.completePendingTransfers(events, { freeOnly: true });

        // ---- transfer window just closed ----
        if (GameState.isTransferWindowOpen(prevWeek) && !GameState.isTransferWindowOpen(week)) {
            // 'summer' (week 7) or 'winter' (week 34) — the UI offers its one interstitial a season
            // after the WINTER close only (see Home._doAdvance and the policy in ui/js/ads.js).
            windowClosed = prevWeek >= 28 ? 'winter' : 'summer';
            const reopens = prevWeek <= 6 ? I18n.t('sim.reopensWinter') : I18n.t('sim.reopensSummer', { season: GameState.seasonLabelFor(GameState.seasonStartYear + 1) });
            GameState.addMail({ kind: 'news', cat: 'general', subject: I18n.t('sim.windowClosedSubj'), body: I18n.t('sim.windowClosedBody', { reopens }), ttl: 4 });
            GameState.addLog(I18n.t('sim.windowClosedLog'), 'info');
        }

        // ---- re-derive club reputations 4× a season, at every transfer-window boundary ----
        // As a window OPENS (weeks 1 & 28) and just after one CLOSES (weeks 7 & 34), so a club's
        // standing tracks the squads that actually just moved. Week 1's pass runs in the season
        // rollover above; the other three fire here (after any window-open moves have completed).
        if (week === 7 || week === 28 || week === 34) League.normalizeReputations();

        // ---- mid-season loan returns (summer half/1.5-season loans end at the winter window) ----
        if (week >= 28 && week <= 33) {
            GameState.players.forEach(p => {
                if (p.onLoanAt && !isU21Loan(p) && p.loanMid && p.loanUntilSeason === GameState.seasonStartYear) {
                    const back = Clubs.getClubById(p.clubId);
                    if (p.agentId === 'me') GameState.addMail({ playerId: p.id, kind: 'news', subject: I18n.t('sim.loanOverSubj', { name: p.name }), body: I18n.t('sim.loanOverBody', { name: p.name, club: back ? back.name : I18n.t('co.hisClubLc') }), ttl: 3 });
                    p.onLoanAt = null; p.loanRole = null; p.loanMid = false; p.loanUntilSeason = null;
                }
            });
        }

        // ---- clubs may recall a youngster from the U21/reserves mid-season if they need him ----
        if (week >= 8 && week <= 40) {
            Agency.clients().forEach(p => {
                if (p.onLoanAt && (isU21Loan(p) || isReserveClub(p.onLoanAt)) && Rng.next() < 0.02) {
                    const back = Clubs.getClubById(p.clubId);
                    p.onLoanAt = null; p.loanRole = null; p.loanMid = false;
                    p.squadRole = 'fringe';   // eased back in — occasional minutes, not a guaranteed starter
                    GameState.addLog(I18n.t('sim.recallLog', { club: back ? back.name : I18n.t('ag.hisClub'), name: p.name }), 'info');
                    GameState.addMail({ playerId: p.id, kind: 'news', subject: I18n.t('sim.recallSubj', { club: back ? back.name : I18n.t('co.club'), name: p.name }), body: I18n.t('sim.recallBody', { club: back ? back.name : I18n.t('ag.hisClub'), name: p.name }), ttl: 4 });
                }
            });
        }

        // ---- international football (js/internationals.js) — every week, including the tournament
        // window (49-52) and its tail in weeks 1-2. Guarded: a fault there must never cost a week.
        if (typeof Internationals !== 'undefined') {
            try { Internationals.step(); } catch (e) { if (typeof console !== 'undefined') console.error('[international]', e); }
            // squads named this week: in the week summary too (and the mail is under Needs attention)
            if (Internationals._weekCallups && Internationals._weekCallups.length) {
                events.push({ type: 'intl', text: I18n.t('intl.cu.event', { n: Internationals._weekCallups.length, list: Internationals._weekCallups.join(' · ') }) });
            }
            Internationals._weekCallups = null;
        }

        // ---- matches + development (leagues, cups, play-offs run through week 47) ----
        if (week <= 47) {
            League.simulateWeek();
            if (week <= 45) this._simU21();
            const notes = [];
            GameState.players.forEach(p => {
                if (!isSimRelevant(p)) return;   // frozen background players don't develop or decline
                const d = PlayerDev.weeklyTick(p, p._weekApps || 0);
                if (d > 0 && p.agentId === 'me') {
                    notes.push(I18n.t('sim.devNote', { name: p.name, ovr: p.ability, d }));
                    Agency.bumpRep(0.05 * d);
                }
            });
            notes.slice(0, 5).forEach(n => { GameState.addLog(n, 'dev'); events.push({ type: 'dev', text: n }); });
            if (notes.length) GameState.addMail({ kind: 'news', cat: 'dev', subject: I18n.t('sim.devUpdateSubj'), body: notes.join('<br>'), ttl: 3 });
        }
        // morale runs every week, including the off-season (weeks 48-52, 1) — agent-neglect
        // decay and promise/case deadlines are real calendar time and must keep ticking even
        // when there are no matches; only the playing-time streak penalty is exempted then
        this._morale(events);
        this._moraleCases(events);

        // ---- facilities ----
        // consumables run out 52 weeks after purchase, so this is weekly now rather than only at
        // the season rollover; staff restock theirs the moment it lapses
        Upgrades.facTick();

        // ---- scouts ----
        this._scoutLicence(events);   // enforce the International Scouting Licence (warn/fine/suspend) before scouts work
        // birthdays first: a scout who retires this week does not then file a report
        Scouts.ageTick().forEach(n => {
            if (n.kind !== 'retired') return;
            const t = I18n.t('sim.scoutRetired', { name: n.name, age: n.age });
            GameState.addLog(t, 'scout'); events.push({ type: 'scout', text: t });
            // name what he was covering, so you are not silently blind there for six weeks
            const body = n.where
                ? I18n.t('sim.scoutRetiredBodyPosted', { name: n.name, age: n.age, where: n.where })
                : I18n.t('sim.scoutRetiredBody', { name: n.name, age: n.age });
            GameState.addMail({ kind: 'news', cat: 'scout', subject: I18n.t('sim.scoutRetiredSubj', { name: n.name }), body, ttl: 6 });
        });
        this.deliverScoutFinds(Scouts.tick(), events);

        // ---- finances ----
        const bd = Agency.weeklyBreakdown();
        const income = bd.wageComm + bd.sponsorComm;
        const expenses = bd.scoutWages + bd.office + bd.facilities;
        GameState.addFinance('Wage commission', bd.wageComm);
        GameState.addFinance('Sponsoring', bd.sponsorComm);
        GameState.addFinance('Scout wages', -bd.scoutWages);
        GameState.addFinance('Office', -bd.office);
        GameState.addFinance('Facilities & staff', -bd.facilities);
        // ...and what each client brought in of it (Finance, "Who earns you money"): the same sums as weeklyBreakdown
        Agency.clients().forEach(p => GameState.creditClient(p, (Agency.isFreeAgent(p) ? 0 : Math.round(p.wage * p.wageCommission / 100)) + Math.round(p.sponsorIncome * p.sponsorCommission / 100)));
        GameState.agency.balance += income - expenses;
        if (income || expenses) events.push({ type: 'money', text: I18n.t('sim.moneyEvent', { income: UI.money(income), expenses: UI.money(expenses), balance: UI.money(GameState.agency.balance) }) });
        if (GameState.agency.balance < 0) {
            const t = I18n.t('sim.redLog', { balance: UI.money(GameState.agency.balance) }); GameState.addLog(t, 'warn'); events.push({ type: 'warn', text: t });
            // your best client resents the financial mess: −1 morale/week while in the red
            const roster = Agency.clients().filter(p => p.morale && !p.archived);
            if (roster.length) {
                roster.sort((a, b) => b.ability - a.ability || (b.wage || 0) - (a.wage || 0));
                const star = roster[0];
                star.morale.agent = Math.max(0, (star.morale.agent || 0) - 1);
                if (!GameState.agency._redMoaned) {
                    GameState.agency._redMoaned = true;
                    GameState.addMail({ playerId: star.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.redMoanSubj', { name: star.name }), body: I18n.t('sim.redMoanBody', { name: star.name }), ttl: 6 });
                    events.push({ type: 'warn', text: I18n.t('sim.redEvent', { name: star.name }) });
                }
            }
        } else { GameState.agency._redMoaned = false; }

        // ---- inbox: new offers during window, sponsors anytime, expiry/persistence ----
        this._deliverPending(events);
        // outside the windows only free agents hear from clubs: they can sign any week
        if (GameState.isTransferWindowOpen(week) || week >= 48) this._generateOffers(events);
        else this._generateOffers(events, { freeOnly: true });
        this._listingExpiry(events);
        if (typeof ClubRequests !== 'undefined') ClubRequests.weekly(events);   // a club that rates you asks for a player (js/club-requests.js)
        this._forcedMoves(events);   // stage-3 time/club: the player pushes his own move through (window only; guards inside)
        this._sponsorOffers(events);
        this._clubRenewals(events);   // clubs proactively try to re-sign final-year clients they want to keep
        this._expireMail(events);

        // career moments: milestone crossings and fulfilled ambitions become queued scenes
        if (typeof Dialogue !== 'undefined') Dialogue.weeklyMoments();
        Agency.clients().forEach(p => Agency.holdMorale(p));   // the week's talks and results are in: a held bar stays held

        // finals a client is in become a persisted viewing window: their results are hidden in the
        // Competitions tab until the agent watches (or advances past) them.
        if (typeof Attend !== 'undefined') Attend.openWindow(GameState._attend);
        // achievements: re-evaluate the whole set from the freshly-updated state; a heads-up mail when new ones unlock
        if (typeof Achievements !== 'undefined') {
            const newAch = Achievements.refresh();
            if (newAch.length) {
                const mail = { kind: 'news', cat: 'general', subject: I18n.t('ach.mailSubj', { n: newAch.length }), body: I18n.t('ach.mailBody', { n: newAch.length }), ttl: 6 };
                // it may be about a final you have not watched yet: then it waits until you have
                if (!(typeof Attend !== 'undefined' && Attend.holdMail(mail))) {
                    events.push({ type: 'info', text: I18n.t('ach.event', { n: newAch.length }) });
                    GameState.addMail(mail);
                }
            }
        }
        // real-life league records (js/league-records.js): a client who goes past one earns +1 Prestige
        if (typeof LeagueRecords !== 'undefined' && !GameState.demoMode) LeagueRecords.announce(LeagueRecords.refresh(), events);
        if (typeof Badges !== 'undefined') Badges.refresh();   // titles won this week + the all-time ledger
        GameState.save();
        Storage.flush();   // a completed week is a meaningful checkpoint — don't leave it debounced
        const attend = (typeof Attend !== 'undefined') ? Attend.windowFinals() : [];
        // spotlights raised from deeper in the week (a client's private heads-up, Dialogue.tipOff)
        if (GameState._weekSpotlights) { spotlights.push(...GameState._weekSpotlights); GameState._weekSpotlights = []; }
        return { events, spotlights, rolledSeason, seasonFinished, windowClosed, attend };
    },

    _simU21() {
        const year = GameState.seasonStartYear;
        Agency.clients().forEach(p => {
            if (!isU21Loan(p) || p.injury) return;
            const c = statBucket(p, year, p.onLoanAt, true, true, 'U21');
            let g = 0, a = 0;
            if (ATTACK_POS.includes(p.position) && Rng.next() < 0.30 + p.ability / 220) g = 1;
            if (Rng.next() < 0.18) a = 1;
            c.apps += 1; c.goals += g; c.assists += a;
            p._weekApps = (p._weekApps || 0) + 1;
            const r = Rng.next(), cardM = traitMult(p, 'cardChance');   // a hothead sees more cards
            if (r < 0.006 * cardM) c.red += 1; else if (r < 0.10 * cardM) c.yellow += 1;
            let rating = 7.0 + (p.ability - 34) * 0.03 + g * 0.45 + a * 0.25 + PlayerGen.gauss(0, 0.5 * traitMult(p, 'ratingVariance'));
            rating += moraleRatingMod(moraleAvg(p));
            c.ratingSum += Math.max(4, Math.min(9.9, rating));
        });
    },

    // Which injury, and for how long: by weight from js/injuries-data.js (built from injuries.xlsx), then
    // whole weeks uniformly in [minWeeks, maxWeeks]. In his re-injury window, injuries to the same body
    // area weigh x3. Falls back to the old flat list if the table isn't loaded (a minimal test harness).
    _rollInjury(p) {
        if (typeof INJURIES !== 'undefined' && INJURIES.length) {
            const region = p && this._inReinjuryWindow(p) ? p.lastInjury.region : null;
            const w = inj => (inj.weight || 0) * (region && inj.region === region ? INJ.REINJ_REGION_WEIGHT : 1);
            const total = INJURIES.reduce((s, x) => s + w(x), 0);
            let r = Rng.next() * total;
            for (const inj of INJURIES) {
                r -= w(inj);
                if (r <= 0) { const span = Math.max(0, inj.maxWeeks - inj.minWeeks); return { id: inj.id, type: inj.name, weeks: inj.minWeeks + Math.floor(Rng.next() * (span + 1)) }; }
            }
        }
        return { type: INJURY_TYPES[Math.floor(Rng.next() * INJURY_TYPES.length)], weeks: 1 + Math.floor(Rng.next() * 11) };
    },
    // The weekly chance for a fit player: training risk for everyone, plus match risk per appearance in the
    // week just gone; keepers about half; then the agency's facilities, his proneness, and the re-injury window.
    _injuryChance(p) {
        let c = INJ.TRAIN_RATE + INJ.MATCH_RATE * (p._weekApps || 0);   // _weekApps: the week just gone (advanceWeek resets it right after)
        if (p.position === 'GK') c *= INJ.GK_MULT;
        c *= ((typeof Upgrades !== 'undefined') ? Upgrades.injuryRiskMult() : 1) * injuryProneMult(p);
        if (this._inReinjuryWindow(p)) c *= INJ.REINJ_MULT;
        return Math.min(c, 0.5);
    },
    // back from an injury within REINJ_WEEKS (absWeek runs on through the summer, so a window can too)
    _inReinjuryWindow(p) {
        const li = p.lastInjury;
        return !!(li && li.region && GameState.absWeek() - li.fitAbsWeek <= INJ.REINJ_WEEKS);
    },
    // week: the week just gone, whose games and training he may have been hurt in
    _injuries(events, week) {
        // body-part protection and Pool healing depend only on what the agency owns: once per week
        const hasUpg = typeof Upgrades !== 'undefined', protCache = {};
        const protect = region => region in protCache ? protCache[region] : (protCache[region] = hasUpg ? Upgrades.regionProtection(region) : 0);
        const heal = hasUpg ? Upgrades.muscleHeal() : 0;
        GameState.players.forEach(p => {
            if (!isSimRelevant(p)) return;   // frozen background players never get injured
            if (p.injury) {
                // heals every week of the year; a player hurt or healed this week can't roll a new injury
                p.injury.weeksOut -= 1;
                if (p.injury.weeksOut <= 0) Agency.recoverInjury(p);
                return;
            }
            if (week > 47) return;   // the off-season: no matches, no training camp yet, no new injuries
            if (Rng.next() < this._injuryChance(p)) {
                const inj = this._rollInjury(p);
                const entry = (typeof _INJ_BY_ID !== 'undefined' && inj.id && _INJ_BY_ID[inj.id]) || null;
                // equipment prevented it: rolling first and then cancelling is the same as reweighting the
                // table. Silent: no log, no mail.
                if (entry && entry.region && !INJ.NO_PREVENT.includes(entry.category)) {
                    const prot = protect(entry.region);
                    if (prot > 0 && Rng.next() < prot) return;
                }
                // the Pool: muscle and back injuries 10% shorter, randomly rounded (2.7 -> 3 70% of the time,
                // 2 30%) so short injuries benefit too; never below 1 week
                if (heal > 0 && entry && (entry.category === 'Muscle' || entry.region === 'back'))
                    inj.weeks = Math.max(1, Math.floor(inj.weeks * (1 - heal) + Rng.next()));
                // the id is what injuryName() translates by; startAbs dates it, so the time he was really out
                // (after any treatment) can be recorded when he is fit (Agency.recoverInjury)
                p.injury = { id: inj.id, type: inj.type, weeksOut: inj.weeks, total: inj.weeks, startAbs: GameState.absWeek() };
                // an injury HALTS the playing-time streak — it's frozen (not reset) while he's out, and
                // no weekly tick runs during injury (see _morale). Being injured therefore neither decays
                // his playing-time morale nor erases the run he was on; he picks it back up on his return.
                if (p.agentId === 'me') {
                    const t = I18n.t('sim.injuredLog', { name: p.name, type: (typeof injuryName === 'function' ? injuryName(p.injury) : (p.injury).type), weeks: inj.weeks });
                    GameState.addLog(t, 'warn'); events.push({ type: 'warn', text: t });
                    GameState.addMail({ playerId: p.id, kind: 'news', cat: 'injury', subject: I18n.t('sim.injurySubj', { name: p.name }), body: t, ttl: 4 });
                    if (typeof Dialogue !== 'undefined') Dialogue.onInjury(p, inj.weeks);   // a long layoff earns a visit
                }
            }
        });
    },

    // migration + defensive defaults for the morale-system fields — safe to call every week
    // on every client; also the one place old saves get backfilled (see also GameState.load)
    _ensureMoraleFields(p, aw) {
        if (!p.morale) p.morale = PlayerGen.freshMorale();
        if (p.moraleCase === undefined) p.moraleCase = null;
        if (!p._badStreak) p._badStreak = { club: 0, time: 0, wage: 0, agent: 0 };
        if (p._playStreak == null) p._playStreak = 0;
        if (p._benchStreak == null) p._benchStreak = 0;
        if (p._lastAgentActionAbs == null) p._lastAgentActionAbs = aw;
        if (p._neglectWarned == null) p._neglectWarned = false;
        if (!p._moraleHist) p._moraleHist = [{ club: p.morale.club, time: p.morale.time, wage: p.morale.wage, agent: p.morale.agent }];
        if (!p._giftLog) p._giftLog = { small: null, medium: null, large: null, lastAny: null };
    },

    _morale(events) {
        const week = GameState.week, aw = GameState.absWeek();
        const offSeasonNoMatch = MORALE.benchExempt(week);
        Agency.clients().forEach(p => {
            this._ensureMoraleFields(p, aw);
            // sandbox "lock morale": re-assert the frozen values (undoing any match-day nudges) and skip
            // all drift/case processing this week, so a locked client's mood stays exactly where it was set
            if (p.moraleLock) { p.morale.club = p.moraleLock.club; p.morale.time = p.moraleLock.time; p.morale.wage = p.moraleLock.wage; p.morale.agent = p.moraleLock.agent; return; }
            const club = Clubs.getClubById(p.clubId);
            // temperament (js/personality-data.js): a hothead's morale moves faster, a professional's slower
            const swing = traitMult(p, 'moraleSwing');

            // ---- club / wage: unchanged target-drift model, now anti-spiral clamped ----
            const rep = club ? club.reputation : 50;
            let clubTarget = Math.max(20, Math.min(95, 50 + (rep - p.ability) * 1.5));
            // a homebody is happier at a club in his own country
            const homeM = traitMult(p, 'homeCountryMorale');
            if (homeM !== 1 && club && club.country === ((p.facts && p.facts.home) || Dialogue._homeCountryOf(p)))
                clubTarget = Math.max(20, Math.min(95, clubTarget * homeM));
            let wageTarget, payRatio = null;
            if (Agency.isFreeAgent(p)) {
                wageTarget = 15;
            } else {
                // he knows his market value: what he'd command at a club at HIS level, not merely his
                // current one — so a strong player stuck on a weak club's wages knows he's underpaid.
                const market = Agency.wageExpect(p, club);   // the market wage, as HE sees his own worth
                payRatio = p.wage / Math.max(1, market);
                wageTarget = payRatio >= 1
                    ? Math.min(95, 78 + (payRatio - 1) * 40)         // fairly/over-paid: high, climbs a little with surplus
                    : Math.max(0, 78 - (1 - payRatio) * 150);        // underpaid: target sinks (0.9→63, 0.8→48, 0.6→18)
            }
            const drift = (target, cur, downMult = 1) => {
                let d = (target - cur) * 0.1 * swing;
                if (d < 0) d *= downMult;   // decay can be tuned gentler than recovery
                d = Math.max(-MORALE.MAX_WEEKLY_DIM_DRIFT, Math.min(MORALE.MAX_WEEKLY_DIM_DRIFT, d));
                return Math.max(0, Math.min(100, cur + d));
            };
            // U18s don't hold club grudges (a 15-year-old out on loan shouldn't be miserable
            // about his parent club) - club morale stays pinned until his 18th birthday
            // A move agreed for the next window: wage and club morale stay frozen where they were at the
            // handshake, and he raises no complaint about either until he moves (see the BAD streaks below).
            const pending = !!p.pendingTransfer;
            if (p.age < MORALE.CLUB_LOCK_UNDER_AGE) p.morale.club = MORALE.CLUB_LOCK_VALUE;
            else if (!pending) p.morale.club = drift(clubTarget, p.morale.club, MORALE.CLUB_DOWN_MULT);
            // a new client (his first NEW_CLIENT_WAGE_WEEKS with you, typically a young talent on a youth
            // deal) never loses wage morale: it can rise, not fall, while he settles in
            const fresh = p._signedAbs != null && aw - p._signedAbs < MORALE.NEW_CLIENT_WAGE_WEEKS;
            if (fresh && !pending) p.morale.wage = Math.max(p.morale.wage, drift(wageTarget, p.morale.wage));
            else if (!pending) {
                p.morale.wage = drift(wageTarget, p.morale.wage);
                // a genuine underpayment keeps nagging: a small steady erosion on top of the drift, so wage
                // morale doesn't just settle — the more underpaid, the faster it slides (but never fast)
                if (payRatio != null && payRatio < MORALE.WAGE_FAIR_FROM)
                    p.morale.wage = Math.max(0, p.morale.wage - MORALE.WAGE_UNDERPAID_DECAY * (MORALE.WAGE_FAIR_FROM - payRatio) * swing);
            }

            // ---- time: discrete streak-based ticks. Playing always counts in his favour;
            // NOT playing only counts against him when matches were actually possible -
            // off-season and international-break weeks freeze the clock (no penalty, streak
            // preserved), and an injured player is frozen too: any week with no club games for
            // him simply halts his current streak rather than decaying it (see Sim._injuries) ----
            if (!p.injury) {
                const played = (p._weekApps || 0) > 0;
                const tierOf = (streak, table) => streak >= MORALE.TIME_STREAK_LONG_FROM ? table.long : streak >= MORALE.TIME_STREAK_MID_FROM ? table.mid : table.base;
                if (played) {
                    p._playStreak += 1; p._benchStreak = 0;
                    p.morale.time = Math.max(0, Math.min(100, p.morale.time + tierOf(p._playStreak, MORALE.PLAY_TICK) * swing));
                } else if (!offSeasonNoMatch) {
                    p._benchStreak += 1; p._playStreak = 0;
                    // how much the bench hurts depends on what this club means to him (Agency.clubFit)
                    p.morale.time = Math.max(0, Math.min(100, p.morale.time + tierOf(p._benchStreak, MORALE.BENCH_TICK) * Agency.benchPatience(p) * swing));
                }
            }

            // ---- agent: earn-and-neglect (replaces the old flat -0.2/week decay) ----
            const sinceAction = aw - p._lastAgentActionAbs;
            if (sinceAction > MORALE.NEGLECT_GRACE_WEEKS) {
                // a loyal man is slower to feel forgotten
                const rate = (sinceAction > MORALE.NEGLECT_SEASON2_WEEKS ? MORALE.NEGLECT_DECAY_2 : MORALE.NEGLECT_DECAY_1) * traitMult(p, 'agentNeglect');
                const before = p.morale.agent;
                p.morale.agent = Math.max(0, p.morale.agent - rate);
                if (before >= MORALE.BAND_GOOD && p.morale.agent < MORALE.BAND_GOOD && !p._neglectWarned) {
                    p._neglectWarned = true;
                    GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.neglectSubj', { name: p.name }), body: I18n.t('sim.neglectBody', { name: p.name }), ttl: 6 });
                    events.push({ type: 'morale', text: I18n.t('sim.neglectEvent', { name: p.name }) });
                }
            } else {
                p._neglectWarned = false;   // back in good standing (a fresh action reset the clock) — rearm the one-shot warning
            }

            // ---- spillover: an open, unfixed complaint about club/time/wage costs You morale ----
            // (a wage complaint that became a transfer request still spills over the WAGE bar: that's the grievance)
            const mc = p.moraleCase, sDim = mc ? (mc.from || mc.dim) : null;
            if (mc && MORALE.SPILL_WEIGHT[sDim] && p.morale[sDim] < MORALE.BAND_BAD
                && !(pending && (mc.dim === 'club' || mc.dim === 'wage'))
                && !this.wageCaseOnHold(p)
                && !(p._spillPauseUntilAbs != null && aw < p._spillPauseUntilAbs))
                p.morale.agent = Math.max(0, p.morale.agent - (MORALE.SPILL_STAGE[mc.stage] || 0) * MORALE.SPILL_WEIGHT[sDim]);
            Agency.holdMorale(p);   // "Smooth talking" (Prestige shop): a held bar never falls below 70

            // ---- history ring for the UI's trend arrows (vs 4 weeks ago) ----
            p._moraleHist.push({ club: p.morale.club, time: p.morale.time, wage: p.morale.wage, agent: p.morale.agent });
            if (p._moraleHist.length > 4) p._moraleHist.shift();

            // ---- per-dimension BAD streaks -> opens a case (worst dim wins; one case at a time) ----
            // How many BAD weeks it takes: CASE_OPEN_BAD_STREAK, about 10% fewer for a hothead and 10% more
            // for a humble man (complaintSpeed). A fraction of a week is settled by a roll when the streak
            // starts (Dialogue.rollWeeks), so it averages out; an even-tempered client never rolls.
            const spd = traitMult(p, 'complaintSpeed');
            ['club', 'time', 'wage', 'agent'].forEach(dim => {
                // a player with a move agreed does not complain about his club or his wage any more,
                // and one away on loan keeps his wage gripe until he is back (see wageCaseOnHold)
                const quiet = (pending && (dim === 'club' || dim === 'wage')) || (dim === 'wage' && awayOnLoan(p));
                const was = p._badStreak[dim] || 0;
                p._badStreak[dim] = !quiet && p.morale[dim] < MORALE.BAND_BAD ? was + 1 : 0;
                if (spd !== 1 && p._badStreak[dim] === 1 && was === 0) (p._badNeed = p._badNeed || {})[dim] = Math.max(1, Dialogue.rollWeeks(MORALE.CASE_OPEN_BAD_STREAK / spd));
                else if (p._badNeed && (spd === 1 || !p._badStreak[dim])) delete p._badNeed[dim];
            });
            // frozen out: the club promised him a starting place (Star Player / First Choice) and has left
            // him out long enough for a playing-time complaint. It lists him itself rather than sit on him.
            if (Agency.frozenOut(p) && !p.transferListed && !pending) Agency.listFrozenOut(p, events);
            if (!p.moraleCase) {
                // (two awful talks in a season make his next complaint come about two weeks sooner: Dialogue._remember)
                const need = d => Math.max(1, ((p._badNeed && p._badNeed[d]) || MORALE.CASE_OPEN_BAD_STREAK) - (p._complaintSooner || 0));
                const qualifying = ['club', 'time', 'wage', 'agent'].filter(d => p._badStreak[d] >= need(d) && !this._moraleImproving(p, d));
                if (qualifying.length) {
                    qualifying.sort((a, b) => p.morale[a] - p.morale[b]);
                    this._openMoraleCase(p, qualifying[0], events);
                }
            }
        });
    },

    _openMoraleCase(p, dim, events) {
        const DIM_LABEL = { club: I18n.t('sim.dim.club'), time: I18n.t('sim.dim.time'), wage: I18n.t('sim.dim.wage'), agent: I18n.t('sim.dim.agent') };
        const DIM_BODY = {
            club: I18n.t('sim.dimBody.club'),
            time: I18n.t('sim.dimBody.time'),
            wage: I18n.t('sim.dimBody.wage'),
            agent: I18n.t('sim.dimBody.agent')
        };
        // Confidant+ perk: he warns you privately first — a short grace before the case opens
        if (typeof Dialogue !== 'undefined' && Dialogue.tipOff(p, dim)) return;
        p.moraleCase = { dim, stage: 1, sinceAbsWeek: GameState.absWeek(), promise: null };
        delete p._complaintSooner;   // the dent in his trust has had its effect
        GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.caseSubj', { name: p.name, dim: DIM_LABEL[dim] }), body: I18n.t('sim.caseBody', { name: p.name, body: DIM_BODY[dim] }), ttl: 6 });
        events.push({ type: 'morale', text: I18n.t('sim.caseEvent', { name: p.name, dim: DIM_LABEL[dim] }) });
    },

    // A client walks out on the agency: he is no longer yours, a mail says so, your reputation takes
    // the hit, and (opts.moment) he rings to tell you himself. Shared by the breaking-point walkout
    // below and by a client who goes to a rival agency (Dialogue._rivalDecide).
    clientWalksOut(p, opts) {
        opts = opts || {};
        p.agentId = null; p.moraleCase = null;
        delete p.pledge;   // whatever you had promised him is no longer yours to keep
        if (GameState.agency && GameState.agency.pendingScenes) GameState.agency.pendingScenes = GameState.agency.pendingScenes.filter(e => !(e.talk && e.playerId === p.id));
        GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.leftSubj', { name: p.name }), body: opts.body || '', ttl: 6 });
        if (opts.moment && typeof Dialogue !== 'undefined') Dialogue.queueMoment({ type: opts.moment, playerId: p.id });
        Agency.bumpRep(MORALE.DEPARTURE_AGENCY_REP);
        if (opts.events) opts.events.push({ type: 'morale', text: I18n.t('sim.leftEvent', { name: p.name }) });
    },
    // weekly pass for players with an open case: resolution, promise deadlines, stage escalation
    _moraleCases(events) {
        const aw = GameState.absWeek();
        Agency.clients().forEach(p => {
            const c = p.moraleCase; if (!c) return;
            // resolved: the underlying dimension recovered to GOOD -> close with thanks, any stage
            // (one that started over his wage is only settled once he is no longer badly underpaid as well)
            if (p.morale[c.dim] >= MORALE.BAND_GOOD && !(c.from === 'wage' && p.morale.wage < MORALE.BAND_BAD)) {
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.thankSubj', { name: p.name }), body: I18n.t('sim.thankBody', { name: p.name }), ttl: 4 });
                events.push({ type: 'morale', text: I18n.t('sim.resolvedEvent', { name: p.name }) });
                p.moraleCase = null;
                return;
            }
            // a move is agreed: his club grievance is settled by leaving; it neither escalates nor forces a move
            if (p.pendingTransfer && (c.dim === 'club' || c.dim === 'wage')) return;
            // away on loan: the whole wage complaint waits, its clocks stopped (see wageCaseOnHold)
            if (this.wageCaseOnHold(p)) {
                c.heldWeeks = (c.heldWeeks || 0) + 1;
                if (c.promise) c.promise.deadlineAbsWeek += 1;
                if (c.stage3Abs != null) c.stage3Abs += 1;
                if (c.leaveAtAbsWeek != null) c.leaveAtAbsWeek += 1;
                return;
            }
            // breaking point + free to walk: any stage-3 case fires the agent once his representation
            // term is up. A player still under a rep contract can't leave (an agent case chips at your
            // reputation instead, and a time/club case forces a club move via _forcedMoves), but once
            // that term has lapsed there's nothing holding him — he leaves after a short grace window
            // (right away if it had already lapsed by the time he reached breaking point).
            // ...and never before a whole transfer window has come and gone since his breaking point, so
            // you always get the chance to move him first.
            if (c.stage === 3 && c.stage3Abs == null) c.stage3Abs = aw;   // (older saves)
            if (c.stage === 3 && p.repExpired) {
                if (c.leaveAtAbsWeek == null) c.leaveAtAbsWeek = aw + MORALE.STAGE3_AGENT_LEAVE_WEEKS;
                if (aw >= c.leaveAtAbsWeek && fullWindowSince(c.stage3Abs, aw, false)) {
                    const parting = c.dim === 'agent'
                        ? I18n.t('sim.partingAgent', { name: p.name })
                        : I18n.t('sim.partingOther', { name: p.name });
                    // he tells you himself: a chat, not just a mail (fed up with you, or with what you couldn't fix)
                    this.clientWalksOut(p, { body: parting, moment: c.dim === 'agent' ? 'parting' : 'partingother', events });
                    return;
                }
            }
            if (c.promise) {
                if (aw < c.promise.deadlineAbsWeek) return;   // still pending, not due yet
                // deadline passed without being fulfilled (a kept promise clears itself — see agency.js) -> broken
                p.morale.agent = Math.max(0, p.morale.agent + MORALE.PROMISE_BROKEN_AGENT);
                Agency.bumpRep(MORALE.PROMISE_BROKEN_REP);
                if (typeof Dialogue !== 'undefined') { Dialogue.addBond(p, -8); if (Dialogue.notePromise) Dialogue.notePromise(p, false); }   // broken word cuts deep, and stays cut
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.brokenSubj', { name: p.name }), body: I18n.t('sim.brokenBody', { name: p.name }), ttl: 6 });
                events.push({ type: 'morale', text: I18n.t('sim.brokenEvent', { name: p.name }) });
                this._escalateMoraleCase(p, events);
                return;
            }
            // no promise on the table: escalate once this stage has sat unresolved long enough.
            // club/time gripes additionally wait for a transfer window to have passed - their
            // remedy needs an open market; wage/agent can be addressed any week (renewal, talk)
            // a client who genuinely trusts you gives you longer before taking it further (bond perk)
            let limit = (c.stage === 1 ? MORALE.STAGE2_UNRESOLVED_WEEKS : MORALE.STAGE3_UNRESOLVED_WEEKS)
                + ((typeof Dialogue !== 'undefined') ? Dialogue.patienceBonusWeeks(p) : 0);
            // a hothead takes it further about 10% sooner, a humble man about 10% later (complaintSpeed);
            // the fraction of a week is rolled once per stage and kept on the case
            const spd = (typeof Dialogue !== 'undefined') ? traitMult(p, 'complaintSpeed') : 1;
            if (spd !== 1) {
                if (!c._lim || c._lim.stage !== c.stage || c._lim.base !== limit) c._lim = { stage: c.stage, base: limit, n: Math.max(1, Dialogue.rollWeeks(limit / spd)) };
                limit = c._lim.n;
            }
            const needsWindow = c.dim === 'club' || c.dim === 'time';
            // weeks it spent on hold (a loan) do not count: the clock picks up where it stopped
            const since = c.sinceAbsWeek + (c.heldWeeks || 0);
            if (c.stage < 3 && aw - since >= limit && (!needsWindow || transferWindowPassedBetween(since, aw))) this._escalateMoraleCase(p, events);
        });
    },
    // A complaint that began over his wage (still about the wage, or already a transfer request over
    // it) is on hold while he is away on a real loan: you can't list him, shop him or bring him back,
    // so there is nothing you could do about it. It neither opens nor escalates, costs you nothing in
    // his opinion of you, and its deadlines wait; it picks up where it was the week he is back.
    // (A spell with his own club's U21 or B team is no loan: you can recall him from that.)
    wageCaseOnHold(p) {
        const c = p && p.moraleCase;
        return !!c && (c.dim === 'wage' || c.from === 'wage') && awayOnLoan(p);
    },

    // International Scouting Licence enforcement (runs weekly). Only bites if you're actually scouting
    // abroad. Once the licence lapses: a two-week grace period (weeks 0-1) with a renewal warning, then
    // escalating fines — €10k (week 2), €20k (week 3), €40k + a 52-week suspension (week 4) that recalls
    // your overseas scouts. Renewing in the Agency tab (which pushes intlLicenceUntil forward) stops it.
    _scoutLicence(events) {
        const a = GameState.agency; if (!a || !a.scouts) return;
        const aw = GameState.absWeek();
        if (a.intlSuspendedUntil != null && aw >= a.intlSuspendedUntil) a.intlSuspendedUntil = null;   // suspension served
        if (a.intlSuspendedUntil != null) return;                 // still suspended — nothing more to enforce
        const abroad = a.scouts.filter(s => s.league);
        if (!abroad.length || a.intlLicenceUntil == null) return; // not scouting abroad (or never licensed)
        const over = aw - a.intlLicenceUntil;                     // <0 while valid; 0 the week it lapses
        if (over < 0) return;
        const renew = I18n.t('sim.licRenew');
        if (over <= 1) {   // two-week grace period: a warning, no fine
            GameState.addMail({ kind: 'news', cat: 'scout', subject: I18n.t('sim.licExpiredSubj'), body: I18n.t(abroad.length > 1 ? 'sim.licExpiredBodyPl' : 'sim.licExpiredBodySg', { renew }), ttl: 3 });
            if (over === 0) events.push({ type: 'warn', text: I18n.t('sim.licExpiredEvent') });
            return;
        }
        let fine = 0, suspend = false;
        if (over === 2) fine = 10000; else if (over === 3) fine = 20000; else if (over === 4) { fine = 40000; suspend = true; }
        else return;   // past week 4 without scouts recalled shouldn't happen (suspension idles them)
        a.balance -= fine; GameState.addFinance('Licence fines', -fine);
        if (suspend) {
            a.intlSuspendedUntil = aw + 52;
            abroad.forEach(s => { s.league = null; s.country = null; s.region = null; });   // recall the overseas scouts
            GameState.addMail({ kind: 'news', cat: 'scout', subject: I18n.t('sim.licSuspendSubj'), body: I18n.t('sim.licSuspendBody', { fine: UI.money(fine) }), ttl: 10 });
            events.push({ type: 'warn', text: I18n.t('sim.licSuspendEvent', { fine: UI.money(fine) }) });
        } else {
            GameState.addMail({ kind: 'news', cat: 'scout', subject: I18n.t('sim.licFineSubj', { fine: UI.money(fine) }), body: I18n.t('sim.licFineBody', { fine: UI.money(fine), warn: over === 3 ? I18n.t('sim.licFineWarn') : '', renew }), ttl: 6 });
            events.push({ type: 'warn', text: I18n.t('sim.licFineEvent', { fine: UI.money(fine) }) });
        }
    },

    // Improving = the player page's green arrow: up 2+ on four weeks ago. A complaint about a bar that is
    // improving neither opens nor escalates that week (it is looked at again next week).
    _moraleImproving(p, dim) {
        const h = p._moraleHist && p._moraleHist[0];
        return !!h && h[dim] != null && p.morale[dim] - h[dim] >= 2;
    },
    _escalateMoraleCase(p, events) {
        const c = p.moraleCase; if (!c || c.stage >= 3) return;
        if (this._moraleImproving(p, c.from || c.dim)) { c.promise = null; return; }   // a broken promise still cost you; the next stage waits
        c.stage += 1; c.sinceAbsWeek = GameState.absWeek(); c.promise = null; delete c.heldWeeks;
        const club = Clubs.getClubById(p.clubId);
        if (c.stage === 2) {
            if (c.dim === 'time') {
                c.agitating = true;
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.esc.timeSubj', { name: p.name }), body: I18n.t('sim.esc.timeBody', { name: p.name }), ttl: 8 });
            } else if (c.dim === 'wage') {
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.esc.wageSubj', { name: p.name }), body: I18n.t('sim.esc.wageBody', { name: p.name, club: club ? club.name : I18n.t('co.hisClubLc') }), ttl: 8 });
            } else if (c.dim === 'club') {
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.esc.clubSubj', { name: p.name }), body: I18n.t('sim.esc.clubBody', { name: p.name }), ttl: 8 });
                GameState.addLog(I18n.t('sim.esc.clubLog', { name: p.name }), 'morale');
            } else if (c.dim === 'agent') {
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.esc.agentSubj', { name: p.name }), body: I18n.t('sim.esc.agentBody', { name: p.name }), ttl: 8 });
            }
            events.push({ type: 'morale', text: I18n.t('sim.esc.event2', { name: p.name }) });
        } else if (c.stage === 3) {
            c.stage3Abs = GameState.absWeek();   // the breaking point: a full window must follow before anything drastic
            if (c.dim === 'time' || c.dim === 'club') {
                c.forcedMove = true;
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.esc.acceptSubj', { name: p.name }), body: I18n.t('sim.esc.acceptBody', { name: p.name }), ttl: 10 });
            } else if (c.dim === 'wage') {
                // converts to a club-style case at stage-2 rules (hands in a transfer request over money)
                c.dim = 'club'; c.stage = 2; c.from = 'wage'; delete c.stage3Abs;
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.esc.wageToClubSubj', { name: p.name }), body: I18n.t('sim.esc.wageToClubBody', { name: p.name }), ttl: 8 });
            } else if (c.dim === 'agent') {
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.esc.finalSubj', { name: p.name }), body: I18n.t('sim.esc.finalBody', { name: p.name }), ttl: 8 });
            }
            events.push({ type: 'morale', text: I18n.t('sim.esc.event3', { name: p.name }) });
        }
    },

    // stage-3 time/club: the player accepts the next reasonable offer at the next window,
    // with no veto for the agent — a light-touch auto-resolution rather than re-running the
    // full interactive negotiation UI, since the whole point is that he's gone over your head
    _forcedMoves(events) {
        if (!GameState.isTransferWindowOpen()) return;
        // indexed like _generateOffers, but this pass DOES move players (acceptTransfer below), so
        // the index is rebuilt after every move — each lookup still sees every move made so far,
        // exactly as the unindexed scan did
        let posIdx = Agency.myPosIndex();
        Agency.clients().forEach(p => {
            const c = p.moraleCase;
            if (!c || !c.forcedMove || p.onLoanAt) return;
            if (c.leaveAtAbsWeek != null) return;   // he's already walking out on the agency — don't also move his club
            // not before you've had a whole window to move him yourself: he forces it through in its last week
            if (c.stage3Abs == null) c.stage3Abs = GameState.absWeek();
            if (!fullWindowSince(c.stage3Abs, GameState.absWeek(), true)) return;
            const homeClub = Clubs.getClubById(p.clubId);
            const val = Agency.playerValue(p);
            const cands = Clubs.allClubs.filter(cl =>
                cl.id !== p.clubId && cl.reputation >= p.ability - 12 && cl.reputation <= p.ability + 16 &&
                Agency.buyerMaxFee(cl) >= val * 0.4 && !Agency.clubHasMyPlayerAtPos(cl.id, p.position, p.id, posIdx) &&
                !(Agency.rivalStance(p, cl) || {}).refuse);   // never a club he would not play for (a loyal man and a rival)
            if (!cands.length) return;   // nobody suitable yet — try again next window
            const dest = Agency.pickBuyer(cands, p); if (!dest) return;
            // stage 3 discounts uniformly for either dimension (time or club), so applied here
            // explicitly rather than via estimateFee's own club-only stage-2+ auto-discount
            const fee = Math.round(Agency.estimateFee(p, dest, { skipCaseDiscount: true }) * MORALE.STAGE2_CLUB_FEE_MULT / 500) * 500;
            const role = Agency.maxRoleAt(p, dest);
            const term = Math.min(3, Agency.maxContractTerm(p, dest));
            const wage = Agency.offeredWage(p, dest, { loyalty: false });
            const mail = { offer: { playerId: p.id, fromClubId: p.clubId, toClubId: dest.id, transferFee: fee } };
            Agency.acceptTransfer(mail, wage, role, term, 0, { forced: true });
            posIdx = Agency.myPosIndex();   // he may have changed club: re-index before the next client
            GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.forcedSubj', { name: p.name, dest: dest.name }), body: I18n.t('sim.forcedBody', { name: p.name, dest: dest.name, fee: UI.money(fee) }), ttl: 6 });
            if (typeof Dialogue !== 'undefined') Dialogue.addBond(p, -6);   // it came to this because you didn't fix it
            events.push({ type: 'morale', text: I18n.t('sim.forcedEvent', { name: p.name, dest: dest.name }) });
            if (homeClub) Agency.changeRelationship(homeClub.id, -2);
        });
    },

    // A transfer listing ends after Agency.LIST_WINDOWS windows without a sale (a new contract ends it at
    // once, see acceptRenewal). Checked the week after each window closes; a window counts if he was listed
    // from its first three weeks on.
    _listingExpiry(events) {
        const week = GameState.week; if (week !== 7 && week !== 34) return;
        const start = GameState.seasonStartYear * 52 + (week === 7 ? 1 : 28);
        Agency.clients().forEach(p => {
            if (!p.transferListed) return;
            if (p._listedAbs == null) p._listedAbs = start;   // listed before this rule existed: count from now
            if (p._listedAbs > start + 2) return;             // listed too late in this window to count it
            p._listWins = (p._listWins || 0) + 1;
            if (p._listWins < Agency.LIST_WINDOWS) return;
            const club = Clubs.getClubById(p.clubId);
            Agency.setTransferListed(p, false);
            GameState.addMail({ playerId: p.id, kind: 'news', subject: I18n.t('sim.listEndSubj', { name: p.name }), body: I18n.t('sim.listEndBody', { name: p.name, club: club ? club.name : '' }), ttl: 4 });
            events.push({ type: 'offer', text: I18n.t('sim.listEndEvent', { name: p.name }) });
        });
    },
    _deliverPending(events) {
        const aw = GameState.absWeek();
        Agency.clients().forEach(p => {
            if (p._pendingLoan && aw >= p._pendingLoan.from) {
                if (!p.onLoanAt || isU21Loan(p)) {
                    let n = 0;
                    p._pendingLoan.picks.forEach(cid => {
                        const c = Clubs.getClubById(cid); if (!c) return;
                        if (Agency.clubHasMyPlayerAtPos(c.id, p.position, p.id)) return;
                        if (GameState.inbox.find(m => m.kind === 'loan' && m.offer.playerId === p.id && m.offer.toClubId === c.id)) return;
                        const role = Agency.maxRoleAt(p, c);
                        GameState.addMail({ playerId: p.id, kind: 'loan', subject: I18n.t('ag.mail.loanWantSubj', { target: c.name, name: p.name }), offer: { playerId: p.id, fromClubId: p.clubId, toClubId: c.id, role }, persistence: 0, ttl: 4 });
                        n++;
                    });
                    if (n) events.push({ type: 'offer', text: I18n.t('sim.ev.loanIn', { n, name: p.name }) });
                }
                delete p._pendingLoan;
            }
        });
    },

    _generateOffers(events, opts = {}) {
        const winKey = GameState.transferWindowKey ? GameState.transferWindowKey() : null;
        // Built ONCE for the whole pass. Since 1.0.22 the buyer pool is assembled before the roll
        // (form and honours need it to set the chance), so the per-club "already have a player
        // there?" check runs for every client every week rather than only on a successful roll —
        // and unindexed, each check scanned all ~14k players. That was ~80% of a transfer-window
        // week (53ms -> 264ms between 1.0.21 and 1.0.22). Nothing in this pass moves a player
        // between clubs — it only writes offer mail — so one index stays exact throughout.
        const posIdx = Agency.myPosIndex();
        Agency.clients().forEach(p => {
            // clubs this client already has a transfer offer from, gathered once rather than by
            // rescanning the inbox for every candidate club
            const offeredBy = new Set();
            for (const m of GameState.inbox) if (m.kind === 'transfer' && m.offer && m.offer.playerId === p.id) offeredBy.add(m.offer.toClubId);
            if (p.injury) return;
            if (p.retiringThisSeason) return;   // announced his final season -> clubs stop chasing him (you can still tout him out)
            if (awayOnLoan(p)) return;   // out on loan -> no transfer interest until he's back (a spell with his own U21 / B team doesn't count)
            if (winKey && p._txWindow === winKey) return;   // just changed clubs this window -> no fresh approaches until next window
            if (p.pendingTransfer) return;   // a move (or pre-contract) is agreed: nobody else gets to bid
            if (opts.freeOnly && !Agency.isFreeAgent(p)) return;
            // free agents: clubs approach with contract offers (no transfer fee)
            if (Agency.isFreeAgent(p)) {
                const pending = GameState.inbox.filter(m => m.kind === 'transfer' && m.offer.playerId === p.id).length;
                if (pending < 2 && Rng.next() < 0.5) {
                    const cands = Clubs.allClubs.filter(c =>
                        c.reputation >= p.ability - 10 && c.reputation <= p.ability + 14 &&
                        !Agency.clubHasMyPlayerAtPos(c.id, p.position, p.id, posIdx) &&
                        !offeredBy.has(c.id));
                    if (cands.length) {
                        const club = Agency.pickBuyer(cands, p); if (!club) return;
                        const offer = Agency._offerObj(p, null, club.id, 0, { initiatedByAgent: false });
                        GameState.addMail({ playerId: p.id, kind: 'transfer', subject: I18n.t('ag.mail.offerContractSubj', { target: club.name, name: p.name }), offer, persistence: 0, ttl: 3 });
                        events.push({ type: 'offer', text: I18n.t('sim.ev.freeAgentWant', { club: club.name, name: p.name }) });
                    }
                }
                return;
            }
            const pending = GameState.inbox.filter(m => m.kind === 'transfer' && m.offer.playerId === p.id).length;
            // a club may list a player it no longer builds on, to recoup a fee
            const homeClub = Clubs.getClubById(p.clubId);
            if (homeClub && !p.transferListed && ['youth', 'fringe'].includes(p.squadRole) && p.ability < homeClub.reputation - 6 && Rng.next() < 0.015) {
                Agency.setTransferListed(p, true);
                GameState.addMail({ playerId: p.id, kind: 'news', subject: I18n.t('sim.aiListSubj', { club: homeClub.name, name: p.name }), body: I18n.t('sim.aiListBody', { club: homeClub.name, name: p.name }), ttl: 4 });
                events.push({ type: 'offer', text: I18n.t('sim.ev.listed', { club: homeClub.name, name: p.name }) });
            }
            if (pending < 3 && !p.pendingTransfer && !(p._txOffersFrom && GameState.absWeek() < p._txOffersFrom)) {
                const tot = seasonTotals(p, GameState.seasonStartYear);
                const mc = p.moraleCase;
                // stage-2 escalation is public knowledge: an agitating player or a formal transfer
                // request both draw noticeably more interest than usual
                const caseAttract = (mc && mc.stage >= 2) ? (mc.dim === 'time' ? MORALE.STAGE2_TIME_ATTRACT : mc.dim === 'club' ? MORALE.STAGE2_CLUB_ATTRACT : 0) : 0;
                const attract = 10 + Math.min(20, tot.apps) * 0.5 + caseAttract;
                // elite players attract bids far less often — only a handful of clubs can afford them, and
                // they don't get fresh approaches every window
                const scarcity = p.ability >= 84 ? 0.30 : p.ability >= 80 ? 0.48 : p.ability >= 74 ? 0.68 : p.ability >= 68 ? 0.90 : 1.0;
                // Form, medals and a relegation all act through the buyer pool rather than as a flat
                // bonus: they decide which KIND of club is looking, and the mean of those weights is
                // what raises or lowers the chance of anyone looking at all. So the candidate list has
                // to be built BEFORE the roll (it also sets how far above him clubs may be — a player
                // in the form of his life is looked at by clubs plainly too good for him).
                const w = Agency.interestWeights(p);
                // transfer-listed: his form decides which clubs come (Agency.LIST_BANDS); otherwise the usual range
                const lb = p.transferListed ? Agency.listBand(p) : null;
                const lo = lb ? p.ability + lb.lo : p.ability - 6;
                const hi = lb && lb.hi != null ? p.ability + lb.hi : p.ability + 16 + w.widen;
                const val = Agency.playerValue(p);
                const cands = Clubs.allClubs.filter(c =>
                    c.id !== p.clubId && c.reputation >= lo && c.reputation <= hi &&
                    Agency.buyerMaxFee(c) >= val * 0.55 &&
                    !Agency.clubHasMyPlayerAtPos(c.id, p.position, p.id, posIdx) &&
                    !offeredBy.has(c.id));
                let chance = Math.min(0.26, 0.02 + attract / 320) * scarcity * w.boost * Agency.meanBuyerWeight(p, cands, w);
                if (lb) chance = Math.min(Agency.LIST_BID_CAP, chance * lb.bidMult);   // listed: x5.5 / x4 / x3 / x2.5 by form
                if (cands.length && Rng.next() < chance) {
                    {
                        // a player clearly outgrowing his club, in hot form, or a big-potential prospect
                        // draws interest from more than one suitor at once — a real bidding situation
                        const abilityGap = p.ability - (homeClub ? homeClub.reputation : 45);
                        const hot = tot.apps >= 6 && tot.avg > 7.5;
                        const bigUpside = ((p.potential || p.ability) - p.ability) >= 15 && p.age <= 23;
                        let suitors = 1;
                        if (abilityGap > 10) suitors++;
                        if (hot) suitors++;
                        if (bigUpside) suitors++;
                        suitors = Math.min(suitors, 3 - pending, cands.length);
                        const pool = cands.slice();
                        const buyers = [];
                        for (let i = 0; i < suitors; i++) {
                            const buyer = Agency.pickBuyer(pool, p, w);
                            if (!buyer) break;
                            buyers.push(buyer);
                            pool.splice(pool.indexOf(buyer), 1);
                        }
                        if (buyers.length === 1) {
                            const fee = Agency.estimateFee(p, buyers[0]);
                            const offer = Agency._offerObj(p, p.clubId, buyers[0].id, fee, { initiatedByAgent: false });
                            GameState.addMail({ playerId: p.id, kind: 'transfer', subject: I18n.t('sim.bidSubj', { club: buyers[0].name, name: p.name }), offer, persistence: Rng.next() < 0.5 ? 1 : 0, ttl: 1 + Math.floor(Rng.next() * 3) });
                            const feeClause = fee > 0 ? I18n.t('sim.ev.bidClause', { fee: UI.money(fee), name: p.name }) : I18n.t('sim.ev.freeClause', { name: p.name });
                            events.push({ type: 'offer', text: I18n.t('sim.ev.bid1', { club: buyers[0].name, clause: feeClause, role: roleLabel(offer.role, p.age) }) });
                        } else if (buyers.length > 1) {
                            const names = [];
                            buyers.forEach(buyer => {
                                const fee = Agency.estimateFee(p, buyer);
                                const offer = Agency._offerObj(p, p.clubId, buyer.id, fee, { initiatedByAgent: false });
                                GameState.addMail({ playerId: p.id, kind: 'transfer', subject: I18n.t('sim.bidSubj', { club: buyer.name, name: p.name }), offer, persistence: Rng.next() < 0.5 ? 1 : 0, ttl: 1 + Math.floor(Rng.next() * 3) });
                                names.push(`${buyer.name} (${fee > 0 ? `€${UI.money(fee)}` : I18n.t('sim.ev.free')})`);
                            });
                            events.push({ type: 'offer', text: I18n.t('sim.ev.bidMany', { n: buyers.length, name: p.name, names: names.join(', ') }) });
                        }
                        if (buyers.length) {
                            // after a bidding round, this player isn't approached again for a while — longer
                            // for the elite, and shorter the better he is playing (w.cool)
                            const quiet = (p.ability >= 80 ? 18 + Math.floor(Rng.next() * 18) : 7 + Math.floor(Rng.next() * 9)) * w.cool;
                            p._txOffersFrom = GameState.absWeek() + Math.max(2, Math.round(quiet));
                        }
                    }
                }
            }
            // loan offers if loan-listed — interest is NOT guaranteed. Each cycle we roll whether any club
            // fancies him (based on his appeal); often there's a genuine dry spell with no interest at all
            if (p.loanListed && !p.onLoanAt && !(p._loanOffersFrom && GameState.absWeek() < p._loanOffersFrom) && !GameState.inbox.find(m => m.kind === 'loan' && m.offer.playerId === p.id)) {
                const appeal = Math.max(0.08, Math.min(0.55, ((p.ability || 45) - 35) / 80 + (22 - (p.age || 22)) * 0.02));
                if (Rng.next() < appeal) {
                    const club = Clubs.getClubById(p.clubId);
                    const dest = Agency._findLoanClub(p, club || Clubs.allClubs[0]);
                    if (dest && !Agency.clubHasMyPlayerAtPos(dest.id, p.position, p.id, posIdx)) {
                        GameState.addMail({ playerId: p.id, kind: 'loan', subject: I18n.t('ag.mail.loanWantSubj', { target: dest.name, name: p.name }), offer: { playerId: p.id, fromClubId: p.clubId, toClubId: dest.id, role: Agency.maxRoleAt(p, dest) }, persistence: 0, ttl: 3 });
                        events.push({ type: 'offer', text: I18n.t('sim.ev.loanWant', { club: dest.name, name: p.name }) });
                    }
                    p._loanOffersFrom = GameState.absWeek() + 3 + Math.floor(Rng.next() * 5);
                } else {
                    // nobody's biting right now — a real dry spell before anyone looks again
                    p._loanOffersFrom = GameState.absWeek() + 6 + Math.floor(Rng.next() * 10);
                }
            }
        });
    },

    _seasonLeagueApps(p, year) {
        let n = 0;
        seasonStints(p, year).forEach(st => {
            if (st.youth) return;
            Object.entries(st.comps).forEach(([cid, c]) => { const comp = COMPETITIONS[cid]; if (comp && comp.type === 'league') n += (c.apps || 0); });
        });
        return n;
    },
    // which sponsor tier a player can attract, from his division, game time and quality —
    // capped by the agency's office (a Home Office can only land local deals, however good the player is)
    // Tier-based so it works in every country: tier 1 = top flight, 2 = second tier, … (Clubs.DIV_TIERS).
    // The thresholds mirror the original Dutch ladder (tier1=Ere, tier2=Eerste, tier3=Tweede, tier4+=Derde…).
    SPONSOR_LOWER_APPS: 10,   // league games this season before a third-tier-or-lower player draws a sponsor (25 until Dec 2026: most never got there)
    _sponsorLevelFor(p) {
        const club = Clubs.getClubById(p.clubId);
        if (!club) return null;
        const tier = club.tier || (Clubs.DIV_TIERS && Clubs.DIV_TIERS[club.division]) || 99;
        const apps = this._seasonLeagueApps(p, GameState.seasonStartYear);
        const talent = p.potential >= 78 && p.age <= 22;   // promising youngsters punch above their weight
        let level;
        if (p.ability >= 90) level = 'worldwide';
        else if (tier === 1 && p.ability >= 80) level = 'international';
        else if (tier === 1) level = 'national';
        else if (tier === 2 && apps > 25) level = 'national';
        else if (talent) level = 'national';
        else if (tier === 2 && apps > 5) level = 'regional';
        else if (tier === 3 && apps > this.SPONSOR_LOWER_APPS) level = 'regional';
        else if (tier >= 4 && apps > this.SPONSOR_LOWER_APPS) level = 'local';
        else return null;
        const cap = SPONSOR_LEVELS.indexOf(Upgrades.sponsorLevel());
        return SPONSOR_LEVELS[Math.min(SPONSOR_LEVELS.indexOf(level), cap)];
    },
    // A scout's report becomes a log line, a feed event and a mail (the weekly finds, and an instant
    // report bought with Prestige).
    deliverScoutFinds(finds, events) {
        (finds || []).forEach(f => {
            // an idle / home scout carries no region id — fall back to the found player's country,
            // the assigned league's country, or the agency's home country so the mail never reads "null"
            const region = (f.region && regionName(f.region))
                || (f.players && f.players[0] && (Clubs.getClubById(f.players[0].clubId) || {}).country)
                || f.country
                || (f.league && (((Clubs.getClubsByDivision(f.league) || [])[0]) || {}).country)
                || GameState.homeCountry || '';
            if (f.none) {
                const t = I18n.t('sim.scoutNone', { scout: f.scout, region });
                GameState.addLog(t, 'scout'); events.push({ type: 'scout', text: t });
                GameState.addMail({ kind: 'news', cat: 'general', subject: I18n.t('sim.scoutNoneSubj', { region }), body: I18n.t('sim.scoutNoneBody', { t }), ttl: 3 });
                return;
            }
            const names = f.players.map(pl => `${pl.name} (${pl.position}, ${pl.ability} OVR — ${Clubs.getClubById(pl.clubId)?.name})`).join('; ');
            const t = I18n.t('sim.scoutFound', { scout: f.scout, region, n: f.players.length, cost: f.cost ? I18n.t('sim.scoutCost', { amt: UI.money(f.cost) }) : '', names });
            GameState.addLog(t, 'scout'); events.push({ type: 'scout', text: t });
            GameState.addMail({ kind: 'news', subject: I18n.t('sim.scoutFoundSubj', { region, n: f.players.length }), body: t, playerIds: f.players.map(pl => pl.id), ttl: 4 });   // ids, not names, say who the report means (see Nego.linkifyPlayers)
        });
    },
    _sponsorOffers(events) {
        // weekly base by tier. Dec 2026: local, regional and national tripled / doubled / +30% (they were
        // 50 / 200 / 1000), so a sponsorship is worth having below the top flight (Sponsoring was 2-4% of
        // a young agency's income, now about a fifth)
        const wkBase = { local: 150, regional: 400, national: 1300, international: 10000, worldwide: 50000 };
        Agency.clients().forEach(p => {
            if (p.injury || p.onLoanAt) return;
            // a deal you pushed for while he was in the headlines comes for certain (Dialogue._pushSponsors)
            const lead = !!p._sponsorLead;
            if (!lead && p._sponsorSeason === GameState.seasonStartYear) return;        // one approach per season
            if (Agency.activeSponsorCount(p) >= Agency.MAX_SPONSORS) return;            // a player holds at most two deals at once
            if (GameState.inbox.find(m => m.kind === 'sponsor' && m.offer.playerId === p.id)) return;
            // an open formal transfer request (stage 2+ club case) is public knowledge — sponsors
            // won't commit to a player who may be gone by the time the ink dries
            if (p.moraleCase && p.moraleCase.dim === 'club' && p.moraleCase.stage >= 2) return;
            const level = this._sponsorLevelFor(p) || (lead ? 'local' : null);
            if (!level) return;
            const moraleBonus = (p.morale && moraleBand(moraleAvg(p)) === 'GOOD') ? MORALE.SPONSOR_APPROACH_GOOD_BONUS : 0;
            const mediaBonus = p._mediaTrained ? 0.02 : 0;                              // a polished interviewee gets approached more
            if (!lead && Rng.next() > 0.06 + moraleBonus + mediaBonus) return;       // spread the approach across the season
            p._sponsorSeason = GameState.seasonStartYear;

            const tot = seasonTotals(p, GameState.seasonStartYear);
            const tenure = this._seasonsAtClub(p);
            const loyal = p.age >= 28 && tenure >= 6;
            const hot = tot.apps >= 6 && tot.avg > 7.5;
            // base weekly for the tier, with a little noise; loyalty/form can push an outlier higher
            let base = wkBase[level] * (0.85 + Rng.next() * 0.3);
            if (p._mediaTrained) base *= 1.15;   // media training: he interviews well, brands pay for it
            base *= traitMult(p, 'sponsorValue');   // a showman is worth more to a brand
            if (p._coverBoost) { base *= SPONSOR_COVER_BOOST; delete p._coverBoost; }   // a magazine cover you arranged (js/dialogue.js)
            base *= Agency.intlBoost(p);         // a current international: 5-10% by his squad role
            if (loyal || hot) base *= 1.4 + Rng.next() * 1.1;                        // standout deal
            const annualEquiv = base * 60;                                              // ~€9k/yr at local 150/wk

            const club = Clubs.getClubById(p.clubId);
            const playCountry = (club && typeof divCountry === 'function') ? divCountry(club.division) : GameState.homeCountry;
            // Sub-international sponsors come from BOTH where he plays and his home country — a Dutch
            // player at Brighton can attract Dutch brands and English brands. (At international/worldwide
            // level the same picker yields big-name brands that read as international sponsors.) Home
            // country only mixes in if the game has a sponsor pool for that nationality.
            const homeCountry = (typeof SPONSOR_COUNTRY_KEY !== 'undefined' && SPONSOR_COUNTRY_KEY[p.nationality]) ? p.nationality : null;
            const srcFor = () => (homeCountry && homeCountry !== playCountry && Rng.next() < 0.45) ? homeCountry : playCountry;
            const playRegion = club ? club.region : null;   // local and regional brands come from his own region
            // Up to three DISTINCT companies, none of them a brand he already has an active deal with
            // (a player never holds two deals from the same sponsor). Capped attempts so a thin sponsor
            // roster can't spin forever, and if none is available the approach is skipped this week.
            const held = new Set((p.sponsorDeals || []).filter(d => d.untilSeason >= GameState.seasonStartYear).map(d => d.company));
            const pool = []; const used = new Set(held);
            for (let tries = 0; pool.length < 3 && tries < 60; tries++) {
                const src = srcFor(), c = Upgrades.pickSponsor(level, src, src === playCountry ? playRegion : null);
                if (c && !used.has(c)) { used.add(c); pool.push(c); }
            }
            if (!pool.length) return;   // nothing to offer that he doesn't already carry
            // Offers of ROUGHLY EQUAL yearly value (each within ~±8% of a common per-year total), but
            // split very differently between steady weekly wages and an up-front annual lump sum — so the
            // choice is "steady income vs cash now", not "which one obviously pays more". Term length is
            // decoupled from the per-year value: a longer deal doesn't systematically pay more per year.
            const round = v => Math.max(10, Math.round(v / 10) * 10);
            const ra = v => Math.round(v / 100) * 100;
            const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Rng.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
            const perYear = annualEquiv * 1.4;                                           // ~ the combined weekly+lump value per year
            const splits = shuffle([0.85, 0.58, 0.30]);                                  // fraction of each option's per-year value paid as weekly wages (steady / balanced / lump-heavy)
            const terms = shuffle([1, 2, 3]);                                            // term is independent of value
            const opts = pool.map((company, i) => {                                      // one option per distinct company
                const vy = perYear * (0.92 + Rng.next() * 0.16);                      // this option's per-year total, ±8%
                const ws = Math.max(0.15, Math.min(0.95, splits[i] + (Rng.next() - 0.5) * 0.08));
                return { company, weekly: round(vy * ws / 52), annual: ra(vy * (1 - ws)), termSeasons: terms[i] };
            });
            // C3: now and then one offer really stands out — 10% of the time a random option pays ~25% more
            let standout = false;
            if (opts.length && Rng.next() < 0.10) {
                const star = opts[Math.floor(Rng.next() * opts.length)];
                star.weekly = round(star.weekly * 1.25); star.annual = ra(star.annual * 1.25); star.standout = true;
                standout = true;
            }
            const offer = { playerId: p.id, level, options: opts, legend: loyal, hot, standout };
            if (lead) delete p._sponsorLead;   // the talk about it has been had
            else if (typeof Dialogue !== 'undefined' && Dialogue.onSponsorApproach) Dialogue.onSponsorApproach(p, offer);   // a big one puts him in the spotlight
            GameState.addMail({ playerId: p.id, kind: 'sponsor', subject: I18n.t('sim.sponsorOffersSubj', { name: p.name }), offer, persistence: 0, ttl: 6 });
            events.push({ type: 'offer', text: I18n.t('sim.ev.sponsor', { tier: SPONSOR_LABEL[level], name: p.name, tag: loyal ? I18n.t('sim.ev.loyalTag') : hot ? I18n.t('sim.ev.hotTag') : '', offers: opts.length === 1 ? I18n.t('sim.ev.oneOffer') : I18n.t('sim.ev.nOffers', { n: opts.length }) }) });
        });
    },
    _seasonsAtClub(p) {
        if (!p.clubId) return 0;
        let n = 0;
        Object.keys(p.stats || {}).forEach(y => { if (Object.values(p.stats[y]).some(st => st.clubId === p.clubId && !st.loan)) n++; });
        return n;
    },

    // Clubs proactively try to re-sign a client in the FINAL season of his contract, so you're never
    // ambushed by a player silently running down to a free transfer. If you keep turning them down the
    // club comes back a few weeks later with a better offer — and eventually may decide he isn't worth
    // chasing and lets him run down. (Player-initiated renewals via Agency.requestRenewal still work too.)
    _clubRenewals(events) {
        if (!GameState.isSeasonActive()) return;
        Agency.clients().forEach(p => {
            // only relevant in his final contract season; otherwise clear any stale chase state
            if (p.contractUntilSeason == null || p.contractUntilSeason !== GameState.seasonStartYear) {
                if (p._clubRenewTries || p._clubRenewGaveUp || p._clubRenewNext != null) { p._clubRenewTries = 0; p._clubRenewGaveUp = false; delete p._clubRenewNext; }
                return;
            }
            if (p.freeAgent || p.onLoanAt || p.pendingTransfer || p._clubRenewGaveUp) return;
            if (p.retiringThisSeason) return;   // no point re-signing a player who has announced he'll retire
            if (p._renewSeason === GameState.seasonStartYear) return;   // already re-signed this season
            const club = Clubs.getClubById(p.clubId); if (!club) return;
            if (p.squadRole === 'fringe' && p.ability < club.reputation - 8) return;   // a body they'd happily let go
            // some clubs are happy to let a deal run out (see Agency.renewalStance): you hear it once
            if (Agency.renewalStance(p, club) === 'release') {
                if (p._clubRenewGaveUp) return;
                p._clubRenewGaveUp = true;
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('sim.clubLetRunSubj', { name: p.name, club: club.name }), body: I18n.t('sim.clubLetRunBody', { name: p.name, club: club.name }), ttl: 6 });
                events.push({ type: 'offer', text: I18n.t('sim.clubLetRunEvent', { name: p.name, club: club.name }) });
                return;
            }
            // one live offer at a time — wait for the current one to be answered or to lapse
            if (GameState.inbox.some(m => m.kind === 'renewal' && m.offer && m.offer.playerId === p.id)) return;
            if (p._clubRenewNext != null && GameState.absWeek() < p._clubRenewNext) return;
            const tries = p._clubRenewTries || 0;
            if (tries >= 3 && Rng.next() < 0.5) {
                p._clubRenewGaveUp = true;
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('sim.clubGiveUpSubj', { name: p.name, club: club.name }), body: I18n.t('sim.clubGiveUpBody', { name: p.name, club: club.name }), ttl: 6 });
                events.push({ type: 'offer', text: I18n.t('sim.clubGiveUpEvent', { name: p.name, club: club.name }) });
                return;
            }
            const bump = 1 + Math.min(0.15, tries * 0.05);   // each knock-back sweetens the next approach
            const proposedWage = Agency.renewalWage(p, club, bump);
            const hold = Agency.renewalStance(p, club) !== 'raise';
            const proposedTermSeasons = Math.min(2 + Math.floor(Rng.next() * 2), Agency.maxContractTerm(p, club));
            GameState.addMail({ playerId: p.id, kind: 'renewal', subject: I18n.t('sim.clubRenewSubj', { name: p.name, club: club.name }), body: I18n.t(hold ? 'sim.clubRenewHoldBody' : 'sim.clubRenewBody', { name: p.name, club: club.name, wage: UI.money(proposedWage) }), offer: { playerId: p.id, clubId: club.id, proposedWage, proposedTermSeasons, clubInitiated: true }, ttl: 4 });
            events.push({ type: 'offer', text: I18n.t('sim.clubRenewEvent', { name: p.name, club: club.name }) });
            p._clubRenewTries = tries + 1;
            p._clubRenewNext = GameState.absWeek() + 3 + Math.floor(Rng.next() * 3);
        });
    },

    _expireMail(events) {
        const keep = [];
        GameState.inbox.forEach(m => {
            if (m.ttl == null) { keep.push(m); return; }
            if (m.abs != null && m.abs >= GameState.absWeek()) { keep.push(m); return; }   // never expire a mail the same week it arrived
            m.ttl -= 1;
            if (m.ttl > 0) { keep.push(m); return; }
            // expiring
            if (m.kind === 'transfer' && (m.persistence || 0) > 0) {
                const p = GameState.getPlayer(m.offer.playerId);
                const to = Clubs.getClubById(m.offer.toClubId);
                // a player who has gone out on loan since the bid landed is off the market: let it lapse
                if (p && to && !awayOnLoan(p)) {
                    const improved = { ...m.offer, transferFee: Math.round(m.offer.transferFee * 1.12 / 500) * 500, proposedWage: Math.round(m.offer.proposedWage * 1.1 / 10) * 10 };
                    keep.push({ id: 'm_' + Rng.next().toString(36).slice(2, 9), kind: 'transfer', subject: I18n.t('sim.improveBidSubj', { club: to.name, name: p.name }), offer: improved, persistence: m.persistence - 1, ttl: 2, week: GameState.week, season: GameState.seasonLabel(), read: false });
                    events.push({ type: 'offer', text: I18n.t('sim.ev.improvedBid', { club: to.name, name: p.name }) });
                }
            }
            // else: drops silently
        });
        GameState.inbox = keep;
    },

    _seasonsActive(p) {
        let n = 0;
        Object.keys(p.stats || {}).forEach(y => { if (seasonTotals(p, +y, true).apps > 0) n++; });
        return n;
    },
    // odds a "final season" player postpones retirement, by appearances that season —
    // graduated rather than an all-or-nothing threshold
    _retirePostponeChance(apps) {
        if (apps >= 30) return 0.5;
        if (apps >= 25) return 0.4;
        if (apps >= 20) return 0.3;
        if (apps >= 15) return 0.2;
        if (apps >= 10) return 0.1;
        return 0.01;
    },
    // hot form: a genuine breakout season lifts him — but also makes him aware he could be
    // earning more elsewhere, hence the wage dip alongside everything else going up
    _hotForm(year, events) {
        Agency.clients().forEach(p => {
            if (!p.morale) return;
            const tot = seasonTotals(p, year);
            if (tot.apps < MORALE.HOT_FORM_MIN_APPS || tot.avg < MORALE.GOOD_FORM_AVG_RATING) return;
            if (p._hotFormSeason === year) return;
            p._hotFormSeason = year;
            // Two tiers. The full bonus is a "season to remember" and stays gated at 7.50, which is
            // rare by design. A merely GOOD season gets a fraction of it.
            //
            // The tier exists because this bonus is large enough to be part of the morale economy
            // rather than a garnish on it. It used to fire for ~31% of seasons; once the rating
            // line was recentred on 7.00 that fell to 14%, and measured end-of-career morale fell
            // 8.5 points with it — not because anything about morale changed, but because a third
            // of its income had quietly been this.
            const full = tot.avg >= MORALE.HOT_FORM_AVG_RATING;
            const k = full ? 1 : MORALE.GOOD_FORM_SHARE;
            const add = (v, x) => Math.max(0, Math.min(100, v + Math.round(x * k)));
            // a showman takes more from a season like this (bigMomentMorale); a professional is slower to
            // decide he must be worth more because of it (goodSeasonWageJump)
            const big = traitMult(p, 'bigMomentMorale'), jump = traitMult(p, 'goodSeasonWageJump');
            p.morale.time = add(p.morale.time, MORALE.HOT_FORM_TIME * big);
            p.morale.wage = add(p.morale.wage, MORALE.HOT_FORM_WAGE * jump);
            p.morale.club = add(p.morale.club, MORALE.HOT_FORM_CLUB * big);
            p.morale.agent = add(p.morale.agent, MORALE.HOT_FORM_AGENT * big);
            if (!full) return;   // the message, and everything below, is for the real thing only
            // the "season to remember" note is reserved for a genuine FULL season of top form — a
            // handful of brilliant games (10+ apps) still lifts his morale, but doesn't earn the message
            if (tot.apps < MORALE.HOT_FORM_MSG_MIN_APPS) return;
            GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('sim.hotSubj', { name: p.name }), body: I18n.t('sim.hotBody', { name: p.name, avg: tot.avg.toFixed(2), apps: tot.apps }), ttl: 6 });
            events.push({ type: 'morale', text: I18n.t('sim.hotEvent', { name: p.name }) });
        });
    },
    _endOfSeason(events, spotlights) {
        const awarded = League.finishSeason();
        const year = GameState.seasonStartYear;
        this._hotForm(year, events);
        // resolve retirements: games played this "final" season buys a graduated chance of one more year (max 3 stays)
        GameState.players.forEach(p => {
            if (p.archived || !p.retiringThisSeason || !p.everClient) return;
            const apps = seasonTotals(p, year).apps;
            const chance = this._retirePostponeChance(apps);
            if (p.retireDelays < 3 && Rng.next() < chance) {
                p.retireDelays += 1; p.retireAge = p.age + 1; p.retiringThisSeason = false;
                if (p.agentId === 'me') {
                    const body = I18n.t('sim.playsOnBody', { apps, name: p.name });
                    GameState.addMail({ playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('sim.playsOnSubj', { name: p.name }), body, ttl: 6 });
                    GameState.addLog(I18n.t('sim.playsOnLog', { name: p.name }), 'contract');
                    if (spotlights) spotlights.push({ icon: '💪', title: I18n.t('sim.playsOnSubj', { name: p.name }), quote: body, playerId: p.id });
                }
            } else {
                const body = I18n.t('sim.retireBody', { name: p.name, seasons: this._seasonsActive(p) });
                // a CURRENT client gets a proper farewell conversation instead of a spotlight card —
                // queued here (persisted on the agency), played from the Home advance flow
                if (p.agentId === 'me') {
                    // while he still has a club: did he finish where his heart always was?
                    if (typeof Dialogue !== 'undefined') Dialogue.checkBoyhoodAtRetirement(p);
                    if (!GameState.agency.pendingFarewells) GameState.agency.pendingFarewells = [];
                    GameState.agency.pendingFarewells.push(p.id);
                }
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('sim.retireSubj', { name: p.name }), body, ttl: 6 });
                GameState.addLog(I18n.t('sim.retireLog', { name: p.name }), 'contract');
                p.archived = true; p.retired = true; p.agentId = null; p.clubId = null; p.onLoanAt = null; p.transferListed = false;
            }
        });
        // unsigned scouted talents who age out of the youth window quietly drop off the radar
        // (keeps memory bounded; NO new youth is generated to replace them)
        GameState.players = GameState.players.filter(p =>
            !(typeof p.discoveredVia === 'string' && p.discoveredVia.indexOf('scout') === 0
                && p.age > 23 && p.agentId == null && !p.everClient && !p.archived));
        // record each club's finishing position + trophies (persists across seasons)
        if (!GameState.clubHistory) GameState.clubHistory = {};
        ALL_LEAGUE_DIVS.forEach(div => {
            if (!GameState.league.tables[div]) return;
            League.sortedTable(div).forEach((row, i) => {
                const trophies = awarded.filter(a => a.clubId === row.clubId).map(a => a.compId);
                if (!GameState.clubHistory[row.clubId]) GameState.clubHistory[row.clubId] = [];
                GameState.clubHistory[row.clubId].push({ year, division: div, position: i + 1, trophies });
            });
        });
        // European winners that live only in the pooled associations (virtual clubs, not in any
        // domestic division above) still earn an honours entry so their guest card shows the title
        if (GameState.league.europe && GameState.league.europe.comps) ['UCL', 'UEL', 'UECL'].forEach(k => {
            const w = GameState.league.europe.comps[k].ko && GameState.league.europe.comps[k].ko.winner;
            if (w && !Clubs.getClubById(w)) {
                if (!GameState.clubHistory[w]) GameState.clubHistory[w] = [];
                GameState.clubHistory[w].push({ year, division: k, position: 1, trophies: [k] });
            }
        });
        // remember each club's BEST-EVER run in each of the three European competitions (kept only if
        // it improves on the previous best) — surfaced on the club page
        if (GameState.league.europe && typeof Europe !== 'undefined' && Europe.bestStages) {
            if (!GameState.clubEuropeBest) GameState.clubEuropeBest = {};
            const bs = Europe.bestStages(GameState.league.europe);
            Object.entries(bs).forEach(([comp, m]) => Object.entries(m).forEach(([clubId, stage]) => {
                if (!GameState.clubEuropeBest[clubId]) GameState.clubEuropeBest[clubId] = {};
                const cur = GameState.clubEuropeBest[clubId][comp];
                // cur is a { stage, year } record (legacy saves may hold a bare number) — compare the
                // STAGE, not the object. Comparing `stage > cur` against an object is always false, so
                // the best-ever run never improved past the first European season it was recorded.
                const curStage = (cur && typeof cur === 'object') ? cur.stage : cur;
                if (curStage == null || stage > curStage) GameState.clubEuropeBest[clubId][comp] = { stage, year };
            }));
        }
        // bring everyone home for the off-season: out of the U21/reserves and back from loans that end this season,
        // so they're at their parent club and ready to negotiate before the new campaign
        const backNames = [], backIds = [];
        GameState.players.forEach(p => {
            if (p.agentId !== 'me' || !p.onLoanAt) return;
            const isYouth = isU21Loan(p) || isReserveClub(p.onLoanAt);
            const loanEnds = p.loanUntilSeason == null || p.loanUntilSeason <= year;
            if (isYouth || loanEnds) {
                p.onLoanAt = null; p.loanRole = null; p.loanMid = false; p.loanUntilSeason = null;
                if (isYouth) p.squadRole = 'fringe';   // returns as a squad option, not an automatic starter
                backNames.push(p.name); backIds.push(p.id);
            }
        });

        // build summary of client trophies (any country)
        const L = GameState.league;
        const hc = GameState.homeCountry || 'Netherlands';
        const lines = [];
        awarded.forEach(a => {
            if (a.clients.length) {
                const club = Clubs.getClubById(a.clubId);
                const abroad = club && club.country !== hc ? I18n.t('sim.rev.abroad', { country: club.country }) : '';
                const names = a.clients.map(id => GameState.getPlayer(id)?.name).filter(Boolean).join(', ');
                lines.push(`${compName(a.compId)} — ${club ? club.name : League.teamName(a.clubId)}${abroad}: ${names}`);
            }
        });
        const homeDivs = (typeof COUNTRY_DIVS !== 'undefined' && COUNTRY_DIVS[hc]) || ['ERE', 'EED', 'TWD', 'DRD'];
        const champs = homeDivs.map(d => `${COMPETITIONS[d].name}: ${Clubs.getClubById(League.sortedTable(d)[0]?.clubId)?.name || '—'}`).join('<br>');
        const CUP_KEY_COMP = { beker: 'BEKER', kbek: 'KBEK', facup: 'FACUP', llc: 'LLC', dfb: 'DFB', lpokal: 'LPOKAL', cdr: 'CDR', cfed: 'CFED', schwcup: 'SCHWCUP', cupabass: 'CUPABASS', lichcup: 'LICHCUP', coppaitalia: 'COPPA', coppacompagno: 'COPPACOMP', tacaportugal: 'TACAPT', segundataca: 'SEGTACA', belgiancup: 'BELCUP', notrecoupe: 'NOTRECOUPE', coupefrance: 'COUPEFR', coupenational: 'COUPENAT' };
        const homeCups = (typeof COUNTRY_CUPS !== 'undefined' && COUNTRY_CUPS[hc]) || [['beker', 'Dutch Cup'], ['kbek', 'De kleine Beker']];
        const cupLine = homeCups.map(([key, fallback]) => {
            const wid = L && L[key] ? L[key].winner : null;
            const nm = wid ? (Clubs.getClubById(wid)?.name || League.teamName(wid)) : '—';
            const label = (typeof compName === 'function' && compName(CUP_KEY_COMP[key])) || fallback;
            return `${label}: ${nm}`;
        }).join('<br>');
        let poLine = homeDivs.filter((d, i) => i > 0).map(d => L?.playoffs?.[d] ? I18n.t('sim.rev.poWon', { comp: COMPETITIONS[d].short, club: Clubs.getClubById(L.playoffs[d].winner)?.name || League.teamName(L.playoffs[d].winner) }) : null).filter(Boolean).join('<br>');
        if (hc === 'Switzerland' && L?.swissBarrage) {
            const bar = L.swissBarrage;
            const barLines = [];
            if (bar.top) barLines.push(I18n.t('sim.rev.barrageTop', { club: Clubs.getClubById(bar.top.winner)?.name || League.teamName(bar.top.winner) }));
            if (bar.bottom) barLines.push(I18n.t('sim.rev.barrageBottom', { club: Clubs.getClubById(bar.bottom.winner)?.name || League.teamName(bar.bottom.winner) }));
            poLine = [poLine, ...barLines].filter(Boolean).join('<br>');
        }
        const body = `${I18n.t('sim.rev.over', { label: GameState.seasonLabel() })}<br><br>${I18n.t('sim.rev.champsHead', { hc })}<br>${champs}<br><br>${I18n.t('sim.rev.cupsHead')}<br>${cupLine}<br><br>` +
            (poLine ? `${I18n.t('sim.rev.poHead')}<br>${poLine}<br><br>` : '') +
            (lines.length ? `${I18n.t('sim.rev.clientsWon')}<br>${lines.join('<br>')}` : I18n.t('sim.rev.noSilver')) +
            `<br><br>${I18n.t('sim.rev.footer')}`;
        // The season review: the plain body above stays as a fallback; the numbers behind the full
        // report (and the Season Wrapped cards that open it) ride on the mail as `review`.
        let review = null;
        if (typeof SeasonReview !== 'undefined') {
            try { review = SeasonReview.build(year, awarded, backIds); } catch (e) { review = null; }
        }
        const revMail = GameState.addMail({ kind: 'summary', subject: I18n.t('sim.rev.subj', { label: GameState.seasonLabel() }), body, ttl: 12, review: review || undefined });
        if (review) GameState.agency.pendingWrapped = revMail.id;   // the cards play once, from the Home advance flow

        // snapshot the finished season so it stays viewable after the rollover
        GameState.lastSeasonReport = {
            year,
            champions: { ...((L && L.champions) || {}) },
            beker: L && L.beker ? { winner: L.beker.winner, results: L.beker.results } : null,
            kbek: L && L.kbek ? { winner: L.kbek.winner, results: L.kbek.results, groups: L.kbek.groups } : null,
            facup: L && L.facup ? { winner: L.facup.winner, results: L.facup.results } : null,
            llc: L && L.llc ? { winner: L.llc.winner, results: L.llc.results, groups: L.llc.groups } : null,
            playoffs: L && L.playoffs ? { ...L.playoffs } : null,
            dfb: L && L.dfb ? { winner: L.dfb.winner, results: L.dfb.results } : null,
            lpokal: L && L.lpokal ? { winner: L.lpokal.winner, results: L.lpokal.results } : null,
            germanReleg: L && L.germanReleg ? { ...L.germanReleg } : null,
            cdr: L && L.cdr ? { winner: L.cdr.winner, results: L.cdr.results } : null,
            cfed: L && L.cfed ? { winner: L.cfed.winner, results: L.cfed.results } : null,
            tacaportugal: L && L.tacaportugal ? { winner: L.tacaportugal.winner, results: L.tacaportugal.results } : null,
            segundataca: L && L.segundataca ? { winner: L.segundataca.winner, results: L.segundataca.results } : null,
            belgiancup: L && L.belgiancup ? { winner: L.belgiancup.winner, results: L.belgiancup.results, groups: L.belgiancup.groups } : null,
            notrecoupe: L && L.notrecoupe ? { winner: L.notrecoupe.winner, results: L.notrecoupe.results } : null,
            europe: L && L.europe ? L.europe : null,
            prorel: null
        };
        GameState.addLog(I18n.t('sim.rev.finishedLog', { label: GameState.seasonLabel() }), 'season');
        events.push({ type: 'season', text: I18n.t('sim.rev.finishedEvent', { label: GameState.seasonLabel() }) });

        // who came home is listed under "Before next season" in the review; without one, its own mail
        if (backNames.length && !review) GameState.addMail({ kind: 'news', subject: I18n.t('sim.backSubj'), body: I18n.t('sim.backBody', { names: backNames.join(', ') }), ttl: 6 });
    },

    _rollNewSeason(events, spotlights) {
        const year = GameState.seasonStartYear;
        // capture the finished season's final tables + cup winners now — next season's European
        // entrants are read from them, before promotion/relegation & setupSeason wipe the tables.
        const euSnap = (typeof Europe !== 'undefined') ? Europe.captureStandings() : null;
        // the sponsorship reputation allowance is per season (docs/reputation-design.md)
        GameState.agency.repFromSponsors = 0;
        // archive this season's finance ledger and start a fresh one; its totals join the season-by-season record
        // (Finance, All time). The week-by-week record rolls over by itself (GameState.finWeeks).
        const ledOld = GameState.agency.ledger || {}, sumOf = f => Math.round(Object.values(ledOld).filter(f).reduce((t, v) => t + v, 0));
        (GameState.agency.finSeasons = GameState.agency.finSeasons || []).push({ y: year, inc: sumOf(v => v > 0), out: sumOf(v => v < 0) });
        GameState.agency.ledgerLast = GameState.agency.ledger || {};
        GameState.agency.ledger = {};
        GameState.agency.ledgerSeason = year + 1;
        // seasonal form rolls for next season, judged on the season just finished — must run
        // BEFORE promotion/relegation moves clubs between divisions (expected vs actual position
        // both refer to the finished season's ladder)
        League.rollSeasonDeltas();
        // promotion/relegation from the finished season (moves clubs between divisions)
        const tierBefore = {}; Clubs.allClubs.forEach(c => tierBefore[c.id] = c.tier);
        League.applyHonoursRep();   // titles, cups, European runs and fading (before the divisions change)
        const prorel = League.applyPromotionRelegation();
        this._repairDivisionSizes();
        this._assertDivisionSizes();
        // fade departed-star auras and re-derive every club's moving reputation from its anchor
        League.normalizeReputations();
        // record promotions (green ▲) / relegations (red ▼) for clients by their club's tier change — country-agnostic
        GameState.players.forEach(p => {
            if (!p.everClient) return;
            const stints = seasonStints(p, year).filter(st => !st.youth);
            const end = stints[stints.length - 1]; if (!end) return;
            let divId = null;
            Object.entries(end.comps).forEach(([cid, c]) => { const comp = COMPETITIONS[cid]; if (comp && comp.type === 'league' && (c.apps || 0) > 0) divId = cid; });
            if (!divId) return;
            const club = Clubs.getClubById(end.clubId); if (!club) return;
            const oldTier = tierBefore[end.clubId], newTier = club.tier;
            if (oldTier == null || newTier == null || oldTier === newTier) return;
            const wonTitle = (p.trophies || []).some(t => t.year === year && t.compId === divId);
            if (!p.movements) p.movements = [];
            if (newTier < oldTier && !wonTitle) {
                p.movements.push({ year, type: 'promo', division: divId, aw: GameState.absWeek() });   // moved up a tier
                if (p.agentId === 'me' && p.morale) p.morale.club = Math.min(100, p.morale.club + Math.round(MORALE.PROMOTION_CLUB * traitMult(p, 'bigMomentMorale')));
            } else if (newTier > oldTier) {
                // `division` is the one he DROPPED OUT OF, and `aw` when — that division's clubs come
                // looking for him for the next 52 weeks (see Agency.relegatedFrom)
                p.movements.push({ year, type: 'releg', division: divId, aw: GameState.absWeek() });
                if (p.agentId === 'me' && p.morale) p.morale.club = Math.max(0, p.morale.club + MORALE.RELEGATION_CLUB);
            }
        });
        if (GameState.lastSeasonReport) GameState.lastSeasonReport.prorel = prorel;
        if (GameState.lastSeasonReport) GameState.lastSeasonReport.prorelEng = (GameState.league && GameState.league.prorelEng) || null;
        if (GameState.lastSeasonReport) GameState.lastSeasonReport.prorelGer = (GameState.league && GameState.league.prorelGer) || null;
        if (GameState.lastSeasonReport) GameState.lastSeasonReport.prorelEsp = (GameState.league && GameState.league.prorelEsp) || null;
        // add your clients' promotions/relegations (incl. those playing abroad) to the season review
        const hc = GameState.homeCountry || 'Netherlands';
        const moveLines = [], moves = [];
        GameState.players.forEach(p => {
            if (p.agentId !== 'me') return;
            (p.movements || []).filter(m => m.year === year).forEach(m => {
                const club = Clubs.getClubById(p.clubId);
                const abroad = club && club.country !== hc ? I18n.t('sim.rev.abroad', { country: club.country }) : '';
                const compNm = (COMPETITIONS[m.division] || {}).name || m.division;
                moveLines.push(`${m.type === 'promo' ? I18n.t('sim.rev.promoted') : I18n.t('sim.rev.relegated')}: ${p.name} (${compNm})${abroad}`);
                moves.push({ id: p.id, type: m.type, division: m.division, clubId: p.clubId, to: (club && club.division) || null });
            });
        });
        // the structured review gets them as data (an empty list too: "known, none"), the plain body as text
        const review = GameState.inbox.find(m => m.kind === 'summary');
        if (review && review.review && typeof SeasonReview !== 'undefined') SeasonReview.addMoves(review, moves);
        if (moveLines.length) {
            const block = `<br><br>${I18n.t('sim.rev.moveBlockHead')}<br>${moveLines.join('<br>')}`;
            if (review) review.body = (review.body || '') + block;
            else GameState.addMail({ kind: 'news', subject: I18n.t('sim.rev.moveSubj'), body: moveLines.join('<br>'), ttl: 6 });
        }
        if (prorel) {
            const nm = id => Clubs.getClubById(id)?.name || id;
            GameState.addMail({
                kind: 'news', subject: I18n.t('sim.prorel.subj'),
                body: `${I18n.t('sim.prorel.upTo', { div: compName('ERE') })} ${prorel.eedUp.map(nm).join(', ')}<br>` +
                    `${I18n.t('sim.prorel.downFrom', { div: compName('ERE') })} ${prorel.ereDown.map(nm).join(', ')}<br><br>` +
                    `${I18n.t('sim.prorel.upTo', { div: compName('EED') })} ${prorel.twdUp.map(nm).join(', ')}<br>` +
                    `${I18n.t('sim.prorel.downFrom', { div: compName('EED') })} ${prorel.eedDown.map(nm).join(', ')}<br><br>` +
                    `${I18n.t('sim.prorel.upTo', { div: compName('TWD') })} ${prorel.drdUp.map(nm).join(', ')}<br>` +
                    `${I18n.t('sim.prorel.downFrom', { div: compName('TWD') })} ${prorel.twdDown.map(nm).join(', ')}`, ttl: 6
            });
        }
        GameState.players.forEach(p => {
            if (p.onLoanAt && (p.loanUntilSeason == null || p.loanUntilSeason <= year)) { p.onLoanAt = null; p.loanRole = null; p.loanMid = false; }
            // only strangers lose old seasons: a client or former client keeps his whole career
            if (p.agentId !== 'me' && !p.everClient && p.stats) {
                Object.keys(p.stats).forEach(y => { if (+y < year - 3) delete p.stats[y]; });
            }
        });
        GameState.seasonStartYear += 1;
        if (typeof SeasonReview !== 'undefined') SeasonReview.noteSeasonStart();   // next review's "reputation before"
        // pre-season transfers now take effect: the player is officially at his new club, drop the "joining" tag
        GameState.players.forEach(p => { if (p._joinSeason && p._joinSeason <= GameState.seasonStartYear) { delete p.joiningClubId; delete p._joinSeason; } });
        // players nearing the end announce their final season to their agent
        const RETIRE_REASONS = [I18n.t('sim.retireReason1'), I18n.t('sim.retireReason2'), I18n.t('sim.retireReason3'), I18n.t('sim.retireReason4'), I18n.t('sim.retireReason5'), I18n.t('sim.retireReason6')];
        GameState.players.forEach(p => {
            if (p.archived || p.retiringThisSeason || !p.everClient) return;   // only your (ever-)clients retire & get archived
            if (p.age >= p.retireAge - 1) {
                p.retiringThisSeason = true;
                if (p.agentId === 'me') {
                    const body = I18n.t('sim.retirePlanBody', { reason: RETIRE_REASONS[Math.floor(Rng.next() * RETIRE_REASONS.length)] });
                    GameState.addMail({ playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('sim.retirePlanSubj', { name: p.name }), body, ttl: 6 });
                    GameState.addLog(I18n.t('sim.retirePlanLog', { name: p.name }), 'contract');
                    if (spotlights) spotlights.push({ icon: '🕰️', title: I18n.t('sim.retirePlanSubj', { name: p.name }), quote: body, playerId: p.id });
                }
            }
        });
        // contracts that have run out -> the player becomes a free agent (no club, free transfer, unsettled).
        // Not a man whose move is already agreed (a pre-contract): the window opens later this same week and
        // takes him straight to his new club, so no "I'm a free agent" call, no lapsed-contract penalty.
        GameState.players.forEach(p => {
            if (p.agentId === 'me' && !p.freeAgent && !p.pendingTransfer && p.clubId && p.contractUntilSeason != null && p.contractUntilSeason < GameState.seasonStartYear) {
                const old = Clubs.getClubById(p.clubId);
                // unhappy at the club or with his wage (before the release knocks his club morale): being
                // free is a fresh start; otherwise it is a worry. Either way he calls you about it.
                const glad = !!p.morale && (p.morale.club < 60 || p.morale.wage < 60);
                if (typeof Dialogue !== 'undefined') Dialogue.queueMoment({ type: glad ? 'freeagentglad' : 'freeagent', playerId: p.id, oldClubId: p.clubId });
                // remembered so a later free-agent placement can still judge the border and
                // top-five questions against where he came from (docs/reputation-design.md §4)
                p.lastClubId = p.clubId;
                p.freeAgent = true; p.clubId = null; p.onLoanAt = null; p.loanRole = null; p.squadRole = 'fringe';
                Agency.bumpRep(MORALE.CONTRACT_LAPSED_REP);
                p.morale.club = Math.max(0, p.morale.club - 25);
                GameState.addMail({ playerId: p.id, kind: 'news', subject: I18n.t('sim.freeAgentSubj', { name: p.name }), body: I18n.t('sim.freeAgentBody', { name: p.name, club: old ? old.name : I18n.t('co.hisClubLc') }), ttl: 6 });
                GameState.addLog(I18n.t('sim.freeAgentLog', { name: p.name }), 'contract');
            }
        });
        // another season together quietly deepens every client relationship (see js/dialogue.js)
        if (typeof Dialogue !== 'undefined') {
            Agency.clients().forEach(p => Dialogue.addBond(p, 1));
            Dialogue.onSeasonRollover();   // weddings, christenings, referrals (Phase 4)
        }
        // sponsor deals: pay the yearly instalment for active deals, expire the ones that have run out
        GameState.players.forEach(p => {
            if (p.agentId !== 'me' || !p.sponsorDeals || !p.sponsorDeals.length) return;
            const keep = [];
            p.sponsorDeals.forEach(d => {
                if (d.untilSeason >= GameState.seasonStartYear) {
                    const cut = Math.round((d.annual || 0) * p.sponsorCommission / 100);
                    if (cut) { GameState.agency.balance += cut; GameState.addFinance('Sponsoring', cut, p); }
                    keep.push(d);
                } else {
                    p.sponsorIncome = Math.max(0, p.sponsorIncome - d.weekly);   // deal lapses
                }
            });
            p.sponsorDeals = keep;
        });
        Upgrades.facRollover();
        GameState.players.forEach(p => {
            if (p.agentId === 'me' && p.repUntilSeason != null && p.repUntilSeason < GameState.seasonStartYear && !p.repExpired) {
                p.repExpired = true;
                GameState.addMail({ playerId: p.id, kind: 'news', subject: I18n.t('sim.repTermSubj', { name: p.name }), body: I18n.t('sim.repTermBody', { name: p.name }), ttl: 6 });
            }
        });
        League.setupSeason();
        // build the new season's UEFA competitions from the standings captured above (seasonStartYear
        // has already advanced to the new season by this point)
        if (typeof Europe !== 'undefined' && euSnap) Europe.buildEurope(euSnap.standings, euSnap.cups, GameState.seasonStartYear);
        this._assertNoDualDivisionMembership();
        const t = I18n.t('sim.newSeasonLog', { label: GameState.seasonLabel() });
        GameState.addLog(t, 'season'); events.push({ type: 'season', text: t });
    },

    // ---- guardrails against the class of bug fixed alongside these (club divisions not
    // persisting across a restart, corrupting promotion/relegation): if a division ever ends
    // up the wrong size again, or a club ends up scheduled in two divisions at once, surface
    // it immediately (console + a dev-visible inbox mail) instead of it silently compounding
    // season after season. Italy has no promotion/relegation wired up yet (COUNTRY_DIVS
    // doesn't include it), so it's naturally excluded from both checks below. ----
    // A division the wrong size after promotion/relegation (a play-off that never happened, a save from
    // an older build, a created country edited after the game began) is evened out with the tier
    // below, top to bottom: the weakest clubs of a division that is too big go down, the strongest of
    // the next one come up to fill a gap (a reserve side only when nothing else is left). The country's
    // bottom tier takes what is left over. Reported once as a dev mail; the guardrail below then checks.
    _repairDivisionSizes() {
        const fixed = [];
        Object.values(COUNTRY_DIVS).forEach(divs => {
            for (let i = 0; i < divs.length - 1; i++) {
                const div = divs[i], below = divs[i + 1], want = Clubs.staticDivSize(div);
                if (want == null) continue;
                const here = Clubs.getClubsByDivision(div), n = here.length;
                if (n > want) {
                    here.slice().sort((a, b) => a.reputation - b.reputation).slice(0, n - want).forEach(c => Clubs.setDivision(c.id, below));
                    fixed.push(div + ' ' + n + '→' + want);
                } else if (n < want) {
                    const pool = Clubs.getClubsByDivision(below).slice().sort((a, b) => (isReserveClub(a.id) - isReserveClub(b.id)) || b.reputation - a.reputation);
                    pool.slice(0, want - n).forEach(c => Clubs.setDivision(c.id, div));
                    fixed.push(div + ' ' + n + '→' + want);
                }
            }
        });
        if (fixed.length) {
            if (typeof console !== 'undefined') console.warn('Division sizes repaired:', fixed);
            GameState.addMail({ kind: 'news', cat: 'dev', subject: 'DEV NOTE: division sizes repaired', body: fixed.join('<br>'), ttl: 20 });
        }
        return fixed;
    },
    _assertDivisionSizes() {
        const mismatches = [];
        Object.values(COUNTRY_DIVS).forEach(divs => divs.forEach(div => {
            const expected = Clubs.staticDivSize(div);
            const actual = Clubs.getClubsByDivision(div).length;
            if (expected != null && actual !== expected) mismatches.push({ div, expected, actual });
        }));
        if (mismatches.length) {
            console.error('Division size mismatch after promotion/relegation:', mismatches);
            GameState.addMail({
                kind: 'news', cat: 'dev', subject: 'DEV WARNING: division size mismatch',
                body: mismatches.map(m => `${m.div}: expected ${m.expected}, got ${m.actual}`).join('<br>'), ttl: 20
            });
        }
    },
    _assertNoDualDivisionMembership() {
        const seen = {};
        Object.entries((GameState.league && GameState.league.tables) || {}).forEach(([div, rows]) => {
            (rows || []).forEach(r => { (seen[r.clubId] = seen[r.clubId] || []).push(div); });
        });
        const dupes = Object.entries(seen).filter(([, divs]) => divs.length > 1);
        if (dupes.length) {
            console.error('Clubs scheduled in multiple divisions after setupSeason():', dupes);
            GameState.addMail({
                kind: 'news', cat: 'dev', subject: 'DEV WARNING: club in two divisions',
                body: dupes.map(([id, divs]) => `${(Clubs.getClubById(id) || {}).name || id}: ${divs.join(', ')}`).join('<br>'), ttl: 20
            });
        }
    }
};
