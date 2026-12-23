// ============================================================
//  Player model, generation, development curve & stat helpers
// ============================================================
const ROLE_PLAYTIME = { youth: 0.12, fringe: 0.30, rotation: 0.45, starter: 1.0, key: 1.0 };
const ROLE_LABEL = { youth: 'Youth', fringe: 'Hot Prospect', rotation: 'Rotation', starter: 'Starter', key: 'Star Player' };
// Goalkeepers use their own tier names (D4): only one plays, so it's a strict depth chart.
const GK_ROLE_LABEL = { youth: 'Youth', fringe: 'Hot Prospect', rotation: 'Back Up', starter: 'First Choice', key: 'Star Player' };
// each squad role maps to an i18n key; GK rotation/starter get their own depth-chart names
const ROLE_I18N = { youth: 'youth', fringe: 'hotProspect', rotation: 'rotation', starter: 'starter', key: 'star' };
const GK_ROLE_I18N = { youth: 'youth', fringe: 'hotProspect', rotation: 'backUp', starter: 'firstChoice', key: 'star' };
// look up 'role.<key>' via I18n, falling back to the raw English label if I18n is absent or the key is unregistered
function tRole(key, raw) {
    if (typeof I18n === 'undefined') return raw;
    const s = I18n.t('role.' + key);
    return s === 'role.' + key ? raw : s;
}
// "Hot Prospect" only applies to players under 23; the same tier reads "Fringe" for older players
function roleLabel(role, age, pos, cupKeeper) {
    const fringe = () => (age != null && age >= 23) ? tRole('fringe', 'Fringe') : tRole('hotProspect', 'Hot Prospect');
    if (pos === 'GK') {
        if (cupKeeper) return tRole('cupKeeper', 'Cup Goalkeeper');
        if (role === 'fringe') return fringe();
        return tRole(GK_ROLE_I18N[role] || role, GK_ROLE_LABEL[role] || role);
    }
    if (role === 'fringe') return fringe();
    return tRole(ROLE_I18N[role] || role, ROLE_LABEL[role] || role);
}
// role label from a full player object (handles the GK depth chart + the Cup Goalkeeper flag)
function roleName(p) { return roleLabel(p.squadRole, p.age, p.position, p.cupKeeper); }
const ROLE_ORDER = ['youth', 'fringe', 'rotation', 'starter', 'key'];
const POS_LIST = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
const ATTACK_POS = ['CAM', 'LW', 'RW', 'ST'];
const MID_POS = ['CDM', 'CM', 'CAM'];
// Country pay tendency — a deliberately wide spread so a cross-border move reads as a real pay
// event (a Premier League club coming for a Super League player should be a payrise hard to turn
// down, and the Prem clearly outpays the Primeira Liga / La Liga for the same man). Applied to every
// player's wage at generation AND to every renewal/transfer offer (see Agency.offeredWage), with a
// per-offer jitter there so it's a tendency, not a fixed law. England leads; Portugal/Belgium trail.
// League wage tendency, England (Premier League) as the 1.00 reference. Everything else pays a share:
// Spain/Italy 85%, Germany 80%, France 75%, and the Eredivisie/Liga Portugal/Jupiler/Super League tier 65%.
const COUNTRY_WAGE_MULT = { England: 1.00, Spain: 0.85, Italy: 0.85, Germany: 0.80, France: 0.75, Netherlands: 0.65, Portugal: 0.65, Belgium: 0.65, Switzerland: 0.65 };
// Super clubs pay at top-Premier-League level regardless of their league's tendency.
const SUPER_CLUBS = new Set(['Bayern Munich', 'PSG', 'Real Madrid', 'Barcelona', 'Inter Milan', 'Juventus', 'Napoli', 'AC Milan']);
function clubWageMult(club) { return club && SUPER_CLUBS.has(club.id) ? 1.00 : ((club && COUNTRY_WAGE_MULT[club.country]) || 0.6); }
// development pacing: deliberately slow — a top young regular gains roughly a handful of points a
// season on his own, and agency development upgrades give a meaningful, noticeable boost on top
const DEV_BASE = 0.08;
// the season rating at which form neither helps nor hurts (growth and decline both read it)
const FORM_PIVOT = 6.70;

// ============================================================
//  AGEING — every tunable number for the peak, the decline and the retirement age.
//
//  Four groups age differently. Keepers last longest. Centre-backs, central and defensive
//  midfielders and strikers form the spine. The attacking midfielder sits between the spine and
//  the wide players (full-backs and wingers), who live on their legs and go first.
//
//  DECLINE. Once a player is past his decline age he loses PER_YEAR points a season, times:
//    years past his decline age   +8% a year
//    his age itself               30 -> 0.79   33 -> 1   36 -> 1.21   38 -> 1.35
//                                 (so a decline that starts at 30 is gentler than one that starts at 37)
//    playing time, week by week   a week he plays 0.75, a week he sits 1.3, a week injured 1.5
//    morale (average of the four) 70 -> 1, 90 -> 0.86, 40 -> 1.21
//    form (season rating)         6.70 -> 1, 7.20 -> 0.80, 6.20 -> 1.20
//    personality                  PERSONALITY_EFFECTS.declineSpeed (js/personality-data.js)
//  Measured on real seasons (Dec 2026): a regular plays about 0.70 of his fit weeks, sits at morale
//  73 and averages 6.75, which comes to about 0.93 of the bare rate. A rotation player lands near
//  1.15, a fringe player near 1.4.
//
//  INJURIES. An injured week counts (see above), and a long injury leaves its mark for good on a
//  player who has stopped growing: weeks out x SETBACK_PER_WEEK for the kind of injury x the age
//  factor, halved while he is still at his peak. Under SETBACK_MIN_WEEKS nothing is lost, so
//  treatment that brings him back sooner saves ability too. Bruises, illness and head injuries
//  never cost any. At 33: a cruciate ligament about 3, an Achilles tendon 3 to 4, a broken leg
//  about 2, a hamstring tear about 1.
//
//  RETIREMENT. The age is drawn once, from a normal distribution around RETIRE_MEAN for his
//  position with RETIRE_SD, kept within RETIRE_BELOW years under and RETIRE_ABOVE years over it.
//  Playing on past it is a separate roll (Sim._retirePostponeChance).
// ============================================================
const AGE_GROUP = { GK: 'gk', CB: 'spine', CDM: 'spine', CM: 'spine', ST: 'spine', CAM: 'cam', LB: 'wide', RB: 'wide', LW: 'wide', RW: 'wide' };
const AGEING = {
    PEAK: { gk: [30, 5], spine: [28, 4], cam: [27, 4], wide: [26, 4] },   // [earliest, how many ages]: 30-34, 28-31, 27-30, 26-29
    PER_YEAR: { gk: 0.7, spine: 1.4, cam: 1.6, wide: 1.8 },
    YEARS_PAST: 0.08,
    AGE_MID: 33, AGE_STEP: 0.07, AGE_RANGE: [0.7, 1.6],
    PLAY: 0.75, SIT: 1.3, INJURED: 1.5,
    MORALE_MID: 70, MORALE_STEP: 0.007, MORALE_RANGE: [0.85, 1.25],
    FORM_STEP: 0.4, FORM_RANGE: [0.8, 1.25], FORM_MIN_APPS: 4,
    SETBACK_MIN_WEEKS: 8,
    SETBACK_PER_WEEK: { Tendon: 0.10, Cartilage: 0.09, Ligament: 0.08, Muscle: 0.08, Joint: 0.06, Bone: 0.06 },
    SETBACK_PLATEAU: 0.5,
    RETIRE_MEAN: { GK: 39, CB: 38, CDM: 38, CM: 37, ST: 37, CAM: 36, LB: 35, RB: 35, LW: 35, RW: 35 },
    RETIRE_SD: 1.553, RETIRE_BELOW: 3, RETIRE_ABOVE: 4,
};
function ageGroupOf(pos) { return AGE_GROUP[pos] || 'wide'; }

const PlayerGen = {
    // Ids must never repeat: links, saves and every lookup go by id, because names do (a 5-season
    // world has ~730 names shared by two or more players). Timestamp + random all but guarantees
    // it; the registry makes it certain, even across a device clock set back, and without one
    // extra random draw, so a seeded world rolls exactly the same dice as before.
    _ids: new Set(), _idsFrom: null,
    _id() {
        const all = typeof GameState !== 'undefined' && GameState.players;
        if (all && all !== this._idsFrom) { all.forEach(p => this._ids.add(p.id)); this._idsFrom = all; }   // a loaded save's ids count too
        const base = 'p_' + Date.now().toString(36) + '_' + Rng.next().toString(36).slice(2, 8);
        let id = base, n = 1;
        while (this._ids.has(id)) id = base + '_' + (n++);
        this._ids.add(id);
        return id;
    },
    squadSizeByTier(t) { return ({ 1: 20, 2: 18, 3: 16, 4: 14 })[t] || 16; },
    randPos() { return POS_LIST[Math.floor(Rng.next() * POS_LIST.length)]; },
    gauss(mean, sd) { const r = (Rng.next() + Rng.next() + Rng.next()) / 3; return mean + (r - 0.5) * 2 * sd; },
    // A TRUE normal (Box–Muller) — unlike gauss() above, which is a bounded triangular (mean ± sd) and
    // so can never reach its own tails. Used where the rare tail actually matters (scouted potential:
    // a centre-90 / SD-3.494 roll must still occasionally reach 99, and only very rarely).
    gaussN(mean, sd) {
        let u = 0, v = 0;
        while (u === 0) u = Rng.next();
        while (v === 0) v = Rng.next();
        return mean + Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * sd;
    },
    randSquadAge() { const r = (Rng.next() + Rng.next()) / 2; return Math.round(16 + r * 18); },

    // the age his growth stops, by ageing group (AGEING.PEAK). One draw, whatever the position.
    peakAgeFor(pos) {
        const [from, span] = AGEING.PEAK[ageGroupOf(pos)];
        return from + Math.floor(Rng.next() * span);
    },
    // The age he means to stop at (AGEING.RETIRE_*): keepers latest, wide players earliest, and a
    // real spread around it, so some go early and some are still there at 40.
    // It takes three draws, the last one unused. The line this replaced took three as well, and the
    // background squads are dealt again from the game's seed on every load (regenerateBackgroundSquads):
    // one draw fewer here would hand every club a different squad after an update.
    retireAgeFor(pos) {
        const A = AGEING, mean = A.RETIRE_MEAN[pos] != null ? A.RETIRE_MEAN[pos] : 37;
        const age = Math.round(this.gaussN(mean, A.RETIRE_SD));
        Rng.next();
        return Math.max(mean - A.RETIRE_BELOW, Math.min(mean + A.RETIRE_ABOVE, age));
    },

    // Peaking and declining are two different ages: a winger who tops out at 26 doesn't start
    // losing ability at 27 — he holds that level for years first. A peak lasts 1-6 years, so an
    // outfielder might be at his best from 26 to 32 and a keeper from 30 to 36. Nobody declines
    // before 29, and when it starts is individual, not a fixed birthday.
    declineAgeFor(peakAge) {
        const peakYears = 2 + Math.floor(Rng.next() * 6);
        return Math.max(29, Math.min(37, (peakAge || 28) + peakYears - 1));
    },

    // pay scales with the club's actual reputation, not its tier label — a Dutch Derde Divisie side
    // (amateur, reputation ~30) pays far less than a similarly-tiered but professional foreign club.
    // Above ability 50 pay accelerates (a great player isn't just "a bit more" than a good one — the gap
    // to genuine elite quality is where the big money is), while lower abilities are untouched.
    // The wage level (Dec 2026 rebalance, so sponsorships count for more of an agency's income): every
    // wage at 90% of what it was, and less again at small clubs, below club reputation 58 by the square
    // root of rep/58 (rep 50 -16%, rep 40 -25%, rep 30 -35% all told). Everything priced off a wage
    // follows (club wage budgets, offers, market wage, kit sale and media day, gifts).
    WAGE_LEVEL: 0.9, WAGE_SMALL_REP: 58, WAGE_SMALL_EXP: 0.5,
    wageScale(rep) {
        const r = rep != null ? rep : 45;
        return this.WAGE_LEVEL * (r < this.WAGE_SMALL_REP ? Math.pow(Math.max(10, r) / this.WAGE_SMALL_REP, this.WAGE_SMALL_EXP) : 1);
    },
    wageFor(ability, reputation) {
        const rep = reputation != null ? reputation : 45;
        // A gentle curve below 76 (mediocre players don't get rich), then a steep elite premium above,
        // scaled by club reputation. Calibrated so a top-flight 85-rated earns ~150k at the ceiling and
        // lower-league wages sit ~35-40k. LEAGUE tendency + super-club overrides apply on top via
        // COUNTRY_WAGE_MULT / Agency.countryWageMult. High potential lifts sub-76 players via the
        // separate wagePotentialFactor, so the flatter base doesn't punish genuine prospects.
        let w = 1.4 * Math.pow(ability, 2) * Math.pow(1.024, Math.max(0, ability - 50));
        if (ability > 76) w *= Math.pow(1.12, ability - 76);
        w *= Math.max(0.4, Math.min(3.0, Math.pow(rep / 58, 1.1)));
        w *= this.wageScale(rep);
        return Math.max(30, Math.round(w / 10) * 10);
    },
    sponsorBaseFor(ability) { return ability < 60 ? 0 : Math.round(Math.pow(ability - 55, 2) * 5 / 10) * 10; },

    // Teenagers shouldn't command exorbitant wages just because they carry big potential — a 60-rated
    // 15-year-old getting 18k/wk was a wonderkid-premium artefact. Hard weekly caps by age, EXCEPT at
    // the very biggest clubs (rep 82+), who really do throw money at prospects, and for the rare
    // generational talent (potential above 90), where the caps lift. Non-teenagers are untouched.
    YOUTH_WAGE_CAP: { 15: 7500, 16: 15000, 17: 30000 },
    YOUTH_CONTRACT_SHARE: 0.4,   // a scouted youth talent's wage: this share of a senior wage at his level
    capYouthWage(wage, age, reputation, potential) {
        const cap = this.YOUTH_WAGE_CAP[age];
        if (cap == null) return wage;
        if ((reputation || 45) >= 82) return wage;
        if ((potential || 0) > 90) return wage;
        return Math.min(wage, cap);
    },

    youthPotential(age, ability, cap = 92) {
        const gain = Math.floor(Rng.next() * 23) + 8;
        const ageBonus = age <= 17 ? 6 : age <= 19 ? 3 : age <= 21 ? 1 : 0;
        return Math.min(cap, ability + gain + ageBonus);
    },
    freshMorale() { return { club: 70, time: 70, wage: 70, agent: 70 }; },

    // Temperament: roughly one player in thirty is a reliable performer wherever he goes, and
    // barely has a bad season. Everyone else carries a small permanent lean either way.
    // Temperament. Almost everyone sits near zero and swings season to season; a rare few simply
    // turn up, every year, and are remembered for it.
    //
    //   ~1 in 200 of the very highest-potential players  a generational one: 8.0+ every season
    //   ~1 in 65  of everyone                            consistently excellent: 7.5+ every season
    //   (1 in 100 and 1 in 40 until December 2026: they also lift their team now, see League.FORM_IMPACT)
    //   the rest                                         a small bias either way
    //
    // The lifts look large next to a 7.00 average because the bar is "every season", not "on
    // average". A season average still carries about 0.29 of spread from results, goals and the
    // form draw, so clearing 7.50 ~19 years in 20 needs a mean nearer 8.0, not 7.6.
    //
    // The size of the lift is what makes "every season" true rather than "usually". formBiasOf
    // also reads the trait: anything above 0.2 gets a quarter of the normal season-to-season
    // swing, so these players do not have off years — that IS the trait.
    GOAT_POTENTIAL: 85,        // only the top of the potential range can produce one
    GOAT_CHANCE: 1 / 200,
    WONDERBOY_CHANCE: 1 / 65,
    // Draw parity (makePlayer is re-dealt from the seed on every load): a generational roll takes one draw fewer
    // than the others, and so did every draw under the old 1 in 100. Those that no longer make one are not
    // given a fresh draw for the next question: the same draw, stretched back to 0..1, answers it.
    GOAT_CHANCE_WAS: 1 / 100,
    WONDERBOY_CHANCE_WAS: 1 / 40,
    // Players who already exist keep what they were dealt: a save begun before the rarer odds (GameState.formOdds 1)
    // deals its anonymous squads again on every load (regenerateBackgroundSquads), and does so with the old odds.
    // Only players made from now on (new games, youth, regens) get the new ones.
    _oddsV1: false,
    formTraitRoll(potential) {
        const goat = this._oddsV1 ? this.GOAT_CHANCE_WAS : this.GOAT_CHANCE, wonder = this._oddsV1 ? this.WONDERBOY_CHANCE_WAS : this.WONDERBOY_CHANCE;
        if ((potential || 0) >= this.GOAT_POTENTIAL) {
            const r = Rng.next();
            if (r < goat) return this.gauss(1.62, 0.05);
            if (r < this.GOAT_CHANCE_WAS) {
                const u = (r - goat) / (this.GOAT_CHANCE_WAS - goat);
                return u < wonder ? this.gauss(0.98, 0.05) : this.gauss(0, 0.09);
            }
        }
        if (Rng.next() < wonder) return this.gauss(0.98, 0.05);
        return this.gauss(0, 0.09);
    },
    // A talent a scout finds (makeProspect) gets his class from his REAL potential, rolled once it is set: before,
    // makePlayer rolled it against a throwaway youth potential, so a scout below about 75 never found a generational
    // one and those found could have a real potential as low as 66. Generational: 1 in 65 of the finds with
    // potential 85+; consistently excellent: 1 in 40 of every find (Jens, December 2026). The anonymous squads keep
    // the per-world odds above.
    PROSPECT_GOAT_CHANCE: 1 / 65,
    PROSPECT_WONDER_CHANCE: 1 / 40,
    prospectFormRoll(potential) {
        if ((potential || 0) >= this.GOAT_POTENTIAL && Rng.next() < this.PROSPECT_GOAT_CHANCE) return this.gauss(1.62, 0.05);
        if (Rng.next() < this.PROSPECT_WONDER_CHANCE) return this.gauss(0.98, 0.05);
        return this.gauss(0, 0.09);
    },
    // the class his trait makes: 'gen' (generational, about +1.62), 'exc' (consistently excellent, about +0.98)
    // or null (everyone else, within about 0.1 of zero)
    formClass(p) {
        if (!p) return null;
        if (p.formTrait == null && typeof formBiasOf === 'function') formBiasOf(p);
        const t = p.formTrait || 0;
        return t >= 1.3 ? 'gen' : t >= 0.5 ? 'exc' : null;
    },

    makePlayer(club, { ability, age, position }) {
        const nat = getRegionForClub(club);
        age = age != null ? age : this.randSquadAge();
        position = position || this.randPos();
        ability = Math.max(1, Math.min(99, Math.round(ability)));
        const isYouth = age <= 22;
        const peakAge = this.peakAgeFor(position);
        const potential = isYouth ? this.youthPotential(age, ability) : Math.max(ability, ability + (age < peakAge ? 3 : 0));
        let wage = Math.round(this.wageFor(ability, club.reputation) * clubWageMult(club) / 10) * 10;
        wage = this.capYouthWage(wage, age, club.reputation, potential);
        return {
            id: this._id(),
            name: generateName(nat), nationality: nat, nationalityFlag: getNationalityFlag(nat),
            age, position, ability, potential, peakAge, declineAge: this.declineAgeFor(peakAge),
            peakAbility: ability,   // highest ability ever reached (tracked in weeklyTick; used by Best XI)
            formTrait: this.formTraitRoll(potential),
            clubId: club.id, clubTierAtJoin: club.tier,
            wage, sponsorIncome: this.sponsorBaseFor(ability),
            contractUntilSeason: GameState ? GameState.seasonStartYear + 1 + Math.floor(Rng.next() * 3) : 2027,
            squadRole: 'rotation',
            // representation
            agentId: null, wageCommission: 0, sponsorCommission: 0, repUntilSeason: null, repExpired: false,
            // status
            onLoanAt: null, loanUntilSeason: null, loanRole: null,
            transferListed: false, loanListed: false,
            injury: null, injuryHistory: [],
            birthWeek: 1 + Math.floor(Rng.next() * 52),
            retireAge: PlayerGen.retireAgeFor(position),
            retireDelays: 0, retiringThisSeason: false, archived: false, everClient: false,
            styleRole: (typeof Scouting !== 'undefined') ? Scouting.assignRole({ position }) : null,
            report: null, scoutQuality: null,
            morale: this.freshMorale(),
            // records  ── stats: { year: { stintKey: {clubId,loan,youth,comps:{compId:{apps,goals,assists,yellow,red,ratingSum}}} } }
            stats: {},
            trophies: [],                            // { year, compId, clubId }
            history: { ability: [], wage: [], fees: [] },  // populated for clients
            _dev: 0, _weekApps: 0
        };
    },

    assignRoles(squad) {
        squad.sort((a, b) => b.ability - a.ability);
        const n = squad.length;
        squad.forEach((p, i) => {
            const frac = i / n;
            let role = frac < 0.30 ? 'key' : frac < 0.55 ? 'starter' : frac < 0.78 ? 'rotation' : 'fringe';
            if (p.age <= 19 && p.ability < (squad[Math.floor(n * 0.6)]?.ability ?? 0)) role = 'youth';
            p.squadRole = role;
        });
        this._assignGkDepthChart(squad);   // goalkeepers use a strict depth chart, not the outfield fractions (D4)
    },
    // Only one keeper plays, so a club's GKs form a proper pecking order: the No.1 (Star Player if he's
    // clearly the club's level, else First Choice), a Back Up, and reserves. A Back Up close to the
    // required standard sometimes becomes the Cup Goalkeeper — he plays the domestic/European cup games.
    _assignGkDepthChart(squad) {
        const gks = squad.filter(p => p.position === 'GK').sort((a, b) => b.ability - a.ability);
        if (!gks.length) return;
        const club = (typeof Clubs !== 'undefined') ? Clubs.getClubById(gks[0].clubId || gks[0].onLoanAt) : null;
        const req = club ? club.reputation : (gks[0].ability - 2);   // ability a first-choice keeper needs here
        gks.forEach((p, i) => {
            p.cupKeeper = false;
            if (i === 0) p.squadRole = p.ability >= req + 2 ? 'key' : 'starter';                 // Star / First Choice
            else if (i === 1) {
                p.squadRole = 'rotation';                                                        // Back Up
                if (p.ability >= req - 4 && Rng.next() < 0.33) p.cupKeeper = true;                // ...or the Cup Goalkeeper
            } else p.squadRole = p.age <= 21 ? 'youth' : 'fringe';
        });
    },

    generatePool() {
        const players = [];
        Clubs.allClubs.forEach(club => {
            const size = this.squadSizeByTier(club.tier);
            const squad = [];
            for (let i = 0; i < size; i++) {
                const age = this.randSquadAge();
                let ability = this.gauss(club.reputation, 7);
                if (age < 24) ability -= (24 - age) * 1.1;
                const position = i < 2 ? 'GK' : this.randPos();
                squad.push(this.makePlayer(club, { ability, age, position }));
            }
            this.assignRoles(squad);
            players.push(...squad);
        });
        return players;
    },

    // how far a talent has typically progressed toward his ceiling at a given age
    ageFracFor(age) {
        const t = { 15: 0.72, 16: 0.76, 17: 0.81, 18: 0.86, 19: 0.90, 20: 0.93, 21: 0.96, 22: 0.98 };
        return t[age] != null ? t[age] : (age < 15 ? 0.68 : 0.99);
    },
    makeProspect(club, opts = {}) {
        const age = opts.age != null ? opts.age : 15 + Math.floor(Rng.next() * 4);
        const ability = opts.ability != null ? opts.ability : 3 + Math.floor(Rng.next() * 14);
        const p = this.makePlayer(club, { ability, age, position: opts.position });
        let pot;
        if (opts.potential != null) pot = opts.potential;
        else pot = ability + 3 + Math.floor(Math.abs(this.gauss(0, 13)));
        p.potential = Math.max(ability, Math.min(99, pot));   // potential never below current ability
        p.formTrait = this.prospectFormRoll(p.potential);    // (his real potential, see prospectFormRoll)
        p.squadRole = 'youth';
        p.sponsorIncome = 0;
        // a youth contract: well below a senior wage for his level, so a renewal or a promotion to the
        // first team is a real step up (it used to be paid like a senior player and then "renewed" lower)
        p.wage = Math.max(30, Math.round(p.wage * this.YOUTH_CONTRACT_SHARE / 10) * 10);
        p._youthDeal = true;
        if (opts.name) p.name = opts.name;
        return p;
    },

    lowerClubs() { const hc = (typeof GameState !== 'undefined' && GameState.homeCountry) || 'Netherlands'; const ls = Clubs.allClubs.filter(c => c.tier >= 3 && c.country === hc); return ls.length ? ls : Clubs.allClubs.filter(c => c.tier >= 3); },

    // The six young players a new agency knows through contacts, waiting in the Scouting tab from week 1.
    // Ability and potential are [lowest, highest], every value equally likely. Who is worth signing shows
    // in the potential, not in the ability the list is sorted by: the poorest talent can start highest.
    // A potential above 56 would not sign with a new agency (Agency.SIGN_CONCESSION, reputation 12).
    // The last card of the walkthrough says there are six (wt.outro): change the number there as well.
    CONTACTS: [
        { ability: [13, 18], potential: [50, 56], age: 16, position: 'CAM', kees: true },   // the big talent
        { ability: [16, 22], potential: [36, 45] },                                         // a solid one
        { ability: [10, 16], potential: [25, 36] },                                         // three long shots
        { ability: [10, 16], potential: [25, 36] },
        { ability: [10, 16], potential: [25, 36] },
        { ability: [10, 19], potential: [20, 24] },                                         // not worth it
    ],
    seedKnownProspects() {
        const hc = (typeof GameState !== 'undefined' && GameState.homeCountry) || 'Netherlands';
        const lower = this.lowerClubs();
        const pick = () => lower[Math.floor(Rng.next() * lower.length)];
        const within = ([lo, hi]) => lo + Math.floor(Rng.next() * (hi - lo + 1));
        this.CONTACTS.forEach(c => {
            const dutch = c.kees && hc === 'Netherlands';      // Kees Peters of TEC, in the Netherlands only
            const club = (dutch && Clubs.getClubById('tec')) || pick();
            const p = this.makeProspect(club, { name: dutch ? 'Kees Peters' : undefined, age: c.age, position: c.position, ability: within(c.ability), potential: within(c.potential) });
            p.knownToAgent = true; p.discoveredVia = 'contact';
            GameState.players.push(p);
        });
    }
};

// ============================================================
//  Development — playing time × challenge, age vs peak
// ============================================================
const PlayerDev = {
    youthBoost(age) { return age < 18 ? 1.85 : age < 21 ? 1.5 : age < 24 ? 1.25 : age < 26 ? 1.1 : 1.0; },

    // level of the environment the player currently competes in (the club he is ACTUALLY at — a loan
    // club counts, since that's where he trains and plays)
    envLevelFor(p) {
        if (isU21Loan(p)) return 34;                          // academy / youth level
        const c = Clubs.getClubById(effectiveClubId(p));
        return c ? c.reputation : 45;
    },
    // Challenge: being BELOW your club's level — better team-mates, tougher training and opponents —
    // accelerates growth; being clearly ABOVE it (dominating a weak side) slows it. Centred at 1.0 when
    // the club's reputation matches your ability. Clamped so this alone can never let sitting out beat
    // getting minutes (see envFactor / weeklyTick).
    challengeFactor(p) {
        const env = this.envLevelFor(p);
        return Math.max(0.65, Math.min(1.45, 1 + (env - p.ability) / 45));
    },
    // Facilities: a higher-reputation club simply develops players faster (better training setup),
    // regardless of the ability gap. Applies whether he plays or sits. ~1.0 around a solid pro club
    // (reputation ~60), down to 0.9 at the amateur end, up to 1.3 at the elite end.
    facilitiesFactor(p) {
        const env = this.envLevelFor(p);
        return Math.max(0.9, Math.min(1.3, 0.9 + Math.max(0, env - 45) / 150));
    },
    // The combined training-environment multiplier. Its range is deliberately bounded: the most a
    // benched week can reach (0.18 × envMax ≈ 0.34) stays below the least a playing week can reach
    // (1.0 × envMin ≈ 0.59), so PLAYING — even at a lower level — always develops a player more than
    // sitting, while a bench week at a big club still beats one at a small club.
    envFactor(p) {
        return this.challengeFactor(p) * this.facilitiesFactor(p);
    },

    // ---- decline (AGEING, top of this file) ----
    // his age itself: the same year of decline costs more at 38 than at 30
    ageFactor(age) {
        const A = AGEING;
        return Math.max(A.AGE_RANGE[0], Math.min(A.AGE_RANGE[1], 1 + (age - A.AGE_MID) * A.AGE_STEP));
    },
    // Everything that scales this week's decline, one number each, so a test or a tuning script can
    // read them apart. `perYear` is the bare rate for his position; the rest multiply it.
    declineFactors(p, appsThisWeek) {
        const A = AGEING, clamp = (v, r) => Math.max(r[0], Math.min(r[1], v));
        const f = { perYear: A.PER_YEAR[ageGroupOf(p.position)] };
        f.years = 1 + Math.max(0, p.age - declineAgeOf(p)) * A.YEARS_PAST;
        f.age = this.ageFactor(p.age);
        // playing keeps him sharp: a start counts in full, a substitute appearance half
        f.use = p.injury ? A.INJURED : A.SIT + (A.PLAY - A.SIT) * Math.max(0, Math.min(1, appsThisWeek || 0));
        f.morale = (p.morale && typeof moraleAvg === 'function') ? clamp(1 + (A.MORALE_MID - moraleAvg(p)) * A.MORALE_STEP, A.MORALE_RANGE) : 1;
        const st = (typeof seasonTotals === 'function') ? seasonTotals(p, GameState.seasonStartYear) : null;
        f.form = (st && st.apps >= A.FORM_MIN_APPS) ? clamp(1 - (st.avg - FORM_PIVOT) * A.FORM_STEP, A.FORM_RANGE) : 1;
        f.trait = (typeof traitMult === 'function') ? traitMult(p, 'declineSpeed') : 1;
        f.total = f.perYear * f.years * f.age * f.use * f.morale * f.form * f.trait;
        return f;
    },
    // turn what has built up in p._dev into whole points lost; returns how many
    _settleDecline(p) {
        let lost = 0;
        while (p._dev <= -1 && p.ability > 20) { p.ability -= 1; p._dev += 1; lost += 1; }
        return lost;
    },
    // A long injury leaves its mark on a player who has stopped growing (AGEING.SETBACK_*). Called
    // when he is fit again, with the weeks he was really out, so treatment that shortens the lay-off
    // shortens this too. Returns the whole points lost now; what is left over stays in p._dev and
    // brings his next point of decline forward. `entry` is the injury's row in INJURIES.
    injurySetback(p, entry, weeksOut) {
        const A = AGEING;
        if (!entry || !(weeksOut >= A.SETBACK_MIN_WEEKS) || p.peakAge == null || p.age < p.peakAge) return 0;
        const perWeek = A.SETBACK_PER_WEEK[entry.category] || 0;
        if (!perWeek) return 0;
        const declining = p.age > declineAgeOf(p);
        p._dev = (p._dev || 0) - weeksOut * perWeek * this.ageFactor(p.age) * (declining ? 1 : A.SETBACK_PLATEAU);
        const lost = this._settleDecline(p);
        if (lost && p.agentId === 'me') recordAbilityPoint(p);
        return lost;
    },

    // appsThisWeek: number of matches played this week (0..~2)
    weeklyTick(p, appsThisWeek) {
        const year = GameState.seasonStartYear;
        if (p._devSeason !== year) { p._devSeason = year; p._devGained = 0; }
        const gap = p.potential - p.ability;
        let delta = 0;
        if (p.age < p.peakAge && gap > 0) {
            if (p.injury) return 0;                             // an injured player does not develop
            if ((p._devGained || 0) >= 11) return 0;            // season cap: at most ~11 points in a single season
            // playing time is the dominant driver; sitting out yields only light training gains
            const games = Math.min(appsThisWeek || 0, 2);
            const play = games > 0 ? games : 0.18;
            // room to grow: a big gap develops faster, tapering gently so the ceiling stays reachable
            const gapF = Math.max(0.15, Math.min(1.25, gap / 15));
            // each point gets harder near the top of the scale — EXCEPT for the ~20% of players who,
            // by luck of the draw, keep a flat curve and climb from 85→86 as readily as 65→66 (B3).
            if (p._fastDev == null) p._fastDev = Rng.next() < 0.20;
            const highEnd = p._fastDev ? 1 : Math.max(0.30, 1 - Math.pow(Math.max(0, p.ability - 50) / 50, 1.4));
            // form: a strong recent rating accelerates development, a poor run slows it
            let form = 1;
            const st = (typeof seasonTotals === 'function') ? seasonTotals(p, year) : null;
            // Pivot moved 6.9 -> 6.70 alongside the 0.20 cut to RATING_BASE. It has to: this reads
            // the season AVERAGE, so lowering every rating without moving the pivot would have
            // slowed development across the whole game by about 9% as a side effect.
            if (st && st.apps >= 4) form = Math.max(0.7, Math.min(1.6, 1 + (st.avg - FORM_PIVOT) * 0.45));
            // organic week-to-week randomness
            const rnd = 0.7 + Rng.next() * 0.6;
            const up = (typeof Upgrades !== 'undefined') ? Upgrades.devSpeedMult() : 1;
            const moraleMult = (typeof moraleDevMult === 'function') ? moraleDevMult(moraleAvg(p)) : 1;
            // training environment: being stretched by a stronger level and better facilities develops
            // a player faster; dominating a weak side at a small club develops him slower (see envFactor)
            const envF = this.envFactor(p);
            let pts = DEV_BASE * play * this.youthBoost(p.age) * gapF * highEnd * form * rnd * up * moraleMult * envF;
            pts = Math.min(pts, 0.40);                          // weekly ceiling: no single week causes a visible jump
            p._dev = (p._dev || 0) + pts;
            while (p._dev >= 1 && p.ability < p.potential && (p._devGained || 0) < 11) {
                p.ability += 1; p._dev -= 1; p._devGained = (p._devGained || 0) + 1; delta += 1;
            }
        } else if (p.age > declineAgeOf(p)) {
            // an injury does not pause this: an injured week is the costliest kind (AGEING.INJURED)
            p._dev = (p._dev || 0) - this.declineFactors(p, appsThisWeek).total / 45;
            delta -= this._settleDecline(p);
        }
        if (p.ability > (p.peakAbility || 0)) p.peakAbility = p.ability;   // remember his career-high ability
        if (delta !== 0 && p.agentId === 'me') recordAbilityPoint(p);
        return delta;
    }
};

// ---- helpers ----
// Assigned lazily so players from saves made before decline and peak were separated get one too.
function declineAgeOf(p) {
    if (p.declineAge == null) p.declineAge = PlayerGen.declineAgeFor(p.peakAge);
    return p.declineAge;
}
// How well a player performs relative to his ability: a permanent temperament plus a fresh draw
// every season, so the same player has good and bad campaigns instead of a flat career average.
// The reliable ones (see formTraitRoll) get a much narrower season draw — that's what makes them
// reliable. Both are stored, so a season's form doesn't re-roll mid-season.
//
// Note the spread: PlayerGen.gauss averages three uniforms, so its real standard deviation is a
// THIRD of the argument and it can never exceed it. 0.9 here means a typical season lands within
// ~0.3 of par and the ~5% tails are the genuinely great and genuinely wretched campaigns — which
// is what lets a player at his own club's level occasionally average 7.5 without it being routine.
// Form: a lasting temperament (formTrait) plus a swing drawn once per season.
//
// NOTE for anyone tempted to retune this: PlayerGen.gauss(mean, sd) is NOT a normal distribution.
// It is a bounded triangular draw (the mean of three uniforms), so its true standard deviation is
// sd/3 and it can never exceed +/-sd. gauss(0, 0.9) is therefore a season swing of SD 0.30, not
// 0.90 — about a third of what the name suggests. Read as a normal it looks like the dominant term
// in a season average; it is not, and narrowing it does very little to the big averages while
// quickly making a career year impossible (test_batch5 pins that one must stay possible).
//
// Re-rolling it a few times a season was tried, to give in-season runs of form. It needs a larger
// per-draw spread to keep the season-level spread intact, and that is fragile: any caller that
// does not advance GameState.week gets one oversized draw instead of several small ones, which is
// exactly what happened. Worth doing properly one day, with the draw keyed off appearances rather
// than the calendar.
function formBiasOf(p) {
    if (p.formTrait == null) p.formTrait = PlayerGen.formTraitRoll(p.potential);
    const year = GameState.seasonStartYear;
    if (p._formSeason !== year) {
        p._formSeason = year;
        p._formVal = PlayerGen.gauss(0, p.formTrait > 0.2 ? 0.30 : 0.9);
    }
    return p.formTrait + p._formVal;
}
// What his form adds to a match rating (League.playMatch and international matches). Kept apart from
// formBiasOf, which also sets his share of the goals and assists (formShare in js/league.js) and is untouched.
// The season's swing counts in full; his class trait only in part (FORM_RATING_SHARE). Since December 2026 the
// elite already rate higher through what they do: a bigger share of the goals and assists, and a lift for their
// team (League.FORM_IMPACT). With the whole trait on top as well, a consistently excellent player averaged over
// 8.0 in nearly every season at a top club, a generational one about 9 (Jens, 22 Dec 2026). Without it they
// rated barely above anyone else (+0.1 to +0.3). The share is highest for keepers and defenders, who score
// least, and lowest for forwards, whose goals already count. Measured over 40 Premier League seasons, five
// points above his club, against a normal player in the same spot: excellent +0.42 to +0.54, generational
// +0.68 to +0.89 (was +1.0 and +1.7); at a top club an excellent player averages 7.7-8.0, a generational one
// 8.0-8.4 (was 8.3-8.5 and 8.9-9.2). Goals and assists are unchanged.
const FORM_RATING_SHARE = { GK: 0.45, CB: 0.45, LB: 0.45, RB: 0.45, CDM: 0.40, CM: 0.40, CAM: 0.40, LW: 0.35, RW: 0.35, ST: 0.35 };
function formRatingOf(p) {
    const all = formBiasOf(p), t = p.formTrait || 0;   // (formBiasOf first: it draws his season's swing)
    return all - t + t * (FORM_RATING_SHARE[p.position] ?? 0.40);
}
// How far above (or below) the standard around him a player is, converted into rating. Being
// clearly better than your club is what earns big averages, and it bites quickly: five points
// of ability above your team-mates is already a real edge. Beyond about twelve the returns
// flatten — you can only dominate a league so hard — and being below the level costs you more
// gently than being above it pays, since the side is built to carry you.
function levelGapRating(gap) {
    if (gap <= 0) return gap * 0.045;
    return gap <= 12 ? gap * 0.0625 : 0.75 + (gap - 12) * 0.022;
}
function clubTierOf(p) { const c = Clubs.getClubById(p.clubId); return c ? c.tier : 4; }
function getRegionForClub(club) { return getRegionBasedNationality(club.country || 'Netherlands', club.region); }
function effectiveClubId(p) { return p.onLoanAt || p.clubId; }
// World model: only players the user can ever see or interact with are simulated individually
// (aging, development, injuries, match stats). Everyone else is a frozen background extra —
// club results come from the club's own reputation/seasonDelta, not from squad averages.
// Hidden injury proneness: a normal roll (mean 0, SD 3) kept to -10..+10, rolled the first time it is
// needed. The weekly injury chance is multiplied by 1 + x²/40 when prone (+5 → 1.63×, +10 → 3.5×) and
// divided by the same factor when robust (-5 → ÷1.63, -10 → ÷3.5), so the two sides mirror each other
// and the risk can never go negative. Shown only through Enhanced Insights (Potential tab).
function injuryProneness(p) {
    if (p.injProne == null) {
        // Box-Muller, written out so a stubbed or zero draw can never loop (gaussN retries on 0)
        const u = Math.max(1e-9, Rng.next()), v = Rng.next();
        p.injProne = Math.max(-10, Math.min(10, Math.round(Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * 3)));
    }
    return p.injProne;
}
function injuryProneMult(p) {
    // INJ.PRONE_DIV (js/simulation.js, loaded after this file); 40 when this file runs on its own
    const x = injuryProneness(p), f = 1 + x * x / ((typeof INJ !== 'undefined' && INJ.PRONE_DIV) || 40);
    return x >= 0 ? f : 1 / f;
}
function isSimRelevant(p) { return !p.archived && (p.agentId === 'me' || p.everClient === true || p.knownToAgent === true); }
// Which players are worth SAVING. Only the ones the user can ever see: current/ex clients, scouted
// prospects, and archived retirees (Client History). The anonymous background squads (~14k players,
// ~95% of the old save) are NOT saved — they're frozen and regenerable from each club's reputation,
// so they're rebuilt on load (League.regenerateBackgroundSquads), exactly as a fresh game or the V2
// migration already does. This is undetectable in play and shrinks the save from ~13 MB to <1 MB.
function isPersistedPlayer(p) { return p.agentId === 'me' || p.everClient === true || p.knownToAgent === true || p.archived === true || p.insightAd === true; }
function isU21Loan(p) { return typeof p.onLoanAt === 'string' && p.onLoanAt.indexOf('u21') === 0; }
// away on a REAL loan (another club): not with his own club's U21 or B team. A spell with the youth
// side isn't a classic loan, so it never blocks a transfer: he can be shopped, bid for, listed and sold.
function awayOnLoan(p) { return !!p.onLoanAt && !isU21Loan(p) && !(typeof isReserveClub === 'function' && isReserveClub(p.onLoanAt)); }
function u21ParentId(idOrPlayer) { const v = typeof idOrPlayer === 'string' ? idOrPlayer : idOrPlayer.onLoanAt; return (v && v.indexOf('u21') === 0) ? (v.split(':')[1] || null) : null; }

// career timeline x value (age, fractional within season)
function careerAge(p) { return Math.round((p.age + (GameState.week) / 52) * 100) / 100; }
// His career-high rating, which never goes down with age (Best XI, a scout's finds). peakAbility is
// kept in weeklyTick, but a player from a save older than that field got it only from his rating on
// that day, so his rating history (kept while he is your client) is read as well.
function peakAbilityOf(p) {
    if (!p) return 0;
    let best = Math.max(p.peakAbility || 0, p.ability || 0);
    const h = p.history && p.history.ability;
    if (h) for (let i = 0; i < h.length; i++) { const v = h[i] && h[i].value; if (v > best) best = v; }
    return best;
}
function recordAbilityPoint(p) {
    if (!p.history) p.history = { ability: [], wage: [], fees: [] };
    const t = GameState.absWeek(), arr = p.history.ability;
    if (arr.length && arr[arr.length - 1].t === t) arr[arr.length - 1].value = p.ability;
    else arr.push({ t, age: careerAge(p), value: p.ability });
    if (arr.length > 600) arr.shift();
}
function recordWagePoint(p) {
    if (!p.history) p.history = { ability: [], wage: [], fees: [] };
    const t = GameState.absWeek(), arr = p.history.wage;
    if (arr.length && arr[arr.length - 1].t === t) arr[arr.length - 1].value = p.wage;
    else arr.push({ t, age: careerAge(p), value: p.wage });
    if (arr.length > 200) arr.shift();
}

// ---- stat structure helpers ----
function isYouthComp(compId) { return (COMPETITIONS[compId] && COMPETITIONS[compId].youth) || compId === 'U21'; }
function stintKey(clubId, loan) { return clubId + (loan ? '#L' : ''); }

// blank competition record
function blankComp() { return { apps: 0, goals: 0, assists: 0, cs: 0, yellow: 0, red: 0, ratingSum: 0 }; }

// returns the comp bucket for (player, season, club, flags, comp), creating as needed
function statBucket(p, year, clubId, loan, youth, compId) {
    if (!p.stats[year]) p.stats[year] = {};
    const key = stintKey(clubId, loan);
    if (!p.stats[year][key]) p.stats[year][key] = { clubId, loan: !!loan, youth: !!youth, order: (GameState.seasonStartYear * 100 + GameState.week), comps: {} };
    const st = p.stats[year][key];
    if (!st.comps[compId]) st.comps[compId] = blankComp();
    return st.comps[compId];
}

function addComp(a, b) { a.apps += b.apps; a.goals += b.goals; a.assists += b.assists; a.cs += (b.cs||0); a.yellow += b.yellow; a.red += b.red; a.ratingSum += b.ratingSum; return a; }

// season stints (array of {clubId, loan, youth, comps, totals})
function seasonStints(p, year) {
    const s = (p.stats && p.stats[year]) || {};
    return Object.values(s).map(st => {
        const totals = blankComp();
        Object.values(st.comps).forEach(c => addComp(totals, c));
        totals.avg = totals.apps ? totals.ratingSum / totals.apps : 0;
        return { clubId: st.clubId, loan: st.loan, youth: st.youth, order: st.order || 0, comps: st.comps, totals };
    }).sort((a, b) => a.order - b.order);
}

// season totals (senior only by default; youth stints excluded)
function seasonTotals(p, year, includeYouth = false) {
    const t = blankComp();
    seasonStints(p, year).forEach(st => { if (includeYouth || !st.youth) addComp(t, st.totals); });
    t.avg = t.apps ? t.ratingSum / t.apps : 0;
    return t;
}

// career aggregation grouped by club or by competition
function careerByClub(p) {
    const map = {};
    Object.keys(p.stats || {}).forEach(y => seasonStints(p, +y).forEach(st => {
        const k = st.clubId;
        if (!map[k]) map[k] = { clubId: st.clubId, loanEver: false, youth: st.youth, agg: blankComp() };
        if (st.loan) map[k].loanEver = true;
        addComp(map[k].agg, st.totals);
    }));
    Object.values(map).forEach(m => m.agg.avg = m.agg.apps ? m.agg.ratingSum / m.agg.apps : 0);
    return Object.values(map);
}
function careerByComp(p) {
    const map = {};
    Object.keys(p.stats || {}).forEach(y => seasonStints(p, +y).forEach(st => {
        Object.entries(st.comps).forEach(([cid, c]) => {
            if (!map[cid]) map[cid] = { compId: cid, youth: isYouthComp(cid), agg: blankComp() };
            addComp(map[cid].agg, c);
        });
    }));
    Object.values(map).forEach(m => m.agg.avg = m.agg.apps ? m.agg.ratingSum / m.agg.apps : 0);
    return Object.values(map);
}
// senior LEAGUE-only aggregation (excludes cups and youth) — used for Client History
function _isLeagueComp(cid) { return typeof COMPETITIONS !== 'undefined' && (COMPETITIONS[cid] || COMPETITIONS[(cid + '').toUpperCase()]) && (COMPETITIONS[cid] || COMPETITIONS[(cid + '').toUpperCase()]).type === 'league'; }
function careerLeagueTotal(p) {
    const t = blankComp();
    Object.keys(p.stats || {}).forEach(y => {
        seasonStints(p, +y).forEach(st => {
            if (st.youth) return;
            Object.entries(st.comps).forEach(([cid, c]) => { if (_isLeagueComp(cid)) addComp(t, c); });
        });
    });
    t.avg = t.apps ? t.ratingSum / t.apps : 0;
    return t;
}
function seasonsActiveLeague(p) {
    let n = 0;
    Object.keys(p.stats || {}).forEach(y => {
        let has = false;
        seasonStints(p, +y).forEach(st => { if (st.youth) return; Object.entries(st.comps).forEach(([cid, c]) => { if (_isLeagueComp(cid) && (c.apps || 0) > 0) has = true; }); });
        if (has) n++;
    });
    return n;
}
function careerTotal(p, includeYouth = false) {
    const t = blankComp();
    Object.keys(p.stats || {}).forEach(y => { const s = seasonTotals(p, +y, includeYouth); addComp(t, s); });
    t.avg = t.apps ? t.ratingSum / t.apps : 0;
    return t;
}
