// Scouts can be women or men (js/scouts.js draws from both), so every line that talks ABOUT a scout
// stays neutral: "their card", "assign them", never "his ability". The few scout-area lines that are
// about players or reports (finds, instant report) are allowed to say he/him.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';
let failed = false;
const check = (l, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + l + (x && !c ? '   ' + x : '')); if (!c) failed = true; };

const KEY = /^\s*'((?:scouting|scouts|sc|wt\.scout)\.[^']*)':\s*(.*)$/;
const lines = file => fs.readFileSync(root + file, 'utf8').split('\n').map(l => KEY.exec(l)).filter(Boolean).map(m => ({ key: m[1], text: m[2] }));
// lines in these areas that are about the PLAYER found, or the report, not the scout
const ABOUT_PLAYERS = new Set(['scouting.findsIntro', 'sc.instantDone']);

const PRONOUNS = {
    en: /\b(he|him|his|himself|He|His)\b/,
    de: /\b(er|ihn|ihm|sein|seine|seinen|seinem|seiner|Er|Sein|Seine)\b/,
    // Dutch "zijn" is also the verb ("er zijn geen clubs"), so only "zijn" + a noun counts as "his"
    nl: /\b(hij|hem|Hij)\b|\b[Zz]ijn (kaart|opdracht|beoordeling|rapporten|weeksalaris|ervaring|cijfer|minimumcontract|richtlijnen|vondsten)\b/,
};
for (const [lang, re] of Object.entries(PRONOUNS)) {
    const bad = [...lines('ui/js/i18n-' + lang + '.js'), ...lines('js/i18n-' + lang + '.js')]
        .filter(l => !ABOUT_PLAYERS.has(l.key) && re.test(l.text));
    check(`${lang}: no scout line genders the scout`, !bad.length, bad.map(b => b.key).join(', '));
}

// Romance languages agree a past participle with the person: the released / hired messages must not
// read as masculine for a woman scout
const ROMANCE = { fr: /\b(libéré|engagé)\b/, es: /\b(despedido|contratado)\b/, it: /\b(licenziato|ingaggiato)\b/, pt: /\b(dispensado|contratado)\b/ };
for (const [lang, re] of Object.entries(ROMANCE)) {
    const bad = lines('js/i18n-' + lang + '.js').filter(l => /^scouts\.ok\.(released|releasedPaid|hired)$/.test(l.key) && re.test(l.text));
    check(`${lang}: hire and release messages are neutral`, !bad.length, bad.map(b => b.key).join(', '));
}

// the code's own English fallbacks too
const src = fs.readFileSync(root + 'js/scouts.js', 'utf8');
const fallbacks = [...src.matchAll(/_t\('scouts\.[^']+',[^)]*?,\s*(['"])(.*?)\1\)/g)].map(m => m[2]).filter(t => PRONOUNS.en.test(t));
check('js/scouts.js fallback messages are neutral', !fallbacks.length, fallbacks.join(' | '));

if (failed) { console.log('\nSome scout-gender checks FAILED.'); process.exit(1); }
console.log('\nAll scout-gender checks passed.');
