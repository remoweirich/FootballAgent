// ============================================================
//  Personality data — what each personality pole changes OUTSIDE the chat.
//
//  One table, so balancing is a matter of changing numbers. Every system reads it through
//  Dialogue.traitMult / traitDelta / traitFlat (js/dialogue.js) and never checks a pole by name.
//
//  Each effect lists a delta per pole. A client's primary pole counts in full, his secondary at
//  PERSONALITY.SECONDARY; the two add up and the multiplier is clamped to PERSONALITY.CLAMP:
//      mult = 1 + delta[primary] + delta[secondary] * 0.6        (kept within 0.8 .. 1.2)
//  Keep every value near 10%. The multiplier is never shown as a number in the interface.
//
//  Loaded before dialogue.js. A harness that leaves this file out runs with no effects (every
//  multiplier is 1), which is what most of the older engine tests do.
// ============================================================
const PERSONALITY_EFFECTS = {
    complaintSpeed:     { hothead: +0.10, humble: -0.10 },        // how soon a complaint opens and how fast it escalates
    moraleSwing:        { hothead: +0.10, professional: -0.10 },  // weekly morale movement: club, playing time, wage
    cardChance:         { hothead: +0.10 },                       // yellow and red cards
    ratingVariance:     { professional: -0.10 },                  // the match-to-match spread of his rating
    wageAsk:            { showman: +0.05, humble: -0.05, mercenary: +0.10 },   // what he thinks he is worth
    goodSeasonWageJump: { professional: -0.10 },                  // "I could earn more" after a strong season
    sponsorValue:       { showman: +0.10 },                       // what a sponsor offers for him
    bigMomentMorale:    { showman: +0.10 },                       // trophies, promotions, a season to remember; and being left out of a big game
    benchPatience:      { humble: +0.10 },                        // how well he takes a week on the bench
    renewalAtClub:      { loyal: -0.10 },                         // what he asks of the club he is already at
    offerPayWeight:     { mercenary: +0.10 },                     // how much the pay counts in an offer's stars
    agentNeglect:       { loyal: -0.10 },                         // how fast he feels neglected by you
    homeCountryMorale:  { homebody: +0.10 },                      // club morale target while he plays in his home country
    contractLengthLong: { homebody: +0.10, adventurer: -0.10 },   // 4+ years suits him (+) or ties him down (-); 1 to 2 years the reverse
    declineSpeed:       { professional: -0.10, showman: +0.10 },  // how fast his ability fades once he is past his best (players.js AGEING)

    // FLAT effects (Dialogue.traitFlat): either pole counts in full, no 60% for the secondary. These
    // carry rules that existed before this table and must behave exactly as they did.
    abroadOffer:        { homebody: -1, adventurer: +1 },         // score points in an offer's stars for a move abroad
    settleWeeks:        { homebody: 1.75, adventurer: 0.5 },      // multiplier on the settling-in period abroad
};

const PERSONALITY = {
    SECONDARY: 0.6,              // weight of the secondary pole
    CLAMP: [0.8, 1.2],           // a multiplier never leaves this range, however the poles stack
    HINT_SCOUT_QUALITY: 70,      // a Chief scout (Scouts.titleFor) reads a prospect well enough for a first impression
    TERM_LONG: 4, TERM_SHORT: 2, // contract length in seasons: 4+ is long, 1 to 2 is short, 3 is neither
    TERM_SCORE: 6,               // offer-star score points per 1.0 of contractLengthLong (0.10 -> 0.6, a tenth of the star range)
};

if (typeof module !== 'undefined' && module.exports) module.exports = { PERSONALITY_EFFECTS, PERSONALITY };
