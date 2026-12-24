// ============================================================
//  Scout card — header + tabs (Overview, Assignment), laid out
//  to match the client card so the two read as the same kind of
//  screen. Everything that used to sit inline on "Your scouts"
//  lives here; that list is now just glanceable rows.
// ============================================================
const ScoutCard = {
    state: {},

    ctx(id) {
        if (!this.state[id]) this.state[id] = { tab: 'overview', scope: null };
        return this.state[id];
    },
    get(id) { return ((GameState.agency && GameState.agency.scouts) || []).find(s => s.id === id); },

    // ---- shared presentation helpers (the scouting list renders rows with these too) ----

    // Title tracks CURRENT quality rather than the value frozen on the object at hire: once a
    // scout's ability can move, a stored title goes stale and a grown scout reads as his old self.
    title(s) { return Scouts.titleFor(s.quality); },
    leagueName(div) { return (COMPETITIONS[div] || {}).name || div; },

    // "Scouting Ostschweiz" / "Scouting Premier League (Germany)" / "Roaming".
    // An unassigned scout is NOT idle — he still turns up the odd find anywhere at home
    // (see Scouts.tick's idle branch) — so the status says Roaming, which is what he does.
    statusText(s) {
        if (Scouts.returning(s)) return I18n.t('sc.statusReturning', { country: s.returnFrom || '' });
        if (s.league) return I18n.t('sc.statusLeague', { league: this.leagueName(s.league), country: s.country || '' });
        if (s.region) return I18n.t('sc.statusRegion', { region: regionName(s.region) });
        return I18n.t('sc.roaming');
    },
    // just the scope word for the header's second line
    statusWord(s) { return (s.region || s.league) ? I18n.t('sc.scouting') : I18n.t('sc.roaming'); },
    // the place, for the header line and the Overview box
    placeText(s) {
        if (s.league) return `${this.leagueName(s.league)} (${s.country || ''})`;
        if (s.region) return regionName(s.region);
        return '—';
    },
    assigned(s) { return !!(s.region || s.league); },

    // Contract remaining: years once there is more than a season to run, weeks inside the last one.
    // An expired contract does not end the job — he keeps working, he is just free to let go.
    contractWeeksLeft(s) { return Scouts.contractWeeksLeft(s); },
    contractText(s) {
        const w = this.contractWeeksLeft(s);
        if (w <= 0) return I18n.t('sc.contractExpired');
        if (w > 52) return I18n.t('sc.contractYears', { n: (w / 52).toFixed(1).replace(/\.0$/, '') });
        return I18n.t('sc.contractWeeks', { n: w });
    },

    // ---------------- render ----------------
    render(el, id) {
        const s = this.get(id);
        if (!s) { el.innerHTML = `<div class="empty">${I18n.t('sc.notFound')}</div>`; return; }
        const ctx = this.ctx(id);
        // A genuine (re-)entry lands on Overview; Router.refresh() after an in-screen action is
        // not a re-entry and leaves the open tab alone. Same rule as the client card.
        if (Router.isFreshNav && !Router.isBackNav) { ctx.tab = 'overview'; ctx.scope = null; }   // back keeps the tab it was left on
        if (ctx.scope == null) ctx.scope = s.league ? 'international' : 'domestic';
        const tabs = ['overview', 'assignment', 'history'];
        if (!tabs.includes(ctx.tab)) ctx.tab = 'overview';
        const labels = { overview: I18n.t('sc.tab.overview'), assignment: I18n.t('sc.tab.assignment'), history: I18n.t('sc.tab.history') };

        const body = ctx.tab === 'overview' ? this.tabOverview(s)
            : ctx.tab === 'assignment' ? this.tabAssignment(s)
                : this.tabHistory(s);
        const sep = `<span style="color:var(--text-chevron)">·</span>`;

        el.innerHTML = `
        <div class="flex-row" style="align-items:flex-start;justify-content:space-between;margin-bottom:var(--space-4)">
            <div style="flex:1;min-width:0">
                <div class="flex-row" style="gap:8px"><span style="font-size:var(--fs-2xl);font-weight:var(--weight-semibold)">${UI.esc(s.name)}</span></div>
                <div class="cl-sub" style="margin-top:5px">${UI.esc(this.title(s))}${s.age != null ? ` ${sep} ${s.age}y` : ''}</div>
                <div class="cl-sub" style="margin-top:4px">${Scouts.returning(s) ? `<span>${UI.esc(this.statusText(s))}, ${I18n.t('sc.backNextWeek')}</span>` : `${this.statusWord(s)} ${sep} ${UI.esc(this.placeText(s))}`}</div>
            </div>
            ${UI.abilityBadge(s.quality, true)}
        </div>
        <div class="tab-bar tab-bar--sticky" style="margin:0 0 var(--space-4)">${tabs.map(t => `<button class="tab ${ctx.tab === t ? 'is-active' : ''}" onclick="ScoutCard.setTab('${id}','${t}')">${labels[t]}</button>`).join('')}</div>
        <div id="scTabBody">${body}</div>
        <div id="actionResult"></div>`;
    },
    setTab(id, tab) { this.ctx(id).tab = tab; Router.refresh(); },

    // ---------------- Overview ----------------
    // Wage / Contract / Role / Region, mirroring the client card's four-box grid. Contract is
    // dropped until contracts exist, so the grid is 3 boxes in step 1 and 4 from step 2 on.
    tabOverview(s) {
        const contract = this.contractText(s);
        const on = this.assigned(s);
        const boxes = [
            `<div class="info"><span>${I18n.t('scouting.wage')}</span><b>${UI.euro(s.weeklyCost)}/wk</b></div>`,
            contract ? `<div class="info"><span>${I18n.t('sc.contract')}</span><b>${contract}</b></div>` : '',
            `<div class="info"><span>${I18n.t('sc.role')}</span><b>${UI.esc(this.title(s))}</b></div>`,
            `<div class="info"><span>${I18n.t('sc.region')}</span><b>${UI.esc(this.placeText(s))}</b></div>`,
        ].filter(Boolean).join('');

        // He is not recalled when age drops him below the league's bar — his finds just get worse.
        // Said quietly here so the player can notice and move him, rather than being told nothing.
        const short = Scouts.leagueShortfallPenalty(s);
        const shortNote = short > 0
            ? `<p class="hint" style="margin-top:var(--space-2);color:var(--state-bad)">${I18n.t('sc.belowStandard', { min: Scouts.minScoutQualityFor(s.league) })}</p>`
            : '';

        const nextReport = on
            ? `<div class="info"><span>${I18n.t('scouting.nextReport')}</span><b>${I18n.t('sc.inWeeks', { n: s.weeksUntilFind })}</b></div>`
            : '';

        return `<div class="info-grid">${boxes}${nextReport}</div>${shortNote}
            <div class="gap-2" style="display:flex;flex-direction:column;margin-top:var(--space-4)">
                ${on && typeof Agency !== 'undefined' && Agency.prestigeItem('instant') > 0
                ? `<button class="btn btn--primary" onclick="ScoutCard.instant('${s.id}')"><i class="ti ti-bolt"></i>${I18n.t('sc.instantReport', { n: Agency.prestigeItem('instant') })}</button>` : ''}
                ${on
                ? `<button class="btn btn--accent-outline" onclick="ScoutCard.recall('${s.id}')"><i class="ti ti-x"></i>${I18n.t('sc.recall')}</button>`
                : `<button class="btn btn--accent-outline" onclick="ScoutCard.setTab('${s.id}','assignment')"><i class="ti ti-map-2"></i>${I18n.t('sc.createAssignment')}</button>`}
                <button class="btn btn--danger" onclick="ScoutCard.confirmRelease('${s.id}')"><i class="ti ti-user-x"></i>${I18n.t('sc.release')}</button>
            </div>`;
    },

    // ---------------- History ----------------
    // His rating over his career, drawn the way a client's development is drawn (UI.xyChart, age
    // along the bottom). A scout hired on an existing save has only the anchor point the migration
    // seeded, so the line starts the moment he first has a birthday under this build.
    tabHistory(s) { return this.ratingChart(s) + this.findsList(s); },
    ratingChart(s) {
        const pts = ((s.history || {}).ability || []).slice();
        const now = GameState.absWeek();
        if (!pts.length || pts[pts.length - 1].value !== s.quality) pts.push({ t: now, value: s.quality });
        if (pts.length < 2) return `<p class="muted">${I18n.t('sc.noHistory')}</p>`;

        const ageAt = t => s.age - (now - t) / 52;
        const xs = pts.map(h => ({ x: h.t, y: h.value }));
        const xMin = xs[0].x, xMax = now + 4;
        const yearTicks = [];
        for (let a = Math.floor(ageAt(xMin)); a <= Math.ceil(ageAt(xMax)); a++) {
            const t = now - (s.age - a) * 52;
            if (t >= xMin - 1 && t <= xMax + 1) yearTicks.push({ v: t, label: a + 'y' });
        }
        // every year keeps its gridline, only every Nth is labelled — a 40-year career would
        // otherwise print its ages on top of each other (same rule as the client chart)
        const stride = Math.max(1, Math.ceil(yearTicks.length / 7));
        yearTicks.forEach((tk, i) => { if ((yearTicks.length - 1 - i) % stride !== 0) tk.label = ''; });

        const vals = xs.map(d => d.y);
        let yLo = Math.max(1, Math.floor((Math.min(...vals) - 2) / 5) * 5);
        let yHi = Math.min(99, Math.ceil((Math.max(...vals) + 2) / 5) * 5);
        if (yHi - yLo < 20) yHi = Math.min(99, yLo + 20);
        if (yHi - yLo < 20) yLo = Math.max(1, yHi - 20);

        const chart = UI.xyChart(xs, 'var(--info)', {
            xMin, xMax, xTicks: yearTicks, yMin: yLo, yMax: yHi, yStep: 5, fmtY: v => Math.round(v)
        });
        const peak = Math.max(...vals);
        const hired = s.hireQuality != null ? s.hireQuality : vals[0];
        return `<div class="chart-card"><div class="chart-head"><span class="chart-title">${I18n.t('sc.chartAbility')}</span><span class="chart-value" style="color:var(--info)">${s.quality} <span class="chart-unit">${I18n.t('sc.now')}</span></span></div>${chart}</div>
            <div class="info-grid" style="margin-top:var(--space-3)">
                <div class="info"><span>${I18n.t('sc.hiredAt')}</span><b>${hired}</b></div>
                <div class="info"><span>${I18n.t('sc.peak')}</span><b>${peak}</b></div>
            </div>`;
    },
    // What he has found for you (Scouts.finds). First the finds who became your clients, now or
    // before, best career-high rating first: that is his record. Below them only the two best of each
    // age (at the find) you never signed; the rest of his unsigned finds are counted, not listed.
    // A player still in the world links to his page; one who has dropped off your radar stays listed,
    // greyed, with what he was when found. Released or retired, the scout takes the list with him.
    UNSIGNED_PER_AGE: 2,
    findsList(s) {
        const finds = Scouts.finds(s).slice().reverse();
        const head = `<div class="section-label" style="margin-top:var(--space-5)">${I18n.t('sc.foundTitle', { n: finds.length })}</div>`;
        if (!finds.length) return head + `<p class="muted">${I18n.t('sc.foundNone')}</p>`;
        const want = new Set(finds.map(f => f.i)), byId = {};
        GameState.players.forEach(p => { if (want.has(p.id)) byId[p.id] = p; });
        const best = f => { const p = byId[f.i]; return p ? Math.max(peakAbilityOf(p), f.r || 0) : (f.r || 0); };
        const signed = [], byAge = {};
        finds.forEach(f => {
            const p = byId[f.i];
            if (p && (p.agentId === 'me' || p.everClient)) signed.push(f);
            else (byAge[f.a] = byAge[f.a] || []).push(f);
        });
        signed.sort((a, b) => best(b) - best(a) || b.t - a.t);
        const unsigned = [].concat(...Object.values(byAge).map(g => g.sort((a, b) => best(b) - best(a) || b.t - a.t).slice(0, this.UNSIGNED_PER_AGE)))
            .sort((a, b) => best(b) - best(a) || a.a - b.a);
        const hidden = finds.length - signed.length - unsigned.length;
        const sep = `<span style="color:var(--text-chevron)">·</span>`;
        const row = f => {
            const p = byId[f.i];
            const status = !p ? I18n.t('sc.found.gone')
                : p.agentId === 'me' ? I18n.t('sc.found.client')
                    : p.retired ? I18n.t('clienthist.status.retired')
                        : p.everClient ? I18n.t('clienthist.status.exClient') : '';
            const pill = status ? `<span class="pill ${p && p.agentId === 'me' ? 'pill--accent' : ''}" style="padding:1px 7px;font-size:10px">${status}</span>` : '';
            const when = I18n.t('sc.foundWhen', { season: GameState.seasonLabelFor(Math.floor((f.t - 1) / 52)), age: f.a, r: f.r });
            const inner = `<div class="flex-row">
                    <div style="flex:1;min-width:0">
                        <div class="flex-row" style="gap:6px"><span class="cl-name">${UI.flag(f.c)} ${UI.esc(f.n)}</span>${pill}</div>
                        <div class="cl-sub">${UI.posChip(f.p)} ${sep} ${when}</div>
                    </div>
                    ${p ? UI.abilityBadge(best(f)) : ''}
                </div>`;
            return p ? `<a href="${Router.link('client', p.id)}" class="cl-card" style="display:block">${inner}</a>`
                : `<div class="cl-card" style="opacity:.6">${inner}</div>`;
        };
        const sub = t => `<div class="section-label" style="margin-top:var(--space-4);font-size:var(--fs-xs)">${t}</div>`;
        return head + `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('sc.foundHint')}</p>`
            + sub(I18n.t('sc.foundSigned', { n: signed.length }))
            + (signed.length ? signed.map(row).join('') : `<p class="muted">${I18n.t('sc.foundNoSigned')}</p>`)
            + (unsigned.length ? sub(I18n.t('sc.foundUnsigned', { n: this.UNSIGNED_PER_AGE })) + unsigned.map(row).join('') : '')
            + (hidden > 0 ? `<p class="muted" style="margin-top:var(--space-2);font-size:var(--fs-xs)">${I18n.t('sc.foundHidden', { n: hidden })}</p>` : '');
    },

    // ---------------- Assignment ----------------
    // Two parts: where he scouts (scope, region / country and league) and the talent attributes (max
    // age, position, minimum level). While he is out, the talent attributes can change, and abroad the
    // league within the same country; those wait in a draft (ctx.draft) until Save changes, which
    // restarts his report clock (Scouts.editAssignment). The region at home and the country abroad stay
    // until you recall him. Called back from abroad he is a week on the road and the tab is shut.
    tabAssignment(s) {
        const ctx = this.ctx(s.id);
        const on = this.assigned(s), back = Scouts.returning(s);
        if (!on) ctx.draft = null;
        const d = on ? this._draft(s) : null;
        const cur = k => (d ? d[k] : (k === 'maxTalentAge' ? (s.maxTalentAge || 22) : (s[k] || null)));
        const changed = k => !!d && (d[k] || null) !== (k === 'maxTalentAge' ? (s.maxTalentAge || 22) : (s[k] || null));
        const lockAll = back ? 'disabled' : '';
        const mark = k => changed(k) ? ' style="border-color:var(--accent)"' : '';
        const tag = k => changed(k) ? ` <span class="pill pill--accent" style="padding:1px 7px;font-size:10px">${I18n.t('sc.changed')}</span>` : '';
        const act = (k, fn) => on ? `ScoutCard.draft('${s.id}','${k}',this.value)` : `ScoutCard.${fn}('${s.id}',this.value)`;
        const returning = back ? `<div class="fcard" style="display:flex;gap:12px;align-items:flex-start;border:1px solid color-mix(in srgb, var(--info) 35%, transparent);margin-bottom:var(--space-4)">
                <i class="ti ti-plane" style="font-size:20px;color:var(--info);margin-top:2px"></i>
                <div style="flex:1;min-width:0"><div class="row-title">${I18n.t('sc.returningTitle', { country: UI.esc(s.returnFrom || '') })}</div>
                <p class="hint" style="margin:3px 0 0">${I18n.t('sc.returningBody')}</p></div></div>` : '';
        const scopeSel = `<label class="field-label">${I18n.t('sc.scope')}</label>
            <select class="select-input" ${on || back ? 'disabled' : ''} onchange="ScoutCard.setScope('${s.id}',this.value)">
                <option value="domestic" ${ctx.scope === 'domestic' ? 'selected' : ''}>${I18n.t('sc.domestic')}</option>
                <option value="international" ${ctx.scope === 'international' ? 'selected' : ''}>${I18n.t('sc.international')}</option>
            </select>`;
        const where = `<div class="row-title" style="font-size:var(--fs-xl)">${I18n.t('sc.where')}</div>
            ${scopeSel}
            <div id="scScope">${this.scopeBlock(s)}</div>
            ${on ? `<p class="hint" style="margin-top:var(--space-2)">${s.league ? I18n.t('sc.lockedCountry', { country: UI.esc(s.country || '') }) : I18n.t('sc.lockedRegion')}</p>` : ''}`;
        const cap = t => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
        const levels = Object.keys(Scouts.TIERS).map(k => `<option value="${k}" ${(cur('targetTier') || 'any') === k ? 'selected' : ''}>${UI.esc(cap(k === 'any' ? Scouts.tierLabel(k) : I18n.t('sc.orBetter', { level: Scouts.tierLabel(k) })))}</option>`).join('');
        const talent = `<div style="height:.5px;background:var(--line-strong);margin:var(--space-5) 0 var(--space-4)"></div>
            <div class="row-title" style="font-size:var(--fs-xl)">${I18n.t('sc.talentAttrs')}</div>
            <p class="hint" style="margin:2px 0 0">${I18n.t('sc.talentAttrsHint')}</p>
            <label class="field-label">${I18n.t('scouting.maxAge')}${tag('maxTalentAge')}</label>
            <select class="select-input"${mark('maxTalentAge')} ${lockAll} onchange="${act('maxTalentAge', 'setAge')}">${[15, 16, 17, 18, 19, 20, 21, 22].map(a => `<option value="${a}" ${cur('maxTalentAge') === a ? 'selected' : ''}>${a}</option>`).join('')}</select>
            <label class="field-label">${I18n.t('scouting.targetPos')}${tag('targetPos')}</label>
            <select class="select-input"${mark('targetPos')} ${lockAll} onchange="${act('targetPos', 'setPos')}"><option value="" ${!cur('targetPos') ? 'selected' : ''}>${I18n.t('scouting.anyPosition')}</option>${(typeof POS_LIST !== 'undefined' ? POS_LIST : []).map(pos => `<option value="${pos}" ${cur('targetPos') === pos ? 'selected' : ''}>${pos}</option>`).join('')}</select>
            <label class="field-label">${I18n.t('scouting.targetLevel')}${tag('targetTier')}</label>
            <select class="select-input"${mark('targetTier')} ${lockAll} onchange="${act('targetTier', 'setTier')}">${levels}</select>`;
        let buttons;
        if (on) {
            const dirty = ['maxTalentAge', 'targetPos', 'targetTier', 'league'].some(changed);
            buttons = `<button class="btn btn--primary" style="width:100%" ${dirty ? '' : 'disabled'} onclick="ScoutCard.saveChanges('${s.id}')">${I18n.t('sc.saveChanges')}</button>
                <p class="hint" style="margin:var(--space-2) 0 var(--space-3);text-align:center">${I18n.t('sc.saveHint', { n: this._freshDelay(s), m: s.weeksUntilFind })}</p>
                <button class="btn btn--accent-outline" style="width:100%" onclick="ScoutCard.recall('${s.id}')"><i class="ti ti-x"></i>${I18n.t(s.league ? 'sc.recallAbroad' : 'sc.recall')}</button>
                ${s.league ? `<p class="hint" style="margin-top:var(--space-2);text-align:center">${I18n.t('sc.recallAbroadHint')}</p>` : ''}`;
        } else {
            const blocked = back || this.briefBlocked(s);
            buttons = `<button class="btn btn--primary" style="width:100%" id="scSet_${s.id}" ${blocked ? 'disabled' : ''} onclick="ScoutCard.setAssignment('${s.id}')">${I18n.t('sc.setAssignment')}</button>
                ${!back && this.briefBlocked(s) ? `<p class="hint" style="margin-top:var(--space-2);color:var(--accent-text)">${I18n.t('sc.briefMustMatch')}</p>`
                : !back ? `<p class="hint" style="margin-top:var(--space-2);text-align:center">${I18n.t('sc.setHint')}</p>` : ''}`;
        }
        return `${returning}<div ${back ? 'style="opacity:.45"' : ''}>${where}${talent}</div>
            <div style="margin-top:var(--space-5)">${buttons}</div>`;
    },
    // the unsaved changes to a running assignment (starts as what he has now)
    _draft(s) {
        const ctx = this.ctx(s.id);
        if (!ctx.draft) ctx.draft = { maxTalentAge: s.maxTalentAge || 22, targetPos: s.targetPos || null, targetTier: s.targetTier || null, league: s.league || null };
        return ctx.draft;
    },
    // about how long a fresh report clock runs for him (Scouts.nextFindDelay is 6-7 weeks, more for a weak scout)
    _freshDelay(s) { return 6 + ((s.quality || 50) < 30 ? 3 : (s.quality || 50) < 50 ? 1 : 0); },
    draft(id, k, v) {
        const s = this.get(id); if (!s || !this.assigned(s)) return;
        const d = this._draft(s);
        d[k] = k === 'maxTalentAge' ? +v : (v && v !== 'any' ? v : null);
        const host = document.getElementById('scTabBody');
        if (host) host.innerHTML = this.tabAssignment(s);
    },
    saveChanges(id) {
        const s = this.get(id), ctx = this.ctx(id); if (!s || !ctx.draft) return;
        const d = ctx.draft;
        const r = Scouts.editAssignment(id, { maxTalentAge: d.maxTalentAge, targetPos: d.targetPos, targetTier: d.targetTier, league: s.league ? d.league : null });
        if (r.ok) ctx.draft = null;
        GameState.save(); Router.refresh();
        if (r.message) Router.result(r.message, r.ok ? 'ok' : 'bad');
    },

    // The tutorial asks for one exact brief and will not let the player past until he has set it:
    // West Midlands, nobody over 19, any position, any level. Only ever active during the tour.
    WT_BRIEF: { region: 'west-midlands', maxTalentAge: 19, targetPos: null, targetTier: null },
    briefBlocked(s) {
        if (typeof Walkthrough === 'undefined' || !Walkthrough.gating || !Walkthrough.gating('scoutBrief')) return false;
        const want = this.WT_BRIEF;
        // the region is whatever the dropdown currently shows, not what is saved on the scout
        const sel = (typeof document !== 'undefined') && document.getElementById('scRg_' + s.id);
        const region = sel ? sel.value : s.region;
        return region !== want.region
            || (s.maxTalentAge || 22) !== want.maxTalentAge
            || (s.targetPos || null) !== want.targetPos
            || (s.targetTier || null) !== want.targetTier;
    },
    // The brief dropdowns save without re-rendering (so a pending select cannot snap back), so the
    // gated button has to be re-evaluated by hand whenever one of them changes.
    _syncGate(id) {
        const s = this.get(id); if (!s) return;
        const btn = (typeof document !== 'undefined') && document.getElementById('scSet_' + id);
        if (!btn) return;
        const blocked = this.briefBlocked(s);
        if (blocked) btn.setAttribute('disabled', ''); else btn.removeAttribute('disabled');
    },

    // the part of the Assignment tab that differs between home and abroad
    scopeBlock(s) {
        const ctx = this.ctx(s.id);
        const on = this.assigned(s), back = Scouts.returning(s);
        const dis = on || back ? 'disabled' : '';
        if (ctx.scope === 'international') {
            // A lapsed licence and no licence at all are different problems with different fixes,
            // so they get different lines — and neither shows pickers you cannot use.
            if (typeof Agency !== 'undefined' && Agency.intlSuspended && Agency.intlSuspended())
                return `<p class="hint">${I18n.t('scouts.err.intlSuspended', { weeks: Agency.intlSuspendWeeksLeft() })}</p>`;
            if (typeof Agency === 'undefined' || !Agency.hasIntlLicence())
                return `<p class="hint">${I18n.t('sc.needISL')}</p>
                    <button class="btn btn--accent-outline btn--sm" style="width:auto" onclick="ScoutingScreen.openLicence()"><i class="ti ti-license"></i>${I18n.t('sc.getLicence')}</button>`;
            const countries = Scouts.intlCountries();
            const home = back && s.returnFrom && countries.includes(s.returnFrom) ? s.returnFrom : null;   // on his way back: where he was
            const selC = (s.country && countries.includes(s.country)) ? s.country : home || countries[0];
            // out abroad: the league can change within his country (a draft until Save changes)
            const lg = on && s.league ? this._draft(s).league : s.league;
            const lgChanged = on && s.league && lg !== s.league;
            return `<label class="field-label">${I18n.t('sc.country')}</label>
                <select class="select-input" id="scIntlC_${s.id}" ${dis} onchange="ScoutCard.onCountry('${s.id}')">${countries.map(c => `<option value="${c}" ${selC === c ? 'selected' : ''}>${UI.esc(c)}</option>`).join('')}</select>
                <label class="field-label">${I18n.t('sc.league')}${lgChanged ? ` <span class="pill pill--accent" style="padding:1px 7px;font-size:10px">${I18n.t('sc.changed')}</span>` : ''}</label>
                <select class="select-input" id="scIntlL_${s.id}" ${back || (on && !s.league) ? 'disabled' : ''}${lgChanged ? ' style="border-color:var(--accent)"' : ''} ${on && s.league ? `onchange="ScoutCard.draft('${s.id}','league',this.value)"` : ''}>${ScoutingScreen.intlLeagueOptions(selC, lg, s.quality)}</select>
                <button class="btn btn--ghost btn--sm" style="width:auto;margin-top:var(--space-2)" onclick="ScoutCard.viewLeagueClubs('${s.id}')"><i class="ti ti-eye"></i>${I18n.t('scouting.viewClubs')}</button>`;
        }
        const hc = GameState.homeCountry || 'Netherlands';
        const opts = regionsForCountry(hc).map(r => `<option value="${r.id}" ${s.region === r.id ? 'selected' : ''}>${UI.esc(r.name)} — ${UI.euro(Scouts.regionReportCost(r.id))}${I18n.t('scouting.perReport')}</option>`).join('');
        return `<label class="field-label">${I18n.t('sc.region')}</label>
            <select class="select-input" id="scRg_${s.id}" ${dis} onchange="ScoutCard._syncGate('${s.id}')">${opts}</select>
            <button class="btn btn--ghost btn--sm" style="width:auto;margin-top:var(--space-2)" onclick="ScoutCard.viewRegionClubs('${s.id}')"><i class="ti ti-eye"></i>${I18n.t('scouting.viewClubs')}</button>`;
    },

    // Swap only the scope block: a full re-render would snap the age/position/level dropdowns
    // back to their saved values mid-edit, which is the bug the old screen's comment warns about.
    setScope(id, scope) {
        this.ctx(id).scope = scope;
        const host = document.getElementById('scScope');
        const s = this.get(id);
        if (host && s) host.innerHTML = this.scopeBlock(s);
    },
    onCountry(id) {
        const c = document.getElementById('scIntlC_' + id), l = document.getElementById('scIntlL_' + id);
        const s = this.get(id);
        if (c && l && s) l.innerHTML = ScoutingScreen.intlLeagueOptions(c.value, null, s.quality);
    },

    // these save straight away and deliberately do NOT refresh (see setScope)
    setAge(id, age) { Scouts.setMaxAge(id, +age); GameState.save(); this._syncGate(id); },
    setPos(id, pos) { Scouts.setPos(id, pos); GameState.save(); this._syncGate(id); },
    setTier(id, tier) { Scouts.setTier(id, tier); GameState.save(); this._syncGate(id); },

    setAssignment(id) {
        const ctx = this.ctx(id);
        let r;
        if (ctx.scope === 'international') {
            const c = document.getElementById('scIntlC_' + id), l = document.getElementById('scIntlL_' + id);
            if (!c || !l) return;
            r = Scouts.assignLeague(id, c.value, l.value);
        } else {
            const sel = document.getElementById('scRg_' + id);
            if (!sel) return;
            r = Scouts.assignRegion(id, sel.value);
        }
        GameState.save(); Router.refresh();
        Router.result(r.message, r.ok ? 'ok' : 'bad');
    },
    // an instant report (Prestige shop): this scout's next report, now, at the usual price
    instant(id) {
        const f = Scouts.instantReport(id);
        if (!f) return;
        Sim.deliverScoutFinds([f], []);
        GameState.save(); Router.refresh();
        Router.result(f.none ? I18n.t('sc.instantNone') : I18n.t('sc.instantDone', { n: f.players.length }), f.none ? 'bad' : 'ok');
    },
    recall(id) {
        this.ctx(id).draft = null;
        const r = Scouts.setIdle(id);
        GameState.save(); Router.refresh();
        Router.result(r.message, r.ok ? 'ok' : 'bad');
    },

    viewRegionClubs(id) { const sel = document.getElementById('scRg_' + id); if (sel) ScoutingScreen.showRegionClubs(sel.value); },
    viewLeagueClubs(id) { const sel = document.getElementById('scIntlL_' + id); if (sel) this.showLeagueClubs(sel.value); },

    // the league pool a scout posted abroad draws finds from — the international twin of
    // ScoutingScreen.showRegionClubs, which until now had no equivalent
    showLeagueClubs(div) {
        const clubs = Clubs.getClubsByDivision(div).slice().sort((a, b) => b.reputation - a.reputation);
        const rows = clubs.length
            ? clubs.map(c => `<a href="${Router.link('clubs', c.id)}" class="frow" style="cursor:pointer" onclick="Router.leaveSheet(this)"><span class="frow__k flex-row" style="gap:8px">${UI.crest(c)}${UI.esc(c.name)}</span><span class="frow__v muted">${I18n.t('agency.eff.rep')} ${c.reputation}</span></a>`).join('')
            : `<p class="muted">${I18n.t('sc.noLeagueClubs')}</p>`;
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${UI.esc(this.leagueName(div))}</div>
            <p class="hint">${I18n.t('scouting.clubsN', { n: clubs.length })} · ${UI.euro(Scouts.intlLeagueCost(div))} ${I18n.t('scouting.perScoutingReport')}</p>
            <div style="max-height:60vh;overflow-y:auto">${rows}</div>
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.close')}</button>`, () => this.showLeagueClubs(div));
    },

    // data-back="close" so the hardware back button cancels the release instead of confirming it.
    // The pay-off is always stated here: on a long deal for a good scout it runs into seven
    // figures, and that is not a number to discover after the fact.
    confirmRelease(id) {
        const s = this.get(id); if (!s) return;
        const fee = Scouts.terminationFee(s);
        const weeks = Scouts.contractWeeksLeft(s);
        const afford = fee <= 0 || GameState.agency.balance >= fee;
        const body = fee > 0
            ? I18n.t('sc.releaseBodyFee', { amt: UI.euro(fee), n: weeks })
            : I18n.t('sc.releaseBody');
        return Router.modal(`<div data-back="close">
            <h2 style="margin:0 0 var(--space-3);font-size:var(--fs-xl)">${I18n.t('sc.releaseTitle', { name: UI.esc(s.name) })}</h2>
            <p style="color:var(--text-secondary);line-height:1.5;margin:0 0 var(--space-4)">${body}</p>
            ${afford ? '' : `<div class="result bad" style="margin-bottom:var(--space-4)">${I18n.t('sc.releaseCannotAfford')}</div>`}
            <div style="display:flex;gap:var(--space-3)">
                <button class="btn btn--ghost" style="flex:1" onclick="Router.closeModal()">${I18n.t('common.cancel')}</button>
                <button class="btn btn--danger" style="flex:1" ${afford ? '' : 'disabled'} onclick="ScoutCard.doRelease('${id}')">${I18n.t('agency.release')}</button>
            </div></div>`);
    },
    doRelease(id) {
        Router.closeModal();
        const r = Scouts.release(id);
        GameState.save();
        if (!r || !r.ok) { Router.refresh(); Router.result(r ? r.message : '', 'bad'); return; }
        delete this.state[id];
        // the scout is gone, so this card would 404 on a back press — replace the entry
        Router.replace('scouting');
        Router.result(r.message, 'ok');
    }
};

Router.register('scout', {
    isMain: false, parent: 'scouting',
    title: p => { const s = ScoutCard.get(p[0]); return s ? s.name : I18n.t('sc.scout'); },
    render(el, params) { ScoutCard.render(el, params[0]); }
});
