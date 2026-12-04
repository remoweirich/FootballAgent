// ===================== Agency upgrades & sponsors =====================
// All upgrade catalogues live here so they're easy to extend.

// ---- Vehicles (bought in order, each adds to your totals) ----
const VEHICLES = [
    { id: 'company_car', name: 'Company Car', price: 25000, repLimit: 4, players: 3, scoutDiscount: 0.05 },
    { id: 'sports_car', name: 'Sports Car', price: 75000, repLimit: 4, players: 3, scoutDiscount: 0.05 },
    { id: 'limousine', name: 'Limousine', price: 275000, repLimit: 4, players: 4, scoutDiscount: 0.05 },
    { id: 'helicopter', name: 'Helicopter', price: 650000, repLimit: 4, players: 4, scoutDiscount: 0.05 },
    { id: 'yacht', name: 'Yacht', price: 2500000, repLimit: 4, players: 4, scoutDiscount: 0.10 },
    { id: 'private_jet', name: 'Private Jet', price: 15000000, repLimit: 5, players: 5, scoutDiscount: 0.10 },
];

// ---- Properties (bought in order) ----
// rentCut: each property takes this share off the office rent, and they add up (all six: 23%)
const PROPERTIES = [
    { id: 'caravan', name: 'Caravan', price: 18000, repLimit: 4, players: 2, rentCut: 0.02 },
    { id: 'apartment', name: 'Apartment', price: 350000, repLimit: 4, players: 3, rentCut: 0.03 },
    { id: 'house', name: 'House', price: 1000000, repLimit: 4, players: 3, rentCut: 0.03 },
    { id: 'penthouse', name: 'Luxury Penthouse', price: 3000000, repLimit: 4, players: 4, rentCut: 0.04 },
    { id: 'mansion', name: 'Mansion', price: 8000000, repLimit: 4, players: 5, rentCut: 0.05 },
    { id: 'skyscraper', name: 'Skyscraper', price: 25000000, repLimit: 5, players: 6, rentCut: 0.06 },
];

// ---- Offices (sequential levels; repLimit is the TOTAL base limit this office grants) ----
const SPONSOR_LEVELS = ['local', 'regional', 'national', 'international', 'worldwide'];
const SPONSOR_LABEL = { local: 'Local', regional: 'Regional', national: 'National', international: 'International', worldwide: 'World Wide' };
const OFFICES = [
    { id: 'home1', name: 'Home Office I', repLimit: 20, weekly: 15, maxScouts: 1, sponsor: 'local' },
    { id: 'home2', name: 'Home Office II', repLimit: 21, weekly: 25, maxScouts: 1, sponsor: 'local' },
    { id: 'home3', name: 'Home Office III', repLimit: 22, weekly: 50, maxScouts: 2, sponsor: 'local' },
    { id: 'cowork1', name: 'Co-working Space I', repLimit: 23, weekly: 85, maxScouts: 3, sponsor: 'regional' },
    { id: 'cowork2', name: 'Co-working Space II', repLimit: 24, weekly: 150, maxScouts: 3, sponsor: 'regional' },
    { id: 'cowork3', name: 'Co-working Space III', repLimit: 25, weekly: 250, maxScouts: 4, sponsor: 'regional' },
    { id: 'trad1', name: 'Traditional Office I', repLimit: 26, weekly: 500, maxScouts: 5, sponsor: 'national' },
    { id: 'trad2', name: 'Traditional Office II', repLimit: 27, weekly: 1000, maxScouts: 5, sponsor: 'national' },
    { id: 'trad3', name: 'Traditional Office III', repLimit: 28, weekly: 2000, maxScouts: 6, sponsor: 'national' },
    { id: 'modern1', name: 'Modern Office I', repLimit: 29, weekly: 5000, maxScouts: 7, sponsor: 'international' },
    { id: 'modern2', name: 'Modern Office II', repLimit: 30, weekly: 10000, maxScouts: 8, sponsor: 'international' },
    { id: 'modern3', name: 'Modern Office III', repLimit: 31, weekly: 15000, maxScouts: 9, sponsor: 'international' },
    { id: 'iconic1', name: 'Iconic Office I', repLimit: 32, weekly: 45000, maxScouts: 10, sponsor: 'worldwide' },
    { id: 'iconic2', name: 'Iconic Office II', repLimit: 33, weekly: 90000, maxScouts: 11, sponsor: 'worldwide' },
    { id: 'iconic3', name: 'Iconic Office III', repLimit: 34, weekly: 195000, maxScouts: 12, sponsor: 'worldwide' },
];

// ---- Sponsor companies, by country then level. Easy to extend: add a country key, or push names. ----
// Tokens {place} and {region} get filled with a local town / region name (of the player's country) at offer time.
// The two top tiers are global brand parodies shared by every country; the lower tiers are country-flavoured.
const SPONSOR_INTL = ['Purello Tires', 'Carwindow', 'WMB', 'Skybus', 'Monohebel', 'SkyFranz', 'Alliance', 'Mercury-Bans'];
const SPONSOR_WORLD = ['Naik', 'Adadis', 'Popsi', 'Cola Cola', 'Macrohard', 'Pear', 'Stripeify', 'Qatair', 'Soily Arabica',
    'Jones & Jones', 'ApprenticeCard', 'Nile', 'Interflix', 'Kansasinstruments', 'Amyrates', 'Cheep Automobiles',
    'Eddyhat', 'Q-Smartphone', 'OIO'];
// full home-country name -> sponsor-roster key
const SPONSOR_COUNTRY_KEY = { Netherlands: 'NL', Switzerland: 'CH', England: 'EN', Germany: 'DE', Spain: 'ES', Italy: 'IT', France: 'FR', Belgium: 'BE', Portugal: 'PT' };
// A tier may be split by language: { nl: [...], fr: [...] }. A club's region picks its language
// (SPONSOR_REGION_LANG); a region with none (bilingual Brussels) or no region at all draws from every list.
const SPONSOR_REGION_LANG = {
    BE: { 'N-W Belgium': 'nl', 'Noord België': 'nl', 'N-E Belgium': 'nl', 'S-O Belgique': 'fr', 'S-E Belgique': 'fr' },
};
const SPONSOR_COMPANIES = {
    NL: {
        local: ['Bakker Boris', 'Pizzeria La Neapolitana', 'Tante Emma Winkel', 'Adrian Hijn {place}', 'Doktor Hermans',
            'Doktor Lieverts', 'Doc. Johannitus', 'Tandartsen Oudewijk', 'Mentalcoachings.nl', 'Slagerij {place}', 'Café De Hoek'],
        regional: ['De Nieuwe {region}er', 'TV {region}', 'Humbo Hansen {region}', 'Winkelcentrum Nieuwewijk', '24-7-fit',
            'Autobedrijf Joep', 'Friesdranken Fiona', 'Mediacenter.nl', 'Advocaten De Jong', 'Advocaten Huisema'],
        national: ['Phillippus', 'Post.nl', 'RoboBank', 'Hijnecken', 'Radio Nederland', 'Tele-Holland', 'Het Goede Leven',
            'Prime Insurance', 'Zeker-is-zeker.nl', 'Cryptoleeuw.nl', 'wedden-winnen.nl'],
        international: ['Purello Tires', 'Carwindow', 'WMB', 'Skybus', 'Monohebel', 'SkyFranz', 'Alliance', 'Mercury-Bans'],
        worldwide: ['Naik', 'Adadis', 'Popsi', 'Cola Cola', 'Macrohard', 'Pear', 'Stripeify', 'Qatair', 'Soily Arabica',
            'Jones & Jones', 'ApprenticeCard', 'Nile', 'Interflix', 'Kansasinstruments', 'Amyrates', 'Cheep Automobiles',
            'Eddyhat', 'Q-Smartphone', 'OIO'],
    },
    CH: {
        local: ['Bäckerei Müller', 'Schreinerei Baumann', 'Ristorante Rössli', 'Gasthaus zum Ochsen', 'Praxis Auwies', 'Tante Anna Laden',
            'Doktor Bührer', 'Fahrschule Avdija', 'La Boulangerie Prox', 'Ristorante Amore', 'La Boutique Quotidien', 'Casa Maria', 'Les Menuisiers du Ville'],
        regional: ['TV {region}', 'Radio {region}', 'La Nouvelle', '{region} à jour', 'Getränkemarkt Mo', 'Bio-Dschungel', 'Schneider, Schneiter & Leu Anwälte',
            'MegaDürüm', 'FalafElDorado', 'Bière Artisane', 'Pane e Acqua', 'MediaMakler', 'Tourismus {region}', 'Folg', 'Rolandi', 'Equans', 'Primin Steiner AG'],
        national: ['Tourismus Schweiz', 'Kohp', 'Mygro', 'LaPoste', 'eSBeBe', 'SwissNet', 'derLöwe.ch', 'primamode.ch', 'Nudel.ch', 'Pepper', 'Krasniqi Consulting', 'Equans', 'SwissBank',
            'SwissRail', 'Solarbear', 'Swash', 'Roll-Axe', 'Prack.ch', 'Galuxus', '' 
        ],
        international: ['Purello Tires', 'Carwindow', 'WMB', 'Skybus', 'Monohebel', 'SkyFranz', 'Alliance', 'Mercury-Bans', 'Loco Choco', ],
        worldwide: ['Naik', 'Adadis', 'Popsi', 'Cola Cola', 'Macrohard', 'Pear', 'Stripeify', 'Qatair', 'Soily Arabica',
            'Jones & Jones', 'ApprenticeCard', 'Nile', 'Interflix', 'Kansasinstruments', 'Amyrates', 'Cheep Automobiles',
            'Eddyhat', 'Q-Smartphone', 'OIO'],
    },
    EN: {
        local: ['Greggson Bakery', 'The Frying Scotsman', 'Poundstretch {place}', 'The Red Lion {place}', 'Chippy McChipface',
            'Nandoz Grill', 'Cuppa Joe Café', 'Barclues Corner Shop', 'Tikka of Time', 'The Dog & Duck', 'Boots the Chymist', 'Wetherspork', 'Fish & Tips'],
        regional: ['The {region} Gazette', 'Radio {region}', '{region} Motors', 'Tetleigh Tea', 'Sportz Direkt', 'Curries PC World',
            'Wickess DIY', 'Halfoots', 'Greene Sods Ales', '{region} Building Society', 'Costalot Coffee', 'B&Quay'],
        national: ['Tesko', 'Sainsbugs', 'Virjin Media', 'Royal Fail', 'Lords Bank', 'Aviover', 'Marks & Spender', 'BeeTee Sport', 'Greggson National', 'Skye Broadband'],
        international: SPONSOR_INTL,
        worldwide: SPONSOR_WORLD,
    },
    DE: {
        local: ['Bäckerei Schmidt', 'Metzgerei Wurstmann', 'Dönerpalast {place}', 'Gasthaus zur Alten Post', 'Currywurst König', 'Kiosk am Eck',
            'Friseur Haargenau', 'Bratwurst Bernd', 'Apotheke {place}', 'Zum Goldenen Krug', 'Getränke Günther', 'Eiscafé Venezia', 'Pizzeria Bella {place}'],
        regional: ['Radio {region}', '{region} Anzeiger', 'Sparkasse {region}', 'Autohaus Klein', 'BayWald Baumarkt', 'Möbel Größer',
            'REWEit Markt', 'Edekant', 'dm-Drögerie', 'Getränke Hoffmann'],
        national: ['Deutsche Bahnsinn', 'Telefunker', 'Sparfuchs Bank', 'Allianzo', 'Aldé', 'Lidäl', 'Postfix Kurier', 'Siemenz', 'Vollkswagen', 'BundesEnergie'],
        international: SPONSOR_INTL,
        worldwide: SPONSOR_WORLD,
    },
    ES: {
        local: ['Panadería Paco', 'Bar Manolo', 'Restaurante El Rincón', 'Tapas Los Amigos', 'Churrería La Dulce', 'Ferretería {place}',
            'Bodega García', 'Marisquería El Mar', 'Peluquería Estilo', 'Kebab {place}', 'Heladería Sol', 'Farmacia {place}', 'La Tasca de Pepe'],
        regional: ['Radio {region}', 'Diario de {region}', 'Caja {region}', 'Talleres Ruiz', 'MercaBueno', 'El Corte Poco',
            'Súper Nocheydía', 'Bar Deportivo', 'Aceites del Sur', 'Cervezas {region}'],
        national: ['Telefónican', 'Banco Santandino', 'CaixaBonita', 'Iberdruida', 'Movistrella', 'Zarina Moda', 'RenfeYa', 'Cerveza Marou', 'Repsolar', 'El Corte Nacional'],
        international: SPONSOR_INTL,
        worldwide: SPONSOR_WORLD,
    },
    IT: {
        local: ['Panificio Rossi', 'Trattoria da Mario', 'Pizzeria Bella Napoli', 'Gelateria Il Cono', 'Bar dello Sport', 'Osteria del Ponte',
            'Macelleria Bianchi', 'Caffè Corretto', 'Pasticceria Dolce Vita', 'Ferramenta {place}', 'Salumeria Greco', 'Forno {place}', 'Ristorante Nonna'],
        regional: ['Radio {region}', 'Il Corriere di {region}', 'Banca di {region}', 'Autofficina Conti', 'EsseLungo', 'CoopSù',
            'Barilli Pasta', 'Vini di {region}', 'Moto Ferri', 'Superconà Market'],
        national: ['Telecom Italica', 'UniCreduto', 'IntesaSanPolo', 'Poste Italchane', 'Trenitaly', 'Enello Energia', 'Lavazzo Caffè', 'Ferrarossa', 'Fiatto', 'GucciNo'],
        international: SPONSOR_INTL,
        worldwide: SPONSOR_WORLD,
    },
    FR: {
        local: ['Boulangerie Dupont', 'Chez Mémé', 'Le Petit Bistrot', 'Brasserie du Coin', 'Boucherie Martin', 'Le Kebab de {place}',
            'Café des Sports', 'Pâtisserie Sucré', 'Tabac Presse {place}', 'Pizzeria Chez Luigi', 'Fromagerie {place}', 'La Crêperie Bretonne', 'Coiffure Chic'],
        regional: ['Radio {region}', 'La Dépêche de {region}', 'Crédit {region}', 'Garage Lefèvre', 'Hyper Yu', 'Carrefive',
            'Le Clairc', 'Bricolorado', 'Vins de {region}', 'Boulangerie Panéra'],
        national: ['Orangina Télécom', 'BNP Pariboa', 'SNCFou', 'La Poste Presse', 'Renaultre', 'Peugeaut', 'Danonon', 'Décathlonge', 'Crédit Agrocole', 'TotalEnairgie'],
        international: SPONSOR_INTL,
        worldwide: SPONSOR_WORLD,
    },
    BE: {
        local: { nl: ["Bakkerij Broodnodig", "Frituur De Gouden Friet", "Café Den Hoek", "Slagerij {place}", "Apotheek {place}", "Brasserie De Zatte Haan", "Kapsalon Knip & Klaar", "Chocolaterie Pralientje", "Fietsen Peeters", "Wafelhuis {place}", "Frituur Patatje Oorlog", "Dakwerken Vermeulen"],
            fr: ["Boulangerie du Coin", "Friterie Chez Martine", "Boucherie {place}", "Pharmacie {place}", "Café du Commerce", "Chocolatier Praliné", "Gaufrerie {place}", "Garage Dubois", "Taverne Le Houblon", "Coiffure Bigoudi", "Friterie La Mitraillette", "Toitures Lejeune"] },
        regional: { nl: ["Radio {region}", "Het {region} Nieuws", "Brouwerij Hopsakee", "Bouwbedrijf Janssens", "Autohandel Maes", "Tuincentrum Groenvinger", "Delhaas Supermarkt", "Spekulootje", "Jeneverstokerij Borrel", "Mosselhuis Zeebries"],
            fr: ["Radio {region}", "L'Écho de {region}", "Brasserie Chimère", "Carrières de {region}", "Garage Lambert", "Fromagerie du Plateau", "Pékèt du Perron", "Abbaye de Saint-Houblon", "Thermes de {region}", "Ardennes Jambons"] },
        national: ["Proximoes", "Telenaat", "KBZ Bank", "Belfuus", "Duvelijk Bier", "Côte d'Orange Chocolat", "Brussels Wafflelines", "b-posted", "AB Inbreuw", "Spoorweg NMBZ", "Kolruyter", "Lotto-Loterij Fortuna"],
        international: SPONSOR_INTL,
        worldwide: SPONSOR_WORLD,
    },
    PT: {
        local: ["Pastelaria Nata Nata", "Tasca do Zé", "Churrasqueira Frango Feliz", "Café Bica Boa", "Padaria {place}", "Marisqueira O Polvo", "Talho Bom Bife", "Barbearia Navalha", "Farmácia {place}", "Snack-Bar A Bifana", "Adega do Avô", "Mercearia Dona Rosa"],
        regional: ["Rádio {region}", "Jornal de {region}", "Caixa Agrícola {region}", "Vinhos de {region}", "Oficina Ferreira", "Pingo Ácido", "Continentinho", "Bacalhau & Filhos", "Cerâmicas {region}", "Azeites do Monte"],
        national: ["Superbock-a-Bock", "Sagrada Cerveja", "CTE Correios Tardios", "Galpão Energia", "MEU Telecom", "NOZ Comunicações", "Gama Cafés", "TAPete Air", "Milénio BCE", "Vista Triste Porcelanas", "Navegador Papel", "Pastéis de Belém-Belém"],
        international: SPONSOR_INTL,
        worldwide: SPONSOR_WORLD,
    },
};

const Upgrades = {
    // I18n when it is loaded, the English text otherwise, so the headless engine tests still read.
    _t(key, vars, en) {
        if (typeof I18n !== 'undefined' && I18n.t) return I18n.t(key, vars);
        return String(en).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? vars[k] : m));
    },

    // ---- ownership-derived totals ----
    state() {
        const a = GameState.agency;
        if (!a.upgrades) a.upgrades = { officeIndex: 0, vehicleIndex: -1, propertyIndex: -1 };
        return a.upgrades;
    },
    office() { return OFFICES[Math.max(0, Math.min(OFFICES.length - 1, this.state().officeIndex))]; },
    ownedVehicles() { const i = this.state().vehicleIndex; return i < 0 ? [] : VEHICLES.slice(0, i + 1); },
    ownedProperties() { const i = this.state().propertyIndex; return i < 0 ? [] : PROPERTIES.slice(0, i + 1); },
    nextVehicle() { const i = this.state().vehicleIndex + 1; return i < VEHICLES.length ? VEHICLES[i] : null; },
    nextProperty() { const i = this.state().propertyIndex + 1; return i < PROPERTIES.length ? PROPERTIES[i] : null; },
    nextOffice() { const i = this.state().officeIndex + 1; return i < OFFICES.length ? OFFICES[i] : null; },

    repLimit() {
        let r = this.office().repLimit;
        this.ownedVehicles().forEach(v => r += v.repLimit);
        this.ownedProperties().forEach(p => r += p.repLimit);
        r += this.facRepBonus();
        return r;
    },
    playerBonus() {
        let n = this.state().officeIndex;                       // each office upgrade above base = +1
        this.ownedVehicles().forEach(v => n += v.players);
        this.ownedProperties().forEach(p => n += p.players);
        return n;
    },
    scoutDiscount() {
        let d = 0; this.ownedVehicles().forEach(v => d += v.scoutDiscount);
        return Math.min(0.6, d);
    },
    maxScouts() { return this.office().maxScouts; },
    sponsorLevel() { return this.office().sponsor; },
    // the share your properties take off the office rent
    rentCut() { return this.ownedProperties().reduce((s, p) => s + (p.rentCut || 0), 0); },
    officeRent(o) { return Math.round((o || this.office()).weekly * (1 - this.rentCut())); },
    weeklyOfficeCost() { return this.officeRent(); },

    // ---- purchases ----
    buyVehicle() {
        const v = this.nextVehicle(); if (!v) return { ok: false, message: this._t('upg.err.topVehicle', null, 'You already own the very best there is — nothing above it.') };
        if (GameState.agency.balance < v.price) return { ok: false, message: this._t('upg.err.cantAfford', { name: this.itemName(v), price: UI.money(v.price) }, 'Not enough cash for the {name} (€{price}).') };
        GameState.agency.balance -= v.price; GameState.addFinance('Upgrades', -v.price); this.state().vehicleIndex++;
        GameState.addLog(this._t('upg.log.boughtItem', { name: this.itemName(v), price: UI.money(v.price) }, 'Bought {name} (€{price}).'), 'money');
        return { ok: true, message: this._t('upg.ok.vehicle', { name: this.itemName(v), rep: v.repLimit, clients: v.players, pct: Math.round(v.scoutDiscount * 100) }, '{name} acquired. Rep limit +{rep}, client limit +{clients}, scouting −{pct}%.') };
    },
    buyProperty() {
        const p = this.nextProperty(); if (!p) return { ok: false, message: this._t('upg.err.topProperty', null, 'You already own the biggest there is — nothing bigger to buy.') };
        if (GameState.agency.balance < p.price) return { ok: false, message: this._t('upg.err.cantAfford', { name: this.itemName(p), price: UI.money(p.price) }, 'Not enough cash for the {name} (€{price}).') };
        GameState.agency.balance -= p.price; GameState.addFinance('Upgrades', -p.price); this.state().propertyIndex++;
        GameState.addLog(this._t('upg.log.boughtItem', { name: this.itemName(p), price: UI.money(p.price) }, 'Bought {name} (€{price}).'), 'money');
        return { ok: true, message: this._t('upg.ok.property', { name: this.itemName(p), rep: p.repLimit, clients: p.players }, '{name} acquired. Rep limit +{rep}, client limit +{clients}.') };
    },
    upgradeOffice() {
        const o = this.nextOffice(); if (!o) return { ok: false, message: this._t('upg.err.topOffice', null, 'You already run the very best office there is.') };
        // a fit-out costs four weeks of the new running cost up front
        const fitOut = this.officeRent(o) * 4;
        if (GameState.agency.balance < fitOut) return { ok: false, message: this._t('upg.err.fitOut', { price: UI.money(fitOut) }, "Moving in costs €{price} (4 weeks' rent up front) — you can't cover it yet.") };
        GameState.agency.balance -= fitOut; GameState.addFinance('Upgrades', -fitOut); this.state().officeIndex++;
        GameState.addLog(this._t('upg.log.movedOffice', { name: this.itemName(o), fitOut: UI.money(fitOut), weekly: UI.money(this.officeRent(o)) }, 'Moved to {name} (fit-out €{fitOut}, €{weekly}/wk).'), 'money');
        return { ok: true, message: this._t('upg.ok.office', { name: this.itemName(o), rep: this.repLimit(), scouts: o.maxScouts, sponsors: SPONSOR_LABEL[o.sponsor], weekly: UI.money(this.officeRent(o)) }, 'Welcome to your {name}. Rep limit {rep}, up to {scouts} scout(s), {sponsors} sponsors, +1 client limit. Running cost €{weekly}/wk.') };
    },

    // ---- sponsor company picker ----
    // country is the full home-country name (e.g. 'England'); tokens fill from that country's own towns/regions
    _fill(name, country = 'Netherlands', region = null) {
        name = String(name).replace(/\{regio\}/g, '{region}');   // a typo shipped in the Swiss list (saves still carry it)
        if (name.includes('{place}')) {
            let places = [];
            try { if (typeof Clubs !== 'undefined') places = Clubs.getClubsByCountry(country).map(c => c.city); } catch (e) { }
            if (!places.length) places = Object.keys(typeof CITY_REGION !== 'undefined' ? CITY_REGION : {});
            name = name.replace('{place}', places.length ? places[Math.floor(Rng.next() * places.length)] : 'Almelo');
        }
        if (name.includes('{region}')) {
            const src = (typeof REGIONS_BY_COUNTRY !== 'undefined' && REGIONS_BY_COUNTRY[country]) || (typeof REGIONS !== 'undefined' ? REGIONS : []);
            const own = region && src.find(r => r.id === region);   // the player's own region, when he plays there
            if (own) return name.replace('{region}', own.name.replace(/\s*\(.*\)$/, ''));
            const regs = src.map(r => r.name.replace(/\s*\(.*\)$/, ''));
            name = name.replace('{region}', regs.length ? regs[Math.floor(Rng.next() * regs.length)] : 'Gelderland');
        }
        return name;
    },
    sponsorPool(level, country = 'Netherlands', region = null) {
        const key = SPONSOR_COUNTRY_KEY[country] || (SPONSOR_COMPANIES[country] ? country : 'NL');
        const byCountry = SPONSOR_COMPANIES[key] || SPONSOR_COMPANIES.NL;
        const tier = byCountry[level] || byCountry.local;
        if (Array.isArray(tier)) return tier;
        // split by language: his region's list, or every list when the region has none
        const lang = region && SPONSOR_REGION_LANG[key] && SPONSOR_REGION_LANG[key][region];
        return (lang && tier[lang]) || [].concat(...Object.values(tier));
    },
    pickSponsor(level, country = 'Netherlands', region = null) {
        const pool = this.sponsorPool(level, country, region);
        return this._fill(pool[Math.floor(Rng.next() * pool.length)], country, region);
    },

    // ---- SVG art (compact, recognisable) ----
    art(kind, id) {
        const A = UPGRADE_ART[id];
        return `<svg viewBox="0 0 120 80" class="upg-art" xmlns="http://www.w3.org/2000/svg">${A || UPGRADE_ART._fallback}</svg>`;
    }
};

// Compact SVG bodies keyed by upgrade id (drawn on a 120×80 canvas).
const UPGRADE_ART = {
    _fallback: '<rect x="20" y="20" width="80" height="40" rx="4" fill="var(--accent,#60a5fa)" opacity=".3"/>',
    // vehicles
    company_car: '<rect x="18" y="40" width="84" height="18" rx="6" fill="#4b8"/><path d="M32 40 L44 28 H76 L88 40 Z" fill="#6cb"/><circle cx="36" cy="60" r="7" fill="#222"/><circle cx="84" cy="60" r="7" fill="#222"/>',
    sports_car: '<path d="M14 52 Q40 34 70 34 L96 40 Q108 42 106 52 Z" fill="#e0484d"/><path d="M44 38 L66 36 L82 41 L52 41 Z" fill="#b9d7ff" opacity=".8"/><circle cx="36" cy="55" r="8" fill="#222"/><circle cx="88" cy="55" r="8" fill="#222"/>',
    limousine: '<rect x="8" y="42" width="104" height="14" rx="6" fill="#1f2937"/><path d="M26 42 L36 32 H92 L96 42 Z" fill="#374151"/><circle cx="30" cy="58" r="6" fill="#111"/><circle cx="94" cy="58" r="6" fill="#111"/>',
    helicopter: '<rect x="14" y="20" width="86" height="4" rx="2" fill="#555"/><ellipse cx="52" cy="48" rx="34" ry="14" fill="#3b82f6"/><rect x="80" y="44" width="32" height="6" rx="3" fill="#3b82f6"/><rect x="48" y="24" width="4" height="14" fill="#555"/><path d="M30 60 H78" stroke="#333" stroke-width="3"/>',
    yacht: '<path d="M16 56 H104 L94 66 H26 Z" fill="#e5e7eb"/><rect x="34" y="40" width="52" height="16" fill="#fff"/><rect x="40" y="30" width="36" height="10" fill="#cbd5e1"/><path d="M60 6 L60 30" stroke="#888" stroke-width="2"/><path d="M62 8 L82 28 H62 Z" fill="#60a5fa"/>',
    private_jet: '<path d="M10 46 L96 40 L112 44 L96 48 L10 50 Z" fill="#f1f5f9"/><path d="M44 44 L70 22 L78 24 L58 46 Z" fill="#cbd5e1"/><path d="M44 46 L70 64 L78 62 L58 48 Z" fill="#cbd5e1"/><path d="M96 40 L108 30 L110 42 Z" fill="#94a3b8"/>',
    // properties
    caravan: '<rect x="20" y="34" width="64" height="26" rx="6" fill="#fbbf24"/><rect x="60" y="38" width="28" height="14" fill="#fef3c7"/><rect x="26" y="40" width="12" height="10" fill="#fff"/><circle cx="40" cy="62" r="6" fill="#222"/><rect x="84" y="50" width="18" height="4" fill="#555"/>',
    apartment: '<rect x="40" y="20" width="40" height="44" fill="#94a3b8"/><g fill="#1e293b">' + [24, 34, 44, 54].map(y => [46, 58, 70].map(x => `<rect x="${x}" y="${y}" width="6" height="6"/>`).join('')).join('') + '</g>',
    house: '<rect x="34" y="40" width="52" height="24" fill="#e7c8a0"/><path d="M28 40 L60 18 L92 40 Z" fill="#b45309"/><rect x="54" y="48" width="12" height="16" fill="#7c4a1e"/><rect x="38" y="46" width="10" height="10" fill="#bfe3ff"/>',
    penthouse: '<rect x="30" y="22" width="60" height="42" fill="#0f172a"/><rect x="36" y="16" width="48" height="8" fill="#1e293b"/><g fill="#7dd3fc" opacity=".8"><rect x="36" y="28" width="48" height="6"/><rect x="36" y="40" width="48" height="6"/><rect x="36" y="52" width="48" height="6"/></g>',
    mansion: '<rect x="24" y="38" width="72" height="26" fill="#f5f0e6"/><path d="M20 38 L60 16 L100 38 Z" fill="#6b7280"/><rect x="40" y="44" width="10" height="20" fill="#7c4a1e"/><rect x="56" y="44" width="10" height="20" fill="#7c4a1e"/><rect x="30" y="44" width="8" height="8" fill="#bfe3ff"/><rect x="82" y="44" width="8" height="8" fill="#bfe3ff"/>',
    skyscraper: '<rect x="44" y="8" width="32" height="56" fill="#334155"/><path d="M60 2 L60 8" stroke="#888" stroke-width="2"/><g fill="#7dd3fc" opacity=".85">' + [12, 22, 32, 42, 52].map(y => `<rect x="49" y="${y}" width="6" height="6"/><rect x="65" y="${y}" width="6" height="6"/>`).join('') + '</g>',
};
// Office art (15 levels)
Object.assign(UPGRADE_ART, {
    home1: '<rect x="20" y="50" width="80" height="8" fill="#8a5a2b"/><rect x="24" y="42" width="20" height="10" fill="#f8fafc" stroke="#94a3b8"/><path d="M28 47 H40 M28 50 H40" stroke="#94a3b8"/><rect x="50" y="40" width="3" height="12" fill="#1e293b"/><ellipse cx="80" cy="46" rx="8" ry="6" fill="#fff" stroke="#94a3b8"/><rect x="72" y="44" width="3" height="4" fill="#8a5a2b"/>',
    home2: '<rect x="20" y="50" width="80" height="8" fill="#8a5a2b"/><rect x="40" y="36" width="26" height="16" rx="2" fill="#1e293b"/><rect x="43" y="39" width="20" height="11" fill="#60a5fa"/><rect x="38" y="52" width="30" height="3" fill="#334155"/><ellipse cx="84" cy="48" rx="7" ry="5" fill="#fff" stroke="#94a3b8"/>',
    home3: '<rect x="16" y="52" width="88" height="8" fill="#8a5a2b"/><rect x="34" y="32" width="22" height="14" rx="2" fill="#1e293b"/><rect x="36" y="34" width="18" height="10" fill="#60a5fa"/><rect x="60" y="32" width="22" height="14" rx="2" fill="#1e293b"/><rect x="62" y="34" width="18" height="10" fill="#60a5fa"/><rect x="42" y="46" width="32" height="6" fill="#334155"/>',
    cowork1: '<rect x="20" y="24" width="80" height="40" fill="#e5e7eb"/><rect x="36" y="34" width="2" height="30" fill="#94a3b8"/><rect x="72" y="24" width="2" height="40" fill="#94a3b8"/><rect x="44" y="44" width="22" height="10" fill="#60a5fa" opacity=".7"/><circle cx="55" cy="40" r="4" fill="#334155"/>',
    cowork2: '<rect x="18" y="22" width="84" height="42" fill="#eef2f7"/><rect x="40" y="30" width="2" height="34" fill="#94a3b8"/><rect x="46" y="42" width="26" height="12" fill="#60a5fa" opacity=".7"/><circle cx="59" cy="36" r="5" fill="#334155"/><rect x="52" y="40" width="14" height="3" fill="#475569"/>',
    cowork3: '<rect x="18" y="22" width="84" height="42" fill="#eef2f7"/><rect x="44" y="40" width="28" height="14" fill="#60a5fa" opacity=".7"/><circle cx="58" cy="34" r="5" fill="#334155"/><ellipse cx="30" cy="50" rx="6" ry="10" fill="#16a34a"/><rect x="86" y="40" width="8" height="14" fill="#9ca3af"/><circle cx="90" cy="40" r="4" fill="#d1d5db"/>',
    trad1: '<rect x="36" y="28" width="48" height="36" fill="#cbd5e1"/><g fill="#475569">' + [34, 46].map(y => [42, 54, 66].map(x => `<rect x="${x}" y="${y}" width="7" height="7"/>`).join('')).join('') + '</g><rect x="56" y="54" width="10" height="10" fill="#334155"/>',
    trad2: '<rect x="30" y="30" width="54" height="34" fill="#cbd5e1"/><g fill="#475569">' + [36, 48].map(y => [36, 48, 60].map(x => `<rect x="${x}" y="${y}" width="7" height="7"/>`).join('')).join('') + '</g><rect x="86" y="56" width="20" height="8" fill="#64748b"/><circle cx="92" cy="60" r="2" fill="#fff"/><circle cx="100" cy="60" r="2" fill="#fff"/>',
    trad3: '<rect x="34" y="28" width="50" height="36" fill="#cbd5e1"/><g fill="#475569">' + [34, 46].map(y => [40, 52, 64].map(x => `<rect x="${x}" y="${y}" width="7" height="7"/>`).join('')).join('') + '</g><ellipse cx="20" cy="58" rx="8" ry="6" fill="#16a34a"/><ellipse cx="100" cy="58" rx="8" ry="6" fill="#16a34a"/><rect x="56" y="56" width="8" height="8" fill="#334155"/>',
    modern1: '<rect x="38" y="14" width="44" height="50" fill="#475569"/><g fill="#7dd3fc" opacity=".85">' + [20, 32, 44].map(y => `<rect x="44" y="${y}" width="30" height="8"/>`).join('') + '</g>',
    modern2: '<rect x="36" y="8" width="48" height="56" fill="#475569"/><g fill="#7dd3fc" opacity=".85">' + [14, 26, 38, 50].map(y => `<rect x="42" y="${y}" width="36" height="8"/>`).join('') + '</g>',
    modern3: '<rect x="36" y="8" width="48" height="56" fill="#334155"/><g fill="#7dd3fc" opacity=".85">' + [16, 28, 40, 52].map(y => `<rect x="42" y="${y}" width="36" height="8"/>`).join('') + '</g><rect x="40" y="4" width="40" height="4" fill="#16a34a"/>',
    iconic1: '<path d="M40 64 Q44 20 60 12 Q76 20 80 64 Z" fill="#0ea5e9" opacity=".85"/><path d="M52 30 Q60 26 68 30" stroke="#fff" stroke-width="2" fill="none"/><path d="M50 44 Q60 40 70 44" stroke="#fff" stroke-width="2" fill="none"/>',
    iconic2: '<path d="M40 64 Q44 20 60 12 Q76 20 80 64 Z" fill="#0ea5e9" opacity=".85"/><ellipse cx="26" cy="56" rx="8" ry="10" fill="#16a34a"/><ellipse cx="94" cy="56" rx="8" ry="10" fill="#16a34a"/><path d="M52 36 Q60 32 68 36" stroke="#fff" stroke-width="2" fill="none"/>',
    iconic3: '<path d="M40 64 Q44 22 60 14 Q76 22 80 64 Z" fill="#0284c7" opacity=".9"/><circle cx="60" cy="22" r="9" fill="none" stroke="#fbbf24" stroke-width="2"/><path d="M55 22 H65 M60 17 V27" stroke="#fbbf24" stroke-width="2"/>',
});

if (typeof window !== 'undefined') { window.Upgrades = Upgrades; }
// ===================== Equipment, facilities & staff (non-sequential) =====================
// Injury prevention by body part (Dec 2026, injury-equipment-changes.md):
//  - `injury` is the flat % change to EVERY injury (First-Aid Kit, physios, Training Ground, Medical Center);
//  - `protect` lowers injuries to one body area (the `region` of js/injuries-data.js): 0.15 = 15% of them
//    are prevented. Several items stack multiplicatively, capped at PROTECT_CAP. Contact injuries
//    (bruises, fractures) can't be trained away, see INJ.NO_PREVENT in js/simulation.js;
//  - `equipBoost` (Gym) makes every `protect` value 25% stronger;
//  - `muscleHeal` (Pool) shortens new muscle and back injuries by 10%.
const PROTECT_CAP = 0.40;
const INJ_REGIONS = ['thigh', 'knee', 'ankle', 'hip-groin', 'lower-leg', 'foot', 'back', 'head', 'upper-body'];
const EQUIPMENT = [
    // Equipment, cheapest first. The four machines replaced the one Multifunctional Strength
    // Machine (saves that owned it were given the Leg Curl Machine).
    { id: 'resistance_bands', name: 'Resistance Bands', price: 250, dev: 0.5, injury: 0, rep: 0, expiresWeeks: 52, protect: { 'hip-groin': 0.10, ankle: 0.05 } },
    { id: 'dumbbells', name: 'Dumbbells', price: 1000, dev: 0.5, injury: 0, rep: 0, protect: { back: 0.05 } },
    { id: 'plyo_boxes', name: 'Plyo Boxes', price: 1000, dev: 0.5, injury: 0, rep: 0, protect: { ankle: 0.10, knee: 0.05 } },
    { id: 'kettlebells', name: 'Kettlebells', price: 2000, dev: 0.5, injury: 0, rep: 0, protect: { 'hip-groin': 0.05, back: 0.05 } },
    { id: 'treadmills', name: 'Treadmills', price: 2500, dev: 0.5, injury: 0, rep: 1, protect: { 'lower-leg': 0.10 } },
    { id: 'weight_bench', name: 'Weight Bench', price: 4000, dev: 0.5, injury: 0, rep: 0, protect: { 'upper-body': 0.15 } },
    { id: 'leg_curl', name: 'Leg Curl Machine', price: 10000, dev: 0.5, injury: 0, rep: 1, protect: { thigh: 0.15 } },
    { id: 'leg_extension', name: 'Leg Extension Machine', price: 10000, dev: 0.5, injury: 0, rep: 1, protect: { knee: 0.08, thigh: 0.05 } },
    { id: 'squat_rack', name: 'Squat Rack', price: 15000, dev: 0.5, injury: 0, rep: 1, protect: { knee: 0.10, thigh: 0.05 } },
    { id: 'functional_trainer', name: 'Functional Trainer', price: 20000, dev: 0.5, injury: 0, rep: 1, protect: { back: 0.10, 'hip-groin': 0.05 } },
    { id: 'first_aid', name: 'First-Aid Kit', price: 250, dev: 0, injury: -1, rep: 0, expiresWeeks: 52 },
    { id: 'gym', name: 'Gym', price: 2000000, weekly: 15000, dev: 2, injury: 0, rep: 2, facility: true, equipBoost: 0.25 },
    { id: 'pool', name: 'Swimming Pool', price: 4000000, weekly: 35000, dev: 2, injury: 0, rep: 2, facility: true, muscleHeal: 0.10 },
    { id: 'training_ground', name: 'Training Ground', price: 10000000, weekly: 80000, dev: 5, injury: 1, rep: 3, facility: true },
    { id: 'medical_center', name: 'Medical Center', price: 10000000, weekly: 120000, dev: 0, injury: -10, rep: 3, facility: true },
];
const STAFF = [
    // `yearly` is the consumable they keep stocked. It is no longer yearly in the calendar sense —
    // see facTick: it is replaced the moment it runs out, so employing staff makes the expiry moot.
    { id: 'physio', name: 'Physio', weekly: 2500, dev: 0, injury: -1, rep: 0, max: 5, yearly: 'first_aid', yearlyName: 'First-Aid Kit' },
    { id: 'trainer', name: 'Personal Trainer', weekly: 5000, dev: 1, injury: 0, rep: 1, max: 5, yearly: 'resistance_bands', yearlyName: 'Resistance Bands' },
];

Object.assign(Upgrades, {
    facState() { const a = GameState.agency; if (!a.facilities) a.facilities = { items: [], physios: 0, trainers: 0 }; return a.facilities; },
    equipById(id) { return EQUIPMENT.find(e => e.id === id); },
    // item names are translated (equip.<id>); the English name in EQUIPMENT is the fallback
    // offices, vehicles, properties and staff: translated as upg.name.<id>, English name as fallback
    itemName(item) { return item ? this._t('upg.name.' + item.id, null, item.name) : ''; },
    equipName(id) { const e = this.equipById(id); return this._t('equip.' + id, null, e ? e.name : id); },
    staffById(id) { return STAFF.find(s => s.id === id); },
    ownsEquip(id) { return this.facState().items.some(it => it.id === id); },
    ownedEquipment() { return this.facState().items.map(it => this.equipById(it.id)).filter(Boolean); },

    buyEquip(id) {
        const e = this.equipById(id); if (!e) return { ok: false, message: this._t('upg.err.unknownItem', null, 'Unknown item.') };
        const name = this.equipName(id);
        if (this.ownsEquip(id)) return { ok: false, message: this._t('upg.err.alreadyHave', { name }, 'You already have {name}.') };
        if (GameState.agency.balance < e.price) return { ok: false, message: this._t('upg.err.cantAffordItem', { name, price: UI.money(e.price) }, 'Not enough cash for {name} (€{price}).') };
        GameState.agency.balance -= e.price; GameState.addFinance('Upgrades', -e.price);
        this.facState().items.push({ id, expiresWeek: e.expiresWeeks ? GameState.absWeek() + e.expiresWeeks : null });
        GameState.addLog(this._t('upg.log.boughtItem', { name, price: UI.money(e.price) }, 'Bought {name} (€{price}).'), 'money');
        // translated fragments (they start with ", "), so the first separator is dropped
        const eff = (this.injuryEffects(e).map(t => ', ' + t).join('')
            + (e.dev ? this._t('upg.frag.dev', { n: e.dev }, ', +{n}% development') : '')
            + (e.rep ? this._t('upg.frag.rep', { n: e.rep }, ', +{n} rep limit') : '')
            + (e.expiresWeeks ? this._t('upg.frag.lasts', { w: e.expiresWeeks }, ', lasts {w} weeks') : '')).replace(/^,\s*/, '');
        return { ok: true, message: this._t('upg.ok.item', { name, effect: eff }, '{name} added. {effect}.') };
    },
    sellNoteEquip() {},

    hireStaff(id) {
        const s = this.staffById(id); if (!s) return { ok: false, message: this._t('upg.err.unknownRole', null, 'Unknown role.') };
        const st = this.facState(); const key = id === 'physio' ? 'physios' : 'trainers';
        if (st[key] >= s.max) return { ok: false, message: this._t('upg.err.staffMax', { max: s.max, name: this.itemName(s) }, '{name}: you already employ the maximum of {max}.') };
        st[key] += 1;
        // a freshly hired member brings their yearly consumable straight away
        if (s.yearly && !this.ownsEquip(s.yearly)) st.items.push({ id: s.yearly, expiresWeek: GameState.absWeek() + this.consumableWeeks(s.yearly) });
        GameState.addLog(this._t('upg.log.hiredStaff', { name: this.itemName(s), weekly: UI.money(s.weekly) }, 'Hired a {name} (€{weekly}/wk).'), 'money');
        // The three perks are optional, so each is its own fragment rather than one sentence with
        // holes in it — a language may order or punctuate them differently.
        const extras = (s.dev ? this._t('upg.frag.dev', { n: s.dev }, ', +{n}% development') : '')
            + this.injuryEffects(s).map(t => ', ' + t).join('')
            + (s.rep ? this._t('upg.frag.rep', { n: s.rep }, ', +{n} rep limit') : '');
        return { ok: true, message: this._t('upg.ok.staffHired', { name: this.itemName(s), weekly: UI.money(s.weekly), yearly: this.equipName(s.yearly), extras },
            '{name} hired — €{weekly}/wk. They restock {yearly} every year{extras}.') };
    },
    releaseStaff(id) {
        const st = this.facState(); const key = id === 'physio' ? 'physios' : 'trainers';
        if (st[key] <= 0) return { ok: false, message: this._t('upg.err.noneEmployed', null, 'None employed.') };
        const limBefore = this.repLimit();
        st[key] -= 1;
        // a trainer's +1 rep limit leaves with him, and so does the reputation he earned you: otherwise
        // you could hire one, grow past your cap, release him and keep the extra point
        const lost = limBefore - this.repLimit(), a = GameState.agency;
        if (lost > 0 && a && a.reputation > this.repLimit()) a.reputation = Math.max(this.repLimit(), a.reputation - lost);
        GameState.addLog(this._t('upg.log.releasedStaff', { name: this.itemName(this.staffById(id)) }, 'Released a {name}.'), 'info');
        return { ok: true, message: this._t('upg.ok.released', { name: this.itemName(this.staffById(id)) }, '{name} released.') };
    },
    staffCount(id) { const st = this.facState(); return id === 'physio' ? st.physios : st.trainers; },

    facDevBonus() { let d = 0; this.ownedEquipment().forEach(e => d += (e.dev || 0)); d += this.facState().trainers * 1; return d; },
    facInjuryBonus() { let i = 0; this.ownedEquipment().forEach(e => i += (e.injury || 0)); i += this.facState().physios * (-1); return i; },
    facRepBonus() { let r = 0; this.ownedEquipment().forEach(e => r += (e.rep || 0)); r += this.facState().trainers * 1; return r; },
    weeklyFacCost() { let c = 0; this.ownedEquipment().forEach(e => { if (e.facility) c += (e.weekly || 0); }); const st = this.facState(); c += st.physios * this.staffById('physio').weekly + st.trainers * this.staffById('trainer').weekly; return c; },
    devSpeedMult() { return 1 + this.facDevBonus() / 100; },
    injuryRiskMult() { return Math.max(0.1, Math.min(2, 1 + this.facInjuryBonus() / 100)); },

    // ---- body-part protection ----
    // How much of one body area's injuries your equipment prevents (0..PROTECT_CAP). withGym: as if you
    // owned the Gym already (the "With a Gym" preview on the equipment screen).
    regionProtection(region, withGym) {
        if (!region) return 0;
        const owned = this.ownedEquipment();
        let boost = 1 + owned.reduce((s, e) => s + (e.equipBoost || 0), 0);
        if (withGym && !this.ownsEquip('gym')) boost += (this.equipById('gym').equipBoost || 0);
        let keep = 1;
        owned.forEach(e => {
            const r = e.protect && e.protect[region];
            if (r) keep *= 1 - Math.min(0.95, r * boost);
        });
        return Math.min(PROTECT_CAP, 1 - keep);
    },
    // every protected body area, highest first: [{ region, pct (whole %), max }]
    protectionList(withGym) {
        return INJ_REGIONS.map(region => { const v = this.regionProtection(region, withGym); return { region, v, pct: Math.round(v * 100), max: v >= PROTECT_CAP - 1e-9 }; })
            .filter(x => x.pct > 0).sort((a, b) => b.v - a.v);
    },
    // Pool: the share by which new muscle and back injuries are shortened
    muscleHeal() { return this.ownedEquipment().reduce((s, e) => s + (e.muscleHeal || 0), 0); },
    regionName(region) { return this._t('inj.region.' + region, null, region); },
    // The injury effect of an item or a staff role, built from its data, so changing a number in
    // EQUIPMENT changes the card. Parts: [text], joined by the caller.
    injuryEffects(e) {
        const out = [], pc = n => Math.round(n * 100);
        if (e.protect) Object.keys(e.protect).forEach(r => out.push(this._t('upg.eff.region', { region: this.regionName(r), n: pc(e.protect[r]) }, '{region} injuries −{n}%')));
        if (e.equipBoost) out.push(this._t('upg.eff.equipBoost', { n: pc(e.equipBoost) }, 'All equipment protection +{n}%'));
        if (e.muscleHeal) out.push(this._t('upg.eff.muscleHeal', { n: pc(e.muscleHeal) }, 'Muscle & back injuries heal {n}% faster'));
        if (e.injury && e.id === 'physio') out.push(this._t('upg.eff.perPhysio', { n: Math.abs(e.injury) }, 'All injuries −{n}% per physio'));
        else if (e.injury) out.push(this._t('upg.eff.all', { n: (e.injury > 0 ? '+' : '−') + Math.abs(e.injury) }, 'All injuries {n}%'));
        return out;
    },

    consumableWeeks(id) { const e = this.equipById(id); return (e && e.expiresWeeks) || 52; },
    // Weeks left on an owned consumable, or null if it never expires. Old saves stored the season
    // it lapsed in rather than a week, so those are read back at the season boundary they meant.
    weeksLeft(id) {
        const it = this.facState().items.find(x => x.id === id);
        if (!it) return null;
        if (it.expiresWeek != null) return Math.max(0, it.expiresWeek - GameState.absWeek());
        if (it.expiresSeason != null) return Math.max(0, (it.expiresSeason - GameState.seasonStartYear) * 52 + (52 - GameState.week));
        return null;
    },
    _lapsed(it) {
        if (it.expiresWeek != null) return it.expiresWeek <= GameState.absWeek();
        if (it.expiresSeason != null) return it.expiresSeason < GameState.seasonStartYear;   // legacy save
        return false;
    },

    // Weekly upkeep. These run out 52 weeks after they were BOUGHT rather than at the next season
    // rollover — buying a kit in week 50 used to give you two weeks of it. Staff replace theirs the
    // moment it lapses, so while you employ a physio or a trainer the expiry never shows.
    facTick() {
        const st = this.facState();
        st.items = st.items.filter(it => !this._lapsed(it));
        const refresh = (cid) => {
            if (st.items.some(it => it.id === cid)) return;      // still in date
            st.items.push({ id: cid, expiresWeek: GameState.absWeek() + this.consumableWeeks(cid) });
        };
        if (st.physios > 0) refresh('first_aid');
        if (st.trainers > 0) refresh('resistance_bands');
    },
    // kept for the season rollover; the weekly tick does the work now
    facRollover() { this.facTick(); },
});

if (typeof window !== 'undefined') { window.Upgrades = Upgrades; }
