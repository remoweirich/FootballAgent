// Build-time only. Parses dialogue_lines.xlsx -> js/dialogue-data.js.
// Zero runtime dependencies, same pattern as parse-live-sim-xlsx.mjs: the .xlsx (a zip of XML)
// is read with node:zlib, so a bare `node scripts/parse-dialogue-xlsx.mjs` rebuilds the data.
// Re-run this whenever the workbook is edited. The workbook is the source of truth for every
// dialogue line; see its "Read me" sheet for the column meanings.
//
// Unlike the live-sim parser this one maps sheet NAMES to files via xl/workbook.xml, because the
// user edits this workbook by hand and Excel/LibreOffice may renumber or reorder sheets on save.

import { readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// ----------------------------------------------------------------------------- zip + xlsx reader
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
    // non-greedy attrs so self-closing empty cells (<c r="D4" s="10"/>) don't swallow following cells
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
        } else {
            const v = inner.match(/<v>([\s\S]*?)<\/v>/);
            if (v) val = decode(v[1]);
        }
        val = val.trim();
        if (val !== '') cells.set(m[1], val);
    }
    return cells;
}

// sheet NAME -> worksheet xml path, via workbook.xml (r:id) + its rels
function sheetPaths(zip) {
    const wbXml = zip['xl/workbook.xml'].toString('utf8');
    const relsXml = zip['xl/_rels/workbook.xml.rels'].toString('utf8');
    // attribute order varies by writer (Excel, LibreOffice, openpyxl), so read attrs independently
    const rels = {};
    for (const m of relsXml.matchAll(/<Relationship\b([^>]*)\/>/g)) {
        const id = (m[1].match(/\bId="([^"]+)"/) || [])[1];
        const target = (m[1].match(/\bTarget="([^"]+)"/) || [])[1];
        if (id && target) rels[id] = target.replace(/^\/?(xl\/)?/, 'xl/');
    }
    const paths = {};
    for (const m of wbXml.matchAll(/<sheet\b([^>]*)\/>/g)) {
        const name = (m[1].match(/\bname="([^"]+)"/) || [])[1];
        const rid = (m[1].match(/\br:id="([^"]+)"/) || [])[1];
        if (name && rid && rels[rid]) paths[decode(name)] = rels[rid];
    }
    return paths;
}

const zip = readZip(readFileSync(join(ROOT, 'dialogue_lines.xlsx')));
const shared = readSharedStrings(zip['xl/sharedStrings.xml'] ? zip['xl/sharedStrings.xml'].toString('utf8') : '');
const paths = sheetPaths(zip);
const sheetByName = name => {
    if (!paths[name]) throw new Error(`workbook has no sheet named "${name}" (found: ${Object.keys(paths).join(', ')})`);
    return readSheet(zip[paths[name]].toString('utf8'), shared);
};
const at = (cells, col, row) => cells.get(col + row) || '';

// read a header-driven table: row 1 names the columns (so the workbook may gain or reorder columns),
// rows follow until the id column runs empty for 5 rows. `required` are the columns a sheet must have.
const colLetter = i => { let s = ''; for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const headerIssues = [];
function readTable(cells, required, sheet) {
    const head = {};
    for (let i = 0; i < 60; i++) { const h = at(cells, colLetter(i), 1); if (h && !(h in head)) head[h] = colLetter(i); }
    for (const k of required) if (!head[k]) headerIssues.push(`${sheet || 'sheet'}: missing column "${k}"`);
    const keys = Object.keys(head), idCol = head.id || 'A';
    const rows = [];
    let gaps = 0;
    for (let r = 2; r < 4000 && gaps < 5; r++) {
        const id = at(cells, idCol, r);
        if (!id) { gaps++; continue; }
        gaps = 0;
        const row = {};
        required.forEach(k => { row[k] = ''; });
        keys.forEach(k => { row[k] = at(cells, head[k], r); });
        rows.push(row);
    }
    return rows;
}

const PERSONALITIES = ['any', 'hothead', 'professional', 'showman', 'humble', 'homebody', 'adventurer', 'loyal', 'mercenary'];
const problems = [];
const POLES = PERSONALITIES.filter(k => k !== 'any');
// how a reply is tagged: the five reactions (Dialogue.REACTION) plus 'any'
const OUTCOMES = ['great', 'good', 'neutral', 'bad', 'awful', 'any'];
const BANDS = ['great', 'good', 'neutral', 'bad', 'awful'];
// Optional line conditions, the same on every line sheet (blank = always). Passed through as they
// are; Dialogue._condOk reads them when a line is picked.
const COND_COLS = ['round', 'after', 'needPole', 'needFact', 'bondMin', 'bondMax', 'moraleMin', 'moraleMax', 'lastOutcome'];
const FACTS = ['family', 'favclub', 'hobby', 'ambition'];
function condOf(r) {
    const out = {};
    const num = (k, lo, hi) => {
        if (r[k] === undefined || r[k] === '') return;
        const n = Number(r[k]);
        if (!Number.isInteger(n) || n < lo || n > hi) { problems.push(`${r.id}: ${k} "${r[k]}" must be a whole number from ${lo} to ${hi}`); return; }
        out[k] = n;
    };
    num('round', 1, 2); num('bondMin', 0, 100); num('bondMax', 0, 100); num('moraleMin', 0, 100); num('moraleMax', 0, 100);
    if (r.needPole) { if (!POLES.includes(r.needPole)) problems.push(`${r.id}: bad needPole "${r.needPole}"`); else out.needPole = r.needPole; }
    if (r.needFact) { if (!FACTS.includes(r.needFact)) problems.push(`${r.id}: bad needFact "${r.needFact}" (use ${FACTS.join(' / ')})`); else out.needFact = r.needFact; }
    // after = choice:band; lastOutcome = band or choice:band. 'good' covers good+great, 'bad' covers bad+awful.
    for (const k of ['after', 'lastOutcome']) {
        if (!r[k]) continue;
        const parts = String(r[k]).split(':'), band = parts[parts.length - 1];
        if (parts.length > 2 || !BANDS.includes(band) || (k === 'after' && parts.length !== 2) || (parts.length === 2 && !parts[0]))
            problems.push(`${r.id}: bad ${k} "${r[k]}" (use ${k === 'after' ? 'choice:outcome' : 'outcome or choice:outcome'}, outcome one of ${BANDS.join(' / ')})`);
        else out[k] = String(r[k]);
    }
    return out;
}
const seenIds = new Set();
const checkId = (id, where) => {
    if (seenIds.has(id)) problems.push(`duplicate id ${id} (${where})`);
    seenIds.add(id);
};

// ---- Complaint
// the four standing choices, then the proposals that unlock with what you know (Choices sheet)
const COMPLAINT_CHOICES = ['listen', 'promise', 'pushback', 'deflect', 'favclub', 'family', 'hobby', 'cover', 'numbers', 'straight', 'trust',
    'apologise', 'stand'];   // the second round (round = 2): see ROUND2 below
// A round-2 line is his answer in the second round of a talk: round = 2, choice = apologise or stand,
// after = the round-1 choice and reaction it follows (any:bad = whatever was said).
const ROUND2 = ['apologise', 'stand'];
const round2Check = (r, sheet) => {
    if (!ROUND2.includes(r.choice)) return;
    if (r.cond.round !== 2) problems.push(`${r.id}: a ${r.choice} line belongs to the second round (round = 2)`);
    if (!r.cond.after) problems.push(`${r.id}: a round-2 line needs "after" (the round-1 choice and reaction, e.g. pushback:bad or any:bad)`);
    if (r.choice === 'stand' && !['good', 'neutral', 'bad', 'great', 'awful', 'any'].includes(r.outcome)) problems.push(`${r.id}: a stand line needs an outcome`);
};
const comp = readTable(sheetByName('Complaint'), ['id', 'beat', 'dim', 'stage', 'choice', 'outcome', 'personality', 'text'], 'Complaint');
comp.forEach(r => {
    checkId(r.id, 'Complaint');
    if (!['open', 'reply'].includes(r.beat)) problems.push(`${r.id}: bad beat "${r.beat}"`);
    if (r.beat === 'open' && !['time', 'club', 'wage', 'agent', 'any'].includes(r.dim)) problems.push(`${r.id}: bad dim "${r.dim}"`);
    if (r.beat === 'open' && !['1', '2', 'any'].includes(String(r.stage))) problems.push(`${r.id}: bad stage "${r.stage}"`);
    if (r.beat === 'reply' && !COMPLAINT_CHOICES.includes(r.choice)) problems.push(`${r.id}: bad choice "${r.choice}"`);
    r.cond = condOf(r);
    if (r.beat === 'reply' && !OUTCOMES.includes(r.outcome) && !(r.choice === 'apologise' && !r.outcome)) problems.push(`${r.id}: bad outcome "${r.outcome}"`);
    if (r.beat === 'reply') round2Check(r, 'Complaint');
    if (!PERSONALITIES.includes(r.personality)) problems.push(`${r.id}: bad personality "${r.personality}"`);
    if (!r.text) problems.push(`${r.id}: empty text`);
});
// every (dim x stage) needs at least one 'any' opening; every (choice x outcome) at least one 'any' reply
for (const dim of ['time', 'club', 'wage', 'agent'])
    for (const stage of ['1', '2'])
        if (!comp.some(r => r.beat === 'open' && (r.dim === dim || r.dim === 'any') && (String(r.stage) === stage || r.stage === 'any') && r.personality === 'any' && !Object.keys(r.cond).length))
            problems.push(`no 'any' opening line for dim=${dim} stage=${stage}`);
for (const [choice, outcome] of [['listen', 'good'], ['promise', 'good'], ['pushback', 'good'], ['pushback', 'bad'], ['deflect', 'bad']])
    if (!comp.some(r => r.beat === 'reply' && r.choice === choice && (r.outcome === outcome || r.outcome === 'any') && r.personality === 'any'))
        problems.push(`no 'any' reply line for choice=${choice} outcome=${outcome}`);

// ---- Gifts
const gifts = readTable(sheetByName('Gifts'), ['id', 'beat', 'tier', 'mood', 'choice', 'personality', 'text'], 'Gifts');
gifts.forEach(r => {
    checkId(r.id, 'Gifts');
    if (!['react', 'close'].includes(r.beat)) problems.push(`${r.id}: bad beat "${r.beat}"`);
    if (r.beat === 'react' && !['small', 'medium', 'large', 'any'].includes(r.tier)) problems.push(`${r.id}: bad tier "${r.tier}"`);
    if (r.beat === 'react' && !['fresh', 'diminished', 'any'].includes(r.mood)) problems.push(`${r.id}: bad mood "${r.mood}"`);
    if (r.beat === 'close' && !['praise', 'modest'].includes(r.choice)) problems.push(`${r.id}: bad choice "${r.choice}"`);
    if (!PERSONALITIES.includes(r.personality)) problems.push(`${r.id}: bad personality "${r.personality}"`);
    if (!r.text) problems.push(`${r.id}: empty text`);
    r.cond = condOf(r);
});
for (const tier of ['small', 'medium', 'large'])
    if (!gifts.some(r => r.beat === 'react' && (r.tier === tier || r.tier === 'any') && (r.mood === 'fresh' || r.mood === 'any') && r.personality === 'any'))
        problems.push(`no 'any' fresh react line for tier=${tier}`);
if (!gifts.some(r => r.beat === 'react' && (r.mood === 'diminished' || r.mood === 'any') && r.personality === 'any'))
    problems.push(`no 'any' diminished react line`);
for (const choice of ['praise', 'modest'])
    if (!gifts.some(r => r.beat === 'close' && r.choice === choice && r.personality === 'any'))
        problems.push(`no 'any' close line for choice=${choice}`);

// ---- Final (Phase 2: pre-match word, post-win party, post-loss consolation)
const FINAL_BEATS = ['pre-open', 'pre-reply', 'win-open', 'win-reply', 'loss-open', 'loss-reply', 'titlemiss-open'];
const FINAL_CHOICE = { 'pre-reply': ['calm', 'fireup', 'bonus'], 'win-reply': ['toast', 'quiet', 'tab'], 'loss-reply': ['sit', 'space', 'speech'] };
// proposals that unlock with what you know (they need no reply for every outcome: see the Choices sheet)
const FINAL_EXTRA = { 'loss-reply': ['hobby', 'apologise', 'stand'], 'win-reply': ['apologise', 'stand'] };
const finals = readTable(sheetByName('Final'), ['id', 'beat', 'choice', 'outcome', 'personality', 'text'], 'Final');
finals.forEach(r => {
    checkId(r.id, 'Final');
    if (!FINAL_BEATS.includes(r.beat)) problems.push(`${r.id}: bad beat "${r.beat}"`);
    if (FINAL_CHOICE[r.beat] && !FINAL_CHOICE[r.beat].concat(FINAL_EXTRA[r.beat] || []).includes(r.choice)) problems.push(`${r.id}: bad choice "${r.choice}" for ${r.beat}`);
    r.cond = condOf(r);
    if (r.beat.endsWith('-reply') && !OUTCOMES.includes(r.outcome) && !(r.choice === 'apologise' && !r.outcome)) problems.push(`${r.id}: bad outcome "${r.outcome}"`);
    if (r.beat.endsWith('-reply')) round2Check(r, 'Final');
    if (!PERSONALITIES.includes(r.personality)) problems.push(`${r.id}: bad personality "${r.personality}"`);
    if (!r.text) problems.push(`${r.id}: empty text`);
});
for (const beat of ['pre-open', 'win-open', 'loss-open'])
    if (!finals.some(r => r.beat === beat && r.personality === 'any'))
        problems.push(`no 'any' line for Final beat=${beat}`);
for (const [beat, keys] of Object.entries(FINAL_CHOICE))
    for (const choice of keys)
        for (const outcome of (choice === 'bonus' || choice === 'tab' ? ['good'] : ['good', 'bad']))
            if (!finals.some(r => r.beat === beat && r.choice === choice && (r.outcome === outcome || r.outcome === 'any') && r.personality === 'any'))
                problems.push(`no 'any' reply for Final ${beat} ${choice}/${outcome}`);

// ---- Farewell (Phase 2: retirement scene, opener keyed by bond tier)
const TIERS = ['business', 'trusted', 'confidant', 'family', 'any'];
const farewell = readTable(sheetByName('Farewell'), ['id', 'beat', 'tier', 'choice', 'personality', 'text'], 'Farewell');
farewell.forEach(r => {
    checkId(r.id, 'Farewell');
    if (!['open', 'reply'].includes(r.beat)) problems.push(`${r.id}: bad beat "${r.beat}"`);
    if (!TIERS.includes(r.tier)) problems.push(`${r.id}: bad tier "${r.tier}"`);
    if (r.beat === 'reply' && !['career', 'personal'].includes(r.choice)) problems.push(`${r.id}: bad choice "${r.choice}"`);
    if (!PERSONALITIES.includes(r.personality)) problems.push(`${r.id}: bad personality "${r.personality}"`);
    if (!r.text) problems.push(`${r.id}: empty text`);
    r.cond = condOf(r);
});
for (const tier of ['business', 'trusted', 'confidant', 'family'])
    if (!farewell.some(r => r.beat === 'open' && (r.tier === tier || r.tier === 'any') && r.personality === 'any'))
        problems.push(`no 'any' Farewell opener for tier=${tier}`);
for (const choice of ['career', 'personal'])
    if (!farewell.some(r => r.beat === 'reply' && r.choice === choice && r.personality === 'any'))
        problems.push(`no 'any' Farewell reply for choice=${choice}`);

// ---- Checkin (Phase 3: small talk that discovers facts)
const CK_QS = ['q-life', 'q-club', 'q-ambition', 'q-room', 'q-none'];
const CK_EXTRA = ['favclub'];   // a proposal that unlocks with what you know (Choices sheet)
const CK_VARIANTS = ['single', 'partner', 'kids', 'hobby', 'nothing', 'any'];
const checkin = readTable(sheetByName('Checkin'), ['id', 'beat', 'choice', 'variant', 'personality', 'text'], 'Checkin');
checkin.forEach(r => {
    checkId(r.id, 'Checkin');
    if (!['open', 'reply'].includes(r.beat)) problems.push(`${r.id}: bad beat "${r.beat}"`);
    if (r.beat === 'reply' && !CK_QS.concat(CK_EXTRA).includes(r.choice)) problems.push(`${r.id}: bad choice "${r.choice}"`);
    if (r.beat === 'reply' && !CK_VARIANTS.includes(r.variant || 'any')) problems.push(`${r.id}: bad variant "${r.variant}"`);
    if (r.outcome && !OUTCOMES.includes(r.outcome)) problems.push(`${r.id}: bad outcome "${r.outcome}"`);
    if (!PERSONALITIES.includes(r.personality)) problems.push(`${r.id}: bad personality "${r.personality}"`);
    if (!r.text) problems.push(`${r.id}: empty text`);
    r.cond = condOf(r);
    // what he says about the dressing room has to match how he feels about his club: every such line
    // carries the club-morale range it may be said in (this used to be a table in the code)
    if (r.beat === 'reply' && r.choice === 'q-room' && (r.cond.moraleMin === undefined || r.cond.moraleMax === undefined))
        problems.push(`${r.id}: a dressing-room line (q-room) needs both moraleMin and moraleMax`);
});
if (!checkin.some(r => r.beat === 'reply' && r.choice === 'q-room' && r.cond.moraleMin === 0 && r.cond.moraleMax === 100))
    problems.push(`Checkin: no dressing-room line (q-room) that fits every mood (moraleMin 0, moraleMax 100)`);
if (!checkin.some(r => r.beat === 'open' && r.personality === 'any')) problems.push(`no 'any' Checkin opener`);
for (const q of CK_QS)
    if (!checkin.some(r => r.beat === 'reply' && r.choice === q && r.personality === 'any'))
        problems.push(`no 'any' Checkin reply for ${q}`);
for (const v of ['single', 'partner', 'kids', 'hobby', 'nothing'])
    if (!checkin.some(r => r.beat === 'reply' && r.choice === 'q-life' && (r.variant === v || r.variant === 'any') && r.personality === 'any'))
        problems.push(`no 'any' q-life reply for variant=${v}`);

// ---- Moments (Phase 3: career-moment scenes)
const MOMENT_KINDS = ['debut', 'firstgoal', 'hattrick', 'milestone', 'procontract', 'transfer', 'dreammove', 'ambition', 'injury', 'injuryagain', 'comeback', 'playson', 'intlcallup', 'intldebut', 'intlfirstgoal', 'firsttrophy', 'firsttrophygrp', 'intltrophy', 'intltrophygrp', 'thanks', 'invite', 'parting', 'partingother', 'freeagent', 'freeagentglad',
    'reqcover', 'reqmoney',   // he asks YOU for something (Dialogue.REQUESTS)
    'homesick', 'itchy', 'contractyear', 'benched', 'bustup', 'spotlight', 'callup', 'snub', 'rival',   // the talks of phase 4 (TALKS below)
    'housewarming', 'birthday30', 'charity', 'camp', 'restaurant', 'business', 'postcard', 'coaching',   // the summer calendar (Dialogue.SUMMER)
    'any'];
// the summer invitations answer attend / gift / decline like 'invite' (Dialogue.INVITE_KINDS)
const SUMMER_INVITES = ['housewarming', 'birthday30', 'charity', 'camp', 'restaurant', 'business'];
// The eight new talks (callup and snub are one talk). Each is a Moments kind with its own choices.
//   slots  the {slots} its lines may use        only   the pole every client in it has (so the
//   group  talks counted together for coverage         opposite pole never needs lines)
const TALKS = {
    homesick: { choices: ['family', 'language', 'time', 'home'] },
    itchy: { choices: ['move', 'soon', 'stay', 'role'] },   // soon: a move before the next window closes (Dec 2026)
    contractyear: { choices: ['reassure', 'market', 'renew'] },
    benched: { choices: ['sympathise', 'blame', 'earn'], slots: ['opponent'] },
    bustup: { choices: ['calm', 'back', 'apologise'], only: 'hothead' },
    spotlight: { choices: ['push', 'lowkey'] },
    callup: { choices: ['show', 'honour', 'chance'], slots: ['nation'], group: 'callup / snub' },
    snub: { choices: ['lobby', 'club', 'loss'], slots: ['nation'], group: 'callup / snub' },
    rival: { choices: ['cut', 'remind', 'bluff'], slots: ['rival'], only: 'mercenary' },
};
const MOMENT_CHOICES = ['praise', 'modest', 'there', 'flowers', 'cherish', 'banter', 'attend', 'gift', 'decline', 'wishwell', 'reconsider', 'reassure', 'honest', 'cover', 'agree']
    .concat(...Object.values(TALKS).map(t => t.choices));
const moments = readTable(sheetByName('Moments'), ['id', 'kind', 'beat', 'choice', 'personality', 'text'], 'Moments');
moments.forEach(r => {
    checkId(r.id, 'Moments');
    if (!MOMENT_KINDS.includes(r.kind)) problems.push(`${r.id}: bad kind "${r.kind}"`);
    if (!['open', 'reply'].includes(r.beat)) problems.push(`${r.id}: bad beat "${r.beat}"`);
    if (r.beat === 'reply' && !MOMENT_CHOICES.includes(r.choice)) problems.push(`${r.id}: bad choice "${r.choice}"`);
    if (r.outcome && !OUTCOMES.includes(r.outcome)) problems.push(`${r.id}: bad outcome "${r.outcome}"`);
    if (!PERSONALITIES.includes(r.personality)) problems.push(`${r.id}: bad personality "${r.personality}"`);
    if (!r.text) problems.push(`${r.id}: empty text`);
    r.cond = condOf(r);
});
for (const [kind, t] of Object.entries(TALKS)) {
    for (const choice of t.choices)
        if (!moments.some(r => r.kind === kind && r.beat === 'reply' && r.choice === choice))
            problems.push(`no ${kind} reply for ${choice}`);
    moments.filter(r => r.kind === kind && r.beat === 'reply').forEach(r => {
        if (!t.choices.includes(r.choice)) problems.push(`${r.id}: "${r.choice}" is not a choice of the ${kind} talk (${t.choices.join(' / ')})`);
        if (!r.outcome) problems.push(`${r.id}: a ${kind} reply needs an outcome`);
    });
}
// the rival talk ends one of two ways: every choice needs a line for staying (good) and for leaving (bad)
for (const choice of TALKS.rival.choices) for (const outcome of ['good', 'bad'])
    if (!moments.some(r => r.kind === 'rival' && r.beat === 'reply' && r.choice === choice && r.outcome === outcome))
        problems.push(`rival: no ${outcome === 'good' ? '"he stays" (good)' : '"he leaves" (bad)'} reply for ${choice}`);
for (const kind of ['reqcover', 'reqmoney'])
    for (const choice of ['agree', 'decline'])
        if (!moments.some(r => r.kind === kind && r.beat === 'reply' && r.choice === choice && r.personality === 'any'))
            problems.push(`no 'any' ${kind} reply for ${choice}`);
for (const kind of MOMENT_KINDS.filter(k => k !== 'any'))
    if (!moments.some(r => r.kind === kind && r.beat === 'open' && r.personality === 'any'))
        problems.push(`no 'any' Moments opener for kind=${kind}`);
for (const choice of ['praise', 'modest'])
    if (!moments.some(r => r.beat === 'reply' && r.choice === choice && (r.kind === 'any') && r.personality === 'any'))
        problems.push(`no shared 'any' Moments reply for ${choice}`);
for (const choice of ['there', 'flowers'])
    if (!moments.some(r => r.kind === 'injury' && r.beat === 'reply' && r.choice === choice && r.personality === 'any'))
        problems.push(`no 'any' injury reply for ${choice}`);
for (const choice of ['cherish', 'banter'])
    if (!moments.some(r => r.kind === 'thanks' && r.beat === 'reply' && r.choice === choice && r.personality === 'any'))
        problems.push(`no 'any' thanks reply for ${choice}`);
for (const choice of ['attend', 'gift', 'decline'])
    for (const kind of ['invite'].concat(SUMMER_INVITES))
        if (!moments.some(r => r.kind === kind && r.beat === 'reply' && r.choice === choice && r.personality === 'any'))
            problems.push(`no 'any' ${kind} reply for ${choice}`);
for (const choice of ['praise', 'modest'])
    for (const kind of ['comeback', 'playson', 'coaching'])
        if (!moments.some(r => r.kind === kind && r.beat === 'reply' && r.choice === choice && r.personality === 'any'))
            problems.push(`no 'any' ${kind} reply for ${choice}`);
for (const choice of ['cherish', 'banter'])
    if (!moments.some(r => r.kind === 'postcard' && r.beat === 'reply' && r.choice === choice && r.personality === 'any'))
        problems.push(`no 'any' postcard reply for ${choice}`);
// a client walking out (both kinds share the 'parting' replies) and a client whose club contract ran out
for (const [kind, choices] of [['parting', ['wishwell', 'reconsider']], ['freeagent', ['reassure', 'honest']], ['freeagentglad', ['reassure', 'honest']]])
    for (const choice of choices)
        if (!moments.some(r => r.kind === kind && r.beat === 'reply' && r.choice === choice && r.personality === 'any'))
            problems.push(`no 'any' ${kind} reply for ${choice}`);

// ---- Choices
const choices = readTable(sheetByName('Choices'), ['id', 'scene', 'choice', 'label', 'hint'], 'Choices');
// Each choice may carry a fit per personality pole (-2..+2, blank = 0): how well those words suit that
// kind of man. The engine scores a choice as fit[primary] * 2 + fit[secondary] (Dialogue.fitScore).
const fitOf = r => {
    const fit = {};
    for (const pole of POLES) {
        const raw = r[pole]; if (raw === undefined || raw === '') continue;
        const n = Number(raw);
        if (!Number.isInteger(n) || n < -2 || n > 2) { problems.push(`${r.id}: fit "${raw}" for ${pole} must be a whole number from -2 to 2`); continue; }
        if (n) fit[pole] = n;
    }
    return fit;
};
choices.forEach(r => {
    checkId(r.id, 'Choices');
    if (!r.label) problems.push(`${r.id}: empty label`);
    r.fit = fitOf(r);
    // when the choice appears at all, what it costs, and a score every client gets (the "all" column)
    r.unlock = {};
    if (r.needPole) { if (!POLES.includes(r.needPole)) problems.push(`${r.id}: bad needPole "${r.needPole}"`); else r.unlock.needPole = r.needPole; }
    if (r.needFact) { if (!FACTS.includes(r.needFact)) problems.push(`${r.id}: bad needFact "${r.needFact}"`); else r.unlock.needFact = r.needFact; }
    if (r.bondMin !== undefined && r.bondMin !== '') { const n = Number(r.bondMin); if (!Number.isInteger(n) || n < 0 || n > 100) problems.push(`${r.id}: bad bondMin "${r.bondMin}"`); else r.unlock.bondMin = n; }
    if (r.cost) { if (!['small', 'visit', 'course'].includes(r.cost)) problems.push(`${r.id}: bad cost "${r.cost}" (use small, visit or course)`); else r.unlock.cost = r.cost; }
    if (r.all !== undefined && r.all !== '') { const n = Number(r.all); if (!Number.isInteger(n) || n < -2 || n > 2) problems.push(`${r.id}: bad all "${r.all}"`); else if (n) r.unlock.all = n; }
});
for (const [scene, choice] of [
    ['complaint', 'listen'], ['complaint', 'promise'], ['complaint', 'pushback'], ['complaint', 'deflect'],
    ['gift', 'praise'], ['gift', 'modest'],
    ['prematch', 'calm'], ['prematch', 'fireup'], ['prematch', 'bonus'],
    ['postwin', 'toast'], ['postwin', 'quiet'], ['postwin', 'tab'],
    ['postloss', 'sit'], ['postloss', 'space'], ['postloss', 'speech'],
    ['farewell', 'career'], ['farewell', 'personal'],
    ['checkin', 'q-life'], ['checkin', 'q-club'], ['checkin', 'q-ambition'], ['checkin', 'q-room'], ['checkin', 'q-none'],
    ['moment', 'praise'], ['moment', 'modest'], ['injury', 'there'], ['injury', 'flowers'],
    ['thanks', 'cherish'], ['thanks', 'banter'], ['invite', 'attend'], ['invite', 'gift'], ['invite', 'decline'],
    ['comeback', 'praise'], ['comeback', 'modest'], ['playson', 'praise'], ['playson', 'modest'],
    ['postcard', 'cherish'], ['postcard', 'banter'], ['coaching', 'praise'], ['coaching', 'modest'],
    ['parting', 'wishwell'], ['parting', 'reconsider'], ['freeagent', 'reassure'], ['freeagent', 'honest'],
    ['complaint', 'favclub'], ['checkin', 'favclub'], ['complaint', 'family'], ['complaint', 'hobby'], ['postloss', 'hobby'],
    ['complaint', 'cover'], ['moment', 'cover'], ['complaint', 'numbers'], ['complaint', 'straight'], ['complaint', 'trust'],
    ['reqcover', 'agree'], ['reqcover', 'decline'], ['reqmoney', 'agree'], ['reqmoney', 'decline'],
    ['opinion', 'agree'], ['opinion', 'persuade'], ['opinion', 'overrule'],
    ['round2', 'apologise'], ['round2', 'stand']]
    .concat(...Object.entries(TALKS).map(([kind, t]) => t.choices.map(c => [kind, c]))))
    if (!choices.some(r => r.scene === scene && r.choice === choice))
        problems.push(`missing Choices row for ${scene}/${choice}`);

// ---- Say (what YOU say when you tap a choice; one or more variants each)
const say = readTable(sheetByName('Say'), ['id', 'scene', 'choice', 'variant', 'tone', 'text'], 'Say');
const sayKeys = {};
say.forEach(r => {
    checkId(r.id, 'Say');
    if (!r.scene || !r.choice) problems.push(`${r.id}: Say needs a scene and a choice`);
    r.variant = Number(r.variant);
    if (!Number.isInteger(r.variant) || r.variant < 1) problems.push(`${r.id}: variant must be a whole number from 1`);
    if (!['', 'formal', 'friendly'].includes(r.tone || '')) problems.push(`${r.id}: bad tone "${r.tone}" (use formal, friendly or leave blank)`);
    if (!r.text) problems.push(`${r.id}: empty text`);
    const k = r.scene + ':' + r.choice;
    (sayKeys[k] = sayKeys[k] || []).push(r.variant);
});
for (const [k, vs] of Object.entries(sayKeys)) {
    if (!vs.includes(1)) problems.push(`Say: ${k} has no variant 1 (the default line, and the one the translations follow)`);
    if (new Set(vs).size !== vs.length) problems.push(`Say: ${k} repeats a variant number`);
}
// every button needs something to say (the promise and bonus sub-choices are built in the interface)
for (const r of choices) if (!sayKeys[r.scene + ':' + r.choice]) problems.push(`Say: no line for ${r.scene}/${r.choice}`);
for (const k of ['promise:move', 'promise:newContract', 'promise:playingTime', 'promise:renegotiateRep', 'bonus:small', 'bonus:medium', 'bonus:large'])
    if (!sayKeys[k]) problems.push(`Say: no line for ${k}`);

// ---- Opinion ("Ask his opinion" on a transfer offer)
const OP_TONES = ['keen', 'open', 'reluctant', 'any'];
const OP_REASONS = ['step', 'down', 'dream', 'pay', 'paycut', 'games', 'bench', 'abroad', 'adventure', 'out', 'leave', 'any'];
const OP_CHOICES = ['agree', 'persuade', 'overrule'];
const opinion = readTable(sheetByName('Opinion'), ['id', 'beat', 'tone', 'reason', 'choice', 'outcome', 'personality', 'text'], 'Opinion');
opinion.forEach(r => {
    checkId(r.id, 'Opinion');
    if (!['open', 'reply'].includes(r.beat)) problems.push(`${r.id}: bad beat "${r.beat}"`);
    if (r.beat === 'open' && !OP_TONES.includes(r.tone)) problems.push(`${r.id}: bad tone "${r.tone}"`);
    if (r.beat === 'open' && !OP_REASONS.includes(r.reason)) problems.push(`${r.id}: bad reason "${r.reason}"`);
    if (r.beat === 'reply' && !OP_CHOICES.includes(r.choice)) problems.push(`${r.id}: bad choice "${r.choice}"`);
    if (r.beat === 'reply' && !OUTCOMES.includes(r.outcome)) problems.push(`${r.id}: bad outcome "${r.outcome}"`);
    if (!PERSONALITIES.includes(r.personality)) problems.push(`${r.id}: bad personality "${r.personality}"`);
    if (!r.text) problems.push(`${r.id}: empty text`);
    r.cond = condOf(r);
});
for (const tone of ['keen', 'open', 'reluctant'])
    if (!opinion.some(r => r.beat === 'open' && r.tone === tone && r.reason === 'any' && r.personality === 'any'))
        problems.push(`no 'any' Opinion opener for tone=${tone}`);
for (const choice of OP_CHOICES)
    if (!opinion.some(r => r.beat === 'reply' && r.choice === choice && r.personality === 'any'))
        problems.push(`no 'any' Opinion reply for ${choice}`);

problems.unshift(...headerIssues);
if (problems.length) {
    console.error('dialogue workbook problems:');
    problems.forEach(p => console.error('  - ' + p));
    process.exit(1);
}

// a line's conditions ride along as plain fields, and only when the workbook sets them
const line = (base, r) => Object.assign(base, r.outcome && base.outcome === undefined ? { outcome: r.outcome } : {}, r.cond);
const data = {
    complaint: comp.map(r => line({ id: r.id, beat: r.beat, dim: r.dim, stage: String(r.stage), choice: r.choice, outcome: r.outcome, personality: r.personality, text: r.text }, r)),
    gifts: gifts.map(r => line({ id: r.id, beat: r.beat, tier: r.tier, mood: r.mood, choice: r.choice, personality: r.personality, text: r.text }, r)),
    final: finals.map(r => line({ id: r.id, beat: r.beat, choice: r.choice, outcome: r.outcome, personality: r.personality, text: r.text }, r)),
    farewell: farewell.map(r => line({ id: r.id, beat: r.beat, tier: r.tier, choice: r.choice, personality: r.personality, text: r.text }, r)),
    checkin: checkin.map(r => line({ id: r.id, beat: r.beat, choice: r.choice, variant: r.variant || 'any', personality: r.personality, text: r.text }, r)),
    moments: moments.map(r => line({ id: r.id, kind: r.kind, beat: r.beat, choice: r.choice, personality: r.personality, text: r.text }, r)),
    opinion: opinion.map(r => line({ id: r.id, beat: r.beat, tone: r.tone, reason: r.reason, choice: r.choice, outcome: r.outcome, personality: r.personality, text: r.text }, r)),
    choices: choices.map(r => ({ id: r.id, scene: r.scene, choice: r.choice, label: r.label, hint: r.hint || '', ...(Object.keys(r.fit).length ? { fit: r.fit } : {}), ...r.unlock })),
    say: say.map(r => ({ id: r.id, scene: r.scene, choice: r.choice, variant: r.variant, ...(r.tone ? { tone: r.tone } : {}), text: r.text })),
    // the talks of phase 4, for the engine's choice lists and the coverage check
    talkKinds: Object.keys(TALKS),
    talkChoices: Object.fromEntries(Object.entries(TALKS).map(([k, t]) => [k, t.choices])),
    talkSlots: Object.fromEntries(Object.entries(TALKS).filter(([, t]) => t.slots).map(([k, t]) => [k, t.slots])),
    talkOnly: Object.fromEntries(Object.entries(TALKS).filter(([, t]) => t.only).map(([k, t]) => [k, t.only])),
    talkGroup: Object.fromEntries(Object.entries(TALKS).filter(([, t]) => t.group).map(([k, t]) => [k, t.group])),
};

const out = `// GENERATED by scripts/parse-dialogue-xlsx.mjs from dialogue_lines.xlsx. Do not edit by hand:
// edit the workbook, then re-run the parser. See the workbook's "Read me" sheet for the format.
const DIALOGUE_DATA = ${JSON.stringify(data, null, 1)};
if (typeof module !== 'undefined' && module.exports) module.exports = { DIALOGUE_DATA };
`;
writeFileSync(join(ROOT, 'js', 'dialogue-data.js'), out);
console.log(`js/dialogue-data.js written: ${data.complaint.length} complaint, ${data.gifts.length} gift, ${data.final.length} final, ${data.farewell.length} farewell, ${data.checkin.length} checkin, ${data.moments.length} moment, ${data.opinion.length} opinion lines, ${data.choices.length} choices, ${data.say.length} say lines`);
