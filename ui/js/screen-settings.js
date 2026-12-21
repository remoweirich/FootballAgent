// ============================================================
//  Settings — reachable from the top-bar gear in-game, and from
//  the Start screen. A full-screen takeover. Holds the how-to
//  (migrated off the old '?'), Save game, Back to start, the
//  legal text, and placeholders for features still to come.
// ============================================================
const SettingsScreen = {
    _from: 'game',   // 'game' → Close returns to the current screen; 'start' → back to the start menu

    show(from) {
        this._from = from || 'game';
        this._injectCSS();
        const soon = `<span class="set-soon">${I18n.t('common.comingSoon')}</span>`;
        const achRight = (typeof Achievements !== 'undefined')
            ? (() => { const cc = Achievements.counts(); return cc.claimable ? `<span class="set-badge">${cc.claimable}</span>` : `<i class="ti ti-chevron-right" style="margin-left:auto;color:var(--text-dim)"></i>`; })()
            : soon;
        // some glyphs aren't in the trimmed icon font — use inline SVG for those (sun/music/volume)
        const ic = cls => `<i class="ti ${cls} set-row__ico"></i>`;
        const svg = d => `<svg class="set-row__ico set-row__svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
        const SUN = svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
        const MUSIC = svg('<circle cx="6.5" cy="18" r="2.5"/><circle cx="18" cy="16" r="2.5"/><path d="M9 18V6l11-2v12"/>');
        const VOL = svg('<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>');
        // ti-route / ti-shopping-bag / ti-photo / ti-text-caption / ti-coin are all absent from the
        // trimmed font too, so these rows were rendering with no symbol at all.
        const REPLAY = svg('<path d="M4 12a8 8 0 1 0 2.3-5.7"/><path d="M4 4v4h4"/>');
        const STORE = svg('<path d="M4 8h16l-1.2 11.1a2 2 0 0 1-2 1.9H7.2a2 2 0 0 1-2-1.9Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>');
        const PHOTO = svg('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="m4 17 5-4 4 3 3-2 4 3"/>');
        const NAMES = svg('<path d="M4 6h16M4 12h10M4 18h7"/><path d="M15.5 18.5 18 16l2.5 2.5"/>');
        const COINS = svg('<path d="M12 3v18"/><path d="M16.5 7.5c0-1.7-2-2.5-4.5-2.5S7.5 5.9 7.5 7.8 9.6 10.3 12 10.9s4.5 1.2 4.5 3.1S14.5 17 12 17s-4.5-.8-4.5-2.5"/>');
        const VOLX = svg('<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M22 9l-6 6M16 9l6 6"/>');
        // Music / SFX rows: a mute toggle + a compact 0–100 volume slider, backed by Sound.
        const aRow = (ch, iconHTML, label) => {
            // the fallback can't read Sound at all: `Sound && …` THROWS on an undeclared global
            // (only typeof is safe), so with audio.js missing this whole screen used to blow up
            const v = (typeof Sound !== 'undefined') ? Sound.vol(ch) : 70;
            const m = (typeof Sound !== 'undefined') ? Sound.muted(ch) : false;
            return `<div class="set-row set-row--static">${iconHTML}<span class="set-row__label">${label}</span>
                <button class="set-iconbtn${m ? ' is-off' : ''}" onclick="SettingsScreen.toggleMute('${ch}')" aria-label="${I18n.t('settings.mute')}">${m ? VOLX : VOL}</button>
                <input class="set-range" type="range" min="0" max="100" value="${v}" ${m ? 'disabled' : ''} oninput="SettingsScreen.setVol('${ch}',this.value)"></div>`;
        };
        const row = (iconHTML, label, right, onclick, dim) =>
            `<button class="set-row${dim ? ' set-row--dim' : ''}" ${onclick ? `onclick="${onclick}"` : 'disabled'}>
                ${iconHTML}<span class="set-row__label">${label}</span>${right || ''}</button>`;
        // Theme picker (System / Dark / Light) — a static row holding a segmented control.
        const tMode = (typeof Theme !== 'undefined') ? Theme.get() : 'dark';
        const tModes = (typeof Theme !== 'undefined') ? Theme.MODES : ['system', 'dark', 'light'];
        const tKey = { system: 'settings.themeSystem', dark: 'settings.themeDark', light: 'settings.themeLight' };
        const themeRow = `<div class="set-row set-row--static">${SUN}<span class="set-row__label">${I18n.t('settings.theme')}</span>
            <div class="set-seg">${tModes.map(m => `<button class="set-seg__btn${tMode === m ? ' is-on' : ''}" onclick="SettingsScreen.setTheme('${m}')">${I18n.t(tKey[m])}</button>`).join('')}</div></div>`;
        // Language picker — a row that opens a sheet. It used to be one segment per locale, but a
        // segmented control stops fitting past three languages, and there are four now.
        const langs = (typeof I18n !== 'undefined') ? I18n.available() : [{ code: 'en', name: 'English' }];
        const curLang = (typeof I18n !== 'undefined') ? I18n.locale : 'en';
        const curLangName = (langs.find(l => l.code === curLang) || langs[0] || {}).name || 'English';
        const WORLD = `<i class="ti ti-world set-row__ico"></i>`;
        const langRow = row(WORLD, I18n.t('settings.language'),
            `<span class="set-val">${UI.esc(curLangName)}</span><i class="ti ti-chevron-right" style="font-size:var(--fs-lg);color:var(--text-faint)"></i>`,
            'SettingsScreen.pickLang()');
        // Currency picker — EUR is the baseline; GBP/CHF are converted for display
        const curCode = (typeof Currency !== 'undefined') ? Currency.get() : 'EUR';
        const curCodes = (typeof Currency !== 'undefined') ? Currency.CODES : ['EUR'];
        const COIN = COINS;
        const currencyRow = `<div class="set-row set-row--static">${COIN}<span class="set-row__label">${I18n.t('settings.currency')}</span>
            <div class="set-seg">${curCodes.map(c => `<button class="set-seg__btn${curCode === c ? ' is-on' : ''}" onclick="SettingsScreen.setCurrency('${c}')">${c}</button>`).join('')}</div></div>`;
        // MUSIC DISABLED for now — the per-track list is hidden. Restore the block below to re-enable.
        const trackGroup = '';
        /* const tracks = (typeof Sound !== 'undefined') ? Sound.allTracks() : [];
        const trackGroup = tracks.length ? `<div class="set-heading" style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <span>${I18n.t('settings.musicTracks')}</span>
            <button class="gbtn" onclick="SettingsScreen.skipTrack()"><i class="ti ti-player-track-next"></i>${I18n.t('settings.skipTrack')}</button></div>
            <div class="set-group">${tracks.map(tk => {
                const on = Sound.trackEnabled(tk.file);
                const enc = encodeURIComponent(tk.file);
                return `<div class="set-row" style="cursor:pointer" onclick="SettingsScreen.playTrack('${enc}')">
                    <i class="ti ti-player-play set-row__ico"></i><span class="set-row__label">${UI.esc(tk.name)}</span>
                    <span class="set-check${on ? ' is-on' : ''}" onclick="event.stopPropagation();SettingsScreen.toggleTrack('${enc}')"></span></div>`;
            }).join('')}</div>` : ''; */
        // mid-save logo import is only meaningful when a game is running
        const inGame = typeof GameState !== 'undefined' && GameState.players && GameState.players.length > 0;
        const M = (typeof Monetization !== 'undefined') ? Monetization : null;
        const logoRow = inGame ? row(PHOTO, I18n.t('settings.importLogos'), '', 'SettingsScreen.importLogos()') : '';
        const nameRow = inGame ? row(NAMES, I18n.t('settings.importNames'), '', 'SettingsScreen.importNames()') : '';
        const genericRow = inGame ? row(NAMES, I18n.t('settings.removeImports'), '', 'SettingsScreen.removeImports()') : '';
        // Enhanced Insights: an on/off toggle, shown only once the entitlement is owned
        const insightsRow = (M && M.owns('insights'))
            ? `<div class="set-row set-row--static">${ic('ti-eye')}<span class="set-row__label">${I18n.t('settings.insights')}</span>
                <span class="set-check${M.insightsOn() ? ' is-on' : ''}" onclick="SettingsScreen.toggleInsights()"></span></div>`
            : '';
        // Full Sandbox editor: in-game only, once owned
        const sandboxRow = (inGame && M && M.owns('sandbox')) ? row(ic('ti-tools'), I18n.t('settings.sandbox'), '', 'SettingsScreen.openSandbox()') : '';
        document.getElementById('app').innerHTML = `<div class="set-wrap" data-screen="settings">
            <div class="set-bar">
                <button class="set-close" onclick="SettingsScreen.close()" aria-label="Close"><i class="ti ti-chevron-left" style="font-size:24px"></i></button>
                <span class="set-title">${I18n.t('common.settings')}</span>
            </div>
            <div class="set-body">
                <div class="set-group">
                    ${row(ic('ti-info-circle'), I18n.t('common.howToPlay'), '', 'SettingsScreen.help()')}
                    ${inGame ? row(REPLAY, I18n.t('settings.walkthrough'), '', 'SettingsScreen.walkthrough()') : ''}
                    ${inGame && typeof Tips !== 'undefined' ? row(ic('ti-help'), I18n.t('settings.tipsAgain'), '', 'SettingsScreen.tipsAgain()') : ''}
                    ${row(ic('ti-file-text'), I18n.t('settings.saveGame'), '', 'SettingsScreen.saveGame()')}
                    ${row(ic('ti-home'), I18n.t('settings.backToStart'), '', 'SettingsScreen.toStart()')}
                </div>

                <div class="set-heading">${I18n.t('settings.groupGame')}</div>
                <div class="set-group">
                    ${row(STORE, I18n.t('store.title'), '', 'SettingsScreen.openStore()')}
                    ${row(ic('ti-trophy'), I18n.t('settings.achievements'), achRight, 'SettingsScreen.openAchievements()')}
                    ${insightsRow}
                    ${sandboxRow}
                    ${nameRow}
                    ${logoRow}
                    ${genericRow}
                    ${langRow}
                    ${currencyRow}
                </div>

                <div class="set-heading">${I18n.t('settings.groupAppearance')}</div>
                <div class="set-group">
                    ${themeRow}
                    ${/* MUSIC DISABLED for now — restore aRow('music', MUSIC, I18n.t('settings.music')) to re-enable */ ''}
                    ${aRow('sfx', VOL, I18n.t('settings.sfx'))}
                </div>

                ${trackGroup}

                <div class="set-heading">${I18n.t('settings.groupAbout')}</div>
                <div class="set-group">
                    ${row(ic('ti-star'), I18n.t('settings.rateApp'), '', 'SettingsScreen.rateApp()')}
                    ${row(ic('ti-mail'), I18n.t('settings.feedback'), '', 'SettingsScreen.feedback()')}
                    ${row(ic('ti-brand-reddit'), I18n.t('settings.reddit'), '', 'SettingsScreen.reddit()')}
                    ${row(MUSIC, I18n.t('settings.credits'), '', "SettingsScreen.credits()")}
                    ${row(ic('ti-license'), I18n.t('settings.copyright'), '', "SettingsScreen.legal('copyright')")}
                    ${row(ic('ti-lock'), I18n.t('settings.privacy'), '', "SettingsScreen.legal('privacy')")}
                </div>
                <p class="set-ver">${I18n.t('settings.version')}</p>
            </div>
        </div>`;
    },

    close() {
        if (this._from === 'start') { if (typeof StartScreen !== 'undefined') StartScreen.show(); return; }
        if (typeof Router !== 'undefined' && Router.refresh) Router.refresh();   // back to the screen we came from
    },
    toStart() {
        // the game autosaves continuously, so leaving to the menu is always safe
        if (typeof GameState !== 'undefined' && GameState.save) GameState.save();
        if (typeof StartScreen !== 'undefined') StartScreen.show();
    },
    help() { if (typeof Setup !== 'undefined' && Setup.openHelpOverlay) Setup.openHelpOverlay(); },
    openAchievements() { if (typeof AchievementsScreen !== 'undefined') AchievementsScreen.show(this._from); },
    importLogos() { if (typeof CustomizeScreen !== 'undefined' && CustomizeScreen.importLogosLive) CustomizeScreen.importLogosLive(); },
    importNames() { if (typeof CustomizeScreen !== 'undefined' && CustomizeScreen.importNamesLive) CustomizeScreen.importNamesLive(); },
    // back to the game's own generic names and crests in this save (GameState.clearImportedIdentity), then
    // reload it so the world is rebuilt without them
    removeImports() {
        this._overlay(I18n.t('settings.removeImports'), `<p class="set-note">${I18n.t('settings.removeImportsBody')}</p>
            <button class="btn btn--primary" style="width:100%;margin-top:12px" onclick="SettingsScreen._doRemoveImports()">${I18n.t('settings.removeImportsBtn')}</button>`);
    },
    async _doRemoveImports() {
        this._closeOverlay();
        if (typeof GameState === 'undefined' || GameState.demoMode) return;
        GameState.clearImportedIdentity();
        if (GameState.markUnsaved) GameState.markUnsaved();   // no longer the game that is in its slot
        try { Storage.saveGame(GameState._snapshot()); await Storage.flush(); } catch (e) { console.warn('Save failed', e); return; }   // on disk before the reload reads it
        if (typeof Clubs !== 'undefined' && Clubs.init) Clubs.init();   // a clean generic world; the reload re-applies the save on top
        await GameState.init();
        if (typeof Main !== 'undefined' && Main.afterLoad) Main.afterLoad();
    },
    toggleInsights() { if (typeof Monetization !== 'undefined') { Monetization.setInsights(!Monetization.insightsOn()); this._reshow(); } },
    // The in-game editor is switched on per save, once: the first time, a warning says the save stops
    // counting towards the all-time badges (js/badges.js). What it earned before stays.
    openSandbox() {
        if (typeof Sandbox === 'undefined') return;
        if (typeof GameState === 'undefined' || GameState.editorUsed || GameState.demoMode || typeof Badges === 'undefined') { Sandbox.show(); return; }
        this._overlay(I18n.t('settings.editorWarnTitle'), `<p class="set-note">${I18n.t('settings.editorWarnBody')}</p>
            <button class="btn btn--primary" style="width:100%;margin-top:12px" onclick="SettingsScreen._enableEditor()">${I18n.t('settings.editorWarnBtn')}</button>`);
    },
    _enableEditor() {
        this._closeOverlay();
        Badges.useEditor();
        GameState.save();
        Sandbox.show();
    },
    openStore() { if (typeof StoreScreen !== 'undefined') StoreScreen.show('game'); },
    // re-render in place, keeping the scroll position (toggles live deep in the list — a full
    // show() would otherwise snap the page back to the top on every tap)
    _reshow() {
        const body = document.querySelector('.set-body');
        const y = body ? body.scrollTop : 0;
        this.show(this._from);
        const nb = document.querySelector('.set-body');
        if (nb) nb.scrollTop = y;
    },
    setTheme(mode) { if (typeof Theme !== 'undefined') Theme.set(mode); this._reshow(); },
    // One row per registered locale, current one ticked. All four packs are already in memory
    // (they load as plain <script> data, ~265 KB each), so switching is instant — nothing is fetched.
    pickLang() {
        const langs = (typeof I18n !== 'undefined') ? I18n.available() : [{ code: 'en', name: 'English' }];
        const cur = (typeof I18n !== 'undefined') ? I18n.locale : 'en';
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('settings.language')}</div>
            <div>${langs.map(l => `<button class="list-row" style="width:100%;background:none;border:0;cursor:pointer;text-align:left" onclick="SettingsScreen.setLang('${l.code}')">
                <span style="flex:1;color:var(--text)">${UI.esc(l.name)}</span>
                ${cur === l.code ? `<i class="ti ti-check" style="color:var(--accent)"></i>` : ''}</button>`).join('')}</div>
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.close')}</button>`);
    },
    setLang(code) {
        if (typeof I18n !== 'undefined') I18n.set(code);
        if (typeof Router !== 'undefined' && Router.closeSheet) Router.closeSheet();
        this._reshow();
    },
    setCurrency(code) { if (typeof Currency !== 'undefined') Currency.set(code); this._reshow(); },
    setVol(ch, v) { if (typeof Sound !== 'undefined') Sound.setVol(ch, v); },
    toggleMute(ch) { if (typeof Sound !== 'undefined') Sound.toggleMuted(ch); this._reshow(); },
    toggleTrack(fileEnc) {
        const file = decodeURIComponent(fileEnc);
        if (typeof Sound !== 'undefined') Sound.setTrackEnabled(file, !Sound.trackEnabled(file));
        this._reshow();
    },
    playTrack(fileEnc) { if (typeof Sound !== 'undefined') Sound.playTrack(decodeURIComponent(fileEnc)); this._reshow(); },
    skipTrack() { if (typeof Sound !== 'undefined') Sound.skip(); },

    // Name the current game. The multi-slot backend isn't in yet; for now this labels the running
    // autosave (the name rides along in the save) so the future Load screen has something to show.
    async saveGame() {
        const slots = (typeof GameState !== 'undefined' && GameState.listNamedSaves) ? await GameState.listNamedSaves() : [];
        const max = (typeof Storage !== 'undefined' && Storage.MAX_SLOTS) || 5;
        const cur = (typeof GameState !== 'undefined' && GameState.saveName) ? GameState.saveName : '';
        const chips = slots.length
            ? `<div class="set-chips">${slots.slice().sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)).map(s => `<button class="set-chip" onclick="SettingsScreen._useName(this)">${UI.esc(s.name)}</button>`).join('')}</div>`
            : '';
        this._overlay(I18n.t('settings.saveGame'), `
            <p class="set-note">${I18n.t('settings.saveNote', { max, used: slots.length })}</p>
            ${chips}
            <input id="setSaveName" class="text-input" type="text" maxlength="32" placeholder="${I18n.t('start.savePlaceholder')}" value="${UI.esc(cur)}" style="margin-top:10px">
            <button class="btn btn--primary" style="width:100%;margin-top:12px" onclick="SettingsScreen._doSave()">${I18n.t('common.save')}</button>
            <div class="set-note" style="margin-top:16px">${I18n.t('settings.exportNote')}</div>
            <button class="btn btn--ghost" style="width:100%;margin-top:8px" onclick="SettingsScreen.exportSave()"><i class="ti ti-download"></i>${I18n.t('settings.exportSave')}</button>
            <div id="setExportMsg"></div>`);
        setTimeout(() => { const el = document.getElementById('setSaveName'); if (el) el.focus(); }, 30);
    },

    // Write the running career out as a .fam file and hand it to the share sheet.
    async exportSave() {
        const msg = document.getElementById('setExportMsg');
        const say = (t, cls) => { if (msg) msg.innerHTML = `<div class="result ${cls || 'info'}" style="margin-top:10px">${t}</div>`; };
        if (typeof SaveFile === 'undefined' || typeof GameState === 'undefined') { say(I18n.t('settings.exportFailed'), 'bad'); return; }
        say(I18n.t('settings.exporting'));
        try {
            // flush first: the autosave is debounced, so the newest week may not be written yet
            if (typeof Storage !== 'undefined' && Storage.flush) await Storage.flush();
            const res = await SaveFile.pack(GameState._snapshot(), {
                app: (I18n.t('settings.version').match(/v[\d.]+/) || [null])[0],
                season: GameState.seasonLabel ? GameState.seasonLabel() : null
            });
            if (!res.ok) {
                say(res.error === 'worldmissing' ? I18n.t('settings.exportWorldMissing') : I18n.t('settings.exportFailed'), 'bad');
                return;
            }
            const out = await UI.saveFileOut(res.filename, res.text, 'application/json');
            if (out.cancelled) { say(''); return; }
            if (!out.ok) { say(I18n.t('settings.exportFailed'), 'bad'); return; }
            const kb = Math.max(1, Math.round(res.bytes / 1024));
            say(I18n.t('settings.exportDone', { file: res.filename, kb }), 'ok');
        } catch (e) {
            say(I18n.t('settings.exportFailed'), 'bad');
        }
    },
    _useName(btn) { const el = document.getElementById('setSaveName'); if (el) el.value = btn.textContent; },
    async _doSave() {
        const el = document.getElementById('setSaveName');
        const name = (el && el.value.trim()) || '';
        const res = (typeof GameState !== 'undefined' && GameState.createNamedSave)
            ? await GameState.createNamedSave(name)
            : { ok: false, message: I18n.t('settings.saveUnavailable') };
        this._closeOverlay();
        this._overlay(res.ok ? I18n.t('settings.saved') : I18n.t('settings.saveGame'), `<p class="set-note">${UI.esc(res.message || (res.ok ? I18n.t('settings.saved') : I18n.t('settings.couldNotSave')))}</p>`);
    },
    // Replay the first-run tutorial. It runs on its own demo save and restores the real one after.
    walkthrough() { this.close(); if (typeof Walkthrough !== 'undefined') Walkthrough.start(); },
    // the one-time hints (ui/js/tips.js) are all new again
    tipsAgain() {
        if (typeof Tips === 'undefined') return;
        Tips.reset();
        this._overlay(I18n.t('settings.tipsAgain'), `<p class="set-note">${I18n.t('settings.tipsReset')}</p>`);
    },
    // Rate: the Play listing (the rating widget lives there). Feedback: a pre-addressed, pre-subjected mail.
    rateApp() { UI.openExternal(APP_LINKS.playStore); },
    feedback() { UI.openExternal(APP_LINKS.feedbackMail); },
    reddit() { UI.openExternal(APP_LINKS.reddit); },
    legal(which) {
        // pre-line: the copyright text carries an "Open source" sub-block on its own lines
        const body = which === 'privacy'
            ? `<p class="set-note" style="white-space:pre-line">${I18n.t('settings.privacyBody')}</p>`
            : `<p class="set-note" style="white-space:pre-line">${I18n.t('settings.copyrightBody')}</p>`;
        this._overlay(which === 'privacy' ? I18n.t('settings.privacy') : I18n.t('settings.copyright'), body);
    },

    // Music credits. Attribution lines live in i18n (settings.creditsBody) so they're easy to update
    // as tracks are added; kept language-neutral (names/licences aren't translated).
    credits() {
        this._overlay(I18n.t('settings.credits'), `<p class="set-note" style="white-space:pre-line">${I18n.t('settings.creditsBody')}</p>`);
    },

    _overlay(title, bodyHTML) {
        this._closeOverlay();
        const ov = document.createElement('div');
        ov.id = 'setOverlay'; ov.className = 'set-overlay';
        ov.innerHTML = `<div class="set-ovcard"><div class="set-ovtitle">${UI.esc(title)}</div>${bodyHTML}
            <button class="btn btn--ghost" style="width:100%;margin-top:14px" onclick="SettingsScreen._closeOverlay()">${I18n.t('common.close')}</button></div>`;
        ov.addEventListener('click', e => { if (e.target === ov) SettingsScreen._closeOverlay(); });
        document.body.appendChild(ov);
    },
    _closeOverlay() { const ov = document.getElementById('setOverlay'); if (ov) ov.remove(); },

    _injectCSS() {
        if (document.getElementById('setCSS')) return;
        const css = `
        .set-wrap{position:fixed;inset:0;background:var(--bg);color:var(--text);z-index:55;display:flex;flex-direction:column}
        .set-bar{display:flex;align-items:center;gap:6px;padding:calc(env(safe-area-inset-top,0) + 10px) 12px 10px;border-bottom:.5px solid var(--line-strong);background:var(--surface)}
        .set-close{background:none;border:none;color:var(--text);cursor:pointer;padding:4px;display:flex}
        .set-title{font-weight:var(--weight-semibold);font-size:var(--fs-lg)}
        .set-body{flex:1;overflow-y:auto;padding:14px 14px calc(env(safe-area-inset-bottom,0) + 24px)}
        .set-heading{color:var(--text-dim);font-size:var(--fs-xs);text-transform:uppercase;letter-spacing:var(--tracking-caps);margin:18px 4px 7px}
        .set-group{background:var(--surface);border:1px solid var(--line);border-radius:14px;overflow:hidden}
        .set-row{width:100%;display:flex;align-items:center;gap:12px;background:none;border:none;border-bottom:.5px solid var(--line-faint);color:var(--text);font:inherit;font-size:var(--fs-md);padding:14px 14px;cursor:pointer;text-align:left}
        .set-group .set-row:last-child{border-bottom:none}
        .set-row:active:not(:disabled){background:var(--surface-raised)}
        .set-row:disabled{cursor:default}
        .set-row--dim .set-row__label,.set-row--dim .set-row__ico{opacity:.6}
        .set-row--static{cursor:default}
        .set-seg{display:flex;gap:2px;background:var(--surface-raised);border:1px solid var(--line-strong);border-radius:999px;padding:2px;flex:none}
        .set-seg__btn{background:none;border:none;color:var(--text-muted);font:inherit;font-size:var(--fs-xs);font-weight:var(--weight-semibold);padding:5px 10px;border-radius:999px;cursor:pointer;white-space:nowrap}
        .set-seg__btn.is-on{background:var(--accent);color:var(--accent-ink)}
        .set-iconbtn{background:none;border:none;color:var(--text-secondary);cursor:pointer;padding:2px;display:flex;flex:none}
        .set-iconbtn.is-off{color:var(--text-dim)}
        .set-range{-webkit-appearance:none;appearance:none;width:116px;flex:none;height:5px;border-radius:5px;background:var(--track);accent-color:var(--accent);margin:0}
        .set-range:disabled{opacity:.45}
        .set-range::-webkit-slider-thumb{-webkit-appearance:none;width:15px;height:15px;border-radius:50%;background:var(--accent);cursor:pointer}
        .set-range::-moz-range-thumb{width:15px;height:15px;border-radius:50%;background:var(--accent);border:0;cursor:pointer}
        .set-check{width:20px;height:20px;border-radius:50%;border:2px solid var(--line-strong);flex:none;position:relative}
        .set-check.is-on{background:var(--accent);border-color:var(--accent)}
        .set-check.is-on::after{content:"";position:absolute;left:6px;top:2px;width:4px;height:9px;border:solid var(--accent-ink);border-width:0 2px 2px 0;transform:rotate(45deg)}
        .set-row__ico{font-size:var(--fs-3xl);color:var(--text-secondary);width:22px;text-align:center}
        .set-row__svg{width:20px;height:20px}
        .set-row__label{flex:1}
        .set-val{color:var(--text-muted);font-size:var(--fs-sm);margin-right:8px}
        .set-soon{color:var(--accent-text,var(--accent));background:var(--accent-tint,rgba(52,211,153,.12));font-size:10px;font-weight:var(--weight-semibold);padding:2px 8px;border-radius:999px;text-transform:uppercase;letter-spacing:var(--tracking-caps)}
        .set-ver{color:var(--text-faint);font-size:var(--fs-xs);text-align:center;margin-top:22px}
        .set-overlay{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:120;padding:22px}
        .set-ovcard{background:var(--surface);border:1px solid var(--line-strong);border-radius:16px;padding:20px;max-width:400px;width:100%;max-height:80vh;overflow-y:auto}
        .set-ovtitle{font-weight:var(--weight-semibold);font-size:var(--fs-lg);color:var(--text-bright);margin-bottom:10px}
        .set-note{color:var(--text-muted);font-size:var(--fs-sm);line-height:1.55}
        .set-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
        .set-chip{background:var(--surface-raised);border:1px solid var(--line-strong);color:var(--text-secondary);border-radius:999px;padding:5px 12px;font:inherit;font-size:var(--fs-sm);cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .set-chip:active{background:var(--accent-tint,rgba(52,211,153,.12));color:var(--accent-text,var(--accent))}`;
        const el = document.createElement('style'); el.id = 'setCSS'; el.textContent = css; document.head.appendChild(el);
    },
};
