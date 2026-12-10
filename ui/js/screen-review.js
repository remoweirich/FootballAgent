// ============================================================
//  Season review: the end-of-season report mail, its pinned inbox card, and "Season Wrapped",
//  the five full-screen cards that play once when a season ends.
//
//  Everything is drawn from `m.review` (js/season-review.js), which holds ids and numbers only, so
//  it reads in the language set when it is opened. A review mail from before this existed keeps its
//  plain-text body (Nego.generic falls back to it).
// ============================================================
const SeasonReport = {
    // ---- small helpers ----
    club(id) { return id ? ((Clubs.getClubById(id) || {}).name || League.teamName(id)) : ''; },
    player(id) { return GameState.getPlayer(id); },
    pname(id) { const p = this.player(id); return p ? p.name : '?'; },
    plink(id) { const p = this.player(id); return p ? `<a href="${Router.link('client', p.id)}">${UI.esc(p.name)}</a>` : '?'; },
    money(n) { return (n < 0 ? '−' : '') + UI.cur() + UI.abbr(Math.abs(n)); },
    signed(n) { return (n >= 0 ? '+' : '−') + UI.cur() + UI.abbr(Math.abs(n)); },
    rep(v) { return v == null ? '—' : (Math.round(v * 100) / 100).toFixed(2); },
    repDelta(R) { const k = R.kpi; return (k.repFrom == null) ? null : Math.round((k.repTo - k.repFrom) * 100) / 100; },
    // a competition's colour family: league title gold, cups silver, the three European cups their own
    kind(compId) {
        if (compId === 'UCL' || compId === 'UEL' || compId === 'UECL') return compId.toLowerCase();
        return ((COMPETITIONS[compId] || {}).type === 'league') ? 'league' : 'cup';
    },
    tone(compId) {
        const k = this.kind(compId);
        return k === 'league' ? 'var(--gold)' : k === 'cup' ? 'var(--trophy-cup)' : `var(--trophy-${k})`;
    },
    TROPHY: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M8.5 21h7M10 17h4v4h-4z"/></svg>',
    initials(name) { return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase(); },
    seasonLabel(R) { return GameState.seasonLabelFor(R.year); },
    verdict(R) { return I18n.t('srv.v.' + R.verdict, { label: this.seasonLabel(R) }); },
    n(key, n, vars) { return I18n.t(key + (n === 1 ? '1' : 'N'), Object.assign({ n }, vars || {})); },
    goals(R) { return (R.table || []).reduce((s, r) => s + (r.g || 0), 0); },
    recordText(r) {
        const LR = typeof LeagueRecords !== 'undefined' ? LeagueRecords : null;
        return { rec: LR ? LR.typeLabel(r.div, r.key) : r.key, league: LR ? LR.divName(r.div) : compName(r.div), name: this.pname(r.pid), v: r.v };
    },

    // ---- the pinned card on top of the inbox (until it has been opened) ----
    inboxCard(m) {
        const R = m.review, k = R.kpi, d = this.repDelta(R);
        const kpi = (v, l, c) => `<div class="srv-mini"><div class="srv-mini__v"${c ? ` style="color:${c}"` : ''}>${v}</div><div class="srv-mini__l">${l}</div></div>`;
        return `<a class="srv-pin" href="${Router.link('mail', m.id)}">
            <div class="srv-pin__top"><span class="pill pill--gold">${I18n.t('srv.label')}</span>${m.read ? '' : `<span class="srv-new">${I18n.t('srv.new')}</span>`}<span class="srv-pin__wk">W${m.week} ${m.season}</span></div>
            <div class="srv-pin__title">${UI.esc(this.verdict(R))}</div>
            <div class="srv-pin__kpis">
                ${kpi(k.trophies, this.n('srv.k.trophies', k.trophies), 'var(--gold)')}
                ${kpi(this.signed(k.net), I18n.t('srv.k.net'), k.net >= 0 ? 'var(--state-good)' : 'var(--state-bad)')}
                ${kpi(this.rep(k.repTo), d == null ? I18n.t('srv.k.rep') : I18n.t('srv.k.repDelta', { d: (d >= 0 ? '+' : '') + d.toFixed(2) }))}
            </div>
            <div class="srv-pin__go">${I18n.t('srv.readFull')}<i class="ti ti-chevron-right"></i></div>
        </a>`;
    },

    // ---- the full report (the mail body) ----
    html(m) {
        const R = m.review, k = R.kpi, d = this.repDelta(R);
        const sec = (label, right, body) => `<section class="srv-sec"><div class="srv-sech"><span class="srv-eye">${label}</span>${right || ''}</div>${body}</section>`;
        const link = (href, label) => `<a class="srv-link" href="${href}">${label}</a>`;
        const out = [];

        // hero
        const star = R.hi && R.hi.star;
        const lead = star ? I18n.t('srv.lead', { name: UI.esc(this.pname(star.id)), avg: star.avg.toFixed(2) }) : '';
        out.push(`<div class="srv-hero">
            <div class="srv-hero__cup">${this.TROPHY}</div>
            <div class="srv-eye">${I18n.t('srv.headSeason', { label: this.seasonLabel(R) })}</div>
            <h1 class="srv-hero__title">${UI.esc(this.verdict(R))}</h1>
            ${lead ? `<div class="srv-hero__lead">${lead}</div>` : ''}
            <div class="srv-kpis">
                <div class="srv-kpi"><div class="srv-kpi__v" style="color:var(--gold)">${k.trophies}</div><div class="srv-kpi__l">${this.n('srv.k.trophiesLong', k.trophies)}</div></div>
                <div class="srv-kpi"><div class="srv-kpi__v" style="color:${k.net >= 0 ? 'var(--state-good)' : 'var(--state-bad)'}">${this.signed(k.net)}</div><div class="srv-kpi__l">${I18n.t(R.records && R.records.net ? 'srv.k.netBest' : 'srv.k.net')}</div></div>
                <div class="srv-kpi"><div class="srv-kpi__v">${this.rep(k.repTo)}${d != null ? ` <small style="color:${d >= 0 ? 'var(--state-good)' : 'var(--state-bad)'}">${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}</small>` : ''}</div><div class="srv-kpi__l">${d == null ? I18n.t('srv.k.rep') : R.records && R.records.rep ? I18n.t('srv.k.repBest') : I18n.t(d >= 0 ? 'srv.w.repUp' : 'srv.w.repDown', { from: this.rep(k.repFrom) })}</div></div>
                <div class="srv-kpi"><div class="srv-kpi__v">${k.clients}${k.signed ? ` <small>+${k.signed}</small>` : ''}</div><div class="srv-kpi__l">${I18n.t(k.signed ? 'srv.k.clientsSigned' : 'srv.k.clients')}</div></div>
            </div>
        </div>`);

        // silverware
        const silver = R.silver || [];
        out.push(sec(I18n.t('srv.sec.silver'), `<span class="srv-side">${this.n('srv.k.trophiesCount', silver.length)}</span>`,
            silver.length ? `<div class="srv-card">${silver.map(s => `<div class="srv-row">
                <span class="srv-tico" style="--tone:${this.tone(s.compId)}">${this.TROPHY}</span>
                <div class="srv-row__main"><div class="srv-row__t">${UI.esc(compName(s.compId))}</div><div class="srv-row__s">${UI.esc(this.club(s.clubId))} · ${s.clients.map(id => this.plink(id)).join(', ')}</div></div>
            </div>`).join('')}</div>` : `<div class="srv-card srv-empty">${I18n.t('srv.noSilver')}</div>`));

        // highlights
        const H = R.hi || {}, tiles = [];
        if (H.rise) { const p = this.player(H.rise.id); tiles.push(`<div class="srv-tile"><div class="srv-eye">${I18n.t('srv.hi.rise')}</div><div class="srv-tile__n">${this.plink(H.rise.id)}</div><div class="srv-tile__big" style="color:var(--info)">${H.rise.from} → ${H.rise.to}</div><div class="srv-row__s">${I18n.t('srv.hi.riseSub', { d: H.rise.to - H.rise.from, age: p ? p.age : '?' })}</div></div>`); }
        if (H.deal) tiles.push(`<div class="srv-tile"><div class="srv-eye">${I18n.t('srv.hi.deal')}</div><div class="srv-tile__n">${this.plink(H.deal.id)}</div><div class="srv-tile__big">${this.money(H.deal.fee)}</div><div class="srv-row__s">${H.deal.toId ? I18n.t('srv.hi.dealTo', { club: UI.esc(this.club(H.deal.toId)) }) : ''}</div></div>`);
        if (H.records && H.records.length) {
            const r = this.recordText(H.records[0]);
            tiles.push(`<div class="srv-tile"><div class="srv-eye">${this.n('srv.hi.records', H.recordCount || H.records.length)}</div><div class="srv-tile__n">${UI.esc(r.rec)}</div><div class="srv-row__s">${UI.esc(r.league)} · ${UI.esc(r.name)} · ${r.v}</div></div>`);
        }
        if (H.inj) tiles.push(`<div class="srv-tile"><div class="srv-eye">${I18n.t('srv.hi.inj')}</div><div class="srv-tile__big">${H.inj.n}${H.inj.n ? ` <small>· ${I18n.t('srv.hi.injWeeks', { w: H.inj.w })}</small>` : ''}</div><div class="srv-row__s">${I18n.t(H.inj.n ? 'srv.hi.injSub' : 'srv.hi.noInj')}</div></div>`);
        if (star || tiles.length) {
            const sp = star && this.player(star.id);
            out.push(sec(I18n.t('srv.sec.hi'), '', (star ? `<a class="srv-card srv-star" href="${Router.link('client', star.id)}">
                <span class="srv-avatar">${UI.esc(this.initials(sp ? sp.name : '?'))}</span>
                <div class="srv-row__main"><div class="srv-eye" style="color:var(--gold)">${I18n.t('srv.hi.star')}</div>
                    <div class="srv-star__n">${UI.esc(this.pname(star.id))} ${sp ? UI.posChip(sp.position) : ''}</div>
                    <div class="srv-row__s">${I18n.t('srv.hi.starSub', { apps: star.apps, g: star.g, a: star.a })}</div></div>
                <div class="srv-star__r"><div class="srv-star__avg" style="color:var(${UI.ratingVar(star.avg)})">${star.avg.toFixed(2)}</div><div class="srv-row__s">${I18n.t('srv.avg')}</div></div>
            </a>` : '') + (tiles.length ? `<div class="srv-tiles">${tiles.join('')}</div>` : '')));
        }

        // your clients
        const T = R.table || [];
        if (T.length) {
            const dcol = v => v > 0 ? 'var(--state-good)' : v < 0 ? 'var(--state-bad)' : 'var(--text-muted)';
            out.push(sec(I18n.t('srv.sec.clients'), `<span class="srv-side">${T.length}</span>`, `<div class="srv-card srv-table">
                <div class="srv-tr srv-th"><span>${I18n.t('srv.col.player')}</span><span>${I18n.t('srv.col.apps')}</span><span>${I18n.t('srv.col.g')}</span><span>${I18n.t('srv.col.a')}</span><span>${I18n.t('srv.col.avg')}</span><span>${I18n.t('srv.col.abl')}</span></div>
                ${T.map(r => { const p = this.player(r.id); return `<a class="srv-tr" href="${Router.link('client', r.id)}">
                    <span class="srv-tr__n">${UI.posChip(r.pos)}<b>${UI.esc(p ? p.name : '?')}</b></span>
                    <span>${r.apps}</span><span>${r.g}</span><span>${r.a}</span>
                    <span style="color:${r.apps ? `var(${UI.ratingVar(r.avg)})` : 'var(--text-muted)'};font-weight:var(--weight-bold)">${r.apps ? r.avg.toFixed(2) : '—'}</span>
                    <span style="color:${dcol(r.abl)};font-weight:var(--weight-semibold)">${r.abl > 0 ? '+' : ''}${r.abl}</span></a>`; }).join('')}
            </div>`));
        }

        // ups & downs (known at the rollover)
        if (R.moves == null) out.push(sec(I18n.t('srv.sec.moves'), '', `<div class="srv-card srv-empty">${I18n.t('srv.mv.pending')}</div>`));
        else if (R.moves.length) out.push(sec(I18n.t('srv.sec.moves'), '', `<div class="srv-card">${R.moves.map(mv => {
            const up = mv.type === 'promo';
            return `<div class="srv-row srv-move srv-move--${up ? 'up' : 'down'}"><span class="srv-move__a">${up ? '▲' : '▼'}</span>
                <div class="srv-row__main"><div class="srv-row__t">${this.plink(mv.id)}</div><div class="srv-row__s">${I18n.t(up ? 'srv.mv.promo' : 'srv.mv.releg', { club: UI.esc(this.club(mv.clubId)), div: UI.esc(compName(mv.to || mv.division)) })}</div></div></div>`;
        }).join('')}</div>`));

        // money
        const M = R.money || { inc: [], exp: [], income: 0, expense: 0, net: 0 };
        const cat = c => (typeof Finance !== 'undefined' && Finance.catLabel) ? Finance.catLabel(c) : c;
        const scale = Math.max(M.income, -M.expense, 1);
        const INC = ['var(--state-good)', 'color-mix(in srgb, var(--state-good) 60%, var(--surface))', 'color-mix(in srgb, var(--state-good) 35%, var(--surface))'];
        const EXP = ['var(--state-bad)', 'color-mix(in srgb, var(--state-bad) 60%, var(--surface))', 'var(--state-mid)', 'var(--text-muted)'];
        const bar = (list, total, cols) => {
            const top = list.slice(0, cols.length - 1), rest = list.slice(cols.length - 1).reduce((s, x) => s + Math.abs(x[1]), 0);
            const parts = top.map((x, i) => [Math.abs(x[1]), cols[i]]).concat(rest ? [[rest, cols[cols.length - 1]]] : []);
            return `<div class="srv-bar" style="width:${Math.max(2, Math.round(Math.abs(total) / scale * 100))}%">${parts.map(([v, c]) => `<span style="flex:${v};background:${c}"></span>`).join('')}</div>
                <div class="srv-legend">${top.map((x, i) => `<span><i style="background:${cols[i]}"></i>${UI.esc(cat(x[0]))} ${this.money(Math.abs(x[1]))}</span>`).join('')}${rest ? `<span><i style="background:${cols[cols.length - 1]}"></i>${I18n.t('srv.m.other')} ${this.money(rest)}</span>` : ''}</div>`;
        };
        out.push(sec(I18n.t('srv.sec.money'), link('#finance', I18n.t('srv.financeTab')), `<div class="srv-card srv-money">
            <div class="srv-mline"><span>${I18n.t('srv.m.income')}</span><b>${this.money(M.income)}</b></div>${M.inc.length ? bar(M.inc, M.income, INC) : ''}
            <div class="srv-mline" style="margin-top:var(--space-4)"><span>${I18n.t('srv.m.expense')}</span><b>${this.money(Math.abs(M.expense))}</b></div>${M.exp.length ? bar(M.exp, M.expense, EXP) : ''}
            <div class="srv-net"><span>${I18n.t('srv.m.net')}</span><b style="color:${M.net >= 0 ? 'var(--state-good)' : 'var(--state-bad)'}">${this.signed(M.net)}</b></div>
            <div class="srv-row__s" style="margin-top:6px">${I18n.t('srv.m.note')}</div>
        </div>`));

        // around the leagues
        const G = R.league || {}, lgRows = [];
        const pairs = (list, nameOf) => list.map(([id, club, fb], i) => `${UI.esc(id ? compName(id) : (fb || ''))} · ${i === 0 ? `<b>${UI.esc(nameOf(club, fb))}</b>` : UI.esc(nameOf(club, fb))}`).join('<br>');
        if (G.champs && G.champs.length) lgRows.push([I18n.t('srv.lg.champs'), pairs(G.champs, c => this.club(c))]);
        if (G.cups && G.cups.length) lgRows.push([I18n.t('srv.lg.cups'), G.cups.map(([id, club, fb]) => `${UI.esc(id ? compName(id) : fb)} · ${UI.esc(this.club(club))}`).join('<br>')]);
        const po = (G.po || []).map(([d, c]) => `${UI.esc(compName(d))} · ${UI.esc(this.club(c))}`);
        if (G.barrage && G.barrage.top) po.push(`${I18n.t('srv.lg.barTop')} · ${UI.esc(this.club(G.barrage.top))}`);
        if (G.barrage && G.barrage.bottom) po.push(`${I18n.t('srv.lg.barBottom')} · ${UI.esc(this.club(G.barrage.bottom))}`);
        if (po.length) lgRows.push([I18n.t('srv.lg.po'), po.join('<br>')]);
        if (G.europe && G.europe.length) lgRows.push([I18n.t('srv.lg.europe'), G.europe.map(([k, c, nm]) => `${UI.esc(compName(k))} · ${UI.esc(Clubs.getClubById(c) ? this.club(c) : (nm || this.club(c)))}`).join('<br>')]);
        if (lgRows.length) out.push(sec(I18n.t('srv.sec.league'), link('#leagues', I18n.t('srv.competitions')),
            `<div class="srv-card">${lgRows.map(([h, b]) => `<div class="srv-row srv-lg"><span class="srv-lg__h">${h}</span><div class="srv-lg__b">${b}</div></div>`).join('')}</div>`));

        // before next season
        const todo = this.todoItems(R);
        out.push(sec(I18n.t('srv.sec.todo'), todo.length > 1 ? `<span class="srv-side">${this.n('srv.todoCount', todo.length - 1)}</span>` : '',
            `<div class="srv-card">${todo.map(t => `<a class="srv-row" href="${t.href}"><span class="srv-dot" style="background:${t.color}"></span><div class="srv-row__main"><div class="srv-row__t">${t.title}</div>${t.sub ? `<div class="srv-row__s">${t.sub}</div>` : ''}</div><i class="ti ti-chevron-right row-chev"></i></a>`).join('')}</div>`));
        return `<div class="srv">${out.join('')}</div>`;
    },

    // the "Before next season" list (shared by the report and the last Wrapped card); the window
    // line is always last and is not counted as something to sort out
    todoItems(R) {
        const D = R.todo || {}, items = [];
        const names = ids => ids.map(id => UI.esc(this.pname(id))).join(', ');
        const first = ids => ids.length ? Router.link('client', ids[0]) : '#clients';
        if (D.expiring && D.expiring.length) items.push({ color: 'var(--state-bad)', title: this.n('srv.td.expiring', D.expiring.length), sub: names(D.expiring), href: D.expiring.length === 1 ? first(D.expiring) : '#clients' });
        if (D.repEnding && D.repEnding.length) items.push({ color: 'var(--state-mid)', title: this.n('srv.td.rep', D.repEnding.length), sub: names(D.repEnding), href: D.repEnding.length === 1 ? first(D.repEnding) : '#clients' });
        if (D.back && D.back.length) items.push({ color: 'var(--info)', title: I18n.t('srv.td.back'), sub: names(D.back), href: D.back.length === 1 ? first(D.back) : '#clients' });
        items.push({ color: 'var(--text-muted)', title: I18n.t('srv.td.window'), sub: I18n.t('srv.td.windowSub'), href: '#clients' });
        return items;
    },
};

// ============================================================
//  Season Wrapped — played once from the Home advance flow, the week a season ends.
// ============================================================
const SeasonWrapped = {
    _mail: null, _i: 0, _cards: [], _done: null,

    // the review waiting to be played (persisted on the agency, so it survives an app close)
    pendingMail() {
        const id = GameState.agency && GameState.agency.pendingWrapped;
        if (!id) return null;
        const m = GameState.inbox.find(x => x.id === id && x.review);
        if (!m) { GameState.agency.pendingWrapped = null; return null; }
        return m;
    },
    show(m, done) {
        this._mail = m; this._done = done; this._i = 0;
        this._cards = this.cards(m.review);
        this.render();
    },
    resume() { if (this._mail) this.render(); else if (this._done) this.close(); },

    cards(R) {
        const S = SeasonReport, k = R.kpi, H = R.hi || {}, out = [];
        const d = S.repDelta(R);
        // 1 · the numbers
        out.push({ bg: 'var(--bg)', eye: I18n.t('srv.w.eye', { label: S.seasonLabel(R) }), body: `
            <h1 class="srw-h">${I18n.t('srv.w.wrap')}<br><span style="color:var(--gold)">${UI.esc(S.verdict(R))}</span></h1>
            <div class="srw-stack">
                <div><div class="srw-big" style="color:var(--gold)">${k.trophies}</div><div class="srw-lab">${S.n('srv.w.trophies', k.trophies)}</div></div>
                <div><div class="srw-big" style="color:${k.net >= 0 ? 'var(--state-good)' : 'var(--state-bad)'}">${S.signed(k.net)}</div><div class="srw-lab">${I18n.t(R.records && R.records.net ? 'srv.w.netRec' : 'srv.w.net')}</div></div>
                <div><div class="srw-big">${S.rep(k.repTo)}</div><div class="srw-lab">${d == null ? I18n.t('srv.w.rep') : I18n.t(d >= 0 ? 'srv.w.repUp' : 'srv.w.repDown', { from: S.rep(k.repFrom) })}</div></div>
                <div><div class="srw-big">${S.goals(R)}</div><div class="srw-lab">${I18n.t('srv.w.goals')}</div></div>
            </div>` });
        // 2 · silverware
        const silver = R.silver || [];
        out.push({ bg: 'color-mix(in srgb, var(--gold) 7%, var(--bg))', eyeColor: 'var(--gold)', eye: I18n.t('srv.sec.silver'), body: `
            <h1 class="srw-h">${silver.length ? S.n('srv.w.silverTitle', silver.length) : I18n.t('srv.w.noSilverTitle')}</h1>
            ${silver.length ? `<div class="srw-list">${silver.slice(0, 5).map(s => `<div class="srw-trow"><span class="srw-tico" style="--tone:${S.tone(s.compId)}">${S.TROPHY}</span>
                <div><div class="srw-tname">${UI.esc(compName(s.compId))}</div><div class="srw-tsub">${UI.esc(S.club(s.clubId))} · ${s.clients.map(id => UI.esc(S.pname(id))).join(', ')}</div></div></div>`).join('')}
                ${silver.length > 5 ? `<div class="srw-tsub">${I18n.t('srv.w.more', { n: silver.length - 5 })}</div>` : ''}</div>`
                : `<p class="srw-lab" style="margin-top:var(--space-4)">${I18n.t('srv.w.noSilverSub')}</p>`}` });
        // 3 · client of the season (+ breakthrough)
        if (H.star) {
            const p = S.player(H.star.id), club = p && p.clubId ? S.club(p.clubId) : '';
            out.push({ bg: 'color-mix(in srgb, var(--state-good) 6%, var(--bg))', eyeColor: 'var(--state-good)', eye: I18n.t('srv.hi.star'), center: true, body: `
                <span class="srw-avatar">${UI.esc(S.initials(p ? p.name : '?'))}</span>
                <h1 class="srw-h" style="margin-top:var(--space-4)">${UI.esc(S.pname(H.star.id))}</h1>
                <div class="srw-lab">${p ? `${UI.esc(p.position)} · ${p.age}${club ? ' · ' + UI.esc(club) : ''}` : ''}</div>
                <div class="srw-big srw-big--xl" style="color:var(${UI.ratingVar(H.star.avg)})">${H.star.avg.toFixed(2)}</div>
                <div class="srw-lab">${I18n.t('srv.w.starLab')}</div>
                <div class="srw-three"><div><b>${H.star.apps}</b><span>${I18n.t('srv.w.apps')}</span></div><div><b>${H.star.g}</b><span>${I18n.t('srv.w.goalsShort')}</span></div><div><b>${H.star.a}</b><span>${I18n.t('srv.w.assists')}</span></div></div>
                ${H.rise ? `<div class="srw-callout" style="--tone:var(--info)"><div style="flex:1;text-align:left"><div class="srv-eye" style="color:var(--info)">${I18n.t('srv.hi.rise')}</div><div class="srw-tname" style="font-size:var(--fs-md)">${UI.esc(S.pname(H.rise.id))}</div></div><div class="srw-callout__v">${H.rise.from} → ${H.rise.to}</div></div>` : ''}` });
        }
        // 4 · the business
        const M = R.money || { income: 0, expense: 0, net: 0 };
        const scale = Math.max(M.income, -M.expense, 1);
        const rec = H.records && H.records.length ? S.recordText(H.records[0]) : null;
        out.push({ bg: 'color-mix(in srgb, var(--info) 7%, var(--bg))', eyeColor: 'var(--info)', eye: I18n.t('srv.w.business'), body: `
            ${H.deal ? `<div class="srv-eye">${I18n.t('srv.hi.deal')}</div><div class="srw-big" style="margin-top:var(--space-2)">${S.money(H.deal.fee)}</div>
                <div class="srw-deal">${I18n.t('srv.w.dealLine', { name: `<b>${UI.esc(S.pname(H.deal.id))}</b>`, club: UI.esc(S.club(H.deal.toId)) })}</div>`
                : `<h1 class="srw-h">${I18n.t('srv.w.noDeal')}</h1>`}
            <div style="margin-top:var(--space-6)">
                <div class="srv-mline"><span>${I18n.t('srv.m.income')}</span><b>${S.money(M.income)}</b></div>
                <div class="srw-bar" style="background:var(--state-good);width:${Math.max(2, Math.round(M.income / scale * 100))}%"></div>
                <div class="srv-mline" style="margin-top:var(--space-4)"><span>${I18n.t('srv.m.expense')}</span><b>${S.money(Math.abs(M.expense))}</b></div>
                <div class="srw-bar" style="background:var(--state-bad);width:${Math.max(2, Math.round(-M.expense / scale * 100))}%"></div>
                <div class="srv-net"><span>${I18n.t('srv.m.net')}</span><b style="color:${M.net >= 0 ? 'var(--state-good)' : 'var(--state-bad)'}">${S.signed(M.net)}</b></div>
            </div>
            ${rec ? `<div class="srw-callout" style="--tone:var(--gold)"><i class="ti ti-award" style="font-size:28px;color:var(--gold)"></i><div style="text-align:left"><div class="srw-tname" style="font-size:var(--fs-md)">${S.n('srv.hi.records', H.recordCount || 1)}</div><div class="srw-tsub">${UI.esc(rec.rec)} · ${UI.esc(rec.league)}: ${UI.esc(rec.name)}, ${rec.v}</div></div></div>` : ''}` });
        // 5 · before next season
        const todo = S.todoItems(R);
        out.push({ bg: 'var(--bg)', eye: I18n.t('srv.sec.todo'), last: true, body: `
            <h1 class="srw-h">${I18n.t('srv.w.summer')}</h1>
            <div class="srw-list">${todo.map(t => `<div class="srw-todo"><span class="srv-dot" style="background:${t.color}"></span><div><div class="srw-tname" style="font-size:var(--fs-md)">${t.title}</div>${t.sub ? `<div class="srw-tsub">${t.sub}</div>` : ''}</div></div>`).join('')}</div>` });
        return out;
    },

    render() {
        const c = this._cards[this._i]; if (!c) { this.close(); return; }
        let el = document.getElementById('srwOverlay');
        if (!el) { el = document.createElement('div'); el.id = 'srwOverlay'; document.body.appendChild(el); }
        const n = this._cards.length;
        el.className = 'srw';
        el.style.background = c.bg;
        el.innerHTML = `<div class="srw-in" onclick="SeasonWrapped.tap(event)">
            <div class="srw-prog">${this._cards.map((x, i) => `<span class="${i <= this._i ? 'on' : ''}"></span>`).join('')}</div>
            <div class="srw-top"><span class="srv-eye"${c.eyeColor ? ` style="color:${c.eyeColor}"` : ''}>${c.eye}</span><button class="srw-x" aria-label="${I18n.t('srv.w.close')}" onclick="event.stopPropagation();SeasonWrapped.close()"><i class="ti ti-x"></i></button></div>
            <div class="srw-body${c.center ? ' srw-body--center' : ''}">${c.body}</div>
            ${c.last ? `<div class="srw-actions" onclick="event.stopPropagation()">
                    <button class="btn btn--primary" onclick="SeasonWrapped.close(true)">${I18n.t('srv.readFull')}</button>
                    <button class="btn btn--ghost" onclick="SeasonWrapped.close()">${I18n.t('srv.w.backDesk')}</button>
                    <div class="srw-foot">${this._i + 1} / ${n} · ${I18n.t('srv.w.alsoInbox')}</div></div>`
                : `<div class="srw-tap"><span>${I18n.t('srv.w.tap')}</span><span>${this._i + 1} / ${n}</span></div>`}
        </div>`;
    },
    next() { if (this._i < this._cards.length - 1) { this._i++; this.render(); } },
    prev() { if (this._i > 0) { this._i--; this.render(); } },
    // like a story: a tap on the left third of the screen goes back a card, anywhere else goes on
    tap(e) {
        const w = (typeof innerWidth === 'number' && innerWidth) || 0;
        if (w && e && typeof e.clientX === 'number' && e.clientX < w / 3) this.prev(); else this.next();
    },
    // openReport: the last card's "Read the full review" — the rest of the week's pop-ups still play
    // first, then the report opens (Home._finishAdvance)
    close(openReport) {
        const el = document.getElementById('srwOverlay'); if (el) el.remove();
        if (GameState.agency) GameState.agency.pendingWrapped = null;
        const m = this._mail, done = this._done;
        this._mail = null; this._done = null; this._cards = [];
        GameState.save();
        if (openReport && m && typeof Home !== 'undefined') Home._openAfter = m.id;
        if (done) done();
    },
    isOpen() { return !!(typeof document !== 'undefined' && document.getElementById && document.getElementById('srwOverlay')); },
};
