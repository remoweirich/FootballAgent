// ============================================================
//  Scout system
//  Hire a scout for a weekly salary, then ASSIGN him to a region
//  (one-off fee; better regions cost more). Only assigned scouts
//  produce reports. Better scouts find better, more talents.
// ============================================================
const FIRST_NAMES_SCOUT = ['Sem', 'Teun', 'Esmee', 'Lieke', 'Emma', 'Stijn', 'Patrick', 'Hans', 'Piet', 'Wim', 'Cor', 'Jan', 'Ruud', 'Theo', 'Frank', 'Gerard', 'Sjaak', 'Henk', 'Bas', 'Marcel', 'Ronald'];
const LAST_NAMES_SCOUT = ['Visser', 'Bakker', 'de Wit', 'Janssen', 'Smit', 'Vermeer', 'Kuiper', 'Blom', 'Dekker', 'Hofman', 'Mulder', 'Kok'];
const SCOUT_NAMES = {
    Netherlands: { first: FIRST_NAMES_SCOUT, last: LAST_NAMES_SCOUT },
    England: {
        first: ['James', 'Jack', 'Harry', 'George', 'Oliver', 'Thomas', 'William', 'Charlie', 'Daniel', 'Joseph', 'Samuel', 'Lewis', 'Ryan', 'Liam', 'Nathan', 'Scott', 'Wayne', 'Gary', 'Paul', 'Steve', 'Mark', 'Lee', 'Ian', 'Phil', 'Dean', 'Craig', 'Darren', 'Neil', 'Alan', 'Terry', 'Gemma', 'Anne', 'Patros', 'Hannah', 'Patty', 'Mo'],
        last: ['Smith', 'Jones', 'Taylor', 'Brown', 'Williams', 'Wilson', 'Johnson', 'Davies', 'Robinson', 'Wright', 'Thompson', 'Evans', 'Walker', 'White', 'Roberts', 'Green', 'Hall', 'Wood', 'Harris', 'Clarke', 'Jackson', 'Turner', 'Hill', 'Cooper', 'Ward', 'Morris', 'Moore', 'King', 'Baker', 'Morgan']
    },
    Germany: {
        first: ['Maria', 'Emma', 'Sophia', 'Martina', 'Lukas', 'Kristof', 'Mahmoud','Michael', 'Thomas', 'Andreas', 'Stefan', 'Klaus', 'Jürgen', 'Wolfgang', 'Dieter', 'Uwe', 'Matthias', 'Frank', 'Markus', 'Christian', 'Sebastian', 'Lukas', 'Felix', 'Jonas', 'Tobias', 'Sven', 'Dirk', 'Bernd', 'Rainer', 'Horst', 'Günter', 'Helmut', 'Manfred', 'Rolf', 'Jörg', 'Kai', 'Oliver'],
        last: ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann', 'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Hartmann', 'Lange', 'Werner', 'Krause', 'Lehmann', 'Köhler', 'Herrmann', 'Kaiser']
    },
    Spain: {
        first: ['Alexia', 'Salma', 'Maricarla', 'Antonio', 'Manuel', 'José', 'Francisco', 'David', 'Juan', 'Javier', 'Daniel', 'Carlos', 'Miguel', 'Alejandro', 'Rafael', 'Pablo', 'Sergio', 'Fernando', 'Jorge', 'Alberto', 'Luis', 'Álvaro', 'Adrián', 'Diego', 'Rubén', 'Óscar', 'Raúl', 'Iván', 'Pedro', 'Andrés', 'Ángel', 'Marcos', 'Gonzalo'],
        last: ['García', 'Rodríguez', 'González', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Martín', 'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Álvarez', 'Romero', 'Alonso', 'Gutiérrez', 'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Serrano', 'Molina', 'Blanco', 'Castro', 'Ortega']
    },
    Switzerland: {
        first: ['Julia', 'Joelle', 'Andrea', 'Betty','Lukas', 'Simon', 'Fabian', 'Marco', 'Jonas', 'Sandro', 'Manuel', 'Adrian', 'Reto', 'Beat', 'Urs', 'Christian', 'Thomas', 'Daniel', 'Stefan', 'Martin', 'Jean', 'Pierre', 'Luc', 'Mathieu', 'Guillaume', 'Bastien', 'Alessandro', 'Diego', 'Francesco', 'Pietro', 'Andreas', 'Florian', 'Patrick', 'Hans'],
        last: ['Müller', 'Meier', 'Schmid', 'Keller', 'Weber', 'Huber', 'Steiner', 'Fischer', 'Gerber', 'Brunner', 'Baumann', 'Moser', 'Zimmermann', 'Frei', 'Widmer', 'Graf', 'Favre', 'Dubois', 'Girard', 'Richard', 'Bernasconi', 'Bianchi', 'Fontana', 'Ferrari', 'Rossi', 'Sutter', 'Studer', 'Wyss', 'Egli', 'Vogel']
    },
    Italy: {
        first: ['Maria', 'Giulia', 'Patricia','Alessandro', 'Andrea', 'Marco', 'Francesco', 'Giuseppe', 'Antonio', 'Giovanni', 'Roberto', 'Stefano', 'Paolo', 'Fabio', 'Luca', 'Matteo', 'Lorenzo', 'Davide', 'Simone', 'Riccardo', 'Massimo', 'Claudio', 'Sergio', 'Maurizio', 'Gianluca', 'Vincenzo', 'Salvatore', 'Domenico', 'Michele', 'Bruno', 'Franco', 'Carlo', 'Enrico'],
        last: ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana', 'Santoro', 'Mariani', 'Rinaldi', 'Caruso', 'Ferrara', 'Galli', 'Martini', 'Leone']
    },
    France: {
        first: ['Juliette', 'Marie', 'René', 'Jean', 'Pierre', 'Michel', 'Philippe', 'Alain', 'Nicolas', 'Christophe', 'Laurent', 'Olivier', 'Thierry', 'David', 'Julien', 'Sébastien', 'Stéphane', 'Pascal', 'Frédéric', 'Antoine', 'Guillaume', 'Maxime', 'Alexandre', 'Romain', 'Vincent', 'Bernard', 'Patrick', 'Gérard', 'Didier', 'Franck', 'Bruno', 'Yannick', 'Florian'],
        last: ['Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau', 'Simon', 'Laurent', 'Lefebvre', 'Michel', 'Garcia', 'David', 'Bertrand', 'Roux', 'Vincent', 'Fournier', 'Morel', 'Girard', 'André', 'Lefèvre', 'Mercier', 'Dupont', 'Lambert', 'Bonnet', 'Rousseau', 'Blanc']
    },
    Portugal: {
        first: ['Maria', 'Ana', 'Isabel', 'João', 'Francisco', 'Miguel', 'Gonçalo', 'Tomás', 'Rodrigo', 'Pedro', 'Tiago', 'Diogo', 'Rafael', 'André', 'Daniel', 'Bruno', 'Nuno', 'Hugo', 'Rui', 'Ricardo', 'Fábio', 'Sérgio', 'Vítor', 'Luís', 'Paulo', 'Carlos', 'José', 'António', 'Manuel', 'Jorge', 'Filipe', 'Nélson', 'Márcio'],
        last: ['Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins', 'Sousa', 'Fernandes', 'Gonçalves', 'Gomes', 'Lopes', 'Marques', 'Alves', 'Almeida', 'Ribeiro', 'Pinto', 'Carvalho', 'Teixeira', 'Moreira', 'Correia', 'Mendes', 'Nunes', 'Soares', 'Vieira', 'Monteiro', 'Cardoso', 'Rocha', 'Neves']
    },
    Belgium: {
        first: ['Emma', 'Anna', 'Sophie', 'Lucas', 'Louis', 'Nathan', 'Thomas', 'Wout', 'Arthur', 'Jules', 'Victor', 'Jan', 'Kevin', 'Thibaut', 'Maxime', 'Simon', 'Robbe', 'Seppe', 'Dries', 'Bram', 'Sander', 'Ruben', 'Bart', 'Koen', 'Tom', 'Nicolas', 'Antoine', 'Guillaume', 'Florian', 'Mathieu', 'Julien', 'Cédric', 'Michel'],
        last: ['Peeters', 'Janssens', 'Maes', 'Jacobs', 'Willems', 'Mertens', 'Claes', 'Goossens', 'Wouters', 'De Smet', 'Dubois', 'Lambert', 'Dupont', 'Martin', 'Simon', 'Van Damme', 'De Clercq', 'Vermeulen', 'Segers', 'Hermans', 'Michiels', 'Aerts', 'Verstraeten', 'Van Hecke', 'Leroy', 'Renard', 'Lejeune', 'Thys', 'Coppens', 'De Backer']
    }
};

const Scouts = {
    // I18n when it is loaded, the English text otherwise, so the headless engine tests still read.
    _t(key, vars, en) {
        if (typeof I18n !== 'undefined' && I18n.t) return I18n.t(key, vars);
        return String(en).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? vars[k] : m));
    },

    scoutName() {
        const hc = (typeof GameState !== 'undefined' && GameState.homeCountry) || 'Netherlands';
        // A created country supplies its own scouts (Customize > Add names). Without this the
        // market falls back to the Dutch pool, so an Austrian agency hires Sem Visser and Piet Bakker.
        const made = (typeof WorldExt !== 'undefined' && WorldExt.created && WorldExt.created[hc]);
        const own = made && made.names && made.names.scouts;
        if (own && own.length) return own[Math.floor(Rng.next() * own.length)];
        // no scout list given: build one from the country's own player-name pools rather than
        // reaching for another country's scouts
        const pool = made && made.names;
        if (pool && (pool.first || []).length && (pool.last || []).length)
            return pool.first[Math.floor(Rng.next() * pool.first.length)] + ' ' +
                pool.last[Math.floor(Rng.next() * pool.last.length)];
        const set = SCOUT_NAMES[hc] || SCOUT_NAMES.Netherlands;
        return set.first[Math.floor(Rng.next() * set.first.length)] + ' ' +
            set.last[Math.floor(Rng.next() * set.last.length)];
    },
    _clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); },
    // UI.euro is currency-aware (UI.cur() + the converted amount), so the symbol must come from
    // it rather than being baked into the string. UI is a mobile-layer global and the headless
    // engine harnesses do not all define it, hence the fallback.
    _money(n) { return (typeof UI !== 'undefined' && UI.euro) ? UI.euro(n) : '€' + n; },

    // weekly salary grows steeply with quality (~€3.3k at 70, €6.2k at 80, €10.7k at 90, €16.6k at 99)
    salaryFor(q) { return Math.round(17400 * Math.pow(Math.max(0, q) / 100, 4.63) / 10) * 10; },
    _q(mean, sd) { return Math.max(3, Math.min(99, Math.round(PlayerGen.gauss(mean, sd)))); },

    // What you can attract depends on agency reputation. Three suggestions, scaled to your standing,
    // never below quality 15, with the occasional stand-out available — a genuine 99 is rare but possible.
    _clampQ(q) { return Math.max(15, Math.min(99, Math.round(q))); },
    titleFor(q) { return q >= 70 ? 'Chief scout' : q >= 52 ? 'Senior scout' : q >= 34 ? 'Lead scout' : q >= 22 ? 'Regional scout' : 'Local talent spotter'; },
    catalogue() {
        const rep = GameState.agency.reputation;
        const base = Math.max(18, rep);
        // Three suggestions scaled to your standing. Recalibrated (B4) so you DON'T max out at quality 99
        // long before the reputation cap: at ~85 rep the best on offer is mid-80s, and genuine 95–99
        // scouts stay rare and only turn up as you approach the top of the reputation ladder.
        const q1 = this._clampQ(PlayerGen.gauss(base * 0.70, 4));
        const q2 = this._clampQ(PlayerGen.gauss(base * 0.86, 4));
        const q3 = Rng.next() < 0.22 ? this._clampQ(PlayerGen.gauss(base * 1.0, 5))   // occasional stand-out
            : this._clampQ(PlayerGen.gauss(base * 0.92, 4));
        return [q1, q2, q3].map(q => this.makeOffer(this.titleFor(q), q));
    },
    // ---- contract terms ----
    // A longer minimum contract buys a lower weekly wage. The 1-year deal is the baseline — it is
    // the wage the hiring market advertises — and every other term bends off it.
    CONTRACT_TERMS: [
        { weeks: 13, key: '3m', mult: 1.30 },
        { weeks: 26, key: '6m', mult: 1.15 },
        { weeks: 52, key: '1y', mult: 1.00 },   // the advertised price
        { weeks: 78, key: '18m', mult: 0.95 },
        { weeks: 104, key: '2y', mult: 0.88 },
        { weeks: 156, key: '3y', mult: 0.80 },
    ],
    DEFAULT_TERM: 52,
    termFor(weeks) { return this.CONTRACT_TERMS.find(t => t.weeks === weeks) || null; },

    // Each offer gets ONE negotiating stance, which bends the whole ladder, plus a little per-term
    // jitter. Bending a single monotone ladder keeps the order intact — a harder bargainer discounts
    // less at every length rather than randomly inverting two of them — so a longer deal is never
    // dearer per week. The clamp at the end is a belt-and-braces guard on the jitter.
    //
    // Rolled ONCE here and stored on the offer. Rolling at render time would reshuffle every price
    // each time the sheet repainted.
    _quoteLadder(weeklyCost, stance, jitter) {
        const out = {};
        let prev = Infinity;
        for (const t of this.CONTRACT_TERMS) {
            let mult = t.mult;
            if (t.weeks !== this.DEFAULT_TERM) {        // the 1-year quote IS the advertised wage
                mult += (t.mult - 1) * 0.25 * stance;   // stance -1..1: how steeply he discounts
                mult += jitter ? (Rng.next() - 0.5) * 0.02 : 0;
            }
            let w = Math.round(weeklyCost * mult / 10) * 10;
            if (t.weeks !== this.DEFAULT_TERM) w = Math.min(w, prev);   // never dearer than a shorter deal
            out[t.weeks] = Math.max(0, w);
            prev = out[t.weeks];
        }
        return out;
    },
    // An offer restored from a save (ag.scoutMarket is persisted) or hardcoded by the walkthrough
    // has no quotes. Filled deterministically — drawing from Rng at render time would desync the
    // seeded world from one repaint to the next.
    _ensureOffer(o) {
        if (!o) return o;
        if (!o.quotes) o.quotes = this._quoteLadder(o.weeklyCost, 0, false);
        // age likewise has to be filled without touching Rng, so it comes from the un-noised
        // centre of the curve, and the birth week from the offer's own id
        if (o.age == null) o.age = this._clamp(Math.round(34 + (this._clamp(o.quality, 15, 99) - 15) / 84 * 14), this.MIN_HIRE_AGE, this.MAX_HIRE_AGE);
        if (o.birthWeek == null) {
            let h = 0;
            for (const ch of String(o.id || o.name || 'x')) h = (h * 31 + ch.charCodeAt(0)) % 52;
            o.birthWeek = 1 + h;
        }
        return o;
    },
    quoteFor(offer, weeks) {
        this._ensureOffer(offer);
        return offer.quotes[weeks] != null ? offer.quotes[weeks] : offer.weeklyCost;
    },

    // ---- age ----
    MIN_HIRE_AGE: 25,
    MAX_HIRE_AGE: 60,
    // Age is loosely tied to standing: the centre climbs from 34 at the bottom of the market to 48
    // at the top, so most elite scouts read as experienced. gaussN is the TRUE normal (PlayerGen.gauss
    // is hard-bounded at ±sd and would make a young star mathematically impossible) — the tails are
    // the point, because a 26-year-old chief scout should be rare rather than unheard of.
    _offerAge(quality) {
        const centre = 34 + (this._clamp(quality, 15, 99) - 15) / 84 * 14;
        return this._clamp(Math.round(PlayerGen.gaussN(centre, 8.5)), this.MIN_HIRE_AGE, this.MAX_HIRE_AGE);
    },

    // What a year does to him, by the age he is turning. Growth stops at 55, decline starts at 65,
    // and the decade between is a plateau.
    GROWTH_CAP: 15,      // total gain above the ability he was hired at
    QUALITY_FLOOR: 5,
    RETIRE_AGE: 85,
    yearlyDelta(age) {
        if (age < 35) return 2;
        if (age < 55) return 1;
        if (age < 65) return 0;
        if (age < 70) return -1;
        if (age < 80) return -2;
        return -3;
    },

    makeOffer(title, quality) {
        const weeklyCost = Math.round(this.salaryFor(quality) * (0.85 + Rng.next() * 0.30) / 10) * 10;
        const stance = (Rng.next() - 0.5) * 2;
        return {
            id: 's_' + Rng.next().toString(36).slice(2, 8),
            name: this.scoutName(), title,
            quality, weeklyCost, region: null, maxTalentAge: 22,
            age: this._offerAge(quality),
            birthWeek: 1 + Math.floor(Rng.next() * 52),
            quotes: this._quoteLadder(weeklyCost, stance, true)
        };
    },

    // ---- a signed scout's remaining minimum term ----
    // Expiry does NOT end the job: he keeps working at the same wage, he just no longer costs
    // anything to let go. A scout with no contractUntil at all (an old save) counts as expired.
    contractWeeksLeft(s) {
        if (!s || s.contractUntil == null) return 0;
        return Math.max(0, s.contractUntil - GameState.absWeek());
    },
    terminationFee(s) { return this.contractWeeksLeft(s) * ((s && s.weeklyCost) || 0); },
    setMaxAge(scoutId, age) {
        const s = GameState.agency.scouts.find(x => x.id === scoutId);
        if (s) s.maxTalentAge = Math.max(15, Math.min(22, Math.round(age)));
        return s ? s.maxTalentAge : null;
    },

    // fixed per-report cost per region (from clubs_by_region.xlsx, row 13). Scout discount still applies.
    REGION_REPORT_COST: {
        // Netherlands
        'noord': 1240, 'oost': 2070, 'noord-holland': 3560, 'middelland': 600, 'zuid': 3830, 'zuid-holland': 1960,
        // England
        'greater-london': 4000, 'north-west': 2910, 'south-east': 970, 'west-midlands': 2320, 'north-east': 2100, 'yorkshire': 1180, 'east-midlands': 1030, 'south-west': 1150, 'east-england': 600,
        // Germany
        'bayern': 2690, 'nordosten': 700, 'ostdeutschland': 2900, 'nrw': 3170, 'sudwesten': 3040, 'hessen-niedersachsen': 2220, 'norddeutschland': 1020,
        // Spain
        'sur de españa': 600, 'españa central': 2790, 'noreste de españa': 4000, 'noroeste de españa': 1140, 'nor de españa': 1130, 'islas': 1530,
        // Switzerland
        'westschweiz': 500, 'vaud': 2320, 'genève': 2780, 'nordwestschweiz': 3050, 'nordostschweiz': 2190, 'ostschweiz': 2780, 'innerschweiz': 600, 'bern': 3750, 'ticinovalais': 1910,
        // Italy
        'nordovest italia': 4000, 'nordest italia': 2310, 'italia centrale': 1450, 'sud italia': 600, 'isole': 1120,
        // France
        'N-O France': 2620, 'N-E France': 2370, 'centre France': 2960, 'S-O France': 1340, 'S-E France': 1910, 'Îles': 600,
        // Portugal
        'Noroeste': 3550, 'Norte': 2330, 'Centro': 850, 'Lisbon': 3750, 'Sul': 600, 'Ilhas': 1770,
        // Belgium
        'N-W Belgium': 2400, 'Noord België': 1850, 'N-E Belgium': 2120, 'brussels': 3850, 'S-O Belgique': 610, 'S-E Belgique': 1370
    },
    // cost charged PER report for a region (fixed price, then scout discount applied)
    regionReportCost(regionId) {
        const base = this.REGION_REPORT_COST[regionId] != null ? this.REGION_REPORT_COST[regionId] : 600;
        const disc = (typeof Upgrades !== 'undefined') ? Upgrades.scoutDiscount() : 0;
        return Math.round((base * (1 - disc)) / 10) * 10;
    },
    // the dearest home region sets the baseline for international travel costs
    homeRegionMaxCost() {
        const hc = (typeof GameState !== 'undefined' && GameState.homeCountry) || 'Netherlands';
        return Math.max(...regionsForCountry(hc).map(r => this.regionReportCost(r.id)));
    },
    // fixed per-report cost of scouting each foreign league (from clubs_by_region.xlsx, "Clubs by
    // Division" sheet, row 13). Absolute figures — international scouting no longer scales off the
    // player's home country. Scout discount still applies (see intlLeagueCost).
    INTL_LEAGUE_COST: {
        // Netherlands
        ERE: 7880, EED: 4830, TWD: 3100, DRD: 1320,
        // England
        PREM: 20000, CHAMP: 9220, LEAGUE1: 4900, LEAGUE2: 2250, Natleague: 1840,
        // Germany
        BUNDES: 18550, '2BUNDES': 9620, '3LIGA': 4840, REGIONAL1: 2090, REGIONAL2: 1770, REGIONAL3: 1110,
        // Spain
        LaLiga: 18470, LaLiga2: 9070, PrimeraSup: 4610, PrimeraInf: 2020, Segunda: 1680,
        // Switzerland
        SuperLeagueCH: 6000, ChallengeLeague: 3000, PromotionLeague: 1500, '1.LigaCH': 750, '2.LigaCH': 600,
        // Italy
        SerieA: 16830, SerieB: 8730, SerieC: 4640, SerieD: 1940,
        // Portugal
        LigaPortugal: 7880, LigaPortugal2: 3760, Liga3: 2250, Liga4: 920,
        // France
        Ligue1: 17340, Ligue2: 8400, Ligue3: 4560, Ligue4: 2000, Ligue5: 1640,
        // Belgium
        JupilerProLeague: 7340, ChallengerProLeague: 3530, BelgianDivision1: 2240, BelgianDivision2: 1020
    },
    // per-report cost of scouting a foreign league, as a multiple of the dearest home region — kept
    // only as a fallback for any division not listed in INTL_LEAGUE_COST above
    intlLeagueMult(div) {
        const m = { Natleague: 1.5, LEAGUE2: 2.5, LEAGUE1: 2.5, CHAMP: 3, PREM: 5, DRD: 1.5, TWD: 2.5, EED: 3, ERE: 5, REGIONAL3: 1.2, REGIONAL2: 1.5, REGIONAL1: 2, '3LIGA': 2.5, '2BUNDES': 3, BUNDES: 4.5, Segunda: 1.5, PrimeraInf: 2, PrimeraSup: 2.5, LaLiga2: 3, LaLiga: 4.8, '2.LigaCH': 1.1, '1.LigaCH': 1.4, PromotionLeague: 2.3, ChallengeLeague: 2.8, SuperLeagueCH: 4.8 };
        return m[div] || 2.5;
    },
    intlLeagueCost(div) {
        const disc = (typeof Upgrades !== 'undefined') ? Upgrades.scoutDiscount() : 0;
        const base = this.INTL_LEAGUE_COST[div] != null ? this.INTL_LEAGUE_COST[div]
            : Math.round(this.homeRegionMaxCost() * this.intlLeagueMult(div));   // fallback for any unlisted division
        return Math.round((base * (1 - disc)) / 10) * 10;
    },
    // a stronger league (higher average reputation/Elo) lets the SAME scout unearth better talents more often
    leagueQualityBonus(div) {
        const cs = Clubs.getClubsByDivision(div); if (!cs.length) return 0;
        const avg = cs.reduce((s, c) => s + c.reputation, 0) / cs.length;
        return Math.max(0, Math.round((avg - 40) * 0.45));
    },
    // a scout must be good enough to work a given foreign league: by tier 65/60/50/40/30
    minScoutQualityFor(division) {
        const tier = ((Clubs.getClubsByDivision(division)[0] || {}).tier) || 3;
        return ({ 1: 65, 2: 60, 3: 50, 4: 40, 5: 30, 6: 25 })[tier] || 50;
    },
    // foreign countries you may scout in (everything except your home country)
    intlCountries() {
        const hc = (typeof GameState !== 'undefined' && GameState.homeCountry) || 'Netherlands';
        return Object.keys(REGIONS_BY_COUNTRY).filter(c => c !== hc);
    },

    // the hiring market refreshes only every 2 weeks (not on every visit); a hired scout's
    // slot stays empty until the next refresh
    market() {
        const ag = GameState.agency;
        const now = GameState.absWeek();
        if (!ag.scoutMarket || ag.scoutMarketWeek == null || (now - ag.scoutMarketWeek) >= 2) {
            ag.scoutMarket = this.catalogue();
            ag.scoutMarketWeek = now;
        }
        // offers restored from a save, or planted by the walkthrough, predate the quote ladder
        (ag.scoutMarket || []).forEach(o => this._ensureOffer(o));
        return ag.scoutMarket;
    },
    // termWeeks is the negotiated MINIMUM contract: it sets the wage (a longer deal is cheaper per
    // week) and what you owe if you let him go early. Defaults to a year so older callers that
    // never negotiated still work.
    hire(offer, termWeeks) {
        const ag = GameState.agency;
        if (ag.scouts.find(s => s.id === offer.id)) return { ok: false, message: this._t('scouts.err.alreadyHired', null, 'That scout is already on your books.') };
        const max = Upgrades.maxScouts();
        if (ag.scouts.length >= max) return { ok: false, message: this._t('scouts.err.officeFull', { office: Upgrades.itemName(Upgrades.office()), max }, 'Your {office} only has room for {max} scout(s). Upgrade your office to hire more.') };
        const term = this.termFor(termWeeks) ? termWeeks : this.DEFAULT_TERM;
        const wage = this.quoteFor(offer, term);
        this._ensureOffer(offer);
        ag.scouts.push({
            id: offer.id, name: offer.name, title: offer.title,
            quality: offer.quality, weeklyCost: wage,
            // the baseline the +15 growth cap is measured from — not his current rating, which moves
            hireQuality: offer.quality,
            age: offer.age != null ? offer.age : this._offerAge(offer.quality),
            birthWeek: offer.birthWeek != null ? offer.birthWeek : (1 + Math.floor(Rng.next() * 52)),
            history: { ability: [{ t: GameState.absWeek(), value: offer.quality }] },
            finds: [],   // every player he finds for you (noteFind)
            contractWeeks: term, contractUntil: GameState.absWeek() + term,
            region: null, weeksUntilFind: this.nextFindDelay(offer.quality)
        });
        // remove him from the market; the freed slot refills at the next 2-week refresh
        if (ag.scoutMarket) ag.scoutMarket = ag.scoutMarket.filter(o => o.id !== offer.id);
        GameState.addLog(`Hired ${offer.name} (${offer.title}, quality ${offer.quality}) for €${wage}/wk on a ${term}-week minimum deal.`, 'scout');
        return { ok: true, message: this._t('scouts.ok.hired', { name: offer.name }, '{name} hired. Assign them to a region so they can start scouting.') };
    },

    assignRegion(scoutId, regionId) {
        const ag = GameState.agency;
        const s = ag.scouts.find(x => x.id === scoutId);
        if (!s) return { ok: false, message: this._t('scouts.err.unknown', null, 'Unknown scout.') };
        if (s.region === regionId && !s.league) return { ok: false, message: this._t('scouts.err.alreadyCovers', { name: s.name, region: regionName(regionId) }, '{name} already covers {region}.') };
        if (this.returning(s)) return this._returningErr(s);
        s.region = regionId; s.league = null; s.country = null;
        s.weeksUntilFind = this.nextFindDelay(s.quality);
        GameState.addLog(`${s.name} assigned to ${regionName(regionId)} (€${this.regionReportCost(regionId)}/report).`, 'scout');
        return { ok: true, message: this._t('scouts.ok.assignedRegion', { name: s.name, region: regionName(regionId), cost: this.regionReportCost(regionId), weeks: s.weeksUntilFind }, '{name} now scouts {region} (€{cost} per report). First report in ~{weeks} weeks.') };
    },
    assignLeague(scoutId, country, division) {
        const ag = GameState.agency;
        const s = ag.scouts.find(x => x.id === scoutId);
        if (!s) return { ok: false, message: this._t('scouts.err.unknown', null, 'Unknown scout.') };
        if (this.returning(s)) return this._returningErr(s);
        if (typeof Agency !== 'undefined' && Agency.intlSuspended && Agency.intlSuspended()) return { ok: false, message: this._t('scouts.err.intlSuspended', { weeks: Agency.intlSuspendWeeksLeft() }, 'International scouting is suspended for {weeks} more week(s) after an unpaid licence.') };
        if (typeof Agency !== 'undefined' && !Agency.hasIntlLicence()) return { ok: false, message: this._t('scouts.err.needLicence', null, 'You need a valid International Scouting Licence (buy it in the Agency tab).') };
        if (!this.intlCountries().includes(country)) return { ok: false, message: this._t('scouts.err.abroadOnly', null, 'You can only scout abroad.') };
        if (!(COUNTRY_DIVS[country] || []).includes(division)) return { ok: false, message: this._t('scouts.err.leagueNotInCountry', null, 'That league is not in the chosen country.') };
        const minQ = this.minScoutQualityFor(division);
        if (s.quality < minQ) {
            const nm0 = (COMPETITIONS[division] || {}).name || division;
            return { ok: false, message: this._t('scouts.err.qualityTooLow', { name: s.name, quality: s.quality, league: nm0, min: minQ }, "{name} (quality {quality}) isn't good enough to scout {league} — that league needs a scout of at least {min}.") };
        }
        s.league = division; s.country = country; s.region = null;
        s.weeksUntilFind = this.nextFindDelay(s.quality);
        const nm = (COMPETITIONS[division] || {}).name || division;
        GameState.addLog(`${s.name} sent abroad to scout ${nm} (${country}) — €${this.intlLeagueCost(division)}/report.`, 'scout');
        return { ok: true, message: this._t('scouts.ok.assignedLeague', { name: s.name, league: nm, country, cost: this.intlLeagueCost(division), weeks: s.weeksUntilFind }, '{name} now scouts {league} in {country} (€{cost} per report). First report in ~{weeks} weeks.') };
    },

    // Letting him go inside his minimum term costs the rest of the deal. Past it he is free to
    // release — he keeps working until you do. Refused rather than overdrawn when you cannot
    // cover it, matching how releasing a client already behaves (Agency.releasePlayer).
    release(scoutId) {
        const ag = GameState.agency;
        const idx = ag.scouts.findIndex(s => s.id === scoutId);
        if (idx < 0) return { ok: false, message: this._t('scouts.err.unknown', null, 'Unknown scout.') };
        const s = ag.scouts[idx];
        const fee = this.terminationFee(s);
        if (fee > 0 && ag.balance < fee)
            return { ok: false, message: this._t('scouts.err.cannotAffordPayoff', { name: s.name, amt: this._money(fee) }, "You cannot cover {name}'s {amt} pay-off.") };
        if (fee > 0) { ag.balance -= fee; GameState.addFinance('Release pay-outs', -fee); }
        ag.scouts.splice(idx, 1);
        GameState.addLog(fee > 0 ? `Released scout ${s.name} — €${fee} pay-off.` : `Released scout ${s.name}.`, 'scout');
        return fee > 0
            ? { ok: true, message: this._t('scouts.ok.releasedPaid', { name: s.name, amt: this._money(fee) }, '{name} released. You paid off {amt}.') }
            : { ok: true, message: this._t('scouts.ok.released', { name: s.name }, '{name} released.') };
    },
    // pull a scout off his region/league without releasing him — still on the payroll,
    // still worth the occasional stray domestic find (see tick()'s idle branch), just
    // not burning report fees until reassigned. Called back from abroad he first has to travel
    // home (Dec 2026): RECALL_ABROAD_WEEKS without reports, fees or stray finds, and no new
    // assignment until he is back (returnUntil; tick() sends the "back" mail).
    RECALL_ABROAD_WEEKS: 1,
    returning(s) { return !!(s && s.returnUntil != null && GameState.absWeek() < s.returnUntil); },
    _returningErr(s) { return { ok: false, message: this._t('scouts.err.returning', { name: s.name, country: s.returnFrom || '' }, '{name} is on the way back from {country} and can take a new assignment next week.') }; },
    setIdle(scoutId) {
        const ag = GameState.agency;
        const s = ag.scouts.find(x => x.id === scoutId);
        if (!s) return { ok: false, message: this._t('scouts.err.unknown', null, 'Unknown scout.') };
        if (!s.region && !s.league) return { ok: false, message: this._t('scouts.err.alreadyIdle', { name: s.name }, '{name} is already idle.') };
        const abroad = !!s.league, from = s.country || '';
        s.region = null; s.league = null; s.country = null;
        if (abroad) {
            s.returnUntil = GameState.absWeek() + this.RECALL_ABROAD_WEEKS; s.returnFrom = from;
            GameState.addLog(`${s.name} recalled from ${from}.`, 'scout');
            return { ok: true, returning: true, message: this._t('scouts.ok.recalledAbroad', { name: s.name, country: from }, '{name} is coming back from {country}. No more report fees; a new assignment is possible from next week.') };
        }
        GameState.addLog(`${s.name} set to idle.`, 'scout');
        return { ok: true, message: this._t('scouts.ok.idle', { name: s.name }, "{name} is idle — no more report fees until you reassign them, though they'll still turn up the occasional find on their own.") };
    },
    // Changing a running assignment (Dec 2026): the talent attributes (max age, position, minimum
    // level) and, abroad, the league within the same country. The region at home and the country
    // abroad stay until you recall him. Any change restarts his report clock: a new focus, a fresh start.
    // ch: { maxTalentAge, targetPos, targetTier, league } (leave a key out to keep it as it is).
    editAssignment(scoutId, ch) {
        const s = GameState.agency.scouts.find(x => x.id === scoutId);
        if (!s) return { ok: false, message: this._t('scouts.err.unknown', null, 'Unknown scout.') };
        if (!s.region && !s.league) return { ok: false, message: this._t('scouts.err.notAssigned', { name: s.name }, '{name} has no assignment to change.') };
        ch = ch || {};
        let changed = false;
        if (ch.league != null && ch.league !== s.league) {
            if (!s.league || !(COUNTRY_DIVS[s.country] || []).includes(ch.league))
                return { ok: false, message: this._t('scouts.err.recallToMove', { name: s.name }, 'To send {name} to another region or country, recall them first.') };
            const minQ = this.minScoutQualityFor(ch.league);
            if (s.quality < minQ) {
                const nm0 = (COMPETITIONS[ch.league] || {}).name || ch.league;
                return { ok: false, message: this._t('scouts.err.qualityTooLow', { name: s.name, quality: s.quality, league: nm0, min: minQ }, "{name} (quality {quality}) isn't good enough to scout {league} — that league needs a scout of at least {min}.") };
            }
            s.league = ch.league; changed = true;
        }
        if (ch.maxTalentAge != null && Math.round(ch.maxTalentAge) !== (s.maxTalentAge || 22)) { this.setMaxAge(scoutId, ch.maxTalentAge); changed = true; }
        if (ch.targetPos !== undefined && (ch.targetPos || null) !== (s.targetPos || null)) { this.setPos(scoutId, ch.targetPos); changed = true; }
        if (ch.targetTier !== undefined && ((ch.targetTier && ch.targetTier !== 'any') ? ch.targetTier : null) !== (s.targetTier || null)) { this.setTier(scoutId, ch.targetTier); changed = true; }
        if (!changed) return { ok: true, changed: false, weeks: s.weeksUntilFind, message: '' };
        s.weeksUntilFind = this.nextFindDelay(s.quality);
        GameState.addLog(`${s.name} has a new brief.`, 'scout');
        return { ok: true, changed: true, weeks: s.weeksUntilFind, message: this._t('scouts.ok.edited', { name: s.name, weeks: s.weeksUntilFind }, 'The new brief is with {name}. The next report is in ~{weeks} weeks.') };
    },

    // reports arrive every 6-7 weeks
    // The walkthrough promises her first report in three weeks, so during the tour the roll is
    // fixed — otherwise the toast on posting her and the "next report" line both contradict it.
    _demoDelay() { return (typeof GameState !== 'undefined' && GameState.demoMode) ? 3 : null; },
    nextFindDelay(quality = 50) {
        const demo = this._demoDelay();
        if (demo != null) return demo;
        return 6 + Math.floor(Rng.next() * 2) + (quality < 30 ? 3 : quality < 50 ? 1 : 0);
    },

    // scout quality -> the calibre of talent he can unearth: [minAbility, maxAbility, centrePotential, potentialCap]
    tierRanges(q) {
        if (q < 20) return [5, 20, 38, 60];
        if (q < 30) return [10, 25, 44, 65];
        if (q < 40) return [15, 30, 52, 70];
        if (q < 50) return [20, 35, 58, 75];
        if (q < 60) return [25, 45, 65, 85];
        if (q < 70) return [30, 55, 72, 95];
        if (q < 80) return [40, 65, 80, 99];
        if (q < 90) return [45, 70, 83, 99];
        return [50, 80, 85, 99];
    },
    // roll a talent's TRUE current ability + potential for a scout of quality q, given the prospect's age.
    rolledTalent(q, age) {
        const [loA, hiA, , cap] = this.tierRanges(q);   // band + ceiling; centre/spread computed continuously below
        // Potential scales continuously with scout quality — no more flat tiers where a 91 and a 99 scout
        // find identical talent. Centre climbs from ~38 (raw q15) to 90 for the very best (q99), and the
        // spread tightens from 8.5 down to 3.494 at the top, so an elite scout reliably centres on 90 and
        // only rarely (~0.5%) tops out at 99. Every step of quality means better AND more consistent finds.
        const qc = this._clamp(q, 15, 99);
        // Centre climbs continuously from ~38 (q15) up the base curve, then the elite tier (q90+) is
        // lifted to the tuned anchors — 90→86, 95→89, 99→90 (concave, so a 99-potential find stays a
        // ~0.5% rarity even for the very best scout). SD is floored at 3.494 across the elite tier.
        let centre;
        if (qc < 90) centre = 38 + (qc - 15) * 0.619;         // base curve (≈84.4 @ q90)
        else if (qc < 95) centre = 86 + (qc - 90) * 0.6;      // 86 @ q90 → 89 @ q95
        else centre = 89 + (qc - 95) * 0.25;                  // 89 @ q95 → 90 @ q99
        const sd = qc >= 90 ? 3.494 : 8.5 - (qc - 15) * 0.0596;   // 8.5 @ q15 → 3.494 across q90+
        let potential = Math.round(PlayerGen.gaussN(centre, sd));   // true normal: the tail must reach 99, just rarely
        potential = Math.max(Math.max(20, loA), Math.min(cap, potential));
        // spread current ability ACROSS the tier band [loA..hiA], driven by age + potential + genuine noise
        const ageN = Math.max(0, Math.min(1, (age - 15) / 7));                 // 15y→0 .. 22y→1
        const potN = Math.max(0, Math.min(1, (potential - loA) / Math.max(1, cap - loA)));
        let frac = 0.22 + ageN * 0.42 + potN * 0.22 + (Rng.next() - 0.5) * 0.42;
        frac = Math.max(0, Math.min(1, frac));
        let ability = Math.round(loA + frac * (hiA - loA));
        ability = Math.min(ability, potential);                                // never above his ceiling
        // very rare precocious teenager (only the best scouts ever see these, <0.5%)
        if (q >= 95 && age <= 18 && Rng.next() < 0.004) ability = Math.min(potential, hiA, ability + 8 + Math.floor(Rng.next() * 6));
        potential = Math.max(potential, ability);
        return { ability, potential };
    },

    // ---- scouting brief: a MINIMUM level, plus optional position and max age ----
    // Since Dec 2026 the level is a minimum (it was a band): `min` is the lowest potential he reports,
    // and anything better is welcome, so a top-division brief still turns up internationals. `pot` is
    // the band he aims his search at when his ordinary find falls short (see rolledTalentFiltered).
    // A 2nd-division step sits between the 3rd tier and the top division.
    TIERS: {
        any: { label: 'Any level' },
        dev: { min: 38, pot: [38, 54], label: '4th-tier prospect' },
        pro: { min: 55, pot: [55, 62], label: '3rd tier' },
        second: { min: 63, pot: [63, 69], label: '2nd-division talent' },
        top: { min: 70, pot: [70, 84], label: 'top-division talent' },
        elite: { min: 85, pot: [85, 95], label: 'international superstar' },
        legend: { min: 96, pot: [96, 99], label: 'Legend of the game' },   // the once-in-a-generation ceiling (>95)
    },
    // localized tier label ('tier.<key>'), falling back to the raw English label
    tierLabel(key) {
        const raw = (this.TIERS[key] && this.TIERS[key].label) || key;
        if (typeof I18n === 'undefined') return raw;
        const s = I18n.t('tier.' + key);
        return s === 'tier.' + key ? raw : s;
    },
    _tierReliability(q, tierKey) {
        const need = { dev: 15, pro: 35, second: 48, top: 60, elite: 82, legend: 95 }[tierKey] || 15;
        const cap = { dev: 0.95, pro: 0.9, second: 0.85, top: 0.8, elite: 0.6, legend: 0.12 }[tierKey] || 0.9;   // ceiling even for a 99 — a legend stays a rare hunt
        if (q >= need) return Math.min(cap, 0.5 + (q - need) / 100);
        return Math.max(0.04, cap * Math.pow(q / need, 2.5));                        // below the floor: rare
    },
    setPos(scoutId, pos) { const s = GameState.agency.scouts.find(x => x.id === scoutId); if (s) s.targetPos = pos || null; },
    setTier(scoutId, tier) { const s = GameState.agency.scouts.find(x => x.id === scoutId); if (s) s.targetTier = tier && tier !== 'any' ? tier : null; },

    // roll a talent honouring the scout's brief. A brief is a FILTER, not a bias: it never makes the
    // requested calibre more likely to exist. His ordinary find comes first, and at or above the
    // minimum it stands, however much better it is. When it falls short: a minimum AT OR BELOW his
    // own level is easy (he reliably turns someone up in the band above it, "scouting down"); one ABOVE
    // his level just filters his finds, so a "Legend of the game" brief only surfaces someone on the
    // rare occasion his ordinary roll genuinely lands that high. Returns { ability:null } for a report
    // that turned nobody matching up.
    rolledTalentFiltered(q, age, s) {
        const tier = s && s.targetTier && this.TIERS[s.targetTier] && this.TIERS[s.targetTier].pot ? this.TIERS[s.targetTier] : null;
        if (!tier) return this.rolledTalent(q, age);
        const [lo, hi] = tier.pot, min = tier.min != null ? tier.min : lo;
        const nat = this.rolledTalent(q, age);
        if (nat.potential >= min) return nat;
        const qc = this._clamp(q, 15, 99);
        const centre = qc < 90 ? 38 + (qc - 15) * 0.619 : qc < 95 ? 86 + (qc - 90) * 0.6 : 89 + (qc - 95) * 0.25;   // his natural potential centre
        if (lo <= centre) {
            // scouting AT or BELOW his level: he reliably supplies players in the band (a small miss
            // chance so a report isn't always full). This is what makes a 99 scout hunting 3rd-tier
            // talent turn up 2-4 every time.
            if (Rng.next() < 0.12) return { ability: null, potential: null };
            const qFrac = Math.max(0, Math.min(1, (q - 20) / 79));
            let potential = Math.round(lo + (hi - lo) * (0.30 + qFrac * 0.55) + PlayerGen.gauss(0, 4));
            potential = Math.max(lo, Math.min(hi, potential));
            const ageN = Math.max(0, Math.min(1, (age - 15) / 7));
            const ability = Math.max(5, Math.min(potential, Math.round(potential * (0.35 + ageN * 0.4) + PlayerGen.gauss(0, 4))));
            return { ability, potential };
        }
        // scouting ABOVE his level: no manufacturing. His ordinary find fell short of the minimum, so
        // nobody turns up: an out-of-reach brief very rarely surfaces anyone.
        return { ability: null, potential: null };
    },

    // place a found talent at a club IN the scout's region:
    // stronger talents lean to higher-reputation regional clubs, with exceptions
    pickRegionalClub(regionClubs, ability) {
        const sorted = [...regionClubs].sort((a, b) => b.reputation - a.reputation);
        const span = sorted.length;
        if (!span) return null;
        let idx = Math.round((1 - this._clamp(ability, 3, 75) / 75) * (span - 1));
        idx += Math.round(PlayerGen.gauss(0, span * 0.18));     // exceptions
        return sorted[this._clamp(idx, 0, span - 1)];
    },

    _prospectAge(maxAge) { const m = Math.max(15, Math.min(22, maxAge || 22)); return 15 + Math.floor(Math.pow(Rng.next(), 1.6) * (m - 15 + 1)); },

    // minScoutQualityFor gates TAKING a foreign assignment, but nothing re-checked it afterwards,
    // so a scout who declined with age kept working a league he could no longer be sent to. He is
    // not recalled — he just gets worse at it, doubly so, since the shortfall is subtracted before
    // the league's own quality bonus is added back. 0 whenever he is still up to the job.
    leagueShortfallPenalty(s) {
        if (!s || !s.league) return 0;
        return Math.max(0, this.minScoutQualityFor(s.league) - s.quality) * 2;
    },

    // ---- a year older ----
    // Ability moves on his birthday: up while he is young, flat through his fifties, down from 65,
    // and at 85 he retires. Total growth is capped at GROWTH_CAP above the rating he was hired at,
    // which is the real constraint — a scout hired at 25 tops out around 33 and then coasts.
    // Decline is deliberately NOT capped: a scout you keep to the end becomes useless, which is
    // what makes letting him go a decision. Wages never move with ability; he is paid what he
    // negotiated. Returns notes for the caller to mail.
    ageTick() {
        const ag = GameState.agency;
        if (!ag || !ag.scouts) return [];
        const week = GameState.week, now = GameState.absWeek(), notes = [];
        for (let i = ag.scouts.length - 1; i >= 0; i--) {
            const s = ag.scouts[i];
            if (!s || s.age == null || (s.birthWeek || 0) !== week) continue;
            s.age += 1;
            if (s.age >= this.RETIRE_AGE) {
                const where = s.league ? ((COMPETITIONS[s.league] || {}).name || s.league)
                    : s.region ? regionName(s.region) : null;
                ag.scouts.splice(i, 1);
                GameState.addLog(`${s.name} retired at ${s.age}.`, 'scout');
                notes.push({ kind: 'retired', name: s.name, age: s.age, where });
                continue;
            }
            const delta = this.yearlyDelta(s.age);
            if (!delta) continue;
            const base = s.hireQuality != null ? s.hireQuality : s.quality;
            const ceiling = base + this.GROWTH_CAP;
            const next = delta > 0
                ? Math.min(s.quality + delta, ceiling)        // the cap binds, not the band
                : Math.max(s.quality + delta, this.QUALITY_FLOOR);
            if (next === s.quality) continue;                 // already at his ceiling: nothing to record
            s.quality = next;
            if (!s.history) s.history = {};
            if (!s.history.ability) s.history.ability = [];
            s.history.ability.push({ t: now, value: s.quality });
        }
        return notes;
    },

    // called once per week from the simulation
    tick() {
        const ag = GameState.agency;
        const found = [];
        ag.scouts.forEach(s => {
            // called back from abroad: no reports and no stray finds until he is home, then a mail
            if (s.returnUntil != null) {
                if (GameState.absWeek() < s.returnUntil) return;
                const from = s.returnFrom || '';
                delete s.returnUntil; delete s.returnFrom;
                GameState.addMail({ kind: 'news', cat: 'general', subject: this._t('scouts.backSubj', { name: s.name }, '{name} is back'),
                    body: this._t('scouts.backBody', { name: s.name, country: from }, '{name} is back from {country} and ready for a new assignment.'), ttl: 3 });
                return;
            }
            if (!s.region && !s.league) {
                // an idle scout on the payroll still keeps his ear to the ground: 1-2 finds a season, anywhere in the home country
                if (Rng.next() < 0.03) {
                    const hc = GameState.homeCountry || 'Netherlands';
                    const homeClubs = Clubs.allClubs.filter(c => c.country === hc);
                    const club = homeClubs[Math.floor(Rng.next() * homeClubs.length)] || Clubs.allClubs[Math.floor(Rng.next() * Clubs.allClubs.length)];
                    const age = this._prospectAge(s.maxTalentAge);
                    const { ability, potential } = this.rolledTalent(s.quality, age);
                    const pr = PlayerGen.makeProspect(club, { ability, potential, age });
                    pr.knownToAgent = true; pr.discoveredVia = 'scout:' + s.name; pr.discoveredWeek = GameState.absWeek(); pr.scoutQuality = s.quality;
                    Scouting.generateReport(pr, s.quality);
                    GameState.players.push(pr);
                    this.noteFind(s, pr);
                    found.push({ scout: s.name, region: null, players: [pr], cost: 0, idle: true });
                }
                return;
            }
            s.weeksUntilFind -= 1;
            if (s.weeksUntilFind > 0) return;
            s.weeksUntilFind = this.nextFindDelay(s.quality);
            const f = this.findFor(s);
            if (f) found.push(f);
        });
        return found;
    },
    // One assigned scout's report: the region / league pool at his quality, paid for (as always) only
    // when it holds players. Used by the weekly tick and by an instant report (Prestige shop).
    findFor(s) {
        if (!s || (!s.region && !s.league)) return null;

        // domestic = region pool at scout quality; international = league pool, with a quality boost for stronger leagues
        const intl = !!s.league;
        const pool = intl ? Clubs.getClubsByDivision(s.league) : Clubs.getClubsByRegion(s.region);
        if (!pool.length) return null;
        const effQ = intl
            ? Math.min(99, Math.max(1, s.quality - this.leagueShortfallPenalty(s)) + this.leagueQualityBonus(s.league))
            : s.quality;
        const span = Math.max(0, Math.min(7, (s.maxTalentAge || 22) - 15));   // wider age window -> more to find
        const spanF = span / 7;                                              // 0 (only 15yo) .. 1 (15-22)
        let n = s.quality < 30 ? Math.floor(Rng.next() * 2)               // 0-1 (sometimes empty-handed)
            : s.quality < 50 ? 1 + Math.floor(Rng.next() * 2)            // 1-2
                : 2 + (Rng.next() < 0.5 ? 1 : 0);                        // 2-3
        if (n === 0 && Rng.next() < 0.25 + spanF * 0.5) n = 1;            // a broad search still tends to turn something up
        if (Rng.next() < spanF * 0.25) n += 1;                            // and occasionally one extra
        const batch = [];
        for (let i = 0; i < n; i++) {
            const age = this._prospectAge(s.maxTalentAge);
            // narrowing the brief (a specific position) turns up fewer players overall (B4)
            if (s.targetPos && Rng.next() < 0.35) continue;
            const { ability, potential } = this.rolledTalentFiltered(effQ, age, s);
            if (ability == null) continue;   // no player fitting the chosen tier turned up this time
            const club = this.pickRegionalClub(pool, ability);
            if (!club) continue;
            const prospect = PlayerGen.makeProspect(club, { ability, potential, age, position: s.targetPos || undefined });
            prospect.knownToAgent = true;
            prospect.discoveredVia = 'scout:' + s.name;
            prospect.discoveredWeek = GameState.absWeek();
            prospect.scoutQuality = s.quality;
            Scouting.generateReport(prospect, s.quality);
            GameState.players.push(prospect);
            this.noteFind(s, prospect);
            batch.push(prospect);
        }
        if (batch.length) {
            const cost = intl ? this.intlLeagueCost(s.league) : this.regionReportCost(s.region);
            GameState.agency.balance -= cost; GameState.addFinance('Scout reports', -cost);
            return { scout: s.name, region: s.region || null, league: s.league || null, country: s.country || null, players: batch, cost };
        } else {
            return { scout: s.name, region: s.region || null, league: s.league || null, country: s.country || null, players: [], cost: 0, none: true };   // report a blank trip
        }
    },
    // ---- Every player this scout has found for you (Scout card > History, under his rating). It lives
    // on the scout, so it goes when he does: released or retired, the list is gone. Each entry is a
    // snapshot of the find (id, name, position, nationality, age, rating, week), because the player can
    // later drop off your radar (cleared from your finds, or aged out unsigned) and leave the world.
    // At most FINDS_MAX, about 15 seasons of a busy scout. The oldest find you never signed drops off
    // first: the ones who became your clients are his record and stay (the card lists them first).
    FINDS_MAX: 300,
    noteFind(s, p) {
        if (!s || !p) return;
        const list = this.finds(s);   // (an older save's first find may already be in it from the backfill)
        if (list.some(f => f.i === p.id)) return;
        list.push({ i: p.id, n: p.name, p: p.position, c: p.nationality, a: p.age, r: p.ability, t: GameState.absWeek() });
        while (list.length > this.FINDS_MAX) {
            const k = list.findIndex(f => { const q = GameState.getPlayer(f.i); return !(q && (q.agentId === 'me' || q.everClient)); });
            list.splice(k >= 0 ? k : 0, 1);
        }
    },
    // A save from before the list: what is still in the world under his name since he was hired. Only
    // ever filled once, so his rating and age at the find are what they were in that first look.
    finds(s) {
        if (!s) return [];
        if (!s.finds) {
            const from = s.history && s.history.ability && s.history.ability[0] ? s.history.ability[0].t : null, now = GameState.absWeek();
            s.finds = GameState.players
                .filter(p => p.discoveredVia === 'scout:' + s.name && p.discoveredWeek != null && (from == null || p.discoveredWeek >= from))
                .sort((a, b) => a.discoveredWeek - b.discoveredWeek)
                .map(p => {
                    const h = p.history && p.history.ability && p.history.ability[0];
                    return { i: p.id, n: p.name, p: p.position, c: p.nationality, a: Math.max(14, p.age - Math.floor((now - p.discoveredWeek) / 52)), r: h ? h.value : p.ability, t: p.discoveredWeek };
                })
                .slice(-this.FINDS_MAX);
        }
        return s.finds;
    },
    // An instant report: an assigned scout delivers a report NOW (an extra one; his schedule is
    // untouched). Same pool, same odds, same price as any report: it may turn up nobody.
    instantReport(scoutId) {
        const s = GameState.agency.scouts.find(x => x.id === scoutId);
        if (!s || (!s.region && !s.league)) return null;
        if (typeof Agency === 'undefined' || !Agency._takeItem('instant')) return null;
        return this.findFor(s) || { scout: s.name, region: s.region || null, league: s.league || null, players: [], cost: 0, none: true };
    }
};
