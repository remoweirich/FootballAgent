// ============================================================
//  Tips — one-time hints in the player's own game.
//
//  The first-run walkthrough only teaches the core loop (find, sign, loan). What it used to explain
//  on top waits here until it matters: the first time the player reaches a screen, a small card at
//  the bottom says what is worth knowing, once per device (one Prefs flag per tip).
//
//  Router.route calls onRoute() after every render. The card lives inside #app and below the sheet
//  and modal layers, so it disappears with its screen and can never cover a pop-up.
// ============================================================
const Tips = {
    // The first one that fits is shown, so the more specific tip comes first.
    LIST: [
        { id: 'injuries', when: c => c.name === 'client' && c.mine && c.tab === 'injuries' && c.injured },
        { id: 'client', when: c => c.name === 'client' && c.mine && (c.tab === 'overview' || c.tab === 'morale') },
        { id: 'clients', when: c => c.name === 'clients' && c.count >= 1 },
        { id: 'filters', when: c => c.name === 'clients' && c.count >= 8 },
    ],
    _cur: null,      // the tip on this screen right now
    _quiet: null,    // the place where one was just put away: no second one until he comes back

    key(id) { return 'tip.' + id; },         // the Prefs flag and the text key
    seen(id) { return Prefs.get(this.key(id), false) === true; },
    // Settings > Show tips again
    reset() { this.LIST.forEach(t => Prefs.set(this.key(t.id), false)); this._cur = null; this._quiet = null; },

    onRoute(isNav) {
        this._remove();
        if (isNav) { this._cur = null; this._quiet = null; }
        if (this._blocked()) { this._cur = null; return; }
        const c = this._context();
        const cur = this.LIST.find(t => t.id === this._cur);
        if (cur && cur.when(c)) { this._draw(cur); return; }     // a refresh of the same screen keeps it
        this._cur = null;
        if (this._quiet === c.place) return;
        const t = this.LIST.find(x => !this.seen(x.id) && x.when(c));
        if (!t) return;
        Prefs.set(this.key(t.id), true);
        this._cur = t.id;
        this._draw(t);
    },
    dismiss() {
        this._cur = null;
        this._quiet = this._context().place;
        this._remove();
    },

    // Not while the tour (or its demo world) is up, the week's pop-ups are unfinished, or anything
    // lies over the screen. The tip is not used up then: it comes the next time.
    _blocked() {
        if (typeof GameState === 'undefined' || !GameState.agency || GameState.demoMode) return true;
        if (typeof Walkthrough !== 'undefined' && Walkthrough._active) return true;
        if (typeof Home !== 'undefined' && Home._flowStep) return true;
        if (Router.overlayName && Router.overlayName()) return true;
        if ((Router.TOP_OVERLAYS || []).some(id => document.getElementById(id))) return true;
        return ['sheetLayer', 'modalLayer'].some(id => { const l = document.getElementById(id); return !!(l && l.innerHTML); });
    },
    _context() {
        const { name, params } = Router.parse();
        const c = { name, tab: '', mine: false, injured: false, count: Agency.clients().length };
        if (name === 'client') {
            const p = GameState.getPlayer(params[0]);
            c.mine = !!(p && p.agentId === 'me' && !p.archived);
            c.injured = !!(p && p.injury);
            c.tab = typeof ClientDetail !== 'undefined' ? ClientDetail.ctx(params[0]).tab : '';
        }
        c.place = name + '/' + (params[0] || '') + '/' + c.tab;
        return c;
    },
    // real labels, so a tip can never name a button that does not exist
    vars() { return { btnCheckIn: I18n.t('cd.checkIn'), tabMorale: I18n.t('cd.tab.morale') }; },

    _remove() { const el = document.getElementById('tipCard'); if (el) el.remove(); },
    _draw(t) {
        const app = document.getElementById('app'); if (!app) return;
        const def = Router.screens[Router.current];
        const el = document.createElement('div');
        el.id = 'tipCard';
        el.className = 'tip-card' + (def && def.isMain ? ' tip-card--nav' : '');
        el.innerHTML = `<i class="ti ti-info-circle tip-card__ico"></i><div class="tip-card__text">${I18n.t(this.key(t.id), this.vars())}</div>
            <button class="tip-card__x" onclick="Tips.dismiss()" aria-label="${I18n.t('common.close')}"><i class="ti ti-x"></i></button>`;
        app.appendChild(el);
    },
};

if (typeof module !== 'undefined' && module.exports) module.exports = Tips;
