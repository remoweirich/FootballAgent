// ============================================================
//  Rivalries — which league games are a derby (engine data)
// ============================================================
// Read by Dialogue.onMatchPlayed: a client left out of one of these games takes it harder (the
// "benched" talk, MORALE.BIG_BENCH_CLUB.derby). Until December 2026 any two clubs of the same region
// counted, and the regions are broad, so a routine league game passed for a derby.
//
// Written with the internal club ids (js/clubs.js), never with display names. Two lists a country:
//   derby    the neighbours: clubs of one town, or of two towns that do not like each other
//   classic  the old rivals who are not neighbours
// A row of three or more means every pair in it. tests/test_playtest_2026_12_16.js checks that every id
// exists. A country without an entry (one the player created) falls back to the region test, see Rivalries.between.

const RIVALRIES = {
    Netherlands: {
        derby: [['feyenoord', 'sparta', 'excelsior'], ['twente', 'heracles'], ['groningen', 'heerenveen'], ['heerenveen', 'cambuur'],
            ['go-ahead', 'zwolle'], ['nec', 'vitesse'], ['vitesse', 'graafschap'], ['nac', 'willem-ii'], ['willem-ii', 'rkc'],
            ['roda', 'mvv', 'fortuna'], ['venlo', 'roda'], ['venlo', 'helmond'], ['eindhoven', 'helmond'], ['psv', 'eindhoven'],
            ['oss', 'den-bosch'], ['telstar', 'volendam'], ['den-haag', 'feyenoord'], ['spakenburg', 'ijsselmeervogels'],
            ['katwijk', 'quick-boys', 'rijnsburg'], ['urk', 'staphorst']],
        classic: [['ajax', 'psv', 'feyenoord'], ['ajax', 'den-haag'], ['ajax', 'utrecht']],
    },
    England: {
        derby: [['Arsenal', 'Tottenham', 'Chelsea', 'West Ham'], ['Chelsea', 'Fulham', 'QPR'], ['Fulham', 'Brentford', 'QPR'],
            ['West Ham', 'Millwall'], ['Millwall', 'Charlton', 'Crystal Palace'], ['Crystal Palace', 'Brighton'], ['Liverpool', 'Everton'],
            ['Manchester United', 'Manchester City'], ['Newcastle', 'Sunderland', 'Middlesbrough'],
            ['Aston Villa', 'Birmingham', 'West Bromwich', 'Wolves'], ['Aston Villa', 'Coventry'], ['Birmingham', 'Coventry'],
            ['Coventry', 'Leicester'], ['Nottingham Forest', 'Derby', 'Leicester'], ['Nottingham Forest', 'Notts County'],
            ['Notts County', 'Mansfield'], ['Mansfield', 'Chesterfield'], ['Norwich', 'Ipswich'], ['Southampton', 'Portsmouth'],
            ['Southampton', 'Bournemouth'], ['Sheffield United', 'Sheffield Wednesday', 'Barnsley', 'Rotherham'], ['Barnsley', 'Doncaster'],
            ['Rotherham', 'Doncaster'], ['Leeds', 'Bradford', 'Huddersfield'], ['Leeds', 'Sheffield United'], ['Leeds', 'Sheffield Wednesday'],
            ['Leeds', 'Hull'], ['Hull', 'Grimsby', 'Scunthorpe'], ['Lincoln', 'Grimsby'], ['Lincoln', 'Boston United'], ['Blackburn', 'Burnley'],
            ['Preston', 'Blackpool'], ['Blackpool', 'Fleetwood'], ['Bolton', 'Wigan'], ['Bolton', 'Blackburn'], ['Oldham', 'Rochdale'],
            ['Oldham', 'Stockport'], ['Stoke', 'Port Vale'], ['Port Vale', 'Crewe'], ['Cardiff', 'Swansea'], ['Cardiff', 'Newport'],
            ['Cardiff', 'Bristol City'], ['Bristol City', 'Bristol Rovers'], ['Swindon', 'Oxford'], ['Oxford', 'Reading'],
            ['Cheltenham', 'Forest Green'], ['Plymouth', 'Exeter'], ['Watford', 'Luton'], ['Cambridge', 'Peterborough'],
            ['Northampton', 'Peterborough'], ['Colchester', 'Southend'], ['MK Dons', 'Wimbledon'], ['Shrewsbury', 'Walsall'],
            ['Shrewsbury', 'Wrexham'], ['Barrow', 'Carlisle'], ['York', 'Harrogate'], ['Aldershot', 'Woking'], ['Solihull Moors', 'Tamworth']],
        classic: [['Liverpool', 'Manchester United'], ['Liverpool', 'Manchester City'], ['Manchester United', 'Leeds']],
    },
    Germany: {
        derby: [['Dortmund', 'Schalke'], ['Bochum', 'Schalke'], ['Bochum', 'Dortmund'], ['Essen', 'Schalke'], ['Essen', 'Duisburg', 'Oberhausen'],
            ['Bayern Munich', '1860'], ['1860', 'Unterhaching'], ['Bayern Munich', 'Nürnberg'], ['Nürnberg', 'Fürth'], ['Köln', 'Mönchengladbach'],
            ['Köln', 'Leverkusen'], ['Köln', 'Düsseldorf'], ['Mönchengladbach', 'Düsseldorf'], ['Viktoria Köln', 'Fortuna Köln'],
            ['Münster', 'Osnabrück'], ['Münster', 'Bielefeld'], ['Bielefeld', 'Paderborn'], ['Gütersloh', 'Wiedenbrück'], ['Gütersloh', 'Verl'],
            ['Hamburg', 'Bremen'], ['Hamburg', 'St. Pauli'], ['Kiel', 'VfB Lübeck'], ['Lübeck', 'VfB Lübeck'], ['Bremen', 'Bremer SV'],
            ['Hannover', 'Braunschweig'], ['Wolfsburg', 'Braunschweig'], ['Hannover', 'Wolfsburg'], ['Oldenburg', 'Osnabrück'],
            ['Oldenburg', 'Emden'], ['Oldenburg', 'Jeddeloh'], ['Meppen', 'Osnabrück'], ['Frankfurt', 'Offenbach'], ['Frankfurt', 'Darmstadt'],
            ['Frankfurt', 'Mainz 05'], ['Mainz 05', 'Kaiserslautern'], ['Kaiserslautern', 'Mannheim'], ['Kaiserslautern', 'Saarbrücken'],
            ['Saarbrücken', 'Homburg'], ['Elversberg', 'Saarbrücken'], ['Stuttgart', 'Karlsruhe'], ['Stuttgart', 'Stuttgarter Kickers'],
            ['Stuttgart', 'Freiburg'], ['Karlsruhe', 'Mannheim'], ['Ulm', 'Heidenheim'], ['Heidenheim', 'Aalen'], ['Union', 'Hertha'],
            ['Union', 'Dynamo Berlin'], ['Dresden', 'Aue'], ['Chemnitz', 'Aue', 'Zwickau'], ['Magdeburg', 'Halle'], ['Jena', 'Erfurt'],
            ['Lok Leipzig', 'Chemie Leipzig'], ['Cottbus', 'Dresden'], ['Cottbus', 'Babelsberg'], ['Regensburg', 'Ingolstadt'],
            ['Würzburger', 'Schweinfurt'], ['Memmingen', 'Illertissen']],
        classic: [['Bayern Munich', 'Dortmund'], ['Dynamo Berlin', 'Dresden'], ['Dresden', 'Rostock'], ['Dresden', 'Magdeburg'], ['Rostock', 'St. Pauli']],
    },
    Spain: {
        derby: [['Real Madrid', 'Atletico'], ['Barcelona', 'Espanyol'], ['Girona', 'Espanyol'], ['Sevilla', 'Betis'], ['Valencia', 'Levante'],
            ['Valencia', 'Villarreal'], ['Villarreal', 'Castellón'], ['Athletic Bilbao', 'Real Sociedad'], ['Athletic Bilbao', 'Alaves'],
            ['Athletic Bilbao', 'Osasuna'], ['Real Sociedad', 'Osasuna'], ['Real Sociedad', 'Alaves'], ['Eibar', 'Real Sociedad'], ['Eibar', 'Alaves'],
            ['Celta Vigo', 'Deportivo'], ['Oviedo', 'Gijón'], ['Las Palmas', 'Tenerife'], ['Getafe', 'Leganés'], ['Elche', 'Hércules'],
            ['Eldense', 'Hércules'], ['Real Murcia', 'Cartagena'], ['Malaga', 'Granada'], ['Malaga', 'Almeria'], ['Granada', 'Almeria'],
            ['Cádiz', 'Xerez'], ['Zaragoza', 'Huesca'], ['Valladolid', 'Burgos'], ['Burgos', 'Mirandés'], ['Leonesa', 'Ponferradina'],
            ['Salamanca', 'Unionistas'], ['Sabadell', 'Terrassa'], ['Europa', 'Sant Andreu'], ['Barakaldo', 'Sestao River', 'Arenas'],
            ['Mérida', 'Extremadura'], ['Ceuta', 'Algeciras']],
        classic: [['Real Madrid', 'Barcelona'], ['Zaragoza', 'Osasuna']],
    },
    Switzerland: {
        derby: [['FCZ', 'GCZ', 'Winterthur'], ['YB', 'Thun'], ['YB', 'FC Breitenrain'], ['Servette', 'Lausanne-Sport'], ['Servette', 'Etoile Carouge'],
            ['Etoile Carouge', 'CS Chênois'], ['Lausanne-Sport', 'Stade Lausanne'], ['Lausanne-Sport', 'Yverdon'], ['Sion', 'Lausanne-Sport'],
            ['FC Lugano', 'Bellinzona'], ['Bellinzona', 'FC Locarno'], ['Luzern', 'Kriens'], ['Basel', 'Aarau'], ['Aarau', 'FC Baden 1897'],
            ['Aarau', 'FC Wohlen'], ['Concordia BS', 'FC Black Stars'], ['Xamax', 'La Chaux-de-Fonds'], ['Xamax', 'Biel-Bienne'], ['FCSG', 'Vaduz'],
            ['FCSG', 'Wil'], ['FCSG', 'Brühl'], ['Vaduz', 'Eschen-Mauren'], ['Winterthur', 'Schaffhausen'], ['SC Cham', 'Zug 94']],
        classic: [['Basel', 'FCZ'], ['Basel', 'YB'], ['FCSG', 'FCZ'], ['Servette', 'Sion']],
    },
    Italy: {
        derby: [['Inter Milan', 'AC Milan'], ['Juventus', 'FC Torino'], ['AS Roma', 'Lazio'], ['Genua CFC', 'Sampdoria'], ['Atalanta', 'Union Brescia'],
            ['FC Bologna', 'Fiorentina'], ['FC Empoli', 'Fiorentina'], ['Pisa SC', 'Livorno'], ['Parma Calcio', 'Reggiana'], ['Reggiana', 'Modena FC'],
            ['US Sassuolo', 'Modena FC'], ['Carpi', 'Modena FC'], ['Hellas Verona', 'LR Vicenza'], ['Calcio Padova', 'LR Vicenza', 'Venezia FC'],
            ['Calcio Padova', 'AS Cittadella'], ['Udinese', 'Venezia FC'], ['Palermo', 'Catania'], ['Lecce', 'SSC Bari'], ['Napoli', 'US Salernitana'],
            ['Napoli', 'Avellino'], ['Avellino', 'US Salernitana'], ['Avellino', 'Benevento'], ['Juve Stabia', 'US Savoia'], ['US Salernitana', 'Cavese'],
            ['Catanzaro', 'Cosenza', 'FC Crotone'], ['Cesena', 'FC Bologna'], ['Cesena', 'Ravenna'], ['Cesena', 'Forli'], ['Como', 'Lecco'],
            ['Cremonese', 'Mantova'], ['Cremonese', 'Union Brescia'], ['Spezia Calcio', 'Carrarese'], ['Arezzo', 'AC Perugia'], ['AS Gubbio', 'AC Perugia'],
            ['Ascoli', 'US Sambenedettese'], ['Novara FC', 'Pro Vercelli'], ['Cagliari', 'SEF Torres 1903'], ['Picerno', 'Potenza']],
        classic: [['Inter Milan', 'Juventus'], ['AC Milan', 'Juventus'], ['Juventus', 'Napoli'], ['Juventus', 'Fiorentina'], ['AS Roma', 'Napoli']],
    },
    France: {
        derby: [['PSG', 'Paris FC'], ['Paris FC', 'Red Star FC'], ['Olympique Lyon', 'Saint-Étienne'], ['Lens', 'LOSC Lille'], ['LOSC Lille', 'FC Valenciennes'],
            ['Lens', 'FC Valenciennes'], ['US Boulogne', 'USL Dunkerque'], ['Marseille', 'OGC Nice'], ['OGC Nice', 'AS Monaco'], ['Girondins Bordeaux', 'FC Toulouse'],
            ['Stade Rennes', 'FC Nantes'], ['Stade Rennes', 'Stade Brest'], ['Stade Rennes', 'FC Lorient'], ['Stade Rennes', 'EA Guingamp'],
            ['FC Lorient', 'Stade Brest'], ['Stade Brest', 'EA Guingamp'], ['FC Nantes', 'Angers SCO'], ['Angers SCO', 'Le Mans FC'],
            ['Stade Lavallois', 'Le Mans FC'], ['FC Metz', 'AS Nancy'], ['FC Metz', 'RC Strasbourg'], ['RC Strasbourg', 'FC Mulhouse'],
            ['FC Mulhouse', 'SR Colmar'], ['Le Havre AC', 'SM Caen', 'FC Rouen'], ['FC Rouen', 'Quevilly-Rouen Métropole'], ['AJ Auxerre', 'Dijon FCO'],
            ['AJ Auxerre', 'Troyes'], ['Troyes', 'Stade Reims'], ['Montpellier HSC', 'Nîmes Olympique'], ['SC Bastia', 'AS Furiani-Agliani', 'FC Borgo'],
            ['Pau FC', 'Aviron Bayonnais'], ['FC Annecy', 'Thonon Évian'], ['SC Toulon', 'Hyères 83 FC']],
        classic: [['PSG', 'Marseille'], ['Olympique Lyon', 'Marseille'], ['Marseille', 'Girondins Bordeaux'], ['FC Nantes', 'Girondins Bordeaux']],
    },
    Portugal: {
        derby: [['benfica', 'sporting'], ['sc braga', 'V. Guimarães'], ['sc braga', 'famalicão'], ['sc braga', 'gil vicente'], ['moreirense FC', 'V. Guimarães'],
            ['vizela', 'V. Guimarães'], ['vizela', 'moreirense FC'], ['ad fafe', 'V. Guimarães'], ['cs marítimo', 'cd nacional'], ['ad camacha', 'ad machico'],
            ['rio ave', 'varzim'], ['viseu', 'cd tondela'], ['portimonense', 'farense'], ['farense', 'louletano'], ['os belenenses', 'Atlético CP'],
            ['académica coimbra', 'leiria'], ['fc arouca', 'feirense'], ['feirense', 'lusitânia lourosa'], ['Paços de Ferreira', 'penafiel'],
            ['leixões', 'leça fc'], ['porto', 'leixões'], ['trofense', 'tirsense']],
        classic: [['benfica', 'porto'], ['porto', 'sporting'], ['porto', 'V. Guimarães']],
    },
    Belgium: {
        derby: [['club brugge', 'cercle brugge'], ['club brugge', 'gent'], ['anderlecht', 'union sg'], ['antwerp', 'beerschot'], ['antwerp', 'mechelen'],
            ['mechelen', 'lierse'], ['mechelen', 'oh leuven'], ['tienen', 'oh leuven'], ['genk', 'sint-truiden'], ['genk', 'patro eisden'], ['genk', 'hasselt'],
            ['standard', 'rfc liège', 'seraing'], ['standard', 'charleroi'], ['charleroi', 'mons', 'la louvière'], ['mons', 'francs borains'],
            ['kortrijk', 'zulte waregem'], ['kortrijk', 'harelbeke'], ['kortrijk', 'roeselare'], ['beveren', 'lokeren'], ['gent', 'lokeren'],
            ['westerlo', 'heist'], ['lierse', 'lyra-lierse'], ['lommel', 'dessel'], ['cercle brugge', 'knokke'], ['union namur', 'meux'],
            ['verviers', 'eupen'], ['dender', 'ninove']],
        classic: [['club brugge', 'anderlecht'], ['anderlecht', 'standard'], ['club brugge', 'standard']],
    },
};

const Rivalries = {
    REP_GAP: 5,   // created countries: same region and no further apart than this in reputation
    _map: null,
    _key(a, b) { return String(a) < String(b) ? a + '|' + b : b + '|' + a; },
    _build() {
        const m = this._map = new Map();
        for (const c of Object.values(RIVALRIES)) for (const kind of ['classic', 'derby'])   // a derby wins if a pair is in both
            for (const row of c[kind] || []) for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length; j++) m.set(this._key(row[i], row[j]), kind);
        return m;
    },
    // 'derby', 'classic' or null for two club objects
    between(a, b) {
        if (!a || !b || a.id === b.id || a.country !== b.country) return null;
        const hit = (this._map || this._build()).get(this._key(a.id, b.id));
        if (hit) return hit;
        if (RIVALRIES[a.country]) return null;
        return a.region != null && a.region === b.region && Math.abs((a.reputation || 0) - (b.reputation || 0)) <= this.REP_GAP ? 'derby' : null;
    },
};

if (typeof module !== 'undefined' && module.exports) module.exports = { RIVALRIES, Rivalries };
