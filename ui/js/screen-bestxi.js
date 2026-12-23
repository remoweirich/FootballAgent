// ============================================================
//  Best XI — hall-of-fame line-ups built from every client ever
//  represented. Since December 2026 there can be up to 20, each with
//  its own name, formation, filters (nationality, league, club, era)
//  and players: a best Dutch XI, a best top-flight XI, an all-time XI.
//  The XI's name sits on the top bar and opens the XI menu (new,
//  open, rename, delete). Every change is saved at once; a new
//  formation keeps every player who fits it. Every rating shown is
//  his career high (peakAbilityOf): a hall of fame never ages.
// ============================================================
const BestXI = {
    // ---- formation definitions ----
    // Each slot: { id, pos: [allowed positions], lab: short label, x/y: % on the pitch (y from top) }.
    // Central-mid slots accept CDM/CM/CAM; a couple of formations narrow that (see below).
    FORMATIONS: (function () {
        const P = (id, pos, lab, x, y) => ({ id, pos, lab, x, y });
        const CM = (id, x, y) => P(id, ['CDM', 'CM', 'CAM'], 'CM', x, y);      // flexible central midfielder
        const GK = P('gk', ['GK'], 'GK', 50, 90);
        return {
            '433': { name: '4-3-3', slots: [GK,
                P('rb', ['RB'], 'RB', 83, 70), P('rcb', ['CB'], 'CB', 62, 73), P('lcb', ['CB'], 'CB', 38, 73), P('lb', ['LB'], 'LB', 17, 70),
                CM('m1', 30, 48), CM('m2', 50, 45), CM('m3', 70, 48),
                P('rw', ['RW'], 'RW', 80, 16), P('st', ['ST'], 'ST', 50, 12), P('lw', ['LW'], 'LW', 20, 16)] },
            '343': { name: '3-4-3', slots: [GK,
                P('rcb', ['CB'], 'CB', 72, 72), P('cb', ['CB'], 'CB', 50, 74), P('lcb', ['CB'], 'CB', 28, 72),
                P('rwb', ['RB', 'RW'], 'W/FB', 86, 50), CM('m1', 60, 50), CM('m2', 40, 50), P('lwb', ['LB', 'LW'], 'W/FB', 14, 50),
                P('rw', ['RW'], 'RW', 80, 16), P('st', ['ST'], 'ST', 50, 12), P('lw', ['LW'], 'LW', 20, 16)] },
            '523': { name: '5-2-3', slots: [GK,
                P('rb', ['RB'], 'RB', 88, 70), P('rcb', ['CB'], 'CB', 69, 73), P('cb', ['CB'], 'CB', 50, 74), P('lcb', ['CB'], 'CB', 31, 73), P('lb', ['LB'], 'LB', 12, 70),
                CM('m1', 62, 50), CM('m2', 38, 50),
                P('rw', ['RW'], 'RW', 80, 18), P('st', ['ST'], 'ST', 50, 14), P('lw', ['LW'], 'LW', 20, 18)] },
            '4312': { name: '4-3-1-2', slots: [GK,
                P('rb', ['RB'], 'RB', 83, 72), P('rcb', ['CB'], 'CB', 62, 75), P('lcb', ['CB'], 'CB', 38, 75), P('lb', ['LB'], 'LB', 17, 72),
                CM('m1', 28, 57), CM('m2', 50, 59), CM('m3', 72, 57),
                P('am', ['CAM', 'CM'], 'AM', 50, 38),
                P('st1', ['ST'], 'ST', 63, 14), P('st2', ['ST'], 'ST', 37, 14)] },
            '442': { name: '4-4-2', slots: [GK,
                P('rb', ['RB'], 'RB', 83, 72), P('rcb', ['CB'], 'CB', 62, 75), P('lcb', ['CB'], 'CB', 38, 75), P('lb', ['LB'], 'LB', 17, 72),
                P('rm', ['RW'], 'RW', 84, 50), CM('m1', 58, 50), CM('m2', 42, 50), P('lm', ['LW'], 'LW', 16, 50),
                P('st1', ['ST'], 'ST', 63, 14), P('st2', ['ST'], 'ST', 37, 14)] },
            '4231': { name: '4-2-3-1', slots: [GK,
                P('rb', ['RB'], 'RB', 83, 74), P('rcb', ['CB'], 'CB', 62, 77), P('lcb', ['CB'], 'CB', 38, 77), P('lb', ['LB'], 'LB', 17, 74),
                P('dm1', ['CDM', 'CM'], 'DM', 38, 58), P('dm2', ['CDM', 'CM'], 'DM', 62, 58),
                P('rw', ['RW'], 'RW', 82, 37), P('am', ['CAM', 'CM'], 'AM', 50, 39), P('lw', ['LW'], 'LW', 18, 37),
                P('st', ['ST'], 'ST', 50, 13)] },
        };
    })(),
    // The bench: fixed roles (1 keeper, 2 defenders, 2 midfielders, 2 forwards).
    BENCH: [
        { id: 'bgk', pos: ['GK'], lab: 'GK' },
        { id: 'bd1', pos: ['CB', 'LB', 'RB'], lab: 'DEF' }, { id: 'bd2', pos: ['CB', 'LB', 'RB'], lab: 'DEF' },
        { id: 'bm1', pos: ['CDM', 'CM', 'CAM'], lab: 'MID' }, { id: 'bm2', pos: ['CDM', 'CM', 'CAM'], lab: 'MID' },
        { id: 'bf1', pos: ['LW', 'RW', 'ST'], lab: 'FWD' }, { id: 'bf2', pos: ['LW', 'RW', 'ST'], lab: 'FWD' },
    ],

    MAX_XIS: 20, NAME_MAX: 30, DEFAULT_FORMATION: '433',

    // ---- state (persisted on GameState.bestXI) ----
    // { v: 2, seq, open, list: [{ id, name, formation, picks: { slotId: playerId }, filters: { nat, div, club, era } }] }.
    // Every XI has a name and keeps its own formation, filters and players; every change is saved at once.
    // A save from before December 2026 held one XI ({ formation, picks }): it becomes the first, "My Best XI".
    _store() {
        let s = GameState.bestXI;
        if (!s || typeof s !== 'object') s = GameState.bestXI = { v: 2, seq: 0, open: null, list: [] };
        if (s.v !== 2) {
            const old = s;
            s = GameState.bestXI = { v: 2, seq: 0, open: null, list: [] };
            if (old.formation || (old.picks && Object.keys(old.picks).length)) {
                const xi = this._blank(s, I18n.t('bestxi.defaultName'), this.FORMATIONS[old.formation] ? old.formation : this.DEFAULT_FORMATION);
                xi.picks = Object.assign({}, old.picks || {});
                s.list.push(xi); s.open = xi.id;
            }
        }
        if (!Array.isArray(s.list)) s.list = [];
        if (!s.list.some(x => x.id === s.open)) s.open = s.list.length ? s.list[0].id : null;
        return s;
    },
    _blank(s, name, formation) {
        s.seq = (s.seq || 0) + 1;
        return { id: 'xi' + s.seq, name, formation: formation || this.DEFAULT_FORMATION, picks: {}, filters: {} };
    },
    // the XI on screen (null while there is none yet)
    _state() { const s = this._store(); const xi = s.list.find(x => x.id === s.open) || null; if (xi) { xi.picks = xi.picks || {}; xi.filters = xi.filters || {}; } return xi; },
    _save() { if (GameState.save) GameState.save(); },

    // every player ever represented (current + archived ex-clients)
    _everClients() { return (GameState.players || []).filter(p => p.everClient); },
    _slotById(id) {
        const xi = this._state(), f = xi && this.FORMATIONS[xi.formation];
        return (f && f.slots.find(s => s.id === id)) || this.BENCH.find(s => s.id === id);
    },
    _playerName(pid) { const p = GameState.getPlayer(pid); return p ? p.name : null; },
    // a slot label on its position group's coloured tag; a slot open to several groups stays plain
    _slotColour(slot) {
        const gs = new Set((slot.pos || []).map(p => UI.posGroup(p)));
        return gs.size === 1 && !gs.has(null) ? ` style="background:var(--pos-${[...gs][0]});color:var(--pos-${[...gs][0]}-ink);padding:0 4px;border-radius:3px"` : '';
    },
    _shortName(name) {
        if (!name) return '';
        const parts = name.trim().split(/\s+/);
        return parts.length > 1 ? parts[parts.length - 1] : name;   // surname on the pitch tile
    },
    // the club he made the most SENIOR appearances for (falls back to his current/last club)
    _mainClubId(p) {
        if (typeof careerByClub === 'function') {
            const cs = careerByClub(p).filter(c => !c.youth && c.agg.apps > 0).sort((a, b) => b.agg.apps - a.agg.apps);
            if (cs.length) return cs[0].clubId;
        }
        return p.clubId || null;
    },
    // ...and its kit colours (fill = primary, outline = secondary), else a neutral grey
    _clubColors(p) {
        const clubId = this._mainClubId(p);
        const club = clubId && typeof Clubs !== 'undefined' ? Clubs.getClubById(clubId) : null;
        const c = (club && club.colors) || {};
        return { primary: c.primary || '#5A626D', secondary: c.secondary || '#0F1318' };
    },
    // black or white text, whichever reads on the given fill colour
    _ink(hex) {
        const h = String(hex || '').replace('#', '');
        if (h.length < 6) return '#fff';
        const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
        return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#0b140c' : '#ffffff';
    },

    // ---- filters ----
    // A player counts for a league, a club or a decade if he played at least one senior LEAGUE game
    // there (a loan counts). Read from his season stats, once per player per week.
    _idx: null,
    _career(p) {
        const wk = GameState.absWeek();
        if (!this._idx || this._idx.wk !== wk) this._idx = { wk, map: new Map() };
        let c = this._idx.map.get(p.id); if (c) return c;
        c = { divs: new Set(), clubs: new Set(), eras: new Set(), first: null, last: null };
        Object.keys(p.stats || {}).forEach(y => {
            const yr = +y;
            (typeof seasonStints === 'function' ? seasonStints(p, yr) : []).forEach(st => {
                if (st.youth) return;
                let apps = 0;
                Object.entries(st.comps || {}).forEach(([cid, k]) => {
                    if (!(k && k.apps > 0) || typeof _isLeagueComp !== 'function' || !_isLeagueComp(cid)) return;
                    c.divs.add(COMPETITIONS[cid] ? cid : String(cid).toUpperCase()); apps += k.apps;
                });
                if (!apps) return;
                if (st.clubId) c.clubs.add(st.clubId);
                c.eras.add(Math.floor(yr / 10) * 10);
                c.first = c.first == null ? yr : Math.min(c.first, yr); c.last = c.last == null ? yr : Math.max(c.last, yr);
            });
        });
        this._idx.map.set(p.id, c);
        return c;
    },
    _matches(p, f) {
        f = f || {};
        if (f.nat && p.nationality !== f.nat) return false;
        if (!f.div && !f.club && f.era == null) return true;
        const c = this._career(p);
        if (f.div && !c.divs.has(f.div)) return false;
        if (f.club && !c.clubs.has(f.club)) return false;
        if (f.era != null && !c.eras.has(f.era)) return false;
        return true;
    },
    _countryOfDiv(d) { return typeof divCountry === 'function' ? divCountry(d) : ''; },
    _countryOfClub(id) { const c = Clubs.getClubById(id); return c ? (c.country || this._countryOfDiv(c.division)) : ''; },
    _clubName(id) { const c = Clubs.getClubById(id); return c ? c.name : id; },
    _divName(d) { return typeof compName === 'function' ? compName(d) : d; },
    _eraLabel(d) { return I18n.t('bestxi.era', { d }); },
    // the active filters, as short labels (the picker's head, the XI menu)
    _filterBits(f) {
        f = f || {};
        const out = [];
        if (f.nat) out.push(`${UI.flag(f.nat)} ${UI.esc(f.nat)}`);
        if (f.div) out.push(UI.esc(this._divName(f.div)));
        if (f.club) out.push(UI.esc(this._clubName(f.club)));
        if (f.era != null) out.push(UI.esc(this._eraLabel(f.era)));
        return out;
    },
    setFilter(k, v) {
        const xi = this._state(); if (!xi) return;
        if (v == null || v === '') delete xi.filters[k]; else xi.filters[k] = v;
        this._save(); this._rerender();
    },
    clearFilter(k) { this.setFilter(k, null); },

    // ---- the XI menu, under the XI's name on the top bar ----
    headerButton() {
        const xi = this._state();
        const name = xi ? xi.name : I18n.t('bestxi.menu.new');
        return `<button class="bx-namebtn" onclick="BestXI.openMenu()" aria-label="${UI.esc(I18n.t('bestxi.menuOpen', { name }))}"><span class="bx-namebtn__t">${UI.esc(name)}</span><i class="ti ti-chevron-down" aria-hidden="true"></i></button>`;
    },
    openMenu() {
        this._injectCSS();
        const s = this._store(), full = s.list.length >= this.MAX_XIS;
        const avgBadge = xi => { const a = this._avg(xi); return a.n ? `<span class="ability" style="--ab:var(${UI.abilityVar(Math.round(a.avg))})">${a.avg.toFixed(1)}</span>` : ''; };
        const rows = s.list.map(xi => {
            const bits = this._filterBits(xi.filters), f = this.FORMATIONS[xi.formation];
            const sub = [f ? UI.esc(f.name) : ''].concat(bits.length ? bits : [I18n.t('bestxi.pickNoFilters')]).join(' · ');
            return `<div class="bx-mrow ${xi.id === s.open ? 'bx-mrow--on' : ''}">
                <button class="bx-mopen" onclick="BestXI.openXI('${xi.id}')"><span class="bx-mdot"></span><span class="bx-mtxt"><span class="bx-mname">${UI.esc(xi.name)}</span><span class="bx-msub">${sub}</span></span>${avgBadge(xi)}</button>
                <button class="bx-mib" onclick="BestXI.askRename('${xi.id}')" aria-label="${UI.esc(I18n.t('bestxi.menu.rename', { name: xi.name }))}"><i class="ti ti-pencil"></i></button>
                <button class="bx-mib bx-mib--del" onclick="BestXI.askDelete('${xi.id}')" aria-label="${UI.esc(I18n.t('bestxi.menu.delete', { name: xi.name }))}"><i class="ti ti-trash"></i></button>
            </div>`;
        }).join('');
        Router.sheet(`<button class="bx-mnew" ${full ? 'disabled' : ''} onclick="BestXI.askNew()"><span class="bx-mplus"><i class="ti ti-plus"></i></span>${I18n.t('bestxi.menu.new')}</button>
            ${full ? `<p class="bx-mfull">${I18n.t('bestxi.menu.full', { max: this.MAX_XIS })}</p>` : ''}
            ${s.list.length ? `<div class="bx-mhead"><span>${I18n.t('bestxi.menu.yours')}</span><span>${I18n.t('bestxi.menu.count', { n: s.list.length, max: this.MAX_XIS })}</span></div>${rows}` : ''}
            <div class="bx-msaved"><i class="ti ti-check"></i>${I18n.t('bestxi.menu.saved')}</div>`);
        // a dropdown under the top bar rather than a sheet from below (same layer, so Back closes it)
        const back = document.querySelector && document.querySelector('#sheetLayer .sheet-backdrop');
        const sheet = back && back.querySelector && back.querySelector('.sheet');
        if (back && sheet && back.classList && sheet.classList) {
            const bar = document.querySelector('.push-bar');
            back.classList.add('bx-ddback');
            if (bar && bar.getBoundingClientRect) back.style.top = Math.round(bar.getBoundingClientRect().bottom) + 'px';
            sheet.classList.add('bx-dd');
        }
    },
    openXI(id) {
        const s = this._store(); if (!s.list.some(x => x.id === id)) return;
        s.open = id; this._save();
        if (Router.closeSheet) Router.closeSheet();
        this._refreshAll();
    },
    // new XI: it needs a name; start empty or as a copy of the one on screen
    _newCopy: false,
    askNew() {
        const s = this._store(); if (s.list.length >= this.MAX_XIS) return;
        if (Router.closeSheet) Router.closeSheet();
        const cur = this._state(); this._newCopy = false;
        const f = this.FORMATIONS[this.DEFAULT_FORMATION].name;
        Router.modal(`<div data-back="close" class="bx-dlg">
            <h2 class="bx-dlgt">${I18n.t('bestxi.new.title')}</h2>
            <p class="bx-dlgh">${I18n.t('bestxi.new.hint')}</p>
            ${this._nameField('')}
            ${cur ? `<div class="bx-flabel">${I18n.t('bestxi.new.startWith')}</div>
            <div class="bx-seg">
                <button id="bxSegEmpty" class="bx-segb bx-segb--on" aria-pressed="true" onclick="BestXI.setNewCopy(false)">${I18n.t('bestxi.new.empty')}<small>${I18n.t('bestxi.new.emptySub', { formation: f })}</small></button>
                <button id="bxSegCopy" class="bx-segb" aria-pressed="false" onclick="BestXI.setNewCopy(true)">${I18n.t('bestxi.new.copy')}<small>${UI.esc(cur.name)}</small></button>
            </div>` : ''}
            <div class="bx-dlgbtns"><button class="btn btn--ghost" onclick="Router.closeModal()">${I18n.t('common.cancel')}</button>
            <button id="bxNameOk" class="btn btn--primary" disabled onclick="BestXI.createFromDialog()">${I18n.t('bestxi.new.create')}</button></div>
        </div>`);
        this._focusName();
    },
    _nameField(v) {
        return `<label class="bx-flabel" for="bxName">${I18n.t('bestxi.new.name')}</label>
            <input id="bxName" class="bx-input" type="text" maxlength="${this.NAME_MAX}" value="${UI.esc(v)}" oninput="BestXI._nameInput()" onkeydown="if(event.key==='Enter'){event.preventDefault();var b=document.getElementById('bxNameOk');if(b&&!b.disabled)b.click();}">
            <div id="bxNameCount" class="bx-count">${String(v).length} / ${this.NAME_MAX}</div>`;
    },
    _focusName() { const el = document.getElementById('bxName'); if (el && el.focus) { try { el.focus(); } catch (e) { /* not focusable here */ } } this._nameInput(); },
    _nameInput() {
        const el = document.getElementById('bxName'), ok = document.getElementById('bxNameOk'), ct = document.getElementById('bxNameCount');
        const v = el ? String(el.value || '') : '';
        if (ok) ok.disabled = !v.trim();
        if (ct) ct.textContent = v.length + ' / ' + this.NAME_MAX;
    },
    setNewCopy(on) {
        this._newCopy = !!on;
        [['bxSegEmpty', !on], ['bxSegCopy', !!on]].forEach(([id, sel]) => { const b = document.getElementById(id); if (b && b.classList) { b.classList.toggle('bx-segb--on', sel); b.setAttribute('aria-pressed', sel ? 'true' : 'false'); } });
    },
    _cleanName(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, this.NAME_MAX); },
    // returns the new XI (or null: no name, or the 20 are taken)
    createXI(name, copy) {
        const s = this._store(), n = this._cleanName(name);
        if (!n || s.list.length >= this.MAX_XIS) return null;
        const cur = this._state(), xi = this._blank(s, n, copy && cur ? cur.formation : this.DEFAULT_FORMATION);
        if (copy && cur) { xi.picks = Object.assign({}, cur.picks); xi.filters = Object.assign({}, cur.filters); }
        s.list.push(xi); s.open = xi.id;
        this._save();
        return xi;
    },
    createFromDialog() {
        const el = document.getElementById('bxName');
        const xi = this.createXI(el ? el.value : '', this._newCopy);
        if (!xi) return;
        Router.closeModal(); this._refreshAll();
    },
    askRename(id) {
        const xi = this._store().list.find(x => x.id === id); if (!xi) return;
        if (Router.closeSheet) Router.closeSheet();
        Router.modal(`<div data-back="close" class="bx-dlg">
            <h2 class="bx-dlgt">${I18n.t('bestxi.rename.title')}</h2>
            ${this._nameField(xi.name)}
            <div class="bx-dlgbtns"><button class="btn btn--ghost" onclick="Router.closeModal()">${I18n.t('common.cancel')}</button>
            <button id="bxNameOk" class="btn btn--primary" onclick="BestXI.renameFromDialog('${xi.id}')">${I18n.t('bestxi.rename.save')}</button></div>
        </div>`);
        this._focusName();
    },
    renameXI(id, name) {
        const xi = this._store().list.find(x => x.id === id), n = this._cleanName(name);
        if (!xi || !n) return false;
        xi.name = n; this._save(); return true;
    },
    renameFromDialog(id) {
        const el = document.getElementById('bxName');
        if (!this.renameXI(id, el ? el.value : '')) return;
        Router.closeModal(); this._refreshAll();
    },
    askDelete(id) {
        const xi = this._store().list.find(x => x.id === id); if (!xi) return;
        if (Router.closeSheet) Router.closeSheet();
        Router.modal(`<div data-back="close" class="bx-dlg">
            <h2 class="bx-dlgt">${I18n.t('bestxi.del.title')}</h2>
            <p class="bx-dlgh">${I18n.t('bestxi.del.body', { name: UI.esc(xi.name) })}</p>
            <div class="bx-dlgbtns"><button class="btn btn--ghost" onclick="Router.closeModal()">${I18n.t('common.cancel')}</button>
            <button class="btn btn--danger" onclick="BestXI.deleteFromDialog('${xi.id}')">${I18n.t('bestxi.del.confirm')}</button></div>
        </div>`);
    },
    deleteXI(id) {
        const s = this._store(), i = s.list.findIndex(x => x.id === id);
        if (i < 0) return false;
        s.list.splice(i, 1);
        if (s.open === id) s.open = s.list.length ? s.list[Math.min(i, s.list.length - 1)].id : null;
        this._save(); return true;
    },
    deleteFromDialog(id) { this.deleteXI(id); Router.closeModal(); this._refreshAll(); },

    // ---- formation: changing it keeps every player who fits a slot of the new one ----
    openFormations() {
        const xi = this._state(); if (!xi) return;
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('bestxi.formation')}</div>
            ${Object.keys(this.FORMATIONS).map(k => `<button class="list-row bx-srow" onclick="BestXI.selectFormation('${k}')"><span style="flex:1;color:var(--text)">${UI.esc(this.FORMATIONS[k].name)}</span>${xi.formation === k ? '<i class="ti ti-check" style="color:var(--accent)"></i>' : ''}</button>`).join('')}
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.close')}</button>`);
    },
    selectFormation(f) {
        const xi = this._state(); if (!xi || !this.FORMATIONS[f]) return;
        if (xi.formation === f) { if (Router.closeSheet) Router.closeSheet(); return; }
        const old = xi.picks || {}, slots = this.FORMATIONS[f].slots, picks = {}, used = new Set();
        const isBench = k => this.BENCH.some(b => b.id === k);
        const fits = (pid, s) => { const p = GameState.getPlayer(pid); return !!p && s.pos.includes(p.position); };
        // the bench stays as it is
        this.BENCH.forEach(s => { if (old[s.id]) { picks[s.id] = old[s.id]; used.add(old[s.id]); } });
        // a slot that exists in both and still suits him: he stays put
        slots.forEach(s => { const pid = old[s.id]; if (pid && !isBench(s.id) && !used.has(pid) && fits(pid, s)) { picks[s.id] = pid; used.add(pid); } });
        // every other starter goes to a free slot he can play, the best first
        const rest = Object.keys(old).filter(k => !isBench(k)).map(k => old[k]).filter(pid => !used.has(pid))
            .map(pid => GameState.getPlayer(pid)).filter(Boolean).sort((a, b) => peakAbilityOf(b) - peakAbilityOf(a));
        slots.forEach(s => { if (picks[s.id]) return; const i = rest.findIndex(p => s.pos.includes(p.position)); if (i >= 0) { picks[s.id] = rest[i].id; used.add(rest[i].id); rest.splice(i, 1); } });
        // whoever is left takes a free place on the bench if there is one for him
        rest.forEach(p => { const b = this.BENCH.find(s => !picks[s.id] && s.pos.includes(p.position)); if (b) picks[b.id] = p.id; });
        xi.formation = f; xi.picks = picks;
        this._save();
        if (Router.closeSheet) Router.closeSheet();
        this._rerender();
    },

    // ---- filter sheets ----
    _sheetOpen: {},   // which country is opened out in the league / club sheets
    _countTally(keysOf) {
        const n = new Map();
        this._everClients().forEach(p => keysOf(p).forEach(k => n.set(k, (n.get(k) || 0) + 1)));
        return n;
    },
    _arg(v) { return JSON.stringify(v).replace(/"/g, '&quot;'); },
    _check(on) { return on ? '<i class="ti ti-check" style="color:var(--accent)"></i>' : '<span class="bx-chk"></span>'; },
    _anyRow(label, on, act) { return `<button class="list-row bx-srow" onclick="${act}"><span style="flex:1;color:var(--text)">${label}</span>${this._check(on)}</button>`; },
    _doneBtn() { return `<button class="btn btn--primary" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.done')}</button>`; },
    openNatFilter() {
        const xi = this._state(); if (!xi) return;
        const n = this._countTally(p => p.nationality ? [p.nationality] : []);
        const rows = [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([nat, c]) =>
            `<button class="list-row bx-srow" onclick="BestXI.pickFilter('nat', ${this._arg(nat)}, 'openNatFilter')"><span style="flex:1;color:var(--text)">${UI.flag(nat)} ${UI.esc(nat)}</span><span class="bx-cnt">${c}</span>${this._check(xi.filters.nat === nat)}</button>`).join('');
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('bestxi.f.nat')}</div>
            <p class="hint" style="margin-bottom:var(--space-2)">${I18n.t('bestxi.f.natHint')}</p>
            ${this._anyRow(I18n.t('bestxi.f.anyNat'), !xi.filters.nat, "BestXI.pickFilter('nat', null, 'openNatFilter')")}${rows}${this._doneBtn()}`);
    },
    // league and club: countries first, opened out to their divisions / clubs
    _treeSheet(kind) {
        const xi = this._state(); if (!xi) return;
        const isDiv = kind === 'div';
        const keys = p => [...(isDiv ? this._career(p).divs : this._career(p).clubs)];
        const ctryOf = k => isDiv ? this._countryOfDiv(k) : this._countryOfClub(k);
        const n = this._countTally(keys);
        const byCountry = new Map();
        n.forEach((c, k) => { const ctry = ctryOf(k); if (!ctry) return; if (!byCountry.has(ctry)) byCountry.set(ctry, []); byCountry.get(ctry).push([k, c]); });
        // players per country: anyone who counts for one of its leagues / clubs
        const perCountry = this._countTally(p => [...new Set(keys(p).map(ctryOf).filter(Boolean))]);
        const sel = xi.filters[kind], selCountry = sel ? ctryOf(sel) : null;
        const open = this._sheetOpen[kind] != null ? this._sheetOpen[kind] : selCountry;
        const countries = [...byCountry.keys()].sort((a, b) => (perCountry.get(b) || 0) - (perCountry.get(a) || 0) || a.localeCompare(b));
        const opener = isDiv ? 'openLeagueFilter' : 'openClubFilter';
        const rows = countries.map(ctry => {
            const isOpen = open === ctry;
            let kids = '';
            if (isOpen) {
                const ladder = (typeof COUNTRY_DIVS !== 'undefined' && COUNTRY_DIVS[ctry]) || [];
                const items = byCountry.get(ctry).slice().sort(isDiv
                    ? (a, b) => ((ladder.indexOf(a[0]) + 1) || 99) - ((ladder.indexOf(b[0]) + 1) || 99) || a[0].localeCompare(b[0])
                    : (a, b) => b[1] - a[1] || this._clubName(a[0]).localeCompare(this._clubName(b[0])));
                kids = `<div class="bx-kids">${items.map(([k, c]) => `<button class="list-row bx-srow bx-kid ${sel === k ? 'bx-kid--on' : ''}" onclick="BestXI.pickFilter('${kind}', ${this._arg(k)}, '${opener}')"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${UI.esc(isDiv ? this._divName(k) : this._clubName(k))}</span><span class="bx-cnt">${c}</span>${this._check(sel === k)}</button>`).join('')}</div>`;
            }
            return `<button class="list-row bx-srow" aria-expanded="${isOpen}" onclick="BestXI.toggleCountry('${kind}', ${this._arg(ctry)})"><span style="flex:1;color:var(--text);font-weight:600">${UI.flag(ctry)} ${UI.esc(ctry)}</span><span class="bx-cnt">${perCountry.get(ctry) || 0}</span><i class="ti ${isOpen ? 'ti-chevron-down' : 'ti-chevron-right'}" style="color:var(--text-dim)"></i></button>${kids}`;
        }).join('');
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t(isDiv ? 'bestxi.f.league' : 'bestxi.f.club')}</div>
            <p class="hint" style="margin-bottom:var(--space-2)">${I18n.t(isDiv ? 'bestxi.f.leagueHint' : 'bestxi.f.clubHint')}</p>
            ${this._anyRow(I18n.t(isDiv ? 'bestxi.f.anyLeague' : 'bestxi.f.anyClub'), !sel, `BestXI.pickFilter('${kind}', null, '${opener}')`)}${rows}${this._doneBtn()}`);
    },
    openLeagueFilter() { this._sheetOpen.div = null; this._treeSheet('div'); },
    openClubFilter() { this._sheetOpen.club = null; this._treeSheet('club'); },
    toggleCountry(kind, ctry) {
        const sel = (this._state() || { filters: {} }).filters[kind];
        const selCountry = sel ? (kind === 'div' ? this._countryOfDiv(sel) : this._countryOfClub(sel)) : null;
        const open = this._sheetOpen[kind] != null ? this._sheetOpen[kind] : selCountry;
        this._sheetOpen[kind] = open === ctry ? '' : ctry;
        this._treeSheet(kind);
    },
    openEraFilter() {
        const xi = this._state(); if (!xi) return;
        const n = this._countTally(p => [...this._career(p).eras]);
        const rows = [...n.entries()].sort((a, b) => a[0] - b[0]).map(([d, c]) =>
            `<button class="list-row bx-srow" onclick="BestXI.pickFilter('era', ${d}, 'openEraFilter')"><span style="flex:1;color:var(--text)">${UI.esc(this._eraLabel(d))}</span><span class="bx-cnt">${c}</span>${this._check(xi.filters.era === d)}</button>`).join('');
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('bestxi.f.era')}</div>
            <p class="hint" style="margin-bottom:var(--space-2)">${I18n.t('bestxi.f.eraHint')}</p>
            ${this._anyRow(I18n.t('bestxi.f.anyEra'), xi.filters.era == null, "BestXI.pickFilter('era', null, 'openEraFilter')")}${rows}${this._doneBtn()}`);
    },
    // a choice in a filter sheet takes effect behind it at once; the sheet stays open until Done
    pickFilter(k, v, reopen) {
        const keep = this._sheetOpen[k === 'div' ? 'div' : 'club'];
        this.setFilter(k, v);
        if (reopen === 'openLeagueFilter' || reopen === 'openClubFilter') this._treeSheet(k === 'div' ? 'div' : 'club');
        else if (reopen && this[reopen]) this[reopen]();
        if (keep != null) this._sheetOpen[k === 'div' ? 'div' : 'club'] = keep;
    },

    // ---- picking a player ----
    openPicker(slotId) {
        const xi = this._state(); if (!xi) return;
        const slot = this._slotById(slotId); if (!slot) return;
        const placed = new Set(Object.entries(xi.picks).filter(([k]) => k !== slotId).map(([, v]) => v));
        const atPos = this._everClients().filter(p => slot.pos.includes(p.position) && !placed.has(p.id));
        const eligible = atPos.filter(p => this._matches(p, xi.filters)).sort((a, b) => peakAbilityOf(b) - peakAbilityOf(a));
        const current = xi.picks[slotId];
        const posLabel = slot.pos.join(' / ');
        const bits = this._filterBits(xi.filters);
        const head = `<div class="bx-pickhead">${bits.length ? `${I18n.t('bestxi.pickFilters')} <b>${bits.join(' · ')}</b>` : I18n.t('bestxi.pickNoFilters')} · ${I18n.t('bestxi.pickCount', { n: eligible.length })}</div>`;
        const rows = eligible.length
            ? `<div class="bx-pickcols"><span>${I18n.t('bestxi.player')}</span><span>${I18n.t('bestxi.careerHigh')}</span></div>` + eligible.map(p =>
                `<button class="bx-pick ${current === p.id ? 'bx-pick--on' : ''}" onclick="BestXI.pick('${slotId}','${p.id}')">
                    <span class="bx-picktxt"><span class="bx-pickname">${UI.flag(p.nationality)} ${UI.esc(p.name)}</span>
                    <span class="bx-pickmeta">${UI.posChip(p.position)} ${this._pickSub(p)}</span></span>
                    ${UI.abilityBadge(peakAbilityOf(p))}</button>`).join('')
            : `<p class="bx-empty">${atPos.length ? I18n.t('bestxi.noneFiltered', { pos: UI.esc(posLabel) }) : I18n.t('bestxi.noneAtPos', { pos: UI.esc(posLabel) })}</p>`;
        const clear = current ? `<button class="bx-clear" onclick="BestXI.clear('${slotId}')">${I18n.t('bestxi.remove', { name: UI.esc(this._shortName(this._playerName(current))) })}</button>` : '';
        Router.sheet(`<div class="sheet__handle"></div>
            <div class="sheet__title" style="margin-bottom:var(--space-2)">${I18n.t('bestxi.choose', { pos: UI.esc(posLabel) })}</div>
            ${head}${clear}
            <div class="bx-picklist">${rows}</div>
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-2)" onclick="Router.closeSheet()">${I18n.t('common.close')}</button>`);
    },
    // "Former client · Amsterdam White · 2029–2041": what he is to you, his main club, the seasons he played
    _pickSub(p) {
        const status = (!p.archived && p.agentId === 'me') ? `<span style="color:var(--accent-text);font-weight:600">${I18n.t('bestxi.status.client')}</span>`
            : p.retired ? I18n.t('bestxi.status.retired') : I18n.t('bestxi.status.former');
        const cid = this._mainClubId(p), c = this._career(p);
        const span = c.first == null ? '' : (c.first + '–' + (p.retired ? c.last : ''));
        return [status, cid ? UI.esc(this._clubName(cid)) : '', span].filter(Boolean).join(' · ');
    },
    pick(slotId, pid) {
        const xi = this._state(); if (!xi) return;
        xi.picks[slotId] = pid;
        this._save();
        if (Router.closeSheet) Router.closeSheet();
        this._rerender();
    },
    clear(slotId) {
        const xi = this._state(); if (!xi) return;
        delete xi.picks[slotId];
        this._save();
        if (Router.closeSheet) Router.closeSheet();
        this._rerender();
    },

    _rerender() { const el = document.getElementById('screenBody'); if (el) this.render(el); },
    // the XI's name sits on the top bar, so a new, renamed or reopened XI repaints the whole screen
    _refreshAll() { if (Router.refresh) Router.refresh(); else this._rerender(); },
    // the starting eleven's average career high (never the bench)
    _avg(xi) {
        const f = xi && this.FORMATIONS[xi.formation]; let sum = 0, n = 0;
        if (f) f.slots.forEach(s => { const p = xi.picks && xi.picks[s.id] && GameState.getPlayer(xi.picks[s.id]); if (p) { sum += peakAbilityOf(p); n++; } });
        return { avg: n ? sum / n : 0, n, total: f ? f.slots.length : 11 };
    },

    // ---- render ----
    render(el) {
        this._injectCSS();
        const xi = this._state();
        if (!xi) {
            el.innerHTML = `<div class="bx-hint"><i class="ti ti-shirt"></i><p>${I18n.t('bestxi.none.title')}</p><p class="bx-hint__sub">${I18n.t('bestxi.none.sub')}</p>
                <button class="btn btn--primary" style="margin-top:var(--space-4)" onclick="BestXI.askNew()"><i class="ti ti-plus"></i>${I18n.t('bestxi.menu.new')}</button></div>`;
            return;
        }
        if (!this.FORMATIONS[xi.formation]) xi.formation = this.DEFAULT_FORMATION;
        const f = this.FORMATIONS[xi.formation], F = xi.filters;
        // the filter row: the formation first, then nationality, league, club and era. A filter that is
        // on shows its value and an x to take it off.
        const chip = (k, label, opener, value) => value
            ? `<span class="bx-chip bx-chip--on"><button class="bx-chipb" onclick="BestXI.${opener}()">${value}</button><button class="bx-chipx" onclick="BestXI.clearFilter('${k}')" aria-label="${UI.esc(I18n.t('bestxi.f.clear', { what: label }))}"><i class="ti ti-x"></i></button></span>`
            : `<button class="bx-chip" onclick="BestXI.${opener}()">${label}<i class="ti ti-chevron-down"></i></button>`;
        const filters = `<div class="bx-filters">
            <button class="bx-chip bx-chip--form" onclick="BestXI.openFormations()">${UI.esc(f.name)}<i class="ti ti-chevron-down"></i></button>
            ${chip('nat', I18n.t('bestxi.f.nat'), 'openNatFilter', F.nat ? `${UI.flag(F.nat)} ${UI.esc(F.nat)}` : '')}
            ${chip('div', I18n.t('bestxi.f.league'), 'openLeagueFilter', F.div ? UI.esc(this._divName(F.div)) : '')}
            ${chip('club', I18n.t('bestxi.f.club'), 'openClubFilter', F.club ? UI.esc(this._clubName(F.club)) : '')}
            ${chip('era', I18n.t('bestxi.f.era'), 'openEraFilter', F.era != null ? UI.esc(this._eraLabel(F.era)) : '')}
        </div>`;
        const off = [];
        const tile = (slot, onPitch) => {
            const p = xi.picks[slot.id] ? GameState.getPlayer(xi.picks[slot.id]) : null;
            const filled = !!p, miss = filled && !this._matches(p, F);
            if (miss) off.push(p);
            const posStyle = onPitch ? `style="left:${slot.x}%;top:${slot.y}%"` : '';
            // filled circle: career high inside, coloured by the club he made the most appearances for
            let circleStyle = '', circleInner = '<span class="bx-plus">+</span>';
            if (filled) {
                const col = this._clubColors(p);
                circleStyle = `style="background:${col.primary};border-color:${col.secondary};color:${this._ink(col.primary)}"`;
                circleInner = String(peakAbilityOf(p) || '');
            }
            return `<button class="bx-slot ${filled ? 'bx-slot--on' : ''} ${onPitch ? 'bx-slot--pitch' : 'bx-slot--bench'}" ${posStyle} onclick="BestXI.openPicker('${slot.id}')">
                <span class="bx-slotlab"${this._slotColour(slot)}>${slot.lab}</span>
                <span class="bx-circle" ${circleStyle}>${circleInner}${miss ? `<span class="bx-miss" role="img" aria-label="${UI.esc(I18n.t('bestxi.mismatchTag'))}">!</span>` : ''}</span>
                ${filled ? `<span class="bx-slotname">${UI.esc(this._shortName(p.name))}</span>` : `<span class="bx-slotname bx-slotname--empty">${onPitch ? '' : slot.lab}</span>`}</button>`;
        };
        // a plain tactic board: touchlines, halfway line, a round centre circle, both boxes with their
        // six-yard boxes, spots and arcs, goals and corner arcs
        const lines = `<div class="bx-lines" aria-hidden="true"><i class="bx-l bx-l--out"></i><i class="bx-l bx-l--half"></i><i class="bx-l bx-l--circle"></i><i class="bx-l bx-l--spot"></i>
            <i class="bx-l bx-l--box"></i><i class="bx-l bx-l--six"></i><i class="bx-l bx-l--pen"></i><i class="bx-l bx-l--arc"></i><i class="bx-l bx-l--goal"></i>
            <i class="bx-l bx-l--box bx-b"></i><i class="bx-l bx-l--six bx-b"></i><i class="bx-l bx-l--pen bx-b"></i><i class="bx-l bx-l--arc bx-b"></i><i class="bx-l bx-l--goal bx-b"></i>
            <i class="bx-l bx-l--cn bx-tl"></i><i class="bx-l bx-l--cn bx-tr"></i><i class="bx-l bx-l--cn bx-bl"></i><i class="bx-l bx-l--cn bx-br"></i></div>`;
        const pitch = `<div class="bx-pitch">${lines}${f.slots.map(s => tile(s, true)).join('')}</div>`;
        const bench = `<div class="bx-benchlab">${I18n.t('bestxi.substitutes')}</div><div class="bx-bench">${this.BENCH.map(s => tile(s, false)).join('')}</div>`;
        const a = this._avg(xi);
        const xiColor = UI.abilityVar ? UI.abilityVar(Math.round(a.avg)) : '--accent';
        const xiInd = `<div class="bx-xirating">
            <span class="bx-xilbl">${I18n.t('bestxi.xiAvgLabel')}</span>
            <span class="bx-xival" style="color:var(${xiColor})">${a.n ? a.avg.toFixed(1) : '—'}</span>
            <span class="bx-xisub">${I18n.t('bestxi.xiFilled', { filled: a.n, total: f.slots.length })} · ${I18n.t('bestxi.careerHighs')}</span></div>`;
        const warn = off.length ? `<div class="bx-warn"><i class="ti ti-info-circle"></i><span>${off.length === 1 ? I18n.t('bestxi.mismatchOne', { name: UI.esc(off[0].name) }) : I18n.t('bestxi.mismatchMany', { n: off.length })}</span></div>` : '';
        el.innerHTML = `${filters}${xiInd}${pitch}${bench}${warn}`;
    },

    _injectCSS() {
        if (document.getElementById('bxCSS')) return;
        const css = `
        .bx-namebtn{margin-left:auto;min-width:0;max-width:58%;height:36px;display:flex;align-items:center;gap:6px;padding:0 10px 0 12px;border-radius:10px;border:1px solid var(--line-strong);background:var(--surface-raised);color:var(--text);font:inherit;font-size:var(--fs-lg);font-weight:var(--weight-bold);cursor:pointer}
        .bx-namebtn__t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .bx-namebtn .ti{color:var(--text-secondary);font-size:16px;flex:none}
        .push-bar .push-bar__title--fixed{flex:none}
        .bx-filters{display:flex;gap:6px;overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 calc(-1 * var(--screen-pad)) 12px;padding:2px var(--screen-pad);scrollbar-width:none}
        .bx-filters::-webkit-scrollbar{display:none}
        .bx-chip{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px;border-radius:999px;border:1px solid var(--line-strong);background:var(--surface-raised);color:var(--text-bright);font:inherit;font-size:var(--fs-sm);font-weight:var(--weight-semibold);white-space:nowrap;flex:none;cursor:pointer}
        .bx-chip .ti{font-size:14px}
        .bx-chip--form{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
        .bx-chip--on{padding:0;gap:0;background:var(--accent-tint);border-color:var(--accent-text);color:var(--accent-text);cursor:default}
        .bx-chipb,.bx-chipx{background:none;border:0;color:inherit;font:inherit;height:100%;display:inline-flex;align-items:center;gap:6px;cursor:pointer}
        .bx-chipb{padding:0 4px 0 12px;max-width:180px;overflow:hidden;text-overflow:ellipsis}
        .bx-chipx{padding:0 12px 0 6px}
        .bx-hint{text-align:center;color:var(--text-muted);padding:40px 20px}
        .bx-hint i{font-size:34px;color:var(--text-dim)}
        .bx-hint p{margin-top:12px;font-size:var(--fs-md)}
        .bx-hint__sub{font-size:var(--fs-sm);color:var(--text-dim)}
        .bx-pitch{position:relative;width:100%;max-width:440px;margin:0 auto;aspect-ratio:68/94;border-radius:12px;background:#2A7A48;border:2px solid #23683D;overflow:hidden}
        .bx-lines{position:absolute;inset:0;pointer-events:none}
        .bx-l{position:absolute;display:block;box-sizing:border-box;border:2px solid rgba(255,255,255,.55)}
        .bx-l--out{inset:2.6%}
        .bx-l--half{left:2.6%;right:2.6%;top:50%;height:0;border-width:2px 0 0;transform:translateY(-1px)}
        .bx-l--circle{left:50%;top:50%;width:24%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%)}
        .bx-l--spot{left:50%;top:50%;width:6px;height:6px;border:0;border-radius:50%;background:rgba(255,255,255,.7);transform:translate(-50%,-50%)}
        .bx-l--box{left:50%;top:2.6%;width:56%;height:15%;transform:translateX(-50%);border-top:0}
        .bx-l--six{left:50%;top:2.6%;width:26%;height:5.2%;transform:translateX(-50%);border-top:0}
        .bx-l--pen{left:50%;top:12%;width:5px;height:5px;border:0;border-radius:50%;background:rgba(255,255,255,.7);transform:translate(-50%,-50%)}
        .bx-l--arc{left:50%;top:12%;width:24%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%);clip-path:inset(78% 0 0 0)}
        .bx-l--goal{left:50%;top:0;width:14%;height:2.6%;transform:translateX(-50%);border-bottom:0}
        .bx-b.bx-l--box,.bx-b.bx-l--six{top:auto;bottom:2.6%;border-top:2px solid rgba(255,255,255,.55);border-bottom:0}
        .bx-b.bx-l--pen{top:88%}
        .bx-b.bx-l--arc{top:88%;clip-path:inset(0 0 78% 0)}
        .bx-b.bx-l--goal{top:auto;bottom:0;border-bottom:2px solid rgba(255,255,255,.55);border-top:0}
        .bx-l--cn{width:12px;height:12px}
        .bx-tl{left:2.6%;top:2.6%;border-top:0;border-left:0;border-bottom-right-radius:12px}
        .bx-tr{right:2.6%;top:2.6%;border-top:0;border-right:0;border-bottom-left-radius:12px}
        .bx-bl{left:2.6%;bottom:2.6%;border-bottom:0;border-left:0;border-top-right-radius:12px}
        .bx-br{right:2.6%;bottom:2.6%;border-bottom:0;border-right:0;border-top-left-radius:12px}
        .bx-slot{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:2px;
            background:transparent;border:none;cursor:pointer;font:inherit;width:70px;z-index:1}
        .bx-slotlab{font-size:9px;font-weight:var(--weight-bold);color:rgba(255,255,255,.8);letter-spacing:var(--tracking-caps);text-transform:uppercase}
        .bx-circle{position:relative;width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;
            background:rgba(6,20,12,.5);border:2px dashed rgba(255,255,255,.45);color:#fff;font-size:15px;font-weight:var(--weight-bold);
            line-height:1;font-variant-numeric:tabular-nums}
        .bx-slot--on .bx-circle{border-style:solid;box-shadow:0 1px 4px rgba(0,0,0,.35)}
        .bx-miss{position:absolute;top:-6px;right:-6px;width:18px;height:18px;border-radius:50%;background:var(--gold);color:#1a1406;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;border:2px solid var(--bg)}
        .bx-slotname{max-width:74px;font-size:10px;font-weight:var(--weight-semibold);color:#fff;text-align:center;line-height:1.1;
            white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 2px rgba(0,0,0,.65)}
        .bx-slot--pitch .bx-slotname--empty{display:none}
        .bx-plus{font-size:18px;color:rgba(255,255,255,.65);font-weight:var(--weight-regular)}
        .bx-benchlab{color:var(--text-dim);font-size:var(--fs-xs);text-transform:uppercase;letter-spacing:var(--tracking-caps);margin:16px 2px 8px}
        .bx-bench{display:flex;gap:6px;overflow-x:auto;-webkit-overflow-scrolling:touch;padding:6px 2px;scrollbar-width:none}
        .bx-bench::-webkit-scrollbar{display:none}
        .bx-slot--bench{position:static;transform:none;width:72px;flex:0 0 72px}
        .bx-slot--bench .bx-circle{width:100%;height:40px;border-radius:10px}
        .bx-slot--bench .bx-slotlab{display:none}
        .bx-slot--bench .bx-slotname{max-width:100%;color:var(--text-secondary);text-shadow:none}
        .bx-slot--bench .bx-slotname--empty{color:var(--text-dim)}
        .bx-warn{display:flex;align-items:flex-start;gap:8px;margin-top:12px;padding:10px 12px;border-radius:10px;background:rgba(232,196,104,.1);color:var(--gold);font-size:var(--fs-sm);line-height:1.4}
        .bx-warn .ti{font-size:16px;flex:none;margin-top:1px}
        .bx-srow{width:100%;background:none;border:0;cursor:pointer;text-align:left;gap:10px}
        .bx-cnt{font-size:var(--fs-sm);color:var(--text-faint);font-variant-numeric:tabular-nums}
        .bx-chk{width:16px;display:inline-block}
        .bx-kids{background:rgba(255,255,255,.02);border-radius:8px}
        .bx-kid{padding-left:34px;color:var(--text-bright)}
        .bx-kid--on{background:var(--accent-tint);color:var(--accent-text);font-weight:var(--weight-semibold)}
        .bx-pickhead{font-size:var(--fs-sm);color:var(--text-muted);margin:0 0 10px;line-height:1.5}
        .bx-pickhead b{color:var(--text-bright);font-weight:var(--weight-semibold)}
        .bx-pickcols{display:flex;justify-content:space-between;font-size:10px;letter-spacing:var(--tracking-caps);text-transform:uppercase;color:var(--text-dim);padding:0 12px 2px}
        .bx-picklist{max-height:52vh;overflow-y:auto;display:flex;flex-direction:column;gap:6px;margin:6px 0}
        .bx-pick{display:flex;align-items:center;gap:10px;background:var(--bg);border:1px solid var(--line-strong);border-radius:10px;padding:10px 12px;font:inherit;color:var(--text);cursor:pointer;text-align:left}
        .bx-picktxt{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
        .bx-pick--on{border-color:var(--accent);background:var(--accent-tint,rgba(52,211,153,.12))}
        .bx-pickname{font-weight:var(--weight-semibold)}
        .bx-pickmeta{color:var(--text-muted);font-size:var(--fs-xs);line-height:1.4}
        .bx-clear{width:100%;background:none;border:1px solid var(--line-strong);color:var(--state-bad,#e5484d);border-radius:10px;padding:9px;font:inherit;cursor:pointer;margin-bottom:6px}
        .bx-empty{color:var(--text-dim);text-align:center;padding:20px 8px}
        .bx-xirating{display:flex;align-items:baseline;justify-content:center;gap:8px;margin:0 0 12px;flex-wrap:wrap}
        .bx-xilbl{font-size:var(--fs-xs);text-transform:uppercase;letter-spacing:var(--tracking-caps);color:var(--text-dim)}
        .bx-xival{font-size:var(--fs-xl);font-weight:var(--weight-bold);font-variant-numeric:tabular-nums}
        .bx-xisub{font-size:var(--fs-xs);color:var(--text-muted);font-variant-numeric:tabular-nums}
        .sheet-backdrop.bx-ddback{align-items:flex-start;background:rgba(4,7,11,.5)}
        .sheet.bx-dd{width:calc(100% - 24px);max-width:456px;margin-top:6px;border-radius:14px;padding:0;border:1px solid var(--line-strong);box-shadow:0 14px 40px rgba(0,0,0,.55);max-height:72vh;max-height:72dvh}
        .bx-mnew{display:flex;align-items:center;gap:10px;width:100%;padding:14px;background:none;border:0;font:inherit;font-size:var(--fs-lg);font-weight:var(--weight-bold);color:var(--accent-text);text-align:left;cursor:pointer}
        .bx-mnew:disabled{opacity:.45;cursor:default}
        .bx-mplus{width:28px;height:28px;border-radius:8px;background:var(--accent-tint);display:flex;align-items:center;justify-content:center;flex:none}
        .bx-mfull{margin:0;padding:0 14px 10px;font-size:var(--fs-xs);color:var(--text-muted)}
        .bx-mhead{display:flex;justify-content:space-between;padding:10px 14px 6px;border-top:.5px solid var(--line-strong);font-size:10px;letter-spacing:var(--tracking-caps);text-transform:uppercase;color:var(--text-faint)}
        .bx-mrow{display:flex;align-items:center;gap:6px;padding:8px 8px 8px 14px;border-top:.5px solid var(--line-faint)}
        .bx-mrow--on{background:var(--accent-tint)}
        .bx-mopen{flex:1;min-width:0;display:flex;align-items:center;gap:10px;background:none;border:0;padding:0;font:inherit;color:var(--text);text-align:left;cursor:pointer}
        .bx-mdot{width:8px;height:8px;border-radius:50%;flex:none}
        .bx-mrow--on .bx-mdot{background:var(--accent)}
        .bx-mtxt{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
        .bx-mname{font-size:var(--fs-lg);font-weight:var(--weight-semibold);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .bx-msub{font-size:var(--fs-xs);color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .bx-mib{width:38px;height:38px;border-radius:9px;border:0;background:none;color:var(--text-secondary);display:flex;align-items:center;justify-content:center;flex:none;cursor:pointer;font-size:17px}
        .bx-mib--del{color:var(--state-bad)}
        .bx-msaved{display:flex;align-items:center;gap:6px;padding:10px 14px 12px;border-top:.5px solid var(--line-strong);font-size:var(--fs-xs);color:var(--text-faint)}
        .bx-msaved .ti{color:var(--state-good)}
        .bx-dlgt{margin:0;font-size:var(--fs-xl);font-weight:var(--weight-bold)}
        .bx-dlgh{margin:6px 0 14px;font-size:var(--fs-sm);color:var(--text-muted);line-height:1.45}
        .bx-flabel{display:block;font-size:var(--fs-sm);font-weight:var(--weight-semibold);color:var(--text-secondary);margin:10px 0 6px}
        .bx-input{width:100%;box-sizing:border-box;height:46px;padding:0 12px;border-radius:10px;border:1.5px solid var(--line-strong);background:var(--bg);color:var(--text);font:inherit;font-size:var(--fs-lg);font-weight:var(--weight-semibold);outline:none}
        .bx-input:focus{border-color:var(--accent)}
        .bx-count{font-size:var(--fs-xs);color:var(--text-dim);margin-top:5px;text-align:right}
        .bx-seg{display:flex;gap:8px}
        .bx-segb{flex:1;min-height:52px;padding:8px 10px;border-radius:10px;border:1px solid var(--line-strong);background:var(--bg);color:var(--text-bright);font:inherit;font-size:var(--fs-sm);font-weight:var(--weight-semibold);line-height:1.3;text-align:left;cursor:pointer;min-width:0}
        .bx-segb small{display:block;font-weight:var(--weight-regular);font-size:var(--fs-xs);color:var(--text-muted);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .bx-segb--on{border-color:var(--accent);background:var(--accent-tint);color:var(--text)}
        .bx-dlgbtns{display:flex;gap:10px;margin-top:18px}
        .bx-dlgbtns .btn{flex:1}`;
        const el = document.createElement('style'); el.id = 'bxCSS'; el.textContent = css; document.head.appendChild(el);
    },
};
// no money strip on this screen: the XI's name and its menu sit on the top bar instead (Router.renderShell, barRight)
if (typeof Router !== 'undefined') Router.register('bestxi', { isMain: false, parent: 'clients', title: () => I18n.t('clients.bestXI'), barRight: () => BestXI.headerButton(), render(el) { BestXI.render(el); } });
