// ============================================================
//  Competitions > International, Asia and Oceania (js/intl-afc.js): the AFC Nations League
//  (Divisions 1-3; its Asian Cup edition with knockouts, its World Cup edition = Asian Qualifying
//  with the AFC play-off), the Asian Cup, OFC World Cup qualifying and the OFC Nations Cup with its
//  qualifying. Read-only, like the rest of IntlScreen. Every view gets its edition from
//  Internationals.edition (js/intl-editions.js).
// ============================================================
Object.assign(IntlScreen, {
    setAfcView(v) { this.state.afcView = v; LeaguesScreen.renderSection(); },
    hTag(hosts) { return id => hosts.includes(id) ? ` <span class="pill" style="padding:0 5px;font-size:10px">H</span>` : ''; },

    // ---------------- AFC Nations League (both editions) ----------------
    // N = an edition ({ ed: 'AC' | 'WC', year, hosts, divs, ... }): Divisions 1-3 as chips
    afcNlDivs(N) {
        if (!N) return '';
        const C = this.COL, ac = N.ed === 'AC';
        const views = [['1', I18n.t('intl.divX', { n: 1 })], ['2', I18n.t('intl.divX', { n: 2 })], ['3', I18n.t('intl.divX', { n: 3 })]];
        const v = views.some(x => x[0] === this.state.afcView) ? this.state.afcView : '1';
        const hint = ac ? I18n.t('intl.afcnlHintAC', { comp: compName('INTL_AC'), year: N.year + 2 })
            : I18n.t('intl.afcnlHintWC', { comp: compName('INTL_WC'), year: N.year + 2, n: INTL_CONFIG.AFC_WC_DIRECT - N.hosts.length });
        let html = `<p class="hint" style="margin-bottom:var(--space-3)">${hint}</p>` + this.chips(views, v, 'IntlScreen.setAfcView');
        const d = +v - 1, tag = this.hTag(N.hosts);
        const qf = new Set(N.qf ? N.qf.reduce((a, t) => a.concat([t.hi, t.lo]), []) : []);
        const acIn = new Set(N.acQual ? N.acQual.div2 : []);
        const direct = new Set(N.ranking ? N.ranking.direct : []), po = new Set(N.playoff ? N.playoff.teams : []);
        const zone = (r, pos) => {
            if (d === 0) {
                if (ac) return N.qf ? (qf.has(r.id) ? C.green : pos === 5 ? C.amber : pos === 6 ? C.red : '') : pos <= 2 ? C.green : pos === 3 ? C.light : pos === 5 ? C.amber : pos === 6 ? C.red : '';
                return direct.has(r.id) ? C.green : po.has(r.id) ? C.blue : pos === 6 ? C.red : '';
            }
            if (d === 1) {
                if (ac) return pos === 1 ? C.green : pos === 2 ? C.blue : pos === 5 ? C.amber : pos === 6 ? C.red : '';
                return pos === 1 ? C.green : pos === 6 ? C.red : '';
            }
            return pos === 1 ? C.green : ac && pos === 2 ? C.blue : '';
        };
        const acTag = id => tag(id) + (d === 1 && acIn.has(id) ? ` <span class="pill" style="padding:0 5px;font-size:10px">${I18n.t('intl.acShort')}</span>` : '');
        html += N.divs[d].groups.map(g => `<div class="section-label">${I18n.t('intl.groupX', { x: g.id })}</div>${this.groupTable(g, 'rr', zone, acTag)}${this.groupFixtures(g)}`).join('');
        const L = [];
        if (d === 0 && ac) L.push([C.green, I18n.t('intl.zone.qf')], [C.light, I18n.t('intl.zone.qfThird')], [C.amber, I18n.t('intl.zone.relegPo')], [C.red, I18n.t('intl.zone.relegated')]);
        if (d === 0 && !ac) L.push([C.green, I18n.t('intl.wcqDirect')], [C.blue, I18n.t('intl.afcPlayoff')], [C.red, I18n.t('intl.zone.relegated')]);
        if (d === 1) L.push([C.green, I18n.t('intl.zone.promoted')]); if (d === 1 && ac) L.push([C.blue, I18n.t('intl.zone.promoPo')], [C.amber, I18n.t('intl.zone.relegPo')]);
        if (d === 1) L.push([C.red, I18n.t('intl.zone.relegated')]);
        if (d === 2) L.push([C.green, I18n.t('intl.zone.promoted')]); if (d === 2 && ac) L.push([C.blue, I18n.t('intl.zone.promoPo')]);
        L.push(['', I18n.t('intl.zone.host')]);
        if (d === 0 && ac) L.push(['', I18n.t('intl.acAllDiv1', { comp: compName('INTL_AC') })]);
        if (d === 1 && ac) L.push(['', I18n.t('intl.acTag', { comp: compName('INTL_AC') })]);
        return html + this.legend(L) + this.afcMovement(N, d);
    },
    afcMovement(N, d) {
        if (!N.movement) return '';
        const M = N.movement, list = ids => (ids || []).map(id => this.nation(id)).join(', ') || '–';
        const rows = [];
        if (d > 0) rows.push([I18n.t('intl.upToDiv', { n: d }), M.up[d]]);
        if (d < 2) rows.push([I18n.t('intl.downToDiv', { n: d + 2 }), M.down[d]]);
        return `<div class="section-label" style="margin-top:var(--space-4)">${I18n.t('intl.nextEdition')}</div><div class="fcard" style="padding:10px 12px;line-height:1.7">${rows.map(([l, ids]) => `<div>${l}: ${list(ids)}</div>`).join('')}</div>`;
    },
    // Asian Cup edition: Division 1 bracket (QF two legs -> Finals), the promotion play-offs
    afcNlKo(N) {
        if (!N.qf) return `<p class="hint">${I18n.t('intl.zonesAfter', { w: INTL_CONFIG.STD_SLOTS[INTL_CONFIG.AFCNL_GROUP_SLOTS.slice(-1)[0] - 1][0] })}</p>`;
        let html = '';
        if (N.result && IntlScreen.shown(N)) html += `<div class="result ok" style="text-align:center;margin-bottom:var(--space-3)">🏆 ${I18n.t('intl.winnerLine', { comp: compName('INTL_AFCNL'), nation: this.nation(N.result.winner) })}</div>`;
        html += this.nlBracket({ qf: N.qf, finals: N.finals });
        if (N.finals && N.finals.third) html += `<div class="section-label" style="margin-top:var(--space-3)">${I18n.t('intl.third')}</div><div class="fcard">${this.match(N.finals.third)}</div>`;
        const [a, b] = INTL_CONFIG.AFCNL_KO_SLOTS.map(i => INTL_CONFIG.STD_SLOTS[i - 1][0]);
        [['d12', 1, 2], ['d23', 2, 3]].forEach(([k, up, down]) => {
            html += `<div class="section-label" style="margin-top:var(--space-4)">${I18n.t('intl.divPlayoffs', { up, down })} <span class="muted" style="font-weight:400">· ${I18n.t('intl.weeks', { a, b })}</span></div>`;
            html += `<div style="display:flex;flex-direction:column;gap:8px">${N.po[k].map(t => this.tieBox(t)).join('')}</div>`;
        });
        return html;
    },
    // World Cup edition: the ranking of Division 1 and the AFC play-off (single round-robin)
    afcPlayoffView(N) {
        if (!N.ranking) return `<p class="hint">${I18n.t('intl.afcPoPending')}</p>`;
        const C = this.COL, direct = new Set(N.ranking.direct);
        let html = `<div class="section-label">${I18n.t('intl.afcRanking')}</div><div class="fcard" style="padding:6px 12px">${N.ranking.order.slice(0, N.ranking.direct.length + 4).map((id, i) =>
            `<div class="frow"><span class="frow__k">${i + 1}. ${this.nation(id)}</span><span class="frow__v">${direct.has(id) ? '✅' : '↗'}</span></div>`).join('')}</div>`;
        const res = N.result;
        if (N.playoff) {
            const zone = (r, p) => p <= INTL_CONFIG.AFC_PLAYOFF_THROUGH ? C.green : p === INTL_CONFIG.AFC_PLAYOFF_THROUGH + 1 ? C.blue : '';
            html += `<div class="section-label" style="margin-top:var(--space-4)">${I18n.t('intl.afcPlayoff')}</div>${this.groupTable(N.playoff, 'rr', zone)}${this.groupFixtures(N.playoff)}`;
            html += this.legend([[C.green, I18n.t('intl.wcqDirect')], [C.blue, I18n.t('intl.icPlayoff')]]);
        }
        if (res) html += `<div class="section-label" style="margin-top:var(--space-4)">${I18n.t('intl.wcqDirect')}</div><div class="fcard" style="padding:8px 12px;line-height:1.7">${N.hosts.concat(res.direct).map(id => this.nation(id)).join(', ')}</div>`;
        return html;
    },

    // ---------------- Asian Cup ----------------
    // the field until the draw, then the group stage and the best thirds (the bracket: Knockouts tab)
    acMain(E) {
        const A = E.ao.ac, T = A.tour, C = this.COL;
        let html = `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('intl.tourInfo', { n: 24, hosts: A.hosts.map(id => this.nation(id)).join(', ') })}${A.fixed ? ' · ' + I18n.t('intl.acRealDraw') : ''}</p>`;
        if (!T) {
            return html + `<p class="hint">${I18n.t('intl.acDrawWeek', { w: INTL_CONFIG.FINALS_DRAW_WEEK })}</p><div class="section-label">${I18n.t('intl.acField')}</div><div class="fcard" style="padding:8px 12px;line-height:1.7">${A.teams.map(id => this.nation(id)).join(', ')}</div>`;
        }
        const thirdsIn = new Set(T.thirds || []);
        const zone = (r, p) => p <= 2 ? C.green : p === 3 ? (thirdsIn.size ? (thirdsIn.has(r.id) ? C.green : '') : C.light) : '';
        html += `<div class="section-label">${I18n.t('intl.groupStage')}</div>` + T.groups.map(g => `<div class="section-label">${I18n.t('intl.groupX', { x: g.id })}</div>${this.groupTable(g, 'rr', zone, this.hTag(T.hosts))}${this.groupFixtures(g)}`).join('');
        if (T.groups[0].fx.some(f => f.hg != null)) html += this.thirdsTable(T, 4);
        return html + this.legend([[C.green, I18n.t('intl.zone.through')], [C.light, I18n.t('intl.zone.bestThird')], ['', I18n.t('intl.zone.host')]]);
    },
    thirdsTable(T, n) {
        const C = this.COL;
        const rows = Internationals.crossRank(T.groups.map(g => Object.assign({ g: g.id }, Internationals.standings(g, 'rr')[2])));
        return `<div class="section-label">${I18n.t('intl.bestThirds', { n })}</div><div style="overflow-x:auto"><table class="standings"><thead><tr><th>#</th><th>${I18n.t('intl.nation')}</th><th class="num">${I18n.t('intl.grp')}</th><th class="num">GD</th><th class="num">Pts</th></tr></thead><tbody>${rows.map((r, i) =>
            `<tr><td style="${i < n ? `border-left-color:${C.green}` : ''}">${i + 1}</td><td class="club-cell">${this.nation(r.id)}${this.myPill(r.id)}</td><td class="num">${r.g}</td><td class="num">${r.GF - r.GA > 0 ? '+' : ''}${r.GF - r.GA}</td><td class="num" style="color:var(--text)">${r.Pts}</td></tr>`).join('')}</tbody></table></div>`;
    },

    // ---------------- OFC ----------------
    // World Cup qualifying, E = { key, year, ofc }: round 3 (final four), round 2 groups, round 1
    ofcqView(E) {
        const Q = E && E.ofc; if (!Q) return '';
        const C = this.COL;
        let html = `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t(Q.hosts.length ? 'intl.ofcqHintHost' : 'intl.ofcqHint', { comp: compName('INTL_WC'), year: E.year })}</p>`;
        if (Q.result) html += `<div class="fcard" style="padding:8px 12px;line-height:1.7;margin-bottom:var(--space-3)">${Q.result.direct.length ? `<div>${I18n.t('intl.wcqDirect')}: ${this.nation(Q.result.direct[0])}</div>` : ''}<div>${I18n.t('intl.wcqIcEntrants')}: ${this.nation(Q.result.po[0])}</div></div>`;
        if (Q.r3) html += `<div class="section-label">${I18n.t('intl.roundN', { n: 3 })}</div><div class="fcard">${Q.r3.sf.map(m => this.match(m)).join('')}${Q.r3.final ? `<div class="hint" style="margin:6px 0 2px">${I18n.t('leagues.final')}</div>${this.match(Q.r3.final)}` : ''}</div>`;
        html += `<div class="section-label" style="margin-top:var(--space-4)">${I18n.t('intl.roundN', { n: 2 })}</div>` + Q.r2.groups.map(g => g.fx
            ? `<div class="section-label">${I18n.t('intl.groupX', { x: g.id })}</div>${this.groupTable(g, 'rr', (r, p) => p <= 2 ? C.green : '')}${this.groupFixtures(g)}`
            : `<div class="fcard" style="padding:8px 12px">${g.teams.map(t => t === 'R1W' ? I18n.t('intl.r1WinnerOne') : this.nation(t)).join(', ')}</div>`).join('');
        const R1 = Q.r1;
        if (R1.teams.length > 1) html += `<div class="section-label" style="margin-top:var(--space-4)">${I18n.t('intl.roundN', { n: 1 })}</div><div class="fcard">${(R1.sf || []).map(m => this.match(m)).join('')}${R1.final ? `<div class="hint" style="margin:6px 0 2px">${I18n.t('leagues.final')}</div>${this.match(R1.final)}` : ''}${!R1.sf && !R1.final ? `<div style="padding:8px 12px">${R1.teams.map(id => this.nation(id)).join(', ')}</div>` : ''}</div>`;
        return html;
    },
    // the Nations Cup: E.ao.onc = { tour, hosts }, the groups (semi-finals and final: Knockouts tab)
    oncMain(E) {
        const N = E.ao.onc, T = N.tour, C = this.COL;
        return `<p class="hint" style="margin-bottom:var(--space-3)">${I18n.t('intl.tourInfo', { n: 8, hosts: N.hosts.map(id => this.nation(id)).join(', ') })}</p>`
            + `<div class="section-label">${I18n.t('intl.groupStage')}</div>` + T.groups.map(g => `<div class="section-label">${I18n.t('intl.groupX', { x: g.id })}</div>${this.groupTable(g, 'rr', (r, p) => p <= 2 ? C.green : '', this.hTag(T.hosts))}${this.groupFixtures(g)}`).join('');
    },
    // semi-finals -> final, in the club brackets' boxes, then the third-place match
    oncKo(T) {
        const K = T.ko;
        if (!K.sf) return `<p class="hint">${I18n.t('intl.bracketAfterGroups')}</p>`;
        const col = (title, list) => `<div style="display:flex;flex-direction:column;min-width:160px;flex:none"><div style="font-size:var(--fs-xs);text-transform:uppercase;letter-spacing:var(--tracking-caps);color:var(--text-secondary);text-align:center;margin-bottom:8px">${title}</div><div style="display:flex;flex-direction:column;justify-content:space-around;gap:8px;flex:1;min-height:200px">${list.map(m => this.koBox(m)).join('')}</div></div>`;
        return `<div class="section-label">${I18n.t('leagues.bracketTab')}</div><div style="overflow-x:auto;-webkit-overflow-scrolling:touch"><div style="display:flex;gap:12px;min-width:max-content;padding:2px 2px 6px">`
            + col(I18n.t('leagues.sfTab'), K.sf) + col(I18n.t('leagues.final'), [K.final || null])
            + `</div></div>${K.third ? `<div class="section-label" style="margin-top:var(--space-3)">${I18n.t('intl.third')}</div><div class="fcard">${this.match(K.third)}</div>` : ''}`;
    },
    // the Nations Cup qualifying: one round-robin of the smallest nations, the winner goes through
    oncQual(E) {
        const N = E.ao.onc, C = this.COL;
        if (!N.q) return `<p class="hint">${I18n.t('leagues.toCome')}</p>`;
        return `<p class="hint" style="margin-bottom:var(--space-2)">${I18n.t('intl.oncQualHint')}</p>${this.groupTable(N.q, 'rr', (r, p) => p === 1 ? C.green : '')}${this.groupFixtures(N.q)}`;
    },
});
if (typeof window !== 'undefined') window.IntlScreen = IntlScreen;
