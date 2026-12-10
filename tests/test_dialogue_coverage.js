// The dialogue workbook has no gaps: runs scripts/check-dialogue-coverage.mjs against the generated
// js/dialogue-data.js (openers per pole in the two-round scenes and the new talks, a reply for every
// reaction a choice can produce, two lines per round-2 branch, no slot a scene does not fill, no em
// dash in what the personality rework added). The script prints the per-scene, per-pole table.
const cp = require('child_process'), path = require('path');
const root = path.join(__dirname, '..');
const r = cp.spawnSync(process.execPath, [path.join(root, 'scripts', 'check-dialogue-coverage.mjs')], { encoding: 'utf8', cwd: root });
const out = ((r.stdout || '') + (r.stderr || '')).trim();
console.log(out);
const ok = r.status === 0 && /dialogue coverage: no gaps/.test(out);
console.log((ok ? 'PASS' : 'FAIL') + '  the dialogue workbook covers every pole, reaction and round-2 branch');
// the generated data is in step with the workbook (a line added to the workbook but not parsed would
// hide a gap): parse again and compare; whatever happens, the file is left as it was
const fs = require('fs'), dataFile = path.join(root, 'js', 'dialogue-data.js');
const before = fs.readFileSync(dataFile, 'utf8');
const p = cp.spawnSync(process.execPath, [path.join(root, 'scripts', 'parse-dialogue-xlsx.mjs')], { encoding: 'utf8', cwd: root });
const after = fs.readFileSync(dataFile, 'utf8');
if (after !== before) fs.writeFileSync(dataFile, before);
const strip = t => t.split(String.fromCharCode(13)).join('');
const fresh = p.status === 0 && strip(before) === strip(after);
console.log((fresh ? 'PASS' : 'FAIL') + '  js/dialogue-data.js is what the parser makes of the workbook today');
console.log(ok && fresh ? '\nAll dialogue coverage checks passed.' : '\n*** SOME CHECKS FAILED ***');
process.exitCode = ok && fresh ? 0 : 1;
