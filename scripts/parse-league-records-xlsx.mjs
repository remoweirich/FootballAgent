// ============================================================
//  league_records.xlsx  ->  js/league-records-data.js
//  The real-life records of each league, shown in its Achievements tab and broken by your clients.
//  Run after editing the workbook:  node scripts/parse-league-records-xlsx.mjs
//  Add the holders to a LOCAL names pack too:  node scripts/parse-league-records-xlsx.mjs --pack [file]
//  (default file: real-club-names.json, which is git-ignored and never ships)
//
//  Only the NUMBERS are shipped. The holders are real people and the game ships generic names on
//  purpose (AGENTS.md), so columns F/G (holders, notes) and L (sources) stay in the workbook. With
//  --pack, column F goes into the names pack as "record:<division>:<record>" entries, which the
//  in-game names import (Settings) shows next to each record.
//  The value is column E (real value), or column J (invented placeholder) when E is empty. Column K
//  is a formula over the same two, so the cached result is not needed and an edit outside Excel
//  (which drops the cache) still parses.
// ============================================================
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function readZip(buf) {
    let i = buf.length - 22;
    while (i >= 0 && buf.readUInt32LE(i) !== 0x06054b50) i--;
    if (i < 0) throw new Error('not a zip (no EOCD)');
    const count = buf.readUInt16LE(i + 10);
    let off = buf.readUInt32LE(i + 16);
    const files = {};
    for (let n = 0; n < count; n++) {
        if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error('bad central directory entry');
        const method = buf.readUInt16LE(off + 10);
        const csize = buf.readUInt32LE(off + 20);
        const nameLen = buf.readUInt16LE(off + 28), extraLen = buf.readUInt16LE(off + 30), cmtLen = buf.readUInt16LE(off + 32);
        const lho = buf.readUInt32LE(off + 42);
        const name = buf.toString('utf8', off + 46, off + 46 + nameLen);
        const lNameLen = buf.readUInt16LE(lho + 26), lExtraLen = buf.readUInt16LE(lho + 28);
        const start = lho + 30 + lNameLen + lExtraLen;
        const raw = buf.subarray(start, start + csize);
        files[name] = method === 0 ? raw : inflateRawSync(raw);
        off += 46 + nameLen + extraLen + cmtLen;
    }
    return files;
}
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = s => s
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENTITIES[e]);
function readSharedStrings(xml) {
    if (!xml) return [];
    const out = [];
    for (const si of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
        let s = '';
        for (const t of si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) s += t[1];
        out.push(decode(s));
    }
    return out;
}
function readSheet(xml, shared) {
    const cells = new Map();
    for (const m of xml.matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = m[2] || '', inner = m[3] || '';
        const type = (attrs.match(/\bt="([^"]+)"/) || [])[1];
        let val = '';
        if (type === 'inlineStr') {
            const is = inner.match(/<is>([\s\S]*?)<\/is>/);
            if (is) for (const t of is[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) val += t[1];
            val = decode(val);
        } else if (type === 's') {
            const v = inner.match(/<v>([\s\S]*?)<\/v>/);
            if (v) val = shared[+v[1]] || '';
        } else if (type === 'str') {
            val = '';   // a formula's cached text: never needed here
        } else {
            const v = inner.match(/<v>([\s\S]*?)<\/v>/);
            if (v) val = decode(v[1]);
        }
        val = val.trim();
        if (val !== '') cells.set(m[1], val);
    }
    return cells;
}

// the game's division ladders, read from the engine so the two can never drift apart
const leagueSrc = readFileSync(join(ROOT, 'js/league.js'), 'utf8');
const m = leagueSrc.match(/const COUNTRY_DIVS = (\{[^\n]*\});/);
if (!m) throw new Error('COUNTRY_DIVS not found in js/league.js');
const COUNTRY_DIVS = Function('return ' + m[1])();

// workbook record name -> record key
const TYPES = {
    'Appearances': 'apps', 'Goals': 'goals', 'Goals in a season': 'goalsSeason',
    'Assists': 'assists', 'Assists in a season': 'assistsSeason',
    'Clean sheets': 'cs', 'Clean sheets in a season': 'csSeason', 'Titles': 'titles',
};
const ORDER = Object.values(TYPES);

const zip = readZip(readFileSync(join(ROOT, 'league_records.xlsx')));
const shared = readSharedStrings(zip['xl/sharedStrings.xml'] ? zip['xl/sharedStrings.xml'].toString('utf8') : '');
// the "Records" sheet: find it by name, not by position
const wbXml = zip['xl/workbook.xml'].toString('utf8');
const relsXml = zip['xl/_rels/workbook.xml.rels'].toString('utf8');
const sheetTag = [...wbXml.matchAll(/<sheet [^>]*>/g)].map(x => x[0]).find(t => /name="Records"/.test(t));
if (!sheetTag) throw new Error('no "Records" sheet');
const rid = sheetTag.match(/r:id="([^"]+)"/)[1];
const target = relsXml.match(new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"`))[1].replace(/^\/?xl\//, '');
const S = readSheet(zip['xl/' + target].toString('utf8'), shared);
const at = (col, row) => S.get(col + row) || '';

const out = {}, warnings = [], placeholders = [], holders = {};
let rows = 0;
for (let r = 2; r <= 1000; r++) {
    const country = at('A', r);
    if (!country) continue;
    const tier = +at('B', r), rec = at('D', r);
    const ladder = COUNTRY_DIVS[country];
    if (!ladder) { warnings.push(`row ${r}: unknown country "${country}"`); continue; }
    const div = ladder[tier - 1];
    if (!div) { warnings.push(`row ${r}: ${country} has no tier ${tier}`); continue; }
    const key = TYPES[rec];
    if (!key) { warnings.push(`row ${r}: unknown record "${rec}"`); continue; }
    const real = at('E', r), ph = at('J', r);
    const v = Math.round(+(real !== '' ? real : ph));
    if (!(v > 0)) { warnings.push(`row ${r}: ${div} ${key} has no value`); continue; }
    if (real === '') placeholders.push(`${div}.${key} (row ${r}: ${country} tier ${tier}, ${rec}, placeholder ${v})`);
    else if (at('F', r)) holders[`record:${div}:${key}`] = at('F', r);
    (out[div] = out[div] || {})[key] = v;
    rows++;
}
// every division listed must have all eight records
Object.entries(out).forEach(([div, recs]) => {
    const missing = ORDER.filter(k => !(k in recs));
    if (missing.length) warnings.push(`${div}: missing ${missing.join(', ')}`);
});
// keep the ladder order (top flight first, country by country)
const sorted = {};
Object.values(COUNTRY_DIVS).flat().forEach(d => { if (out[d]) sorted[d] = Object.fromEntries(ORDER.filter(k => k in out[d]).map(k => [k, out[d][k]])); });

const js = `// GENERATED by scripts/parse-league-records-xlsx.mjs from league_records.xlsx. Do not edit by hand.
// Real-life league records (numbers only) that clients can break in a league's Achievements tab.
// Divisions: ${Object.keys(sorted).length}. Records per division: ${ORDER.length} (${ORDER.join(', ')}).
const LEAGUE_RECORDS_ORDER = ${JSON.stringify(ORDER)};
const LEAGUE_RECORDS_DATA = ${JSON.stringify(sorted, null, 0).replace(/\},"/g, '},\n  "').replace(/^\{/, '{\n  ').replace(/\}\}$/, '}\n}')};
if (typeof module !== 'undefined' && module.exports) module.exports = { LEAGUE_RECORDS_ORDER, LEAGUE_RECORDS_DATA };
`;
writeFileSync(join(ROOT, 'js/league-records-data.js'), js);
console.log(`js/league-records-data.js written: ${Object.keys(sorted).length} divisions, ${rows} records (${placeholders.length} invented placeholders), ${warnings.length} warning(s)`);
warnings.forEach(w => console.log('  WARN ' + w));
placeholders.forEach(p => console.log('  PLACEHOLDER ' + p));

// --pack [file]: merge the holders into a local names pack ({id: name} JSON). A placeholder row has no
// real holder, so it gets none. Existing "record:" entries are replaced, everything else is kept.
const pi = process.argv.indexOf('--pack');
if (pi >= 0) {
    const arg = process.argv[pi + 1];
    const file = arg && !arg.startsWith('--') ? arg : join(ROOT, 'real-club-names.json');
    let pack = {};
    try { pack = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { /* a new pack */ }
    Object.keys(pack).forEach(k => { if (k.startsWith('record:')) delete pack[k]; });
    Object.assign(pack, holders);
    writeFileSync(file, JSON.stringify(pack));
    console.log(`${file}: ${Object.keys(holders).length} record holders written`);
}
