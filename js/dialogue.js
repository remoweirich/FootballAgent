// ============================================================
//  Dialogue — client personality, bond, and conversation scenes
//  (Phase 1 of the client-relationship system; see
//  docs/client-dialogue-design.md)
//
//  Pure logic, no DOM. Lines come from DIALOGUE_DATA, generated
//  from dialogue_lines.xlsx by scripts/parse-dialogue-xlsx.mjs.
//  The chat UI lives in ui/js/screen-dialogue.js.
//
//  Personality rework (personality_chats_prompt.md):
//   - what a pole changes OUTSIDE the chat lives in js/personality-data.js and is read through
//     traitMult / traitDelta / traitFlat below;
//   - what you say is scored against his poles (the Choices sheet's fit columns) and gives one of
//     five reactions (REACTION); a great or awful one reveals the pole behind it;
//   - what you have learned about him is kept in his diary (p.diary) and shown above every chat.
// ============================================================
const Dialogue = {
    // ---- personality ----
    // Four axes, two poles each. Every player gets a primary and a secondary pole from two
    // DIFFERENT axes. Personality is hidden at signing and revealed through conversations;
    // the reveal state is stored alongside the roll.
    AXES: [
        ['hothead', 'professional'],
        ['showman', 'humble'],
        ['homebody', 'adventurer'],
        ['loyal', 'mercenary']
    ],
    POLE_LABEL: {
        hothead: 'Hothead', professional: 'Professional', showman: 'Showman', humble: 'Humble',
        homebody: 'Homebody', adventurer: 'Adventurer', loyal: 'Loyal', mercenary: 'Mercenary'
    },

    // Lazily assigned so every player from an older save gets one the first time it matters.
    ensurePersonality(p) {
        if (p.personality && p.personality.primary) return p.personality;
        const ai = Math.floor(Rng.next() * this.AXES.length);
        let bi = Math.floor(Rng.next() * (this.AXES.length - 1));
        if (bi >= ai) bi++;
        p.personality = {
            primary: this.AXES[ai][Math.floor(Rng.next() * 2)],
            secondary: this.AXES[bi][Math.floor(Rng.next() * 2)],
            revP: false, revS: false
        };
        return p.personality;
    },
    // what the agent KNOWS about him (revealed poles only); null when nothing is known yet
    knownPersona(p) {
        const pe = p.personality;
        if (!pe) return null;
        const parts = [];
        if (pe.revP) parts.push(this.poleLabel(pe.primary));
        if (pe.revS) parts.push(this.poleLabel(pe.secondary));
        return parts.length ? parts.join(' · ') : null;
    },
    hasTrait(p, pole) {
        const pe = this.ensurePersonality(p);
        return pe.primary === pole || pe.secondary === pole;
    },
    // ---- what his personality changes outside the chat (js/personality-data.js) ----
    // His two poles and their weight. This never ROLLS a personality for a player who is not yours:
    // the match engine asks about everyone on the pitch, and a background player has none until he
    // matters (a client, an ex-client, a prospect a good scout has read).
    traitWeights(p) {
        const pe = p && (p.personality && p.personality.primary ? p.personality : (p.agentId === 'me' ? this.ensurePersonality(p) : null));
        if (!pe) return null;
        const sec = (typeof PERSONALITY !== 'undefined' && PERSONALITY.SECONDARY != null) ? PERSONALITY.SECONDARY : 0.6;
        return { [pe.primary]: 1, [pe.secondary]: sec };
    },
    _effect(key) { return (typeof PERSONALITY_EFFECTS !== 'undefined' && PERSONALITY_EFFECTS[key]) || null; },
    // the raw weighted sum, for additive uses; 0 for an unknown key or a player without a personality
    traitDelta(p, key) {
        const e = this._effect(key), w = e && this.traitWeights(p);
        if (!w) return 0;
        let d = 0;
        for (const pole of Object.keys(w)) d += (e[pole] || 0) * w[pole];
        return Math.round(d * 1e6) / 1e6;
    },
    // the multiplier a system applies: 1 + delta, kept within PERSONALITY.CLAMP. Unknown key -> 1.
    traitMult(p, key) {
        const d = this.traitDelta(p, key);
        if (!d) return 1;
        const c = (typeof PERSONALITY !== 'undefined' && PERSONALITY.CLAMP) || [0.8, 1.2];
        return Math.max(c[0], Math.min(c[1], 1 + d));
    },
    // a flat effect: the value of whichever of his poles carries one (either pole counts in full);
    // null when neither does. For the rules that predate the table and must behave exactly as before.
    traitFlat(p, key) {
        const e = this._effect(key);
        if (!e || !this.traitWeights(p)) return null;
        const pe = p.personality;
        return e[pe.primary] != null ? e[pe.primary] : e[pe.secondary] != null ? e[pe.secondary] : null;
    },
    // A whole number of weeks that averages out to `weeks` (3.64 is 3 weeks 36% of the time, else 4),
    // so a 10% effect on a four-week clock is a real 10% over a career rather than nothing at all.
    // A whole number in never touches the random stream.
    rollWeeks(weeks) {
        const f = Math.floor(weeks + 1e-9), frac = weeks - f;
        return frac < 1e-6 ? f : f + (Rng.next() < frac ? 1 : 0);
    },

    // ---- what a conversation teaches you ----
    // A forced pole (a great or awful reaction, a pushback, money trouble) is revealed outright. Failing
    // that there is a modest chance he simply opens up: the primary first, the secondary once that is known.
    REVEAL_FALLBACK: 0.3,
    _maybeReveal(p, forcePole) {
        const pe = this.ensurePersonality(p);
        const show = (which, pole) => { pe[which] = true; this.addDiary(p, 'dlg2.diary.reveal', { pole }); return this.poleLabel(pole); };
        if (forcePole) {
            if (pe.primary === forcePole && !pe.revP) return show('revP', forcePole);
            if (pe.secondary === forcePole && !pe.revS) return show('revS', forcePole);
        }
        if (!pe.revP) { if (Rng.next() < this.REVEAL_FALLBACK) return show('revP', pe.primary); }
        else if (!pe.revS && Rng.next() < this.REVEAL_FALLBACK) return show('revS', pe.secondary);
        return null;
    },
    // The first impression: at signing (and in a Chief scout's report) you get a hint about the AXIS of
    // his primary pole, never the pole itself: "keep an eye on his temperament" says where to look, not
    // which way he leans. Rolled once and stored, so a prospect's hint is the same after he signs.
    axisOf(pole) { return this.AXES.findIndex(a => a.includes(pole)); },
    rollHint(p) {
        const pe = this.ensurePersonality(p);
        if (!pe.hint) pe.hint = { axis: this.axisOf(pe.primary), abs: GameState.absWeek() };
        return pe.hint;
    },
    // the hint as text, while the pole behind it is still hidden; null otherwise (and on older saves)
    hintText(p) {
        const pe = p && p.personality;
        if (!pe || !pe.hint || pe.revP) return null;
        return this._t('dlg2.hint.' + pe.hint.axis, null, '');
    },

    // ---- the diary: what you know about him, shown above every chat and on his page ----
    // Notes are stored as keys plus variables and written out when shown, so they follow the language
    // setting. A note is added for every great and awful reaction and for every reveal.
    DIARY_MAX: 12, DIARY_SHOWN: 4,
    addDiary(p, key, vars) {
        if (!p) return;
        const d = Array.isArray(p.diary) ? p.diary : (p.diary = []);
        d.push({ abs: GameState.absWeek(), key, vars: vars || {} });
        if (d.length > this.DIARY_MAX) d.splice(0, d.length - this.DIARY_MAX);
    },
    // p: whose diary it is. A button that names his boyhood club or his hobby is quoted the way it read
    // for him. The label is fetched WITHOUT the client, so no spoken line is drawn for a mere display.
    diaryText(e, p) {
        const v = Object.assign({}, e.vars || {});
        if (v.pole) v.pole = this.poleLabel(v.pole);
        if (v.scene) {
            let what = this.choiceLabel(v.scene, v.choice).label;
            if (p && /\{/.test(what)) { const x = this._choiceExtra(p, v.scene, v.choice); delete x.cost; what = this.fill(what, p, x); }
            v.what = what.replace(/\s*\{\w+\}/g, '');   // (a fact he no longer has: drop the slot, never show braces)
            v.scene = this._tk('dlg2.scene.' + v.scene, this._tk('dlg2.talk.' + v.scene, v.scene));
        }
        if (v.talk) v.talk = this._tk('dlg2.talk.' + v.talk, v.talk);
        v.when = GameState.seasonLabelFor(Math.floor(((e.abs || 1) - 1) / 52));
        return this._t(e.key, v, e.key);
    },
    // Everything the diary block shows, as plain data (the two screens lay it out):
    //   poles  revealed poles by name        hint   the first impression, while it still helps
    //   facts  family, boyhood club, hobby   notes  the last notable reactions, newest first
    diary(p) {
        const out = { poles: [], hint: null, facts: [], notes: [] };
        if (!p) return out;
        const pe = p.personality;
        if (pe) { if (pe.revP) out.poles.push(this.poleLabel(pe.primary)); if (pe.revS) out.poles.push(this.poleLabel(pe.secondary)); }
        out.hint = this.hintText(p);
        const f = p.facts;
        if (f) {
            if (f.family && f.family.discovered) out.facts.push(this._t('dlg2.fact.fam.' + f.family.status, null, f.family.status));
            if (f.favClub && f.favClub.discovered) out.facts.push(this._t('dlg2.fact.club', { club: this._favName(f.favClub.clubId) || this._t('dlg.favclub.none', null, 'a club back home') }, 'Boyhood club: {club}'));
            if (f.hobby && f.hobby.discovered) out.facts.push(this._t('dlg2.fact.hobby', { hobby: this.locVocab(f.hobby.name) }, 'Into {hobby}'));
        }
        out.notes = (Array.isArray(p.diary) ? p.diary : []).slice(-this.DIARY_SHOWN).reverse().map(e => this.diaryText(e, p));
        return out;
    },

    // ---- choice fit and the five reactions ----
    // What you say suits some men and rubs others the wrong way. Each choice carries a fit per pole
    // (the Choices sheet, -2..+2, blank = 0); his primary pole counts double, his secondary once. The
    // total gives one of five reactions. `lines` is the order his reply is looked for in (a sheet's
    // outcome column; rows without one count as 'any').
    REACTION: {
        great:   { bond: 4,  agent: 3,  lines: ['great', 'good', 'any'] },
        good:    { bond: 2,  agent: 1,  lines: ['good', 'any'] },
        neutral: { bond: 1,  agent: 0,  lines: ['neutral', 'any', 'good'] },
        bad:     { bond: 0,  agent: -1, lines: ['bad', 'any'] },
        awful:   { bond: -2, agent: -3, lines: ['awful', 'bad', 'any'] },
    },
    reactionFor(score) { return score >= 2 ? 'great' : score === 1 ? 'good' : score === 0 ? 'neutral' : score === -1 ? 'bad' : 'awful'; },
    fitOf(scene, choice) { const r = this.choiceRow(scene, choice); return (r && r.fit) || null; },
    fitScore(p, scene, choice) { return this.react(p, scene, choice).score; },
    // { reaction, score, drove }: drove = the pole that did most to cause it (the primary on a tie),
    // null when neither of his poles cares about these words
    react(p, scene, choice) {
        const row = this.choiceRow(scene, choice), fit = (row && row.fit) || {}, pe = this.ensurePersonality(p);
        const a = (fit[pe.primary] || 0) * 2, b = fit[pe.secondary] || 0;
        // the sheet's "all" column: a score every client gets (a day off suits anyone), and a day off
        // lands harder still on a man in a slump
        let flat = (row && row.all) || 0;
        if (choice === 'hobby' && flat && p.morale && typeof moraleAvg === 'function' && moraleAvg(p) < this.SLUMP_BELOW) flat += 1;
        const drove = !a && !b ? null : Math.abs(b) > Math.abs(a) ? pe.secondary : pe.primary;
        return { reaction: this.reactionFor(a + b + flat), score: a + b + flat, drove };
    },
    SLUMP_BELOW: 40,
    // The relationship side of a reaction.
    //   bondOnly: complaints move only the bond (their own mechanics already move his morale)
    //   fixed:    the choice has an effect of its own (a paid night out, a promised bonus); that effect
    //             IS the neutral outcome, so only the difference from neutral is added on top
    _applyReaction(p, reaction, opts) {
        opts = opts || {};
        const R = this.REACTION[reaction] || this.REACTION.neutral, N = this.REACTION.neutral;
        const bond = R.bond - (opts.fixed ? N.bond : 0), agent = opts.bondOnly ? 0 : R.agent - (opts.fixed ? N.agent : 0);
        if (bond) this.addBond(p, bond, opts.why);
        if (agent && p.morale) p.morale.agent = Math.max(0, Math.min(100, p.morale.agent + agent));
    },
    // his reply rows for a reaction, in the order REACTION names them. Falls back to every row, so
    // a thin sheet never leaves him speechless.
    _rowsFor(rows, reaction) {
        for (const tag of (this.REACTION[reaction] || this.REACTION.neutral).lines) {
            const hit = rows.filter(r => (r.outcome || 'any') === tag);
            if (hit.length) return hit;
        }
        return rows;
    },
    // After any conversation: a great or awful reaction goes into the diary and reveals the pole that
    // caused it; otherwise the modest chance that he simply opens up. Returns the revealed label or null.
    _afterTalk(p, rx, scene, choice) {
        const strong = !!rx && (rx.reaction === 'great' || rx.reaction === 'awful');
        if (strong) this.addDiary(p, 'dlg2.diary.' + rx.reaction, { scene, choice });
        this._remember(p, scene, choice, rx);
        return this._maybeReveal(p, strong ? rx.drove : null);
    },
    // reveal exactly this pole if he has it and it is still hidden (no chance roll); the label or null
    _reveal(p, pole) {
        const pe = this.ensurePersonality(p);
        const which = pe.primary === pole && !pe.revP ? 'revP' : pe.secondary === pole && !pe.revS ? 'revS' : null;
        if (!which) return null;
        pe[which] = true; this.addDiary(p, 'dlg2.diary.reveal', { pole });
        return this.poleLabel(pole);
    },

    // ---- bond (career-long trust; slow, mostly earned at big moments) ----
    TIERS: [[75, 'Family'], [50, 'Confidant'], [25, 'Trusted'], [0, 'Business']],
    // agency reputation for seeing a client into retirement, by the tier the bond had reached:
    // the full reward only for the closest bond, a little for the tier below, nothing under that
    FAREWELL_REP: { Family: 3, Confidant: 1 },
    bondOf(p) {
        if (p.bond == null) {
            // seed from how he currently feels about you, so a settled long-term client
            // doesn't start from zero
            const agent = (p.morale && p.morale.agent) || 50;
            p.bond = Math.max(0, Math.min(10, Math.round((agent - 50) / 5)));
        }
        return p.bond;
    },
    tierOf(bond) { for (const [min, name] of this.TIERS) if (bond >= min) return name; return 'Business'; },
    tierName(p) { return this.tierOf(this.bondOf(p)); },
    // `why` is a key: 'dlg.why.<why>' holds the reason his mail gives, in every language
    addBond(p, delta, why) {
        if (!p || p.agentId !== 'me') return;
        const before = this.bondOf(p);
        p.bond = Math.max(0, Math.min(100, before + delta));
        const tb = this.tierOf(before), ta = this.tierOf(p.bond);
        if (ta !== tb && p.bond > before) {
            GameState.addLog(I18n.t('dlg.bond.log', { name: p.name, tier: this.tierLabel(ta) }), 'morale');
            // growing trust loosens the tongue: crossing a tier, he volunteers something personal
            const vol = p.archived ? '' : this._volunteerFact(p);
            const rel = I18n.t('dlg.bond.rel.' + ta.toLowerCase());
            const whyTxt = why ? ' (' + this._tk('dlg.why.' + why, why) + ')' : '';
            GameState.addMail({
                playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('dlg.bond.subj', { name: p.name, tier: this.tierLabel(ta) }),
                body: I18n.t('dlg.bond.body', { name: p.name, rel, extra: whyTxt + vol }), ttl: 4
            });
        }
        // a big shared moment at Confidant+ sometimes moves him to give something back (Phase 4)
        if (delta > 0 && this._maybeThanks) this._maybeThanks(p, delta);
    },
    // Trusted+ perk: he gives you more time before taking a complaint further
    patienceBonusWeeks(p) { return this.bondOf(p) >= 25 ? 2 : 0; },

    // ---- line picking ----
    // How this client addresses you when {agent} appears in a line: first-name terms once the bond
    // reaches Trusted (25+), but the formal "Mr/Mrs <surname>" (Herr/Frau in German) while it is still
    // only Business. Falls back to the full name when no gender was chosen (e.g. an older save).
    _agentAddress(p) {
        const full = (GameState.agentName && GameState.agentName()) || '';
        if (!full) return this._t('dlg.addr.boss', null, 'boss');
        const parts = full.split(/\s+/), first = parts[0];
        if (!p || this.bondOf(p) >= 25) return first;   // Trusted and up -> first name
        const gender = (GameState.agency && GameState.agency.agentGender) || '';
        const surname = parts.length > 1 ? parts.slice(1).join(' ') : first;
        if (gender === 'male') return this._t('dlg.addr.mr', { surname }, 'Mr {surname}');
        if (gender === 'female') return this._t('dlg.addr.mrs', { surname }, 'Mrs {surname}');
        if (gender === 'other') return this._t('dlg.addr.dear', { name: full }, 'Dear {name}');   // non-binary / prefer not to say
        return full;
    },
    fill(text, p, extra) {
        const club = (typeof Clubs !== 'undefined') && Clubs.getClubById(effectiveClubId(p));
        const agent = this._agentAddress(p);
        // Italian and French bend the little word in front of a name ("l'Amsterdam", "d'Alex"): every
        // inserted value is marked, and I18n.agree settles those words at the end (js/i18n.js)
        const mk = (typeof I18n !== 'undefined' && I18n.mark) ? I18n.mark() : '';
        let out = String(text)
            .replace(/\{first\}/g, () => mk + ((p.name || '').split(' ')[0] || p.name))
            .replace(/\{name\}/g, () => mk + (p.name || ''))
            .replace(/\{club\}/g, () => mk + (club ? club.name : this._t('dlg.club.none', null, 'the club')))
            .replace(/\{agent\}/g, () => mk + agent)
            .replace(/\{position\}/g, () => mk + (p.position || ''));
        const pk = this._pack();
        if (extra) for (const k of Object.keys(extra)) {
            let v = extra[k];
            // localize discovered "vocabulary" values (hobby, keepsake, occasion, ...) at fill time,
            // so a value stored/generated in one language still reads right in the current locale
            if (pk && pk.vocab && pk.vocab[v]) v = pk.vocab[v];
            // a value that opens a sentence ("…already paid for. {thing}.") starts with a capital;
            // after a trailing-off "..." it stays lowercase
            const s = String(v), cap = s.charAt(0).toUpperCase() + s.slice(1);
            out = out.replace(new RegExp('\\{' + k + '\\}', 'g'), (m, off, str) => mk + (/(?:^|(?<!\.)[.!?]\s+)[¡¿]?$/.test(str.slice(0, off)) ? cap : s));
        }
        return mk ? I18n.agree(out) : out;
    },
    // Translated dialogue lives in parallel data files (js/dialogue-data-<loc>.js, e.g. `DIALOGUE_DE`),
    // keyed by the same stable line ids; any line without a translation falls back to the English
    // workbook text, so a pack may lag the workbook safely. Those files declare a top-level const and
    // load BEFORE this one, so they can neither self-register nor be read off globalThis - hence the
    // explicit probes. Adding a language is one line here plus the data file.
    _packFor(loc) {
        if (loc === 'de') return typeof DIALOGUE_DE !== 'undefined' ? DIALOGUE_DE : null;
        if (loc === 'es') return typeof DIALOGUE_ES !== 'undefined' ? DIALOGUE_ES : null;
        if (loc === 'fr') return typeof DIALOGUE_FR !== 'undefined' ? DIALOGUE_FR : null;
        if (loc === 'pt') return typeof DIALOGUE_PT !== 'undefined' ? DIALOGUE_PT : null;
        if (loc === 'it') return typeof DIALOGUE_IT !== 'undefined' ? DIALOGUE_IT : null;
        if (loc === 'nl') return typeof DIALOGUE_NL !== 'undefined' ? DIALOGUE_NL : null;
        return null;
    },
    // The active locale's dialogue pack, or null under English / an untranslated locale.
    _pack() { return this._packFor((typeof I18n !== 'undefined' && I18n.locale) || 'en'); },
    _locTxt(row) { const pk = this._pack(); return (pk && pk.lines && pk.lines[row.id]) || row.text; },
    // Locale text for a line the ENGINE builds, with the English source as the fallback when no
    // i18n is loaded at all (headless tests).
    _t(key, vars, en) {
        if (typeof I18n !== 'undefined' && I18n.t) return I18n.t(key, vars);
        return String(en).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? vars[k] : m));
    },
    // localized "{n} appearances" / "{n} career goals" milestone label (frozen when the moment is queued)
    _mileText(kind, n, nation) {
        const pk = this._pack();
        if (pk && pk.mile && pk.mile[kind]) return pk.mile[kind].replace('{n}', n);
        if (kind === 'caps' || kind === 'intlgoals') {
            const lbl = pk && pk.mile && pk.mile[kind];
            return lbl ? lbl.replace('{n}', n).replace('{nation}', nation || '') : (kind === 'caps' ? `${n} caps for ${nation}` : `${n} goals for ${nation}`);
        }
        return kind === 'apps' ? `${n} appearances` : `${n} career goals`;
    },
    // localized display for the identifier-keyed engine values (personality poles, bond tiers, services);
    // each falls back to its English source, so the underlying keys stay stable for the game logic
    _tk(key, fallback) { const s = (typeof I18n !== 'undefined') ? I18n.t(key) : key; return s === key ? fallback : s; },
    poleLabel(key) { return this._tk('dlg.pers.' + key, this.POLE_LABEL[key] || key); },
    tierLabel(name) { return this._tk('dlg.tier.' + String(name).toLowerCase(), name); },
    serviceLabel(kind) { return this._tk('dlg.svc.' + kind, (this.SERVICES[kind] || {}).label); },
    locVocab(v) { const pk = this._pack(); return (pk && pk.vocab && pk.vocab[v]) || v; },
    // ---- line conditions (the workbook's optional columns; blank = always) ----
    // ctx: { round, after: 'choice:reaction', kind: the talk whose last outcome a line may ask about }
    // 'good' covers good and great, 'bad' covers bad and awful; any other band must match exactly.
    _bandOk(want, got) { return !!got && (want === got || (want === 'good' && got === 'great') || (want === 'bad' && got === 'awful')); },
    // does the agent KNOW it: a revealed pole, a fact he has told you
    poleKnown(p, pole) { const pe = p && p.personality; return !!pe && ((pe.revP && pe.primary === pole) || (pe.revS && pe.secondary === pole)); },
    factKnown(p, fact) {
        const f = p && p.facts; if (!f) return false;
        if (fact === 'favclub') return !!(f.favClub && f.favClub.discovered && this._favName(f.favClub.clubId));   // an unnamed club back home cannot be talked about
        const k = fact === 'family' ? f.family : fact === 'hobby' ? f.hobby : fact === 'ambition' ? f.ambition : null;
        return !!(k && k.discovered);
    },
    _condOk(r, p, ctx) {
        ctx = ctx || {};
        if (r.round != null && r.round !== (ctx.round || 1)) return false;
        if (r.after) {
            const want = r.after.split(':'), got = String(ctx.after || '').split(':');
            if ((want[0] !== 'any' && want[0] !== got[0]) || !this._bandOk(want[1], got[1])) return false;
        }
        if (r.needPole && !this.poleKnown(p, r.needPole)) return false;
        if (r.needFact && !this.factKnown(p, r.needFact)) return false;
        if (r.bondMin != null || r.bondMax != null) {
            const b = this.bondOf(p);
            if ((r.bondMin != null && b < r.bondMin) || (r.bondMax != null && b > r.bondMax)) return false;
        }
        if (r.moraleMin != null || r.moraleMax != null) {
            const m = (p.morale && p.morale.club != null) ? p.morale.club : 60;
            if ((r.moraleMin != null && m < r.moraleMin) || (r.moraleMax != null && m > r.moraleMax)) return false;
        }
        if (r.lastOutcome) {
            const want = r.lastOutcome.split(':'), mem = (p.talkMem && p.talkMem.last) || {};
            const got = want.length === 2 ? mem[(ctx.kind || '') + ':' + want[0]] : mem[ctx.kind || ''];
            if (!this._bandOk(want[want.length - 1], got)) return false;
        }
        return true;
    },
    // A line that only exists because of what you know or what he remembers is picked more often when
    // it is allowed (SPECIFIC_SHARE); so is a line written for the bond tier you are at, a little less
    // (TIER_SHARE). Both only while there is one he has not said lately, so they never loop.
    _isSpecific(r) { return !!(r.lastOutcome || r.needPole || r.needFact); },
    _isTier(r) { return (r.bondMin != null || r.bondMax != null) && !this._isSpecific(r); },
    SPECIFIC_SHARE: 0.65, TIER_SHARE: 0.35,
    // Lines whose conditions hold; of those, prefer the ones written for his personality over generic
    // ones, and avoid anything he has said recently. Falls back gracefully: personality pool -> any
    // pool -> ignore the seen-filter. A line whose conditions fail is never said.
    _pick(rows, p, extra, ctx) {
        const pe = this.ensurePersonality(p);
        const seen = p._linesSeen || [];
        rows = rows.filter(r => this._condOk(r, p, ctx));
        const unsaid = r => !seen.includes(r.id);
        const special = rows.filter(r => this._isSpecific(r) && unsaid(r)), tier = rows.filter(r => this._isTier(r) && unsaid(r));
        if (special.length && special.length < rows.length && Rng.next() < this.SPECIFIC_SHARE) rows = special;
        else if (tier.length && tier.length < rows.length && Rng.next() < this.TIER_SHARE) rows = tier;
        const mine = rows.filter(r => r.personality === pe.primary || r.personality === pe.secondary);
        const generic = rows.filter(r => r.personality === 'any');
        let pool = mine.length && Rng.next() < 0.75 ? mine : generic;
        if (!pool.length) pool = mine.length ? mine : rows;
        if (!pool.length) return null;
        let fresh = pool.filter(unsaid);
        // everything in that pool said lately: something unsaid from the other pool; and when he has
        // said it all, the line he said longest ago, so nothing is ever said twice running
        if (!fresh.length) fresh = (pool === mine ? generic : pool === generic ? mine : []).filter(unsaid);
        if (!fresh.length) {
            const all = mine.concat(generic.filter(r => !mine.includes(r)));
            if (all.length > 1) fresh = [all.slice().sort((x, y) => seen.lastIndexOf(x.id) - seen.lastIndexOf(y.id))[0]];
        }
        const row = (fresh.length ? fresh : pool)[Math.floor(Rng.next() * (fresh.length ? fresh.length : pool.length))];
        p._linesSeen = seen.concat(row.id).slice(-40);
        return { id: row.id, text: this.fill(this._locTxt(row), p, extra) };
    },

    // ---- the buttons (Choices sheet) ----
    choiceRow(scene, choice) { return (DIALOGUE_DATA.choices || []).find(c => c.scene === scene && c.choice === choice) || null; },
    // p (and extra) are optional: with a client the label and hint are filled in ({favclub}, {hobby},
    // {cost}) and what you say is picked for him (a variant that fits the bond, not the one used last)
    choiceLabel(scene, choice, p, extra) {
        const r = this.choiceRow(scene, choice);
        const de = this._pack();
        const dc = de && de.choices && de.choices[scene + '|' + choice];
        const say = this.sayFor(scene + ':' + choice, p, extra);
        let label = (dc && dc.label) || (r ? r.label : choice), hint = (dc && dc.hint) || (r ? r.hint : '');
        if (p && /\{/.test(label + hint)) { label = this.fill(label, p, extra); hint = this.fill(hint, p, extra); }
        return { label, hint, say };
    },
    // what a paid choice costs him... you: 'small' is a small gift's price, 'visit' the trip to his country
    choiceCost(p, scene, choice) {
        const r = this.choiceRow(scene, choice);
        if (!r || !r.cost) return 0;
        return r.cost === 'visit' ? this.visitCost(p) : r.cost === 'course' ? this.SERVICES.language.cost : Agency.giftCost('small', p);
    },
    // the values a choice's label, hint and spoken line may use
    _choiceExtra(p, scene, choice) {
        const f = p.facts || {}, x = {};
        if (f.favClub && this._favName(f.favClub.clubId)) x.favclub = this._favName(f.favClub.clubId);
        if (f.hobby && f.hobby.name) x.hobby = f.hobby.name;
        const cost = this.choiceCost(p, scene, choice);
        if (cost) x.cost = ((typeof UI !== 'undefined' && UI.cur) ? UI.cur() : '€') + ((typeof UI !== 'undefined' && UI.money) ? UI.money(cost) : String(cost));
        return x;
    },
    // ---- proposals that unlock with what you know ----
    // A scene shows at most MAX_EXTRA of them and never more than MAX_CHOICES buttons in all. The sheet
    // says when one appears (needPole = that pole is REVEALED, needFact, bondMin, and a cost you must be
    // able to pay); the few rules a sheet cannot express are below.
    EXTRA: { complaint: ['numbers', 'cover', 'favclub', 'family', 'hobby', 'trust'], checkin: ['favclub'], postloss: ['hobby'], moment: ['cover'], spotlight: ['cover'] },
    MAX_EXTRA: 2, MAX_CHOICES: 5,
    PROPOSAL_COOLDOWN: { favclub: 52, family: 26, hobby: 26, cover: 52 },   // weeks before the same idea can be floated again
    _unlocked(p, scene, choice, ctx) {
        const r = this.choiceRow(scene, choice); if (!r) return false;
        if (r.needPole && !this.poleKnown(p, r.needPole)) return false;
        if (r.needFact && !this.factKnown(p, r.needFact)) return false;
        if (r.bondMin != null && this.bondOf(p) < r.bondMin) return false;
        if (r.cost && GameState.agency && GameState.agency.balance < this.choiceCost(p, scene, choice)) return false;
        const cd = this.PROPOSAL_COOLDOWN[choice], used = p._propAbs && p._propAbs[choice];
        if (cd && used != null && GameState.absWeek() - used < cd) return false;
        if (choice === 'family') {   // "fly them over" only means something away from home
            const club = Clubs.getClubById(effectiveClubId(p)), home = (p.facts && p.facts.home) || this._homeCountryOf(p);
            if (!club || club.country === home) return false;
        }
        if (choice === 'trust') {    // a promise you kept, and not one already cashed in on this complaint
            const m = p.talkMem && p.talkMem.promises;
            if (!m || !(m.kept > 0) || m.lastBroken || (ctx && ctx.case && ctx.case.trustUsed)) return false;
        }
        if (choice === 'numbers' && (p.pledge || !p.clubId)) return false;   // one pledge at a time, and he needs a club to pay it
        return true;
    },
    _usedProposal(p, choice) { if (this.PROPOSAL_COOLDOWN[choice]) (p._propAbs = p._propAbs || {})[choice] = GameState.absWeek(); },
    extraChoices(p, scene, baseCount, ctx) {
        const room = Math.min(this.MAX_EXTRA, this.MAX_CHOICES - baseCount);
        if (room <= 0) return [];
        const ok = (this.EXTRA[scene] || []).filter(k => this._unlocked(p, scene, k, ctx));
        if (ok.length <= room) return ok;
        // more ideas than room: the ones that needed a reveal come first (they are the rarest), the
        // rest in a shuffled order so it is not always the same two
        const rare = ok.filter(k => (this.choiceRow(scene, k) || {}).needPole), rest = ok.filter(k => !rare.includes(k));
        for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Rng.next() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
        return rare.concat(rest).slice(0, room);
    },

    // ---- what YOU say (the workbook's Say sheet) ----
    // The agent's spoken line for a "scene:choice" key: full prose, so your side of the chat reads like
    // real speech instead of a stage direction. Always go through sayFor rather than reading the sheet:
    // the promise and bonus sub-choices are built in the interface.
    //   without a client: variant 1, the default (and the line the six translations were made from)
    //   with a client:    a variant whose tone fits the bond (formal under 25, friendly from 25) and that
    //                     is not the one used last for that choice; filled with his names and facts
    // A locale pack keys its lines "scene:choice" (variant 1) and may add "scene:choice#2"; a variant
    // without a translation is said as the translated variant 1, never in English.
    SAY_FRIENDLY_FROM: 25,
    _sayRows(key) {
        const i = key.indexOf(':'), scene = key.slice(0, i), choice = key.slice(i + 1);
        return (DIALOGUE_DATA.say || []).filter(r => r.scene === scene && r.choice === choice);
    },
    sayFor(key, p, extra) {
        const rows = this._sayRows(key);
        if (!rows.length) return '';
        let row = rows.find(r => r.variant === 1) || rows[0];
        if (p && rows.length > 1) {
            const tone = this.bondOf(p) >= this.SAY_FRIENDLY_FROM ? 'friendly' : 'formal';
            const fits = rows.filter(r => !r.tone || r.tone === tone);
            const last = p._sayLast && p._sayLast[key];
            const pool = fits.filter(r => r.variant !== last);
            const from = pool.length ? pool : fits.length ? fits : rows;
            row = from[Math.floor(Rng.next() * from.length)];
            (p._sayLast = p._sayLast || {})[key] = row.variant;
        }
        const pk = this._pack();
        const text = (pk && pk.say && (pk.say[key + '#' + row.variant] || pk.say[key])) || row.text;
        return p ? this.fill(text, p, extra) : text;
    },
    // every default line by key (variant 1): what the translation packs are checked against
    get SAY() {
        const out = {};
        (DIALOGUE_DATA.say || []).forEach(r => { if (r.variant === 1) out[r.scene + ':' + r.choice] = r.text; });
        return out;
    },

    // ---- what he remembers of your talks ----
    //   last      how the last talk of each kind went ('complaint' and 'complaint:pushback'), for lines with lastOutcome
    //   tone      how you tend to speak to him: harsh / warm / generous
    //   promises  kept and broken (complaint promises and pledges); lastBroken = the latest one was broken
    //   awfulSeason  awful reactions this season: the second one dents his trust
    ensureMem(p) {
        if (!p.talkMem) p.talkMem = { last: {}, tone: { harsh: 0, warm: 0, generous: 0 }, awfulSeason: { year: GameState.seasonStartYear, n: 0 }, promises: { kept: 0, broken: 0 } };
        return p.talkMem;
    },
    TONE: {
        harsh: ['pushback', 'deflect', 'space', 'decline', 'overrule', 'honest', 'stand'],
        warm: ['listen', 'sit', 'quiet', 'praise', 'favclub', 'cherish', 'reassure', 'agree', 'straight', 'trust', 'wishwell', 'apologise'],
        generous: ['tab', 'bonus', 'there', 'flowers', 'attend', 'gift', 'family', 'hobby', 'cover'],
    },
    DOUBLE_AWFUL: { bond: -3, soonerWeeks: 2 },
    _remember(p, scene, choice, rx) {
        const m = this.ensureMem(p);
        for (const t of Object.keys(this.TONE)) if (this.TONE[t].includes(choice)) m.tone[t] = (m.tone[t] || 0) + 1;
        if (!rx) return;
        m.last[scene] = rx.reaction; m.last[scene + ':' + choice] = rx.reaction;
        if (rx.reaction !== 'awful') return;
        // two awful reactions in one season dent his trust: a little bond, and his next complaint comes sooner
        const year = GameState.seasonStartYear;
        if (!m.awfulSeason || m.awfulSeason.year !== year) m.awfulSeason = { year, n: 0 };
        m.awfulSeason.n += 1;
        if (m.awfulSeason.n === 2) {
            this.addBond(p, this.DOUBLE_AWFUL.bond);
            p._complaintSooner = this.DOUBLE_AWFUL.soonerWeeks;
            this.addDiary(p, 'dlg2.diary.trustDent', {});
        }
    },
    // a promise kept or broken (a complaint promise or a pledge): he does not forget either
    notePromise(p, kept) {
        const m = this.ensureMem(p).promises;
        if (kept) m.kept += 1; else m.broken += 1;
        m.lastBroken = !kept;
        this.addDiary(p, kept ? 'dlg2.diary.promiseKept' : 'dlg2.diary.promiseBroken', {});
    },

    // ---- pledges: a promise made in conversation, outside a formal complaint promise ----
    // 'raise': his wage 10% up within 26 weeks (a renewal or a move does it). Checked weekly.
    // 'move': a new club within a year (itchy feet). 'home': a club in his own country within a year (homesick).
    // 'moveSoon': a new club right away (itchy feet, December 2026): by the end of the transfer window, the
    // open one if it has SOON_MIN_WEEKS or more to run, else the next. Bolder, so a broken one costs more.
    PLEDGE: {
        raise: { rise: 0.10, weeks: 26, keptBond: 4, keptAgent: 6, brokenBond: -4, brokenAgent: -10 },
        move: { weeks: 52, keptBond: 4, keptAgent: 6, brokenBond: -4, brokenAgent: -10 },
        moveSoon: { window: true, keptBond: 5, keptAgent: 8, brokenBond: -5, brokenAgent: -12 },
        home: { weeks: 52, keptBond: 5, keptAgent: 6, brokenBond: -4, brokenAgent: -10 },
    },
    SOON_MIN_WEEKS: 3,
    // the last week of the window a 'moveSoon' pledge runs to (windows: weeks 1-6 and 28-33)
    _soonDue() {
        const y = GameState.seasonStartYear, w = GameState.week, aw = GameState.absWeek();
        const ends = [y * 52 + 6, y * 52 + 33, (y + 1) * 52 + 6, (y + 1) * 52 + 33];
        const open = typeof GameState.isTransferWindowOpen === 'function' ? GameState.isTransferWindowOpen(w) : ((w >= 1 && w <= 6) || (w >= 28 && w <= 33));
        return ends.find(e => e >= aw && (!open || e - aw >= this.SOON_MIN_WEEKS)) || aw + 26;
    },
    makePledge(p, type) {
        if (p.pledge || !this.PLEDGE[type]) return false;
        const P = this.PLEDGE[type];
        p.pledge = { type, wage: p.wage || 0, clubId: p.clubId || null, dueAbs: P.window ? this._soonDue() : GameState.absWeek() + P.weeks };
        return true;
    },
    // the chat's note on a pledge, and where to find it again (the notebook: Agency.openPromises)
    _pledgeNote(text) { return text + ' ' + this._t('dlg2.note.pledgeWhere', null, 'It is listed under Clients › Promises.'); },
    _pledgeKept(p, g) {
        const P = this.PLEDGE[g.type], club = Clubs.getClubById(p.clubId);
        if (g.type === 'raise') return g.wage > 0 && (p.wage || 0) >= g.wage * (1 + P.rise) - 0.5;
        if (g.type === 'move' || g.type === 'moveSoon') return !!p.clubId && p.clubId !== g.clubId;
        if (g.type === 'home') return !!club && p.clubId !== g.clubId && club.country === ((p.facts && p.facts.home) || this._homeCountryOf(p));
        return false;
    },
    // A pledge is kept the moment the move or the new contract goes through (Agency._finalizeTransfer,
    // acceptRenewal), so it leaves the notebook at once with its mail. Until Dec 2026 only the weekly
    // tick noticed, a week late when the move completed after it.
    settleKeptPledge(p) { if (p && p.pledge && this.PLEDGE[p.pledge.type] && this._pledgeKept(p, p.pledge)) this._pledgeTick(p); },
    _pledgeTick(p) {
        const g = p.pledge; if (!g) return;
        const P = this.PLEDGE[g.type]; if (!P) { delete p.pledge; return; }
        const kept = this._pledgeKept(p, g);
        if (!kept && GameState.absWeek() < g.dueAbs) return;
        delete p.pledge;
        this.notePromise(p, kept);
        this.addBond(p, kept ? P.keptBond : P.brokenBond, kept ? 'keptWord' : undefined);
        if (p.morale) p.morale.agent = Math.max(0, Math.min(100, p.morale.agent + (kept ? P.keptAgent : P.brokenAgent)));
        const k = kept ? 'dlg2.pledge.kept' : 'dlg2.pledge.broken';
        const what = this._t('dlg2.pledge.what.' + g.type, null, g.type);
        GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: this._t(k + 'Subj', { name: p.name }, k), body: this._t(k + 'Body', { name: p.name, what }, k), ttl: 5 });
    },

    // =================================================== complaint scene
    // Launched from the client's open-case card ("Talk to him"). One conversation per cooldown
    // window, stage 1 and 2 only; at stage 3 talking is over by design.
    canTalk(p) {
        const c = p.moraleCase;
        if (!c || c.stage > 2) return { ok: false, reason: 'no case' };
        const aw = GameState.absWeek();
        const cdWeeks = (typeof MORALE !== 'undefined' ? MORALE.TALK_COOLDOWN_WEEKS : 4);
        if (p._talkCooldownAbs != null && aw - p._talkCooldownAbs < cdWeeks)
            return { ok: false, reason: 'cooldown', weeksLeft: Math.ceil(cdWeeks - (aw - p._talkCooldownAbs)) };
        return { ok: true };
    },
    buildComplaintScene(p) {
        const c = p.moraleCase; if (!c) return null;
        const stage = String(Math.min(2, c.stage));
        const opens = DIALOGUE_DATA.complaint.filter(r => r.beat === 'open'
            && (r.dim === c.dim || r.dim === 'any') && (r.stage === stage || r.stage === 'any'));
        const open = this._pick(opens, p, null, { kind: 'complaint' });
        let keys = (c.stage === 1 ? ['listen', 'promise', 'pushback', 'deflect'] : ['listen', 'pushback'])
            .filter(k => k !== 'promise' || (!c.promise && Agency.validPromiseTypes(p).length));
        // at Confidant and up you can say it as a friend: that takes the place of the plain pushback
        if (this._unlocked(p, 'complaint', 'straight', { case: c })) keys = keys.map(k => k === 'pushback' ? 'straight' : k);
        keys = keys.concat(this.extraChoices(p, 'complaint', keys.length, { case: c }));
        const choices = keys.map(k => ({ key: k, ...this.choiceLabel('complaint', k, p, this._choiceExtra(p, 'complaint', k)) }));
        return { kind: 'complaint', playerId: p.id, dim: c.dim, stage: c.stage, open, choices };
    },
    // Whether pushing back lands. Deterministic and learnable: professionals respect a straight
    // answer, hotheads never take it, everyone else needs real trust behind it.
    _pushbackWorks(p) {
        if (this.hasTrait(p, 'hothead')) return { good: false, drove: 'hothead' };
        if (this.hasTrait(p, 'professional')) return { good: true, drove: 'professional' };
        return { good: this.bondOf(p) >= 50, drove: null };
    },
    // Apply a complaint-scene choice. Returns { reply: {id,text}, ok, revealed, closed }.
    // For 'promise', promiseType must be one of Agency.validPromiseTypes(p).
    resolveComplaint(p, choiceKey, promiseType) {
        const c = p.moraleCase; if (!c) return { ok: false, message: I18n.t('dlg.talk.noCase') };
        const aw = GameState.absWeek();
        const M = (typeof MORALE !== 'undefined') ? MORALE : { TALK_AGENT_BONUS: 6 };
        const replies = (choice, outcome) => DIALOGUE_DATA.complaint.filter(r => r.beat === 'reply'
            && r.choice === choice && (r.outcome === outcome || r.outcome === 'any'));
        // listen and deflect take their reaction from who he is; it moves only the bond and picks his
        // reply, on top of what the choice itself does. Pushback keeps its own rule (see _pushbackWorks).
        let rx = (choiceKey === 'listen' || choiceKey === 'deflect') ? this.react(p, 'complaint', choiceKey) : null;
        let closed = false, note = null;
        const firstListen = !c.listened, extra = this._choiceExtra(p, 'complaint', choiceKey);
        const snap = this._snap(p, c.dim);   // his numbers before this round (an apology takes back half of what it cost)

        if (choiceKey === 'listen') {
            // being heard helps most the first time; saying it again to the same complaint only goes so far
            p.morale.agent = Math.min(100, p.morale.agent + (c.listened ? (M.TALK_AGENT_REPEAT != null ? M.TALK_AGENT_REPEAT : 2) : (M.TALK_AGENT_BONUS || 6)));
            c.listened = true;
            c.sinceAbsWeek += 2;                       // being heard buys patience
            p._spillPauseUntilAbs = aw + (M.SPILL_LISTEN_PAUSE_WEEKS || 4);   // ...and he stops blaming you for a while
            GameState.addLog(I18n.t('dlg.talk.through', { name: p.name }), 'morale');
        } else if (choiceKey === 'promise') {
            const r = Agency.makePromise(p, promiseType);
            if (!r.ok) return { ok: false, message: r.message };
        } else if (choiceKey === 'pushback') {
            const res = this._pushbackWorks(p);
            // a professional takes it best, a hothead worst; anyone else it depends on the trust between you
            rx = { reaction: res.drove ? (res.good ? 'great' : 'awful') : (res.good ? 'good' : 'bad'), score: null, drove: res.drove };
            if (res.good) {
                p.moraleCase = null; closed = true;    // he accepts your view; the matter is dropped
                p.morale.agent = Math.min(100, p.morale.agent + 4);
                GameState.addLog(I18n.t('dlg.talk.resolved', { name: p.name }), 'morale');
            } else {
                p.morale[c.dim] = Math.max(0, p.morale[c.dim] - 4);
                p.morale.agent = Math.max(0, p.morale.agent - 3);
                c.sinceAbsWeek -= 2;                   // you made it worse
                GameState.addLog(I18n.t('dlg.talk.badly', { name: p.name }), 'morale');
            }
        } else if (choiceKey === 'deflect') {
            c.sinceAbsWeek += 2;                       // bought time
            p.morale.agent = Math.max(0, p.morale.agent - 2);   // at a price
        } else if (choiceKey === 'straight') {
            // said as a friend (Confidant and up): it lands with anyone but a hothead, and even he takes
            // it better from you than he would from a mere agent
            if (this.hasTrait(p, 'hothead')) {
                rx = { reaction: 'bad', score: null, drove: 'hothead' };
                p.morale[c.dim] = Math.max(0, p.morale[c.dim] - 2);
                p.morale.agent = Math.max(0, p.morale.agent - 1);
            } else {
                rx = { reaction: 'great', score: null, drove: this.hasTrait(p, 'professional') ? 'professional' : null };
                p.moraleCase = null; closed = true;
                p.morale.agent = Math.min(100, p.morale.agent + 4);
                GameState.addLog(I18n.t('dlg.talk.resolved', { name: p.name }), 'morale');
            }
        } else if ((this.EXTRA.complaint || []).includes(choiceKey)) {
            // a proposal built on what you know about him: it costs what it costs, and how it lands
            // (his fit) moves the thing he is complaining about and how long he will wait
            const cost = this.choiceCost(p, 'complaint', choiceKey);
            if (cost && GameState.agency.balance < cost) return { ok: false, message: I18n.t('dlg.notEnough', { amt: UI.money(cost) }) };
            if (cost) {
                GameState.agency.balance -= cost; GameState.addFinance('Gifts & relationships', -cost);
                note = this._t('dlg2.note.paid', { amt: UI.money(cost) }, 'On your account (−€{amt}).');
            }
            rx = this.react(p, 'complaint', choiceKey);
            const fx = this.PROPOSAL_EFFECT[rx.reaction];
            p.morale[c.dim] = Math.max(0, Math.min(100, p.morale[c.dim] + fx.dim));
            c.sinceAbsWeek += fx.weeks;
            this._usedProposal(p, choiceKey);
            if (choiceKey === 'trust') c.trustUsed = true;
            if (choiceKey === 'cover') { p._coverBoost = true; note = this._t('dlg2.note.cover', { amt: UI.money(cost) }, 'A cover story is booked (−€{amt}). His next sponsor offer will be worth more.'); }
            if (choiceKey === 'numbers' && this.makePledge(p, 'raise')) note = this._pledgeNote(this._t('dlg2.note.pledge', null, 'You have pledged him a 10% better wage within 26 weeks.'));
        } else {
            return { ok: false, message: I18n.t('dlg.talk.unknownChoice') };
        }
        p._talkCooldownAbs = aw;
        // (playing it down is never a kindness: at best it costs nothing, so its neutral is zero; and
        //  being heard builds the bond once per complaint, not every time you say it again)
        if (rx && !(choiceKey === 'listen' && !firstListen))
            this._applyReaction(p, rx.reaction, { bondOnly: true, fixed: choiceKey === 'deflect', why: (choiceKey === 'pushback' || choiceKey === 'straight') && closed ? 'straightAnswer' : undefined });
        // a promise is not judged by temperament: it is judged when it falls due
        const all = DIALOGUE_DATA.complaint.filter(r => r.beat === 'reply' && r.choice === choiceKey);
        const reply = this._pick(rx ? this._rowsFor(all, rx.reaction) : replies(choiceKey, 'good'), p, extra);
        const revealed = this._afterTalk(p, rx, 'complaint', choiceKey);
        // `outcome` keeps its old two-way meaning for callers: did it go down well or not
        const outcome = !rx ? 'good' : (rx.reaction === 'bad' || rx.reaction === 'awful') ? 'bad' : 'good';
        return { ok: true, reply, outcome, reaction: rx ? rx.reaction : null, revealed, closed, note,
            round2: this.round2For(p, { kind: 'complaint' }, choiceKey, rx, snap) };
    },
    // What a proposal does to the complaint itself, by how it lands: his mood about the thing he is
    // complaining of, and the weeks of patience it buys (or costs).
    PROPOSAL_EFFECT: {
        great: { dim: 8, weeks: 3 }, good: { dim: 4, weeks: 2 }, neutral: { dim: 1, weeks: 0 },
        bad: { dim: -2, weeks: 0 }, awful: { dim: -4, weeks: -1 },
    },

    // =================================================== gift scene
    buildGiftScene(p, tier, diminished) {
        const mood = diminished ? 'diminished' : 'fresh';
        const reacts = DIALOGUE_DATA.gifts.filter(r => r.beat === 'react'
            && (r.tier === tier || r.tier === 'any') && (r.mood === mood || r.mood === 'any'));
        const react = this._pick(reacts, p);
        const choices = ['praise', 'modest'].map(k => ({ key: k, ...this.choiceLabel('gift', k, p) }));
        return { kind: 'gift', playerId: p.id, tier, diminished: !!diminished, react, choices };
    },
    // Your parting words after a gift. A small read on the man: some enjoy the praise, others would
    // rather you kept it grounded (the Choices sheet's fit columns decide who).
    resolveGiftClose(p, choiceKey) {
        const rows = DIALOGUE_DATA.gifts.filter(r => r.beat === 'close' && r.choice === choiceKey);
        const rx = this.react(p, 'gift', choiceKey);
        this._applyReaction(p, rx.reaction);
        const reply = this._pick(this._rowsFor(rows, rx.reaction), p);
        const revealed = this._afterTalk(p, rx, 'gift', choiceKey);
        return { ok: true, reply, reaction: rx.reaction, matched: rx.score > 0, revealed };
    },

    // =================================================== final-day rituals (Phase 2)
    // Which words suit which man is no longer a table in the code: it is the fit columns of the
    // Choices sheet, scored by react() above.
    // The client the ritual scenes are with: the best of your players on the inviting side who
    // actually took the pitch (falls back to any of them if none played).
    featuredClient(m) {
        if (!m || !m.clients || !m.clients.length) return null;
        const inviter = m.clients.some(c => c.side === 'home') ? 'home' : 'away';
        const cands = m.clients.filter(c => c.side === inviter);
        const pool = cands.filter(c => c.played).length ? cands.filter(c => c.played) : cands;
        let best = null, bestAb = -1;
        for (const c of pool) {
            const p = GameState.getPlayer(c.playerId);
            if (p && p.ability > bestAb) { best = p; bestAb = p.ability; }
        }
        return best;
    },
    // The lines for one beat of a final. An international final is played for a country, so the lines that
    // speak of his club ("winning this with THIS club") or name a club opponent stay out of it.
    _finalRows(beat, m) {
        const rows = DIALOGUE_DATA.final.filter(r => r.beat === beat);
        return m && m.kind === 'intl-final' ? rows.filter(r => !/\{opponent\}|\bclub\b/i.test(r.text)) : rows;
    },
    _opponentName(m, p) {
        if (m.kind === 'intl-final') {   // homeId and awayId are nations here, so go by his side
            const c = (m.clients || []).find(x => x.playerId === p.id);
            return (c && c.side === 'home' ? m.awayName : m.homeName) || I18n.t('dlg2.opponent');
        }
        const myClub = effectiveClubId(p);
        const oppId = m.homeId === myClub ? m.awayId : m.homeId;
        const c = (typeof Clubs !== 'undefined') && Clubs.getClubById(oppId);
        return c ? c.name : (typeof findVirtualClub === 'function' && (findVirtualClub(oppId) || {}).name) || this._t('dlg2.opponent', null, 'them');
    },
    // Dressing-room word before kickoff. The result is already banked and CANNOT change here;
    // everything this scene does lands after the final whistle (see buildPostmatchScene).
    buildPrematchScene(p, m) {
        const extra = { opponent: this._opponentName(m, p) };
        const open = this._pick(this._finalRows('pre-open', m), p, extra);
        const choices = ['calm', 'fireup', 'bonus'].map(k => ({ key: k, ...this.choiceLabel('prematch', k, p) }));
        return { kind: 'prematch', playerId: p.id, matchId: m.id, extra, open, choices };
    },
    resolvePrematch(p, scene, choiceKey, bonusTier) {
        const extra = scene.extra;
        // The reaction shows in his reply now, but it is only SETTLED at the final whistle (see
        // buildPostmatchScene), as before: nothing said here can change the result.
        const rx = this.react(p, 'prematch', choiceKey);
        const all = DIALOGUE_DATA.final.filter(r => r.beat === 'pre-reply' && r.choice === choiceKey);
        if (choiceKey === 'bonus') {
            const cost = Agency.giftCost(bonusTier, p);
            if (GameState.agency.balance < cost) return { ok: false, message: I18n.t('dlg.gift.cantCover', { tier: I18n.t('dlg.giftSize.' + bonusTier), amt: UI.money(cost) }) };
            p._finalTalk = { matchId: scene.matchId, choice: 'bonus', reaction: rx.reaction, bonusTier };
        } else {
            p._finalTalk = { matchId: scene.matchId, choice: choiceKey, reaction: rx.reaction };
        }
        const revealed = this._afterTalk(p, rx, 'prematch', choiceKey);
        const bad = rx.reaction === 'bad' || rx.reaction === 'awful';
        return { ok: true, reply: this._pick(this._rowsFor(all, rx.reaction), p, extra), outcome: bad ? 'bad' : 'good', reaction: rx.reaction, revealed };
    },
    // Full time. Settles everything the dressing room set up (the right word, the promised
    // bonus) and opens the party or the consolation. Returns notes for the UI to show first.
    buildPostmatchScene(p, m, won, opts) {
        opts = opts || {};
        const extra = { opponent: this._opponentName(m, p) };
        const notes = [];
        // the game that has just been played, first: his lines never name it
        if (m.homeName && m.awayName && m.hg != null) {
            const comp = typeof Attend !== 'undefined' && Attend._compTitle ? Attend._compTitle(m) : '';
            notes.push(this._t('dlg2.note.fullTime', { home: m.homeName, away: m.awayName, hg: m.hg, ag: m.ag, comp }, 'Full time: {home} {hg}:{ag} {away} ({comp})'));
        }
        const talk = p._finalTalk && p._finalTalk.matchId === m.id ? p._finalTalk : null;
        if (talk) {
            // the dressing-room word lands now. A promised bonus is its own effect (paid below, if they
            // won), so there his temperament only shifts it; `matched` is a save from before reactions.
            const rxn = talk.reaction || (talk.matched ? 'good' : talk.bonusTier ? 'neutral' : 'bad');
            this._applyReaction(p, rxn, { fixed: !!talk.bonusTier });
            if (rxn === 'great' || rxn === 'good') notes.push(this._t('dlg2.note.preGood', null, 'Your word before kickoff steadied him.'));
            else if (rxn === 'bad' || rxn === 'awful') notes.push(this._t('dlg2.note.preBad', null, 'Your word before kickoff did not land with him.'));
            if (talk.bonusTier) {
                if (won) {
                    const cost = Agency.giftCost(talk.bonusTier, p);
                    GameState.agency.balance -= cost;
                    GameState.addFinance('Gifts & relationships', -cost);
                    // an EARNED gift lands half again as hard, and never rings hollow
                    p.morale.agent = Math.min(100, p.morale.agent + Math.round(Agency.giftBoost(talk.bonusTier) * 1.5));
                    this.addBond(p, 3, 'winBonus');
                    GameState.addLog(I18n.t('dlg.gift.paidBonus', { name: p.name, amt: UI.money(cost) }), 'info');
                    notes.push(this._t('dlg2.note.bonusPaid', { tier: I18n.t('dlg.giftSize.' + talk.bonusTier), amt: UI.money(cost) }, 'You kept your promise: the {tier} gift is his (−€{amt}).'));
                } else {
                    notes.push(this._t('dlg2.note.bonusKept', null, 'The win bonus stays in your pocket. Not the way you wanted to save money.'));
                }
            }
            delete p._finalTalk;
        }
        // won the match but a rival's parallel result cost the title: a distinct, gutted-but-proud
        // tone rather than the party OR a plain defeat lament (falls back to loss lines if none exist).
        let beat = won ? 'win-open' : 'loss-open';
        if (opts.titleMissed) {
            notes.push(I18n.t('dlg.titleMissedNote'));
            if (DIALOGUE_DATA.final.some(r => r.beat === 'titlemiss-open')) beat = 'titlemiss-open';
        }
        const open = this._pick(this._finalRows(beat, m), p, extra);
        const sceneKey = won ? 'postwin' : 'postloss';
        let keys = won ? ['toast', 'quiet', 'tab'] : ['sit', 'space', 'speech'];
        keys = keys.concat(this.extraChoices(p, sceneKey, keys.length));   // something you know about him may fit the night
        if (keys.includes('hobby') && p.facts && p.facts.hobby) extra.hobby = p.facts.hobby.name;
        const choices = keys.map(k => ({ key: k, ...this.choiceLabel(sceneKey, k, p, this._choiceExtra(p, sceneKey, k)) }));
        return { kind: 'postmatch', playerId: p.id, matchId: m.id, won, extra, notes, open, choices };
    },
    resolvePostmatch(p, choiceKey, won, extra) {
        const beat = won ? 'win-reply' : 'loss-reply';
        let note = null;
        const sceneKey = won ? 'postwin' : 'postloss';
        const snap = this._snap(p);
        const rx = this.react(p, sceneKey, choiceKey);
        if (choiceKey === 'tab') {
            // the night on you is its own effect; who he is only shifts it
            const cost = Agency.giftCost('medium', p);
            GameState.agency.balance -= cost;
            GameState.addFinance('Gifts & relationships', -cost);
            this.addBond(p, 4, 'nightOnYou');
            p.morale.agent = Math.min(100, p.morale.agent + 4);
            this._applyReaction(p, rx.reaction, { fixed: true });
            note = this._t('dlg.note.tab', { amt: UI.money(cost) }, 'The night is on you (−€{amt}).');
        } else if (choiceKey === 'hobby') {
            // a day away from football, on you (a proposal that needs his hobby known)
            const cost = this.choiceCost(p, sceneKey, 'hobby');
            if (GameState.agency.balance < cost) return { ok: false, message: I18n.t('dlg.notEnough', { amt: UI.money(cost) }) };
            GameState.agency.balance -= cost; GameState.addFinance('Gifts & relationships', -cost);
            this._applyReaction(p, rx.reaction);
            this._usedProposal(p, 'hobby');
            note = this._t('dlg2.note.paid', { amt: UI.money(cost) }, 'On your account (−€{amt}).');
        } else {
            this._applyReaction(p, rx.reaction, { why: rx.score > 0 ? (won ? 'celebrated' : 'consoled') : undefined });
        }
        const all = DIALOGUE_DATA.final.filter(r => r.beat === beat && r.choice === choiceKey);
        const revealed = this._afterTalk(p, rx, sceneKey, choiceKey);
        const outcome = (rx.reaction === 'bad' || rx.reaction === 'awful') ? 'bad' : 'good';
        return { ok: true, reply: this._pick(this._rowsFor(all, rx.reaction), p, extra), outcome, reaction: rx.reaction, revealed, note,
            round2: this.round2For(p, { kind: 'postmatch', won }, choiceKey, rx, snap) };
    },

    // =================================================== retirement farewell (Phase 2)
    // his career, in one line, from the records the game already keeps
    careerMontage(p) {
        const t = (typeof careerTotal === 'function') ? careerTotal(p) : { apps: 0, goals: 0, assists: 0 };
        const seasons = (typeof seasonsActiveLeague === 'function') ? seasonsActiveLeague(p) : 0;
        const clubs = (typeof careerByClub === 'function') ? careerByClub(p).filter(c => !c.youth && c.agg.apps > 0).length : 0;
        const cups = (p.trophies || []).length;
        // French counts 0 as singular ("0 but"), the others as plural
        const fr = typeof I18n !== 'undefined' && I18n.locale === 'fr';
        const bit = (key, n, en) => this._t('dlg2.career.' + key + (n === 1 || (n === 0 && fr) ? 'Sg' : 'Pl'), { n }, en);
        const bits = [];
        if (seasons) bits.push(bit('seasons', seasons, '{n} seasons'));
        if (clubs) bits.push(bit('clubs', clubs, '{n} clubs'));
        bits.push(bit('apps', t.apps, '{n} appearances'), bit('goals', t.goals, '{n} goals'));
        if (cups) bits.push(bit('trophies', cups, '{n} trophies'));
        return bits.join(' · ');
    },
    buildFarewellScene(p) {
        const tier = this.tierOf(this.bondOf(p)).toLowerCase();
        const opens = DIALOGUE_DATA.farewell.filter(r => r.beat === 'open' && (r.tier === tier || r.tier === 'any'));
        const open = this._pick(opens, p);
        const choices = ['career', 'personal'].map(k => ({ key: k, ...this.choiceLabel('farewell', k, p) }));
        // the quiet capstone: he ended his career at the club he supported as a boy
        const f = p.facts;
        const boyhoodNote = (f && f.ambition && f.ambition.type === 'boyhood' && f.ambition.fulfilled)
            ? this._t('dlg.note.boyhood', null, 'He got his wish: his last match came in the shirt he grew up worshipping.') : null;
        return { kind: 'farewell', playerId: p.id, tier, montage: this.careerMontage(p), boyhoodNote, open, choices };
    },
    resolveFarewell(p, choiceKey) {
        const rows = DIALOGUE_DATA.farewell.filter(r => r.beat === 'reply' && r.choice === choiceKey);
        // a star seen out properly reflects on the agency: word gets around you stay to the end.
        // How much depends on how close you were (FAREWELL_REP, by bond tier).
        let note = null;
        const rep = p._farewellDone ? 0 : (this.FAREWELL_REP[this.tierOf(this.bondOf(p))] || 0);
        if (rep) {
            Agency.bumpRep(rep, 'retirement');
            note = this._t('dlg.note.farewellRep', { n: rep }, 'Word gets around: you look after your people to the very end. (+{n} reputation)');
        }
        p._farewellDone = true;
        return { ok: true, reply: this._pick(rows, p), note };
    },

    // =================================================== the facts ledger (Phase 3)
    // Things he has told you: his boyhood club, what drives him, his life outside football.
    // Discovered through Check in (or volunteered once he trusts you), displayed on his page,
    // and paid off later: land his dream move and the game remembers.
    HOBBIES: ['golf', 'fishing', 'gaming', 'chess', 'cooking', 'classic cars', 'photography', 'making music', 'padel', 'poker'],
    TOP5_DIVS: ['PREM', 'LaLiga', 'SerieA', 'BUNDES', 'Ligue1'],
    // the big-five leagues a talent might dream of, and how strongly (the glamour destinations lead)
    // the top-flight leagues a client can dream of joining — displayed via compName (generic by default,
    // or the real name once the real-names pack is imported), so no trademarked name is hard-coded here
    LEAGUE_IDS: ['PREM', 'LaLiga', 'BUNDES', 'SerieA', 'Ligue1'],
    LEAGUE_PULL: { PREM: 4, LaLiga: 3, BUNDES: 3, SerieA: 2, Ligue1: 1.5 },
    BIG5_COUNTRY: { England: 'PREM', Spain: 'LaLiga', Germany: 'BUNDES', Italy: 'SerieA', France: 'Ligue1' },
    // "smaller" football nations whose talents more often dream of a bigger league abroad
    SMALL_LEAGUE_HOMES: ['Netherlands', 'Switzerland', 'Portugal', 'Belgium', 'France'],

    // a boyhood club's name: a game club, or one of the European-cup clubs (virtual); null if unknown
    _favName(id) {
        const c = Clubs.getClubById(id); if (c) return c.name;
        const v = typeof findVirtualClub === 'function' ? findVirtualClub(id) : null;
        return v ? v.name : null;
    },
    _clubName(id) { const c = Clubs.getClubById(id); return c ? c.name : (typeof League !== 'undefined' && League.teamName ? League.teamName(id) : 'his club'); },
    _weightedByRep2(list) { if (!list.length) return null; const t = list.reduce((s, c) => s + c.reputation * c.reputation, 0); let r = Rng.next() * t; for (const c of list) { r -= c.reputation * c.reputation; if (r <= 0) return c.id; } return list[list.length - 1].id; },
    _weightedByRep(list) { if (!list.length) return null; const t = list.reduce((s, c) => s + c.reputation, 0); let r = Rng.next() * t; for (const c of list) { r -= c.reputation; if (r <= 0) return c.id; } return list[list.length - 1].id; },
    // the club he is most associated with: most senior appearances, else where he plays now
    _primaryClub(p) {
        let best = Clubs.getClubById(effectiveClubId(p)) || null, bestApps = -1;
        if (typeof careerByClub === 'function') careerByClub(p).forEach(c => {
            if (c.youth) return; const cl = Clubs.getClubById(c.clubId);
            if (cl && c.agg.apps > bestApps) { best = cl; bestApps = c.agg.apps; }
        });
        return best;
    },
    // Rivalry has no data table, so we use a sound proxy: two established clubs in the SAME country
    // are treated as rivals of each other. It keeps a one-club Basel man from naming FC Zürich (or any
    // big domestic side) as a dream — while a kid at a small club is still free to idolise a giant.
    _isPresumedRival(clubId, p) {
        const cand = Clubs.getClubById(clubId); if (!cand) return false;
        const primary = this._primaryClub(p); if (!primary || primary.id === clubId) return false;
        return cand.country === primary.country && cand.reputation >= 62 && primary.reputation >= 62;
    },

    _homeCountryOf(p) {
        // his nationality when it has a league in the game (created countries too); else where he
        // plays now, else the club he played most for. The AGENCY's country is only the very last
        // resort: falling back to it for a clubless player is what gave a Nigerian scouted in England
        // a Swiss boyhood club.
        if (typeof COUNTRY_DIVS !== 'undefined' && COUNTRY_DIVS[p.nationality]) return p.nationality;
        const c = Clubs.getClubById(effectiveClubId(p));
        if (c) return c.country;
        const prim = this._primaryClub(p);
        if (prim) return prim.country;
        return GameState.homeCountry;
    },
    // a club anyone could have grown up supporting: never a youth/reserve side (nobody owned the
    // "YB U21" kit as a kid) and never a virtual U21 slot
    _senior(c) { return !!c && !(typeof isReserveClub === 'function' && isReserveClub(c.id)) && String(c.id).indexOf('u21:') !== 0; },
    // A European nation without a league in the game still has its clubs in the European cups (the
    // pooled clubs of js/europe-data.js): a Croatian grew up supporting Dinamo Zagreb or Hajduk, not
    // whoever he happens to play for. Pool keys that differ from the nationality name:
    EU_POOL_KEY: { 'Republic of Ireland': 'Ireland', 'Bosnia and Herzegovina': 'Bosnia' },
    _europePool(nat) {
        if (typeof EUROPE_DATA === 'undefined' || !EUROPE_DATA.pools || !nat) return null;
        const pool = EUROPE_DATA.pools[this.EU_POOL_KEY[nat] || nat];
        if (!pool || !pool.clubs || !pool.clubs.length) return null;
        const list = pool.clubs.map(c => c.real ? Clubs.getClubById(c.id) : { id: c.id, reputation: c.rep || 50 }).filter(c => c && this._senior(c));
        return list.length ? list : null;
    },
    _seniorOf(id) { const par = (typeof parentClubForReserve === 'function') ? parentClubForReserve(id) : null; return par ? par.id : id; },
    // His boyhood club. ~19 in 20 it's from his home country; within that, ~8 in 10 it's from the
    // region he came up in (the club he's at now), so a Basel lad supports a Basel-region side, not a
    // crosstown/national rival. Big clubs still collect the most childhood hearts (rep-squared weight).
    NO_HOME_GIANT_SHARE: 0.3,
    _rollFavClub(p) {
        const home = this._homeCountryOf(p);
        const cur = Clubs.getClubById(effectiveClubId(p));
        const regionId = cur ? cur.region : null;
        const notRival = c => this._senior(c) && !this._isPresumedRival(c.id, p);
        // ~1 in 20: a foreign giant idolised from afar
        if (Rng.next() < 0.05) {
            const giants = Clubs.allClubs.filter(c => c.country !== home && c.tier === 1 && c.reputation >= 82 && this._senior(c));
            const g = this._weightedByRep2(giants); if (g) return g;
        }
        // a European nation with no league in the game: one of its clubs from the European cups
        if (!(typeof COUNTRY_DIVS !== 'undefined' && COUNTRY_DIVS[p.nationality])) {
            const eu = this._europePool(p.nationality);
            if (eu) return this._weightedByRep2(eu);
            // a nation the game has no clubs for at all (Argentina, Brazil, Nigeria...): he grew up on a
            // club back home, not on one in the country he happens to play in now. Some idolised a foreign
            // giant from afar; otherwise the club stays unnamed ("a club back home")
            if (Rng.next() < this.NO_HOME_GIANT_SHARE) {
                const giants = Clubs.allClubs.filter(c => c.tier === 1 && c.reputation >= 82 && this._senior(c));
                const g = this._weightedByRep2(giants); if (g) return g;
            }
            return null;
        }
        // within his home country: ~8 in 10 from his own region, else anywhere at home
        let pool = null;
        if (regionId && Rng.next() < 0.80) pool = Clubs.allClubs.filter(c => c.country === home && c.region === regionId && notRival(c));
        if (!pool || !pool.length) pool = Clubs.allClubs.filter(c => c.country === home && c.tier <= 2 && notRival(c));
        if (!pool.length) pool = Clubs.allClubs.filter(c => c.country === home && notRival(c));
        return this._weightedByRep2(pool) || (cur ? this._seniorOf(cur.id) : null);
    },
    _rollFamily(p) {
        const r = Rng.next();
        if (p.age < 22) return r < 0.7 ? 'single' : 'partner';
        if (p.age < 28) return r < 0.3 ? 'single' : r < 0.8 ? 'partner' : 'kids';
        return r < 0.15 ? 'single' : r < 0.5 ? 'partner' : 'kids';
    },
    _rollAmbition(p, favClubId) {
        this.ensurePersonality(p);
        const club = Clubs.getClubById(effectiveClubId(p));
        const home = this._homeCountryOf(p);
        const hasType = t => (p.trophies || []).some(tr => COMPETITIONS[tr.compId] && COMPETITIONS[tr.compId].type === t);
        const w = {};   // eligible types with weights
        // playing at a higher level, expressed as a LEAGUE — the dominant dream, and more so for talents
        // out of the smaller football nations (a Young Boys kid wanting the Bundesliga). NOT offered to a
        // player who has already played in a big-five league — that dream is already lived (B1).
        if (!this._everInBig5(p)) w.league = this.SMALL_LEAGUE_HOMES.includes(home) ? 4 : 2.5;
        // playing for a specific big club someday (a foreign giant, his boyhood club, or — for a modest
        // talent — simply a top-flight side back home)
        w.dreamclub = 2.5;
        // "finish where it began" — only if there's a genuine prior spell at that club to return to (B2)
        if (favClubId && favClubId !== effectiveClubId(p) && !this._isPresumedRival(favClubId, p) && this._playedAtClub(p, favClubId)) w.boyhood = 1.5;
        if (!hasType('league')) w.title = 2;
        if (!hasType('cup')) w.cup = 1.5;
        if (!this._hasEuropeApps(p)) w.europe = 1.5;
        if (ATTACK_POS.includes(p.position)) w.goals = 2;
        // temperament pulls the dream in its own direction
        const boost = (k, f) => { if (w[k]) w[k] *= f; };
        if (this.hasTrait(p, 'adventurer')) boost('league', 3);
        if (this.hasTrait(p, 'mercenary') || this.hasTrait(p, 'showman')) { boost('league', 2); boost('dreamclub', 2); }
        if (this.hasTrait(p, 'showman')) boost('goals', 2);
        if (this.hasTrait(p, 'loyal') || this.hasTrait(p, 'homebody')) { boost('boyhood', 4); boost('title', 2); boost('league', 0.4); }
        if (this.hasTrait(p, 'professional')) { boost('title', 2); boost('cup', 2); }
        const keys = Object.keys(w);
        if (!keys.length) return { type: 'cup' };
        let r = Rng.next() * keys.reduce((s, k) => s + w[k], 0), type = keys[0];
        for (const k of keys) { r -= w[k]; if (r <= 0) { type = k; break; } }
        return this._mkAmbition(type, p, favClubId);
    },
    _mkAmbition(type, p, favClubId) {
        if (type === 'goals') {
            const cur = (typeof careerTotal === 'function') ? careerTotal(p).goals : 0;
            return { type, target: Math.max(50, Math.ceil((cur + 40 + Rng.next() * 80) / 25) * 25) };
        }
        if (type === 'league') return { type, div: this._rollDreamLeague(p) };
        if (type === 'dreamclub') { const id = this._rollDreamClub(p, favClubId); return id ? { type, clubId: id } : { type: 'title' }; }
        if (type === 'boyhood') return (favClubId && !this._isPresumedRival(favClubId, p)) ? { type } : { type: 'league', div: this._rollDreamLeague(p) };
        return { type };
    },
    // a big-five league other than the one he already plays in (his own, if it is a big five)
    _rollDreamLeague(p) {
        const homeDiv = this.BIG5_COUNTRY[this._homeCountryOf(p)];
        const curDiv = (Clubs.getClubById(effectiveClubId(p)) || {}).division;
        const played = this._divsPlayed(p);
        // a big league abroad he has never played in; failing that, one he has never played in at all (his
        // home league counts then), and only when he has played in every one of them, any
        const fresh = this.LEAGUE_IDS.filter(d => !played.has(d));
        const opts = fresh.filter(d => d !== homeDiv && d !== curDiv);
        const pool = opts.length ? opts : fresh.filter(d => d !== curDiv).length ? fresh.filter(d => d !== curDiv) : fresh.length ? fresh : this.LEAGUE_IDS;
        let r = Rng.next() * pool.reduce((s, d) => s + (this.LEAGUE_PULL[d] || 1), 0);
        for (const d of pool) { r -= (this.LEAGUE_PULL[d] || 1); if (r <= 0) return d; }
        return pool[0];
    },
    // the specific club he dreams of. A capable talent aims at a foreign giant (or his boyhood club);
    // a modest one keeps it realistic: a top-flight side back home ("play for Thun someday"). Never a rival.
    // A dream club must be one he can actually join: a club in the game's leagues (stock or a created
    // country), never a youth side and never a European-cup club from a nation without a league. Those
    // can still be his boyhood club; they just can't be the dream.
    _playableClub(id) { const c = id && Clubs.getClubById(id); return !!c && this._senior(c) && !!(COUNTRY_DIVS[c.country]); },
    _rollDreamClub(p, favClubId) {
        const home = this._homeCountryOf(p);
        if (!this._playableClub(favClubId)) favClubId = null;
        if (p.ability >= 60) {
            if (favClubId && favClubId !== effectiveClubId(p) && !this._isPresumedRival(favClubId, p) && Rng.next() < 0.3) return favClubId;
            const giants = Clubs.allClubs.filter(c => c.country !== home && c.tier === 1 && c.reputation >= 80 && this._senior(c) && c.id !== effectiveClubId(p) && !this._playedAtClub(p, c.id));
            const g = this._weightedByRep2(giants); if (g) return g;   // foreign, so never a domestic rival
        }
        // modest, home-grown dream: any top-flight side back home, linear-rep weighted so smaller names show up
        const pool = Clubs.allClubs.filter(c => c.country === home && c.tier === 1 && this._senior(c) && c.id !== effectiveClubId(p) && !this._isPresumedRival(c.id, p) && !this._playedAtClub(p, c.id));
        const home1 = this._weightedByRep(pool); if (home1) return home1;
        const abroad = Clubs.allClubs.filter(c => c.country !== home && c.tier === 1 && c.reputation >= 78 && this._senior(c) && c.id !== effectiveClubId(p) && !this._playedAtClub(p, c.id));
        return this._weightedByRep2(abroad) || favClubId || null;
    },
    // every division he has played senior games in (an ambition is never something already done)
    _divsPlayed(p) {
        const out = new Set();
        for (const y of Object.keys(p.stats || {}))
            for (const st of Object.values(p.stats[y]))
                for (const cid of Object.keys(st.comps || {})) if ((st.comps[cid].apps || 0) > 0) out.add(cid);
        return out;
    },
    _hasEuropeApps(p) {
        for (const y of Object.keys(p.stats || {}))
            for (const st of Object.values(p.stats[y]))
                for (const cid of Object.keys(st.comps || {}))
                    if ((cid === 'UCL' || cid === 'UEL' || cid === 'UECL') && st.comps[cid].apps > 0) return true;
        return false;
    },
    // has he ever played in a big-five league (current club or a past spell)? — gates the "play in a
    // bigger league" ambition so it's never handed to someone already living it (B1)
    _everInBig5(p) {
        const cur = (Clubs.getClubById(effectiveClubId(p)) || {}).division;
        if (cur && this.TOP5_DIVS && this.TOP5_DIVS.includes(cur)) return true;
        for (const y of Object.keys(p.stats || {}))
            for (const st of Object.values(p.stats[y]))
                for (const cid of Object.keys(st.comps || {}))
                    if (this.TOP5_DIVS && this.TOP5_DIVS.includes(cid) && (st.comps[cid].apps || 0) > 0) return true;
        return false;
    },
    // does he have a genuine prior spell (senior appearances) at this club? — gates the boyhood-return
    // ambition so it never points at a club he never played for (B2)
    _playedAtClub(p, clubId) {
        if (!clubId) return false;
        if (typeof careerByClub === 'function') return careerByClub(p).some(c => c.clubId === clubId && c.agg && c.agg.apps > 0);
        for (const y of Object.keys(p.stats || {}))
            for (const st of Object.values(p.stats[y]))
                if (st.clubId === clubId) { for (const c of Object.values(st.comps || {})) if ((c.apps || 0) > 0) return true; }
        return false;
    },
    ensureFacts(p) {
        if (p.facts && p.facts.ambition) {
            // migration: pin his formative country once (older facts objects lack it). Without
            // this, "home" would drift to wherever he currently plays, which breaks the abroad
            // ambition and made foreign-heritage players "settle in" on domestic moves.
            if (!p.facts.home) { p.facts.home = this._homeCountryOf(p); this._seedLangs(p, p.facts.home); }
            this._repairFavClub(p);
            // an older save's dream club he can never join (a European-cup club with no league here): a new dream
            const a = p.facts.ambition;
            if (a.type === 'dreamclub' && !a.fulfilled && a.clubId && !this._playableClub(a.clubId))
                p.facts.ambition = { ...this._rollAmbition(p, p.facts.favClub.clubId), discovered: false, fulfilled: false };
            return p.facts;
        }
        const home = this._homeCountryOf(p);
        const favClub = this._rollFavClub(p);
        p.facts = {
            home,
            favClub: { clubId: favClub, discovered: false, fulfilled: false },
            family: { status: this._rollFamily(p), discovered: false },
            hobby: { name: this.HOBBIES[Math.floor(Rng.next() * this.HOBBIES.length)], discovered: false },
            ambition: { ...this._rollAmbition(p, favClub), discovered: false, fulfilled: false }
        };
        this._seedLangs(p, home);   // he grew up there: he speaks the language, whatever his passport says
        return p.facts;
    },
    // Older saves: a youth side as the boyhood club becomes its senior club (a "YB U21" fan grew up
    // a YB fan). A boyhood club he has not told you yet, from a country that is neither his home nor
    // a foreign giant (the agency-country fallback bug), is rolled again. Once he has told you, his
    // answer stands.
    _repairFavClub(p) {
        const fc = p.facts && p.facts.favClub; if (!fc || !fc.clubId || (fc._checked || 0) >= 3) return;
        fc._checked = 3;   // 2: re-checked against his nation's European-cup clubs; 3: nations with no clubs in the game
        const c = Clubs.getClubById(fc.clubId);
        if (c && !this._senior(c)) { fc.clubId = this._seniorOf(c.id); return; }
        if (!c || fc.discovered) return;
        const giant = c.tier === 1 && c.reputation >= 82;
        const inGame = typeof COUNTRY_DIVS !== 'undefined' && COUNTRY_DIVS[p.nationality];
        const eu = !inGame ? this._europePool(p.nationality) : null;
        // a nation with neither a league nor European-cup clubs: only a foreign giant fits (never a local side)
        const fits = eu ? eu.some(x => x.id === c.id) : inGame ? c.country === this._homeCountryOf(p) : false;
        if (!fits && !giant) {
            const old = fc.clubId;
            fc.clubId = this._rollFavClub(p);
            // a dream he has not told you yet that pointed at that club goes with it
            const a = p.facts.ambition;
            if (a && !a.discovered && (a.clubId === old || a.type === 'boyhood')) p.facts.ambition = { ...this._rollAmbition(p, fc.clubId), discovered: false, fulfilled: false };
        }
    },
    _seedLangs(p, home) {
        const langs = this.LANGS[home] || [];
        p._langs = Array.from(new Set((p._langs || []).concat(langs)));
    },
    // A pronoun-free verb phrase that reads correctly both as a page label AND inside a spoken line
    // ("I want to {ambition}", "To {ambition}? Done.") — so never "his career" in the first person.
    ambitionText(p) {
        const f = this.ensureFacts(p), a = f.ambition;
        const pk = this._pack(); const de = (pk && pk.amb) || null;
        const fav = f.favClub.clubId ? this._clubName(f.favClub.clubId) : (de ? de.favFallback : 'the club I grew up on');
        const league = (a.div && typeof compName === 'function' && compName(a.div)) || (de ? de.leagueFallback : 'a bigger league');
        const club = a.clubId ? this._clubName(a.clubId) : (de ? de.clubFallback : 'a big club');
        if (de) {
            const t = de.types[a.type];
            return t ? t.replace('{league}', league).replace('{club}', club).replace('{fav}', fav).replace('{target}', a.target) : de.dflt;
        }
        return {
            league: `play in ${league} someday`,
            dreamclub: `play for ${club} one day`,
            boyhood: `finish where it began, at ${fav}`,
            title: 'win a league title', cup: 'lift a cup', europe: 'play in Europe',
            goals: `reach ${a.target} career goals`,
            // legacy ambition types from older saves
            topflight: 'play in one of the big five leagues', abroad: 'play abroad'
        }[a.type] || 'make it to the top';
    },
    ambitionProgress(p) {
        const a = this.ensureFacts(p).ambition;
        if (a.fulfilled) return I18n.t('dlg.ambProg.fulfilled') + (a.year ? I18n.t('dlg.ambProg.inYear', { year: GameState.seasonLabelFor(a.year) }) : '');
        const club = Clubs.getClubById(effectiveClubId(p));
        const div = club ? ((COMPETITIONS[club.division] || {}).name || club.division) : null;
        switch (a.type) {
            case 'league': return club ? I18n.t('dlg.ambProg.nowIn', { div }) : I18n.t('dlg.ambProg.noClub');
            case 'dreamclub': return I18n.t('dlg.ambProg.notYet');
            case 'boyhood': return I18n.t('dlg.ambProg.doorOpen');
            case 'topflight': return club ? I18n.t('dlg.ambProg.currently', { div }) : I18n.t('dlg.ambProg.noClub');
            case 'title': return I18n.t('dlg.ambProg.noTitle');
            case 'cup': return I18n.t('dlg.ambProg.noCup');
            case 'europe': return I18n.t('dlg.ambProg.noEurope');
            case 'goals': return I18n.t('dlg.ambProg.goals', { n: (typeof careerTotal === 'function') ? careerTotal(p).goals : 0, target: a.target });
            case 'abroad': return I18n.t('dlg.ambProg.atHome');
            default: return '';
        }
    },
    // once he trusts you, he starts telling you things unprompted (used on tier upgrades)
    _volunteerFact(p) {
        const f = this.ensureFacts(p);
        if (f.favClub.clubId && !f.favClub.discovered) {
            f.favClub.discovered = true;
            const nm = this._favName(f.favClub.clubId);
            return I18n.t('dlg.vol.boyhood', { club: nm || I18n.t('dlg.clubBackHome') });
        }
        if (!f.ambition.discovered) {
            f.ambition.discovered = true;
            return I18n.t('dlg.vol.ambition', { amb: this.ambitionText(p) });
        }
        return '';
    },

    // =================================================== check in (Phase 3)
    CHECKIN_COOLDOWN_WEEKS: 3,
    canCheckIn(p) {
        if (p.agentId !== 'me' || p.archived) return { ok: false, reason: 'not a client' };
        const aw = GameState.absWeek();
        if (p._checkinAbs != null && aw - p._checkinAbs < this.CHECKIN_COOLDOWN_WEEKS)
            return { ok: false, reason: 'cooldown', weeksLeft: Math.ceil(this.CHECKIN_COOLDOWN_WEEKS - (aw - p._checkinAbs)) };
        return { ok: true };
    },
    buildCheckinScene(p) {
        const f = this.ensureFacts(p);
        const open = this._pick(DIALOGUE_DATA.checkin.filter(r => r.beat === 'open'), p);
        const keys = [];
        if (!f.favClub.discovered) keys.push('q-club');   // an unnamed one too: "a club back home"
        if (!f.ambition.discovered) keys.push('q-ambition');
        keys.push('q-life', 'q-room', 'q-none');
        const all = keys.concat(this.extraChoices(p, 'checkin', keys.length));   // something he told you once
        const choices = all.map(k => ({ key: k, ...this.choiceLabel('checkin', k, p, this._choiceExtra(p, 'checkin', k)) }));
        return { kind: 'checkin', playerId: p.id, open, choices };
    },
    // What he says about the dressing room has to match how he feels about his club: "no reason to ever
    // leave" only from a happy player, "a squad of mercenaries" only from an unhappy one. Each such line
    // carries its club-morale range in the workbook (moraleMin / moraleMax; the parser insists on both).
    roomLinesFor(p, rows) {
        const fits = rows.filter(r => this._condOk(r, p));
        // nothing for exactly this mood: the line that fits every mood, never a contradiction
        return fits.length ? fits : rows.filter(r => r.moraleMin === 0 && r.moraleMax === 100);
    },
    // He answers a personal question and the fact becomes known: { variant, extra, note }.
    // (q-life tells you about his family first, then his hobby, then there is nothing new.)
    _factAnswer(p, q) {
        const f = this.ensureFacts(p);
        let variant = 'any', extra = {}, note = null;
        if (q === 'q-life') {
            if (!f.family.discovered) {
                f.family.discovered = true; variant = f.family.status;
                note = this._t('dlg.note.fam.' + f.family.status, null,
                    { single: "Noted: it's just him right now.", partner: 'Noted: he has a partner.', kids: 'Noted: he has kids.' }[f.family.status] || '');
            }
            // the hobby is stored in English, so the note localises it the same way a line would
            else if (!f.hobby.discovered) { f.hobby.discovered = true; variant = 'hobby'; extra.hobby = f.hobby.name; note = this._t('dlg.note.hobby', { hobby: this.locVocab(f.hobby.name) }, "Noted: he's into {hobby}."); }
            else variant = 'nothing';
        } else if (q === 'q-club') {
            f.favClub.discovered = true;
            extra.favclub = this._favName(f.favClub.clubId) || this._t('dlg.favclub.none', null, 'a club back home');
            note = this._t('dlg.note.club', { club: extra.favclub }, 'Noted: his boyhood club is {club}.');
        } else if (q === 'q-ambition') {
            f.ambition.discovered = true;
            extra.ambition = this.ambitionText(p);
            note = this._t('dlg.note.ambition', { amb: extra.ambition }, 'Noted: he wants to {amb}.');
        }
        return { variant, extra, note };
    },
    // his answers to a check-in question, for the variant that applies
    _checkinRows(p, q, variant) {
        let rows = DIALOGUE_DATA.checkin.filter(r => r.beat === 'reply' && r.choice === q
            && (r.variant === variant || r.variant === 'any' || (q !== 'q-life' && !r.variant)));
        // what he says about the dressing room has to match how he actually feels about his club
        if (q === 'q-room') rows = this.roomLinesFor(p, rows);
        return rows;
    },
    resolveCheckin(p, q) {
        const f = this.ensureFacts(p);
        const aw = GameState.absWeek();
        p._checkinAbs = aw;
        Agency._creditAgentAction(p, 2);   // showing your face counts, and resets the neglect clock
        const snap = this._snap(p);
        let variant = 'any', extra = {}, note = null, rx = null;
        if (q === 'favclub') {
            // going back to something he told you: how that lands depends on the man
            extra.favclub = this._favName(f.favClub.clubId) || this._t('dlg.favclub.none', null, 'a club back home');
            rx = this.react(p, 'checkin', 'favclub');
            this._applyReaction(p, rx.reaction);
            this._usedProposal(p, 'favclub');
        } else {
            const a = this._factAnswer(p, q);
            variant = a.variant; extra = a.extra; note = a.note;
        }
        let rows = this._checkinRows(p, q, variant);
        if (rx) rows = this._rowsFor(rows, rx.reaction);
        const reply = this._pick(rows.length ? rows : DIALOGUE_DATA.checkin.filter(r => r.beat === 'reply' && r.choice === q), p, extra);
        const revealed = this._afterTalk(p, rx, 'checkin', q);   // a plain question has no right or wrong words
        return { ok: true, reply, note, reaction: rx ? rx.reaction : null, revealed,
            round2: this.round2For(p, { kind: 'checkin' }, q, rx, snap) };
    },

    // =================================================== the second round (complaints, check-ins, the cup final talk)
    // A neutral reaction ends the talk as before. A good or great one opens a BUILD round: push further
    // (a promise where the scene allows it, or something personal he has not told you yet). A bad or
    // awful one opens a REPAIR round: apologise, or stand your ground. Leaving after round 1 is always
    // allowed and is simply "leave it there". Two rounds is the limit.
    // Nothing of the half-way state is saved: round 1 is banked when it happens, so a talk cut off
    // between the rounds is just a talk that ended after round 1.
    ROUND2_SCENES: ['complaint', 'checkin', 'postmatch'],
    STAND_BOND: 50,          // from Confidant, standing your ground counts one reaction better
    EXACT_AFTER_SHARE: 0.75, // how often a line written for exactly that round-1 choice is preferred
    _snap(p, dim) { return { bond: this.bondOf(p), agent: p.morale ? p.morale.agent : 0, dim: dim || null, dimV: dim && p.morale ? p.morale[dim] : null }; },
    // the next thing he has not told you yet, as a check-in question (never the one just asked)
    _nextQuestion(p, not) {
        const f = this.ensureFacts(p), qs = [];
        if (!f.family.discovered || !f.hobby.discovered) qs.push('q-life');
        if (!f.favClub.discovered) qs.push('q-club');
        if (!f.ambition.discovered) qs.push('q-ambition');
        return qs.find(q => q !== not) || null;
    },
    // After round 1: { mode: 'build'|'repair', after: 'choice:reaction', choices, snap }, or null when the
    // talk simply ends. rx is null for a choice that has no right or wrong (a plain check-in question:
    // he answered, so you may ask one thing more; a promise: nothing follows it).
    round2For(p, scene, choice, rx, snap) {
        if (!this.ROUND2_SCENES.includes(scene.kind)) return null;
        const band = rx ? rx.reaction : (scene.kind === 'checkin' ? 'good' : null);
        const mode = (band === 'good' || band === 'great') ? 'build' : (band === 'bad' || band === 'awful') ? 'repair' : null;
        if (!mode) return null;
        let choices = [];
        if (mode === 'build') {
            const c = p.moraleCase;
            if (scene.kind === 'complaint' && choice !== 'promise' && c && c.stage === 1 && !c.promise && Agency.validPromiseTypes(p).length)
                choices.push({ key: 'promise', ...this.choiceLabel('complaint', 'promise', p) });
            const q = this._nextQuestion(p, scene.kind === 'checkin' ? choice : null);
            if (q) choices.push({ key: 'personal', q, ...this.choiceLabel('checkin', q, p) });
        } else {
            choices = ['apologise', 'stand'].map(k => ({ key: k, ...this.choiceLabel('round2', k, p) }));
        }
        return choices.length ? { mode, after: choice + ':' + band, choices, snap: snap || null } : null;
    },
    // his round-2 lines for a choice: the scene's own sheet, round = 2 (the conditions pick the `after`)
    _round2Rows(scene, key) {
        const rows = scene.kind === 'complaint' ? DIALOGUE_DATA.complaint.filter(r => r.beat === 'reply')
            : scene.kind === 'postmatch' ? DIALOGUE_DATA.final.filter(r => r.beat === (scene.won ? 'win-reply' : 'loss-reply')) : [];
        return rows.filter(r => r.round === 2 && r.choice === key);
    },
    _pickRound2(p, rows, scene, r2) {
        const ctx = { round: 2, after: r2.after, kind: scene.kind };
        const ok = rows.filter(r => this._condOk(r, p, ctx));
        const exact = ok.filter(r => r.after && r.after.split(':')[0] !== 'any');
        return this._pick(exact.length && (exact.length === ok.length || Rng.next() < this.EXACT_AFTER_SHARE) ? exact : ok, p, scene.extra, ctx);
    },
    resolveRound2(p, scene, r2, key, promiseType) {
        let rx = null, note = null, reply = null, revealed = null;
        if (key === 'promise') {
            const r = Agency.makePromise(p, promiseType);
            if (!r.ok) return { ok: false, message: r.message };
            reply = this._pick(DIALOGUE_DATA.complaint.filter(x => x.beat === 'reply' && x.choice === 'promise' && x.round == null), p);
        } else if (key === 'personal') {
            const q = (r2.choices.find(c => c.key === 'personal') || {}).q;
            if (!q) return { ok: false, message: I18n.t('dlg.talk.unknownChoice') };
            const a = this._factAnswer(p, q);
            note = a.note;
            this.addBond(p, 1);   // he let you in a little further
            reply = this._pick(this._checkinRows(p, q, a.variant), p, a.extra);
            revealed = this._afterTalk(p, null, 'round2', 'personal');
        } else if (key === 'apologise') {
            // takes back about half of what round 1 cost: the bond, how he feels about you, and (in a
            // complaint) the thing he is complaining of
            const s = r2.snap || {};
            const half = (now, was) => (was != null && now < was) ? Math.round((was - now) / 2) : 0;
            const b = half(this.bondOf(p), s.bond);
            if (b) this.addBond(p, b);
            if (p.morale) {
                p.morale.agent = Math.min(100, p.morale.agent + half(p.morale.agent, s.agent));
                if (s.dim && p.morale[s.dim] != null) p.morale[s.dim] = Math.min(100, p.morale[s.dim] + half(p.morale[s.dim], s.dimV));
            }
            reply = this._pickRound2(p, this._round2Rows(scene, 'apologise'), scene, r2);
            this._remember(p, 'round2', 'apologise', null);
        } else if (key === 'stand') {
            rx = this.react(p, 'round2', 'stand');
            // with real trust behind it, the same words land one step better
            if (this.bondOf(p) >= this.STAND_BOND) {
                const order = ['awful', 'bad', 'neutral', 'good', 'great'];
                rx = { reaction: order[Math.min(order.length - 1, order.indexOf(rx.reaction) + 1)], score: rx.score, drove: rx.drove };
            }
            // holding your line is neither kind nor unkind in itself: only who he is moves it
            this._applyReaction(p, rx.reaction, { fixed: true });
            reply = this._pickRound2(p, this._rowsFor(this._round2Rows(scene, 'stand'), rx.reaction), scene, r2);
            revealed = this._afterTalk(p, rx, 'round2', 'stand');
        } else {
            return { ok: false, message: I18n.t('dlg.talk.unknownChoice') };
        }
        return { ok: true, reply, note, reaction: rx ? rx.reaction : null, revealed, round: 2 };
    },

    // =================================================== career moments (Phase 3)
    // A queue of small scenes triggered by the sim (persisted on the agency, played from Home).
    queueMoment(entry) {
        if (!GameState.agency) return;
        const q = GameState.agency.pendingScenes = GameState.agency.pendingScenes || [];
        if (q.filter(e => !e.talk).length >= 12) return;   // (talks are paced by their own budget: settleTalks)
        if (q.some(e => e.type === entry.type && e.playerId === entry.playerId)) return;
        q.push(entry);
    },
    // weekly detection: appearance/goal milestones and ambition fulfilment. Baselines initialise
    // silently on first sight, so a veteran loaded from an old save never gets a stale "100 apps!".
    APPS_MARKS: [500, 1000],
    GOAL_MARKS: [100, 200, 300, 400, 500, 600, 700],
    CAP_MARKS: [50, 100, 150, 200],
    INTL_GOAL_MARKS: [50, 100],
    weeklyMoments() {
        if (!GameState.agency) return;
        const year = GameState.seasonStartYear;
        this._summerTick();               // the summer's events, one a week
        Agency.clients().forEach(p => {
            this._settleTick(p);          // settling-in abroad ticks down (Phase 4)
            this._moneyTick(p, year);     // rare off-field money trouble (Phase 4)
            this._pledgeTick(p);          // a pledge made in conversation falls due
            this._requestTick(p);         // now and then he asks YOU for something
            this._talkTick(p);            // contract-year nerves, a row with the manager, a rival agent
            const t = (typeof careerTotal === 'function') ? careerTotal(p) : null;
            if (!t) return;
            if (!p._mile) { p._mile = { a: t.apps, g: t.goals }; }
            else if (t.apps !== p._mile.a || t.goals !== p._mile.g) {
                let best = null;   // { pri, entry } — one scene a week at most, the biggest one
                const offer = (pri, entry) => { if (!best || pri > best.pri) best = { pri, entry }; };
                if (p._mile.a === 0 && t.apps > 0) offer(1, { type: 'debut', playerId: p.id });
                if (p._mile.g === 0 && t.goals > 0) offer(2, { type: 'firstgoal', playerId: p.id });
                this.APPS_MARKS.forEach((m, i) => { if (p._mile.a < m && t.apps >= m) offer(3 + i, { type: 'milestone', playerId: p.id, milestone: this._mileText('apps', m) }); });
                this.GOAL_MARKS.forEach((m, i) => { if (p._mile.g < m && t.goals >= m) offer(6 + i, { type: 'milestone', playerId: p.id, milestone: this._mileText('goals', m) }); });
                if (best) this.queueMoment(best.entry);
                p._mile = { a: t.apps, g: t.goals };
            }
            this._checkAmbition(p);
            this._intlMoments(p);
        });
        this._trophyMoments();
        this.settleTalks();   // every trigger of the week has had its say: the budget decides who gets a talk
    },
    // his whole international record (all seasons, all competitions)
    _intlTotals(p) {
        let apps = 0, goals = 0;
        Object.values(p.intlStats || {}).forEach(s => Object.values(s).forEach(c => { apps += c.apps || 0; goals += c.goals || 0; }));
        return { apps, goals };
    },
    _nationName(p) {
        const nid = p.intlNation || (typeof Internationals !== 'undefined' && Internationals.nationOfPlayer ? Internationals.nationOfPlayer(p) : null);
        const n = nid && typeof Internationals !== 'undefined' && Internationals.nation ? Internationals.nation(nid) : null;
        return n ? n.name : (p.nationality || '');
    },
    // first call-up, first cap, first international goal, cap and goal milestones. Baselines start
    // silently (an old save never gets a stale "first cap!"); one international scene a week at most.
    _intlMoments(p) {
        const t = this._intlTotals(p);
        if (!p._imile) { p._imile = { called: !!p.intlCalled, a: t.apps, g: t.goals }; return; }
        const m = p._imile, nation = this._nationName(p);
        let best = null;
        const offer = (pri, entry) => { if (!best || pri > best.pri) best = { pri, entry }; };
        // His first call-up is a talk of its own now (callup, through the budget). While that is still
        // being decided this week, wait; if it was granted, this older moment stays quiet; if the budget
        // had no room for it, he rings the old way, so a first call-up is never passed over in silence.
        const aw = GameState.absWeek();
        const proposed = ((GameState.agency && GameState.agency.talkProposals) || []).some(e => e.playerId === p.id && e.type === 'callup');
        const talked = p._lastTalkKind === 'callup' && p._lastTalkAbs != null && aw - p._lastTalkAbs <= 1;
        // None of the three "firsts" for a man who was an international before he joined you: his first
        // call-up, cap or goal with you is not his first.
        const prior = !!p._intlPrior;
        if (!m.called && p.intlCalled && !prior && !proposed && !talked) offer(1, { type: 'intlcallup', playerId: p.id, nation });
        if (m.a === 0 && t.apps > 0 && !prior) offer(2, { type: 'intldebut', playerId: p.id, nation });
        if (m.g === 0 && t.goals > 0 && !prior) offer(3, { type: 'intlfirstgoal', playerId: p.id, nation });
        this.CAP_MARKS.forEach((k, i) => { if (m.a < k && t.apps >= k) offer(4 + i, { type: 'milestone', playerId: p.id, milestone: this._mileText('caps', k, nation) }); });
        this.INTL_GOAL_MARKS.forEach((k, i) => { if (m.g < k && t.goals >= k) offer(8 + i, { type: 'milestone', playerId: p.id, milestone: this._mileText('intlgoals', k, nation) }); });
        if (best) this.queueMoment(best.entry);
        p._imile = { called: proposed ? m.called : !!p.intlCalled, a: t.apps, g: t.goals };
    },
    // Trophies: his FIRST EVER senior trophy, and EVERY international trophy, earn a call. A trophy
    // won by several clients at once (one club, one national team) is ONE call: the client closest
    // to you rings, and names the others who won it with him.
    _trophyMoments() {
        const events = {};   // key -> { type, compId, players: [...] }
        Agency.clients().forEach(p => {
            const club = (p.trophies || []).filter(t => !isYouthComp(t.compId)), intl = p.intlTrophies || [];
            if (!p._trmile) { p._trmile = { c: club.length, i: intl.length }; return; }
            const m = p._trmile, before = m.c + m.i;
            intl.slice(m.i).forEach(t => {
                const k = 'i:' + t.comp + ':' + t.year + ':' + t.nation;
                (events[k] = events[k] || { type: 'intltrophy', compId: t.comp, nation: t.nation, year: t.year, players: [] }).players.push(p);
            });
            if (before === 0 && intl.length === m.i) club.slice(m.c, m.c + 1).forEach(t => {
                const k = 'c:' + t.compId + ':' + t.year + ':' + t.clubId;
                (events[k] = events[k] || { type: 'firsttrophy', compId: t.compId, clubId: t.clubId, year: t.year, players: [] }).players.push(p);
            });
            p._trmile = { c: club.length, i: intl.length };
        });
        Object.values(events).forEach(ev => {
            const speaker = ev.players.slice().sort((a, b) => this.bondOf(b) - this.bondOf(a))[0];
            // everyone of yours who won it with him, whether or not it was their first
            const others = Agency.clients().filter(q => q !== speaker && (ev.type === 'intltrophy'
                ? (q.intlTrophies || []).some(t => t.comp === ev.compId && t.nation === ev.nation && t.year === ev.year)
                : (q.trophies || []).some(t => t.compId === ev.compId && t.clubId === ev.clubId && t.year === ev.year)));
            const nat = ev.nation && typeof Internationals !== 'undefined' && Internationals.nation ? Internationals.nation(ev.nation) : null;
            this.queueMoment({ type: ev.type, playerId: speaker.id, compId: ev.compId, nation: nat ? nat.name : this._nationName(speaker), others: others.map(q => q.id) });
        });
    },
    // "Anna" / "Anna, Ben" / "Anna, Ben, Carl": every line closes the list itself ("... and I")
    _nameList(ids) {
        return ids.map(id => GameState.getPlayer(id)).filter(Boolean).map(q => q.name).join(', ');
    },
    _checkAmbition(p) {
        const f = this.ensureFacts(p), a = f.ambition;
        // checked whether you have asked about it or not (boyhood settles at retirement). One reached
        // before you ever asked earns you nothing (you never knew), and he moves on to a new dream:
        // asking him later reveals what he still wants, never the goal he has already reached
        if (a.fulfilled || a.type === 'boyhood') return;
        const club = Clubs.getClubById(effectiveClubId(p));
        const hasType = t => (p.trophies || []).some(tr => COMPETITIONS[tr.compId] && COMPETITIONS[tr.compId].type === t);
        let done = false;
        if (a.type === 'league') done = !!(club && club.division === a.div);
        else if (a.type === 'dreamclub') done = effectiveClubId(p) === a.clubId;
        else if (a.type === 'title') done = hasType('league');
        else if (a.type === 'cup') done = hasType('cup');
        else if (a.type === 'europe') done = this._hasEuropeApps(p);
        else if (a.type === 'goals') done = (typeof careerTotal === 'function') && careerTotal(p).goals >= a.target;
        // legacy ambition types from older saves
        else if (a.type === 'topflight') done = !!(club && this.TOP5_DIVS.includes(club.division));
        else if (a.type === 'abroad') done = !!(club && club.country !== (f.home || this._homeCountryOf(p)));
        if (done && !a.discovered) {
            f.pastAmbitions = (f.pastAmbitions || []).concat([{ type: a.type, div: a.div, clubId: a.clubId, target: a.target, year: GameState.seasonStartYear }]);
            f.ambition = { ...this._rollAmbition(p, f.favClub.clubId), discovered: false, fulfilled: false };
            return;
        }
        if (done) {
            a.fulfilled = true; a.year = GameState.seasonStartYear;
            this.queueMoment({ type: 'ambition', playerId: p.id });
        }
    },
    // called at retirement resolution, while he still has a club (see simulation.js)
    checkBoyhoodAtRetirement(p) {
        const f = p.facts; if (!f || !f.ambition || f.ambition.type !== 'boyhood' || f.ambition.fulfilled) return;
        if (f.favClub.clubId && effectiveClubId(p) === f.favClub.clubId) {
            f.ambition.fulfilled = true; f.ambition.year = GameState.seasonStartYear;
            this.addBond(p, 4, 'boyhoodFinish');
        }
    },
    // called by Agency._finalizeTransfer: a client only calls after a move that MEANS something — a
    // move to the club he supported as a boy (THE call of his career). A move that fulfils a stated
    // ambition already gets its own scene (see _checkAmbition); an ordinary transfer gets no chat, so
    // you aren't buried under ten identical "thanks for the move" screens every window.
    onTransferCompleted(p, toClubId, fromCountry) {
        if (p.agentId !== 'me') return;
        const f = this.ensureFacts(p);
        if (f.favClub.clubId === toClubId && !f.favClub.fulfilled) {
            f.favClub.discovered = true; f.favClub.fulfilled = true; f.favClub.year = GameState.seasonStartYear;
            this.queueMoment({ type: 'dreammove', playerId: p.id, clubId: toClubId });
        }
        this._startSettling(p, Clubs.getClubById(toClubId), { from: fromCountry });   // a language barrier means an adjustment period
    },
    // called when a loan is agreed (see Agency.acceptLoanOffer): a shorter settling-in at the loan
    // club, and any settling at the club he just joined is cancelled — he's only passing through
    onLoanStarted(p, borrowerId) {
        if (p.agentId !== 'me') return;
        delete p.settling;
        // he is still the parent club's player, so that is the country he is leaving
        const from = (Clubs.getClubById(p.clubId) || {}).country || null;
        this._startSettling(p, Clubs.getClubById(borrowerId), { loan: true, from });
    },
    // called when a long injury lands (see Sim._injuries)
    onInjury(p, weeks) {
        if (p.agentId !== 'me' || weeks < 6) return;
        // the third long layoff of his career (or later): "not again"
        const before = (p.injuryHistory || []).filter(h => (h.weeks || 0) >= 6).length;
        this.queueMoment({ type: 'injury', playerId: p.id, weeks, again: before >= 2 });
    },

    // called when a client is fit again (see Agency.recoverInjury): after a layoff that was originally
    // 30+ weeks, he gets in touch himself
    COMEBACK_WEEKS: 30,
    onComeback(p, totalWeeks) {
        if (p.agentId !== 'me' || !(totalWeeks >= this.COMEBACK_WEEKS)) return;
        this.queueMoment({ type: 'comeback', playerId: p.id });
    },

    buildMomentScene(entry) {
        const p = GameState.getPlayer(entry.playerId);
        if (!p || p.archived) return null;
        if (entry.talk && !this._talkStillFits(p, entry)) return null;   // e.g. a money request after his pay was sorted
        const extra = {}, notes = [];
        if (entry.milestone) extra.milestone = entry.milestone;
        if (entry.clubId) extra.newclub = (Clubs.getClubById(entry.clubId) || {}).name || 'his new club';
        if (entry.oldClubId) extra.oldclub = (Clubs.getClubById(entry.oldClubId) || {}).name || this._t('dlg.club.none', null, 'the club');
        if (entry.weeks) extra.weeks = String(entry.weeks);
        if (entry.occasion) extra.occasion = entry.occasion;
        if (entry.nation) extra.nation = entry.nation;
        if (entry.oppId) extra.opponent = (Clubs.getClubById(entry.oppId) || {}).name || (typeof League !== 'undefined' && League.teamName ? League.teamName(entry.oppId) : '') || this._t('dlg2.opponent', null, 'them');
        if (entry.rival) extra.rival = entry.rival;
        if (entry.compId) extra.trophy = (typeof compName === 'function' && compName(entry.compId)) || entry.compId;
        const group = !!(entry.others && entry.others.length);
        if (group) extra.others = this._nameList(entry.others);
        if (entry.type === 'ambition') extra.ambition = this.ambitionText(p);
        // the big ones pay out on arrival, so the numbers are right even if the scene is skipped
        if (entry.type === 'dreammove' && !entry._paid) { this.addBond(p, 8, 'dreamMove'); entry._paid = true; }
        if (entry.type === 'ambition' && !entry._paid) { this.addBond(p, 6, 'ambitionDelivered'); Agency.bumpRep(1); entry._paid = true; }
        if (entry.type === 'thanks' && !entry._paid) {
            entry._paid = true;
            if (entry.gift === 'money') {
                const gpk = this._pack();
                extra.thing = ((gpk && gpk.envelope) || 'an envelope. Inside: €{amt} toward the agency').replace('{amt}', UI.money(entry.value))
                    .replace(/€/g, typeof UI.cur === 'function' ? UI.cur() : '€');
                GameState.agency.balance += entry.value;
                GameState.addFinance('Gifts from clients', entry.value, p);
                notes.push(this._t('dlg.note.giftMoney', { amt: UI.money(entry.value) }, "He covered €{amt} of the agency's costs."));
            } else {
                // he says it himself, so the line gets the first-person wording ("from my debut");
                // the file keeps the stored third-person text
                extra.thing = this.keepsakeSaid(entry.thing);
                const f = this.ensureFacts(p);
                (f.keepsakes = f.keepsakes || []).push({ year: GameState.seasonStartYear, text: entry.thing });
                notes.push(this._t('dlg.note.keepsake', null, 'A keepsake for the office shelf. It goes in his file, and your memory.'));
            }
        }
        if (entry.type === 'thanks') extra.thing = extra.thing || entry.thing || 'a gift';
        // a long injury for the third time or more opens with "not again"; a shared trophy names the others
        const openKind = (entry.type === 'injury' && entry.again) ? 'injuryagain'
            : (group && (entry.type === 'firsttrophy' || entry.type === 'intltrophy')) ? entry.type + 'grp' : entry.type;
        const open = this._pick(DIALOGUE_DATA.moments.filter(r => r.kind === openKind && r.beat === 'open'), p, extra);
        // an invite line can open with the occasion itself (e.g. "the little one's christening. It's…"),
        // which starts a sentence lowercase — capitalise the first letter so it reads as a message.
        if (entry.type === 'invite' && open && open.text) open.text = open.text.charAt(0).toUpperCase() + open.text.slice(1);
        const parting = entry.type === 'parting' || entry.type === 'partingother';
        const free = entry.type === 'freeagent' || entry.type === 'freeagentglad';
        const request = this.REQUESTS[entry.type];
        // he asked for it himself, and asking gives him away
        if (request && !entry._shown) {
            entry._shown = true;
            const lbl = this._reveal(p, request.pole);
            if (lbl) notes.push(this._t('dlg2.note.reveal', { pole: lbl }, 'That tells you something about him: {pole}.'));
        }
        let keys = entry.type === 'injury' ? ['there', 'flowers']
            : (entry.type === 'thanks' || entry.type === 'postcard') ? ['cherish', 'banter']
            : this.isInvite(entry.type) ? ['attend', 'gift', 'decline']
            : parting ? ['wishwell', 'reconsider']
            : free ? ['reassure', 'honest']
            : request ? ['agree', 'decline']
            : this.isTalk(entry.type) ? ((DIALOGUE_DATA.talkChoices || {})[entry.type] || []).filter(k => !(entry.type === 'rival' && k === 'cut' && this.rivalMaxCut(p) < 1))
            : ['praise', 'modest'];
        const scene = this.momentScene(entry.type);
        if (scene === 'moment' || scene === 'spotlight') keys = keys.concat(this.extraChoices(p, scene, keys.length));   // a big day may be worth a cover
        const choices = keys.map(k => ({ key: k, ...this.choiceLabel(scene, k, p, this._choiceExtra(p, scene, k)) }));
        // the summer invitations share the invitation's buttons, but what you say fits the occasion
        // (Say sheet, scene = the kind: "housewarming:attend"); without such a line the invitation's own stays
        if (entry.type !== 'invite' && this.isInvite(entry.type))
            choices.forEach(c => { if (this._sayRows(entry.type + ':' + c.key).length) c.say = this.sayFor(entry.type + ':' + c.key, p, extra); });
        if (this.isTalk(entry.type) || entry.type === 'hattrick') { const ctx = this._talkContext(entry, p, extra); if (ctx) notes.unshift(ctx); }
        return { kind: 'moment', momentType: entry.type, playerId: p.id, extra, notes, open, choices };
    },
    // A grey line above his first message that says what the talk is about. Many openers are written
    // from inside the moment ("It still hurt to miss that one", "It's nice, but I don't want it to
    // look like I'm bigger than the club"), and a talk can wait up to three weeks on his page, so
    // without it the player has to guess which game or which fuss he means. Call-ups and snubs name
    // their subject in every opener and get no line. A rival agency gets one that says what is at stake
    // (some openers only say "They promised me covers", Dec 2026). Null when nothing is known.
    BENCH_CTX: ['final', 'playoff', 'decider', 'derby', 'giant'],
    _talkContext(entry, p, extra) {
        const cid = (typeof effectiveClubId === 'function' ? effectiveClubId(p) : p.clubId) || p.clubId;
        const club = cid ? Clubs.getClubById(cid) : null, v = { name: p.name, club: club ? club.name : '', opponent: extra.opponent };
        const T = this.TALKS;
        switch (entry.type) {
            case 'benched': {
                if (!extra.opponent) return null;
                const k = entry.bench === 'derby' && entry.classic ? 'rival' : this.BENCH_CTX.includes(entry.bench) ? entry.bench : 'any';
                return this._t('dlg2.ctx.benched.' + k, v, '{name} was left out of the game against {opponent}.');
            }
            case 'hattrick':
                return extra.opponent && entry.g >= 3 ? this._t('dlg2.ctx.spotlight.goals', Object.assign({ n: entry.g }, v), '{name} scored {n} goals against {opponent}.') : null;
            case 'spotlight': {
                // the line names what he really did: a goal only if he scored one (a keeper with a great
                // night in a final was announced as its scorer, Dec 2026)
                if (entry.why === 'sponsor') return this._t('dlg2.ctx.spotlight.sponsor', v, 'A big sponsorship offer has come in for {name}.');
                if (extra.opponent && (entry.g || 0) >= T.spotlightGoals) return this._t('dlg2.ctx.spotlight.goals', Object.assign({ n: entry.g }, v), '{name} scored {n} goals against {opponent}.');
                if (extra.opponent && entry.why === 'final' && entry.g > 0) return this._t('dlg2.ctx.spotlight.final', v, '{name} scored in the final against {opponent}.');
                if (extra.opponent && entry.why === 'final' && entry.rating != null) return this._t('dlg2.ctx.spotlight.finalRating', Object.assign({ rating: Number(entry.rating).toFixed(1) }, v), '{name} was rated {rating} in the final against {opponent}.');
                if (extra.opponent && entry.rating != null) return this._t('dlg2.ctx.spotlight.rating', Object.assign({ rating: Number(entry.rating).toFixed(1) }, v), '{name} was rated {rating} for his game against {opponent}.');
                return this._t('dlg2.ctx.spotlight.any', v, '{name} has been in the headlines all week.');
            }
            case 'bustup': return club ? this._t('dlg2.ctx.bustup', v, '{name} and his manager at {club} had a loud row at training.') : null;
            case 'homesick': {
                if (!club) return null;
                const weeks = (p.settling && p.settling.age) || T.homesickWeek;
                return this._t('dlg2.ctx.homesick', Object.assign({ weeks }, v), '{name} has been at {club} for {weeks} weeks and is still settling in abroad.');
            }
            case 'itchy': {
                const n = (club && typeof Sim !== 'undefined' && Sim._seasonsAtClub) ? Sim._seasonsAtClub(p) : 0;
                return n >= 2 ? this._t('dlg2.ctx.itchy', Object.assign({ n }, v), '{name} has been at {club} for {n} seasons.') : null;
            }
            case 'contractyear': return club ? this._t('dlg2.ctx.contractyear', v, "{name}'s contract with {club} runs out at the end of this season, and no new offer has come in.") : null;
            case 'rival': return this._t('dlg2.ctx.rival', Object.assign({ rival: extra.rival || entry.rival || '' }, v), "{rival}, another agency, have offered to represent {name}. He wants to hear why he should stay with you. If you can't convince him, he leaves your agency.");
            default: return null;
        }
    },
    // Which countries count as neighbours for travel costs (symmetric). Used to price an in-person
    // visit: cheap at home, more abroad, most for a long haul. Kept here rather than in the map data
    // because it's a gameplay concept (reachability), not geography.
    NEIGHBOURS: {
        Netherlands: ['Belgium', 'Germany', 'England'],
        Belgium: ['Netherlands', 'Germany', 'France', 'England'],
        Germany: ['Netherlands', 'Belgium', 'France', 'Switzerland'],
        France: ['Belgium', 'Germany', 'Switzerland', 'Italy', 'Spain', 'England'],
        Switzerland: ['Germany', 'France', 'Italy', 'Liechtenstein'],
        Italy: ['France', 'Switzerland'],
        Spain: ['France', 'Portugal'],
        Portugal: ['Spain'],
        England: ['France', 'Belgium', 'Netherlands'],
        Liechtenstein: ['Switzerland'],
    },
    // Cost of visiting a player in person: €200 in your own country, €1,000 in a neighbouring one,
    // €2,000 for anywhere farther (or when his country can't be determined, treat it as home).
    visitCost(p) {
        const home = (GameState.agency && GameState.agency.homeCountry) || GameState.homeCountry;
        const club = (typeof Clubs !== 'undefined') ? Clubs.getClubById(effectiveClubId(p)) : null;
        const away = club ? club.country : null;
        if (!home || !away || home === away) return 200;
        return (this.NEIGHBOURS[home] || []).includes(away) ? 1000 : 2000;
    },
    // which Choices-sheet scene a moment's buttons (and their fit) belong to
    momentScene(type) {
        return type === 'injury' || type === 'injuryagain' ? 'injury'
            : type === 'thanks' ? 'thanks' : this.isInvite(type) ? 'invite' : (type === 'comeback' || type === 'playson' || type === 'postcard' || type === 'coaching') ? type
            : (type === 'parting' || type === 'partingother') ? 'parting'
            : (type === 'freeagent' || type === 'freeagentglad') ? 'freeagent'
            : (this.REQUESTS[type] || this.isTalk(type)) ? type : 'moment';
    },
    // ---- client requests: he asks YOU, unprompted, and asking gives his personality away ----
    // A request only comes from a client who has the pole (primary or secondary). Rolled once every
    // REQUEST_EVERY weeks per eligible client; never while he has a complaint open; one per client per
    // REQUEST_COOLDOWN weeks. A request that comes up is then paced by the talk budget (proposeTalk).
    REQUESTS: { reqcover: { pole: 'showman' }, reqmoney: { pole: 'mercenary' } },
    REQUEST_EVERY: 4, REQUEST_CHANCE: 0.03, REQUEST_COOLDOWN: 26,
    _requestOk(p, kind) {
        if (!this.hasTrait(p, this.REQUESTS[kind].pole)) return false;
        if (kind === 'reqcover') { const u = p._propAbs && p._propAbs.cover; return !(u != null && GameState.absWeek() - u < this.PROPOSAL_COOLDOWN.cover); }
        // asking for more money only when he is not happy with his pay: a wage bar in the good band (60+)
        // never asks (Jens, Dec 2026: one came asking at 87/100)
        if (kind === 'reqmoney') return !p.pledge && !!p.clubId && !p.pendingTransfer && !(typeof Agency !== 'undefined' && Agency.isFreeAgent(p))
            && !!p.morale && p.morale.wage < (typeof MORALE !== 'undefined' ? MORALE.BAND_GOOD : 60);
        return true;
    },
    // A talk waits in the queue for up to TALKS.expireWeeks. One whose reason has gone in the meantime
    // (his wage bar has recovered, say after a renewal) is dropped quietly: no chat, and no penalty
    // for not having had it. Only the requests have a reason that can go.
    _talkStillFits(p, e) {
        return !(e && this.REQUESTS[e.type]) || (!!p && this._requestOk(p, e.type));
    },
    _requestTick(p) {
        const aw = GameState.absWeek();
        if (aw % this.REQUEST_EVERY !== 0 || p.moraleCase || p.archived) return;
        if (p._reqAbs != null && aw - p._reqAbs < this.REQUEST_COOLDOWN) return;
        const kinds = Object.keys(this.REQUESTS).filter(k => this._requestOk(p, k));
        if (!kinds.length || Rng.next() >= this.REQUEST_CHANCE) return;
        p._reqAbs = aw;
        this.proposeTalk(p, kinds[Math.floor(Rng.next() * kinds.length)], null, { rolled: true });   // through the talk budget
    },
    // the two ways a client walks out share their replies
    REPLY_KIND: { partingother: 'parting' },
    resolveMoment(p, scene, key, arg) {
        const kind = this.REPLY_KIND[scene.momentType] || scene.momentType;
        let rows = DIALOGUE_DATA.moments.filter(r => r.beat === 'reply' && r.choice === key
            && (r.kind === kind || r.kind === 'any'));
        // a summer event answers with its own replies (the shared career-moment ones talk of highlights and
        // big days); an invitation without its own reply to this choice answers like any invitation
        if (this.SUMMER.kinds[kind]) { const own = rows.filter(r => r.kind === kind); if (own.length) rows = own; }
        if (!rows.length && this.isInvite(kind))
            rows = DIALOGUE_DATA.moments.filter(r => r.beat === 'reply' && r.choice === key && r.kind === 'invite');
        let note = null, rx = null;
        const sceneKey = this.momentScene(scene.momentType);
        if (this.isTalk(sceneKey) && key !== 'cover') return this.resolveTalk(p, scene, key, arg);
        if (key === 'there') {
            // visiting him in person costs travel money, scaled by how far away he plays
            const cost = this.visitCost(p);
            GameState.agency.balance -= cost; GameState.addFinance('Gifts & relationships', -cost);
            this.addBond(p, 3, 'showedUp'); p.morale.agent = Math.min(100, p.morale.agent + 2);
            note = this._t('dlg.note.visit', { amt: UI.money(cost) }, 'You made the trip to see him (−€{amt}).');
        }
        else if (key === 'flowers') {
            const cost = 50;
            GameState.agency.balance -= cost; GameState.addFinance('Gifts & relationships', -cost);
            this.addBond(p, 1);
            note = this._t('dlg.note.flowers', { amt: UI.money(cost) }, 'Flowers on their way (−€{amt}).');
        }
        else if (sceneKey === 'reqcover' || sceneKey === 'reqmoney') {
            // his own request: agreeing costs you something (a cover story, or a pledge you must then keep)
            if (key === 'agree' && sceneKey === 'reqcover') {
                const cost = this.choiceCost(p, 'reqcover', 'agree');
                if (GameState.agency.balance < cost) return { ok: false, message: I18n.t('dlg.notEnough', { amt: UI.money(cost) }) };
                GameState.agency.balance -= cost; GameState.addFinance('Gifts & relationships', -cost);
                p._coverBoost = true; this._usedProposal(p, 'cover');
                note = this._t('dlg2.note.cover', { amt: UI.money(cost) }, 'A cover story is booked (−€{amt}). His next sponsor offer will be worth more.');
            } else if (key === 'agree' && this.makePledge(p, 'raise')) {
                note = this._pledgeNote(this._t('dlg2.note.pledge', null, 'You have pledged him a 10% better wage within 26 weeks.'));
            }
            rx = this.react(p, sceneKey, key);
            this._applyReaction(p, rx.reaction);
        }
        else if (key === 'cover') {
            // your proposal on his big day (it needs the showman in him revealed)
            const cost = this.choiceCost(p, sceneKey, 'cover');
            if (GameState.agency.balance < cost) return { ok: false, message: I18n.t('dlg.notEnough', { amt: UI.money(cost) }) };
            GameState.agency.balance -= cost; GameState.addFinance('Gifts & relationships', -cost);
            p._coverBoost = true; this._usedProposal(p, 'cover');
            rx = this.react(p, sceneKey, 'cover');
            this._applyReaction(p, rx.reaction);
            note = this._t('dlg2.note.cover', { amt: UI.money(cost) }, 'A cover story is booked (−€{amt}). His next sponsor offer will be worth more.');
        }
        else if (key === 'attend') {
            const cost = 2000;
            if (GameState.agency.balance < cost) return { ok: false, message: I18n.t('dlg.trip.cantCover', { amt: UI.money(cost) }) };
            GameState.agency.balance -= cost;
            GameState.addFinance('Gifts & relationships', -cost);
            this.addBond(p, 4, 'bigDay');
            p.morale.agent = Math.min(100, p.morale.agent + 3);
            note = this._t('dlg.note.weekend', { amt: UI.money(cost) }, 'A weekend well spent (−€{amt}).');
        } else if (key === 'gift') {
            // the price is on the button (Choices sheet: cost = small, 1.5 x his weekly wage), and like the
            // weekend it has to be affordable
            const cost = this.choiceCost(p, 'invite', 'gift') || Agency.giftCost('small', p);
            if (GameState.agency.balance < cost) return { ok: false, message: I18n.t('dlg.notEnough', { amt: UI.money(cost) }) };
            GameState.agency.balance -= cost;
            GameState.addFinance('Gifts & relationships', -cost);
            this.addBond(p, 1);
            note = this._t('dlg.note.giftSent', { amt: UI.money(cost) }, 'The gift is on its way (−€{amt}).');
        } else if (key === 'decline') {
            this.addBond(p, -1);
            p.morale.agent = Math.max(0, p.morale.agent - 2);
        } else {
            // everything else is words, and words land by who he is (the Choices sheet's fit columns):
            // his gift to you (cherish / banter), between clubs (reassure / honest), a walk-out
            // (wishwell / reconsider), and praise or a low-key word for a career moment
            rx = this.react(p, sceneKey, key);
            this._applyReaction(p, rx.reaction);
            // he has already gone and nothing brings him back, but a gracious goodbye that suits the man
            // means he speaks well of you afterwards
            if (key === 'wishwell' && rx.score > 0) {
                Agency.bumpRep(1);
                note = this._t('dlg.note.partedWell', { name: (p.name || '').split(' ')[0] }, "{name} will speak well of you. That still counts for something.");
            }
        }
        const revealed = this._afterTalk(p, rx, sceneKey, key);
        return { ok: true, reply: this._pick(rx ? this._rowsFor(rows, rx.reaction) : rows, p, scene.extra), note, reaction: rx ? rx.reaction : null, revealed };
    },

    // =================================================== "What do you think?" (a transfer offer)
    // You ask, he tells you how the move looks to him: the offer's stars in words. His tone follows the
    // stars (Agency.moveKeenness), his line the reason that weighs most. Then you agree, try to change his
    // mind, or decide for him. Once per offer, free, and what he says may give a pole away.
    OPINION_TONE(stars) { return stars >= 4 ? 'keen' : stars >= 3 ? 'open' : 'reluctant'; },
    // moveKeenness reason -> [the family the Opinion sheet writes for, +1 if it speaks FOR the move]
    OPINION_REASON: {
        stepUp: ['step', 1], elite: ['step', 1], stepDown: ['down', -1], dreamClub: ['dream', 1], boyhood: ['dream', 1], dreamLeague: ['dream', 1],
        europe: ['dream', 1], title: ['dream', 1], cup: ['dream', 1], secret: ['dream', 1], payUp: ['pay', 1], payDown: ['paycut', -1],
        starter: ['games', 1], bench: ['bench', -1], abroad: ['abroad', -1], adventure: ['adventure', 1], wantsOut: ['out', 1], leaveDream: ['leave', -1],
    },
    OPINION_REVEAL: { abroad: 'homebody', adventure: 'adventurer', pay: 'mercenary', paycut: 'mercenary', leave: 'loyal' },
    PERSUADE_STARS: { great: 1, good: 0.5, neutral: 0, bad: -0.5, awful: -0.5 },
    canAskOpinion(mail) {
        const o = mail && mail.offer; if (!o || mail.kind !== 'transfer' || o._asked) return false;
        const p = GameState.getPlayer(o.playerId);
        return !!p && p.agentId === 'me' && !!Clubs.getClubById(o.toClubId);
    },
    // terms: what is on the screen right now ({ role, wage, term }), else what the club offered
    buildOpinionScene(mail, terms) {
        if (!this.canAskOpinion(mail)) return null;
        const o = mail.offer, p = GameState.getPlayer(o.playerId), to = Clubs.getClubById(o.toClubId), ag = o.agreed || {};
        terms = terms || {};
        const k = Agency.moveKeenness(p, to, { role: terms.role || ag.role || o.role, wage: terms.wage || ag.wage || o.proposedWage, term: terms.term || ag.term || o.proposedTermSeasons || null, adj: o._keenAdj });
        const tone = this.OPINION_TONE(k.stars);
        // the strongest reason that agrees with his mood (a keen man talks about what he likes)
        const fams = k.reasons.map(r => this.OPINION_REASON[r]).filter(Boolean);
        const want = tone === 'keen' ? 1 : tone === 'reluctant' ? -1 : 0;
        const fam = (fams.find(f => !want || f[1] === want) || [])[0] || 'any';
        const extra = { newclub: to.name }, notes = [];
        const rows = DIALOGUE_DATA.opinion.filter(r => r.beat === 'open' && (r.tone === tone || r.tone === 'any'));
        const exact = rows.filter(r => r.reason === fam);
        const open = this._pick(exact.length ? exact : rows.filter(r => r.reason === 'any'), p, extra, { kind: 'opinion' });
        o._asked = true;
        // what he just said may have told you something (the usual modest chance)
        const pole = this.OPINION_REVEAL[fam];
        if (pole && this.hasTrait(p, pole) && !this.poleKnown(p, pole) && Rng.next() < this.REVEAL_FALLBACK) {
            const lbl = this._reveal(p, pole);
            if (lbl) notes.push(this._t('dlg2.note.reveal', { pole: lbl }, 'That tells you something about him: {pole}.'));
        }
        const choices = ['agree', 'persuade', 'overrule'].map(key => ({ key, ...this.choiceLabel('opinion', key, p, extra) }));
        return { kind: 'opinion', playerId: p.id, mailId: mail.id, tone, reason: fam, stars: k.stars, extra, notes, open, choices };
    },
    resolveOpinion(p, scene, key) {
        const mail = (GameState.inbox || []).find(m => m.id === scene.mailId), o = mail && mail.offer;
        // going with his feeling is always fine; the other two land by who he is
        const rx = key === 'agree' ? { reaction: 'neutral', score: 0, drove: null } : this.react(p, 'opinion', key);
        this._applyReaction(p, rx.reaction);
        let note = null;
        if (key === 'persuade' && o) {
            // changing his mind moves his stars AWAY from where they lean: a reluctant man warms to the
            // move, a keen one cools on it. Pushing a man who will not be pushed does the opposite.
            const dir = scene.stars >= 4 ? -1 : 1, step = this.PERSUADE_STARS[rx.reaction] || 0;
            if (step) {
                o._keenAdj = Math.max(-1, Math.min(1, (o._keenAdj || 0) + dir * step));
                note = this._t(step < 0 ? 'dlg2.note.dugIn' : dir > 0 ? 'dlg2.note.warmed' : 'dlg2.note.cooled', null, step < 0 ? 'He digs in.' : dir > 0 ? 'He warms to the move.' : 'He cools on the move.');
            }
        }
        const rows = DIALOGUE_DATA.opinion.filter(r => r.beat === 'reply' && r.choice === key);
        const revealed = this._afterTalk(p, key === 'agree' ? null : rx, 'opinion', key);
        return { ok: true, reply: this._pick(this._rowsFor(rows, rx.reaction), p, scene.extra, { kind: 'opinion' }), note, reaction: rx.reaction, revealed };
    },

    // =================================================== the talk budget and the new talks (phase 4)
    // Eight new reasons for a client to reach out (nine Moments kinds: callup and snub are one talk),
    // plus the two client requests of phase 2. None of them is filler: a talk is only PROPOSED when its
    // event happens (and a personality-shaped roll succeeds), and only GRANTED when the budget allows:
    //   - per client: one unprompted talk in TALKS.perClientWeeks, none while he has a complaint open
    //     or another scene waiting;
    //   - per agency: tokens. They refill by TALKS.refill x sqrt(clients) a week (TALKS.maxTokens stored
    //     at most) and a talk costs one. No token: the proposal is dropped, and the event can bring it
    //     back the next time it happens. When several compete, the higher priority goes first.
    // A granted talk pops up once after the week; unanswered, it waits on his page for TALKS.expireWeeks
    // and then lapses, which costs a little agent morale (more for a homebody or a hothead).
    // The older scenes (complaints, gifts, check-ins, the cup final, career moments) and "Ask his
    // opinion" are outside the budget.
    TALKS: {
        refill: 0.15, maxTokens: 3, startTokens: 1,
        perClientWeeks: 16,
        expireWeeks: 3, expireAgent: -2, expireAgentSensitive: -4, sensitive: ['homebody', 'hothead'],
        // how likely he is to want the talk once its event happens: by pole (either of his two), else `other`
        chance: {
            homesick: { homebody: 0.30, other: 0.05 },
            itchy: { adventurer: 0.35, other: 0.05 },
            contractyear: { loyal: 0.25, mercenary: 0.25, other: 0.10 },
            benched: { showman: 0.40, hothead: 0.40, other: 0.15 },
            spotlight: { showman: 0.35, humble: 0.25, other: 0.10 },
            callup: { other: 1 }, snub: { other: 0.50 },
        },
        // first call-ups, bust-ups and being benched for a FINAL (or a play-off, or the title
        // decider) first; homesick and itchy feet next; the rest last. A rival agent goes before everything.
        priority: { rival: 4, callup: 3, bustup: 3, homesick: 2, itchy: 2 }, priorityFinal: 3, benchTop: ['final', 'playoff', 'decider'],
        homesickWeek: 4,                 // weeks into settling in when homesickness is rolled, once
        itchySeasons: 3,                 // seasons at the same club
        contractWeeks: [8, 40],          // the week of his final contract season it comes up in (spread by client)
        benchRoles: ['key', 'starter', 'rotation'],
        benchRotationTalk: 0.3,                                      // ...a rotation player raises it this much as often: he misses many games anyway
        // a hothead's row with the manager: per season when hothead is his primary pole, a share of that when it is his
        // secondary, more often while he is out of the team, and never within bustupGapWeeks of the last one
        // (was 0.5 for either pole and no gap: in a full agency that meant a row every few weeks, Dec 2026)
        bustupPerSeason: 0.2, bustupSecondary: 0.6, bustupBenchedMult: 2, bustupBenchWeeks: 3, bustupGapWeeks: 46, bustupClub: -8, bustupTime: -4,
        snubStreak: 3,                   // call-ups in a row that make him a regular
        sponsorLevels: ['national', 'international', 'worldwide'],   // a sponsor approach big enough to turn heads
        spotlightGoals: 3, spotlightRating: 9.0,                     // the performance everyone talks about (2 goals / 8.0 until Dec 2026: too often)
        giants: 2,                                                   // the biggest clubs of a division: their visit to your ground is a big game too (a talk at most; 0 = off)
        giantsTop: 4,                                                // ...but only for a home side in the top 4 itself (Dialogue._nearTop)
        giantsTopAfter: 5,                                           // by the table from this many rounds on; by reputation before
        seasonWeeks: 46,
        rival: { perSeason: 0.05, bondBelow: 50, gapSeasons: 3, base: 0.25, perPoint: 0.10, maxCut: 5, cap: 0.90, floor: 0.02,
            payAt: 0.2, payPoints: 10, extraMax: 5, perTransfer: 2, perSponsor: 1, recordMax: 15, stayBond: 3, fairCap: 1.5 },
    },
    RIVAL_AGENCIES: ['Northgate Sports', 'Blackwell & Reyes', 'Corner Flag Management', 'Halden & Co', 'Twelfth Man Group', 'Longball Partners', 'Touchline Talent', 'Second Half Sports'],
    isTalk(type) { return (DIALOGUE_DATA.talkKinds || []).includes(type); },
    _talkChance(p, kind) {
        const c = this.TALKS.chance[kind]; if (!c) return 1;
        const pe = this.ensurePersonality(p);
        const mine = [pe.primary, pe.secondary].filter(x => c[x] != null).map(x => c[x]);
        return mine.length ? Math.max.apply(null, mine) : (c.other != null ? c.other : 1);
    },
    // may he be approached for an unprompted talk at all right now
    _talkFree(p) {
        const a = GameState.agency;
        if (!a || !p || p.agentId !== 'me' || p.archived || p.retired || p.moraleCase) return false;
        const aw = GameState.absWeek();
        if (p._lastTalkAbs != null && aw - p._lastTalkAbs < this.TALKS.perClientWeeks) return false;
        if ((a.pendingScenes || []).some(e => e.playerId === p.id)) return false;
        if ((a.talkProposals || []).some(e => e.playerId === p.id)) return false;
        return true;
    },
    // An event happened that could make him want to talk. data rides along on the queue entry.
    // opts.rolled: the caller has already settled the chance; opts.pri: a priority other than the kind's.
    proposeTalk(p, kind, data, opts) {
        opts = opts || {};
        if (!GameState.agency || GameState.demoMode || !this._talkFree(p)) return false;
        if (!opts.rolled && Rng.next() >= this._talkChance(p, kind) * (opts.mult != null ? opts.mult : 1)) return false;
        const pri = opts.pri || this.TALKS.priority[kind] || 1;
        (GameState.agency.talkProposals = GameState.agency.talkProposals || []).push(Object.assign({ type: kind, playerId: p.id, pri }, data || {}));
        return true;
    },
    // Once a week, after every trigger has had its say: refill, lapse what was ignored, grant what the
    // tokens allow (highest priority first, then in the order the events happened).
    settleTalks() {
        const a = GameState.agency; if (!a) return;
        const T = this.TALKS, aw = GameState.absWeek(), year = GameState.seasonStartYear;
        a.talkTokens = Math.min(T.maxTokens, (a.talkTokens == null ? T.startTokens : a.talkTokens) + T.refill * Math.sqrt(Agency.clients().length));
        const q = a.pendingScenes = a.pendingScenes || [];
        for (let i = q.length - 1; i >= 0; i--) {
            const e = q[i];
            if (e.talk && !this._talkStillFits(GameState.getPlayer(e.playerId), e)) { q.splice(i, 1); continue; }   // its reason has gone
            if (e.talk && e.expiresAbs != null && aw >= e.expiresAbs) { q.splice(i, 1); this._talkLapsed(e); }
        }
        const props = (a.talkProposals || []).map((e, i) => [e, i]).sort((x, y) => (y[0].pri - x[0].pri) || (x[1] - y[1])).map(x => x[0]);
        a.talkProposals = [];
        // a hat-trick that did not get the bigger talk still earns the short call about the match ball
        const instead = e => { if (e.hat) this.queueMoment({ type: 'hattrick', playerId: e.playerId, oppId: e.oppId, g: e.g }); };
        for (const e of props) {
            const p = GameState.getPlayer(e.playerId);
            if (!p || p.agentId !== 'me') continue;
            if (!this._talkStillFits(p, e)) continue;
            if (a.talkTokens < 1 || p.moraleCase) { instead(e); continue; }   // (a complaint may have opened later in the same week)
            if (e.type === 'rival' && a._rivalSeason === year) continue;   // one rival approach a season across the agency
            a.talkTokens -= 1;
            p._lastTalkAbs = aw; p._lastTalkKind = e.type;
            if (e.type === 'rival') { a._rivalSeason = year; p._rivalSeason = year; }
            delete e.pri;
            q.push(Object.assign(e, { talk: true, expiresAbs: aw + T.expireWeeks }));
            a.talkCount = (a.talkCount || 0) + 1;
        }
    },
    // the talks he is waiting to have with you (shown once already, not answered yet)
    waitingTalks(p) {
        const q = (GameState.agency && GameState.agency.pendingScenes) || [];
        return q.filter(e => e.talk && e.shown && (!p || e.playerId === p.id));
    },
    // the talk was had (a choice was made): it leaves the queue
    talkDone(entry) {
        const q = (GameState.agency && GameState.agency.pendingScenes) || [], i = q.indexOf(entry);
        if (i >= 0) q.splice(i, 1);
    },
    // He reached out and you never answered. A rival approach does not simply go away: he decides
    // without you, as if you had called his bluff.
    _talkLapsed(e) {
        const p = GameState.getPlayer(e.playerId), T = this.TALKS;
        if (!p || p.agentId !== 'me') return;
        const sore = T.sensitive.some(pole => this.hasTrait(p, pole));
        if (p.morale) p.morale.agent = Math.max(0, p.morale.agent + (sore ? T.expireAgentSensitive : T.expireAgent));
        this.addDiary(p, 'dlg2.diary.ignored', { talk: e.type });
        if (e.type === 'rival') this._rivalDecide(p, 'bluff', 0, true);
    },

    // ---- the triggers ----
    // a stable week for a client within a range (so not everyone's contract talk lands in the same week)
    _talkWeek(p, range) {
        let h = 0; const s = String(p.id);
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
        return range[0] + h % (range[1] - range[0] + 1);
    },
    // called once a week per client (weeklyMoments): contract-year nerves, the bust-up, the rival agent,
    // and the fair-pay record a rival approach is later judged by
    _talkTick(p) {
        const T = this.TALKS, year = GameState.seasonStartYear, week = GameState.week;
        const free = typeof Agency !== 'undefined' && Agency.isFreeAgent(p), club = free ? null : Clubs.getClubById(p.clubId);
        if (club && p.wage) {   // was he paid fairly for his ability, week by week
            const f = p._fairPay || (p._fairPay = { sum: 0, n: 0 });
            f.sum += Math.min(T.rival.fairCap, p.wage / Math.max(1, Agency.marketWage(p, club))); f.n += 1;
        }
        if (week > T.seasonWeeks) return;   // the off-season is quiet
        // the last season of his contract, and nobody has renewed it
        if (club && p.contractUntilSeason === year && p._renewSeason !== year && !p.pendingTransfer && !p.retiringThisSeason
            && p._cyTalk !== year && week === this._talkWeek(p, T.contractWeeks)) {
            p._cyTalk = year;
            this.proposeTalk(p, 'contractyear');
        }
        // a hothead and his manager: about once in five seasons (a secondary hothead less), more often while
        // he is out of the team, and at most once a season
        if (club && !p.injury && !p.moraleCase && this.hasTrait(p, 'hothead')
            && !(p._bustupAbs != null && GameState.absWeek() - p._bustupAbs < T.bustupGapWeeks)
            && Rng.next() < T.bustupPerSeason * (this.ensurePersonality(p).primary === 'hothead' ? 1 : T.bustupSecondary) / T.seasonWeeks
                * ((p._benchStreak || 0) >= T.bustupBenchWeeks ? T.bustupBenchedMult : 1))
            this._bustup(p, club);
        // a rival agency: mercenaries whose term with you has run out and who are not yet close to you
        if (this._rivalEligible(p) && Rng.next() < T.rival.perSeason / T.seasonWeeks)
            this.proposeTalk(p, 'rival', { rival: this.RIVAL_AGENCIES[Math.floor(Rng.next() * this.RIVAL_AGENCIES.length)] }, { rolled: true });
    },
    // the incident itself happens whatever the budget says: his club morale drops, the bench stings
    // more (a playing-time complaint is nearer), and you hear about it. The talk follows if there is room.
    _bustup(p, club) {
        const T = this.TALKS;
        p._bustupAbs = GameState.absWeek();
        if (p.morale) { p.morale.club = Math.max(0, p.morale.club + T.bustupClub); p.morale.time = Math.max(0, p.morale.time + T.bustupTime); }
        GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: this._t('dlg2.bustup.subj', { name: p.name }, '{name}: a row with the manager'),
            body: this._t('dlg2.bustup.body', { name: p.name, club: club.name }, '{name} and his manager at {club} had a loud row at training.'), ttl: 4 });
        this.proposeTalk(p, 'bustup', null, { rolled: true });
    },
    // league.js calls this after every match with modelled players in it.
    //   - A performance that turns heads (TALKS.spotlightGoals goals or a rating of TALKS.spotlightRating),
    //     or a goal in a final, puts a client in the spotlight. A hat-trick gets ONE chat: either this
    //     talk or, when the dice or the talk budget say no, the short "hattrick" moment. Never both.
    //   - A match that mattered. Left out of it, fit and available, a client who expected to play takes
    //     it to heart (_bigBench: his club morale drops) and may want a word (the "benched" talk).
    //         final    a cup final or a European final
    //         playoff  a promotion or relegation play-off
    //         decider  the last league round, for a club that can still win the division
    //                  (League._lastDayTitleDeciders: the same test that sends out the invitations)
    //         derby    a league game between two real rivals (js/rivalries-data.js: neighbours, and the
    //                  old rivals who are not, e.g. the two biggest clubs of a country)
    //         giant    one of the division's biggest clubs comes to his ground: a talk at most, no morale
    //   big: a final or a play-off (the best XI is fielded). deciders: the clubs still in the title
    //   race when this is their last league game, else null.
    onMatchPlayed(compId, homeId, awayId, homeAppear, awayAppear, big, deciders) {
        if (!homeAppear && !awayAppear) return;   // nobody of interest in this one
        if (!GameState.agency || GameState.demoMode || typeof Agency === 'undefined') return;
        const T = this.TALKS, aw = GameState.absWeek();
        const comp = (typeof COMPETITIONS !== 'undefined' && COMPETITIONS[compId]) || {};
        const final = !!big && (comp.type === 'cup' || comp.type === 'cont');
        const played = new Map();
        [[homeAppear, awayId], [awayAppear, homeId]].forEach(([list, oppId]) => (list || []).forEach(x => {
            if (!x || !x.p) return;
            played.set(x.p, x);
            if (x.p.agentId !== 'me') return;
            const g = x.g || 0, hat = g >= 3;
            const data = { why: final ? 'final' : 'match', oppId, g, rating: x.rating != null ? x.rating : null };
            if (hat) {
                data.hat = true;
                // an earlier game of the same week already put him forward: the hat-trick is the better story
                const prior = (GameState.agency.talkProposals || []).find(e => e.playerId === x.p.id && e.type === 'spotlight' && e.why !== 'sponsor');
                if (prior) { Object.assign(prior, data); return; }
            }
            const turnsHeads = g >= T.spotlightGoals || (x.rating || 0) >= T.spotlightRating || (final && g > 0);
            const proposed = turnsHeads && this.proposeTalk(x.p, 'spotlight', data);
            if (hat && !proposed) this.queueMoment({ type: 'hattrick', playerId: x.p.id, oppId, g });
        }));
        const hc = Clubs.getClubById(homeId), ac = Clubs.getClubById(awayId);
        const league = comp.type === 'league' && !!hc && !!ac && this._senior(hc) && this._senior(ac);
        const derby = league && typeof Rivalries !== 'undefined' ? Rivalries.between(hc, ac) : null;   // 'derby' | 'classic' | null
        // one of the division's biggest clubs comes to town: a big game for the home side, if the home side
        // is up there itself (TALKS.giantsTop). For a club near the bottom it is one more game it will lose.
        const giants = league ? this._divisionGiants(hc.division) : [];
        const vsGiant = id => league && id === homeId && giants.includes(awayId) && !giants.includes(id) && this._nearTop(hc.division, id);
        // what the match is to a club: the biggest occasion that applies
        const kindFor = id => final ? 'final' : big ? 'playoff' : (deciders && deciders.has(id)) ? 'decider' : derby ? 'derby' : vsGiant(id) ? 'giant' : null;
        if (!kindFor(homeId) && !kindFor(awayId)) return;
        Agency.clients().forEach(p => {
            const cid = effectiveClubId(p);
            if (cid !== homeId && cid !== awayId) return;
            const kind = kindFor(cid); if (!kind) return;
            if (played.get(p)) return;
            if (p.injury || p._banServedAbs === aw) return;                                        // hurt or suspended: not the manager's choice
            if (typeof Internationals !== 'undefined' && Internationals.clientAway && Internationals.clientAway(p)) return;
            const role = p.onLoanAt === cid ? (p.loanRole || 'starter') : p.squadRole;
            if (!T.benchRoles.includes(role)) return;                                              // a fringe or youth player did not expect to play
            const oppId = cid === homeId ? awayId : homeId;
            this._bigBench(p, kind, oppId);
            const data = { oppId, bench: kind };
            if (kind === 'derby' && derby === 'classic') data.classic = true;   // old rivals, not neighbours: worded differently
            this.proposeTalk(p, 'benched', data, Object.assign({}, T.benchTop.includes(kind) ? { pri: T.priorityFinal } : {}, role === 'rotation' ? { mult: T.benchRotationTalk } : {}));
        });
    },
    // Left out of a match that mattered: a one-off drop in CLUB morale. MORALE.BIG_BENCH_CLUB sets it
    // by the occasion, MORALE.BIG_BENCH_ROLE by his squad role (a key man or a starter expected to
    // play, a rotation player only hoped to). Two things scale it:
    //   - what the club means to him (Agency.benchPatience, the multiplier on a week on the bench):
    //     a veteran understudy or a man at his dream club shrugs it off, one who has outgrown the
    //     club does not;
    //   - PERSONALITY_EFFECTS.bigMomentMorale: a showman takes it harder, as he takes more from a medal.
    // It is his own club's decision, so a loanee feels nothing here (his club morale is about the
    // club that owns him), and neither does a client whose club morale is pinned: an under-18, a
    // move already agreed, a sandbox lock. One hit a week at most, the biggest (the play-off legs
    // and their final all fall in one week). From MORALE.BIG_BENCH_NOTE points you get a note,
    // except after a derby.
    _bigBench(p, kind, oppId) {
        const M = typeof MORALE !== 'undefined' ? MORALE : null;
        const base = M && M.BIG_BENCH_CLUB ? M.BIG_BENCH_CLUB[kind] : 0;
        if (!base || !p.morale) return 0;
        if (p.onLoanAt || p.pendingTransfer || p.moraleLock || (p.age || 0) < M.CLUB_LOCK_UNDER_AGE) return 0;
        const share = M.BIG_BENCH_ROLE[p.squadRole] || 0;
        const d = base * share * Agency.benchPatience(p) * this.traitMult(p, 'bigMomentMorale');
        const aw = GameState.absWeek(), w = p._bigBench && p._bigBench.aw === aw ? p._bigBench : (p._bigBench = { aw, d: 0 });
        if (d >= w.d) return 0;                                   // nothing, or no more than he took earlier this week
        const before = p.morale.club;
        p.morale.club = Math.max(0, before + (d - w.d)); w.d = d;
        if (kind !== 'derby' && !w.noted && -d >= M.BIG_BENCH_NOTE) {
            w.noted = true;
            const club = Clubs.getClubById(p.clubId), opp = Clubs.getClubById(oppId);
            const v = { name: p.name, club: club ? club.name : '', opponent: opp ? opp.name : '' };
            // matchNews: if you are invited to watch this very game, the mail waits until you have (Attend.holdSpoilers)
            GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', ttl: 4, matchNews: true,
                subject: this._t('dlg2.bench.subj', v, '{name}: left out of the big game'),
                body: this._t('dlg2.bench.' + kind, v, '{club} left {name} out against {opponent}, fit as he was. He has taken it to heart.') });
        }
        return p.morale.club - before;
    },
    // Is the club among the top TALKS.giantsTop of its division? By the table, once TALKS.giantsTopAfter rounds
    // have been played; before that the table says nothing yet, so by reputation.
    _nearTop(div, clubId) {
        const T = this.TALKS, L = GameState.league || {};
        const rows = ((L.mdIndex || {})[div] || 0) >= T.giantsTopAfter && typeof League !== 'undefined'
            ? League.sortedTable(div).map(r => r.clubId)
            : Clubs.getClubsByDivision(div).slice().sort((a, b) => b.reputation - a.reputation).map(c => c.id);
        const i = rows.indexOf(clubId);
        return i >= 0 && i < T.giantsTop;
    },
    // the clubs everyone in a division wants to play against: its TALKS.giants biggest by reputation (cached per week)
    _divisionGiants(div) {
        const aw = GameState.absWeek(), c = this._giants && this._giants.aw === aw ? this._giants : (this._giants = { aw, by: {} });
        if (!c.by[div]) c.by[div] = Clubs.getClubsByDivision(div).slice().sort((a, b) => b.reputation - a.reputation).slice(0, this.TALKS.giants).map(x => x.id);
        return c.by[div];
    },
    // simulation.js calls this when a sponsor approaches a client
    onSponsorApproach(p, offer) {
        if (!offer) return;
        if (this.TALKS.sponsorLevels.includes(offer.level) || offer.standout) this.proposeTalk(p, 'spotlight', { why: 'sponsor' });
    },
    // intl-callups.js calls this when the squads of a window are named.
    //   squads { nation: { list: [{ id }] } }   by { nation: [eligible clients] }   wasCalled { id: had he been called before }
    //   summer: the squads are for a summer tournament
    onCallups(info) {
        if (!info || !info.squads) return;
        const T = this.TALKS, nameOf = nid => (typeof Internationals !== 'undefined' && Internationals.name) ? Internationals.name(nid) : nid;
        Object.keys(info.squads).forEach(nid => {
            const ids = new Set(((info.squads[nid] || {}).list || []).map(e => e.id));
            ((info.by || {})[nid] || []).forEach(p => {
                if (ids.has(p.id)) {
                    // only his first ever call-up: every line of the chat is about that day (a veteran named
                    // for his tenth tournament used to get it too)
                    const was = (info.wasCalled || {})[p.id];
                    const first = Internationals.isFirstCallup ? Internationals.isFirstCallup(p, was) : !was;
                    p._cuStreak = (p._cuStreak || 0) + 1;
                    if (first) this.proposeTalk(p, 'callup', { nation: nameOf(nid), why: 'first' });
                } else {
                    // eligible, fit, a regular until now, and not picked
                    if ((p._cuStreak || 0) >= T.snubStreak) this.proposeTalk(p, 'snub', { nation: nameOf(nid) });
                    p._cuStreak = 0;
                }
            });
        });
    },

    // ---- the talks themselves ----
    // Words land by who he is (the fit columns of the Choices sheet); on top of that a few choices do
    // something of their own. arg: the points of commission offered in the rival talk.
    resolveTalk(p, scene, key, arg) {
        const kind = scene.momentType;
        if (kind === 'rival') return this._resolveRival(p, scene, key, arg);
        let note = null;
        const cost = this.choiceCost(p, kind, key);
        if (cost && GameState.agency.balance < cost) return { ok: false, message: I18n.t('dlg.notEnough', { amt: UI.money(cost) }) };
        if (cost) {
            GameState.agency.balance -= cost; GameState.addFinance(key === 'language' ? 'Client support' : 'Gifts & relationships', -cost);
            note = this._t('dlg2.note.paid', { amt: UI.money(cost) }, 'On your account (−€{amt}).');
        }
        const rx = this.react(p, kind, key);
        this._applyReaction(p, rx.reaction);
        const good = rx.reaction === 'good' || rx.reaction === 'great', bad = rx.reaction === 'bad' || rx.reaction === 'awful';
        const bump = (dim, d) => { if (d && p.morale) p.morale[dim] = Math.max(0, Math.min(100, p.morale[dim] + d)); };
        const pledge = type => { if (this.makePledge(p, type)) note = this._pledgeNote(this._t('dlg2.note.pledge.' + type, { w: p.pledge.dueAbs - GameState.absWeek() }, 'You have given him your word.')); };
        const s = p.settling;
        switch (kind + ':' + key) {
            // homesick: the family and the course really shorten the settling-in
            case 'homesick:family': if (s) s.weeksLeft = Math.max(1, Math.ceil(s.weeksLeft / 2)); bump('club', 4); break;
            case 'homesick:language': if (s && !s.knowsLang && !(s.services || {}).language) { (s.services = s.services || {}).language = true; s.weeksLeft = Math.max(1, Math.ceil(s.weeksLeft / 2)); } break;
            case 'homesick:home': pledge('home'); break;
            // itchy feet
            case 'itchy:move': pledge('move'); break;
            case 'itchy:soon': pledge('moveSoon'); break;
            case 'itchy:stay': bump('club', good ? 6 : bad ? -4 : 0); break;
            case 'itchy:role': if (good) bump('time', 5); break;
            // contract-year nerves: "push the club" really asks the club for talks
            case 'contractyear:reassure': if (good) bump('club', 3); break;
            case 'contractyear:renew': { const r = Agency.requestRenewalTalks(p); if (r && r.message) note = r.message; break; }
            // benched for the big game
            case 'benched:blame': bump('club', -3); break;                     // you have stoked it
            case 'benched:earn': if (good) bump('time', 4); break;
            // the bust-up
            case 'bustup:calm': if (good) bump('club', 5); break;
            case 'bustup:back': { const club = Clubs.getClubById(effectiveClubId(p)); if (club) Agency.changeRelationship(club.id, -3); bump('agent', 3); break; }
            case 'bustup:apologise': if (good) bump('club', 8); break;        // he makes it up with the manager
            // the spotlight: pushing the deal brings one (see _pushSponsors)
            case 'spotlight:push': if (good) note = this._pushSponsors(p); break;
            case 'snub:club': if (good) bump('club', 3); break;
        }
        const rows = DIALOGUE_DATA.moments.filter(r => r.beat === 'reply' && r.kind === kind && r.choice === key);
        const revealed = this._afterTalk(p, rx, kind, key);
        return { ok: true, reply: this._pick(this._rowsFor(rows, rx.reaction), p, scene.extra), note, reaction: rx.reaction, revealed };
    },

    // "Push the deal" while everyone is looking. Whatever is said in the chat happens in the game:
    //   - an offer is on your desk already: every option in it goes up by SPONSOR_COVER_BOOST;
    //   - he is free for a sponsor: one really gets in touch next week (Sim._sponsorOffers, p._sponsorLead),
    //     even if he has had this season's approach;
    //   - he cannot take one on now (two deals, out on loan, injured): his next offer is worth more.
    _pushSponsors(p) {
        const boost = typeof SPONSOR_COVER_BOOST !== 'undefined' ? SPONSOR_COVER_BOOST : 1.1, pct = Math.round((boost - 1) * 100);
        const mail = (GameState.inbox || []).find(m => m.kind === 'sponsor' && m.offer && m.offer.playerId === p.id);
        if (mail && !mail.offer.pushed) {
            mail.offer.pushed = true;
            (mail.offer.options || []).forEach(o => { o.weekly = Math.round(o.weekly * boost / 10) * 10; o.annual = Math.round(o.annual * boost / 100) * 100; });
            return this._t('dlg2.note.pushOffer', { pct }, 'You pushed them: the sponsor offers in your inbox have gone up by {pct}%.');
        }
        if (!mail && !p.injury && !p.onLoanAt && !p.retiringThisSeason && Agency.activeSponsorCount(p) < Agency.MAX_SPONSORS) {
            p._sponsorLead = true;
            return this._t('dlg2.note.pushLead', null, 'You made some calls. A sponsor will send you an offer for him next week.');
        }
        p._coverBoost = true;
        return this._t('dlg2.note.pushLater', { pct }, 'He cannot take on another sponsor right now. His next offer will be worth {pct}% more.');
    },

    // ---- the rival agent ----
    // The only talk with a mechanic of its own, kept small: the rival is a name in the text. It only
    // comes for a mercenary (primary or secondary) whose minimum term with you has run out, who is not
    // yet a Confidant, and who has not had such a talk in the last three seasons. He stays or he leaves.
    _rivalEligible(p) {
        const R = this.TALKS.rival, a = GameState.agency, year = GameState.seasonStartYear;
        if (!a || a._rivalSeason === year) return false;
        if (!p || p.agentId !== 'me' || p.repExpired !== true) return false;
        if (p._rivalSeason != null && year - p._rivalSeason < R.gapSeasons) return false;
        return this.hasTrait(p, 'mercenary') && this.bondOf(p) < R.bondBelow;
    },
    // What you have shown him, in points (-15 .. +15). The main part: was he paid fairly for his
    // ability while he was yours (1.0 = the market wage: 0 points; 1.2 and up: +10; 0.8 and under: -10).
    // On top, up to +5 for the transfers you completed for him and the sponsors you brought in.
    trackRecord(p) {
        const R = this.TALKS.rival, f = p._fairPay;
        let avg = f && f.n ? f.sum / f.n : null;
        if (avg == null) {   // an older save: start from where he stands today
            const club = Clubs.getClubById(p.clubId);
            avg = club && p.wage ? Math.min(R.fairCap, p.wage / Math.max(1, Agency.marketWage(p, club))) : 1;
        }
        const pay = Math.max(-R.payPoints, Math.min(R.payPoints, (avg - 1) / R.payAt * R.payPoints));
        const since = p._signedAbs || 0;
        const deals = ((p.history && p.history.fees) || []).filter(x => (x.t || 0) >= since).length;
        const extra = Math.min(R.extraMax, deals * R.perTransfer + (p.sponsorDeals || []).length * R.perSponsor);
        return Math.max(-R.recordMax, Math.min(R.recordMax, pay + extra));
    },
    // how many points of commission you can still give up (it never goes below 1%)
    rivalMaxCut(p) { return Math.max(0, Math.min(this.TALKS.rival.maxCut, (p.wageCommission || 0) - 1)); },
    // his chance to stay: 25% on your present terms; your record with him moves it (twice over if you
    // lean on it); every point of commission you give up adds 10 points; never above 90%
    rivalStayChance(p, key, cut) {
        const R = this.TALKS.rival;
        const c = R.base + this.trackRecord(p) / 100 * (key === 'remind' ? 2 : 1) + (key === 'cut' ? (cut || 0) * R.perPoint : 0);
        return Math.max(R.floor, Math.min(R.cap, c));
    },
    // he decides. Returns true if he stays. silent: no chat is open (the talk lapsed), so a mail tells you.
    _rivalDecide(p, key, cut, silent) {
        const R = this.TALKS.rival;
        cut = key === 'cut' ? Math.max(1, Math.min(this.rivalMaxCut(p), cut || 1)) : 0;
        const stays = Rng.next() < this.rivalStayChance(p, key, cut);
        if (stays) {
            if (cut) {   // the new rate holds for the rest of his time with you
                p.wageCommission = Math.max(1, (p.wageCommission || 0) - cut);
                p.sponsorCommission = Math.max(1, (p.sponsorCommission || 0) - cut);
            }
            this.addBond(p, R.stayBond);
            this.addDiary(p, 'dlg2.diary.rivalStayed', {});
            if (silent) GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: this._t('dlg2.rival.stayedSubj', { name: p.name }, '{name} stays with you'), body: this._t('dlg2.rival.stayedBody', { name: p.name }, '{name} turned the other agency down.'), ttl: 4 });
        } else {
            // the same way out as a client who walks at breaking point (Sim.clientWalksOut); he has told
            // you himself, so no second call follows
            const body = this._t('dlg2.rival.leftBody', { name: p.name }, '{name} has signed with another agency.');
            if (typeof Sim !== 'undefined' && Sim.clientWalksOut) Sim.clientWalksOut(p, { body });
            else { p.agentId = null; p.moraleCase = null; }
        }
        return stays;
    },
    _resolveRival(p, scene, key, cut) {
        if (!['cut', 'remind', 'bluff'].includes(key)) return { ok: false, message: I18n.t('dlg.talk.unknownChoice') };
        if (key === 'cut' && this.rivalMaxCut(p) < 1) return { ok: false, message: this._t('dlg2.rival.noCut', null, 'Your commission cannot go any lower.') };
        const before = p.wageCommission;
        const stays = this._rivalDecide(p, key, cut, false);
        const rows = DIALOGUE_DATA.moments.filter(r => r.beat === 'reply' && r.kind === 'rival' && r.choice === key && r.outcome === (stays ? 'good' : 'bad'));
        const note = stays
            ? (key === 'cut' ? this._t('dlg2.note.rivalStayedCut', { from: before, to: p.wageCommission }, 'He stays. Your commission is {to}% from now on (it was {from}%).') : this._t('dlg2.note.rivalStayed', null, 'He stays, on the terms you have.'))
            : this._t('dlg2.note.rivalLeft', null, 'He has left the agency.');
        this._remember(p, 'rival', key, null);
        // the outcome is shown as it is; the odds behind it never are
        return { ok: true, reply: this._pick(rows, p, scene.extra), note, stayed: stays, revealed: stays ? this._maybeReveal(p, 'mercenary') : null };
    },

    // =================================================== reciprocity (Phase 4)
    KEEPSAKES: ['a signed shirt from his debut', 'a watch with a date engraved on the back', 'a framed photo of the two of you at his first signing', 'the match ball from his best game, signed by the whole squad', 'a bottle from a vineyard he part-owns'],
    // the same keepsakes as he says them when he hands them over (the packs carry theirs in `said`)
    KEEPSAKES_SAID: {
        'a signed shirt from his debut': 'a signed shirt from my debut',
        'a framed photo of the two of you at his first signing': 'a framed photo of the two of us at my first signing',
        'the match ball from his best game, signed by the whole squad': 'the match ball from my best game, signed by the whole squad',
        'a bottle from a vineyard he part-owns': 'a bottle from a vineyard I part-own',
    },
    keepsakeSaid(v) {
        const pk = this._pack();
        if (pk) return (pk.said && pk.said[v]) || (pk.vocab && pk.vocab[v]) || v;
        return this.KEEPSAKES_SAID[v] || v;
    },
    // Called from addBond: a big moment at Confidant+ sometimes moves him to give something back.
    _maybeThanks(p, delta) {
        if (p.archived || delta < 3 || this.bondOf(p) < 50) return;
        const year = GameState.seasonStartYear;
        // a gesture like this should feel special: at most once every 6 years for any one player
        // (previously once a season, which let a handful of confidants gift you every single year)
        if (p._thanksSeason != null && year - p._thanksSeason < 6) return;
        if (Rng.next() > 0.3) return;
        p._thanksSeason = year;
        const money = Rng.next() < 0.5;
        this.queueMoment(money
            ? { type: 'thanks', playerId: p.id, gift: 'money', value: Math.min(40000, Math.max(1000, Math.round((p.wage || 5000) * 1.5 / 100) * 100)) }
            : { type: 'thanks', playerId: p.id, gift: 'keepsake', thing: this.KEEPSAKES[Math.floor(Rng.next() * this.KEEPSAKES.length)] });
    },
    // Confidant+ perk: instead of a complaint landing cold, he pulls you aside first — a quiet
    // two-week head start before the formal case machinery begins. Once a season, per client.
    tipOff(p, dim) {
        const aw = GameState.absWeek(), year = GameState.seasonStartYear;
        if (p._tipUntil != null) {
            if (aw < p._tipUntil) return true;          // still inside the grace he bought you
            delete p._tipUntil; return false;           // grace over: the case opens for real
        }
        if (this.bondOf(p) < 50 || p._tipSeason === year) return false;
        p._tipSeason = year; p._tipUntil = aw + 2;
        const what = { time: I18n.t('dlg.tip.time'), club: I18n.t('dlg.tip.club'), wage: I18n.t('dlg.tip.wage'), agent: I18n.t('dlg.tip.agent') }[dim] || I18n.t('dlg.tip.something');
        const What = what.charAt(0).toUpperCase() + what.slice(1);
        GameState.addMail({
            playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('dlg.tip.subj', { name: p.name }),
            body: I18n.t('dlg.tip.body', { name: p.name, what: What }), ttl: 4
        });
        // too important to sit unread among the week's news: it also pops up after the week summary
        // (Sim.advanceWeek hands these on as spotlights; transient, the mail is the record)
        (GameState._weekSpotlights = GameState._weekSpotlights || []).push({
            icon: '🤫', title: I18n.t('dlg.tip.subj', { name: p.name }), quote: I18n.t('dlg.tip.quote', { what: What }),
            note: I18n.t('dlg.tip.note'), playerId: p.id
        });
        GameState.addLog(I18n.t('dlg.tip.log', { name: p.name }), 'morale');
        return true;
    },
    // ---- the summer calendar (December 2026) ----
    // Each kind of summer event at most once a summer and at most SUMMER.max in all, one per client: five
    // christenings in one summer read as one long repeat. They arrive one a week from the first week of the
    // season (summerQueue). Whoever is not picked can come up in a later summer: nothing is marked for him.
    // Per kind: bond = the closeness he needs (50 Confidant, 25 Trusted); chance = per eligible client and
    // summer, or the highest of `poles` he has (primary or secondary). Wedding and christening keep their
    // own rule (a discovered partner or kids, 25%). Once in a career unless said otherwise.
    SUMMER: {
        max: 4,
        kinds: {
            housewarming: { bond: 50, chance: 0.4, withinWeeks: 56, raise: 1.3 },   // a move or a 30% raise in the last year; once per club
            birthday30: { bond: 50, chance: 0.6, age: 29 },                         // he turns thirty this season
            charity: { bond: 25, minAge: 24, chance: 0.03, poles: { showman: 0.10, humble: 0.10 } },
            camp: { bond: 25, minAge: 24, chance: 0.04, poles: { homebody: 0.08, humble: 0.08, loyal: 0.08 } },
            restaurant: { bond: 25, minAge: 26, chance: 0.02, poles: { showman: 0.07, mercenary: 0.07, adventurer: 0.05 } },
            business: { bond: 25, minAge: 26, chance: 0.02, poles: { mercenary: 0.07, professional: 0.07, showman: 0.05 } },
            postcard: { bond: 50, chance: 0.35, only: 'adventurer', gap: 2 },       // from his holiday; not two summers running
            coaching: { bond: 25, minAge: 30, chance: 0.10, poles: { professional: 0.25 } },
        },
    },
    // the moments that are invitations (attend / gift / decline); 'invite' itself is the wedding or christening
    INVITE_KINDS: ['invite', 'housewarming', 'birthday30', 'charity', 'camp', 'restaurant', 'business'],
    isInvite(type) { return this.INVITE_KINDS.includes(type); },
    _summerOk(p, kind, year, bond) {
        const S = this.SUMMER.kinds[kind], ev = p._ev || {};
        if (bond < S.bond) return false;
        if (kind === 'housewarming') return !!p.clubId && ev.housewarming !== p.clubId && this._newHome(p, S);
        if (kind === 'birthday30') return p.age === S.age && !ev.birthday30;
        if (kind === 'postcard') return this.hasTrait(p, S.only) && !(ev.postcard != null && year - ev.postcard < S.gap);
        return !ev[kind] && (p.age || 0) >= (S.minAge || 0);
    },
    // a reason to buy a house: he joined his club, or his wage rose by S.raise or more, in the last S.withinWeeks
    _newHome(p, S) {
        const now = GameState.absWeek(), h = p.history || {}, fees = h.fees || [], last = fees[fees.length - 1];
        if (last && last.toId === p.clubId && now - last.t <= S.withinWeeks) return true;
        const w = h.wage || [];
        for (let i = w.length - 1; i > 0 && now - w[i].t <= S.withinWeeks; i--)
            if (w[i - 1].value > 0 && w[i].value >= w[i - 1].value * S.raise) return true;
        return false;
    },
    _summerChance(p, S) {
        let c = S.chance || 0;
        for (const pole of Object.keys(S.poles || {})) if (this.hasTrait(p, pole)) c = Math.max(c, S.poles[pole]);
        return c;
    },
    // cands: kind -> eligible clients. Picks the kinds at random, one client each, no client twice.
    _planSummer(cands, year) {
        const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Rng.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
        const used = new Set(), plan = [];
        for (const k of shuffle(Object.keys(cands))) {
            if (plan.length >= this.SUMMER.max) break;
            const p = shuffle(cands[k].slice()).find(c => !used.has(c.id));
            if (p) { used.add(p.id); plan.push([k, p]); }
        }
        const now = GameState.absWeek(), q = GameState.agency.summerQueue = [];
        plan.forEach(([k, p], i) => {
            let entry;
            if (k === 'wedding') { p._evWedding = true; entry = { type: 'invite', playerId: p.id, occasion: 'my wedding' }; }
            else if (k === 'christening') { p._evChristening = true; entry = { type: 'invite', playerId: p.id, occasion: "the little one's christening" }; }
            else { (p._ev = p._ev || {})[k] = k === 'housewarming' ? p.clubId : year; entry = { type: k, playerId: p.id }; }
            if (i === 0) this.queueMoment(entry); else q.push({ due: now + i, entry });
        });
    },
    // one a week (weeklyMoments): the next summer event that is due, if he is still your client
    _summerTick() {
        const q = GameState.agency && GameState.agency.summerQueue;
        if (!q || !q.length) return;
        const i = q.findIndex(e => e.due <= GameState.absWeek());
        if (i < 0) return;
        const e = q.splice(i, 1)[0], p = GameState.getPlayer(e.entry.playerId);
        if (p && p.agentId === 'me' && !p.archived) this.queueMoment(e.entry);
    },
    // Season-rollover social calendar: the summer events above, and the restless talk.
    onSeasonRollover() {
        const year = GameState.seasonStartYear;   // already the NEW season by this point
        const itchy = [], cands = {}, add = (k, p) => (cands[k] = cands[k] || []).push(p);
        Agency.clients().forEach(p => {
            const bond = this.bondOf(p);
            const f = this.ensureFacts(p);
            // three seasons or more at one club: some grow restless
            if (p.clubId && !p.pendingTransfer && typeof Sim !== 'undefined' && Sim._seasonsAtClub && Sim._seasonsAtClub(p) >= this.TALKS.itchySeasons)
                itchy.push(p);
            // a financial-advisor contract that has just run out: remind the agent to renew it
            if (p._finAdvisorUntil != null && year >= p._finAdvisorUntil) {
                delete p._finAdvisorUntil;
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('dlg.adv.expiredSubj', { name: p.name }), body: I18n.t('dlg.adv.expiredBody', { name: p.name }), ttl: 6 });
            }
            if (bond >= 50 && f.family.discovered) {
                if (f.family.status === 'partner' && !p._evWedding && Rng.next() < 0.25) add('wedding', p);
                else if (f.family.status === 'kids' && !p._evChristening && Rng.next() < 0.25) add('christening', p);
            }
            for (const k of Object.keys(this.SUMMER.kinds))
                if (this._summerOk(p, k, year, bond) && Rng.next() < this._summerChance(p, this.SUMMER.kinds[k])) add(k, p);
            // family life moves on over the years: single → partner → kids. A change re-opens the topic
            // (discovered reset), so a yearly check-in can catch it (D6). Rolled AFTER this year's social
            // events so it only affects future seasons — this year's status is what triggers them.
            if (f.family) {
                if (f.family.status === 'single' && Rng.next() < 0.14) { f.family.status = 'partner'; f.family.discovered = false; }
                else if (f.family.status === 'partner' && Rng.next() < 0.14) { f.family.status = 'kids'; f.family.discovered = false; }
            }
        });
        this._planSummer(cands, year);
        // restless after three seasons at one club: one such talk a summer, not one per long-serving client
        for (let i = itchy.length - 1; i > 0; i--) { const j = Math.floor(Rng.next() * (i + 1)); [itchy[i], itchy[j]] = [itchy[j], itchy[i]]; }
        for (const p of itchy) if (this.proposeTalk(p, 'itchy')) break;
    },
    // =================================================== settling in & concierge (Phase 4)
    // Language map: a move to a country that shares no language with what he speaks starts a
    // settling-in period — a small morale drag and a small form drag until he finds his feet.
    LANGS: { Netherlands: ['nl'], Belgium: ['nl', 'fr'], England: ['en'], Germany: ['de'], Switzerland: ['de', 'fr', 'it'], Spain: ['es'], Italy: ['it'], France: ['fr'], Portugal: ['pt'] },
    // every country he has genuinely played in (senior apps) — he picked up the language there
    _countriesPlayedIn(p) {
        const out = new Set();
        if (typeof careerByClub === 'function')
            for (const c of careerByClub(p)) { if (!c.agg || !c.agg.apps) continue; const club = Clubs.getClubById(c.clubId); if (club && club.country) out.add(club.country); }
        return out;
    },
    // languages he speaks: his nationality's (we assume all national languages), any he's learned via a
    // move, and any from a country he's actually played in (D7)
    _langsOf(p) {
        const langs = new Set((this.LANGS[p.nationality] || []).concat(p._langs || []));
        for (const country of this._countriesPlayedIn(p)) (this.LANGS[country] || []).forEach(l => langs.add(l));
        return [...langs];
    },
    _startSettling(p, club, opts = {}) {
        if (!club || !this.LANGS[club.country]) return;
        const home = (p.facts && p.facts.home) || this._homeCountryOf(p);
        if (club.country === home) return;                                // moving (back) home — no adjustment
        // Settling in is about changing COUNTRY, not clubs. A Spaniard going Stuttgart -> Dortmund
        // has already found a flat, a school and the language; he does not start again from zero
        // just because he changed employer. Only a move across a border restarts it.
        if (opts.from && opts.from === club.country) return;
        const speaks = this._langsOf(p);
        const knowsLang = this.LANGS[club.country].some(l => speaks.includes(l));
        let weeks = 12 + Math.floor(Rng.next() * 7);                       // 12–18 weeks base
        // a homebody is uprooted and feels it (x1.75); this is what an adventurer lives for (x0.5)
        const settle = this._effect('settleWeeks') ? this.traitFlat(p, 'settleWeeks') : (this.hasTrait(p, 'homebody') ? 1.75 : this.hasTrait(p, 'adventurer') ? 0.5 : null);
        if (settle != null) weeks = Math.round(weeks * settle);
        if (knowsLang) weeks = Math.max(1, Math.round(weeks * 0.25));      // already speaks it: 75% shorter, not skipped
        if (opts.loan) weeks = Math.max(1, Math.round(weeks * 0.5));       // a loan is temporary — he knows he'll be off again soon
        p.settling = { weeksLeft: weeks, morale: !knowsLang, knowsLang, lang: this.LANGS[club.country][0], services: {}, loan: !!opts.loan };
        GameState.addMail({
            playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('dlg.settle.subj', { name: p.name }),
            body: knowsLang
                ? I18n.t('dlg.settle.bodyKnows', { name: p.name, weeks })
                : I18n.t('dlg.settle.bodyNo', { name: p.name, weeks }), ttl: 5
        });
    },
    _settleTick(p) {
        const s = p.settling; if (!s) return;
        s.age = (s.age || 0) + 1;
        if (s.age === this.TALKS.homesickWeek) this.proposeTalk(p, 'homesick');   // still finding his feet abroad
        if (s.morale && s.weeksLeft % 2 === 0) p.morale.club = Math.max(0, p.morale.club - 1);
        s.weeksLeft -= 1;
        if (s.weeksLeft <= 0) {
            p._langs = (p._langs || []).concat(s.lang);   // he leaves the period with the language
            delete p.settling;
            GameState.addMail({ playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('dlg.settle.doneSubj', { name: p.name }), body: I18n.t('dlg.settle.doneBody', { name: p.name }), ttl: 3 });
        }
    },
    // Only certain temperaments are loose with money: the flashy showman and the impulsive hothead.
    // Sensible types never blow it on a bad scheme, so they never need an advisor.
    RISKY_MONEY_POLES: ['showman', 'hothead'],
    MONEY_TROUBLE_WEEKLY: 0.0006,   // deliberately rare: ~1 incident/season across a 60-strong roster
    _moneyRiskPole(p) { return this.RISKY_MONEY_POLES.find(pole => this.hasTrait(p, pole)) || null; },
    _moneyRisky(p) { return !!this._moneyRiskPole(p); },
    // whether you already KNOW he's reckless with money (a revealed risky trait) — drives the UI hint
    moneyRiskKnown(p) {
        const pe = p.personality; if (!pe) return false;
        return (pe.revP && this.RISKY_MONEY_POLES.includes(pe.primary)) || (pe.revS && this.RISKY_MONEY_POLES.includes(pe.secondary));
    },
    advisorEngaged(p) { return p._finAdvisorUntil != null && GameState.seasonStartYear < p._finAdvisorUntil; },
    // rare off-field money trouble, only for the reckless; a financial advisor (multi-year) heads it off
    _moneyTick(p, year) {
        if (!this._moneyRisky(p)) return;                                  // sensible players don't do this
        if (Rng.next() > this.MONEY_TROUBLE_WEEKLY) return;
        if (this.advisorEngaged(p)) {
            if (Rng.next() < 0.5) {
                GameState.addMail({ playerId: p.id, kind: 'news', cat: 'general', subject: I18n.t('dlg.adv.earnsSubj', { name: p.name }), body: I18n.t('dlg.adv.earnsBody', { name: p.name }), ttl: 3 });
                this.addBond(p, 1);
            }
            return;
        }
        p.morale.wage = Math.max(0, p.morale.wage - 12);
        p.morale.agent = Math.max(0, p.morale.agent - 4);
        const flavour = this.hasTrait(p, 'showman') ? I18n.t('dlg.money.flavourShowman') : I18n.t('dlg.money.flavourImpulse');
        GameState.addMail({ playerId: p.id, kind: 'news', cat: 'morale', subject: I18n.t('dlg.money.badSubj', { name: p.name }), body: I18n.t('dlg.money.badBody', { name: p.name, flavour }), ttl: 5 });
        this._maybeReveal(p, this._moneyRiskPole(p));   // the incident lays his reckless streak bare
    },
    // the concierge menu (client page): each purchase is the agent doing his real job
    SERVICES: {
        language: { label: 'Language course', cost: 5000 },
        house: { label: 'House hunting', cost: 8000 },
        family: { label: 'Fly the family over', cost: 4000 },
        media: { label: 'Media training', cost: 10000 }
    },
    ADVISOR_PER_YEAR: 2500,
    // a modest discount for committing to more years (so you don't have to re-hire every season)
    advisorCost(years) {
        years = Math.max(1, Math.min(5, years || 1));
        return Math.round(this.ADVISOR_PER_YEAR * years * (1 - Math.min(0.2, 0.05 * (years - 1))) / 50) * 50;
    },
    // hire (or extend) a financial advisor for 1–5 seasons — its own path, since the cost and the
    // multi-season term differ from the fixed one-off services
    hireAdvisor(p, years) {
        years = Math.max(1, Math.min(5, years || 1));
        const cost = this.advisorCost(years);
        if (GameState.agency.balance < cost) return { ok: false, message: I18n.t('dlg.notEnough', { amt: UI.money(cost) }) };
        // extends from the current end if he's already covered, otherwise from this season
        const from = this.advisorEngaged(p) ? p._finAdvisorUntil : GameState.seasonStartYear;
        p._finAdvisorUntil = from + years;
        GameState.agency.balance -= cost;
        GameState.addFinance('Client support', -cost);
        this.addBond(p, 1);
        const through = GameState.seasonLabelFor(p._finAdvisorUntil - 1);
        GameState.addLog(I18n.t('dlg.adv.engagedLog', { name: p.name, years, through, amt: UI.money(cost) }), 'info');
        return { ok: true, message: I18n.t('dlg.adv.engagedMsg', { name: p.name, through, amt: UI.money(cost) }) };
    },
    buyService(p, kind, years) {
        if (kind === 'advisor') return this.hireAdvisor(p, years);
        const svc = this.SERVICES[kind]; if (!svc) return { ok: false, message: I18n.t('dlg.svc.unknown') };
        if (GameState.agency.balance < svc.cost) return { ok: false, message: I18n.t('dlg.notEnough', { amt: UI.money(svc.cost) }) };
        const s = p.settling;
        if (kind === 'language') {
            // no course if he already speaks the language — nothing to teach him
            if (!s || s.services.language || s.knowsLang) return { ok: false, message: I18n.t('dlg.svc.noUse') };
            s.services.language = true; s.weeksLeft = Math.max(1, Math.ceil(s.weeksLeft / 2));
        } else if (kind === 'house') {
            if (!s || !s.morale) return { ok: false, message: I18n.t('dlg.svc.noUse') };
            s.morale = false; s.services.house = true;
        } else if (kind === 'family') {
            const f = this.ensureFacts(p);
            if (!s || s.services.family) return { ok: false, message: I18n.t('dlg.svc.noUse') };
            if (!f.family.discovered || f.family.status === 'single') return { ok: false, message: I18n.t('dlg.svc.noFamily') };
            s.services.family = true; s.weeksLeft = Math.max(1, Math.ceil(s.weeksLeft / 3));
        } else if (kind === 'media') {
            if (p._mediaTrained) return { ok: false, message: I18n.t('dlg.svc.mediaDone') };
            p._mediaTrained = true;
        }
        GameState.agency.balance -= svc.cost;
        GameState.addFinance('Client support', -svc.cost);
        this.addBond(p, 1);
        GameState.addLog(I18n.t('dlg.svc.arranged', { svc: this.serviceLabel(kind), name: p.name, amt: UI.money(svc.cost) }), 'info');
        return { ok: true, message: I18n.t('dlg.svc.arranged', { svc: this.serviceLabel(kind), name: p.name, amt: UI.money(svc.cost) }) };
    }
};

// the talk budget under the name the design uses
Dialogue.talks = {
    propose: (p, kind, data, opts) => Dialogue.proposeTalk(p, kind, data, opts),
    settle: () => Dialogue.settleTalks(),
    waiting: p => Dialogue.waitingTalks(p),
    tokens: () => (GameState.agency && GameState.agency.talkTokens) || 0,
};

if (typeof module !== 'undefined' && module.exports) module.exports = { Dialogue };
