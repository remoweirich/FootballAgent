// ============================================================
//  Home screen — season header, finances, needs-attention triage,
//  client highlights, and the "Advance week" primary action.
// ============================================================
const Home = {};

Home.needsAttention = function () {
    const items = [];
    GameState.inbox.filter(m => !m.read && ['transfer', 'loan', 'renewal', 'sponsor'].includes(m.kind)).slice(0, 6).forEach(m => {
        items.push({
            icon: UI.kindIcon(m.kind), color: UI.kindColor(m.kind),
            title: I18n.t('home.attn.' + m.kind),
            sub: m.subject, go: `mail/${m.id}`
        });
    });
    Agency.clients().forEach(p => {
        if (p.injury) items.push({ icon: 'ti-bandage', color: 'var(--danger)', title: I18n.t('home.attn.injured'), sub: I18n.t('home.attn.injuredSub', { name: p.name, w: Math.ceil(p.injury.weeksOut) }), go: `client/${p.id}` });
        const seasonsLeft = Agency.contractSeasonsLeft(p);
        if (!Agency.isFreeAgent(p) && seasonsLeft <= 0 && !p.repExpired) items.push({ icon: 'ti-file-text', color: 'var(--warning)', title: I18n.t('home.attn.contractExpiring'), sub: I18n.t('home.attn.contractExpiringSub', { name: p.name, club: Clubs.getClubById(p.clubId) ? Clubs.getClubById(p.clubId).name : '' }), go: `client/${p.id}` });
        // morale case ladder: new complaint / near-deadline promise / escalation / departure notice
        const c = p.moraleCase;
        if (c) {
            const aw = GameState.absWeek();
            const dimLabel = ClientDetail.dimLabel(c.dim).toLowerCase();
            if (aw === c.sinceAbsWeek) {
                if (c.stage === 1) items.push({ icon: 'ti-flag', color: 'var(--info)', title: I18n.t('home.attn.newComplaint'), sub: I18n.t('home.attn.newComplaintSub', { name: p.name, dim: dimLabel }), go: `client/${p.id}` });
                else items.push({ icon: 'ti-trending-down', color: 'var(--warning)', title: I18n.t('home.attn.escalated'), sub: I18n.t('home.attn.escalatedSub', { name: p.name, dim: dimLabel }), go: `client/${p.id}` });
            }
            if (c.promise && c.promise.deadlineAbsWeek - aw <= 2 && !Sim.wageCaseOnHold(p)) items.push({ icon: 'ti-calendar', color: 'var(--warning)', title: I18n.t('home.attn.promiseDeadline'), sub: I18n.t('home.attn.promiseSub', { name: p.name, w: Math.max(0, c.promise.deadlineAbsWeek - aw) }), go: `client/${p.id}` });
            if (c.dim === 'agent' && c.stage === 3 && p.repExpired) items.push({ icon: 'ti-user-x', color: 'var(--danger)', title: I18n.t('home.attn.departure'), sub: I18n.t('home.attn.departureSub', { name: p.name }), go: `client/${p.id}` });
        }
        // a pledge given in a chat: four weeks before it falls due (it runs 26-52 weeks, so a nudge in time to act)
        const g = p.pledge, gw = g ? g.dueAbs - GameState.absWeek() : null;
        if (g && gw <= 4) items.push({ icon: 'ti-signature', color: 'var(--warning)', title: I18n.t('home.attn.promiseDeadline'), sub: I18n.t('home.attn.promiseSub', { name: p.name, w: Math.max(0, gw) }), go: `client/${p.id}` });
    });
    // a club that asked you for a player (js/club-requests.js): until you answer or the window closes
    if (typeof ClubRequests !== 'undefined') ClubRequests.open().forEach(m => {
        const r = m.request, club = Clubs.getClubById(r.clubId); if (!club) return;
        items.push({ icon: 'ti-user-search', color: 'var(--accent-text)', title: I18n.t(r.kind === 'loan' ? 'home.attn.requestLoan' : 'home.attn.request'), sub: I18n.t('home.attn.requestSub', { club: club.name, pos: r.pos || r.national || I18n.t('creq.anyPos'), w: Math.max(0, r.dueAbs - GameState.absWeek()) }), go: `mail/${m.id}` });
    });
    // a client who reached out and has not had his answer yet (it lapses after a few weeks)
    if (typeof Dialogue !== 'undefined' && Dialogue.waitingTalks) Dialogue.waitingTalks().forEach(e => {
        const p = GameState.getPlayer(e.playerId); if (!p) return;
        items.push({ icon: 'ti-message-circle', color: 'var(--info)', title: I18n.t('dlg2.ui.wantsWord'), sub: I18n.t('dlg2.ui.wantsWordSub', { name: p.name, talk: I18n.t('dlg2.talk.' + e.type) }), go: `client/${p.id}` });
    });
    // a fresh season review
    GameState.inbox.filter(m => !m.read && m.kind === 'summary' && m.review).slice(0, 1).forEach(m => {
        items.unshift({ icon: 'ti-trophy', color: 'var(--gold)', title: I18n.t('home.attn.review'), sub: m.subject, go: `mail/${m.id}` });
    });
    // international call-ups (named the week before each break)
    GameState.inbox.filter(m => !m.read && m.kind === 'news' && m.cat === 'callup').slice(0, 1).forEach(m => {
        const sub = m.callup && m.callup.groups && typeof Internationals !== 'undefined' ? Internationals.callupSummary(m.callup.groups) : m.subject;
        items.push({ icon: 'ti-flag', color: 'var(--info)', title: I18n.t('home.attn.callups'), sub, go: `mail/${m.id}` });
    });
    GameState.inbox.filter(m => !m.read && m.kind === 'news' && m.cat === 'injury').slice(0, 3).forEach(m => {
        items.push({ icon: 'ti-bandage', color: 'var(--danger)', title: I18n.t('home.attn.injuryNews'), sub: m.subject, go: `mail/${m.id}` });
    });
    GameState.inbox.filter(m => !m.read && m.kind === 'news' && m.subject.startsWith('Scout report')).slice(0, 3).forEach(m => {
        items.push({ icon: 'ti-search', color: 'var(--info)', title: I18n.t('home.attn.scoutReady'), sub: m.subject.replace('Scout report — ', ''), go: `mail/${m.id}` });
    });
    return items.slice(0, 6);
};

Router.register('home', {
    isMain: true, title: () => I18n.t('nav.home'),
    render(el) {
        const windowOpen = GameState.isTransferWindowOpen();
        const attention = Home.needsAttention();
        const clients = Agency.clients();
        const highlights = clients.slice().sort((a, b) => (seasonTotals(b, GameState.seasonStartYear).apps) - (seasonTotals(a, GameState.seasonStartYear).apps)).slice(0, 3);

        el.innerHTML = `
        <div class="flex-row" style="justify-content:space-between;margin-bottom:2px">
            <div>
                <div class="flex-row" style="gap:7px">
                    <span style="font-size:var(--fs-xs);color:var(--text-dim);letter-spacing:.02em">${I18n.t('home.season', { label: GameState.seasonLabel() })}</span>
                    ${windowOpen ? `<span class="pill pill--accent"><span style="width:6px;height:6px;border-radius:50%;background:var(--accent)"></span>${I18n.t('home.windowOpen')}</span>` : ''}
                    ${(typeof Internationals !== 'undefined' && Internationals.isBreakWeek()) ? `<span class="pill"><span style="width:6px;height:6px;border-radius:50%;background:var(--gold)"></span>${I18n.t('home.intlBreak')}</span>` : ''}
                </div>
                <div style="font-size:var(--fs-xl);font-weight:var(--weight-semibold);margin-top:3px">${I18n.t('home.weekMonth', { w: GameState.week, month: UI.monthLabel(GameState.week, GameState.seasonStartYear) })}</div>
            </div>
            <button onclick="Setup.openHelpOverlay()" aria-label="${I18n.t('common.howToPlay')}" title="${I18n.t('common.howToPlay')}" style="align-self:flex-start;background:var(--surface);border:1px solid var(--line);border-radius:10px;color:var(--text-secondary);width:36px;height:36px;font-size:17px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex:none"><i class="ti ti-help"></i></button>
        </div>

        <div data-wt="attention">
        <div class="section-label" style="margin:var(--space-5) 0 var(--space-2)">${I18n.t('home.needsAttention')}</div>
        ${attention.length ? attention.map(a => `
            <a class="list-row" href="#${a.go}" style="cursor:pointer">
                <div class="row-ico" style="background:color-mix(in srgb, ${a.color} 16%, transparent);color:${a.color}"><i class="ti ${a.icon}"></i></div>
                <div style="flex:1;min-width:0"><div class="row-title">${a.title}</div><div class="row-sub">${UI.esc(a.sub)}</div></div>
                <i class="ti ti-chevron-right row-chev"></i>
            </a>`).join('') : `<div class="empty empty--inline"><div class="empty__icon"><i class="ti ti-circle-check"></i></div><div class="empty__title">${I18n.t('home.allClear')}</div><div class="empty__hint">${I18n.t('home.allClearSub')}</div></div>`}
        </div>

        <div data-wt="clients-field">
        <div class="section-head">
            <span class="section-label">${I18n.t('home.yourClients')}</span>
            <span class="hint"><i class="ti ti-users" style="font-size:14px"></i> ${clients.length}/${Agency.capacity()}</span>
        </div>
        ${highlights.length ? highlights.map(p => {
            const club = Clubs.getClubById(p.clubId), tot = seasonTotals(p, GameState.seasonStartYear);
            return `<a class="list-row" href="#client/${p.id}" style="cursor:pointer">
                ${UI.crest(club)}
                <div style="flex:1;min-width:0"><div class="row-title">${UI.esc(p.name)}</div><div class="row-sub">${p.position} · ${club ? club.name : I18n.t('common.freeAgent')}</div></div>
                <div style="font-size:var(--fs-md);color:var(--text-muted);text-align:right">${tot.apps} ${I18n.t('common.appsShort')} · ${UI.ratingText(tot.avg)}</div>
            </a>`;
        }).join('') : `<div class="empty"><div class="empty__icon"><i class="ti ti-zoom-scan"></i></div><div class="empty__title">${I18n.t('home.noClients')}</div><div class="empty__hint">${I18n.t('home.noClientsSub')}</div><a class="btn btn--accent-outline btn--sm empty__cta" href="#scouting"><i class="ti ti-zoom-scan"></i>${I18n.t('home.openScouting')}</a></div>`}
        </div>
        ${clients.length ? `<a class="list-row" href="#clients" style="cursor:pointer;justify-content:space-between"><span style="color:var(--accent-text);font-size:var(--fs-md);font-weight:var(--weight-semibold)">${I18n.t('home.seeAll')}</span><i class="ti ti-chevron-right" style="color:var(--accent-text)"></i></a>` : ''}
        `;

        if (el.parentElement) el.parentElement.classList.add('screen--has-cta');
        const dock = document.createElement('div');
        dock.className = 'cta-dock';
        const nextWk = GameState.week + 1 > 52 ? 1 : GameState.week + 1;
        dock.innerHTML = `<button class="btn btn--primary"><span class="btn__stack">${I18n.t('home.advanceTo', { n: nextWk })}${attention.length ? `<small>${attention.length === 1 ? I18n.t('home.taskPending1', { n: attention.length }) : I18n.t('home.taskPendingN', { n: attention.length })}</small>` : ''}</span><i class="ti ti-player-play" style="font-size:20px"></i></button>`;
        // Only for the archived tour (archive/onboarding-v1), which leaves its demo world open at the
        // end: there the advance button becomes the way back out. The current tour ends in the real game.
        if (typeof Walkthrough !== 'undefined' && Walkthrough.isExploring && Walkthrough.isExploring()) {
            dock.innerHTML = `<button class="btn btn--primary"><span class="btn__stack">${I18n.t('wt.leave')}<small>${I18n.t('wt.leaveSub')}</small></span><i class="ti ti-door-exit" style="font-size:20px"></i></button>`;
            dock.querySelector('button').onclick = () => Walkthrough.finish(false);
        } else dock.querySelector('button').onclick = () => Home.advance();
        el.appendChild(dock);
    }
});

// ---- the pop-up flow after a week (summary -> spotlights -> invites -> farewells -> chats) ----
// Every step records itself in Home._flowStep, so you can leave any pop-up to look at a player, his club
// or a competition and come back to exactly that step: a "Back to your messages" bar shows on every
// screen until the flow is done, and the week can't advance before then (nothing is silently dropped).
Home._flowStep = null;
Home.resumeFlow = function () {
    const step = Home._flowStep;
    if (step) step();
};
Home.advance = function () {
    // unfinished pop-ups from the last week come first
    if (Home._flowStep) { Home.resumeFlow(); return; }
    // If finals from this week are still unwatched, warn before advancing — moving on reveals their
    // results without you attending (the viewing window closes). See Attend.
    if (typeof Attend !== 'undefined' && Attend.hasUnwatched()) {
        const n = Attend.watchesLeft();
        Router.modal(`<div>
            <div style="font-size:var(--fs-hero);text-align:center;margin-bottom:var(--space-2)">🎟️</div>
            <h2 style="margin:0 0 var(--space-3);text-align:center">${I18n.t('home.finalsToWatch')}</h2>
            <p style="color:var(--text-secondary);line-height:1.6">${n === 1 ? I18n.t('home.finalsBody1', { n }) : I18n.t('home.finalsBodyN', { n })}</p>
            <div class="flex-row" style="margin-top:var(--space-5);gap:var(--space-3)">
                <a class="btn btn--primary" style="flex:1" href="${Router.link('attendfinals')}" onclick="Router.closeModal()">${I18n.t('home.watchThem')}</a>
                <button class="btn btn--ghost" style="flex:1" onclick="Router.closeModal(); Home._doAdvance()">${I18n.t('home.advanceAnyway')}</button>
            </div>
        </div>`);
        return;
    }
    Home._doAdvance();
};
Home._doAdvance = function () {
    const before = GameState.agency.balance;
    const trophies = () => Agency.clients().reduce((s, p) => s + ((p.trophies && p.trophies.length) || 0), 0);
    const trophiesBefore = trophies();
    const res = Sim.advanceWeek();
    Router.lastWeekNet = GameState.agency.balance - before;
    if (res.quiet) { Router.refresh(); return; }        // a week of the tutorial in which nothing happens: no summary
    Home._spotlights = res.spotlights || [];
    Home._pendingAttend = (res.attend || []).slice();   // finals the agent may watch this week
    Home._adPending = res.windowClosed === 'winter';    // one a season, after the WINTER window only; Ads owns the rest of the policy
    // In-app review moments (ui/js/review.js): the second season over, or a client's trophy. Asked at
    // the very end of the advance flow, after every scene has closed, so it never stacks.
    Home._reviewMoment = null;
    if (typeof Review !== 'undefined') {
        if (res.rolledSeason && typeof GameState.seasonsCompleted === 'function' && GameState.seasonsCompleted() >= 2 && Review.canAsk('season2')) Home._reviewMoment = 'season2';
        else if (trophies() > trophiesBefore && Review.canAsk('firstTrophy')) Home._reviewMoment = 'firstTrophy';
    }
    const lines = res.events.map(e => `<div class="frow"><span class="frow__k">${e.text}</span></div>`).join('');
    // tap anywhere in the card to continue (not just the button) — lets you rattle through
    // several quiet weeks by tapping the same spot repeatedly
    Router.modal(`<div onclick="Home._afterSummary()" style="cursor:pointer">
        <h2 style="margin-top:0">${I18n.t('home.weekSummary', { w: GameState.week, season: GameState.seasonLabel() })}</h2>
        <div style="max-height:50vh;overflow-y:auto">${lines || `<p class="hint">${I18n.t('home.quietWeek')}</p>`}</div>
        <button class="btn btn--primary" style="margin-top:var(--space-5)">${I18n.t('common.continue')}</button>
    </div>`);
};

// after the week summary, walk through any "spotlight" moments one at a time (e.g. a client
// announcing his retirement) — richer than a plain log line, so they get their own pop-up
Home._afterSummary = function () {
    Router.closeModal();
    Home._startWrapped();
};
// the week a season ends: Season Wrapped plays first (once; the review itself stays in the inbox)
Home._startWrapped = function () {
    const m = (typeof SeasonWrapped !== 'undefined' && !GameState.demoMode) ? SeasonWrapped.pendingMail() : null;
    if (!m) { Home._startSpotlights(); return; }
    Home._flowStep = () => SeasonWrapped.resume();
    SeasonWrapped.show(m, Home._startSpotlights);
};
Home._startSpotlights = function () {
    if (Home._spotlights && Home._spotlights.length) { Home._spotIndex = 0; Home._showSpotlight(); }
    else Home._startInvites();
};
Home._showSpotlight = function () {
    Home._flowStep = Home._showSpotlight;
    const list = Home._spotlights, i = Home._spotIndex;
    if (!list || i >= list.length) { Home._startInvites(); return; }
    const s = list[i];
    Router.modal(`<div onclick="Home._nextSpotlight()" style="text-align:center;cursor:pointer">
        <div style="font-size:38px;margin-bottom:var(--space-3)">${s.icon || '📣'}</div>
        <h2 style="margin:0 0 var(--space-3)">${UI.esc(s.title)}</h2>
        <p style="color:var(--text-secondary);font-style:italic;line-height:1.6">"${UI.esc(s.quote)}"</p>
        ${s.note ? `<p class="hint" style="margin-top:var(--space-3)">${UI.esc(s.note)}</p>` : ''}
        <div class="flex-row" style="margin-top:var(--space-5)">
            ${s.playerId ? `<a class="btn btn--ghost" href="${Router.link('client', s.playerId)}" onclick="event.stopPropagation()">${I18n.t('home.viewPlayer')}</a>` : ''}
            <button class="btn btn--primary">${i < list.length - 1 ? I18n.t('common.next') : I18n.t('common.continue')}</button>
        </div>
    </div>`);
};
Home._nextSpotlight = function () { Home._spotIndex++; Home._showSpotlight(); };

// terminal step of the advance flow: render the fresh week, then (only on a transfer-window close)
// show one interstitial ad on top. Ads gates removal/frequency itself; failures never surface.
Home._finishAdvance = function () {
    Home._flowStep = null;   // every pop-up of the week is done
    // "Read the full review" on the last Season Wrapped card: open it now that nothing else is queued
    if (Home._openAfter) { const id = Home._openAfter; Home._openAfter = null; if (GameState.inbox.some(m => m.id === id)) { Router.go('mail/' + id); return; } }
    Router.refresh();
    // a review request takes the slot this week; the (opportunistic) ad simply waits for the next window close
    if (Home._reviewMoment) {
        const moment = Home._reviewMoment; Home._reviewMoment = null;
        if (Review.request(moment)) { Home._adPending = false; return; }
    }
    if (Home._adPending) { Home._adPending = false; if (typeof Ads !== 'undefined') Ads.maybeShowInterstitial('window-close'); }
};

// ---- "Attend the Final" invitations ----
// Each invited final pops up full-screen so you're aware of it; you watch them from the inbox
// overview (up to three, least-prestigious first, no going back). The popups here only notify.
Home._startInvites = function () {
    Home._inviteIdx = 0;
    Home._showInvite();
};
Home._showInvite = function () {
    Home._flowStep = Home._showInvite;
    const list = Home._pendingAttend || [], i = Home._inviteIdx || 0;
    if (typeof Attend === 'undefined' || i >= list.length) { Router.closeModal(); Home._startFarewells(); return; }
    const inv = Attend.invitePayload(list[i]);
    const body = inv.body.split('\n').map(l => l.trim() ? `<p style="margin:0 0 var(--space-3);line-height:1.6">${UI.esc(l)}</p>` : '').join('');
    const last = i >= list.length - 1;
    Router.modal(`<div>
        <div style="font-size:var(--fs-hero);text-align:center;margin-bottom:var(--space-2)">🎟️</div>
        <h2 style="margin:0 0 var(--space-4);text-align:center">${UI.esc(inv.header)}</h2>
        <div style="color:var(--text-secondary);max-height:40vh;overflow-y:auto">${body}</div>
        <p class="hint" style="margin-top:var(--space-3)">${I18n.t('home.watchFromInbox')}</p>
        <div class="flex-row" style="margin-top:var(--space-4);gap:var(--space-3)">
            ${last ? `<a class="btn btn--primary" style="flex:1" href="${Router.link('attendfinals')}" onclick="Router.closeModal(); Home._inviteIdx = (Home._inviteIdx || 0) + 1;">${I18n.t('home.openOverview')}</a>` : ''}
            <button class="btn ${last ? 'btn--ghost' : 'btn--primary'}" style="flex:1" onclick="Home._nextInvite()">${last ? I18n.t('common.close') : I18n.t('common.next')}</button>
        </div>
    </div>`);
};
Home._nextInvite = function () { Home._inviteIdx = (Home._inviteIdx || 0) + 1; Home._showInvite(); };

// ---- retirement farewells ----
// A retiring client earns a proper goodbye conversation, not just a mail. The queue is persisted
// on the agency (see Sim season rollover), so a farewell survives a mid-flow app close and plays
// on the next advance instead of silently disappearing.
Home._startFarewells = function () {
    const q = (GameState.agency && GameState.agency.pendingFarewells) || [];
    if (!q.length || typeof Dialogue === 'undefined' || typeof DialogueView === 'undefined') { Home._startMoments(); return; }
    const id = q.shift();
    GameState.save();
    const p = GameState.getPlayer(id);
    if (!p) { Home._startFarewells(); return; }
    // no chat left to go back to (it was lost along the way): carry on with the rest, never a dead button
    Home._flowStep = () => DialogueView.resume() || Home._startFarewells();
    DialogueView.show(Dialogue.buildFarewellScene(p), function () { GameState.save(); Home._startFarewells(); });
};

// ---- career-moment scenes ----
// Debuts, milestones, hat-tricks, transfer calls, dream moves, fulfilled ambitions, injury visits.
// Queued by the sim during the week (persisted on the agency), played here one after another. A chat about
// a final you are invited to waits until you have watched it or moved on (Attend.sceneHeld).
Home._nextMoment = function (q) {
    return q.findIndex(e => !(e.talk && e.shown) && !(typeof Attend !== 'undefined' && Attend.sceneHeld(e)));
};
// after a final you attended: the chats it was holding back
Home.momentsAfterFinal = function () {
    if (Home._flowStep) return;   // the week's pop-ups are still running: they reach these chats themselves
    if (Home._nextMoment((GameState.agency && GameState.agency.pendingScenes) || []) >= 0) Home._startMoments();
};
Home._startMoments = function () {
    const q = (GameState.agency && GameState.agency.pendingScenes) || [];
    // A talk from the talk budget (Dialogue.settleTalks) pops up once. Closed without an answer, it
    // stays in the queue and waits on his page ("wants a word") until it lapses; everything else is
    // played once and gone, as before.
    const i = Home._nextMoment(q);
    if (i < 0 || typeof Dialogue === 'undefined' || typeof DialogueView === 'undefined') { Home._finishAdvance(); return; }
    const entry = q[i];
    if (entry.talk) entry.shown = true; else q.splice(i, 1);
    GameState.save();
    const scene = Dialogue.buildMomentScene(entry);
    if (!scene) { if (entry.talk) Dialogue.talkDone(entry); Home._startMoments(); return; }   // player gone or archived: skip it
    Home._flowStep = () => DialogueView.resume() || Home._startMoments();   // as with the farewells
    DialogueView.show(scene, function () { if (entry.talk && scene.answered) Dialogue.talkDone(entry); GameState.save(); Home._startMoments(); });
};
