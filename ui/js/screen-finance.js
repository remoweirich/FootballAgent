// ============================================================
//  Finance — where the agency's money comes from and where it goes (reworked December 2026).
//  Three periods (this season, last season, all time). For each: the net as the big number with a
//  comparison; a chart (the running total or week by week; season by season under All time) that can be
//  read as a table; what comes in and goes out each week; income and costs by source (a cost opens the
//  screen where it is spent); and who earns you money, with the contracts that end this season.
//  The data (js/game-state.js): ledger / ledgerLast / ledgerAll by category, finWeeks / finWeeksLast week
//  by week (GameState.finWeeks), finSeasons one total per finished season, p.earned per client and season.
//  Chart colours: --viz-pos / --viz-neg / --viz-ctx (app.css), checked for colour-blind safety in both themes.
// ============================================================
const FinanceScreen = {
    ORDER: ['Wage commission', 'Sponsoring', 'Media day', 'Kit sale', 'Transfer & loan bonuses', 'Gifts from clients', 'Achievement reward', 'Scout wages', 'Scout reports', 'International licence', 'Licence fines', 'Office', 'Facilities & staff', 'Physio treatments', 'Specialists', 'Gifts & relationships', 'Client support', 'Release pay-outs', 'Upgrades'],
    // a cost opens the screen where the money is spent
    COST_LINK: { 'Scout wages': 'scouting', 'Scout reports': 'scouting', 'International licence': 'scouting', 'Licence fines': 'scouting', 'Office': 'agency', 'Facilities & staff': 'agency', 'Upgrades': 'agency',
        'Physio treatments': 'clients', 'Specialists': 'clients', 'Gifts & relationships': 'clients', 'Client support': 'clients', 'Release pay-outs': 'clients' },
    state: { period: 'season', mode: 'total', table: false, hover: null },
    W: { x0: 40, x1: 326, y0: 162, y1: 12, w: 330, h: 184 },   // the chart's frame (viewBox units)

    // The ledger keys stay English (they're data); this maps a category to its localized label,
    // falling back to the raw key for any category not in the finance.cat.* set.
    catLabel(c) {
        const k = 'finance.cat.' + String(c).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        const t = I18n.t(k);
        return t === k ? c : t;
    },

    // ---------- money ----------
    conv(v) { return (typeof Currency !== 'undefined') ? Currency.conv(v) : Math.round(v || 0); },
    // compact: €3.38M, €166K, €2.6K, €450 (already converted; sign: + on gains)
    raw(n, sign) {
        const a = Math.abs(n), s = n < 0 ? '−' : (sign && n > 0 ? '+' : '');
        const body = a >= 1e6 ? (a / 1e6).toFixed(a >= 1e8 ? 0 : 2) + 'M' : a >= 1e5 ? Math.round(a / 1e3) + 'K' : a >= 1e3 ? (a / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(Math.round(a));
        return s + UI.cur() + body;
    },
    fmt(v, sign) { return this.raw(this.conv(v), sign); },
    // an axis tick: clean numbers (€0, €500K, €2M, −€1M)
    tick(n) {
        const a = Math.abs(n), s = n < 0 ? '−' : '';
        if (!a) return UI.cur() + '0';
        return s + UI.cur() + (a >= 1e6 ? +(a / 1e6).toFixed(2) + 'M' : a >= 1e3 ? +(a / 1e3).toFixed(1) + 'K' : Math.round(a));
    },
    niceStep(range) {
        const r = Math.max(1, range) / 4, e = Math.pow(10, Math.floor(Math.log10(r)));
        for (const m of [1, 2, 2.5, 5, 10]) if (m * e >= r) return m * e;
        return 10 * e;
    },

    // ---------- the data ----------
    sum(led, f) { return Object.values(led || {}).filter(f || (() => true)).reduce((s, v) => s + v, 0); },
    ledgerFor(P) { const a = GameState.agency; return P === 'season' ? (a.ledger || {}) : P === 'last' ? (a.ledgerLast || {}) : (a.ledgerAll || {}); },
    // a season's week-by-week record as running totals: [{ w, cum, net, notes }]
    weeksOf(W, upto) {
        if (!W) return [];
        const out = [], end = Math.min(52, upto != null ? upto : Math.max((W.inc || []).length, (W.out || []).length) - 1);
        let c = W.base || 0;
        for (let w = W.from || 1; w <= end; w++) {
            const net = ((W.inc || [])[w] || 0) + ((W.out || [])[w] || 0);
            c += net;
            out.push({ w, cum: c, net, notes: (W.notes || {})[w] || [] });
        }
        return out;
    },
    seriesThis() { GameState.finWeeks(); return this.weeksOf(GameState.agency.finWeeks, GameState.week); },
    seriesLast() {
        const L = GameState.agency.finWeeksLast;
        return L && L.season === GameState.seasonStartYear - 1 ? this.weeksOf(L, 52) : [];
    },
    // season by season: the recorded seasons, this one so far, and "Earlier" for what came before the record
    seasons() {
        const a = GameState.agency, cur = GameState.seasonStartYear, led = a.ledger || {};
        const list = (a.finSeasons || []).filter(s => s.y < cur).map(s => ({ y: s.y, inc: s.inc, out: s.out }));
        list.push({ y: cur, inc: this.sum(led, v => v > 0), out: this.sum(led, v => v < 0), now: true });
        const all = a.ledgerAll || {};
        const restInc = this.sum(all, v => v > 0) - list.reduce((s, x) => s + x.inc, 0), restOut = this.sum(all, v => v < 0) - list.reduce((s, x) => s + x.out, 0);
        if (Math.abs(restInc) + Math.abs(restOut) >= 1) list.unshift({ y: null, inc: restInc, out: restOut, earlier: true });
        while (list.length > 11) { const p = list.shift(), q = list.shift(); list.unshift({ y: null, inc: p.inc + q.inc, out: p.out + q.out, earlier: true }); }
        return list.map(s => Object.assign(s, { net: s.inc + s.out }));
    },
    // what each client earned the agency in the period (former clients too), best first
    earners(P) {
        const y = GameState.seasonStartYear, key = P === 'season' ? y : P === 'last' ? y - 1 : null;
        const val = p => key == null ? (p.earnedAll || 0) : ((p.earned || {})[key] || 0);
        return GameState.players.filter(p => (p.agentId === 'me' || p.everClient) && val(p) > 0).map(p => ({ p, v: val(p) })).sort((a, b) => b.v - a.v);
    },
    // clients whose contract ends this season, and the weekly commission that ends with them
    atRisk() {
        const y = GameState.seasonStartYear;
        const list = Agency.clients().filter(p => p.contractUntilSeason === y && !p.pendingTransfer && !Agency.isFreeAgent(p) && !p.retiringThisSeason);
        return { list, weekly: list.reduce((s, p) => s + Math.round(p.wage * p.wageCommission / 100), 0) };
    },
    pct(a, b) { return Math.round(Math.abs(a / b - 1) * 100); },
    // "12% more than last season at week 20" (an amount where a percentage means nothing)
    compare(now, then, keyBase, vars) {
        if (then == null) return null;
        const up = now >= then;
        if (now > 0 && then > 0) return { up, text: I18n.t(keyBase + (up ? 'Up' : 'Down'), Object.assign({ pct: this.pct(now, then) }, vars)) };
        return { up, text: I18n.t(keyBase + (up ? 'AmtUp' : 'AmtDown'), Object.assign({ amt: this.fmt(Math.abs(now - then)) }, vars)) };
    },

    // ---------- render ----------
    render(el) {
        const a = GameState.agency, P = this.state.period, y = GameState.seasonStartYear;
        const led = this.ledgerFor(P), inc = this.sum(led, v => v > 0), out = this.sum(led, v => v < 0), net = inc + out;
        const tabs = `<div class="tab-bar tab-bar--sticky" role="tablist" style="margin:0 0 var(--space-4)">${[['season', 'finance.p.season'], ['last', 'finance.p.last'], ['all', 'finance.p.all']]
            .map(([k, t]) => `<button class="tab ${P === k ? 'is-active' : ''}" role="tab" aria-selected="${P === k}" onclick="FinanceScreen.setPeriod('${k}')">${I18n.t(t)}</button>`).join('')}</div>`;
        const noLast = P === 'last' && !Object.keys(a.ledgerLast || {}).length;
        if (noLast) {
            el.innerHTML = `${tabs}<div class="empty"><div class="empty__icon"><i class="ti ti-calendar"></i></div><div class="empty__title">${I18n.t('finance.firstSeason')}</div></div><div id="actionResult"></div>`;
            return;
        }
        el.innerHTML = `${tabs}${this.heroHTML(P, net, inc, out)}
            <div class="fcard fin-chartcard" id="finChart">${this.chartHTML()}</div>
            ${this.tilesHTML(P)}
            ${this.ledgerHTML(I18n.t('finance.comes'), led, 1)}
            ${this.ledgerHTML(I18n.t('finance.goes'), led, -1)}
            ${this.earnersHTML(P)}
            <div id="actionResult"></div>`;
    },
    setPeriod(k) { this.state.period = k; this.state.hover = null; Router.refresh(); },
    setMode(k) { this.state.mode = k; this.state.hover = null; this._repaint(); },
    toggleTable() { this.state.table = !this.state.table; this.state.hover = null; this._repaint(); },
    _repaint() { const box = document.getElementById('finChart'); if (box) box.innerHTML = this.chartHTML(); },

    heroHTML(P, net, inc, out) {
        const y = GameState.seasonStartYear, a = GameState.agency;
        let label, cmp = null, sub;
        if (P === 'season') {
            label = I18n.t('finance.hero.season', { season: GameState.seasonLabelFor(y) });
            const w = GameState.week, last = this.seriesLast().find(x => x.w === w);
            cmp = this.compare(net, last ? last.cum : null, 'finance.vsLast', { w });
            sub = I18n.t('finance.heroSub', { w, bal: this.fmt(a.balance) });
        } else if (P === 'last') {
            label = I18n.t('finance.hero.last', { season: GameState.seasonLabelFor(y - 1) });
            const before = (a.finSeasons || []).find(s => s.y === y - 2);
            cmp = this.compare(net, before ? before.inc + before.out : null, 'finance.vsPrev', { season: GameState.seasonLabelFor(y - 2) });
            sub = I18n.t('finance.incCost', { inc: this.fmt(inc), out: this.fmt(Math.abs(out)) });
        } else {
            label = I18n.t('finance.hero.all', { season: GameState.seasonLabelFor(GameState.gameStartYear()) });
            sub = I18n.t('finance.incCost', { inc: this.fmt(inc), out: this.fmt(Math.abs(out)) });
        }
        const cmpHTML = cmp ? `<div class="fin-cmp ${cmp.up ? 'is-up' : 'is-down'}"><i class="ti ${cmp.up ? 'ti-trending-up' : 'ti-trending-down'}"></i>${UI.esc(cmp.text)}</div>` : '';
        return `<div class="fin-hero"><div class="fin-hero__label">${UI.esc(label)}</div>
            <div class="fin-hero__value ${net >= 0 ? 'is-up' : 'is-down'}">${this.fmt(net, true)}</div>${cmpHTML}<div class="fin-hero__sub">${UI.esc(sub)}</div></div>`;
    },

    // ---------- the chart ----------
    chartHTML() {
        const P = this.state.period, M = P === 'all' ? 'all' : this.state.mode;
        const c = M === 'all' ? this._seasonsChart() : M === 'weekly' ? this._weeklyChart(P) : this._totalChart(P);
        this._hit = c.hit;   // what the pointer can land on: [{ k, x }]
        const modes = P === 'all' ? '' : `<div class="fin-seg" role="tablist">${[['total', 'finance.mode.total'], ['weekly', 'finance.mode.weekly']]
            .map(([k, t]) => `<button role="tab" aria-selected="${M === k}" class="${M === k ? 'is-on' : ''}" onclick="FinanceScreen.setMode('${k}')">${I18n.t(t)}</button>`).join('')}</div>`;
        const legend = c.legend.length ? `<div class="fin-legend">${c.legend.map(l => `<span><i class="fin-key ${l.cls}"></i>${UI.esc(l.label)}</span>`).join('')}</div>` : '';
        const body = this.state.table ? c.table : `<div class="fin-plot"><svg viewBox="0 0 330 184" role="img" aria-label="${UI.esc(c.aria)}" tabindex="0" onkeydown="FinanceScreen.key(event)" class="fin-svg">${c.svg}
            <rect x="40" y="0" width="290" height="166" fill="transparent" onmousemove="FinanceScreen.hoverAt(event)" onclick="FinanceScreen.hoverAt(event)" onmouseleave="FinanceScreen.hoverOff()"></rect></svg>${c.tip}</div>`;
        return `<div class="fin-chart__head"><span class="fin-chart__title">${UI.esc(c.title)}</span></div>${modes}${legend}${body}
            <div class="fin-chart__foot"><span>${UI.esc(c.note)}</span><button class="fin-link" onclick="FinanceScreen.toggleTable()">${I18n.t(this.state.table ? 'finance.showChart' : 'finance.showTable')}</button></div>`;
    },
    _x(w) { const F = this.W; return F.x0 + (F.x1 - F.x0) * (w - 1) / 51; },
    _scale(lo, hi) {
        const st = this.niceStep(hi - lo), L = Math.floor(lo / st) * st, H = Math.max(Math.ceil(hi / st) * st, L + st), F = this.W;
        const y = v => F.y0 - (F.y0 - F.y1) * (v - L) / (H - L), ticks = [];
        for (let v = L; v <= H + st / 2; v += st) ticks.push(`<line class="fin-grid" x1="40" x2="326" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"></line><text class="fin-axis" x="34" y="${(y(v) + 3).toFixed(1)}" text-anchor="end">${this.tick(v)}</text>`);
        return { y, grid: ticks.join('') };
    },
    _weekTicks() { return [1, 13, 26, 39, 52].map(w => `<text class="fin-axis" x="${this._x(w).toFixed(1)}" y="178" text-anchor="${w === 1 ? 'start' : w === 52 ? 'end' : 'middle'}">${I18n.t('finance.wk', { w })}</text>`).join(''); },
    _col(cx, half, top, base, cls, label) {
        const up = top <= base, k = Math.min(4, half, Math.abs(base - top)), l = cx - half, r = cx + half, f = n => n.toFixed(1);
        const d = up ? `M${f(l)} ${f(base)} V${f(top + k)} Q${f(l)} ${f(top)} ${f(l + k)} ${f(top)} H${f(r - k)} Q${f(r)} ${f(top)} ${f(r)} ${f(top + k)} V${f(base)} Z`
            : `M${f(l)} ${f(base)} V${f(top - k)} Q${f(l)} ${f(top)} ${f(l + k)} ${f(top)} H${f(r - k)} Q${f(r)} ${f(top)} ${f(r)} ${f(top - k)} V${f(base)} Z`;
        return `<path class="${cls}" d="${d}"></path>` + (label ? `<text class="fin-val" x="${f(cx)}" y="${f(up ? top - 6 : top + 13)}" text-anchor="middle">${label}</text>` : '');
    },
    _tip(x, head, lines) {
        if (x == null) return '';
        const left = Math.max(0, Math.min(55, (x - 70) / this.W.w * 100));   // (the box is about 45% of the chart wide)
        return `<div class="fin-tip" style="left:${left.toFixed(1)}%"><div class="fin-tip__head">${UI.esc(head)}</div>${lines.map(l => `<div class="fin-tip__line">${l.cls ? `<i class="fin-key ${l.cls}"></i>` : ''}<span${l.note ? ' class="fin-tip__note"' : ''}>${UI.esc(l.text)}</span></div>`).join('')}</div>`;
    },
    _noteLines(notes) { return (notes || []).slice().sort((p, q) => Math.abs(q[1]) - Math.abs(p[1])).slice(0, 2).map(n => ({ note: true, text: this.catLabel(n[0]) + (n[2] ? ': ' + n[2] : '') + ' ' + this.fmt(n[1], true) })); },
    _weekTable(main, ctx, colA, colB, field) {
        const byW = {}; ctx.forEach(x => { byW[x.w] = x; });
        const rows = main.slice().reverse().map(x => `<tr><th scope="row">${I18n.t('finance.week', { w: x.w })}</th><td class="num">${this.fmt(x[field], true)}</td><td class="num fin-dim">${byW[x.w] ? this.fmt(byW[x.w][field], true) : '–'}</td></tr>`).join('');
        return `<div class="fin-tablebox"><table class="fin-table"><thead><tr><th scope="col" style="width:26%">${I18n.t('finance.colWeek')}</th><th scope="col" class="num" style="width:37%">${UI.esc(colA)}</th><th scope="col" class="num" style="width:37%">${UI.esc(colB)}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    },
    _fromNote(main, base) { return main.length && main[0].w > 1 ? I18n.t('finance.note.from', { w: main[0].w }) : base; },

    _totalChart(P) {
        const main = P === 'season' ? this.seriesThis() : this.seriesLast(), ctx = P === 'season' ? this.seriesLast() : [];
        const y = GameState.seasonStartYear, nameA = I18n.t(P === 'season' ? 'finance.thisSeason' : 'finance.lastSeason'), nameB = I18n.t('finance.lastSeason');
        const cv = v => this.conv(v), vals = main.concat(ctx).map(x => cv(x.cum));
        const S = this._scale(Math.min(0, ...vals), Math.max(1, ...vals)), X = w => this._x(w);
        const path = arr => arr.map((p, i) => (i ? 'L' : 'M') + X(p.w).toFixed(1) + ' ' + S.y(cv(p.cum)).toFixed(1)).join(' ');
        let svg = S.grid + this._weekTicks();
        if (main.length > 1) svg += `<path class="fin-area" d="${path(main)} L${X(main[main.length - 1].w).toFixed(1)} ${S.y(0).toFixed(1)} L${X(main[0].w).toFixed(1)} ${S.y(0).toFixed(1)} Z"></path>`;
        if (ctx.length) svg += `<path class="fin-line fin-line--ctx" d="${path(ctx)}"></path>`;
        if (main.length) svg += `<path class="fin-line" d="${path(main)}"></path>`;
        const h = this.state.hover;
        if (h != null) svg += `<line class="fin-cross" x1="${X(h).toFixed(1)}" x2="${X(h).toFixed(1)}" y1="10" y2="162"></line>`;
        // the end label sits up and to the left of its dot; early in a season there is no room there (the axis), so above it
        const dot = (p, cls) => {
            const x = X(p.w), y = S.y(cv(p.cum)), t = this.raw(cv(p.cum), true), wid = t.length * 6.3, left = x - 6 - wid >= 44;
            return `<circle class="fin-dot ${cls}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"></circle><text class="fin-val" x="${(left ? x - 6 : Math.max(x, 44 + wid / 2)).toFixed(1)}" y="${(y - (left ? 9 : 12)).toFixed(1)}" text-anchor="${left ? 'end' : 'middle'}">${t}</text>`;
        };
        if (ctx.length) svg += dot(ctx[ctx.length - 1], 'fin-dot--ctx');
        if (main.length) svg += dot(main[main.length - 1], '');
        let tip = '';
        if (h != null) {
            const a = main.find(p => p.w === h), b = ctx.find(p => p.w === h), lines = [];
            if (a) lines.push({ cls: 'fin-key--pos', text: nameA + ' ' + this.fmt(a.cum, true) });
            if (b) lines.push({ cls: 'fin-key--ctx', text: nameB + ' ' + this.fmt(b.cum, true) });
            if (lines.length) tip = this._tip(X(h), I18n.t('finance.week', { w: h }), lines.concat(this._noteLines(a && a.notes)));
        }
        const weeks = new Set(main.map(p => p.w).concat(ctx.map(p => p.w)));
        const end = main.length ? main[main.length - 1] : null;
        return {
            title: I18n.t(P === 'season' ? 'finance.chart.season' : 'finance.chart.last', { season: GameState.seasonLabelFor(y - 1) }),
            legend: ctx.length ? [{ cls: 'fin-key--pos', label: nameA }, { cls: 'fin-key--ctx', label: nameB }] : [],
            svg, tip, hit: [...weeks].sort((p, q) => p - q).map(w => ({ k: w, x: X(w) })),
            note: this._fromNote(main, I18n.t('finance.note.total')),
            aria: I18n.t('finance.aria.total', { name: nameA, amt: end ? this.fmt(end.cum, true) : this.fmt(0), w: end ? end.w : GameState.week }),
            table: this._weekTable(main, ctx, nameA, nameB, 'cum'),
        };
    },
    _weeklyChart(P) {
        const main = P === 'season' ? this.seriesThis() : this.seriesLast(), ctx = P === 'season' ? this.seriesLast() : [];
        const y = GameState.seasonStartYear, nameA = I18n.t(P === 'season' ? 'finance.thisSeason' : 'finance.lastSeason'), nameB = I18n.t('finance.lastSeason');
        const cv = v => this.conv(v), vals = main.map(x => cv(x.net));
        const S = this._scale(Math.min(0, ...vals), Math.max(1, ...vals)), X = w => this._x(w), base = S.y(0);
        const top = vals.length ? vals.indexOf(Math.max(...vals)) : -1;
        let svg = S.grid + this._weekTicks();
        main.forEach((p, i) => { svg += this._col(X(p.w), 1.8, S.y(vals[i]), base, vals[i] >= 0 ? 'fin-bar' : 'fin-bar fin-bar--neg', i === top && vals[i] > 0 ? this.raw(vals[i], true) : ''); });
        if (vals.length) {
            const avg = vals.reduce((s, v) => s + v, 0) / vals.length, mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
            const right = main[main.length - 1].w < 44 || mean(vals.slice(-8)) <= mean(vals.slice(0, 8));
            svg += `<line class="fin-ref" x1="40" x2="326" y1="${S.y(avg).toFixed(1)}" y2="${S.y(avg).toFixed(1)}"></line><text class="fin-val fin-val--ref" x="${right ? 326 : 40}" y="${(S.y(avg) - 5).toFixed(1)}" text-anchor="${right ? 'end' : 'start'}">${I18n.t('finance.avg', { amt: this.raw(avg, true) })}</text>`;
        }
        const h = this.state.hover;
        let tip = '';
        if (h != null) {
            const a = main.find(p => p.w === h), b = ctx.find(p => p.w === h);
            if (a) {
                svg += `<line class="fin-cross" x1="${X(h).toFixed(1)}" x2="${X(h).toFixed(1)}" y1="10" y2="162"></line>`;
                const lines = [{ cls: a.net >= 0 ? 'fin-key--pos' : 'fin-key--neg', text: nameA + ' ' + this.fmt(a.net, true) }];
                if (b) lines.push({ cls: 'fin-key--ctx', text: nameB + ' ' + this.fmt(b.net, true) });
                tip = this._tip(X(h), I18n.t('finance.week', { w: h }), lines.concat(this._noteLines(a.notes)));
            }
        }
        const best = top >= 0 ? main[top] : null;
        return {
            title: I18n.t(P === 'season' ? 'finance.chart.season' : 'finance.chart.last', { season: GameState.seasonLabelFor(y - 1) }),
            legend: [], svg, tip, hit: main.map(p => ({ k: p.w, x: X(p.w) })),
            note: this._fromNote(main, I18n.t('finance.note.weekly')),
            aria: I18n.t('finance.aria.weekly', { name: nameA, amt: best ? this.fmt(best.net, true) : this.fmt(0), w: best ? best.w : 1 }),
            table: this._weekTable(main, ctx, nameA, nameB, 'net'),
        };
    },
    _seasonsChart() {
        const list = this.seasons(), n = list.length, F = this.W, cv = v => this.conv(v), nets = list.map(s => cv(s.net));
        const S = this._scale(Math.min(0, ...nets), Math.max(1, ...nets)), base = S.y(0), band = (F.x1 - F.x0) / n, half = Math.min(12, band / 2 - 2);
        const lab = s => s.earlier ? I18n.t('finance.earlier') : GameState.seasonLabelFor(s.y);
        const maxI = nets.indexOf(Math.max(...nets)), minI = nets.indexOf(Math.min(...nets));
        let svg = S.grid;
        list.forEach((s, i) => {
            const cx = F.x0 + band * (i + 0.5), show = n <= 6 || i === maxI || i === minI || s.now;
            svg += this._col(cx, half, S.y(nets[i]), base, nets[i] >= 0 ? 'fin-bar' : 'fin-bar fin-bar--neg', show ? this.raw(nets[i], true) : '');
            svg += `<text class="fin-axis" x="${cx.toFixed(1)}" y="178" text-anchor="middle">${UI.esc(n > 7 && !s.earlier ? GameState.seasonLabelFor(s.y).slice(-2) : lab(s))}</text>`;
        });
        const h = this.state.hover;
        let tip = '';
        if (h != null && list[h]) {
            const s = list[h], cx = F.x0 + band * (h + 0.5);
            tip = this._tip(cx, lab(s) + (s.now ? ' (' + I18n.t('finance.soFar') + ')' : ''), [{ cls: 'fin-key--pos', text: I18n.t('finance.colIncome') + ' ' + this.fmt(s.inc) }, { cls: 'fin-key--neg', text: I18n.t('finance.colCosts') + ' ' + this.fmt(Math.abs(s.out)) }]);
        }
        const rows = list.slice().reverse().map(s => `<tr><th scope="row">${UI.esc(lab(s))}</th><td class="num">${this.fmt(s.inc)}</td><td class="num">${this.fmt(s.out)}</td><td class="num" style="font-weight:var(--weight-semibold)">${this.fmt(s.net, true)}</td></tr>`).join('');
        return {
            title: I18n.t('finance.chart.all'),
            legend: nets.some(v => v < 0) ? [{ cls: 'fin-key--pos', label: I18n.t('finance.gained') }, { cls: 'fin-key--neg', label: I18n.t('finance.lost') }] : [],
            svg, tip, hit: list.map((s, i) => ({ k: i, x: F.x0 + band * (i + 0.5) })),
            note: list.some(s => s.earlier) ? I18n.t('finance.note.earlier') : I18n.t('finance.note.all', { season: GameState.seasonLabelFor(GameState.seasonStartYear) }),
            aria: I18n.t('finance.aria.all', { list: list.map((s, i) => lab(s) + ' ' + this.raw(nets[i], true)).join(', ') }),
            table: `<div class="fin-tablebox"><table class="fin-table"><thead><tr><th scope="col" style="width:22%">${I18n.t('finance.colSeason')}</th><th scope="col" class="num" style="width:26%">${I18n.t('finance.colIncome')}</th><th scope="col" class="num" style="width:26%">${I18n.t('finance.colCosts')}</th><th scope="col" class="num" style="width:26%">${I18n.t('finance.colNet')}</th></tr></thead><tbody>${rows}</tbody></table></div>`,
        };
    },
    // the pointer (or a tap) picks the nearest week or season; arrows step through them
    hoverAt(e) {
        const svg = e.currentTarget && e.currentTarget.ownerSVGElement; if (!svg || !this._hit || !this._hit.length) return;
        const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * this.W.w / (r.width || this.W.w);
        let best = this._hit[0];
        this._hit.forEach(t => { if (Math.abs(t.x - x) < Math.abs(best.x - x)) best = t; });
        if (best.k !== this.state.hover) { this.state.hover = best.k; this._repaint(); }
    },
    hoverOff() { if (this.state.hover != null) { this.state.hover = null; this._repaint(); } },
    key(e) {
        if (!this._hit || !this._hit.length) return;
        const keys = this._hit.map(t => t.k), i = keys.indexOf(this.state.hover);
        let j = null;
        if (e.key === 'ArrowLeft') j = i < 0 ? keys.length - 1 : Math.max(0, i - 1);
        if (e.key === 'ArrowRight') j = i < 0 ? keys.length - 1 : Math.min(keys.length - 1, i + 1);
        if (e.key === 'Escape') { this.hoverOff(); return; }
        if (j == null) return;
        e.preventDefault();
        this.state.hover = keys[j]; this._repaint();
        const svg = document.querySelector('#finChart svg'); if (svg) svg.focus();
    },

    // ---------- tiles, lists, clients ----------
    tilesHTML(P) {
        const tile = (label, value, cls, sub) => `<div class="fcard fin-tile"><div class="fin-tile__label">${UI.esc(label)}</div><div class="fin-tile__value ${cls}">${value}</div><div class="fin-tile__sub">${UI.esc(sub)}</div></div>`;
        let t;
        if (P === 'season') {
            const b = Agency.weeklyBreakdown(), inW = b.wageComm + b.sponsorComm, outW = b.scoutWages + b.office + b.facilities, bal = GameState.agency.balance;
            const lasts = outW > inW && bal > 0 ? I18n.t('finance.tile.lasts', { n: Math.floor(bal / (outW - inW)) }) : I18n.t('finance.tile.outSub');
            t = [tile(I18n.t('finance.tile.in'), this.fmt(inW, true), 'is-up', I18n.t('finance.tile.inSub')), tile(I18n.t('finance.tile.out'), this.fmt(-outW), 'is-down', lasts)];
        } else if (P === 'last') {
            const led = this.ledgerFor('last'), n = 52;
            t = [tile(I18n.t('finance.tile.avgIn'), this.fmt(this.sum(led, v => v > 0) / n, true), 'is-up', I18n.t('finance.tile.weeks', { n })), tile(I18n.t('finance.tile.avgOut'), this.fmt(this.sum(led, v => v < 0) / n), 'is-down', I18n.t('finance.tile.weeks', { n }))];
        } else {
            const list = this.seasons().filter(s => !s.earlier), best = list.reduce((m, s) => (!m || s.net > m.net ? s : m), null);
            const ever = this.earners('all'), withYou = ever.filter(e => e.p.agentId === 'me').length;
            t = [tile(I18n.t('finance.tile.best'), best ? this.fmt(best.net, true) : '–', best && best.net < 0 ? 'is-down' : 'is-up', best ? GameState.seasonLabelFor(best.y) : ''),
                tile(I18n.t('finance.tile.earners'), String(ever.length), '', I18n.t('finance.tile.withYou', { n: withYou }))];
        }
        return `<div class="fin-tiles">${t.join('')}</div>`;
    },
    ledgerHTML(title, led, sign) {
        const cats = this.ORDER.filter(c => led[c] != null).concat(Object.keys(led).filter(c => !this.ORDER.includes(c))).filter(c => sign > 0 ? led[c] > 0 : led[c] < 0)
            .sort((p, q) => Math.abs(led[q]) - Math.abs(led[p]));
        const total = cats.reduce((s, c) => s + led[c], 0), max = cats.length ? Math.abs(led[cats[0]]) : 1;
        const rows = cats.map(c => {
            const route = sign < 0 ? this.COST_LINK[c] : null, pct = Math.max(2, Math.round(Math.abs(led[c]) / max * 100));
            const inner = `<div class="fin-row__main"><div class="fin-row__top"><span>${UI.esc(this.catLabel(c))}</span><span class="fin-num">${this.fmt(led[c], true)}</span></div>
                <div class="fin-meter"><div class="fin-meter__fill ${sign > 0 ? '' : 'fin-meter__fill--neg'}" style="width:${pct}%"></div></div></div>`;
            return route ? `<a class="fin-row" href="#${route}">${inner}<i class="ti ti-chevron-right fin-row__chev"></i></a>` : `<div class="fin-row">${inner}</div>`;
        }).join('');
        return `<div class="fcard fin-list"><div class="fin-list__head"><span>${UI.esc(title)}</span><span class="${sign > 0 ? 'is-up' : 'is-down'}">${this.fmt(total, true)}</span></div>
            ${rows || `<p class="muted" style="padding:6px 0 10px">${I18n.t('finance.nothingYet')}</p>`}</div>`;
    },
    earnersHTML(P) {
        const y = GameState.seasonStartYear, all = this.earners(P), top = all.slice(0, 8), more = all.length - top.length;
        const sub = P === 'season' ? I18n.t('finance.earners.season') : P === 'last' ? GameState.seasonLabelFor(y - 1) : I18n.t('finance.earners.all', { season: GameState.seasonLabelFor(GameState.gameStartYear()) });
        let risk = '';
        if (P === 'season') {
            const r = this.atRisk(), inW = Agency.weeklyBreakdown().wageComm;
            if (r.list.length && r.weekly > 0) risk = `<div class="fin-risk"><i class="ti ti-signature"></i><span>${UI.esc(I18n.t(r.list.length === 1 ? 'finance.risk1' : 'finance.riskN',
                { amt: this.fmt(r.weekly), pct: inW ? Math.round(r.weekly / inW * 100) : 100, n: r.list.length }))}</span></div>`;
        }
        const ending = new Set(P === 'season' ? this.atRisk().list.map(p => p.id) : []);
        const max = top.length ? top[0].v : 1;
        const rows = top.map((e, i) => {
            const p = e.p, mine = p.agentId === 'me';
            const where = mine ? `${p.position} · ${p.clubId ? UI.esc(UI.clubShort(p.clubId)) : I18n.t('finance.freeAgent')}` : `${p.position} · ${I18n.t('finance.formerClient')}`;
            const ends = ending.has(p.id) ? `<span class="fin-ends"><i class="ti ti-signature"></i>${I18n.t('finance.ends', { season: GameState.seasonLabelFor(y) })}</span>` : '';
            return `<a class="fin-earner" href="${Router.link('client', p.id)}"><div class="fin-earner__top"><span class="fin-earner__rank">${i + 1}</span>
                <span class="fin-earner__who"><span class="fin-earner__name">${UI.esc(p.name)}</span><span class="fin-earner__sub">${where}${ends}</span></span>
                <span class="fin-num fin-earner__v">${this.fmt(e.v)}</span></div><div class="fin-meter fin-meter--thin"><div class="fin-meter__fill" style="width:${Math.max(2, Math.round(e.v / max * 100))}%"></div></div></a>`;
        }).join('');
        return `<div class="fcard fin-list"><div class="fin-list__head"><span>${I18n.t('finance.earners')}</span><span class="fin-list__sub">${UI.esc(sub)}</span></div>${risk}
            ${rows || `<p class="muted" style="padding:6px 0 10px">${I18n.t('finance.noEarners')}</p>`}${more > 0 ? `<p class="hint" style="margin:6px 0 4px">${I18n.t('finance.more', { n: more })}</p>` : ''}</div>`;
    },
};
Router.register('finance', { isMain: false, parent: 'agency', title: () => I18n.t('finance.title'), render(el) { FinanceScreen.render(el); } });
