// ============================================================
//  Badges: the all-time collection, reached from the Start screen.
//  Everything here comes from the device-wide ledger (AchLedger, ui/js/prefs.js), which every save
//  on this phone feeds (js/badges.js). No save is loaded and nothing here can be collected: rewards
//  stay inside the save that earned them.
//
//  Main view: the nine country badges with their progress, then three tabs (Records, Titles,
//  Milestones). A badge opens its country (records per league and of its national team, + titles); a
//  league or a national team opens its records, each with the save that broke it first. The other
//  national teams' records sit in a "National teams" group of their own and belong to no badge. A full-screen takeover like Achievements, so it
//  borrows the Settings shell (set-wrap / set-bar / set-body).
// ============================================================
const BadgesScreen = {
    _tab: 'records',
    _view: null,        // null = main, { country: 'EN' }, or { div: 'PREM', from: 'EN' | null }
    img(code) { return `assets/img/badges/${code}.webp`; },

    show(view) {
        if (view !== undefined) this._view = view;
        if (typeof SettingsScreen !== 'undefined' && SettingsScreen._injectCSS) SettingsScreen._injectCSS();
        this._injectCSS();
        const L = (typeof AchLedger !== 'undefined') ? AchLedger.all() : {};
        const v = this._view;
        let title = I18n.t('start.badges'), body;
        if (v && v.div) { title = LeagueRecords.divName(v.div); body = this._divView(v.div, L); }
        else if (v && v.country) { title = Badges.country(v.country); body = this._countryView(v.country, L); }
        else body = this._main(L);
        document.getElementById('app').innerHTML = `<div class="set-wrap" data-screen="badges">
            <div class="set-bar">
                <button class="set-close" onclick="BadgesScreen.back()" aria-label="${I18n.t('common.back')}"><i class="ti ti-chevron-left" style="font-size:24px"></i></button>
                <span class="set-title">${UI.esc(title)}</span>
            </div>
            <div class="set-body">${body}</div>
        </div>`;
    },
    back() {
        const v = this._view;
        if (v && v.div && v.from) { this.show({ country: v.from }); return; }
        if (v) { this.show(null); return; }
        if (typeof StartScreen !== 'undefined') StartScreen.show();
    },
    open(code) { this.show({ country: code }); },
    openDiv(div, from) { this.show({ div, from: from || null }); },
    setTab(t) { this._tab = t; const sc = document.querySelector('.set-body'), y = sc ? sc.scrollTop : 0; this.show(null); const sc2 = document.querySelector('.set-body'); if (sc2) sc2.scrollTop = y; },

    // ---- pieces ----
    _first(e) {
        if (!e) return '';
        let date = '';
        try { date = new Date(e.t).toLocaleDateString(I18n.locale || undefined); } catch (x) { date = ''; }
        return UI.esc(e.s || I18n.t('bdg.unnamed')) + (date ? ' · ' + date : '');
    },
    _bar(have, total) { return `<div class="bdg-bar"><i style="width:${total ? Math.round(have / total * 100) : 0}%"></i></div>`; },
    _pips(div, L) {
        const keys = LeagueRecords.keysOf(div), on = keys.filter(k => L['lr:' + LeagueRecords.id(div, k)]).length;
        return { on, total: keys.length, html: `<div class="bdg-pips">${keys.map((k, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</div>` };
    },
    _divRow(div, L, from) {
        const p = this._pips(div, L);
        return `<button class="bdg-lg" onclick="BadgesScreen.openDiv('${div}'${from ? `,'${from}'` : ''})">
            <span class="bdg-lgn"><b>${UI.esc(LeagueRecords.divName(div))}</b>${p.html}</span>
            <span class="bdg-n${p.on === p.total ? ' bdg-n--full' : ''}">${p.on}/${p.total}</span><i class="ti ti-chevron-right bdg-go"></i></button>`;
    },
    _titleRow(id, L) {
        const e = L['t:' + id];
        return `<div class="bdg-it${e ? ' bdg-it--on' : ''}"><span class="bdg-ck">${e ? '<i class="ti ti-check"></i>' : ''}</span>
            <span class="bdg-tm"><b>${UI.esc(compName(id))}</b><span>${e ? this._first(e) : I18n.t('bdg.notWon')}</span></span></div>`;
    },
    _label(text, count, code) {
        return `<div class="set-heading bdg-head">${code ? `<img src="${this.img(code)}" alt="">` : ''}<span>${UI.esc(text)}</span>${count ? `<em>${count}</em>` : ''}</div>`;
    },

    // ---- main: the nine badges, then the tabs ----
    _main(L) {
        const T = Badges.totals(L), all = Badges.all(L);
        const have = all.reduce((s, b) => s + b.have, 0), total = all.reduce((s, b) => s + b.total, 0);
        const summary = `<div class="bdg-sum">
            <div class="bdg-big">${T.badges}<span> / ${I18n.t('bdg.ofBadges', { total: T.badgesTotal })}</span></div>
            ${this._bar(have, total)}
            <div class="bdg-split"><span>${I18n.t('bdg.records', { n: T.records, total: T.recordsTotal })}</span><span>${I18n.t('bdg.titles', { n: T.titles, total: T.titlesTotal })}</span><span>${I18n.t('bdg.milestones', { n: T.milestones, total: T.milestonesTotal })}</span></div>
            <p class="bdg-intro">${I18n.t('bdg.intro')}</p></div>`;
        const grid = `<div class="bdg-grid">${all.map(b => `<button class="bdg-card${b.done ? ' bdg-card--done' : ''}" onclick="BadgesScreen.open('${b.code}')">
            <img src="${this.img(b.code)}" alt="">
            <b>${UI.esc(b.country)}</b>${this._bar(b.have, b.total)}
            <span>${b.done ? I18n.t('bdg.complete') : b.have + ' / ' + b.total}</span></button>`).join('')}</div>`;
        const tabs = ['records', 'titles', 'milestones'];
        const pills = `<div class="bdg-tabs">${tabs.map(t => `<button class="bdg-tab${this._tab === t ? ' bdg-tab--on' : ''}" onclick="BadgesScreen.setTab('${t}')">${I18n.t('bdg.tab.' + t)}</button>`).join('')}</div>`;
        const content = this._tab === 'titles' ? this._titlesTab(L) : this._tab === 'milestones' ? this._milestonesTab(L) : this._recordsTab(L);
        return summary + grid + pills + content;
    },
    // a country's record rows: its divisions, then its national team
    _countryDivs(country) {
        const divs = ((typeof COUNTRY_DIVS !== 'undefined' && COUNTRY_DIVS[country]) || []).filter(d => LeagueRecords.has(d));
        const nt = Badges.ntDiv(country);
        return nt ? divs.concat(nt) : divs;
    },
    _recordsTab(L) {
        return Badges.COUNTRIES.map(([code, country]) => {
            const divs = this._countryDivs(country);
            if (!divs.length) return '';
            const p = Badges.progress(code, L);
            return this._label(country, `${p.records.have} / ${p.records.total}`, code) + divs.map(d => this._divRow(d, L, null)).join('');
        }).join('') + this._compRecords(L);
    },
    // records collected like the leagues' but part of no badge: the European and international
    // competitions, and the national teams other than the nine badge countries' (only the ones with
    // something in the ledger are listed: 209 empty rows would bury the rest; the count is over all)
    _compRecords(L) {
        const LR = LeagueRecords, all = LR.divisions().filter(d => !LR.isLeague(d));
        const comps = all.filter(d => !LR.isNation(d));
        const mine = new Set(Badges.COUNTRIES.map(([, c]) => Badges.ntDiv(c)).filter(Boolean));
        const nations = all.filter(d => LR.isNation(d) && !mine.has(d));
        const count = ids => {
            let have = 0, total = 0;
            ids.forEach(d => LR.keysOf(d).forEach(k => { total++; if (L['lr:' + LR.id(d, k)]) have++; }));
            return `${have} / ${total}`;
        };
        const groups = [['europe', comps.filter(d => !LR.isIntl(d))], ['intl', comps.filter(d => LR.isIntl(d))]].map(([g, ids]) => {
            if (!ids.length) return '';
            return this._label(I18n.t('bdg.grp.' + g), count(ids)) + ids.map(d => this._divRow(d, L, null)).join('');
        }).join('') + (comps.length ? `<p class="bdg-note">${I18n.t('bdg.compRecNote')}</p>` : '');
        if (!nations.length) return groups;
        const shown = nations.filter(d => LR.keysOf(d).some(k => L['lr:' + LR.id(d, k)]))
            .sort((a, b) => LR.divName(a).localeCompare(LR.divName(b), I18n.locale || undefined));
        return groups + this._label(I18n.t('bdg.grp.nat'), count(nations))
            + (shown.length ? shown.map(d => this._divRow(d, L, null)).join('') : `<p class="bdg-note" style="margin-top:0">${I18n.t('bdg.natNone')}</p>`)
            + `<p class="bdg-note">${I18n.t('bdg.natNote')}</p>`;
    },
    _titlesTab(L) {
        const card = ids => `<div class="set-group bdg-card-list">${ids.map(id => this._titleRow(id, L)).join('')}</div>`;
        const countries = Badges.COUNTRIES.map(([code, country]) => {
            const p = Badges.progress(code, L);
            return this._label(country, `${p.titles.have} / ${p.titles.total}`, code) + card(Badges.titlesOf(country));
        }).join('');
        const eu = Badges.extra('europe', L), intl = Badges.extra('intl', L);
        return countries
            + this._label(I18n.t('bdg.grp.europe'), `${eu.have} / ${eu.total}`) + card(eu.ids)
            + this._label(I18n.t('bdg.grp.intl'), `${intl.have} / ${intl.total}`) + card(intl.ids)
            + `<p class="bdg-note">${I18n.t('bdg.extraNote')}</p>`;
    },
    _milestonesTab(L) {
        if (typeof Achievements === 'undefined') return '';
        const defs = Achievements._buildDefs(), by = {};
        defs.forEach(d => (by[d.group] = by[d.group] || []).push(d));
        return Achievements.GROUP_ORDER.filter(g => by[g]).map(g => {
            const rows = by[g].map(d => {
                const e = L['ach:' + d.id];
                return `<div class="bdg-it${e ? ' bdg-it--on' : ''}"><span class="bdg-ck">${e ? '<i class="ti ti-check"></i>' : ''}</span>
                    <span class="bdg-tm"><b>${I18n.t(d.key, d.vars)}</b><span>${e ? this._first(e) : I18n.t('bdg.notYet')}</span></span></div>`;
            }).join('');
            const n = by[g].filter(d => L['ach:' + d.id]).length;
            return this._label(I18n.t('ach.grp.' + g), `${n} / ${by[g].length}`) + `<div class="set-group bdg-card-list">${rows}</div>`;
        }).join('');
    },

    // ---- one country: what its badge still needs ----
    _countryView(code, L) {
        const p = Badges.progress(code, L), country = p.country;
        const divs = this._countryDivs(country);
        const hero = `<div class="bdg-hero${p.done ? ' bdg-hero--done' : ''}"><img src="${this.img(code)}" alt="">
            <div><div class="bdg-big">${p.have}<span> / ${p.total}</span></div>${this._bar(p.have, p.total)}
            <p>${p.kept ? I18n.t('bdg.earnedKept') : p.done ? I18n.t('bdg.earned') : I18n.t('bdg.countryHint', { country: UI.esc(country) })}</p></div></div>`;
        const chips = Badges.titlesOf(country).map(id => {
            const e = L['t:' + id];
            return `<span class="bdg-chip${e ? ' bdg-chip--on' : ''}">${e ? '<i class="ti ti-check"></i>' : ''}${UI.esc(compName(id))}</span>`;
        }).join('');
        return hero
            + this._label(I18n.t('bdg.recordsHead'), `${p.records.have} / ${p.records.total}`) + divs.map(d => this._divRow(d, L, code)).join('')
            + this._label(I18n.t('bdg.tab.titles'), `${p.titles.have} / ${p.titles.total}`) + `<div class="bdg-chips">${chips}</div>`;
    },

    // ---- one league, competition or national team: its records, and the save that broke each first ----
    _divView(div, L) {
        const D = LeagueRecords.data()[div] || {}, p = this._pips(div, L);
        const head = `<div class="bdg-sum"><div class="bdg-big">${p.on}<span> / ${I18n.t('bdg.ofRecords', { total: p.total })}</span></div>${this._bar(p.on, p.total)}</div>`;
        return head + LeagueRecords.groups(div).map(g => this._label(g.label) + `<div class="set-group bdg-card-list">${g.keys.map(k => {
            const e = L['lr:' + LeagueRecords.id(div, k)];
            return `<div class="bdg-it${e ? ' bdg-it--on' : ''}"><span class="bdg-ck">${e ? '<i class="ti ti-check"></i>' : ''}</span>
                <span class="bdg-tm"><b>${I18n.t(LeagueRecords.rowKey(div, k))}</b><span>${e ? this._first(e) : I18n.t('bdg.notBroken')}</span></span>
                <span class="bdg-rv">${D[k]}</span></div>`;
        }).join('')}</div>`).join('') + `<p class="bdg-note">${I18n.t('bdg.divNote')}</p>`;
    },

    _injectCSS() {
        if (document.getElementById('bdgCSS')) return;
        const css = `
        .bdg-sum{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:14px}
        .bdg-big{font-size:30px;font-weight:var(--weight-bold);line-height:1;letter-spacing:-.02em;color:var(--text-bright);font-variant-numeric:tabular-nums}
        .bdg-big span{font-size:var(--fs-sm);font-weight:var(--weight-regular);color:var(--text-dim);letter-spacing:0}
        .bdg-bar{height:7px;border-radius:4px;background:var(--line-strong);overflow:hidden;margin:10px 0 8px}
        .bdg-bar i{display:block;height:100%;background:var(--gold)}
        .bdg-split{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:var(--fs-xs);color:var(--text-secondary);font-variant-numeric:tabular-nums}
        .bdg-intro{margin:10px 0 0;font-size:var(--fs-xs);color:var(--text-dim);line-height:1.45}
        .bdg-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:12px}
        .bdg-card{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:9px 6px 8px;text-align:center;color:var(--text);font:inherit;cursor:pointer;min-width:0}
        .bdg-card img{width:56px;height:56px;display:block;margin:0 auto 4px;filter:grayscale(1) brightness(.6);opacity:.55}
        .bdg-card b{display:block;font-size:var(--fs-xs);font-weight:var(--weight-semibold);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .bdg-card .bdg-bar{height:4px;margin:5px 4px 4px}
        .bdg-card span{font-size:10.5px;color:var(--text-dim);font-variant-numeric:tabular-nums}
        .bdg-card--done{border-color:color-mix(in srgb,var(--gold) 45%,transparent);background:linear-gradient(180deg,color-mix(in srgb,var(--gold) 10%,transparent),transparent)}
        .bdg-card--done img{filter:none;opacity:1}
        .bdg-card--done span{color:var(--gold);font-weight:var(--weight-bold)}
        .bdg-tabs{display:flex;gap:6px;margin:16px 0 4px}
        .bdg-tab{flex:1;min-width:0;background:var(--surface);border:1px solid var(--line);color:var(--text-secondary);border-radius:999px;padding:8px 4px;font:inherit;font-size:var(--fs-sm);font-weight:var(--weight-semibold);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .bdg-tab--on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink,#04140c)}
        .bdg-head{display:flex;align-items:center;gap:8px}
        .bdg-head img{width:20px;height:20px}
        .bdg-head em{margin-left:auto;font-style:normal;font-variant-numeric:tabular-nums}
        .bdg-lg{width:100%;display:flex;align-items:center;gap:10px;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:9px 12px;margin-bottom:6px;color:var(--text);font:inherit;text-align:left;cursor:pointer}
        .bdg-lgn{flex:1;min-width:0}
        .bdg-lgn b{display:block;font-size:var(--fs-sm);font-weight:var(--weight-semibold);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .bdg-pips{display:flex;gap:3px;margin-top:5px}
        .bdg-pips i{width:14px;height:5px;border-radius:2px;background:var(--line-strong)}
        .bdg-pips i.on{background:var(--gold)}
        .bdg-n{font-size:var(--fs-xs);color:var(--text-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}
        .bdg-n--full{color:var(--gold);font-weight:var(--weight-bold)}
        .bdg-go{color:var(--text-faint);font-size:16px}
        .bdg-it{display:flex;align-items:center;gap:11px;padding:10px 14px;border-bottom:.5px solid var(--line-faint)}
        .set-group .bdg-it:last-child{border-bottom:none}
        .bdg-ck{width:20px;height:20px;border-radius:50%;flex:none;display:grid;place-items:center;border:1.5px solid var(--line-strong)}
        .bdg-it--on .bdg-ck{border:none;background:var(--gold);color:#1a1406;font-size:13px}
        .bdg-tm{flex:1;min-width:0}
        .bdg-tm b{display:block;font-size:var(--fs-sm);font-weight:var(--weight-semibold);color:var(--text)}
        .bdg-tm span{display:block;font-size:var(--fs-xs);color:var(--text-dim);overflow-wrap:anywhere}
        .bdg-it--on .bdg-tm span{color:var(--text-secondary)}
        .bdg-rv{font-size:var(--fs-lg);font-weight:var(--weight-bold);font-variant-numeric:tabular-nums;color:var(--text-bright)}
        .bdg-it--on .bdg-rv{color:var(--text-dim)}
        .bdg-hero{display:flex;align-items:center;gap:14px;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:14px}
        .bdg-hero img{width:84px;height:84px;flex:none;filter:grayscale(1) brightness(.6);opacity:.6}
        .bdg-hero--done img{filter:none;opacity:1}
        .bdg-hero>div{flex:1;min-width:0}
        .bdg-hero p{margin:0;font-size:var(--fs-xs);color:var(--text-secondary);line-height:1.45}
        .bdg-chips{display:flex;flex-wrap:wrap;gap:6px}
        .bdg-chip{display:inline-flex;align-items:center;gap:4px;font-size:var(--fs-xs);font-weight:var(--weight-semibold);padding:6px 10px;border-radius:999px;background:var(--surface);border:1px solid var(--line);color:var(--text-dim)}
        .bdg-chip--on{color:var(--gold);border-color:color-mix(in srgb,var(--gold) 40%,transparent)}
        .bdg-note{font-size:var(--fs-xs);color:var(--text-dim);line-height:1.45;margin:12px 2px 0}`;
        const el = document.createElement('style'); el.id = 'bdgCSS'; el.textContent = css; document.head.appendChild(el);
    },
};
