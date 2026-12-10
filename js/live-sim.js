// ============================================================
//  Live sim — client puzzle events ("Attend the Final")
// ============================================================
// Pure engine layer: assembles commentary chains from js/live-sim-data.js, binds clients to the
// pieces, and resolves the result tags into concrete match events. NO DOM access — the view layer
// renders what buildChain/resolveChain hand back. See docs/live-sim-events.md for the data.
//
// The one rule everything rests on: XY names the piece's OWN player (S in a start, M in a middle,
// E in an end). A piece containing XY must bind to a client whose role code it lists; a piece
// WITHOUT XY is connective — its actor is whoever the previous piece bound. That is not a
// convention imposed on the data, it is what the data does: 88 of 89 starts name someone, while
// 80 of 84 middles and 193 of 247 ends just say "he".
//
// Only clients are ever named. The refs O (an opponent) and T (a team-mate) exist in the tags but
// deliberately resolve to nobody: they move team-level stats and render as anonymous feed lines.

const LIVE_SIM = {
    MAX_MIDDLES: 2,          // start -> middle -> middle -> end at most
    SECOND_MIDDLE_CHANCE: 0.15,
    PENALTY_MATCH_RATE: 0.25,       // share of watched matches that see a spot kick
    PENALTY_CLIENT_WIN_CHANCE: 0.4, // of those, how often an attending client earns it vs a random award
    CORNER_BASE: 2, CORNER_SPREAD: 6,   // corners per side: 2..7
    CORNER_EVENT_CHANCE: 0.22,      // chance a corner is narrated as a client event, not just a tick
    CORNER_EVENT_MAX: 1,            // at most this many narrated corner events per match
    CORNER_LINES_MAX: 0,            // ...plus at most this many PLAIN corner lines per side (none since
                                    // 1.0.41: a bare "Corner — Team" is about nobody you represent).
                                    // Every corner still counts toward the stat, just unwritten.
    CORNER_FOLLOW_CHANCE: 0.25,     // chance a plain corner chains into a follow-up beat (header/shot, no goal)
    // ---- the countable side of a performance -------------------------------------------------
    // Goals, assists and cards belong to the engine and may never be invented here. Shots, saves
    // and tackles are NOT stored by the engine, so the live view is free to award them — and must,
    // or a client who was narrated four times finishes the match reading "no stats yet", which is
    // what players were seeing. These are credited to events that already feature him, so the feed
    // and the stat line always tell the same story.
    STAT_FROM_EVENT: 0.55,          // chance a narrated beat with no countable outcome credits one
    MIN_SHOTS_ATT: 1,               // a forward/winger who played finishes with at least this many
    MIN_TOUCHES_OTHER: 1,           // everyone else gets at least one shot, tackle or save
    SAVES_PER_GOAL_FACED: 1.6,      // a keeper's save count scales with how busy his goal was
    SAVES_BASE: 2, SAVES_SPREAD: 4, // ...on top of a plain 2-5
    // ---- substitutions (who comes on and off is the live view's to show; the engine only knows who
    // started). Chance a STARTER is taken off, by position, then the modifiers; a Star Player and a man
    // sent off never are. A bench client who played comes on between ON_FROM and ON_TO (at half-time
    // HALF_TIME of the time). Nobody leaves before, or arrives after, an event the result needs from him.
    SUB_OFF: { ST: 0.45, LW: 0.45, RW: 0.45, CM: 0.35, CAM: 0.35, CDM: 0.20, LB: 0.20, RB: 0.20, CB: 0.08, GK: 0.0025 },
    SUB_BOOKED: 0.15, SUB_LEAD2: 0.15, SUB_VETERAN: 0.10, SUB_VETERAN_AGE: 32, SUB_PER_GOAL: -0.15,
    SUB_OFF_FROM: 60, SUB_OFF_TO: 88, SUB_ON_FROM: 55, SUB_ON_TO: 85, SUB_HALF_TIME: 0.2, SUB_MAX_PER_SIDE: 5,
    PLACEHOLDER_CLIENT: 'XY',
    PLACEHOLDER_TEAM: 'xy (player\'s team)',
    PLACEHOLDER_OPP: 'yx (opposition team)',
};

const LiveSim = {
    _idx: null,

    // ---- localisation ---------------------------------------------------------------------
    // Active locale, or 'en' when no i18n is loaded (e.g. the headless live-sim test).
    _loc() { return (typeof I18n !== 'undefined' && I18n.locale) || 'en'; },
    // Locales that ship a commentary overlay. The overlay files declare a top-level const and load
    // BEFORE this file, so they can neither self-register nor be read off globalThis — hence
    // the explicit probes. Adding a language is one line here plus the data file.
    OVERLAY_LOCALES: ['de', 'es', 'fr', 'pt', 'it', 'nl'],
    _overlayFor(loc) {
        if (loc === 'de') return typeof LIVE_SIM_DE !== 'undefined' ? LIVE_SIM_DE : null;
        if (loc === 'es') return typeof LIVE_SIM_ES !== 'undefined' ? LIVE_SIM_ES : null;
        if (loc === 'fr') return typeof LIVE_SIM_FR !== 'undefined' ? LIVE_SIM_FR : null;
        if (loc === 'pt') return typeof LIVE_SIM_PT !== 'undefined' ? LIVE_SIM_PT : null;
        if (loc === 'it') return typeof LIVE_SIM_IT !== 'undefined' ? LIVE_SIM_IT : null;
        if (loc === 'nl') return typeof LIVE_SIM_NL !== 'undefined' ? LIVE_SIM_NL : null;
        return null;
    },
    // Every overlay's text for one English piece — { de: '...', es: '...' } — leaving out
    // locales with no entry, or null if none has one. Built once per piece at init, so rendering
    // stays a plain lookup.
    _translations(en) {
        let out = null;
        for (const loc of this.OVERLAY_LOCALES) {
            const o = this._overlayFor(loc), t = o && o[en];
            if (t) (out = out || {})[loc] = t;
        }
        return out;
    },
    // Locale text for a line the ENGINE builds (not workbook prose). `en` is the English source and
    // is used verbatim when no i18n is loaded at all, so the headless live-sim test still reads.
    _t(key, vars, en) {
        if (typeof I18n !== 'undefined' && I18n.t) return I18n.t(key, vars);
        return String(en).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? vars[k] : m));
    },

    // corner cues, matched against a start piece's prose (see init)
    CORNER_ATTACK_RE: /corner\s+(for|won)|up come the giants|plants the ball in the quadrant|run-up to the corner/i,
    CORNER_DEFEND_RE: /corner against/i,

    // ---------------------------------------------------------------- data indexing (once)
    // Called lazily; the JSON asset is parsed by the script tag, this just adds lookup structure.
    // Role codes become Sets so eligibility is O(1) instead of a scan of up to 22 strings.
    init(data) {
        if (this._idx && !data) return this._idx;
        const D = data || (typeof LIVE_SIM_DATA !== 'undefined' ? LIVE_SIM_DATA : null);
        if (!D) throw new Error('LIVE_SIM_DATA not loaded');
        const prep = list => list.map((p, i) => ({
            id: i, key: p.k, text: p.t, weight: p.w, tags: p.r || '',
            // Translated display text per locale (from the js/live-sim-data-<loc>.js overlays), or
            // null to fall back to English. Only the display swaps — names and corner cues
            // stay read off the English text.
            tr: this._translations(p.t),
            codes: new Set(p.c),
            keys: this.parseKey(p.k),
            names: p.t.indexOf(LIVE_SIM.PLACEHOLDER_CLIENT) >= 0,   // does this piece name its player?
            // corner cue, read from the prose so it survives the author reorganising families:
            // 'attack' = the client's team has the corner, 'defend' = they are defending one.
            corner: this.CORNER_ATTACK_RE.test(p.t) ? 'attack' : this.CORNER_DEFEND_RE.test(p.t) ? 'defend' : null,
        }));
        this._idx = {
            roleCodes: D.roleCodes,
            start: prep(D.pieces.start), middle: prep(D.pieces.middle), end: prep(D.pieces.end),
        };
        // Bucket by family. Chains never cross families, so scanning all 84 middles and 247 ends on
        // every attempt was ~10x the work needed — and buildTimeline makes thousands of attempts.
        const bucket = list => {
            const m = new Map();
            for (const p of list) for (const k of p.keys) {
                if (!m.has(k.fam)) m.set(k.fam, []);
                if (!m.get(k.fam).includes(p)) m.get(k.fam).push(p);
            }
            return m;
        };
        this._idx.middleByFam = bucket(this._idx.middle);
        this._idx.endByFam = bucket(this._idx.end);
        return this._idx;
    },

    // A client's role code, e.g. {position:'ST', styleRole:'poacher'} -> 'STPOA'. The workbook's
    // 45 codes map 1:1 onto POSITION_ROLES, so every client has exactly one and there is no
    // fallback to invent.
    roleCodeOf(p) {
        const byPos = this.init().roleCodes[p.position];
        return (byPos && byPos[p.styleRole]) || null;
    },

    // ---------------------------------------------------------------- key grammar (pure)
    // "A" -> base, fits any branch of family A. "A3" -> branch 3 only. "A1/A3" -> either.
    parseKey(k) {
        return String(k).split('/').map(s => s.trim()).filter(Boolean).map(s => {
            const m = s.match(/^([A-Z]+)(\d*)$/);
            if (!m) throw new Error(`live-sim: unparseable key "${k}"`);
            return { fam: m[1], br: m[2] ? +m[2] : null };
        });
    },
    // Two pieces can sit next to each other if some reading of each shares a family and agrees on
    // the branch. A base piece (br null) fits anything in its family.
    keysLink(a, b) {
        const A = Array.isArray(a) ? a : this.parseKey(a), B = Array.isArray(b) ? b : this.parseKey(b);
        return A.some(x => B.some(y => x.fam === y.fam && (x.br === null || y.br === null || x.br === y.br)));
    },
    // The branch a whole chain commits to: every numbered piece must agree on one number.
    // Returns { fam, br } (br null = an all-base chain), or null if the chain is illegal.
    // Pairwise linkage is not enough — A -> A1 -> A2 links pairwise via the base A but is invalid.
    chainBranch(keys) {
        const lists = keys.map(k => Array.isArray(k) ? k : this.parseKey(k));
        const fams = lists[0].map(x => x.fam);
        for (const fam of fams) {
            if (!lists.every(l => l.some(x => x.fam === fam))) continue;
            const brs = new Set();
            for (const l of lists) for (const x of l) if (x.fam === fam && x.br !== null) brs.add(x.br);
            if (!brs.size) return { fam, br: null };
            for (const br of brs) {
                // every piece must be able to read as this branch (or be a base piece)
                if (lists.every(l => l.some(x => x.fam === fam && (x.br === null || x.br === br)))) return { fam, br };
            }
        }
        return null;
    },

    // ---------------------------------------------------------------- weighted choice (pure)
    // rnd is injectable so tests can be deterministic. Weight 100 = standard, single digits =
    // the one-in-a-season stuff; respecting these is what keeps the rare pieces rare.
    pickWeighted(list, rnd = Rng.next, weightOf = p => p.weight) {
        if (!list || !list.length) return null;
        let total = 0;
        for (const p of list) total += Math.max(0, weightOf(p));
        if (total <= 0) return null;
        let r = rnd() * total;
        for (const p of list) { r -= Math.max(0, weightOf(p)); if (r <= 0) return p; }
        return list[list.length - 1];
    },

    // ---------------------------------------------------------------- tags (pure)
    // "GOAL:E; ASSIST:M" -> [{tag:'GOAL', ref:'E'}, {tag:'ASSIST', ref:'M'}]
    TAGS: ['GOAL', 'ASSIST', 'OG', 'YC', 'Y2C', 'RC', 'PENWON', 'PENCONC', 'PENSAVE', 'PENMISS'],
    REFS: ['S', 'M', 'E', 'O', 'T'],
    // Memoised: chain assembly runs this over the same few hundred tag strings tens of thousands
    // of times per match while filtering candidate end pieces, and re-splitting them dominated the
    // build. The result is treated as immutable — callers read it, never mutate it.
    _tagCache: new Map(),
    parseTags(str) {
        if (!str) return [];
        const hit = this._tagCache.get(str);
        if (hit) return hit;
        const out = this._parseTags(str);
        this._tagCache.set(str, out);
        return out;
    },
    _parseTags(str) {
        return String(str).split(';').map(s => s.trim()).filter(Boolean).map(entry => {
            const [tag, ref] = entry.split(':').map(x => (x || '').trim().toUpperCase());
            if (!this.TAGS.includes(tag)) throw new Error(`live-sim: unknown tag "${tag}" in "${str}"`);
            if (!this.REFS.includes(ref)) throw new Error(`live-sim: unknown ref "${ref}" in "${str}"`);
            return { tag, ref };
        });
    },

    // Turn a bound chain's end tags into concrete events.
    //   bound: { pieces:[{piece, player}], end } — player is a client object or null
    //   Returns [{ tag, player|null, anonymous:bool, side:'own'|'opp' }]
    // O and T never produce a player: opponents and team-mates do not exist in this game world.
    // A self-assist (S/M/E all landing on one client) is dropped rather than credited.
    resolveTags(bound) {
        const tags = this.parseTags(bound.end.piece.tags);
        if (!tags.length) return [];
        const byRef = {
            S: bound.pieces[0] ? bound.pieces[0].player : null,
            M: bound.lastMiddle ? bound.lastMiddle.player : null,   // the middle DIRECTLY before the end
            E: bound.end.player,
            O: null, T: null,
        };
        const out = [];
        for (const { tag, ref } of tags) {
            const player = (ref === 'O' || ref === 'T') ? null : byRef[ref] || null;
            // OG and PENCONC by our own player benefit the opposition; O-reffed tags are theirs.
            const side = (ref === 'O') ? 'opp' : 'own';
            out.push({ tag, ref, player, anonymous: !player, side });
        }
        // suppress a self-assist: the same client cannot set himself up
        const goal = out.find(e => e.tag === 'GOAL');
        const assist = out.find(e => e.tag === 'ASSIST');
        if (goal && assist && goal.player && assist.player && goal.player === assist.player)
            return out.filter(e => e !== assist);
        return out;
    },

    // ---------------------------------------------------------------- text rendering (pure)
    // Placeholders are whole tokens including the parenthetical — "yx (opposition team)", not "yx".
    // Team placeholders are matched by SHAPE, not exact wording: `xy (…)` is the client's team and
    // `yx (…)` the opposition, whatever sits inside the brackets — the workbook has "xy (player's
    // team)", "xy (players team)" and could grow more variants, and every one of them must resolve
    // or a raw placeholder leaks into the feed. Case-sensitive, so the client token `XY` (always
    // upper) can never be mistaken for a team token (always lower).
    PLACEHOLDER_TEAM_RE: /xy\s*\([^)]*\)/g,
    PLACEHOLDER_OPP_RE: /yx\s*\([^)]*\)/g,
    renderPiece(piece, player, ctx) {
        const loc = this._loc(), own = piece.tr && piece.tr[loc];
        let t = own || piece.text;
        // Italian and French bend the word in front of a name ("l'Amsterdam", "d'Alex"): mark what is
        // inserted and let I18n.agree settle it (js/i18n.js). Only for a piece that IS in that language.
        const mk = (own && typeof I18n !== 'undefined' && I18n.mark) ? I18n.mark(loc) : '';
        t = t.replace(this.PLACEHOLDER_OPP_RE, () => mk + (ctx.oppName || ''));
        t = t.replace(this.PLACEHOLDER_TEAM_RE, () => mk + (ctx.teamName || ''));
        if (player) t = t.split(LIVE_SIM.PLACEHOLDER_CLIENT).join(mk + player.name);
        return mk ? I18n.agree(t, loc) : t;
    },

    // ---------------------------------------------------------------- chain assembly
    // clients: the attending clients IN THIS MATCH on the same side, as
    //   [{ id, name, position, styleRole, clubId }]. `trigger` is the one the chain is built for;
    //   he must be eligible for the START (that is what makes the chain his).
    //
    // opts.used: a Set of "startId:middleIds:endId" already seen this match — an identical chain
    //   never repeats, and pieces already used are deprioritised.
    // opts.allow: predicate on the end piece's tags, so the timeline can ask for (say) a chain
    //   that does NOT score when the client's goal budget is spent. This is how the existing
    //   assignStats weighting stays in charge of who scores: chains are fitted to a budget, they
    //   do not invent goals.
    // opts.credit: { player, tag } — the outcome MUST land on this client. Without it the actor
    //   binding is free to hand a GOAL:E to whichever eligible client it likes, which quietly
    //   awards a goal to someone whose budget was zero.
    buildChain(trigger, clients, opts = {}) {
        const idx = this.init();
        const rnd = opts.rnd || Rng.next;
        const code = this.roleCodeOf(trigger);
        if (!code) return null;
        const usedPieces = opts.usedPieces || new Set();
        const stale = p => usedPieces.has(p.id) ? 0.15 : 1;   // seen already: allowed, but unlikely

        // opts.family pins the chain to one family — a spot kick has to come from N, not from
        // whatever else this client happens to be eligible for.
        //
        // N (a client takes a penalty) and X (a client keeper faces one) narrate a kick that has
        // already been awarded, so they are only ever reachable by asking for them BY NAME, from
        // _penaltyEvent. Leaving them in the general pool conjured penalties out of nowhere — every
        // match had one.
        // opts.startFilter further narrows the openers — the corner pass uses it to demand a corner
        // start piece, so a "corner" event actually reads like one.
        const starts = idx.start.filter(p => p.codes.has(code) &&
            (opts.family ? p.keys.some(k => k.fam === opts.family)
                : !p.keys.some(k => this.PEN_FAMILIES.includes(k.fam))) &&
            (!opts.startFilter || opts.startFilter(p)));
        for (let attempt = 0; attempt < 24; attempt++) {
            const start = this.pickWeighted(starts, rnd, p => p.weight * stale(p));
            if (!start) return null;
            const chain = this._growChain(start, trigger, clients, idx, rnd, stale, opts);
            if (chain && !(opts.used && opts.used.has(this.chainKey(chain)))) return chain;
        }
        return null;
    },

    chainKey(chain) { return chain.pieces.map(x => x.piece.id).join(':'); },

    _growChain(start, trigger, clients, idx, rnd, stale, opts) {
        // Middles/ends only have to be *linkable*; the branch is settled for the whole chain at
        // the end, because pairwise linkage alone would admit A -> A1 -> A2.
        const fam = start.keys[0].fam;
        const middlePool = idx.middleByFam.get(fam) || [], endPool0 = idx.endByFam.get(fam) || [];
        const middles = [];
        let cursor = start;
        // who could be carrying the move: the trigger, until a piece that names someone hands it on
        let carry = [trigger];
        const wantSecond = rnd() < LIVE_SIM.SECOND_MIDDLE_CHANCE;
        for (let i = 0; i < (wantSecond ? LIVE_SIM.MAX_MIDDLES : 1); i++) {
            // A second middle must be a DIFFERENT piece — several families (N, X, M) carry only one
            // middle per branch, so without this the chain reads the same line twice in a row.
            const pool = middlePool.filter(p => middles.indexOf(p) < 0 &&
                this.keysLink(cursor.keys, p.keys) &&
                this._eligible(p, trigger, clients, carry) &&
                this.chainBranch([start, ...middles, p].map(x => x.keys)));
            const m = this.pickWeighted(pool, rnd, p => p.weight * stale(p));
            if (!m) break;
            middles.push(m); cursor = m;
            carry = (m.names ? clients : carry).filter(c => this._fits(m, c));
            // a second middle is only legal when both agree on the branch, which chainBranch checks
        }
        if (!middles.length) return null;

        const endPool = endPool0.filter(p => this.keysLink(cursor.keys, p.keys) &&
            this._eligible(p, trigger, clients, carry) &&
            this.chainBranch([start, ...middles, p].map(x => x.keys)) &&
            (!opts.allow || opts.allow(p.tags, p)));
        const end = this.pickWeighted(endPool, rnd, p => p.weight * stale(p));
        if (!end) return null;

        return this._bind(start, middles, end, trigger, clients, rnd, opts.credit);
    },

    _fits(piece, c) { const rc = this.roleCodeOf(c); return !!rc && piece.codes.has(rc); },
    // A piece that names someone needs a client in this match whose role code it lists. One that
    // names nobody continues the last actor ("he carries it sixty yards…"), so its role codes must
    // fit whoever could be carrying the move (carry) — otherwise a sweeper keeper who starts a
    // play-out-from-the-back move ends up running sixty yards with it.
    _eligible(piece, trigger, clients, carry) {
        if (!piece.names) return (carry || [trigger]).some(c => this._fits(piece, c));
        return clients.some(c => this._fits(piece, c));
    },

    // Bind an actor to every piece. Pieces that name someone take a client eligible for them;
    // pieces that don't simply carry the previous actor forward. A named middle picks, where it
    // can, a client who also fits the unnamed pieces that will carry him on.
    _bind(start, middles, end, trigger, clients, rnd, credit) {
        const pieces = [{ piece: start, player: trigger }];
        const seq = [...middles, end];
        let last = trigger;
        for (const [i, m] of middles.entries()) {
            let player = last;
            if (m.names) {
                const run = [];
                for (let j = i + 1; j < seq.length && !seq[j].names; j++) run.push(seq[j]);
                const fitting = clients.filter(c => run.every(p => this._fits(p, c)));
                player = this._pickActor(m, fitting.length ? fitting : clients, last, rnd, false);
            }
            pieces.push({ piece: m, player });
            last = player;
        }
        // Whoever the caller says must be credited wins the E slot outright — a required goal
        // belongs to the client the engine awarded it to, not to whoever the prose could fit.
        const creditRef = credit && this._refCarrying(end.tags, credit.tag);
        let endPlayer;
        if (creditRef === 'E' && end.names && end.codes.has(this.roleCodeOf(credit.player))) {
            endPlayer = credit.player;
        } else {
            // When the end names someone AND its tags credit two different refs (GOAL:E + ASSIST:M),
            // prefer a client other than the assister — that is the "one client creates, another
            // finishes" case the data is written for. With only one client in the match it falls back
            // to the same player and resolveTags drops the self-assist.
            const wantsDistinct = end.names && /ASSIST:(M|S)/.test(end.tags) && /GOAL:E/.test(end.tags);
            endPlayer = end.names ? this._pickActor(end, clients, last, rnd, wantsDistinct) : last;
        }
        const endEntry = { piece: end, player: endPlayer };
        pieces.push(endEntry);
        return {
            pieces, end: endEntry,
            lastMiddle: middles.length ? pieces[pieces.length - 2] : pieces[0],
            trigger,
        };
    },

    // Which ref (S/M/E) carries `tag` in an end piece's tag string — 'RC' also answers to Y2C,
    // since both send the same player off.
    _refCarrying(tags, tag) {
        if (!tags || !tag) return null;
        for (const e of this.parseTags(tags))
            if (e.tag === tag || (tag === 'RC' && e.tag === 'Y2C')) return e.ref;
        return null;
    },

    _pickActor(piece, clients, current, rnd, preferDistinct) {
        const eligible = clients.filter(c => { const rc = this.roleCodeOf(c); return rc && piece.codes.has(rc); });
        if (!eligible.length) return current;   // shouldn't happen (_eligible gates it), but never name nobody
        if (preferDistinct) {
            const others = eligible.filter(c => c !== current);
            if (others.length) return others[Math.floor(rnd() * others.length) % others.length];
        }
        // the actor carrying the move continues it where he can — that is what the prose assumes
        if (eligible.includes(current)) return current;
        return eligible[Math.floor(rnd() * eligible.length) % eligible.length];
    },

    // Full commentary text for a bound chain, one line per piece.
    chainLines(chain, ctx) {
        return chain.pieces.map(x => this.renderPiece(x.piece, x.player, ctx));
    },

    // ================================================================ timeline
    // ARCHITECTURE (the choice §4 of the spec asks to be stated): (b) pre-compute the result with
    // the existing engine, then choreograph a timeline that matches it. League.playMatch already
    // draws the score and hands assignStats' per-player detail back; this turns that detail into
    // minute-stamped commentary. Nothing here decides a goal — it only narrates one that the
    // existing position x ability x style weighting already awarded. That is what keeps an attended
    // match's stored stats bit-for-bit what a quick sim would have produced, and what stops the
    // heavily attack-flavoured event data from turning centre-backs into goalscorers.
    //
    // The cost of (b) is that a chain has to be found to fit a required outcome; where none exists
    // the goal still happened and is narrated plainly, so the invariant never bends to the prose.

    shuffled(list, rnd = Rng.next) {
        const a = list.slice();
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
    },

    // Client puzzle events, scaling with how many clients are on the pitch.
    //
    // Raised from 3-9 to 6-12. Corners used to pad the feed to a reasonable length — 4-14 of them,
    // every one printed — and once they became a silent counter (CORNER_LINES_MAX) a match with one
    // client dropped to about five entries across ninety minutes, which reads as nothing happening.
    // The length was never the problem; what filled it was. This buys the same feed back in beats
    // that are actually about the player.
    // Halved in 1.0.41 (14.5 feed entries a match on average was too many to read): 3-6 story beats,
    // one more per extra client. Goals, cards and penalties come on top whenever the result needs them.
    eventBudget(nClients, rnd = Rng.next) {
        return Math.min(6, Math.max(3, 2 + nClients + Math.floor(rnd() * 2)));
    },

    // Distinct minutes, spread rather than clustered: the match is cut into n slots and one minute
    // is drawn inside each, so events never land two-in-a-minute and never all arrive at once.
    spreadMinutes(n, first, last, rnd = Rng.next) {
        if (n <= 0) return [];
        const span = last - first + 1, out = new Set();
        const slot = span / n;
        for (let i = 0; i < n; i++) {
            const lo = first + Math.floor(i * slot), hi = first + Math.max(0, Math.ceil((i + 1) * slot) - 1);
            for (let tries = 0; tries < 12; tries++) {
                const m = lo + Math.floor(rnd() * Math.max(1, hi - lo + 1));
                if (!out.has(m)) { out.add(m); break; }
            }
        }
        // a slot can fail if it is a single minute already taken; top up anywhere free
        for (let m = first; out.size < n && m <= last; m++) out.add(m);
        return [...out].sort((a, b) => a - b);
    },

    // spec: {
    //   clients: [{ player, side:'home'|'away', goals, assists, yellow, red }]  (from assignStats)
    //   hg, ag, homeName, awayName, minutes (90 or 120), rnd
    // }
    // Returns { events: [...] } — minute-stamped, ordered, each either a client chain or an
    // anonymous team event. The caller replays it; the stats are already banked.
    buildTimeline(spec) {
        const rnd = spec.rnd || Rng.next;
        const minutes = spec.minutes || 90;
        // events are spread across regulation (or extra time if it produced goals); a pens match leaves
        // 90'→120' empty. Defaults to the full clock so ordinary matches are unaffected.
        const regMinutes = spec.regulation || minutes;
        const clients = (spec.clients || []).filter(c => c.player);
        const nameOf = side => side === 'home' ? spec.homeName : spec.awayName;
        const oppOf = side => side === 'home' ? spec.awayName : spec.homeName;

        // ---- what MUST be narrated, straight from the engine's own numbers
        const required = [];
        for (const c of clients) {
            for (let i = 0; i < (c.goals || 0); i++) required.push({ c, need: 'GOAL' });
            for (let i = 0; i < (c.assists || 0); i++) required.push({ c, need: 'ASSIST' });
            if (c.red) required.push({ c, need: 'RC' });
            else if (c.yellow) required.push({ c, need: 'YC' });
        }
        // anonymous goals: whatever the team scored that no attending client did
        const clientGoals = side => clients.filter(c => c.side === side).reduce((s, c) => s + (c.goals || 0), 0);
        const anonGoals = { home: Math.max(0, (spec.hg || 0) - clientGoals('home')), away: Math.max(0, (spec.ag || 0) - clientGoals('away')) };

        // ---- the ledger: everything the engine authorised, and nothing else.
        // A chain is picked for the outcome it DELIVERS, but end pieces carry whole tag sets, so
        // the one that gives a client his yellow may also concede a penalty, and a GOAL:E piece may
        // hand an assist to a team-mate who never earned one. Checking only the outcome we asked
        // for lets those extras through and silently desyncs the feed from the stored stats.
        // Every named event a chain produces must be drawn from this ledger or the chain is rejected.
        // noBorrow: a match report for a final nobody watched (spec.noStatAdjust). Its numbers are never
        // banked, so a spot kick may not hand a client an anonymous team goal there (see _penaltyEventRaw).
        const ledger = { byClient: new Map(), anon: { home: anonGoals.home, away: anonGoals.away }, noBorrow: !!spec.noStatAdjust };
        for (const c of clients)
            ledger.byClient.set(c.player, { GOAL: c.goals || 0, ASSIST: c.assists || 0, YC: c.yellow || 0, RC: c.red || 0 });

        const target = Math.max(this.eventBudget(clients.length, rnd), required.length);
        // spec §4: once a client is shown a red (or a second yellow) he features in no further
        // events. Populated as the card requirements are narrated (below), then every later stream
        // — filler, penalties, corners — skips him, and his dismissal is pinned to his last minute.
        const sentOff = new Set();
        const live = () => clients.filter(c => !sentOff.has(c.player));

        // ---- assemble, then stamp minutes across however many events we actually produced
        // Events are built as UNITS, not loose entries. A foul and the penalty it gives away are one
        // indivisible beat: the ordering shuffle below moves whole units, so the kick can never be
        // flung to the far side of the match from the offence that caused it.
        const units = [];
        const statAdjust = [];
        const used = new Set(), usedPieces = new Set();
        const noteChain = ch => { used.add(this.chainKey(ch)); ch.pieces.forEach(x => usedPieces.add(x.piece.id)); };
        const ctxFor = side => ({ teamName: nameOf(side), oppName: oppOf(side) });
        // Whether this match has a penalty at all is decided ONCE, up front, rather than falling out
        // of however many card and filler chains happen to carry a PENWON/PENCONC tag. Left to
        // emerge it was wildly out: every match had one. Deciding it here means the rate is the
        // rate, whatever the workbook is edited to contain later.
        let penaltyWanted = rnd() < LIVE_SIM.PENALTY_MATCH_RATE;
        const hasPenalty = () => units.some(u => u.some(e => e.kind === 'penalty'));
        // One is plenty: a card chain and a filler chain could otherwise each award one.
        const penOK = tags => {
            if (!tags) return true;
            const pen = this.parseTags(tags).some(e => e.tag === 'PENWON' || e.tag === 'PENCONC');
            return pen ? (penaltyWanted && !hasPenalty()) : true;
        };
        // A won or conceded penalty is a promise to the viewer: the kick gets taken, one minute after
        // the event that awarded it, and the scoreboard moves (or doesn't) accordingly. Never leave
        // one hanging — that was the old reason for refusing these chains outright.
        const pushWithPenalty = (ev, side) => {
            const unit = [ev];
            const forSide = this._penaltyFor(ev.events || [], side);
            if (forSide) unit.push(this._penaltyEvent(forSide, ledger, live(), rnd, ctxFor, statAdjust));
            units.push(unit);
        };
        const chainCount = () => units.reduce((n, u) => n + u.filter(e => e.kind === 'chain').length, 0);

        const chainFor = (c, need) => {
            const mates = clients.filter(x => x.side === c.side).map(x => x.player);
            const credit = { player: c.player, tag: need };
            // Two passes. A booking is usually just a booking, but for some roles the only card
            // ending the workbook offers is one that also gives away a penalty — so ask first for a
            // chain that does ONLY what was needed, and settle for the dramatic one if there is no
            // alternative. Without this a booked centre-back conceded a penalty every single time.
            const clean = tags => this._tagsSatisfy(tags, need) && !this.parseTags(tags).some(e => this.PEN_TAGS.includes(e.tag));
            const any = tags => this._tagsSatisfy(tags, need) && penOK(tags);
            for (let tries = 0; tries < 16; tries++) {
                const allow = tries < 10 ? clean : any;
                const ch = this.buildChain(c.player, mates, { allow, credit, used, usedPieces, rnd });
                if (!ch) continue;
                const ev = this.resolveTags(ch);
                // must DELIVER the outcome to this client (a GOAL:E bound to a team-mate is not his
                // goal), and must not smuggle in anything the engine did not authorise
                if (!ev.some(e => e.tag === need && e.player === c.player)) continue;
                if (this._spend(ev, c.side, ledger)) return ch;
            }
            return null;
        };

        const doRequired = req => {
            // One chain can settle several requirements at once — a GOAL:E; ASSIST:M piece pays for
            // the scorer AND the assister, and a converted penalty pays for the taker's goal. The
            // ledger is the record of what is still owed, so an outcome already paid for is skipped
            // rather than narrated a second time.
            const bal = ledger.byClient.get(req.c.player);
            const key = req.need === 'Y2C' ? 'RC' : req.need;
            if (!bal || (bal[key] || 0) <= 0) return;

            const ch = chainFor(req.c, req.need);
            const side = req.c.side;
            // The old ghost: an assist narrated as a bare "Assist — X" line with no goal in that minute,
            // because the goal it set up was an ANONYMOUS team goal rendered separately. When no chain
            // could weave this assist into a goal and the side has an anonymous goal spare, ride the
            // assist on that goal and narrate the two as one beat. (When it pairs a client's own goal
            // instead, that goal is a real event elsewhere in the feed, so the normal path still holds.)
            if (!ch && req.need === 'ASSIST' && ledger.anon[side] > 0 &&
                this._spend([{ tag: 'ASSIST', player: req.c.player, anonymous: false, side: 'own' }], side, ledger)) {
                ledger.anon[side] -= 1;
                units.push([{
                    kind: 'goal', side, client: req.c.player, need: 'ASSIST',
                    lines: [this._t('ls.goalLaidOn', { team: nameOf(side), name: req.c.player.name }, 'GOAL — {team}! Laid on by {name}.')],
                    events: [{ tag: 'GOAL', player: null, anonymous: true, side: 'own' }, { tag: 'ASSIST', ref: 'M', player: req.c.player, anonymous: false, side: 'own' }],
                }]);
                return;
            }
            if (ch) noteChain(ch);
            else if (!this._spend([{ tag: req.need, player: req.c.player, anonymous: false, side: 'own' }], side, ledger)) return;
            if (req.need === 'RC' || req.need === 'Y2C') sentOff.add(req.c.player);   // no further events for him
            pushWithPenalty({
                kind: 'chain', side, need: req.need, client: req.c.player, chain: ch,
                // A required outcome with no chain to carry it (a keeper's goal, say) still has to
                // be narrated — the engine awarded it, so it appears with plain commentary rather
                // than being silently dropped from the feed.
                lines: ch ? this.chainLines(ch, ctxFor(side))
                    : [this._plainLine(req.need, req.c.player, nameOf(side))],
                events: ch ? this.resolveTags(ch)
                    : [{ tag: req.need, ref: 'E', player: req.c.player, anonymous: false, side: 'own' }],
            }, side);
        };
        // Filler: puzzle events that settle nothing on their own. Untagged pieces qualify, and so do
        // purely penalty-flavoured ones — those cost nothing and the kick that follows is narrated
        // and paid for like any other. Anything that scores or books someone is excluded: those are
        // the engine's to award, not the filler's.
        const neutral = tags => {
            if (!tags) return true;
            return this.parseTags(tags).every(e => this.PEN_TAGS.includes(e.tag)) && penOK(tags);
        };
        const fillTo = limit => {
            let guard = 0;
            while (chainCount() < limit && guard++ < 40) {
                const pool = live();
                const c = pool[Math.floor(rnd() * pool.length) % pool.length];
                if (!c) return;
                const mates = clients.filter(x => x.side === c.side).map(x => x.player);
                // corners are their own stream (below); keep them out of the core puzzle-event budget
                const ch = this.buildChain(c.player, mates, { allow: neutral, startFilter: p => !p.corner, used, usedPieces, rnd });
                if (!ch) continue;
                const ev = this.resolveTags(ch);
                if (!this._spend(ev, c.side, ledger)) continue;
                noteChain(ch);
                pushWithPenalty({
                    kind: 'chain', side: c.side, need: null, client: c.player, chain: ch,
                    lines: this.chainLines(ch, ctxFor(c.side)), events: ev,
                }, c.side);
            }
        };

        // ORDER MATTERS. Cards and filler go first because they are what awards penalties, and a
        // penalty can only be scored out of a goal the engine gave the taker. Narrating his goal in
        // open play first would leave the ledger empty by the time he steps up, so he would miss
        // every penalty he ever took. Goals and assists are narrated afterwards, out of whatever
        // the spot kicks left — a converted penalty simply IS his goal, and doRequired skips it.
        const cardReqs = required.filter(r => r.need === 'YC' || r.need === 'RC');
        const scoreReqs = required.filter(r => r.need === 'GOAL' || r.need === 'ASSIST');
        cardReqs.forEach(doRequired);
        // If this match is meant to have a penalty and no card chain happened to award one, award it
        // here — before the filler, so it counts toward the event budget rather than pushing the
        // match to a tenth event, and before the goals, so the taker's budget is intact and he can
        // convert. A penalty need NOT involve a client in how it came about: usually it is just a
        // clumsy challenge nobody attending caused; occasionally an attending client earns it.
        if (penaltyWanted && !hasPenalty()) {
            let awarded = false;
            if (rnd() < LIVE_SIM.PENALTY_CLIENT_WIN_CHANCE) {
                const awards = tags => !!tags && this.parseTags(tags).some(e => e.tag === 'PENWON' || e.tag === 'PENCONC');
                for (const c of this.shuffled(live(), rnd)) {
                    const mates = clients.filter(x => x.side === c.side).map(x => x.player);
                    const ch = this.buildChain(c.player, mates, { allow: awards, used, usedPieces, rnd });
                    if (!ch) continue;
                    const ev = this.resolveTags(ch);
                    if (!this._spend(ev, c.side, ledger)) continue;
                    noteChain(ch);
                    pushWithPenalty({ kind: 'chain', side: c.side, need: null, client: c.player, chain: ch,
                        lines: this.chainLines(ch, ctxFor(c.side)), events: ev }, c.side);
                    awarded = true; break;
                }
            }
            if (!awarded) {
                // a random spot kick: an unnamed player is brought down. The awarded side's client
                // still steps up to take it if the workbook lets him (see _penaltyEvent).
                const forSide = rnd() < 0.5 ? 'home' : 'away';
                units.push([
                    { kind: 'penalty-award', side: forSide, client: null, events: [],
                        lines: [this._t('ls.penAwardAnon', { team: nameOf(forSide) }, 'PENALTY to {team}! A clumsy challenge brings a man down in the box.')] },
                    this._penaltyEvent(forSide, ledger, live(), rnd, ctxFor, statAdjust),
                ]);
            }
        }
        fillTo(Math.max(0, target - scoreReqs.length));
        // From here the goal budgets start being spent, so a penalty awarded now would likely have
        // nothing left to convert. Better none than a guaranteed miss.
        penaltyWanted = false;
        scoreReqs.forEach(doRequired);
        fillTo(target);
        // whatever the scoreline still owes after the chains — a chain may already have spent an
        // anonymous goal (GOAL:T, "an unnamed team-mate finishes"), so read the ledger, not anonGoals
        // A goal by someone the agent does not represent. The engine never named a scorer, so the
        // line used to be a bare "GOAL — Team": nobody scored it, and if you were watching your own
        // goalkeeper it read as though he were not even on the pitch.
        //
        // Both are fixed here. A scorer is invented — it changes no stored data, the goal already
        // exists and simply gets a name — and the squad is kept small per side so the same striker
        // can get two, which reads like a real match. If the agent is watching the keeper who was
        // beaten, the line says so instead.
        const keeperOf = side => clients.find(c => c.side === side && c.player.position === 'GK'
            && !sentOff.has(c.player)) || null;
        const scorerPool = { home: [], away: [] };
        const scorerFor = side => {
            const pool = scorerPool[side];
            // a third of the time after the first, a man already on the scoresheet gets another
            if (pool.length && rnd() < 0.33) return pool[Math.floor(rnd() * pool.length)];
            // every lookup guarded: the live-sim test harnesses load this file without the engine
            // around it, and an invented name is a nicety, never a reason to fail a match
            let nm = null;
            try {
                const country = (side === 'home' ? spec.homeCountry : spec.awayCountry)
                    || (typeof GameState !== 'undefined' ? GameState.homeCountry : null);
                if (country && typeof generateName === 'function' && typeof getRegionBasedNationality === 'function')
                    nm = generateName(getRegionBasedNationality(country));
            } catch (e) { nm = null; }
            if (!nm) return pool[0] || null;        // no name generator (headless tests): stay anonymous
            pool.push(nm);
            return nm;
        };
        // A goal past an attending client KEEPER is always one of the workbook's goal-against scenarios
        // (a chain ending GOAL:O for his keeper type), paid for out of the scorers' unnamed goals. Fresh
        // chains first, a repeat when his type has fewer scenarios than goals conceded.
        const keeperChain = gk => {
            const gkSide = gk.side, mates = clients.filter(x => x.side === gkSide).map(x => x.player);
            const concede = t => t === 'GOAL:O';
            // open only with a family that HAS a goal-against ending for his keeper type
            const fams = this._concedeFamilies(this.roleCodeOf(gk.player));
            const startFilter = p => p.keys.some(k => fams.has(k.fam));
            for (const opts of [{ used, usedPieces }, { usedPieces }]) {
                for (let tries = 0; tries < 8; tries++) {
                    const ch = this.buildChain(gk.player, mates, { allow: concede, startFilter, rnd, ...opts });
                    if (!ch) continue;
                    const ev = this.resolveTags(ch);
                    if (!this._spend(ev, gkSide, ledger)) continue;
                    noteChain(ch);
                    return { kind: 'chain', side: gkSide, need: null, client: gk.player, chain: ch, beatenKeeper: gk.player,
                        lines: this.chainLines(ch, ctxFor(gkSide)), events: ev };
                }
            }
            return null;
        };
        for (const side of ['home', 'away']) {
            const owed = ledger.anon[side];
            for (let i = 0; i < owed && ledger.anon[side] > 0; i++) {
                const gk = keeperOf(side === 'home' ? 'away' : 'home');
                const story = gk ? keeperChain(gk) : null;
                if (story) { units.push([story]); continue; }   // the chain spent this goal from the ledger
                ledger.anon[side] -= 1;
                const scorer = scorerFor(side);
                const ev = [{ tag: 'GOAL', player: null, anonymous: true, side: 'own' }];
                let line;
                if (gk && scorer) line = this._t('ls.goalNamedVsKeeper', { team: nameOf(side), scorer, keeper: gk.player.name }, '{scorer} scores for {team} — {keeper} got a hand to it but could not keep it out.');
                else if (gk) line = this._t('ls.goalAnonVsKeeper', { team: nameOf(side), keeper: gk.player.name }, 'GOAL — {team}. {keeper} got a hand to it but could not keep it out.');
                else if (scorer) line = this._t('ls.goalNamed', { team: nameOf(side), scorer }, 'GOAL — {scorer} finds the net for {team}.');
                else line = this._t('ls.goalAnon', { team: nameOf(side) }, 'GOAL — {team}');
                // No goal arrives out of nowhere. A bare one-line "GOAL — Team" was the thing that
                // read as the match happening somewhere else; every goal now opens with how it came
                // about. When the agent is watching the KEEPER who is about to be beaten, the
                // build-up is mandatory and it is about him — that was the explicit request.
                const build = gk
                    ? this._keeperBuildUp(gk.player.name, nameOf(side), rnd)
                    : this._goalBuildUp(nameOf(side), rnd);
                units.push([{ kind: 'goal', side, client: null, beatenKeeper: gk ? gk.player : null,
                    scorerName: scorer, lines: [build, line], events: ev }]);
            }
        }

        // An assist no chain could carry was narrated on its own ("Assist — X (Team)") and stamped at a
        // minute of its own, so it read as an assist half an hour after the goal it belonged to. Every
        // goal now exists, so hand each such assist to a goal of his side that has none yet: the goal's
        // own beat names him, and the stray line disappears. The ledger already paid for it.
        const ownGoal = e => (e.events || []).some(ev => ev.tag === 'GOAL' && ev.side !== 'opp');
        const hasAssist = e => (e.events || []).some(ev => ev.tag === 'ASSIST');
        for (const u of units.slice()) {
            const a = u[0];
            if (u.length !== 1 || a.kind !== 'chain' || a.need !== 'ASSIST' || a.chain || !a.client) continue;
            let host = null;
            for (const h of units) {
                if (h === u) continue;
                host = h.find(e => e.side === a.side && e.kind !== 'penalty' && ownGoal(e) && !hasAssist(e)
                    && !(e.events || []).some(ev => ev.tag === 'GOAL' && ev.player === a.client)) || null;
                if (host) break;
            }
            if (!host) continue;
            host.events = (host.events || []).concat([{ tag: 'ASSIST', ref: 'M', player: a.client, anonymous: false, side: 'own' }]);
            host.lines = (host.lines || []).concat([this._t('ls.assistBy', { name: a.client.name }, 'Laid on by {name}.')]);
            units.splice(units.indexOf(u), 1);
        }

        // ---- corners: a live stat that ticks up, and now and then the cue for a corner event.
        // The count must match what the feed shows, so first flag every chain already built that is
        // ITSELF a corner — a goal straight from a corner opens with "Corner for …" and has to tick
        // the counter too. `corner` on an event names the team that won it, counted exactly once.
        const cornerOwner = e => {
            const cue = e.chain && e.chain.pieces[0].piece.corner;
            if (!cue) return null;
            return cue === 'attack' ? e.side : (e.side === 'home' ? 'away' : 'home');
        };
        for (const u of units) for (const e of u) { const o = cornerOwner(e); if (o) e.corner = o; }

        // then top each side up to a realistic total with plain ticks, a few of which become a
        // client puzzle event (an attacker attacking one, or a defender clearing one against his
        // team) — never a guarantee. Corner events carry no result tags, so they never touch the
        // score; a header that actually goes in came through the goal path above.
        let cornerEvents = units.reduce((n, u) => n + u.filter(e => e.corner && e.kind === 'chain').length, 0);
        const flagged = { home: 0, away: 0 };
        const plainWritten = { home: 0, away: 0 };   // how many plain corners have been given a line
        for (const u of units) for (const e of u) if (e.corner) flagged[e.corner]++;
        for (const side of ['home', 'away']) {
            const target = LIVE_SIM.CORNER_BASE + Math.floor(rnd() * LIVE_SIM.CORNER_SPREAD);
            for (let have = flagged[side]; have < target; have++) {
                let ev = null;
                if (cornerEvents < LIVE_SIM.CORNER_EVENT_MAX && rnd() < LIVE_SIM.CORNER_EVENT_CHANCE)
                    ev = this._cornerEvent(side, live(), rnd, ctxFor, used, usedPieces);
                if (ev) cornerEvents += 1;
                // Most corners are a COUNTER, not a story. There are 4-14 a match against an event
                // budget of 3-9, so printing every one made them roughly half of everything the
                // player read — seven of eleven lines in one reported feed. They still all count
                // (the Statistik tab must agree with the ticker), but only a couple are written:
                // `silent` keeps the tick and drops the line.
                const written = !ev && plainWritten[side] < LIVE_SIM.CORNER_LINES_MAX;
                if (written) plainWritten[side]++;
                const unit = [ev || { kind: 'corner', side, client: null, corner: side, events: [],
                    silent: !written,
                    lines: written ? [this._t('ls.cornerAnon', { team: nameOf(side) }, 'Corner — {team}')] : [] }];
                // a written corner sometimes leads to something the moment after — a header or shot
                // that doesn't go in (goals are the engine's to award, so this is flavour, no score).
                // Folded into the SAME entry rather than a separate line: on its own it read as an
                // orphan fragment with no team and no player attached.
                if (written && rnd() < LIVE_SIM.CORNER_FOLLOW_CHANCE) {
                    const f = this._cornerFollow(side, rnd);
                    unit[0].lines = unit[0].lines.concat(f.lines || []);
                }
                units.push(unit);
            }
        }
        // definitive count: whatever carries a corner flag, so it can never drift from the feed
        const corners = { home: 0, away: 0 };
        for (const u of units) for (const e of u) if (e.corner) corners[e.corner]++;

        // Shuffle whole units so anonymous goals aren't all last, then stamp a minute per UNIT.
        // A penalty is taken the minute after it is given away, not whenever the next slot happens
        // to fall — so the follow-up takes its parent's minute + 1 rather than a slot of its own.
        const shuffledAll = this.shuffled(units, rnd);
        // A final settled in EXTRA TIME was level at 90': hold its extra-time goals back into the
        // 90'→minutes window so the score reads level at the whistle and the winner arrives after,
        // and keep everything else inside regulation. (etGoals is 0 for every ordinary match.)
        const otherSide = s => (s === 'home' ? 'away' : 'home');
        const goalSideOf = u => {
            for (const e of u) for (const ev of (e.events || [])) {
                if (ev.tag === 'GOAL') return ev.side === 'opp' ? otherSide(e.side) : e.side;
                if (ev.tag === 'OG') return ev.side === 'opp' ? e.side : otherSide(e.side);
            }
            return null;
        };
        let etH = (spec.etGoals && spec.etGoals.home) || 0, etA = (spec.etGoals && spec.etGoals.away) || 0;
        const etUnits = [];
        if (etH + etA > 0) for (const u of shuffledAll) {
            const gs = goalSideOf(u);
            if (gs === 'home' && etH > 0) { etUnits.push(u); etH--; }
            else if (gs === 'away' && etA > 0) { etUnits.push(u); etA--; }
        }
        const etSet = new Set(etUnits);
        const regUnits = shuffledAll.filter(u => !etSet.has(u));
        const out = [];
        // stamp a list of units across [lo, hi], leaving room for the longest unit's follow-up (a late
        // penalty still gets its minute+1 to land the kick on rather than clamping onto the award)
        const stampWindow = (list, lo, hi) => {
            if (!list.length) return;
            const maxSpan = list.reduce((m, u) => Math.max(m, u.length), 1);
            const slots = this.spreadMinutes(list.length, lo, Math.max(lo, hi - maxSpan), rnd);
            let prev = lo - 1;
            list.forEach((unit, i) => {
                const span = unit.length - 1;
                let m = Math.max(slots[i] != null ? slots[i] : hi - maxSpan, prev + 1);
                m = Math.min(m, hi - span);
                unit.forEach((e, k) => { e.minute = m + k; prev = e.minute; });
                out.push(...unit);
            });
        };
        stampWindow(regUnits, 1, regMinutes);
        stampWindow(etUnits, regMinutes + 1, minutes);

        // Three steps move minutes after stamping, in this order. The red card first, so the substitutions
        // that follow see the final minutes (they never move a sent-off man's events). The substitutions
        // next: the last step that moves anything freely. The assist swap last, and only where it keeps
        // every substitute inside his time on the pitch.

        // A sent-off client's dismissal must be his LAST appearance. He was already kept out of every
        // stream after his card, but his own goal or assist (scored before he walked) may have landed
        // at a later minute than the red, and a team-mate's move may name him in passing. Permute the
        // minutes AMONG the events he is in so the red takes the latest — same minute set, so nothing
        // collides and the scoreline is untouched.
        for (const player of sentOff) {
            const idxs = out.map((e, i) => i).filter(i => this._features(out[i], player));
            const rcIdx = idxs.find(i => (out[i].events || []).some(ev => (ev.tag === 'RC' || ev.tag === 'Y2C') && ev.player === player));
            if (rcIdx == null || idxs.length < 2) continue;
            const mins = idxs.map(i => out[i].minute).sort((a, b) => a - b);
            const others = idxs.filter(i => i !== rcIdx).sort((a, b) => out[a].minute - out[b].minute);
            others.forEach((i, k) => out[i].minute = mins[k]);   // his other events take the earlier minutes
            out[rcIdx].minute = mins[mins.length - 1];           // the red takes the latest
        }
        // substitutions: windows on the pitch, his events moved inside them, and a feed line each. The
        // extra-time units go along so that a man who features in extra time is never taken off.
        const subs = this._planSubs(regUnits, clients, sentOff, spec, rnd, nameOf, etUnits);
        // may this entry stand at minute m without putting a substitute on the pitch before he came on
        // or after he went off
        const inWindow = (e, m) => clients.every(c => {
            const w = subs.windows[c.player.id];
            return !w || !this._features(e, c.player) || ((w.on == null || m > w.on) && (w.off == null || m < w.off));
        });
        // An assist must never appear before its goal: a standalone assist (one narrated apart from the
        // goal it set up — the goal itself being an anonymous team strike) can otherwise be stamped at an
        // earlier minute than that goal, reading as "assisted a goal" while the score is still blank.
        // Pair each side's standalone assists with its goals in order and pull any early one forward.
        const isPlainGoal = e => (e.events || []).some(ev => ev.tag === 'GOAL' && ev.side !== 'opp');
        const isLoneAssist = e => (e.events || []).some(ev => ev.tag === 'ASSIST') && !(e.events || []).some(ev => ev.tag === 'GOAL');
        for (const side of ['home', 'away']) {
            for (const a of out.filter(e => e.side === side && isLoneAssist(e))) {
                if (out.some(e => e.side === side && isPlainGoal(e) && e.minute <= a.minute)) continue;   // a goal already precedes it
                const later = out.filter(e => e.side === side && isPlainGoal(e) && e.minute > a.minute).sort((x, y) => x.minute - y.minute)[0];
                if (later && inWindow(a, later.minute) && inWindow(later, a.minute)) { const t = a.minute; a.minute = later.minute; later.minute = t; }   // swap: assist now trails a goal, minutes stay unique
            }
        }
        out.push(...subs.events);
        // a man coming on is announced before his first touch in that minute; a man going off after his last
        const tie = e => e.kind === 'sub' ? (e.subOn ? -1 : 1) : 0;
        out.sort((a, b) => a.minute - b.minute || tie(a) - tie(b));
        const clientStats = this._creditStats(out, clients, spec, rnd);
        return { events: out, minutes, regulation: regMinutes, statAdjust, corners, clientStats, subs: subs.windows };
    },

    // Who comes on and off, and when. Works on the stamped regulation units: a substitute's events are
    // swapped onto minutes after he comes on, a player taken off has his moved before he goes (with units
    // that feature no other substitute, so a swap never breaks someone else's window). When that cannot
    // be done the change shifts, or does not happen: the result and every banked number stand as they are.
    // Returns { windows: { playerId: { on, off } }, events: [feed lines] }.
    // etUnits: the extra-time units (stamped after 90', never moved). A starter who features in one
    // played on to the end, so he is never substituted.
    _planSubs(units, clients, sentOff, spec, rnd, nameOf, etUnits) {
        const L = LIVE_SIM, windows = {}, events = [], reg = Math.min(spec.regulation || spec.minutes || 90, 90);
        const has = (u, pl) => u.some(e => this._features(e, pl));
        const inExtraTime = pl => (etUnits || []).some(u => has(u, pl));
        const minuteOf = u => u[0].minute;
        const setMinute = (u, m) => u.forEach((e, k) => { e.minute = m + k; });
        const pinned = new Set(sentOff);   // players whose events must not be moved by someone else's swap
        const free = u => ![...pinned].some(pl => has(u, pl));
        // A move of his may feature someone already planned as well (a substitute named in it, a man sent
        // off): it may only go where that man is on the pitch too, and a sent-off man's moves stay put.
        const onPitch = (o, m, span) => { const w = windows[o.id]; return !w || ((w.on == null || m > w.on) && (w.off == null || m + span < w.off)); };
        const othersFit = (u, m, pl) => [...pinned].every(o => o === pl || !has(u, o) || (!sentOff.has(o) && onPitch(o, m, u.length - 1)));
        // move every unit of `pl` that fails `ok` onto a minute that passes it, swapping with a free unit
        const fit = (pl, ok) => {
            for (const u of units.filter(x => has(x, pl) && !ok(minuteOf(x)))) {
                const swap = units.find(f => f !== u && f.length === u.length && ok(minuteOf(f)) && free(f) && !has(f, pl) && othersFit(u, minuteOf(f), pl));
                if (!swap) return false;
                const m = minuteOf(u); setMinute(u, minuteOf(swap)); setMinute(swap, m);
            }
            return true;
        };
        const lineFor = (on, c) => {
            const k = 1 + Math.floor(rnd() * 3);
            const en = on ? ['{name} comes on for {team}.', '{name} is sent on for {team}.', 'On comes {name} for {team}.'][k - 1]
                : ['{name} makes way, to warm applause.', '{name} is replaced and heads for the bench.', 'Off comes {name}, his work done.'][k - 1];
            return this._t((on ? 'ls.subOn' : 'ls.subOff') + k, { name: c.player.name, team: nameOf(c.side) }, en);
        };
        const count = { home: 0, away: 0 };
        const span = (a, b) => a + Math.floor(rnd() * (b - a + 1));
        // a change takes a minute of its own (no two events in one minute): the nearest free one that
        // still keeps all his events on the right side of it
        const taken = () => { const t = new Set(events.map(e => e.minute)); units.forEach(u => u.forEach(e => t.add(e.minute))); return t; };
        const freeMinute = (want, ok) => {
            const t = taken();
            for (let d = 0; d < reg; d++) for (const m of [want - d, want + d]) if (m >= 1 && m <= reg && !t.has(m) && ok(m)) return m;
            return null;
        };
        const mine = pl => units.filter(u => has(u, pl));
        // bench clients who played: they come on
        for (const c of clients.filter(c => c.started === false)) {
            if (count[c.side] >= L.SUB_MAX_PER_SIDE) continue;
            let on = rnd() < L.SUB_HALF_TIME ? 46 : span(L.SUB_ON_FROM, L.SUB_ON_TO);
            if (!fit(c.player, m => m > on)) {
                // some of his events would not move: he came on earlier, just before the first of them
                const first = Math.min(...units.filter(u => has(u, c.player)).map(minuteOf));
                on = Math.max(1, Math.min(on, first - 1));
            }
            const first = Math.min(reg + 1, ...mine(c.player).map(minuteOf));
            on = freeMinute(on, m => m < first);
            if (on == null) continue;   // no room for the change: he simply played the match
            pinned.add(c.player); count[c.side]++;
            windows[c.player.id] = { on, off: null };
            events.push({ kind: 'sub', subOn: true, side: c.side, client: c.player, minute: on, events: [], lines: [lineFor(true, c)] });
        }
        // starters: some are taken off
        const diff = side => side === 'home' ? (spec.hg || 0) - (spec.ag || 0) : (spec.ag || 0) - (spec.hg || 0);
        for (const c of clients.filter(c => c.started !== false)) {
            if (c.squadRole === 'key' || sentOff.has(c.player) || c.red || count[c.side] >= L.SUB_MAX_PER_SIDE || inExtraTime(c.player)) continue;
            let p = L.SUB_OFF[c.player.position] != null ? L.SUB_OFF[c.player.position] : 0.25;
            if (c.player.position !== 'GK') {
                if (c.yellow) p += L.SUB_BOOKED;
                if (diff(c.side) >= 2) p += L.SUB_LEAD2;
                if ((c.player.age || 0) >= L.SUB_VETERAN_AGE) p += L.SUB_VETERAN;
                p += L.SUB_PER_GOAL * (c.goals || 0);
            }
            if (rnd() >= Math.max(0, p)) continue;
            let off = span(L.SUB_OFF_FROM, L.SUB_OFF_TO);
            if (!fit(c.player, m => m < off)) {
                const last = Math.max(...units.filter(u => has(u, c.player)).map(u => minuteOf(u) + u.length - 1));
                off = last + 1;
                if (off > reg - 1) continue;   // too late to be worth it: he plays on
            }
            const last = Math.max(0, ...mine(c.player).map(u => minuteOf(u) + u.length - 1));
            off = freeMinute(off, m => m > last && m < reg);
            if (off == null) continue;
            pinned.add(c.player); count[c.side]++;
            windows[c.player.id] = { on: null, off };
            events.push({ kind: 'sub', subOn: false, side: c.side, client: c.player, minute: off, events: [], lines: [lineFor(false, c)] });
        }
        return { windows, events };
    },

    // Is this player anywhere in this feed entry: its client, a keeper it is about, a named outcome,
    // or a piece of the move that names him in passing ("...where Demir peels off his marker")?
    _features(e, pl) {
        if (!e || !pl) return false;
        if (e.client === pl || e.beatenKeeper === pl || e.keeperSave === pl) return true;
        if ((e.events || []).some(ev => ev.player === pl)) return true;
        return !!(e.chain && e.chain.pieces && e.chain.pieces.some(x => x.player === pl));
    },

    // ---- the countable side of a performance -------------------------------------------------
    // Goals, assists and cards are the engine's and are already narrated. Shots, saves and tackles
    // are not stored anywhere, so they are decided HERE, on the finished timeline, and handed to the
    // view as the authoritative totals.
    //
    // Two problems this solves. A client could be narrated four times — a lovely passage of play
    // each time — and still finish on "no stats yet", because none of those beats was a goal or an
    // assist. And a keeper could concede three without ever appearing in his own match: an
    // anonymous goal said only "GOAL — Team".
    //
    // Credits ride on events that already feature the player, so the feed and the stat line can
    // never tell different stories, and every total is computed here so the Statistik tab can floor
    // the team's shot count at the sum of its clients' (see buildStats).
    _creditStats(out, clients, spec, rnd) {
        const stats = {};
        const byPlayer = new Map();
        // `clients` here is already filtered to those who played, and each entry is
        // { player: {id, name, position, styleRole}, side, goals, ... } — events carry the player
        // OBJECT, so the map is keyed on it.
        for (const c of clients) {
            byPlayer.set(c.player, c);
            stats[c.player.id] = { shots: 0, saves: 0, tackles: 0 };
        }
        if (!byPlayer.size) return stats;
        const isGK = c => c.player.position === 'GK';
        const isAtt = c => ['ST', 'LW', 'RW', 'AM'].includes(c.player.position);
        const bump = (c, k, n = 1) => { const s = stats[c.player.id]; if (s) s[k] += n; };
        const countable = ev => ['GOAL', 'ASSIST', 'YC', 'RC', 'Y2C', 'OG'].includes(ev.tag);

        // 1. what the feed already showed
        for (const e of out) {
            for (const ev of (e.events || [])) {
                const c = ev.player && byPlayer.get(ev.player);
                if (!c) continue;
                if (ev.tag === 'GOAL' || ev.tag === 'PENMISS') bump(c, 'shots');
            }
            // a penalty save is the single biggest thing a keeper can do in a match
            if (e.keeperSave && byPlayer.get(e.keeperSave)) bump(byPlayer.get(e.keeperSave), 'saves');
            // 2. a narrated beat that produced nothing countable still happened to him: it was a
            // shot, a tackle or a save depending on where he plays
            const feat = e.client && byPlayer.get(e.client);
            if (!feat) continue;
            if ((e.events || []).some(countable)) continue;
            if (rnd() >= LIVE_SIM.STAT_FROM_EVENT) continue;
            const stat = isGK(feat) ? 'saves' : isAtt(feat) ? 'shots' : (rnd() < 0.5 ? 'shots' : 'tackles');
            bump(feat, stat);
            // stamped on the event so the view's counter ticks at the minute it is narrated,
            // rather than everything appearing at once on the full-time whistle
            e.statCredit = { id: feat.player.id, stat };
        }

        // 3. a keeper's afternoon is measured in saves, and he faced whatever the other side scored
        for (const c of byPlayer.values()) {
            if (!isGK(c)) continue;
            const conceded = c.side === 'home' ? (spec.ag || 0) : (spec.hg || 0);
            const want = LIVE_SIM.SAVES_BASE + Math.floor(rnd() * LIVE_SIM.SAVES_SPREAD)
                + Math.round(conceded * LIVE_SIM.SAVES_PER_GOAL_FACED);
            stats[c.player.id].saves = Math.max(stats[c.player.id].saves, want);
        }

        // 4. nobody who played finishes with a blank line
        for (const c of byPlayer.values()) {
            const s = stats[c.player.id];
            const any = s.shots + s.saves + s.tackles;
            const scored = (c.goals || 0) + (c.assists || 0);
            if (any > 0 || scored > 0) {
                if (isAtt(c) && s.shots < LIVE_SIM.MIN_SHOTS_ATT) s.shots = LIVE_SIM.MIN_SHOTS_ATT;
                continue;
            }
            if (isGK(c)) s.saves = Math.max(1, s.saves);
            else if (isAtt(c)) s.shots = LIVE_SIM.MIN_SHOTS_ATT;
            else if (rnd() < 0.5) s.tackles = LIVE_SIM.MIN_TOUCHES_OTHER;
            else s.shots = LIVE_SIM.MIN_TOUCHES_OTHER;
        }
        return stats;
    },

    // ---- how a goal came about -------------------------------------------------------------
    // One line of build-up in front of every goal the engine did not attribute to a client. These
    // carry no tags and touch no score; they exist because a goal that arrives as a single line
    // reads as though the match were happening somewhere the agent cannot see.
    GOAL_BUILDUP_LINES: [
        'Worked patiently across the face of the box, and the gap finally opens…',
        'A ball in behind the full-back, and the cross is already on its way…',
        'Turnover in midfield, three men breaking at a backpedalling defence…',
        'Short corner, worked back to the top of the area…',
        'A one-two on the edge of the box takes two defenders out of it…',
        'The ball is hung up to the back post, and nobody has tracked the run…',
    ],
    // The same beat when the agent is watching the goalkeeper who is about to pick it out of the
    // net. He is the one person on that pitch the player cares about, so he is in the build-up.
    KEEPER_BUILDUP_LINES: [
        '{keeper} is out quickly to narrow the angle, but the ball is squared away from him…',
        'A shot through a crowd — {keeper} is unsighted until the last moment…',
        '{keeper} comes for the cross and cannot get there…',
        'It breaks to the penalty spot with {keeper} still on his line…',
        '{keeper} pushes the first effort out, but only as far as the edge of the six-yard box…',
        'A deflection wrong-foots {keeper} completely…',
    ],
    _goalBuildUp(team, rnd) {
        const i = Math.floor(rnd() * this.GOAL_BUILDUP_LINES.length);
        return this._t('ls.goalBuild' + (i + 1), { team }, this.GOAL_BUILDUP_LINES[i]);
    },
    // the families with a goal-against ending (GOAL:O) written for this keeper type, memoised
    _concedeFamilies(code) {
        const memo = this._concedeMemo || (this._concedeMemo = {});
        if (!memo[code]) memo[code] = new Set(this.init().end.filter(p => p.tags === 'GOAL:O' && p.codes.has(code)).flatMap(p => p.keys.map(k => k.fam)));
        return memo[code];
    },
    _keeperBuildUp(keeper, team, rnd) {
        const i = Math.floor(rnd() * this.KEEPER_BUILDUP_LINES.length);
        return this._t('ls.keeperBuild' + (i + 1), { keeper, team }, this.KEEPER_BUILDUP_LINES[i].replace('{keeper}', keeper));
    },

    // A short follow-up beat after a corner: a header/shot that comes to nothing (no result tags, so
    // it never touches the banked score). Pure atmosphere, one line.
    CORNER_FOLLOW_LINES: [
        'The delivery picks out a head at the near post — flashed just wide!',
        'Met firmly six yards out, but it\'s straight at the keeper.',
        'Half-cleared to the edge, the drive back in is charged down.',
        'Whipped in and headed over the bar from close range.',
        'A scramble in the six-yard box — hacked off the line at the last!',
        'Flicked on at the front post, but nobody gambled at the back stick.',
    ],
    // Translations live in the i18n packs as ls.cornerFollow1..N, one per English line above.
    _cornerFollow(side, rnd) {
        const i = Math.floor(rnd() * this.CORNER_FOLLOW_LINES.length);
        const line = this._t('ls.cornerFollow' + (i + 1), null, this.CORNER_FOLLOW_LINES[i]);
        return { kind: 'cornerfollow', side, client: null, events: [], lines: [line] };
    },

    // A corner narrated as a client puzzle event. `won` is the team that has the corner. First try
    // an attacker on that team attacking it; failing that, a defender on the OTHER team clearing it.
    // Corner chains are strictly untagged, so they never touch the score. Returns an event, or null
    // if no eligible client / no corner chain could be built (in which case the caller ticks a plain
    // corner instead).
    _cornerEvent(won, clients, rnd, ctxFor, used, usedPieces) {
        const untagged = tags => !tags;
        const attempt = (who, cue) => {
            const side = clients.filter(c => c.side === who);
            const mates = side.map(c => c.player);
            for (const c of this.shuffled(side, rnd)) {
                const ch = this.buildChain(c.player, mates, {
                    allow: untagged, startFilter: p => p.corner === cue, used, usedPieces, rnd,
                });
                if (!ch) continue;
                used.add(this.chainKey(ch)); ch.pieces.forEach(x => usedPieces.add(x.piece.id));
                return { kind: 'chain', side: who, need: null, client: ch.pieces[0].player, chain: ch,
                    corner: won, lines: this.chainLines(ch, ctxFor(who)), events: [] };
            }
            return null;
        };
        const other = won === 'home' ? 'away' : 'home';
        return attempt(won, 'attack') || attempt(other, 'defend');
    },

    // Try to pay for everything a chain produces out of the ledger. All-or-nothing: on success the
    // ledger is debited and the chain is usable, on failure nothing is spent and the chain is
    // rejected. This is the single gate that keeps the feed and the stored stats identical.
    //
    // The PEN* tags cost nothing on their own — winning, conceding, saving or missing a penalty
    // moves no stat. PENWON/PENCONC do oblige the caller to narrate the kick that follows
    // (buildTimeline appends it), and any GOAL that comes out of it is paid for there.
    PEN_TAGS: ['PENWON', 'PENCONC', 'PENSAVE', 'PENMISS'],
    PEN_FAMILIES: ['N', 'X'],   // N = a client takes a penalty, X = a client keeper faces one
    _spend(events, side, ledger) {
        const other = side === 'home' ? 'away' : 'home';
        const debits = [], anonDebits = { home: 0, away: 0 };
        for (const e of events) {
            if (this.PEN_TAGS.includes(e.tag)) continue;
            if (e.player) {
                const bal = ledger.byClient.get(e.player);
                const key = e.tag === 'Y2C' ? 'RC' : e.tag;
                if (!bal || !(key in bal)) return false;             // a tag no budget can pay for
                debits.push([bal, key]);
            } else if (e.tag === 'GOAL' || e.tag === 'OG') {
                // an unnamed goal still moves the scoreboard: GOAL:T is ours, GOAL:O and any own
                // goal are the opposition's
                const who = (e.side === 'opp' || e.tag === 'OG') ? other : side;
                anonDebits[who] += 1;
            }
            // anonymous cards cost nothing: no player's record moves
        }
        // tally per (client, tag) so two goals in one chain can't both draw on a budget of one
        const tally = new Map();
        for (const [bal, key] of debits) {
            const m = tally.get(bal) || {}; m[key] = (m[key] || 0) + 1; tally.set(bal, m);
        }
        for (const [bal, m] of tally) for (const k of Object.keys(m)) if ((bal[k] || 0) < m[k]) return false;
        for (const s of ['home', 'away']) if (anonDebits[s] > ledger.anon[s]) return false;

        for (const [bal, m] of tally) for (const k of Object.keys(m)) bal[k] -= m[k];
        for (const s of ['home', 'away']) ledger.anon[s] -= anonDebits[s];
        return true;
    },

    // ---------------------------------------------------------------- penalties
    // Which side is about to take a spot kick, given a chain's tags. PENWON is for the winner's
    // team; PENCONC is against the conceder's. O flips the side, since it names an opponent.
    _penaltyFor(events, side) {
        const other = side === 'home' ? 'away' : 'home';
        for (const e of events) {
            if (e.tag === 'PENWON') return e.ref === 'O' ? other : side;
            if (e.tag === 'PENCONC') return e.ref === 'O' ? side : other;
        }
        return null;
    },

    // Clients on `side` the workbook is willing to hand a spot kick to (family N start pieces).
    penaltyTakers(clients, side) {
        const idx = this.init();
        const nStarts = idx.start.filter(p => p.keys.some(k => k.fam === 'N'));
        return clients.filter(c => c.side === side).filter(c => {
            const rc = this.roleCodeOf(c.player);
            return rc && nStarts.some(p => p.codes.has(rc));
        });
    },

    // Narrate the kick. A client the workbook lets take penalties ALWAYS takes it — that is the
    // point of the N family, and it keeps anonymous takers rare. Whether he scores is not his to
    // decide: if the engine gave him a goal he has not yet been shown scoring, this is it; if not,
    // he misses. The kick always resolves, so the scoreboard can never be left hanging.
    PEN_CONVERSION: 0.75,
    // Roughly three in four penalties are scored, and that has to hold for clients too — otherwise
    // your striker misses almost every spot kick of his career, which is the one thing a viewer
    // would notice immediately.
    //
    // A goal must exist to be scored, though. Usually the engine gave the taker one that has not
    // been narrated yet and the kick simply IS that goal. When it did not, he takes over one of his
    // team's anonymous goals instead: the scoreline, the winner and every downstream system see the
    // same numbers, and one goal moves from a nameless team-mate to the man who actually stepped up.
    // The transfer is reported in the timeline's `statAdjust` so the caller can bank it, and it is
    // the only place the live sim adds to a client's tally — the "finals can generate a tad more"
    // allowance. If the team scored nothing at all there is no goal to take over, and he misses.
    // A penalty at the other end is still the client keeper's moment: he either picks it out of
    // the net or he saves it. Wrapped around the builder so EVERY branch gets it — the chain path,
    // the plain named path and the anonymous one — rather than three copies that drift apart.
    _penaltyEvent(forSide, ledger, clients, rnd, ctx, statAdjust) {
        const ev = this._penaltyEventRaw(forSide, ledger, clients, rnd, ctx, statAdjust);
        const gk = clients.find(c => c.side !== forSide && c.player.position === 'GK');
        if (!ev || !gk) return ev;
        const scored = (ev.events || []).some(e => e.tag === 'GOAL');
        const saved = (ev.events || []).some(e => e.tag === 'PENSAVE');
        if (scored) ev.lines = (ev.lines || []).concat(
            this._t('ls.penPastKeeper', { keeper: gk.player.name }, '{keeper} guessed right and still could not reach it.'));
        else if (saved) {
            // it was HIS save: say so, and let the stat line show it
            ev.lines = (ev.lines || []).concat(
                this._t('ls.penKeeperSaved', { keeper: gk.player.name }, '{keeper} goes the right way and keeps it out — an enormous save.'));
            ev.keeperSave = gk.player;
        } else {
            // Missed. He did not touch it, but he is still the reason you are watching: the whole
            // point of a penalty is that you want to know what happens to YOUR man, and a spot kick
            // given away by your keeper and then dragged wide is a story about him either way.
            ev.lines = (ev.lines || []).concat(
                this._t('ls.penMissedKeeper', { keeper: gk.player.name }, "Dragged wide — {keeper} is off the hook."));
        }
        ev.beatenKeeper = scored ? gk.player : null;
        return ev;
    },
    // Every assist the engine awarded needs a goal of its side to set up, and a penalty has no assist.
    // So a kick may only be converted while its side has a goal to spare beyond the assists still owed:
    // otherwise the one goal a team-mate laid on became a penalty and his assist was left with nothing
    // to belong to ("Assist — X" half an hour after the goal). Saved or missed instead; the taker's own
    // goal, if he has one, is then scored in open play and assisted.
    _penSpare(forSide, ledger, clients) {
        let goals = ledger.anon[forSide] || 0, owed = 0;
        for (const c of clients) {
            if (c.side !== forSide) continue;
            const b = ledger.byClient.get(c.player) || {};
            goals += b.GOAL || 0; owed += b.ASSIST || 0;
        }
        return goals > owed;
    },
    _penaltyEventRaw(forSide, ledger, clients, rnd, ctx, statAdjust) {
        const spare = this._penSpare(forSide, ledger, clients);
        // A report nobody watched may not move a goal to a client (nothing would bank it): unless a taker
        // has a goal of his own to score, a converted kick goes to an unnamed team-mate. Same 75% rate.
        if (ledger.noBorrow && spare && ledger.anon[forSide] > 0 && !clients.some(c => c.side === forSide && ((ledger.byClient.get(c.player) || {}).GOAL || 0) > 0)
            && rnd() < this.PEN_CONVERSION) {
            ledger.anon[forSide] -= 1;
            const team0 = ctx(forSide).teamName;
            return { kind: 'penalty', side: forSide, client: null, chain: null,
                lines: [this._t('ls.penScored', { team: team0 }, "Penalty to {team}… and it's buried. GOAL — {team}.")],
                events: [{ tag: 'GOAL', ref: 'T', player: null, anonymous: true, side: 'own' }] };
        }
        const takers = this.penaltyTakers(clients, forSide);
        const taker = takers.find(c => (ledger.byClient.get(c.player) || {}).GOAL > 0) || takers[0];
        const mates = clients.filter(x => x.side === forSide).map(x => x.player);
        const team = ctx(forSide).teamName;

        if (taker) {
            const bal = ledger.byClient.get(taker.player) || {};
            const hasOwn = (bal.GOAL || 0) > 0;
            const wantGoal = spare && (hasOwn || (ledger.anon[forSide] > 0 && !ledger.noBorrow)) && rnd() < this.PEN_CONVERSION;
            // borrow an anonymous goal up front so _spend can pay for it like any other; hand it
            // back untouched if no chain can be built
            const borrowed = wantGoal && !hasOwn;
            if (borrowed) { bal.GOAL = (bal.GOAL || 0) + 1; ledger.anon[forSide] -= 1; }

            const allow = tags => {
                const scores = this.parseTags(tags).some(e => e.tag === 'GOAL' && e.ref !== 'O');
                return wantGoal ? scores : !scores;
            };
            const credit = wantGoal ? { player: taker.player, tag: 'GOAL' } : null;
            for (let tries = 0; tries < 12; tries++) {
                const ch = this.buildChain(taker.player, mates, { allow, credit, rnd, family: 'N' });
                if (!ch) continue;
                const ev = this.resolveTags(ch);
                if (wantGoal && !ev.some(e => e.tag === 'GOAL' && e.player === taker.player)) continue;
                if (!this._spend(ev, forSide, ledger)) continue;
                if (borrowed) statAdjust.push({ player: taker.player, goals: 1 });
                return {
                    kind: 'penalty', side: forSide, client: taker.player, chain: ch,
                    lines: this.chainLines(ch, ctx(forSide)), events: ev,
                };
            }
            if (borrowed) { bal.GOAL -= 1; ledger.anon[forSide] += 1; }
        }
        // A penalty is the biggest single moment in a match, so it is never allowed to pass to an
        // unnamed player while a client is standing there. penaltyTakers only returns clients the
        // WORKBOOK can narrate (it needs an N-family start piece matching his role code), and for
        // most roles there is none — so the kick went anonymous even with your own striker on the
        // pitch. Fall back to a plain named line: worse prose than a chain, far better than
        // watching someone you do not represent take it.
        // Whoever would really step up: a striker ahead of a winger ahead of a midfielder, and the
        // keeper only if he is somehow the last man standing.
        const PEN_ORDER = { ST: 0, CAM: 1, LW: 2, RW: 2, CM: 3, CDM: 4, LB: 5, RB: 5, CB: 6, GK: 9 };
        const anyClient = clients.filter(c => c.side === forSide)
            .slice().sort((a, b) => (PEN_ORDER[a.player.position] ?? 7) - (PEN_ORDER[b.player.position] ?? 7))[0];
        if (anyClient) {
            const name = anyClient.player.name;
            const bal2 = ledger.byClient.get(anyClient.player) || {};
            const canScore = spare && ((bal2.GOAL || 0) > 0 || (ledger.anon[forSide] > 0 && !ledger.noBorrow));
            if (canScore && rnd() < this.PEN_CONVERSION) {
                const own = (bal2.GOAL || 0) > 0;
                if (own) bal2.GOAL -= 1; else ledger.anon[forSide] -= 1;
                if (!own) statAdjust.push({ player: anyClient.player, goals: 1 });
                return { kind: 'penalty', side: forSide, client: anyClient.player, chain: null,
                    lines: [this._t('ls.penClientScored', { name, team }, '{name} steps up from the spot… and buries it. GOAL — {team}!')],
                    events: [{ tag: 'GOAL', ref: 'S', player: anyClient.player, side: 'own' }] };
            }
            const savedC = rnd() < 0.5;
            return { kind: 'penalty', side: forSide, client: anyClient.player, chain: null,
                lines: [savedC
                    ? this._t('ls.penClientSaved', { name }, '{name} steps up from the spot… and the keeper gets down to save it!')
                    : this._t('ls.penClientMissed', { name }, '{name} steps up from the spot… and drags it wide. A huge chance gone.')],
                events: [{ tag: savedC ? 'PENSAVE' : 'PENMISS', ref: 'S', player: anyClient.player, side: 'own' }] };
        }
        // nobody of yours on that side at all: a short anonymous line, but it still resolves
        if (rnd() < this.PEN_CONVERSION && spare && ledger.anon[forSide] > 0) {
            ledger.anon[forSide] -= 1;
            return { kind: 'penalty', side: forSide, client: null, chain: null,
                lines: [this._t('ls.penScored', { team }, "Penalty to {team}… and it's buried. GOAL — {team}.")],
                events: [{ tag: 'GOAL', ref: 'T', player: null, anonymous: true, side: 'own' }] };
        }
        const saved = rnd() < 0.5;
        return { kind: 'penalty', side: forSide, client: null, chain: null,
            lines: [saved
                ? this._t('ls.penSaved', { team }, 'Penalty to {team}… and the keeper saves it!')
                : this._t('ls.penMissed', { team }, "Penalty to {team}… and it's missed! Off the woodwork and away.")],
            events: [{ tag: saved ? 'PENSAVE' : 'PENMISS', ref: 'O', player: null, anonymous: true, side: 'opp' }] };
    },

    // Fallback commentary when the workbook has no chain that can carry a required outcome for
    // this role. Clients are the one thing this feature is allowed to name, so it still reads.
    _plainLine(need, player, teamName) {
        const en = { GOAL: 'GOAL', ASSIST: 'Assist', YC: 'Yellow card', RC: 'RED CARD' };
        const what = this._t('ls.what.' + need, null, en[need] || need);
        return this._t('ls.plain', { what, name: player.name, team: teamName }, '{what} — {name} ({team})');
    },

    // Does an end piece's tags deliver `need` to the piece's own player?
    // GOAL/ASSIST must land on a named ref (S/M/E); O and T are anonymous and credit nobody.
    _tagsSatisfy(tags, need) {
        if (!tags) return false;
        const parsed = this.parseTags(tags);
        const named = e => e.ref === 'S' || e.ref === 'M' || e.ref === 'E';
        if (need === 'RC') return parsed.some(e => (e.tag === 'RC' || e.tag === 'Y2C') && named(e));
        return parsed.some(e => e.tag === need && named(e));
    },

    // ================================================================ invitations
    // A club's letter inviting the agent to attend the DECIDING leg of a two-legged promotion
    // play-off final. Pure text, no DOM. The five variants are chosen by the client's team's own
    // first-leg margin. `firstLeg` is that team's score: { scored, conceded }. `targetDivision` is
    // where they go if they win (caller supplies the wording, incl. any "the").
    // ---------------------------------------------------------------- key events (pure)
    // The headline moments of a timeline, in order, for the scoreboard strip and the match report:
    //   { minute, side: 'home'|'away', type, name, assist, pen, subOn }
    // type: 'goal' | 'og' | 'sub' and the spot kicks of your clients:
    //   'penmiss'   your taker missed the target        'pensaved'  your taker's kick was saved
    //   'pensave'   your keeper saved one               'penconc'   your keeper was beaten from the spot
    // A penalty goal is a 'goal' with pen: true (and the taker's name when he is yours).
    // Only clients are ever named: a goal nobody of yours scored is just its minute. Subs only when the man is yours.
    // An assist narrated apart from its goal (a standalone assist beat) is pinned to the latest goal of
    // his side that has none yet, or the next one if it came first.
    keyEvents(events) {
        const out = [], other = s => (s === 'home' ? 'away' : 'home'), waiting = { home: [], away: [] };
        const nameOf = pl => pl ? pl.name : null;
        for (const e of events || []) {
            if (e.kind === 'sub') {
                if (e.client) out.push({ minute: e.minute, side: e.side, type: 'sub', name: nameOf(e.client), subOn: !!e.subOn });
                continue;
            }
            const evs = e.events || [];
            const hasGoal = evs.some(x => x.tag === 'GOAL' && x.side !== 'opp');
            for (const x of evs) {
                if (x.tag === 'GOAL') {
                    const side = x.side === 'opp' ? other(e.side) : e.side;
                    const ast = x.side === 'opp' ? null : evs.find(y => y.tag === 'ASSIST' && y.player && y.side !== 'opp');
                    const k = { minute: e.minute, side, type: 'goal', name: nameOf(x.player), assist: ast ? nameOf(ast.player) : null, pen: e.kind === 'penalty' };
                    if (!k.assist && waiting[side].length) k.assist = waiting[side].shift();
                    out.push(k);
                } else if (x.tag === 'OG') {
                    out.push({ minute: e.minute, side: x.side === 'opp' ? e.side : other(e.side), type: 'og', name: nameOf(x.player) });
                } else if (x.tag === 'ASSIST' && x.player && !hasGoal) {
                    const goal = out.slice().reverse().find(k => k.type === 'goal' && k.side === e.side && !k.assist);
                    if (goal) goal.assist = nameOf(x.player); else waiting[e.side].push(nameOf(x.player));
                } else if ((x.tag === 'PENMISS' || x.tag === 'PENSAVE') && x.player) {
                    out.push({ minute: e.minute, side: e.side, type: x.tag === 'PENSAVE' ? 'pensaved' : 'penmiss', name: nameOf(x.player) });
                }
            }
            if (e.keeperSave) out.push({ minute: e.minute, side: other(e.side), type: 'pensave', name: nameOf(e.keeperSave) });
            else if (e.kind === 'penalty' && e.beatenKeeper) out.push({ minute: e.minute, side: other(e.side), type: 'penconc', name: nameOf(e.beatenKeeper) });
        }
        return out;
    },

    playoffFinalInvite({ agentName, client, teamName, oppName, targetDivision, firstLeg }) {
        const s = (firstLeg && firstLeg.scored) | 0, c = (firstLeg && firstLeg.conceded) | 0;
        const diff = s - c, score = `${s}:${c}`;
        const div = targetDivision || I18n.t('att.po.divDefault');
        const bucket = diff >= 3 ? 'big' : diff >= 1 ? 'slim' : diff === 0 ? 'draw' : diff >= -2 ? 'narrowLoss' : 'bigLoss';
        return I18n.t(agentName ? 'att.dear' : 'att.dearAnon', { agent: agentName }) + '\n\n'
            + I18n.t('att.po.intro', { client, teamName }) + '\n\n'
            + I18n.t('att.po.' + bucket, { score, client, oppName, div });
    },
};

if (typeof module !== 'undefined' && module.exports) module.exports = { LiveSim, LIVE_SIM };
