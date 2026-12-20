// Build-time check for the dialogue workbook (run after parse-dialogue-xlsx.mjs; also run by
// tests/test_dialogue_coverage.js). It reads js/dialogue-data.js and fails (exit 1) when:
//   1. a two-round scene or one of the new talk types that has personality lines lacks at least 2
//      opening lines for any pole (the older scenes are only reported as warnings);
//   2. a reaction a choice can produce has no reply line (a line tagged 'any', or without an outcome
//      column, counts for every reaction; the fallback order is Dialogue.REACTION's);
//   3. a round-2 `after` branch has fewer than 2 lines, or a round-2 choice has no any:bad fallback;
//   4. a line uses a {slot} its scene does not fill;
//   5. a line, spoken line or button added by the personality rework, or a dlg2. string, has an em dash.
// It prints a per-scene, per-pole table of line counts either way.
//
//   node scripts/check-dialogue-coverage.mjs          table + problems
//   node scripts/check-dialogue-coverage.mjs --quiet  problems only
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { DIALOGUE_DATA: D } = require(join(ROOT, 'js', 'dialogue-data.js'));
const quiet = process.argv.includes('--quiet');

const AXES = [['hothead', 'professional'], ['showman', 'humble'], ['homebody', 'adventurer'], ['loyal', 'mercenary']];
const POLES = AXES.flat();
const axisOf = p => AXES.findIndex(a => a.includes(p));
const BANDS = ['awful', 'bad', 'neutral', 'good', 'great'];
// the order his reply is looked for in, per reaction (keep in step with Dialogue.REACTION in js/dialogue.js)
const LINES = { great: ['great', 'good', 'any'], good: ['good', 'any'], neutral: ['neutral', 'any', 'good'], bad: ['bad', 'any'], awful: ['awful', 'bad', 'any'] };
const bandOf = s => s >= 2 ? 'great' : s === 1 ? 'good' : s === 0 ? 'neutral' : s === -1 ? 'bad' : 'awful';

const problems = [], warnings = [];

// ------------------------------------------------------------------ scenes
// Every scene: where its opening lines and its replies live. `strict` = the two-round scenes of
// phase 3 and the talk types of phase 4, which must have 2 openers per pole.
const MOMENT_KINDS = [...new Set(D.moments.map(r => r.kind))].filter(k => k !== 'any');
const TALK_KINDS = (D.talkKinds || []);                       // phase 4 talks (Moments kinds)
const SCENES = [
    { name: 'complaint', strict: true, opens: D.complaint.filter(r => r.beat === 'open'), all: D.complaint },
    { name: 'checkin', strict: true, opens: D.checkin.filter(r => r.beat === 'open'), all: D.checkin },
    { name: 'final: after the match', strict: true, opens: D.final.filter(r => ['win-open', 'loss-open', 'titlemiss-open'].includes(r.beat)), all: D.final.filter(r => !r.beat.startsWith('pre-')) },
    { name: 'final: dressing room', strict: false, opens: D.final.filter(r => r.beat === 'pre-open'), all: D.final.filter(r => r.beat.startsWith('pre-')) },
    { name: 'gifts', strict: false, opens: D.gifts.filter(r => r.beat === 'react'), all: D.gifts },
    { name: 'farewell', strict: false, opens: D.farewell.filter(r => r.beat === 'open'), all: D.farewell },
    { name: 'opinion', strict: false, opens: D.opinion.filter(r => r.beat === 'open'), all: D.opinion },
    ...MOMENT_KINDS.filter(k => !TALK_KINDS.includes(k)).map(k => ({ name: 'moment: ' + k, strict: false, opens: D.moments.filter(r => r.kind === k && r.beat === 'open'), all: D.moments.filter(r => r.kind === k) })),
    // the talks of phase 4: strict. Kinds that are one talk (callup / snub) are counted together, and a
    // talk only one pole ever gets (a hothead's bust-up, a mercenary's rival) needs no lines for its opposite
    ...[...new Set(TALK_KINDS.map(k => (D.talkGroup || {})[k] || k))].map(g => {
        const kinds = TALK_KINDS.filter(k => ((D.talkGroup || {})[k] || k) === g), only = (D.talkOnly || {})[kinds[0]];
        return { name: 'talk: ' + g, strict: true, kinds, skip: only ? AXES.find(a => a.includes(only)).filter(p => p !== only) : [],
            opens: D.moments.filter(r => kinds.includes(r.kind) && r.beat === 'open'), all: D.moments.filter(r => kinds.includes(r.kind)) };
    }),
];

// ------------------------------------------------------------------ 1. openers per pole
for (const sc of SCENES) {
    const withPole = sc.opens.some(r => r.personality !== 'any');
    if (!sc.opens.length) { problems.push(`${sc.name}: no opening line at all`); continue; }
    if (!sc.opens.some(r => r.personality === 'any' && !r.lastOutcome && !r.needPole && !r.needFact && r.bondMin == null && r.bondMax == null))
        problems.push(`${sc.name}: no plain 'any' opening line (one without conditions), so some clients would have nothing to say`);
    if (!withPole && !sc.strict) continue;
    const thin = POLES.filter(p => !(sc.skip || []).includes(p) && sc.opens.filter(r => r.personality === p).length < 2);
    // a talk made of several kinds: each kind still needs a plain opener and one line per pole
    for (const k of (sc.kinds && sc.kinds.length > 1 ? sc.kinds : [])) {
        const mine = sc.opens.filter(r => r.kind === k), none = POLES.filter(p => !mine.some(r => r.personality === p));
        if (!mine.some(r => r.personality === 'any')) problems.push(`talk ${k}: no plain 'any' opening line`);
        if (none.length) problems.push(`talk ${k}: no opening line for ${none.join(', ')}`);
    }
    if (thin.length) (sc.strict ? problems : warnings).push(`${sc.name}: fewer than 2 opening lines for ${thin.length === POLES.length ? 'every pole' : thin.join(', ')}`);
}

// ------------------------------------------------------------------ 2. every producible reaction has a reply
// the reactions a choice can produce, from its fit over every pair of poles (plus the rules in the code)
function bandsOf(row) {
    const fit = row.fit || {}, flat = row.all || 0, out = new Set();
    for (const a of POLES) for (const b of POLES) {
        if (axisOf(a) === axisOf(b)) continue;
        const s = (fit[a] || 0) * 2 + (fit[b] || 0) + flat;
        out.add(bandOf(s));
        if (row.choice === 'hobby' && flat) out.add(bandOf(s + 1));           // a day off lands harder in a slump
        if (row.scene === 'round2' && row.choice === 'stand') out.add(BANDS[Math.min(4, BANDS.indexOf(bandOf(s)) + 1)]);   // one better from bond 50
    }
    // a proposal that needs a pole revealed, or the answer to a request, is only ever given to a man who has that pole
    const must = row.needPole || REQUEST_POLE[row.scene] || (D.talkOnly || {})[row.scene];
    if (must) {
        out.clear();
        for (const b of POLES) { if (axisOf(b) === axisOf(must)) continue;
            out.add(bandOf((fit[must] || 0) * 2 + (fit[b] || 0) + flat)); out.add(bandOf((fit[b] || 0) * 2 + (fit[must] || 0) + flat)); }
    }
    return out;
}
const NO_REACTION = new Set(['complaint/promise', 'farewell/career', 'farewell/personal', 'checkin/q-life', 'checkin/q-club', 'checkin/q-ambition', 'checkin/q-room', 'checkin/q-none', 'round2/apologise']);
const SPECIAL = { 'complaint/pushback': ['great', 'good', 'bad', 'awful'], 'complaint/straight': ['great', 'bad'], 'opinion/agree': ['neutral'],
    // the rival talk has two endings, not a reaction: he stays (good) or he leaves (bad)
    'rival/cut': ['good', 'bad'], 'rival/remind': ['good', 'bad'], 'rival/bluff': ['good', 'bad'] };
// scene -> the moment kinds whose replies answer it (kind 'any' rows are shared by all of them)
const INVITE_KINDS = ['invite', 'housewarming', 'birthday30', 'charity', 'camp', 'restaurant', 'business'];   // (Dialogue.INVITE_KINDS)
const MOMENT_SCENE = k => (k === 'injury' || k === 'injuryagain') ? 'injury' : k === 'thanks' ? 'thanks' : INVITE_KINDS.includes(k) ? 'invite'
    : (k === 'comeback' || k === 'playson' || k === 'postcard' || k === 'coaching') ? k
    : (k === 'parting' || k === 'partingother') ? 'parting' : (k === 'freeagent' || k === 'freeagentglad') ? 'freeagent'
    : (k === 'reqcover' || k === 'reqmoney' || TALK_KINDS.includes(k)) ? k : 'moment';
// the kinds that only differ in their opening line answer with another kind's replies
const REPLY_KIND = { partingother: 'parting', injuryagain: 'injury', firsttrophygrp: 'firsttrophy', intltrophygrp: 'intltrophy' };
// a request only ever comes from a client who has the pole behind it
const REQUEST_POLE = { reqcover: 'showman', reqmoney: 'mercenary' };
function replySets(row) {   // -> [{ where, rows }] : each place this choice's replies are looked up
    const { scene, choice } = row, r1 = r => r.round == null;
    if (scene === 'complaint') return [{ where: 'Complaint', rows: D.complaint.filter(r => r.beat === 'reply' && r.choice === choice && r1(r)) }];
    if (scene === 'gift') return [{ where: 'Gifts', rows: D.gifts.filter(r => r.beat === 'close' && r.choice === choice) }];
    if (scene === 'prematch') return [{ where: 'Final pre-reply', rows: D.final.filter(r => r.beat === 'pre-reply' && r.choice === choice) }];
    if (scene === 'postwin') return [{ where: 'Final win-reply', rows: D.final.filter(r => r.beat === 'win-reply' && r.choice === choice && r1(r)) }];
    if (scene === 'postloss') return [{ where: 'Final loss-reply', rows: D.final.filter(r => r.beat === 'loss-reply' && r.choice === choice && r1(r)) }];
    if (scene === 'farewell') return [{ where: 'Farewell', rows: D.farewell.filter(r => r.beat === 'reply' && r.choice === choice) }];
    if (scene === 'checkin') return [{ where: 'Checkin', rows: D.checkin.filter(r => r.beat === 'reply' && r.choice === choice) }];
    if (scene === 'opinion') return [{ where: 'Opinion', rows: D.opinion.filter(r => r.beat === 'reply' && r.choice === choice) }];
    if (scene === 'round2') return [
        { where: 'Complaint round 2', rows: D.complaint.filter(r => r.beat === 'reply' && r.round === 2 && r.choice === choice) },
        { where: 'Final win-reply round 2', rows: D.final.filter(r => r.beat === 'win-reply' && r.round === 2 && r.choice === choice) },
        { where: 'Final loss-reply round 2', rows: D.final.filter(r => r.beat === 'loss-reply' && r.round === 2 && r.choice === choice) }];
    // the Moments sheet: one set per kind that uses this scene's buttons
    return MOMENT_KINDS.filter(k => MOMENT_SCENE(k) === scene).map(k => ({
        where: 'Moments ' + k,
        rows: D.moments.filter(r => r.beat === 'reply' && r.choice === choice && (r.kind === (REPLY_KIND[k] || k) || r.kind === 'any')) }));
}
for (const row of D.choices) {
    const key = row.scene + '/' + row.choice;
    const sets = replySets(row);
    if (!sets.length) { problems.push(`${key}: no scene uses this choice`); continue; }
    const bands = NO_REACTION.has(key) ? null : SPECIAL[key] ? new Set(SPECIAL[key]) : bandsOf(row);
    for (const set of sets) {
        if (!set.rows.length) { problems.push(`${key}: no reply line in ${set.where}`); continue; }
        if (!bands) continue;
        const tags = new Set(set.rows.map(r => r.outcome || 'any'));
        for (const band of bands)
            if (!LINES[band].some(t => tags.has(t))) problems.push(`${key}: a ${band} reaction has no reply in ${set.where} (looked for ${LINES[band].join(', ')}; found ${[...tags].join(', ')})`);
    }
}

// ------------------------------------------------------------------ 3. the second round
for (const [where, rows] of [['Complaint', D.complaint.filter(r => r.round === 2)], ['Final win-reply', D.final.filter(r => r.round === 2 && r.beat === 'win-reply')], ['Final loss-reply', D.final.filter(r => r.round === 2 && r.beat === 'loss-reply')]]) {
    for (const choice of ['apologise', 'stand']) {
        const mine = rows.filter(r => r.choice === choice), by = {};
        mine.forEach(r => { (by[r.after || '(no after)'] = by[r.after || '(no after)'] || []).push(r); });
        if (!by['any:bad']) problems.push(`${where} round 2: ${choice} has no any:bad lines (the fallback after whatever was said)`);
        for (const [after, list] of Object.entries(by)) if (list.length < 2) problems.push(`${where} round 2: ${choice} after ${after} has only ${list.length} line (needs 2)`);
    }
}

// ------------------------------------------------------------------ 4. slots
const BASE = ['first', 'name', 'club', 'agent', 'position'];
const MOMENT_SLOTS = { milestone: ['milestone'], transfer: ['newclub'], dreammove: ['newclub'], ambition: ['ambition'], injury: ['weeks'], injuryagain: ['weeks'],
    intlcallup: ['nation'], intldebut: ['nation'], intlfirstgoal: ['nation'], firsttrophy: ['trophy', 'nation'], firsttrophygrp: ['trophy', 'nation', 'others'],
    intltrophy: ['trophy', 'nation'], intltrophygrp: ['trophy', 'nation', 'others'], thanks: ['thing'], invite: ['occasion'], freeagent: ['oldclub'], freeagentglad: ['oldclub'],
    ...(D.talkSlots || {}) };
const slotsIn = t => [...new Set((String(t).match(/\{([a-zA-Z0-9_]+)\}/g) || []).map(x => x.slice(1, -1)))];
function checkSlots(rows, allowed, where) {
    for (const r of rows) {
        const ok = typeof allowed === 'function' ? allowed(r) : allowed;
        const bad = slotsIn(r.text !== undefined ? r.text : (r.label + ' ' + r.hint)).filter(x => !BASE.includes(x) && !ok.includes(x));
        if (bad.length) problems.push(`${r.id}: ${where} line uses {${bad.join('}, {')}}, which that scene does not fill`);
    }
}
checkSlots(D.complaint, ['favclub', 'hobby'], 'Complaint');
checkSlots(D.gifts, [], 'Gifts');
checkSlots(D.final, ['opponent', 'hobby'], 'Final');
checkSlots(D.farewell, [], 'Farewell');
checkSlots(D.checkin, ['favclub', 'hobby', 'ambition'], 'Checkin');
checkSlots(D.moments, r => r.kind === 'any' ? [] : (MOMENT_SLOTS[r.kind] || []), 'Moments');
checkSlots(D.opinion, ['newclub'], 'Opinion');
checkSlots(D.say, ['favclub', 'hobby'], 'Say');
checkSlots(D.choices, ['favclub', 'hobby', 'cost'], 'Choices');

// ------------------------------------------------------------------ 5. em dashes in what the rework added
const LAST_OLD = { C: 52, G: 22, F: 92, W: 16, K: 43, M: 163 };   // each sheet's last id before the rework
const isNew = id => { const m = /^([A-Z]+)(\d+)$/.exec(String(id)); return !m || !(m[1] in LAST_OLD) || +m[2] > LAST_OLD[m[1]]; };
const dash = /[—–]/;
for (const r of [].concat(D.complaint, D.gifts, D.final, D.farewell, D.checkin, D.moments, D.opinion))
    if (isNew(r.id) && dash.test(r.text)) problems.push(`${r.id}: an em or en dash in a new line`);
for (const r of D.say) if (dash.test(r.text)) problems.push(`${r.id}: an em or en dash in a spoken line`);
for (const r of D.choices) if (+String(r.id).replace(/\D/g, '') > 37 && dash.test(r.label + r.hint)) problems.push(`${r.id}: an em or en dash on a button`);
for (const file of ['js/i18n-en.js', 'ui/js/i18n-en.js'])
    for (const m of readFileSync(join(ROOT, file), 'utf8').matchAll(/'(dlg2\.[^']+)':\s*"((?:[^"\\]|\\.)*)"/g))
        if (dash.test(m[2])) problems.push(`${m[1]} (${file}): an em or en dash`);

// ------------------------------------------------------------------ the table
if (!quiet) {
    const pad = (s, n) => String(s).padEnd(n), num = n => String(n || '').padStart(5);
    const head = pad('scene (opening lines / all lines)', 36) + POLES.map(p => p.slice(0, 5).padStart(6)).join('') + '   any  total';
    console.log(head); console.log('-'.repeat(head.length));
    const total = {};
    for (const sc of SCENES) {
        const cell = p => { const o = sc.opens.filter(r => r.personality === p).length, a = sc.all.filter(r => r.personality === p).length; return (o + '/' + a).padStart(6); };
        console.log(pad(sc.name, 36) + POLES.map(cell).join('') + cell('any') + num(sc.all.length));
        for (const p of POLES.concat('any')) total[p] = (total[p] || 0) + sc.all.filter(r => r.personality === p).length;
    }
    // the shared moment replies (kind 'any') belong to no single scene
    const shared = D.moments.filter(r => r.kind === 'any');
    console.log(pad('moment: shared replies', 36) + POLES.concat('any').map(p => ('0/' + shared.filter(r => r.personality === p).length).padStart(6)).join('') + num(shared.length));
    for (const p of POLES.concat('any')) total[p] += shared.filter(r => r.personality === p).length;
    console.log('-'.repeat(head.length));
    console.log(pad('all lines, per pole', 36) + POLES.concat('any').map(p => String(total[p]).padStart(6)).join('') + num(Object.values(total).reduce((a, b) => a + b, 0)));
    console.log(`\n${D.choices.length} choices, ${D.say.length} spoken lines (${new Set(D.say.map(r => r.scene + ':' + r.choice)).size} choices with something to say)`);
}
if (warnings.length) { console.log(`\n${warnings.length} warning(s) (older scenes: reported, not enforced):`); warnings.forEach(w => console.log('  - ' + w)); }
if (problems.length) { console.error(`\n${problems.length} coverage problem(s):`); problems.forEach(p => console.error('  - ' + p)); process.exit(1); }
console.log('\ndialogue coverage: no gaps');
