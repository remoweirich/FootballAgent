// ============================================================
//  A national team (js/intl-callups.js): overview (reputation, skill level, the call-up bands,
//  titles with the real ones from before 2026, best-ever finishes, past tournaments, your clients
//  at it), its matches of the last 104 weeks, and its real-life records for your clients to break
//  (Achievements: LeaguesScreen.leagueRecords on the NT_<nation> division, js/league-records.js).
// ============================================================
const NationScreen = {
    state: { tab: 'overview', tabOf: {}, mode: 'season', sort: 'apps', col: 'apps', dir: 'desc' },
    // the Clients tab's views: the same table as Client History (GridTable)
    VIEWS: {
        apps: [['apps', 'gcs', 'assists', 'avg'], 'apps'],
        goals: [['apps', 'goals', 'gpg', 'gapg', 'avg'], 'goals'],
        assists: [['apps', 'assists', 'apg', 'gapg', 'avg'], 'assists'],
        cs: [['apps', 'cs', 'gpcs', 'assists', 'avg'], 'cs'],
        avg: [['apps', 'gcs', 'assists', 'yellow', 'red', 'avg'], 'avg'],
        discipline: [['apps', 'yellow', 'red', 'disc'], 'disc'],
    },
    // honours key -> competition (titles)
    TITLES: [['WC', 'INTL_WC'], ['EURO', 'INTL_EURO'], ['NL', 'INTL_NL'], ['COPA', 'INTL_COPA'], ['FINALISSIMA', 'INTL_FINALISSIMA'],
        ['GOLD', 'INTL_GOLD'], ['CNL_A', 'INTL_CNL'], ['AFCON', 'INTL_AFCON'], ['ANL', 'INTL_ANL'], ['AC', 'INTL_AC'], ['AFCNL', 'INTL_AFCNL'], ['ONC', 'INTL_ONC']],
    stageName(code) { return I18n.t('intl.stage.' + code); },
    // titles per competition: [{ comp, n, years }] (real ones before 2026 + the game's)
    titles(nid) {
        const I = GameState.intl, H = (I && I.honours) || {};
        const yearOf = r => r.year != null ? r.year : r.season;
        return this.TITLES.map(([key, comp]) => {
            const all = (typeof intlHistoryHonours === 'function' ? intlHistoryHonours(key) : []).concat(H[key] || []).filter(r => r.winner === nid);
            return { comp, n: all.length, years: all.map(yearOf).sort((a, b) => b - a), season: key === 'NL' || key === 'CNL_A' || key === 'AFCNL' };
        }).filter(t => t.n);
    },
    // best finish per competition: real titles / finals count, then the game's finishes
    bestEver(nid) {
        const order = Internationals.FINISH_ORDER, best = {};
        const take = (comp, stage, year) => {
            const b = best[comp];
            if (!b || order.indexOf(stage) < order.indexOf(b.stage)) best[comp] = { comp, stage, years: [year] };
            else if (b.stage === stage && !b.years.includes(year)) b.years.push(year);
        };
        if (typeof INTL_HISTORY !== 'undefined') this.TITLES.forEach(([key, comp]) => (INTL_HISTORY[key] || []).forEach(([y, w, r]) => {
            if (w === nid) take(comp, 'W', y); else if (r === nid) take(comp, 'F', y);
        }));
        Internationals.nationFinishes(nid).forEach(f => take(f.comp, f.stage, f.year));
        Object.values(best).forEach(b => b.years.sort((x, y) => y - x));
        return this.TITLES.map(t => best[t[1]]).filter(Boolean);
    },
    render(el, nid) {
        const n = NATIONS_BY_ID[nid];
        if (!n) { el.innerHTML = `<div class="empty">${I18n.t('nat.unknown')}</div>`; return; }
        // forward: Overview; back: the tab THIS nation was left on (tabOf, as the open tab is shared)
        if (Router.isFreshNav) this.state.tab = Router.isBackNav ? (this.state.tabOf[nid] || 'overview') : 'overview';
        this.state.tabOf[nid] = this.state.tab;
        // the Achievements tab only for a nation with records (all 218 have some; a created one may not)
        const recDiv = 'NT_' + nid, hasRec = typeof LeagueRecords !== 'undefined' && LeagueRecords.has(recDiv)
            && typeof LeaguesScreen !== 'undefined' && !!LeaguesScreen.leagueRecords;
        if (this.state.tab === 'ach' && !hasRec) this.state.tab = 'overview';
        const tab = this.state.tab;
        const y = GameState.seasonStartYear, rep = Internationals.repAt(nid, y);
        const head = `<div class="flex-row" style="margin-bottom:var(--space-4);gap:10px">${UI.flag(n.name)}<span style="font-size:var(--fs-2xl);font-weight:var(--weight-semibold)">${UI.esc(n.name)}</span></div>
            <p class="hint" style="margin-top:-8px">${IntlScreen.confName(n.confederation)} · ${I18n.t('common.reputation')} ${Math.round(rep)}${Math.round(rep) !== n.reputation ? ` <span class="muted">(${n.reputation})</span>` : ''}${n.fifaMember === false ? ' · ' + I18n.t('nat.nonFifa') : ''}</p>`;
        const list = [['overview', I18n.t('nat.tab.overview')], ['matches', I18n.t('nat.tab.matches')], ['clients', I18n.t('club.tab.clients')]];
        if (hasRec) {
            const n = LeagueRecords.counts(recDiv).claimable;   // the same pill as the league tab: records waiting to be collected
            list.push(['ach', I18n.t('leagues.achTab') + (n ? ` <span class="pill pill--accent" style="padding:1px 6px">${n}</span>` : '')]);
        }
        const tabs = `<div class="tab-bar tab-bar--sticky" style="margin:var(--space-3) 0 var(--space-4);overflow-x:auto;white-space:nowrap">${list.map(([k, l]) => `<button class="tab ${tab === k ? 'is-active' : ''}" onclick="NationScreen.setTab('${nid}','${k}')">${l}</button>`).join('')}</div>`;
        el.innerHTML = head + tabs + (tab === 'matches' ? this.matchesHTML(nid) : tab === 'clients' ? this.clientsHTML(nid)
            : tab === 'ach' ? LeaguesScreen.leagueRecords(recDiv) : this.overviewHTML(nid));
    },
    overviewHTML(nid) {
        let html = '';
        // titles (each one links to its competition's history)
        const T = this.titles(nid);
        html += `<div class="section-label">${I18n.t('nat.titles')}</div>` + (T.length
            ? `<div class="chip-row" style="margin:var(--space-2) 0 var(--space-3)">${T.map(t => trophyLink(t.comp, `<span class="pill pill--gold"><i class="ti ti-trophy" style="font-size:13px"></i>${compName(t.comp)}${t.n > 1 ? ' ×' + t.n : ''}</span>`)).join('')}</div>`
            : `<p class="muted">${I18n.t('nat.noTitles')}</p>`);
        // best ever
        const best = this.bestEver(nid);
        if (best.length) html += `<div class="section-label">${I18n.t('nat.bestEver')}</div><div class="fcard" style="margin-top:var(--space-2)">${best.map(b =>
            `<div class="frow"><span class="frow__k">${compLink(b.comp, compName(b.comp))}</span><span class="frow__v"${b.stage === 'W' ? ' style="color:var(--gold)"' : ''}>${b.stage === 'W' ? trophyLink(b.comp, this.stageName(b.stage)) : this.stageName(b.stage)}${b.years.length > 1 ? ' ×' + b.years.length : ''} <span class="muted">· ${b.years.slice(0, 3).join(', ')}${b.years.length > 3 ? ' …' : ''}</span></span></div>`).join('')}</div>`;
        // past performances: every tournament, and every Nations League edition with its league and position
        const past = this.pastPerformances(nid);
        html += `<div class="section-label" style="margin-top:var(--space-4)">${I18n.t('nat.past')}</div>` + (past.length
            ? `<div class="fcard" style="margin-top:var(--space-2);max-height:300px;overflow-y:auto">${past.map(r => `<div class="frow"><span class="frow__k">${compLink(r.comp, compName(r.comp))} ${r.label}</span><span class="frow__v"${r.won ? ' style="color:var(--gold)"' : ''}>${r.won ? trophyLink(r.comp, '🏆') + ' ' : ''}${r.text}</span></div>`).join('')}</div>`
            : `<p class="muted">${I18n.t('nat.noPast')}</p>`);
        return html;
    },
    NL_COMPS: { INTL_NL: 1, INTL_CNL: 1, INTL_AFCNL: 1 },
    // newest first: { comp, label (year or season), text, won, key (season start, for sorting) }
    pastPerformances(nid) {
        const out = {}, seasonal = c => !!this.NL_COMPS[c];
        Internationals.nationFinishes(nid).forEach(f => {
            const key = seasonal(f.comp) ? f.year : f.year - 1;
            out[f.comp + ':' + key] = { comp: f.comp, key, label: seasonal(f.comp) ? GameState.seasonLabelFor(f.year) : String(f.year), stage: f.stage };
        });
        (Internationals.nationNlPositions ? Internationals.nationNlPositions(nid) : []).forEach(r => {
            const k = r.comp + ':' + r.season, e = out[k] || (out[k] = { comp: r.comp, key: r.season, label: GameState.seasonLabelFor(r.season) });
            e.tier = r.comp === 'INTL_AFCNL' ? I18n.t('intl.divX', { n: r.tier }) : I18n.t('intl.leagueX', { x: r.tier });
            e.pos = r.pos;
        });
        return Object.values(out).sort((a, b) => b.key - a.key).map(e => {
            const bits = [];
            if (e.tier) bits.push(e.tier + ' · ' + (e.pos ? UI.ordinal(e.pos) : I18n.t('nat.seeded')));
            if (e.stage && (!e.tier || ['W', 'F', 'SF'].includes(e.stage))) bits.push(this.stageName(e.stage));
            return { comp: e.comp, label: e.label, text: bits.join(' · '), won: e.stage === 'W', key: e.key };
        });
    },
    // your clients at this national team: this season or all time, in the same table as a club page
    clientsHTML(nid) {
        const mode = this.state.mode, y = GameState.seasonStartYear, season = GameState.week <= 2 ? y - 1 : y;
        const sum = (p, yrs) => { const t = blankComp(); yrs.forEach(yy => Object.values((p.intlStats || {})[yy] || {}).forEach(c => addComp(t, c))); t.avg = t.apps ? t.ratingSum / t.apps : 0; return t; };
        const rows = [];
        GameState.players.forEach(p => {
            const now = p.agentId === 'me' && Internationals.withSquadNow(p) && Internationals.callupOf(p), nowHere = !!(now && now.nation === nid);
            if (p.intlNation !== nid && !nowHere) return;
            const agg = mode === 'season' ? sum(p, [season]) : sum(p, Object.keys(p.intlStats || {}));
            if (!agg.apps && !nowHere) return;
            const status = nowHere ? PlayerTable.statusPill(I18n.t('nat.withSquad'), true) : p.retired ? PlayerTable.statusPill(I18n.t('club.retired')) : '';
            rows.push({ p, apps: agg.apps, goals: agg.goals, assists: agg.assists, cs: agg.cs || 0, yellow: agg.yellow, red: agg.red, avg: agg.avg, current: nowHere, status });
        });
        const view = this.VIEWS[this.state.sort] ? this.state.sort : 'apps';
        if (!this.state.col) this.state.col = this.VIEWS[view][1];
        const nid2 = UI.esc(nid);
        const table = rows.length ? GridTable.html({ rows: GridTable.sort(rows, this.VIEWS[view][0], this.state), cols: this.VIEWS[view][0], st: this.state,
                onSort: `NationScreen.sortBy.bind(NationScreen,'${nid2}')`, current: r => r.current, sub: r => r.status })
            : `<p class="muted">${mode === 'season' ? I18n.t('nat.noneSeason') : I18n.t('nat.noneAll')}</p>`;
        return `<div class="flex-row" style="justify-content:space-between;margin:0 0 var(--space-3);flex-wrap:wrap;gap:var(--space-2)">
            <div class="chip-row">
                <button class="htog ${mode === 'season' ? 'is-on' : ''}" onclick="NationScreen.setMode('${nid2}','season')">${I18n.t('club.currentSeason')}</button>
                <button class="htog ${mode === 'all' ? 'is-on' : ''}" onclick="NationScreen.setMode('${nid2}','all')">${I18n.t('club.allTime')}</button></div>
            <button class="gbtn" onclick="NationScreen.pickView()" style="flex:none"><i class="ti ti-adjustments"></i>${I18n.t('clienthist.sort.' + view)}<i class="ti ti-chevron-down" style="color:var(--text-faint)"></i></button></div>
            ${table}`;
    },
    sortBy(nid, col) { GridTable.nextSort(this.state, col); Router.refresh(); },
    pickView() {
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('clienthist.viewTitle')}</div>
            <div id="sortPickerBody">${this.viewRows()}</div>
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.done')}</button>`);
    },
    viewRows() {
        const v = this.VIEWS[this.state.sort] ? this.state.sort : 'apps';
        return Object.keys(this.VIEWS).map(id => `<button class="list-row" style="width:100%;background:none;border:0;cursor:pointer;text-align:left" onclick="NationScreen.setView('${id}')"><span style="flex:1;color:var(--text)">${I18n.t('clienthist.sort.' + id)}</span>${v === id ? `<i class="ti ${this.state.dir === 'asc' ? 'ti-sort-ascending' : 'ti-sort-descending'}" style="color:var(--accent-text)"></i>` : ''}</button>`).join('');
    },
    setView(k) {
        if (this.state.sort === k) this.state.dir = this.state.dir === 'asc' ? 'desc' : 'asc';
        else { this.state.sort = k; this.state.col = this.VIEWS[k][1]; this.state.dir = 'desc'; }
        const body = document.getElementById('sortPickerBody'); if (body) body.innerHTML = this.viewRows();
        Router.refresh();
    },
    // the fixtures already set (soonest first), then the last 104 weeks (newest first). A match a
    // client played in is marked, and opens what your clients did in it.
    matchesHTML(nid) {
        const up = Internationals.nationSchedule ? Internationals.nationSchedule(nid) : [];
        const list = Internationals.nationResults(nid);
        if (!list.length && !up.length) return `<p class="muted">${I18n.t('nat.noMatches')}</p>`;
        const meta = r => `<span class="muted" style="font-size:var(--fs-xs)">${GameState.seasonLabelFor(r.season)} · ${I18n.t('leagues.wkShort')} ${r.week} · ${compLink(r.comp, (COMPETITIONS[r.comp] || {}).short || compName(r.comp))} · ${I18n.t('nat.venue.' + r.venue)}</span>`;
        let html = '';
        if (up.length) html += `<div class="section-label">${I18n.t('nat.upcoming')}</div><div class="fcard">${up.map(r => `<div class="frow" style="gap:8px"><span class="frow__k" style="min-width:0">${meta(r)}<br>${IntlScreen.nation(r.opp)}</span><span class="frow__v muted" style="white-space:nowrap">${I18n.t('leagues.toCome')}</span></div>`).join('')}</div>`;
        let lastSeason = null;
        list.forEach(r => {
            // a final you're invited to watch keeps its result (and your clients' part in it) hidden
            const hidden = r.attendId && typeof Attend !== 'undefined' && Attend.isHidden(r.attendId);
            if (r.season !== lastSeason) { html += `${lastSeason == null ? '' : '</div>'}<div class="section-label" style="margin-top:var(--space-3)">${GameState.seasonLabelFor(r.season)}</div><div class="fcard">`; lastSeason = r.season; }
            const res = r.gf > r.ga ? 'W' : r.gf < r.ga ? 'L' : (r.tag && r.tag[0] === 'p' ? (+r.tag.slice(1).split('-')[0] > +r.tag.split('-')[1] ? 'W' : 'L') : 'D');
            const col = res === 'W' ? 'var(--success, #16A34A)' : res === 'L' ? 'var(--danger)' : 'var(--text-secondary)';
            const tag = r.tag ? (r.tag[0] === 'p' ? ` <span class="muted" style="font-size:var(--fs-xs)">(${I18n.t('leagues.pens')} ${r.tag.slice(1).replace('-', '–')})</span>` : ` <span class="muted" style="font-size:var(--fs-xs)">(${I18n.t('leagues.etTag')})</span>`) : '';
            const cl = !hidden && r.clients && r.clients.length;
            const who = cl ? `<div style="font-size:var(--fs-xs);color:var(--info-text);margin-top:2px"><i class="ti ti-shirt" style="font-size:12px"></i> ${r.clients.map(c => UI.esc((GameState.getPlayer(c.id) || {}).name || '')).join(', ')}</div>` : '';
            const open = cl ? ` onclick="NationScreen.openMatch('${UI.esc(nid)}',${r.L},'${UI.esc(r.opp)}')" style="gap:8px;cursor:pointer"` : ' style="gap:8px"';
            html += `<div class="frow"${open}><span class="frow__k" style="min-width:0">${meta(r)}<br>${IntlScreen.nation(r.opp)}${who}</span>
                <span class="frow__v" style="color:${hidden ? 'var(--text-faint)' : col};font-weight:var(--weight-semibold);white-space:nowrap">${hidden ? I18n.t('leagues.notPlayedYet') : r.gf + '–' + r.ga + tag}${cl ? ' <i class="ti ti-chevron-right" style="color:var(--text-chevron)"></i>' : ''}</span></div>`;
        });
        if (list.length) html += '</div>';
        return html + `<p class="hint">${I18n.t('nat.matchesHint')}</p>`;
    },
    // what your clients did in one match: the shared match sheet (MatchView), opened on this nation's side
    openMatch(nid, L, opp) {
        const I = Internationals.state(), e = ((I && I.res) || []).find(x => x[0] === L && ((x[1] === nid && x[2] === opp) || (x[2] === nid && x[1] === opp)));
        if (!e || typeof MatchView === 'undefined') return;
        const season = Math.floor((L - 3) / 52); let wk = L - season * 52; if (wk > 52) wk -= 52;
        const entry = MatchView.intlEntry(e[1], e[2], wk, season); if (!entry) return;
        const tg = e[8], tag = typeof tg === 'string' && tg !== 'e' ? ` (${I18n.t('leagues.pens')} ${tg.replace('-', '–')})` : tg === 'e' ? ` (${I18n.t('leagues.etTag')})` : '';
        const i = MatchView._reg1({ intl: true, h: e[1], a: e[2], hg: e[3], ag: e[4], week: wk, season, comp: Internationals._compOf(e[5]), label: compName(Internationals._compOf(e[5])) + ' · ' + GameState.seasonLabelFor(season), scoreText: `${e[3]}–${e[4]}${tag}`, entry });
        MatchView.open(i, e[1] === nid ? 'home' : 'away');
    },
    setTab(nid, t) { this.state.tab = t; this.state.tabOf[nid] = t; Router.refresh(); },
    setMode(nid, m) { this.state.mode = m; Router.refresh(); },
    setSort(nid, k) { this.setView(k); },

    // ---------------- a client's international career (player card, History tab) ----------------
    // rows open and close like the club history (closed by default)
    playerHistoryHTML(p) {
        const years = Object.keys(p.intlStats || {}).map(Number).sort((a, b) => b - a);
        const gk = p.position === 'GK', ex = ClientDetail.ctx(p.id).expanded;
        const line = t => `${t.apps} ${I18n.t('common.appsShort')} · ${gk ? (t.cs || 0) + ' ' + I18n.t('common.csShort') : t.goals + ' ' + I18n.t('common.goalsShort')} · ${t.assists} ${I18n.t('common.assistsShort')}`;
        const nat = p.intlNation ? IntlScreen.nation(p.intlNation) : '';
        const now = Internationals.withSquadNow(p) && Internationals.callupOf(p);
        let html = now ? `<div class="result ok" style="margin-bottom:var(--space-3)">${I18n.t('nat.withSquadOf', { nation: Internationals.name(now.nation) })}</div>` : '';
        const tr = {}; (p.intlTrophies || []).forEach(t => { tr[t.comp] = (tr[t.comp] || 0) + 1; });
        if (Object.keys(tr).length) html += `<div class="chip-row" style="margin-bottom:var(--space-3)">${Object.entries(tr).map(([c, n]) => trophyLink(c, `<span class="pill pill--gold"><i class="ti ti-trophy" style="font-size:12px"></i>${compName(c)}${n > 1 ? ' ×' + n : ''}</span>`)).join('')}</div>`;
        if (!years.length) return html + `<p class="muted">${I18n.t('nat.noCaps')}</p>`;
        // the same table as the Club tab (ClientDetail.htHead / htStats / htSub): season · nation (the
        // competitions played underneath) · apps · goals · assists · cards · rating
        const CD = ClientDetail, career = blankComp(), byComp = {};
        const natLink = p.intlNation ? `<a href="${Router.link('nation', p.intlNation)}" onclick="event.stopPropagation()" class="hist-link">${UI.esc(Internationals.name(p.intlNation))}</a>` : UI.esc(nat || '');
        const rows = years.map(y => {
            const key = 'i:' + y, open = !!ex[key], t = blankComp();
            Object.entries(p.intlStats[y]).forEach(([cid, c]) => { addComp(t, c); addComp(career, c); byComp[cid] = addComp(byComp[cid] || blankComp(), c); });
            const won = (p.intlTrophies || []).filter(x => x.season != null ? x.season === y : x.year === y + 1);
            const sub = Object.keys(p.intlStats[y]).map(cid => compName(cid)).join(' · ');
            const inner = open ? '<div class="ht-body">' + Object.entries(p.intlStats[y]).map(([cid, c]) => CD.htSub(compName(cid), c, gk)).join('')
                + (won.length ? `<div class="ht-trophies">${won.map(x => trophyLink(x.comp, '🏆 ' + compName(x.comp))).join(' · ')}</div>` : '') + '</div>' : '';
            return `<div class="ht-stint ${open ? 'is-open' : ''}" onclick="ClientDetail.toggleSeason('${p.id}','${key}')">
                <div class="ht-row"><span class="ht-season">${GameState.seasonLabelFor(y)}</span><span class="ht-club"><span class="ht-line ht-name">${natLink}${won.length ? ' <span class="hist-sym">🏆</span>' : ''}</span><span class="ht-line ht-sub">${sub || '&nbsp;'}</span></span>${CD.htStats(t, gk)}</div>${inner}</div>`;
        }).join('');
        const cOpen = !!ex['i:career'];
        const careerRow = `<div class="ht-stint ht-total ${cOpen ? 'is-open' : ''}" onclick="ClientDetail.toggleSeason('${p.id}','i:career')">
            <div class="ht-row"><span class="ht-club" style="grid-column:1 / span 2"><span class="ht-line ht-name">${I18n.t('cd.careerTotal')} <i class="ti ${cOpen ? 'ti-chevron-up' : 'ti-chevron-down'}" style="font-size:12px"></i></span><span class="ht-line ht-sub">${I18n.t('nat.international')}</span></span>${CD.htStats(career, gk)}</div>
            ${cOpen ? '<div class="ht-body">' + Object.entries(byComp).sort((a, b) => b[1].apps - a[1].apps).map(([cid, c]) => CD.htSub(compName(cid), c, gk)).join('') + '</div>' : ''}</div>`;
        html += `<div class="fcard hist-list hist-table">${CD.htHead(gk, I18n.t('cd.col.nation'))}${rows}${careerRow}</div><p class="hint">${I18n.t('cd.histTapHint')}</p>`;
        return html;
    },
    // total caps etc. of a client (records)
    intlTotal(p) { const t = blankComp(); Object.values(p.intlStats || {}).forEach(s => Object.values(s).forEach(c => addComp(t, c))); return t; },
};
Router.register('nation', { isMain: false, parent: 'leagues', title: p => (NATIONS_BY_ID[p[0]] || {}).name || I18n.t('nat.title'), render(el, params) { NationScreen.render(el, params[0]); } });
if (typeof window !== 'undefined') window.NationScreen = NationScreen;
