// ============================================================
//  Router — tiny hash router + app shell (app-bar / bottom-nav /
//  pushed-screen header) + shared sheet/modal helpers.
//  Screens register with Router.register(name, def) where def is:
//    { isMain: bool, title: string | (params)=>string, render(el, params),
//      parent?: hash | (params)=>hash }   // one level up; where back() goes with nothing stacked
// ============================================================
const Router = {
    NAV: [
        ['leagues', 'ti-trophy', 'Competitions'],
        ['clients', 'ti-users', 'Clients'],
        ['home', 'ti-home', 'Home'],
        ['scouting', 'ti-search', 'Scouting'],
        ['agency', 'ti-briefcase', 'Agency']
    ],
    screens: {},
    current: null,
    lastMain: 'home',
    lastWeekNet: null,   // set by Home.advance() after Sim.advanceWeek(); shown in the persistent header

    // The trail back() walks, kept apart from the browser's own session history. One press undoes
    // one tap, with two exceptions that keep it from replaying everything you clicked through:
    //  - TRANSIENT screens (mail: offers, news) are never kept. Clients, player, offer 1, player,
    //    offer 2, 3, 4, player used to rewind every offer and every return to the player.
    //  - Coming to a screen that is already in the trail cuts the trail back to it, so a loop
    //    (player, his club, the player again) leaves no duplicates behind.
    // Landing on a main tab clears it: main screens are the roots, so no stale breadcrumb from an
    // earlier excursion should resurface later.
    TRANSIENT: ['mail'],
    NAV_STACK_MAX: 30,
    navStack: [],
    _lastHash: null,
    _backNavigating: false,
    _replacing: false,
    _scrollMemory: {},        // hash -> scrollTop of the screen when the user navigated away
    _sheetMemory: {},         // hash -> reopens the sheet a link on that screen was tapped in
    _sheetReopen: null,       // how to reopen the sheet showing now (see sheet())
    _flowReturn: null,        // the screen a pop-up of the week was left from (see _backTo)

    isFreshNav: false,   // true for a genuine navigation, false for Router.refresh() — lets a
                         // screen (e.g. ClientDetail) reset its own local state only when actually
                         // (re-)entered, not on every in-place refresh after an action
    isBackNav: false,    // true when that navigation was a step back: a screen then keeps the tab
                         // it was left on instead of opening on its first one

    register(name, def) { this.screens[name] = def; },

    start() {
        window.addEventListener('hashchange', () => this.route(true));
        this._wireHardwareBack();
        this.route(true);
    },
    // Capacitor's bridge is normally ready before page scripts run, but this costs
    // nothing if it's ready immediately and guards against it not being — without
    // this listener the hardware button falls through to the WebView's own default
    // (history.back()), silently undoing the fix below.
    _wireHardwareBack(triesLeft) {
        triesLeft = triesLeft == null ? 20 : triesLeft;
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
            window.Capacitor.Plugins.App.addListener('backButton', () => this.hardwareBack());
        } else if (triesLeft > 0) {
            setTimeout(() => this._wireHardwareBack(triesLeft - 1), 100);
        }
    },
    parse() {
        const h = (location.hash || '#home').replace(/^#/, '');
        const [name, ...rest] = h.split('/');
        return { name: name || 'home', params: rest.map(s => decodeURIComponent(s)) };
    },
    // build a safe href for a route with an id that may contain spaces/unicode (e.g. club ids)
    // encodeURIComponent leaves ' alone, which ends a JS string early wherever a link sits inside an
    // onclick (a club id like "Collina d'Oro"): encode it too. route() decodes it back. Without an id it
    // is the plain screen (it used to read "#attendfinals/undefined").
    link(name, id) { return id == null ? '#' + name : `#${name}/${encodeURIComponent(id).replace(/'/g, '%27')}`; },
    // `after` runs once the screen is drawn. A new address is only drawn on the hashchange event, a
    // moment later, so whatever should open ON TOP of that screen (a chat) has to wait for it, or the
    // screen is drawn over it.
    go(hash, after) {
        if (location.hash === '#' + hash) { this._afterRoute = null; this.route(true); if (after) after(); return; }
        this._afterRoute = after || null;
        location.hash = hash;
    },
    // Swap the current (often now-dead) screen for another: the one we're leaving is NOT kept, the
    // rest of the trail is. A released scout's card must not come back on a back press; a resolved
    // offer never could (mail is TRANSIENT). It used to wipe the whole trail, so back from the
    // player an offer led to went to Clients instead of the inbox you came from.
    replace(hash) { this._replacing = true; this.go(hash); },
    // One step back along the trail. With nothing stacked (a deep link) it goes to `fallback`, then
    // to this screen's declared parent, then to the last main tab. A mail's Close button passes
    // 'inbox': closing a mail opened from a player's page returns to him, not to the inbox.
    back(fallback) {
        const prev = this.navStack.pop();
        if (prev != null) { this._backTo(prev); return; }
        const up = fallback || this.parentHash();
        if (up != null) { this._backTo(up); return; }
        this._backTo(this.lastMain);
    },
    // Going back onto the screen a pop-up of the week was left from (a link in a chat or a spotlight)
    // brings that pop-up back too, as the "Back to your messages" bar would: the press undoes the tap
    // that left it.
    _backTo(hash) {
        this._backNavigating = true;
        if (hash === this._flowReturn && typeof Home !== 'undefined' && Home._flowStep) {
            this._flowReturn = null;
            this.go(hash, () => Home.resumeFlow());
            return;
        }
        this.go(hash);
    },
    // a pop-up of the week's flow is showing (a chat, or a spotlight/invite modal)
    _flowPopupOpen() {
        if (typeof Home === 'undefined' || !Home._flowStep || typeof document === 'undefined' || !document.getElementById) return false;
        const m = document.getElementById('modalLayer');
        return this.overlayName() === 'dialogue' || !!(m && m.innerHTML);
    },
    // a screen's logical parent: def.parent is either a hash string or (params) => hash
    parentHash() {
        const def = this.screens[this.current];
        if (!def || def.parent == null) return null;
        try {
            const p = typeof def.parent === 'function' ? def.parent(this.parse().params) : def.parent;
            return p || null;
        } catch (e) { return null; }
    },
    // ---- Android hardware back --------------------------------------------------------------
    // Always goes UP one level, and never leaves the game without asking. The ladder:
    //   artwork lightbox -> sheet -> modal -> full-screen overlay -> nav stack -> Home ->
    //   Start screen -> confirm, then quit.
    //
    // The overlays are the part that used to be missing. Nine screens take over #app and run
    // outside the Router shell, so `this.current` still names whatever route is hidden underneath
    // them; back from Settings therefore navigated an invisible screen, or quit outright when that
    // screen happened to be Home. Each overlay now tags its wrapper with data-screen and is closed
    // by its own handler.
    //
    // Each handler does exactly what that screen's own exit control does — never more. Where a
    // screen offers no way out yet (a match still running), the press is swallowed: abandoning it
    // would skip an outcome the player has not seen, and there is still a Skip-to-result button.
    OVERLAY_BACK: {
        settings: () => typeof SettingsScreen !== 'undefined' && SettingsScreen.close(),
        achievements: () => typeof AchievementsScreen !== 'undefined' && AchievementsScreen.back(),
        badges: () => typeof BadgesScreen !== 'undefined' && BadgesScreen.back(),
        store: () => typeof StoreScreen !== 'undefined' && StoreScreen.back(),
        customize: () => typeof CustomizeScreen !== 'undefined' && CustomizeScreen.exit(),
        sandbox: () => typeof Sandbox !== 'undefined' && Sandbox.back(),
        setup: () => typeof StartScreen !== 'undefined' && StartScreen.show(),
        // the chat's own X button: every choice is already banked, so leaving is safe
        dialogue: () => typeof DialogueView !== 'undefined' && DialogueView.leave(),
        // only once the whistle has gone, mirroring the full-time "Leave" button. Mid-match the
        // press does nothing — dropping out there would skip the post-match scene and any bonus
        // that settles in it.
        livesim: () => {
            if (typeof LiveView !== 'undefined' && LiveView.s && LiveView.s.done) LiveView._done();
        },
        start: 'confirmExit',
    },
    // Which full-screen overlay is currently showing, if any.
    overlayName() {
        if (typeof document === 'undefined' || !document.querySelector) return null;
        const el = document.querySelector('#app > [data-screen]');
        return el ? el.getAttribute('data-screen') : null;
    },
    // Dismissable overlays that a few screens append straight to the DOM instead of going through
    // sheet()/modal(). Each is created on open and removed on close, so simply being in the
    // document means it is showing. They sit on top of everything, so back must reach them first.
    TOP_OVERLAYS: ['artLightbox', 'ssOverlay', 'helpOverlay', 'setOverlay', 'cxOverlay'],
    hardwareBack() {
        // 0. Season Wrapped (full screen, part of the week's pop-up flow): back closes it and the flow goes on
        if (typeof SeasonWrapped !== 'undefined' && SeasonWrapped.isOpen()) { SeasonWrapped.close(); return; }
        // 1. topmost loose overlay (artwork lightbox, how-to-play, a Customize dialog) dismisses
        // itself rather than navigating underneath — matching its own tap-outside-to-close.
        for (const id of this.TOP_OVERLAYS) {
            const el = document.getElementById(id);
            if (el) { el.remove(); return; }
        }

        // 2. an open sheet is a picker — closing it is exactly what a backdrop tap does
        const sheet = document.getElementById('sheetLayer');
        if (sheet && sheet.innerHTML) { this.closeSheet(); return; }

        // 3. an open modal: do what tapping its backdrop does rather than just clearing the layer.
        // Several modals drive a flow onward when clicked (the week summary hands off to the
        // spotlight chain), and wiping the layer would strand it half-finished. A modal that asks
        // a question opts out with data-back="close", so back cancels it instead of answering it.
        const inner = document.querySelector && document.querySelector('#modalLayer .modal-card > *');
        if (inner) {
            if (inner.getAttribute && inner.getAttribute('data-back') === 'close') this.closeModal();
            else inner.click();
            return;
        }
        const layer = document.getElementById('modalLayer');
        if (layer && layer.innerHTML) { this.closeModal(); return; }

        // 4. a full-screen overlay closes itself, back to whatever opened it
        const ov = this.overlayName();
        if (ov) {
            const h = this.OVERLAY_BACK[ov];
            if (h === 'confirmExit') { this.confirmExit(); return; }
            if (typeof h === 'function') h();
            return;                      // null or unknown -> swallow, never fall through and quit
        }

        // 5. inside the Router shell: walk the hierarchy, then the main tabs
        const def = this.screens[this.current];
        if (this.navStack.length || (def && !def.isMain)) { this.back(); return; }
        if (this.current !== 'home') { this._backTo('home'); return; }

        // 6. Home is the top of the in-game hierarchy: go out to the Start screen, do NOT quit.
        // Routed through toStart() rather than StartScreen.show() so the save is flushed first,
        // exactly as Settings' own "back to menu" does.
        if (typeof SettingsScreen !== 'undefined' && SettingsScreen.toStart) { SettingsScreen.toStart(); return; }
        if (typeof StartScreen !== 'undefined') { StartScreen.show(); return; }
        this.confirmExit();
    },
    // Only ever reached from the Start screen — the one place with nothing above it to go to.
    confirmExit() {
        this.modal(`<div style="text-align:center" data-back="close">
            <h2 style="margin:0 0 var(--space-3)">${I18n.t('quit.title')}</h2>
            <p style="color:var(--text-secondary);line-height:1.5;margin:0 0 var(--space-5)">${I18n.t('quit.body')}</p>
            <div style="display:flex;gap:var(--space-3)">
                <button class="btn btn--ghost" style="flex:1" onclick="Router.closeModal()">${I18n.t('quit.stay')}</button>
                <button class="btn btn--primary" style="flex:1" onclick="Router.exitApp()">${I18n.t('quit.leave')}</button>
            </div></div>`);
    },
    exitApp() {
        this.closeModal();
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) window.Capacitor.Plugins.App.exitApp();
    },
    refresh() { this.route(false); },

    route(isNav) {
        const { name, params } = this.parse();
        const def = this.screens[name];
        if (!def) { this.go('home'); return; }
        let restoreScroll = null, reopenSheet = null;
        const wasBack = !!(isNav && this._backNavigating);
        if (isNav) {
            const newHash = location.hash.replace(/^#/, '');
            // remember how far the screen we're leaving was scrolled, so backing into it
            // later (back arrow / hardware back) lands exactly where the user left off -
            // e.g. cup view -> club -> back should not jump to the top of the bracket
            if (this._lastHash != null && this._lastHash !== newHash) {
                const leaving = this._lastHash;
                const scr = document.querySelector('.screen');
                if (scr) {
                    if (Object.keys(this._scrollMemory).length > 50) this._scrollMemory = {};
                    this._scrollMemory[leaving] = scr.scrollTop;
                }
                if (!wasBack) {
                    // left through a link in a sheet (a match's sheet): it comes back with the screen
                    const sh = document.getElementById('sheetLayer');
                    if (this._sheetReopen && sh && sh.innerHTML) this._sheetMemory[leaving] = this._sheetReopen;
                    else delete this._sheetMemory[leaving];
                    // left through a link in one of the week's pop-ups: back brings the pop-up back
                    if (this._flowPopupOpen()) this._flowReturn = leaving;
                    if (!this._replacing && !this.TRANSIENT.includes(String(leaving).split('/')[0])) {
                        this.navStack.push(leaving);
                        if (this.navStack.length > this.NAV_STACK_MAX) this.navStack.shift();
                    }
                }
            }
            // a screen already in the trail: cut the trail back to it (no loops, no duplicates)
            const at = this.navStack.indexOf(newHash);
            if (at >= 0) this.navStack.length = at;
            if (wasBack && this._scrollMemory[newHash] != null) restoreScroll = this._scrollMemory[newHash];
            if (wasBack) { reopenSheet = this._sheetMemory[newHash] || null; delete this._sheetMemory[newHash]; }
            this._backNavigating = false;
            this._replacing = false;
            this._lastHash = newHash;
        }
        this.isFreshNav = !!isNav;
        this.isBackNav = wasBack;
        if (def.isMain) { this.lastMain = name; this.navStack.length = 0; this._sheetMemory = {}; }
        this.current = name;
        this.closeSheet(); this.closeModal();
        // renderShell() tears down and rebuilds the whole .screen subtree on every call,
        // including a plain in-place refresh (toggling a row, submitting an action) - a
        // freshly created element always starts at scrollTop 0, which reads as an
        // unwanted jump back to the top. Only a genuine navigation should land at the
        // top of the (new) screen; a refresh should leave the reader exactly where they were.
        const oldScreen = !isNav && document.querySelector('.screen');
        const prevScroll = oldScreen ? oldScreen.scrollTop : 0;
        this.renderShell(name, def, params);
        if (isNav) {
            if (restoreScroll != null) {
                const newScreen = document.querySelector('.screen');
                if (newScreen) newScreen.scrollTop = restoreScroll;
            } else {
                window.scrollTo(0, 0);
            }
            if (reopenSheet) { try { reopenSheet(); } catch (e) { /* the sheet's data is gone: stay on the screen */ } }
        } else {
            const newScreen = document.querySelector('.screen');
            if (newScreen) newScreen.scrollTop = prevScroll;
        }
        if (typeof Tips !== 'undefined') Tips.onRoute(!!isNav);   // a one-time hint for this screen (ui/js/tips.js)
        if (isNav && this._afterRoute) { const after = this._afterRoute; this._afterRoute = null; after(); }   // see go()
    },

    title(def, params) { return typeof def.title === 'function' ? def.title(params) : def.title; },

    inboxButton() {
        const unread = (typeof GameState !== 'undefined' && GameState.unreadCount) ? GameState.unreadCount() : 0;
        return `<a class="icon-btn" href="#inbox" aria-label="${I18n.t('common.inbox')}"><i class="ti ti-inbox" style="font-size:18px"></i>${unread ? `<span class="badge">${unread > 99 ? '99+' : unread}</span>` : ''}</a>`;
    },
    // the gear opens Settings (which now holds the how-to that used to live on this '?'). Inline SVG so
    // it needs no new glyph in the trimmed self-hosted icon font.
    settingsButton() {
        return `<a class="icon-btn" href="#" onclick="event.preventDefault();SettingsScreen.show('game')" aria-label="${I18n.t('common.settings')}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg></a>`;
    },
    navHTML(active) {
        return `<nav class="bottom-nav">${this.NAV.map(([id, icon, label]) =>
            `<a class="nav-item ${active === id ? 'is-active' : ''}" href="#${id}"><i class="ti ${icon}" style="font-size:var(--nav-icon)"></i><span>${I18n.t('nav.' + id)}</span></a>`).join('')}</nav>`;
    },

    // persistent Balance / this-week ± / Reputation strip — sits in the top bar itself, between the
    // page title and the inbox icon, on every screen, since you need to see both while buying things
    // (upgrades, scouts, gifts…) wherever you are in the app
    // opts.noNet: leave out the week's ± (the player card shows the season there instead)
    financeStrip(opts) {
        const ag = (typeof GameState !== 'undefined') ? GameState.agency : null;
        if (!ag) return '';
        const net = this.lastWeekNet;
        const netColor = net == null ? 'var(--text-faint)' : net >= 0 ? 'var(--state-good)' : 'var(--state-bad)';
        const netText = net == null ? '—' : (net >= 0 ? '+' : '−') + UI.cur() + UI.abbr(Math.abs(net));
        return `<a class="hdr-finance" href="#finance" aria-label="${I18n.t('common.finances')}">
            <span class="hf-item"><i class="ti ti-wallet"></i>${UI.eabbr(ag.balance)}</span>
            ${opts && opts.noNet ? '' : `<span class="hf-item" style="color:${netColor}"><i class="ti ${net == null || net >= 0 ? 'ti-trending-up' : 'ti-trending-down'}"></i>${netText}</span>`}
            <span class="hf-item"><i class="ti ti-award"></i>${Math.round(ag.reputation)}</span>
        </a>`;
    },

    renderShell(name, def, params) {
        const app = document.getElementById('app');
        let chrome;
        if (def.isMain) {
            // show the tab's own bottom-nav symbol as the header, instead of the screen-name text
            const nav = this.NAV.find(n => n[0] === name);
            const titleHTML = nav ? `<i class="ti ${nav[1]}" style="font-size:26px"></i>` : this.title(def, params);
            chrome = `<div class="app-bar"><span class="app-bar__title app-bar__title--shrink">${titleHTML}</span>${this.settingsButton()}${this.financeStrip()}${this.inboxButton()}</div>`;
        } else if (def.seasonBar) {
            // the player card: its name is right below, so the bar shows the season ("37/38") instead, and no week ±
            chrome = `<div class="push-bar"><button class="push-bar__back" onclick="Router.back()" aria-label="${I18n.t('common.back')}"><i class="ti ti-chevron-left" style="font-size:24px"></i></button><span class="push-bar__title push-bar__season">${GameState.seasonLabel()}</span>${this.settingsButton()}${this.financeStrip({ noNet: true })}${this.inboxButton()}</div>`;
        } else if (def.barRight) {
            // a screen with its own control on the top bar (the Best XI's name and menu): no money strip
            // and no gear there, since nothing on it costs money, just back, title, its control and the inbox
            chrome = `<div class="push-bar"><button class="push-bar__back" onclick="Router.back()" aria-label="${I18n.t('common.back')}"><i class="ti ti-chevron-left" style="font-size:24px"></i></button><span class="push-bar__title" style="flex:none">${this.title(def, params)}</span>${def.barRight(params)}${this.inboxButton()}</div>`;
        } else {
            chrome = `<div class="push-bar"><button class="push-bar__back" onclick="Router.back()" aria-label="${I18n.t('common.back')}"><i class="ti ti-chevron-left" style="font-size:24px"></i></button><span class="push-bar__title">${this.title(def, params)}</span>${this.settingsButton()}${this.financeStrip()}${this.inboxButton()}</div>`;
        }
        // while the week's pop-ups are unfinished (you stepped out to look at someone), a bar leads back to them
        const flowBar = (typeof Home !== 'undefined' && Home._flowStep) ? `<button class="flow-return${def.isMain ? ' flow-return--nav' : ''}" onclick="Home.resumeFlow()"><i class="ti ti-message-circle"></i>${I18n.t('home.flowReturn')}</button>` : '';
        app.innerHTML = `<div class="screen ${def.isMain ? '' : 'screen--push'}">${chrome}<div id="screenBody"></div></div>${def.isMain ? this.navHTML(name) : ''}${flowBar}<div id="sheetLayer"></div><div id="modalLayer"></div>`;
        def.render(document.getElementById('screenBody'), params || []);
    },

    // ---- generic action-result banner: screens include <div id="actionResult"></div>.
    // A sheet/modal can overlay a screen that also has one, so look there first when open.
    result(msg, cls) {
        const sheet = document.getElementById('sheetLayer'), modal = document.getElementById('modalLayer');
        const scope = (sheet && sheet.innerHTML) ? sheet : (modal && modal.innerHTML) ? modal : document;
        const el = scope.querySelector ? scope.querySelector('#actionResult') : document.getElementById('actionResult');
        if (el) el.innerHTML = `<div class="result ${cls}">${msg}</div>`;
    },

    // ---- bottom sheet (quick pickers / confirmations) ----
    // Nine screens (Settings, Store, Live-sim, Customize, Sandbox, Setup, Start, Achievements,
    // Dialogue) own #app and replace its whole contents, which deletes the layers renderShell put
    // there. So find the layer or CREATE it — a missing layer used to make sheet()/modal() return
    // silently, and a tap that opens nothing at all looks exactly like a dead button.
    _layer(id) {
        let layer = document.getElementById(id);
        if (layer) return layer;
        const host = document.getElementById('app') || document.body;
        if (!host || !document.createElement) return null;
        layer = document.createElement('div');
        layer.id = id;
        host.appendChild(layer);
        return layer;
    },
    // `reopen` (optional) draws the same sheet again: given, a link tapped inside it brings the sheet
    // back when the player comes back to this screen (see route()).
    sheet(html, reopen) {
        const layer = this._layer('sheetLayer'); if (!layer) return;
        layer.innerHTML = `<div class="sheet-backdrop" onclick="if(event.target===this)Router.closeSheet()"><div class="sheet">${html}</div></div>`;
        this._sheetReopen = typeof reopen === 'function' ? reopen : null;
    },
    closeSheet() { const layer = document.getElementById('sheetLayer'); if (layer) layer.innerHTML = ''; this._sheetReopen = null; },
    // for a link inside a sheet: a link to another screen leaves it open, so route() can remember it;
    // a link to the screen already showing changes no address, so it just closes the sheet
    leaveSheet(a) {
        const href = a && a.getAttribute ? a.getAttribute('href') : null;
        if (!href || href === (location.hash || '#home')) this.closeSheet();
    },

    // ---- centred modal (used for the week summary + simple confirms) ----
    // Tapping the backdrop (the dead space around the card) forwards the tap to the
    // card's own root element, so "tap anywhere to continue" also covers that space
    // instead of only the card itself — same intent as the sheet's tap-to-close, but
    // routed through whatever action the card's content already wires up (continue,
    // next spotlight, etc.) rather than a hardcoded close.
    modal(html) {
        const layer = this._layer('modalLayer'); if (!layer) return;
        layer.innerHTML = `<div class="modal-backdrop" onclick="Router._tapModalBackdrop(event)"><div class="modal-card">${html}</div></div>`;
    },
    _tapModalBackdrop(event) {
        if (event.target !== event.currentTarget) return;
        const inner = event.currentTarget.querySelector('.modal-card > *');
        if (inner) inner.click(); else Router.closeModal();
    },
    closeModal() { const layer = document.getElementById('modalLayer'); if (layer) layer.innerHTML = ''; }
};
