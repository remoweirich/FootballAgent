// ============================================================
//  Agency — reputation/clients/scouts/sponsor-reach stats, the
//  Upgrades (office, vehicles, properties, equipment, facilities:
//  one row each, opening its list) and staff. The International
//  Scouting Licence lives on the Scouting screen.
// ============================================================
// Per-tier pictograms so an upgrade ladder visually climbs, not just numerically.
// Offices come in 5 named families of 3 sub-tiers each (Home/Co-working/Traditional/
// Modern/Iconic); vehicles and properties are matched 1:1 against upgrades.js.
const AGENCY_PICS = {
    office: ['ti-home-2', 'ti-building', 'ti-building-community', 'ti-building-skyscraper', 'ti-building-arch'],
    vehicle: ['ti-car', 'ti-car', 'ti-car', 'ti-helicopter', 'ti-anchor', 'ti-plane'],
    property: ['ti-caravan', 'ti-building', 'ti-home', 'ti-building-estate', 'ti-building-castle', 'ti-building-skyscraper'],
    equipment: {
        resistance_bands: 'ti-stretching', dumbbells: 'ti-barbell', plyo_boxes: 'ti-arrow-up', kettlebells: 'ti-barbell',
        treadmills: 'ti-treadmill', weight_bench: 'ti-barbell', leg_curl: 'ti-adjustments', leg_extension: 'ti-adjustments',
        squat_rack: 'ti-barbell', functional_trainer: 'ti-tools', first_aid: 'ti-first-aid-kit', gym: 'ti-building-warehouse',
        pool: 'ti-swimming', training_ground: 'ti-run', medical_center: 'ti-heartbeat'
    },
    staff: { physio: 'ti-first-aid-kit', trainer: 'ti-run' }
};

const AgencyScreen = {
    ICON: { office: 'ti-building', vehicle: 'ti-car', property: 'ti-home-2' },
    // icon for a specific rung of a ladder (offices climb by family-of-3; falls back to the last icon)
    iconFor(kind, idx) {
        const arr = AGENCY_PICS[kind]; if (!arr) return this.ICON[kind];
        const i = kind === 'office' ? Math.floor(idx / 3) : idx;
        return arr[Math.min(i, arr.length - 1)];
    },
    // Ladder kinds that have custom artwork, and where it lives. Offices stay on Tabler icons.
    ART_DIR: { vehicle: 'vehicles', property: 'properties' },
    artList(kind) {
        if (kind === 'vehicle') return (typeof VEHICLES !== 'undefined') ? VEHICLES : null;
        if (kind === 'property') return (typeof PROPERTIES !== 'undefined') ? PROPERTIES : null;
        return null;
    },
    // Pictogram markup for a ladder rung. Vehicles/properties use custom artwork in two states:
    // "<id>_buy.png" while it is still to be bought, "<id>.png" once owned. Anything without a
    // file (offices, or artwork not drawn yet) falls back to the Tabler icon - see artFallback.
    picInner(kind, idx, owned) {
        const dir = this.ART_DIR[kind], list = this.artList(kind);
        if (dir && list) {
            const item = list[Math.min(Math.max(idx, 0), list.length - 1)];
            if (item) {
                const src = `assets/img/${dir}/${item.id}${owned ? '' : '_buy'}.webp`;
                return `<img class="pic-img" src="${src}" alt="" onclick="AgencyScreen.zoomArt(event,'${src}')" onerror="AgencyScreen.artFallback(this,'${this.iconFor(kind, idx)}')">`;
            }
        }
        return `<i class="ti ${this.iconFor(kind, idx)}"></i>`;
    },
    // Artwork missing on disk: quietly swap the broken image for the kind's icon.
    artFallback(img, icon) {
        const i = document.createElement('i');
        i.className = 'ti ' + icon;
        if (img && img.parentNode) img.parentNode.replaceChild(i, img);
    },
    // Tap a thumbnail to enlarge its artwork centre-screen; tap anywhere to dismiss.
    // stopPropagation so tapping the art inside a clickable tier row doesn't also open the ladder.
    zoomArt(ev, src) {
        if (ev) { ev.stopPropagation(); ev.preventDefault(); }
        const old = document.getElementById('artLightbox'); if (old) old.remove();
        const box = document.createElement('div');
        box.id = 'artLightbox'; box.className = 'veh-lightbox';
        box.innerHTML = `<img src="${src}" alt="">`;
        box.addEventListener('click', () => box.remove());
        document.body.appendChild(box);
    },

    render(el) {
        const ag = GameState.agency;
        const off = Upgrades.office(), nextOff = Upgrades.nextOffice();
        const vNext = Upgrades.nextVehicle(), pNext = Upgrades.nextProperty();
        const sl = SPONSOR_LABEL[Upgrades.sponsorLevel()];
        
        el.innerHTML = `
        <div class="info-grid" style="margin-bottom:var(--space-5)">
            <a class="info" href="#reputation" style="text-decoration:none;color:inherit;cursor:pointer"><span><i class="ti ti-star"></i>${I18n.t('agency.reputation')} <i class="ti ti-chevron-right" style="font-size:11px;color:var(--text-faint)"></i></span><b>${(ag.reputation || 0).toFixed(2)}<span class="muted" style="font-size:var(--fs-xs)">/${Agency.repLimit()}</span></b><div class="pr-mini">${I18n.t('pr.prestige')} ${Agency.prestige().toFixed(1)}<span class="muted">/${Agency.PRESTIGE_CAP}</span></div></a>
            <a class="info" href="#clients" style="text-decoration:none;color:inherit;cursor:pointer"><span><i class="ti ti-users"></i>${I18n.t('nav.clients')} <i class="ti ti-chevron-right" style="font-size:11px;color:var(--text-faint)"></i></span><b>${Agency.clients().length}<span class="muted" style="font-size:var(--fs-xs)">/${Agency.capacity()}</span></b></a>
            <a class="info" href="#scouting" style="text-decoration:none;color:inherit;cursor:pointer"><span><i class="ti ti-zoom-scan"></i>${I18n.t('agency.scouts')} <i class="ti ti-chevron-right" style="font-size:11px;color:var(--text-faint)"></i></span><b>${ag.scouts.length}<span class="muted" style="font-size:var(--fs-xs)">/${Upgrades.maxScouts()}</span></b></a>
            <div class="info"><span><i class="ti ti-broadcast"></i>${I18n.t('agency.sponsorReach')}</span><b>${sl}</b></div>
        </div>
        <a class="list-row" href="#finance" style="cursor:pointer;justify-content:space-between;margin-bottom:var(--space-5)">
            <span class="flex-row" style="gap:8px"><i class="ti ti-currency-euro" style="color:var(--accent)"></i><span class="row-title">${I18n.t('common.finances')}</span></span>
            <i class="ti ti-chevron-right row-chev"></i>
        </a>

        <div class="section-label">${I18n.t('agency.upgrades')}</div>
        ${this.upgradeRow('office', I18n.t('agency.office'), `<div class="pic pic--current"><i class="ti ${this.iconFor('office', Upgrades.state().officeIndex)}"></i></div>`,
            UI.esc(Upgrades.itemName(off)), `${I18n.t('agency.repShort')} ${off.repLimit} · ${I18n.t('agency.scoutsN', { n: off.maxScouts })} · ${sl} · ${UI.euro(Upgrades.officeRent(off))}/wk`, true)}
        ${this.upgradeRow('vehicle', I18n.t('agency.vehicles'), `<div class="pic ${vNext ? 'pic--locked' : 'pic--current'}">${this.picInner('vehicle', vNext ? Upgrades.state().vehicleIndex + 1 : Upgrades.state().vehicleIndex, !vNext)}</div>`,
            I18n.t('agency.ownedN', { n: Upgrades.ownedVehicles().length }), vNext ? I18n.t('agency.next', { name: Upgrades.itemName(vNext), price: UI.euro(vNext.price) }) : I18n.t('agency.fullGarage'), !vNext)}
        ${this.upgradeRow('property', I18n.t('agency.properties'), `<div class="pic ${pNext ? 'pic--locked' : 'pic--current'}">${this.picInner('property', pNext ? Upgrades.state().propertyIndex + 1 : Upgrades.state().propertyIndex, !pNext)}</div>`,
            I18n.t('agency.ownedN', { n: Upgrades.ownedProperties().length }), pNext ? I18n.t('agency.next', { name: Upgrades.itemName(pNext), price: UI.euro(pNext.price) }) : I18n.t('agency.ownAllProps'), !pNext)}
        ${this.shelfRow('equipment')}
        ${this.shelfRow('facilities')}
        <div style="margin-bottom:var(--space-5)"></div>

        <div class="section-label">${I18n.t('agency.staff')}</div>
        <div class="gap-3" style="display:flex;flex-direction:column;margin-bottom:var(--space-6)">${this.staffCards()}</div>

        <div class="section-label">${I18n.t('agency.dangerZone')}</div>
        <button class="btn btn--danger" onclick="AgencyScreen.confirmReset()"><i class="ti ti-trash"></i>${I18n.t('agency.resetSave')}</button>
        <div id="actionResult"></div>`;
    },
    confirmReset() {
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('agency.resetQ')}</div>
            <p class="hint">${I18n.t('agency.resetDesc')}</p>
            <div class="flex-row" style="margin-top:var(--space-5)">
                <button class="btn btn--ghost" onclick="Router.closeSheet()">${I18n.t('common.cancel')}</button>
                <button class="btn btn--danger" onclick="AgencyScreen.doReset()"><i class="ti ti-trash"></i>${I18n.t('agency.deleteAll')}</button>
            </div>`);
    },
    doReset() { GameState.hardReset(); },

    // One row of the Upgrades section: what it is (kicker), where you stand, and a tap to its list.
    upgradeRow(kind, label, pic, name, benefit, done) {
        const open = kind === 'equipment' || kind === 'facilities' ? `AgencyScreen.shelf('${kind}')` : `AgencyScreen.ladder('${kind}')`;
        return `<a class="tier" style="margin-bottom:var(--space-3);cursor:pointer" onclick="${open}">
            <div class="tier__body ${done ? 'tier__body--current' : ''}">
                ${pic}
                <div style="flex:1;min-width:0"><div class="muted" style="font-size:var(--fs-xs)">${label}</div><div class="tier__name">${name}</div><div class="tier__benefit muted">${benefit}</div></div>
                <i class="ti ti-chevron-right row-chev"></i>
            </div>
        </a>`;
    },
    // Equipment and facilities are not ladders: buy them in any order. Cheapest first in the list.
    shelfItems(kind) {
        return EQUIPMENT.filter(e => kind === 'facilities' ? e.facility : !e.facility)
            .map((e, i) => ({ e, i })).sort((a, b) => a.e.price - b.e.price || a.i - b.i).map(x => x.e);
    },
    shelfRow(kind) {
        const items = this.shelfItems(kind), owned = items.filter(e => Upgrades.ownsEquip(e.id));
        const next = items.find(e => !Upgrades.ownsEquip(e.id));
        const upkeep = owned.reduce((t, e) => t + (e.weekly || 0), 0);
        const benefit = next ? I18n.t('agency.next', { name: Upgrades.equipName(next.id), price: UI.euro(next.price) })
            : I18n.t(kind === 'facilities' ? 'agency.allFacilities' : 'agency.fullyEquipped');
        const icon = kind === 'facilities' ? 'ti-building-warehouse' : 'ti-barbell';
        return this.upgradeRow(kind, I18n.t('agency.' + kind), `<div class="pic ${owned.length ? 'pic--owned' : ''}"><i class="ti ${icon}"></i></div>`,
            I18n.t('agency.ownedOf', { n: owned.length, total: items.length }), benefit + (upkeep ? ` · ${UI.euro(upkeep)}/wk` : ''), !next);
    },
    shelf(kind) {
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('agency.' + kind)} <span class="muted" style="font-weight:400;font-size:var(--fs-sm)">${I18n.t('agency.anyOrder')}</span></div>
            ${this.protectionSummary()}
            <div class="gap-3" style="display:flex;flex-direction:column;max-height:60vh;overflow-y:auto">${this.equipCards(this.shelfItems(kind))}</div>
            <div id="actionResult"></div>`);
    },
    // "Your injury protection: Hamstring & thigh −23% · Knee −21% …", plus what the Gym would make of it
    protectionSummary() {
        // each "Knee −15%" stays on one line, so a percentage never wraps away from its body area
        const fmt = list => list.map(x => `<span style="white-space:nowrap">${UI.esc(Upgrades.regionName(x.region))} −${x.pct}%${x.max ? ` (${I18n.t('agency.prot.max')})` : ''}</span>`).join(' · ');
        const now = Upgrades.protectionList(false);
        let body = now.length ? `<b>${I18n.t('agency.prot.title')}:</b> ${fmt(now)}` : I18n.t('agency.prot.none');
        if (now.length && !Upgrades.ownsEquip('gym')) body += `<br><span class="muted">${I18n.t('agency.prot.withGym', { list: fmt(Upgrades.protectionList(true)) })}</span>`;
        return `<p class="hint" style="margin:0 0 var(--space-3);line-height:1.45">${body}<br><span class="muted">${I18n.t('agency.prot.contact')}</span></p>`;
    },
    equipCards(list) {
        return list.map(e => {
            const owned = Upgrades.ownsEquip(e.id);
            // an owned consumable counts down the weeks it has left; an unowned one advertises its term
            const left = e.expiresWeeks ? (owned ? Upgrades.weeksLeft(e.id) : null) : null;
            const expiry = !e.expiresWeeks ? ''
                : owned && left != null ? I18n.t('agency.eff.expiresIn', { w: left })
                    : I18n.t('agency.eff.lastsWeeks', { w: e.expiresWeeks });
            const eff = [e.dev ? `+${e.dev}% ${I18n.t('agency.eff.dev')}` : '', e.rep ? `+${e.rep} ${I18n.t('agency.eff.rep')}` : '', e.weekly ? `${UI.euro(e.weekly)}/wk` : '', expiry].filter(Boolean).join(' · ');
            // what it does against injuries, built from the data (Upgrades.injuryEffects)
            const inj = Upgrades.injuryEffects(e).map(t => UI.esc(t)).join(' · ');
            const desc = I18n.t('equip.desc.' + e.id);
            return `<div class="card">
                <div class="flex-row" style="justify-content:space-between">
                    <div class="flex-row" style="gap:10px">
                        <div class="pic ${owned ? 'pic--owned' : ''}"><i class="ti ${AGENCY_PICS.equipment[e.id] || 'ti-tool'}"></i></div>
                        <div><div class="row-title">${UI.esc(Upgrades.equipName(e.id))} ${owned ? `<span class="pill pill--accent">${I18n.t('common.owned')}</span>` : ''}</div>${desc && desc !== 'equip.desc.' + e.id ? `<div class="row-sub">${UI.esc(desc)}</div>` : ''}${inj ? `<div class="row-sub" style="color:var(--accent)">${inj}</div>` : ''}<div class="row-sub">${eff}</div></div>
                    </div>
                    ${owned ? '' : `<button class="btn btn--accent-outline btn--sm" style="width:auto" onclick="AgencyScreen.buyEquip('${e.id}')">${UI.euro(e.price)}</button>`}
                </div></div>`;
        }).join('');
    },
    staffCards() {
        return STAFF.map(s => {
            const n = Upgrades.staffCount(s.id);
            const eff = [s.dev ? `+${s.dev}% ${I18n.t('agency.eff.dev')}` : '', ...Upgrades.injuryEffects(s).map(t => UI.esc(t)), s.rep ? `+${s.rep} ${I18n.t('agency.eff.rep')}` : '', I18n.t('agency.eff.restocks', { name: Upgrades.equipName(s.yearly) })].filter(Boolean).join(' · ');
            return `<div class="card">
                <div class="flex-row" style="justify-content:space-between">
                    <div class="flex-row" style="gap:10px">
                        <div class="pic ${n > 0 ? 'pic--owned' : ''}"><i class="ti ${AGENCY_PICS.staff[s.id] || 'ti-user'}"></i></div>
                        <div><div class="row-title">${UI.esc(Upgrades.itemName(s))} <span class="pill">${n}/${s.max}</span></div><div class="row-sub">${UI.euro(s.weekly)}/wk · ${eff}</div></div>
                    </div>
                    <div class="flex-row" style="gap:6px">
                        <button class="btn btn--accent-outline btn--sm" style="width:auto" ${n >= s.max ? 'disabled' : ''} onclick="AgencyScreen.hireStaff('${s.id}')">${I18n.t('agency.hire')}</button>
                        <button class="btn btn--ghost btn--sm" style="width:auto" ${n <= 0 ? 'disabled' : ''} onclick="AgencyScreen.releaseStaff('${s.id}')">${I18n.t('agency.release')}</button>
                    </div>
                </div></div>`;
        }).join('');
    },

    ladder(kind) {
        const LIST = { office: OFFICES, vehicle: VEHICLES, property: PROPERTIES }[kind];
        const idx = kind === 'office' ? Upgrades.state().officeIndex : kind === 'vehicle' ? Upgrades.state().vehicleIndex : Upgrades.state().propertyIndex;
        const rows = LIST.map((item, i) => {
            const state = i < idx ? 'owned' : i === idx ? 'current' : i === idx + 1 ? 'buyable' : 'locked';
            const price = kind === 'office' ? Upgrades.officeRent(item) * 4 : item.price;
            const meta = kind === 'office' ? `${I18n.t('agency.repShort')} ${item.repLimit} · ${I18n.t('agency.scoutsN', { n: item.maxScouts })} · ${SPONSOR_LABEL[item.sponsor]} · ${UI.euro(Upgrades.officeRent(item))}/wk`
                : `+${item.repLimit} ${I18n.t('agency.eff.rep')} · +${item.players} ${I18n.t('agency.clientsShort')}${item.scoutDiscount ? ` · −${Math.round(item.scoutDiscount * 100)}% ${I18n.t('agency.scoutingShort')}` : ''}${item.rentCut ? ` · −${Math.round(item.rentCut * 100)}% ${I18n.t('agency.rentShort')}` : ''}`;
            const cls = state === 'current' ? 'tier__body--current' : state === 'locked' ? 'tier__body--locked' : '';
            const pic = state === 'owned' ? 'pic--owned' : state === 'current' ? 'pic--current' : state === 'locked' ? 'pic--locked' : '';
            const action = state === 'buyable' ? `<button class="btn btn--primary btn--sm" style="width:auto" onclick="AgencyScreen.buy('${kind}')">${kind === 'office' ? I18n.t('agency.moveIn') : I18n.t('agency.buyPrefix')}${UI.euro(price)}</button>`
                : state === 'current' ? `<span class="pill pill--accent">${I18n.t('common.current')}</span>` : state === 'owned' ? `<span class="pill">${I18n.t('common.owned')}</span>` : '<i class="ti ti-lock" style="color:var(--text-dim)"></i>';
            return `<div class="tier" style="margin-bottom:var(--space-3)"><div class="tier__body ${cls}"><div class="pic ${pic}">${this.picInner(kind, i, state === 'owned' || state === 'current')}</div><div style="flex:1"><div class="tier__name">${UI.esc(Upgrades.itemName(item))}</div><div class="tier__benefit muted">${meta}</div></div>${action}</div></div>`;
        }).join('');
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('agency.ladder' + kind[0].toUpperCase() + kind.slice(1))}</div>
            <div style="max-height:60vh;overflow-y:auto">${rows}</div>
            <div id="actionResult"></div>`);
    },
    buy(kind) {
        const r = kind === 'office' ? Upgrades.upgradeOffice() : kind === 'vehicle' ? Upgrades.buyVehicle() : Upgrades.buyProperty();
        GameState.save();
        if (r.ok) {
            // refresh the screen underneath directly (Router.refresh() would tear down this sheet)
            this.render(document.getElementById('screenBody'));
            this.ladder(kind);
        }
        Router.result(r.message, r.ok ? 'ok' : 'bad');
    },
    // bought from its list: redraw the screen underneath and the list in place, like buy() above
    buyEquip(id) {
        const r = Upgrades.buyEquip(id), e = Upgrades.equipById(id);
        GameState.save();
        if (r.ok) {
            this.render(document.getElementById('screenBody'));
            this.shelf(e && e.facility ? 'facilities' : 'equipment');
        }
        Router.result(r.message, r.ok ? 'ok' : 'bad');
    },
    hireStaff(id) { const r = Upgrades.hireStaff(id); GameState.save(); Router.refresh(); Router.result(r.message, r.ok ? 'ok' : 'bad'); },
    releaseStaff(id) { const r = Upgrades.releaseStaff(id); GameState.save(); Router.refresh(); Router.result(r.message, r.ok ? 'ok' : 'bad'); }
};
// ---------------- Reputation & Prestige ----------------
// Opened from the reputation box on the Agency tab. Top: reputation and how it works in general.
// Bottom: Prestige (what transfers, retirements and trophies would have added at the limit), the items
// it bought, and the Prestige shop.
const ReputationScreen = {
    ICONS: { mediaDay: 'ti-microphone', kitSale: 'ti-shirt', favour: 'ti-heart-handshake', insider: 'ti-eye', network: 'ti-world', instant: 'ti-zoom-scan', postpone: 'ti-run', smooth: 'ti-mood-smile' },
    bar(v, max) { const pct = Math.max(0, Math.min(100, max ? v / max * 100 : 0)); return `<div class="pr-bar"><span style="width:${pct}%"></span></div>`; },
    render(el) {
        const a = GameState.agency, lim = Agency.repLimit(), pr = Agency.prestige(), it = Agency.prestigeItems();
        const items = Object.keys(Agency.PRESTIGE_SHOP).filter(k => Agency.PRESTIGE_SHOP[k].item).map(k => `<div class="pr-item"><i class="ti ${this.ICONS[k]}"></i><div style="flex:1;min-width:0"><div class="row-title">${I18n.t('pr.item.' + k)} <span class="muted">${it[k] || 0}/${Agency.PRESTIGE_ITEM_MAX}</span></div><div class="row-sub">${I18n.t('pr.where.' + k)}</div></div></div>`).join('');
        const shop = Object.keys(Agency.PRESTIGE_SHOP).map(k => {
            const e = Agency.PRESTIGE_SHOP[k], why = Agency.prestigeBlock(k);
            const label = e.item ? I18n.t('pr.buy') : I18n.t('pr.use');
            const act = k === 'mediaDay' ? `ReputationScreen.openMediaDay()` : k === 'kitSale' ? `ReputationScreen.openKitSale()` : k === 'favour' ? `ReputationScreen.openFavour()` : `ReputationScreen.buy('${k}')`;
            return `<div class="pr-shop">
                <div class="row-ico" style="background:var(--gold-tint);color:var(--gold)"><i class="ti ${this.ICONS[k]}"></i></div>
                <div style="flex:1;min-width:0"><div class="row-title">${I18n.t('pr.shop.' + k)} <span class="pill pill--gold" style="padding:1px 7px">${e.cost} ${I18n.t('pr.pts')}</span></div>
                    <div class="row-sub" style="white-space:normal">${I18n.t('pr.desc.' + k)}</div>
                    ${why && why !== 'cost' ? `<div class="row-sub" style="color:var(--state-bad)">${I18n.t('pr.block.' + why)}</div>` : ''}</div>
                <button class="btn btn--primary btn--sm" style="width:auto;flex:none" ${why ? 'disabled' : ''} onclick="${act}">${label}</button></div>`;
        }).join('');
        el.innerHTML = `
            <div class="fcard" style="margin-bottom:var(--space-4)">
                <div class="section-label" style="margin-top:0"><i class="ti ti-star" style="margin-right:4px"></i>${I18n.t('agency.reputation')}</div>
                <div class="pr-big">${(a.reputation || 0).toFixed(2)}<span class="muted"> / ${lim}</span></div>${this.bar(a.reputation || 0, lim)}
                <p class="pr-text">${I18n.t('pr.rep.what')}</p><p class="pr-text">${I18n.t('pr.rep.up')}</p><p class="pr-text">${I18n.t('pr.rep.down')}</p><p class="pr-text">${I18n.t('pr.rep.limit')}</p>
            </div>
            <div class="fcard" style="margin-bottom:var(--space-4)">
                <div class="section-label" style="margin-top:0"><i class="ti ti-sparkles" style="margin-right:4px"></i>${I18n.t('pr.prestige')}</div>
                <div class="pr-big pr-big--gold">${pr.toFixed(2)}<span class="muted"> / ${Agency.PRESTIGE_CAP}</span></div>${this.bar(pr, Agency.PRESTIGE_CAP)}
                <p class="pr-text">${I18n.t('pr.what')}</p>
                <div class="section-label">${I18n.t('pr.yourItems')}</div>${items}
            </div>
            <div class="section-label">${I18n.t('pr.shopTitle')}</div>
            <div class="fcard">${shop}</div>
            <div id="actionResult"></div>`;
    },
    buy(k) {
        const r = Agency.buyPrestigeItem(k);
        GameState.save(); Router.refresh();
        Router.result(r.ok ? I18n.t('pr.bought', { item: I18n.t('pr.item.' + k) }) : I18n.t('pr.err.cost'), r.ok ? 'ok' : 'bad');
    },
    // ---- media day: pick three clients ----
    _media: null,
    openMediaDay() { this._media = new Set(); this._mediaSheet(); },
    _mediaSheet() {
        // best-paying first: the amount is what he earns, so that is the order that helps you choose
        const sel = this._media, list = Agency.clients().slice().sort((a, b) => Agency.mediaDayValue(b) - Agency.mediaDayValue(a) || b.ability - a.ability);
        const q = Agency.mediaDayQuote(Array.from(sel));
        const rows = list.map(p => {
            const w = Agency.mediaDayValue(p), on = sel.has(p.id);
            return `<label class="comp-row" style="cursor:pointer"><span class="flex-row" style="gap:8px;min-width:0"><input type="checkbox" ${on ? 'checked' : ''} ${!on && sel.size >= 3 ? 'disabled' : ''} onchange="ReputationScreen.toggleMedia('${p.id}')"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${UI.esc(p.name)} <span class="muted">${p.ability}</span></span></span><span class="muted">${UI.euro(w)}</span></label>`;
        }).join('');
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('pr.shop.mediaDay')}</div>
            <p class="hint">${I18n.t('pr.media.note', { n: Agency.MEDIA_DAY_MORALE })}</p>
            <div style="max-height:46vh;overflow-y:auto">${rows}</div>
            <div class="result" style="margin-top:var(--space-3)">${I18n.t('pr.media.quote', { n: sel.size, amt: UI.euro(q.amount) })}</div>
            <div class="flex-row" style="margin-top:var(--space-4)"><button class="btn btn--ghost" onclick="Router.closeSheet()">${I18n.t('common.cancel')}</button>
            <button class="btn btn--primary" ${sel.size === 3 ? '' : 'disabled'} onclick="ReputationScreen.holdMedia()">${I18n.t('pr.media.go')}</button></div>`);
    },
    // ---- kit sale: pick one client ----
    openKitSale() {
        const list = Agency.clients().slice().sort((a, b) => Agency.kitSaleActive(a) - Agency.kitSaleActive(b) || Agency.kitSaleValue(b) - Agency.kitSaleValue(a) || b.ability - a.ability);
        // a client who earns nothing (a free agent without sponsors) has no shirts to sell, and one whose
        // shirts are still on sale (the malus running) can't be sold again: both shown, but greyed out
        const rows = list.map(p => {
            const v = Agency.kitSaleValue(p), busy = Agency.kitSaleActive(p), can = v > 0 && !busy;
            const right = busy ? I18n.t('pr.kit.onSale', { n: Agency.kitSaleWeeksLeft(p) }) : UI.euro(v);
            return `<button class="list-row" style="width:100%;background:none;border:0;text-align:left;${can ? 'cursor:pointer' : 'opacity:.45'}" ${can ? '' : 'disabled'} onclick="ReputationScreen.kitSale('${p.id}')"><span style="flex:1;min-width:0;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${UI.esc(p.name)} <span class="muted">${p.ability}</span></span><span class="muted">${right}</span></button>`;
        }).join('');
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('pr.shop.kitSale')}</div>
            <p class="hint">${I18n.t('pr.kit.note')}</p>
            <div style="max-height:52vh;overflow-y:auto">${rows}</div>
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.close')}</button>`);
    },
    kitSale(id) {
        const r = Agency.holdKitSale(id);
        GameState.save(); Router.closeSheet(); Router.refresh();
        Router.result(r.message, r.ok ? 'ok' : 'bad');
    },
    toggleMedia(id) { if (this._media.has(id)) this._media.delete(id); else if (this._media.size < 3) this._media.add(id); this._mediaSheet(); },
    holdMedia() {
        const r = Agency.holdMediaDay(Array.from(this._media || []));
        GameState.save(); Router.closeSheet(); Router.refresh();
        Router.result(r.message, r.ok ? 'ok' : 'bad');
    },
    // ---- call in a favour: one club you deal with (your clients' clubs, and any club you know) ----
    // filtered by country, then division, so a long list narrows to one league at a time
    _favCountry: '', _favDiv: '',
    setFavCountry(c) { this._favCountry = c; this._favDiv = ''; this.openFavour(); },
    setFavDiv(d) { this._favDiv = d; this.openFavour(); },
    openFavour() {
        const rel = (GameState.agency.relationships) || {};
        const ids = new Set(Object.keys(rel));
        Agency.clients().forEach(p => { if (p.clubId) ids.add(p.clubId); if (p.onLoanAt && Clubs.getClubById(p.onLoanAt)) ids.add(p.onLoanAt); });
        const all = Array.from(ids).map(id => Clubs.getClubById(id)).filter(Boolean).filter(c => Agency.relationship(c.id) < 100);
        const countryOf = c => c.country || divCountry(c.division);
        const countries = Array.from(new Set(all.map(countryOf))).sort();
        if (this._favCountry && !countries.includes(this._favCountry)) { this._favCountry = ''; this._favDiv = ''; }
        const inCountry = this._favCountry ? all.filter(c => countryOf(c) === this._favCountry) : all;
        // divisions in ladder order (top flight first), any others (reserve leagues) after
        const ladder = COUNTRY_DIVS[this._favCountry] || [];
        const divs = Array.from(new Set(inCountry.map(c => c.division))).sort((a, b) => ((ladder.indexOf(a) + 1) || 99) - ((ladder.indexOf(b) + 1) || 99));
        if (this._favDiv && !divs.includes(this._favDiv)) this._favDiv = '';
        const clubs = (this._favDiv ? inCountry.filter(c => c.division === this._favDiv) : inCountry)
            .sort((a, b) => Agency.relationship(b.id) - Agency.relationship(a.id) || b.reputation - a.reputation);
        const sel = (onchange, opts) => `<select class="select-input" style="margin-bottom:var(--space-2)" onchange="${onchange}">${opts}</select>`;
        const filters = sel('ReputationScreen.setFavCountry(this.value)', `<option value="">${I18n.t('pr.favour.allCountries')}</option>` +
                countries.map(c => `<option value="${UI.esc(c)}" ${this._favCountry === c ? 'selected' : ''}>${((UI.flagEmoji && UI.flagEmoji(c)) ? UI.flagEmoji(c) + ' ' : '') + UI.esc(c)}</option>`).join(''))
            + (this._favCountry ? sel('ReputationScreen.setFavDiv(this.value)', `<option value="">${I18n.t('pr.favour.allDivs')}</option>` +
                divs.map(d => `<option value="${UI.esc(d)}" ${this._favDiv === d ? 'selected' : ''}>${UI.esc(compName(d) || (COMPETITIONS[d] || {}).name || d)}</option>`).join('')) : '');
        const rows = clubs.length ? clubs.map(c => `<button class="list-row" style="width:100%;background:none;border:0;cursor:pointer;text-align:left" onclick="ReputationScreen.favour('${UI.jsArg(c.id)}')"><span style="flex:1;min-width:0;color:var(--text)">${UI.esc(c.name)}</span><span class="muted">${I18n.t('pr.favour.rel', { n: Math.round(Agency.relationship(c.id)) })}</span></button>`).join('')
            : `<p class="muted">${I18n.t('pr.favour.none')}</p>`;
        Router.sheet(`<div class="sheet__handle"></div><div class="sheet__title">${I18n.t('pr.shop.favour')}</div><p class="hint">${I18n.t('pr.favour.note', { n: Agency.FAVOUR_REL })}</p>
            ${all.length ? filters : ''}
            <div style="max-height:52vh;overflow-y:auto">${rows}</div>
            <button class="btn btn--ghost" style="width:100%;margin-top:var(--space-3)" onclick="Router.closeSheet()">${I18n.t('common.close')}</button>`);
    },
    favour(clubId) {
        const r = Agency.callInFavour(clubId);
        GameState.save(); Router.closeSheet(); Router.refresh();
        Router.result(r.message, r.ok ? 'ok' : 'bad');
    },
};
Router.register('reputation', { isMain: false, parent: 'agency', title: () => I18n.t('pr.screenTitle'), render(el) { ReputationScreen.render(el); } });
if (typeof window !== 'undefined') window.ReputationScreen = ReputationScreen;
Router.register('agency', { isMain: true, title: () => I18n.t('nav.agency'), render(el) { AgencyScreen.render(el); } });
