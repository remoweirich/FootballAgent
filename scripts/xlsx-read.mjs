// ============================================================
//  A minimal .xlsx reader for the records workbooks (scripts/parse-league-records-xlsx.mjs,
//  scripts/parse-intl-records-xlsx.mjs): no dependencies, values only. A formula's cached text is
//  skipped, so a workbook saved outside Excel (which drops the cache) still reads the same.
// ============================================================
import { inflateRawSync } from 'node:zlib';

export function readZip(buf) {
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
export function readSharedStrings(xml) {
    if (!xml) return [];
    const out = [];
    for (const si of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
        let s = '';
        for (const t of si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) s += t[1];
        out.push(decode(s));
    }
    return out;
}
export function readSheet(xml, shared) {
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
// one sheet of a workbook, found by its NAME (not its position): (col, row) -> trimmed text
export function sheetByName(buf, name) {
    const zip = readZip(buf);
    const shared = readSharedStrings(zip['xl/sharedStrings.xml'] ? zip['xl/sharedStrings.xml'].toString('utf8') : '');
    const wbXml = zip['xl/workbook.xml'].toString('utf8');
    const relsXml = zip['xl/_rels/workbook.xml.rels'].toString('utf8');
    const sheetTag = [...wbXml.matchAll(/<sheet [^>]*>/g)].map(x => x[0]).find(t => new RegExp(`name="${name}"`).test(t));
    if (!sheetTag) throw new Error(`no "${name}" sheet`);
    const rid = sheetTag.match(/r:id="([^"]+)"/)[1];
    // attribute order differs between writers (Excel: Id first; some libraries: Target first)
    const rel = [...relsXml.matchAll(/<Relationship [^>]*>/g)].map(x => x[0]).find(t => new RegExp(`\\bId="${rid}"`).test(t));
    if (!rel) throw new Error(`no relationship "${rid}" for sheet "${name}"`);
    const target = rel.match(/\bTarget="([^"]+)"/)[1].replace(/^\/?xl\//, '');
    const S = readSheet(zip['xl/' + target].toString('utf8'), shared);
    return (col, row) => S.get(col + row) || '';
}
// --pack: merge record holders into a local names pack ({id: name} JSON). Only the entries `owns(id)`
// claims are replaced (so the league and the international parser never wipe each other's), the
// rest of the pack is kept.
export function mergePack(file, holders, owns, readFileSync, writeFileSync) {
    let pack = {};
    try { pack = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { /* a new pack */ }
    Object.keys(pack).forEach(k => { if (owns(k)) delete pack[k]; });
    Object.assign(pack, holders);
    writeFileSync(file, JSON.stringify(pack));
}
