// ============================================================
//  Season review — the numbers behind the end-of-season report.
//
//  Built once, the week a season ends (Sim._endOfSeason, week 47 -> 48), and stored on the review
//  mail as `m.review`. Only ids and numbers live here, never text: the interface (ui/js/screen-review.js)
//  writes it out in whatever language is set when it is opened, and a mail from before this existed
//  simply keeps its plain-text body.
//
//  The clients' promotions and relegations are only known at the rollover (week 52 -> 1), so
//  Sim._rollNewSeason adds them to the same mail later (addMoves).
//
//  The verdict ("Your best season yet") compares this season with every earlier season of this save
//  on three measures, kept in agency.seasonLog:
//    - trophies  : competitions won by a team with at least one of your clients in it
//    - net       : income minus expenses on the season's finance ledger
//    - rep       : reputation gained since the season started (agency.repStart)
//  A measure is a record when it is above zero and beats every earlier season. Two or more records
//  make "your best season yet"; one names that record; losing money AND reputation is "a tough
//  season"; anything else is a plain review.
// ============================================================
const SeasonReview = {
    VERSION: 1,

    // remembered at every rollover (and at a new game): what the season's reputation started from
    noteSeasonStart() {
        const a = GameState.agency; if (!a) return;
        a.repStart = { y: GameState.seasonStartYear, v: a.reputation || 0 };
    },

    // the agency's reputation when this season started, or null on a save from before it was kept
    repAtStart(year) {
        const r = GameState.agency && GameState.agency.repStart;
        return (r && r.y === year) ? r.v : null;
    },

    // ability at the start of `year` (the last point recorded before week 1), else his first point
    _abilityAtStart(p, year) {
        const arr = (p.history && p.history.ability) || [];
        const start = year * 52 + 1;
        let v = null;
        for (const pt of arr) { if (pt.t < start) v = pt.value; else break; }
        if (v == null && arr.length) v = arr[0].value;
        return v == null ? p.ability : v;
    },

    _name(id) {
        if (!id) return '';
        return (Clubs.getClubById(id) || {}).name || (typeof League !== 'undefined' ? League.teamName(id) : id);
    },

    // which measures beat every earlier season (strictly, and only when above zero)
    _records(cur, prior) {
        const rec = { trophies: false, net: false, rep: false };
        if (!prior.length) return rec;
        const beats = (k) => cur[k] != null && cur[k] > 0 && prior.every(s => s[k] == null || cur[k] > s[k]);
        rec.trophies = beats('trophies');
        rec.net = beats('net');
        rec.rep = beats('rep');
        return rec;
    },
    _verdict(cur, rec, prior) {
        if (!prior.length && GameState.seasonsCompleted() === 0) return 'first';
        const n = (rec.trophies ? 1 : 0) + (rec.net ? 1 : 0) + (rec.rep ? 1 : 0);
        if (n >= 2) return 'best';
        if (rec.trophies) return 'trophies';
        if (rec.net) return 'income';
        if (rec.rep) return 'rep';
        if (cur.net < 0 && cur.rep != null && cur.rep < 0) return 'tough';
        return 'steady';
    },

    // awarded: League.finishSeason()'s list ({ compId, clubId, clients: [ids] }); back: ids of the
    // clients who just came home from a loan or a youth side
    build(year, awarded, back) {
        const a = GameState.agency, L = GameState.league || {};
        const hc = GameState.homeCountry || 'Netherlands';
        const seasonStart = year * 52 + 1, now = GameState.absWeek();
        const clients = (typeof Agency !== 'undefined') ? Agency.clients() : GameState.players.filter(p => p.agentId === 'me');

        // ---- silverware ----
        const silver = (awarded || []).filter(x => x.clients && x.clients.length)
            .map(x => ({ compId: x.compId, clubId: x.clubId, clients: x.clients.slice() }));

        // ---- money (the season's ledger so far: the off-season weeks still to come are small) ----
        const led = a.ledger || {};
        const inc = [], exp = [];
        Object.keys(led).forEach(c => { const v = Math.round(led[c] || 0); if (v > 0) inc.push([c, v]); else if (v < 0) exp.push([c, v]); });
        inc.sort((x, y) => y[1] - x[1]); exp.sort((x, y) => x[1] - y[1]);
        const income = inc.reduce((s, x) => s + x[1], 0), expense = exp.reduce((s, x) => s + x[1], 0);
        const net = income + expense;

        // ---- reputation ----
        const repTo = Math.round((a.reputation || 0) * 100) / 100;
        const repFrom0 = this.repAtStart(year);
        const repFrom = repFrom0 == null ? null : Math.round(repFrom0 * 100) / 100;

        // ---- your clients, season by season ----
        const table = clients.map(p => {
            const t = seasonTotals(p, year);
            const from = this._abilityAtStart(p, year);
            return { id: p.id, pos: p.position, apps: t.apps, g: t.goals, a: t.assists, avg: Math.round(t.avg * 100) / 100, abl: p.ability - from, from };
        }).sort((x, y) => y.apps - x.apps || y.avg - x.avg);
        const signed = clients.filter(p => p._signedAbs != null && p._signedAbs >= seasonStart).length;

        // ---- highlights ----
        const hi = {};
        const regulars = table.filter(r => r.apps >= 10);
        if (regulars.length) {
            const s = regulars.slice().sort((x, y) => y.avg - x.avg || y.g - x.g)[0];
            hi.star = { id: s.id, avg: s.avg, apps: s.apps, g: s.g, a: s.a };
        }
        const riser = table.filter(r => r.abl >= 2).sort((x, y) => y.abl - x.abl)[0];
        if (riser) hi.rise = { id: riser.id, from: riser.from, to: riser.from + riser.abl };
        let deal = null;
        GameState.players.forEach(p => {
            if (!(p.agentId === 'me' || p.everClient)) return;
            ((p.history && p.history.fees) || []).forEach(f => {
                if (f.t >= seasonStart && f.t <= now && (f.value || 0) > 0 && (!deal || f.value > deal.fee)) deal = { id: p.id, fee: f.value, toId: f.toId || null };
            });
        });
        if (deal) hi.deal = deal;
        if (typeof LeagueRecords !== 'undefined' && GameState.leagueRecords && GameState.leagueRecords.broken) {
            const recs = [];
            Object.entries(GameState.leagueRecords.broken).forEach(([id, br]) => {
                if (!br || br.year !== year || !br.pid) return;
                const [div, key] = id.split(':');
                recs.push({ div, key, v: br.v, pid: br.pid });
            });
            if (recs.length) hi.records = recs.slice(0, 3);
            hi.recordCount = recs.length;
        }
        const label = GameState.seasonLabelFor(year);
        let injN = 0, injW = 0;
        clients.forEach(p => {
            (p.injuryHistory || []).forEach(h => { if (h.season === label) { injN++; injW += (h.out != null ? h.out : (h.weeks || 0)); } });
            if (p.injury && p.injury.startAbs != null && p.injury.startAbs >= seasonStart) { injN++; injW += Math.max(0, now - p.injury.startAbs); }
        });
        hi.inj = { n: injN, w: injW };

        // ---- around the leagues (the home country, plus Europe's three winners) ----
        const homeDivs = (typeof COUNTRY_DIVS !== 'undefined' && COUNTRY_DIVS[hc]) || ['ERE', 'EED', 'TWD', 'DRD'];
        const champs = homeDivs.map(d => { const r = League.sortedTable(d)[0]; return r ? [d, r.clubId] : null; }).filter(Boolean);
        // [competition id (null for a created country's cup), winner, fallback name]
        const homeCups = (typeof COUNTRY_CUPS !== 'undefined' && COUNTRY_CUPS[hc]) || [['beker', 'Dutch Cup'], ['kbek', 'De kleine Beker']];
        const cups = homeCups.map(([key, fallback]) => (L[key] && L[key].winner) ? [this.CUP_KEY_COMP[key] || null, L[key].winner, fallback || key] : null).filter(Boolean);
        const po = homeDivs.slice(1).map(d => (L.playoffs && L.playoffs[d] && L.playoffs[d].winner) ? [d, L.playoffs[d].winner] : null).filter(Boolean);
        const barrage = (hc === 'Switzerland' && L.swissBarrage) ? { top: L.swissBarrage.top ? L.swissBarrage.top.winner : null, bottom: L.swissBarrage.bottom ? L.swissBarrage.bottom.winner : null } : null;
        const europe = (L.europe && L.europe.comps) ? ['UCL', 'UEL', 'UECL'].map(k => { const w = L.europe.comps[k] && L.europe.comps[k].ko && L.europe.comps[k].ko.winner; return w ? [k, w, this._name(w)] : null; }).filter(Boolean) : [];

        // ---- before next season ----
        const todo = {
            expiring: clients.filter(p => !p.freeAgent && p.clubId && p.contractUntilSeason != null && p.contractUntilSeason <= year).map(p => p.id),
            repEnding: clients.filter(p => p.repUntilSeason != null && p.repUntilSeason <= year && !p.repExpired).map(p => p.id),
            back: (back || []).slice(),
        };

        // ---- the verdict, against this save's earlier seasons ----
        const cur = { y: year, trophies: silver.length, net, rep: repFrom == null ? null : Math.round((repTo - repFrom) * 100) / 100 };
        const log = a.seasonLog || (a.seasonLog = []);
        const prior = log.filter(s => s.y < year);
        const records = this._records(cur, prior);
        const verdict = this._verdict(cur, records, prior);
        const i = log.findIndex(s => s.y === year);
        if (i >= 0) log[i] = cur; else log.push(cur);

        return {
            v: this.VERSION, year, verdict, records,
            kpi: { trophies: silver.length, net, repFrom, repTo, clients: clients.length, signed },
            silver, hi, table, moves: null,
            money: { inc, exp, income, expense, net },
            league: { hc, champs, cups, po, barrage, europe },
            todo,
        };
    },

    // the rollover: your clients' promotions and relegations join the review
    addMoves(mail, moves) {
        if (!mail || !mail.review) return;
        mail.review.moves = moves.map(m => ({ id: m.id, type: m.type, division: m.division, to: m.to || null, clubId: m.clubId || null }));
    },

    // the newest review still in the inbox
    latestMail() { return (GameState.inbox || []).find(m => m.kind === 'summary' && m.review) || null; },

    CUP_KEY_COMP: { beker: 'BEKER', kbek: 'KBEK', facup: 'FACUP', llc: 'LLC', dfb: 'DFB', lpokal: 'LPOKAL', cdr: 'CDR', cfed: 'CFED', schwcup: 'SCHWCUP', cupabass: 'CUPABASS', lichcup: 'LICHCUP', coppaitalia: 'COPPA', coppacompagno: 'COPPACOMP', tacaportugal: 'TACAPT', segundataca: 'SEGTACA', belgiancup: 'BELCUP', notrecoupe: 'NOTRECOUPE', coupefrance: 'COUPEFR', coupenational: 'COUPENAT' },
};

if (typeof module !== 'undefined' && module.exports) module.exports = { SeasonReview };
