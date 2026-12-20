// ============================================================
//  Competitions, schedules, standings, match simulation, cups,
//  promotion play-offs and promotion/relegation
// ============================================================
// Competition names ship GENERIC (copyright-safe) — the real trademarked names (Bundesliga, La Liga,
// Champions League, …) are restored on demand by importing real-club-names.json, which also carries a
// competition-name map (see GameState.compNames / setCompName). Names the game itself invented (Cupa
// Bass, Coppa Compagno, Notre Coupe, Segunda Taça, Primera Superior/Inferior, …) are kept as-is.
const COMPETITIONS = {
    ERE: { name: 'Dutch First Division', short: 'NL1', type: 'league' },
    EED: { name: 'Dutch Second Division', short: 'NL2', type: 'league' },
    TWD: { name: 'Dutch Third Division', short: 'NL3', type: 'league' },
    DRD: { name: 'Dutch Fourth Division', short: 'NL4', type: 'league' },
    PREM: { name: 'English First Division', short: 'EN1', type: 'league' },
    CHAMP: { name: 'English Second Division', short: 'EN2', type: 'league' },
    LEAGUE1: { name: 'English Third Division', short: 'EN3', type: 'league' },
    LEAGUE2: { name: 'English Fourth Division', short: 'EN4', type: 'league' },
    Natleague: { name: 'English Fifth Division', short: 'EN5', type: 'league' },
    BUNDES: { name: 'German First Division', short: 'DE1', type: 'league' },
    '2BUNDES': { name: 'German Second Division', short: 'DE2', type: 'league' },
    '3LIGA': { name: 'German Third Division', short: 'DE3', type: 'league' },
    REGIONAL1: { name: 'German Fourth Division', short: 'DE4', type: 'league' },
    REGIONAL2: { name: 'German Fifth Division', short: 'DE5', type: 'league' },
    REGIONAL3: { name: 'German Sixth Division', short: 'DE6', type: 'league' },
    DFB: { name: 'German Cup', short: 'DE Cup', type: 'cup' },
    LPOKAL: { name: 'Landespokal', short: 'LP', type: 'cup' },
    GRELEG: { name: 'Relegation', short: 'Releg', type: 'playoff' },
    LaLiga: { name: 'Spanish First Division', short: 'ES1', type: 'league' },
    LaLiga2: { name: 'Spanish Second Division', short: 'ES2', type: 'league' },
    PrimeraSup: { name: 'Spanish Third Division', short: 'ES3', type: 'league' },
    PrimeraInf: { name: 'Spanish Fourth Division', short: 'ES4', type: 'league' },
    Segunda: { name: 'Spanish Fifth Division', short: 'ES5', type: 'league' },
    CDR: { name: 'Spanish Cup', short: 'ES Cup', type: 'cup' },
    CFED: { name: 'Copa Federación', short: 'C.Fed', type: 'cup' },
    SuperLeagueCH: { name: 'Swiss First Division', short: 'CH1', type: 'league' },
    ChallengeLeague: { name: 'Swiss Second Division', short: 'CH2', type: 'league' },
    PromotionLeague: { name: 'Swiss Third Division', short: 'CH3', type: 'league' },
    '1.LigaCH': { name: 'Swiss Fourth Division', short: 'CH4', type: 'league' },
    '2.LigaCH': { name: 'Swiss Fifth Division', short: 'CH5', type: 'league' },
    SCHWCUP: { name: 'Swiss Cup', short: 'CH Cup', type: 'cup' },
    CUPABASS: { name: 'Cupa Bass', short: 'Cupa Bass', type: 'cup' },
    LICHCUP: { name: 'Liechtensteiner Cup', short: 'Lie. Cup', type: 'cup' },
    CHBAR: { name: 'Barrage', short: 'Barrage', type: 'playoff' },
    SerieA: { name: 'Italian First Division', short: 'IT1', type: 'league' },
    SerieB: { name: 'Italian Second Division', short: 'IT2', type: 'league' },
    SerieC: { name: 'Italian Third Division', short: 'IT3', type: 'league' },
    SerieD: { name: 'Italian Fourth Division', short: 'IT4', type: 'league' },
    COPPA: { name: 'Italian Cup', short: 'IT Cup', type: 'cup' },
    COPPACOMP: { name: 'Coppa Compagno', short: 'C. Compagno', type: 'cup' },
    Ligue1: { name: 'French First Division', short: 'FR1', type: 'league' },
    Ligue2: { name: 'French Second Division', short: 'FR2', type: 'league' },
    Ligue3: { name: 'French Third Division', short: 'FR3', type: 'league' },
    Ligue4: { name: 'French Fourth Division', short: 'FR4', type: 'league' },
    Ligue5: { name: 'French Fifth Division', short: 'FR5', type: 'league' },
    COUPEFR: { name: 'French Cup', short: 'FR Cup', type: 'cup' },
    COUPENAT: { name: 'Coupe National', short: 'C. Nat', type: 'cup' },
    LigaPortugal: { name: 'Portuguese First Division', short: 'PT1', type: 'league' },
    LigaPortugal2: { name: 'Portuguese Second Division', short: 'PT2', type: 'league' },
    Liga3: { name: 'Portuguese Third Division', short: 'PT3', type: 'league' },
    Liga4: { name: 'Portuguese Fourth Division', short: 'PT4', type: 'league' },
    TACAPT: { name: 'Portuguese Cup', short: 'PT Cup', type: 'cup' },
    SEGTACA: { name: 'Segunda Taça', short: 'Seg. Taça', type: 'cup' },
    JupilerProLeague: { name: 'Belgian First Division', short: 'BE1', type: 'league' },
    ChallengerProLeague: { name: 'Belgian Second Division', short: 'BE2', type: 'league' },
    BelgianDivision1: { name: 'Belgian Third Division', short: 'BE3', type: 'league' },
    BelgianDivision2: { name: 'Belgian Fourth Division', short: 'BE4', type: 'league' },
    BELCUP: { name: 'Belgian Cup', short: 'Cup', type: 'cup' },
    NOTRECOUPE: { name: 'Notre Coupe', short: 'N. Coupe', type: 'cup' },
    BEKER: { name: 'Dutch Cup', short: 'NL Cup', type: 'cup' },
    KBEK: { name: 'De kleine Beker', short: 'kl. Beker', type: 'cup' },
    FACUP: { name: 'English Cup', short: 'EN Cup', type: 'cup' },
    LLC: { name: 'Lower Leagues Cup', short: 'LLC', type: 'cup' },
    PO: { name: 'Promotion Play-off', short: 'PO', type: 'playoff' },
    UCL: { name: 'European Champions Cup', short: 'ECC', type: 'cont' },
    UEL: { name: 'European Cup', short: 'EUR', type: 'cont' },
    UECL: { name: 'European Challenge Cup', short: 'ECh', type: 'cont' },
    JCS: { name: 'Dutch Super Cup', short: 'NL SC', type: 'super' },
    U21: { name: 'U21 League', short: 'U21', type: 'youth', youth: true },
    // national-team football (js/internationals.js). Generic names; the real-names pack restores them.
    INTL_NL: { name: 'Nations Series', short: 'NS', type: 'intl' },
    INTL_QUAL: { name: 'European Qualifying', short: 'EQ', type: 'intl' },
    INTL_EURO: { name: 'European Nations Cup', short: 'ENC', type: 'intl' },
    INTL_WC: { name: 'World Nations Cup', short: 'WNC', type: 'intl' },
    INTL_CMQ: { name: 'South American Qualifying', short: 'SAQ', type: 'intl' },
    INTL_CCQ: { name: 'North American Qualifying', short: 'NAQ', type: 'intl' },
    INTL_CNL: { name: 'North American Nations Series', short: 'NANS', type: 'intl' },
    INTL_GOLD: { name: 'North American Cup', short: 'NAC', type: 'intl' },
    INTL_COPA: { name: 'South American Cup', short: 'SAC', type: 'intl' },
    INTL_FINALISSIMA: { name: 'Continental Champions Match', short: 'CCM', type: 'intl' },
    INTL_FRIENDLY: { name: 'Friendly', short: 'F', type: 'intl' },
    INTL_WCPO: { name: 'Intercontinental Play-off', short: 'ICP', type: 'intl' },
    INTL_AFCONQ: { name: 'African Cup Qualifying', short: 'ACQ', type: 'intl' },
    INTL_AFCON: { name: 'African Nations Cup', short: 'ANC', type: 'intl' },
    INTL_ANL: { name: 'African Nations Series', short: 'ANS', type: 'intl' },
    INTL_CAFQ: { name: 'African Qualifying', short: 'AFQ', type: 'intl' },
    INTL_AFCNL: { name: 'Asian Nations Series', short: 'ASNS', type: 'intl' },
    INTL_AC: { name: 'Asian Nations Cup', short: 'ASC', type: 'intl' },
    INTL_AFCQ: { name: 'Asian Qualifying', short: 'ASQ', type: 'intl' },
    INTL_OFCQ: { name: 'Oceania Qualifying', short: 'OCQ', type: 'intl' },
    INTL_ONC: { name: 'Oceania Nations Cup', short: 'ONC', type: 'intl' },
    INTL_ONCQ: { name: 'Oceania Cup Qualifying', short: 'ONCQ', type: 'intl' }
};
// Snapshot of the shipped generic names + shorts. COMPETITIONS is a shared global mutated in place by
// database/import name overlays, so this lets Clubs.init() reset it each game (resetCompetitionNames)
// — otherwise one save's real-name import would bleed into the next game loaded in the same session.
const COMPETITION_DEFAULT_NAMES = Object.fromEntries(Object.entries(COMPETITIONS).map(([id, c]) => [id, { name: c.name, short: c.short }]));
function resetCompetitionNames() { for (const id in COMPETITION_DEFAULT_NAMES) { if (COMPETITIONS[id]) { COMPETITIONS[id].name = COMPETITION_DEFAULT_NAMES[id].name; COMPETITIONS[id].short = COMPETITION_DEFAULT_NAMES[id].short; } } }
// ---- native competition names -----------------------------------------------------------------
// A competition carries the name its OWN country would give it, in that country's language, in every
// UI language: a German division reads German whether you play in English, Dutch or Portuguese. That
// is how football competitions actually read to a fan, and it keeps one name per competition rather
// than seven translations of a description.
//
// Two countries have more than one football language, and there the variant DOES follow the player's
// language (COMP_NATIVE_LOCALE below):
//   Switzerland — German for de/en/nl, French for fr/es/pt, Italian for it
//   Belgium     — Dutch for en/de/nl, French for fr/es/pt/it
//
// Every name here is still INVENTED. The generic names exist to avoid real trademarks, so the native
// forms sidestep the real ones on purpose: 'Erste Deutsche Liga' not Bundesliga, 'Eerste Nederlandse
// Divisie' not Eerste Divisie (a real second tier — the inserted 'Nederlandse' is what separates them),
// 'Prima Lega Italiana' not Serie A, 'Primera Liga Española' not Primera División, 'Coppa Nazionale
// Italiana' not Coppa Italia. England needs no
// entry: its generic names are already English. The invented secondary cups (Landespokal, De kleine
// Beker, Cupa Bass, Coppa Compagno, Segunda Taça, Notre Coupe, Coupe National) were already native
// and are left alone. European competitions span countries and have no native language, so they keep
// their generic names and follow nothing.
const COMP_NATIVE = {
    // Netherlands
    ERE: 'Eerste Nederlandse Divisie', EED: 'Tweede Nederlandse Divisie',
    TWD: 'Derde Nederlandse Divisie', DRD: 'Vierde Nederlandse Divisie',
    BEKER: 'Nederlandse Beker', JCS: 'Nederlandse Supercup',
    // Germany
    BUNDES: 'Erste Deutsche Liga', '2BUNDES': 'Zweite Deutsche Liga', '3LIGA': 'Dritte Deutsche Liga',
    REGIONAL1: 'Vierte Deutsche Liga', REGIONAL2: 'Fünfte Deutsche Liga', REGIONAL3: 'Sechste Deutsche Liga',
    DFB: 'Deutscher Pokal',
    // Spain
    LaLiga: 'Primera Liga Española', LaLiga2: 'Segunda Liga Española', PrimeraSup: 'Tercera Liga Española',
    PrimeraInf: 'Cuarta Liga Española', Segunda: 'Quinta Liga Española',
    CDR: 'Copa Española',
    // Italy
    SerieA: 'Prima Lega Italiana', SerieB: 'Seconda Lega Italiana',
    SerieC: 'Terza Lega Italiana', SerieD: 'Quarta Lega Italiana',
    COPPA: 'Coppa Nazionale Italiana',
    // Portugal
    LigaPortugal: 'Primeira Divisão Portuguesa', LigaPortugal2: 'Segunda Divisão Portuguesa',
    Liga3: 'Terceira Divisão Portuguesa', Liga4: 'Quarta Divisão Portuguesa',
    TACAPT: 'Taça Portuguesa',
    // France
    Ligue1: 'Première Division Française', Ligue2: 'Deuxième Division Française',
    Ligue3: 'Troisième Division Française', Ligue4: 'Quatrième Division Française',
    Ligue5: 'Cinquième Division Française',
    COUPEFR: 'Coupe Française',
    // Liechtenstein plays in the Swiss pyramid but has one language of its own: German.
    LICHCUP: 'Liechtensteiner Pokal',

    // ---- Switzerland: de / fr / it ----
    SuperLeagueCH: { de: 'Erste Schweizer Liga', fr: 'Première Division Suisse', it: 'Prima Lega Svizzera' },
    ChallengeLeague: { de: 'Zweite Schweizer Liga', fr: 'Deuxième Division Suisse', it: 'Seconda Lega Svizzera' },
    PromotionLeague: { de: 'Dritte Schweizer Liga', fr: 'Troisième Division Suisse', it: 'Terza Lega Svizzera' },
    '1.LigaCH': { de: 'Vierte Schweizer Liga', fr: 'Quatrième Division Suisse', it: 'Quarta Lega Svizzera' },
    '2.LigaCH': { de: 'Fünfte Schweizer Liga', fr: 'Cinquième Division Suisse', it: 'Quinta Lega Svizzera' },
    SCHWCUP: { de: 'Schweizer Pokal', fr: 'Coupe Suisse', it: 'Coppa Svizzera' },
    CHBAR: { de: 'Relegationsspiele', fr: 'Barrage', it: 'Spareggio' },

    // ---- Belgium: nl / fr ----
    JupilerProLeague: { nl: 'Eerste Belgische Divisie', fr: 'Première Division Belge' },
    ChallengerProLeague: { nl: 'Tweede Belgische Divisie', fr: 'Deuxième Division Belge' },
    BelgianDivision1: { nl: 'Derde Belgische Divisie', fr: 'Troisième Division Belge' },
    BelgianDivision2: { nl: 'Vierde Belgische Divisie', fr: 'Quatrième Division Belge' },
    BELCUP: { nl: 'Belgische Beker', fr: 'Coupe Belge' },
};
// For a multilingual competition, which variant each UI language sees. Keyed by the variant the
// entry offers, so a Swiss entry (de/fr/it) and a Belgian one (nl/fr) both read from the same table:
// a Belgian entry has no 'de', so a German player falls through to 'nl'.
const COMP_NATIVE_LOCALE = {
    en: ['de', 'nl', 'fr', 'it'],   // Swiss -> German, Belgian -> Dutch
    de: ['de', 'nl', 'fr', 'it'],   // Swiss -> German, Belgian -> Dutch
    nl: ['de', 'nl', 'fr', 'it'],   // Swiss -> German, Belgian -> Dutch
    fr: ['fr', 'de', 'nl', 'it'],   // both -> French
    es: ['fr', 'de', 'nl', 'it'],   // both -> French
    pt: ['fr', 'de', 'nl', 'it'],   // both -> French
    it: ['it', 'fr', 'nl', 'de'],   // Swiss -> Italian, Belgian -> French
};
// Resolve one entry for the current UI language. A plain string has no variants and is returned as is.
function compNativeName(entry) {
    if (typeof entry === 'string') return entry;
    if (!entry) return null;
    const loc = (typeof I18n !== 'undefined' && I18n.locale) || 'en';
    const order = COMP_NATIVE_LOCALE[loc] || COMP_NATIVE_LOCALE.en;
    for (const v of order) if (entry[v]) return entry[v];
    return entry[Object.keys(entry)[0]] || null;
}
// Write the native names into COMPETITIONS. Runs right after resetCompetitionNames() in Clubs.init,
// and again whenever the player changes language (see I18n.set), because the Swiss and Belgian names
// depend on it. An imported real-names pack is applied AFTER this and therefore still wins.
function applyNativeCompNames() {
    for (const id in COMP_NATIVE) {
        if (!COMPETITIONS[id]) continue;
        const nm = compNativeName(COMP_NATIVE[id]);
        if (nm) COMPETITIONS[id].name = nm;
    }
    if (typeof Clubs !== 'undefined' && Clubs.refreshDivisionNames) Clubs.refreshDivisionNames();
}

// A competition name from a names pack is either one string, or one per language
// ({ "en": "World Cup", "de": "Weltmeisterschaft", ... }): the current language wins, then English,
// then whichever the pack has.
function localCompName(v) {
    // a per-language entry imported by a build that predates them was stored as this text: no name
    if (v === '[object Object]') return null;
    if (v == null || typeof v === 'string') return v;
    const loc = (typeof I18n !== 'undefined' && I18n.locale) || 'en';
    return v[loc] || v.en || Object.values(v).find(Boolean) || null;
}
function compName(id) { return COMPETITIONS[id] ? COMPETITIONS[id].name : (Clubs.DIV_NAMES && Clubs.DIV_NAMES[id]) || id; }

const DIV_ORDER = ['ERE', 'EED', 'TWD', 'DRD'];
const DIV_TIER = { ERE: 1, EED: 2, TWD: 3, DRD: 4 };
// every country's league ladder, top tier first
const COUNTRY_DIVS = { Netherlands: ['ERE', 'EED', 'TWD', 'DRD'], England: ['PREM', 'CHAMP', 'LEAGUE1', 'LEAGUE2', 'Natleague'], Germany: ['BUNDES', '2BUNDES', '3LIGA', 'REGIONAL1', 'REGIONAL2', 'REGIONAL3'], Spain: ['LaLiga', 'LaLiga2', 'PrimeraSup', 'PrimeraInf', 'Segunda'], Switzerland: ['SuperLeagueCH', 'ChallengeLeague', 'PromotionLeague', '1.LigaCH', '2.LigaCH'], Italy: ['SerieA', 'SerieB', 'SerieC', 'SerieD'], Portugal: ['LigaPortugal', 'LigaPortugal2', 'Liga3', 'Liga4'], Belgium: ['JupilerProLeague', 'ChallengerProLeague', 'BelgianDivision1', 'BelgianDivision2'], France: ['Ligue1', 'Ligue2', 'Ligue3', 'Ligue4', 'Ligue5'] };
const ALL_LEAGUE_DIVS = Object.values(COUNTRY_DIVS).reduce((a, b) => a.concat(b), []);
// ---- Season calendar (docs/international-football-spec.md) ----
// Weeks with no domestic league football: pre-season (1-2), the three international breaks
// (11-12, 17-18, 36-37) and the winter break (27). Cups and Europe may still play in some of them.
const NO_LEAGUE_WEEKS = new Set([1, 2, 11, 12, 17, 18, 27, 36, 37]);
// the 36 league weeks, in order: every league plays one round in each
const LEAGUE_WEEKS = (() => { const w = []; for (let i = 3; i <= 45; i++) if (!NO_LEAGUE_WEEKS.has(i)) w.push(i); return w; })();
// Leagues with more than 36 rounds play a SECOND round in these weeks, fixed per season length so
// the fixture list is exact and no league ever plays three in a week. A 34-round league simply
// plays the first 34 league weeks (last round in week 43).
const LEAGUE_DOUBLE_WEEKS = {
    38: [10, 14],
    42: [9, 10, 14, 22, 30, 42],
    44: [9, 10, 19, 23, 30, 34, 39, 43],
    46: [7, 9, 10, 14, 20, 24, 29, 33, 40, 44],
};
// Domestic cups keep their round logic (round names, entry rounds, "is this the final") on fixed
// ROUND weeks 4/7/15/26/32/38/47. The calendar maps the real week onto them, so the calendar can
// move without touching any cup: round 2 is played in week 8, and the top-tier cup's final in
// week 46 while lower-tier cups keep week 47. A 64-team cup has no QF round week (32).
const CUP_ROUND_OF_WEEK = { 4: 4, 8: 7, 15: 15, 26: 26, 32: 32, 38: 38 };
const CUP_FINAL_WEEK = { top: 46, lower: 47 };
// the cup first-division clubs play in, one per country (created countries: their higher cup)
const TOP_TIER_CUPS = new Set(['beker', 'facup', 'dfb', 'cdr', 'schwcup', 'lichcup', 'coppaitalia', 'coupefrance', 'tacaportugal', 'belgiancup']);
// Side-competition weeks (real week -> that competition's round week), new calendar and old.
const SIDE_CUP_WEEKS = {
    llcGroups: { 4: 4, 8: 7 }, llcKO: { 10: 11, 15: 15, 26: 26, 32: 32, 38: 38, 47: 47 }, kbekGroups: [4, 8, 16],
};
// The calendar before the international breaks moved (up to v1.0.29). A season that was already
// past week 6 when a save was updated finishes on it (GameState.league.legacyCalendar, set by save
// migration 7); GameState.league is rebuilt every season, so the flag expires at the next rollover.
// Up to week 6 the two calendars are identical, which is why earlier saves switch straight away.
const LEGACY_CALENDAR = {
    noLeague: new Set([1, 2, 10, 11, 12, 17, 18, 27, 28]),
    cupRound: { 4: 4, 7: 7, 15: 15, 26: 26, 32: 32, 38: 38 }, finalTop: 47, finalLower: 47,
    llcGroups: { 4: 4, 7: 7 }, llcKO: { 11: 11, 15: 15, 26: 26, 32: 32, 38: 38, 47: 47 }, kbekGroups: [4, 7, 16],
    europe: { leaguePhase: [11, 16, 17, 19, 22, 24, 29, 31], knockoutPO: [34, 35], R16: [37, 38], QF: [41, 42], SF: [44, 45], final: 47 },
};
// cups shown per country in the Leagues tab (extend this when adding more countries)
// Second element is a generic fallback label only; the Leagues tab and season review display
// compName(<COMPETITIONS id>) instead, so real names load from real-club-names.json when imported.
const COUNTRY_CUPS = { Netherlands: [['beker', 'Dutch Cup'], ['kbek', 'De kleine Beker']], England: [['facup', 'English Cup'], ['llc', 'Lower Leagues Cup']], Germany: [['dfb', 'German Cup'], ['lpokal', 'Landespokal']], Spain: [['cdr', 'Spanish Cup'], ['cfed', 'Copa Federación']], Switzerland: [['schwcup', 'Swiss Cup'], ['cupabass', 'Cupa Bass'], ['lichcup', 'Liechtensteiner Cup']], Italy: [['coppaitalia', 'Italian Cup'], ['coppacompagno', 'Coppa Compagno']], Portugal: [['tacaportugal', 'Portuguese Cup'], ['segundataca', 'Segunda Taça']], Belgium: [['belgiancup', 'Belgian Cup'], ['notrecoupe', 'Notre Coupe']], France: [['coupefrance', 'French Cup'], ['coupenational', 'Coupe National']] };
function divCountry(div) { for (const [c, ds] of Object.entries(COUNTRY_DIVS)) if (ds.includes(div)) return c; return 'Netherlands'; }

// ---- weekly squad index (world model) ----
// How many recent appearances count as "current form" when the manager decides who plays.
const RECENT_FORM_WINDOW = 12;
// The rolling-average rating that reads as "he's been playing well" and lifts a player's squad role.
// Named rather than inline because it is calibrated against the SPREAD of ratings: narrow that and
// this has to move with it, or role promotions — and the playing time and morale that follow from
// them — quietly dry up.
const HOT_RATING = 7.6;
// The rating line's two biggest knobs. Anything that moves these has to be re-measured against
// growth (the pivot in js/players.js devTick), morale (MORALE.HOT_FORM_AVG_RATING) and the form
// bands that drive offers — see docs/livesim-and-ratings-findings.md.
const RATING_BASE = 6.35;
const RATING_PER_GOAL = 0.75;
// Assists move with goals, or an assist ends up worth almost as much as scoring. Held at the same
// ~1.5:1 ratio the pair has always had.
const RATING_PER_ASSIST = 0.50;
// A standout game: from his third goal involvement (goals + assists) on, each one adds this on top, and
// the day-to-day swing can only lift such a game, not pull it down. A sub's goal and two assists came
// out at 8.4 (December 2026 playtest), a hat-trick could land under 8.5. These games are rare, so a
// season's average barely moves (measured in tests/test_rating_standout.js).
const RATING_STANDOUT = 0.5;
// A man's share of his team's goals and assists, by his level against his team-mates': `doubling` points above
// his team's level he weighs twice an average team-mate, as far below half (December 2026). It was
// 0.5 + ability / 100 whatever the team, so a 95 at an 82 club scored barely more than an 80 there. The
// team-mates the save does not model play exactly at the team's level (weight 1).
// knee / squeeze: before form, a share of his team's goals above `knee` (in expectation, in a game) is squeezed:
// knee + (share - knee) x squeeze. The most dominant strikers in real football top out around 40-45%, and a star
// in a weak side otherwise took two thirds of them. Squeezed, not cut: a hard 40% cut made a 90 and a 95 score
// alike again. His form (formShare) then comes on top, so the elite go past it, up to `ceiling` for anyone.
const GOAL_SHARE = { doubling: 15, min: 0.4, max: 1.8, knee: 0.35, squeeze: 0.5, ceiling: 0.55 };
// one match's goal weights: `base` (everything but form), the dominant one squeezed, then his form on top, then
// GOAL_SHARE.ceiling for anyone. `rest0`: the weight of the team-mates the save does not model.
function cappedWeights(list, base, rest0, form) {
    const w = new Map(list.map(a => [a, base(a)]));
    const total = () => [...w.values()].reduce((s, v) => s + v, rest0 || 0);
    let sum = total();
    list.forEach(a => {
        const v = w.get(a), rest = sum - v, s = v / (v + rest || 1);
        if (s > GOAL_SHARE.knee) { const t = GOAL_SHARE.knee + (s - GOAL_SHARE.knee) * GOAL_SHARE.squeeze; w.set(a, rest * t / (1 - t)); }
    });
    if (form) {
        list.forEach(a => w.set(a, w.get(a) * form(a.p)));
        sum = total();
        const k = GOAL_SHARE.ceiling / (1 - GOAL_SHARE.ceiling);
        list.forEach(a => { const v = w.get(a), rest = sum - v; if (v > rest * k) w.set(a, rest * k); });
    }
    return w;
}
function goalShare(ability, level) { return Math.max(GOAL_SHARE.min, Math.min(GOAL_SHARE.max, Math.pow(2, ((ability || 50) - (level || 50)) / GOAL_SHARE.doubling))); }
// His form nudges it too (December 2026): the temperament and this season's swing (formBiasOf) that already move
// his ratings, e^(GOAL_FORM x form). A generational player (+1.62) takes about 1.76 times the share, a
// consistently excellent one (+0.98) about 1.41, an ordinary season (+-0.3) +-10%. On top of goalShare's cap:
// the elite are allowed past it.
const GOAL_FORM = 0.35;
function formShare(p) { return typeof formBiasOf === 'function' ? Math.exp(GOAL_FORM * formBiasOf(p)) : 1; }
function teamLevel(clubId) {
    const c = typeof Clubs !== 'undefined' ? Clubs.getClubById(clubId) : null;
    if (c) return c.reputation + (c.seasonDelta || 0);
    const v = typeof findVirtualClub === 'function' ? findVirtualClub(clubId) : null;
    return v ? v.reputation : 50;
}
function standoutBonus(g, a) { return Math.max(0, (g || 0) + (a || 0) - 2) * RATING_STANDOUT; }

// Squad lists are only needed for clubs employing a sim-relevant player (the agent's clients,
// ex-clients, scouted prospects — ~dozens of people, a handful of clubs). Built lazily once per
// week from a single pass over the player pool, instead of the old per-match full-pool filter
// that scanned ~10k players ~53,000 times a season (measured: 89% of all simulation time).
// Saves made before the frozen-NPC world model let background players age, decline and retire with
// nothing generated to replace them, so a long-running save can hold clubs with barely a squad left
// (the V2 migration rejuvenates the survivors but never refills the gaps). A club with almost no
// modelled team-mates handed its entire goal output to whichever tracked player was on the pitch —
// full-backs with 40+ goal seasons. Refill any host club that has drifted below a proper squad;
// lazily, once, and only for the handful of clubs employing someone the game actually tracks.
function _topUpHostSquads(hostClubs) {
    if (!hostClubs.size || typeof PlayerGen === 'undefined' || !PlayerGen.makePlayer) return;
    const have = new Map();
    for (const p of GameState.players) {
        if (p.archived || !p.clubId || !hostClubs.has(p.clubId)) continue;
        const c = have.get(p.clubId) || { gk: 0, out: 0 };
        if (p.position === 'GK') c.gk++; else c.out++;
        have.set(p.clubId, c);
    }
    const OUT = POS_LIST.filter(x => x !== 'GK');
    for (const cid of hostClubs) {
        const club = Clubs.getClubById(cid);
        if (!club) continue;                                                      // European guest clubs have no roster
        if (isReserveClub(cid) || String(cid).indexOf('u21:') === 0) continue;    // youth/reserve sides borrow from the seniors
        const h = have.get(cid) || { gk: 0, out: 0 };
        const want = PlayerGen.squadSizeByTier(club.tier);
        const needGK = Math.max(0, 2 - h.gk), needOut = Math.max(0, (want - 2) - h.out);
        if (!needGK && !needOut) continue;
        const mk = pos => {
            const age = PlayerGen.randSquadAge();
            let ability = PlayerGen.gauss(club.reputation, 7);
            if (age < 24) ability -= (24 - age) * 1.1;
            const np = PlayerGen.makePlayer(club, { ability, age, position: pos });
            np.potential = np.ability;   // background players are frozen: no development curve
            return np;
        };
        const fresh = [];
        for (let i = 0; i < needGK; i++) fresh.push(mk('GK'));
        for (let i = 0; i < needOut; i++) fresh.push(mk(OUT[Math.floor(Rng.next() * OUT.length)]));
        GameState.players.push(...fresh);
        // re-derive roles across the club's background squad (the agent's own players keep theirs)
        const bg = GameState.players.filter(p => !p.archived && p.clubId === cid && !isSimRelevant(p));
        if (bg.length) PlayerGen.assignRoles(bg);
    }
}
// Rebuild the anonymous background squads for EVERY real club after a load (see isPersistedPlayer /
// the slim save). Behaviourally identical to a fresh generatePool + the persisted players overlaid:
// each club is topped up to a full squad around whatever saved players sit there, and background
// roles are re-derived. Efficient one-pass grouping (the per-host-club version above is fine for a
// handful of clubs; this runs over all ~850). A no-op for old saves that still carry full squads.
function regenerateBackgroundSquads() {
    if (typeof PlayerGen === 'undefined' || !PlayerGen.makePlayer) return;
    const byClub = new Map();
    for (const p of GameState.players) {
        if (p.archived || !p.clubId) continue;
        let arr = byClub.get(p.clubId); if (!arr) byClub.set(p.clubId, arr = []); arr.push(p);
    }
    const OUT = POS_LIST.filter(x => x !== 'GK');
    const fresh = [];
    // Every real club, INCLUDING reserve sides (Jong Ajax, Bayern II…): generatePool gives them their
    // own squads, so a client loaned to one still gets full-strength team-mates. (The per-week
    // _topUpHostSquads skips reserves for speed, but their squads persist in memory once built here.)
    const buildAll = () => {
        for (const club of Clubs.allClubs) {
            const existing = byClub.get(club.id) || [];
            let gk = 0, out = 0;
            for (const p of existing) { if (p.position === 'GK') gk++; else out++; }
            const want = PlayerGen.squadSizeByTier(club.tier);
            const needGK = Math.max(0, 2 - gk), needOut = Math.max(0, (want - 2) - out);
            if (!needGK && !needOut) continue;
            const mk = pos => {
                const age = PlayerGen.randSquadAge();
                let ability = PlayerGen.gauss(club.reputation, 7);
                if (age < 24) ability -= (24 - age) * 1.1;
                const np = PlayerGen.makePlayer(club, { ability, age, position: pos });
                np.potential = np.ability;   // background players are frozen: no development curve
                return np;
            };
            const made = [];
            for (let i = 0; i < needGK; i++) made.push(mk('GK'));
            for (let i = 0; i < needOut; i++) made.push(mk(OUT[Math.floor(Rng.next() * OUT.length)]));
            // re-derive roles across the club's BACKGROUND squad only — the agent's own players keep theirs
            const bg = existing.filter(p => !isSimRelevant(p)).concat(made);
            if (bg.length) PlayerGen.assignRoles(bg);
            fresh.push(...made);
        }
    };
    // Draw the regenerated NPCs from a stream fixed to this game's seed, restoring the live sim stream
    // afterwards: the same background squads come back every load, and rebuilding them never shifts the
    // simulation's own sequence (a client's own matches roll the same whether or not you reloaded first).
    const seed = (typeof GameState !== 'undefined' && GameState.rngSeed) || 0x9E3779B9;
    // a save begun before the rarer form classes deals them as it always did (PlayerGen._oddsV1)
    const v1 = typeof GameState !== 'undefined' && GameState.formOdds === 1;
    if (v1) PlayerGen._oddsV1 = true;
    try { if (typeof Rng !== 'undefined' && Rng.withSeed) Rng.withSeed(seed, buildAll); else buildAll(); }
    finally { PlayerGen._oddsV1 = false; }
    if (fresh.length) GameState.players.push(...fresh);
}
let __sqCache = null, __sqCacheWeek = -1;
function relevantSquads() {
    const wk = GameState.seasonStartYear * 52 + GameState.week;
    if (__sqCacheWeek !== wk) {
        __sqCacheWeek = wk;
        __sqCache = new Map();
        const hostClubs = new Set();
        for (const p of GameState.players) {
            if (isSimRelevant(p)) { const cid = effectiveClubId(p); if (cid) hostClubs.add(cid); }
        }
        _topUpHostSquads(hostClubs);   // repair thin background squads before indexing them
        for (const p of GameState.players) {
            if (p.archived || p.injury) continue;
            const cid = effectiveClubId(p);
            if (cid && hostClubs.has(cid)) {
                let arr = __sqCache.get(cid);
                if (!arr) __sqCache.set(cid, arr = []);
                arr.push(p);
            }
        }
    }
    return __sqCache;
}
// Live extra strength from the agent's clients: the roster-justified level is
// anchor + Σ max(0, ability − anchor)/11 (the "replace n of 11 anchor-rated players with your
// actual clients" formula). The club's stored reputation converges to that level seasonally
// (rising promptly, fading slowly after departures — League.normalizeReputations), so only the
// part NOT yet reflected in reputation is added here: mid-season signings and talents whose
// ability grew since the last rollover count immediately, with no double-counting.
function clientStrengthBonus(clubId, currentRep) {
    const c = Clubs.getClubById(clubId);
    if (!c) return 0;
    const sq = relevantSquads().get(clubId);
    if (!sq) return 0;
    const anchor = c.anchorRep != null ? c.anchorRep : c.reputation;
    let boost = 0;
    for (const p of sq) if (p.agentId === 'me') boost += Math.max(0, p.ability - anchor) / 11;
    return Math.max(0, anchor + boost - currentRep);
}

// A client with his national team in weeks 1-2 (a summer tournament running into the European
// qualifiers) misses his club's match: for that week only the club plays without what he adds
// (the same max(0, ability - anchor)/11 the roster formula gives him). Nothing is stored.
function awayClientsPenalty(clubId) {
    if (GameState.week > 2 || typeof Internationals === 'undefined' || !Internationals.clientAway) return 0;
    const c = Clubs.getClubById(clubId), sq = c && relevantSquads().get(clubId);
    if (!sq) return 0;
    const anchor = c.anchorRep != null ? c.anchorRep : c.reputation;
    let pen = 0;
    for (const p of sq) if (p.agentId === 'me' && Internationals.clientAway(p)) pen += Math.max(0, p.ability - anchor) / 11;
    return pen;
}

// ---- seasonal form rolls (world model) ----
// Once per rollover every club rolls a seasonDelta (ability offset vs reputation, bounded ±5)
// from one of these tables, chosen by how long it has finished below/above its expected
// position (= its reputation rank inside its country's ladder). The tables are deliberately
// mean-reverting: sustained underperformers drift back up, sustained overperformers back down,
// and after 5 (under) / 6 (over) straight seasons the delta resets outright.
const SEASON_ROLL_TABLES = [
    [[-2, 20], [-1, 20], [0, 20], [1, 20], [2, 20]],
    [[-3, 10], [-2, 15], [-1, 15], [0, 15], [1, 15], [2, 20], [3, 10]],
    [[-4, 10], [-3, 10], [-2, 10], [-1, 10], [1, 15], [2, 15], [3, 15], [4, 15]],
    [[-5, 5], [-4, 10], [-3, 10], [-2, 5], [-1, 5], [1, 10], [2, 15], [3, 20], [4, 15], [5, 5]],
    [[-5, 5], [-4, 5], [-3, 5], [-2, 5], [-1, 5], [0, 15], [1, 10], [2, 15], [3, 15], [4, 15], [5, 5]]
];
function rollFromTable(tableIdx, inverted) {
    const table = SEASON_ROLL_TABLES[tableIdx];
    const total = table.reduce((s, [, w]) => s + w, 0);
    let r = Rng.next() * total;
    for (const [delta, w] of table) {
        r -= w;
        if (r <= 0) return inverted ? -delta : delta;
    }
    return 0;
}

// 12 non-league "virtual" clubs that only ever appear in the FA Cup (no squads, no transfers)
const FACUP_VIRTUAL = [
    { id: 'v_hashtag', name: 'Hashtag United', reputation: 20 },
    { id: 'v_truro', name: 'Truro City', reputation: 21 },
    { id: 'v_fylde', name: 'Fylde', reputation: 21 },
    { id: 'v_kidderminster', name: 'Kidderminster', reputation: 21 },
    { id: 'v_macclesfield', name: 'Macclesfield', reputation: 20 },
    { id: 'v_hemel', name: 'Hemel Hempstead', reputation: 20 },
    { id: 'v_maidenhead', name: 'Maidenhead United', reputation: 21 },
    { id: 'v_ebbsfleet', name: 'Ebbsfleet', reputation: 21 },
    { id: 'v_slough', name: 'Slough', reputation: 20 },
    { id: 'v_chesham', name: 'Chesham', reputation: 20 },
    { id: 'v_salisbury', name: 'Salisbury', reputation: 20 },
    { id: 'v_dagenham', name: 'Dagenham & Redbridge', reputation: 21 },
];
const FACUP_VIRTUAL_MAP = FACUP_VIRTUAL.reduce((m, c) => { m[c.id] = c; return m; }, {});

// 13 non-league Swiss "virtual" clubs (+ 2 Liechtenstein amateur sides) that stand in for reserve/U21
// teams and Vaduz/Eschen-Mauren in the Schweizer Cup, whenever those clubs draw a fixture there
const SWISSCUP_VIRTUAL = [
    { id: 'vch_pully', name: 'Pully Football', reputation: 15 },
    { id: 'vch_terresainte', name: 'US Terre Sainte', reputation: 15 },
    { id: 'vch_italienge', name: 'CS Italien GE', reputation: 15 },
    { id: 'vch_brunnen', name: 'FC Brunnen', reputation: 15 },
    { id: 'vch_rotkreuz', name: 'FC Rotkreuz', reputation: 15 },
    { id: 'vch_vedeggio', name: 'Vedeggio Calcio', reputation: 15 },
    { id: 'vch_regensdorf', name: 'FC Regensdorf', reputation: 15 },
    { id: 'vch_interlaken', name: 'FC Interlaken', reputation: 15 },
    { id: 'vch_zurichcity', name: 'Zürich City SC', reputation: 15 },
    { id: 'vch_rebstein', name: 'FC Rebstein', reputation: 15 },
    { id: 'vch_liestal', name: 'FC Liestal', reputation: 15 },
    { id: 'vch_schaffhausensv', name: 'SV Schaffhausen', reputation: 15 },
    { id: 'vch_wiesendangen', name: 'FC Wiesendangen', reputation: 15 },
];
const SWISSCUP_VIRTUAL_MAP = SWISSCUP_VIRTUAL.reduce((m, c) => { m[c.id] = c; return m; }, {});

// Liechtenstein amateur sides that only ever appear in the Liechtensteiner Cup, alongside Vaduz and
// Eschen/Mauren themselves (who otherwise play out their real season in the Swiss league pyramid)
const LICHCUP_VIRTUAL = [
    { id: 'vli_triesen', name: 'FC Triesen', reputation: 10 },
    { id: 'vli_balzers', name: 'FC Balzers', reputation: 10 },
    { id: 'vli_triesenberg', name: 'FC Triesenberg', reputation: 10 },
    { id: 'vli_ruggell', name: 'FC Ruggell', reputation: 10 },
    { id: 'vli_schaan', name: 'FC Schaan', reputation: 10 },
    { id: 'vli_schellenberg', name: 'FC Schellenberg', reputation: 5 },
];
const LICHCUP_VIRTUAL_MAP = LICHCUP_VIRTUAL.reduce((m, c) => { m[c.id] = c; return m; }, {});
// 39 overseas French "virtual" clubs (rep 16). Each season 28 are drawn into the Coupe
// de France's first round alongside the 100 league clubs, for 128 entrants total (a clean 2^7).
const COUPEFR_VIRTUAL = [
    { id: "vfr_as_pirae", name: "AS Pirae", reputation: 16 },
    { id: "vfr_as_rosador", name: "AS Rosador", reputation: 16 },
    { id: "vfr_hiengh_ne_sport", name: "Hienghène Sport", reputation: 16 },
    { id: "vfr_asc_le_geldar", name: "ASC Le Geldar", reputation: 16 },
    { id: "vfr_asc_agouado", name: "ASC Agouado", reputation: 16 },
    { id: "vfr_la_tamponnaise", name: "La Tamponnaise", reputation: 16 },
    { id: "vfr_saint_denis_fc", name: "Saint-Denis FC", reputation: 16 },
    { id: "vfr_as_samaritaine", name: "AS Samaritaine", reputation: 16 },
    { id: "vfr_golden_lion_fc", name: "Golden Lion FC", reputation: 16 },
    { id: "vfr_cs_moulien", name: "CS Moulien", reputation: 16 },
    { id: "vfr_sc_baie_mahault", name: "SC Baie-Mahault", reputation: 16 },
    { id: "vfr_asu_grand_santi", name: "ASU Grand Santi", reputation: 16 },
    { id: "vfr_l_toile_de_morne_l_eau", name: "L'Étoile de Morne-à-l'Eau", reputation: 16 },
    { id: "vfr_aiglon_du_lamentin_fc", name: "Aiglon du Lamentin FC", reputation: 16 },
    { id: "vfr_as_v_nus", name: "AS Vénus", reputation: 16 },
    { id: "vfr_diables_noirs", name: "Diables Noirs", reputation: 16 },
    { id: "vfr_as_jumeaux_de_m_zouazia", name: "AS Jumeaux de M'zouazia", reputation: 16 },
    { id: "vfr_csc_cayenne", name: "CSC Cayenne", reputation: 16 },
    { id: "vfr_solidarit_scolaire", name: "Solidarité-Scolaire", reputation: 16 },
    { id: "vfr_club_franciscain", name: "Club Franciscain", reputation: 16 },
    { id: "vfr_as_saint_pierraise", name: "AS Saint Pierraise", reputation: 16 },
    { id: "vfr_js_saint_pierroise", name: "JS Saint-Pierroise", reputation: 16 },
    { id: "vfr_fc_mtsap_r", name: "FC Mtsapéré", reputation: 16 },
    { id: "vfr_phrae_du_canal", name: "Phrae du Canal", reputation: 16 },
    { id: "vfr_us_sinnamary", name: "US Sinnamary", reputation: 16 },
    { id: "vfr_pamandzi_sc", name: "Pamandzi SC", reputation: 16 },
    { id: "vfr_unit_sainte_rosienne", name: "Unité Sainte Rosienne", reputation: 16 },
    { id: "vfr_as_llienne_amateur", name: "AS Îllienne Amateur", reputation: 16 },
    { id: "vfr_golden_star", name: "Golden Star", reputation: 16 },
    { id: "vfr_an_jeunesse_volution", name: "AN Jeunesse Évolution", reputation: 16 },
    { id: "vfr_aj_saint_georges", name: "AJ Saint-Georges", reputation: 16 },
    { id: "vfr_ss_jeanne_d_arc", name: "SS Jeanne d'Arc", reputation: 16 },
    { id: "vfr_as_magenta", name: "AS Magenta", reputation: 16 },
    { id: "vfr_usr_sainte_rose", name: "USR Sainte-Rose", reputation: 16 },
    { id: "vfr_ase_de_matoury", name: "ASE de Matoury", reputation: 16 },
    { id: "vfr_js_vieux_habitants", name: "JS Vieux-Habitants", reputation: 16 },
    { id: "vfr_us_de_matoury", name: "US de Matoury", reputation: 16 },
    { id: "vfr_as_dragon", name: "AS Dragon", reputation: 16 },
    { id: "vfr_as_sainte_suzanne", name: "AS Sainte-Suzanne", reputation: 16 },
];
const COUPEFR_VIRTUAL_MAP = COUPEFR_VIRTUAL.reduce((m, c) => { m[c.id] = c; return m; }, {});
// 7 Portuguese amateur "virtual" clubs (rep 18); each season 2 are drawn into the Segunda Taça to
// round the field of 62 (divisions 2-4) up to a clean 64.
const SEGTACA_VIRTUAL = [
    { id: 'vpt_vila_mea', name: 'AC Vila Meã', reputation: 18 },
    { id: 'vpt_maia_lidador', name: 'FC Maia Lidador', reputation: 18 },
    { id: 'vpt_maria_da_fonte', name: 'SC Maria da Fonte', reputation: 18 },
    { id: 'vpt_nazarenos', name: 'GD Nazarenos', reputation: 18 },
    { id: 'vpt_nogueirense', name: 'AD Nogueirense', reputation: 18 },
    { id: 'vpt_florgrade', name: 'Florgrade FC', reputation: 18 },
    { id: 'vpt_uniao_lamas', name: 'União Lamas', reputation: 18 },
];
const SEGTACA_VIRTUAL_MAP = SEGTACA_VIRTUAL.reduce((m, c) => { m[c.id] = c; return m; }, {});
// 7 Belgian amateur "virtual" clubs (rep 18); each season 2 are drawn into Notre Coupe to round the
// field of 62 (divisions 2-4) up to a clean 64.
const NOTRECOUPE_VIRTUAL = [
    { id: 'vbe_oudenaarde', name: 'KSV Oudenaarde', reputation: 18 },
    { id: 'vbe_racing_gent', name: 'Racing Gent', reputation: 18 },
    { id: 'vbe_vw_hamme', name: 'VW Hamme', reputation: 18 },
    { id: 'vbe_gullegem', name: 'FC Gullegem', reputation: 18 },
    { id: 'vbe_berchem', name: 'Berchem Sport', reputation: 18 },
    { id: 'vbe_hades', name: 'Hades', reputation: 18 },
    { id: 'vbe_sporting_bruxelles', name: 'Sporting Bruxelles', reputation: 18 },
];
const NOTRECOUPE_VIRTUAL_MAP = NOTRECOUPE_VIRTUAL.reduce((m, c) => { m[c.id] = c; return m; }, {});
// The share of a player's bookings that are straight reds. The hard men (card-prone roles, bias 1.7+:
// physical defenders, destroyers) keep the old 6%; everyone else is down to ~3.3%, sliding up between
// the two. Defenders still see the most (they are booked most: see yellowRate), then midfielders, then
// attackers. A normal centre-back ends a 500-game career with ~2.5 reds instead of ~4.5.
const RED_SHARE = { base: 0.033, hard: 0.06, hardFrom: 1.7 };
function redShare(cardBias) {
    const t = Math.max(0, Math.min(1, ((cardBias || 1) - 1) / (RED_SHARE.hardFrom - 1)));
    return RED_SHARE.base + (RED_SHARE.hard - RED_SHARE.base) * t;
}
function findVirtualClub(id) { return FACUP_VIRTUAL_MAP[id] || SWISSCUP_VIRTUAL_MAP[id] || LICHCUP_VIRTUAL_MAP[id] || COUPEFR_VIRTUAL_MAP[id] || SEGTACA_VIRTUAL_MAP[id] || NOTRECOUPE_VIRTUAL_MAP[id] || (typeof EUROPE_VIRTUAL_MAP !== 'undefined' && EUROPE_VIRTUAL_MAP[id]) || null; }

const League = {
    roundRobin(ids) {
        ids = [...ids];
        if (ids.length % 2) ids.push(null);
        const n = ids.length, rounds = [];
        const arr = [...ids];
        for (let r = 0; r < n - 1; r++) {
            const pairs = [];
            for (let i = 0; i < n / 2; i++) {
                const a = arr[i], b = arr[n - 1 - i];
                if (a != null && b != null) pairs.push(r % 2 ? [b, a] : [a, b]);
            }
            rounds.push(pairs);
            arr.splice(1, 0, arr.pop());
        }
        return rounds.concat(rounds.map(rd => rd.map(([h, a]) => [a, h])));
    },
    // Swiss Super League / Challenge League: every pair meets 4 times a season, not 2
    quadRoundRobin(ids) { return this.roundRobin(ids).concat(this.roundRobin(ids)); },
    shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Rng.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },

    setupSeason() {
        const tables = {}, schedule = {}, mdIndex = {};
        const QUAD = new Set(['SuperLeagueCH', 'ChallengeLeague']);
        ALL_LEAGUE_DIVS.forEach(div => {
            const ids = Clubs.getClubsByDivision(div).map(c => c.id);
            // shuffled, so the fixture list (and which games fall on the last matchday) differs every season
            const order = this.shuffle(ids);
            schedule[div] = QUAD.has(div) ? this.quadRoundRobin(order) : this.roundRobin(order);
            mdIndex[div] = 0;
            tables[div] = ids.map(id => ({ clubId: id, P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 }));
        });
        // the reputations as the season starts: what every result is judged against (applyHonoursRep)
        const preRep = {}; Clubs.allClubs.forEach(c => { preRep[c.id] = c.reputation; });
        GameState.league = {
            preRep,
            tables, schedule, mdIndex, results: {},   // results[div][md] = [[hg,ag],…] aligned to schedule[div][md]; wiped each season

            beker: this._buildBeker(),
            kbek: this._buildKleine(),
            facup: this._buildFACup(),
            llc: this._buildLLC(),
            dfb: this._buildDFB(),
            lpokal: this._buildLandespokal(),
            cdr: this._buildSpanishCup(['LaLiga'], ['LaLiga2', 'PrimeraSup']),
            cfed: this._buildSpanishCup(['PrimeraSup'], ['PrimeraInf', 'Segunda']),
            schwcup: this._buildSchweizerCup(),
            cupabass: this._buildCupaBass(),
            lichcup: this._buildLichCup(),
            coppaitalia: this._buildSpanishCup(['SerieA'], ['SerieB', 'SerieC']),
            coppacompagno: this._buildSpanishCup(['SerieB'], ['SerieC', 'SerieD']),
            coupefrance: this._buildCoupeFrance(),
            coupenational: this._buildCoupeNational(),
            tacaportugal: this._buildTacaPortugal(),
            segundataca: this._buildSegundaTaca(),
            belgiancup: this._buildBelgianCup(),
            notrecoupe: this._buildNotreCoupe(),
            playoffs: { EED: null, TWD: null, DRD: null, CHAMP: null, LEAGUE1: null, LEAGUE2: null, Natleague: null, LaLiga2: null, PrimeraSup: null, PrimeraInf: null, Segunda: null, '1.LigaCH': null, '2.LigaCH': null, SerieB: null, SerieC: null, SerieD: null, Ligue2: null, Ligue3: null, Ligue4: null, Ligue5: null, _done: false },
            germanReleg: null,
            swissBarrage: null,
            italianPlayout: null,
            frenchBarrage: null,
            ptPlayoffs: null,
            bePlayoffs: null,
            europe: null,
            prorel: null,
            champions: {},
            finished: false
        };
        // created countries (Customize Part 2): build their higher/lower cups and register play-off slots
        GameState.league.customCups = this.buildCustomCups();
        this._customCountries().forEach(cc => cc.divIds.forEach(d => { GameState.league.playoffs[d] = null; }));
    },

    // ---------------- KNVB Beker ----------------
    _buildBeker() {
        const lower = Clubs.allClubs.filter(c => c.country === 'Netherlands' && c.tier >= 2 && c.tier <= 4).map(c => c.id);
        return { remaining: this.shuffle(lower), stage: 'early', results: [], winner: null };
    },
    _bekerRoundName(week) {
        return ({ 4: 'First round', 7: 'Second round', 15: 'Round of 32', 26: 'Round of 16', 32: 'Quarter-finals', 38: 'Semi-finals', 47: 'Final' })[week];
    },
    bekerStep(week) {
        const B = GameState.league.beker; if (!B || B.winner) return;
        if (week === 15) {
            B.remaining = this.shuffle(B.remaining.concat(Clubs.getClubsByDivision('ERE').map(c => c.id)));
            B.stage = 'main';
        }
        const pairs = week === 4 ? this._bekerFirstRoundPairs(B.remaining) : this._drawOrBracket(B.remaining);
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, 'BEKER', week === 47);
            ties.push(t);
            winners.push(t.winner);
        });
        B.remaining = winners;
        B.results.push({ week, round: this._bekerRoundName(week), ties });
        if (week === 47 || B.remaining.length <= 1) B.winner = B.remaining[0];
    },
    _bekerFirstRoundPairs(ids) {
        const t2 = this.shuffle(ids.filter(id => Clubs.getClubById(id)?.tier === 2));
        const lower = this.shuffle(ids.filter(id => Clubs.getClubById(id)?.tier !== 2));
        const pairs = [];
        t2.forEach(t => { const o = lower.pop(); pairs.push([t, o ?? null]); });
        while (lower.length >= 2) pairs.push([lower.pop(), lower.pop()]);
        if (lower.length) pairs.push([lower.pop(), null]);
        return pairs;
    },
    _pairUp(arr) { const pairs = []; for (let i = 0; i < arr.length; i += 2) pairs.push([arr[i], arr[i + 1] ?? null]); return pairs; },
    // Cup pairing with a FIXED bracket once the field narrows: while MORE than 8 teams remain each
    // round is drawn anew (a fresh shuffle), but from the quarter-finals down (<=8) we hold the bracket
    // — the round-of-16 draw sets every downstream path, so winners advance through their slots rather
    // than being redrawn each round. (Spec: cup ties are fixed from the round of 16 onwards.)
    _drawOrBracket(list) { return this._pairUp(list.length > 8 ? this.shuffle(list) : list.slice()); },
    // One-legged cup tie: the lower-division side always hosts (the bigger club is drawn
    // away - proper cup atmosphere), and the FINAL is on neutral ground: original order is
    // kept and neither side gets the home bonus.
    // A definitive penalty-shootout result (the winner is strictly ahead). Best-of-five with
    // sudden death, ~75% conversion. Returns [winnerGoals, loserGoals], e.g. [4,3] or [5,4] or [3,1].
    // A shootout score that could actually have happened. Kicks alternate and STOP the moment the
    // tie is mathematically settled, so the losing side never takes a kick that cannot matter —
    // which is why 5:1 is impossible (at 4:1 with one kick each left, the trailing side can only
    // reach 3, so it is already over). Playing all five each and counting produced those results.
    // Returns [winner, loser].
    _penScore() {
        const CONV = 0.75, KICKS = 5;
        let a = 0, b = 0, ka = 0, kb = 0;
        for (let i = 0; i < KICKS * 2; i++) {
            if (i % 2 === 0) { if (Rng.next() < CONV) a++; ka++; }
            else { if (Rng.next() < CONV) b++; kb++; }
            if (a > b + (KICKS - kb)) break;   // b cannot catch up even by scoring everything left
            if (b > a + (KICKS - ka)) break;
        }
        // sudden death: both take one, repeat until exactly one of them scores
        let guard = 0;
        while (a === b && guard++ < 40) {
            const sa = Rng.next() < 0.72, sb = Rng.next() < 0.72;
            if (sa) a++;
            if (sb) b++;
        }
        if (a === b) a++;   // the guard should never fire; never hand back a drawn shootout
        return a > b ? [a, b] : [b, a];
    },

    // _penScore never produces an impossible scoreline, but shootout scores banked by OLDER builds
    // (before the optimal-stop fix) can still be sitting in a loaded save and get rendered. These two
    // helpers let the views repair such a stored result at display time, deterministically, so a
    // "5–1" from an old save shows as the nearest score that could actually have happened.
    // The full set of reachable winner–loser scores (verified by enumerating the process):
    //   margin 1 is always possible (sudden death of any length: 1–0, 2–1, 3–2, 6–5, …);
    //   margin ≥2 only from regulation, and only these: 2–0, 3–0, 3–1, 4–1, 4–2, 5–3.
    penPossible(hi, lo) {
        if (hi <= lo) return false;
        if (hi - lo === 1) return true;
        return [[2, 0], [3, 0], [3, 1], [4, 1], [4, 2], [5, 3]].some(([h, l]) => h === hi && l === lo);
    },
    // Repair one oriented (x, y) pair, preserving which side is higher (so the winner never flips) and
    // the winner's tally; only the loser's tally is nudged up to the nearest possible value.
    penFixPair(x, y) {
        const flip = x < y;
        let hi = flip ? y : x, lo = flip ? x : y;
        if (hi <= lo) hi = lo + 1;
        if (!this.penPossible(hi, lo)) {
            if (hi > 5) lo = hi - 1;                                     // margin ≥2 impossible above 5 → snap to SD
            else lo = ({ 2: 0, 3: 0, 4: 1, 5: 3 })[hi] != null ? ({ 2: 0, 3: 0, 4: 1, 5: 3 })[hi] : hi - 1;
        }
        return flip ? [lo, hi] : [hi, lo];
    },

    // Extra time for a FINAL level after 90'. Two 15-minute halves, low-scoring: ~0.45 goals a side
    // for an even tie. Returns { hg, ag } — the ET goals only. If they differ the tie is decided in
    // ET; if not, it goes to penalties. Team-level (the ET goals are not attributed to a player).
    _extraTime(homeId, awayId) {
        const sh = this.clubStrength(homeId), sa = this.clubStrength(awayId);
        const half = (att, def) => {
            const lam = Math.max(0.06, 0.45 + (att - def) / 40);
            let g = 0, p = Math.exp(-lam), cum = p, x = Rng.next(), term = p, k = 0;
            while (x > cum && k < 6) { k++; term *= lam / k; cum += term; g = k; }
            return g;
        };
        return { hg: half(sh, sa), ag: half(sa, sh) };
    },

    // Extra-time goals belong to players like any other: each one goes to a man who was on the pitch
    // (r.homeAppear / r.awayAppear, the same weights as assignStats, with a final's lift for your
    // clients) or to the unmodelled rest of the XI, 70% of them with an assist. His season record, his
    // match rating and the match log are updated; a keeper who kept a clean sheet for 90 minutes and
    // then conceded in extra time loses it. Only an extra time that decided the tie counts: a drawn one
    // goes straight to penalties and its goals never reach the scoreline, so nobody is credited with them.
    _creditExtraTime(compId, homeId, awayId, r, et) {
        if (!r || !et || et.hg === et.ag) return;
        const year = GameState.seasonStartYear;
        const posW = { ST: 1.0, LW: 0.8, RW: 0.8, CAM: 0.7, CM: 0.4, CDM: 0.2, LB: 0.15, RB: 0.15, CB: 0.12, GK: 0.0 };
        const posWA = { ST: 1.0, LW: 0.95, RW: 0.95, CAM: 1.0, CM: 0.55, CDM: 0.3, LB: 0.4, RB: 0.4, CB: 0.12, GK: 0.015 };
        const sBias = p => (typeof Scouting !== 'undefined' ? Scouting.styleBias(p) : { goal: 1, assist: 1 });
        const mult = p => p.agentId === 'me' ? 1.9 : 1;   // a final: the same nudge as the 90 minutes had
        let lvl = 50;   // the team's level (goalShare), set per side below
        const wG = a => (posW[a.pos || a.p.position] ?? 0.3) * goalShare(a.p.ability, lvl) * formShare(a.p) * sBias(a.p).goal * mult(a.p);
        const wA = a => (posWA[a.pos || a.p.position] ?? 0.3) * goalShare(a.p.ability, lvl) * formShare(a.p) * sBias(a.p).assist * mult(a.p);
        const bucket = (a, clubId) => statBucket(a.p, year, clubId, a.p.onLoanAt === clubId, false, compId);
        const side = (clubId, appear, n, conceded90, concededEt) => {
            appear = appear || [];
            lvl = teamLevel(clubId);
            const ghostAb = 1;   // an unmodelled team-mate plays at the team's level
            const ghosts = Math.max(0, 11 - appear.length);
            for (let i = 0; i < n; i++) {
                const total = appear.reduce((t, a) => t + wG(a), 0) + ghosts * 0.45 * ghostAb || 1;
                let x = Rng.next() * total, pick = null;
                for (const a of appear) { x -= wG(a); if (x <= 0) { pick = a; break; } }
                if (!pick) continue;   // an unmodelled team-mate scored
                pick.g = (pick.g || 0) + 1;
                const c = bucket(pick, clubId); c.goals += 1;
                if (pick.rating != null) { const up = RATING_PER_GOAL + standoutBonus(pick.g, pick.a) - standoutBonus(pick.g - 1, pick.a); pick.rating = Math.min(10, pick.rating + up); c.ratingSum += up; }
                if (Rng.next() < 0.7) {
                    const others = appear.filter(a => a !== pick), t2 = others.reduce((t, a) => t + wA(a) + 0.05, 0) + ghosts * 0.5 * ghostAb;
                    let y = Rng.next() * t2;
                    for (const a of others) {
                        y -= wA(a) + 0.05;
                        if (y <= 0) { a.a = (a.a || 0) + 1; const b = bucket(a, clubId); b.assists += 1; if (a.rating != null) { const up = RATING_PER_ASSIST + standoutBonus(a.g, a.a) - standoutBonus(a.g, a.a - 1); a.rating = Math.min(10, a.rating + up); b.ratingSum += up; } break; }
                    }
                }
            }
            // a clean sheet kept for 90 minutes, then lost in extra time
            if (conceded90 === 0 && concededEt > 0) appear.forEach(a => { if (a.p.position === 'GK') { const c = bucket(a, clubId); if (c.cs > 0) c.cs -= 1; } });
        };
        side(homeId, r.homeAppear, et.hg, r.ag, et.ag);
        side(awayId, r.awayAppear, et.ag, r.hg, et.hg);
        // the match log carries the full score and the new lines
        this._logClients(compId, homeId, awayId, r.hg + et.hg, r.ag + et.ag, r.homeAppear, r.awayAppear);
    },

    playCupTie(h, a, compId, isFinal) {
        let home = h, away = a;
        if (!isFinal) {
            const tierOf = id => { const c = Clubs.getClubById(id); return c ? c.tier : 99; };   // virtual minnows always host
            if (tierOf(h) < tierOf(a)) { home = a; away = h; }
        }
        const r = this.playMatch(home, away, compId, !isFinal, isFinal);   // a cup final fields the best XI
        const tie = { h: home, a: away, hg: r.hg, ag: r.ag, winner: r.winner };
        // level after 90': a FINAL plays extra time (which may decide it); anything else goes
        // straight to penalties (no ET for ordinary cup rounds). See _extraTime / _penScore.
        if (r.hg === r.ag) {
            const et = isFinal ? this._extraTime(home, away) : { hg: 0, ag: 0 };
            this._creditExtraTime(compId, home, away, r, et);   // the extra-time goals get scorers too
            if (et.hg !== et.ag) {
                tie.hg += et.hg; tie.ag += et.ag; tie.et = true;
                tie.winner = et.hg > et.ag ? home : away;
            } else {
                const [w, l] = this._penScore(); tie.pens = (r.winner === home) ? { h: w, a: l } : { h: l, a: w };
            }
        }
        // the final is a match the agent may be invited to attend (see js/attend.js). It runs the
        // clock to 120 whenever it went beyond 90 (extra time and/or pens).
        if (isFinal && typeof Attend !== 'undefined') {
            const m = Attend.consider('cup-final', compId, home, away, r, { pens: tie.pens, et: tie.et, winner: tie.winner, minutes: (tie.pens || tie.et) ? 120 : 90, score: { hg: tie.hg, ag: tie.ag }, regScore: { hg: r.hg, ag: r.ag } });
            if (m) tie._attendId = m.id;   // hide this final's score in the cup view until it's watched
        }
        return tie;
    },

    // ---------------- De kleine Beker ----------------
    _buildKleine() {
        const twd = this.shuffle(Clubs.getClubsByDivision('TWD').map(c => c.id));
        const drd = this.shuffle(Clubs.getClubsByDivision('DRD').map(c => c.id));
        const groups = [];
        for (let g = 0; g < 12; g++) {
            const teams = g < 6 ? [twd.pop(), twd.pop(), drd.pop()] : [twd.pop(), drd.pop(), drd.pop()];
            groups.push({
                teams,
                table: teams.map(id => ({ clubId: id, P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, cards: 0 })),
                fixtures: [[0, 1], [2, 0], [1, 2]],
                md: 0
            });
        }
        return { groups, results: [], remaining: [], groupDone: false, winner: null };
    },
    kleineGroupStep() {
        const K = GameState.league.kbek;
        K.groups.forEach(grp => {
            if (grp.md >= grp.fixtures.length) return;
            const [i, j] = grp.fixtures[grp.md];
            const h = grp.teams[i], a = grp.teams[j];
            const r = this.playMatch(h, a, 'KBEK', true);
            const rh = grp.table.find(x => x.clubId === h), ra = grp.table.find(x => x.clubId === a);
            rh.P++; ra.P++; rh.GF += r.hg; rh.GA += r.ag; ra.GF += r.ag; ra.GA += r.hg;
            if (r.hg > r.ag) { rh.W++; ra.L++; rh.Pts += 3; } else if (r.hg < r.ag) { ra.W++; rh.L++; ra.Pts += 3; } else { rh.D++; ra.D++; rh.Pts++; ra.Pts++; }
            rh.cards += Math.floor(Rng.next() * 4); ra.cards += Math.floor(Rng.next() * 4);
            grp.md++;
        });
    },
    // ---------------- FA Cup (England) ----------------
    _buildFACup() {
        const eng = Clubs.getClubsByCountry('England').map(c => c.id);
        const all = eng.concat(FACUP_VIRTUAL.map(v => v.id));   // 116 + 12 = 128
        return { remaining: this.shuffle(all), results: [], winner: null };
    },
    _facupRoundName(week) {
        return ({ 4: 'First round', 7: 'Second round', 15: 'Round of 16', 26: 'Round of 8', 32: 'Quarter-finals', 38: 'Semi-finals', 47: 'Final' })[week] || 'Round';
    },
    facupStep(week) {
        const F = GameState.league.facup; if (!F || F.winner) return;
        const pairs = this._drawOrBracket(F.remaining);
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, 'FACUP', week === 47);
            ties.push(t); winners.push(t.winner);
        });
        F.remaining = winners;
        F.results.push({ week, round: this._facupRoundName(week), ties });
        if (week === 47 || F.remaining.length <= 1) F.winner = F.remaining[0];
    },

    // ---------------- Lower Leagues Cup (England: National League group stage + League One/Two) ----------------
    // The 24 National League clubs contest 8 groups of 3; the top two of each group (16) join the
    // 48 League One + League Two clubs for a 64-team knockout. The Championship is not involved.
    _buildLLC() {
        const nat = this.shuffle(Clubs.getClubsByDivision('Natleague').map(c => c.id)); // 24
        const groups = [];
        for (let g = 0; g < 8 && nat.length >= 3; g++) {
            const teams = [nat.pop(), nat.pop(), nat.pop()];
            groups.push({
                teams,
                table: teams.map(id => ({ clubId: id, P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, cards: 0 })),
                fixtures: [[0, 1], [0, 2], [1, 2]],
                md: 0
            });
        }
        // League One + League Two enter directly at the first knockout round (48 clubs)
        const direct = ['LEAGUE1', 'LEAGUE2'].reduce((a, d) => a.concat(Clubs.getClubsByDivision(d).map(c => c.id)), []);
        return { groups, direct, results: [], remaining: [], groupDone: false, winner: null };
    },
    _llcPlayFixture(grp) {
        if (grp.md >= grp.fixtures.length) return;
        const [i, j] = grp.fixtures[grp.md];
        const h = grp.teams[i], a = grp.teams[j];
        const r = this.playMatch(h, a, 'LLC', true);
        const rh = grp.table.find(x => x.clubId === h), ra = grp.table.find(x => x.clubId === a);
        rh.P++; ra.P++; rh.GF += r.hg; rh.GA += r.ag; ra.GF += r.ag; ra.GA += r.hg;
        if (r.hg > r.ag) { rh.W++; ra.L++; rh.Pts += 3; } else if (r.hg < r.ag) { ra.W++; rh.L++; ra.Pts += 3; } else { rh.D++; ra.D++; rh.Pts++; ra.Pts++; }
        rh.cards += Math.floor(Rng.next() * 4); ra.cards += Math.floor(Rng.next() * 4);
        grp.md++;
    },
    llcGroupStep(week) {
        const C = GameState.league.llc; if (!C) return;
        if (week === 4) { C.groups.forEach(grp => { this._llcPlayFixture(grp); this._llcPlayFixture(grp); }); }   // two of the three group games
        else if (week === 7) {
            C.groups.forEach(grp => this._llcPlayFixture(grp));                                                  // final group game
            // top two of each group (8×2 = 16) join the 48 League One/Two clubs -> 64-team knockout
            const qualifiers = C.groups.reduce((a, grp) => { const s = this._kSort(grp.table); return a.concat([s[0].clubId, s[1].clubId]); }, []);
            C.remaining = this.shuffle(qualifiers.concat(C.direct || []));
            C.groupDone = true;
        }
    },
    _llcRoundName(week) { return ({ 11: 'Round of 64', 15: 'Round of 32', 26: 'Round of 16', 32: 'Quarter-finals', 38: 'Semi-finals', 47: 'Final' })[week] || 'Round'; },
    llcKOStep(week) {
        const C = GameState.league.llc; if (!C || C.winner || !C.groupDone) return;
        const pairs = this._drawOrBracket(C.remaining);
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); return; }
            const t = this.playCupTie(h, a, 'LLC', week === 47);
            ties.push(t); winners.push(t.winner);
        });
        C.remaining = winners;
        C.results.push({ week, round: this._llcRoundName(week), ties });
        if (week === 47 || C.remaining.length <= 1) C.winner = C.remaining[0];
    },
    clubPosition(clubId) {
        const club = Clubs.getClubById(clubId);
        if (!club || !GameState.league || !GameState.league.tables) return null;
        const div = club.division;
        const T = GameState.league.tables[div];
        if (!T || !T.length) return null;
        const sorted = [...T].sort((a, b) => b.Pts - a.Pts || (b.GF - b.GA) - (a.GF - a.GA) || b.GF - a.GF);
        const idx = sorted.findIndex(r => r.clubId === clubId);
        if (idx < 0) return null;
        return { pos: idx + 1, total: sorted.length, div, divName: (COMPETITIONS[div] || {}).name || div, pts: sorted[idx].Pts, played: sorted[idx].P };
    },
    _kSort(table) {
        return [...table].sort((a, b) => b.Pts - a.Pts || (b.GF - b.GA) - (a.GF - a.GA) || b.GF - a.GF || a.GA - b.GA || a.cards - b.cards || (Rng.next() - 0.5));
    },
    seedKleineKO() {
        const K = GameState.league.kbek;
        const winners = [], seconds = [];
        K.groups.forEach(grp => { const s = this._kSort(grp.table); winners.push(s[0].clubId); seconds.push(s[1]); });
        seconds.sort((a, b) => b.Pts - a.Pts || (b.GF - b.GA) - (a.GF - a.GA) || b.GF - a.GF || a.GA - b.GA || a.cards - b.cards || (Rng.next() - 0.5));
        K.remaining = this.shuffle(winners.concat(seconds.slice(0, 4).map(r => r.clubId)));
    },
    _kleineRoundName(week) { return ({ 26: 'Round of 16', 32: 'Quarter-finals', 38: 'Semi-finals', 47: 'Final' })[week]; },
    kleineKOStep(week) {
        const K = GameState.league.kbek; if (!K || K.winner) return;
        const pairs = this._drawOrBracket(K.remaining);
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); return; }
            const t = this.playCupTie(h, a, 'KBEK', week === 47);
            ties.push(t); winners.push(t.winner);
        });
        K.remaining = winners;
        K.results.push({ week, round: this._kleineRoundName(week), ties });
        if (week === 47 || K.remaining.length <= 1) K.winner = K.remaining[0];
    },

    // ---------------- promotion play-offs (week 46) ----------------
    playPlayoffs() {
        const L = GameState.league;
        ['EED', 'TWD', 'DRD'].forEach(div => {
            const blue = this.promoStructure(div).blue;
            if (blue.length < 4) { L.playoffs[div] = null; return; }
            const [b1, b2, b3, b4] = blue;   // ordered by league finish (best seed first)
            const sf1 = this._poMatch(b1, b4), sf2 = this._poMatch(b2, b3);
            const t = this.sortedTable(div); const seed = id => t.findIndex(r => r.clubId === id);
            const home = seed(sf1.winner) <= seed(sf2.winner) ? sf1.winner : sf2.winner;
            const away = home === sf1.winner ? sf2.winner : sf1.winner;
            const final = this._poFinalRec(home, away);
            L.playoffs[div] = { sf: [sf1, sf2], final, winner: final.winner };
        });
    },

    YOUTH_CAP: { ERE: 0, EED: Infinity, TWD: 5, DRD: 4 },
    // Max reserve/B-team sides allowed per division, mirroring the caps the promotion/relegation code
    // enforces at each boundary (NL YOUTH_CAP above; German _promoteRespectingReserves 0/0/3/5/5;
    // Spanish _capReserves 0/2/4/∞; Swiss 0/0/4/6/∞; England & Italy have no reserve sides at all).
    // Consumed by the Customize editor's exit validation so a custom day-one layout can't smuggle more
    // B-teams into a division than the engine permits. Divisions with no explicit rule (France/Portugal/
    // Belgium floors) fall back in reserveCapFor() to their shipped day-one reserve count.
    RESERVE_CAP: {
        ERE: 0, EED: Infinity, TWD: 5, DRD: 4,
        PREM: 0, CHAMP: 0, LEAGUE1: 0, LEAGUE2: 0, Natleague: 0,
        BUNDES: 0, '2BUNDES': 0, '3LIGA': 3, REGIONAL1: 5, REGIONAL2: 5, REGIONAL3: Infinity,
        LaLiga: 0, LaLiga2: 2, PrimeraSup: 4, PrimeraInf: Infinity, Segunda: Infinity,
        SuperLeagueCH: 0, ChallengeLeague: 0, PromotionLeague: 4, '1.LigaCH': 6, '2.LigaCH': Infinity,
        SerieA: 0, SerieB: 0, SerieC: 0, SerieD: 0
    },
    _dayOneReserveCount: null,
    reserveCapFor(divId) {
        if (this.RESERVE_CAP[divId] != null) return this.RESERVE_CAP[divId];
        // no explicit engine cap (e.g. FR/PT/BE tiers): fall back to the shipped day-one reserve count,
        // so customization can never pile MORE B-sides into a division than the world was built with.
        if (!this._dayOneReserveCount) {
            const m = {};
            (Clubs.allClubs || []).forEach(c => { if (isReserveClub(c.id)) m[c.division] = (m[c.division] || 0) + 1; });
            this._dayOneReserveCount = m;
        }
        return this._dayOneReserveCount[divId] != null ? this._dayOneReserveCount[divId] : Infinity;
    },
    _destDivOf(srcDiv) { return { EED: 'ERE', TWD: 'EED', DRD: 'TWD' }[srcDiv]; },
    // ordered promotion picture for a division: who is green (direct), who is blue (play-off), who is denied
    promoStructure(srcDiv) {
        const destDiv = this._destDivOf(srcDiv);
        const sorted = this.sortedTable(srcDiv).map(r => r.clubId);
        const isY = id => isReserveClub(id);
        const parentDivOf = id => { const par = parentClubForReserve(id); return par ? par.division : null; };
        const cap = this.YOUTH_CAP[destDiv];
        // reserve sides already guaranteed to sit in destDiv next season (survivors + relegated-in from above)
        const destSorted = this.sortedTable(destDiv).map(r => r.clubId);
        const destSurvReserves = (destDiv === 'ERE' ? destSorted : destSorted.slice(0, destSorted.length - 3)).filter(isY).length;
        const aboveDiv = { EED: 'ERE', TWD: 'EED', DRD: 'TWD' }[destDiv] || null;
        const relegInReserves = aboveDiv ? this.sortedTable(aboveDiv).map(r => r.clubId).slice(-3).filter(isY).length : 0;
        let reservesInDest = destSurvReserves + relegInReserves;
        const green = [], blue = [], denied = [];
        for (const id of sorted) {
            let elig = true;
            if (isY(id)) {
                if (destDiv === 'ERE') elig = false;                 // never a reserve side in the Eredivisie
                else if (parentDivOf(id) === destDiv) elig = false;  // can't join the first team's own division
                else if (reservesInDest + 1 > cap) elig = false;     // division reserve cap reached
            }
            if (elig) { (green.length < 2 ? green : blue).push(id); if (isY(id)) reservesInDest++; }
            else if (isY(id) && sorted.indexOf(id) < 6) denied.push(id);
            if (green.length + blue.length >= 6) break;
        }
        return { green, blue: blue.slice(0, 4), denied };
    },
    computeProRel() {
        const L = GameState.league; if (!L) return null;
        const poW = d => (L.playoffs && L.playoffs[d]) ? L.playoffs[d].winner : null;
        const ord = d => this.sortedTable(d).map(r => r.clubId);
        const ere = ord('ERE'), eed = ord('EED'), twd = ord('TWD'), drd = ord('DRD');
        const ereDown = ere.slice(-3), eedDown = eed.slice(-3), twdDown = twd.slice(-3);
        const sEED = this.promoStructure('EED'), sTWD = this.promoStructure('TWD'), sDRD = this.promoStructure('DRD');
        // always promote exactly 3 (auto + play-off winner, topped up by league order) so promotions match relegations and sizes never drift
        const promoted = (s, pw, ordered) => {
            const out = [...s.green];
            const w = (pw && s.blue.includes(pw)) ? pw : s.blue[0];
            if (w && !out.includes(w)) out.push(w);
            for (const id of ordered) { if (out.length >= 3) break; if (!out.includes(id)) out.push(id); }
            return out.slice(0, 3);
        };
        const eedUp = promoted(sEED, poW('EED'), eed), twdUp = promoted(sTWD, poW('TWD'), twd), drdUp = promoted(sDRD, poW('DRD'), drd);
        const notes = [...sEED.denied.map(id => ({ div: 'EED', clubId: id })), ...sTWD.denied.map(id => ({ div: 'TWD', clubId: id })), ...sDRD.denied.map(id => ({ div: 'DRD', clubId: id }))];
        return {
            year: GameState.seasonStartYear, ere, eed, twd, drd, ereDown, eedDown, twdDown, eedUp, twdUp, drdUp,
            marks: { EED: { green: sEED.green, blue: sEED.blue }, TWD: { green: sTWD.green, blue: sTWD.blue }, DRD: { green: sDRD.green, blue: sDRD.blue } },
            notes
        };
    },
    // promoted clubs edge up in prestige, relegated clubs edge down — gently, so standings stay
    // coherent season to season. Together with applyHonoursRep it moves the anchor reputation, and
    // total anchor drift is capped at baseRep±10 so serial yo-yo clubs can't run away from their
    // division's reputation band (runtime reputation = anchor + fading client legacy).
    _repDrift(ups, downs) {
        const nudge = (id, dir) => {
            const c = Clubs.getClubById(id); if (!c) return;
            if (c.anchorRep == null) c.anchorRep = c.reputation;
            if (c.baseRep == null) c.baseRep = c.anchorRep;
            const lo = Math.max(20, c.baseRep - 10), hi = Math.min(95, c.baseRep + 10);
            const before = c.anchorRep;
            c.anchorRep = Math.max(lo, Math.min(hi, c.anchorRep + dir));
            // the moving reputation shifts by the same amount, preserving any client-earned excess
            c.reputation = Math.max(20, Math.min(95, c.reputation + (c.anchorRep - before)));
        };
        // promotion is +1 (the title's +1 comes from applyHonoursRep); a SURPRISE promotion (rated at least 4 places
        // below the division's last promotion place) adds +1 more, temporary for 2 seasons. Relegation costs -2 for a
        // club rated in the top half of its division before the season (a real fall), -1 for one expected down there.
        (ups || []).forEach(id => { this._honourNudge(id, +this.HONOURS.promo); this._surprisePromo(id); });
        (downs || []).forEach(id => { const p = this._preRank(id); nudge(id, p && p.rank <= p.size / 2 ? -2 : -1); });
    },
    // the lowest place that can still go up (directly or through a play-off), per division
    PROMO_LAST: { EED: 6, TWD: 6, DRD: 6, CHAMP: 6, LEAGUE1: 6, LEAGUE2: 6, Natleague: 7, '2BUNDES': 3, '3LIGA': 3, REGIONAL1: 4, REGIONAL2: 4, REGIONAL3: 4,
        LaLiga2: 6, PrimeraSup: 7, PrimeraInf: 7, Segunda: 7, ChallengeLeague: 2, PromotionLeague: 2, '1.LigaCH': 6, '2.LigaCH': 7,
        SerieB: 8, SerieC: 9, SerieD: 9, Ligue2: 5, Ligue3: 5, Ligue4: 6, Ligue5: 7, LigaPortugal2: 3, Liga3: 3, Liga4: 4,
        ChallengerProLeague: 3, BelgianDivision1: 3, BelgianDivision2: 4 },
    _promoLast(div) {
        if (this.PROMO_LAST[div]) return this.PROMO_LAST[div];
        const cc = this._customCountries().find(x => x.divIds.includes(div));
        return cc ? [0, 6, 6, 7][cc.divIds.indexOf(div)] || 6 : 4;
    },
    // a club's pre-season rating place in the division it just played in (the tables are still last season's)
    _preRank(id) {
        const L = GameState.league; if (!L || !L.tables) return null;
        const div = Object.keys(L.tables).find(d => (L.tables[d] || []).some(r => r.clubId === id)); if (!div) return null;
        const pre = L.preRep || {}, rep = x => pre[x] != null ? pre[x] : ((Clubs.getClubById(x) || {}).reputation || 0);
        return { div, size: L.tables[div].length, rank: L.tables[div].filter(r => rep(r.clubId) > rep(id)).length + 1 };   // level reputations share a place
    },
    _surprisePromo(id) {
        const L = GameState.league, p = this._preRank(id); if (!p) return;
        const div = p.div, rank = p.rank;
        if (rank >= this._promoLast(div) + 4 && this._honourNudge(id, +1, this.HONOURS.titleTempSeasons))
            (L.honoursRepLog = L.honoursRepLog || []).push({ kind: 'promo', club: id, div, rank });
    },
    // ================= reputation from honours (run at the rollover, before promotion/relegation) =================
    // Every result is judged against the pre-season reputations (GameState.league.preRep):
    //  - league title (top divisions): the favourite winning changes nothing; anyone else +1, a champion
    //    from outside the country's favourites (HONOURS.underdog: England 6, Germany 1, ...) +2 (the 2nd point
    //    temporary, 2 seasons). Zero-sum: the same is taken
    //    from the division's worst flop (furthest below its expected place).
    //  - main national cup: a winner outside the country's 4 favourites +1 temporary (3 seasons); nobody pays.
    //  - Europe (all three cups alike): the 36 clubs ranked by reputation; finish in the knockout
    //    rounds more than 8 places above that seeding +1, more than 8 below it -1; the final +1 more;
    //    winning adds +2 (Champions Cup) / +1 (the other two) on top.
    //  - fading: a club above its starting reputation drops 1 if it finished below what its reputation
    //    predicted; one below it climbs 1 if it finished at or above. A one-off surprise fades, a club that
    //    keeps performing keeps it.
    // Gains never take a club's base reputation above 90 (clients still can) and all of it stays within
    // ±10 of where the club started.
    // underdog: how many favourites a top-division champion must come from below to earn the +2
    HONOURS: { titleTempSeasons: 2, cupTempSeasons: 3, euMargin: 8, euFinal: 1, euWin: { UCL: 2, UEL: 1, UECL: 1 }, ceiling: 90, window: 10,
        promo: 1, lowerTitle: 1,
        underdog: { England: 6, Spain: 3, Netherlands: 3, Switzerland: 3, Germany: 1, France: 1, Portugal: 3, Belgium: 4, Italy: 4 }, underdogDefault: 4 },
    _permAnchor(c) { return (c.anchorRep != null ? c.anchorRep : c.reputation) - (c.repTemp || []).reduce((s, t) => s + t.amt, 0); },
    // move a club's base reputation (and its live one with it), within the window and under the ceiling
    _honourNudge(id, d, tempSeasons) {
        const c = Clubs.getClubById(id); if (!c || !d) return 0;
        if (c.anchorRep == null) c.anchorRep = c.reputation;
        if (c.baseRep == null) c.baseRep = c.anchorRep;
        const W = this.HONOURS.window, before = c.anchorRep;
        const lo = Math.max(20, c.baseRep - W), hi = Math.min(this.HONOURS.ceiling, 95, c.baseRep + W);
        // a gain stops at the window / the ceiling (never pulling a club already above it down); a loss at the window floor
        c.anchorRep = d > 0 ? Math.min(before + d, Math.max(before, hi)) : Math.max(before + d, Math.min(before, lo));
        const applied = c.anchorRep - before;
        if (!applied) return 0;
        c.reputation = Math.max(20, Math.min(95, c.reputation + applied));
        if (tempSeasons) (c.repTemp = c.repTemp || []).push({ amt: applied, until: GameState.seasonStartYear + tempSeasons });
        return applied;
    },
    applyHonoursRep() {
        const L = GameState.league; if (!L || !L.tables) return null;
        const H = this.HONOURS, year = GameState.seasonStartYear, pre = L.preRep || {};
        const repOf = id => pre[id] != null ? pre[id] : ((Clubs.getClubById(id) || {}).reputation || (typeof findVirtualClub === 'function' && (findVirtualClub(id) || {}).reputation) || 50);
        const log = [];
        // a club's place in an expectation list: clubs level on reputation share a place (three clubs
        // on 90 are all favourites), so 0 = nobody is rated above him
        const placeIn = (id, ids) => ids.filter(x => repOf(x) > repOf(id)).length;
        // 1) temporary bonuses that run out now
        Clubs.allClubs.forEach(c => {
            if (!c.repTemp || !c.repTemp.length) return;
            const keep = [];
            c.repTemp.forEach(t => {
                if (t.until > year) { keep.push(t); return; }
                const before = c.anchorRep; c.anchorRep = Math.max(20, Math.min(95, c.anchorRep - t.amt));
                c.reputation = Math.max(20, Math.min(95, c.reputation + (c.anchorRep - before)));
            });
            c.repTemp = keep;
        });
        // 2) fading, against each division's expected order
        const expectedOrder = div => Clubs.getClubsByDivision(div).map(c => c.id).sort((a, b) => repOf(b) - repOf(a));
        Object.keys(L.tables).forEach(div => {
            const exp = expectedOrder(div), act = this.sortedTable(div).map(r => r.clubId);
            act.forEach((id, i) => {
                const c = Clubs.getClubById(id); if (!c || c.baseRep == null) return;
                const perm = this._permAnchor(c), e = placeIn(id, exp);
                if (perm > c.baseRep && i > e) this._honourNudge(id, -1);
                else if (perm < c.baseRep && i <= e) this._honourNudge(id, +1);
            });
        });
        // 3) top-division titles: zero-sum, the worst flop pays
        Object.keys(COUNTRY_DIVS || {}).forEach(country => {
            const div = (COUNTRY_DIVS[country] || [])[0]; if (!div || !L.tables[div]) return;
            const exp = expectedOrder(div), act = this.sortedTable(div).map(r => r.clubId);
            const champ = act[0], rank = champ ? placeIn(champ, exp) : 0;
            if (!champ || rank <= 0) return;   // a favourite won (or no table): nothing changes
            const amount = rank >= (H.underdog[country] || H.underdogDefault) ? 2 : 1;
            let flop = null, worst = 0;
            act.forEach((id, i) => { if (id === champ) return; const gap = i - placeIn(id, exp); if (gap > worst || (gap === worst && flop && repOf(id) > repOf(flop))) { worst = gap; flop = id; } });
            this._honourNudge(champ, +1); if (flop) this._honourNudge(flop, -1);
            if (amount === 2) { this._honourNudge(champ, +1, H.titleTempSeasons); if (flop) this._honourNudge(flop, -1, H.titleTempSeasons); }
            log.push({ kind: 'title', country, champ, rank: rank + 1, flop, amount });
        });
        // 3b) lower-division titles: +1 for every champion (promotion adds its own +1 in _repDrift)
        const topDivs = new Set(Object.values(COUNTRY_DIVS).map(d => d[0]).concat(this._customCountries().map(cc => cc.divIds[0])));
        Object.keys(L.tables).forEach(div => {
            if (topDivs.has(div)) return;
            const champ = (this.sortedTable(div)[0] || {}).clubId;
            if (champ && this._honourNudge(champ, H.lowerTitle)) log.push({ kind: 'lowerTitle', div, champ });
        });
        // 4) main national cups: a surprise winner +1 for 3 seasons, nobody pays
        const cups = [];
        TOP_TIER_CUPS.forEach(k => { if (k !== 'lichcup' && L[k] && L[k].winner) cups.push(L[k].winner); });
        Object.values(L.customCups || {}).forEach(cu => { if (cu && cu.higher && cu.higher.winner) cups.push(cu.higher.winner); });
        cups.forEach(w => {
            const c = Clubs.getClubById(w); if (!c) return;
            const pool = Clubs.allClubs.filter(x => x.country === c.country && !isReserveClub(x.id)).map(x => x.id);
            // not one of the 4 favourites (level reputations share a place)
            if (placeIn(w, pool) >= 4) { this._honourNudge(w, +1, H.cupTempSeasons); log.push({ kind: 'cup', club: w }); }
        });
        // 5) Europe: finishing order (stage reached, then league-phase place) against the seeding
        const ed = L.europe;
        if (ed && ed.comps && typeof Europe !== 'undefined' && Europe.bestStages) {
            const best = Europe.bestStages(ed);
            ['UCL', 'UEL', 'UECL'].forEach(k => {
                const c = ed.comps[k]; if (!c || !c.table || !c.table.length) return;
                const lpPos = {}; (c.ranked || c.table).forEach((r, i) => { lpPos[typeof r === 'string' ? r : r.clubId] = i; });   // ranked = ids, table = rows
                const ids = c.table.map(r => r.clubId), stage = best[k] || {};
                const seed = ids.slice().sort((a, b) => repOf(b) - repOf(a));
                const finish = ids.slice().sort((a, b) => (stage[b] || 0) - (stage[a] || 0) || (lpPos[a] - lpPos[b]));
                finish.forEach((id, i) => {
                    if (!Clubs.getClubById(id)) return;   // a pooled club from a country outside the game
                    const f = i + 1, s = placeIn(id, seed) + 1, st = stage[id] || 0;
                    let d = 0;
                    if (st >= 2 && s - f > H.euMargin) d += 1;          // beat the seeding, in the knockout rounds
                    if (f - s > H.euMargin) d -= 1;                      // fell well short of it
                    if (st >= 6) d += H.euFinal;                         // reached the final
                    if (st >= 7) d += H.euWin[k];                        // won it
                    if (d) { this._honourNudge(id, d); log.push({ kind: 'europe', comp: k, club: id, seed: s, finish: f, d }); }
                });
            });
        }
        L.honoursRepLog = log;
        return log;
    },
    applyPromotionRelegation() {
        const c = this.computeProRel();
        if (c) {
            const move = (arr, div) => arr.forEach(id => Clubs.setDivision(id, div));
            move(c.ereDown, 'EED'); move(c.eedUp, 'ERE');
            move(c.eedDown, 'TWD'); move(c.twdUp, 'EED');
            move(c.twdDown, 'DRD'); move(c.drdUp, 'TWD');
            this._repDrift([...c.eedUp, ...c.twdUp, ...c.drdUp], [...c.ereDown, ...c.eedDown, ...c.twdDown]);
        }
        this.applyPromotionRelegationEngland();
        this.applyPromotionRelegationGermany();
        this.applyPromotionRelegationSpain();
        this.applyPromotionRelegationSwiss();
        this.applyPromotionRelegationItaly();
        this.applyPromotionRelegationFrance();
        this.applyPromotionRelegationPortugal();
        this.applyPromotionRelegationBelgium();
        this._customCountries().forEach(cc => this.applyPromotionRelegationCustom(cc));
        return c;
    },

    // ---------------- England: play-offs + promotion/relegation ----------------
    _poSeries(seeds, div) {
        // 4-team play-off (seeds = [s1,s2,s3,s4] by league finish): SF s1vs4 (3v6) & s2vs3 (4v5), then final
        const sf1 = this._poMatch(seeds[0], seeds[3]), sf2 = this._poMatch(seeds[1], seeds[2]);
        const order = this.sortedTable(div).map(r => r.clubId); const seed = id => order.indexOf(id);
        const home = seed(sf1.winner) <= seed(sf2.winner) ? sf1.winner : sf2.winner;
        const away = home === sf1.winner ? sf2.winner : sf1.winner;
        const final = this._poFinalRec(home, away);
        return { sf: [sf1, sf2], final, winner: final.winner };
    },
    playPlayoffsEngland() {
        const L = GameState.league;
        ['CHAMP', 'LEAGUE1', 'LEAGUE2'].forEach(div => {
            const t = this.sortedTable(div).map(r => r.clubId);
            if (t.length < 6) { L.playoffs[div] = null; return; }
            L.playoffs[div] = this._poSeries([t[2], t[3], t[4], t[5]], div);   // places 3,4,5,6
        });
        // National League: places 2-7. Eliminators 4v7 and 5v6; winners meet 3 and 2 in the semis.
        const div = 'Natleague', t = this.sortedTable(div).map(r => r.clubId);
        if (t.length >= 7) {
            const e1 = this._poMatch(t[3], t[6]), e2 = this._poMatch(t[4], t[5]);   // 4 v 7, 5 v 6
            const sf1 = this._poMatch(t[2], e1.winner), sf2 = this._poMatch(t[1], e2.winner);   // 3 v winner(4v7), 2 v winner(5v6)
            const seed = id => t.indexOf(id);
            const home = seed(sf1.winner) <= seed(sf2.winner) ? sf1.winner : sf2.winner;
            const away = home === sf1.winner ? sf2.winner : sf1.winner;
            const final = this._poFinalRec(home, away);
            L.playoffs[div] = { elim: [e1, e2], sf: [sf1, sf2], final, winner: final.winner };
        } else L.playoffs[div] = null;
    },
    applyPromotionRelegationEngland() {
        const L = GameState.league;
        if (!L.tables.PREM) return null;
        const ord = d => this.sortedTable(d).map(r => r.clubId);
        const prem = ord('PREM'), champ = ord('CHAMP'), l1 = ord('LEAGUE1'), l2 = ord('LEAGUE2'), nl = ord('Natleague');
        const poW = d => (L.playoffs && L.playoffs[d]) ? L.playoffs[d].winner : null;
        const take = (n, autos, pw, ordered) => {
            const o = []; autos.forEach(id => { if (id && !o.includes(id)) o.push(id); });
            if (pw && !o.includes(pw)) o.push(pw);
            for (const id of ordered) { if (o.length >= n) break; if (!o.includes(id)) o.push(id); }
            return o.slice(0, n);
        };
        const champUp = take(3, [champ[0], champ[1]], poW('CHAMP'), champ);
        const l1Up = take(3, [l1[0], l1[1]], poW('LEAGUE1'), l1);
        const l2Up = take(3, [l2[0], l2[1]], poW('LEAGUE2'), l2);
        const nlUp = take(2, [nl[0]], poW('Natleague'), nl);
        const premDown = prem.slice(-3), champDown = champ.slice(-3), l1Down = l1.slice(-3), l2Down = l2.slice(-2);
        const move = (arr, div) => arr.forEach(id => Clubs.setDivision(id, div));
        move(premDown, 'CHAMP'); move(champUp, 'PREM');
        move(champDown, 'LEAGUE1'); move(l1Up, 'CHAMP');
        move(l1Down, 'LEAGUE2'); move(l2Up, 'LEAGUE1');
        move(l2Down, 'Natleague'); move(nlUp, 'LEAGUE2');
        this._repDrift([...champUp, ...l1Up, ...l2Up, ...nlUp], [...premDown, ...champDown, ...l1Down, ...l2Down]);
        L.prorelEng = { premDown, champUp, champDown, l1Up, l1Down, l2Up, l2Down, nlUp };
        return L.prorelEng;
    },

    // ================= GERMANY =================
    // ---- DFB Pokal: all 6 German leagues; top-3-tier seeded (drawn away) & kept apart in round 1 ----
    _buildDFB() {
        const seeded = [];
        ['BUNDES', '2BUNDES', '3LIGA'].forEach(d => seeded.push(...Clubs.getClubsByDivision(d).map(c => c.id)));
        const lower = [];
        ['REGIONAL1', 'REGIONAL2', 'REGIONAL3'].forEach(d => lower.push(...Clubs.getClubsByDivision(d).map(c => c.id)));
        return { seeded, lower, remaining: null, results: [], winner: null };
    },
    _dfbRoundName(week) {
        return ({ 4: '1. Runde', 7: '2. Runde', 15: '3. Runde', 26: 'Achtelfinale', 32: 'Viertelfinale', 38: 'Halbfinale', 47: 'Finale' })[week] || 'Runde';
    },
    dfbStep(week) {
        const D = GameState.league.dfb; if (!D || D.winner) return;
        let pairs;
        if (week === 4) {
            const seeded = this.shuffle(D.seeded.slice()), lower = this.shuffle(D.lower.slice());
            pairs = [];
            seeded.forEach(s => { const h = lower.pop(); pairs.push(h != null ? [h, s] : [s, null]); });   // seeded away
            while (lower.length >= 2) pairs.push([lower.pop(), lower.pop()]);
            if (lower.length) pairs.push([lower.pop(), null]);
        } else {
            pairs = this._drawOrBracket(D.remaining);
        }
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, 'DFB', week === 47);
            ties.push(t); winners.push(t.winner);
        });
        D.remaining = winners;
        D.results.push({ week, round: this._dfbRoundName(week), ties });
        if (week === 47 || D.remaining.length <= 1) D.winner = D.remaining[0];
    },

    // ---- Landespokal: RL1+RL2 play 2 rounds, survivors merge with 3.Liga into the main bracket ----
    _buildLandespokal() {
        const rl = [];
        ['REGIONAL1', 'REGIONAL2'].forEach(d => rl.push(...Clubs.getClubsByDivision(d).map(c => c.id)));
        return { remaining: this.shuffle(rl), merged: false, results: [], winner: null };
    },
    _lpokalRoundName(week) {
        return ({ 4: '1. Runde', 7: '2. Runde', 15: '3. Runde', 26: 'Achtelfinale', 32: 'Viertelfinale', 38: 'Halbfinale', 47: 'Finale' })[week] || 'Runde';
    },
    lpokalStep(week) {
        const P = GameState.league.lpokal; if (!P || P.winner) return;
        if (week === 15 && !P.merged) {
            P.remaining = this.shuffle(P.remaining.concat(Clubs.getClubsByDivision('3LIGA').map(c => c.id)));
            P.merged = true;
        }
        const pairs = this._drawOrBracket(P.remaining);
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, 'LPOKAL', week === 47);
            ties.push(t); winners.push(t.winner);
        });
        P.remaining = winners;
        P.results.push({ week, round: this._lpokalRoundName(week), ties });
        if (week === 47 || P.remaining.length <= 1) P.winner = P.remaining[0];
    },

    // ---- German relegation: two-legged ties (higher seed hosts leg 2), penalties if level on aggregate ----
    // A two-legged tie, decomposed so the DECIDING leg (leg 2) can be intercepted and live-simmed
    // ("Attend the Final") while leg 1 is always quick-simmed. `_twoLeggedTie` composes the two and
    // is behaviourally identical to before — every existing caller is unaffected.
    _twoLeggedTie(aId, bId, comp) {
        return this._twoLeggedLeg2(this._twoLeggedLeg1(aId, bId, comp));
    },
    // Leg 1 (away for a). Returns the state the decider needs, with the first-leg score.
    _twoLeggedLeg1(aId, bId, comp) {
        const l1 = this.playMatch(bId, aId, comp, true);
        return { a: aId, b: bId, comp, leg1: { h: bId, a: aId, hg: l1.hg, ag: l1.ag } };
    },
    // Fold a single-match leg-2 result (r is oriented home = a) into the aggregate and settle the
    // tie. Kept separate from playing the match so an attended (live-simmed) leg 2 resolves the tie
    // through exactly this path — the result feeds season processing identically to a quick sim.
    _twoLeggedResolve(state, r) {
        const l1 = state.leg1;
        const aggA = l1.ag + r.hg, aggB = l1.hg + r.ag;
        let winner, pens = null;
        if (aggA > aggB) winner = state.a;
        else if (aggB > aggA) winner = state.b;
        else { const sA = this.clubStrength(state.a), sB = this.clubStrength(state.b); winner = (Rng.next() < sA / (sA + sB)) ? state.a : state.b; const [w, l] = this._penScore(); pens = winner === state.a ? { winner, a: w, b: l } : { winner, a: l, b: w }; }
        return { a: state.a, b: state.b, leg1: l1, leg2: { h: state.a, a: state.b, hg: r.hg, ag: r.ag }, aggA, aggB, winner, pens };
    },
    // Leg 2 (home for a), quick-simmed, then resolved.
    _twoLeggedLeg2(state) {
        return this._twoLeggedResolve(state, this.playMatch(state.a, state.b, state.comp, true));
    },
    // A two-legged PROMOTION PLAY-OFF final. Decomposed so the deciding leg (leg 2) is the one the
    // agent may attend, with the first-leg score carried for the invitation prose. Returns the same
    // tie shape as _twoLeggedTie, plus _attendId on it (so the leagues view can hide the result).
    _twoLeggedFinal(aId, bId, comp) {
        const state = this._twoLeggedLeg1(aId, bId, comp);
        const r2 = this.playMatch(aId, bId, comp, true);   // the deciding leg, home = a
        const tie = this._twoLeggedResolve(state, r2);
        if (typeof Attend !== 'undefined') {
            const l1 = state.leg1;   // { h: bId, a: aId, hg, ag }
            // a level aggregate goes to (scoreless) extra time, then penalties — carry that through so
            // the live view runs the clock to 120 and plays the shootout instead of stopping at 90
            const wentToPens = !!tie.pens;
            const m = Attend.consider('playoff-final', comp, aId, bId, r2, {
                minutes: wentToPens ? 120 : 90, et: wentToPens, pens: tie.pens || null,
                winner: tie.winner, score: { hg: r2.hg, ag: r2.ag },
                firstLeg: { scored: l1.ag, conceded: l1.hg },   // leg-2 home (aId) perspective; flipped for an away inviter
            });
            if (m) tie._attendId = m.id;
        }
        return tie;
    },
    // Capture a SINGLE-MATCH promotion play-off final; returns the attend id to stamp on the tie.
    // A single-match play-off game (semi-final, eliminator, final) can't end level: a final plays extra
    // time, then (or straight away for any other round) penalties, like a cup tie. The score includes
    // extra-time goals; `pens` / `et` are what the play-off views show next to it. `_r` is the raw
    // match (its appearances) for an attended final.
    _poMatch(home, away, isFinal) {
        const r = this.playMatch(home, away, 'PO', true, !!isFinal);
        const t = { h: home, a: away, hg: r.hg, ag: r.ag, winner: r.winner };
        if (r.hg === r.ag) {
            const et = isFinal ? this._extraTime(home, away) : { hg: 0, ag: 0 };
            this._creditExtraTime('PO', home, away, r, et);
            if (et.hg !== et.ag) { t.hg += et.hg; t.ag += et.ag; t.et = true; t.winner = et.hg > et.ag ? home : away; }
            else { const [w, l] = this._penScore(); t.pens = (r.winner === home) ? { h: w, a: l } : { h: l, a: w }; }
        }
        Object.defineProperty(t, '_r', { value: r, enumerable: false });   // never saved
        return t;
    },
    // a single-match play-off FINAL as stored: its result (with ET / pens) and the attend id
    _poFinalRec(home, away) {
        const f = this._poMatch(home, away, true);
        const rec = { h: home, a: away, hg: f.hg, ag: f.ag, winner: f.winner };
        if (f.pens) rec.pens = f.pens;
        if (f.et) rec.et = true;
        rec._attendId = this._captureSinglePoFinal(home, away, f._r, f);
        return rec;
    },
    _captureSinglePoFinal(home, away, r, tie) {
        if (typeof Attend === 'undefined') return undefined;
        const long = tie && (tie.pens || tie.et);
        const m = Attend.consider('playoff-final', 'PO', home, away, r, tie
            ? { minutes: long ? 120 : 90, et: !!long, pens: tie.pens || null, winner: tie.winner, score: { hg: tie.hg, ag: tie.ag }, regScore: { hg: r.hg, ag: r.ag } }
            : { minutes: 90 });
        return m ? m.id : undefined;
    },
    playGermanRelegation() {
        const L = GameState.league;
        if (!L.tables.BUNDES) { L.germanReleg = null; return; }
        const B = this.sortedTable('BUNDES').map(r => r.clubId);
        const B2 = this.sortedTable('2BUNDES').map(r => r.clubId);
        const L3 = this.sortedTable('3LIGA').map(r => r.clubId);
        const top = (B.length >= 16 && B2.length >= 3) ? this._twoLeggedTie(B[15], B2[2], 'GRELEG') : null;
        const bottom = (B2.length >= 16 && L3.length >= 3) ? this._twoLeggedTie(B2[15], L3[2], 'GRELEG') : null;
        L.germanReleg = { top, bottom };
    },

    // pick `count` promotees from `order`, skipping excluded teams and skipping reserves once the cap is hit
    _promoteRespectingReserves(order, count, existingReserves, maxReserves, excludeSet) {
        const out = []; let res = existingReserves;
        for (const id of order) {
            if (out.length >= count) break;
            if (excludeSet && excludeSet.has(id)) continue;
            const isRes = isReserveClub(id);
            if (isRes && res >= maxReserves) continue;   // pass the spot to the next non-reserve
            out.push(id); if (isRes) res++;
        }
        return out;
    },

    applyPromotionRelegationGermany() {
        const L = GameState.league;
        if (!L.tables.BUNDES) return null;
        const ord = d => this.sortedTable(d).map(r => r.clubId);
        const B = ord('BUNDES'), B2 = ord('2BUNDES'), L3 = ord('3LIGA'), R1 = ord('REGIONAL1'), R2 = ord('REGIONAL2'), R3 = ord('REGIONAL3');
        const gr = L.germanReleg || {};

        // relegation outcomes
        const topA = B[15], topB = B2[2];
        const topWinner = gr.top ? gr.top.winner : topA;
        const buli16Down = topWinner !== topA, b2_3Up = topWinner === topB;
        const botA = B2[15], botB = L3[2];
        const botWinner = gr.bottom ? gr.bottom.winner : botA;
        const b2_16Down = botWinner !== botA, l3_3Up = botWinner === botB;

        // direct moves
        const buliDown = [B[16], B[17]];
        const buliUpDirect = [B2[0], B2[1]];
        const l3UpDirect = this._promoteRespectingReserves(L3, 2, 0, 0, new Set([topB, botB]));   // no reserves into 2.Bundesliga
        const b2DownDirect = [B2[16], B2[17]];
        const l3DownDirect = [L3[16], L3[17], L3[18], L3[19]];

        // Regionalliga promotions with reserve caps
        const leaving3L = new Set([...l3UpDirect, ...l3DownDirect]); if (l3_3Up) leaving3L.add(botB);
        const in3LfromB2 = [...b2DownDirect]; if (b2_16Down) in3LfromB2.push(botA);
        const res3L = [...L3.filter(id => !leaving3L.has(id)), ...in3LfromB2].filter(isReserveClub).length;
        const rl1Up = this._promoteRespectingReserves(R1, 4, res3L, 3, null);
        const rl1Down = [R1[20], R1[21], R1[22], R1[23]];

        const leavingR1 = new Set([...rl1Up, ...rl1Down]);
        const resR1 = [...R1.filter(id => !leavingR1.has(id)), ...l3DownDirect].filter(isReserveClub).length;
        const rl2Up = this._promoteRespectingReserves(R2, 4, resR1, 5, null);
        const rl2Down = [R2[20], R2[21], R2[22], R2[23]];

        const leavingR2 = new Set([...rl2Up, ...rl2Down]);
        const resR2 = [...R2.filter(id => !leavingR2.has(id)), ...rl1Down].filter(isReserveClub).length;
        const rl3Up = this._promoteRespectingReserves(R3, 4, resR2, 5, null);

        // apply
        const move = (arr, div) => arr.forEach(id => id != null && Clubs.setDivision(id, div));
        move(buliDown, '2BUNDES'); move(buliUpDirect, 'BUNDES');
        if (b2_3Up) move([topB], 'BUNDES'); if (buli16Down) move([topA], '2BUNDES');
        move(l3UpDirect, '2BUNDES'); if (l3_3Up) move([botB], '2BUNDES');
        move(b2DownDirect, '3LIGA'); if (b2_16Down) move([botA], '3LIGA');
        move(l3DownDirect, 'REGIONAL1'); move(rl1Up, '3LIGA');
        move(rl1Down, 'REGIONAL2'); move(rl2Up, 'REGIONAL1');
        move(rl2Down, 'REGIONAL3'); move(rl3Up, 'REGIONAL2');

        const ups = [...buliUpDirect, ...l3UpDirect, ...rl1Up, ...rl2Up, ...rl3Up]; if (b2_3Up) ups.push(topB); if (l3_3Up) ups.push(botB);
        const downs = [...buliDown, ...b2DownDirect, ...l3DownDirect, ...rl1Down, ...rl2Down]; if (buli16Down) downs.push(topA); if (b2_16Down) downs.push(botA);
        this._repDrift(ups, downs);

        L.prorelGer = { buliDown, buliUpDirect, b2_3Up, buli16Down, l3UpDirect, l3_3Up, b2_16Down, b2DownDirect, l3DownDirect, rl1Up, rl1Down, rl2Up, rl2Down, rl3Up };
        return L.prorelGer;
    },

    // ================= SPAIN =================
    // ---- Copa del Rey / Copa Federación: top division of the pool seeded (drawn away) & kept apart in round 1;
    //      64 clubs, one fewer cup weekend than the other countries ----
    _buildSpanishCup(seededDivs, lowerDivs) {
        const seeded = []; seededDivs.forEach(d => seeded.push(...Clubs.getClubsByDivision(d).map(c => c.id)));
        const lower = []; lowerDivs.forEach(d => lower.push(...Clubs.getClubsByDivision(d).map(c => c.id)));
        return { seeded, lower, remaining: null, results: [], winner: null };
    },
    _spanishCupRoundName(week) {
        return ({ 4: '1ª Ronda', 7: '2ª Ronda', 15: 'Octavos de final', 26: 'Cuartos de final', 38: 'Semifinales', 47: 'Final' })[week] || 'Ronda';
    },
    spanishCupStep(key, week) {
        const C = GameState.league[key]; if (!C || C.winner) return;
        let pairs;
        if (C.remaining === null) {
            const seeded = this.shuffle(C.seeded.slice()), lower = this.shuffle(C.lower.slice());
            pairs = [];
            seeded.forEach(s => { const h = lower.pop(); pairs.push(h != null ? [h, s] : [s, null]); });   // seeded drawn away
            while (lower.length >= 2) pairs.push([lower.pop(), lower.pop()]);
            if (lower.length) pairs.push([lower.pop(), null]);
        } else {
            pairs = this._drawOrBracket(C.remaining);
        }
        const comp = key === 'cdr' ? 'CDR' : 'CFED';
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, comp, week === 47);
            ties.push(t); winners.push(t.winner);
        });
        C.remaining = winners;
        C.results.push({ week, round: this._spanishCupRoundName(week), ties });
        if (week === 47 || C.remaining.length <= 1) C.winner = C.remaining[0];
    },

    // ---- Spanish promotion play-offs: two-legged semis (s1 v s4, s2 v s3) then a two-legged final ----
    _spanishPOSeries(seeds, div) {
        const sf1 = this._twoLeggedTie(seeds[0], seeds[3], 'PO');   // higher seed hosts leg 2
        const sf2 = this._twoLeggedTie(seeds[1], seeds[2], 'PO');
        const order = this.sortedTable(div).map(r => r.clubId); const seed = id => order.indexOf(id);
        const a = seed(sf1.winner) <= seed(sf2.winner) ? sf1.winner : sf2.winner;
        const b = a === sf1.winner ? sf2.winner : sf1.winner;
        const final = this._twoLeggedFinal(a, b, 'PO');
        return { sf: [sf1, sf2], final, winner: final.winner };
    },
    playPlayoffsSpain() {
        const L = GameState.league;
        if (!L.tables.LaLiga) return;
        [['LaLiga2', 2], ['PrimeraSup', 3], ['PrimeraInf', 3], ['Segunda', 3]].forEach(([div, autoUp]) => {
            const t = this.sortedTable(div).map(r => r.clubId);
            if (t.length < autoUp + 4) { L.playoffs[div] = null; return; }
            L.playoffs[div] = this._spanishPOSeries([t[autoUp], t[autoUp + 1], t[autoUp + 2], t[autoUp + 3]], div);
        });
    },

    // A play-off that produced no winner (never played, or failed): the best-placed club in `order`
    // not already moving takes the place, so promotion and relegation stay the same size.
    _poOr(winner, order, taken) {
        if (winner) return winner;
        const t = new Set([].concat(...taken.map(x => x instanceof Set ? [...x] : x)).filter(Boolean));
        return order.find(id => !t.has(id)) || null;
    },
    // keep a promoted set the right size while honouring a target division's reserve-team cap:
    // any reserve beyond the cap is swapped for the next eligible non-reserve in the division order
    _capReserves(promoted, order, maxRes, existingRes, excludeSet) {
        let res = existingRes; const result = [], used = new Set(promoted), overflow = [];
        promoted.forEach(id => {
            if (isReserveClub(id)) { if (res < maxRes) { result.push(id); res++; } else overflow.push(id); }
            else result.push(id);
        });
        overflow.forEach(() => {
            const repl = order.find(id => !used.has(id) && !isReserveClub(id) && !(excludeSet && excludeSet.has(id)));
            if (repl) { result.push(repl); used.add(repl); }
        });
        return result;
    },

    applyPromotionRelegationSpain() {
        const L = GameState.league;
        if (!L.tables.LaLiga) return null;
        const ord = d => this.sortedTable(d).map(r => r.clubId);
        const LL = ord('LaLiga'), L2 = ord('LaLiga2'), PS = ord('PrimeraSup'), PI = ord('PrimeraInf'), SG = ord('Segunda');
        const poW = d => (L.playoffs && L.playoffs[d]) ? L.playoffs[d].winner : null;

        // direct relegations
        const llDown = LL.slice(-3), l2Down = L2.slice(-4), psDown = PS.slice(-4), piDown = PI.slice(-4);
        const l2DownS = new Set(l2Down), psDownS = new Set(psDown), piDownS = new Set(piDown);

        // La Liga 2 -> La Liga: 2 auto + play-off winner, NO reserves allowed
        const l2Promote = this._capReserves([L2[0], L2[1], this._poOr(poW('LaLiga2'), L2, [[L2[0], L2[1]], l2DownS])].filter(Boolean), L2, 0, 0, l2DownS);
        // Primera Superior -> La Liga 2: 3 auto + play-off, max 2 reserves in La Liga 2
        const l2Stay = L2.filter(id => !l2DownS.has(id) && !l2Promote.includes(id));
        const resL2 = [...l2Stay, ...llDown].filter(isReserveClub).length;
        const psPromote = this._capReserves([PS[0], PS[1], PS[2], this._poOr(poW('PrimeraSup'), PS, [PS.slice(0, 3), psDownS])].filter(Boolean), PS, 2, resL2, psDownS);
        // Primera Inferior -> Primera Superior: 3 auto + play-off, max 4 reserves in Primera Superior
        const psStay = PS.filter(id => !psDownS.has(id) && !psPromote.includes(id));
        const resPS = [...psStay, ...l2Down].filter(isReserveClub).length;
        const piPromote = this._capReserves([PI[0], PI[1], PI[2], this._poOr(poW('PrimeraInf'), PI, [PI.slice(0, 3), piDownS])].filter(Boolean), PI, 4, resPS, piDownS);
        // Segunda Federación -> Primera Inferior: 3 auto + play-off, no reserve cap
        const sgPromote = [SG[0], SG[1], SG[2], this._poOr(poW('Segunda'), SG, [SG.slice(0, 3)])].filter(Boolean);

        const move = (arr, div) => arr.forEach(id => id != null && Clubs.setDivision(id, div));
        move(llDown, 'LaLiga2'); move(l2Promote, 'LaLiga');
        move(l2Down, 'PrimeraSup'); move(psPromote, 'LaLiga2');
        move(psDown, 'PrimeraInf'); move(piPromote, 'PrimeraSup');
        move(piDown, 'Segunda'); move(sgPromote, 'PrimeraInf');

        this._repDrift([...l2Promote, ...psPromote, ...piPromote, ...sgPromote], [...llDown, ...l2Down, ...psDown, ...piDown]);
        L.prorelEsp = { llDown, l2Promote, l2Down, psPromote, psDown, piPromote, piDown, sgPromote };
        return L.prorelEsp;
    },

    // ================= SWITZERLAND =================
    // draw a stand-in from a virtual pool for a club that isn't allowed to actually play a cup tie
    // (reserve/U21 sides, and Vaduz/Eschen-Mauren in the two Swiss FA cups); reuses a name if the
    // pool's ever exhausted rather than breaking the bracket
    _swissVirtualSub(pool, usedSet) {
        let pick = pool.find(v => !usedSet.has(v.id));
        if (!pick) pick = pool[Math.floor(Rng.next() * pool.length)];
        usedSet.add(pick.id);
        return pick.id;
    },
    _swissCupEligible(id, usedSet) {
        if (id === 'Eschen-Mauren' || id === 'Vaduz' || isReserveClub(id)) return this._swissVirtualSub(SWISSCUP_VIRTUAL, usedSet);
        return id;
    },

    // ---- Schweizer Cup: R1 is 1. Liga (away) v 2. Liga (home); R2 merges in the top 3 divisions
    // (64 clubs total) with Super League seeded away and kept apart from each other ----
    _buildSchweizerCup() {
        return { remaining: null, results: [], winner: null, _r1Winners: null, _usedVirtual: new Set() };
    },
    _schweizerCupRoundName(week) {
        return ({ 4: '1. Hauptrunde', 7: '2. Hauptrunde', 15: '3. Hauptrunde', 26: 'Achtelfinal', 32: 'Viertelfinal', 38: 'Halbfinal', 47: 'Final' })[week] || 'Runde';
    },
    schweizerCupStep(week) {
        const C = GameState.league.schwcup; if (!C || C.winner) return;
        let pairs;
        if (week === 4) {
            const away = this.shuffle(Clubs.getClubsByDivision('1.LigaCH').map(c => this._swissCupEligible(c.id, C._usedVirtual)));
            const home = this.shuffle(Clubs.getClubsByDivision('2.LigaCH').map(c => this._swissCupEligible(c.id, C._usedVirtual)));
            pairs = home.map((h, i) => [h, away[i]]);
        } else if (C.remaining === null) {
            const seeded = this.shuffle(Clubs.getClubsByDivision('SuperLeagueCH').map(c => this._swissCupEligible(c.id, C._usedVirtual)));
            const lower = this.shuffle([
                ...(C._r1Winners || []),
                ...Clubs.getClubsByDivision('ChallengeLeague').map(c => c.id),
                ...Clubs.getClubsByDivision('PromotionLeague').map(c => this._swissCupEligible(c.id, C._usedVirtual))
            ]);
            pairs = [];
            seeded.forEach(s => { const h = lower.pop(); pairs.push(h != null ? [h, s] : [s, null]); });
            while (lower.length >= 2) pairs.push([lower.pop(), lower.pop()]);
            if (lower.length) pairs.push([lower.pop(), null]);
        } else {
            pairs = this._drawOrBracket(C.remaining);
        }
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, 'SCHWCUP', week === 47);
            ties.push(t); winners.push(t.winner);
        });
        C.results.push({ week, round: this._schweizerCupRoundName(week), ties });
        if (week === 4) { C._r1Winners = winners; return; }
        C.remaining = winners;
        if (week === 47 || C.remaining.length <= 1) C.winner = C.remaining[0];
    },

    // ---- Cupa Bass: Promotion League + 1. Liga + 2. Liga (66 clubs) minus Eschen/Mauren and one
    // random reserve side -> a clean 64; Promotion League seeded away, one fewer round than the others ----
    _buildCupaBass() {
        const pool = ['PromotionLeague', '1.LigaCH', '2.LigaCH'].reduce((a, d) => a.concat(Clubs.getClubsByDivision(d).map(c => c.id)), []);
        let entrants = pool.filter(id => id !== 'Eschen-Mauren');
        const reserves = entrants.filter(isReserveClub);
        if (entrants.length > 64 && reserves.length) {
            const drop = reserves[Math.floor(Rng.next() * reserves.length)];
            entrants = entrants.filter(id => id !== drop);
        }
        const promSet = new Set(Clubs.getClubsByDivision('PromotionLeague').map(c => c.id));
        const seeded = entrants.filter(id => promSet.has(id));
        const lower = entrants.filter(id => !promSet.has(id));
        return { seeded, lower, remaining: null, results: [], winner: null };
    },
    _cupaBassRoundName(week) {
        return ({ 4: '1. Hauptrunde', 7: '2. Hauptrunde', 15: 'Achtelfinal', 26: 'Viertelfinal', 38: 'Halbfinal', 47: 'Final' })[week] || 'Runde';
    },
    cupaBassStep(week) {
        const C = GameState.league.cupabass; if (!C || C.winner) return;
        let pairs;
        if (C.remaining === null) {
            const seeded = this.shuffle(C.seeded.slice()), lower = this.shuffle(C.lower.slice());
            pairs = [];
            seeded.forEach(s => { const h = lower.pop(); pairs.push(h != null ? [h, s] : [s, null]); });
            while (lower.length >= 2) pairs.push([lower.pop(), lower.pop()]);
            if (lower.length) pairs.push([lower.pop(), null]);
        } else {
            pairs = this._drawOrBracket(C.remaining);
        }
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, 'CUPABASS', week === 47);
            ties.push(t); winners.push(t.winner);
        });
        C.remaining = winners;
        C.results.push({ week, round: this._cupaBassRoundName(week), ties });
        if (week === 47 || C.remaining.length <= 1) C.winner = C.remaining[0];
    },

    // ---- Liechtensteiner Cup: Vaduz + Eschen/Mauren + 6 Liechtenstein amateur sides; QF & SF are
    // two-legged, the final is a single match ----
    _buildLichCup() {
        const teams = ['Vaduz', 'Eschen-Mauren', ...LICHCUP_VIRTUAL.map(v => v.id)];
        return { remaining: this.shuffle(teams), results: [], winner: null };
    },
    _lichCupRoundName(week) { return ({ 32: 'Viertelfinal', 38: 'Halbfinal', 47: 'Final' })[week] || 'Runde'; },
    lichCupStep(week) {
        const C = GameState.league.lichcup; if (!C || C.winner) return;
        const pairs = this._pairUp(C.remaining);
        const ties = [], winners = [];
        const twoLegged = week !== 47;
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            if (twoLegged) {
                const t = this._twoLeggedTie(h, a, 'LICHCUP');
                ties.push(t); winners.push(t.winner);
            } else {
                const t = this.playCupTie(h, a, 'LICHCUP', true);
                ties.push(t); winners.push(t.winner);
            }
        });
        C.remaining = winners;
        C.results.push({ week, round: this._lichCupRoundName(week), ties });
        if (week === 47 || C.remaining.length <= 1) C.winner = C.remaining[0];
    },

    // ---- Barrage: Super League 11th v Challenge League 2nd, and Challenge League 9th v Promotion
    // League 2nd (Challenge League bans reserves outright, so PL's barrage slot skips past any reserve) ----
    playSwissBarrages() {
        const L = GameState.league;
        if (!L.tables.SuperLeagueCH) { L.swissBarrage = null; return; }
        const SL = this.sortedTable('SuperLeagueCH').map(r => r.clubId);
        const CL = this.sortedTable('ChallengeLeague').map(r => r.clubId);
        const PL = this.sortedTable('PromotionLeague').map(r => r.clubId);
        const top = (SL.length >= 11 && CL.length >= 2) ? this._twoLeggedTie(SL[10], CL[1], 'CHBAR') : null;
        const plUp = this._promoteRespectingReserves(PL, 2, 0, 0, null);
        const bottom = (CL.length >= 9 && plUp.length >= 2) ? this._twoLeggedTie(CL[8], plUp[1], 'CHBAR') : null;
        L.swissBarrage = { top, bottom, plUp };
    },

    // ---- 1. Liga & 2. Liga promotion play-offs: identical shape to the Spanish 4-team play-off ----
    playPlayoffsSwiss() {
        const L = GameState.league;
        if (!L.tables['1.LigaCH']) return;
        [['1.LigaCH', 2], ['2.LigaCH', 3]].forEach(([div, autoUp]) => {
            const t = this.sortedTable(div).map(r => r.clubId);
            if (t.length < autoUp + 4) { L.playoffs[div] = null; return; }
            L.playoffs[div] = this._spanishPOSeries([t[autoUp], t[autoUp + 1], t[autoUp + 2], t[autoUp + 3]], div);
        });
    },

    applyPromotionRelegationSwiss() {
        const L = GameState.league;
        if (!L.tables.SuperLeagueCH) return null;
        const ord = d => this.sortedTable(d).map(r => r.clubId);
        const SL = ord('SuperLeagueCH'), CL = ord('ChallengeLeague'), PL = ord('PromotionLeague'), L1 = ord('1.LigaCH'), L2 = ord('2.LigaCH');
        const bar = L.swissBarrage || {};
        const poW = d => (L.playoffs && L.playoffs[d]) ? L.playoffs[d].winner : null;

        // Super League <-> Challenge League barrage (11th v Challenge League 2nd)
        const slA = SL[10], clB = CL[1];
        const topWinner = bar.top ? bar.top.winner : slA;
        const sl11Down = topWinner !== slA;
        const slDown = sl11Down ? [SL[11], slA] : [SL[11]];
        const clUp = sl11Down ? [CL[0], clB] : [CL[0]];

        // Challenge League <-> Promotion League barrage (9th v Promotion League's reserve-respecting 2nd —
        // Challenge League never admits a reserve side, so the spot skips to the next eligible PL club)
        const plUp2 = bar.plUp || this._promoteRespectingReserves(PL, 2, 0, 0, null);
        const plDirect = plUp2[0], plA = plUp2[1], clB2 = CL[8];
        const bottomWinner = bar.bottom ? bar.bottom.winner : clB2;
        const plWinsBarrage = bottomWinner === plA;
        const clDown = plWinsBarrage ? [CL[9], clB2] : [CL[9]];
        const plToCL = plWinsBarrage ? [plDirect, plA] : [plDirect];

        // Promotion League <-> 1. Liga (max 4 reserves in Promotion League)
        const plRelegDirect = [PL[15], PL[16], PL[17]];
        const plLeaving = new Set([...plRelegDirect, ...plToCL]);
        const plArriving = plWinsBarrage ? [] : [clB2];
        const resPLbase = [...PL.filter(id => !plLeaving.has(id)), ...plArriving].filter(isReserveClub).length;
        const l1UpCandidates = [L1[0], L1[1], this._poOr(poW('1.LigaCH'), L1, [[L1[0], L1[1]], [L1[20], L1[21], L1[22], L1[23]]])].filter(Boolean);
        const l1Up = this._capReserves(l1UpCandidates, L1, 4, resPLbase, new Set());

        // 1. Liga <-> 2. Liga (max 6 reserves in 1. Liga; 2. Liga has no reserve cap and no relegation)
        const l1RelegDirect = [L1[20], L1[21], L1[22], L1[23]];
        const l1Stay = L1.filter(id => !l1RelegDirect.includes(id) && !l1Up.includes(id));
        const resL1base = [...l1Stay, ...plRelegDirect].filter(isReserveClub).length;
        const l2UpCandidates = [L2[0], L2[1], L2[2], this._poOr(poW('2.LigaCH'), L2, [L2.slice(0, 3)])].filter(Boolean);
        const l2Up = this._capReserves(l2UpCandidates, L2, 6, resL1base, new Set());

        const move = (arr, div) => arr.forEach(id => id != null && Clubs.setDivision(id, div));
        move(slDown, 'ChallengeLeague'); move(clUp, 'SuperLeagueCH');
        move(clDown, 'PromotionLeague'); move(plToCL, 'ChallengeLeague');
        move(plRelegDirect, '1.LigaCH'); move(l1Up, 'PromotionLeague');
        move(l1RelegDirect, '2.LigaCH'); move(l2Up, '1.LigaCH');

        this._repDrift([...clUp, ...plToCL, ...l1Up, ...l2Up], [...slDown, ...clDown, ...plRelegDirect, ...l1RelegDirect]);
        L.prorelSwiss = { slDown, clUp, clDown, plToCL, plRelegDirect, l1Up, l1RelegDirect, l2Up };
        return L.prorelSwiss;
    },

    // ================= ITALY =================
    // Coppa Italia (Serie A/B/C, 64 clubs) & Coppa Compagno (Serie B/C/D, 64 clubs): built with the
    // generic seeded-away cup builder (top-tier seeded, drawn away, kept apart in round 1; everyone
    // else drawn at random), then a standard single-leg knockout bracket. Same 6-round schedule as
    // the Spanish cups (64 clubs -> one fewer round than the 128-ish cups, so week 32 is skipped).
    _italianCupRoundName(week) {
        return ({ 4: 'Primo turno', 7: 'Secondo turno', 15: 'Ottavi di finale', 26: 'Quarti di finale', 38: 'Semifinali', 47: 'Finale' })[week] || 'Turno';
    },
    italianCupStep(key, week) {
        const C = GameState.league[key]; if (!C || C.winner) return;
        let pairs;
        if (C.remaining === null) {
            const seeded = this.shuffle(C.seeded.slice()), lower = this.shuffle(C.lower.slice());
            pairs = [];
            seeded.forEach(s => { const h = lower.pop(); pairs.push(h != null ? [h, s] : [s, null]); });   // seeded drawn away
            while (lower.length >= 2) pairs.push([lower.pop(), lower.pop()]);
            if (lower.length) pairs.push([lower.pop(), null]);
        } else {
            pairs = this._drawOrBracket(C.remaining);
        }
        const comp = key === 'coppaitalia' ? 'COPPA' : 'COPPACOMP';
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, comp, week === 47);
            ties.push(t); winners.push(t.winner);
        });
        C.remaining = winners;
        C.results.push({ week, round: this._italianCupRoundName(week), ties });
        if (week === 47 || C.remaining.length <= 1) C.winner = C.remaining[0];
    },

    // ---- Italian promotion play-off: two single-leg qualifiers feed two two-legged semi-finals
    // (each hosted by a directly-seeded regular-season finisher), then a two-legged final decided on
    // penalties if level. cfg gives 0-indexed final regular-season positions: sf1/sf2 are the seeded
    // semi-final hosts; qf1/qf2 are the [higher, lower] pairs whose winner meets sf1/sf2 respectively. ----
    _italianPromoSeries(div, cfg) {
        const order = this.sortedTable(div).map(r => r.clubId);
        const need = Math.max(cfg.sf1, cfg.sf2, cfg.qf1[0], cfg.qf1[1], cfg.qf2[0], cfg.qf2[1]) + 1;
        if (order.length < need) return null;
        const qf = (a, b) => this._poMatch(order[a], order[b]);   // higher seed hosts the single leg
        const qf1 = qf(cfg.qf1[0], cfg.qf1[1]);
        const qf2 = qf(cfg.qf2[0], cfg.qf2[1]);
        const sf1 = this._twoLeggedTie(order[cfg.sf1], qf1.winner, 'PO');   // seeded finisher hosts leg 2
        const sf2 = this._twoLeggedTie(order[cfg.sf2], qf2.winner, 'PO');
        const seed = id => order.indexOf(id);
        const a = seed(sf1.winner) <= seed(sf2.winner) ? sf1.winner : sf2.winner;   // higher regular-season finisher hosts final leg 2
        const b = a === sf1.winner ? sf2.winner : sf1.winner;
        const final = this._twoLeggedFinal(a, b, 'PO');
        return { qf: [qf1, qf2], sf: [sf1, sf2], final, winner: final.winner };
    },
    playPlayoffsItaly() {
        const L = GameState.league;
        if (!L.tables.SerieA) return;
        // Serie B: 1-2 auto up; play-off among 3rd-8th (3rd/4th seeded into the semis, 6v7 & 5v8 qualifiers)
        L.playoffs.SerieB = this._italianPromoSeries('SerieB', { sf1: 2, qf1: [5, 6], sf2: 3, qf2: [4, 7] });
        // Serie C: 1-3 auto up; play-off among 4th-9th (4th/5th seeded, 7v8 & 6v9 qualifiers)
        L.playoffs.SerieC = this._italianPromoSeries('SerieC', { sf1: 3, qf1: [6, 7], sf2: 4, qf2: [5, 8] });
        // Serie D: 1-3 auto up; identical play-off shape to Serie C
        L.playoffs.SerieD = this._italianPromoSeries('SerieD', { sf1: 3, qf1: [6, 7], sf2: 4, qf2: [5, 8] });
    },
    // ---- Italian relegation play-out: two-legged, penalties if level, the loser is relegated ----
    _italianPlayout(div, aIdx, bIdx) {
        const order = this.sortedTable(div).map(r => r.clubId);
        if (order.length <= bIdx) return null;
        const tie = this._twoLeggedTie(order[aIdx], order[bIdx], 'PO');
        const relegated = tie.winner === order[aIdx] ? order[bIdx] : order[aIdx];
        return { tie, relegated };
    },
    playItalianPlayouts() {
        const L = GameState.league;
        if (!L.tables.SerieA) { L.italianPlayout = null; return; }
        L.italianPlayout = {
            SerieB: this._italianPlayout('SerieB', 15, 16),   // 16th v 17th (20-team table)
            SerieC: this._italianPlayout('SerieC', 19, 20)    // 20th v 21st (24-team table)
        };
    },

    applyPromotionRelegationItaly() {
        const L = GameState.league;
        if (!L.tables.SerieA) return null;
        const ord = d => this.sortedTable(d).map(r => r.clubId);
        const A = ord('SerieA'), B = ord('SerieB'), C = ord('SerieC'), D = ord('SerieD');
        const poW = d => (L.playoffs && L.playoffs[d]) ? L.playoffs[d].winner : null;
        const pout = d => (L.italianPlayout && L.italianPlayout[d]) ? L.italianPlayout[d].relegated : null;

        // Serie A: bottom 3 relegated directly (no Italian reserve sides exist, so no caps needed anywhere)
        const aDown = A.slice(-3);
        // Serie B: 2 auto + play-off winner up (3, matching A's 3 down); bottom 3 + play-out loser down (4)
        const bUp = [B[0], B[1], this._poOr(poW('SerieB'), B, [[B[0], B[1]], B.slice(-3)])].filter(Boolean);
        const bDown = [...B.slice(-3), this._poOr(pout('SerieB'), B.slice().reverse(), [B.slice(-3), bUp])].filter(Boolean);
        // Serie C: 3 auto + play-off winner up (4, matching B's 4 down); bottom 3 + play-out loser down (4)
        const cUp = [C[0], C[1], C[2], this._poOr(poW('SerieC'), C, [C.slice(0, 3), C.slice(-3)])].filter(Boolean);
        const cDown = [...C.slice(-3), this._poOr(pout('SerieC'), C.slice().reverse(), [C.slice(-3), cUp])].filter(Boolean);
        // Serie D: 3 auto + play-off winner up (4, matching C's 4 down); bottom rung — no relegation
        const dUp = [D[0], D[1], D[2], this._poOr(poW('SerieD'), D, [D.slice(0, 3)])].filter(Boolean);

        const move = (arr, div) => arr.forEach(id => id != null && Clubs.setDivision(id, div));
        move(aDown, 'SerieB'); move(bUp, 'SerieA');
        move(bDown, 'SerieC'); move(cUp, 'SerieB');
        move(cDown, 'SerieD'); move(dUp, 'SerieC');

        this._repDrift([...bUp, ...cUp, ...dUp], [...aDown, ...bDown, ...cDown]);
        L.prorelIta = { aDown, bUp, bDown, cUp, cDown, dUp };
        return L.prorelIta;
    },

    // ================= CREATED COUNTRIES (Customize Part 2) =================
    // A generic Italian-style engine for every country added via the Customize "Add a new country"
    // flow (see js/world-ext.js). Each has 4 divisions (20/20/24/20), a higher + lower cup, Spanish-
    // style reserve caps (0/2/4 into D1/D2/D3, ≤4 in D4) and the play-off shape below. Sizes conserve
    // exactly (3↔3 between D1/D2, 4↔4 between D3/D4), so _assertDivisionSizes stays quiet.
    _customCountries() { return (typeof WorldExt !== 'undefined' && WorldExt.created) ? Object.values(WorldExt.created) : []; },

    // ---- youth sides (a senior club's reserve team): divisions 3-4 only (at most 6 in each when the
    // country is created; any number once the game runs), never in their parent's division or above it. The one exception: a parent that falls into division 4
    // shares it with its youth side (there is nowhere lower to send the youth side).
    _divIdx(cc, clubId) { const c = Clubs.getClubById(clubId); return c ? cc.divIds.indexOf(c.division) : -1; },
    // can this youth side go up into division `destIdx` (0-based)? Judged on where its parent will be
    // next season: division 1 stays, division 2 drops only if it finishes in the bottom 3 (direct
    // relegation, known as soon as the league ends, so the play-offs can use it too)
    _customYouthCanJoin(cc, id, destIdx) {
        if (!isReserveClub(id)) return true;
        if (destIdx < WorldExt.youthFrom()) return false;
        const par = parentClubForReserve(id); if (!par) return true;
        let pIdx = cc.divIds.indexOf(par.division);
        if (pIdx === 1 && this.sortedTable(cc.divIds[1]).map(r => r.clubId).slice(-3).includes(par.id)) pIdx = 2;
        if (pIdx < 0) return true;
        return pIdx < destIdx;
    },
    // a division's table with the clubs that cannot go up into division `destIdx` taken out
    _customPromoOrder(cc, divIdx) {
        return this.sortedTable(cc.divIds[divIdx]).map(r => r.clubId).filter(id => this._customYouthCanJoin(cc, id, divIdx - 1));
    },

    applyPromotionRelegationCustom(cc) {
        const L = GameState.league;
        const [d1, d2, d3, d4] = cc.divIds;
        if (!L.tables[d1]) return null;
        const ord = d => this.sortedTable(d).map(r => r.clubId);
        const T1 = ord(d1), T2 = ord(d2), T3 = ord(d3), T4 = ord(d4);
        const poW = d => (L.playoffs && L.playoffs[d]) ? L.playoffs[d].winner : null;
        // in the game, divisions 3-4 take any number of youth sides (the 6 per division only limits the
        // day-one layout, see WorldExt.youthProblems); divisions 1-2 never take one
        const cap = d => cc.divIds.indexOf(d) >= WorldExt.youthFrom() ? Infinity : 0;

        const d1Down = T1.slice(-3);          // D1: last 3 relegate directly
        const d2Down = T2.slice(-3);          // D2: last 3 relegate directly
        const d3Down = T3.slice(-4);          // D3: last 4 relegate directly (D4 has no relegation)
        const d1DownS = new Set(d1Down), d2DownS = new Set(d2Down), d3DownS = new Set(d3Down);

        // promotions (2/2/3 auto + 1 play-off each) from the tables WITHOUT the youth sides that may
        // not go up, then the destination's youth cap (a youth side over it is swapped for the next senior)
        const E2 = this._customPromoOrder(cc, 1), E3 = this._customPromoOrder(cc, 2), E4 = this._customPromoOrder(cc, 3);
        const d1Stay = T1.filter(id => !d1DownS.has(id));
        const resD1 = d1Stay.filter(isReserveClub).length;
        const d2Up = this._capReserves([E2[0], E2[1], this._poOr(poW(d2), E2, [[E2[0], E2[1]], d2DownS])].filter(Boolean), E2, cap(d1), resD1, d2DownS);
        const d2Stay = T2.filter(id => !d2DownS.has(id) && !d2Up.includes(id));
        const resD2 = [...d2Stay, ...d1Down].filter(isReserveClub).length;
        const d3Up = this._capReserves([E3[0], E3[1], this._poOr(poW(d3), E3, [[E3[0], E3[1]], d3DownS])].filter(Boolean), E3, cap(d2), resD2, d3DownS);
        const d3Stay = T3.filter(id => !d3DownS.has(id) && !d3Up.includes(id));
        const resD3 = [...d3Stay, ...d2Down].filter(isReserveClub).length;
        const d4Up = this._capReserves([E4[0], E4[1], E4[2], this._poOr(poW(d4), E4, [E4.slice(0, 3)])].filter(Boolean), E4, cap(d3), resD3, new Set());

        const move = (arr, div) => arr.forEach(id => id != null && Clubs.setDivision(id, div));
        move(d1Down, d2); move(d2Up, d1);
        move(d2Down, d3); move(d3Up, d2);
        move(d3Down, d4); move(d4Up, d3);

        // A youth side out of place moves down, swapping with the best senior club of the division it
        // drops into that is not already going up (so every league keeps its size):
        //  - above division 3 (a country built when division 2 still allowed youth sides) -> division 3
        //  - in its parent's division or above it (the parent fell past it) -> division 4
        const youthDown = [], seniorUp = [], goingUp = new Set([...d2Up, ...d3Up, ...d4Up]);
        const tableOf = { 2: T3, 3: T4 };
        (Clubs.allClubs || []).filter(c => c.country === cc.name && isReserveClub(c.id))
            .sort((a, b) => cc.divIds.indexOf(a.division) - cc.divIds.indexOf(b.division))
            .forEach(c => {
                const yi = cc.divIds.indexOf(c.division), par = parentClubForReserve(c.id);
                const pi = par ? cc.divIds.indexOf(par.division) : -1;
                let to = null;
                if (yi >= 0 && yi < WorldExt.youthFrom()) to = WorldExt.youthFrom();
                if (pi >= 0 && pi >= Math.max(yi, to || 0) && Math.max(yi, to || 0) < 3) to = 3;
                if (to == null) return;
                const repl = (tableOf[to] || []).find(id => !goingUp.has(id) && !seniorUp.includes(id) && !isReserveClub(id) && this._divIdx(cc, id) === to);
                Clubs.setDivision(c.id, cc.divIds[to]); youthDown.push(c.id);
                if (repl) { Clubs.setDivision(repl, cc.divIds[yi]); seniorUp.push(repl); }
            });
        this._repDrift([...d2Up, ...d3Up, ...d4Up, ...seniorUp], [...d1Down, ...d2Down, ...d3Down, ...youthDown]);

        if (!L.prorelCustom) L.prorelCustom = {};
        L.prorelCustom[cc.name] = { d1Down, d2Up, d2Down, d3Up, d3Down, d4Up, youthDown, seniorUp };
        return L.prorelCustom[cc.name];
    },
    // two two-legged ties (higher seed hosts leg 2) feeding a two-legged final; aggregate draws go to
    // penalties (no extra time) via _twoLeggedTie/_twoLeggedFinal. `pairs` are 0-indexed [hi, lo] seeds
    // into `order` (the table without the youth sides that may not go up).
    _customPromoSeries(order, pairs) {
        const need = Math.max.apply(null, pairs.reduce((a, p) => a.concat(p), [])) + 1;
        if (order.length < need) return null;
        const sf1 = this._twoLeggedTie(order[pairs[0][0]], order[pairs[0][1]], 'PO');
        const sf2 = this._twoLeggedTie(order[pairs[1][0]], order[pairs[1][1]], 'PO');
        const seed = id => order.indexOf(id);
        const a = seed(sf1.winner) <= seed(sf2.winner) ? sf1.winner : sf2.winner;
        const b = a === sf1.winner ? sf2.winner : sf1.winner;
        const final = this._twoLeggedFinal(a, b, 'PO');
        return { sf: [sf1, sf2], final, winner: final.winner };
    },
    playCustomPlayoffs() {
        const L = GameState.league;
        this._customCountries().forEach(cc => {
            const [, d2, d3, d4] = cc.divIds;
            if (!L.tables[d2]) return;
            L.playoffs[d2] = this._customPromoSeries(this._customPromoOrder(cc, 1), [[2, 5], [3, 4]]);   // D2: 3v6, 4v5
            L.playoffs[d3] = this._customPromoSeries(this._customPromoOrder(cc, 2), [[2, 5], [3, 4]]);   // D3: 3v6, 4v5 (no youth sides)
            L.playoffs[d4] = this._customPromoSeries(this._customPromoOrder(cc, 3), [[3, 6], [4, 5]]);   // D4: 4v7, 5v6
        });
    },
    // The fixed two-cup template every created country gets (only the names are editable):
    //   National Cup  (higher): all of D1 (seeded) + all of D2 + D3's senior clubs, topped up to 64 with
    //                           D4's best senior clubs by last season's finish. No youth sides.
    //   Challenge Cup (lower):  all of D2 (seeded) + all of D3 + all of D4 = 64, youth sides included.
    // Six single-match rounds (weeks 4, 8, 15, 26, 38, final 46 / 47); the lower-division side is at
    // home, a draw goes to extra time and penalties, and the final is on neutral ground.
    CUSTOM_CUP_SIZE: 64,
    buildCustomCups() {
        const out = {};
        this._customCountries().forEach(cc => {
            const [d1, d2, d3, d4] = cc.divIds;
            const ids = d => Clubs.getClubsByDivision(d).map(c => c.id);
            const senior = d => ids(d).filter(id => !isReserveClub(id));
            const lower = [...ids(d2), ...senior(d3)];
            const fill = this.CUSTOM_CUP_SIZE - ids(d1).length - lower.length;
            if (fill > 0) lower.push(...this._lastSeasonOrder(senior(d4)).slice(0, fill));
            out[cc.name] = {
                higher: { seeded: ids(d1), lower, remaining: null, results: [], winner: null },
                lower: this._buildSpanishCup([d2], [d3, d4])
            };
        });
        return out;
    },
    // clubs ranked by last season's finish (higher division first, then position); clubs with no
    // history yet (the first season) fall back to reputation
    _lastSeasonOrder(clubIds) {
        const y = GameState.seasonStartYear - 1;
        const key = id => {
            const h = (GameState.clubHistory && GameState.clubHistory[id]) || [];
            const e = h.filter(x => x.year === y).pop();
            const c = Clubs.getClubById(id);
            return e ? [Clubs.DIV_TIERS[e.division] || 9, e.position] : [99, -(c ? c.reputation : 0)];
        };
        return clubIds.slice().sort((a, b) => { const ka = key(a), kb = key(b); return ka[0] - kb[0] || ka[1] - kb[1]; });
    },
    // keyed by ROUND week (cupRoundWeek: real week 8 is round week 7, every final is round week 47)
    CUSTOM_CUP_ROUNDS: { 4: ['r64', 'Round of 64'], 7: ['r32', 'Round of 32'], 15: ['r16', 'Round of 16'], 26: ['qf', 'Quarter-finals'], 38: ['sf', 'Semi-finals'], 47: ['final', 'Final'] },
    _customCupStep(C, comp, week) {
        if (!C || C.winner) return;
        let pairs;
        if (C.remaining === null) {
            const seeded = this.shuffle(C.seeded.slice()), lower = this.shuffle(C.lower.slice());
            pairs = [];
            seeded.forEach(s => { const h = lower.pop(); pairs.push(h != null ? [h, s] : [s, null]); });   // seeded drawn away
            while (lower.length >= 2) pairs.push([lower.pop(), lower.pop()]);
            if (lower.length) pairs.push([lower.pop(), null]);
        } else {
            pairs = this._drawOrBracket(C.remaining);
        }
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, comp, week === 47);
            ties.push(t); winners.push(t.winner);
        });
        C.remaining = winners;
        const rn = this.CUSTOM_CUP_ROUNDS[week] || ['round', 'Round'];
        C.results.push({ week, round: rn[1], roundKey: 'cup.round.' + rn[0], ties });
        if (week === 47 || C.remaining.length <= 1) C.winner = C.remaining[0];
    },

    // ---- seasonal form rolls: called at rollover BEFORE promotion/relegation is applied, so
    // expected/actual positions both refer to the season just finished. Expected position =
    // the club's reputation rank inside its country's full ladder (Bayern 1st in Germany, a
    // mid 2.Bundesliga side ~30th); actual = ladder position (higher divisions stacked on top,
    // then finishing position). Streaks of under/over-performing shift the roll tables. ----
    rollSeasonDeltas() {
        Object.entries(COUNTRY_DIVS).forEach(([country, divs]) => {
            if (!GameState.league || !GameState.league.tables[divs[0]]) return;
            // actual ladder position per club: division offset + table position
            const actualRank = {};
            let offset = 0;
            divs.forEach(div => {
                const table = this.sortedTable(div);
                table.forEach((row, i) => { actualRank[row.clubId] = offset + i + 1; });
                offset += table.length;
            });
            // expected position: reputation rank across the same set of clubs
            const clubs = Object.keys(actualRank).map(id => Clubs.getClubById(id)).filter(Boolean);
            const byRep = clubs.slice().sort((a, b) => b.reputation - a.reputation);
            const expectedRank = {};
            byRep.forEach((c, i) => { expectedRank[c.id] = i + 1; });

            clubs.forEach(c => {
                const under = actualRank[c.id] > expectedRank[c.id];   // finished below expectation
                const dir = under ? 'under' : 'over';
                c.streakLen = (c.streakDir === dir) ? (c.streakLen || 0) + 1 : 1;
                c.streakDir = dir;
                if (under) {
                    // 1st..5th under-season -> tables 1..5; the 6th resets to par and restarts
                    if (c.streakLen >= 6) { c.seasonDelta = 0; c.streakLen = 0; }
                    else c.seasonDelta = rollFromTable(c.streakLen - 1, false);
                } else {
                    // over-performing rolls only from the 2nd season on (inverted tables); the
                    // 7th consecutive over-season resets to par and restarts
                    if (c.streakLen === 1) c.seasonDelta = 0;
                    else if (c.streakLen >= 7) { c.seasonDelta = 0; c.streakLen = 0; }
                    else c.seasonDelta = rollFromTable(c.streakLen - 2, true);
                }
            });
        });
    },

    // ---- rollover reputation upkeep. Each club's roster-justified level is
    // anchor + Σ max(0, clientAbility − anchor)/11 over the agent's clients currently there
    // (current ability — talents growing at the club keep raising it, uncapped). Reputation
    // rises to that level promptly, but when the justified level drops (players left or
    // declined) it only fades by 1–5 points a season, never snapping down. ----
    normalizeReputations() {
        const boost = new Map();
        GameState.players.forEach(p => {
            if (p.agentId !== 'me' || p.archived) return;
            const cid = effectiveClubId(p); if (!cid) return;
            const c = Clubs.getClubById(cid); if (!c) return;
            const anchor = c.anchorRep != null ? c.anchorRep : c.reputation;
            boost.set(cid, (boost.get(cid) || 0) + Math.max(0, p.ability - anchor) / 11);
        });
        Clubs.allClubs.forEach(c => {
            if (c.anchorRep == null) c.anchorRep = c.reputation;
            const target = Math.round(Math.max(20, Math.min(95, c.anchorRep + (boost.get(c.id) || 0))));
            if (c.reputation < target) c.reputation = target;
            else if (c.reputation > target) c.reputation = Math.max(target, Math.round(c.reputation - (1 + Rng.next() * 4)));
        });
    },

    // Match strength (world model): the club's moving reputation, plus this season's rolled
    // form delta, plus the live boost from any of the agent's clients in the squad. Direct —
    // no squad-average blending; NPC squads no longer factor into results at all.

    // ================= FRANCE =================
    // Coupe de France (128 entrants: all 100 league clubs + 28 random overseas virtual clubs).
    // 128 = 2^7, so the bracket runs cleanly to a 2-team final with no byes. All enter round 1;
    // Ligue 1 clubs are seeded so they can't meet each other in R1; in every round the
    // higher-division side is drawn away (playCupTie), and the final is on neutral ground.
    _buildCoupeFrance() {
        const league = ['Ligue1', 'Ligue2', 'Ligue3', 'Ligue4', 'Ligue5'].reduce((a, d) => a.concat(Clubs.getClubsByDivision(d).map(c => c.id)), []);
        const virt = this.shuffle(COUPEFR_VIRTUAL.map(v => v.id)).slice(0, 28);
        return { entrants: league.concat(virt), remaining: null, results: [], winner: null };
    },
    _coupeFranceRoundName(week) {
        return ({ 4: 'Premier tour', 7: 'Trente-deuxièmes de finale', 15: 'Seizièmes de finale', 26: 'Huitièmes de finale', 32: 'Quarts de finale', 38: 'Demi-finales', 47: 'Finale' })[week] || 'Tour';
    },
    coupeFranceStep(week) {
        const C = GameState.league.coupefrance; if (!C || C.winner) return;
        let pairs;
        if (C.remaining === null) {
            const l1 = new Set(Clubs.getClubsByDivision('Ligue1').map(c => c.id));
            const seeded = this.shuffle(C.entrants.filter(id => l1.has(id)));   // Ligue 1: kept apart
            const lower = this.shuffle(C.entrants.filter(id => !l1.has(id)));
            pairs = [];
            seeded.forEach(s => { const h = lower.pop(); pairs.push(h != null ? [h, s] : [s, null]); });
            while (lower.length >= 2) pairs.push([lower.pop(), lower.pop()]);
            if (lower.length) pairs.push([lower.pop(), null]);
        } else {
            pairs = this._drawOrBracket(C.remaining);
        }
        const isFinal = week === 47;
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, 'COUPEFR', isFinal);
            ties.push(t); winners.push(t.winner);
        });
        C.remaining = winners;
        C.results.push({ week, round: this._coupeFranceRoundName(week), ties });
        if (week === 47 || C.remaining.length <= 1) C.winner = C.remaining[0];
    },

    // Coupe National (64 clubs: all of Ligue 3, 4 and 5). No seeding; higher-division side away;
    // neutral final. A clean 64-team knockout over 6 rounds (skips week 32).
    _buildCoupeNational() { return { remaining: null, results: [], winner: null }; },
    _coupeNationalRoundName(week) {
        return ({ 4: 'Trente-deuxièmes', 7: 'Seizièmes', 15: 'Huitièmes', 26: 'Quarts', 38: 'Demi-finales', 47: 'Finale' })[week] || 'Tour';
    },
    coupeNationalStep(week) {
        const C = GameState.league.coupenational; if (!C || C.winner) return;
        let pairs;
        if (C.remaining === null) {
            const all = ['Ligue3', 'Ligue4', 'Ligue5'].reduce((a, d) => a.concat(Clubs.getClubsByDivision(d).map(c => c.id)), []);
            pairs = this._pairUp(this.shuffle(all));
        } else {
            pairs = this._drawOrBracket(C.remaining);
        }
        const isFinal = week === 47;
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, 'COUPENAT', isFinal);
            ties.push(t); winners.push(t.winner);
        });
        C.remaining = winners;
        C.results.push({ week, round: this._coupeNationalRoundName(week), ties });
        if (week === 47 || C.remaining.length <= 1) C.winner = C.remaining[0];
    },

    // ---- French promotion mini-bracket: two single-leg games (higher-placed side hosts each)
    // feed the "Ligue X / Ligue Y" barrage. cfg.g1 = [higherIdx, lowerIdx] first game; its winner
    // then visits cfg.seed (the higher regular-season finisher, who hosts). ----
    _frenchPromoBracket(div, cfg) {
        const order = this.sortedTable(div).map(r => r.clubId);
        const need = Math.max(cfg.g1[0], cfg.g1[1], cfg.seed) + 1;
        if (order.length < need) return null;
        const leg = (homeId, awayId) => this._poMatch(homeId, awayId);
        const g1 = leg(order[cfg.g1[0]], order[cfg.g1[1]]);
        const g2 = leg(order[cfg.seed], g1.winner);
        return { g1, g2, winner: g2.winner };
    },
    // ---- the barrage itself: two-legged (higher-division side hosts leg 2), penalties if level.
    // Winner plays in the higher division next season. ----
    _frenchBarrage(higherId, challengerId) { return this._twoLeggedTie(higherId, challengerId, 'PO'); },
    playPlayoffsFrance() {
        const L = GameState.league;
        if (!L.tables.Ligue1) return;
        L.playoffs.Ligue2 = this._frenchPromoBracket('Ligue2', { g1: [3, 4], seed: 2 });   // 5v4 -> v3
        L.playoffs.Ligue3 = this._frenchPromoBracket('Ligue3', { g1: [3, 4], seed: 2 });
        L.playoffs.Ligue4 = this._frenchPromoBracket('Ligue4', { g1: [4, 5], seed: 3 });   // 6v5 -> v4
        L.playoffs.Ligue5 = this._frenchPromoBracket('Ligue5', { g1: [5, 6], seed: 4 });   // 7v6 -> v5
        const ord = d => this.sortedTable(d).map(r => r.clubId);
        const L1 = ord('Ligue1'), L2 = ord('Ligue2'), L3 = ord('Ligue3'), L4 = ord('Ligue4');
        const bw = d => (L.playoffs[d] ? L.playoffs[d].winner : null);
        const bar = (defenderId, ch) => (defenderId && ch) ? this._frenchBarrage(defenderId, ch) : null;
        L.frenchBarrage = {
            L1L2: bar(L1[15], bw('Ligue2')),   // Ligue 1's 16th vs Ligue 2 bracket winner
            L2L3: bar(L2[15], bw('Ligue3')),   // Ligue 2's 16th vs Ligue 3 bracket winner
            L3L4: bar(L3[14], bw('Ligue4')),   // Ligue 3's 15th vs Ligue 4 bracket winner
            L4L5: bar(L4[17], bw('Ligue5')),   // Ligue 4's 18th vs Ligue 5 bracket winner
        };
    },

    applyPromotionRelegationFrance() {
        const L = GameState.league;
        if (!L.tables.Ligue1) return null;
        const ord = d => this.sortedTable(d).map(r => r.clubId);
        const L1 = ord('Ligue1'), L2 = ord('Ligue2'), L3 = ord('Ligue3'), L4 = ord('Ligue4'), L5 = ord('Ligue5');
        const bar = L.frenchBarrage || {};
        const bw = d => (L.playoffs && L.playoffs[d]) ? L.playoffs[d].winner : null;

        // direct movements
        const l1Down = [L1[16], L1[17]];
        const l2Up = [L2[0], L2[1]];
        const l2Down = [L2[16], L2[17]];
        const l3Up = [L3[0], L3[1]];
        const l3Down = [L3[15], L3[16], L3[17]];
        const l4Up = [L4[0], L4[1], L4[2]];
        const l4Down = [L4[18], L4[19], L4[20], L4[21]];
        const l5Up = [L5[0], L5[1], L5[2], L5[3]];

        // barrage crossings: the lower-division challenger only goes up (and the higher-division
        // defender down) when the challenger actually wins the two-legged tie
        const cross = (barTie, challengerId, defenderId) => (barTie && challengerId && barTie.winner === challengerId)
            ? { up: [challengerId], down: [defenderId] } : { up: [], down: [] };
        const c1 = cross(bar.L1L2, bw('Ligue2'), L1[15]);
        const c2 = cross(bar.L2L3, bw('Ligue3'), L2[15]);
        const c3 = cross(bar.L3L4, bw('Ligue4'), L3[14]);
        const c4 = cross(bar.L4L5, bw('Ligue5'), L4[17]);

        const move = (arr, div) => arr.forEach(id => id != null && Clubs.setDivision(id, div));
        move([...l1Down, ...c1.down], 'Ligue2'); move([...l2Up, ...c1.up], 'Ligue1');
        move([...l2Down, ...c2.down], 'Ligue3'); move([...l3Up, ...c2.up], 'Ligue2');
        move([...l3Down, ...c3.down], 'Ligue4'); move([...l4Up, ...c3.up], 'Ligue3');
        move([...l4Down, ...c4.down], 'Ligue5'); move([...l5Up, ...c4.up], 'Ligue4');

        this._repDrift(
            [...l2Up, ...c1.up, ...l3Up, ...c2.up, ...l4Up, ...c3.up, ...l5Up, ...c4.up],
            [...l1Down, ...c1.down, ...l2Down, ...c2.down, ...l3Down, ...c3.down, ...l4Down, ...c4.down]);
        L.prorelFra = { l1Down, l2Up, l2Down, l3Up, l3Down, l4Up, l4Down, l5Up,
            barrageUp: [...c1.up, ...c2.up, ...c3.up, ...c4.up], barrageDown: [...c1.down, ...c2.down, ...c3.down, ...c4.down] };
        return L.prorelFra;
    },

    // ================= PORTUGAL =================
    // ---- Taça de Portugal ----
    // Liga 4 (24) play a preliminary round; the 12 winners join the 52 non-reserve clubs of the top
    // three divisions (56 - 4 B sides) for a 64-team seeded knockout. The 18 Primeira Liga clubs are
    // seeded in that first main round (drawn away, kept apart); B/U21 sides are excluded entirely.
    _buildTacaPortugal() {
        const seeded = Clubs.getClubsByDivision('LigaPortugal').map(c => c.id);   // 18, none reserve
        const midlower = ['LigaPortugal2', 'Liga3'].reduce((a, d) => a.concat(
            Clubs.getClubsByDivision(d).filter(c => !isReserveClub(c.id)).map(c => c.id)), []);   // 15 + 19 = 34
        const liga4 = Clubs.getClubsByDivision('Liga4').map(c => c.id);   // 24
        return { seeded, midlower, prelim: this.shuffle(liga4), liga4winners: null, remaining: null, results: [], winner: null };
    },
    _tacaRoundName(week) {
        return ({ 4: 'Preliminary round', 7: 'First round', 15: 'Round of 32', 26: 'Round of 16', 32: 'Quarter-finals', 38: 'Semi-finals', 47: 'Final' })[week] || 'Round';
    },
    tacaPortugalStep(week) {
        const C = GameState.league.tacaportugal; if (!C || C.winner) return;
        const play = pairs => {
            const ties = [], winners = [];
            pairs.forEach(([h, a]) => {
                if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
                const t = this.playCupTie(h, a, 'TACAPT', week === 47); ties.push(t); winners.push(t.winner);
            });
            C.results.push({ week, round: this._tacaRoundName(week), ties });
            return winners;
        };
        if (week === 4) {
            // preliminary: the 24 Liga 4 sides among themselves -> 12 winners (held aside for the main draw)
            C.liga4winners = play(this._pairUp(this.shuffle(C.prelim.slice())));
            return;
        }
        let pairs;
        if (week === 7) {
            // first main round of 64: Primeira seeded (drawn away, kept apart) vs everyone else
            const seeded = this.shuffle(C.seeded.slice());
            const unseeded = this.shuffle(C.midlower.concat(C.liga4winners || []));
            pairs = [];
            seeded.forEach(s => { const h = unseeded.pop(); pairs.push(h != null ? [h, s] : [s, null]); });   // seeded drawn away
            while (unseeded.length >= 2) pairs.push([unseeded.pop(), unseeded.pop()]);
            if (unseeded.length) pairs.push([unseeded.pop(), null]);
        } else {
            pairs = this._drawOrBracket(C.remaining);
        }
        C.remaining = play(pairs);
        if (week === 47 || C.remaining.length <= 1) C.winner = C.remaining[0];
    },
    // ---- Segunda Taça: the 62 clubs of divisions 2-4 (B sides included) + 2 random virtual amateurs
    // (rep 18) = a clean 64, played as a straight knockout (no seeding). ----
    _buildSegundaTaca() {
        const clubs = ['LigaPortugal2', 'Liga3', 'Liga4'].reduce((a, d) => a.concat(Clubs.getClubsByDivision(d).map(c => c.id)), []);   // 62
        const virtuals = this.shuffle(SEGTACA_VIRTUAL.map(v => v.id)).slice(0, 2);
        return { remaining: this.shuffle(clubs.concat(virtuals)), results: [], winner: null };
    },
    _segundaTacaRoundName(week) {
        return ({ 4: '1ª Eliminatória', 7: '2ª Eliminatória', 15: 'Oitavos de final', 26: 'Quartos de final', 38: 'Meias-finais', 47: 'Final' })[week] || 'Eliminatória';
    },
    segundaTacaStep(week) {
        const C = GameState.league.segundataca; if (!C || C.winner) return;
        const pairs = this._drawOrBracket(C.remaining);
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, 'SEGTACA', week === 47); ties.push(t); winners.push(t.winner);
        });
        C.remaining = winners;
        C.results.push({ week, round: this._segundaTacaRoundName(week), ties });
        if (week === 47 || C.remaining.length <= 1) C.winner = C.remaining[0];
    },

    // ---- Portuguese play-offs (computed at week 46, applied at rollover). Each tie is two-legged
    // (better-placed / higher-division side hosts leg 2), decided on penalties if level:
    //   · Liga Portugal play-off:   Primeira 16th vs Liga 2's best non-reserve 3rd -> winner in Primeira
    //   · Liga Portugal 2 play-off: Liga 2 16th   vs Liga 3 3rd                     -> winner in Liga 2
    //   · Liga 3 play-off (3 rounds): SF-A Liga 4 3rd v 4th, SF-B Liga 3 17th v 18th;
    //       the loser of SF-B meets the winner of SF-A in a two-legged final        -> winner in Liga 3
    playPlayoffsPortugal() {
        const L = GameState.league;
        if (!L.tables.LigaPortugal) return;
        const ord = d => this.sortedTable(d).map(r => r.clubId);
        const P1 = ord('LigaPortugal'), P2 = ord('LigaPortugal2'), P3 = ord('Liga3'), P4 = ord('Liga4');
        const P2prom = P2.filter(id => !isReserveClub(id));   // B sides can't chase a Primeira place
        const lpPlayoff = (P1.length >= 16 && P2prom.length >= 3) ? this._twoLeggedTie(P1[15], P2prom[2], 'PO') : null;
        const lp2Playoff = (P2.length >= 16 && P3.length >= 3) ? this._twoLeggedTie(P2[15], P3[2], 'PO') : null;
        let liga3PO = null;
        if (P3.length >= 18 && P4.length >= 4) {
            const sfA = this._twoLeggedTie(P4[2], P4[3], 'PO');     // Liga 4: 3rd (higher) hosts leg 2
            const sfB = this._twoLeggedTie(P3[16], P3[17], 'PO');   // Liga 3: 17th (higher) hosts leg 2
            const loserB = sfB.winner === P3[16] ? P3[17] : P3[16];
            const final = this._twoLeggedFinal(loserB, sfA.winner, 'PO');   // Liga 3 side (higher) hosts leg 2
            liga3PO = { sfA, sfB, winnerA: sfA.winner, loserB, final, winner: final.winner };
        }
        L.ptPlayoffs = { lpPlayoff, lp2Playoff, liga3PO, lpChallenger: P2prom[2] || null, lp2Challenger: P3[2] || null };
    },
    applyPromotionRelegationPortugal() {
        const L = GameState.league;
        if (!L.tables.LigaPortugal) return null;
        const ord = d => this.sortedTable(d).map(r => r.clubId);
        const P1 = ord('LigaPortugal'), P2 = ord('LigaPortugal2'), P3 = ord('Liga3'), P4 = ord('Liga4');
        const P2prom = P2.filter(id => !isReserveClub(id));
        const PO = L.ptPlayoffs || {};

        // Tier 1 <-> Tier 2
        const p1Down = [P1[16], P1[17]];
        const p2Up = [P2prom[0], P2prom[1]];
        const lpW = PO.lpPlayoff ? PO.lpPlayoff.winner : null, lpCh = P2prom[2], lpDef = P1[15];
        const lp = (lpW && lpW === lpCh) ? { up: [lpCh], down: [lpDef] } : { up: [], down: [] };

        // Tier 2 <-> Tier 3
        const p2Down = [P2[16], P2[17]];
        const p3Up = [P3[0], P3[1]];   // B sides may promote here — only a Primeira place is barred
        const lp2W = PO.lp2Playoff ? PO.lp2Playoff.winner : null, lp2Ch = P3[2], lp2Def = P2[15];
        const lp2 = (lp2W && lp2W === lp2Ch) ? { up: [lp2Ch], down: [lp2Def] } : { up: [], down: [] };

        // Tier 3 <-> Tier 4
        const p3Down = [P3[18], P3[19]];
        const p4Up = [P4[0], P4[1]];
        const l3po = PO.liga3PO || null;
        let l3 = { up: [], down: [] };
        if (l3po && l3po.winner === l3po.winnerA) l3 = { up: [l3po.winnerA], down: [l3po.loserB] };

        const move = (arr, div) => arr.forEach(id => id != null && Clubs.setDivision(id, div));
        move([...p1Down, ...lp.down], 'LigaPortugal2'); move([...p2Up, ...lp.up], 'LigaPortugal');
        move([...p2Down, ...lp2.down], 'Liga3');        move([...p3Up, ...lp2.up], 'LigaPortugal2');
        move([...p3Down, ...l3.down], 'Liga4');         move([...p4Up, ...l3.up], 'Liga3');

        this._repDrift(
            [...p2Up, ...lp.up, ...p3Up, ...lp2.up, ...p4Up, ...l3.up],
            [...p1Down, ...lp.down, ...p2Down, ...lp2.down, ...p3Down, ...l3.down]);
        L.prorelPt = { p1Down, p2Up, p2Down, p3Up, p3Down, p4Up,
            lpUp: lp.up, lpDown: lp.down, lp2Up: lp2.up, lp2Down: lp2.down, l3poUp: l3.up, l3poDown: l3.down };
        return L.prorelPt;
    },

    // ================= BELGIUM =================
    // Same ladder shape as Portugal (18/18/20/24, three tiered play-offs), so the pro/rel logic mirrors it.
    // ---- Belgian Cup ----
    // The 24 Belgian Division 2 clubs play 8 groups of 3 (single round robin); the 8 group winners join
    // the 56 clubs of the top three divisions (B sides included) for a 64-team seeded knockout. The 18
    // Jupiler Pro League clubs are seeded in the first knockout round (drawn away, kept apart).
    _buildBelgianCup() {
        const div2 = this.shuffle(Clubs.getClubsByDivision('BelgianDivision2').map(c => c.id));   // 24
        const groups = [];
        for (let g = 0; g < 8 && div2.length >= 3; g++) {
            const teams = [div2.pop(), div2.pop(), div2.pop()];
            groups.push({ teams, table: teams.map(id => ({ clubId: id, P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, cards: 0 })), fixtures: [[0, 1], [0, 2], [1, 2]], md: 0 });
        }
        const seeded = Clubs.getClubsByDivision('JupilerProLeague').map(c => c.id);   // 18
        const midlower = ['ChallengerProLeague', 'BelgianDivision1'].reduce((a, d) => a.concat(Clubs.getClubsByDivision(d).map(c => c.id)), []);   // 18 + 20 = 38
        return { groups, seeded, midlower, remaining: null, results: [], groupDone: false, winner: null };
    },
    _belgianGroupFixture(grp) {
        if (grp.md >= grp.fixtures.length) return;
        const [i, j] = grp.fixtures[grp.md];
        const h = grp.teams[i], a = grp.teams[j];
        const r = this.playMatch(h, a, 'BELCUP', true);
        const rh = grp.table.find(x => x.clubId === h), ra = grp.table.find(x => x.clubId === a);
        rh.P++; ra.P++; rh.GF += r.hg; rh.GA += r.ag; ra.GF += r.ag; ra.GA += r.hg;
        if (r.hg > r.ag) { rh.W++; ra.L++; rh.Pts += 3; } else if (r.hg < r.ag) { ra.W++; rh.L++; ra.Pts += 3; } else { rh.D++; ra.D++; rh.Pts++; ra.Pts++; }
        rh.cards += Math.floor(Rng.next() * 4); ra.cards += Math.floor(Rng.next() * 4);
        grp.md++;
    },
    _belgianCupRoundName(week) {
        return ({ 4: 'Group stage', 7: 'Round of 64', 15: 'Round of 32', 26: 'Round of 16', 32: 'Quarter-finals', 38: 'Semi-finals', 47: 'Final' })[week] || 'Round';
    },
    belgianCupStep(week) {
        const C = GameState.league.belgiancup; if (!C || C.winner) return;
        if (week === 4) {   // whole group phase (all three fixtures per group) resolved in one weekend
            C.groups.forEach(grp => { while (grp.md < grp.fixtures.length) this._belgianGroupFixture(grp); });
            C.groupDone = true;
            return;
        }
        let pairs;
        if (week === 7) {
            const winners = C.groups.map(grp => this._kSort(grp.table)[0].clubId);   // 8 group winners
            const seeded = this.shuffle(C.seeded.slice());
            const unseeded = this.shuffle(C.midlower.concat(winners));
            pairs = [];
            seeded.forEach(s => { const h = unseeded.pop(); pairs.push(h != null ? [h, s] : [s, null]); });   // seeded drawn away
            while (unseeded.length >= 2) pairs.push([unseeded.pop(), unseeded.pop()]);
            if (unseeded.length) pairs.push([unseeded.pop(), null]);
        } else {
            pairs = this._drawOrBracket(C.remaining);
        }
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, 'BELCUP', week === 47); ties.push(t); winners.push(t.winner);
        });
        C.remaining = winners;
        C.results.push({ week, round: this._belgianCupRoundName(week), ties });
        if (week === 47 || C.remaining.length <= 1) C.winner = C.remaining[0];
    },
    // ---- Notre Coupe: the 62 clubs of divisions 2-4 (B sides included) + 2 random virtual amateurs
    // (rep 18) = a clean 64, played as a straight knockout (no seeding). ----
    _buildNotreCoupe() {
        const clubs = ['ChallengerProLeague', 'BelgianDivision1', 'BelgianDivision2'].reduce((a, d) => a.concat(Clubs.getClubsByDivision(d).map(c => c.id)), []);   // 62
        const virtuals = this.shuffle(NOTRECOUPE_VIRTUAL.map(v => v.id)).slice(0, 2);
        return { remaining: this.shuffle(clubs.concat(virtuals)), results: [], winner: null };
    },
    _notreCoupeRoundName(week) {
        return ({ 4: '1er Tour', 7: '2e Tour', 15: 'Huitièmes de finale', 26: 'Quarts de finale', 38: 'Demi-finales', 47: 'Finale' })[week] || 'Tour';
    },
    notreCoupeStep(week) {
        const C = GameState.league.notrecoupe; if (!C || C.winner) return;
        const pairs = this._drawOrBracket(C.remaining);
        const ties = [], winners = [];
        pairs.forEach(([h, a]) => {
            if (a == null) { winners.push(h); ties.push({ h, a: null, bye: true }); return; }
            const t = this.playCupTie(h, a, 'NOTRECOUPE', week === 47); ties.push(t); winners.push(t.winner);
        });
        C.remaining = winners;
        C.results.push({ week, round: this._notreCoupeRoundName(week), ties });
        if (week === 47 || C.remaining.length <= 1) C.winner = C.remaining[0];
    },

    // ---- Belgian play-offs (computed at week 46, applied at rollover) — identical structure to Portugal:
    //   · Pro League play-off:         Pro League 16th vs Challenger's best non-reserve 3rd -> winner in Pro League
    //   · Challenger Pro League play-off: Challenger 16th vs Division 1 3rd                  -> winner in Challenger
    //   · Division 1 play-off (3 rounds): SF-A Div 2 3rd v 4th, SF-B Div 1 17th v 18th;
    //       the loser of SF-B meets the winner of SF-A in a two-legged final                -> winner in Division 1
    playPlayoffsBelgium() {
        const L = GameState.league;
        if (!L.tables.JupilerProLeague) return;
        const ord = d => this.sortedTable(d).map(r => r.clubId);
        const P1 = ord('JupilerProLeague'), P2 = ord('ChallengerProLeague'), P3 = ord('BelgianDivision1'), P4 = ord('BelgianDivision2');
        const P2prom = P2.filter(id => !isReserveClub(id));   // B sides can't chase a Pro League place
        const proPlayoff = (P1.length >= 16 && P2prom.length >= 3) ? this._twoLeggedTie(P1[15], P2prom[2], 'PO') : null;
        const cplPlayoff = (P2.length >= 16 && P3.length >= 3) ? this._twoLeggedTie(P2[15], P3[2], 'PO') : null;
        let d1PO = null;
        if (P3.length >= 18 && P4.length >= 4) {
            const sfA = this._twoLeggedTie(P4[2], P4[3], 'PO');     // Div 2: 3rd (higher) hosts leg 2
            const sfB = this._twoLeggedTie(P3[16], P3[17], 'PO');   // Div 1: 17th (higher) hosts leg 2
            const loserB = sfB.winner === P3[16] ? P3[17] : P3[16];
            const final = this._twoLeggedFinal(loserB, sfA.winner, 'PO');   // Div 1 side (higher) hosts leg 2
            d1PO = { sfA, sfB, winnerA: sfA.winner, loserB, final, winner: final.winner };
        }
        L.bePlayoffs = { proPlayoff, cplPlayoff, d1PO, proChallenger: P2prom[2] || null, cplChallenger: P3[2] || null };
    },
    applyPromotionRelegationBelgium() {
        const L = GameState.league;
        if (!L.tables.JupilerProLeague) return null;
        const ord = d => this.sortedTable(d).map(r => r.clubId);
        const P1 = ord('JupilerProLeague'), P2 = ord('ChallengerProLeague'), P3 = ord('BelgianDivision1'), P4 = ord('BelgianDivision2');
        const P2prom = P2.filter(id => !isReserveClub(id));
        const PO = L.bePlayoffs || {};

        // Tier 1 <-> Tier 2
        const p1Down = [P1[16], P1[17]];
        const p2Up = [P2prom[0], P2prom[1]];
        const proW = PO.proPlayoff ? PO.proPlayoff.winner : null, proCh = P2prom[2], proDef = P1[15];
        const pro = (proW && proW === proCh) ? { up: [proCh], down: [proDef] } : { up: [], down: [] };

        // Tier 2 <-> Tier 3
        const p2Down = [P2[16], P2[17]];
        const p3Up = [P3[0], P3[1]];   // B sides may promote here — only a Pro League place is barred
        const cplW = PO.cplPlayoff ? PO.cplPlayoff.winner : null, cplCh = P3[2], cplDef = P2[15];
        const cpl = (cplW && cplW === cplCh) ? { up: [cplCh], down: [cplDef] } : { up: [], down: [] };

        // Tier 3 <-> Tier 4
        const p3Down = [P3[18], P3[19]];
        const p4Up = [P4[0], P4[1]];
        const d1po = PO.d1PO || null;
        let d1 = { up: [], down: [] };
        if (d1po && d1po.winner === d1po.winnerA) d1 = { up: [d1po.winnerA], down: [d1po.loserB] };

        const move = (arr, div) => arr.forEach(id => id != null && Clubs.setDivision(id, div));
        move([...p1Down, ...pro.down], 'ChallengerProLeague'); move([...p2Up, ...pro.up], 'JupilerProLeague');
        move([...p2Down, ...cpl.down], 'BelgianDivision1');    move([...p3Up, ...cpl.up], 'ChallengerProLeague');
        move([...p3Down, ...d1.down], 'BelgianDivision2');     move([...p4Up, ...d1.up], 'BelgianDivision1');

        this._repDrift(
            [...p2Up, ...pro.up, ...p3Up, ...cpl.up, ...p4Up, ...d1.up],
            [...p1Down, ...pro.down, ...p2Down, ...cpl.down, ...p3Down, ...d1.down]);
        L.prorelBe = { p1Down, p2Up, p2Down, p3Up, p3Down, p4Up,
            proUp: pro.up, proDown: pro.down, cplUp: cpl.up, cplDown: cpl.down, d1poUp: d1.up, d1poDown: d1.down };
        return L.prorelBe;
    },

    clubStrength(clubId) {
        const c = Clubs.getClubById(clubId);
        if (!c) { const v = findVirtualClub(clubId); return v ? v.reputation : 50; }
        const base = c.reputation + (c.seasonDelta || 0);
        return base + clientStrengthBonus(clubId, base) - awayClientsPenalty(clubId);
    },
    teamName(id) {
        const c = Clubs.getClubById(id);
        if (c) return c.name;
        const v = findVirtualClub(id);
        return v ? v.name : id;
    },

    // ---------------- weekly simulation ----------------
    _leagueWeeksRemaining(fromWeek) {
        return LEAGUE_WEEKS.filter(w => w >= fromWeek).length;
    },
    // How many league rounds a league of `len` rounds plays in `week` (see LEAGUE_DOUBLE_WEEKS).
    // A length with no fixed table (created content) spreads its extra rounds evenly instead.
    roundsInWeek(len, week) {
        const i = LEAGUE_WEEKS.indexOf(week);
        if (i < 0) return 0;
        const n = LEAGUE_WEEKS.length;
        if (len <= n) return i < len ? 1 : 0;
        const extra = len - n;
        const fixed = LEAGUE_DOUBLE_WEEKS[len];
        if (fixed) return 1 + fixed.filter(w => w === week).length;
        let k = 0;
        for (let j = 0; j < extra; j++) if (Math.floor((j + 0.5) * n / extra) === i) k++;
        return 1 + k;
    },
    // rounds a league of `len` rounds should have played once `week` is done
    roundsByWeek(len, week) {
        let t = 0;
        for (const w of LEAGUE_WEEKS) { if (w > week) break; t += this.roundsInWeek(len, w); }
        return Math.min(len, t);
    },
    // The cup's internal round week for real `week`, or null when it does not play (see CUP_ROUND_OF_WEEK).
    cupRoundWeek(key, week) {
        const old = this.legacyCalendar();
        const fin = old ? LEGACY_CALENDAR.finalTop : (TOP_TIER_CUPS.has(key) ? CUP_FINAL_WEEK.top : CUP_FINAL_WEEK.lower);
        if (week === fin) return 47;
        return (old ? LEGACY_CALENDAR.cupRound : CUP_ROUND_OF_WEEK)[week] || null;
    },
    // a season that began on the calendar before the international breaks moved (see LEGACY_CALENDAR)
    legacyCalendar() { const L = GameState.league; return !!(L && L.legacyCalendar); },
    noLeagueWeeks() { return this.legacyCalendar() ? LEGACY_CALENDAR.noLeague : NO_LEAGUE_WEEKS; },
    sideCupWeeks() { return this.legacyCalendar() ? LEGACY_CALENDAR : SIDE_CUP_WEEKS; },
    // the old pacing, for a legacy season only: single rounds for the first six league weeks, then
    // a linear pace with any doubles spread across the campaign
    _legacyRoundsDue(len, md, week) {
        const NO = LEGACY_CALENDAR.noLeague;
        let elapsed = 0, total = 0;
        for (let w = 1; w <= 45; w++) { if (NO.has(w)) continue; total++; if (w <= week) elapsed++; }
        if (elapsed <= 6) return Math.min(len - md, 1);
        return Math.max(1, Math.min(len - md, Math.round(len * elapsed / total) - md));
    },
    simulateWeek() {
        const L = GameState.league; if (!L) return;
        const week = GameState.week;

        // league rounds on the fixed calendar (LEAGUE_WEEKS / LEAGUE_DOUBLE_WEEKS). Aiming at "rounds due
        // by the end of this week" rather than "rounds in this week" lets a save from an older
        // calendar settle onto this one by itself, a round or so at a time.
        const legacy = this.legacyCalendar();
        if (!this.noLeagueWeeks().has(week)) {
            ALL_LEAGUE_DIVS.forEach(div => {
                const s = L.schedule[div]; if (!s) return;
                const remMd = s.length - L.mdIndex[div];
                if (remMd <= 0) return;
                const lastWeek = LEAGUE_WEEKS[LEAGUE_WEEKS.length - 1];
                const due = week >= lastWeek ? s.length : this.roundsByWeek(s.length, week);
                const perWeek = legacy ? this._legacyRoundsDue(s.length, L.mdIndex[div], week)
                    : Math.max(0, Math.min(remMd, due - L.mdIndex[div]));
                for (let k = 0; k < perWeek && L.mdIndex[div] < s.length; k++) {
                    const md = L.mdIndex[div];
                    // the FINAL round may be a title decider the agent can attend: if a client's club can
                    // still win the division, play it with capture and hide the whole round's results.
                    let deciders = null, snapshot = null;
                    const dec = md === s.length - 1 ? this._lastDayTitleDeciders(div) : null;
                    if (dec && dec.size && typeof Attend !== 'undefined') {
                        const clientClubs = new Set(Agency.clients().map(p => effectiveClubId(p)));
                        if ([...dec].some(id => clientClubs.has(id))) { deciders = dec; snapshot = this.sortedTable(div).map(r => ({ ...r })); }
                    }
                    // the clubs this round decides the title for: playMatch tells the personality hooks, so a
                    // client left out of the decider feels it (Dialogue.onMatchPlayed)
                    this._titleDeciders = dec && dec.size ? dec : null;
                    const rec = [];   // this matchday's scores, aligned to s[md], for the fixtures view (wiped each season)
                    s[md].forEach(([h, a]) => {
                        let r;
                        if (deciders) {
                            r = this.playMatch(h, a, div, true);
                            this._applyLeagueResult(div, h, a, r);
                            if (deciders.has(h) || deciders.has(a)) Attend.consider('title-decider', div, h, a, r, { minutes: 90, onlyClubs: deciders });   // only a contender's clients are invited
                        } else r = this.playLeagueMatch(div, h, a);
                        rec.push([r.hg, r.ag]);
                    });
                    if (L.results) { if (!L.results[div]) L.results[div] = {}; L.results[div][md] = rec; }   // always stored; a hidden decider round is withheld in the fixtures view (Attend.leagueRoundHidden) until watched, then revealed
                    if (snapshot) Attend.stashLeagueSnapshot(div, snapshot);   // pre-round table, for the hidden view
                    this._titleDeciders = null;
                    L.mdIndex[div] += 1;
                }
            });
        }

        // ---- domestic cups ----
        // Each cup runs on its own fixed ROUND weeks (see CUP_ROUND_OF_WEEK); `cw(key)` is that round
        // week for this real week, or null. A result is stamped with the real week afterwards so the
        // Leagues tab shows when it was actually played.
        const cw = key => this.cupRoundWeek(key, week);
        const cw64 = key => { const r = cw(key); return r === 32 ? null : r; };   // 64-team cups: no QF week
        const cup = (obj, round, fn) => {
            if (!obj || round == null) return;
            const n = obj.results ? obj.results.length : 0;
            fn(round);
            if (obj.results && obj.results.length > n) obj.results[obj.results.length - 1].week = week;
        };

        // Dutch cups: the Beker on the standard rounds; the Kleine Beker has a group phase
        // (weeks 4, 8, 16) and then its own knockout (26, 32, 38, final 47)
        cup(L.beker, cw('beker'), r => this.bekerStep(r));
        const side = this.sideCupWeeks();
        if (side.kbekGroups.includes(week) && L.kbek && !L.kbek.groupDone) {
            this.kleineGroupStep();
            if (week === 16) { this.seedKleineKO(); L.kbek.groupDone = true; }
        } else if (L.kbek && L.kbek.groupDone) {
            const r = ({ 26: 26, 32: 32, 38: 38, 47: 47 })[week];
            cup(L.kbek, r, rr => this.kleineKOStep(rr));
        }

        // English cups: the English Cup on the standard rounds; the Lower Leagues Cup has groups in
        // weeks 4 and 8 (its round weeks 4 and 7) and a knockout from week 10 (its round week 11)
        cup(L.facup, cw('facup'), r => this.facupStep(r));
        if (L.llc) {
            const g = side.llcGroups[week];
            if (g) this.llcGroupStep(g);
            else cup(L.llc, side.llcKO[week], r => this.llcKOStep(r));
        }

        // German cups
        cup(L.dfb, cw('dfb'), r => this.dfbStep(r));
        cup(L.lpokal, cw('lpokal'), r => this.lpokalStep(r));

        // Spanish cups (64 clubs -> one fewer round, no QF week)
        cup(L.cdr, cw64('cdr'), r => this.spanishCupStep('cdr', r));
        cup(L.cfed, cw64('cfed'), r => this.spanishCupStep('cfed', r));

        // Swiss cups: the Schweizer Cup runs all 7 rounds; Cupa Bass is 64 clubs; the Liechtenstein
        // Cup is just QF (32), SF (38) and its final, which is a top-tier final (week 46)
        cup(L.schwcup, cw('schwcup'), r => this.schweizerCupStep(r));
        cup(L.cupabass, cw64('cupabass'), r => this.cupaBassStep(r));
        const lich = cw('lichcup');
        cup(L.lichcup, [32, 38, 47].includes(lich) ? lich : null, r => this.lichCupStep(r));

        // Italian cups: both 64 clubs
        cup(L.coppaitalia, cw64('coppaitalia'), r => this.italianCupStep('coppaitalia', r));
        cup(L.coppacompagno, cw64('coppacompagno'), r => this.italianCupStep('coppacompagno', r));

        // French cups: Coupe de France is 124 clubs -> 7 rounds; Coupe National a clean 64
        cup(L.coupefrance, cw('coupefrance'), r => this.coupeFranceStep(r));
        cup(L.coupenational, cw64('coupenational'), r => this.coupeNationalStep(r));

        // Portuguese cups: Taça de Portugal has a Liga 4 preliminary (round week 4) then a 64-team
        // seeded knockout; the Segunda Taça is a clean 64
        cup(L.tacaportugal, cw('tacaportugal'), r => this.tacaPortugalStep(r));
        cup(L.segundataca, cw64('segundataca'), r => this.segundaTacaStep(r));

        // Belgian cups: the Belgian Cup has a Division 2 group phase (round week 4) then a 64-team
        // seeded knockout; Notre Coupe is a clean 64
        cup(L.belgiancup, cw('belgiancup'), r => this.belgianCupStep(r));
        cup(L.notrecoupe, cw64('notrecoupe'), r => this.notreCoupeStep(r));

        // created-country cups (Customize Part 2): clean 64-team knockouts; the higher cup is the
        // country's top-tier cup (final week 46), the lower one keeps week 47
        if (L.customCups) {
            // a created country's higher cup is its top-tier cup: same weeks as the Dutch Beker etc.
            const hi = cw64('beker'), lo = cw64('kbek');
            this._customCountries().forEach(cc => {
                const cups = L.customCups[cc.name]; if (!cups) return;
                cup(cups.higher, hi, r => this._customCupStep(cups.higher, cc.cups.higher.id, r));
                cup(cups.lower, lo, r => this._customCupStep(cups.lower, cc.cups.lower.id, r));
            });
        }

        // every promotion/relegation play-off is a do-or-die match — field the best XI (see playMatch/assignStats)
        // Each country on its own: one that fails is logged and the rest still play (a failure used to
        // skip every play-off after it, and promotion/relegation then drifted the league sizes).
        if (week === 46 && L.playoffs && !L.playoffs._done) {
            this._bigMatch = true;
            ['playPlayoffs', 'playPlayoffsEngland', 'playGermanRelegation', 'playPlayoffsSpain', 'playSwissBarrages', 'playPlayoffsSwiss', 'playPlayoffsItaly',
                'playItalianPlayouts', 'playPlayoffsFrance', 'playPlayoffsPortugal', 'playPlayoffsBelgium', 'playCustomPlayoffs'].forEach(fn => {
                try { this[fn](); }
                catch (e) {
                    if (typeof console !== 'undefined') console.error('[play-offs] ' + fn, e);
                    GameState.addMail({ kind: 'news', cat: 'dev', subject: 'DEV WARNING: ' + fn + ' failed', body: String(e && e.stack || e), ttl: 20 });
                }
            });
            this._bigMatch = false; L.playoffs._done = true;
        }

        // UEFA club competitions (UCL/UEL/UECL) run in parallel all season — qualifying wk1-6,
        // league phase wk10-31, knockouts wk34-47. Weeks in EUROPE_DATA.calendar; see js/europe.js.
        if (typeof Europe !== 'undefined' && L.europe) Europe.step(week);
    },

    playLeagueMatch(div, homeId, awayId) {
        const res = this.playMatch(homeId, awayId, div, true);
        this._applyLeagueResult(div, homeId, awayId, res);
        return res;
    },
    // fold a played league result into the division table (split out so the final-round handler can
    // play with capture and still update the table the same way)
    _applyLeagueResult(div, homeId, awayId, res) {
        const T = GameState.league.tables[div];
        const home = T.find(r => r.clubId === homeId), away = T.find(r => r.clubId === awayId);
        home.P++; away.P++;
        home.GF += res.hg; home.GA += res.ag; away.GF += res.ag; away.GA += res.hg;
        if (res.hg > res.ag) { home.W++; away.L++; home.Pts += 3; }
        else if (res.hg < res.ag) { away.W++; home.L++; away.Pts += 3; }
        else { home.D++; away.D++; home.Pts++; away.Pts++; }
    },

    // Which clubs going into the FINAL round can still finish 1st (win the title / division): a club T
    // can win iff, assuming it wins its own game (its best case), the other last-round games can be
    // arranged so NO club finishes above it. Each game is independent (one shared pair), so we sum, per
    // game, the minimum number of its two teams that must finish above T. If that total is zero for T and
    // holds for two or more clubs, the title is genuinely undecided.
    // Level on points counts as above T when that club's goal difference is better by more than
    // LAST_DAY_GD goals: nobody calls it a title race when only an 11-0 would do (until Dec 2026 any
    // gap was allowed, and a third club was sent into a "title decider" it could not really win).
    LAST_DAY_GD: 8,
    _lastDayTitleDeciders(div) {
        const L = GameState.league, s = L.schedule[div];
        if (!s || L.mdIndex[div] !== s.length - 1) return new Set();   // only at the final round
        const rows = this.sortedTable(div);
        const pts = {}, gd = {}; rows.forEach(r => { pts[r.clubId] = r.Pts; gd[r.clubId] = (r.GF || 0) - (r.GA || 0); });
        const fixtures = s[L.mdIndex[div]];
        const canWin = id => {
            const tf = pts[id] + 3;                        // T wins its game
            let above = 0;
            // does club c, finishing with p points, end up above T?
            const o = (c, p) => p > tf || (p === tf && gd[c] - gd[id] > this.LAST_DAY_GD) ? 1 : 0;
            for (const [h, a] of fixtures) {
                if (h === id || a === id) { const opp = h === id ? a : h; above += o(opp, pts[opp]); }
                else above += Math.min(o(h, pts[h] + 3) + o(a, pts[a]), o(h, pts[h] + 1) + o(a, pts[a] + 1), o(h, pts[h]) + o(a, pts[a] + 3));
            }
            return above === 0;
        };
        const contenders = rows.map(r => r.clubId).filter(canWin);
        return contenders.length >= 2 ? new Set(contenders) : new Set();   // 1 contender = already decided
    },

    playMatch(homeId, awayId, compId, homeAdv = false, bigMatch = false) {
        // home edge: +6 in leagues/play-offs, +8 in cups (one-off knockout nights swing harder)
        const advSize = (COMPETITIONS[compId] && COMPETITIONS[compId].type === 'cup') ? 8 : 6;
        // the whole play-off phase counts as big (set around the week-46 block); cup/Europe finals pass it explicitly
        const big = bigMatch || !!this._bigMatch;
        // the line-ups first, then the units they make, then the goals (December 2026)
        const homeXI = this.pickLineup(homeId, compId, big), awayXI = this.pickLineup(awayId, compId, big);
        const UH = this.units(homeId, homeXI, homeAdv ? advSize : 0), UA = this.units(awayId, awayXI, 0);
        const hg = this.goalsFrom(this.lambda(UH, UA)), ag = this.goalsFrom(this.lambda(UA, UH));
        const sh = UH.all, sa = UA.all;
        const homeAppear = this.assignStats(homeId, compId, hg, ag, big, homeXI || null);
        const awayAppear = this.assignStats(awayId, compId, ag, hg, big, awayXI || null);
        let winner = homeId;
        if (ag > hg) winner = awayId;
        else if (hg === ag) winner = (sh + Rng.next() * 6) >= (sa + Rng.next() * 6) ? homeId : awayId;
        // homeAppear/awayAppear are undefined for clubs this save doesn't model in detail; only the
        // live sim reads them (see assignStats), every other caller uses hg/ag/winner as before.
        this._logClients(compId, homeId, awayId, hg, ag, homeAppear, awayAppear);
        // A match that mattered (a final, a play-off, a last-day title decider, a derby): a client left
        // out of it takes it to heart, and it may start a talk. `big` covers finals and the whole play-off
        // phase; the deciders are the clubs still in the title race in this final league round.
        if (typeof Dialogue !== 'undefined' && Dialogue.onMatchPlayed) {
            const td = this._titleDeciders;
            Dialogue.onMatchPlayed(compId, homeId, awayId, homeAppear, awayAppear, big, td && (td.has(homeId) || td.has(awayId)) ? td : null);
        }
        return { hg, ag, winner, homeAppear, awayAppear };
    },
    // ---- what your clients did in each match (the fixture lists' client counts and match sheets) ----
    // Kept on the season's league object, so it is saved with it and starts empty every season. Only a
    // match one of your clients played in gets an entry: key "comp|home|away|week", unique per game (a
    // league can bring the same two clubs together at the same ground twice in a season, e.g. the Swiss
    // league's four rounds), value [week, hg, ag, [[id, side 1=home 0=away, g, a, rating x10, card 0/1/2,
    // started 1/0], ...]] — the same client tuple as the international results. (Logs written by the
    // first test build used "comp|home|away"; those keys are still read, see MatchView.clubEntry.)
    // hg/ag are the 90-minute score: extra time in a final is a team total, so a view shows its own score.
    _logClients(compId, homeId, awayId, hg, ag, homeAppear, awayAppear) {
        const L = GameState.league; if (!L) return;
        const cl = [];
        [[homeAppear, 1], [awayAppear, 0]].forEach(([app, side]) => (app || []).forEach(x => {
            if (!x.p || x.p.agentId !== 'me') return;
            cl.push([x.p.id, side, x.g || 0, x.a || 0, Math.round((x.rating || 0) * 10), x.red ? 2 : x.yellow ? 1 : 0, x.full ? 1 : 0]);
        }));
        if (!cl.length) return;
        (L.matchLog = L.matchLog || {})[compId + '|' + homeId + '|' + awayId + '|' + GameState.week] = [GameState.week, hg, ag, cl];
    },
    _decodeLog(e) { return { week: e[0], hg: e[1], ag: e[2], clients: e[3].map(([id, side, g, a, r, card, full]) => ({ id, side: side ? 'home' : 'away', g, a, rating: r / 10, card, full: !!full })) }; },
    // every logged game of this pairing in this competition, decoded (old 3-part keys included)
    matchLogAll(compId, homeId, awayId) {
        const L = GameState.league, log = (L && L.matchLog) || {}, pre = compId + '|' + homeId + '|' + awayId;
        return Object.keys(log).filter(k => k === pre || k.indexOf(pre + '|') === 0).map(k => this._decodeLog(log[k]));
    },
    // the logged entry for one game, decoded: { week, hg, ag, clients: [{ id, side: 'home'|'away', g, a, rating,
    // card, full }] } or null. With the week it is exact; without, only when the pairing has one game logged.
    matchLog(compId, homeId, awayId, week) {
        const all = this.matchLogAll(compId, homeId, awayId);
        if (week != null) return all.find(e => e.week === week) || null;
        return all.length === 1 ? all[0] : null;
    },
    // the week a league of `len` rounds plays round index `md` (0-based), on the current calendar
    mdWeek(len, md) {
        let t = 0;
        for (const w of LEAGUE_WEEKS) { t += this.roundsInWeek(len, w); if (t > md) return w; }
        return LEAGUE_WEEKS[LEAGUE_WEEKS.length - 1];
    },

    scoreGoals(att, def) { return this.goalsFrom(Math.max(0.2, 1.3 + (att - def) / 22)); },
    goalsFrom(lambda) {
        let g = 0; const p = Math.exp(-lambda); let cum = p, x = Rng.next(), term = p, k = 0;
        while (x > cum && k < 8) { k++; term *= lambda / k; cum += term; g = k; }
        return g;
    },

    // ---- a team in three units (December 2026) ----
    // Attack (the striker counts 1.5, each winger 0.75), midfield (attacking, central and defensive midfielder)
    // and defence (full-backs, centre-backs and the keeper, who counts double). Each unit starts at the club's
    // level (reputation + this season's form). A client in the starting XI who is better than the club lifts
    // his unit, from the club's anchor as clients always lifted the club (never below the current level);
    // the players the save does not model play at the level, and a weaker client never drags a unit down (the
    // manager would not play him if he did). With nobody standing out every unit is the level, and a match
    // comes out exactly as before.
    // the starting shape (pickLineup): places per group of positions, the keeper apart
    SHAPE: { fb: 2, cb: 2, mid: 3, wing: 2, st: 1 },
    SHAPE_GROUP: { LB: 'fb', RB: 'fb', CB: 'cb', CDM: 'mid', CM: 'mid', CAM: 'mid', LW: 'wing', RW: 'wing', ST: 'st' },
    SHAPE_NEAR: { st: ['wing', 'mid'], wing: ['st', 'mid', 'fb'], mid: ['wing', 'fb', 'cb'], fb: ['cb', 'mid', 'wing'], cb: ['fb', 'mid'] },
    SHAPE_POS: { fb: 'LB', cb: 'CB', mid: 'CM', wing: 'LW', st: 'ST' },   // the place a gap-filler plays
    UNIT_OF: { ST: ['att', 1.5], LW: ['att', 0.75], RW: ['att', 0.75], CAM: ['mid', 1], CM: ['mid', 1], CDM: ['mid', 1], LB: ['def', 1], CB: ['def', 1], RB: ['def', 1], GK: ['def', 2] },
    UNIT_SLOTS: { att: 3, mid: 3, def: 6 },
    // A team's goals: UNIT_W.att of "our attack against their defence", UNIT_W.mid of the midfield battle (the
    // two add up to 1, so equal units give the old club-against-club formula). And the style its balance gives
    // a side: an attack far above its own defence plays open and concedes more, a defence far above its attack
    // plays safe and scores less. SHEAR keeps that a mild effect (Jens's "shear" idea, toned down).
    UNIT_W: { att: 0.6, mid: 0.4 },
    SHEAR: 0.15,
    // A generational or a consistently excellent client in the starting XI (PlayerGen.formClass) lifts his team
    // beyond what his rating does (Jens, December 2026), by the place he plays: [goals scored up, goals conceded
    // down]. Striker and wingers score, midfielders both, full-backs and centre-backs defend, the keeper most.
    // Two of them multiply. Clients only, like the units: a club's own stars are in its reputation already.
    FORM_IMPACT: {
        att: { gen: [0.15, 0], exc: [0.06, 0] },
        mid: { gen: [0.07, 0.07], exc: [0.03, 0.03] },
        def: { gen: [0, 0.12], exc: [0, 0.05] },
        gk:  { gen: [0, 0.20], exc: [0, 0.08] },
    },
    // what such players make of a team's goals: { score, concede } multipliers from [[place, player], ...]
    formImpact(list) {
        const out = { score: 1, concede: 1 };
        if (typeof PlayerGen === 'undefined' || !PlayerGen.formClass) return out;
        (list || []).forEach(([pos, p]) => {
            const cls = PlayerGen.formClass(p), u = this.UNIT_OF[pos];
            if (!cls || !u) return;
            const f = this.FORM_IMPACT[pos === 'GK' ? 'gk' : u[0]][cls];
            out.score *= 1 + f[0]; out.concede *= 1 - f[1];
        });
        return out;
    },
    // a team's expected goals against another: the units, then what the elite in either XI make of it
    lambda(U, V) { return Math.max(0.2, 1.3 + this.unitGap(U, V) / 22) * (U.score || 1) * (V.concede || 1); },
    units(clubId, xi, adv) {
        const c = Clubs.getClubById(clubId), v = c ? null : findVirtualClub(clubId);
        const base = c ? c.reputation + (c.seasonDelta || 0) : (v ? v.reputation : 50);
        const anchor = c && c.anchorRep != null ? c.anchorRep : base;
        const boost = { att: 0, mid: 0, def: 0 };
        (xi || []).forEach(a => {
            const u = this.UNIT_OF[a.pos || a.p.position];
            if (u && a.full && a.p.agentId === 'me') boost[u[0]] += Math.max(0, a.p.ability - anchor) * u[1];
        });
        const unit = k => Math.max(base, anchor + boost[k] / this.UNIT_SLOTS[k]) + (adv || 0);
        const U = { att: unit('att'), mid: unit('mid'), def: unit('def') };
        U.all = (U.att * 3 + U.mid * 3 + U.def * 6) / 12;   // one number for a tie-break
        const fx = this.formImpact((xi || []).filter(a => a.full && a.p.agentId === 'me').map(a => [a.pos || a.p.position, a.p]));
        U.score = fx.score; U.concede = fx.concede;
        return U;
    },
    // the expected goals of U against V (before the floor): see UNIT_W and SHEAR
    unitGap(U, V) {
        let x = this.UNIT_W.att * (U.att - V.def) + this.UNIT_W.mid * (U.mid - V.mid);
        const ownTilt = U.att - U.def, theirTilt = V.att - V.def;
        if (ownTilt < 0) x += this.SHEAR * ownTilt;       // U plays safe: it scores less
        if (theirTilt > 0) x += this.SHEAR * theirTilt;   // V plays open: U scores more against it
        return x;
    },

    // Who plays (December 2026: picked BEFORE the goals, so the units of a team can count the clients on the
    // pitch, see units()). Returns the appearances [{ p, full, g, a }] or undefined for a club this save does
    // not dress in player detail. Serves suspensions as it goes, so it runs once per match.
    pickLineup(clubId, compId, bigMatch = false) {
        const year = GameState.seasonStartYear;
        // world model: only clubs hosting a sim-relevant player (client / ex-client / scouted
        // prospect) get their match dressed in player detail — for everyone else the result is
        // enough, and NPC stat buckets (which nobody could ever view) stop accumulating
        const squad = relevantSquads().get(clubId);
        if (!squad || !squad.length) return;

        // serve suspensions: a banned player sits this one out (no appearance) and his ban ticks down
        const available = [];
        squad.forEach(p => {
            // away with his national team this week (a summer tournament running into the European qualifiers)
            if (p.agentId === 'me' && typeof Internationals !== 'undefined' && Internationals.clientAway && Internationals.clientAway(p)) return;
            if (p._cardSeason !== year) { p._cardSeason = year; p._yellowsSeason = 0; p._suspended = 0; }
            if (p._suspended > 0) { p._suspended -= 1; p._banServedAbs = GameState.absWeek(); return; }
            available.push(p);
        });
        if (!available.length) return;

        const loanedIn = available.filter(p => p.onLoanAt === clubId);
        const guaranteed = [], maybeLoan = [];
        loanedIn.forEach(p => { if (p.loanRole === 'rotation' && Rng.next() > 0.65) maybeLoan.push(p); else guaranteed.push(p); });
        guaranteed.splice(5);
        const rest = available.filter(p => !guaranteed.includes(p) && !maybeLoan.includes(p));
        // GK depth chart (D4): the No.1 (First Choice/Star) starts, EXCEPT the Cup Goalkeeper takes the cup
        // games, and the Back Up gets the odd league match (~≤10% of them).
        // the depth chart follows the squad role (First Choice, then Back Up / Cup Goalkeeper, then Third
        // Keeper), ability only breaking ties: a Cup Goalkeeper rated above the No.1 still sits out the league
        // Star Player and First Choice are both the No.1 promise. Signing a client as either never demotes
        // the keeper already there, so inside that class the client's negotiated role is honoured first:
        // otherwise a better-rated NPC No.1 kept him on the bench all season.
        const GK_ORDER = { key: 0, starter: 0, rotation: 2, fringe: 3, youth: 4 };
        const gkRole = p => (p.onLoanAt === clubId ? (p.loanRole || 'starter') : p.squadRole);
        const gkClass = p => GK_ORDER[gkRole(p)] ?? 3;
        const gkMine = p => (gkClass(p) === 0 && p.agentId === 'me') ? 0 : 1;
        const gkRank = rest.filter(p => p.position === 'GK').sort((a, b) => (gkClass(a) - gkClass(b)) || (gkMine(a) - gkMine(b)) || (b.ability - a.ability));
        const isCupTie = COMPETITIONS[compId] && COMPETITIONS[compId].type === 'cup';
        let bestGK = gkRank[0];
        if (isCupTie) { const ck = gkRank.find(g => g.cupKeeper || (g.onLoanAt === clubId && g.loanCupKeeper)); if (ck) bestGK = ck; }
        // the Back Up's occasional league start, but never in a big match (a final or play-off): the No.1 plays
        else if (!bigMatch && gkRank.length > 1 && Rng.next() < 0.08) bestGK = gkRank[1];

        // squad role decides how often a player features — but a loaned-in player follows the role his
        // loan deal guaranteed (a youth prospect loaned out as a star plays like a star at the loan club)
        const baseRole = pl => (pl.onLoanAt === clubId ? (pl.loanRole || 'starter') : pl.squadRole);
        // Form beats the depth chart. A squad player on a genuine scoring run (think 10 in 12), or
        // one simply playing out of his skin, picks himself: no manager leaves him out because of
        // what the pre-season pecking order said. One step up the ladder only.
        //
        // Judged on his last dozen appearances (RECENT_FORM_WINDOW), never on season totals: a run
        // is a run whether it started in March or September, and a rotation player would need half
        // a season just to accumulate enough season stats to qualify — then lose it all again in
        // August. The window also handles the lapse for free, as cold games push the hot ones out.
        // The scoring bar sits well above what a striker manages simply by being a striker; a goal
        // every other game is a good season, not a run of form.
        const HOT_STEP = { youth: 'rotation', fringe: 'rotation', rotation: 'starter', starter: 'key', key: 'key' };
        const effRole = pl => {
            const r = baseRole(pl), rec = pl._recent;
            if (!rec || rec.length < 5) return r;
            const perGame = rec.reduce((s, x) => s + x.g + x.a * 0.6, 0) / rec.length;
            // a scoring run speaks for itself quickly; "he's been playing well" needs a real sample
            const hot = perGame >= 0.75 || (rec.length >= 10 && rec.reduce((s, x) => s + x.r, 0) / rec.length >= HOT_RATING);
            return hot ? (HOT_STEP[r] || r) : r;
        };

        // the other keepers stay on the bench: a goalkeeper never fills an outfield place
        const outfield = rest.filter(p => p !== bestGK && p.position !== 'GK')
            .map(p => ({ p, w: (ROLE_PLAYTIME[effRole(p)] ?? 0.4) * 3 + p.ability / 80 + Rng.next() * 0.8 }))
            .sort((a, b) => b.w - a.w).map(x => x.p);

        // The shape (December 2026): a 4-3-3, filled group by group, best first. Until then the ten best
        // outfielders started whatever their position, and a club with many strong forwards fielded five of
        // them at once (one striker shared his goals with four wingers, a back four had no full-backs). Your
        // clients with a Star Player or Starter role still start first, wherever they play: their place was
        // promised. A group short of men is filled with the best of the rest.
        // Every starter gets the place he plays (`pos`): his own, or, filling a gap, the nearest one with room
        // (SHAPE_NEAR); the goals and the units go by that place (a striker filling in at the back takes a
        // defender's share), his ratings and cards by his own position.
        const starters = [], left = Object.assign({}, this.SHAPE), placed = new Set();
        const take = p => {
            const own = this.SHAPE_GROUP[p.position];
            const g = own && left[own] > 0 ? own : (this.SHAPE_NEAR[own] || []).concat(Object.keys(left)).find(k => left[k] > 0);
            if (g) left[g]--;
            starters.push({ p, pos: !g || g === own ? p.position : this.SHAPE_POS[g] }); placed.add(p);
        };
        if (bestGK) { starters.push({ p: bestGK, pos: 'GK' }); placed.add(bestGK); }
        guaranteed.forEach(p => { if (starters.length < 11) take(p); });
        const promised = p => p.agentId === 'me' && (effRole(p) === 'key' || effRole(p) === 'starter');
        for (const p of outfield) if (starters.length < 11 && !placed.has(p) && promised(p)) take(p);
        for (const p of outfield) { if (starters.length >= 11) break; const g = this.SHAPE_GROUP[p.position]; if (!placed.has(p) && g && left[g] > 0) take(p); }
        for (const p of outfield) { if (starters.length >= 11) break; if (!placed.has(p)) take(p); }

        // How often a man in the matchday XI actually takes the field (vs being rested). Nudged up
        // across the board so a club's best men — and the agent's clients among them — feature more
        // often, not just occasionally. In a big match (final / play-off) nobody rests his starters:
        // key/starter roles are guaranteed to play, so several clients at one club all turn out.
        const ATTEND = { key: 0.97, starter: 0.90, rotation: 0.34, fringe: 0.20, youth: 0.11 };
        const BIG_START = { key: true, starter: true };
        const willPlay = pl => (bigMatch && BIG_START[effRole(pl)]) ? true : Rng.next() < (ATTEND[effRole(pl)] ?? 0.6);
        const benchPool = outfield.filter(p => !placed.has(p));   // remaining outfielders, best-first
        const finalStarters = [];
        starters.forEach(s => {
            const pl = s.p;
            if (pl === bestGK) { finalStarters.push(s); return; }     // the No.1 keeper plays
            if (willPlay(pl)) { finalStarters.push(s); return; }
            // rested -> a squad player deputises in his place, one who plays there if the bench has one
            const i = benchPool.findIndex(q => this.SHAPE_GROUP[q.position] === this.SHAPE_GROUP[s.pos]);
            const rep = i >= 0 ? benchPool.splice(i, 1)[0] : benchPool.shift();
            if (rep) finalStarters.push({ p: rep, pos: this.SHAPE_GROUP[rep.position] === this.SHAPE_GROUP[s.pos] ? rep.position : s.pos });
        });

        const subs = maybeLoan.concat(benchPool).slice(0, 5);
        const appear = [];
        finalStarters.forEach(s => appear.push({ p: s.p, pos: s.pos, full: true, g: 0, a: 0 }));
        subs.forEach(p => { if (Rng.next() < (ATTEND[effRole(p)] ?? 0.5) * 0.7) appear.push({ p, pos: p.position, full: false, g: 0, a: 0 }); });
        return appear.length ? appear : undefined;
    },
    // The match dressed in player detail: who scored and laid on the goals, cards, ratings. `appear` is the
    // lineup from pickLineup (picked here when not given).
    assignStats(clubId, compId, scored, conceded, bigMatch = false, appear) {
        const year = GameState.seasonStartYear;
        if (appear === undefined) appear = this.pickLineup(clubId, compId, bigMatch);
        if (!appear || !appear.length) return;

        const posW = { ST: 1.0, LW: 0.8, RW: 0.8, CAM: 0.7, CM: 0.4, CDM: 0.2, LB: 0.15, RB: 0.15, CB: 0.12, GK: 0.0 };
        const posWA = { ST: 1.0, LW: 0.95, RW: 0.95, CAM: 1.0, CM: 0.55, CDM: 0.3, LB: 0.4, RB: 0.4, CB: 0.12, GK: 0.015 };
        const sBias = p => (typeof Scouting !== 'undefined' ? Scouting.styleBias(p) : { goal: 1, assist: 1 });
        // A slight thumb on the scale for the agent's own clients — so the players you actually watch
        // get on the scoresheet more often — and a stronger nudge in the big one (final / play-off),
        // where you may well be in the stands. It only tilts WHO among those on the pitch is credited;
        // the team's goal/assist totals are unchanged.
        const clientMult = p => p.agentId === 'me' ? (bigMatch ? 1.9 : 1.35) : 1;
        const level = teamLevel(clubId);   // what he is measured against (goalShare)
        const wG = a => (posW[a.pos || a.p.position] ?? 0.3) * goalShare(a.p.ability, level) * sBias(a.p).goal * clientMult(a.p);   // (form: cappedWeights)
        const wA = a => (posWA[a.pos || a.p.position] ?? 0.3) * goalShare(a.p.ability, level) * formShare(a.p) * sBias(a.p).assist * clientMult(a.p);
        // A club always fields eleven, but only the players this save actually models turn up in
        // `appear`. Whatever is missing from the XI still scores its share, so give the unmodelled
        // remainder its own weight in the draw. Without this, a club whose background squad has
        // thinned out funnels EVERY goal it scores into the one tracked player on the pitch — which
        // is how full-backs ended up with 40+ goal seasons. A full XI has no ghosts, so healthy
        // clubs are completely unaffected.
        const ghostClub = Clubs.getClubById(clubId);
        const ghostAb = 1;   // an unmodelled team-mate plays at the team's level (goalShare 1)
        const ghosts = Math.max(0, 11 - appear.length);
        const ghostG = ghosts * 0.45 * ghostAb;   // ~ the average outfielder's goal weight
        const ghostA = ghosts * 0.50 * ghostAb;   // ~ the average outfielder's assist weight
        const gw = cappedWeights(appear, wG, ghostG, formShare);   // (once a match: the dominant one capped, then form on top)
        for (let i = 0; i < scored; i++) {
            const total = appear.reduce((s, a) => s + gw.get(a), 0) + ghostG || 1;
            let r = Rng.next() * total, pick = null;
            for (const a of appear) { r -= gw.get(a); if (r <= 0) { pick = a; break; } }
            if (!pick) continue;   // an unmodelled team-mate scored — nothing to record
            pick.g += 1;
            if (Rng.next() < 0.7) {
                const others = appear.filter(a => a !== pick);
                const t2 = others.reduce((s, a) => s + wA(a) + 0.05, 0) + ghostA;
                if (t2 > 0) {
                    let r2 = Rng.next() * t2, as = null;
                    for (const a of others) { r2 -= (wA(a) + 0.05); if (r2 <= 0) { as = a; break; } }
                    if (as) as.a += 1;   // otherwise an unmodelled team-mate laid it on
                }
            }
        }

        // yellow/red card rates by position: keepers almost never, forwards seldom, defenders/holding most
        const yellowRate = { GK: 0.02, CB: 0.15, LB: 0.13, RB: 0.13, CDM: 0.15, CM: 0.11, CAM: 0.08, LW: 0.06, RW: 0.06, ST: 0.06 };
        const win = scored > conceded, draw = scored === conceded;
        const resultBonus = win ? 0.55 : draw ? 0.05 : -0.4;
        const hasDlg = typeof Dialogue !== 'undefined' && !!Dialogue.traitMult;
        appear.forEach(a => {
            const p = a.p, loan = p.onLoanAt === clubId;
            const c = statBucket(p, year, clubId, loan, false, compId);
            c.apps += 1; c.goals += a.g; c.assists += a.a;
            if (p.position === 'GK' && conceded === 0) c.cs = (c.cs || 0) + 1;   // clean sheet
            p._weekApps = (p._weekApps || 0) + (a.full ? 1 : 0.5);
            // a hothead is booked and sent off a little more often (PERSONALITY_EFFECTS.cardChance); only
            // players with a personality are asked, so the background squads are untouched
            const cb = (sBias(p).card || 1) * (hasDlg ? Dialogue.traitMult(p, 'cardChance') : 1), yRate = (yellowRate[p.position] ?? 0.10) * cb, rRate = yRate * redShare(cb);
            const rr = Rng.next();
            if (rr < rRate) {
                c.red += 1; a.red = 1;
                p._suspended = (p._suspended || 0) + 1;                 // straight red -> one-match ban
            } else if (rr < yRate) {
                c.yellow += 1; a.yellow = 1;
                p._yellowsSeason = (p._yellowsSeason || 0) + 1;
                if (p._yellowsSeason % 5 === 0) p._suspended = (p._suspended || 0) + 1;  // 5th, 10th, 15th... yellow -> ban
            }
            // A rating measures you against the level you're playing at, not against a fixed
            // scale: holding your own at your own club's level is an unremarkable 6.6 season, and
            // a big average is earned by being better than the company you keep (or by scoring).
            // Keying this off raw ability instead meant anyone halfway decent averaged 7.5
            // everywhere. A season at your own level can still be exceptional — that's what the
            // form draw is for — it just isn't the default.
            // goals and assists weigh heavily: a season's scoring should visibly lift the average, so a
            // productive attacker rates above a same-level team-mate who doesn't chip in (goals 1.35,
            // assists 0.65 — up from 1.0 / 0.55)
            // Base 6.55 -> 6.35 and goals 1.35 -> 0.75, which puts the measured population mean
            // at 7.0 (it was 7.21) and a 14-18 goal season at ~7.2 rather than ~7.8. Both figures
            // are measured inside real league fixtures: a harness that invents its own scorelines
            // inflates the scorer's number badly, because his result bonus comes out far too high. The two
            // move together on purpose: cutting the base alone leaves a scorer's season inflated,
            // because outclassing your league is already paid once through levelGapRating and then
            // paid again through the goals that outclassing produces.
            const standout = standoutBonus(a.g, a.a);
            let rating = RATING_BASE + levelGapRating(p.ability - (ghostClub ? ghostClub.reputation : 50)) + resultBonus + a.g * RATING_PER_GOAL + a.a * RATING_PER_ASSIST + standout;
            if (conceded === 0 && (p.position === 'GK' || p.position === 'CB' || p.position === 'LB' || p.position === 'RB')) rating += 0.6;
            if (conceded >= 3 && (p.position === 'GK' || p.position === 'CB')) rating -= 0.45;
            // match to match: some days it just doesn't click (a professional's days vary a little less);
            // a standout game only ever clicks (drawn either way, so the run of random numbers is unchanged)
            const swing = PlayerGen.gauss(0, 0.62 * (hasDlg ? Dialogue.traitMult(p, 'ratingVariance') : 1));
            rating += standout > 0 ? Math.max(0, swing) : swing;
            rating += formBiasOf(p);                   // this season's form, and his temperament
            rating += moraleRatingMod(moraleAvg(p));   // derived from avg morale only — never a single dimension
            if (p.settling) rating -= 0.3;             // abroad and not yet at home: a small, temporary form drag
            rating = Math.max(4.0, Math.min(10, rating));
            c.ratingSum += rating; a.rating = rating;
            // (a hat-trick earns a call from him: Dialogue.onMatchPlayed decides which one)
            // rolling recent form (see effRole): the last dozen appearances, oldest dropping off
            p._recent = p._recent || [];
            p._recent.push({ g: a.g, a: a.a, r: Math.round(rating * 10) / 10 });
            if (p._recent.length > RECENT_FORM_WINDOW) p._recent.splice(0, p._recent.length - RECENT_FORM_WINDOW);
        });
        // Who played and what they did. The live sim ("Attend the Final") choreographs its
        // commentary to THIS, rather than deciding anything itself — that is what keeps an
        // attended match's stats identical to a quick-simmed one, and keeps the position/style
        // weighting above in charge of who scores. Quick sims ignore the return value.
        return appear;
    },

    sortedTable(div) {
        const T = (GameState.league.tables[div] || []).slice();
        T.sort((a, b) => b.Pts - a.Pts || (b.GF - b.GA) - (a.GF - a.GA) || b.GF - a.GF);
        return T;
    },

    finishSeason() {
        const L = GameState.league, year = GameState.seasonStartYear, awarded = [];
        ALL_LEAGUE_DIVS.forEach(div => {
            if (!L.tables[div]) return;
            const champ = this.sortedTable(div)[0];
            if (champ) { L.champions[div] = champ.clubId; this.awardTrophy(champ.clubId, div, year, awarded); }
        });
        if (L.beker && L.beker.winner) this.awardTrophy(L.beker.winner, 'BEKER', year, awarded);
        if (L.kbek && L.kbek.winner) this.awardTrophy(L.kbek.winner, 'KBEK', year, awarded);
        if (L.facup && L.facup.winner) this.awardTrophy(L.facup.winner, 'FACUP', year, awarded);
        if (L.llc && L.llc.winner) this.awardTrophy(L.llc.winner, 'LLC', year, awarded);
        if (L.dfb && L.dfb.winner) this.awardTrophy(L.dfb.winner, 'DFB', year, awarded);
        if (L.lpokal && L.lpokal.winner) this.awardTrophy(L.lpokal.winner, 'LPOKAL', year, awarded);
        if (L.cdr && L.cdr.winner) this.awardTrophy(L.cdr.winner, 'CDR', year, awarded);
        if (L.cfed && L.cfed.winner) this.awardTrophy(L.cfed.winner, 'CFED', year, awarded);
        if (L.schwcup && L.schwcup.winner) this.awardTrophy(L.schwcup.winner, 'SCHWCUP', year, awarded);
        if (L.cupabass && L.cupabass.winner) this.awardTrophy(L.cupabass.winner, 'CUPABASS', year, awarded);
        if (L.lichcup && L.lichcup.winner) this.awardTrophy(L.lichcup.winner, 'LICHCUP', year, awarded);
        if (L.coppaitalia && L.coppaitalia.winner) this.awardTrophy(L.coppaitalia.winner, 'COPPA', year, awarded);
        if (L.coppacompagno && L.coppacompagno.winner) this.awardTrophy(L.coppacompagno.winner, 'COPPACOMP', year, awarded);
        if (L.coupefrance && L.coupefrance.winner) this.awardTrophy(L.coupefrance.winner, 'COUPEFR', year, awarded);
        if (L.coupenational && L.coupenational.winner) this.awardTrophy(L.coupenational.winner, 'COUPENAT', year, awarded);
        if (L.tacaportugal && L.tacaportugal.winner) this.awardTrophy(L.tacaportugal.winner, 'TACAPT', year, awarded);
        if (L.segundataca && L.segundataca.winner) this.awardTrophy(L.segundataca.winner, 'SEGTACA', year, awarded);
        if (L.belgiancup && L.belgiancup.winner) this.awardTrophy(L.belgiancup.winner, 'BELCUP', year, awarded);
        if (L.notrecoupe && L.notrecoupe.winner) this.awardTrophy(L.notrecoupe.winner, 'NOTRECOUPE', year, awarded);
        // UEFA competitions — the finals are played in week 47, before this runs
        if (L.europe && L.europe.comps) ['UCL', 'UEL', 'UECL'].forEach(k => {
            const c = L.europe.comps[k];
            if (c && c.ko && c.ko.winner) this.awardTrophy(c.ko.winner, k, year, awarded);
        });
        L.finished = true;
        return awarded;
    },

    awardTrophy(clubId, compId, year, awarded) {
        const winners = GameState.players.filter(p => {
            const s = p.stats[year]; if (!s) return false;
            return Object.values(s).some(st => st.clubId === clubId && !st.youth);
        });
        const clientWinners = [];
        winners.forEach(p => {
            // `aw` stamps WHEN he won it: the interest boost it carries runs 52 weeks from that
            // moment, not to the end of the next season (see Agency._boostFresh)
            p.trophies.push({ year, compId, clubId, aw: GameState.absWeek() });
            if (p.agentId === 'me') {
                clientWinners.push(p.id);
                const rep = Agency.trophyRep(compId);
                if (rep > 0) Agency.bumpRep(rep, 'trophy');
                if (p.morale) {
                    // a medal means a little more to a showman (PERSONALITY_EFFECTS.bigMomentMorale)
                    const big = (typeof Dialogue !== 'undefined' && Dialogue.traitMult) ? Dialogue.traitMult(p, 'bigMomentMorale') : 1;
                    p.morale.club = Math.min(100, p.morale.club + Math.round(MORALE.TROPHY_CLUB * big)); p.morale.agent = Math.min(100, p.morale.agent + Math.round(MORALE.TROPHY_AGENT * big)); p.morale.time = Math.min(100, p.morale.time + Math.round((MORALE.TROPHY_TIME || 0) * big));
                }
            }
        });
        awarded.push({ clubId, compId, clients: clientWinners });
    }
};
