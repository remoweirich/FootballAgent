# The first version of the first-run walkthrough (63 steps)

Archived on 16 December 2026, when the walkthrough was cut to less than half its steps that only teach the core loop
(find a talent, sign him, get him a loan). The long version toured the whole game with a star client,
Johan Maradona, before it came to that loop.

- **Git tag:** `onboarding-v1` (the last commit with this version live)
- **Steps:** 63
- **Text:** about 9,400 characters in English

Nothing in this folder is built, loaded, hosted or run as a test. It is only kept so that the old
version can come back.

| File | What it is |
|---|---|
| `walkthrough.js` | unchanged copy of `ui/js/walkthrough.js` |
| `test_walkthrough.js` | unchanged copy of `tests/test_walkthrough.js` |
| `wt-strings.json` | every `wt.*` text plus `settings.walkthrough`, per language, unchanged |

## How to restore it

1. Copy `walkthrough.js` to `ui/js/walkthrough.js` and `test_walkthrough.js` to
   `tests/test_walkthrough.js`.
2. Merge `wt-strings.json` back into the seven packs `ui/js/i18n-<language>.js`: for every language,
   replace the `wt.*` entries of the pack with the ones in the file. This does it (save it as a file
   outside the project and run it with `node` from the project folder):

   ```js
   const fs = require('fs'), S = JSON.parse(fs.readFileSync('archive/onboarding-v1/wt-strings.json', 'utf8'));
   for (const l in S) {
       const f = `ui/js/i18n-${l}.js`, eol = /\r\n/.test(fs.readFileSync(f, 'utf8')) ? '\r\n' : '\n';
       const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/).filter(x => !/^\s*['"]wt\./.test(x));
       const at = lines.findIndex(x => /^\s*'settings\.walkthrough'/.test(x));
       lines.splice(at + 1, 0, ...Object.keys(S[l]).filter(k => k.startsWith('wt.')).map(k => `    '${k}': ${JSON.stringify(S[l][k])},`));
       fs.writeFileSync(f, lines.join(eol));
   }
   ```
3. `tests/test_scout_card.js` checks the step order around the scout card. Take that file back as well:
   `git checkout onboarding-v1 -- tests/test_scout_card.js` (or only its walkthrough checks, if the file
   has changed for other reasons since).
4. Optional: the one-time tips (`ui/js/tips.js`) explain some of the same things. They can stay, or be
   taken out of `scripts/build-mobile.js` and `ui/index.html`.
5. Run `node tests/run.js`.

The screens still carry everything the old version needs: the `data-wt` hooks it points at, and the
"Leave the tutorial" button on Home (`ui/js/screen-home.js`), which only this version uses.

To look at a single old file instead: `git show onboarding-v1:ui/js/walkthrough.js`.
