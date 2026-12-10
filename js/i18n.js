// ============================================================
//  i18n engine — flat dotted keys, {var} interpolation, English
//  fallback. Locale packs register via I18n.register(loc, dict)
//  from i18n-<loc>.js script files (no runtime fetch — matches the
//  dialogue-data.js / injuries-data.js data-file pattern). The
//  chosen locale persists in device Prefs (js/prefs.js).
//  I18n.init() is called once from Main.boot(), after the packs
//  have registered.
// ============================================================
const I18n = {
    packs: {},
    locale: 'en',
    fallback: 'en',
    // languages offered in Settings — a pack must be registered for a code to be selectable
    LANGS: [{ code: 'en', name: 'English' }, { code: 'de', name: 'Deutsch' }, { code: 'es', name: 'Español' }, { code: 'fr', name: 'Français' }, { code: 'pt', name: 'Português' }, { code: 'it', name: 'Italiano' }, { code: 'nl', name: 'Nederlands' }],

    register(loc, dict) { this.packs[loc] = Object.assign(this.packs[loc] || {}, dict); },
    available() { return this.LANGS.filter(l => this.packs[l.code]); },
    langName(code) { const l = this.LANGS.find(x => x.code === (code || this.locale)); return l ? l.name : (code || this.locale); },

    // First run has no stored choice, so match the DEVICE. Without this every player started in
    // English however their phone was set, and the six translations only reached the few who went
    // looking in Settings. An explicit choice is stored and always wins from then on.
    init() {
        const saved = (typeof Prefs !== 'undefined') ? Prefs.get('lang', null) : null;
        const want = (saved && this.packs[saved]) ? saved : this.deviceLang();
        this.locale = this.packs[want] ? want : 'en';
        this._applyDocLang();
    },
    // navigator.language(s) are full tags ('de-AT', 'pt-BR', 'en-GB'), so match on the base tag:
    // pt-BR lands on the pt-PT pack, which is far closer for that reader than English. Ordered by
    // the user's own preference list, so a German phone set to prefer Dutch gets Dutch.
    deviceLang() {
        let tags = [];
        try {
            if (typeof navigator !== 'undefined' && navigator) {
                tags = navigator.languages && navigator.languages.length ? navigator.languages
                    : (navigator.language ? [navigator.language] : []);
            }
        } catch (e) { /* no navigator (tests, headless) */ }
        for (const tag of tags) {
            const base = String(tag || '').toLowerCase().split('-')[0];
            if (base && this.packs[base]) return base;
        }
        return 'en';
    },
    set(loc) {
        this.locale = this.packs[loc] ? loc : 'en';
        if (typeof Prefs !== 'undefined') Prefs.set('lang', this.locale);
        this._applyDocLang();
        this._applyNativeComps();
    },
    // Competitions are named in their own country's language, which does not depend on the player's —
    // except in Switzerland and Belgium, where it does. So a language change has to re-resolve them,
    // and then let an imported real-names pack win again.
    _applyNativeComps() {
        try {
            if (typeof applyNativeCompNames === 'function') applyNativeCompNames();
            if (typeof Clubs !== 'undefined' && Clubs.applyCompOverlay) Clubs.applyCompOverlay();
            if (typeof GameState !== 'undefined' && GameState._applyCompNames) GameState._applyCompNames();
        } catch (e) { /* engine not loaded (tests, boot order) */ }
    },
    // Keep <html lang> in step, so a screen reader pronounces the page in the language it is in.
    _applyDocLang() {
        try { if (typeof document !== 'undefined' && document.documentElement) document.documentElement.lang = this.locale; }
        catch (e) { /* no DOM */ }
    },

    // ---- little words that lean on the name after them (Italian, French) ----
    // A translator writes "il {club}" or "de {name}", and cannot know what the slot will hold. The
    // right form depends on how the value starts:
    //   Italian   il al del dal nel sul col quel (la alla della ... una)
    //               before a vowel or h:                    l'  all'  dell'  dall'  nell'  sull'  con l'
    //               before s+consonant, z, x, y, gn, ps, pn: lo  allo  dello  dallo  nello  sullo  con lo
    //   French    de que le la (lorsque puisque) before a vowel:  d'  qu'  l'      du -> de l'    au -> à l'
    // Only the ONE word standing directly before an inserted value is ever changed, never text the
    // translator wrote out, and never the value. What this cannot know is left alone: a club's gender
    // (the packs write "il"), a French h, and an Italian "lo" before initials such as "SC" or "PSV"
    // or before "St." (read as "Sankt" or "Saint"). A y counts as a vowel before a consonant
    // (l'Yverdon, d'Yverdon) and as a consonant before a vowel (lo Young Boys, de Young Boys).
    // Use: put mark() in front of each value while the string is built, then pass the result through
    // agree(), which settles the words and removes the marks. t() does both; so do Dialogue.fill
    // and LiveSim.renderPiece, the two other places that insert names into translated text.
    MARK: '\u0001',
    AGREE: {
        it: {
            vowel: /^(?:[aeiouhàáèéìíòóùú]|y(?![aeiouàáèéìíòóùú]))/i,
            special: /^(?:s[bcdfghjklmnpqrstvwxyz]|z|x|y|gn|ps|pn)/i, notSpecial: /^(?:[A-ZÀ-Ý]{2,5}(?![a-zà-ÿ])|[Ss][Tt][.\s])/,
            words: {
                il: ["l'", 'lo '], al: ["all'", 'allo '], del: ["dell'", 'dello '], dal: ["dall'", 'dallo '], nel: ["nell'", 'nello '],
                sul: ["sull'", 'sullo '], col: ["con l'", 'con lo '], quel: ["quell'", 'quello '], un: [null, 'uno '],
                la: ["l'"], alla: ["all'"], della: ["dell'"], dalla: ["dall'"], nella: ["nell'"], sulla: ["sull'"], una: ["un'"],
            },
        },
        fr: {
            vowel: /^(?:[aeiouàâäéèêëîïôöùûüœæ]|y(?![aeiouàâäéèêëîïôöùûü]))/i,
            words: { de: ["d'"], que: ["qu'"], le: ["l'"], la: ["l'"], du: ["de l'"], au: ["à l'"], lorsque: ["lorsqu'"], puisque: ["puisqu'"] },
        },
    },
    // the mark to put in front of an inserted value: empty in a language that needs no agreement
    mark(loc) { return this.AGREE[loc || this.locale] ? this.MARK : ''; },
    agree(s, loc) {
        s = String(s);
        if (s.indexOf(this.MARK) < 0) return s;
        const R = this.AGREE[loc || this.locale];
        if (R) {
            // word, one space, any tags, the mark; then (looked at, not consumed) how the value starts
            s = s.replace(/([A-Za-zÀ-ÖØ-öø-ÿ]+) ((?:<[^>]*>)*)\u0001(?=(?:<[^>]*>)*([^\u0001<]{0,8}))/g, (m, w, tags, head) => {
                const forms = R.words[w.toLowerCase()];
                if (!forms) return m;
                let rep = null;
                if (R.vowel.test(head)) rep = forms[0];
                else if (forms[1] && R.special && R.special.test(head) && !(R.notSpecial && R.notSpecial.test(head))) rep = forms[1];
                if (rep == null) return m;
                if (w.charAt(0) !== w.charAt(0).toLowerCase()) rep = rep.charAt(0).toUpperCase() + rep.slice(1);
                return rep + tags + this.MARK;
            });
        }
        return s.split(this.MARK).join('');
    },

    // t('some.key', { n: 3 }) → looks up current locale, then English, then returns the key itself
    // (so a missing string is visible rather than blank).
    t(key, vars) {
        let s = this.packs[this.locale] && this.packs[this.locale][key], own = s !== undefined;
        if (s === undefined) s = this.packs[this.fallback] && this.packs[this.fallback][key];
        if (s === undefined) return key;
        if (vars) {
            const mk = own ? this.mark() : '';   // (an English fallback line is not this language's grammar)
            s = String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? mk + vars[k] : m));
            if (mk) s = this.agree(s);
        }
        // currency: baseline strings are written with '€'; swap in the player's chosen symbol. (Amounts
        // are converted separately by UI.money/UI.abbr; interpolated euro() values already carry the
        // right symbol, so only literal '€' in the template remains to translate.)
        if (typeof Currency !== 'undefined' && Currency.get() !== 'EUR') { s = String(s); if (s.indexOf('€') >= 0) s = s.replace(/€/g, Currency.sym()); }
        return s;
    },
};
