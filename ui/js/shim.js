// ============================================================
//  UI shim — the engine (agency.js, simulation.js, upgrades.js…)
//  calls UI.money(n) to format currency inline in its messages.
//  Everything else here is shared formatting used across screens.
// ============================================================
// nationality -> ISO 3166-1 alpha-2 (flag-icons uses gb-eng/gb-sct/gb-wls/gb-nir for the
// UK's constituent countries, and the common unofficial "xk" for Kosovo)
const NATIONALITY_ISO = {
    Albania: 'al', Algeria: 'dz', Argentina: 'ar', Armenia: 'am', Australia: 'au', Austria: 'at',
    Belgium: 'be', Bosnia: 'ba', Brazil: 'br', Bulgaria: 'bg', Cameroon: 'cm', Canada: 'ca',
    Chile: 'cl', China: 'cn', Colombia: 'co', Croatia: 'hr', Cyprus: 'cy', 'Czech Republic': 'cz',
    DRC: 'cd', Denmark: 'dk', Ecuador: 'ec', Egypt: 'eg', England: 'gb-eng', Finland: 'fi',
    France: 'fr', Gabon: 'ga', Gambia: 'gm', Georgia: 'ge', Germany: 'de', Ghana: 'gh',
    Greece: 'gr', Hungary: 'hu', Iceland: 'is', India: 'in', Indonesia: 'id', Iraq: 'iq',
    Ireland: 'ie', Italy: 'it', Japan: 'jp', Kazakhstan: 'kz', Kenya: 'ke', Kosovo: 'xk',
    Liechtenstein: 'li', Luxembourg: 'lu', Madagascar: 'mg', Mali: 'ml', Mexico: 'mx', Morocco: 'ma',
    Netherlands: 'nl', 'New Zealand': 'nz', Nigeria: 'ng', 'North Macedonia': 'mk', 'Northern Ireland': 'gb-nir',
    Norway: 'no', Peru: 'pe', Poland: 'pl', Portugal: 'pt', Romania: 'ro', Rwanda: 'rw',
    Scotland: 'gb-sct', Senegal: 'sn', Serbia: 'rs', Slovakia: 'sk', Slovenia: 'si', 'South Africa': 'za',
    'South Korea': 'kr', Spain: 'es', Sweden: 'se', Switzerland: 'ch', Tunisia: 'tn', Turkey: 'tr',
    USA: 'us', Uganda: 'ug', Ukraine: 'ua', Uruguay: 'uy', Wales: 'gb-wls',
    Russia: 'ru', Suriname: 'sr', 'Cape Verde': 'cv', Angola: 'ao', 'Guinea-Bissau': 'gw',
    Jamaica: 'jm', Pakistan: 'pk', Paraguay: 'py', Bolivia: 'bo', Iran: 'ir',
    // official spellings (js/nations.js); the older ones above stay as aliases, because a created
    // country registers its own label ("Ireland") as a nationality
    'Türkiye': 'tr', Czechia: 'cz', 'Republic of Ireland': 'ie', 'Bosnia and Herzegovina': 'ba', 'DR Congo': 'cd',
    "Côte d'Ivoire": 'ci',
    // national teams with no players in the game yet
    Israel: 'il', Montenegro: 'me', Belarus: 'by', Azerbaijan: 'az', 'Faroe Islands': 'fo', Estonia: 'ee',
    Latvia: 'lv', Lithuania: 'lt', Moldova: 'md', Malta: 'mt', Andorra: 'ad', Gibraltar: 'gi', 'San Marino': 'sm',
    Venezuela: 've', 'Saudi Arabia': 'sa', Uzbekistan: 'uz', Qatar: 'qa', Jordan: 'jo', 'United Arab Emirates': 'ae',
    Oman: 'om', Bahrain: 'bh', Syria: 'sy', Palestine: 'ps', 'Burkina Faso': 'bf', Guinea: 'gn', Zambia: 'zm',
    'Equatorial Guinea': 'gq', Panama: 'pa', 'Costa Rica': 'cr', Honduras: 'hn', 'Curaçao': 'cw', Haiti: 'ht',
    'El Salvador': 'sv', 'New Caledonia': 'nc', Fiji: 'fj', Tahiti: 'pf',
    // every other FIFA nation + CONCACAF's non-FIFA members (js/nations.js, from the workbook)
    Thailand: 'th', Vietnam: 'vn', Kyrgyzstan: 'kg', 'North Korea': 'kp', Tajikistan: 'tj', Lebanon: 'lb',
    Malaysia: 'my', Kuwait: 'kw', Philippines: 'ph', Turkmenistan: 'tm', 'Hong Kong': 'hk', Yemen: 'ye',
    Myanmar: 'mm', Afghanistan: 'af', Singapore: 'sg', Cambodia: 'kh', 'Chinese Taipei': 'tw', Bangladesh: 'bd',
    Maldives: 'mv', Mongolia: 'mn', Nepal: 'np', Laos: 'la', Bhutan: 'bt', 'Sri Lanka': 'lk', Brunei: 'bn',
    Guam: 'gu', 'Northern Mariana Islands': 'mp', 'Timor-Leste': 'tl', Macau: 'mo', Benin: 'bj', Libya: 'ly', Mauritania: 'mr', Mozambique: 'mz',
    Comoros: 'km', Congo: 'cg', Togo: 'tg', Namibia: 'na', 'Sierra Leone': 'sl', Sudan: 'sd', Tanzania: 'tz',
    Zimbabwe: 'zw', Niger: 'ne', Burundi: 'bi', Malawi: 'mw', Botswana: 'bw', 'Central African Republic': 'cf',
    Liberia: 'lr', Ethiopia: 'et', Lesotho: 'ls', Eswatini: 'sz', 'South Sudan': 'ss', Chad: 'td',
    Mauritius: 'mu', 'São Tomé and Príncipe': 'st', Djibouti: 'dj', Seychelles: 'sc', Somalia: 'so',
    Eritrea: 'er', Guatemala: 'gt', 'Trinidad and Tobago': 'tt', Nicaragua: 'ni', 'Dominican Republic': 'do',
    Cuba: 'cu', Guyana: 'gy', 'Puerto Rico': 'pr', Bermuda: 'bm', 'Saint Kitts and Nevis': 'kn', Grenada: 'gd',
    'Antigua and Barbuda': 'ag', 'Saint Vincent and the Grenadines': 'vc', Belize: 'bz', 'Saint Lucia': 'lc',
    Barbados: 'bb', Dominica: 'dm', Aruba: 'aw', Montserrat: 'ms', 'Cayman Islands': 'ky', Bahamas: 'bs',
    'Turks and Caicos Islands': 'tc', 'British Virgin Islands': 'vg', 'US Virgin Islands': 'vi', Anguilla: 'ai',
    Martinique: 'mq', Guadeloupe: 'gp', 'French Guiana': 'gf', Bonaire: 'bq', 'Sint Maarten': 'sx',
    'Saint Martin': 'mf', 'Solomon Islands': 'sb', Vanuatu: 'vu', 'Papua New Guinea': 'pg', Samoa: 'ws',
    'Cook Islands': 'ck', 'American Samoa': 'as', Tonga: 'to'
};

// External destinations shared by Settings > About and the post-season rate prompt.
const APP_LINKS = {
    playStore: 'https://play.google.com/store/apps/details?id=ch.jens.footballagent',
    feedbackMail: 'mailto:jwp.pastimes@proton.me?subject=' + encodeURIComponent('My feedback and Ideas'),
    reddit: 'https://www.reddit.com/r/football_agency_sim/',
};

const UI = {
    // the active currency symbol ('€' by default; '£' / 'CHF ' when the player picks another)
    cur() { return (typeof Currency !== 'undefined') ? Currency.sym() : '€'; },
    // every amount is stored in euros; money() converts to the chosen currency (whole units)
    money(n) { return ((typeof Currency !== 'undefined') ? Currency.conv(n) : Math.round(n || 0)).toLocaleString('en-US'); },
    euro(n) { return UI.cur() + UI.money(n); },
    // compact form for tight spaces (the header finance strip): 1234567 -> "€1.2M"
    abbr(n) {
        n = (typeof Currency !== 'undefined') ? Currency.conv(n) : (n || 0);
        const sign = n < 0 ? '−' : '';
        const a = Math.abs(n);
        const fmt = (v, suf) => sign + (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10) + suf;
        if (a >= 1e9) return fmt(a / 1e9, 'B');
        if (a >= 1e6) return fmt(a / 1e6, 'M');
        if (a >= 1e3) return fmt(a / 1e3, 'k');
        return sign + Math.round(a);
    },
    eabbr(n) { return UI.cur() + UI.abbr(n); },

    // ---- ability badge colour band (7 bands, see DESIGN_SYSTEM.md) ----
    abilityVar(a) {
        if (a >= 85) return '--ability-7';
        if (a >= 75) return '--ability-6';
        if (a >= 60) return '--ability-5';
        if (a >= 45) return '--ability-4';
        if (a >= 30) return '--ability-3';
        if (a >= 15) return '--ability-2';
        return '--ability-1';
    },
    abilityBadge(a, lg) {
        return `<span class="ability${lg ? ' ability--lg' : ''}" style="--ab:var(${this.abilityVar(a)})">${a}</span>`;
    },

    // ---- average rating traffic light ----
    ratingVar(r) { return r >= 7.0 ? '--state-good' : r >= 6.5 ? '--state-mid' : '--state-bad'; },
    ratingText(r) {
        if (!r) return '<span class="muted">—</span>';
        return `<span style="color:var(${this.ratingVar(r)});font-weight:var(--weight-semibold)">${r.toFixed(2)}</span>`;
    },

    // ---- morale dot / bar colour ----
    moraleVar(v) { return v >= 60 ? '--state-good' : v >= 35 ? '--state-mid' : '--state-bad'; },

    ordinal(n) {
        if (n == null) return '';
        const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
        return n + (s[(v - 20) % 10] || s[v] || s[0]);
    },

    // a real-world date (a badge earned, a save made): day first in every language, with each one's own
    // separator (19/12/2026, 19.12.2026, 19-12-2026). The bare language code gave English the American order.
    DATE_LOCALE: { en: 'en-GB', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', nl: 'nl-NL', pt: 'pt-PT' },
    date(ts) {
        const d = new Date(ts); if (isNaN(d)) return '';
        const loc = UI.DATE_LOCALE[(typeof I18n !== 'undefined' && I18n.locale) || 'en'] || 'en-GB';
        try { return d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: 'numeric' }); }
        catch (e) { return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); }
    },
    // ---- week -> calendar month label (week 1 = 1 July) ----
    monthLabel(week, seasonStartYear) {
        const d = new Date(seasonStartYear, 6, 1);
        d.setDate(d.getDate() + (week - 1) * 7);
        return d.toLocaleString('en-US', { month: 'long' });
    },

    esc(s) { return (s == null ? '' : String(s)).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
    // a value for a '...' argument inside an onclick="..." attribute: the browser turns &#39; back into
    // ' before running the script, so UI.esc alone breaks on an id like "Collina d'Oro". Backslash-escape
    // for the script, then HTML-escape for the attribute.
    jsArg(s) { return this.esc((s == null ? '' : String(s)).replace(/\\/g, '\\\\').replace(/'/g, "\\'")); },

    // Open a Play Store page / mailto: etc. outside the game. On a native build Capacitor's WebView
    // intercepts any off-app URL and launches the matching system intent (Play app, mail chooser),
    // so a plain navigation is the reliable route; on the web build a new tab keeps the game open.
    openExternal(url) {
        const cap = (typeof window !== 'undefined') && window.Capacitor;
        const native = !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
        try {
            if (native) { window.location.href = url; return; }
            const w = window.open(url, '_blank', 'noopener');
            if (!w) window.location.href = url;   // popup blocked -> let the browser handle it
        } catch (e) { try { window.location.href = url; } catch (e2) { /* nothing sensible left to do */ } }
    },

    // ---- position colour code: GK / DEF / MID / ATT. Accepts a position (CB) or a group (DEF). ----
    POS_GROUP_OF: { GK: 'gk', CB: 'def', LB: 'def', RB: 'def', CDM: 'mid', CM: 'mid', CAM: 'mid', LW: 'att', RW: 'att', ST: 'att', DEF: 'def', MID: 'mid', ATT: 'att' },
    posGroup(pos) { return UI.POS_GROUP_OF[pos] || null; },
    posChip(pos) {
        const g = UI.posGroup(pos);
        return g ? `<span class="pos-chip pos--${g}">${UI.esc(pos)}</span>` : UI.esc(pos || '');
    },
    // how keen a client is on an offered move (Agency.moveKeenness): a small tag, and the reasons in words
    // terms: { role, wage } on the screen right now; otherwise what the club has agreed to, else its first offer
    keenFor(m, terms) {
        if (!m || !m.offer || !['transfer', 'loan'].includes(m.kind) || typeof Agency === 'undefined' || !Agency.moveKeenness) return null;
        const o = m.offer, p = GameState.getPlayer(o.playerId), to = Clubs.getClubById(o.toClubId);
        if (!p || !to || p.agentId !== 'me') return null;
        const loan = m.kind === 'loan', ag = o.agreed || {};
        const role = (terms && terms.role) || (loan ? ag.loanRole : ag.role) || o.role;
        const wage = (terms && terms.wage) || ag.wage || o.proposedWage;
        const term = loan ? null : ((terms && terms.term) || ag.term || o.proposedTermSeasons || null);   // the length counts too, for some
        return Agency.moveKeenness(p, to, { role, wage, loan, term, adj: o._keenAdj });
    },
    // The diary block (Dialogue.diary): what you know about a client, above the first message of every
    // chat and on his page. Names and notes only: nothing here says which words suit him. A long diary
    // folds to two lines when `toggle` (an onclick) is given, and opens on a tap.
    //   opts.facts === false  leave out the facts line (his page lists them right below)
    //   opts.open             show everything          opts.toggle   onclick that flips it
    diaryBlock(p, opts) {
        if (typeof Dialogue === 'undefined' || !Dialogue.diary || !p) return '';
        opts = opts || {};
        const d = Dialogue.diary(p), lines = [];
        if (d.poles.length) lines.push(`<div class="dry__poles">${d.poles.map(x => `<span class="dry__pole">${UI.esc(x)}</span>`).join('')}</div>`);
        if (d.hint) lines.push(`<div class="dry__line"><i class="ti ti-eye"></i>${UI.esc(I18n.t('dlg2.ui.firstImpression'))}: ${UI.esc(d.hint)}</div>`);
        if (opts.facts !== false && d.facts.length) lines.push(`<div class="dry__line">${d.facts.map(x => UI.esc(x)).join(' · ')}</div>`);
        d.notes.forEach(n => lines.push(`<div class="dry__note">${UI.esc(n)}</div>`));
        if (!lines.length) lines.push(`<div class="dry__line dry__line--empty">${UI.esc(I18n.t('dlg2.ui.diaryEmpty'))}</div>`);
        const fold = !!opts.toggle && lines.length > 2, open = !fold || !!opts.open;
        return `<div class="dry${fold ? ' dry--fold' : ''}"${fold ? ` onclick="${opts.toggle}" role="button" aria-expanded="${open}"` : ''}>
            <div class="dry__head"><i class="ti ti-user-search"></i>${UI.esc(I18n.t('dlg2.ui.diary'))}${fold ? `<span class="dry__more">${open ? '' : '+' + (lines.length - 2)}${open ? '<i class="ti ti-chevron-up"></i>' : '<i class="ti ti-chevron-down"></i>'}</span>` : ''}</div>
            ${(open ? lines : lines.slice(0, 2)).join('')}</div>`;
    },
    // 2 to 5 stars in half steps
    keenChip(k) {
        if (!k) return '';
        let html = '';
        for (let i = 1; i <= 5; i++) html += `<span class="kstar ${k.stars >= i ? 'kstar--full' : k.stars >= i - 0.5 ? 'kstar--half' : ''}"></span>`;
        return `<span class="keen-stars" role="img" aria-label="${UI.esc(I18n.t('keen.stars', { n: k.stars }))}" title="${UI.esc(I18n.t('keen.stars', { n: k.stars }))}">${html}</span>`;
    },
    keenReasons(k) { return k && k.reasons.length ? k.reasons.map(r => I18n.t('keen.r.' + r)).join(' · ') : ''; },
    posDot(pos) { const g = UI.posGroup(pos); return g ? `<span class="pos-dot pos--${g}"></span>` : ''; },
    // ---- crisp SVG flag (looks up by nationality name, not the stored emoji — so it
    // renders correctly even for players saved before this was added) ----
    flag(nationality) {
        const code = NATIONALITY_ISO[nationality];
        if (!code) return '';
        return `<span class="fi fi-${code}" title="${UI.esc(nationality)}"></span>`;
    },
    // ---- a flag as an emoji, for plain-text places (a <select>'s options can't hold the SVG):
    // regional-indicator pairs, and the tag sequences for England, Scotland and Wales ----
    flagEmoji(country) {
        let code = NATIONALITY_ISO[country];
        if (!code && typeof WorldExt !== 'undefined' && WorldExt.flagIso) code = WorldExt.flagIso(country);   // a created country
        if (!code) return '';
        const tag = { 'gb-eng': 'eng', 'gb-sct': 'sct', 'gb-wls': 'wls' }[code];
        if (tag) return String.fromCodePoint(0x1F3F4, ...('gb' + tag).split('').map(ch => 0xE0000 + ch.charCodeAt(0)), 0xE007F);
        if (code === 'gb-nir') code = 'gb';
        if (!/^[a-z]{2}$/.test(code)) return '';
        return String.fromCodePoint(...code.toUpperCase().split('').map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65));
    },

    // ---- club colour chip (dense inline spots: Home client rows) ----
    clubChip(club) {
        const c = club && club.colors ? club.colors.primary : '#5A626D';
        return `<span class="chip" style="background:${c}"></span>`;
    },

    // ---- generated club crest (standings, client cards, negotiation headers) ----
    // Stock clubs have no emblem assets — a coloured shield with the club's initial gives real
    // identity at a glance without any licensing risk. A customization database can attach a real
    // logo (a small square PNG data: URI), in which case it's rendered in the same crest box.
    crest(club, lg) {
        const logo = club && club.logo;
        if (typeof logo === 'string' && logo.slice(0, 5) === 'data:')
            return `<img class="crest${lg ? ' crest--lg' : ''}" src="${logo}" alt="" aria-hidden="true" loading="lazy" style="object-fit:contain">`;
        const primary = club && club.colors ? club.colors.primary : '#5A626D';
        const secondary = club && club.colors && club.colors.secondary ? club.colors.secondary : '#FFFFFF';
        const initial = club && club.name ? club.name.trim()[0].toUpperCase() : '?';
        return `<svg class="crest${lg ? ' crest--lg' : ''}" viewBox="0 0 24 28" aria-hidden="true">
            <path d="M12 1 22 5v9c0 7-4.4 11.2-10 13C6.4 25.2 2 21 2 14V5Z" fill="${primary}" stroke="${secondary}" stroke-width="1.5" stroke-linejoin="round"/>
            <path d="M12 1 22 5v9c0 7-4.4 11.2-10 13Z" fill="rgba(255,255,255,.08)"/>
            <text x="12" y="17.5" text-anchor="middle" font-family="Inter,sans-serif" font-size="10.5" font-weight="700" fill="${secondary}">${initial}</text>
        </svg>`;
    },

    // ---- agency↔club relationship indicator (club page + negotiation headers) ----
    // 0–100, banded to match Agency.greetingFor's thresholds (75 / 55 / 35 / 18).
    relBadge(clubId) {
        if (typeof Agency === 'undefined' || clubId == null) return '';
        const v = Math.max(0, Math.min(100, Math.round(Agency.relationship(clubId))));
        const tier = v >= 75 ? 'warm' : v >= 55 ? 'friendly' : v >= 35 ? 'neutral' : v >= 18 ? 'cool' : 'cold';
        const cvar = (tier === 'warm' || tier === 'friendly') ? '--state-good' : tier === 'neutral' ? '--state-mid' : '--state-bad';
        const label = (typeof I18n !== 'undefined') ? I18n.t('rel.' + tier) : tier;
        const title = (typeof I18n !== 'undefined') ? I18n.t('rel.title') : 'Relationship';
        return `<span title="${title}: ${v}/100" style="display:inline-flex;align-items:center;gap:6px;font-size:var(--fs-sm)">
            <i class="ti ti-heart-handshake" style="color:var(${cvar})"></i>
            <span style="color:var(${cvar});font-weight:var(--weight-semibold)">${label}</span>
            <span style="width:44px;height:5px;border-radius:5px;background:var(--line-strong);overflow:hidden;display:inline-block"><span style="display:block;height:100%;width:${v}%;background:var(${cvar})"></span></span>
            <span class="muted" style="font-size:var(--fs-xs)">${v}</span></span>`;
    },

    clubName(id) {
        if (typeof id === 'string' && id.indexOf('u21') === 0) { const parent = id.split(':')[1], c = parent && Clubs.getClubById(parent); return c ? youthTeamName(c) : 'U21'; }
        const c = Clubs.getClubById(id); if (c) return c.name;
        if (typeof League !== 'undefined' && League.teamName) return League.teamName(id);
        return id || '—';
    },
    // the short name (at most 15 letters) for the history tables, where a long name next to a trophy is cut off
    clubShort(id) {
        if (typeof id === 'string' && id.indexOf('u21') === 0) { const parent = id.split(':')[1], c = parent && Clubs.getClubById(parent); return c ? youthTeamShort(c) : 'U21'; }
        const c = Clubs.getClubById(id); if (c) return clubShortName(c);
        return this.clubName(id);
    },
    clubLabel(clubId, loan, youth) { const n = this.clubName(clubId); if (youth) return n; return loan ? `${n} <span class="muted">(loan)</span>` : n; },

    // Where a player is actually playing RIGHT NOW — the loan destination (including a
    // virtual U21/reserve loan with no real club entry, e.g. "u21:ajax") if he's away,
    // otherwise his contracted club. Distinct from tabHistory()'s past stints. Assumes
    // p.clubId is set — guard for free agents at the call site, same as the existing
    // `club ? … : 'Free agent'` pattern.
    currentClubInfo(p) {
        const effId = effectiveClubId(p);
        const youth = (p.onLoanAt && isU21Loan(p)) || isReserveClub(effId);
        const tag = youth ? 'youth' : (p.onLoanAt ? 'loan' : null);
        const club = Clubs.getClubById(effId) || (p.onLoanAt ? Clubs.getClubById(p.clubId) : null);
        // the owning club, surfaced whenever he's out on loan (D5)
        const parent = (p.onLoanAt && p.clubId && p.clubId !== effId) ? this.clubName(p.clubId) : null;
        return { club, name: this.clubName(effId), tag, parent };
    },

    niceStep(hi) {
        const targets = [500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000, 2500000];
        for (const t of targets) if (hi / t <= 5) return t;
        return 5000000;
    },
    // a "nice" 1/2/5×10ⁿ step that splits `range` into roughly `ticks` intervals
    niceSpan(range, ticks = 4) {
        const raw = Math.max(1e-9, range) / Math.max(1, ticks);
        const mag = Math.pow(10, Math.floor(Math.log10(raw)));
        const norm = raw / mag;
        const s = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
        return s * mag;
    },
    // a rounded axis [min,max] with a nice step and ~`ticks` gridlines — keeps labels from crowding
    niceAxis(lo, hi, ticks = 4) {
        if (!(hi > lo)) hi = lo + 1;
        const step = this.niceSpan(hi - lo, ticks);
        return { min: Math.floor(lo / step) * step, max: Math.ceil(hi / step) * step, step };
    },

    // flexible inline SVG line chart: points [{x,y}]; opts {fmtY,yStep,yMin,yMax,xMin,xMax,xTicks,dotsOnly}
    xyChart(points, color, opts = {}) {
        if (!points || !points.length) return '<p class="muted">No data yet.</p>';
        points = points.slice().sort((a, b) => a.x - b.x);
        const W = 300, H = 120, padL = 40, padR = 10, padT = 10, padB = 20;
        const xMin = opts.xMin != null ? opts.xMin : points[0].x;
        const xMax = opts.xMax != null ? opts.xMax : (points[points.length - 1].x || xMin + 1);
        const xSpan = xMax > xMin ? (xMax - xMin) : 1;
        let lo = opts.yMin, hi = opts.yMax;
        if (lo == null || hi == null) {
            const ys = points.map(p => p.y); lo = lo != null ? lo : Math.min(...ys); hi = hi != null ? hi : Math.max(...ys);
            if (lo === hi) { lo -= 1; hi += 1; }
        }
        if (lo >= hi) hi = lo + (opts.yStep || 10);
        const X = v => padL + (W - padL - padR) * Math.max(0, Math.min(1, (v - xMin) / xSpan));
        const Y = v => padT + (H - padT - padB) * (1 - Math.max(0, Math.min(1, (v - lo) / (hi - lo))));
        const fmtY = opts.fmtY || (v => v);

        let grid = '', ylabels = '', xgrid = '', xlabels = '';
        if (opts.yStep) {
            const start = Math.ceil(lo / opts.yStep) * opts.yStep;
            for (let v = start; v <= hi + 1e-6; v += opts.yStep) {
                const yy = Y(v);
                grid += `<line x1="${padL}" y1="${yy.toFixed(1)}" x2="${W - padR}" y2="${yy.toFixed(1)}" class="grid-line"/>`;
                ylabels += `<text x="${padL - 5}" y="${(yy + 3).toFixed(1)}" text-anchor="end">${fmtY(v)}</text>`;
            }
        } else {
            ylabels = `<text x="${padL - 5}" y="${(Y(hi) + 4).toFixed(1)}" text-anchor="end">${fmtY(hi)}</text><text x="${padL - 5}" y="${Y(lo).toFixed(1)}" text-anchor="end">${fmtY(lo)}</text>`;
        }
        const xticks = opts.xTicks && opts.xTicks.length ? opts.xTicks : [{ v: xMin, label: '' }, { v: (xMin + xMax) / 2, label: '' }, { v: xMax, label: '' }];
        xticks.forEach(tk => {
            const xx = X(tk.v);
            xgrid += `<line x1="${xx.toFixed(1)}" y1="${padT}" x2="${xx.toFixed(1)}" y2="${H - padB}" class="grid-line"/>`;
            if (tk.label) xlabels += `<text x="${xx.toFixed(1)}" y="${H - 5}" text-anchor="middle">${tk.label}</text>`;
        });
        const dots = points.map(p => `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="2.6" fill="${color}"/>`).join('');
        let path = '';
        if (points.length >= 2 && !opts.dotsOnly) path = `<polyline fill="none" stroke="${color}" stroke-width="2" points="${points.map(p => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ')}"/>`;
        return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
            ${grid}${xgrid}<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" class="axis-line"/>
            <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" class="axis-line"/>
            ${path}${dots}${xlabels}${ylabels}</svg>`;
    },

    kindIcon(kind) {
        return ({ request: 'ti-user-search', transfer: 'ti-arrows-exchange', loan: 'ti-repeat', renewal: 'ti-file-pencil', sponsor: 'ti-currency-euro', news: 'ti-news', summary: 'ti-flag', info: 'ti-info-circle', attend: 'ti-ticket' })[kind] || 'ti-mail';
    },
    kindColor(kind) {
        return ({ request: 'var(--accent-text)', transfer: 'var(--state-good)', loan: 'var(--info)', renewal: 'var(--warning)', sponsor: 'var(--state-good)', news: 'var(--text-secondary)', summary: 'var(--gold)', info: 'var(--info)', attend: 'var(--gold)' })[kind] || 'var(--text-secondary)';
    },

    // Hand a generated file to the player. Lived on CustomizeScreen first; moved here once
    // Settings needed it too (save export).
    //
    // Android's WebView ignores <a download> and blob: URLs, so the native path writes the file
    // for real and hands it to the system share sheet — it can then go to Drive, email or Files
    // like any other document. The browser path keeps the blob download, which is what works there.
    // Returns { ok } or { ok:false, cancelled } so the caller can report honestly.
    async saveFileOut(filename, text, mime) {
        const cap = (typeof window !== 'undefined') && window.Capacitor;
        const native = !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
        const P = (cap && cap.Plugins) || {};
        if (native && P.Filesystem) {
            try {
                await P.Filesystem.writeFile({ path: filename, data: text, directory: 'CACHE', encoding: 'utf8' });
                const { uri } = await P.Filesystem.getUri({ path: filename, directory: 'CACHE' });
                if (P.Share) await P.Share.share({ title: filename, url: uri, dialogTitle: I18n.t('customize.shareFile') });
                return { ok: true, shared: !!P.Share };
            } catch (e) {
                // a cancelled share sheet is not a failure worth shouting about
                if (/cancel/i.test(String((e && e.message) || e || ''))) return { ok: false, cancelled: true };
                return { ok: false, error: String((e && e.message) || e || '') };
            }
        }
        try {
            const blob = new Blob([text], { type: mime || 'text/plain' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = filename;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            return { ok: true };
        } catch (e) { return { ok: false, error: String((e && e.message) || e || '') }; }
    }
};
