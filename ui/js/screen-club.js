// ============================================================
//  Club profile — honours, recent finishes, your clients there.
// ============================================================
const ClubScreen = {
    state: { sort: 'apps', dir: 'desc', pos: 'all', mode: 'season' },
    render(el, clubId) {
        const c = Clubs.getClubById(clubId);
        if (!c) {
            // European guest clubs (pooled associations 10-55) exist only in the UEFA competitions,
            // not in any simulated domestic league — show a minimal card instead of a dead end.
            const v = (typeof findVirtualClub === 'function' && findVirtualClub(clubId)) || null;
            if (v) {
                const vhist = (GameState.clubHistory && GameState.clubHistory[clubId]) || [];
                const vtitles = {}; vhist.forEach(h => (h.trophies || []).forEach(t => vtitles[t] = (vtitles[t] || 0) + 1));
                const vhonours = Object.keys(vtitles).length
                    ? `<div class="section-label">${I18n.t('club.euHonours')}</div><div class="chip-row" style="margin:var(--space-2) 0">${Object.entries(vtitles).map(([t, n]) => { const ic = (typeof europeTrophyIcon === 'function' && europeTrophyIcon(t)) || '<i class="ti ti-trophy" style="font-size:13px"></i>'; return (typeof trophyLink === 'function' ? trophyLink : (c, h) => h)(t, `<span class="pill pill--gold">${ic}${compName(t)}${n > 1 ? ' ×' + n : ''}</span>`); }).join('')}</div>` : '';
                el.innerHTML = `<div class="flex-row" style="margin-bottom:var(--space-4)">${UI.crest({ name: v.name, colors: { primary: '#5A626D' } }, true)}<span style="font-size:var(--fs-2xl);font-weight:var(--weight-semibold)">${UI.esc(v.name)}</span></div>
                <p class="hint" style="margin-top:-8px">${v.country || I18n.t('club.europe')} · ${I18n.t('common.reputation')} ${v.reputation}</p>
                <p class="muted">${I18n.t('club.euGuestDesc', { country: v.country || I18n.t('club.uefaAssoc') })}</p>${vhonours}${this.europeBestHTML(clubId)}`;
                return;
            }
            el.innerHTML = `<div class="empty">${I18n.t('club.unknown')}</div>`; return;
        }
        const hist = (GameState.clubHistory && GameState.clubHistory[clubId]) || [];
        const titleCount = {};
        hist.forEach(h => (h.trophies || []).forEach(t => titleCount[t] = (titleCount[t] || 0) + 1));
        const honours = Object.keys(titleCount).length
            ? `<div class="chip-row">${Object.entries(titleCount).map(([t, n]) => { const ic = (typeof europeTrophyIcon === 'function' && europeTrophyIcon(t)) || '<i class="ti ti-trophy" style="font-size:13px"></i>'; return (typeof trophyLink === 'function' ? trophyLink : (c, h) => h)(t, `<span class="pill pill--gold">${ic}${compName(t)}${n > 1 ? ' ×' + n : ''}</span>`); }).join('')}</div>`
            : `<p class="muted">${I18n.t('club.noHonours')}</p>`;
        // all finishes, newest first — the container scrolls, so ~8 show and the deeper past is a scroll away
        // the full league name, and the final position boxed green / red (row faintly tinted) when the club
        // went up / down that season: its next league season is in a higher / lower division
        const move = this.seasonMoves(clubId, hist);
        const tLink = (typeof trophyLink === 'function' ? trophyLink : (c, h) => h);
        const finishes = hist.length ? hist.slice().reverse().map(h => {
            const mv = move.get(h), cls = mv === 'up' ? ' ch-row-up' : mv === 'down' ? ' ch-row-down' : '';
            // one labelled pill per trophy, its kind in its shape and colour, its name as the competition's
            // own abbreviation; when they don't fit beside the league's full name, the LEAGUE shortens
            const trs = h.trophies || [];
            const troph = trs.map(t => tLink(t, this.trophyPill(t))).join('');
            const full = compName(h.division), short = (COMPETITIONS[h.division] || {}).short || full;
            const pillChars = trs.reduce((n, t) => n + String((COMPETITIONS[t] || {}).short || t).length + 4, 0);
            const league = (trs.length && full.length + pillChars > this.ROW_CHARS) ? short : full;
            return `<div class="frow${cls}"><span class="frow__k">${GameState.seasonLabelFor(h.year)} · <span class="ch-league" title="${UI.esc(full)}">${UI.esc(league)}</span></span><span class="frow__v">${troph}<span class="ch-pos${mv ? ' ch-' + mv : ''}">${h.position === 1 ? '🥇 ' : ''}${UI.ordinal(h.position)}</span></span></div>`;
        }).join('')
            : `<p class="muted">${I18n.t('club.noSeasons')}</p>`;
        const euBestHTML = this.europeBestHTML(clubId);

        const mode = this.state.mode, year = GameState.seasonStartYear;
        // every player who has EVER been a client is kept — including retired/released ones, since
        // this page is meant to remember, not just show who's currently on the books. "Current
        // season" only counts appearances actually made here this season (a mid-season arrival
        // or departure still shows, just with however many games he's played here so far); "All
        // time" is the full career-at-this-club aggregate.
        const rowsData = [];
        const atClubYears = p => Object.keys(p.stats || {}).map(Number).filter(y => seasonStints(p, y).some(st => st.clubId === clubId && !st.youth && st.totals.apps > 0)).sort((x, y) => x - y);
        const row = (p, agg, extra) => ({ p, apps: agg.apps || 0, goals: agg.goals || 0, cs: agg.cs || 0, assists: agg.assists || 0, yellow: agg.yellow || 0, red: agg.red || 0,
            avg: agg.avg != null ? agg.avg : (agg.apps ? (agg.ratingSum || 0) / agg.apps : 0), ...extra });
        GameState.players.filter(p => p.everClient).forEach(p => {
            const current = p.agentId === 'me' && (p.clubId === clubId || p.onLoanAt === clubId);
            const status = current ? PlayerTable.statusPill(I18n.t('club.current'), true) : p.retired ? PlayerTable.statusPill(I18n.t('club.retired')) : '';
            if (mode === 'season') {
                const st = seasonStints(p, year).find(s => s.clubId === clubId);
                if (!st || !st.totals.apps) return;
                const sub = [st.youth ? I18n.t('club.youth') : '', st.loan ? I18n.t('cd.col.loan') : ''].filter(Boolean).join(' · ');
                rowsData.push(row(p, st.totals, { current, seasons: 1, titles: (p.trophies || []).filter(tr => tr.year === year && tr.clubId === clubId).length, sub, status }));
            } else {
                const byClub = careerByClub(p);
                const senior = byClub.find(m => m.clubId === clubId);
                const youth = byClub.find(m => m.clubId === 'u21:' + clubId);
                if (!senior && !youth && p.clubId !== clubId) return;
                const agg = senior && senior.agg.apps > 0 ? senior.agg : { apps: 0, goals: 0, assists: 0, avg: 0 };
                const ys = atClubYears(p);
                const span = !ys.length ? (youth ? I18n.t('club.youth') : '')
                    : ys.length === 1 ? GameState.seasonLabelFor(ys[0])
                    : `${GameState.seasonLabelFor(ys[0])}–${GameState.seasonLabelFor(ys[ys.length - 1])}`;
                // the span already says how long; the count only when he left and came back (gaps in the span)
                const gaps = ys.length > 1 && ys[ys.length - 1] - ys[0] + 1 !== ys.length;
                const sub = [span, gaps ? I18n.t('clienthist.seasonsN', { n: ys.length }) : '', senior && senior.loanEver ? I18n.t('cd.col.loan') : ''].filter(Boolean).join(' · ');
                rowsData.push(row(p, agg, { current, seasons: ys.length, titles: (p.trophies || []).filter(tr => tr.clubId === clubId).length, sub, status }));
            }
        });
        // your current clients here first, then the chosen order
        const shown = PlayerTable.filterSort(rowsData, this.state).sort((a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0));
        const clientRows = shown.length ? PlayerTable.html(shown, this.state)
            : `<p class="muted">${mode === 'season' ? I18n.t('club.noneSeason') : I18n.t('club.noneAll')}</p>`;

        el.innerHTML = `
        <div class="flex-row" style="margin-bottom:var(--space-4)">${UI.crest(c, true)}<span style="font-size:var(--fs-2xl);font-weight:var(--weight-semibold)">${UI.esc(c.name)}</span></div>
        <p class="hint" style="margin-top:-8px" data-wt="club-rep"><a href="#leagues" onclick="LeaguesScreen.openFor('${c.division}');return false" style="color:var(--info-text);text-decoration:underline;text-underline-offset:2px">${c.divisionName}</a> · ${I18n.t('common.reputation')} ${c.reputation}</p>
        <div style="margin:var(--space-2) 0 var(--space-4)">${UI.relBadge(c.id)}</div>
        <div class="section-label">${I18n.t('club.honours')}</div>
        <div style="margin:var(--space-2) 0 var(--space-4)">${honours}</div>
        <div class="section-label">${I18n.t('club.recentFinishes')}</div>
        <div class="fcard" style="margin-top:var(--space-2);max-height:300px;overflow-y:auto">${finishes}</div>
        ${euBestHTML}
        <a class="gbtn" style="margin-top:var(--space-3)" href="${Router.link('comphist', c.division)}"><i class="ti ti-history"></i>${I18n.t('club.divHistory', { div: c.divisionName })}</a>
        <div class="section-label">${I18n.t('club.yourClients')}</div>
        <div class="chip-row" style="margin:var(--space-2) 0 var(--space-3)">
            <button class="htog ${mode === 'season' ? 'is-on' : ''}" onclick="ClubScreen.setMode('${UI.jsArg(clubId)}','season')">${I18n.t('club.currentSeason')}</button>
            <button class="htog ${mode === 'all' ? 'is-on' : ''}" onclick="ClubScreen.setMode('${UI.jsArg(clubId)}','all')">${I18n.t('club.allTime')}</button>
        </div>
        <div class="flex-row" style="justify-content:space-between;margin:0 0 var(--space-3);flex-wrap:wrap;gap:var(--space-2)">
            <div class="chip-row">${PlayerTable.posButtons(this.state, `ClubScreen.setPos.bind(ClubScreen,'${UI.jsArg(clubId)}')`)}</div>
            ${PlayerTable.sortButton(this.state, `ClubScreen.pickSort.bind(ClubScreen,'${UI.jsArg(clubId)}')`)}
        </div>
        ${clientRows}`;
    },
    // Best-ever run in each European competition (UCL/UEL/UECL), if the club has ever qualified.
    // a season row's text budget (league name + trophy pills) before the league name falls back to its abbreviation
    ROW_CHARS: 30,
    // A trophy as a pill: the kind by shape and colour (league, cup, and the three European cups), the
    // competition by its abbreviation (DE1 / DE Cup / ECC, or BL / DFB-P / UCL with a names pack)
    TROPHY_SVG: {
        league: '<path d="M7 3h10v3c0 3.3-2.2 5.8-5 6.2C9.2 11.8 7 9.3 7 6z"/><path fill="none" stroke="currentColor" stroke-width="1.6" d="M7 4.5H4.2v1.4c0 1.9 1.3 3.3 3.2 3.6M17 4.5h2.8v1.4c0 1.9-1.3 3.3-3.2 3.6"/><rect x="11" y="12" width="2" height="4.5"/><path d="M8 20.5h8l-1-4H9z"/>',
        cup: '<path d="M8 3.5h8v4.2a4 4 0 0 1-8 0z"/><rect x="11" y="11.6" width="2" height="5"/><path d="M7.5 20.5h9l-1.1-4H8.6z"/><circle cx="12" cy="2.6" r="1"/>',
    },
    trophyKind(t) {
        if (t === 'UCL' || t === 'UEL' || t === 'UECL') return t.toLowerCase();
        return ((COMPETITIONS[t] || {}).type === 'league') ? 'league' : 'cup';
    },
    trophyPill(t) {
        const kind = this.trophyKind(t);
        const icon = (kind === 'league' || kind === 'cup')
            ? `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${this.TROPHY_SVG[kind]}</svg>`
            : ((typeof europeTrophyIcon === 'function' && europeTrophyIcon(t, '12px')) || '');
        return `<span class="ch-tr ch-tr--${kind}" title="${UI.esc(compName(t))}">${icon}${UI.esc((COMPETITIONS[t] || {}).short || t)}</span>`;
    },
    // Map of history entry -> 'up' | 'down' for league seasons that ended in a move: compared with the
    // club's next league season, or for the newest one with the division it plays in now. Cup rows and
    // leagues outside a country ladder (reserve leagues) get nothing.
    seasonMoves(clubId, hist) {
        const out = new Map(), club = Clubs.getClubById(clubId);
        const tierOf = d => { for (const ds of Object.values(COUNTRY_DIVS)) { const i = ds.indexOf(d); if (i >= 0) return i; } return -1; };
        const leagues = hist.filter(h => tierOf(h.division) >= 0).slice().sort((a, b) => a.year - b.year);
        leagues.forEach((h, i) => {
            const next = leagues[i + 1];
            const nextDiv = next ? (next.year === h.year + 1 ? next.division : null) : (club && club.division);
            const a = tierOf(h.division), b = nextDiv ? tierOf(nextDiv) : -1;
            if (b < 0 || a === b) return;
            out.set(h, b < a ? 'up' : 'down');
        });
        return out;
    },
    europeBestHTML(clubId) {
        const eb = (GameState.clubEuropeBest && GameState.clubEuropeBest[clubId]) || null;
        if (!eb) return '';
        const labels = (typeof Europe !== 'undefined' && Europe.STAGE_LABELS) || [];
        const rows = ['UCL', 'UEL', 'UECL'].filter(k => eb[k]).map(k => {
            const b = eb[k];
            const ic = (typeof europeTrophyIcon === 'function' && europeTrophyIcon(k)) || '';
            const stage = (typeof Europe !== 'undefined' && Europe.stageLabel(b.stage)) || labels[b.stage] || I18n.t('club.reached');
            const won = b.stage >= 7;
            return `<div class="frow"><span class="frow__k">${ic}${compName(k)}</span><span class="frow__v"${won ? ' style="color:var(--gold)"' : ''}>${stage}${b.year != null ? ` <span class="muted">· ${GameState.seasonLabelFor(b.year)}</span>` : ''}</span></div>`;
        }).join('');
        if (!rows) return '';
        return `<div class="section-label">${I18n.t('club.bestEurope')}</div><div class="fcard" style="margin-top:var(--space-2)">${rows}</div>`;
    },
    setPos(clubId, id) { this.state.pos = id; Router.refresh(); },
    pickSort(clubId) {
        this._sortClub = clubId;
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('clienthist.sortTitle')}</div>
            <div id="sortPickerBody">${PlayerTable.sortPickerRows(this.state, 'ClubScreen.setSort')}</div>
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.done')}</button>`);
    },
    // same "stays open" picker as Client History: tapping the current sort flips its direction
    setSort(k) {
        if (this.state.sort === k) this.state.dir = this.state.dir === 'asc' ? 'desc' : 'asc';
        else { this.state.sort = k; this.state.dir = 'desc'; }
        const body = document.getElementById('sortPickerBody'); if (body) body.innerHTML = PlayerTable.sortPickerRows(this.state, 'ClubScreen.setSort');
        Router.refresh();
    },
    setMode(clubId, m) { this.state.mode = m; Router.refresh(); }
};
Router.register('clubs', { isMain: false, parent: 'leagues', title: () => I18n.t('club.title'), render(el, params) { ClubScreen.render(el, params[0]); } });
