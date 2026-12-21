// ============================================================
//  Leagues — standings (country + division), cups (per-country,
//  generalised into a knockout renderer and a group+knockout
//  renderer since the underlying data shapes repeat), and play-offs.
// ============================================================
const LeaguesScreen = {
    state: { country: null, tab: 'tables', division: null, euComp: 'UCL', euAutoTab: true, euMd: null },

    // Country selector order: home country first (default), then Europe, then the rest in a fixed order.
    countryList() {
        const home = (GameState.homeCountry && COUNTRY_DIVS[GameState.homeCountry]) ? GameState.homeCountry : Object.keys(COUNTRY_DIVS)[0];
        const fixed = ['England', 'Germany', 'Spain', 'Italy', 'France', 'Netherlands', 'Portugal', 'Switzerland', 'Belgium'];
        const list = [home];
        if (typeof Europe !== 'undefined') list.push('Europe');
        if (typeof IntlScreen !== 'undefined') list.push('International');
        return list.concat(fixed.filter(c => c !== home));
    },
    render(el) {
        const order = this.countryList();
        if (!this.state.country || !order.includes(this.state.country)) this.state.country = order[0];
        const country = this.state.country, isEurope = country === 'Europe';
        let tabs;
        if (country === 'International') {
            // the tab row is World + the confederations; the competition is picked below it
            tabs = IntlScreen.tabs();
            this.state.tab = IntlScreen.defaultTab();
        } else if (isEurope) {
            tabs = this.euPhaseTabs();
            if (this.state.euAutoTab) this.state.tab = this.euCurrentDefault();          // follow the live phase
            else if (!tabs.some(([k]) => k === this.state.tab)) this.state.tab = this.euCurrentDefault();
        } else {
            const cups = (COUNTRY_CUPS[country] || []).map(([k]) => [k, compName(this.CUP_KEY_COMP[k]) || k]);
            tabs = [['tables', I18n.t('leagues.tables')], ...cups];   // play-offs live inside each division (Table · Fixtures · Play-offs · Stats)
            if (!tabs.some(([k]) => k === this.state.tab)) this.state.tab = 'tables';
        }
        const countryOpts = order.map(c => `<option value="${c}" ${country === c ? 'selected' : ''}>${c === 'Europe' ? '🇪🇺 ' + I18n.t('leagues.europe') : c === 'International' ? '🌍 ' + I18n.t('intl.country') : ((UI.flagEmoji && UI.flagEmoji(c)) ? UI.flagEmoji(c) + ' ' : '') + c}</option>`).join('');
        el.innerHTML = `
        <div class="flex-row" style="justify-content:space-between;margin-bottom:var(--space-4)">
            <span class="hint">${GameState.league && GameState.league.finished ? I18n.t('leagues.seasonComplete') : I18n.t('leagues.seasonN', { label: GameState.seasonLabel() })}</span>
            <select class="select-input" style="width:auto" onchange="LeaguesScreen.setCountry(this.value)">${countryOpts}</select>
        </div>
        <div class="tab-bar tab-bar--sticky" style="margin-bottom:var(--space-4);overflow-x:auto;white-space:nowrap">${tabs.map(([k, l]) => `<button class="tab ${this.state.tab === k ? 'is-active' : ''}" onclick="LeaguesScreen.setTab('${k}')">${l}</button>`).join('')}</div>
        <div id="lgSection"></div>`;
        this.renderSection();
    },
    setCountry(c) {
        this.state.country = c; this.state.tab = (c === 'Europe' || c === 'International') ? null : 'tables'; this.state.division = null; this.state.euAutoTab = true;
        if (c === 'International' && typeof IntlScreen !== 'undefined') IntlScreen.resetPicks();   // follow what is being played again
        Router.refresh();
    },
    setTab(t) {
        if (this.state.country === 'International' && typeof IntlScreen !== 'undefined') { IntlScreen.setConf(t); return; }
        this.state.tab = t; if (this.state.country === 'Europe') this.state.euAutoTab = false; Router.refresh();   // a manual pick stops auto-following the phase
    },   // a manual pick stops auto-following the phase
    setDivision(d) { this.state.division = d; this.state.leagueMd = null; this.renderSection(); },
    setLeagueView(v) { this.state.leagueView = v; this.state.leagueMd = null; this.renderSection(); },
    setLeagueMd(n) { this.state.leagueMd = n; this.renderSection(); },
    setCupView(v, key) { (this.state.cupViews = this.state.cupViews || {})[key || this.state.tab] = v; this.renderSection(); },
    setEuComp(k) { this.state.euComp = k; Router.refresh(); },   // phases are synchronised across comps, so keep the current tab
    setEuMd(n) { this.state.euMd = n; this.renderSection(); },
    // deep-link into this screen for a domestic division (the club page's competition link): its table,
    // or another of its views
    openFor(div, view) {
        const country = (typeof divCountry === 'function') ? divCountry(div) : null;
        if (country && COUNTRY_DIVS[country]) {
            Object.assign(this.state, { country, division: div, tab: 'tables', euAutoTab: true, leagueView: view || 'table', leagueMd: null });
        }
        Router.closeSheet(); Router.go('leagues');
    },
    // where a cup lives: { country, key } (key: COUNTRY_CUPS / GameState.league)
    cupOf(compId) {
        for (const country of Object.keys(COUNTRY_CUPS)) {
            const e = (COUNTRY_CUPS[country] || []).find(([k]) => this.CUP_KEY_COMP[k] === compId);
            if (e) return { country, key: e[0] };
        }
        return null;
    },
    // Does this competition have a main page (its current season)? A play-off's is the division of the
    // club that plays in it. Friendlies, youth games and the super cup have none.
    hasPage(compId, clubId) {
        const c = COMPETITIONS[compId]; if (!c) return false;
        if (c.type === 'league') return !!(COUNTRY_DIVS[divCountry(compId)] || []).includes(compId);
        if (c.type === 'cup') return !!this.cupOf(compId);
        if (c.type === 'playoff') { const club = Clubs.getClubById(clubId); return !!club && this.hasPage(club.division); }
        if (c.type === 'intl') return typeof IntlScreen !== 'undefined' && !!IntlScreen.entryConf(compId);
        return c.type === 'cont';
    },
    // open any competition at its current season
    openComp(compId, clubId) {
        if (!this.hasPage(compId, clubId)) return;
        const type = COMPETITIONS[compId].type;
        if (type === 'league') return this.openFor(compId);
        if (type === 'playoff') return this.openFor(Clubs.getClubById(clubId).division, 'po');
        Router.closeSheet();
        if (type === 'intl') return IntlScreen.openComp(compId);
        if (type === 'cont') Object.assign(this.state, { country: 'Europe', euComp: compId, euAutoTab: true, euMd: null, tab: null });
        else {
            const w = this.cupOf(compId);
            Object.assign(this.state, { country: w.country, tab: w.key, division: null, euAutoTab: true });
            if (this.state.cupViews) delete this.state.cupViews[w.key];   // follow the live phase
        }
        Router.go('leagues');
    },
    // lowercase per-country cup key (COUNTRY_CUPS / GameState.league) -> uppercase COMPETITIONS id
    CUP_KEY_COMP: {
        beker: 'BEKER', kbek: 'KBEK', facup: 'FACUP', llc: 'LLC', dfb: 'DFB', lpokal: 'LPOKAL',
        cdr: 'CDR', cfed: 'CFED', schwcup: 'SCHWCUP', cupabass: 'CUPABASS', lichcup: 'LICHCUP',
        coppaitalia: 'COPPA', coppacompagno: 'COPPACOMP', tacaportugal: 'TACAPT', segundataca: 'SEGTACA',
        belgiancup: 'BELCUP', notrecoupe: 'NOTRECOUPE', coupefrance: 'COUPEFR', coupenational: 'COUPENAT'
    },
    // "<competition> history" button linking to the standalone winners/players history page: the first
    // thing under the tab row for every league, cup, European and international competition
    compHistLink(compId) {
        if (!compId) return '';
        return `<a class="gbtn" style="margin-bottom:var(--space-3)" href="${Router.link('comphist', compId)}"><i class="ti ti-history"></i>${I18n.t('leagues.compHistLink', { comp: compName(compId) })}</a>`;
    },

    renderSection() {
        const body = document.getElementById('lgSection'); if (!body) return;
        const country = this.state.country, tab = this.state.tab;
        if (country === 'Europe') {
            body.innerHTML = this.europeSection();
        } else if (country === 'International') {
            body.innerHTML = IntlScreen.section();
        } else if (tab === 'tables') {
            const divs = COUNTRY_DIVS[country];
            if (!divs.includes(this.state.division)) this.state.division = divs[0];
            const div = this.state.division;
            // Table · Fixtures · Play-offs (when this division has any) · Stats · Achievements (when
            // the division has real-life records to break)
            const hasPo = this.divPlayoffBlocks(div).length > 0;
            const hasRec = typeof LeagueRecords !== 'undefined' && LeagueRecords.has(div);
            let view = ['fixtures', 'stats', 'po', 'ach'].includes(this.state.leagueView) ? this.state.leagueView : 'table';
            if ((view === 'po' && !hasPo) || (view === 'ach' && !hasRec)) view = 'table';
            const vt = (k, label) => `<button class="tab ${view === k ? 'is-active' : ''}" onclick="LeaguesScreen.setLeagueView('${k}')">${label}</button>`;
            const toggle = `<div class="tab-bar" style="margin-bottom:var(--space-3);overflow-x:auto;white-space:nowrap">${vt('table', I18n.t('leagues.tableTab'))}${vt('fixtures', I18n.t('leagues.fixturesTab'))}${hasPo ? vt('po', I18n.t('leagues.playoffs')) : ''}${vt('stats', I18n.t('leagues.statsTab'))}${hasRec ? vt('ach', I18n.t('leagues.achTab') + this.countPill(LeagueRecords.counts(div).claimable)) : ''}</div>`;
            body.innerHTML = `${this.compHistLink(div)}<select class="select-input" style="margin-bottom:var(--space-4)" onchange="LeaguesScreen.setDivision(this.value)">
                ${divs.map(d => `<option value="${d}" ${div === d ? 'selected' : ''}>${COMPETITIONS[d].name}</option>`).join('')}</select>
                ${toggle}
                <div id="lgStandings">${view === 'fixtures' ? this.leagueFixtures(div) : view === 'stats' ? this.leagueStats(div) : view === 'po' ? this.divPlayoffs(div) : view === 'ach' ? this.leagueRecords(div) : this.standingsTable(div)}</div>`;
        } else {
            const key = tab, label = compName(this.CUP_KEY_COMP[tab]) || tab;
            const comp = GameState.league && GameState.league[key];
            const C = comp || (GameState.lastSeasonReport && GameState.lastSeasonReport[key]);
            // phases as tabs: a cup with a group phase opens with it (Group stage), then Rounds (every
            // knockout tie, first round to final), then Bracket (Round of 16 to final, once drawn). The
            // tab follows the live phase until you pick one yourself.
            const hasGroups = !!(C && C.groups);
            const bracketable = !!(C && C.results && C.results.some(r => [8, 4, 2].includes((r.ties || []).length)));
            const views = [];
            if (hasGroups) views.push(['groups', I18n.t('leagues.groupStageTab')]);
            views.push(['rounds', I18n.t('leagues.cupRoundsTab')]);
            if (bracketable) views.push(['bracket', I18n.t('leagues.bracketTab')]);
            const picked = (this.state.cupViews || {})[key];
            const live = hasGroups && !(C.results && C.results.length) ? 'groups' : 'rounds';   // the groups until a knockout round is played
            const view = views.some(v => v[0] === picked) ? picked : live;
            const toggle = views.length > 1 ? `<div class="tab-bar" style="margin-bottom:var(--space-3)">${views.map(([k, l]) => `<button class="tab ${view === k ? 'is-active' : ''}" onclick="LeaguesScreen.setCupView('${k}','${key}')">${l}</button>`).join('')}</div>` : '';
            this._bracketComp = this.CUP_KEY_COMP[key];   // the bracket's client counts look its ties up in this cup
            const bodyHtml = view === 'bracket' ? this.cupBracket(C)
                : view === 'groups' ? this.groupStage(key, label)
                : hasGroups ? this.groupCupRounds(key, label) : this.knockoutCup(key, label);
            body.innerHTML = this.compHistLink(this.CUP_KEY_COMP[key]) + toggle + bodyHtml;
        }
    },

    // the small accent number beside a club in a table: how many of your clients play there (a loan
    // counts where he plays). The international tables use the same pill for a national team.
    countPill(n) { return n ? ` <span class="pill pill--accent" style="padding:1px 6px">${n}</span>` : ''; },
    clientsAtClub(clubId) { return GameState.players.filter(p => p.agentId === 'me' && (p.onLoanAt || p.clubId) === clubId).length; },
    ZONE_MAP: { 'zone-promote': 'zone-promote', 'zone-relegate': 'zone-relegate', 'zone-playoff': 'zone-po-up', 'zone-releg-up': 'zone-po-up', 'zone-releg-down': 'zone-po-down' },
    // a hidden final matchday: go and watch its decider, or (no watch left, or it clashes with a final you
    // are going to) wait for the week to move on
    finalHiddenText(div) {
        return I18n.t(typeof Attend !== 'undefined' && Attend.leagueRoundWatchable && !Attend.leagueRoundWatchable(div) ? 'leagues.finalHiddenLater' : 'leagues.finalHidden');
    },
    standingsTable(div) {
        if (!GameState.league || !GameState.league.tables[div]) return `<p class="muted">${I18n.t('leagues.noTable')}</p>`;
        // "Attend the Final": while a title decider in this division is an unwatched invitation, the
        // whole final round is hidden — show the pre-round table (a snapshot) and no champion.
        const hidden = typeof Attend !== 'undefined' && Attend.leagueRoundHidden(div);
        const note = hidden ? `<p class="hint" style="margin-bottom:var(--space-3)"><i class="ti ti-ticket"></i> ${this.finalHiddenText(div)}</p>` : '';
        const rows = hidden ? (Attend.leagueSnapshot(div) || League.sortedTable(div)) : League.sortedTable(div);
        const champ = hidden ? null : (GameState.league.champions && GameState.league.champions[div]);
        const country = divCountry(div);
        const ladder = COUNTRY_DIVS[country] || [];
        const tierIdx = ladder.indexOf(div);
        const relegate = tierIdx >= 0 && tierIdx < ladder.length - 1;
        const relCount = div === 'LEAGUE2' ? 2 : 3, n = rows.length;
        // European-place highlighting (section 5): only the top flight of an implemented association,
        // driven by the same config as qualification. The cup winner is read live, so a row's colour
        // updates automatically once the domestic cup final is played (the overflow cascade shifts).
        const impl = (typeof EUROPE_DATA !== 'undefined') ? EUROPE_DATA.implemented[country] : null;
        let euHL = null, euCupReserved = false;
        if (impl && impl.div === div && typeof Europe !== 'undefined') {
            const cupObj = GameState.league && GameState.league[impl.cupKey];
            // while the cup final is an unwatched invitation, keep its winner out of the Europe-berth
            // highlight too — otherwise the table quietly reveals who won it
            const cupWinner = (cupObj && cupObj.winner && !(typeof Attend !== 'undefined' && Attend.cupWinnerHidden(cupObj))) ? cupObj.winner : null;
            const ids = rows.map(r => r.clubId);
            euHL = Europe.highlightMap(country, ids, cupWinner);
            euCupReserved = Europe.cupBerthReserved(country, ids, cupWinner);
        }
        const pr = League.computeProRel();
        let mk = hidden ? { green: [], blue: [] } : ((pr && pr.marks && pr.marks[div]) || { green: [], blue: [] });
        if (!hidden && !mk.green.length && !mk.blue.length && country === 'England') {
            const ids = rows.map(r => r.clubId);
            if (div === 'Natleague') mk = { green: ids.slice(0, 1), blue: ids.slice(1, 7) };
            else if (['CHAMP', 'LEAGUE1', 'LEAGUE2'].includes(div)) mk = { green: ids.slice(0, 2), blue: ids.slice(2, 6) };
        }
        const body = rows.map((r, i) => {
            const c = Clubs.getClubById(r.clubId);
            const myCount = this.clientsAtClub(r.clubId);
            let zoneKey = '';
            if (hidden) zoneKey = '';   // don't colour promotion/relegation from the (hidden) final round
            else if (country === 'Germany') zoneKey = { 'zone-relegate': 'zone-relegate', 'zone-releg-down': 'zone-releg-down' }[this._raw(country, div, i, n, 'german')] || this._raw(country, div, i, n, 'german');
            else if (country === 'Spain') zoneKey = this._raw(country, div, i, n, 'spanish');
            else if (country === 'Switzerland') zoneKey = this._raw(country, div, i, n, 'swiss');
            else if (country === 'Italy') zoneKey = this._raw(country, div, i, n, 'italian');
            else if (country === 'France') zoneKey = this._raw(country, div, i, n, 'french');
            else if (relegate && i >= n - relCount) zoneKey = 'zone-relegate';
            else if (mk.green.includes(r.clubId)) zoneKey = 'zone-promote';
            else if (mk.blue.includes(r.clubId)) zoneKey = 'zone-playoff';
            const euTag = euHL ? euHL[r.clubId] : null;
            const euInfo = euTag && typeof EUROPE_TAG_INFO !== 'undefined' ? EUROPE_TAG_INFO[euTag] : null;
            const zoneCls = euInfo ? '' : (this.ZONE_MAP[zoneKey] || '');   // European left-bar replaces the promo/releg bar on that row
            // European place shown as a colour strip on the leading edge (left of the position number), like promo/relegation
            const firstTd = euInfo ? `<td style="border-left-color:${euInfo.color}">${i + 1}</td>` : `<td>${i + 1}</td>`;
            return `<tr class="${zoneCls}" onclick="location.hash='${Router.link('clubs', r.clubId).slice(1)}'" style="cursor:pointer">
                ${firstTd}<td class="club-cell">${UI.crest(c)}${c ? c.name : r.clubId}${this.countPill(myCount)}${champ === r.clubId ? ' 🏆' : ''}</td>
                <td class="num">${r.P}</td><td class="num">${r.GF - r.GA > 0 ? '+' : ''}${r.GF - r.GA}</td><td class="num" style="color:var(--text)">${r.Pts}</td></tr>`;
        }).join('');
        return `${note}<div style="overflow-x:auto"><table class="standings"><thead><tr><th>#</th><th>${I18n.t('nego.club')}</th><th class="num">P</th><th class="num">GD</th><th class="num">Pts</th></tr></thead><tbody>${body}</tbody></table></div>
            ${this.euHighlightLegend(euHL, euCupReserved)}
            <p class="hint" style="margin-top:var(--space-3)">${I18n.t('leagues.tableHint')}</p>`;
    },
    // legend for the European-place strips, showing only the tiers this table actually awards
    euHighlightLegend(euHL, cupReserved) {
        if (!euHL || typeof EUROPE_TAG_INFO === 'undefined') return '';
        const used = new Set(Object.values(euHL).map(t => t === 'UELcup' ? 'UEL' : t));
        const order = ['CHAMP', 'U', 'UCLq', 'UEL', 'UELq', 'UECL'];
        const items = order.filter(t => used.has(t)).map(t => `<span style="display:inline-flex;align-items:center;gap:5px"><span style="display:inline-block;width:4px;height:14px;border-radius:1px;background:${EUROPE_TAG_INFO[t].color}"></span>${EUROPE_TAG_INFO[t].label}</span>`).join('');
        if (!items) return '';
        const cupNote = cupReserved ? `<div style="margin-top:4px">${I18n.t('leagues.cupNote')}</div>` : '';
        return `<div class="hint" style="margin-top:var(--space-3)"><strong>${I18n.t('leagues.euQualification')}</strong><div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:5px">${items}</div>${cupNote}<div style="margin-top:4px">${I18n.t('leagues.seeEurope')}</div></div>`;
    },
    _raw(country, div, i, n, kind) {
        const pos = i + 1;
        if (kind === 'german') {
            if (div === 'BUNDES') return pos >= 17 ? 'zone-relegate' : (pos === 16 ? 'zone-releg-down' : '');
            if (div === '2BUNDES') return pos <= 2 ? 'zone-promote' : pos === 3 ? 'zone-releg-up' : pos >= 17 ? 'zone-relegate' : pos === 16 ? 'zone-releg-down' : '';
            if (div === '3LIGA') return pos <= 2 ? 'zone-promote' : pos === 3 ? 'zone-releg-up' : pos >= 17 ? 'zone-relegate' : '';
            if (div === 'REGIONAL1' || div === 'REGIONAL2') return pos <= 4 ? 'zone-promote' : pos >= 21 ? 'zone-relegate' : '';
            if (div === 'REGIONAL3') return pos <= 4 ? 'zone-promote' : '';
        } else if (kind === 'spanish') {
            if (div === 'LaLiga') return pos >= 18 ? 'zone-relegate' : '';
            if (div === 'LaLiga2') return pos <= 2 ? 'zone-promote' : pos <= 6 ? 'zone-releg-up' : pos >= 19 ? 'zone-relegate' : '';
            if (div === 'PrimeraSup' || div === 'PrimeraInf') return pos <= 3 ? 'zone-promote' : pos <= 7 ? 'zone-releg-up' : pos >= 19 ? 'zone-relegate' : '';
            if (div === 'Segunda') return pos <= 3 ? 'zone-promote' : pos <= 7 ? 'zone-releg-up' : '';
        } else if (kind === 'swiss') {
            if (div === 'SuperLeagueCH') return pos === 12 ? 'zone-relegate' : pos === 11 ? 'zone-releg-down' : '';
            if (div === 'ChallengeLeague') return pos === 1 ? 'zone-promote' : pos === 2 ? 'zone-releg-up' : pos === 10 ? 'zone-relegate' : pos === 9 ? 'zone-releg-down' : '';
            if (div === 'PromotionLeague') return pos === 1 ? 'zone-promote' : pos === 2 ? 'zone-releg-up' : pos >= 16 ? 'zone-relegate' : '';
            if (div === '1.LigaCH') return pos <= 2 ? 'zone-promote' : pos <= 6 ? 'zone-releg-up' : pos >= 21 ? 'zone-relegate' : '';
            if (div === '2.LigaCH') return pos <= 3 ? 'zone-promote' : pos <= 7 ? 'zone-releg-up' : '';
        } else if (kind === 'italian') {
            // full colour = direct up/down; light green = promotion play-off; light red = relegation play-out
            if (div === 'SerieA') return pos >= 18 ? 'zone-relegate' : '';
            if (div === 'SerieB') return pos <= 2 ? 'zone-promote' : pos <= 8 ? 'zone-releg-up' : pos >= 18 ? 'zone-relegate' : (pos === 16 || pos === 17) ? 'zone-releg-down' : '';
            if (div === 'SerieC') return pos <= 3 ? 'zone-promote' : pos <= 9 ? 'zone-releg-up' : pos >= 22 ? 'zone-relegate' : (pos === 20 || pos === 21) ? 'zone-releg-down' : '';
            if (div === 'SerieD') return pos <= 3 ? 'zone-promote' : pos <= 9 ? 'zone-releg-up' : '';
        } else if (kind === 'french') {
            // full colour = direct up/down; light green = promotion play-off bracket; light red = barrage
            if (div === 'Ligue1') return pos >= 17 ? 'zone-relegate' : pos === 16 ? 'zone-releg-down' : '';
            if (div === 'Ligue2') return pos <= 2 ? 'zone-promote' : pos <= 5 ? 'zone-releg-up' : pos >= 17 ? 'zone-relegate' : pos === 16 ? 'zone-releg-down' : '';
            if (div === 'Ligue3') return pos <= 2 ? 'zone-promote' : pos <= 5 ? 'zone-releg-up' : pos >= 16 ? 'zone-relegate' : pos === 15 ? 'zone-releg-down' : '';
            if (div === 'Ligue4') return pos <= 3 ? 'zone-promote' : pos <= 6 ? 'zone-releg-up' : pos >= 19 ? 'zone-relegate' : pos === 18 ? 'zone-releg-down' : '';
            if (div === 'Ligue5') return pos <= 4 ? 'zone-promote' : pos <= 7 ? 'zone-releg-up' : '';
        }
        return '';
    },

    // Two-leg ties: rather than spelling out "Aggregate: X" and "Advances: Y" as two
    // extra lines under every tie, the advancing side's name is just highlighted (mint)
    // on the return-leg row itself — the scores are right there to add up if you want
    // to. Every tie (bye, single-match, or two-leg) is wrapped in .tie-block so
    // different fixtures in the same round get a clear separator between them.
    // One fixture row: your clients' count at each edge (MatchView), the two sides and the score in
    // between. o: { m: the match for MatchView.badges, home, away, score, hCls, aCls, scoreCls, label }
    fxRow(o) {
        const x = MatchView.info(o.m), lab = o.label != null;
        // a match your clients played in: the score itself opens the match sheet too
        const score = x.open
            ? `<button type="button" class="fx-score fx-score--tap${o.scoreCls ? ' ' + o.scoreCls : ''}" onclick="event.stopPropagation();event.preventDefault();MatchView.open(${x.open.i},'${x.open.side}')" aria-label="${MatchView.esc(I18n.t('mv.openAria', { n: x.open.n }))}">${o.score}</button>`
            : `<span class="fx-score${o.scoreCls ? ' ' + o.scoreCls : ''}">${o.score}</span>`;
        return `<div class="fixture${lab ? ' fixture--labeled' : ''}">${lab ? `<span class="fx-label">${o.label}</span>` : ''}${x.left}<span class="fx-home ${o.hCls || ''}">${o.home}</span>${score}<span class="fx-away ${o.aCls || ''}">${o.away}</span>${x.right}</div>`;
    },
    // comp / label / week: what the match sheet says the game was (comp also narrows the client lookup)
    tie(t, comp, label, week) {
        if (!t) return '';
        const lk = id => `<a href="${Router.link('clubs', id)}" style="color:inherit">${UI.clubName(id)}</a>`;
        const mm = (h, a, hg, ag, extra) => Object.assign({ h, a, hg, ag, comp, label, week }, extra || {});
        // "Attend the Final": a final you're invited to but haven't watched keeps its result hidden
        // so the Competitions tab can't spoil it (see Attend / the inbox overview).
        if (t._attendId && typeof Attend !== 'undefined' && Attend.isHidden(t._attendId))
            return `<div class="tie-block">${this.fxRow({ m: null, home: lk(t.h), away: lk(t.a), score: `<span style="font-size:var(--fs-xs)">${I18n.t('leagues.notPlayedYet')}</span>`, scoreCls: 'muted' })}</div>`;
        if (t.bye) return `<div class="tie-block">${this.fxRow({ m: null, home: lk(t.h), hCls: 'fx-win', away: '', score: I18n.t('leagues.bye'), scoreCls: 'muted' })}</div>`;
        if (t.leg1) {
            const l1 = t.leg1, l2 = t.leg2;
            // decided on penalties (level on aggregate): show the definitive shootout score in red
            const penTag = t.pens ? ` <span style="color:var(--danger);font-size:9.5px;white-space:nowrap">(${I18n.t('leagues.pens')} ${League.penFixPair(t.pens.a, t.pens.b).join('–')})</span>` : '';
            const leg = (label, l, highlight) => {
                const hw = highlight && t.winner === l.h, aw = highlight && t.winner === l.a;
                return this.fxRow({ m: mm(l.h, l.a, l.hg, l.ag), label: label + (highlight ? penTag : ''), home: lk(l.h), hCls: hw ? 'fx-adv' : '', score: `${l.hg}–${l.ag}`, away: lk(l.a), aCls: aw ? 'fx-adv' : '' });
            };
            // a European knockout tie can be mid-round: leg 1 played, leg 2 still to come
            if (!l2) {
                const pending = this.fxRow({ m: mm(l1.a, l1.h, null, null), label: I18n.t('leagues.leg2'), home: lk(l1.a), hCls: 'muted', score: I18n.t('leagues.toCome'), scoreCls: 'muted', away: lk(l1.h), aCls: 'muted' });
                return `<div class="tie-block">${leg(I18n.t('leagues.leg1'), l1, false)}${pending}</div>`;
            }
            return `<div class="tie-block">${leg(I18n.t('leagues.leg1'), l1, false)}${leg(I18n.t('leagues.leg2'), l2, true)}</div>`;
        }
        const hw = t.winner === t.h, aw = t.winner === t.a;
        // single-match cup tie: penalties show the definitive shootout score, extra time a plain (ET)
        // — both in red, next to the result (the score already includes any ET goals)
        const penTag = t.pens ? ` <span style="color:var(--danger);font-size:var(--fs-xs);white-space:nowrap">(${I18n.t('leagues.pens')} ${League.penFixPair(t.pens.h, t.pens.a).join('–')})</span>`
            : t.et ? ` <span style="color:var(--danger);font-size:var(--fs-xs);white-space:nowrap">(${I18n.t('leagues.etTag')})</span>` : '';
        const plainPen = t.pens ? ` (${I18n.t('leagues.pens')} ${League.penFixPair(t.pens.h, t.pens.a).join('–')})` : t.et ? ` (${I18n.t('leagues.etTag')})` : '';
        return `<div class="tie-block">${this.fxRow({ m: mm(t.h, t.a, t.hg, t.ag, { scoreText: `${t.hg}–${t.ag}${plainPen}` }), home: lk(t.h), hCls: hw ? 'fx-win' : '', score: `${t.hg}–${t.ag}${penTag}`, away: lk(t.a), aCls: aw ? 'fx-win' : '' })}</div>`;
    },
    cupBlurb(key) {
        const k = 'leagues.cupBlurb.' + key;
        const b = I18n.t(k);
        return b !== k ? `<p class="hint" style="margin-bottom:var(--space-4)">${b}</p>` : '';
    },
    knockoutCup(key, label) {
        const C = (GameState.league && GameState.league[key]) || (GameState.lastSeasonReport && GameState.lastSeasonReport[key]);
        const blurb = this.cupBlurb(key);
        if (!C || !C.results || !C.results.length) return `${blurb}<p class="hint">${I18n.t('leagues.notKickedOff', { label })}</p>`;
        const winner = (C.winner && !(typeof Attend !== 'undefined' && Attend.cupWinnerHidden(C))) ? `<div class="result ok" style="text-align:center">${I18n.t('leagues.winnerLine', { club: UI.clubName(C.winner) })}</div>` : '';
        const rounds = C.results.slice().reverse().map(r => `<div class="section-label">${r.roundKey ? I18n.t(r.roundKey) : r.round} <span class="muted" style="font-weight:400">· ${I18n.t('leagues.wkShort')} ${r.week}</span></div><div class="fcard">${r.ties.map(t => this.tie(t, this.CUP_KEY_COMP[key], label, r.week)).join('')}</div>`).join('');
        return `${blurb}${winner}${rounds}`;
    },
    _cupObj(key) { return (GameState.league && GameState.league[key]) || (GameState.lastSeasonReport && GameState.lastSeasonReport[key]) || null; },
    // a group-phase cup's first tab: the group tables (qualifiers in green, your clients counted beside each club)
    groupStage(key, label) {
        const K = this._cupObj(key);
        const blurb = this.cupBlurb(key);
        if (!K || !K.groups) return `${blurb}<p class="hint">${I18n.t('leagues.notStarted', { label })}</p>`;
        const qual = key === 'llc' ? 2 : 1;   // how many per group are highlighted as qualifiers
        const groups = K.groups.map((g, i) => {
            const t = League._kSort(g.table);
            const rows = t.map((r, j) => `<a href="${Router.link('clubs', r.clubId)}" class="frow" style="cursor:pointer;${j < qual && K.groupDone ? 'color:var(--state-good)' : ''}"><span class="frow__k">${UI.clubName(r.clubId)}${this.countPill(this.clientsAtClub(r.clubId))}</span><span class="frow__v">${r.P}p · ${r.GF - r.GA > 0 ? '+' : ''}${r.GF - r.GA} · ${r.Pts}pts</span></a>`).join('');
            return `<div class="fcard" style="padding:8px 12px"><div class="frow__k" style="font-weight:var(--weight-semibold);color:var(--text);padding:4px 0">${I18n.t('leagues.groupN', { n: i + 1 })}</div>${rows}</div>`;
        }).join('');
        return `${blurb}<div class="section-label">${I18n.t('leagues.groupStage')}</div>${groups}`;
    },
    // its second tab: every knockout round (newest first, like every other cup), and the winner
    groupCupRounds(key, label) {
        const K = this._cupObj(key);
        if (!K) return `<p class="hint">${I18n.t('leagues.notStarted', { label })}</p>`;
        const winner = (K.winner && !(typeof Attend !== 'undefined' && Attend.cupWinnerHidden(K))) ? `<div class="result ok" style="text-align:center">${I18n.t('leagues.winnerLine', { club: UI.clubName(K.winner) })}</div>` : '';
        const ko = (K.results || []).slice().reverse().map(r => `<div class="section-label">${r.roundKey ? I18n.t(r.roundKey) : r.round} <span class="muted" style="font-weight:400">· ${I18n.t('leagues.wkShort')} ${r.week}</span></div><div class="fcard">${r.ties.map(t => this.tie(t, this.CUP_KEY_COMP[key], label, r.week)).join('')}</div>`).join('');
        return ko ? winner + ko : `<p class="hint">${I18n.t('leagues.koAfterGroups')}</p>`;
    },
    // (kept for callers expecting the old one-page view: group tables, then the knockout rounds)
    groupCup(key, label) { return this.groupStage(key, label) + this.groupCupRounds(key, label); },

    // ---- per-league fixtures, one matchday at a time (dropdown top-right) ----
    // Domestic leagues keep only the fixture schedule and the aggregate table (individual match
    // scores aren't stored), so this shows the pairings for every matchday; played matchdays are
    // tagged. The full round-robin already lives in GameState.league.schedule, so this is cheap.
    leagueFixtures(div) {
        const L = GameState.league, s = L && L.schedule && L.schedule[div];
        if (!s || !s.length) return `<p class="hint">${I18n.t('leagues.fixturesDraw')}</p>`;
        const total = s.length, done = (L.mdIndex && L.mdIndex[div]) || 0;
        let md = this.state.leagueMd; if (!md || md < 1 || md > total) md = Math.min(total, done + 1);
        // the final round is withheld while it holds an unwatched title/promotion decider you're invited to
        const finalHidden = md === total && typeof Attend !== 'undefined' && Attend.leagueRoundHidden(div);
        const played = md <= done && !finalHidden;
        const opts = Array.from({ length: total }, (_, i) => `<option value="${i + 1}" ${i + 1 === md ? 'selected' : ''}>${I18n.t('leagues.matchdayN', { n: i + 1 })}</option>`).join('');
        const note = finalHidden ? `<p class="hint" style="margin-bottom:var(--space-3)"><i class="ti ti-ticket"></i> ${this.finalHiddenText(div)}</p>` : '';
        const header = `<div class="flex-row" style="justify-content:space-between;align-items:center;margin-bottom:var(--space-3)">
            <div class="section-label" style="margin:0">${I18n.t('leagues.matchdayN', { n: md })}${played ? ` <span class="muted" style="font-weight:400">${I18n.t('leagues.playedTag')}</span>` : ''}</div>
            <select class="select-input" style="width:auto" onchange="LeaguesScreen.setLeagueMd(+this.value)">${opts}</select></div>`;
        const lk = id => `<a href="${Router.link('clubs', id)}" style="color:inherit">${UI.clubName(id)}</a>`;
        const res = (!finalHidden && L.results && L.results[div] && L.results[div][md - 1]) || null;   // this season's stored scores, if any (withheld while the final round is a hidden decider)
        const week = League.mdWeek ? League.mdWeek(total, md - 1) : null, label = compName(div);
        const fx = (s[md - 1] || []).map(([h, a], i) => {
            const sc = res && res[i];
            if (sc) {
                const hw = sc[0] > sc[1], aw = sc[1] > sc[0];
                return this.fxRow({ m: { h, a, hg: sc[0], ag: sc[1], comp: div, label, week }, home: lk(h), hCls: hw ? 'fx-win' : '', score: `${sc[0]}–${sc[1]}`, away: lk(a), aCls: aw ? 'fx-win' : '' });
            }
            return this.fxRow({ m: { h, a, hg: null, ag: null }, home: lk(h), score: I18n.t('livesim.vs'), scoreCls: 'muted', away: lk(a) });
        }).join('');
        return note + header + `<div class="fcard">${fx || `<p class="hint">${I18n.t('leagues.noFixtures')}</p>`}</div>`;
    },
    // ---- this season's stats of your clients in one league (dropdown top right picks the stat) ----
    // Only league games count. A client who played for two clubs in this division this season has his
    // numbers summed, with both clubs shown (the one he is at now first). Clean sheets list keepers only.
    STAT_VIEWS: {
        goals: [['apps', 'goals'], 'goals'],
        assists: [['apps', 'assists'], 'assists'],
        cs: [['apps', 'cs'], 'cs'],
        avg: [['apps', 'avg'], 'avg'],
        discipline: [['apps', 'yellow', 'red', 'disc'], 'disc'],
    },
    statRows(div) {
        const year = GameState.seasonStartYear;
        return Agency.clients().map(p => {
            const a = blankComp(), clubs = [];
            seasonStints(p, year).forEach(st => {
                const c = st.comps[div]; if (!c || !c.apps) return;
                addComp(a, c);
                if (!clubs.includes(st.clubId)) clubs.push(st.clubId);
            });
            if (!a.apps) return null;
            a.avg = a.ratingSum / a.apps;
            // the club he plays for now goes first, the rest newest first (stints are in time order)
            const now = p.onLoanAt || p.clubId;
            clubs.reverse().sort((x, y) => (y === now) - (x === now));
            return { p, apps: a.apps, goals: a.goals, assists: a.assists, cs: a.cs || 0, yellow: a.yellow, red: a.red, avg: a.avg, clubs };
        }).filter(Boolean);
    },
    leagueStats(div) {
        // while the final round is held back for a final you're invited to, its goals would give it away
        if (typeof Attend !== 'undefined' && Attend.leagueRoundHidden(div)) return `<p class="hint"><i class="ti ti-ticket"></i> ${this.finalHiddenText(div)}</p>`;
        const st = this.state.lgStat = this.state.lgStat || { stat: 'goals', col: 'goals', dir: 'desc' };
        if (!this.STAT_VIEWS[st.stat]) { st.stat = 'goals'; st.col = 'goals'; st.dir = 'desc'; }
        const v = this.STAT_VIEWS[st.stat];
        let rows = this.statRows(div);
        if (st.stat === 'cs') rows = rows.filter(r => r.p.position === 'GK');
        rows = GridTable.sort(rows, v[0], st);
        const opts = Object.keys(this.STAT_VIEWS).map(k => `<option value="${k}" ${st.stat === k ? 'selected' : ''}>${I18n.t('leagues.stat.' + k)}</option>`).join('');
        const header = `<div class="flex-row" style="justify-content:space-between;align-items:center;margin-bottom:var(--space-3)">
            <div class="section-label" style="margin:0">${I18n.t('leagues.stat.' + st.stat)} <span class="muted" style="font-weight:400">· ${GameState.seasonLabel()}</span></div>
            <select class="select-input" style="width:auto" onchange="LeaguesScreen.setLgStat(this.value)">${opts}</select></div>`;
        if (!rows.length) return header + `<p class="hint">${I18n.t(st.stat === 'cs' ? 'leagues.stat.noKeepers' : 'leagues.stat.none')}</p>`;
        const clubLinks = r => `<span class="gt-clubs">${r.clubs.map(id => `<a href="${Router.link('clubs', id)}" onclick="event.stopPropagation()">${UI.crest(Clubs.getClubById(id) || { name: UI.clubName(id), colors: { primary: '#5A626D' } })}${UI.esc(UI.clubShort(id))}</a>`).join('')}</span>`;
        return header + GridTable.html({ rows, cols: v[0], st, onSort: 'LeaguesScreen.sortLgStat', sub: clubLinks,
            link: () => null })
            + `<p class="hint" style="margin-top:var(--space-3)">${I18n.t(st.stat === 'discipline' ? 'leagues.stat.discHint' : 'leagues.stat.hint')}</p>`;
    },
    setLgStat(k) { const v = this.STAT_VIEWS[k]; this.state.lgStat = { stat: k, col: v ? v[1] : 'goals', dir: 'desc' }; this.renderSection(); },
    sortLgStat(col) { GridTable.nextSort(this.state.lgStat, col); this.renderSection(); },

    // ---- Achievements tab: the real-life records of a league, a competition or a national team, for
    // your clients to break (js/league-records.js). All-time records add up a client's whole career
    // there; season records his best season. Each broken record pays +1 reputation, collected here.
    // The national team's tab on the Nation screen is this same function (NT_<nation> divisions).
    LR_ICONS: { apps: 'ti-shirt', goals: 'ti-target-arrow', assists: 'ti-send', cs: 'ti-shield-check', titles: 'ti-trophy',
        goalsSeason: 'ti-target-arrow', assistsSeason: 'ti-send', csSeason: 'ti-shield-check',
        caps: 'ti-shirt', wcGoals: 'ti-target-arrow', wcAssists: 'ti-send', contGoals: 'ti-target-arrow', contAssists: 'ti-send' },
    leagueRecords(div) {
        const LR = LeagueRecords, D = LR.data()[div]; if (!D) return '';
        const nat = LR.isNation(div), natClients = nat && typeof Agency !== 'undefined' ? LR._clientsFor(div, Agency.clients()).length : 0;
        const s = LR.state(), best = LR.best(div), c = LR.counts(div), full = LR.prestigeFull();
        const pct = c.total ? Math.round(c.broken / c.total * 100) : 0;
        const claimIds = LR.claimable(div);
        const head = `<div class="lr-head">
            <div class="lr-prog"><div class="lr-bar"><span style="width:${pct}%"></span></div>
            <span class="lr-progtxt">${I18n.t('lr.progress', { n: c.broken, total: c.total })}</span></div>
            <p class="lr-intro">${I18n.t(nat ? 'lr.introNat' : LR.isLeague(div) ? 'lr.intro' : 'lr.introComp')}</p>
            ${claimIds.length > 1 ? `<button class="btn btn--primary" style="width:100%;margin-top:var(--space-2)" onclick="LeaguesScreen.collectAllRecords('${div}')"><i class="ti ti-sparkles"></i>${I18n.t('lr.collectAll', { n: claimIds.length })}</button>` : ''}
            ${claimIds.length && full ? `<p class="lr-full"><i class="ti ti-info-circle"></i> ${I18n.t('lr.fullHint', { cap: Agency.PRESTIGE_CAP })}</p>` : ''}
        </div>`;
        const row = (k, labelKey) => {
            const rec = LR.record(div, k), id = LR.id(div, k), br = s.broken[id], got = !!s.collected[id];
            const b = best[k], chaser = b && !(br && b.p.id === br.pid) ? b : null;
            const lines = [];
            if (br) {
                // the record is now a client's: his number, and what the real one was and who set it
                // (when a names pack is imported): "Real-life record: 71 (A. Player)"
                const realBy = rec.real > 0 ? LR.holderName(div, k) : null;
                lines.push(`<span class="lr-who lr-who--held"><i class="ti ti-award"></i>${I18n.t('lr.heldBy', { name: UI.esc(br.name), season: GameState.seasonLabelFor(br.year) })}</span>`);
                lines.push(`<span class="lr-real">${I18n.t('lr.realWas', { v: rec.real })}${realBy ? ` (${UI.esc(this.lrHolders(realBy))})` : ''}</span>`);
            } else if (rec.real === 0) {
                // nobody has done it yet: whoever does it first sets the record
                lines.push(`<span class="lr-real">${I18n.t('lr.zeroRecord')}</span>`);
            } else if (rec.name) {
                lines.push(`<span class="lr-real">${UI.esc(this.lrHolders(rec.name))}</span>`);
            }
            if (chaser) {
                const w = rec.v > 0 ? Math.min(100, Math.round(chaser.v / rec.v * 100)) : 100;
                lines.push(`<span class="lr-who"><a href="${Router.link('client', chaser.p.id)}">${UI.esc(chaser.p.name)}</a> · ${chaser.v} / ${rec.v}</span><span class="lr-mini"><span style="width:${w}%"></span></span>`);
            } else if (!br) {
                // a national team: only when none of your clients plays for it (one who does, at 0 so far, is no news)
                if (!nat || !natClients) lines.push(`<span class="lr-who lr-who--none">${I18n.t(nat ? 'lr.noClientNat' : 'lr.noClient')}</span>`);
            }
            const right = !br ? `<span class="lr-reward">+${LR.REWARD} <i class="ti ti-star"></i></span>`
                : got ? `<span class="lr-done"><i class="ti ti-circle-check"></i>${I18n.t('lr.collected')}</span>`
                : `<button class="lr-collect" onclick="LeaguesScreen.collectRecord('${div}','${k}')">${I18n.t('lr.collect', { n: LR.REWARD })}</button>`;
            const state = br ? (got ? ' lr-row--done' : ' lr-row--claim') : '';
            return `<div class="lr-row${state}">
                <i class="ti ${this.LR_ICONS[k]} lr-ico"></i>
                <div class="lr-main"><div class="lr-name">${I18n.t(labelKey)}</div>${lines.join('')}</div>
                <div class="lr-side"><span class="lr-target">${rec.v}</span>${right}</div></div>`;
        };
        const groups = LR.groups(div).map(g => `<div class="section-label" style="margin-top:var(--space-4)">${UI.esc(g.label)}</div>
            <div class="card lr-card">${g.keys.map(k => row(k, LR.rowKey(div, k))).join('')}</div>`).join('');
        const cup = nat ? LR.contCupOf(LR.nationOf(div)) : null;
        const hint = nat ? I18n.t('lr.hintNat', { wc: compName('INTL_WC'), cup: cup ? compName(cup) : '' })
            : I18n.t(LR.isLeague(div) ? 'lr.hint' : LR.isIntl(div) ? 'lr.hintIntl' : 'lr.hintComp');
        return head + groups + `<p class="hint" style="margin-top:var(--space-3)">${hint}</p>`;
    },
    // an imported holder line ("A, B, C, D") kept to two names: "A, B +2"
    lrHolders(str) {
        const names = String(str).split(/\s*,\s*/).filter(Boolean);
        return names.length > 2 ? names.slice(0, 2).join(', ') + ' +' + (names.length - 2) : names.join(', ');
    },
    // only #lgSection is redrawn, so the screen keeps its scroll position; the row turning to
    // "Collected" (and the Prestige count on the Reputation screen) is the feedback. A national team's
    // records sit on the Nation screen instead: Router.refresh redraws it where it was scrolled to.
    // With reputation at its limit and Prestige at 5.0 a claim pays nothing: it asks first (_wasteSheet).
    collectRecord(div, key, waste) { this._collect(div, [key], waste); },
    // "Collect all" pays out what there is room for, then asks about the rest
    collectAllRecords(div, waste) { this._collect(div, LeagueRecords.claimable(div).map(id => id.split(':')[1]), waste); },
    _collect(div, keys, waste) {
        const rest = [];
        let n = 0;
        keys.forEach(k => { const r = LeagueRecords.collect(div, k, waste); if (r.ok) n++; else if (r.full) rest.push(k); });
        if (n) { GameState.save(); if (typeof Sound !== 'undefined') Sound.play('cash'); }
        if (waste) Router.closeSheet();
        if (n) this._redrawRecords(div);
        if (rest.length) this._wasteSheet(div, rest);
    },
    _wasteSheet(div, keys) {
        const n = keys.length * LeagueRecords.REWARD;
        const go = keys.length > 1 ? `LeaguesScreen.collectAllRecords('${div}',true)` : `LeaguesScreen.collectRecord('${div}','${keys[0]}',true)`;
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t(keys.length > 1 ? 'lr.wasteN' : 'lr.waste', { n })}</div>
            <p class="hint">${I18n.t('lr.wasteWhy', { cap: Agency.PRESTIGE_CAP })}</p>
            <div class="flex-row" style="margin-top:var(--space-4)"><button class="btn btn--ghost" onclick="${go}">${I18n.t('lr.claim')}</button>
            <button class="btn btn--primary" onclick="Router.closeSheet()">${I18n.t('common.cancel')}</button></div>`);
    },
    _redrawRecords(div) {
        if (LeagueRecords.isNation(div) || !document.getElementById('lgSection')) Router.refresh();
        else this.renderSection();
    },

    // ---- bracket boxes: both sides of a tie, the winner in green, each with its goals ----
    // A club's goals in a tie (both legs for a two-legged one), or null when not played / hidden.
    tieGoals(t, id) {
        if (!t || t.bye || !id) return null;
        if (t._attendId && typeof Attend !== 'undefined' && Attend.isHidden(t._attendId)) return null;
        if (t.leg1) {
            let g = 0;
            [t.leg1, t.leg2].forEach(l => { if (!l) return; if (l.h === id) g += l.hg; else if (l.a === id) g += l.ag; });
            return g;
        }
        if (t.hg == null) return null;
        return t.h === id ? t.hg : t.a === id ? t.ag : null;
    },
    // a club's shootout score: single matches store { h, a }, two-legged ties { a, b } by t.a / t.b
    tiePens(t, id) {
        if (!t || !t.pens || this.tieGoals(t, id) == null) return null;
        const P = t.pens;
        if (P.h != null) return t.h === id ? P.h : P.a;
        return t.a === id ? P.a : P.b;
    },
    // Your clients in a bracket box: before each club, how many of yours played for it in the tie (gold;
    // both legs of a two-legged tie counted once each) or, for a tie still to come, how many are at the
    // club (dashed). A box with one of your clubs gets a gold outline, and a played one opens the match
    // sheet (the second leg of a two-legged tie, else the first). Comp: the competition being shown.
    _bracketClients(t, aid, bid, comp) {
        const out = { [aid]: 0, [bid]: 0, played: false, open: null };
        if (!t || t.bye) { [aid, bid].forEach(id => { if (id) out[id] = this.clientsAtClub(id); }); return out; }
        if (t._attendId && typeof Attend !== 'undefined' && Attend.isHidden(t._attendId)) return out;
        const legs = t.leg1 ? [t.leg1, t.leg2].filter(Boolean) : (t.hg != null ? [t] : []);
        if (!legs.length) { [aid, bid].forEach(id => { if (id) out[id] = this.clientsAtClub(id); }); return out; }
        out.played = true;
        const seen = { [aid]: new Set(), [bid]: new Set() };
        legs.forEach(l => {
            const e = MatchView.clubEntry(l.h, l.a, l.hg, l.ag, comp); if (!e) return;
            e.clients.forEach(c => { const club = c.side === 'home' ? l.h : l.a; if (seen[club]) seen[club].add(c.id); });
            out.open = { h: l.h, a: l.a, hg: l.hg, ag: l.ag, comp, label: comp ? compName(comp) : '', entry: e };
        });
        out[aid] = seen[aid].size; out[bid] = seen[bid].size;
        return out;
    },
    bracketBox(t, aid, bid, winId, ph, comp) {
        comp = comp || this._bracketComp;
        const hidden = t && t._attendId && typeof Attend !== 'undefined' && Attend.isHidden(t._attendId);
        const cl = this._bracketClients(t, aid, bid, comp);
        const chip = id => { const n = id ? cl[id] : 0; return n ? `<span class="br-cnt ${cl.played ? 'br-cnt--on' : 'br-cnt--soon'}">${n}</span>` : '<span class="br-cnt"></span>'; };
        const side = id => {
            const win = !hidden && id && winId && id === winId, g = this.tieGoals(t, id), p = this.tiePens(t, id);
            const txt = id ? UI.clubName(id) : (ph || I18n.t('leagues.tbd'));
            return `<span class="br-side${win ? ' br-win' : ''}${id ? '' : ' br-tbd'}">${chip(id)}<span class="br-name">${txt}</span>${g != null ? `<span class="br-g">${g}${p != null ? `<small> (${p})</small>` : ''}</span>` : ''}</span>`;
        };
        const mine = (aid && cl[aid]) || (bid && cl[bid]);
        const inner = `${side(aid)}<span class="br-sep"></span>${side(bid)}`;
        if (cl.open && mine) {
            const i = MatchView._reg1(cl.open), sideOpen = cl.open.h === aid ? (cl[aid] ? 'home' : 'away') : (cl[aid] ? 'away' : 'home');
            return `<button type="button" class="br-box br-mine br-tap" onclick="MatchView.open(${i},'${sideOpen}')">${inner}</button>`;
        }
        return `<div class="br-box${mine ? ' br-mine' : ''}">${inner}</div>`;
    },
    // ---- national-cup bracket (Round of 16 → final), mirroring the European bracket ----
    // Only kicks in once the field has narrowed to 16/8/4 (8/4/2 ties); each column is the round's
    // actual ties (winner highlighted), with placeholders for rounds not yet drawn.
    cupBracket(C) {
        if (!C || !C.results || !C.results.length) return `<p class="hint">${I18n.t('leagues.cupBracketLater')}</p>`;
        const byN = {};
        C.results.forEach(r => { const n = (r.ties || []).length; if (n === 8 || n === 4 || n === 2 || n === 1) byN[n] = r; });
        const start = byN[8] ? 8 : byN[4] ? 4 : byN[2] ? 2 : 0;
        if (!start) return `<p class="hint">${I18n.t('leagues.cupBracketLater')}</p>`;
        const pair = t => t.bye ? [t.h, null, t.h] : t.leg1 ? [t.leg1.h, t.leg1.a, t.winner] : [t.h, t.a, t.winner];
        // each club with its goals (both legs added up for a two-legged tie) and, after a shootout, its penalties
        const box = t => { const [a, b, w] = pair(t); return this.bracketBox(t, a, b, w); };
        const col = (title, cells) => `<div style="display:flex;flex-direction:column;min-width:150px;flex:none"><div style="font-size:var(--fs-xs);text-transform:uppercase;letter-spacing:var(--tracking-caps);color:var(--text-secondary);text-align:center;margin-bottom:8px">${title}</div><div style="display:flex;flex-direction:column;justify-content:space-around;gap:8px;flex:1;min-height:470px">${cells}</div></div>`;
        const labelKey = { 8: 'r16Tab', 4: 'qfTab', 2: 'sfTab', 1: 'final' };
        const cols = [];
        for (let n = start; n >= 1; n = n / 2) {
            const r = byN[n];
            const cells = r ? r.ties.map(t => box(t)).join('') : Array.from({ length: n }, () => this.bracketBox(null, null, null, null)).join('');
            cols.push(col(I18n.t('leagues.' + labelKey[n]), cells));
        }
        return `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('leagues.everyPath')}</p>
            <div style="overflow-x:auto;-webkit-overflow-scrolling:touch"><div style="display:flex;gap:14px;min-width:max-content;padding:2px 2px 6px">${cols.join('')}</div></div>`;
    },

    // ---- play-offs (this season's own only — never a stale prior-season carryover) ----
    relegTie(t) {
        if (!t) return `<p class="muted">${I18n.t('leagues.notYet46')}</p>`;
        const nm = id => `<a href="${Router.link('clubs', id)}" style="color:inherit">${UI.clubName(id)}</a>`;
        const l1 = t.leg1, l2 = t.leg2;
        const pens = t.pens ? ` <span style="color:var(--danger);font-size:var(--fs-xs);white-space:nowrap">(${I18n.t('leagues.pens')} ${League.penFixPair(t.pens.a, t.pens.b).join('–')})</span>` : '';
        const pl = I18n.t('leagues.playoffs');
        const leg = (label, l) => this.fxRow({ m: { h: l.h, a: l.a, hg: l.hg, ag: l.ag, label: pl, week: 46 }, label, home: nm(l.h), score: `${l.hg}–${l.ag}`, away: nm(l.a) });
        // an unwatched invited decider: keep leg 2, the aggregate and the winner hidden
        if (t._attendId && typeof Attend !== 'undefined' && Attend.isHidden(t._attendId))
            return `${leg(I18n.t('leagues.leg1'), l1)}${this.fxRow({ m: null, label: I18n.t('leagues.leg2'), home: nm(l2.h), score: `<span style="font-size:var(--fs-xs)">${I18n.t('leagues.notPlayedYet')}</span>`, scoreCls: 'muted', away: nm(l2.a) })}`;
        return `${leg(I18n.t('leagues.leg1'), l1)}${leg(I18n.t('leagues.leg2'), l2)}
            <div class="frow"><span class="frow__k">${I18n.t('leagues.aggregate')}</span><span class="frow__v">${UI.clubName(t.a)} ${t.aggA}–${t.aggB} ${UI.clubName(t.b)}${pens}</span></div>
            <div class="frow"><span class="frow__k">${I18n.t('leagues.winnerLabel')}</span><span class="frow__v" style="color:var(--state-good)">🏆 ${UI.clubName(t.winner)}</span></div>`;
    },
    // Every play-off of a country as a block tagged with the divisions it involves: a promotion
    // play-off belongs to its own division, a relegation play-off / barrage / play-out to both
    // divisions it connects. { divs, ready (played or drawn), html }
    playoffBlocks(country) {
        const L = GameState.league || {}, out = [];
        const add = (divs, ready, html) => out.push({ divs, ready: !!ready, html });
        const sec = t => `<div class="section-label">${t}</div>`;
        const hd = t => `<div class="frow__k" style="padding:6px 0;font-weight:var(--weight-semibold);color:var(--text)">${t}</div>`;
        const notYet = `<p class="hint">${I18n.t('leagues.notYet46')}</p>`;
        const hiddenFinal = f => typeof Attend !== 'undefined' && Attend.poFinalHidden(f);
        const promoted = po => po.winner && !hiddenFinal(po.final) ? `<div class="frow"><span class="frow__k">${I18n.t('leagues.promoted')}</span><span class="frow__v" style="color:var(--state-good)">🏆 ${UI.clubName(po.winner)}</span></div>` : '';
        const P = L.playoffs || {};
        const promoTitle = div => I18n.t('leagues.promoPlayoff', { comp: COMPETITIONS[div].name });
        if (country === 'Germany') {
            const G = L.germanReleg;
            add(['BUNDES', '2BUNDES'], G, sec(`${compName('BUNDES')} / ${compName('2BUNDES')}`) + (G ? `<div class="fcard">${this.relegTie(G.top)}</div>` : notYet));
            add(['2BUNDES', '3LIGA'], G, sec(`${compName('2BUNDES')} / ${compName('3LIGA')}`) + (G ? `<div class="fcard">${this.relegTie(G.bottom)}</div>` : notYet));
        } else if (country === 'Spain') {
            ['LaLiga2', 'PrimeraSup', 'PrimeraInf', 'Segunda'].forEach(div => {
                const po = P[div];
                add([div], po, sec(promoTitle(div)) + (po ? `<div class="fcard">${hd(I18n.t('leagues.semis'))}${(po.sf || []).map(t => this.tie2Leg(t)).join('')}${hd(I18n.t('leagues.final'))}${this.tie2Leg(po.final)}${promoted(po)}</div>` : notYet));
            });
        } else if (country === 'Switzerland') {
            const bar = L.swissBarrage;
            add(['SuperLeagueCH', 'ChallengeLeague'], bar, sec('Barrage — Super League / Challenge League') + (bar ? `<div class="fcard">${this.relegTie(bar.top)}</div>` : notYet));
            add(['ChallengeLeague', 'PromotionLeague'], bar, sec('Barrage — Challenge League / Promotion League') + (bar ? `<div class="fcard">${this.relegTie(bar.bottom)}</div>` : notYet));
            ['1.LigaCH', '2.LigaCH'].forEach(div => {
                const po = P[div];
                add([div], po, sec(promoTitle(div)) + (po ? `<div class="fcard">${hd(I18n.t('leagues.semis'))}${(po.sf || []).map(t => this.tie2Leg(t)).join('')}${hd(I18n.t('leagues.final'))}${this.tie2Leg(po.final)}${promoted(po)}</div>` : notYet));
            });
        } else if (country === 'France') {
            const bar = L.frenchBarrage;
            ['Ligue2', 'Ligue3', 'Ligue4', 'Ligue5'].forEach(div => {
                const po = P[div];
                add([div], po, sec(promoTitle(div)) + (po ? `<div class="fcard">${hd(I18n.t('leagues.round1'))}${this.tie(po.g1)}${hd(I18n.t('leagues.round2barrage'))}${this.tie(po.g2)}${po.winner ? `<div class="frow"><span class="frow__k">${I18n.t('leagues.intoBarrage')}</span><span class="frow__v" style="color:var(--info-text)">${UI.clubName(po.winner)}</span></div>` : ''}</div>` : notYet));
            });
            [['L1L2', 'Ligue1', 'Ligue2'], ['L2L3', 'Ligue2', 'Ligue3'], ['L3L4', 'Ligue3', 'Ligue4'], ['L4L5', 'Ligue4', 'Ligue5']].forEach(([k, up, down]) => {
                const t = bar && bar[k];
                add([up, down], t, sec(I18n.t('leagues.barrageLabel', { comp: `${compName(up)} / ${compName(down)}` })) + (t ? `<div class="fcard">${this.relegTie(t)}<p class="hint">${I18n.t('leagues.winnerHigherDiv')}</p></div>` : notYet));
            });
        } else if (country === 'Italy') {
            const pout = L.italianPlayout;
            ['SerieB', 'SerieC', 'SerieD'].forEach(div => {
                const po = P[div];
                const qf = po && po.qf ? `${hd(I18n.t('leagues.qualifiers'))}${po.qf.map(t => this.tie(t)).join('')}` : '';
                add([div], po, sec(promoTitle(div)) + (po ? `<div class="fcard">${qf}${hd(I18n.t('leagues.semis'))}${(po.sf || []).map(t => this.tie(t)).join('')}${hd(I18n.t('leagues.final'))}${this.tie(po.final)}${promoted(po)}</div>` : notYet));
            });
            ['SerieB', 'SerieC'].forEach(div => {
                const po = pout && pout[div];
                add([div], po, sec(I18n.t('leagues.relegPlayout', { comp: COMPETITIONS[div].name })) + (po ? `<div class="fcard">${this.relegTie(po.tie)}<div class="frow"><span class="frow__k">${I18n.t('leagues.relegated')}</span><span class="frow__v" style="color:var(--state-bad)">▼ ${UI.clubName(po.relegated)}</span></div></div>` : notYet));
            });
        } else if (country === 'Portugal' || country === 'Belgium') {
            const pt = country === 'Portugal', PO = pt ? L.ptPlayoffs : L.bePlayoffs;
            const D = pt ? ['LigaPortugal', 'LigaPortugal2', 'Liga3', 'Liga4'] : ['JupilerProLeague', 'ChallengerProLeague', 'BelgianDivision1', 'BelgianDivision2'];
            const k = pt ? 'pt' : 'be';
            const block = (label, tie, note) => sec(label) + (tie ? `<div class="fcard">${this.relegTie(tie)}${note ? `<p class="hint">${note}</p>` : ''}</div>` : notYet);
            add([D[0], D[1]], PO, block(I18n.t(`leagues.${k}.${pt ? 'lpLabel' : 'proLabel'}`), PO && (pt ? PO.lpPlayoff : PO.proPlayoff), I18n.t(`leagues.${k}.${pt ? 'lpNote' : 'proNote'}`)));
            add([D[1], D[2]], PO, block(I18n.t(`leagues.${k}.${pt ? 'lp2Label' : 'cplLabel'}`), PO && (pt ? PO.lp2Playoff : PO.cplPlayoff), I18n.t(`leagues.${k}.${pt ? 'lp2Note' : 'cplNote'}`)));
            const p3 = PO && (pt ? PO.liga3PO : PO.d1PO);
            const l3 = sec(I18n.t(pt ? 'leagues.pt.l3Label' : 'leagues.be.d1Label')) + (p3
                ? `<div class="fcard">${hd(I18n.t(`leagues.${k}.sfA`))}${this.relegTie(p3.sfA)}${hd(I18n.t(`leagues.${k}.sfB`))}${this.relegTie(p3.sfB)}${hd(I18n.t(`leagues.${k}.final`))}${this.relegTie(p3.final)}${hiddenFinal(p3.final) ? '' : `<div class="frow"><span class="frow__k">${I18n.t(pt ? 'leagues.pt.intoLiga3' : 'leagues.be.intoD1')}</span><span class="frow__v" style="color:var(--state-good)">🏆 ${UI.clubName(p3.winner)}</span></div>`}</div>`
                : `<p class="hint">${I18n.t('leagues.pt.l3Decided')}</p>`);
            add([D[2], D[3]], p3, l3);
        } else {
            (COUNTRY_DIVS[country] || []).slice(1).forEach(div => {
                const po = P[div];
                const elim = po && po.elim ? `${hd(I18n.t('leagues.eliminators'))}${po.elim.map(t => this.tie(t)).join('')}` : '';
                add([div], po, sec(promoTitle(div)) + (po ? `<div class="fcard">${elim}${hd(I18n.t('leagues.semis'))}${(po.sf || []).map(t => this.tie(t)).join('')}${hd(I18n.t('leagues.final'))}${this.tie(po.final)}${promoted(po)}</div>` : notYet));
            });
        }
        return out;
    },
    // A division's play-offs: every block it is part of. The top flight only takes part in relegation
    // play-offs, so it shows them as soon as they are set: once its league season is over (or they have
    // been played); lower divisions show theirs all season, as "decided in week 46" until then.
    divPlayoffBlocks(div) {
        const country = divCountry(div), top = (COUNTRY_DIVS[country] || [])[0] === div;
        const L = GameState.league, S = L && L.schedule && L.schedule[div];
        const seasonOver = !!(S && S.length && L.mdIndex && L.mdIndex[div] >= S.length);
        return this.playoffBlocks(country).filter(b => b.divs.includes(div) && (!top || b.ready || seasonOver));
    },
    divPlayoffs(div) {
        const list = this.divPlayoffBlocks(div);
        return list.length ? list.map(b => b.html).join('') : `<p class="hint">${I18n.t('leagues.noPlayoffs')}</p>`;
    },
    // every play-off of a country on one page (kept for older callers)
    playoffs(country) { return this.playoffBlocks(country).map(b => b.html).join(''); },
    tie2Leg(t) {
        if (!t) return '';
        const nm = id => `<a href="${Router.link('clubs', id)}" style="color:inherit">${UI.clubName(id)}</a>`;
        const l1 = t.leg1, l2 = t.leg2;
        const pl = I18n.t('leagues.playoffs');
        const leg = (label, l) => this.fxRow({ m: { h: l.h, a: l.a, hg: l.hg, ag: l.ag, label: pl, week: 46 }, label, home: nm(l.h), score: `${l.hg}–${l.ag}`, away: nm(l.a) });
        // an unwatched invited play-off decider: leg 1 already happened, but keep leg 2 + aggregate hidden
        if (t._attendId && typeof Attend !== 'undefined' && Attend.isHidden(t._attendId)) {
            return `${leg(I18n.t('leagues.leg1'), l1)}${this.fxRow({ m: null, label: I18n.t('leagues.leg2'), home: nm(l2.h), score: `<span style="font-size:var(--fs-xs)">${I18n.t('leagues.notPlayedYet')}</span>`, scoreCls: 'muted', away: nm(l2.a) })}`;
        }
        const pens = t.pens ? ` <span style="color:var(--danger);font-size:var(--fs-xs);white-space:nowrap">(${I18n.t('leagues.pens')} ${League.penFixPair(t.pens.a, t.pens.b).join('–')})</span>` : '';
        return `${leg(I18n.t('leagues.leg1'), l1)}${leg(I18n.t('leagues.leg2'), l2)}<div class="frow"><span class="frow__k">Aggregate</span><span class="frow__v">${UI.clubName(t.a)} ${t.aggA}–${t.aggB} ${UI.clubName(t.b)}${pens}</span></div>`;
    },

    // ---- UEFA competitions (UCL / UEL / UECL) — global, not tied to the selected country ----
    // Europe as a "country": UCL/UEL/UECL live in the division dropdown, and the main tab bar is the
    // stage list (Qualifiers / Table / each knockout round / Bracket), auto-following the live phase.
    currentEurope() {
        if (typeof Europe === 'undefined') return null;
        return (GameState.league && GameState.league.europe) || (GameState.lastSeasonReport && GameState.lastSeasonReport.europe) || null;
    },
    euActiveComp() {
        const ed = this.currentEurope(); if (!ed) return null;
        let comp = this.state.euComp; if (!ed.comps[comp]) comp = 'UCL';
        return ed.comps[comp];
    },
    euPhaseTabs() { const c = this.euActiveComp(); return c ? this.euTabs(c) : []; },
    euCurrentDefault() { const c = this.euActiveComp(); return c ? this.euDefaultTab(c) : 'qual'; },
    europeSection() {
        const ed = this.currentEurope();
        if (!ed) {   // season 1: the competitions haven't been seeded yet
            const next = GameState.seasonLabelFor(GameState.seasonStartYear + 1);
            return `<div class="fcard" style="padding:16px"><div class="section-label" style="margin-top:0">${I18n.t('leagues.euComps')}</div>
                <p class="muted">${I18n.t('leagues.euIntro', { next })}</p></div>`;
        }
        let comp = this.state.euComp; if (!ed.comps[comp]) comp = 'UCL';
        const c = ed.comps[comp];
        this._euComp = comp;   // the stage renderers' ties open MatchView with it
        const live = GameState.league && GameState.league.europe;
        const seasonNote = live ? '' : `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('leagues.lastSeasonComps')}</p>`;
        const dd = `<select class="select-input" style="margin-bottom:var(--space-3)" onchange="LeaguesScreen.setEuComp(this.value)">${['UCL', 'UEL', 'UECL'].map(k => `<option value="${k}" ${comp === k ? 'selected' : ''}>${compName(k)}</option>`).join('')}</select>`;
        const icon = (typeof europeTrophyIcon === 'function') ? europeTrophyIcon(comp) : '🏆';
        const euHidden = c.ko && c.ko.final && c.ko.final._attendId && typeof Attend !== 'undefined' && Attend.isHidden(c.ko.final._attendId);
        const winner = (c.ko && c.ko.winner && !euHidden) ? `<div class="result ok" style="text-align:center;margin-bottom:var(--space-3)">${icon} ${I18n.t('leagues.euWinnerLine', { comp: (COMPETITIONS[comp] || {}).name, club: UI.clubName(c.ko.winner) })}</div>` : '';
        const tabs = this.euTabs(c);
        let stage = this.state.tab; if (!tabs.some(t => t[0] === stage)) stage = this.euDefaultTab(c);
        return this.compHistLink(comp) + seasonNote + dd + winner + this.euStage(c, comp, stage);
    },
    euTabs(c) {
        const t = [];
        if (c.qual && c.qual.rounds.length) t.push(['qual', I18n.t('leagues.qualifiersTab')]);
        if (c.table) t.push(['lp', I18n.t('leagues.tableTab')]);
        if (c.schedule) t.push(['fixtures', I18n.t('leagues.fixturesTab')]);
        if (c.ko) {
            if (c.ko.po) t.push(['po', I18n.t('leagues.koPlayoffsTab')]);
            if (c.ko.r16) t.push(['r16', I18n.t('leagues.r16Tab')]);
            if (c.ko.qf) t.push(['qf', I18n.t('leagues.qfTab')]);
            if (c.ko.sf) t.push(['sf', I18n.t('leagues.sfTab')]);
            if (c.ko.final) t.push(['final', I18n.t('leagues.finalTab')]);
            if (c.ko.r16) t.push(['bracket', I18n.t('leagues.bracketTab')]);
        }
        if (!t.length) t.push(['qual', I18n.t('leagues.qualifiersTab')]);
        // the competition's real-life records (js/intl-records-data.js), whatever stage it is at
        const comp = this.state.euComp || 'UCL';
        if (typeof LeagueRecords !== 'undefined' && LeagueRecords.has(comp)) t.push(['ach', I18n.t('leagues.achTab') + this.countPill(LeagueRecords.counts(comp).claimable)]);
        return t;
    },
    euDefaultTab(c) {   // the current stage: latest knockout round, else the league phase, else qualifying
        if (c.ko) { for (const k of ['final', 'sf', 'qf', 'r16', 'po']) if (c.ko[k]) return k; }
        if (c.table) return 'lp';
        return 'qual';
    },
    euStage(c, comp, stage) {
        switch (stage) {
            case 'lp': return (c.table ? this.euTable(c) : `<p class="hint">${I18n.t('leagues.lpDrawNote')}</p>`) + (c.pots ? `<details style="margin-top:var(--space-4)"><summary class="section-label" style="cursor:pointer;list-style:revert">${I18n.t('leagues.seedingPots')}</summary>${this.euPots(c)}</details>` : '');
            case 'fixtures': return this.euFixtures(c);
            case 'po': return this.euRound(c, 'po', I18n.t('leagues.koPlayoffLabel'), this._euCal('knockoutPO', 34));
            case 'r16': return this.euRound(c, 'r16', I18n.t('leagues.r16Tab'), this._euCal('R16', 38));
            case 'qf': return this.euRound(c, 'qf', I18n.t('leagues.qfTab'), this._euCal('QF', 41));
            case 'sf': return this.euRound(c, 'sf', I18n.t('leagues.sfTab'), this._euCal('SF', 44));
            case 'final': return this.euFinalView(c);
            case 'bracket': return this.euBracketTree(c);
            case 'ach': return this.leagueRecords(comp);
            case 'qual': default: {
                const firstWk = (typeof EUROPE_DATA !== 'undefined' && EUROPE_DATA.qualifying[comp] && EUROPE_DATA.qualifying[comp].rounds[0] && EUROPE_DATA.qualifying[comp].rounds[0].week) || 1;
                return `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('leagues.euBlurb.' + comp)}</p>` + (this.euQualifying(c) || `<p class="hint">${I18n.t('leagues.qualBegins', { wk: firstWk })}</p>`);
            }
        }
    },
    // a knockout round's first-leg week from EUROPE_DATA.calendar (fallback to the historical default)
    _euCal(key, fallback) {
        const cal = (typeof Europe !== 'undefined' && Europe.calendar) ? Europe.calendar() : ((typeof EUROPE_DATA !== 'undefined' && EUROPE_DATA.calendar) || {});
        const v = cal[key];
        return Array.isArray(v) ? v[0] : (v != null ? v : fallback);
    },
    euRound(c, key, label, wk) {
        const r = c.ko && c.ko[key];
        if (!r) return `<p class="hint">${I18n.t('leagues.drawnWk', { label, wk })}</p>`;
        return `<div class="section-label">${label} <span class="muted" style="font-weight:400">${I18n.t('leagues.legsWk', { wk, wk1: wk + 1 })}</span></div><div class="fcard">${r.ties.map(t => this.tie(t, this._euComp, compName(this._euComp), wk)).join('')}</div>`;
    },
    euFinalView(c) {
        const f = c.ko && c.ko.final;
        const finalWk = this._euCal('final', 47);
        if (!f) return `<p class="hint">${I18n.t('leagues.finalNeutral', { wk: finalWk })}</p>`;
        return `<div class="section-label">${I18n.t('leagues.final')} <span class="muted" style="font-weight:400">${I18n.t('leagues.finalNeutralLabel', { wk: finalWk })}</span></div><div class="fcard">${this.tie({ h: f.a, a: f.b, hg: f.ag, ag: f.bg, winner: f.winner, pens: f.pens, et: f.et, _attendId: f._attendId }, this._euComp, compName(this._euComp), finalWk)}</div>`;
    },
    // horizontal bracket from the Round of 16 to the final — every club's path, scroll to follow it
    euBracketTree(c) {
        if (!c.ko || !c.ko.r16) return `<p class="hint">${I18n.t('leagues.bracketDrawn')}</p>`;
        const w = (r, i) => r && r.winners ? r.winners[i] : null;
        const r16 = c.ko.r16, qf = c.ko.qf, sf = c.ko.sf, fin = c.ko.final;
        // the round's tie for a box (QF/SF ties are drawn in bracket order), with its legs for the scores
        const tieAt = (r, i) => (r && r.ties && r.ties[i]) || null;
        const box = (t, aid, bid, winId, ph) => this.bracketBox(t, aid, bid, winId, ph, this._euComp);
        const col = (title, cells) => `<div style="display:flex;flex-direction:column;min-width:148px;flex:none"><div style="font-size:var(--fs-xs);text-transform:uppercase;letter-spacing:var(--tracking-caps);color:var(--text-secondary);text-align:center;margin-bottom:8px">${title}</div><div style="display:flex;flex-direction:column;justify-content:space-around;gap:8px;flex:1;min-height:470px">${cells}</div></div>`;
        const cR16 = r16.ties.map(t => box(t, t.a, t.b, t.winner)).join('');
        const cQF = [0, 1, 2, 3].map(i => box(tieAt(qf, i), w(r16, 2 * i), w(r16, 2 * i + 1), qf && qf.winners ? qf.winners[i] : null, I18n.t('leagues.r16winner'))).join('');
        const cSF = [0, 1].map(i => box(tieAt(sf, i), qf ? w(qf, 2 * i) : null, qf ? w(qf, 2 * i + 1) : null, sf && sf.winners ? sf.winners[i] : null, I18n.t('leagues.qfwinner'))).join('');
        const finT = fin ? { h: fin.a, a: fin.b, hg: fin.ag, ag: fin.bg, pens: fin.pens, _attendId: fin._attendId } : null;
        const cF = box(finT, sf ? w(sf, 0) : null, sf ? w(sf, 1) : null, fin ? fin.winner : null, I18n.t('leagues.sfwinner'));
        return `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('leagues.everyPath')}</p>
            <div style="overflow-x:auto;-webkit-overflow-scrolling:touch"><div style="display:flex;gap:14px;min-width:max-content;padding:2px 2px 6px">${col(I18n.t('leagues.r16Tab'), cR16)}${col(I18n.t('leagues.qfTab'), cQF)}${col(I18n.t('leagues.sfTab'), cSF)}${col(I18n.t('leagues.final'), cF)}</div></div>`;
    },
    euClubCell(id) {
        const real = Clubs.getClubById(id);
        const crest = UI.crest(real || { name: UI.clubName(id), colors: { primary: '#5A626D' } });
        const assoc = (typeof Europe !== 'undefined') ? Europe.assocOf(id) : '';
        return `${crest}<span>${UI.clubName(id)}</span>${assoc ? ` <span class="muted" style="font-size:10px">${assoc}</span>` : ''}${this.countPill(this.clientsAtClub(id))}`;
    },
    euTable(c) {
        const cmp = (a, b) => b.Pts - a.Pts || (b.GF - b.GA) - (a.GF - a.GA) || b.GF - a.GF || b.GFa - a.GFa || b.W - a.W || b.Wa - a.Wa || Europe.repOf(b.clubId) - Europe.repOf(a.clubId);
        const rows = c.ranked ? c.ranked.map(id => c.table.find(r => r.clubId === id)) : c.table.slice().sort(cmp);
        const body = rows.map((r, i) => {
            const bar = i < 8 ? '#16A34A' : i < 24 ? '#2563EB' : '';   // qualification shown as a left-edge strip, like league tables
            const firstTd = bar ? `<td style="border-left-color:${bar}">${i + 1}</td>` : `<td>${i + 1}</td>`;
            return `<tr onclick="location.hash='${Router.link('clubs', r.clubId).slice(1)}'" style="cursor:pointer">
                ${firstTd}<td class="club-cell">${this.euClubCell(r.clubId)}</td><td class="num">${r.P}</td><td class="num">${r.GF - r.GA > 0 ? '+' : ''}${r.GF - r.GA}</td><td class="num" style="color:var(--text)">${r.Pts}</td></tr>`;
        }).join('');
        const dot = col => `<span style="display:inline-block;width:4px;height:14px;border-radius:1px;background:${col}"></span>`;
        const legend = `<div class="hint" style="margin-top:var(--space-3);display:flex;gap:14px;flex-wrap:wrap">
            <span style="display:inline-flex;align-items:center;gap:5px">${dot('#16A34A')} ${I18n.t('leagues.legend1')}</span>
            <span style="display:inline-flex;align-items:center;gap:5px">${dot('#2563EB')} ${I18n.t('leagues.legend2')}</span>
            <span>${I18n.t('leagues.legend3')}</span></div>`;
        const done = c.ranked ? '' : `<p class="hint" style="margin-top:2px">${I18n.t('leagues.playedMd', { n: c.mdPlayed })}</p>`;
        const lpWeeks = ((typeof Europe !== 'undefined' && Europe.calendar) ? Europe.calendar().leaguePhase : (typeof EUROPE_DATA !== 'undefined' && EUROPE_DATA.calendar && EUROPE_DATA.calendar.leaguePhase)) || [];
        const weeksNote = lpWeeks.length ? `<p class="hint" style="margin:0 0 var(--space-2)">${I18n.t('leagues.mdWeeks', { weeks: lpWeeks.join(', ') })}</p>` : '';
        return `<div class="section-label">${I18n.t('leagues.leaguePhase')}</div>${weeksNote}<div style="overflow-x:auto"><table class="standings"><thead><tr><th>#</th><th>${I18n.t('nego.club')}</th><th class="num">P</th><th class="num">GD</th><th class="num">Pts</th></tr></thead><tbody>${body}</tbody></table></div>${legend}${done}`;
    },
    // League-phase fixtures, one matchday at a time (dropdown top-right). Shows results if played,
    // otherwise the drawn pairing — every club plays exactly once each matchday.
    euFixtures(c) {
        if (!c.schedule) return `<p class="hint">${I18n.t('leagues.fixturesDraw')}</p>`;
        let md = this.state.euMd; if (!md || md < 1 || md > 8) md = Math.max(1, c.mdPlayed || 1);
        const played = md <= (c.mdPlayed || 0);
        const lpWeeks = ((typeof Europe !== 'undefined' && Europe.calendar) ? Europe.calendar().leaguePhase : (typeof EUROPE_DATA !== 'undefined' && EUROPE_DATA.calendar && EUROPE_DATA.calendar.leaguePhase)) || [];
        const wk = lpWeeks[md - 1];
        const header = `<div class="flex-row" style="justify-content:space-between;align-items:center;margin-bottom:var(--space-3)">
            <div class="section-label" style="margin:0">${I18n.t('leagues.matchdayN', { n: md })}${wk ? ` <span class="muted" style="font-weight:400">· ${I18n.t('leagues.wkShort')} ${wk}</span>` : ''}${played ? '' : ` <span class="muted" style="font-weight:400">${I18n.t('leagues.notPlayedYetTag')}</span>`}</div>
            <select class="select-input" style="width:auto" onchange="LeaguesScreen.setEuMd(+this.value)">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option value="${n}" ${n === md ? 'selected' : ''}>${I18n.t('leagues.matchdayN', { n })}${lpWeeks[n - 1] ? ' · ' + I18n.t('leagues.wkShort') + ' ' + lpWeeks[n - 1] : ''}</option>`).join('')}</select>
        </div>`;
        const list = played ? (c.mdResults[md - 1] || { matches: [] }).matches.map(x => [x.h, x.a, x.hg, x.ag]) : (c.schedule[md - 1] || []).map(([h, a]) => [h, a, null, null]);
        const lk = id => `<a href="${Router.link('clubs', id)}" style="color:inherit">${UI.clubName(id)}</a>`;
        const fx = list.map(([h, a, hg, ag]) => {
            const hw = hg != null && hg > ag, aw = hg != null && ag > hg;
            return this.fxRow({ m: { h, a, hg, ag, comp: this._euComp, label: compName(this._euComp), week: wk }, home: lk(h), hCls: hw ? 'fx-win' : '', score: hg == null ? I18n.t('livesim.vs') : `${hg}–${ag}`, scoreCls: hg == null ? 'muted' : '', away: lk(a), aCls: aw ? 'fx-win' : '' });
        }).join('');
        return header + `<div class="fcard">${fx || `<p class="hint">${I18n.t('leagues.noFixtures')}</p>`}</div>`;
    },
    euPots(c) {
        return `<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px">${c.pots.map((p, i) => `<div class="fcard" style="padding:8px 12px"><div class="frow__k" style="font-weight:var(--weight-semibold);color:var(--text);padding:4px 0">${I18n.t('leagues.potN', { n: i + 1 })}</div>${p.map(id => `<div class="frow" style="padding:2px 0"><span class="frow__k" style="font-size:var(--fs-sm)">${UI.clubName(id)}</span><span class="frow__v muted" style="font-size:var(--fs-xs)">${Europe.repOf(id)}</span></div>`).join('')}</div>`).join('')}</div>`;
    },
    euQualifying(c) {
        if (!c.qual || !c.qual.rounds.length) return '';
        return c.qual.rounds.map(r => `<div class="section-label" style="margin-top:var(--space-3)">${I18n.t('leagues.roundN', { n: r.round })} <span class="muted" style="font-weight:400">· ${I18n.t('leagues.wkShort')} ${r.week}</span></div><div class="fcard">${r.ties.map(t => this.tie(t, this._euComp, compName(this._euComp), r.week)).join('')}${(r.byes || []).map(b => `<div class="tie-block">${this.fxRow({ m: null, home: UI.clubName(b), hCls: 'fx-win', away: '', score: I18n.t('leagues.bye'), scoreCls: 'muted' })}</div>`).join('')}</div>`).join('');
    }
};
Router.register('leagues', { isMain: true, title: () => I18n.t('nav.leagues'), render(el) { LeaguesScreen.render(el); } });

// ============================================================
//  Competition history — one page per competition (league, cup or
//  European cup): a Winners roll of honour and a sortable list of
//  every client who has featured in it.
// ============================================================
const CompHistory = {
    state: {},   // per-competition UI state
    // the Clients tab's views (picked top right) and the column each sorts by; the table is the same as
    // Client History's (GridTable), with the competition's own numbers
    SORTS: [['apps', 'Games'], ['goals', 'Goals'], ['assists', 'Assists'], ['cs', 'Clean sheets'], ['avg', 'Avg rating'], ['titles', 'Titles'], ['discipline', 'Discipline']],
    VIEWS: {
        apps: [['apps', 'gcs', 'assists', 'seasons', 'avg'], 'apps'],
        goals: [['apps', 'goals', 'gpg', 'gapg', 'avg'], 'goals'],
        assists: [['apps', 'assists', 'apg', 'gapg', 'avg'], 'assists'],
        cs: [['apps', 'cs', 'gpcs', 'assists', 'avg'], 'cs'],
        avg: [['apps', 'gcs', 'assists', 'yellow', 'red', 'avg'], 'avg'],
        titles: [['seasons', 'apps', 'titles', 'avg'], 'titles'],
        discipline: [['apps', 'yellow', 'red', 'disc'], 'disc'],
    },
    ctx(compId) { if (!this.state[compId]) this.state[compId] = { tab: 'winners', sort: 'apps', col: 'apps', dir: 'desc', pos: 'all' }; return this.state[compId]; },

    render(el, compId) {
        const comp = COMPETITIONS[compId];
        if (!comp) { el.innerHTML = `<div class="empty"><div class="empty__title">${I18n.t('leagues.unknownComp')}</div></div>`; return; }
        const ctx = this.ctx(compId);
        if (!['winners', 'players', 'records'].includes(ctx.tab)) ctx.tab = 'winners';
        const isCont = comp.type === 'cont', isIntl = comp.type === 'intl';
        const icon = (isCont && typeof europeTrophyIcon === 'function' && europeTrophyIcon(compId)) || `<i class="ti ${isIntl ? 'ti-world' : 'ti-trophy'}" style="color:var(--gold);font-size:20px"></i>`;
        const tabs = [['winners', I18n.t('leagues.winnersTab')], ['players', I18n.t('nav.clients')], ['records', I18n.t('records.title')]];
        el.innerHTML = `
        <div class="flex-row" style="gap:8px;margin-bottom:var(--space-2)">${icon}<span style="font-size:var(--fs-2xl);font-weight:var(--weight-semibold)">${UI.esc(comp.name)}</span></div>
        <p class="hint" style="margin-bottom:var(--space-4)">${this.subtitle(comp.type)}</p>
        <div class="tab-bar tab-bar--sticky" style="margin-bottom:var(--space-4)">${tabs.map(([k, l]) => `<button class="tab ${ctx.tab === k ? 'is-active' : ''}" onclick="CompHistory.setTab('${compId}','${k}')">${l}</button>`).join('')}</div>
        <div id="comphistBody">${ctx.tab === 'winners' ? (isIntl ? this.intlWinnersHTML(compId) : this.winnersHTML(compId)) : ctx.tab === 'records' ? this.recordsHTML(compId) : this.playersHTML(compId)}</div>`;
    },
    setTab(compId, t) { this.ctx(compId).tab = t; Router.refresh(); },
    subtitle(type) {
        return type === 'intl' ? I18n.t('leagues.subIntl')
            : type === 'cont' ? I18n.t('leagues.subCont')
            : type === 'cup' ? I18n.t('leagues.subCup')
                : I18n.t('leagues.subLeague');
    },

    // ---- winners ----
    winnersOf(compId) {
        const isLeague = _isLeagueComp(compId);
        const out = [];
        Object.entries(GameState.clubHistory || {}).forEach(([clubId, arr]) => (arr || []).forEach(h => {
            const win = isLeague ? (h.division === compId && h.position === 1) : ((h.trophies || []).includes(compId) || (h.division === compId && h.position === 1));
            if (win) out.push({ year: h.year, clubId });
        }));
        const seen = new Set(), dedup = [];
        out.sort((a, b) => b.year - a.year).forEach(w => { const k = w.year + ':' + w.clubId; if (!seen.has(k)) { seen.add(k); dedup.push(w); } });
        return dedup;
    },
    winnersHTML(compId) {
        const w = this.winnersOf(compId);
        if (!w.length) return `<div class="empty"><div class="empty__icon"><i class="ti ti-trophy"></i></div><div class="empty__title">${I18n.t('leagues.noWinners')}</div><div class="empty__hint">${I18n.t('leagues.noWinnersSub')}</div></div>`;
        const tally = {}; w.forEach(x => tally[x.clubId] = (tally[x.clubId] || 0) + 1);
        const crest = cid => UI.crest(Clubs.getClubById(cid) || { name: UI.clubName(cid), colors: { primary: '#5A626D' } });
        // every club that has ever won it, most titles first (name as a stable tiebreak) — the full list,
        // not a top-N, so a club tied on the cut line is never hidden by alphabetical order
        const most = Object.entries(tally).sort((a, b) => b[1] - a[1] || UI.clubName(a[0]).localeCompare(UI.clubName(b[0])))
            .map(([cid, n]) => `<a href="${Router.link('clubs', cid)}" class="frow" style="cursor:pointer"><span class="frow__k">${crest(cid)}${UI.clubName(cid)}</span><span class="frow__v">${I18n.t('leagues.titlesN', { n })}</span></a>`).join('');
        const roll = w.map(x => `<a href="${Router.link('clubs', x.clubId)}" class="frow" style="cursor:pointer"><span class="frow__k">${GameState.seasonLabelFor(x.year)}</span><span class="frow__v">${crest(x.clubId)}${UI.clubName(x.clubId)}</span></a>`).join('');
        return `<div class="section-label">${I18n.t('leagues.mostTitles')}</div><div class="fcard" style="margin-top:var(--space-2);max-height:420px;overflow-y:auto">${most}</div>
            <div class="section-label" style="margin-top:var(--space-4)">${I18n.t('leagues.rollOfHonour')}</div><div class="fcard" style="margin-top:var(--space-2);max-height:420px;overflow-y:auto">${roll}</div>`;
    },

    // ---- international competitions: their roll of honour (the real one from before 2026, then the
    // game's own, see js/intl-history.js and GameState.intl.honours) ----
    // compId -> [honours key, dated by season rather than by year]
    INTL_HONOURS: {
        INTL_WC: ['WC'], INTL_EURO: ['EURO'], INTL_NL: ['NL', true], INTL_COPA: ['COPA'], INTL_GOLD: ['GOLD'],
        INTL_CNL: ['CNL_A', true], INTL_AFCON: ['AFCON'], INTL_ANL: ['ANL', true], INTL_AC: ['AC'],
        INTL_AFCNL: ['AFCNL', true], INTL_ONC: ['ONC'], INTL_FINALISSIMA: ['FINALISSIMA'],
    },
    intlWinnersOf(compId) {
        const h = this.INTL_HONOURS[compId]; if (!h) return null;
        const real = typeof intlHistoryHonours === 'function' ? intlHistoryHonours(h[0]) : [];
        const game = (GameState.intl && GameState.intl.honours && GameState.intl.honours[h[0]]) || [];
        return real.concat(game).filter(r => r && r.winner).map(r => ({ r, label: h[1] ? GameState.seasonLabelFor(r.season != null ? r.season : r.year) : String(r.year) })).reverse();
    },
    intlWinnersHTML(compId) {
        const w = this.intlWinnersOf(compId);
        if (!w) return `<p class="hint">${I18n.t('leagues.noTrophyComp')}</p>`;
        if (!w.length) return `<div class="empty"><div class="empty__icon"><i class="ti ti-trophy"></i></div><div class="empty__title">${I18n.t('leagues.noWinners')}</div><div class="empty__hint">${I18n.t('leagues.noWinnersSub')}</div></div>`;
        const nat = id => typeof IntlScreen !== 'undefined' ? IntlScreen.nation(id) : UI.esc(id);
        const tally = {}; w.forEach(x => tally[x.r.winner] = (tally[x.r.winner] || 0) + 1);
        const name = id => (typeof NATIONS_BY_ID !== 'undefined' && NATIONS_BY_ID[id] && NATIONS_BY_ID[id].name) || id;
        const most = Object.entries(tally).sort((a, b) => b[1] - a[1] || name(a[0]).localeCompare(name(b[0])))
            .map(([id, n]) => `<div class="frow"><span class="frow__k">${nat(id)}</span><span class="frow__v">${I18n.t('leagues.titlesN', { n })}</span></div>`).join('');
        const fin = r => r.final && r.final.hg != null ? `<br><span class="muted" style="font-size:var(--fs-xs)">${nat(r.final.h)} ${r.final.hg}–${r.final.ag} ${nat(r.final.a)}</span>`
            : r.runnerUp ? `<br><span class="muted" style="font-size:var(--fs-xs)">${I18n.t('leagues.runnerUpX', { x: name(r.runnerUp) })}</span>` : '';
        const roll = w.map(x => `<div class="frow" style="flex-wrap:wrap;gap:4px"><span class="frow__k">${x.label}</span><span class="frow__v" style="text-align:right">🏆 ${nat(x.r.winner)}${fin(x.r)}</span></div>`).join('');
        return `<div class="section-label">${I18n.t('leagues.mostTitles')}</div><div class="fcard" style="margin-top:var(--space-2);max-height:420px;overflow-y:auto">${most}</div>
            <div class="section-label" style="margin-top:var(--space-4)">${I18n.t('leagues.rollOfHonour')}</div><div class="fcard" style="margin-top:var(--space-2);max-height:420px;overflow-y:auto">${roll}</div>`;
    },

    // ---- clients who featured ----
    // One player's record in this competition, season by season: [{ year, label, agg }] (agg has avg).
    // International competitions read his international record; the rest his club seasons.
    seasonsIn(p, compId) {
        const intl = (COMPETITIONS[compId] || {}).type === 'intl', out = [];
        // a tournament reads by its year ("2031"), everything else by its season ("2030/31")
        const tour = intl && typeof Internationals !== 'undefined' && Internationals.TOUR_COMPS && Internationals.TOUR_COMPS[compId];
        const label = y => tour ? String(y + 1) : GameState.seasonLabelFor(y);
        if (intl) {
            Object.keys(p.intlStats || {}).forEach(y => { const c = p.intlStats[y][compId]; if (c && c.apps) { const a = addComp(blankComp(), c); a.avg = a.ratingSum / a.apps; out.push({ year: +y, label: label(+y), agg: a }); } });
        } else {
            Object.keys(p.stats || {}).forEach(y => {
                const a = blankComp();
                seasonStints(p, +y).forEach(st => { if (st.comps[compId]) addComp(a, st.comps[compId]); });
                if (a.apps) { a.avg = a.ratingSum / a.apps; out.push({ year: +y, label: label(+y), agg: a }); }
            });
        }
        return out.sort((x, y) => x.year - y.year);
    },
    playerRows(compId) {
        const intl = (COMPETITIONS[compId] || {}).type === 'intl';
        return GameState.players.filter(p => p.everClient).map(p => {
            const seasons = this.seasonsIn(p, compId);
            if (!seasons.length) return null;
            const a = blankComp(); seasons.forEach(s => addComp(a, s.agg));
            a.avg = a.apps ? a.ratingSum / a.apps : 0;
            // international: the times he won it with his country; club competitions: with his club
            const titles = intl ? (p.intlTrophies || []).filter(t => t.comp === compId).length : (p.trophies || []).filter(t => t.compId === compId).length;
            const status = p.archived ? (p.retired ? I18n.t('clienthist.status.retired') : I18n.t('clienthist.status.archived')) : (p.agentId === 'me' ? I18n.t('clienthist.status.active') : I18n.t('clienthist.status.exClient'));
            return { p, name: p.name, apps: a.apps, goals: a.goals, assists: a.assists, cs: a.cs || 0, yellow: a.yellow, red: a.red, avg: a.avg, titles, seasons: seasons.length, seasonList: seasons, status };
        }).filter(Boolean);
    },
    view(ctx) { return this.VIEWS[ctx.sort] ? ctx.sort : 'apps'; },
    sortedPlayers(compId) {
        const ctx = this.ctx(compId), v = this.VIEWS[this.view(ctx)];
        if (!ctx.col) ctx.col = v[1];
        return GridTable.sort(this.playerRows(compId), v[0], ctx);
    },
    playersHTML(compId) {
        const ctx = this.ctx(compId);
        const viewBtn = `<button class="gbtn" onclick="CompHistory.pickSort('${compId}')"><i class="ti ti-adjustments"></i>${I18n.t('clienthist.sort.' + this.view(ctx))}<i class="ti ti-chevron-down" style="color:var(--text-faint)"></i></button>`;
        return `<div class="flex-row" style="justify-content:flex-end;margin-bottom:var(--space-3)">${viewBtn}</div><div id="comphistPlayers">${this.playerListHTML(this.sortedPlayers(compId), ctx, compId)}</div>`;
    },
    playerListHTML(rows, ctx, compId) {
        if (!rows.length) return `<div class="empty"><div class="empty__icon"><i class="ti ti-users"></i></div><div class="empty__title">${I18n.t('leagues.noClientsComp')}</div><div class="empty__hint">${I18n.t('leagues.noClientsCompSub')}</div></div>`;
        return GridTable.html({ rows, cols: this.VIEWS[this.view(ctx)][0], st: ctx, onSort: `CompHistory.sortBy.bind(CompHistory,'${compId}')`,
            sub: r => PlayerTable.statusPill(r.status, r.p.agentId === 'me') });
    },
    _redrawPlayers(compId) { const list = document.getElementById('comphistPlayers'); if (list) list.innerHTML = this.playerListHTML(this.sortedPlayers(compId), this.ctx(compId), compId); },
    sortBy(compId, col) { GridTable.nextSort(this.ctx(compId), col); this._redrawPlayers(compId); },
    // same "stays open" view picker as Client History
    pickSort(compId) {
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('clienthist.viewTitle')}</div>
            <div id="sortPickerBody">${this.sortPickerRows(compId)}</div>
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.done')}</button>`);
    },
    sortPickerRows(compId) {
        const ctx = this.ctx(compId), v = this.view(ctx);
        return this.SORTS.map(([id]) => `<button class="list-row" style="width:100%;background:none;border:0;cursor:pointer;text-align:left" onclick="CompHistory.setSort('${compId}','${id}')"><span style="flex:1;color:var(--text)">${I18n.t('clienthist.sort.' + id)}</span>${v === id ? `<i class="ti ${ctx.dir === 'asc' ? 'ti-sort-ascending' : 'ti-sort-descending'}" style="color:var(--accent)"></i>` : ''}</button>`).join('');
    },
    setSort(compId, id) {
        const ctx = this.ctx(compId);
        if (ctx.sort === id) ctx.dir = ctx.dir === 'asc' ? 'desc' : 'asc';
        else { ctx.sort = id; ctx.col = this.VIEWS[id] ? this.VIEWS[id][1] : 'apps'; ctx.dir = 'desc'; }
        const body = document.getElementById('sortPickerBody'); if (body) body.innerHTML = this.sortPickerRows(compId);
        this._redrawPlayers(compId);
    },

    // ---- records: the best marks your clients set in this competition ----
    // An average needs enough games behind it: a league season of 15 (a career of 30), a cup or
    // tournament season of 4 (a career of 8).
    recordsHTML(compId) {
        const rows = this.playerRows(compId);
        if (!rows.length) return RecordKit.listHTML([]);
        const K = RecordKit, num = v => K.num(v), players = rows.map(r => r.p), byP = new Map(rows.map(r => [r.p, r]));
        const type = (COMPETITIONS[compId] || {}).type, league = type === 'league';
        const minSeason = league ? 15 : 4, minCareer = league ? 30 : 8;
        const mk = (label, fn, fmt, opts) => K.mk(players, label, fn, fmt || num, opts);
        const S = sec => ({ sec });
        const total = key => p => { const r = byP.get(p); return r && r[key] > 0 ? { val: r[key], extra: key === 'apps' ? null : K.inGames(r.apps) } : null; };
        const season = key => p => {
            let best = null; (byP.get(p).seasonList || []).forEach(s => { if (s.agg[key] > 0 && (!best || s.agg[key] > best.agg[key])) best = s; });
            return best ? { val: best.agg[key], extra: best.label + ' · ' + K.inGames(best.agg.apps) } : null;
        };
        // the different clubs he has played this competition for (a national team is always one: not for internationals)
        const clubs = p => {
            if (type === 'intl') return null;
            const set = new Set();
            Object.keys(p.stats || {}).forEach(y => seasonStints(p, +y).forEach(st => { const c = st.comps[compId]; if (c && c.apps) set.add(st.clubId); }));
            return set.size > 1 ? { val: set.size, extra: K.inGames(byP.get(p).apps) } : null;
        };
        const minNote = n => ` <span class="muted" style="text-transform:none">(${I18n.t('records.minGames', { n })})</span>`;
        return `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('leagues.recordsHint')}</p>` + K.listHTML([
            mk(I18n.t('records.mostApps'), total('apps'), null, { hero: true }),
            mk(I18n.t('records.mostGoals'), total('goals'), null, S('totals')),
            mk(I18n.t('records.mostAssists'), total('assists'), null, S('totals')),
            mk(I18n.t('records.mostCS'), total('cs'), null, S('totals')),
            mk(I18n.t('records.mostTitlesComp'), total('titles'), null, S('totals')),
            mk(I18n.t('records.mostSeasons'), p => { const r = byP.get(p); return r.seasons > 0 ? { val: r.seasons, extra: K.inGames(r.apps) } : null; }, null, S('totals')),
            mk(I18n.t('records.mostTeamsComp'), clubs, null, S('totals')),
            mk(I18n.t('records.mostGoalsSeason'), season('goals'), null, S('season')),
            mk(I18n.t('records.mostAssistsSeason'), season('assists'), null, S('season')),
            mk(I18n.t('records.mostCsSeason'), season('cs'), null, S('season')),
            mk(I18n.t('records.highestAvg') + minNote(minSeason), p => {
                let best = null; (byP.get(p).seasonList || []).forEach(s => { if (s.agg.apps >= minSeason && (!best || s.agg.avg > best.agg.avg)) best = s; });
                return best ? { val: Math.round(best.agg.avg * 100) / 100, extra: best.label + ' · ' + K.inGames(best.agg.apps) } : null;
            }, v => v.toFixed(2), S('season')),
            mk(I18n.t('records.highestAvgCareer') + minNote(minCareer), p => { const r = byP.get(p); return r.apps >= minCareer ? { val: Math.round(r.avg * 100) / 100, extra: K.inGames(r.apps) } : null; }, v => v.toFixed(2), S('rating')),
            mk(I18n.t('records.mostYellow'), total('yellow'), null, S('discipline')),
            mk(I18n.t('records.mostRed'), total('red'), null, S('discipline')),
        ]);
    }
};
Router.register('comphist', { isMain: false, parent: 'leagues', title: params => (COMPETITIONS[params[0]] || {}).name || I18n.t('leagues.competition'), render(el, params) { CompHistory.render(el, params[0]); } });

// ============================================================
//  MatchView — your clients in one match. Every fixture list (league matchdays, cup and play-off ties,
//  Europe, international competitions, a club's or a nation's fixtures) shows at each edge how many of
//  your clients played for that side; tapping the number opens a sheet with what they did, and a
//  sliding switch flips between the two teams. A match still to come shows, greyed, how many of your
//  clients are at each club (nothing to open yet).
// ============================================================
const MatchView = {
    _reg: [],
    // the call-ups' position order, used by every match view (the sheet, the live match's Clients tab)
    POS_ORDER: ['GK', 'LB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'ST', 'RW'],
    posRank(pos) { const i = this.POS_ORDER.indexOf(pos); return i < 0 ? 99 : i; },
    esc(v) { return (typeof UI !== 'undefined' && UI.esc) ? UI.esc(v) : String(v == null ? '' : v); },
    _reg1(m) { if (this._reg.length > 5000) this._reg = []; this._reg.push(m); return this._reg.length - 1; },
    // A club match's logged entry (League.matchLog). The competition is preferred when known; otherwise
    // the pairing is looked up across competitions and the score decides between a league game and a
    // cup tie between the same two clubs at the same ground.
    _idx: null, _idxN: -1,
    // A club match's logged entry (League.matchLog). A game is told apart by its score and, where the view
    // knows it, its week: the same two clubs can meet at the same ground more than once a season, so an
    // entry whose score differs from the one shown is never used (it is another game), and when several
    // games fit, the week decides; with no week to go by, only a single fitting game counts. The
    // competition, when known, narrows the search; otherwise every competition is searched.
    clubEntry(h, a, hg, ag, comp, week) {
        if (typeof League === 'undefined' || !League.matchLogAll) return null;
        const log = (GameState.league && GameState.league.matchLog) || {}, keys = Object.keys(log);
        if (keys.length !== this._idxN || this._idxLog !== log) {   // (re)build the pairing index: "home|away" -> competitions
            this._idx = {}; this._idxN = keys.length; this._idxLog = log;
            keys.forEach(k => { const [c, hh, aa] = k.split('|'); const ix = hh + '|' + aa; (this._idx[ix] = this._idx[ix] || new Set()).add(c); });
        }
        const comps = comp ? [comp] : [...(this._idx[h + '|' + a] || [])];
        let cands = [];
        comps.forEach(c => { cands = cands.concat(League.matchLogAll(c, h, a).map(e => Object.assign(e, { comp: c }))); });
        if (hg != null) cands = cands.filter(e => e.hg === hg && e.ag === ag);
        if (!cands.length) return null;
        if (week != null) { const w = cands.filter(e => e.week === week); if (w.length) return w[0]; }
        return cands.length === 1 ? cands[0] : null;
    },
    // An international match from the shared results list: by the pairing and its week (and season when known)
    intlEntry(h, a, week, season) {
        const I = (typeof Internationals !== 'undefined' && Internationals.state) ? Internationals.state() : null;
        if (!I || !Array.isArray(I.res)) return null;
        let best = null;
        I.res.forEach(e => {
            if (e[1] !== h || e[2] !== a) return;
            const L = e[0], s = Math.floor((L - 3) / 52); let wk = L - s * 52; if (wk > 52) wk -= 52;
            if (week != null && wk !== week) return;
            if (season != null && s !== season && !(wk <= 2 && s === season + 1)) return;
            if (!best || L > best[0]) best = e;
        });
        if (!best) return null;
        return { week, hg: best[3], ag: best[4], clients: (best[9] || []).map(([id, side, g, as, r, card, full]) => ({ id, side: side ? 'home' : 'away', g, a: as, rating: r / 10, card, full: !!full })) };
    },
    // A fixture row's client markers: { left, right } edge badges, and `open` (what tapping the score
    // does) when your clients played: the home side's sheet when you have clients on both sides, else the
    // side you have clients on. A badge opens its own side. m: { h, a, hg, ag (null = not played), comp,
    // intl, week, season, hidden, label, scoreText }
    info(m) {
        const empty = '<span class="fx-cnt"></span>';
        if (!m || m.hidden || !m.h || !m.a) return { left: empty, right: empty, open: null };
        if (m.hg == null) {   // still to come: who is at each club (international squads: nothing to show yet)
            if (m.intl) return { left: empty, right: empty, open: null };
            const n = id => (typeof LeaguesScreen !== 'undefined' ? LeaguesScreen.clientsAtClub(id) : 0);
            const b = k => k ? `<span class="fx-cnt fx-cnt--soon" title="${MatchView.esc(I18n.t('mv.atClub'))}">${k}</span>` : empty;
            return { left: b(n(m.h)), right: b(n(m.a)), open: null };
        }
        const e = m.intl ? this.intlEntry(m.h, m.a, m.week, m.season) : this.clubEntry(m.h, m.a, m.hg, m.ag, m.comp, m.week);
        if (!e || !e.clients.length) return { left: empty, right: empty, open: null };
        const i = this._reg1(Object.assign({}, m, { entry: e }));
        const nH = e.clients.filter(c => c.side === 'home').length, nA = e.clients.length - nH;
        const b = (side, k) => k ? `<button class="fx-cnt fx-cnt--on" onclick="event.stopPropagation();event.preventDefault();MatchView.open(${i},'${side}')" aria-label="${MatchView.esc(I18n.t('mv.openAria', { n: k }))}">${k}</button>` : empty;
        return { left: b('home', nH), right: b('away', nA), open: { i, side: nH ? 'home' : 'away', n: nH + nA } };
    },
    badges(m) { const x = this.info(m); return [x.left, x.right]; },
    // how many of your clients played in it (either side), 0 when none or unknown
    count(m) {
        if (!m || m.hidden || m.hg == null) return 0;
        const e = m.intl ? this.intlEntry(m.h, m.a, m.week, m.season) : this.clubEntry(m.h, m.a, m.hg, m.ag, m.comp, m.week);
        return e ? e.clients.length : 0;
    },
    open(i, side) {
        const m = this._reg[i]; if (!m) return;
        this._show({ m, side });
    },
    // `cur` is the object setSide() changes, so coming back from a player tapped in the sheet reopens it on
    // the side that was showing
    _show(cur) {
        this._cur = cur;
        Router.sheet(`<div class="sheet__handle"></div><div id="mvBody">${this.sheetHTML()}</div>
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.done')}</button>`, () => this._show(cur));
    },
    name(m, side) {
        const id = side === 'home' ? m.h : m.a;
        if (m.intl) return (typeof Internationals !== 'undefined' && Internationals.name) ? Internationals.name(id) : id;
        return UI.clubName(id);
    },
    // the team's name as a link to its page (a club's, or a nation's), looking just like the plain name
    teamLink(m, side) {
        const id = side === 'home' ? m.h : m.a, text = MatchView.esc(this.name(m, side));
        const has = m.intl ? (typeof NATIONS_BY_ID !== 'undefined' && NATIONS_BY_ID[id]) : Clubs.getClubById(id);
        if (!has) return text;
        // on the page it links to (a club's own fixtures) the address does not change, so the sheet closes
        // itself; to another page it stays open for route() to remember, and back brings it back
        return `<a class="mv-link" href="${Router.link(m.intl ? 'nation' : 'clubs', id)}" onclick="Router.leaveSheet(this)">${text}</a>`;
    },
    sheetHTML() {
        const { m, side } = this._cur, e = m.entry;
        const nH = e.clients.filter(c => c.side === 'home').length, nA = e.clients.filter(c => c.side === 'away').length;
        const score = m.scoreText || `${m.hg}–${m.ag}`;
        const meta = [this.compLabel(m.comp || e.comp, m.label, m.h), m.week ? I18n.t('leagues.wkShort') + ' ' + m.week : ''].filter(Boolean).join(' · ');
        return `<div class="sheet__title" style="text-align:center">${this.teamLink(m, 'home')} ${score} ${this.teamLink(m, 'away')}</div>
            ${meta ? `<p class="hint mv-meta" style="margin:0 0 var(--space-3);text-align:center">${meta}</p>` : ''}
            <div class="section-label" style="margin-top:0">${I18n.t('nat.yourClientsGame')}</div>
            <div class="mv-switch${side === 'away' ? ' is-away' : ''}" id="mvSwitch"><span class="mv-knob"></span>
                <button onclick="MatchView.setSide('home')"><span class="mv-team">${MatchView.esc(this.name(m, 'home'))}</span><b class="mv-n">${nH}</b></button>
                <button onclick="MatchView.setSide('away')"><span class="mv-team">${MatchView.esc(this.name(m, 'away'))}</span><b class="mv-n">${nA}</b></button></div>
            <div id="mvList">${this.listHTML()}</div>`;
    },
    // "Cup · Round 3" with the competition's name as a link to its main page (the rest stays text)
    compLabel(compId, label, clubId) {
        const name = compId ? compName(compId) : '', text = label || name;
        const at = name && text.indexOf(name) === 0 ? name.length : text.length;
        return compLink(compId, MatchView.esc(text.slice(0, at)), clubId) + MatchView.esc(text.slice(at));
    },
    setSide(side) {
        if (!this._cur) return;
        this._cur.side = side;
        const sw = document.getElementById('mvSwitch'); if (sw) sw.classList.toggle('is-away', side === 'away');   // the knob slides
        const list = document.getElementById('mvList'); if (list) list.innerHTML = this.listHTML();
    },
    listHTML() {
        const { m, side } = this._cur, e = m.entry;
        const conceded = side === 'home' ? e.ag : e.hg;
        const card = c => c.card === 2 ? ' <span class="card-chip card-chip--red"></span>' : c.card === 1 ? ' <span class="card-chip card-chip--yellow"></span>' : '';
        // the call-up order: starters first, then subs, each by position from the keeper to the forwards
        const pos = c => { const p = GameState.getPlayer(c.id); return MatchView.posRank(p && p.position); };
        const list = e.clients.filter(c => c.side === side).sort((x, y) => (y.full ? 1 : 0) - (x.full ? 1 : 0) || pos(x) - pos(y));
        const rows = list.map(c => {
            const p = GameState.getPlayer(c.id); if (!p) return '';
            const gk = p.position === 'GK';
            const line = [gk ? (conceded === 0 ? I18n.t('nat.cleanSheet') : '') : c.g + ' ' + I18n.t('common.goalsShort'), c.a + ' ' + I18n.t('common.assistsShort')].filter(Boolean).join(' · ');
            // two lines: who he is, then his position and whether he started; his numbers on the right
            return `<a href="${Router.link('client', p.id)}" class="frow" style="cursor:pointer;align-items:center" onclick="Router.leaveSheet(this)"><span class="frow__k" style="min-width:0;display:flex;flex-direction:column;gap:3px">
                    <span style="color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${UI.flag(p.nationality)} ${MatchView.esc(p.name)}</span>
                    <span class="muted" style="font-size:var(--fs-xs);display:flex;align-items:center;gap:5px">${UI.posChip(p.position)} ${c.full ? I18n.t('nat.started') : I18n.t('nat.sub')}</span></span>
                <span class="frow__v" style="white-space:nowrap">${line} · ${UI.ratingText(c.rating)}${card(c)}</span></a>`;
        }).join('');
        return `<div class="fcard" style="margin-top:var(--space-3)">${rows || `<p class="muted" style="padding:8px 0">${I18n.t('mv.noneSide', { team: MatchView.esc(this.name(m, side)) })}</p>`}</div>`;
    },
};
if (typeof window !== 'undefined') window.MatchView = MatchView;

// A competition's name as a link to the competition itself, this season (LeaguesScreen.openComp). Plain
// text when it has no page of its own. Its trophies link to its history instead (trophyLink, screen-intl.js).
// clubId: whose play-offs, for a play-off match.
function compLink(compId, html, clubId) {
    if (!compId || !LeaguesScreen.hasPage(compId, clubId)) return html;
    const club = clubId && COMPETITIONS[compId].type === 'playoff' ? `,'${UI.jsArg(clubId)}'` : '';
    return `<a class="comp-link" href="#leagues" onclick="event.stopPropagation();LeaguesScreen.openComp('${UI.jsArg(compId)}'${club});return false">${html}</a>`;
}
if (typeof window !== 'undefined') window.compLink = compLink;
