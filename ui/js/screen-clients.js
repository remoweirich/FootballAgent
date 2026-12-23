// ============================================================
//  Clients — sortable/filterable list of represented players,
//  plus the Client History screen (every past & present client).
// ============================================================
// Position filter, shared by the Clients tab and the Client History: a multi-select of positions (any
// combination, or none = all) kept in the screen's state.positions. Toggling one updates both the picker
// and the list underneath live; the sheet stays open (like pickSort). `name` is the screen's global name.
const PositionFilter = name => ({
    POSITIONS: ['GK', 'LB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'RW', 'LW', 'ST'],
    posMatch(p) { const on = this.state.positions; return !on.length || on.includes(p.position); },
    posButton() {
        return `<button class="cl-chip ${this.state.positions.length ? 'cl-on' : ''}" onclick="${name}.pickPositions()"><i class="ti ti-user-pin" style="font-size:13px"></i>${I18n.t('clients.filter.position')}${this.state.positions.length ? ` <span class="cl-ct">${this.state.positions.length}</span>` : ''}<i class="ti ti-chevron-down" style="font-size:12px;color:var(--text-faint)"></i></button>`;
    },
    pickPositions() {
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('clients.positionTitle')}</div>
            <div id="posPickerBody">${this.positionPickerRows()}</div>
            <div class="flex-row" style="margin-top:var(--space-4);gap:var(--space-2)">
                <button class="btn btn--ghost" style="flex:1" onclick="${name}.setAllPos()">${I18n.t('common.all')}</button>
                <button class="btn btn--ghost" style="flex:1" onclick="${name}.clearPos()">${I18n.t('common.clear')}</button>
                <button class="btn btn--primary" style="flex:1" onclick="Router.closeSheet()">${I18n.t('common.done')}</button>
            </div>`);
    },
    positionPickerRows() {
        return `<div class="chip-row" style="flex-wrap:wrap;gap:6px">${this.POSITIONS.map(pos =>
            `<button class="htog ${this.state.positions.includes(pos) ? 'is-on' : ''}" onclick="${name}.togglePos('${pos}')">${UI.posDot(pos)}${pos}</button>`).join('')}</div>`;
    },
    _refreshPos() {
        const body = document.getElementById('posPickerBody'); if (body) body.innerHTML = this.positionPickerRows();
        const screenBody = document.getElementById('screenBody'); if (screenBody) this.render(screenBody);
    },
    togglePos(pos) {
        const i = this.state.positions.indexOf(pos);
        if (i >= 0) this.state.positions.splice(i, 1); else this.state.positions.push(pos);
        this._refreshPos();
    },
    setAllPos() { this.state.positions = this.POSITIONS.slice(); this._refreshPos(); },
    clearPos() { this.state.positions = []; this._refreshPos(); },
});

const ClientsScreen = {
    state: { filter: 'all', sort: 'ability', dir: 'desc', positions: [] },
    SORTS: [['ability', 'Ability'], ['potential', 'Scouted potential'], ['age', 'Age'], ['apps', 'Appearances'], ['goals', 'Goals'], ['assists', 'Assists'], ['cs', 'Clean sheets'], ['avg', 'Avg rating'], ['contract', 'Contract left'], ['morale', 'Morale'], ['wage', 'Wage'], ['repterm', 'Rep. term left']],

    rows() {
        const year = GameState.seasonStartYear;
        return Agency.clients().map(p => {
            const club = Clubs.getClubById(p.clubId);
            const tot = seasonTotals(p, year);
            const hasOffer = GameState.inbox.some(m => m.offer && m.offer.playerId === p.id && ['transfer', 'loan', 'renewal'].includes(m.kind));
            const hasSponsor = GameState.inbox.some(m => m.kind === 'sponsor' && m.offer && m.offer.playerId === p.id);
            // expired reps sort as the most urgent (lowest) value - the deal has already run out
            const repLeft = p.repExpired ? -1 : (p.repUntilSeason != null ? p.repUntilSeason - GameState.seasonStartYear : 0);
            // morale sorts by his worst bar, then the average: one bar in the red is a real problem, while an
            // under-18 (club pinned at 80) or a new signing (wage cannot fall) sits at a steady ~70-80 average
            // and sank below him when only the average counted (Dec 2026)
            const m4 = p.morale ? [p.morale.club, p.morale.time, p.morale.wage, p.morale.agent].map(v => v || 0) : [0];
            const mor = Math.min.apply(null, m4) * 1000 + ((typeof moraleAvg === 'function' && p.morale) ? moraleAvg(p) : 0);
            const listed = !!(p.transferListed || p.loanListed);
            return { p, club, tot, hasOffer, hasSponsor, listed, contractLeft: Agency.contractSeasonsLeft(p), repLeft, mor };
        });
    },
    filtered() {
        let rows = this.rows();
        const f = this.state.filter;
        if (f === 'offers') rows = rows.filter(r => r.hasOffer);
        else if (f === 'sponsors') rows = rows.filter(r => r.hasSponsor);
        else if (f === 'injury') rows = rows.filter(r => r.p.injury);
        else if (f === 'listed') rows = rows.filter(r => r.listed);
        // position filter (independent, multi-select): empty = every position
        rows = rows.filter(r => this.posMatch(r.p));
        return rows;
    },
    sorted() {
        const rows = this.filtered(), key = this.state.sort, dir = this.state.dir === 'asc' ? 1 : -1;
        // the Injury view always lists the longest lay-off first: who most needs a treatment
        if (this.state.filter === 'injury') return rows.sort((a, b) => this.injLeft(b.p) - this.injLeft(a.p) || String(a.p.name).localeCompare(String(b.p.name)));
        // scouted potential: by the scout's ceiling verdict (its tier's range: top end, then bottom end),
        // then alphabetically, so the sort never leaks who is really better within the same verdict
        if (key === 'potential') {
            const rng = r => { if (typeof Scouting === 'undefined') return { upper: -1, lower: -1 }; Scouting.ensureReport(r.p); return Scouting.ceilingRange(r.p) || { upper: -1, lower: -1 }; };
            const ks = new Map(rows.map(r => [r, rng(r)]));
            return rows.sort((a, b) => { const x = ks.get(a), y = ks.get(b); return ((x.upper - y.upper) || (x.lower - y.lower)) * dir || String(a.p.name).localeCompare(String(b.p.name)); });
        }
        // goals / assists / clean sheets: this season, like appearances; ties go to the one with fewer games
        const val = r => ({ ability: r.p.ability, age: r.p.age, apps: r.tot.apps, goals: r.tot.goals, assists: r.tot.assists, cs: r.tot.cs || 0, avg: r.tot.avg, contract: r.contractLeft, wage: r.p.wage, repterm: r.repLeft, morale: r.mor })[key];
        const tie = ['goals', 'assists', 'cs'].includes(key) ? (a, b) => a.tot.apps - b.tot.apps : () => 0;
        return rows.sort((a, b) => (val(a) - val(b)) * dir || tie(a, b));
    },

    render(el) {
        const rows = this.sorted(), all = this.rows();
        const counts = {
            all: all.length, offers: all.filter(r => r.hasOffer).length,
            sponsors: all.filter(r => r.hasSponsor).length, injury: all.filter(r => r.p.injury).length,
            listed: all.filter(r => r.listed).length
        };
        const chip = (id, icon, label) => `<button class="cl-chip ${this.state.filter === id ? 'cl-on' : ''}" onclick="ClientsScreen.setFilter('${id}')"><i class="ti ${icon}" style="font-size:13px"></i>${label} <span class="cl-ct">${counts[id]}</span></button>`;

        el.innerHTML = `
        <div class="flex-row" style="justify-content:space-between;margin-bottom:var(--space-4)">
            <div class="flex-row" style="gap:8px">
                <a class="gbtn" href="#clienthist"><i class="ti ti-history"></i>${I18n.t('clients.history')}</a>
                <a class="gbtn" href="#bestxi"><i class="ti ti-shirt"></i>${I18n.t('clients.bestXI')}</a>
            </div>
            ${this.state.filter === 'injury'
                ? `<button class="gbtn" disabled style="opacity:.75"><i class="ti ti-arrows-sort"></i>${I18n.t('clients.stat.injLeft')}</button>`
                : `<button class="gbtn" onclick="ClientsScreen.pickSort()"><i class="ti ti-arrows-sort"></i>${I18n.t('clients.sort.' + this.state.sort)}<i class="ti ti-chevron-down" style="color:var(--text-faint)"></i></button>`}
        </div>
        <div class="chip-row" style="margin-bottom:var(--space-4)" data-wt="cl-filters">
            ${chip('all', 'ti-users', I18n.t('common.all'))}${chip('offers', 'ti-currency-euro', I18n.t('clients.filter.offers'))}${chip('sponsors', 'ti-tag', I18n.t('clients.filter.sponsors'))}${chip('injury', 'ti-bandage', I18n.t('clients.filter.injury'))}${chip('listed', 'ti-list-check', I18n.t('clients.filter.listed'))}${this.posButton()}
        </div>
        ${this.promisesRow()}
        ${rows.length ? rows.map(r => this.card(r)).join('') : (all.length
            ? `<div class="empty"><div class="empty__icon"><i class="ti ti-filter-off"></i></div><div class="empty__title">${I18n.t('clients.noMatches')}</div><div class="empty__hint">${I18n.t('clients.noMatchesSub')}</div></div>`
            : `<div class="empty"><div class="empty__icon"><i class="ti ti-zoom-scan"></i></div><div class="empty__title">${I18n.t('home.noClients')}</div><div class="empty__hint">${I18n.t('clients.noClientsSub')}</div><a class="btn btn--accent-outline btn--sm empty__cta" href="#scouting"><i class="ti ti-zoom-scan"></i>${I18n.t('home.openScouting')}</a></div>`)}
        `;
    },
    // the way into the promise notebook, above the cards while you have a promise open: how many, and
    // how long until the next one falls due (a fourth button in the header row did not fit a phone)
    promisesRow() {
        const list = Agency.openPromises(); if (!list.length) return '';
        const due = list.filter(e => !e.held).map(e => Math.max(0, e.dueAbs - GameState.absWeek()));
        const w = due.length ? Math.min(...due) : null;
        return `<a href="#promises" class="cl-card" style="display:flex;align-items:center;gap:10px">
            <i class="ti ti-signature" style="font-size:18px;color:var(--accent-text)"></i>
            <span style="flex:1;min-width:0;color:var(--text);font-weight:var(--weight-semibold)">${I18n.t('prm.open', { n: list.length })}</span>
            ${w != null ? `<span style="white-space:nowrap;font-size:var(--fs-sm);color:${w <= 4 ? 'var(--danger)' : 'var(--text-muted)'}">${I18n.t('cd.weeksLeft', { w })}</span>` : ''}
            <i class="ti ti-chevron-right" style="color:var(--text-chevron)"></i></a>`;
    },
    card(r) {
        const p = r.p, club = r.club;
        const info = p.clubId ? UI.currentClubInfo(p) : null;
        const teamHTML = info ? (info.tag ? `<span style="color:var(--info-text)">${UI.esc(info.name)} (${info.tag})</span>` : info.name) : I18n.t('common.freeAgent');
        return `<a href="#client/${p.id}" class="cl-card">
            <div class="flex-row" data-wt="cl-general">
                <div style="flex:1;min-width:0">
                    <div class="flex-row" style="gap:6px">
                        <span class="cl-name">${UI.flag(p.nationality)} ${UI.esc(p.name)}</span>
                        <span style="font-size:var(--fs-sm);color:var(--text-faint)">${p.age}y</span>
                        ${r.hasOffer ? '<i class="ti ti-currency-euro" style="font-size:14px;color:var(--accent)"></i>' : ''}
                        ${p.injury ? '<i class="ti ti-bandage" style="font-size:14px;color:var(--danger)"></i>' : ''}
                        ${p.retiringThisSeason ? `<span class="pill pill--gold" style="padding:1px 7px;font-size:10px">${I18n.t('clients.retiring')}</span>` : ''}
                    </div>
                    <div class="cl-sub">${UI.posChip(p.position)}<span class="flex-row" style="gap:5px;min-width:0">${UI.crest(info ? info.club : club)}<span class="cl-team">${teamHTML}</span></span><span style="color:var(--text-chevron)">·</span><span style="flex:none">${roleName(p)}</span></div>
                    ${this.state.sort === 'potential' && typeof Scouting !== 'undefined' ? `<div class="cl-sub" style="color:var(--state-good)"><i class="ti ti-zoom-scan" style="font-size:12px"></i>${UI.esc(Scouting.ceilingFor(p))}</div>` : ''}
                </div>
                <div class="flex-row" style="gap:3px;margin-right:9px" data-wt="cl-morale">${this.moraleDots(p)}</div>
                ${UI.abilityBadge(p.ability)}
            </div>
            <div class="cl-stats">${this.injuryCells(r) || this.statCells(r) || `
                <div class="cl-st"><b>${r.tot.apps}</b><span>${I18n.t('common.appsShort')}</span></div>
                <div class="cl-st"><b style="color:var(${UI.ratingVar(r.tot.avg)})">${r.tot.avg ? r.tot.avg.toFixed(1) : '—'}</b><span>${I18n.t('clients.stat.rating')}</span></div>
                ${this.state.sort === 'repterm'
                ? `<div class="cl-st"><b style="${p.repExpired ? 'color:var(--danger)' : ''}">${p.repExpired ? I18n.t('clients.expired') : r.repLeft <= 0 ? I18n.t('clients.finalYr') : (r.repLeft + 1) + I18n.t('common.yearsShort')}</b><span>${I18n.t('clients.stat.repLeft')}</span></div>`
                : `<div class="cl-st"><b>${p.retiringThisSeason ? I18n.t('clients.retiring') : Agency.isFreeAgent(p) ? I18n.t('clients.free') : r.contractLeft <= 0 ? I18n.t('clients.finalYr') : (r.contractLeft + 1) + I18n.t('common.yearsShort')}</b><span>${I18n.t('clients.stat.contract')}</span></div>`}
                <div class="cl-st"><b>${Agency.isFreeAgent(p) ? '—' : UI.eabbr(p.wage)}</b><span>${I18n.t('clients.stat.wage')}</span></div>`}
            </div>
        </a>`;
    },
    // weeks still out (a physio session can leave a half week)
    injLeft(p) { return p.injury ? Math.max(0, Math.round((p.injury.weeksOut || 0) * 2) / 2) : 0; },
    // The Injury view's four boxes: appearances, rating, contract, and the weeks he is still out
    // (instead of wage), so you can see whom to spend treatments on. Any other view returns ''.
    injuryCells(r) {
        if (this.state.filter !== 'injury') return '';
        const p = r.p, t = r.tot;
        const contract = p.retiringThisSeason ? I18n.t('clients.retiring') : Agency.isFreeAgent(p) ? I18n.t('clients.free') : r.contractLeft <= 0 ? I18n.t('clients.finalYr') : (r.contractLeft + 1) + I18n.t('common.yearsShort');
        return `<div class="cl-st"><b>${t.apps}</b><span>${I18n.t('common.appsShort')}</span></div>
                <div class="cl-st"><b style="color:var(${UI.ratingVar(t.avg)})">${t.avg ? t.avg.toFixed(1) : '—'}</b><span>${I18n.t('clients.stat.rating')}</span></div>
                <div class="cl-st"><b>${contract}</b><span>${I18n.t('clients.stat.contract')}</span></div>
                <div class="cl-st"><b style="color:var(--danger)">${this.injLeft(p)}</b><span>${I18n.t('clients.stat.injLeft')}</span></div>`;
    },
    // Sorted by a match stat, the card's four boxes show the numbers that go with it (this season)
    // instead of contract and wage. Any other sort keeps the standard boxes (returns '').
    STAT_VIEWS: {
        apps: ['apps', 'goals', 'assists', 'avg'],
        goals: ['apps', 'goals', 'gpg', 'gapg'],
        assists: ['apps', 'assists', 'apg', 'gapg'],
        cs: ['apps', 'cs', 'assists', 'avg'],
        avg: ['apps', 'goals', 'assists', 'avg'],
    },
    statCells(r) {
        let keys = this.STAT_VIEWS[this.state.sort];
        if (!keys) return '';
        if (this.state.sort === 'avg' && r.p.position === 'GK') keys = ['apps', 'cs', 'assists', 'avg'];   // a keeper's rating view
        const t = r.tot, n = t.apps || 0, per = v => n ? (v / n).toFixed(2) : '—';
        const cell = k => {
            if (k === 'avg') return `<div class="cl-st"><b style="color:var(${UI.ratingVar(t.avg)})">${t.avg ? t.avg.toFixed(1) : '—'}</b><span>${I18n.t('clients.stat.rating')}</span></div>`;
            const v = { apps: n, goals: t.goals, assists: t.assists, cs: t.cs || 0, gpg: per(t.goals), apg: per(t.assists), gapg: per(t.goals + t.assists) }[k];
            const label = k === 'apps' ? I18n.t('common.appsShort') : I18n.t('clients.stat.' + k);
            return `<div class="cl-st"><b>${v}</b><span>${label}</span></div>`;
        };
        return keys.map(cell).join('');
    },
    moraleDots(p) {
        const m = p.morale || {};
        return ['club', 'time', 'wage', 'agent'].map(k => `<span class="cl-md" style="background:var(${UI.moraleVar(m[k] || 0)})"></span>`).join('');
    },
    setFilter(f) { this.state.filter = f; Router.refresh(); },
    // Selecting an attribute applies it immediately (and re-sorts the list live, right
    // underneath) but leaves the sheet open — you often want to flip direction or try
    // another attribute right after, and having to re-open the picker for that was
    // annoying. Closing is a separate, deliberate step (tap "Done" or the backdrop).
    pickSort() {
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('clients.sortTitle')}</div>
            <div id="sortPickerBody">${this.sortPickerRows()}</div>
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.done')}</button>`);
    },
    sortPickerRows() {
        return this.SORTS.map(([id, label]) => `<button class="list-row" style="width:100%;background:none;border:0;cursor:pointer;text-align:left" onclick="ClientsScreen.setSort('${id}')"><span style="flex:1;color:var(--text)">${I18n.t('clients.sort.' + id)}</span>${this.state.sort === id ? `<i class="ti ${this.state.dir === 'asc' ? 'ti-sort-ascending' : 'ti-sort-descending'}" style="color:var(--accent)"></i>` : ''}</button>`).join('');
    },
    setSort(id) {
        if (this.state.sort === id) this.state.dir = this.state.dir === 'asc' ? 'desc' : 'asc';
        else { this.state.sort = id; this.state.dir = 'desc'; }
        const body = document.getElementById('sortPickerBody'); if (body) body.innerHTML = this.sortPickerRows();
        const screenBody = document.getElementById('screenBody'); if (screenBody) this.render(screenBody);
    }
};
Object.assign(ClientsScreen, PositionFilter('ClientsScreen'));
Router.register('clients', { isMain: true, title: () => I18n.t('nav.clients'), render(el) { ClientsScreen.render(el); } });

// ---------------- shared player table (Client History, the club page) ----------------
// The player page's History table, one row per player: Player (two lines) · Apps · G · A · yellow · red ·
// Avg. The G column shows goals for everybody (keepers too); only when the list is sorted by clean sheets
// or filtered to goalkeepers does it switch to clean sheets.
const PlayerTable = {
    POSGROUP: { GK: 'GK', CB: 'DEF', LB: 'DEF', RB: 'DEF', CDM: 'MID', CM: 'MID', CAM: 'MID', LW: 'ATT', RW: 'ATT', ST: 'ATT' },
    SORTS: ['apps', 'goals', 'cs', 'assists', 'avg', 'seasons', 'titles', 'yellow', 'red'],
    filterSort(rows, st) {
        const dir = st.dir === 'asc' ? 1 : -1;
        return rows.filter(r => st.pos === 'all' || (this.POSGROUP[r.p.position] || 'MID') === st.pos)
            .sort((a, b) => ((a[st.sort] || 0) - (b[st.sort] || 0)) * dir);
    },
    showCs(st) { return st.sort === 'cs' || st.pos === 'GK'; },
    posButtons(st, onclick) {
        return [['all', I18n.t('common.all')], ['GK', 'GK'], ['DEF', 'DEF'], ['MID', 'MID'], ['ATT', 'ATT']]
            .map(([id, l]) => `<button class="htog ${st.pos === id ? 'is-on' : ''}" onclick="${onclick}('${id}')">${UI.posDot(id)}${l}</button>`).join('');
    },
    sortButton(st, onclick) {
        return `<button class="gbtn" onclick="${onclick}()" style="flex:none"><i class="ti ti-arrows-sort"></i>${I18n.t('clienthist.sort.' + st.sort)}<i class="ti ti-chevron-down" style="color:var(--text-faint)"></i></button>`;
    },
    sortPickerRows(st, onclick) {
        return this.SORTS.map(id => `<button class="list-row" style="width:100%;background:none;border:0;cursor:pointer;text-align:left" onclick="${onclick}('${id}')"><span style="flex:1;color:var(--text)">${I18n.t('clienthist.sort.' + id)}</span>${st.sort === id ? `<i class="ti ${st.dir === 'asc' ? 'ti-sort-ascending' : 'ti-sort-descending'}" style="color:var(--accent-text)"></i>` : ''}</button>`).join('');
    },
    // rows: { p, apps, goals, cs, assists, yellow, red, avg, titles, sub (text for line two, shortened with "…"),
    // status (a pill that always shows), flag, current }
    html(rows, st) {
        const cs = this.showCs(st);
        // a 1000-game career needs four-digit columns, for the whole table so it stays aligned
        const wide = rows.some(r => (r.apps || 0) >= 1000) ? ' pt-row--wide' : '';
        const head = `<div class="pt-row${wide} ht-head"><span>${I18n.t('cu.player')}</span><span class="ht-n">${I18n.t('common.appsShort')}</span><span class="ht-n">${cs ? I18n.t('common.csShort') : I18n.t('common.goalsShort')}</span><span class="ht-n">${I18n.t('common.assistsShort')}</span><span class="ht-n"><span class="card-chip card-chip--yellow"></span></span><span class="ht-n"><span class="card-chip card-chip--red"></span></span><span class="ht-n">${I18n.t('cd.col.avg')}</span></div>`;
        const body = rows.map(r => `<a href="${Router.link('client', r.p.id)}" class="ht-stint pt-stint${r.current ? ' pt-current' : ''}">
            <div class="pt-row${wide}"><span class="ht-club"><span class="ht-line ht-name pt-name">${r.flag ? UI.flag(r.p.nationality) + ' ' : ''}<span class="pt-n">${UI.esc(r.p.name)}</span>${r.titles ? `<span class="pt-troph"><i class="ti ti-trophy"></i> ${r.titles}</span>` : ''}</span>
                <span class="ht-line ht-sub pt-sub">${UI.posChip(r.p.position)}<span class="pt-t">${r.sub || ''}</span>${r.status || ''}</span></span>
            <span class="ht-n">${r.apps || 0}</span><span class="ht-n">${cs ? (r.cs || 0) : (r.goals || 0)}</span><span class="ht-n">${r.assists || 0}</span><span class="ht-n ht-y">${r.yellow || 0}</span><span class="ht-n ht-r">${r.red || 0}</span>
            <span class="ht-n ht-avg">${r.apps ? UI.ratingText(r.avg) : '<span class="muted">—</span>'}</span></div></a>`).join('');
        return `<div class="fcard hist-list hist-table">${head}${body}</div>`;
    },
    // plain sub-line text like the player page's History (a boxed pill took the room the seasons need)
    statusPill(text, accent) { return text ? `<span class="pt-status${accent ? ' pt-status--on' : ''}">· ${text}</span>` : ''; }
};

// ---------------- GridTable: a player table whose columns are picked per view ----------------
// Used by Client History, a competition's Clients tab and a league's Stats tab. The first column is always
// the player (flag, name; position and a status or club line underneath); the rest come from COLS by key.
// Every header is a button: tap it to sort by that column, tap again to flip the direction (the player
// header sorts A-Z by name). `st` holds { col, dir }.
const GridTable = {
    // head: header html (st -> html), w: column width in px, val: the sort value, fmt: the cell html,
    // asc: the natural direction is ascending (lower is better, e.g. games per clean sheet)
    COLS: {
        apps: { head: () => I18n.t('common.appsShort'), w: 30, val: r => r.apps || 0 },
        // goals, or clean sheets for a keeper (the whole column reads CS when the list is keepers only)
        gcs: { head: st => GridTable.csHead(st) ? I18n.t('common.csShort') : I18n.t('common.goalsShort'), w: 28,
            val: r => GridTable.isGk(r) ? (r.cs || 0) : (r.goals || 0),
            fmt: (r, st) => GridTable.isGk(r) ? (r.cs || 0) + (GridTable.csHead(st) ? '' : '<span class="gt-unit">cs</span>') : (r.goals || 0) },
        goals: { head: () => I18n.t('common.goalsShort'), w: 24, val: r => r.goals || 0 },
        assists: { head: () => I18n.t('common.assistsShort'), w: 24, val: r => r.assists || 0 },
        cs: { head: () => I18n.t('common.csShort'), w: 24, val: r => r.cs || 0 },
        gpg: { head: () => I18n.t('gt.gpg'), w: 32, val: r => r.apps ? r.goals / r.apps : 0, fmt: r => GridTable.per(r.goals, r.apps) },
        apg: { head: () => I18n.t('gt.apg'), w: 32, val: r => r.apps ? r.assists / r.apps : 0, fmt: r => GridTable.per(r.assists, r.apps) },
        gapg: { head: () => I18n.t('gt.gapg'), w: 44, val: r => r.apps ? (r.goals + r.assists) / r.apps : 0, fmt: r => GridTable.per(r.goals + r.assists, r.apps) },
        // games per clean sheet: fewer is better, and a keeper without one sorts last
        gpcs: { head: () => I18n.t('gt.gpcs'), w: 32, asc: true, val: r => r.cs ? r.apps / r.cs : Infinity, fmt: r => r.cs ? (r.apps / r.cs).toFixed(1) : '<span class="muted">—</span>' },
        avg: { head: () => I18n.t('cd.col.avg'), w: 32, val: r => r.apps ? r.avg : 0, fmt: r => r.apps ? UI.ratingText(r.avg) : '<span class="muted">—</span>', cls: 'ht-avg' },
        seasons: { head: () => '<i class="ti ti-calendar"></i>', w: 24, val: r => r.seasons || 0 },
        titles: { head: () => '<i class="ti ti-trophy"></i>', w: 24, val: r => r.titles || 0 },
        yellow: { head: () => '<span class="card-chip card-chip--yellow"></span>', w: 20, val: r => r.yellow || 0 },
        red: { head: () => '<span class="card-chip card-chip--red"></span>', w: 20, val: r => r.red || 0 },
        // discipline points: a yellow card 1, a red card 3
        disc: { head: () => I18n.t('gt.pts'), w: 28, val: r => (r.yellow || 0) + 3 * (r.red || 0) },
        tLg: { head: () => I18n.t('gt.tLg'), w: 28, val: r => r.tLg || 0 },
        tCup: { head: () => I18n.t('gt.tCup'), w: 28, val: r => r.tCup || 0 },
        tEu: { head: () => I18n.t('gt.tEu'), w: 28, val: r => r.tEu || 0 },
        tInt: { head: () => I18n.t('gt.tInt'), w: 28, val: r => r.tInt || 0 },
        tTot: { head: () => '<i class="ti ti-trophy"></i>', w: 26, val: r => r.tTot || 0 },
        inj: { head: () => '<i class="ti ti-bandage"></i>', w: 24, val: r => r.inj || 0 },
        wks: { head: () => I18n.t('gt.wks'), w: 30, val: r => r.wks || 0 },
    },
    isGk(r) { return r.p && r.p.position === 'GK'; },
    // the list holds keepers only: the club page's group filter, or "GK" alone in a position filter
    csHead(st) { return !!st && (st.pos === 'GK' || !!(st.positions && st.positions.length === 1 && st.positions[0] === 'GK')); },
    per(v, n) { return n ? (v / n).toFixed(2) : '<span class="muted">—</span>'; },
    // a career's trophies split by kind: league titles, national cups, European cups, international titles
    titleSplit(p) {
        const t = { tLg: 0, tCup: 0, tEu: 0, tInt: (p.intlTrophies || []).length };
        (p.trophies || []).forEach(x => {
            const ty = (COMPETITIONS[x.compId] || {}).type;
            if (ty === 'league') t.tLg++; else if (ty === 'cont') t.tEu++; else t.tCup++;   // cups, super cups
        });
        t.tTot = t.tLg + t.tCup + t.tEu + t.tInt;
        return t;
    },
    sort(rows, cols, st) {
        const dir = st.dir === 'asc' ? 1 : -1;
        if (st.col === 'name' || !this.COLS[st.col]) return rows.sort((a, b) => String(a.p.name).localeCompare(String(b.p.name)) * (st.col === 'name' ? dir : 1));
        const c = this.COLS[st.col];
        const v = r => { const x = c.val(r, st); return x === Infinity ? (dir === 1 ? Infinity : -Infinity) : x; };   // "none" always sorts last
        return rows.sort((a, b) => (v(a) - v(b)) * dir || (b.apps || 0) - (a.apps || 0) || String(a.p.name).localeCompare(String(b.p.name)));
    },
    // the next state after tapping a header: same column flips, a new one starts in its natural direction
    nextSort(st, key) {
        if (st.col === key) st.dir = st.dir === 'asc' ? 'desc' : 'asc';
        else { st.col = key; st.dir = key === 'name' || (this.COLS[key] && this.COLS[key].asc) ? 'asc' : 'desc'; }
    },
    // opts: { rows, cols (keys), st, onSort (global function name taking the column key), sub(r) -> line two,
    //         title(r) -> extra html after the name, current(r) -> highlighted row, link(r) -> href or null }
    html(o) {
        const st = o.st, cols = o.cols.map(k => [k, this.COLS[k]]);
        const wide = o.rows.some(r => (r.apps || 0) >= 1000);
        const tmpl = `grid-template-columns:minmax(0,1fr) ${cols.map(([k, c]) => (k === 'apps' && wide ? 36 : c.w) + 'px').join(' ')}`;
        const arrow = k => st.col === k ? `<span class="gt-arrow">${st.dir === 'asc' ? '▲' : '▼'}</span>` : '';
        const hbtn = (k, label, num) => `<button class="gt-h${num ? ' gt-h--n' : ''}${st.col === k ? ' is-on' : ''}" onclick="${o.onSort}('${k}')">${num ? arrow(k) : ''}${label}${num ? '' : arrow(k)}</button>`;
        const head = `<div class="gt-row ht-head" style="${tmpl}">${hbtn('name', I18n.t('cu.player'), false)}${cols.map(([k, c]) => hbtn(k, c.head(st), true)).join('')}</div>`;
        const body = o.rows.map(r => {
            // a row with links of its own (clubs) can't be one big link: then only the name links to the player
            const href = o.link ? o.link(r) : Router.link('client', r.p.id);
            const tag = href ? 'a' : 'div';
            const name = href ? `<span class="pt-n">${UI.esc(r.p.name)}</span>` : `<a href="${Router.link('client', r.p.id)}" class="pt-n" style="color:inherit">${UI.esc(r.p.name)}</a>`;
            return `<${tag}${href ? ` href="${href}"` : ''} class="ht-stint pt-stint${o.current && o.current(r) ? ' pt-current' : ''}">
            <div class="gt-row" style="${tmpl}"><span class="ht-club"><span class="ht-line ht-name pt-name">${UI.flag(r.p.nationality)} ${name}${o.title ? o.title(r) : ''}</span>
                <span class="ht-line ht-sub pt-sub">${UI.posChip(r.p.position)}${o.sub ? o.sub(r) : ''}</span></span>
            ${cols.map(([k, c]) => `<span class="ht-n${c.cls ? ' ' + c.cls : ''}">${c.fmt ? c.fmt(r, st) : c.val(r, st)}</span>`).join('')}</div></${tag}>`;
        }).join('');
        return `<div class="fcard hist-list hist-table">${head}${body}</div>`;
    },
};

// ---------------- Client History ----------------
// Always: nationality, name, position and status; the rest depends on the view picked top right. `sort`
// is the view (its key doubles as the old sort id), `col` + `dir` the column the table is sorted by.
const ClientHistory = {
    state: { positions: [], sort: 'apps', col: 'apps', dir: 'desc' },
    SORTS: [['apps', 'Games'], ['goals', 'Goals'], ['assists', 'Assists'], ['cs', 'Clean sheets'], ['avg', 'Avg rating'], ['seasons', 'Seasons'], ['titles', 'Titles'], ['discipline', 'Discipline'], ['injuries', 'Time injured']],
    // view -> [columns, the column it sorts by when picked]
    VIEWS: {
        apps: [['apps', 'gcs', 'assists', 'seasons', 'avg'], 'apps'],
        goals: [['apps', 'goals', 'gpg', 'gapg', 'avg'], 'goals'],
        assists: [['apps', 'assists', 'apg', 'gapg', 'avg'], 'assists'],
        cs: [['apps', 'cs', 'gpcs', 'assists', 'avg'], 'cs'],
        avg: [['apps', 'gcs', 'assists', 'yellow', 'red', 'avg'], 'avg'],
        seasons: [['seasons', 'apps', 'titles', 'avg'], 'seasons'],
        titles: [['tLg', 'tCup', 'tEu', 'tInt', 'tTot'], 'tTot'],
        discipline: [['apps', 'yellow', 'red', 'disc'], 'disc'],
        injuries: [['apps', 'inj', 'wks'], 'wks'],
    },
    view() { return this.VIEWS[this.state.sort] ? this.state.sort : 'apps'; },
    rows() {
        return GameState.players.filter(p => p.everClient).map(p => {
            // the same totals as Records and the player's own career total: every senior club competition
            // (league, cups, Europe, play-offs), not youth games and not internationals
            const c = careerTotal(p);
            return Object.assign({
                p, apps: c.apps, goals: c.goals, cs: c.cs || 0, assists: c.assists,
                yellow: c.yellow, red: c.red, titles: (p.trophies || []).length,
                avg: c.avg, seasons: seasonsActiveLeague(p),
                inj: (p.injuryHistory || []).length + (p.injury ? 1 : 0), wks: Agency.injuryWeeksTotal(p),
                status: p.archived ? (p.retired ? I18n.t('clienthist.status.retired') : I18n.t('clienthist.status.archived')) : (p.agentId === 'me' ? I18n.t('clienthist.status.active') : I18n.t('clienthist.status.exClient'))
            }, GridTable.titleSplit(p));
        });
    },
    sorted() {
        const st = this.state, v = this.VIEWS[this.view()];
        if (!st.col) st.col = v[1];
        const rows = this.rows().filter(r => this.posMatch(r.p));
        return GridTable.sort(rows, v[0], st);
    },
    render(el) {
        const rows = this.sorted();
        el.innerHTML = `<div class="flex-row" style="justify-content:space-between;align-items:center;margin-bottom:var(--space-3);gap:var(--space-2)">
            <p class="hint" style="margin:0">${I18n.t('clienthist.subtitle')}</p>
            <a class="gbtn" href="#records" style="flex:none"><i class="ti ti-award"></i>${I18n.t('clienthist.records')}</a>
        </div>
        <div class="flex-row" style="justify-content:space-between;margin-bottom:var(--space-4);flex-wrap:wrap;gap:var(--space-2)">
            <div class="chip-row">${this.posButton()}</div>
            <button class="gbtn" onclick="ClientHistory.pickSort()" style="flex:none"><i class="ti ti-adjustments"></i>${I18n.t('clienthist.sort.' + this.view())}<i class="ti ti-chevron-down" style="color:var(--text-faint)"></i></button>
        </div>
        <div id="clientHistBody">${this.rowsHTML(rows)}</div>`;
    },
    rowsHTML(rows) {
        if (!rows.length) return `<div class="empty"><div class="empty__icon"><i class="ti ti-history"></i></div><div class="empty__title">${I18n.t(this.state.positions.length ? 'clients.noMatches' : 'clienthist.noHistory')}</div></div>`;
        return GridTable.html({ rows, cols: this.VIEWS[this.view()][0], st: this.state, onSort: 'ClientHistory.sortBy',
            sub: r => PlayerTable.statusPill(r.status, r.p.agentId === 'me') });
    },
    _redraw() { const screenBody = document.getElementById('screenBody'); if (screenBody) this.render(screenBody); },
    sortBy(col) { GridTable.nextSort(this.state, col); this._redraw(); },
    // the view picker ("stays open", like ClientsScreen.pickSort): picking a view sorts by its main column;
    // picking the current one again flips the direction
    pickSort() {
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('clienthist.viewTitle')}</div>
            <div id="sortPickerBody">${this.sortPickerRows()}</div>
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.done')}</button>`);
    },
    sortPickerRows() {
        const v = this.view();
        return this.SORTS.map(([id]) => `<button class="list-row" style="width:100%;background:none;border:0;cursor:pointer;text-align:left" onclick="ClientHistory.setSort('${id}')"><span style="flex:1;color:var(--text)">${I18n.t('clienthist.sort.' + id)}</span>${v === id ? `<i class="ti ${this.state.dir === 'asc' ? 'ti-sort-ascending' : 'ti-sort-descending'}" style="color:var(--accent-text)"></i>` : ''}</button>`).join('');
    },
    setSort(id) {
        const st = this.state;
        if (st.sort === id) st.dir = st.dir === 'asc' ? 'desc' : 'asc';
        else { st.sort = id; st.col = this.VIEWS[id] ? this.VIEWS[id][1] : 'apps'; st.dir = 'desc'; }
        const body = document.getElementById('sortPickerBody'); if (body) body.innerHTML = this.sortPickerRows();
        this._redraw();
    }
};
Object.assign(ClientHistory, PositionFilter('ClientHistory'));
Router.register('clienthist', { isMain: false, parent: 'clients', title: () => I18n.t('clienthist.title'), render(el) { ClientHistory.render(el); } });

// ---------------- Promises: the notebook of open promises ----------------
// Every promise you have open with a client (Agency.openPromises), soonest due first: what you said you
// would do, what counts as doing it, and how long you have. One is kept the week it happens and broken
// the week its time runs out, and a mail tells you either way. The client's Morale tab lists his own.
const PromisesScreen = {
    what(e) {
        if (e.type === 'raise') return I18n.t('prm.what.raise', { target: UI.euro(e.target), now: UI.euro(e.now) });
        return I18n.t('prm.what.' + e.type);
    },
    left(e) {
        if (e.held) return `<span class="muted" style="white-space:nowrap;font-size:var(--fs-sm)">${I18n.t('prm.onHold')}</span>`;
        const w = Math.max(0, e.dueAbs - GameState.absWeek());
        return `<span style="white-space:nowrap;font-size:var(--fs-sm);color:${w <= 4 ? 'var(--danger)' : 'var(--text-muted)'}">${I18n.t('cd.weeksLeft', { w })}</span>`;
    },
    // one promise; withName = in the notebook (on his own page his name is already above it). The deadline
    // sits on the first line, so what was promised and what keeps it get the full width underneath
    row(e, withName) {
        const p = e.p;
        const first = withName ? `<span class="cl-name" style="min-width:0;overflow:hidden;text-overflow:ellipsis">${UI.flag(p.nationality)} ${UI.esc(p.name)}</span>`
            : `<span style="font-size:var(--fs-sm);color:var(--text-muted)">${I18n.t('prm.src.' + e.src)}</span>`;
        const body = `<div class="flex-row" style="justify-content:space-between;align-items:baseline;gap:10px">${first}${this.left(e)}</div>
            <div style="color:var(--text);font-weight:var(--weight-semibold);margin-top:4px">${this.what(e)}</div>
            <div class="cl-sub" style="white-space:normal;margin-top:3px">${withName ? I18n.t('prm.src.' + e.src) + ' · ' : ''}${I18n.t('prm.how.' + e.type)}</div>`;
        return withName ? `<a href="${Router.link('client', p.id)}" class="cl-card" style="display:block">${body}</a>`
            : `<div class="fcard" style="margin-bottom:var(--space-3)">${body}</div>`;
    },
    render(el) {
        const list = Agency.openPromises();
        el.innerHTML = `<p class="hint" style="margin-bottom:var(--space-4)">${I18n.t('prm.intro')}</p>` + (list.length
            ? list.map(e => this.row(e, true)).join('')
            : `<div class="empty"><div class="empty__icon"><i class="ti ti-signature"></i></div><div class="empty__title">${I18n.t('prm.none')}</div><div class="empty__hint">${I18n.t('prm.noneSub')}</div></div>`);
    },
};
Router.register('promises', { isMain: false, parent: 'clients', title: () => I18n.t('prm.title'), render(el) { PromisesScreen.render(el); } });

// ---------------- Records (shared by Client Records and a competition's Records tab) ----------------
// Every client is ranked for each record: the record is held by everyone sharing the best value, and the
// top five go to the record's sheet. A page reads as: a headline record (with second and third), then
// sections of rows — the number FIRST, in a fixed gold column, the name and holder wrapping underneath,
// so no long line can push it off the screen — and competition records as small tiles, two a row.
// opts: { sec (section key), hero, tile (its competition's name: a tile), wide (a full-width tile),
//         short (v -> the value as the gold column shows it; the sheet shows fmt) }
const RecordKit = {
    _reg: [],
    best(players, label, valFn, fmt, better, opts) {
        const all = [];
        players.forEach(p => { const r = valFn(p); if (r) all.push({ p, val: r.val, ex: r.extra || null, bd: r.bd || null }); });
        if (!all.length) return null;
        all.sort((a, b) => better(a.val, b.val) ? -1 : better(b.val, a.val) ? 1 : String(a.p.name).localeCompare(String(b.p.name)));
        const bv = all[0].val, holders = all.filter(h => h.val === bv);
        all.forEach(h => { h.value = fmt(h.val); });
        opts = opts || {};
        return { label, holders, p: holders[0].p, ps: holders.map(h => h.p), value: fmt(bv), short: opts.short ? opts.short(bv) : fmt(bv),
            sub: holders.length === 1 ? holders[0].ex : null, top: all.slice(0, Math.max(5, holders.length)), opts };
    },
    mk(players, label, valFn, fmt, opts) { return this.best(players, label, valFn, fmt, (a, b) => a > b, opts); },
    // counts are plain numbers: never through UI.money, which converts currency and rounds to tens
    num(v) { return Math.round(v).toLocaleString('en-US'); },
    inGames(n) { return I18n.t('records.inGames', { n }); },
    who(h) { return `${UI.flag(h.p.nationality)} ${UI.esc(h.p.name)}`; },
    // the holder line: one name with his extra line, or every name of a shared record
    holderLine(r) {
        // a record shared by many: the first three names and "+N" (the record's sheet lists them all)
        if (r.holders.length > 1) {
            const more = r.holders.length - 3;
            return `${r.holders.slice(0, 3).map(h => this.who(h)).join(', ')}${more > 0 ? ` +${more}` : ''} <span class="muted">· ${I18n.t('records.sharedN', { n: r.holders.length })}</span>`;
        }
        const h = r.holders[0];
        return `${this.who(h)}${h.ex ? ` <span class="muted">· ${h.ex}</span>` : ''}`;
    },
    _open(r) { if (this._reg.length > 500) this._reg = []; this._reg.push(r); return `RecordKit.open(${this._reg.length - 1})`; },
    // a record as a row: the number, then its name and holder
    card(r) {
        return `<button type="button" class="rk-row" onclick="${this._open(r)}"><span class="rk-val">${r.short}</span>
            <span class="rk-txt"><span class="rk-label">${r.label}</span><span class="rk-who">${this.holderLine(r)}</span></span><i class="ti ti-chevron-right rk-chev"></i></button>`;
    },
    tile(r) {
        const h = r.holders[0], last = String(h.p.name).split(' ').slice(-1)[0];
        const who = r.holders.length > 1 ? I18n.t('records.sharedN', { n: r.holders.length }) : `${UI.esc(last)}${h.ex ? ' · ' + h.ex : ''}`;
        if (r.opts.wide) return `<button type="button" class="rk-tile rk-tile--wide" onclick="${this._open(r)}"><span class="rk-tval">${r.short}</span>
            <span class="rk-txt"><span class="rk-label">${r.opts.tile}</span><span class="rk-who">${this.holderLine(r)}</span></span><i class="ti ti-chevron-right rk-chev"></i></button>`;
        return `<button type="button" class="rk-tile" onclick="${this._open(r)}"><span class="rk-tcomp">${UI.esc(r.opts.tile)}</span><span class="rk-tval">${r.short}</span><span class="rk-twho">${who}</span></button>`;
    },
    // the headline record: big number, its holder, and who comes second and third
    hero(r) {
        const h = r.holders[0], pos = r.holders.length === 1 ? `<span class="rk-hsub">${UI.esc(h.p.position)}${h.ex ? ' · ' + h.ex : ''}</span>` : '';
        const rest = r.top.filter(x => x.val !== r.top[0].val).slice(0, 2);
        const runners = rest.map((x, i) => `<div class="rk-runner"><span class="rk-rank">${r.holders.length + i + 1}</span><span class="rk-rname">${this.who(x)}${x.ex ? ` <span class="muted">· ${x.ex}</span>` : ''}</span><span class="rk-rval">${x.value}</span></div>`).join('');
        return `<button type="button" class="rk-hero" onclick="${this._open(r)}"><span class="rk-hhead"><span class="rk-htxt"><span class="rk-label rk-caps">${r.label}</span>
            <span class="rk-hname">${r.holders.length > 1 ? this.holderLine(r) : this.who(h)}</span>${pos}</span><span class="rk-hval">${r.value}</span></span>
            ${runners ? `<span class="rk-runners">${runners}</span>` : ''}</button>`;
    },
    // the record's sheet: the top five with the games each took, and a breakdown of the leader's number
    open(i) {
        const r = this._reg[i]; if (!r) return;
        const rows = r.top.map((x, k) => {
            const rank = r.top.findIndex(y => y.val === x.val) + 1;
            return `<a href="${Router.link('client', x.p.id)}" class="rk-srow" onclick="Router.leaveSheet(this)"><span class="rk-rank${rank === 1 ? ' rk-rank--1' : ''}">${rank}</span>
                <span class="rk-txt"><span class="rk-label">${this.who(x)}</span><span class="rk-who">${UI.esc(x.p.position)}${x.ex ? ' · ' + x.ex : ''}</span></span><span class="rk-sval${rank === 1 ? ' rk-sval--1' : ''}">${x.value}</span></a>`;
        }).join('');
        const lead = r.holders[0], bd = lead.bd && lead.bd.length ? lead.bd : null, max = bd ? Math.max(...bd.map(b => b[1])) || 1 : 1;
        const bars = bd ? `<div class="section-label">${I18n.t('records.holderBy', { name: UI.esc(lead.p.name) })}</div><div class="rk-bars">${bd.map(([k, v, ex]) =>
            `<div class="rk-bar"><span class="rk-bk">${UI.esc(k)}</span><span class="rk-bt"><span style="width:${Math.max(4, Math.round(v / max * 100))}%"></span></span><span class="rk-bv">${this.num(v)}</span></div>${ex ? `<div class="rk-bex">${ex}</div>` : ''}`).join('')}</div>` : '';
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title" style="text-align:left">${r.label}</div>
            <p class="hint" style="margin:0 0 var(--space-2)">${I18n.t('records.yourClientsEver')}</p><div class="rk-sheet">${rows}</div>${bars}
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.done')}</button>`, () => this.open(i));
    },
    emptyHTML() { return `<div class="empty"><div class="empty__icon"><i class="ti ti-award"></i></div><div class="empty__title">${I18n.t('records.noRecords')}</div><div class="empty__hint">${I18n.t('records.noRecordsSub')}</div></div>`; },
    // a whole page: the headline record, then each section in order (rows, or tiles for competitions)
    listHTML(recs) {
        const list = recs.filter(Boolean);
        if (!list.length) return this.emptyHTML();
        let html = '', i = 0;
        if (list[0].opts.hero) { html += this.hero(list[0]); i = 1; }
        while (i < list.length) {
            const sec = list[i].opts.sec || 'other', tiles = !!list[i].opts.tile, group = [];
            while (i < list.length && (list[i].opts.sec || 'other') === sec && !!list[i].opts.tile === tiles) group.push(list[i++]);
            const title = sec === 'other' ? '' : `<div class="section-label rk-sec">${I18n.t('records.sec.' + sec)}</div>`;
            html += title + (tiles ? `<div class="rk-tiles">${group.map(r => this.tile(r)).join('')}</div>` : `<div class="rk-list">${group.map(r => this.card(r)).join('')}</div>`);
        }
        return html;
    },
};

// ---------------- Client Records ----------------
// The headline marks set by any of your clients (past or present), in categories picked top right.
const ClientRecords = {
    state: { cat: 'apps' },
    CATS: ['apps', 'goals', 'assists', 'involvements', 'cs', 'trophies', 'careers'],
    // the big five leagues, and the home country's top flight when it isn't one of them (generic names
    // via compName, so imported real names show up automatically)
    TOP5: ['PREM', 'BUNDES', 'LaLiga', 'SerieA', 'Ligue1'],
    homeTop() {
        const divs = COUNTRY_DIVS[GameState.homeCountry];
        const d = divs && divs[0];
        return d && !this.TOP5.includes(d) ? d : null;
    },
    render(el) {
        const players = GameState.players.filter(p => p.everClient);
        if (!players.length) { el.innerHTML = `<div class="empty"><div class="empty__icon"><i class="ti ti-award"></i></div><div class="empty__title">${I18n.t('records.noRecords')}</div><div class="empty__hint">${I18n.t('records.noRecordsSub')}</div></div>`; return; }
        if (!this.CATS.includes(this.state.cat)) this.state.cat = 'apps';
        // the categories as chips (all six in view, one tap to switch), not a dropdown
        const chips = this.CATS.map(c => `<button type="button" class="rk-chip${this.state.cat === c ? ' is-on' : ''}" onclick="ClientRecords.setCat('${c}')">${I18n.t('records.cat.' + c)}</button>`).join('');
        el.innerHTML = `<div class="rk-chips">${chips}</div>${RecordKit.listHTML(this.compute(players, this.state.cat))}`;
    },
    setCat(c) { this.state.cat = c; Router.refresh(); },
    // every number a category needs, worked out once per player
    _data(players) {
        const D = new Map();
        players.forEach(p => {
            const comp = {}; careerByComp(p).forEach(m => { comp[m.compId] = m.agg; });
            const intl = {}, intlTot = blankComp();
            Object.values(p.intlStats || {}).forEach(s => Object.entries(s).forEach(([cid, c]) => { addComp(intl[cid] = intl[cid] || blankComp(), c); addComp(intlTot, c); }));
            D.set(p, { comp, intl, intlTot, tot: careerTotal(p) });
        });
        return p => D.get(p);
    },
    card(r) { return RecordKit.card(r); },
    // one category's records; with no category, every record in category order
    compute(players, cat) {
        if (!cat) return this.CATS.reduce((a, c) => a.concat(this.compute(players, c)), []);
        return this._compute(players, cat).filter(Boolean);   // a record nobody holds yet isn't listed
    },
    _compute(players, cat) {
        const d = this._data(players), K = RecordKit, num = v => K.num(v), euro = v => UI.euro(v);
        const mk = (label, fn, fmt, opts) => K.mk(players, label, fn, fmt || num, opts);
        const S = sec => ({ sec }), H = { hero: true };
        const cn = id => compName(id);
        const top5 = this.TOP5, home = this.homeTop();
        // one competition: `key` with the games it took; apps on their own
        // a stat by key; 'ga' = goal involvements (goals + assists)
        const V = (a, key) => key === 'ga' ? (a.goals || 0) + (a.assists || 0) : (a[key] || 0);
        const inComp = (src, id, key) => p => { const a = d(p)[src][id]; return a && V(a, key) > 0 ? { val: V(a, key), extra: key === 'apps' ? null : K.inGames(a.apps) } : null; };
        // the top five combined, with each league folding out
        const top5Sum = key => p => {
            let v = 0, n = 0; const bd = [];
            top5.forEach(id => { const a = d(p).comp[id]; if (a && a.apps) { v += V(a, key); n += a.apps; bd.push([cn(id), V(a, key), key === 'apps' ? '' : K.inGames(a.apps)]); } });
            return v > 0 ? { val: v, extra: key === 'apps' ? null : K.inGames(n), bd } : null;
        };
        const career = key => p => { const t = d(p).tot; return V(t, key) > 0 ? { val: V(t, key), extra: key === 'apps' ? null : K.inGames(t.apps) } : null; };
        const intlAll = key => p => { const t = d(p).intlTot; return V(t, key) > 0 ? { val: V(t, key), extra: key === 'apps' ? null : K.inGames(t.apps) } : null; };
        const seasonMax = key => p => { let v = 0, y = null, n = 0; Object.keys(p.stats || {}).forEach(yy => { const t = seasonTotals(p, +yy); if (V(t, key) > v) { v = V(t, key); y = +yy; n = t.apps; } }); return v > 0 ? { val: v, extra: GameState.seasonLabelFor(y) + ' · ' + K.inGames(n) } : null; };
        // per game, over a career (at least MIN_PER games) or within one season (at least MIN_PER_SEASON
        // senior games), so a one-game wonder can't hold it; the extra line says over how many games
        const MIN_PER = 50, MIN_PER_SEASON = 15;
        const rate = (v, n) => Math.round(v / n * 100) / 100;
        const perGame = (key, gkOnly) => p => { if (gkOnly && p.position !== 'GK') return null; const t = d(p).tot; return t.apps >= MIN_PER && V(t, key) > 0 ? { val: rate(V(t, key), t.apps), extra: K.inGames(t.apps) } : null; };
        const perGameSeason = (key, gkOnly) => p => {
            if (gkOnly && p.position !== 'GK') return null;
            let best = 0, y = null, n = 0;
            Object.keys(p.stats || {}).forEach(yy => { const t = seasonTotals(p, +yy); if (t.apps >= MIN_PER_SEASON && V(t, key) > 0 && rate(V(t, key), t.apps) > best) { best = rate(V(t, key), t.apps); y = +yy; n = t.apps; } });
            return best > 0 ? { val: best, extra: GameState.seasonLabelFor(y) + ' · ' + K.inGames(n) } : null;
        };
        const perFmt = v => v.toFixed(2);
        const perLabel = (k, n) => I18n.t(k) + ` <span class="muted" style="text-transform:none">(${I18n.t('records.minGames', { n: n || MIN_PER })})</span>`;
        // the competitions as tiles: the top five combined first (full width), each league, the home
        // top flight, the European Champions Cup and the World Cup
        const T = (id, name) => ({ sec: 'comp', tile: name || cn(id) });
        const statSet = (key, label) => [
            mk(I18n.t('records.top5.' + key), top5Sum(key), null, { sec: 'comp', tile: I18n.t('records.top5Tile'), wide: true }),
            ...top5.map(id => mk(I18n.t(label, { comp: cn(id) }), inComp('comp', id, key), null, T(id))),
            home ? mk(I18n.t(label, { comp: cn(home) }), inComp('comp', home, key), null, T(home)) : null,
            mk(I18n.t(label, { comp: cn('UCL') }), inComp('comp', 'UCL', key), null, T('UCL')),
            mk(I18n.t(label, { comp: cn('INTL_WC') }), inComp('intl', 'INTL_WC', key), null, T('INTL_WC')),
        ];
        if (cat === 'apps') return [
            mk(I18n.t('records.mostApps'), career('apps'), null, H),
            ...statSet('apps', 'records.mostCompApps'),
            mk(I18n.t('records.mostCaps'), intlAll('apps'), null, S('intl')),
        ];
        if (cat === 'goals') return [
            mk(I18n.t('records.mostGoals'), career('goals'), null, H),
            mk(I18n.t('records.mostGoalsSeason'), seasonMax('goals'), null, S('season')),
            mk(perLabel('records.goalsPerGameSeason', MIN_PER_SEASON), perGameSeason('goals'), perFmt, S('season')),
            mk(perLabel('records.goalsPerGame'), perGame('goals'), perFmt, S('career')),
            ...statSet('goals', 'records.mostCompGoals'),
            mk(I18n.t('records.mostIntlGoals'), intlAll('goals'), null, S('intl')),
            mk(I18n.t('records.mostGoalsOneWc', { comp: cn('INTL_WC') }), p => { let v = 0, y = null, n = 0; Object.keys(p.intlStats || {}).forEach(yy => { const c = p.intlStats[yy].INTL_WC; if (c && c.goals > v) { v = c.goals; y = +yy + 1; n = c.apps; } }); return v > 0 ? { val: v, extra: cn('INTL_WC') + ' ' + y + ' · ' + K.inGames(n) } : null; }, null, S('intl')),
        ];
        if (cat === 'assists') return [
            mk(I18n.t('records.mostAssists'), career('assists'), null, H),
            mk(I18n.t('records.mostAssistsSeason'), seasonMax('assists'), null, S('season')),
            mk(perLabel('records.assistsPerGameSeason', MIN_PER_SEASON), perGameSeason('assists'), perFmt, S('season')),
            mk(perLabel('records.assistsPerGame'), perGame('assists'), perFmt, S('career')),
            ...statSet('assists', 'records.mostCompAssists'),
            mk(I18n.t('records.mostIntlAssists'), intlAll('assists'), null, S('intl')),
        ];
        // goal involvements (goals + assists): their own category, like goals and assists
        if (cat === 'involvements') return [
            mk(I18n.t('records.mostInvolvements'), career('ga'), null, H),
            mk(I18n.t('records.mostInvolvementsSeason'), seasonMax('ga'), null, S('season')),
            mk(perLabel('records.involvementsPerGameSeason', MIN_PER_SEASON), perGameSeason('ga'), perFmt, S('season')),
            mk(perLabel('records.involvementsPerGame'), perGame('ga'), perFmt, S('career')),
            ...statSet('ga', 'records.mostCompInvolvements'),
            mk(I18n.t('records.mostIntlInvolvements'), intlAll('ga'), null, S('intl')),
        ];
        if (cat === 'cs') return [
            mk(I18n.t('records.mostCS'), career('cs'), null, H),
            mk(I18n.t('records.mostCsSeason'), seasonMax('cs'), null, S('season')),
            mk(perLabel('records.csPerGameSeason', MIN_PER_SEASON), perGameSeason('cs', true), perFmt, S('season')),
            mk(perLabel('records.csPerGame'), perGame('cs', true), perFmt, S('career')),
            ...statSet('cs', 'records.mostCompCS'),
            mk(I18n.t('records.mostIntlCS'), intlAll('cs'), null, S('intl')),
        ];
        if (cat === 'trophies') {
            const isTopDiv = id => { const c = divCountry(id); return !!(COUNTRY_DIVS[c] && COUNTRY_DIVS[c][0] === id); };
            const count = test => p => { const n = (p.trophies || []).filter(t => test(t.compId)).length; return n > 0 ? { val: n } : null; };
            const type = id => (COMPETITIONS[id] || {}).type;
            const isTopFlight = id => type(id) === 'league' && !isYouthComp(id) && isTopDiv(id);
            // a league title in any non-top division is itself a promotion (the champion goes up) — it isn't
            // recorded as a promo "movement" (that would double up with the trophy arrow on the player page),
            // so add those titles to the promotions tally here. Youth-league titles never count (can't go up).
            const promoCount = p => (p.movements || []).filter(m => m.type === 'promo').length
                + (p.trophies || []).filter(t => _isLeagueComp(t.compId) && !isYouthComp(t.compId) && !isTopDiv(t.compId)).length;
            return [
                mk(I18n.t('records.mostTrophies'), p => { const n = (p.trophies || []).length + (p.intlTrophies || []).length; return n > 0 ? { val: n } : null; }, null, H),
                mk(I18n.t('records.mostTopDivTitles'), count(isTopFlight), null, S('league')),
                mk(I18n.t('records.top5.titles'), p => {
                    const bd = []; let v = 0;
                    top5.forEach(id => { const n = (p.trophies || []).filter(t => t.compId === id).length; if (n) { v += n; bd.push([cn(id), n, '']); } });
                    return v > 0 ? { val: v, bd } : null;
                }, null, { sec: 'comp', tile: I18n.t('records.top5Tile'), wide: true }),
                ...top5.map(id => mk(I18n.t('records.mostCompTitles', { comp: cn(id) }), count(c => c === id), null, T(id))),
                home ? mk(I18n.t('records.mostCompTitles', { comp: cn(home) }), count(c => c === home), null, T(home)) : null,
                mk(I18n.t('records.mostCupTitles'), count(c => type(c) === 'cup' || type(c) === 'super'), null, S('cups')),
                mk(I18n.t('records.mostEuroTitles'), count(c => type(c) === 'cont'), null, S('cups')),
                mk(I18n.t('records.mostIntlTrophies'), p => { const n = (p.intlTrophies || []).length; return n > 0 ? { val: n } : null; }, null, S('intl')),
                mk(I18n.t('records.mostCompTitles', { comp: cn('INTL_WC') }), p => { const n = (p.intlTrophies || []).filter(t => t.comp === 'INTL_WC').length; return n > 0 ? { val: n } : null; }, null, S('intl')),
                mk(I18n.t('records.mostPromotions'), p => { const n = promoCount(p); return n > 0 ? { val: n } : null; }, null, S('movement')),
                mk(I18n.t('records.mostRelegations'), p => { const n = (p.movements || []).filter(m => m.type === 'releg').length; return n > 0 ? { val: n } : null; }, null, S('movement')),
            ];
        }
        // careers
        // senior (non-youth, non-reserve) years with real appearances, grouped by club
        const seniorYearsByClub = p => {
            const byClub = {};
            Object.keys(p.stats || {}).forEach(yy => seasonStints(p, +yy).forEach(st => {
                if (st.youth || isReserveClub(st.clubId)) return;
                let apps = 0; Object.values(st.comps).forEach(c => apps += c.apps || 0);
                if (apps > 0) (byClub[st.clubId] = byClub[st.clubId] || new Set()).add(+yy);
            }));
            return byClub;
        };
        // money shortens in the gold column (€85.0M); the record's sheet shows the exact figure
        const money = { sec: 'money', short: v => UI.eabbr(v) };
        return [
            mk(I18n.t('records.mostSeasons'), p => { const n = seasonsActiveLeague(p); return n > 0 ? { val: n, extra: K.inGames(d(p).tot.apps) } : null; }, null, S('longevity')),
            mk(I18n.t('records.mostClubs'), p => { const n = Object.keys(seniorYearsByClub(p)).length; return n > 0 ? { val: n } : null; }, null, S('longevity')),
            mk(I18n.t('records.longestSpell'), p => {
                let best = 0, club = null;
                Object.entries(seniorYearsByClub(p)).forEach(([cid, yset]) => {
                    const ys = Array.from(yset).sort((a, b) => a - b);
                    let run = ys.length ? 1 : 0, mx = run;
                    for (let i = 1; i < ys.length; i++) { run = ys[i] === ys[i - 1] + 1 ? run + 1 : 1; if (run > mx) mx = run; }
                    if (mx > best) { best = mx; club = cid; }
                });
                return best > 0 ? { val: best, extra: UI.clubName(club) } : null;
            }, v => I18n.t('records.spanN', { n: v }), { sec: 'longevity', short: v => v + I18n.t('common.yearsShort') }),
            mk(I18n.t('records.highestFee'), p => { let m = 0; ((p.history && p.history.fees) || []).forEach(h => { if (h.value > m) m = h.value; }); return m > 0 ? { val: m } : null; }, euro, money),
            mk(I18n.t('records.highestFeeSum'), p => { const fees = (p.history && p.history.fees) || []; const s = fees.reduce((a, h) => a + (h.value || 0), 0); return s > 0 ? { val: s, extra: fees.length + ' ' + I18n.t('records.movesShort') } : null; }, euro, money),
            mk(I18n.t('records.highestWage'), p => { let m = p.wage || 0; ((p.history && p.history.wage) || []).forEach(h => { if (h.value > m) m = h.value; }); return m > 0 ? { val: m } : null; }, euro, money),
            mk(I18n.t('records.highestSponsor'), p => { const active = (p.sponsorDeals || []).reduce((a, x) => a + (x.weekly || 0), 0); const v = Math.max(p.sponsorIncome || 0, active); return v > 0 ? { val: v } : null; }, v => euro(v) + '/wk', money),
            // the best single season (at least 15 senior games), not the career average
            mk(I18n.t('records.highestAvg'), p => { let v = 0, y = null, n = 0; Object.keys(p.stats || {}).forEach(yy => { const t = seasonTotals(p, +yy); if (t.apps >= 15 && t.avg > v) { v = t.avg; y = +yy; n = t.apps; } }); return v > 0 ? { val: Math.round(v * 100) / 100, extra: GameState.seasonLabelFor(y) + ' · ' + K.inGames(n) } : null; }, v => v.toFixed(2), S('form')),
            mk(I18n.t('records.mostYellow'), career('yellow'), null, S('form')),
            mk(I18n.t('records.mostRed'), career('red'), null, S('form')),
        ];
    }
};
Router.register('records', { isMain: false, parent: 'clienthist', title: () => I18n.t('records.title'), render(el) { ClientRecords.render(el); } });
