// ============================================================
//  The editions of every international competition, as Competitions > International shows them
//  (ui/js/screen-intl.js): one picker entry per competition, each showing its current edition or,
//  between editions, the LAST one.
//
//  Where an edition lives: on a season (GameState.intl.seasons[y], which keeps only the current and
//  the previous season) or on a World Cup cycle (I.am / I.caf / I.ao .cycles['WC-2030']). When a
//  season or a cycle is pruned, every edition on it that is still the newest of its competition is
//  copied to I.arc[code] first: a World Cup, a EURO, a Copa stay viewable for the four years until
//  the next one. Once the next edition starts (it exists on a stored season / cycle), the archived
//  copy is discarded (_sweepArchive, every week). So the full details of a competition are kept for
//  its latest edition only; the roll of honour, the nations' finishes (I.fin) and the players'
//  international records are kept for good, as before.
//
//  An edition object E holds only its competition's part, shaped like the season (or cycle) it came
//  from, so the screen reads the same paths whether it is stored or archived: E.tour, E.am.copa,
//  E.caf.afq, E.cm, ... plus E.year (the season it belongs to; for a cycle the World Cup year) and
//  E.type (the season type). The parts share the stored objects: nothing is copied.
// ============================================================
Object.assign(Internationals, {
    // code -> { conf, kind, season(S) | region + cycle(c), winner(E)?, done(E)?, started(E)? }
    //   kind: 'tour' (a final tournament), 'league' (a Nations League), 'qual' (qualifying), 'po', 'match'
    //   season / cycle: the S-shaped part of a season / cycle this competition needs, or null if none
    //   winner: the edition's winner once known; done: the edition is over (default: a winner is known);
    //   started: the edition is being played (default: it exists), e.g. a Copa is drawn before its groups
    EDITIONS: (() => {
        const omit = (o, keys) => { const r = {}; Object.keys(o).forEach(k => { if (!keys.includes(k)) r[k] = o[k]; }); return r; };
        const played = f => !!f && f.hg != null;
        return {
            INTL_WC: { conf: 'WORLD', kind: 'tour', season: S => S.type === 'WORLD_CUP' && S.tour ? { tour: S.tour } : null, winner: E => E.tour.winner },
            INTL_WCPO: { conf: 'WORLD', kind: 'po', season: S => S.type === 'WORLD_CUP' && S.wc && S.wc.ic && (S.wc.ic.sf || S.wc.ic.semis) ? { wc: { ic: S.wc.ic } } : null, done: E => !!E.wc.ic.winners },
            INTL_FINALISSIMA: { conf: 'WORLD', kind: 'match', season: S => S.am && S.am.finalissima ? { am: { finalissima: S.am.finalissima } } : null, winner: E => Internationals.winnerOf(E.am.finalissima) },
            INTL_EURO: { conf: 'UEFA', kind: 'tour', season: S => S.type === 'EURO' && S.tour ? { tour: S.tour } : null, winner: E => E.tour.winner },
            INTL_NL: { conf: 'UEFA', kind: 'league', season: S => S.type === 'NATIONS_LEAGUE' && S.leagues ? omit(S, ['year', 'type', 'am', 'caf', 'ao']) : null, winner: E => E.result && E.result.winner, done: E => !!(E.result && E.movement) },
            INTL_QUAL: { conf: 'UEFA', kind: 'qual', season: S => S.type !== 'NATIONS_LEAGUE' && S.l1 ? omit(S, ['year', 'type', 'am', 'caf', 'ao', 'tour']) : null,
                done: E => !!(E.qual && E.po && E.po.paths && E.po.paths.every(p => played(p.final))) },
            INTL_COPA: { conf: 'CONMEBOL', kind: 'tour', season: S => S.am && S.am.copa ? { am: { copa: S.am.copa } } : null, winner: E => E.am.copa.tour && E.am.copa.tour.winner, started: E => !!E.am.copa.tour },
            INTL_CMQ: { conf: 'CONMEBOL', kind: 'qual', region: 'am', cycle: c => c.cm ? { cm: c.cm } : null, done: E => E.cm.fx.every(played) },
            INTL_GOLD: { conf: 'CONCACAF', kind: 'tour', season: S => S.am && S.am.gold ? { am: { gold: S.am.gold } } : null, winner: E => E.am.gold.tour && E.am.gold.tour.winner, started: E => !!E.am.gold.tour },
            INTL_CNL: { conf: 'CONCACAF', kind: 'league', season: S => S.am && S.am.cnl ? { am: { cnl: S.am.cnl } } : null, winner: E => E.am.cnl.A && E.am.cnl.A.winner,
                done: E => ['A', 'B', 'C'].every(L => !E.am.cnl[L] || E.am.cnl[L].winner) },
            INTL_CCQ: { conf: 'CONCACAF', kind: 'qual', region: 'am', cycle: c => c.cc ? { cc: c.cc } : null, done: E => !!E.cc.result },
            INTL_AFCON: { conf: 'CAF', kind: 'tour', season: S => S.caf && S.caf.afq && S.caf.afq.tour ? { caf: { afq: { tour: S.caf.afq.tour, hosts: S.caf.afq.hosts } } } : null, winner: E => E.caf.afq.tour.winner },
            INTL_AFCONQ: { conf: 'CAF', kind: 'qual', season: S => S.caf && S.caf.afq ? { caf: { afq: omit(S.caf.afq, ['tour']) } } : null, done: E => !!E.caf.afq.qualified },
            INTL_ANL: { conf: 'CAF', kind: 'league', season: S => S.caf && S.caf.anl ? { caf: { anl: S.caf.anl } } : null, winner: E => E.caf.anl.tour && E.caf.anl.tour.winner },
            INTL_CAFQ: { conf: 'CAF', kind: 'qual', region: 'caf', cycle: c => c.q ? { q: c.q } : null, done: E => !!E.q.result && (!E.q.playoff || played(E.q.playoff.final)) },
            INTL_AC: { conf: 'AFC', kind: 'tour', season: S => S.ao && S.ao.ac ? { ao: { ac: S.ao.ac } } : null, winner: E => E.ao.ac.tour && E.ao.ac.tour.winner, started: E => !!E.ao.ac.tour },
            INTL_AFCNL: { conf: 'AFC', kind: 'league', season: S => S.ao && S.ao.nl ? { ao: { nl: S.ao.nl } } : null, winner: E => E.ao.nl.result && E.ao.nl.result.winner,
                done: E => !!(E.ao.nl.result && E.ao.nl.movement) },
            INTL_AFCQ: { conf: 'AFC', kind: 'qual', region: 'ao', cycle: c => c.nl ? { nl: c.nl } : null, done: E => !!E.nl.result },
            INTL_ONC: { conf: 'OFC', kind: 'tour', season: S => S.ao && S.ao.onc && S.ao.onc.tour ? { ao: { onc: { tour: S.ao.onc.tour, hosts: S.ao.onc.hosts } } } : null, winner: E => E.ao.onc.tour.winner },
            INTL_ONCQ: { conf: 'OFC', kind: 'qual', season: S => S.ao && S.ao.onc ? { ao: { onc: omit(S.ao.onc, ['tour']) } } : null, done: E => !!E.ao.onc.q && (E.ao.onc.q.fx || []).every(played) },
            INTL_OFCQ: { conf: 'OFC', kind: 'qual', region: 'ao', cycle: c => c.ofc ? { ofc: c.ofc } : null, done: E => !!E.ofc.result },
        };
    })(),
    _part(def, o) { try { return def.season ? def.season(o) : def.cycle(o); } catch (e) { return null; } },
    _cycles(region) { const I = this.state(), R = I && I[region]; return (R && R.cycles) || {}; },

    // the edition stored on a season / cycle (not the archive): { E, year, key? } or null.
    // `skip` leaves out the season or cycle being pruned.
    _stored(code, skip) {
        const def = this.EDITIONS[code], I = this.state();
        if (!def || !I) return null;
        if (def.season) {
            const ys = Object.keys(I.seasons || {}).map(Number).sort((a, b) => b - a);
            for (const y of ys) {
                const S = I.seasons[y]; if (!S || S === skip) continue;
                const p = this._part(def, S);
                if (p) return { E: Object.assign({ year: S.year, type: S.type }, p), year: y };   // the competition's own part only
            }
            return null;
        }
        const cyc = this._cycles(def.region);
        const keys = Object.keys(cyc).filter(k => cyc[k] !== skip && this._part(def, cyc[k])).sort();
        if (!keys.length) return null;
        // the cycle running now (or the last one, until its World Cup is over), as the old tabs had it
        const y = GameState.seasonStartYear + (GameState.week <= 2 ? 0 : 1);
        const k = keys.find(x => +x.slice(3) >= y) || keys[keys.length - 1];
        return { E: Object.assign({ key: k, year: +k.slice(3) }, this._part(def, cyc[k])), year: +k.slice(3), key: k };
    },
    // the edition to show: the stored one, else the archived last one. { code, E, year, archived } or null
    edition(code) {
        const s = this._stored(code);
        if (s) return { code, E: s.E, year: s.year, archived: false };
        const I = this.state(), a = I && I.arc && I.arc[code];
        return a ? { code, E: a.E, year: a.y, archived: true } : null;
    },
    // over (a winner is known, or the competition's own test), and being played (drawn far enough)
    editionDone(code, ed) {
        const def = this.EDITIONS[code]; if (!def || !ed) return false;
        try { return def.done ? !!def.done(ed.E) : !!(def.winner && def.winner(ed.E)); } catch (e) { return false; }
    },
    editionStarted(code, ed) {
        const def = this.EDITIONS[code]; if (!def || !ed) return false;
        try { return def.started ? !!def.started(ed.E) : true; } catch (e) { return true; }
    },
    editionWinner(code, ed) {
        const def = this.EDITIONS[code]; if (!def || !def.winner || !ed) return null;
        try { return def.winner(ed.E) || null; } catch (e) { return null; }
    },

    // ---- the archive: called just before a season / cycle is pruned ----
    _arc() { const I = this.state(); return I.arc || (I.arc = {}); },
    _archiveSeason(S) {
        if (!S) return;
        Object.keys(this.EDITIONS).forEach(code => {
            const def = this.EDITIONS[code]; if (!def.season) return;
            const p = this._part(def, S);
            if (!p || this._stored(code, S)) return;   // nothing here, or a newer edition is already stored
            this._arc()[code] = { y: S.year, E: Object.assign({ year: S.year, type: S.type }, p) };
        });
    },
    _archiveCycle(region, key, cyc) {
        if (!cyc) return;
        Object.keys(this.EDITIONS).forEach(code => {
            const def = this.EDITIONS[code]; if (def.region !== region) return;
            const p = this._part(def, cyc);
            if (!p || this._stored(code, cyc)) return;
            this._arc()[code] = { y: +key.slice(3), E: Object.assign({ key, year: +key.slice(3) }, p) };
        });
    },
    // an archived edition goes once the next one has started
    _sweepArchive() {
        const I = this.state(); if (!I || !I.arc) return;
        Object.keys(I.arc).forEach(code => { if (!this.EDITIONS[code] || this._stored(code)) delete I.arc[code]; });
    },

    // ---- reading an edition (Nations and Stats tabs) ----
    // every match of an edition with where it sits: [{ f, path }] (a two-legged tie gives its legs),
    // and every group: [{ g, path }] ({ id, teams, fx })
    editionWalk(E) {
        const fx = [], groups = [], seen = new Set();
        const walk = (o, path, depth) => {
            if (!o || typeof o !== 'object' || depth > 9 || seen.has(o)) return;
            seen.add(o);
            if (Array.isArray(o)) { o.forEach((x, i) => walk(x, path.concat(i), depth + 1)); return; }
            if (typeof o.h === 'string' && typeof o.a === 'string' && 'hg' in o) { fx.push({ f: o, path }); return; }
            if (Array.isArray(o.teams) && Array.isArray(o.fx)) groups.push({ g: o, path });
            Object.keys(o).forEach(k => walk(o[k], path.concat(k), depth + 1));
        };
        walk(E, [], 0);
        return { fx, groups };
    },
});
