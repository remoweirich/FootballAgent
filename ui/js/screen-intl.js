// ============================================================
//  Competitions > International: Nations Series (Nations League), European Qualifying, the final
//  tournaments, and calendar / hosts / roll of honour. Read-only over GameState.intl
//  (js/internationals.js) — it never creates or advances anything.
// ============================================================
// A trophy (chip, row) as a link to its competition: a club competition opens its history page,
// an international one the competition in Competitions > International (its roll of honour when
// it is not being played). Used wherever a title is shown.
function trophyLink(compId, html) {
    const c = typeof COMPETITIONS !== 'undefined' && COMPETITIONS[compId];
    if (!c) return html;
    if (c.type === 'intl') return `<a href="#leagues" onclick="event.stopPropagation();IntlScreen.openComp('${compId}');return false" style="color:inherit;text-decoration:none">${html}</a>`;
    return `<a href="${Router.link('comphist', compId)}" onclick="event.stopPropagation()" style="color:inherit;text-decoration:none">${html}</a>`;
}
if (typeof window !== 'undefined') window.trophyLink = trophyLink;
const IntlScreen = {
    state: { nlLeague: 'A', qLeague: 1, conf: 'UEFA', pick: {}, view: {} },
    // The tab row: World + the six confederations, shown under generic names (intl.conf.*). WORLD is
    // not a confederation: it holds the World Cup itself, the inter-confederation play-off and the
    // Continental Champions Match; the confederations keep their own competitions and qualifying.
    CONFS: ['WORLD', 'UEFA', 'CONMEBOL', 'CONCACAF', 'CAF', 'AFC', 'OFC'],
    // each confederation's competitions, as its picker lists them (the final tournament first). Where
    // each edition lives, and when it is over: Internationals.EDITIONS (js/intl-editions.js)
    ENTRIES: {
        WORLD: ['INTL_WC', 'INTL_WCPO', 'INTL_FINALISSIMA'],
        UEFA: ['INTL_EURO', 'INTL_NL', 'INTL_QUAL'],
        CONMEBOL: ['INTL_COPA', 'INTL_CMQ'],
        CONCACAF: ['INTL_GOLD', 'INTL_CNL', 'INTL_CCQ'],
        CAF: ['INTL_AFCON', 'INTL_AFCONQ', 'INTL_ANL', 'INTL_CAFQ'],
        AFC: ['INTL_AC', 'INTL_AFCNL', 'INTL_AFCQ'],
        OFC: ['INTL_ONC', 'INTL_ONCQ', 'INTL_OFCQ'],
    },
    // below the competitions in every picker
    PAGES: ['nations', 'calendar', 'honours'],
    confName(c) { return I18n.t('intl.conf.' + c); },
    // the tab label: the long names of the Americas don't fit a phone's tab row
    confTab(c) { return (c === 'CONMEBOL' || c === 'CONCACAF') ? I18n.t('intl.confTab.' + c) : this.confName(c); },
    conf() { return this.CONFS.includes(this.state.conf) ? this.state.conf : 'UEFA'; },
    setConf(c) { this.state.conf = c; if (typeof LeaguesScreen !== 'undefined' && LeaguesScreen.state) LeaguesScreen.state.tab = c; Router.refresh(); },
    tabs() { return this.CONFS.map(c => [c, this.confTab(c)]); },
    defaultTab() { return this.conf(); },
    // a fresh visit follows what is being played again
    resetPicks() { this.state.pick = {}; this.state.view = {}; },
    entryConf(code) { return Object.keys(this.ENTRIES).find(c => this.ENTRIES[c].includes(code)) || null; },

    // ---------------- the competition picker ----------------
    // what the picker shows: your own pick, else the competition being played now (a tournament once
    // it is drawn), else the first one with an edition to show
    pick(conf) {
        const own = this.state.pick[conf];
        if (own && ((this.ENTRIES[conf] || []).includes(own) || this.PAGES.includes(own))) return own;
        return this.autoPick(conf);
    },
    autoPick(conf) {
        const eds = (this.ENTRIES[conf] || []).map(code => [code, Internationals.edition(code)]);
        const live = eds.find(([code, ed]) => ed && !this.isDone(code, ed) && Internationals.editionStarted(code, ed));
        if (live) return live[0];
        const any = eds.find(([, ed]) => ed);
        return any ? any[0] : 'nations';
    },
    setPick(conf, v) { this.state.pick[conf] = v; LeaguesScreen.renderSection(); },
    // over, as far as you may know: a final you are invited to watch keeps it open until you've seen it
    isDone(code, ed) { return Internationals.editionDone(code, ed) && this.winnerShown(code, ed) !== false; },
    // the winner, or false while the final is hidden (Attend)
    winnerShown(code, ed) {
        const final = this._finalOf(code, ed.E);
        if (final && this.hidden(final)) return false;
        return Internationals.editionWinner(code, ed);
    },
    _finalOf(code, E) {
        try {
            switch (code) {
                case 'INTL_WC': case 'INTL_EURO': return E.tour.ko.final;
                case 'INTL_FINALISSIMA': return E.am.finalissima;
                case 'INTL_NL': return E.finals && E.finals.final;
                case 'INTL_COPA': return E.am.copa.tour && E.am.copa.tour.ko.final;
                case 'INTL_GOLD': return E.am.gold.tour && E.am.gold.tour.ko.final;
                case 'INTL_CNL': return E.am.cnl.A.final;
                case 'INTL_AFCON': return E.caf.afq.tour.ko.final;
                case 'INTL_ANL': return E.caf.anl.tour && E.caf.anl.tour.ko.final;
                case 'INTL_AC': return E.ao.ac.tour && E.ao.ac.tour.ko.final;
                case 'INTL_AFCNL': return E.ao.nl.finals && E.ao.nl.finals.final;
                case 'INTL_ONC': return E.ao.onc.tour.ko.final;
            }
        } catch (e) { /* not that far yet */ }
        return null;
    },
    // "European Nations Cup 2028", "Nations Series 2026/27", "South American Qualifying 2030"
    editionName(code, ed) {
        if (!ed) return compName(code);
        const def = Internationals.EDITIONS[code] || {};
        if (def.kind === 'league') return compName(code) + ' ' + GameState.seasonLabelFor(ed.E.year);
        return compName(code) + ' ' + (def.region ? ed.E.year : ed.E.year + 1);
    },
    picker(conf, pick) {
        const opt = (v, label, on) => `<option value="${v}" ${on ? 'selected' : ''}>${label}</option>`;
        const comps = (this.ENTRIES[conf] || []).map(code => {
            const ed = Internationals.edition(code);
            const tag = !ed ? I18n.t('intl.pick.none') : this.isDone(code, ed) ? I18n.t('intl.pick.last') : I18n.t('intl.pick.live');
            return opt(code, `${UI.esc(this.editionName(code, ed))} · ${tag}`, code === pick);
        }).join('');
        const pages = this.PAGES.map(k => opt(k, I18n.t('intl.pick.' + k), k === pick)).join('');
        return `<select class="select-input" style="margin-bottom:var(--space-3)" onchange="IntlScreen.setPick('${conf}', this.value)">${comps}<option disabled>──────────</option>${pages}</select>`;
    },
    historyLink(code) {
        if (!code || !COMPETITIONS[code]) return '';
        return `<p style="margin:0 0 var(--space-3);text-align:right"><a href="${Router.link('comphist', code)}" style="color:var(--info-text);font-size:var(--fs-sm)"><i class="ti ti-history" style="font-size:13px"></i> ${I18n.t('intl.historyLink', { comp: compName(code) })}</a></p>`;
    },
    // open an international competition (a trophy link, a nation's schedule): its confederation, picked
    openComp(compId) {
        const conf = this.entryConf(compId);
        this.state.conf = conf || 'UEFA';
        this.state.pick[this.state.conf] = conf ? compId : 'honours';
        delete this.state.view[compId];
        LeaguesScreen.state.country = 'International';
        LeaguesScreen.state.tab = this.state.conf;
        Router.go('leagues');
    },

    // ---------------- the section under the tab row ----------------
    section() {
        if (typeof Internationals === 'undefined') return '';
        const conf = this.conf();
        if (!GameState.intl) return `<div class="fcard" style="padding:16px"><p class="muted" style="margin:0">${I18n.t('intl.notYet', { season: GameState.seasonLabelFor(INTL_CONFIG.FIRST_SEASON) })}</p></div>` + this.calendar(conf) + this.honours(conf);
        const pick = this.pick(conf);
        const head = this.picker(conf, pick);
        if (pick === 'nations') return head + this.confTeams(conf);
        if (pick === 'calendar') return head + this.calendar(conf);
        if (pick === 'honours') return head + this.honours(conf);
        return head + this.compSection(pick);
    },
    // a competition: [first stage] · [Knockouts / Play-offs / Finals, once drawn] · Stats · Achievements
    // (when the records file has it) · Nations
    FIRST: { INTL_WC: 'groups', INTL_EURO: 'groups', INTL_COPA: 'groups', INTL_GOLD: 'groups', INTL_AFCON: 'groups', INTL_AC: 'groups', INTL_ONC: 'groups',
        INTL_QUAL: 'groups', INTL_AFCONQ: 'groups', INTL_CAFQ: 'groups', INTL_NL: 'leagues', INTL_CNL: 'leagues', INTL_AFCNL: 'leagues', INTL_AFCQ: 'leagues',
        INTL_ANL: 'zones', INTL_CMQ: 'table', INTL_ONCQ: 'table', INTL_CCQ: 'rounds', INTL_OFCQ: 'rounds', INTL_WCPO: 'bracket', INTL_FINALISSIMA: 'match' },
    SECOND: { INTL_QUAL: 'playoffs', INTL_AFCQ: 'playoffs', INTL_ANL: 'finals' },
    viewLabel(k) {
        return { groups: I18n.t('intl.view.groups'), leagues: I18n.t('intl.view.leagues'), zones: I18n.t('intl.view.zones'), table: I18n.t('leagues.tableTab'),
            rounds: I18n.t('intl.view.rounds'), bracket: I18n.t('leagues.bracketTab'), match: I18n.t('intl.view.match'), knockouts: I18n.t('intl.tab.knockouts'),
            playoffs: I18n.t('leagues.playoffs'), finals: I18n.t('intl.anlFinals') }[k] || k;
    },
    // the second tab appears once its first round is drawn
    koOn(code, E) {
        try {
            switch (code) {
                case 'INTL_WC': case 'INTL_EURO': return !!E.tour.ko[E.tour.size === 48 ? 'r32' : 'r16'];
                case 'INTL_NL': return !!E.qf;
                case 'INTL_QUAL': return !!E.po;
                case 'INTL_COPA': return !!(E.am.copa.tour && E.am.copa.tour.ko.qf);
                case 'INTL_GOLD': return !!(E.am.gold.tour && E.am.gold.tour.ko.qf);
                case 'INTL_CNL': return !!(E.am.cnl.A.qf || (E.am.cnl.B && E.am.cnl.B.sf) || (E.am.cnl.C && E.am.cnl.C.sf));
                case 'INTL_AFCON': return !!E.caf.afq.tour.ko.r16;
                case 'INTL_ANL': return !!(E.caf.anl.qualified || E.caf.anl.tour);
                case 'INTL_AC': return !!(E.ao.ac.tour && E.ao.ac.tour.ko.r16);
                case 'INTL_AFCNL': return !!E.ao.nl.qf;
                case 'INTL_AFCQ': return !!E.nl.ranking;
                case 'INTL_ONC': return !!E.ao.onc.tour.ko.sf;
            }
        } catch (e) { /* not drawn */ }
        return false;
    },
    views(code, ed) {
        const v = [['main', this.viewLabel(this.FIRST[code] || 'groups')]];
        if (this.koOn(code, ed.E)) v.push(['ko', this.viewLabel(this.SECOND[code] || 'knockouts')]);
        if (code !== 'INTL_FINALISSIMA') v.push(['stats', I18n.t('leagues.statsTab')]);
        if (typeof LeagueRecords !== 'undefined' && LeagueRecords.has(code)) v.push(['ach', I18n.t('leagues.achTab') + this._countPill(LeagueRecords.counts(code).claimable)]);
        v.push(['nations', I18n.t('intl.tab.teams')]);
        return v;
    },
    _countPill(n) { return n ? ` <span class="pill pill--accent" style="padding:1px 6px">${n}</span>` : ''; },
    // the knockouts once a knockout match is played (or the first stage is over), else the first stage
    _koKeys: new Set(['ko', 'qf', 'sf', 'final', 'finals', 'third', 'r16', 'r32', 'po', 'playoff', 'paths', 'ic']),
    autoView(code, ed, views) {
        if (!views.some(v => v[0] === 'ko')) return 'main';
        const W = Internationals.editionWalk(ed.E), ko = this._koKeys;
        const isKo = path => path.some(k => ko.has(k));
        const koPlayed = W.fx.some(x => isKo(x.path) && x.f.hg != null);
        const mainLeft = W.fx.some(x => !isKo(x.path) && x.f.hg == null);
        return koPlayed || !mainLeft ? 'ko' : 'main';
    },
    setView(code, v) { this.state.view[code] = v; LeaguesScreen.renderSection(); },
    compSection(code) {
        const ed = Internationals.edition(code);
        const head = this.historyLink(code);
        if (!ed) return head + `<p class="hint">${I18n.t('intl.ed.none', { comp: compName(code) })}</p>`;
        const views = this.views(code, ed);
        let v = this.state.view[code];
        if (!views.some(x => x[0] === v)) v = this.autoView(code, ed, views);
        const bar = `<div class="tab-bar" style="margin-bottom:var(--space-3);overflow-x:auto;white-space:nowrap">${views.map(([k, l]) => `<button class="tab ${k === v ? 'is-active' : ''}" onclick="IntlScreen.setView('${code}','${k}')">${l}</button>`).join('')}</div>`;
        // a finished edition from an earlier season: it stays until the next one starts
        const note = this.isDone(code, ed) && v !== 'ach' && ed.year < GameState.seasonStartYear - (GameState.week <= 2 ? 1 : 0)
            ? `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('intl.ed.last', { comp: compName(code) })}</p>` : '';
        let body;
        try {
            body = v === 'ko' ? this.koView(code, ed.E) : v === 'stats' ? this.statsView(code, ed) : v === 'nations' ? this.nationsView(code, ed)
                : v === 'ach' ? (typeof LeaguesScreen !== 'undefined' && LeaguesScreen.leagueRecords ? LeaguesScreen.leagueRecords(code) : '') : this.mainView(code, ed.E);
        } catch (e) {
            if (this._strict) throw e;   // the tests want to see it
            if (typeof console !== 'undefined' && console.error) console.error('[intl screen] ' + code + '/' + v + ': ' + (e && e.message));
            body = `<p class="hint">${I18n.t('intl.ed.none', { comp: compName(code) })}</p>`;
        }
        return head + bar + note + body;
    },
    // the winner banner of an edition (once its final is no longer hidden)
    banner(code, ed) {
        const w = this.winnerShown(code, ed);
        return w ? `<div class="result ok" style="text-align:center;margin-bottom:var(--space-3)">🏆 ${I18n.t('intl.winnerLine', { comp: this.editionName(code, ed), nation: this.nation(w) })}</div>` : '';
    },
    mainView(code, E) {
        const ed = { code, E };
        switch (code) {
            case 'INTL_WC': case 'INTL_EURO': return this.tourGroups(E.tour);
            case 'INTL_WCPO': return this.icPlayoff(E.wc.ic);
            case 'INTL_FINALISSIMA': return this.banner(code, ed) + `<div class="fcard">${this.match(E.am.finalissima)}</div>`;
            case 'INTL_NL': return this.nlGroups(E);
            case 'INTL_QUAL': return this.qualifying(E);
            case 'INTL_COPA': return this.copaMain(E);
            case 'INTL_CMQ': return this.cmqView(E);
            case 'INTL_GOLD': return this.goldMain(E);
            case 'INTL_CNL': return this.cnlMain(E);
            case 'INTL_CCQ': return this.ccqView(E);
            case 'INTL_AFCON': return this.afconMain(E);
            case 'INTL_AFCONQ': return this.afconQual(E);
            case 'INTL_ANL': return this.anlMain(E);
            case 'INTL_CAFQ': return this.cafqView(E);
            case 'INTL_AC': return this.acMain(E);
            case 'INTL_AFCNL': return this.afcNlDivs(E.ao.nl);
            case 'INTL_AFCQ': return this.afcNlDivs(E.nl);
            case 'INTL_ONC': return this.oncMain(E);
            case 'INTL_ONCQ': return this.oncQual(E);
            case 'INTL_OFCQ': return this.ofcqView(E);
        }
        return '';
    },
    koView(code, E) {
        const ed = { code, E };
        switch (code) {
            case 'INTL_WC': case 'INTL_EURO': return this.banner(code, ed) + this.bracket(E.tour);
            case 'INTL_NL': return this.nlKnockouts(E);
            case 'INTL_QUAL': return this.playoffs(E);
            case 'INTL_COPA': return this.banner(code, ed) + this.amBracket(E.am.copa.tour);
            case 'INTL_GOLD': return this.banner(code, ed) + this.amBracket(E.am.gold.tour);
            case 'INTL_CNL': return this.cnlKo(E);
            case 'INTL_AFCON': return this.banner(code, ed) + this.cafBracket(E.caf.afq.tour);
            case 'INTL_ANL': return this.anlFinals(E);
            case 'INTL_AC': return this.banner(code, ed) + this.bracket(E.ao.ac.tour);
            case 'INTL_AFCNL': return this.afcNlKo(E.ao.nl);
            case 'INTL_AFCQ': return this.afcPlayoffView(E.nl);
            case 'INTL_ONC': return this.banner(code, ed) + this.oncKo(E.ao.onc.tour);
        }
        return '';
    },
    COL: { green: '#16A34A', light: '#86EFAC', blue: '#2563EB', amber: '#D97706', red: '#DC2626' },

    // ---------------- Stats: one edition ----------------
    // The players' numbers come from their international records; only your clients are modelled in
    // a national team (the rest of a squad is virtual), so the player lists are your clients. The
    // nations' table counts every match of the edition.
    STAT_COMPS: { INTL_AFCQ: ['INTL_AFCNL', 'INTL_AFCQ'] },
    STAT_VIEWS: { goals: [['apps', 'goals'], 'goals'], assists: [['apps', 'assists'], 'assists'], cs: [['apps', 'cs'], 'cs'], avg: [['apps', 'avg'], 'avg'] },
    // the seasons an edition was played in: its own season, or a qualifying cycle's (from its fixtures)
    _statSeasons(code, ed) {
        const def = Internationals.EDITIONS[code] || {};
        if (!def.region) return [ed.E.year];
        const ys = new Set(Internationals.editionWalk(ed.E).fx.map(x => x.f.y).filter(y => y != null));
        if (ys.size) return [...ys];
        return [ed.E.year - 4, ed.E.year - 3, ed.E.year - 2, ed.E.year - 1];
    },
    statRows(code, ed) {
        const comps = this.STAT_COMPS[code] || [code], ys = this._statSeasons(code, ed);
        return (GameState.players || []).map(p => {
            if (!p || !p.intlStats) return null;
            const a = { apps: 0, goals: 0, assists: 0, cs: 0, yellow: 0, red: 0, ratingSum: 0 };
            ys.forEach(y => comps.forEach(c => {
                const s = p.intlStats[y] && p.intlStats[y][c]; if (!s) return;
                Object.keys(a).forEach(k => { a[k] += s[k] || 0; });
            }));
            if (!a.apps) return null;
            return Object.assign(a, { p, avg: a.ratingSum / a.apps, nid: p.intlNation });
        }).filter(Boolean);
    },
    setIntlStat(k) { this.state.stat = { stat: k, col: (this.STAT_VIEWS[k] || [0, 'goals'])[1], dir: 'desc' }; LeaguesScreen.renderSection(); },
    sortIntlStat(col) { if (typeof GridTable !== 'undefined') GridTable.nextSort(this.state.stat, col); LeaguesScreen.renderSection(); },
    statsView(code, ed) {
        const cur = this.state.stat;
        const st = this.state.stat = cur && (this.STAT_VIEWS[cur.stat] || cur.stat === 'nations') ? cur : { stat: 'goals', col: 'goals', dir: 'desc' };
        const opts = Object.keys(this.STAT_VIEWS).map(k => [k, I18n.t('leagues.stat.' + k)]).concat([['nations', I18n.t('intl.tab.teams')]])
            .map(([k, l]) => `<option value="${k}" ${st.stat === k ? 'selected' : ''}>${l}</option>`).join('');
        const header = `<div class="flex-row" style="justify-content:space-between;align-items:center;margin-bottom:var(--space-3)">
            <div class="section-label" style="margin:0">${UI.esc(this.editionName(code, ed))}</div>
            <select class="select-input" style="width:auto" onchange="IntlScreen.setIntlStat(this.value)">${opts}</select></div>`;
        if (st.stat === 'nations') return header + this.nationStats(ed) + `<p class="hint" style="margin-top:var(--space-3)">${I18n.t('intl.stats.nationsHint')}</p>`;
        const v = this.STAT_VIEWS[st.stat];
        let rows = this.statRows(code, ed);
        if (st.stat === 'cs') rows = rows.filter(r => r.p.position === 'GK');
        const hint = `<p class="hint" style="margin-top:var(--space-3)">${I18n.t('intl.stats.clientsHint')}</p>`;
        if (!rows.length) return header + `<p class="hint">${I18n.t('intl.stats.none')}</p>` + hint;
        const sub = r => r.nid ? `<span class="gt-clubs">${this._brName(r.nid)}</span>` : '';
        if (typeof GridTable !== 'undefined') {
            rows = GridTable.sort(rows, v[0], st);
            return header + GridTable.html({ rows, cols: v[0], st, onSort: 'IntlScreen.sortIntlStat', sub, link: r => Router.link('client', r.p.id) }) + hint;
        }
        rows.sort((a, b) => (b[v[1]] || 0) - (a[v[1]] || 0));
        return header + `<table class="standings"><tbody>${rows.map(r => `<tr><td class="club-cell">${UI.esc(r.p.name)} ${sub(r)}</td><td class="num">${r.apps}</td><td class="num">${v[1] === 'avg' ? UI.ratingText(r.avg) : r[v[1]] || 0}</td></tr>`).join('')}</tbody></table>` + hint;
    },
    // every nation's record in the edition (a final you're invited to watch stays out until you've seen it)
    nationStats(ed) {
        const T = {};
        const row = id => T[id] || (T[id] = { id, P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0 });
        Internationals.editionWalk(ed.E).fx.forEach(({ f }) => {
            if (f.hg == null || this.hidden(f)) return;
            const h = row(f.h), a = row(f.a), win = f.pens ? Internationals.winnerOf(f) : (f.hg > f.ag ? f.h : f.ag > f.hg ? f.a : null);
            h.P++; a.P++; h.GF += f.hg; h.GA += f.ag; a.GF += f.ag; a.GA += f.hg;
            if (win === f.h) { h.W++; a.L++; } else if (win === f.a) { a.W++; h.L++; } else { h.D++; a.D++; }
        });
        const rows = Object.values(T).sort((x, y) => y.GF - x.GF || x.GA - y.GA || y.W - x.W);
        if (!rows.length) return `<p class="hint">${I18n.t('leagues.toCome')}</p>`;
        return `<div style="overflow-x:auto"><table class="standings"><thead><tr><th>#</th><th>${I18n.t('intl.nation')}</th><th class="num">P</th><th class="num">W</th><th class="num">D</th><th class="num">L</th><th class="num">GF</th><th class="num">GA</th></tr></thead><tbody>${rows.map((r, i) =>
            `<tr><td>${i + 1}</td><td class="club-cell">${this.nation(r.id)}${this.myPill(r.id)}</td><td class="num">${r.P}</td><td class="num">${r.W}</td><td class="num">${r.D}</td><td class="num">${r.L}</td><td class="num" style="color:var(--text)">${r.GF}</td><td class="num">${r.GA}</td></tr>`).join('')}</tbody></table></div>`;
    },

    // ---------------- Nations: who took part and how far they got ----------------
    STAGE_RANK: { GS: 0, PO: 1, Q: 2, R32: 3, R16: 4, QF: 5, SF: 6, F: 7, W: 8 },
    // the stage a match sits in, from where it is stored (a play-off path's semi-final is a play-off)
    _stageOf(path) {
        if (path.some(k => ['po', 'playoff', 'playin', 'prelim', 'prelims', 'ic', 'paths'].includes(k))) return 'PO';
        for (let i = path.length - 1; i >= 0; i--) {
            const k = path[i];
            if (k === 'final') return 'F';
            if (k === 'sf' || k === 'third') return 'SF';
            if (k === 'qf') return 'QF';
            if (k === 'r16') return 'R16';
            if (k === 'r32') return 'R32';
        }
        return 'GS';
    },
    // the nations an edition sends on (qualifying, the play-off)
    _qualifiedOf(code, E) {
        const out = new Set(), add = l => (l || []).forEach(id => out.add(id));
        try {
            if (code === 'INTL_QUAL') { if (E.qual) { add(E.qual.direct); add(E.qual.reserved); add(E.qual.auto); } if (E.po && E.po.paths) E.po.paths.forEach(p => { const w = p.final && Internationals.winnerOf(p.final); if (w) out.add(w); }); }
            if (code === 'INTL_WCPO') add(E.wc.ic.winners);
            if (code === 'INTL_CCQ' && E.cc.result) add(E.cc.result.direct);
            if (code === 'INTL_CAFQ' && E.q.result) add(E.q.result.direct);
            if (code === 'INTL_AFCQ' && E.nl.result) add(E.nl.result.direct);
            if (code === 'INTL_OFCQ' && E.ofc.result) add(E.ofc.result.direct);
            if (code === 'INTL_AFCONQ' && E.caf.afq.qualified) { add(E.caf.afq.qualified.direct); add(E.caf.afq.qualified.thirds); }
        } catch (e) { /* not decided yet */ }
        return out;
    },
    nationsView(code, ed) {
        const W = Internationals.editionWalk(ed.E), N = {};
        const real = id => typeof id === 'string' && typeof NATIONS_BY_ID !== 'undefined' && !!NATIONS_BY_ID[id];
        const nat = id => N[id] || (N[id] = { id, stage: 'GS', group: null, pos: null });
        W.groups.forEach(({ g, path }) => {
            const mode = path[0] === 'l1' ? 'l1' : 'rr';
            let rows = null; try { rows = g.fx.some(f => f.hg != null) ? Internationals.standings(g, mode) : null; } catch (e) { rows = null; }
            g.teams.forEach(id => {
                if (!real(id)) return;
                const n = nat(id);
                if (n.group == null) { n.group = g.id; const i = rows ? rows.findIndex(r => r.id === id) : -1; n.pos = i >= 0 ? i + 1 : null; }
            });
        });
        const R = this.STAGE_RANK;
        W.fx.forEach(({ f, path }) => {
            const st = this._stageOf(path);
            [f.h, f.a].forEach(id => { if (!real(id)) return; const n = nat(id); if (R[st] > R[n.stage]) n.stage = st; });
        });
        this._qualifiedOf(code, ed.E).forEach(id => { if (N[id] && R.Q > R[N[id].stage]) N[id].stage = 'Q'; });
        const w = this.winnerShown(code, ed);
        if (w && N[w]) N[w].stage = 'W';
        const ids = Object.keys(N);
        if (!ids.length) return `<p class="hint">${I18n.t('leagues.toCome')}</p>`;
        const order = Internationals.sortStrength(NATIONS.filter(n => !n.suspended).map(n => n.id));
        const rank = {}; order.forEach((id, i) => { rank[id] = i + 1; });
        const rows = ids.map(id => N[id]).sort((a, b) => R[b.stage] - R[a.stage] || (a.pos || 99) - (b.pos || 99) || (rank[a.id] || 999) - (rank[b.id] || 999));
        const stageTxt = n => n.stage === 'Q' ? I18n.t('intl.nat.qualified') : n.stage !== 'GS' ? I18n.t('intl.stage.' + n.stage)
            : n.group != null ? `${I18n.t('intl.groupX', { x: n.group })}${n.pos ? ' · ' + UI.ordinal(n.pos) : ''}` : I18n.t('intl.stage.GS');
        const tone = n => R[n.stage] >= R.SF ? 'color:var(--gold)' : R[n.stage] >= R.Q ? 'color:var(--text)' : 'color:var(--text-secondary)';
        return `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('intl.nat.count', { n: rows.length })} · ${I18n.t('intl.nat.hint')}</p>
            <div style="overflow-x:auto"><table class="standings"><thead><tr><th>${I18n.t('intl.nation')}</th><th>${I18n.t('intl.nat.reached')}</th><th class="num">${I18n.t('intl.nat.rank')}</th></tr></thead><tbody>${rows.map(n =>
            `<tr onclick="IntlScreen.openNation('${n.id}')" style="cursor:pointer"><td class="club-cell">${this.nation(n.id)}${this.myPill(n.id)}</td><td style="${tone(n)};white-space:nowrap">${stageTxt(n)}</td><td class="num">${rank[n.id] || '–'}</td></tr>`).join('')}</tbody></table></div>`;
    },

    // a nation's flag + name, linking to its page (screen-nation.js)
    nation(id) {
        const n = (typeof NATIONS_BY_ID !== 'undefined' && NATIONS_BY_ID[id]) || null;
        const name = n ? n.name : (id || '–');
        if (!n) return `${UI.flag(name)} <span>${UI.esc(name)}</span>`;
        return `<a href="${Router.link('nation', id)}" onclick="event.stopPropagation()" style="color:inherit;text-decoration:none">${UI.flag(name)} <span>${UI.esc(name)}</span></a>`;
    },
    // How many of your clients are with a national team: the squad named for the latest call-up window
    // (between windows that is the last squad he was named in). Shown as the same small accent number
    // as a club's count in a league table.
    myCount(nid) {
        const I = (typeof Internationals !== 'undefined' && Internationals.state) ? Internationals.state() : null;
        const sq = I && I.cu && I.cu.squads && I.cu.squads[nid];
        if (!sq || !sq.list) return 0;
        return sq.list.filter(e => { const p = GameState.getPlayer(e.id); return p && p.agentId === 'me'; }).length;
    },
    myPill(nid) { const n = this.myCount(nid); return n ? ` <span class="pill pill--accent" style="padding:1px 6px">${n}</span>` : ''; },
    setNlLeague(L) { this.state.nlLeague = L; LeaguesScreen.renderSection(); },
    setQLeague(n) { this.state.qLeague = +n; LeaguesScreen.renderSection(); },   // the tab hands over '1' / '2' as text

    // ---------------- shared bits ----------------
    chips(items, cur, onclick) {
        return `<div class="tab-bar" style="margin-bottom:var(--space-3)">${items.map(([k, l]) => `<button class="tab ${k === cur ? 'is-active' : ''}" onclick="${onclick}('${k}')">${l}</button>`).join('')}</div>`;
    },
    // a group table; `zone(row, pos)` -> a colour for the left strip (or ''); `tag(id)` -> extra marker
    groupTable(g, mode, zone, tag) {
        const rows = Internationals.standings(g, mode);
        const body = rows.map((r, i) => {
            const z = zone ? zone(r, i + 1) : '';
            const first = z ? `<td style="border-left-color:${z}">${i + 1}</td>` : `<td>${i + 1}</td>`;
            return `<tr>${first}<td class="club-cell">${this.nation(r.id)}${this.myPill(r.id)}${tag ? tag(r.id) : ''}</td><td class="num">${r.P}</td><td class="num">${r.GF - r.GA > 0 ? '+' : ''}${r.GF - r.GA}</td><td class="num" style="color:var(--text)">${r.Pts}</td></tr>`;
        }).join('');
        return `<div style="overflow-x:auto"><table class="standings"><thead><tr><th>#</th><th>${I18n.t('intl.nation')}</th><th class="num">P</th><th class="num">GD</th><th class="num">Pts</th></tr></thead><tbody>${body}</tbody></table></div>`;
    },
    legend(items) {
        const dot = c => `<span style="display:inline-block;width:4px;height:14px;border-radius:1px;background:${c}"></span>`;
        return `<div class="hint" style="margin-top:var(--space-2);display:flex;gap:14px;flex-wrap:wrap">${items.map(([c, l]) => `<span style="display:inline-flex;align-items:center;gap:5px">${c ? dot(c) : ''} ${l}</span>`).join('')}</div>`;
    },
    // a final you're invited to watch: no score until you've seen it (Attend)
    hidden(f) { return !!(f && f._attendId && typeof Attend !== 'undefined' && Attend.isHidden(f._attendId)); },
    // a competition's winner banner is shown once its final is no longer hidden
    shown(o) { return !(typeof Attend !== 'undefined' && Attend.intlHidden(o)); },
    score(f) {
        if (this.hidden(f)) return `<span class="muted" style="font-size:var(--fs-xs)">${I18n.t('leagues.notPlayedYet')}</span>`;
        if (!f || f.hg == null) return `<span class="muted" style="font-size:var(--fs-xs)">${I18n.t('leagues.toCome')}</span>`;
        const tag = f.pens ? ` <span style="color:var(--danger);font-size:var(--fs-xs);white-space:nowrap">(${I18n.t('leagues.pens')} ${f.pens.h}–${f.pens.a})</span>`
            : f.et ? ` <span style="color:var(--danger);font-size:var(--fs-xs)">(${I18n.t('leagues.etTag')})</span>` : '';
        return `${f.hg}–${f.ag}${tag}`;
    },
    // the match as MatchView sees it (your clients at each edge, tap for what they did)
    mvMatch(f, h, a) {
        if (!f) return null;
        return { intl: true, h: h || f.h, a: a || f.a, hg: f.hg, ag: f.ag, week: f.w, season: f.y, hidden: this.hidden(f), label: f.c ? compName(f.c) : '', scoreText: f.hg != null ? `${f.hg}–${f.ag}` : '' };
    },
    row(o) {
        if (typeof LeaguesScreen !== 'undefined' && LeaguesScreen.fxRow && typeof MatchView !== 'undefined') return LeaguesScreen.fxRow(o);
        return `<div class="fixture${o.label != null ? ' fixture--labeled' : ''}">${o.label != null ? `<span class="fx-label">${o.label}</span>` : ''}<span class="fx-home ${o.hCls || ''}">${o.home}</span><span class="fx-score">${o.score}</span><span class="fx-away ${o.aCls || ''}">${o.away}</span></div>`;
    },
    match(f) {
        if (!f) return '';
        const w = this.hidden(f) ? null : Internationals.winnerOf(f);
        return `<div class="tie-block">${this.row({ m: this.mvMatch(f), home: this.nation(f.h), hCls: w && w === f.h ? 'fx-win' : '', score: this.score(f), away: this.nation(f.a), aCls: w && w === f.a ? 'fx-win' : '' })}</div>`;
    },
    // two-legged tie: `lo` at home in leg 1, `hi` in leg 2; aggregate once decided
    twoLeg(t) {
        const leg = (label, f, h, a) => this.row({ m: f ? this.mvMatch(f, h, a) : null, label, home: this.nation(h), hCls: t.winner && t.winner === h && f ? 'fx-adv' : '', score: f ? this.score(f) : `<span class="muted" style="font-size:var(--fs-xs)">${I18n.t('leagues.toCome')}</span>`, away: this.nation(a), aCls: t.winner && t.winner === a && f ? 'fx-adv' : '' });
        // the aggregate, winner first, so it reads the same whichever leg's orientation you look at
        const aw = t.agg ? (t.winner === t.hi ? [t.agg[0], t.agg[1]] : [t.agg[1], t.agg[0]]) : null;
        const agg = t.agg ? `<div class="hint" style="text-align:center;margin:2px 0 0">${I18n.t('intl.aggregate', { score: `${this.nation(t.winner)} ${aw[0]}–${aw[1]}` })}</div>` : '';
        return `<div class="tie-block">${leg(I18n.t('leagues.leg1'), t.leg1, t.lo, t.hi)}${leg(I18n.t('leagues.leg2'), t.leg2, t.hi, t.lo)}${agg}</div>`;
    },
    // fixtures of a group, matchday by matchday, folded away under the table
    groupFixtures(g) {
        const mds = [...new Set(g.fx.map(f => f.md))].sort((a, b) => a - b);
        return `<details style="margin-top:var(--space-2)"><summary class="hint" style="cursor:pointer">${I18n.t('leagues.fixturesTab')}</summary>${mds.map(md => {
            const f0 = g.fx.find(f => f.md === md);
            return `<div class="section-label" style="margin-top:var(--space-3)">${I18n.t('leagues.matchdayN', { n: md })}${f0 && f0.w ? ` <span class="muted" style="font-weight:400">· ${f0.y != null ? GameState.seasonLabelFor(f0.y) + ' · ' : ''}${I18n.t('leagues.wkShort')} ${f0.w}${f0.s === 'B' ? ' (B)' : ''}</span>` : ''}</div><div class="fcard">${g.fx.filter(f => f.md === md).map(f => this.match(f)).join('')}</div>`;
        }).join('')}</details>`;
    },

    // ---------------- Nations League ----------------
    nlGroups(S) {
        const L = S.leagues[this.state.nlLeague] ? this.state.nlLeague : 'A';
        const head = this.chips(['A', 'B', 'C'].map(k => [k, I18n.t('intl.leagueX', { x: k })]), L, 'IntlScreen.setNlLeague');
        const C = this.COL;
        const zone = (r, pos) => {
            if (L === 'A') return pos <= 2 ? C.green : pos === 3 ? C.light : pos === 5 ? C.amber : pos === 6 ? C.red : '';
            if (L === 'B') return pos === 1 ? C.green : pos === 2 ? C.blue : pos === 5 ? C.amber : pos === 6 ? C.red : '';
            return pos === 1 ? C.green : pos === 2 ? C.blue : '';
        };
        const legend = L === 'A' ? [[C.green, I18n.t('intl.zone.qf')], [C.light, I18n.t('intl.zone.qfThird')], [C.amber, I18n.t('intl.zone.relegPo')], [C.red, I18n.t('intl.zone.relegated')]]
            : L === 'B' ? [[C.green, I18n.t('intl.zone.promoted')], [C.blue, I18n.t('intl.zone.promoPo')], [C.amber, I18n.t('intl.zone.relegPo')], [C.red, I18n.t('intl.zone.relegated')]]
            : [[C.green, I18n.t('intl.zone.promoted')], [C.blue, I18n.t('intl.zone.promoPo')]];
        const groups = S.leagues[L].groups.map(g => `<div class="section-label">${I18n.t('intl.groupX', { x: g.id })}</div>${this.groupTable(g, 'rr', zone)}${this.groupFixtures(g)}`).join('');
        return head + groups + this.legend(legend);
    },
    // Knockouts, league by league. League A: the quarter-finals -> Finals bracket (+ third place).
    // Every league: the promotion/relegation play-offs it takes part in, and who moves.
    nlKnockouts(S) {
        const L = ['A', 'B', 'C'].includes(this.state.nlLeague) ? this.state.nlLeague : 'A';
        let html = this.chips(['A', 'B', 'C'].map(k => [k, I18n.t('intl.leagueX', { x: k })]), L, 'IntlScreen.setNlLeague');
        if (!S.qf) return html + `<p class="hint">${I18n.t('intl.koDrawWeek', { w: INTL_CONFIG.ROUND_DRAW_WEEK })}</p>`;
        if (L === 'A') {
            if (S.result && IntlScreen.shown(S.finals)) html += `<div class="result ok" style="text-align:center;margin-bottom:var(--space-3)">🏆 ${I18n.t('intl.winnerLine', { comp: compName('INTL_NL'), nation: this.nation(S.result.winner) })}</div>`;
            html += this.nlBracket(S);
            if (S.finals && S.finals.third) html += `<div class="section-label" style="margin-top:var(--space-3)">${I18n.t('intl.third')}</div><div class="fcard">${this.match(S.finals.third)}</div>`;
        }
        const po = [];
        if (L !== 'C') po.push(['AB', 'A', 'B']);
        if (L !== 'A') po.push(['BC', 'B', 'C']);
        po.forEach(([k, up, down]) => {
            html += `<div class="section-label" style="margin-top:var(--space-4)">${I18n.t('intl.promoPlayoffs', { up, down })} <span class="muted" style="font-weight:400">· ${I18n.t('intl.weeks', { a: INTL_CONFIG.LEG1_WEEK, b: INTL_CONFIG.LEG2_WEEK })}</span></div>`;
            html += `<div style="display:flex;flex-direction:column;gap:8px">${S.po[k].map(t => this.tieBox(t)).join('')}</div>`;
        });
        if (S.movement) {
            const M = S.movement, list = ids => ids.map(id => this.nation(id)).join(', ') || '–';
            const rows = L === 'A' ? [[I18n.t('intl.downToB'), M.relegated.A]]
                : L === 'B' ? [[I18n.t('intl.upToA'), M.promoted.B], [I18n.t('intl.downToC'), M.relegated.B]]
                : [[I18n.t('intl.upToB'), M.promoted.C]];
            html += `<div class="section-label" style="margin-top:var(--space-4)">${I18n.t('intl.nextEdition')}</div><div class="fcard" style="padding:10px 12px;line-height:1.7">${rows.map(([l, ids]) => `<div>${l}: ${list(ids)}</div>`).join('')}</div>`;
        }
        return html;
    },
    // ---- knockout boxes, in the same look as the club brackets (LeaguesScreen.bracketBox) ----
    // Both nations with their goals, the winner in green, and before each nation how many of your
    // clients played for it (gold) or, for a match still to come, are in its latest squad (dashed).
    // A box with your clients gets the gold outline; a played one opens the match sheet.
    _brName(id) {
        const n = (typeof NATIONS_BY_ID !== 'undefined' && NATIONS_BY_ID[id]) || null;
        const name = n ? n.name : id;
        return `${UI.flag(name)} ${UI.esc(name)}`;
    },
    // legs: the played matches of the tie ({h, a, hg, ag, w, y, c}), oldest first
    _brBox(aid, bid, goals, pens, winId, legs, hidden, ph) {
        const cnt = { [aid]: 0, [bid]: 0 };
        let open = null;
        const played = !hidden && legs.length > 0;
        if (played && typeof MatchView !== 'undefined') {
            const seen = { [aid]: new Set(), [bid]: new Set() };
            legs.forEach(l => {
                const e = MatchView.intlEntry(l.h, l.a, l.w, l.y); if (!e) return;
                e.clients.forEach(c => { const nid = c.side === 'home' ? l.h : l.a; if (seen[nid]) seen[nid].add(c.id); });
                if (e.clients.length) open = { m: { intl: true, h: l.h, a: l.a, hg: l.hg, ag: l.ag, week: l.w, season: l.y, label: l.c ? compName(l.c) : '', scoreText: `${l.hg}–${l.ag}`, entry: e }, e };
            });
            [aid, bid].forEach(id => { if (id) cnt[id] = seen[id].size; });
        } else if (!hidden) {
            [aid, bid].forEach(id => { if (id) cnt[id] = this.myCount(id); });
        }
        const chip = id => { const n = id ? cnt[id] : 0; return n ? `<span class="br-cnt ${played ? 'br-cnt--on' : 'br-cnt--soon'}">${n}</span>` : '<span class="br-cnt"></span>'; };
        const side = id => {
            const win = !hidden && id && winId && id === winId;
            const g = hidden || !id ? null : goals[id], p = hidden || !id || !pens ? null : pens[id];
            const txt = id ? this._brName(id) : (ph || I18n.t('leagues.tbd'));
            return `<span class="br-side${win ? ' br-win' : ''}${id ? '' : ' br-tbd'}">${chip(id)}<span class="br-name">${txt}</span>${g != null ? `<span class="br-g">${g}${p != null ? `<small> (${p})</small>` : ''}</span>` : ''}</span>`;
        };
        const mine = (aid && cnt[aid]) || (bid && cnt[bid]);
        const inner = `${side(aid)}<span class="br-sep"></span>${side(bid)}`;
        if (open && mine) {
            const i = MatchView._reg1(open.m);
            const sideOpen = open.e.clients.some(c => c.side === 'home') ? 'home' : 'away';
            return `<button type="button" class="br-box br-mine br-tap" onclick="MatchView.open(${i},'${sideOpen}')">${inner}</button>`;
        }
        return `<div class="br-box${mine ? ' br-mine' : ''}">${inner}</div>`;
    },
    // a single match (tournament rounds, Finals): null = a tie not drawn yet
    koBox(m, ph) {
        if (!m) return this._brBox(null, null, {}, null, null, [], false, ph);
        const done = m.hg != null, hidden = this.hidden(m);
        const goals = done ? { [m.h]: m.hg, [m.a]: m.ag } : {};
        const pens = done && m.pens ? { [m.h]: m.pens.h, [m.a]: m.pens.a } : null;
        return this._brBox(m.h, m.a, goals, pens, done ? Internationals.winnerOf(m) : null, done ? [m] : [], hidden);
    },
    // a two-legged tie (Nations League quarter-finals, play-offs): the aggregate once both legs are
    // in, the first leg's score until then
    tieBox(t) {
        if (!t) return this.koBox(null);
        const legs = [t.leg1, t.leg2].filter(f => f && f.hg != null);
        const goals = {};
        legs.forEach(f => { goals[f.h] = (goals[f.h] || 0) + f.hg; goals[f.a] = (goals[f.a] || 0) + f.ag; });
        const p = t.leg2 && t.leg2.pens ? { [t.leg2.h]: t.leg2.pens.h, [t.leg2.a]: t.leg2.pens.a } : null;
        const hidden = legs.some(f => this.hidden(f));
        return this._brBox(t.lo, t.hi, legs.length ? goals : {}, p, t.leg2 && t.leg2.hg != null ? t.winner : null, legs, hidden);
    },
    // League A: quarter-finals (two legs, aggregate) -> semi-finals -> final. The semi-final draw is
    // random, so once it is made the quarter-finals are re-ordered to sit next to their semi-final.
    nlBracket(S) {
        const F = S.finals;
        let qf = S.qf.slice();
        if (F) {
            const pos = id => F.sf.findIndex(m => m.h === id || m.a === id) * 2 + (F.sf.some(m => m.h === id) ? 0 : 1);
            qf.sort((a, b) => pos(a.winner) - pos(b.winner));
        }
        const sfBox = m => this.koBox(m, I18n.t('leagues.qfwinner'));
        const col = (title, cells) => `<div style="display:flex;flex-direction:column;min-width:160px;flex:none"><div style="font-size:var(--fs-xs);text-transform:uppercase;letter-spacing:var(--tracking-caps);color:var(--text-secondary);text-align:center;margin-bottom:8px">${title}</div><div style="display:flex;flex-direction:column;justify-content:space-around;gap:8px;flex:1;min-height:420px">${cells}</div></div>`;
        const host = F && F.host ? ` <span class="muted" style="font-weight:400">· ${I18n.t('intl.hostedBy', { nation: this.nation(F.host) })} · ${I18n.t('leagues.wkShort')} ${INTL_CONFIG.NL_FINALS_WEEK}</span>` : '';
        return `<div class="section-label">${I18n.t('leagues.bracketTab')}${host}</div><div style="overflow-x:auto;-webkit-overflow-scrolling:touch"><div style="display:flex;gap:12px;min-width:max-content;padding:2px 2px 6px">`
            + col(I18n.t('leagues.qfTab'), qf.map(t => this.tieBox(t)).join(''))
            + col(I18n.t('leagues.sfTab'), [0, 1].map(i => sfBox(F ? F.sf[i] : null)).join(''))
            + col(I18n.t('leagues.final'), sfBox(F ? F.final : null))
            + `</div></div>`;
    },

    // ---------------- European Qualifying ----------------
    qualifying(S) {
        const n = this.state.qLeague === 2 ? 2 : 1;
        const head = `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('intl.qualFor', { comp: this.tourName(S) })}</p>` + this.chips([['1', I18n.t('intl.leagueN', { n: 1 })], ['2', I18n.t('intl.leagueN', { n: 2 })]], String(n), 'IntlScreen.setQLeague');
        const C = this.COL, hosts = S.hosts || [];
        const Q = S.qual, inPaths = new Set(S.po ? S.po.paths.reduce((a, p) => a.concat(p.teams), []) : []);
        const qualified = new Set(Q ? [...Q.direct, ...Q.reserved, ...Q.auto] : []);
        const zone = r => qualified.has(r.id) ? C.green : inPaths.has(r.id) ? C.blue : '';
        const tag = id => hosts.includes(id) ? ` <span class="pill" style="padding:0 5px;font-size:10px">H</span>` : '';
        const groups = (n === 1 ? S.l1 : S.l2).groups.map((g, i) => `<div class="section-label">${I18n.t('intl.groupX', { x: (n === 1 ? 'L1-' : 'L2-') + (i + 1) })}</div>${this.groupTable(g, n === 1 ? 'l1' : 'rr', zone, tag)}${this.groupFixtures(g)}`).join('');
        const note = Q ? '' : `<p class="hint" style="margin-top:var(--space-2)">${I18n.t('intl.zonesAfter', { w: INTL_CONFIG.GROUPS_DONE_WEEK })}</p>`;
        return head + groups + this.legend([[C.green, I18n.t('intl.zone.qualified')], [C.blue, I18n.t('intl.zone.playoffs')], ['', I18n.t('intl.zone.host')]]) + note;
    },
    playoffs(S) {
        let html = '';
        if (S.po) html += S.po.paths.map((p, i) => {
            const sf = p.sf ? p.sf.map(m => this.match(m)).join('') : p.teams.length === 4 ? [[0, 3], [1, 2]].map(([x, y]) => this.match({ h: p.teams[x], a: p.teams[y], hg: null })).join('') : '';
            return `<div class="section-label">${I18n.t('intl.pathN', { n: i + 1 })} <span class="muted" style="font-weight:400">· ${I18n.t('intl.weeks', { a: INTL_CONFIG.LEG1_WEEK, b: INTL_CONFIG.LEG2_WEEK })}</span></div>
                <div class="fcard">${sf}${p.final ? `<div class="hint" style="margin:6px 0 2px">${I18n.t('leagues.final')}</div>${this.match(p.final)}` : ''}</div>`;
        }).join('');
        if (S.wc) {
            const conf = Object.keys(S.wc.direct).map(c => `<div style="margin-bottom:6px"><b>${this.confName(c)}</b>: ${S.wc.direct[c].map(id => this.nation(id)).join(', ')}</div>`).join('');
            html += `<div class="section-label">${I18n.t('intl.otherConfs')}</div><div class="fcard" style="padding:10px 12px;line-height:1.6">${conf}</div>`;
            const ic = S.wc.ic;
            html += `<div class="section-label">${I18n.t('intl.icPlayoff')}</div><div class="fcard">`
                + (ic.sf ? ic.sf.map(m => this.match(m)).join('') : [[0, 1], [2, 3]].map(([x, y]) => this.match({ h: ic.semis[x], a: ic.semis[y], hg: null })).join(''))
                + (ic.finals ? `<div class="hint" style="margin:6px 0 2px">${I18n.t('intl.icFinals')}</div>` + ic.finals.map(m => this.match(m)).join('') : `<div class="hint" style="margin:6px 0 2px">${I18n.t('intl.icSeeded', { a: this.nation(ic.seeds[0]), b: this.nation(ic.seeds[1]) })}</div>`)
                + `</div>`;
        }
        return html || `<p class="hint">${I18n.t('intl.koDrawWeek', { w: INTL_CONFIG.ROUND_DRAW_WEEK })}</p>`;
    },

    // ---------------- final tournaments ----------------
    tourName(S) { return compName(S.type === 'WORLD_CUP' ? 'INTL_WC' : 'INTL_EURO') + ' ' + (S.year + 1); },
    // the group stage of a World Cup / EURO (the bracket and the winner are on the Knockouts tab)
    tourGroups(T) {
        const C = this.COL;
        let html = `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('intl.tourInfo', { n: T.size, hosts: T.hosts.map(id => this.nation(id)).join(', ') || '–' })}</p>`;
        const thirdsIn = new Set(T.thirds || []), nThirds = T.size === 48 ? 8 : T.size === 24 ? 4 : 0;
        const zone = (r, pos) => pos <= 2 ? C.green : (pos === 3 && nThirds) ? (thirdsIn.size ? (thirdsIn.has(r.id) ? C.green : '') : C.light) : '';
        const hostTag = id => T.hosts.includes(id) ? ` <span class="pill" style="padding:0 5px;font-size:10px">H</span>` : '';
        html += `<div class="section-label">${I18n.t('intl.groupStage')} <span class="muted" style="font-weight:400">· ${I18n.t('leagues.wkShort')} 49–51</span></div>`;
        html += T.groups.map(g => `<div class="section-label">${I18n.t('intl.groupX', { x: g.id })}</div>${this.groupTable(g, 'rr', zone, hostTag)}${this.groupFixtures(g)}`).join('');
        if (nThirds) {
            const rows = Internationals.crossRank(T.groups.map(g => Object.assign({ g: g.id }, Internationals.standings(g, 'rr')[2])));
            html += `<div class="section-label">${I18n.t('intl.bestThirds', { n: nThirds })}</div><div style="overflow-x:auto"><table class="standings"><thead><tr><th>#</th><th>${I18n.t('intl.nation')}</th><th class="num">${I18n.t('intl.grp')}</th><th class="num">GD</th><th class="num">Pts</th></tr></thead><tbody>${rows.map((r, i) =>
                `<tr><td style="${i < nThirds ? `border-left-color:${C.green}` : ''}">${i + 1}</td><td class="club-cell">${this.nation(r.id)}${this.myPill(r.id)}</td><td class="num">${r.g}</td><td class="num">${r.GF - r.GA > 0 ? '+' : ''}${r.GF - r.GA}</td><td class="num" style="color:var(--text)">${r.Pts}</td></tr>`).join('')}</tbody></table></div>`;
        }
        return html + this.legend([[C.green, I18n.t('intl.zone.through')], ['', I18n.t('intl.zone.host')]]);
    },
    // The knockout tree, left to right. Rounds are put in TREE order (the two matches feeding a tie
    // sit next to each other), which for the World Cup / EURO 2028 is not the order they are stored in.
    bracket(T) {
        const K = T.ko;
        const first = T.size === 48 ? 'r32' : 'r16';
        if (!K[first]) return `<p class="hint">${I18n.t('intl.bracketAfterGroups')}</p>`;
        let order;
        if (T.size === 48) {
            const r16Src = [[0, 15], [1, 14], [2, 10], [3, 8], [4, 13], [5, 12], [6, 11], [7, 9]];
            const r16Order = [0, 2, 1, 3, 4, 6, 5, 7];
            order = { r32: r16Order.reduce((a, i) => a.concat(r16Src[i]), []), r16: r16Order };
        } else if (T.size === 24) order = { r16: [2, 0, 4, 5, 3, 1, 6, 7] };
        else order = { r16: [0, 1, 2, 3, 4, 5, 6, 7] };
        const cols = [];
        const pick = (arr, ord, n) => (ord || Array.from({ length: n }, (_, i) => i)).map(i => arr ? arr[i] : null);
        if (T.size === 48) cols.push([I18n.t('intl.r32'), pick(K.r32, order.r32, 16)]);
        cols.push([I18n.t('leagues.r16Tab'), pick(K.r16, order.r16, 8)]);
        cols.push([I18n.t('leagues.qfTab'), pick(K.qf, null, 4)]);
        cols.push([I18n.t('leagues.sfTab'), pick(K.sf, null, 2)]);
        cols.push([I18n.t('leagues.final'), [K.final || null]]);
        const box = f => this.koBox(f);
        const tall = T.size === 48 ? 900 : 470;
        const col = ([title, list]) => `<div style="display:flex;flex-direction:column;min-width:160px;flex:none"><div style="font-size:var(--fs-xs);text-transform:uppercase;letter-spacing:var(--tracking-caps);color:var(--text-secondary);text-align:center;margin-bottom:8px">${title}</div><div style="display:flex;flex-direction:column;justify-content:space-around;gap:8px;flex:1;min-height:${tall}px">${list.map(box).join('')}</div></div>`;
        const third = K.third ? `<div class="section-label" style="margin-top:var(--space-3)">${I18n.t('intl.third')}</div><div class="fcard">${this.match(K.third)}</div>` : '';
        return `<div class="section-label">${I18n.t('leagues.bracketTab')}</div><div style="overflow-x:auto;-webkit-overflow-scrolling:touch"><div style="display:flex;gap:12px;min-width:max-content;padding:2px 2px 6px">${cols.map(col).join('')}</div></div>${third}`;
    },

    // ---------------- Nations & ranking ----------------
    confTeams(conf) {
        const I = GameState.intl;
        const list = Internationals.sortStrength(NATIONS.filter(n => (conf === 'WORLD' || n.confederation === conf) && !n.suspended).map(n => n.id)).map(id => NATIONS_BY_ID[id]);
        const titles = id => typeof NationScreen !== 'undefined' ? NationScreen.titles(id).reduce((s, t) => s + t.n, 0) : ((I && I.honours.WC) || []).filter(h => h.winner === id).length;
        const trend = n => { const d = Math.round(Internationals.rep(n.id)) - n.reputation; return d > 0 ? ` <span style="color:#16A34A;font-size:10px">▲${d}</span>` : d < 0 ? ` <span style="color:var(--danger);font-size:10px">▼${-d}</span>` : ''; };
        const rows = list.map((n, i) => `<tr onclick="IntlScreen.openNation('${n.id}')" style="cursor:pointer"><td>${i + 1}</td><td class="club-cell">${this.nation(n.id)}${this.myPill(n.id)}${n.fifaMember === false ? ' <span class="muted" style="font-size:10px">*</span>' : ''}</td><td class="num">${Math.round(Internationals.rep(n.id))}${trend(n)}</td><td class="num" style="color:var(--text)">${titles(n.id) || ''}</td></tr>`).join('');
        return `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('intl.teamsHint', { comp: compName('INTL_WC') })} ${I18n.t('intl.tapNation')}${conf === 'CONCACAF' ? ' ' + I18n.t('intl.nonFifa') : ''}</p><div style="overflow-x:auto"><table class="standings"><thead><tr><th>#</th><th>${I18n.t('intl.nation')}</th><th class="num">${I18n.t('intl.colRep')}</th><th class="num">${I18n.t('intl.colTitles')}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    },

    // ---------------- calendar (dates and hosts), roll of honour ----------------
    info(conf = 'UEFA') { return this.calendar(conf) + this.honours(conf); },
    calendar(conf = 'UEFA') {
        const C = INTL_CONFIG, I = GameState.intl, y = GameState.seasonStartYear;
        const type = (typeof Internationals !== 'undefined') ? Internationals.seasonType(y) : null;
        const nl = type === 'NATIONS_LEAGUE';
        const rows = [
            [C.DRAW_WEEK, I18n.t('intl.cal.draw')],
            ['11–12', I18n.t('intl.cal.w1')], ['17–18', I18n.t('intl.cal.w2')],
            [C.ROUND_DRAW_WEEK, I18n.t(nl ? 'intl.cal.nlDraw' : 'intl.cal.poDraw')],
            ['36–37', I18n.t(nl ? 'intl.cal.w3nl' : 'intl.cal.w3q')],
            [C.FINALS_DRAW_WEEK, I18n.t(nl ? 'intl.cal.finalsDraw' : 'intl.cal.tourDraw')],
            [nl ? C.NL_FINALS_WEEK : '49–2', I18n.t(nl ? 'intl.cal.nlFinals' : 'intl.cal.tournament')],
        ];
        const uefa = conf === 'UEFA';
        let html = !uefa ? '' : `<div class="section-label">${I18n.t('intl.calendar')} <span class="muted" style="font-weight:400">· ${GameState.seasonLabel()}</span></div>
            <div class="fcard">${rows.map(([w, t]) => `<div class="frow"><span class="frow__k">${I18n.t('leagues.wkShort')} ${w}</span><span class="frow__v" style="text-align:right">${t}</span></div>`).join('')}</div>`;
        const show = { WORLD: ['WC'], UEFA: ['EURO'], CONMEBOL: ['COPA'], CONCACAF: ['GOLD'], CAF: ['AFCON', 'ANLF'], AFC: ['AC'], OFC: ['ONC'] }[conf] || [];
        const ups = ((I && typeof Internationals !== 'undefined') ? Internationals.upcomingHosts() : []).filter(u => show.includes(u.key.split('-')[0]));
        if (ups.length) html += `<div class="section-label">${I18n.t('intl.hosts')}</div><div class="fcard">${ups.map(u => `<div class="frow"><span class="frow__k">${compName(({ WC: 'INTL_WC', EURO: 'INTL_EURO', COPA: 'INTL_COPA', GOLD: 'INTL_GOLD', AFCON: 'INTL_AFCON', ANLF: 'INTL_ANL', AC: 'INTL_AC', ONC: 'INTL_ONC' })[u.key.split('-')[0]])} ${u.year}</span><span class="frow__v" style="text-align:right">${u.hosts.map(id => this.nation(id)).join(', ')}</span></div>`).join('')}</div>`;
        return html || `<p class="hint">${I18n.t('intl.noDates')}</p>`;
    },
    // every competition's winners (the real ones from before 2026 first), newest on top
    honours(conf = 'UEFA') {
        const I = GameState.intl, uefa = conf === 'UEFA';
        let html = '';
        const H = I ? I.honours : { NL: [], EURO: [], WC: [] };
        const fin = r => r.final ? `<span class="muted" style="font-size:var(--fs-xs)">${this.nation(r.final.h)} ${this.score(r.final)} ${this.nation(r.final.a)}</span>` : '';
        // the game's winners after the real ones from before 2026 (js/intl-history.js)
        const hist = (key, arr) => (typeof intlHistoryHonours === 'function' ? intlHistoryHonours(key) : []).concat(arr || []);
        const list = (title, arr, label) => `<div class="section-label">${title}</div><div class="fcard" style="max-height:340px;overflow-y:auto">${arr.length ? arr.slice().reverse().map(r =>
            `<div class="frow" style="flex-wrap:wrap;gap:4px"><span class="frow__k">${label(r)}</span><span class="frow__v" style="text-align:right">🏆 ${this.nation(r.winner)}<br>${fin(r)}</span></div>`).join('') : `<p class="muted" style="padding:10px 12px;margin:0">${I18n.t('intl.noWinners')}</p>`}</div>`;
        if (conf === 'WORLD') html += list(compName('INTL_WC'), hist('WC', H.WC), r => r.year);
        const yr = r => r.year, ssn = r => GameState.seasonLabelFor(r.season);
        if (uefa) {
            html += list(compName('INTL_EURO'), hist('EURO', H.EURO), yr);
            html += list(compName('INTL_NL'), hist('NL', H.NL), ssn);
        }
        if (conf === 'CONMEBOL') {
            html += list(compName('INTL_COPA'), hist('COPA', H.COPA), yr);
            html += list(compName('INTL_CMQ'), H.CMQ || [], r => compName('INTL_WC') + ' ' + r.year);
        }
        if (conf === 'CONCACAF') {
            html += list(compName('INTL_GOLD'), hist('GOLD', H.GOLD), yr);
            ['A', 'B', 'C'].forEach(L => { html += list(compName('INTL_CNL') + ' · ' + I18n.t('intl.leagueX', { x: L }), L === 'A' ? hist('CNL_A', H.CNL_A) : H['CNL_' + L] || [], ssn); });
        }
        if (conf === 'AFC') {
            html += list(compName('INTL_AC'), hist('AC', H.AC), yr);
            html += list(compName('INTL_AFCNL'), H.AFCNL || [], ssn);
        }
        if (conf === 'OFC') html += list(compName('INTL_ONC'), hist('ONC', H.ONC), yr);
        if (conf === 'CAF') {
            html += list(compName('INTL_AFCON'), hist('AFCON', H.AFCON), yr);
            html += list(compName('INTL_ANL'), H.ANL || [], ssn);
        }
        if (conf === 'WORLD') html += list(compName('INTL_FINALISSIMA'), hist('FINALISSIMA', H.FINALISSIMA), yr);
        return html;
    },

    // the inter-confederation play-off: two semi-finals, then the two seeded teams host the winners
    icPlayoff(ic) {
        let html = `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('intl.icHint', { comp: compName('INTL_WC') })}</p>`;
        html += `<div class="section-label">${I18n.t('leagues.semis')}</div>`;
        html += ic.sf ? ic.sf.map(f => this.match(f)).join('') : `<div class="fcard" style="padding:10px 12px">${(ic.semis || []).map(id => this.nation(id)).join(' · ')}</div>`;
        html += `<div class="section-label">${I18n.t('intl.icFinals')}</div>`;
        html += ic.finals ? ic.finals.map(f => this.match(f)).join('') : `<div class="fcard" style="padding:10px 12px">${(ic.seeds || []).map(id => this.nation(id)).join(' · ')}</div>`;
        if (ic.winners) html += `<div class="result ok" style="margin-top:var(--space-3)">${I18n.t('intl.icQualified', { comp: compName('INTL_WC') })} ${ic.winners.map(id => this.nation(id)).join(', ')}</div>`;
        return html;
    },
};
if (typeof window !== 'undefined') window.IntlScreen = IntlScreen;
