// ============================================================
//  Live view — "Attend the Final"
// ============================================================
// A full-screen takeover (like Setup) that plays out a captured final as a running match: a
// scoreboard with a ticking clock and speed controls, a live event feed, drifting match stats
// (corners driven by the actual events), and a client panel with a live rating. The result is
// already banked — this replays LiveSim.buildTimeline(Attend.timelineSpec(match)), which matches the
// scoreline exactly. On full time it banks any converted-penalty goal (statAdjust) and hands back.
//
// The pure match math (score/stat/rating derivation) lives in static helpers with no DOM, so it is
// unit-testable; only _render / the clock loop touch the document.

const LiveView = {
    BASE_MS_PER_MIN: 730,    // 1x default: brisk (~90 minutes in ~66s), speed up from here to 2x/4x
    SLOWMO: 0.25,            // while an event narrates, the clock crawls at 25% of the default speed
    LINE_MS: 2900,           // real time between a chain's pieces revealing (start → middle → end) — paced to read
    GOAL_HOLD_MS: 2000,      // a goal freezes the clock this long and flashes the board (the celebration)
    EVENT_HOLD_MS: 2000,     // after ANY narrated player event lands its result, hold this long so you can read how it went
    READ_MS: 1500,           // the last line of an event is read BEFORE its result lands (score, celebration, sound)
    PEN_MS: 950,             // real time between penalties in a shootout
    TICK_MS: 100,
    other: s => (s === 'home' ? 'away' : 'home'),

    // card/goal symbols for the feed tags and the panels
    TAG_SYM: { GOAL: '⚽', OG: '⚽', ASSIST: 'A', YC: '🟨', Y2C: '🟨🟥', RC: '🟥', PENMISS: '❌', PENSAVE: '🧤', PENWON: 'PK', PENCONC: 'PK' },
    tagSym(t) { return this.TAG_SYM[t] || t; },

    // ---------- pure helpers (no DOM) ----------
    // Goals this event puts on the board, per side. Sums across the timeline to exactly hg:ag.
    scoreDelta(e) {
        const d = { home: 0, away: 0 };
        for (const ev of e.events || []) {
            if (ev.tag === 'GOAL') d[ev.side === 'opp' ? LiveView.other(e.side) : e.side]++;
            else if (ev.tag === 'OG') d[ev.side === 'opp' ? e.side : LiveView.other(e.side)]++;
        }
        return d;
    },
    // Yellow/red this event shows for a client, per side (for the stat panel).
    cardDelta(e) {
        const d = { home: { y: 0, r: 0 }, away: { y: 0, r: 0 } };
        for (const ev of e.events || []) {
            if (!ev.player) continue;
            if (ev.tag === 'YC') d[e.side].y++;
            else if (ev.tag === 'RC' || ev.tag === 'Y2C') d[e.side].r++;
        }
        return d;
    },
    // Plausible full-match totals to drift toward. Corners are authoritative (from the timeline);
    // the rest are generated once and revealed in proportion to the clock so nothing jumps at the end.
    buildStats(match, timeline, rnd = Math.random) {
        const shots = { home: match.hg * 3 + 5 + Math.floor(rnd() * 7), away: match.ag * 3 + 5 + Math.floor(rnd() * 7) };
        // A team can never have taken fewer shots than the clients in it. The team figure is
        // invented from the scoreline while the client figures come from the timeline, so without
        // this floor a match with three attending forwards could show "Shots 6" above a client
        // list adding up to eight.
        const cs = timeline.clientStats || {};
        const byClient = { home: 0, away: 0 };
        for (const c of (match.clients || [])) {
            const s = cs[c.playerId];
            if (s && c.side) byClient[c.side] += s.shots || 0;
        }
        shots.home = Math.max(shots.home, byClient.home);
        shots.away = Math.max(shots.away, byClient.away);
        const sot = {
            home: Math.min(shots.home, Math.max(match.hg, match.hg + 2 + Math.floor(rnd() * 4))),
            away: Math.min(shots.away, Math.max(match.ag, match.ag + 2 + Math.floor(rnd() * 4))),
        };
        const fouls = { home: 7 + Math.floor(rnd() * 8), away: 7 + Math.floor(rnd() * 8) };
        let pHome = 50 + (match.hg - match.ag) * 3 + Math.floor(rnd() * 11) - 5;
        pHome = Math.max(35, Math.min(65, pHome));
        return { shots, sot, fouls, possession: { home: pHome, away: 100 - pHome }, corners: timeline.corners || { home: 0, away: 0 } };
    },
    // ease-out so early minutes move a little faster than a flat line — reads as "settling down"
    _ease(p) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, p)), 1.7); },
    // A drifting stat's shown value at progress p (0..1), never exceeding the final.
    statAt(final, p) { return Math.round(final * this._ease(p)); },
    // Possession drifts from 50/50 toward the final split.
    possAt(finalHome, p) { return Math.round(50 + (finalHome - 50) * this._ease(p)); },
    // A live rating: starts ~6.3, eases toward the engine's final rating as the match plays.
    ratingAt(finalRating, p) {
        const start = 6.3, r = start + ((finalRating != null ? finalRating : 6.5) - start) * this._ease(p);
        return Math.max(1, Math.min(10, r));
    },

    // ---------- lifecycle ----------
    show(match, onDone) {
        this.match = match;
        this.onDone = onDone || function () { };
        this.reportMode = false; this.tab = 'feed';
        this.spec = Attend.timelineSpec(match);
        this.timeline = LiveSim.buildTimeline(this.spec);
        this.finalStats = this.buildStats(match, this.timeline);
        // kept on the final, so its match report afterwards shows exactly what was watched
        match.report = Object.assign(this.compactReport(this.timeline, this.finalStats), { watched: true });
        this.s = { clock: 0, speed: 1, paused: false, revealed: 0, done: false, reveal: null, phase: 'match' };
        this.score = { home: 0, away: 0 };
        this.pen = null; this._penDone = false;   // penalty shootout (two-leg / ET finals)
        this._endWhistled = false;                 // reset the final-whistle SFX guard per match
        this.feed = [];
        // running per-client tallies for the panel, keyed by playerId
        this.tally = {};
        this.corners = { home: 0, away: 0 };   // ticked by _land as each corner lands
        this.landed = []; this.keys = [];      // what has happened so far, and its headline moments (the strip)
        for (const c of match.clients) if (c.played) this.tally[c.playerId] = { g: 0, a: 0, y: 0, r: 0, shots: 0, saves: 0, tackles: 0 };
        this._initTable(match);   // a title decider gets a live table (Table tab)
        this._renderShell();
        if (typeof Sound !== 'undefined') Sound.play('whistle1');   // kick-off
        this._timer = setInterval(() => this._tick(), this.TICK_MS);
    },

    // ---------- match report (a final you watched, or one you missed) ----------
    // What a final looked like, without the commentary: the result, its key moments, the stats and your
    // clients' lines. The timeline is stored compactly on the final (match.report): set while you watch,
    // or built once for a final you didn't, with no goal handed to a client that the engine didn't bank
    // (spec.noStatAdjust) and seeded from the final's id, so it reads the same every time.
    compactReport(tl, stats) {
        const pl = x => x ? { id: x.id, name: x.name, position: x.position } : null;
        return {
            minutes: tl.minutes, regulation: tl.regulation, corners: tl.corners || { home: 0, away: 0 },
            clientStats: tl.clientStats || {}, subs: tl.subs || {}, stats,
            events: (tl.events || []).map(e => ({
                kind: e.kind, side: e.side, minute: e.minute, silent: !!e.silent, corner: e.corner || null, subOn: !!e.subOn,
                statCredit: e.statCredit || null, keeperSave: pl(e.keeperSave), client: pl(e.client),
                events: (e.events || []).map(x => ({ tag: x.tag, side: x.side, player: pl(x.player) })),
            })),
        };
    },
    _seedOf(id) { let h = 2166136261; for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; },
    buildReport(match) {
        const spec = Object.assign(Attend.timelineSpec(match), { noStatAdjust: true });
        return Rng.withSeed(this._seedOf(match.id), () => {
            const tl = LiveSim.buildTimeline(spec);
            return this.compactReport(tl, this.buildStats(match, tl, Rng.next));
        });
    },
    showReport(match, onDone) {
        if (!match.report) match.report = this.buildReport(match);
        const R = match.report;
        this.match = match;
        this.onDone = onDone || function () { };
        this.reportMode = true; this.tab = 'keys';
        this._initTable(match);
        this.timeline = { events: R.events.map(e => Object.assign({}, e)), minutes: R.minutes, regulation: R.regulation,
            subs: R.subs || {}, clientStats: R.clientStats || {}, corners: R.corners, statAdjust: [] };
        this.finalStats = R.stats;
        this.s = { clock: R.minutes, speed: 1, paused: false, revealed: 0, done: false, reveal: null, phase: match.pens ? 'pendone' : 'match' };
        this.score = { home: 0, away: 0 };
        this.pen = null; this._penDone = true; this._endWhistled = true;
        this.feed = []; this.tally = {}; this.corners = { home: 0, away: 0 }; this.landed = []; this.keys = [];
        for (const c of match.clients) if (c.played) this.tally[c.playerId] = { g: 0, a: 0, y: 0, r: 0, shots: 0, saves: 0, tackles: 0 };
        this._skipping = true;   // no celebrations, no sounds
        for (const e of this.timeline.events) { if (!e.silent) this.feed.unshift(e); this._land(e); }
        this._skipping = false;
        this.s.revealed = this.timeline.events.length;
        this._finish(false);     // settles the client lines; banks nothing
        this._renderShell();
    },

    _finish(applyAdjust = true) {
        if (this.s.done) return;
        this.s.done = true;
        clearInterval(this._timer);
        this.s.clock = this.timeline.minutes;
        // Settle each client's line against the authoritative totals. Most of it has already ticked
        // up event by event; this adds what has no single moment to hang on — a keeper's save count,
        // and the guarantee that nobody who played finishes on a blank line. Skipping to the result
        // comes through here too, so a skipped match reads the same as a watched one.
        const cs = (this.timeline && this.timeline.clientStats) || {};
        for (const id of Object.keys(cs)) {
            const t = this.tally[id]; if (!t) continue;
            t.shots = Math.max(t.shots, cs[id].shots || 0);
            t.saves = Math.max(t.saves, cs[id].saves || 0);
            t.tackles = Math.max(t.tackles, cs[id].tackles || 0);
        }
        // bank any converted-penalty goal the live sim moved to a client
        if (applyAdjust && typeof Attend !== 'undefined') Attend.applyStatAdjust(this.match, this.timeline.statAdjust);
        // stay on the tabbed view so the stats and the full event feed can still be browsed —
        // "jump to result" lands here too. Only the scoreboard controls change.
        this._paint();
    },

    _close() {
        clearInterval(this._timer); clearInterval(this._penTimer); clearTimeout(this._flashTimer);
        const done = this.onDone; this.onDone = function () { };
        done();
    },
    // Full-time button: before leaving, share the moment with your man — the party after a win,
    // the consolation after a defeat. This is also where a promised win bonus settles (see
    // Dialogue.buildPostmatchScene). Falls straight through when no client featured.
    _done() {
        if (this.reportMode) { this._close(); return; }
        const m = this.match;
        const feat = (typeof Dialogue !== 'undefined') ? Dialogue.featuredClient(m) : null;
        if (feat && typeof DialogueView !== 'undefined') {
            const won = this._matchWon(m);
            const self = this;
            DialogueView.show(Dialogue.buildPostmatchScene(feat, m, won, { titleMissed: this._titleMissed(m) }), function () { GameState.save(); self._close(); });
        } else this._close();
    },

    // ---------- clock ----------
    // Two modes. Normal: the clock runs at `speed × default`, and when it reaches an event the event
    // is added to the feed and (if it's a multi-piece chain) narration begins. Narrating: the clock
    // crawls at 25% of the default while the chain's start → middle → end pieces appear one at a
    // time, like live commentary; the goal/card only LANDS (score, stats) once the last piece shows.
    _tick() {
        const st = this.s;
        if (st.done || st.paused) return;
        const now = Date.now();
        const evs = this.timeline.events;

        // a goal just went in: hold the clock for the celebration, then carry on
        if (st.hold) { if (now < st.hold) { this._paint(); return; } st.hold = null; }
        this._elsewhereTick();   // a title decider: the contenders' other games score as the minutes pass

        if (st.reveal) {
            // the last line is up: the clock stands still while you read it, then the result lands
            if (st.reveal.landAt) {
                if (now < st.reveal.landAt) { this._paint(); return; }
                st.reveal.landAt = null; st.reveal.nextAt = now;
            } else st.clock += (this.TICK_MS * this.SLOWMO) / this.BASE_MS_PER_MIN;   // slow-mo during an event
            if (now >= st.reveal.nextAt) {
                if (st.reveal.e._shown < (st.reveal.e.lines || []).length) st.reveal.e._shown += 1;
                if (st.reveal.e._shown >= (st.reveal.e.lines || []).length && !st.reveal.read) {
                    st.reveal.read = true; st.reveal.landAt = now + this.READ_MS;   // a pause to read it first
                    this._paint(); return;
                }
                if (st.reveal.e._shown >= (st.reveal.e.lines || []).length) {
                    this._land(st.reveal.e); st.reveal = null;
                    // a beat to read how it went down — a goal already holds for its celebration, so
                    // this makes every OTHER narrated event pause too (never shorter than the goal hold)
                    if (!st.done && !this._skipping) st.hold = Math.max(st.hold || 0, Date.now() + this.EVENT_HOLD_MS);
                }
                else st.reveal.nextAt = now + this.LINE_MS;
            }
            if (!st.reveal && st.clock >= this.timeline.minutes && st.revealed >= evs.length) { this._matchEnded(); return; }
            this._paint();
            return;
        }

        st.clock += (this.TICK_MS * st.speed) / this.BASE_MS_PER_MIN;
        if (st.revealed < evs.length && evs[st.revealed].minute <= Math.floor(st.clock)) {
            const e = evs[st.revealed]; st.revealed++;
            // a silent event (most corners) still LANDS — its tick and any stat credit count — but
            // never reaches the ticker, which otherwise reads as a list of corners
            if (e.silent) { this._land(e); this._paint(); return; }
            this.feed.unshift(e); e._shown = 1;
            if ((e.lines || []).length > 1) st.reveal = { e, nextAt: now + this.LINE_MS };   // narrate it out
            else this._land(e);                                                              // a one-liner lands at once
            this._paint();
            return;   // one event at a time
        }
        if (st.clock >= this.timeline.minutes && st.revealed >= evs.length) { this._matchEnded(); return; }
        if (st.clock > this.timeline.minutes) st.clock = this.timeline.minutes;
        this._paint();
    },

    // full time (or the end of extra time). If the tie was settled on penalties, play the shootout
    // before finishing; otherwise bank the result straight away.
    _matchEnded() {
        if (!this._endWhistled && typeof Sound !== 'undefined') { Sound.play('whistle2'); this._endWhistled = true; }   // final whistle
        if (this.match.pens && !this._penDone) { this._startShootout(); return; }
        this._finish();
    },

    // ---------- penalty shootout ----------
    _startShootout() {
        this._penDone = true;
        clearInterval(this._timer);
        this.s.clock = this.timeline.minutes;   // park the clock at 120'
        this.s.phase = 'shootout';
        const P = this.match.pens;
        // home/away tallies (pens may be stored {h,a} or {a,b}); repair to a scoreline that could
        // actually have happened, same as the banner/overview do
        const rawH = P.h != null ? P.h : P.a;
        const rawA = P.h != null ? P.a : P.b;
        const fixed = (typeof League !== 'undefined' && League.penFixPair) ? League.penFixPair(rawH, rawA) : [rawH, rawA];
        this.pen = { kicks: this._shootout(fixed[0], fixed[1]), i: 0, h: 0, a: 0 };
        this._paint();
        this._penTimer = setInterval(() => this._penTick(), this.PEN_MS);
    },
    _penTick() {
        const pen = this.pen;
        if (!pen || pen.i >= pen.kicks.length) { clearInterval(this._penTimer); this.s.phase = 'pendone'; this._finish(); return; }
        const k = pen.kicks[pen.i]; k.revealed = true; pen.i++;
        if (k.scored) { if (k.side === 'home') pen.h++; else pen.a++; }
        this._paint();
    },
    // A plausible kick-by-kick sequence that ends on the banked tallies (which side wins, and by how
    // much, is already decided — this is just the drama). Makes are front-loaded so the running score
    // stays believable and the shootout stops the instant it is mathematically settled.
    _shootout(fixH, fixA) {
        const kicks = [];
        const regH = Math.min(fixH, 5), regA = Math.min(fixA, 5);
        const homeWins = fixH > fixA;
        const patt = makes => Array.from({ length: 5 }, (_, i) => i < makes);
        const hPat = patt(regH), aPat = patt(regA);
        let h = 0, a = 0;
        for (let r = 0; r < 5; r++) {
            kicks.push({ side: 'home', scored: hPat[r] }); if (hPat[r]) h++;
            kicks.push({ side: 'away', scored: aPat[r] }); if (aPat[r]) a++;
            const rem = 5 - (r + 1);
            if (h > a + rem || a > h + rem) break;   // already settled — no more regulation kicks
        }
        // sudden death: regulation finished 5-5 (a tally above 5 says so); the winner takes one more
        if (fixH > 5 || fixA > 5) {
            const rounds = Math.max(fixH, fixA) - 5;
            for (let r = 0; r < rounds; r++) {
                const last = r === rounds - 1;
                kicks.push({ side: 'home', scored: homeWins ? true : !last });
                kicks.push({ side: 'away', scored: homeWins ? !last : true });
            }
        }
        return kicks;
    },

    // apply an event's effects to the scoreboard, stats and client tallies (the moment it "happens")
    _land(e) {
        // Counters tick the instant the beat lands, which is what a viewer expects: the line says
        // "corner" and the corner count goes up in the same moment. Counted HERE rather than by
        // scanning the feed, because most corners are silent (see LIVE_SIM.CORNER_LINES_MAX) and
        // never enter the feed at all — scanning it undercounted them against the timeline.
        if (e.corner) this.corners[e.corner] = (this.corners[e.corner] || 0) + 1;
        if (this.landed) { this.landed.push(e); this.keys = LiveSim.keyEvents(this.landed); }
        const d = this.scoreDelta(e);
        this.score.home += d.home; this.score.away += d.away;
        // a goal freezes the clock for a beat and flashes the board — the celebration. Skipped while
        // fast-forwarding to the result (this._skipping) and once the match is already over.
        if ((d.home + d.away) > 0 && !this._skipping && !this.s.done) {
            this.s.hold = Date.now() + this.GOAL_HOLD_MS;
            this._goalFlash();
            if (typeof Sound !== 'undefined') Sound.play('goal');
        }
        // a narrated beat that produced no goal still counted for something (LiveSim._creditStats)
        if (e.statCredit) { const t = this.tally[e.statCredit.id]; if (t) t[e.statCredit.stat]++; }
        for (const ev of e.events || []) {
            if (!ev.player) continue;
            const t = this.tally[ev.player.id]; if (!t) continue;
            if (ev.tag === 'GOAL') { t.g++; t.shots++; }
            else if (ev.tag === 'ASSIST') t.a++;
            else if (ev.tag === 'YC') t.y++;
            else if (ev.tag === 'RC' || ev.tag === 'Y2C') t.r++;
            else if (ev.tag === 'PENMISS') t.shots++;
        }
    },

    setSpeed(v) {
        if (this.s.done) return;
        this.s.paused = false; this.s.speed = v;
        this._paint();
    },
    togglePause() { if (this.s.done) return; this.s.paused = !this.s.paused; this._paint(); },
    skip() {
        if (this.s.done) return;
        this._skipping = true;   // no goal celebrations while fast-forwarding to the result
        const evs = this.timeline.events;
        // finish any half-narrated event, then reveal and land the rest at once
        if (this.s.reveal) { const e = this.s.reveal.e; e._shown = (e.lines || []).length; this._land(e); this.s.reveal = null; }
        while (this.s.revealed < evs.length) {
            const e = evs[this.s.revealed]; this.s.revealed++;
            if (e.silent) { this._land(e); continue; }
            this.feed.unshift(e); e._shown = (e.lines || []).length; this._land(e);
        }
        if (this._elsewhereTick(true)) this.feed.sort((a, b) => b.minute - a.minute);   // (stable: same-minute lines keep their order)
        this._skipping = false; this.s.hold = null;
        this._finish();
    },

    // flash the scoreboard for the length of the goal hold (a class on the board element survives the
    // innerHTML repaints; the animation lives on .lv-nums — see _injectCSS)
    _goalFlash() {
        const b = document.getElementById('lvBoard'); if (!b) return;
        b.classList.remove('lv-goal'); void b.offsetWidth;   // restart the animation if goals come quick
        b.classList.add('lv-goal');
        clearTimeout(this._flashTimer);
        this._flashTimer = setTimeout(() => { const el = document.getElementById('lvBoard'); if (el) el.classList.remove('lv-goal'); }, this.GOAL_HOLD_MS);
    },

    // ---------- rendering ----------
    tab: 'feed',
    _setTab(t) { this.tab = t; this._paint(); },

    _renderShell() {
        const m = this.match, C = LiveView;
        document.getElementById('app').innerHTML = `<div class="lv-wrap" data-screen="livesim">
            <div class="lv-board" id="lvBoard"></div>
            <div class="lv-tabs">
                ${this.reportMode ? `<button class="lv-tab" data-t="keys" onclick="LiveView._setTab('keys')">${I18n.t('livesim.tab.keys')}</button>`
                    : `<button class="lv-tab" data-t="feed" onclick="LiveView._setTab('feed')">${I18n.t('livesim.tab.feed')}</button>`}
                <button class="lv-tab" data-t="stats" onclick="LiveView._setTab('stats')">${I18n.t('livesim.tab.stats')}</button>
                <button class="lv-tab" data-t="clients" onclick="LiveView._setTab('clients')">${I18n.t('livesim.tab.clients')}</button>
                ${this.tbl ? `<button class="lv-tab" data-t="table" onclick="LiveView._setTab('table')">${I18n.t('livesim.tab.table')}</button>` : ''}
            </div>
            <div class="lv-body" id="lvBody"></div>
        </div>`;
        this._injectCSS();
        this._boardSig = null; this._bodySig = null;   // force a fresh paint into the new shell
        this._paint();
    },

    _clockLabel() {
        const mins = this.timeline.minutes, c = Math.min(this.s.clock, mins);
        const shown = Math.floor(c);
        if (this.s.phase === 'shootout') return I18n.t('livesim.pens');
        if (this.s.done) return I18n.t('livesim.ft');
        if (shown >= 90 && mins === 90) return "90+" + Math.min(5, Math.max(1, shown - 89)) + "'";
        if (mins > 90 && shown >= 90) return I18n.t('livesim.etPrefix') + shown + "'";   // extra time
        return shown + "'";
    },

    // _tick() calls this ~10x/second, but the visible state changes far less often: the displayed
    // clock only steps once per simulated minute, the feed only on a new event or narration line,
    // and the scoreboard only on a goal. Split the paint into board + body, each guarded by a
    // signature of exactly what it renders, so an unchanged frame writes no innerHTML at all —
    // roughly an 85% cut in DOM churn over a full match, and the difference between smooth and
    // janky on a phone.
    _paint() {
        this._paintBoard();
        this._paintBody();
    },
    _paintBoard() {
        const b = document.getElementById('lvBoard'); if (!b) return;
        const st = this.s;
        const clockMin = Math.min(Math.floor(st.clock), this.timeline.minutes);
        const penSig = this.pen ? `|p${this.pen.i}-${this.pen.h}-${this.pen.a}` : '';
        const keySig = (this.keys || []).map(k => k.minute + k.type + (k.assist || '')).join(',');
        const sig = `${clockMin}|${this.score.home}|${this.score.away}|${st.speed}|${st.paused}|${st.done}|${st.phase}${penSig}|${keySig}`;
        if (sig === this._boardSig) return;
        this._boardSig = sig;
        const m = this.match;
        const speedBtn = (v, lbl) => `<button class="lv-sp ${!st.paused && st.speed === v ? 'on' : ''}" onclick="LiveView.setSpeed(${v})">${lbl}</button>`;
        let ctrl, banner = '';
        if (st.done) {
            const won = this._matchWon(m);
            const decided = m.pens ? I18n.t('livesim.pensScore', { score: League.penFixPair(m.pens.h != null ? m.pens.h : m.pens.a, m.pens.h != null ? m.pens.a : m.pens.b).join('–') }) : m.et ? I18n.t('livesim.afterET') : '';
            banner = `<div class="lv-ftbanner">${won ? '🏆 ' : ''}${I18n.t('livesim.fullTime')}${decided ? ` · <span style="color:var(--danger-text)">${decided}</span>` : ''}</div>`;
            ctrl = `<div class="lv-ctrl"><button class="btn btn--primary" style="flex:1" onclick="LiveView._done()">${I18n.t('livesim.leave')}</button></div>`;
        } else if (st.phase === 'shootout') {
            ctrl = '';   // the shootout plays itself out — no controls
        } else {
            ctrl = `<div class="lv-ctrl">
                <button class="lv-sp ${st.paused ? 'on' : ''}" onclick="LiveView.togglePause()"><i class="ti ti-player-pause"></i></button>
                ${speedBtn(1, '1×')}${speedBtn(2, '2×')}${speedBtn(4, '4×')}
                <button class="lv-sp" onclick="LiveView.skip()">${I18n.t('livesim.result')} ⏭</button>
            </div>`;
        }
        b.innerHTML = `
            <div class="lv-comp">${UI.esc(Attend._compTitle(m))}</div>
            <div class="lv-score">
                <span class="lv-team">${UI.esc(m.homeName)}</span>
                <span class="lv-nums">${this.score.home}<span class="lv-colon">:</span>${this.score.away}</span>
                <span class="lv-team lv-team--a">${UI.esc(m.awayName)}</span>
            </div>
            ${this._keysStrip()}
            <div class="lv-clock">${this._clockLabel()}</div>
            ${this.pen ? this._penHTML() : ''}${banner}${ctrl}`;
    },
    // ---------- key moments ----------
    // Spot kicks are drawn as the goal frame (the woodwork) with what happened inside it. Green when it
    // went your client's way, red when it did not:
    //   scored       your taker scored                     green frame, the ball
    //   missed       your taker missed the target          red frame, a red cross
    //   saved        your taker's kick was saved           red frame, the keeper's gloves
    //   keeperSaved  your keeper saved one                 green frame, green gloves
    //   conceded     your keeper was beaten from the spot  red frame, red gloves
    //   goal         a penalty goal nobody of yours took   the frame in plain text colour, the ball
    PK_GLOVE: 'M4 7.2V3.6a1 1 0 0 1 2 0v3.2h.6V2.4a1 1 0 0 1 2 0v4.4h.6V3a1 1 0 0 1 2 0v4.2h.6V5a1 1 0 0 1 2 0v5.4C13.8 13 11.8 15 9.3 15H8.4c-1.8 0-3.4-1-4.2-2.6L2.4 9.1a1 1 0 0 1 1.7-1z',
    PK_KINDS: {
        scored: { tone: 'good', emoji: '⚽' }, goal: { tone: 'plain', emoji: '⚽' },
        missed: { tone: 'bad', glyph: 'cross' }, saved: { tone: 'bad', emoji: '🧤' },
        keeperSaved: { tone: 'good', glyph: 'glove' }, conceded: { tone: 'bad', glyph: 'glove' },
    },
    pkIcon(kind) {
        const k = this.PK_KINDS[kind] || this.PK_KINDS.goal;
        const glyph = k.glyph === 'cross' ? '<path d="M9 7.5l6 6M15 7.5l-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
            : k.glyph === 'glove' ? `<path transform="translate(6.6 5.2) scale(.68)" fill="currentColor" d="${this.PK_GLOVE}"/>` : '';
        const label = UI.esc(I18n.t('livesim.pk.' + kind));
        return `<span class="lv-pk lv-pk--${k.tone}" role="img" aria-label="${label}" title="${label}">`
            + `<svg viewBox="0 0 24 18" aria-hidden="true"><path d="M2.5 17V2.5h19V17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>${glyph}</svg>`
            + (k.emoji ? `<span class="lv-pk-in">${k.emoji}</span>` : '') + '</span>';
    },
    // the icon for one outcome in a feed entry, or null when it is not a spot kick
    _pkFor(e, x) {
        if (e.kind !== 'penalty' || !x.player) return null;
        if (x.tag === 'GOAL') return this.pkIcon('scored');
        if (x.tag === 'PENMISS') return this.pkIcon('missed');
        if (x.tag === 'PENSAVE') return this.pkIcon('saved');
        return null;
    },
    _keyLine(k, withTeam) {
        const nm = k.name ? `<span class="lv-kname">${UI.esc(k.name)}</span> ` : '';
        let body;
        if (k.type === 'goal') body = `${nm}${k.pen ? this.pkIcon(k.name ? 'scored' : 'goal') : '⚽'}${k.assist ? ` <span class="lv-kast">(${UI.esc(k.assist)} <span class="lv-apill">A</span>)</span>` : ''}`;
        else if (k.type === 'og') body = `${nm}⚽ <span class="lv-kpen">${I18n.t('livesim.ogShort')}</span>`;
        else if (k.type === 'penmiss') body = `${nm}${this.pkIcon('missed')}`;
        else if (k.type === 'pensaved') body = `${nm}${this.pkIcon('saved')}`;
        else if (k.type === 'pensave') body = `${nm}${this.pkIcon('keeperSaved')}`;
        else if (k.type === 'penconc') body = `${nm}${this.pkIcon('conceded')}`;
        else body = `<span class="lv-subarr ${k.subOn ? 'lv-subarr--on' : 'lv-subarr--off'}">${k.subOn ? '▲' : '▼'}</span> ${nm}`;
        const team = withTeam ? ` <span class="lv-kteam">· ${UI.esc(k.side === 'home' ? this.match.homeName : this.match.awayName)}</span>` : '';
        return `<span class="lv-kmin">${k.minute}'</span> ${body}${team}`;
    },
    // under the score: each side's goals (with your scorer and assistant), and the spot kicks your clients
    // missed or saved, as they happen; it stays for the rest of the match and in the report
    _keysStrip() {
        const ks = (this.keys || []).filter(k => k.type !== 'sub');
        if (!ks.length) return '';
        const col = side => ks.filter(k => k.side === side).map(k => `<div class="lv-kline">${this._keyLine(k)}</div>`).join('');
        return `<div class="lv-keys"><div class="lv-keycol">${col('home')}</div><div class="lv-keycol lv-keycol--a">${col('away')}</div></div>`;
    },
    // the report's first tab: every key moment, substitutions of your clients included
    _keysHTML() {
        if (!this.keys.length) return `<p class="lv-empty">${I18n.t('livesim.noKeyEvents')}</p>`;
        return `<p class="lv-benchnote" style="margin:0 0 8px">${I18n.t(this.match.report && this.match.report.watched ? 'livesim.reportWatched' : 'livesim.reportMissed')}</p>` + this.keys.map(k =>
            `<div class="lv-ev"><div class="lv-evbody" style="font-size:var(--fs-sm);color:var(--text-secondary)">${this._keyLine(k, true)}</div></div>`).join('');
    },
    // the shootout strip: a row of markers per side (⚽ scored, ✗ missed, ○ still to come) and a tally
    _penHTML() {
        const m = this.match, pen = this.pen;
        const marks = side => pen.kicks.filter(k => k.side === side)
            .map(k => `<span class="lv-penmk">${k.revealed ? (k.scored ? '⚽' : '❌') : '○'}</span>`).join('');
        const row = (name, side, tot) => `<div class="lv-penrow"><span class="lv-penteam">${UI.esc(name)}</span><span class="lv-penmks">${marks(side)}</span><span class="lv-pentot">${tot}</span></div>`;
        return `<div class="lv-pens"><div class="lv-penttl">${I18n.t('livesim.penaltyShootout')}</div>${row(m.homeName, 'home', pen.h)}${row(m.awayName, 'away', pen.a)}</div>`;
    },
    _paintBody() {
        document.querySelectorAll('.lv-tab').forEach(el => el.classList.toggle('on', el.dataset.t === this.tab));
        const body = document.getElementById('lvBody'); if (!body) return;
        const st = this.s, top = this.feed[0];
        const clockMin = Math.min(Math.floor(st.clock), this.timeline.minutes);
        // the feed only depends on which events have shown; the stats/clients tabs ease with the clock
        const sig = this.tab === 'feed'
            ? `feed|${st.revealed}|${st.done}|${this.feed.length}|${top ? top._shown : 0}`
            : `${this.tab}|${clockMin}|${st.revealed}|${st.done}|${this.score.home}-${this.score.away}`;
        if (sig === this._bodySig) return;
        this._bodySig = sig;
        body.innerHTML = this.tab === 'stats' ? this._statsHTML() : this.tab === 'clients' ? this._clientsHTML() : this.tab === 'keys' ? this._keysHTML()
            : this.tab === 'table' && this.tbl ? this._tableHTML() : this._feedHTML();
    },

    _feedHTML() {
        if (!this.feed.length) return `<p class="lv-empty">${I18n.t('livesim.kickoff')}</p>`;
        return this.feed.map(e => {
            // a spot kick nobody of yours took, faced by your keeper: it is his moment, so he heads it
            const pkKeeper = e.kind === 'penalty' && !e.client ? (e.keeperSave || e.beatenKeeper || null) : null;
            const client = e.client || pkKeeper || (e.kind === 'chain' && e.chain && e.chain.pieces[0].player);
            const accent = client ? ' lv-ev--client' : e.kind === 'elsewhere' ? ' lv-ev--else' : '';
            const all = e.lines || [];
            const shown = e._shown != null ? e._shown : all.length;
            // the outcome symbol (goal/card) only appears once the move has fully played out
            const pills = (e.events || []).filter(x => x.player).map(x => this._pkFor(e, x) || `<span class="lv-tagpill">${this.tagSym(x.tag)}</span>`);
            if (pkKeeper) pills.push(this.pkIcon(e.keeperSave ? 'keeperSaved' : 'conceded'));
            const tags = shown >= all.length ? pills.join('') : '';
            const lines = all.slice(0, shown).map(l => `<div class="lv-line">${UI.esc(l)}</div>`).join('');
            // a substitution: ▲ on (green), ▼ off (red) beside his name
            const subIcon = e.kind === 'sub' ? `<span class="lv-subarr ${e.subOn ? 'lv-subarr--on' : 'lv-subarr--off'}">${e.subOn ? '▲' : '▼'}</span> ` : '';
            return `<div class="lv-ev${accent}"><div class="lv-min">${e.minute}'</div><div class="lv-evbody">${client ? `<div class="lv-evname">${subIcon}${UI.esc(client.name)} ${tags}</div>` : ''}${lines}</div></div>`;
        }).join('');
    },

    _statsHTML() {
        const p = this.s.clock / this.timeline.minutes, F = this.finalStats;
        // corners are the real revealed count; cards come from the landed client tallies
        const cor = this.corners;
        const yr = { home: { y: 0, r: 0 }, away: { y: 0, r: 0 } };
        for (const c of this.match.clients) { const t = this.tally[c.playerId]; if (t) { yr[c.side].y += t.y; yr[c.side].r += t.r; } }
        const possH = this.possAt(F.possession.home, p);
        const row = (label, h, a) => `<div class="lv-strow"><span class="lv-stv">${h}</span><span class="lv-stl">${label}</span><span class="lv-stv">${a}</span></div>`;
        const bar = `<div class="lv-possbar"><div class="lv-possfill" style="width:${possH}%"></div></div>`;
        return `<div class="lv-stats">
            ${row(I18n.t('livesim.stat.possession'), possH + '%', (100 - possH) + '%')}${bar}
            ${row(I18n.t('livesim.stat.shots'), this.statAt(F.shots.home, p), this.statAt(F.shots.away, p))}
            ${row(I18n.t('livesim.stat.onTarget'), this.statAt(F.sot.home, p), this.statAt(F.sot.away, p))}
            ${row(I18n.t('livesim.stat.corners'), cor.home, cor.away)}
            ${row(I18n.t('livesim.stat.fouls'), this.statAt(F.fouls.home, p), this.statAt(F.fouls.away, p))}
            ${row('🟨', yr.home.y, yr.away.y)}
            ${row('🟥', yr.home.r, yr.away.r)}
        </div>`;
    },

    // ---------- the live table (a title decider) ----------
    // The whole final matchday kicks off at once (Attend._assignSchedule), so a title decider shows the
    // table as it stands minute by minute: the table before the round (the window's snapshot) plus every
    // game of the round at the current minute. This game counts with its live score; the others have only
    // a final score, so their goals get minutes here, drawn from the final's id with a generator of their
    // own (never Rng: the game's own random numbers stay untouched) so they fall the same way every time.
    // The contenders' other games show above the table and score in the ticker. At full time the table is
    // the real one (League.sortedTable). A match report shows it too, once the round is out.
    _initTable(m) {
        this.tbl = null;
        if (!m || m.kind !== 'title-decider' || typeof Attend === 'undefined') return;
        if (this.reportMode && Attend.leagueRoundHidden(m.compId)) return;   // a report never gives the round away
        const div = m.compId, snap = Attend.leagueSnapshot(div), L = GameState.league || {};
        const sched = L.schedule && L.schedule[div], res = L.results && L.results[div];
        if (!snap || !snap.length || !sched || !sched.length || !res) return;
        const md = sched.length - 1, rec = res[md];
        if (!rec || !sched[md].some(([h, a]) => h === m.homeId && a === m.awayId)) return;
        const lead = Math.max(...snap.map(r => r.Pts));
        const contenders = new Set(m.contenders || snap.filter(r => r.Pts + 3 >= lead).map(r => r.clubId));
        let x = this._seedOf(m.id + '|table') || 1;
        const rnd = () => { x = (x + 0x6D2B79F5) | 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };   // mulberry32
        const games = sched[md].map(([h, a], i) => {
            const sc = rec[i] || [0, 0], mine = h === m.homeId && a === m.awayId, goals = [];
            if (!mine) {
                for (let k = 0; k < sc[0]; k++) goals.push({ side: 'h', min: 1 + Math.floor(rnd() * 90) });
                for (let k = 0; k < sc[1]; k++) goals.push({ side: 'a', min: 1 + Math.floor(rnd() * 90) });
                goals.sort((p, q) => p.min - q.min);
            }
            return { h, a, hg: sc[0], ag: sc[1], mine, goals, told: 0, race: contenders.has(h) || contenders.has(a) };
        });
        this.tbl = { div, snap, games, contenders, start: snap.map(r => r.clubId) };
    },
    // a game of the round as it stands at `clock`: [home goals, away goals]
    _gameScore(g, clock, done) {
        if (g.mine) return this.match.homeId === g.h ? [this.score.home, this.score.away] : [this.score.away, this.score.home];
        if (done) return [g.hg, g.ag];
        let h = 0, a = 0;
        g.goals.forEach(x => { if (x.min <= clock) { if (x.side === 'h') h++; else a++; } });
        return [h, a];
    },
    // the table at `clock`: before kick-off the snapshot; from then on every game counts as it stands
    _liveRows(clock, done) {
        const T = this.tbl, by = {};
        T.snap.forEach((r, i) => { by[r.clubId] = { clubId: r.clubId, P: r.P || 0, GF: r.GF || 0, GA: r.GA || 0, Pts: r.Pts || 0, was: i }; });
        if (done || clock > 0) T.games.forEach(g => {
            const H = by[g.h], A = by[g.a]; if (!H || !A) return;
            const [hg, ag] = this._gameScore(g, clock, done);
            H.P++; A.P++; H.GF += hg; H.GA += ag; A.GF += ag; A.GA += hg;
            if (hg > ag) H.Pts += 3; else if (ag > hg) A.Pts += 3; else { H.Pts++; A.Pts++; }
        });
        return Object.values(by).sort((p, q) => q.Pts - p.Pts || (q.GF - q.GA) - (p.GF - p.GA) || q.GF - p.GF || p.was - q.was);
    },
    // goals in the contenders' other games reach the ticker as their minute comes (all of them: skip)
    _elsewhereTick(all) {
        const T = this.tbl; if (!T || this.reportMode) return false;
        const clock = all ? Infinity : Math.floor(this.s.clock);
        let added = false;
        T.games.forEach(g => {
            if (g.mine || !g.race) return;
            while (g.told < g.goals.length && g.goals[g.told].min <= clock) {
                const goal = g.goals[g.told++], upTo = g.goals.slice(0, g.told);
                const h = upTo.filter(y => y.side === 'h').length, a = upTo.length - h;
                this.feed.unshift({ kind: 'elsewhere', minute: goal.min, _shown: 1,
                    lines: [I18n.t('livesim.table.goalElsewhere', { home: this._tname(g.h), away: this._tname(g.a), score: h + '–' + a })] });
                added = true;
            }
        });
        return added;
    },
    _tname(id) { return (typeof UI !== 'undefined' && UI.clubShort) ? UI.clubShort(id) : ((Clubs.getClubById(id) || {}).name || id); },
    _tableHTML() {
        const T = this.tbl, done = !!this.s.done, clock = Math.min(this.s.clock, this.timeline.minutes);
        const rows = done ? League.sortedTable(T.div).map(r => Object.assign({}, r, { was: T.start.indexOf(r.clubId) })) : this._liveRows(clock, false);
        const mine = new Set([this.match.homeId, this.match.awayId]);
        const champ = done && rows.length ? rows[0].clubId : null;
        const body = rows.map((r, i) => {
            const c = Clubs.getClubById(r.clubId), mv = r.was >= 0 ? r.was - i : 0, gd = r.GF - r.GA;
            const arrow = mv > 0 ? `<span class="lv-tmv lv-tmv--up">▲${mv}</span>` : mv < 0 ? `<span class="lv-tmv lv-tmv--down">▼${-mv}</span>` : '';
            return `<tr class="${mine.has(r.clubId) ? 'lv-trow--mine' : ''}"><td>${i + 1}</td>
                <td class="club-cell">${UI.crest(c)}${UI.esc(this._tname(r.clubId))}${champ === r.clubId ? ' 🏆' : ''}</td><td class="lv-tmvc">${arrow}</td>
                <td class="num">${r.P}</td><td class="num">${gd > 0 ? '+' : ''}${gd}</td><td class="num" style="color:var(--text)">${r.Pts}</td></tr>`;
        }).join('');
        const race = T.games.filter(g => !g.mine && g.race).map(g => {
            const [h, a] = this._gameScore(g, clock, done);
            return `<div class="lv-elserow"><span class="lv-elseh">${UI.esc(this._tname(g.h))}</span><b>${h}–${a}</b><span class="lv-elsea">${UI.esc(this._tname(g.a))}</span></div>`;
        }).join('');
        return `<div class="lv-tblhead"><span>${I18n.t(done ? 'livesim.table.final' : 'livesim.table.live')}</span>${done ? '' : `<span class="lv-tblmin">${Math.floor(clock)}'</span>`}</div>
            ${race ? `<div class="lv-else"><div class="lv-elsettl">${I18n.t('livesim.table.race')}</div>${race}</div>` : ''}
            <table class="standings lv-tbl"><thead><tr><th>#</th><th>${I18n.t('nego.club')}</th><th></th><th class="num">P</th><th class="num">GD</th><th class="num">Pts</th></tr></thead><tbody>${body}</tbody></table>`;
    },

    // the Clients tab lists by position, goalkeeper first, the forward line last
    POS_ORDER: ['GK', 'LB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'ST', 'RW'],
    _clientsHTML() {
        const clock = this.s.clock, done = !!this.s.done, total = this.timeline.minutes, subs = this.timeline.subs || {};
        // the call-up order: each team (home first), its starters before its subs, each by position
        const ord = c => { const i = this.POS_ORDER.indexOf(c.position); return i < 0 ? 99 : i; };
        const side = c => c.side === 'home' ? 0 : 1, sub = c => c.started === false ? 1 : 0;
        const list = this.match.clients.slice().sort((a, b) => side(a) - side(b) || sub(a) - sub(b) || ord(a) - ord(b));
        const played = list.filter(c => c.played);
        const benched = list.filter(c => !c.played);
        const chip = (cls, html) => `<span class="lv-mins lv-mins--${cls}">${html}</span>`;
        const benchCard = c => `<div class="lv-cl lv-cl--bench"><div class="lv-clhead"><span class="lv-clname">${UI.esc(c.name)} ${chip('wait', I18n.t('livesim.onBench'))}</span></div>
                <div class="lv-clsub">${UI.esc(c.position)} · ${UI.esc(c.side === 'home' ? this.match.homeName : this.match.awayName)}</div></div>`;
        const card = c => {
            const w = subs[c.playerId] || {};
            if (w.on != null && clock < w.on && !done) return benchCard(c);   // still waiting to come on
            const gone = w.off != null && (done || clock >= w.off);
            // the minute he came on (▲) or went off (▼); the whole match reads plain "90'" at the end
            const mins = w.on != null ? chip('on', `<span class="lv-subarr">▲</span>${w.on}'`)
                : gone ? chip('off', `<span class="lv-subarr">▼</span>${w.off}'`)
                : done ? chip('full', `${total}'`) : '';
            // his rating builds over HIS minutes on the pitch, and stops where he left it
            const from = w.on != null ? w.on : 0, to = w.off != null ? w.off : total;
            const p = done ? 1 : Math.max(0, Math.min(1, (Math.min(clock, to) - from) / Math.max(1, to - from)));
            const t = this.tally[c.playerId] || { g: 0, a: 0, y: 0, r: 0, shots: 0, saves: 0, tackles: 0 };
            const r = this.ratingAt(c.rating, p);
            const rc = r >= 7 ? 'var(--state-good)' : r < 6.5 ? 'var(--state-bad)' : 'var(--text-secondary)';
            const badge = c.side === 'home' ? this.match.homeName : this.match.awayName;
            const line = [t.g ? `${t.g} ⚽` : '', t.a ? `${t.a} A` : '',
                t.shots ? `${t.shots} ${I18n.t('livesim.shotsShort')}` : '',
                t.saves ? `${t.saves} ${I18n.t('livesim.savesShort')}` : '',
                t.tackles ? `${t.tackles} ${I18n.t('livesim.tacklesShort')}` : '',
                t.y ? `🟨` : '', t.r ? `🟥` : ''].filter(Boolean).join(' · ') || I18n.t('livesim.noStatsYet');
            return `<div class="lv-cl${gone ? ' lv-cl--bench' : ''}"><div class="lv-clhead"><span class="lv-clname">${UI.esc(c.name)} ${mins}</span><span class="lv-clrate" style="color:${rc}">${r.toFixed(1)}</span></div>
                <div class="lv-clsub">${UI.esc(c.position)} · ${UI.esc(badge)}${c.squadRole === 'key' ? ' · ' + I18n.t('livesim.star') : ''}</div>
                <div class="lv-clstat">${line}</div></div>`;
        };
        let html = played.map(card).join('');
        // A client who did not play: injured or suspended reads as out from kick-off; anyone else sits on the
        // bench (he might still have come on, as far as you know) until full time says he did not feature
        const why = c => c.out ? I18n.t('livesim.why.' + c.out) : '';
        if (!done) {
            html += benched.filter(c => !c.out).map(benchCard).join('');
            html += benched.filter(c => c.out).map(c => `<div class="lv-benchnote">${I18n.t('livesim.isOut', { name: UI.esc(c.name), why: why(c) })}</div>`).join('');
        } else {
            const plain = benched.filter(c => !c.out);
            if (plain.length) html += `<div class="lv-benchnote">${I18n.t('livesim.didNotFeature', { names: plain.map(c => UI.esc(c.name)).join(', ') })}</div>`;
            html += benched.filter(c => c.out).map(c => `<div class="lv-benchnote">${I18n.t('livesim.didNotFeatureWhy', { name: UI.esc(c.name), why: why(c) })}</div>`).join('');
        }
        return `<div class="lv-clients">${html || `<p class="lv-empty">${I18n.t('livesim.noClientsPitch')}</p>`}</div>`;
    },

    _inviterId() { const c = this.match.clients.find(x => x.side === 'home'); return c ? this.match.homeId : this.match.awayId; },
    // Did the inviter's club actually achieve the prize? For a last-day TITLE decider, winning the
    // match isn't enough — a rival may also have won, so read the finished table (the title is theirs
    // only if they end up 1st). Cup / European / play-off finals: winning the match wins the trophy.
    _matchWon(m) {
        const inviterId = this._inviterId();
        if (m.kind === 'title-decider' && typeof League !== 'undefined' && GameState.league && GameState.league.tables && GameState.league.tables[m.compId]) {
            const table = League.sortedTable(m.compId);
            return !!(table.length && table[0].clubId === inviterId);
        }
        return m.winner === inviterId;
    },
    // won the match, but a rival's parallel result meant it still wasn't enough for the title
    _titleMissed(m) { return m.kind === 'title-decider' && m.winner === this._inviterId() && !this._matchWon(m); },

    _injectCSS() {
        if (document.getElementById('lvCSS')) return;
        const css = `
        .lv-wrap{position:fixed;inset:0;background:var(--bg);display:flex;flex-direction:column;z-index:60;overflow:hidden}
        .lv-board{padding:calc(env(safe-area-inset-top,0) + 16px) 16px 14px;background:var(--surface);border-bottom:1px solid var(--line);text-align:center}
        .lv-comp{font-size:var(--fs-xs);color:var(--text-dim);text-transform:uppercase;letter-spacing:var(--tracking-caps);margin-bottom:8px}
        .lv-score{display:flex;align-items:center;justify-content:center;gap:10px}
        .lv-team{flex:1;font-size:var(--fs-sm);color:var(--text-secondary);text-align:right;line-height:1.2}
        .lv-team--a{text-align:left}
        .lv-nums{font-size:34px;font-weight:var(--weight-semibold);color:var(--text-bright);font-variant-numeric:tabular-nums;white-space:nowrap}
        .lv-goal .lv-nums{animation:lvGoal .4s ease-in-out 0s 5}
        @keyframes lvGoal{0%,100%{color:var(--text-bright);transform:scale(1)}50%{color:var(--accent);transform:scale(1.18)}}
        .lv-colon{margin:0 4px;color:var(--text-dim)}
        .lv-clock{margin-top:6px;font-size:var(--fs-sm);color:var(--accent);font-variant-numeric:tabular-nums}
        .lv-keys{display:flex;gap:14px;margin:8px auto 0;max-width:520px;font-size:var(--fs-xs);color:var(--text-secondary);line-height:1.55}
        .lv-keycol{flex:1;text-align:right;min-width:0}
        .lv-keycol--a{text-align:left}
        .lv-kline{overflow-wrap:anywhere}
        .lv-kmin{color:var(--text-dim);font-variant-numeric:tabular-nums}
        .lv-kname{color:var(--text-bright)}
        .lv-kast{color:var(--text-dim)}
        .lv-kpen{color:var(--text-dim);font-size:10px}
        .lv-kteam{color:var(--text-dim);font-size:var(--fs-xs)}
        .lv-apill{display:inline-block;background:var(--accent-tint);color:var(--accent-text);border:1px solid var(--accent-border);border-radius:var(--radius-xs);padding:0 4px;font-size:9px;font-weight:var(--weight-semibold);line-height:1.4}
        .lv-pk{position:relative;display:inline-block;width:24px;height:18px;border-radius:4px;vertical-align:-4px;margin-left:4px;color:var(--text-secondary)}
        .lv-pk svg{position:absolute;left:0;top:0;width:100%;height:100%}
        .lv-pk-in{position:absolute;left:0;right:0;top:4px;bottom:0;display:flex;align-items:center;justify-content:center;font-size:10px;line-height:1}
        .lv-pk--good{color:var(--state-good);background:var(--move-up-tint)}
        .lv-pk--bad{color:var(--state-bad);background:var(--move-down-tint)}
        .lv-ftbanner{margin-top:8px;font-size:var(--fs-sm);color:var(--text-bright);font-weight:var(--weight-semibold)}
        .lv-pens{margin:10px auto 2px;max-width:340px;background:var(--surface-raised);border:1px solid var(--line);border-radius:var(--radius-sm);padding:8px 10px}
        .lv-penttl{font-size:var(--fs-xs);color:var(--text-dim);text-transform:uppercase;letter-spacing:var(--tracking-caps);margin-bottom:6px}
        .lv-penrow{display:flex;align-items:center;gap:8px;padding:2px 0}
        .lv-penteam{flex:none;width:84px;text-align:left;font-size:var(--fs-xs);color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .lv-penmks{flex:1;display:flex;flex-wrap:wrap;gap:3px;font-size:var(--fs-md);line-height:1}
        .lv-penmk{opacity:.9}
        .lv-pentot{flex:none;min-width:18px;text-align:right;font-weight:var(--weight-semibold);color:var(--text-bright);font-variant-numeric:tabular-nums}
        .lv-ctrl{display:flex;gap:6px;justify-content:center;margin-top:12px}
        .lv-sp{background:var(--surface-raised);border:1px solid var(--line);color:var(--text-secondary);border-radius:var(--radius-sm);padding:6px 10px;font-size:var(--fs-xs);cursor:pointer}
        .lv-sp.on{background:var(--accent-tint);border-color:var(--accent-border);color:var(--accent-text)}
        .lv-tabs{display:flex;border-bottom:1px solid var(--line);background:var(--surface)}
        .lv-tab{flex:1;background:none;border:none;color:var(--text-dim);padding:11px 0;font-size:var(--fs-sm);cursor:pointer;border-bottom:2px solid transparent}
        .lv-tab.on{color:var(--accent);border-bottom-color:var(--accent)}
        .lv-body{flex:1;overflow-y:auto;padding:12px 14px calc(env(safe-area-inset-bottom,0) + 16px)}
        .lv-empty{color:var(--text-dim);text-align:center;padding:24px 0}
        .lv-ev{display:flex;gap:10px;padding:9px 0;border-bottom:1px solid var(--line-faint)}
        .lv-ev--client{background:var(--accent-tint);margin:0 -14px;padding:9px 14px;border-radius:var(--radius-sm);border-bottom:none}
        .lv-min{color:var(--text-dim);font-size:var(--fs-xs);font-variant-numeric:tabular-nums;min-width:26px;padding-top:2px}
        .lv-evbody{flex:1}
        .lv-evname{color:var(--accent-text);font-weight:var(--weight-semibold);font-size:var(--fs-sm);margin-bottom:2px}
        .lv-tagpill{background:var(--accent-fill);color:var(--accent-ink);border-radius:var(--radius-xs);padding:0 5px;font-size:10px;margin-left:4px}
        .lv-line{color:var(--text-secondary);font-size:var(--fs-sm);line-height:1.5}
        .lv-stats{max-width:460px;margin:0 auto}
        .lv-strow{display:flex;align-items:center;justify-content:space-between;padding:10px 0}
        .lv-stl{color:var(--text-dim);font-size:var(--fs-xs);text-transform:uppercase;letter-spacing:var(--tracking-caps)}
        .lv-stv{color:var(--text-bright);font-size:var(--fs-md);font-variant-numeric:tabular-nums;min-width:44px;text-align:center}
        .lv-possbar{height:6px;border-radius:3px;background:var(--surface-raised);overflow:hidden;margin:-4px 0 4px}
        .lv-possfill{height:100%;background:var(--accent);transition:width .4s ease}
        .lv-tblhead{display:flex;justify-content:space-between;align-items:baseline;color:var(--text-bright);font-weight:var(--weight-semibold);margin:2px 0 10px}
        .lv-tblmin{color:var(--accent-text);font-variant-numeric:tabular-nums;font-size:var(--fs-sm)}
        .lv-else{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius-md);padding:8px 12px;margin-bottom:12px}
        .lv-elsettl{color:var(--text-dim);font-size:var(--fs-xs);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px}
        .lv-elserow{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center;padding:3px 0;font-size:var(--fs-sm);color:var(--text-secondary)}
        .lv-elserow b{color:var(--text-bright);font-variant-numeric:tabular-nums;min-width:34px;text-align:center}
        .lv-elseh{text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .lv-elsea{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .lv-tbl td{padding:7px 6px}
        .lv-tbl td.club-cell{gap:8px}
        .lv-trow--mine td{background:var(--accent-tint)}
        .lv-tmvc{width:28px;padding-left:0!important;padding-right:0!important}
        .lv-tmv{font-size:10px;font-weight:var(--weight-semibold);white-space:nowrap}
        .lv-tmv--up{color:var(--state-good)}
        .lv-tmv--down{color:var(--state-bad)}
        .lv-ev--else .lv-line{color:var(--text-dim);font-style:italic}
        .lv-cl{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius-md);padding:12px 14px;margin-bottom:10px}
        .lv-clhead{display:flex;justify-content:space-between;align-items:baseline}
        .lv-clname{font-weight:var(--weight-semibold);color:var(--text-bright)}
        .lv-clrate{font-size:var(--fs-lg);font-variant-numeric:tabular-nums}
        .lv-clsub{color:var(--text-dim);font-size:var(--fs-xs);margin-top:2px}
        .lv-clstat{color:var(--text-secondary);font-size:var(--fs-sm);margin-top:6px}
        .lv-benchnote{color:var(--text-dim);font-size:var(--fs-xs);font-style:italic;margin-top:6px}
        .lv-cl--bench{opacity:.62}
        .lv-mins{display:inline-flex;align-items:center;gap:3px;font-size:var(--fs-xs);font-weight:var(--weight-semibold);padding:1px 6px;border-radius:5px;font-variant-numeric:tabular-nums;white-space:nowrap;margin-left:4px;vertical-align:1px}
        .lv-mins--full,.lv-mins--wait{color:var(--text-secondary);background:var(--surface-raised)}
        .lv-mins--on{color:var(--state-good);background:var(--move-up-tint)}
        .lv-mins--off{color:var(--state-bad);background:var(--move-down-tint)}
        .lv-subarr{font-size:10px}
        .lv-subarr--on{color:var(--state-good)}
        .lv-subarr--off{color:var(--state-bad)}
        .lv-ft{align-items:center;justify-content:center}
        .lv-ftcard{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius-lg);padding:28px 24px;max-width:400px;width:88%;text-align:center}
        .lv-fttrophy{font-size:42px;margin-bottom:8px}
        .lv-ftlabel{color:var(--text-dim);font-size:var(--fs-xs);text-transform:uppercase;letter-spacing:var(--tracking-caps)}
        .lv-ftscore{font-size:var(--fs-lg);color:var(--text-bright);font-weight:var(--weight-semibold);margin-top:8px}
        .lv-ftpens{color:var(--danger-text);font-size:var(--fs-sm);margin-top:6px}
        .lv-ftclients{margin-top:16px;text-align:left}
        .lv-ftcl{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line-faint);font-size:var(--fs-sm);color:var(--text-secondary)}`;
        const el = document.createElement('style'); el.id = 'lvCSS'; el.textContent = css; document.head.appendChild(el);
    },
};

// ============================================================
//  Attend overview — the inbox screen listing this week's finals
// ============================================================
// Lists the finals you're invited to, least reputable first. You attend up to three, forward only:
// watching a game reveals it and every earlier one and lets you no longer go back. Everything still
// unseen reveals when you advance the week (Attend.finalizeWindow).
const AttendOverview = {
    render(el) {
        const w = (typeof Attend !== 'undefined') ? Attend.window() : null;
        if (!w || !w.finals.length) { el.innerHTML = `<p class="hint" style="text-align:center;padding:28px 0">${I18n.t('livesim.noFinalsNow')}</p>`; return; }
        const left = Attend.watchesLeft();
        const rows = w.finals.map((m, i) => {
            const revealed = Attend.isRevealed(i), watchable = Attend.isWatchable(i);
            const comp = Attend._compTitle(m);
            const when = (m.day && m.time) ? `${m.day} · ${m.time}` : '';
            let action;
            // a final whose result is out (watched, passed, or clashing with one you're at) opens its match
            // report: no commentary, just the key moments, the stats and your clients
            const report = `<button class="btn btn--ghost btn--sm lv-ov-rep" onclick="AttendOverview.report(${i})"><i class="ti ti-file-text"></i>${I18n.t('livesim.matchReport')}</button>`;
            if (revealed) {
                const note = m.pens ? I18n.t('livesim.pensNote', { score: League.penFixPair(m.pens.h != null ? m.pens.h : m.pens.a, m.pens.h != null ? m.pens.a : m.pens.b).join('–') }) : m.et ? I18n.t('livesim.etNote') : '';
                action = `<div class="lv-ov-res">${m.hg}–${m.ag}<span style="color:var(--danger-text);font-size:var(--fs-xs)">${note}</span></div>${report}`;
            } else if (watchable) {
                action = `<button class="btn btn--primary lv-ov-btn" onclick="AttendOverview.watch(${i})">${I18n.t('livesim.attend')}</button>`;
            } else if (Attend._attendClash(i)) {
                // you're committed to another final that day, so you can't attend this one — just show how
                // it finished (no need to go hunting through the Competitions tab for it)
                const note = m.pens ? I18n.t('livesim.pensNote', { score: League.penFixPair(m.pens.h != null ? m.pens.h : m.pens.a, m.pens.h != null ? m.pens.a : m.pens.b).join('–') }) : m.et ? I18n.t('livesim.etNote') : '';
                action = `<div class="lv-ov-res">${m.hg}–${m.ag}<span style="color:var(--danger-text);font-size:var(--fs-xs)">${note}</span></div><div class="lv-ov-clashnote">${I18n.t('livesim.clashResult')}</div>${report}`;
            } else {
                const reason = Attend.watchBlockReason(i) || I18n.t('livesim.inThePast');
                action = `<div class="lv-ov-locked"><i class="ti ti-lock"></i> ${reason}</div>`;
            }
            return `<div class="lv-ov-card">
                ${when ? `<div class="lv-ov-when">${when}</div>` : ''}
                <div class="lv-ov-fix">${UI.esc(m.homeName)} <span style="color:var(--text-dim)">${I18n.t('livesim.vs')}</span> ${UI.esc(m.awayName)}</div>
                <div class="lv-ov-comp">${UI.esc(comp)}</div>
                ${action}</div>`;
        }).join('');
        this._injectOverviewCSS();
        el.innerHTML = `<p class="hint" style="margin-bottom:var(--space-4)">${I18n.t('livesim.overviewIntro', { n: w.finals.length, left })}</p>${rows}`;
    },
    watch(i) {
        const w = (typeof Attend !== 'undefined') ? Attend.window() : null;
        if (!w || !Attend.isWatchable(i) || typeof LiveView === 'undefined') return;
        const m = w.finals[i];
        const start = function () {
            LiveView.show(m, function () {
                Attend.watch(i); GameState.save();
                // rebuild the shell and land back on the overview, then open the chats this final held
                // back (now he can talk about it). Only once the overview is drawn: drawn after them, it
                // would cover the chat, and "Back to your messages" had nothing paused to go back to.
                Router.go('attendfinals', function () {
                    if (typeof Home !== 'undefined' && Home.momentsAfterFinal) Home.momentsAfterFinal();
                });
            });
        };
        // a word with your man in the dressing room first (calm him, fire him up, or promise a
        // win bonus) — pure relationship play, the banked result is untouched
        const feat = (typeof Dialogue !== 'undefined') ? Dialogue.featuredClient(m) : null;
        if (feat && typeof DialogueView !== 'undefined') DialogueView.show(Dialogue.buildPrematchScene(feat, m), start);
        else start();
    },
    // a final you can no longer (or did already) attend: its report, then back to this list
    report(i) {
        const w = (typeof Attend !== 'undefined') ? Attend.window() : null;
        if (!w || !w.finals[i] || typeof LiveView === 'undefined') return;
        if (!Attend.isRevealed(i) && !Attend._attendClash(i)) return;   // still to be played: no spoilers
        LiveView.showReport(w.finals[i], function () { GameState.save(); Router.go('attendfinals'); });
        GameState.save();   // a report built just now is kept, so it reads the same next time
    },
    _injectOverviewCSS() {
        if (document.getElementById('lvOvCSS')) return;
        const css = `
        .lv-ov-card{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius-md);padding:12px 14px;margin-bottom:10px}
        .lv-ov-when{color:var(--accent-text);font-size:var(--fs-xs);font-weight:var(--weight-semibold);margin-bottom:3px}
        .lv-ov-fix{color:var(--text-bright);font-weight:var(--weight-semibold);line-height:1.3}
        .lv-ov-comp{color:var(--text-dim);font-size:var(--fs-xs);margin-top:2px;margin-bottom:10px}
        .lv-ov-btn{width:100%;padding:7px 0;font-size:var(--fs-sm)}
        .lv-ov-res{font-variant-numeric:tabular-nums;color:var(--text-bright);font-weight:var(--weight-semibold);font-size:var(--fs-md)}
        .lv-ov-locked{color:var(--text-dim);font-size:var(--fs-xs)}
        .lv-ov-clashnote{color:var(--text-dim);font-size:var(--fs-xs);margin-top:4px}
        .lv-ov-rep{width:auto;margin-top:8px}`;
        const el = document.createElement('style'); el.id = 'lvOvCSS'; el.textContent = css; document.head.appendChild(el);
    },
};
Router.register('attendfinals', { isMain: false, parent: 'inbox', title: () => I18n.t('nego.finalsToAttend'), render(el) { AttendOverview.render(el); } });
