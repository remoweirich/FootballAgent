// ============================================================
//  Club profile in three tabs: Overview (relationship, honours, recent finishes, best in Europe),
//  Fixtures (the season's matches in every competition, with your clients' counts and match sheets)
//  and Clients (the history table, this season or all time).
// ============================================================
const ClubScreen = {
    state: { tab: 'overview', tabOf: {}, sort: 'apps', col: 'apps', dir: 'desc', pos: 'all', mode: 'season' },
    VIEWS: {
        apps: [['apps', 'gcs', 'assists', 'seasons', 'avg'], 'apps'],
        goals: [['apps', 'goals', 'gpg', 'gapg', 'avg'], 'goals'],
        assists: [['apps', 'assists', 'apg', 'gapg', 'avg'], 'assists'],
        cs: [['apps', 'cs', 'gpcs', 'assists', 'avg'], 'cs'],
        avg: [['apps', 'gcs', 'assists', 'yellow', 'red', 'avg'], 'avg'],
        titles: [['seasons', 'apps', 'titles', 'avg'], 'titles'],
        discipline: [['apps', 'yellow', 'red', 'disc'], 'disc'],
    },
    render(el, clubId) {
        // forward: Overview; back (from an opponent, a player): the tab THIS club was left on (tabOf, as
        // the open tab is shared by every club)
        if (Router.isFreshNav) this.state.tab = Router.isBackNav ? (this.state.tabOf[clubId] || 'overview') : 'overview';
        this.state.tabOf[clubId] = this.state.tab;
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
            // one line always (.ch-row): the league name gives way, to its abbreviation if it still does not fit (_fitHistory)
            return `<div class="frow ch-row${cls}"><span class="frow__k">${GameState.seasonLabelFor(h.year)} · <span class="ch-league" title="${UI.esc(full)}" data-short="${UI.esc(short)}">${compLink(h.division, UI.esc(league))}</span></span><span class="frow__v">${troph}<span class="ch-pos${mv ? ' ch-' + mv : ''}">${h.position === 1 ? '🥇 ' : ''}${UI.ordinal(h.position)}</span></span></div>`;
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
        const view = this.VIEWS[this.state.sort] ? this.state.sort : 'apps';
        if (!this.state.col) this.state.col = this.VIEWS[view][1];
        const shown = GridTable.sort(rowsData.filter(r => this.state.pos === 'all' || (PlayerTable.POSGROUP[r.p.position] || 'MID') === this.state.pos), this.VIEWS[view][0], this.state);
        const cid = UI.jsArg(clubId);
        const clientRows = shown.length ? GridTable.html({ rows: shown, cols: this.VIEWS[view][0], st: this.state, onSort: `ClubScreen.sortBy.bind(ClubScreen,'${cid}')`,
                current: r => r.current, sub: r => `${r.sub ? `<span class="pt-t">${UI.esc(r.sub)}</span>` : ''}${r.status || ''}` })
            : `<p class="muted">${mode === 'season' ? I18n.t('club.noneSeason') : I18n.t('club.noneAll')}</p>`;

        const tab = ['overview', 'fixtures', 'clients'].includes(this.state.tab) ? this.state.tab : 'overview';
        const tabs = `<div class="tab-bar tab-bar--sticky" style="margin:var(--space-3) 0 var(--space-4)">${[['overview', I18n.t('club.tab.overview')], ['fixtures', I18n.t('club.tab.fixtures')], ['clients', I18n.t('club.tab.clients')]].map(([k, l]) => `<button class="tab ${tab === k ? 'is-active' : ''}" onclick="ClubScreen.setTab('${cid}','${k}')">${l}</button>`).join('')}</div>`;
        const overview = `<div style="margin:0 0 var(--space-4)">${UI.relBadge(c.id)}</div>
        <div class="section-label">${I18n.t('club.honours')}</div>
        <div style="margin:var(--space-2) 0 var(--space-4)">${honours}</div>
        <div class="section-label">${I18n.t('club.recentFinishes')}</div>
        <div class="fcard" style="margin-top:var(--space-2);max-height:300px;overflow-y:auto">${finishes}</div>
        ${euBestHTML}
        <a class="gbtn" style="margin-top:var(--space-3)" href="${Router.link('comphist', c.division)}"><i class="ti ti-history"></i>${I18n.t('club.divHistory', { div: c.divisionName })}</a>`;
        const clients = `<div class="chip-row" style="margin:0 0 var(--space-3)">
            <button class="htog ${mode === 'season' ? 'is-on' : ''}" onclick="ClubScreen.setMode('${cid}','season')">${I18n.t('club.currentSeason')}</button>
            <button class="htog ${mode === 'all' ? 'is-on' : ''}" onclick="ClubScreen.setMode('${cid}','all')">${I18n.t('club.allTime')}</button>
        </div>
        <div class="flex-row" style="justify-content:space-between;margin:0 0 var(--space-3);flex-wrap:wrap;gap:var(--space-2)">
            <div class="chip-row">${PlayerTable.posButtons(this.state, `ClubScreen.setPos.bind(ClubScreen,'${cid}')`)}</div>
            <button class="gbtn" onclick="ClubScreen.pickSort('${cid}')" style="flex:none"><i class="ti ti-adjustments"></i>${I18n.t('clienthist.sort.' + view)}<i class="ti ti-chevron-down" style="color:var(--text-faint)"></i></button>
        </div>
        ${clientRows}`;

        el.innerHTML = `
        <div class="flex-row" style="margin-bottom:var(--space-4)">${UI.crest(c, true)}<span style="font-size:var(--fs-2xl);font-weight:var(--weight-semibold)">${UI.esc(c.name)}</span></div>
        <p class="hint" style="margin-top:-8px" data-wt="club-rep"><a href="#leagues" onclick="LeaguesScreen.openFor('${c.division}');return false" style="color:var(--info-text);text-decoration:underline;text-underline-offset:2px">${c.divisionName}</a> · ${I18n.t('common.reputation')} ${c.reputation}</p>
        ${tabs}
        ${tab === 'fixtures' ? this.fixturesHTML(clubId) : tab === 'clients' ? clients : overview}`;
        this._fitHistory(el);
    },
    // A season row that still overflows on this screen (wide digits, a large font setting) shows the
    // league's abbreviation instead of its cut-off name. Measured, because counting characters
    // (ROW_CHARS) cannot know the font: "68/69 · Super League" + two pills broke onto two lines.
    _fitHistory(el) {
        if (!el || !el.querySelectorAll) return;
        el.querySelectorAll('.ch-row .frow__k').forEach(k => {
            if (!(k.scrollWidth > k.clientWidth + 1)) return;
            const lg = k.querySelector('.ch-league'), short = lg && lg.getAttribute('data-short');
            const target = lg && (lg.querySelector('a') || lg);
            if (target && short && target.textContent !== short) target.textContent = short;
        });
    },
    setTab(clubId, t) { this.state.tab = t; this.state.tabOf[clubId] = t; Router.refresh(); },

    // ---------------- Fixtures: this season, every competition ----------------
    // [{ week, comp, label, h, a, hg, ag (null = to come), scoreText, hidden, group }] in calendar order
    seasonFixtures(clubId) {
        const L = GameState.league; if (!L) return [];
        const out = [], club = Clubs.getClubById(clubId), country = club && club.country;
        const attendHidden = t => !!(t && t._attendId && typeof Attend !== 'undefined' && Attend.isHidden(t._attendId));
        const pen = t => t.pens ? ` (${I18n.t('leagues.pens')} ${League.penFixPair(t.pens.h != null ? t.pens.h : t.pens.a, t.pens.h != null ? t.pens.a : t.pens.b).join('–')})` : t.et ? ` (${I18n.t('leagues.etTag')})` : '';
        const leg = (l, week, comp, label, hidden) => { if (l && (l.h === clubId || l.a === clubId)) out.push({ week, comp, label, h: l.h, a: l.a, hg: hidden ? null : l.hg, ag: hidden ? null : l.ag, hidden }); };
        // the league: whichever of the country's divisions has this club in its schedule
        (COUNTRY_DIVS[country] || []).forEach(div => {
            const S = L.schedule && L.schedule[div]; if (!S || !S.length || !S[0].some(([h, a]) => h === clubId || a === clubId)) return;
            const finalHidden = typeof Attend !== 'undefined' && Attend.leagueRoundHidden(div);
            S.forEach((md, i) => md.forEach(([h, a], j) => {
                if (h !== clubId && a !== clubId) return;
                const sc = L.results && L.results[div] && L.results[div][i] && L.results[div][i][j];
                const hidden = finalHidden && i === S.length - 1;
                out.push({ week: League.mdWeek(S.length, i), comp: div, label: compName(div), h, a, hg: sc && !hidden ? sc[0] : null, ag: sc && !hidden ? sc[1] : null, hidden });
            }));
        });
        // the national cups: every tie played (a group phase as one line: the group's standing)
        (COUNTRY_CUPS[country] || []).forEach(([key]) => {
            const C = L[key]; if (!C) return;
            const comp = LeaguesScreen.CUP_KEY_COMP[key], name = compName(comp);
            (C.groups || []).forEach((g, gi) => {
                if (!g.teams.includes(clubId)) return;
                const t = League._kSort(g.table), pos = t.findIndex(r => r.clubId === clubId), row = t[pos];
                out.push({ week: 4, comp, label: name, group: { n: gi + 1, pos: pos + 1, pts: row ? row.Pts : 0, played: row ? row.P : 0 } });
            });
            (C.results || []).forEach(r => (r.ties || []).forEach(t => {
                if (t.bye) return;
                const label = name + ' · ' + (r.roundKey ? I18n.t(r.roundKey) : r.round);
                if (t.leg1) { leg(t.leg1, r.week, comp, label, false); leg(t.leg2, r.week, comp, label, attendHidden(t)); return; }
                if (t.h !== clubId && t.a !== clubId) return;
                const hidden = attendHidden(t);
                out.push({ week: r.week, comp, label, h: t.h, a: t.a, hg: hidden ? null : t.hg, ag: hidden ? null : t.ag, hidden, scoreText: `${t.hg}–${t.ag}${pen(t)}` });
            }));
        });
        // Europe: qualifying, league phase (results, then the fixtures still to come), knockouts, final
        const ed = L.europe;
        if (ed && ed.comps && typeof Europe !== 'undefined') {
            const cal = Europe.calendar ? Europe.calendar() : {};
            const wk = (k, i) => { const v = cal[k]; return Array.isArray(v) ? v[i] || v[0] : v; };
            ['UCL', 'UEL', 'UECL'].forEach(k => {
                const c = ed.comps[k]; if (!c) return;
                const name = compName(k);
                ((c.qual && c.qual.rounds) || []).forEach(r => (r.ties || []).forEach(t => {
                    const label = name + ' · ' + I18n.t('leagues.roundN', { n: r.round });
                    if (t.leg1) { leg(t.leg1, r.week, k, label, false); leg(t.leg2, r.week + 1, k, label, false); }
                    else leg(t, r.week, k, label, false);
                }));
                const lp = cal.leaguePhase || [];
                (c.schedule || []).forEach((md, i) => {
                    const played = c.mdResults && c.mdResults[i];
                    const label = name + ' · ' + I18n.t('leagues.matchdayN', { n: i + 1 });
                    if (played) played.matches.forEach(m => leg(m, lp[i], k, label, false));
                    else md.forEach(([h, a]) => leg({ h, a, hg: null, ag: null }, lp[i], k, label, false));
                });
                [['po', 'knockoutPO', 'leagues.koPlayoffLabel'], ['r16', 'R16', 'leagues.r16Tab'], ['qf', 'QF', 'leagues.qfTab'], ['sf', 'SF', 'leagues.sfTab']].forEach(([rk, ck, lk]) => {
                    const r = c.ko && c.ko[rk]; if (!r) return;
                    r.ties.forEach(t => { leg(t.leg1, wk(ck, 0), k, name + ' · ' + I18n.t(lk), false); leg(t.leg2, wk(ck, 1), k, name + ' · ' + I18n.t(lk), false); });
                });
                const f = c.ko && c.ko.final;
                if (f && (f.a === clubId || f.b === clubId)) {
                    const hidden = attendHidden(f);
                    out.push({ week: wk('final', 0) || 47, comp: k, label: name + ' · ' + I18n.t('leagues.final'), h: f.a, a: f.b, hg: hidden ? null : f.ag, ag: hidden ? null : f.bg, hidden, scoreText: `${f.ag}–${f.bg}${pen({ pens: f.pens, et: f.et })}` });
                }
            });
        }
        // play-offs (week 46): every match in this country's play-off structures that involves the club
        const seen = new Set();
        const walk = o => {
            if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o);
            if (typeof o.h === 'string' && typeof o.a === 'string' && typeof o.hg === 'number' && (o.h === clubId || o.a === clubId)) {
                const hidden = attendHidden(o);
                out.push({ week: 46, comp: null, label: I18n.t('leagues.playoffs'), h: o.h, a: o.a, hg: hidden ? null : o.hg, ag: hidden ? null : o.ag, hidden });
            }
            Object.values(o).forEach(walk);
        };
        const divs = COUNTRY_DIVS[country] || [];
        divs.forEach(d => walk(L.playoffs && L.playoffs[d]));
        ['germanReleg', 'swissBarrage', 'frenchBarrage', 'italianPlayout', 'ptPlayoffs', 'bePlayoffs'].forEach(k => walk(L[k]));
        return out.sort((x, y) => (x.week || 0) - (y.week || 0));
    },
    fixturesHTML(clubId) {
        const list = this.seasonFixtures(clubId);
        if (!list.length) return `<p class="muted">${I18n.t('club.noFixtures')}</p>`;
        const lk = id => id === clubId ? `<b style="color:var(--text)">${UI.esc(UI.clubName(id))}</b>` : `<a href="${Router.link('clubs', id)}" style="color:inherit">${UI.esc(UI.clubName(id))}</a>`;
        const rows = list.map(f => {
            const meta = `<div class="cf-meta">${f.week ? I18n.t('leagues.wkShort') + ' ' + f.week + ' · ' : ''}${MatchView.compLabel(f.comp || 'PO', f.label || '', clubId)}</div>`;
            if (f.group) return `<div class="cf-item">${meta}<div class="frow"><span class="frow__k">${I18n.t('leagues.groupN', { n: f.group.n })}</span><span class="frow__v">${UI.ordinal(f.group.pos)} · ${f.group.played}p · ${f.group.pts}pts</span></div></div>`;
            const played = f.hg != null;
            const res = played ? (f.h === clubId ? f.hg - f.ag : f.ag - f.hg) : null;
            const tone = res == null ? '' : res > 0 ? ' cf-w' : res < 0 ? ' cf-l' : ' cf-d';
            const score = f.hidden ? `<span style="font-size:var(--fs-xs)">${I18n.t('leagues.notPlayedYet')}</span>` : played ? `${f.hg}–${f.ag}` : I18n.t('livesim.vs');
            return `<div class="cf-item${tone}">${meta}${LeaguesScreen.fxRow({ m: { h: f.h, a: f.a, hg: f.hg, ag: f.ag, comp: f.comp, label: f.label, week: f.week, hidden: f.hidden, scoreText: f.scoreText }, home: lk(f.h), away: lk(f.a), score, scoreCls: played ? '' : 'muted' })}</div>`;
        }).join('');
        return `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('club.fixturesHint')}</p><div class="fcard">${rows}</div>`;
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
            // the name opens the competition, its trophy (and a title won) its history
            return `<div class="frow"><span class="frow__k"><span style="margin-right:6px">${trophyLink(k, ic)}</span>${compLink(k, compName(k))}</span><span class="frow__v"${won ? ' style="color:var(--gold)"' : ''}>${won ? trophyLink(k, stage) : stage}${b.year != null ? ` <span class="muted">· ${GameState.seasonLabelFor(b.year)}</span>` : ''}</span></div>`;
        }).join('');
        if (!rows) return '';
        return `<div class="section-label">${I18n.t('club.bestEurope')}</div><div class="fcard" style="margin-top:var(--space-2)">${rows}</div>`;
    },
    setPos(clubId, id) { this.state.pos = id; Router.refresh(); },
    sortBy(clubId, col) { GridTable.nextSort(this.state, col); Router.refresh(); },
    // the view picker, like Client History's: a view sorts by its main column, the current one flips
    pickSort(clubId) {
        this._sortClub = clubId;
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('clienthist.viewTitle')}</div>
            <div id="sortPickerBody">${this.sortPickerRows()}</div>
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.done')}</button>`);
    },
    sortPickerRows() {
        const v = this.VIEWS[this.state.sort] ? this.state.sort : 'apps';
        return Object.keys(this.VIEWS).map(id => `<button class="list-row" style="width:100%;background:none;border:0;cursor:pointer;text-align:left" onclick="ClubScreen.setSort('${id}')"><span style="flex:1;color:var(--text)">${I18n.t('clienthist.sort.' + id)}</span>${v === id ? `<i class="ti ${this.state.dir === 'asc' ? 'ti-sort-ascending' : 'ti-sort-descending'}" style="color:var(--accent-text)"></i>` : ''}</button>`).join('');
    },
    setSort(k) {
        if (this.state.sort === k) this.state.dir = this.state.dir === 'asc' ? 'desc' : 'asc';
        else { this.state.sort = k; this.state.col = this.VIEWS[k] ? this.VIEWS[k][1] : 'apps'; this.state.dir = 'desc'; }
        const body = document.getElementById('sortPickerBody'); if (body) body.innerHTML = this.sortPickerRows();
        Router.refresh();
    },
    setMode(clubId, m) { this.state.mode = m; Router.refresh(); }
};
Router.register('clubs', { isMain: false, parent: 'leagues', title: () => I18n.t('club.title'), render(el, params) { ClubScreen.render(el, params[0]); } });
