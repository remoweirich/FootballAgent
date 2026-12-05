# Live-sim events ("Attend the Final") — data findings

Analysis of `live_sim_events_v3.xlsx` against the engine, done before implementation.
Feature spec: `attend_the_final_prompt.md`. This file records what the workbook actually
contains and where it meets the existing code, so the analysis need not be redone.

## Reading the workbook

Unlike `uefa_access_list.xlsx` / `clubs_by_region.xlsx`, this workbook has **no
`xl/sharedStrings.xml`** — every string is inline (`<c t="inlineStr"><is><t>text</t></is></c>`).
`scripts/parse-uefa-xlsx.mjs` has a reusable zip reader but only understands the shared-string
table, so the import script needs an inline-string branch. Blank cells appear as `<c t="n"/>`
with no `<v>`. Sheets are `sheet1`=Sheet1, `sheet2`=Sheet2, `sheet3`=**Legend**.

Text contains HTML entities for curly quotes/ellipses (`&#8220;`, `&#8217;`, `&#8230;`) which
must be decoded at import time, not at runtime.

## Sheet1 — role codes

45 codes. **They map 1:1 onto the game's own `(position, styleRole)` pairs** in
`POSITION_ROLES` (js/scouting.js) — verified programmatically, no code is unmatched in either
direction. So `roleCode(player)` is a pure lookup from `p.position` + `p.styleRole`; there is no
need for a fallback role.

Note Sheet1's role names carry trailing spaces (`"sweeper_keeper "`) — trim on import.

## Sheet2 — event pieces

Data starts at row 4. Three independent column blocks:

| Block  | Key | Text | Codes | Weight | Tags |
|--------|-----|------|-------|--------|------|
| Start  | A   | B    | I     | AB     | —    |
| Middle | J   | K    | R     | AC     | —    |
| End    | S   | T    | AA    | AE     | AD   |

**452 pieces: 94 start, 93 middle, 265 end** (Dec 2026 updates), across 25 families `A`–`Y`. Every family has at
least one start, middle and end. No unrecognised role codes anywhere.

Weights: start 40–100, middle 20–100, end 2–100. Only the end block carries the rare tail
(2–8 = the one-in-a-season moments), which matches the Legend.

### Key grammar

- Bare letter (`A`) = base piece, fits any branch in its family.
- Letter+number (`A3`) = branch-specific; all numbered pieces in a chain must agree.
- Multi-key ends fit either branch: `A1/A3`, `A3/A6` (end rows 4, 5, 8: they suit a cross and the
  dribble alike) and `Z1/Z2` (row 251, the red card, now weight 20).
- Branch **A6** (Dec 2026) is the dribble: middle row 9 used to sit in `A3` with the crosses, so a cross
  could end in "XY gets stuck" and a dribble in "the keeper catches the cross". It now has its own ends
  (rows 18, 19, 20), and the `A3/A6` ends fit both.
- Chains never cross families.

Reachability was checked for all 45 roles: every role has at least one chain where *every* piece
lists that role (the spec's preferred case). Range 33 (`CMPLM`) to 335 (`RWDRB`/`LWDRB`) when first
checked; since the Dec 2026 E-family fix (below) `CMPLM` has 117, 28 of which credit him an assist.
Families openable per role: 2–10. **No role is starved**, so the strict "every piece includes an
attending client" rule is viable as the default and the looser connective-text rule is a fallback
we may not need.

Goalkeeper starts are confined to families `O,P,Q,R,W,X` (3 GK codes only).

### Penalty families

- **N** = a client takes a penalty (17 outfield codes on the start pieces).
- **X** = a client keeper faces one (3 GK codes).

Both have full start/middle/end coverage.

### Placeholders

The literal strings to replace are the **whole token including the parenthetical**, not the bare
two letters:

| Token | Count | Replace with |
|---|---|---|
| `XY` | 176 | featured client's name |
| `yx (opposition team)` | 30 | opposing team name |
| `xy (player's team)` | 11 | client's team name |

### Who does XY refer to? — RESOLVED

**XY always names the piece's OWN player**: S in a start piece, M in a middle, E in an end.

This falls straight out of the data. XY appears in 92/94 starts but only 4/93 middles and 72/265
ends: a chain narrates one continuous action, and later pieces mostly say "he". So:

- a piece **containing XY** must bind to a client whose role code it lists;
- a piece **without XY** is connective — its actor is simply the previous piece's player.

Exactly one cell contradicted this. The `A1` middles are cut-backs ("he rolls it back gently to the
top of the box, where a teammate is arriving unmarked"), so the end's actor is a *different* player,
and the family carries two variants for it:

| End piece (A1) | Tags | Written for |
|---|---|---|
| "…Gooaaaal! … Sublime finish, and cleverly created by XY." | ~~`GOAL:E; ASSIST:M`~~ → `GOAL:T; ASSIST:E` | the finisher is **not** a client — so he goes unnamed and the commentary credits the creator |
| "where XY hits it first time on the half-volley… Goooal!" | `GOAL:E; ASSIST:M` | the finisher **is** a second client — both get named |
| "…Ooof! … XY will be disappointed that his teammate didn't manage to finish that." | (none) | creator named, no tags to reconcile — already consistent |

The first was tagged as though XY were the scorer, which is the opposite of what it reads as.
`GOAL:T; ASSIST:E` (a form the workbook already uses) says what the sentence actually means: an
unnamed team-mate scores, the client gets the assist. This is now fixed in the sheet itself (Dec 2026),
along with the other two old import-time patches (the missing "ball" in middle N2, `CKSST` → `GKSST`):
**the parser no longer patches anything**; `TAG_FIXES`, `TEXT_FIXES` and `CODE_FIXES` in
`scripts/parse-live-sim-xlsx.mjs` are empty and only kept as the place to add one should a cell ever
need it again.

The same mistake was found in more ends in the Dec 2026 pass: when neither the middle nor the end
names XY, the starting client stays the actor, so "XY threads it… the striker is in… he slots it home"
credited XY with the goal. Those ends (rows 53, 67, 68, 72, 91, 105, 112, 115, 140, 151) are now
`GOAL:T; ASSIST:S`, rows 73 and 116 `GOAL:T`, and row 8 `GOAL:T; ASSIST:E`.

### Authoring rule for role codes

A piece that **names XY** lists the roles of the player it names. A piece that **does not name XY** is
carried by whoever was on the ball before it, so it must list **the carrier's roles**, not the roles of
the team-mate it describes. Getting this wrong makes pieces unreachable or credits goals to the wrong
player. (The E family broke this: its middles, "the striker is in!", listed only the receivers' roles,
so pure playmakers could hardly open a through ball. The E openers' roles were added to every E middle
and end.)

**No dead pieces** (Dec 2026, part 2). 21 pieces broke this rule and could never appear in a match:
the J openers (start rows 41–43), the J2/J3 middles (rows 43–44) and 16 ends (rows 25–27, 29–30,
103–104, 112–117, 120, 126, 151). Two levers fixed all of them:

- **Role codes only.** The pieces that are carried by the passer or crosser now also list that
  carrier's roles. The J2/J3 middles and ends gained the passer roles of openers 41–43 (their goal ends
  already credit the client with the assist, `GOAL:T; ASSIST:S`). The tagless A4, A5, I2, K1 and K3 ends
  gained the roles of their family's crosser or full-back.
- **Receiver-perspective pieces** (appended, so the translation indices stay aligned): three starts
  (rows 95–97, keys `A4/A5`, `I2`, `K1/K2/K3`) and six middles (rows 91–96, `A4`, `A5`, `I2`, `K1`,
  `K2`, `K3`) where the client is the one on the end of the delivery ("XY is drifting in from the far
  side…", "the ball is stood up towards the back post, and he's climbing to meet it…"). They reach the
  revived tagless ends and the existing named goal ends; a `GOAL:E; ASSIST:M` end then resolves to a
  goal for the client, because the self-assist is dropped.

`tests/test_livesim.js` checks that every start, middle and end piece can appear in some chain, using
the engine's own linking and eligibility rules, so a dead piece fails the suite.

**Design rule for receiver-perspective pieces:** they must list **no role that appears on the family's
existing openers or middles**. Otherwise old and new pieces mix: a winger client could get "XY drifts
into the box…" followed by "he stands it up towards the big man". The role sets were chosen that way,
which is why STCFW and CMGTH are missing from the A pieces, CMGTH and CAMSS from I2, and CMBTB from K3.

Known and accepted: with two striker clients in one match, a named goal end in a receiver chain may name
the other one ("Silva climbs to meet it… and Rossi slides in", Silva credited with the assist). The engine
does this on purpose for `GOAL:E; ASSIST:M` ends, and it is rare.

Consequence for the engine: when an end piece has XY *and* its tags name two different refs
(`GOAL:E; ASSIST:M`), E should bind to a **different** client from M where one is available; with
only one client in the match it falls back to the same player and the self-assist is suppressed.

### Result tags (column AD)

97 of 265 end pieces carry tags; the rest are goalless outcomes with nothing to report.
Tags seen: `GOAL ASSIST OG YC Y2C RC PENWON PENCONC PENSAVE PENMISS`. Refs seen: `S M E O T`.

Most common combinations: `GOAL:E` (25), `GOAL:E; ASSIST:M` (13), `GOAL:T; ASSIST:S` (11),
`GOAL:O` (8). Also present and worth handling explicitly: `GOAL:T; ASSIST:E` (a client assists an
unnamed team-mate), `PENWON:T`, `OG:E`, `Y2C:E`, `PENMISS:E; PENSAVE:O`.

Row 3 of column AD is the header `"END RESULT"` — skip it (data starts at row 4).

## Engine integration points

- `League.playMatch(homeId, awayId, compId, homeAdv)` (js/league.js) is the single choke point:
  it draws `hg`/`ag` from `scoreGoals`, calls `assignStats` for **both** clubs, and returns
  `{hg, ag, winner}`. Every competition routes through it.
- `League.assignStats(clubId, compId, scored, conceded)` picks the XI, distributes goals/assists
  by position × ability × style bias, applies cards and ratings, and (since the form work) pushes
  each appearance onto the player's rolling `_recent` window. **An attended match must feed this
  same window or a client's form silently drifts.**
- Domestic cup final: `League.playCupTie(h, a, compId, isFinal=true)` — single match; if level
  after 90 it goes **straight to `_penScore()`**, there is no extra time anywhere in the engine.
- European final: `Europe._playFinal(ed, comp)` — single match, neutral venue (`homeAdv=false`).
- Promotion play-off final: `League._twoLeggedTie(a, b, 'PO')` — **two legs**, not one match.
