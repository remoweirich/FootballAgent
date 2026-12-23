# Football Agency Simulator: project guide

This guide is for developers and AI coding agents joining the project, in particular for the iOS
(App Store) port. It explains how the code is organised, how it is built and tested, and what the iOS
build needs. `README.md` is a historical changelog; this file is the map.

**In one paragraph:** a single-player football-agent management game. All game logic is plain
JavaScript (no framework, no bundler, no server). It runs in a WebView wrapped by **Capacitor 8**,
which provides the Android app today and the iOS app next. Saves live on the device. Monetisation
is AdMob (ads) and RevenueCat (in-app purchases).

| | |
|---|---|
| App ID (Android + iOS) | `ch.jens.footballagent` |
| App name | **Football Agency Simulator** on iOS (App Store listing and home screen) and in `capacitor.config.json`. The Android home-screen label in `android/app/src/main/res/values/strings.xml` is still "Football Agent Manager". |
| Current version | `android/app/build.gradle` (`versionName` / `versionCode`) and `settings.version` in `ui/js/i18n-en.js`. Bump both together. |
| Languages | English, German, Spanish, French, Italian, Dutch, Portuguese |

---

## 1. Folder map

```
js/                 game engine (logic, data, simulation). No DOM access except a few guarded spots.
ui/                 the app's interface
  index.html        loads every script in order (the browser / dev entry point)
  js/               screens, router, helpers, i18n UI strings, monetisation, ads, review
  app.css           app styles; files/design-tokens.css + files/components.css = design system
  assets/           images (logo, crests, upgrade art, plaques), audio (3 sound effects)
  vendor/           self-hosted Inter font, Tabler icons (trimmed), flag-icons (trimmed)
scripts/            build script + one-off data importers (xlsx -> js)
tests/              ~115 Node test suites (no browser needed), run by tests/run.js
android/            Capacitor Android project (generated once, then customised)
resources/          source art: app logo (FAS-Logo.png), upgrade artwork, plaques
docs/               design specs per feature (europe, internationals, negotiation, dialogue, ...)
legacy-desktop/     the old desktop UI. Not shipped, not maintained. Ignore it.
archive/            retired versions kept for later (the long walkthrough). Not built, loaded or tested.
*.xlsx              game-data workbooks (clubs by region, dialogue lines, injuries, live-sim
                    events, national teams, UEFA access list, real-life records of the leagues,
                    the competitions and the national teams). Scripts turn them into js/ files.
dist/mobile/        BUILD OUTPUT (gitignored): what Capacitor packages. Never edit by hand.
```

There is **no `ios/` folder yet.** Create it on a Mac with `npx cap add ios` (see section 7).

## 2. How a build is made

```
ui/ + js/  --(npm run build:mobile)-->  dist/mobile/  --(npx cap sync)-->  android/ (or ios/)  -->  Gradle / Xcode
```

- `scripts/build-mobile.js` copies exactly the files the app loads into `dist/mobile/`: engine files
  into `engine/`, UI scripts into `js/`, the three CSS files, assets and vendor folders. It rewrites
  `index.html` to point at them.
  - **Adding a JS file:** list it in the right array in that script (`ENGINE_FILES` or
    `UI_JS_FILES`) **and** add a `<script>` tag in `ui/index.html`. Both lists must stay in sync and
    in the same order.
- Environment switches for test builds (never for store builds):
  - `DEV_UNLOCK=1` unlocks every purchase and forces Google test ads.
  - `ADS_TEST=1` forces test ads only.
  - After a test build, run a plain `npm run build:mobile && npx cap sync` before any store build,
    and check that `DEV_UNLOCK_ALL: false` (`ui/js/monetization.js`) and `testing: false`
    (`ui/js/ads.js`) are in `dist/mobile`.
- Android release signing reads `android/keystore.properties`, which is gitignored. iOS signing is
  done in Xcode with the owner's Apple Developer account.

**Running in a browser (fastest dev loop):** from the project root run `python -m http.server 8000`
and open `http://localhost:8000/ui/`. Edits show on refresh. Ads, purchases, review and native share
don't exist in the browser and fail silently.

## 3. Engine architecture (`js/`)

Load order matters: files are classic scripts sharing globals. The order is `ENGINE_FILES` in
`scripts/build-mobile.js`.

| Area | Main files | What it does |
|---|---|---|
| State and saving | `game-state.js`, `storage.js` | `GameState` holds the whole game. `save()` -> `Storage` (IndexedDB, debounced; `Storage.flush()` forces a write). `_snapshot()` / `_applySaved()` serialise. Saves have a `schemaVersion` with ordered migrations (`_runMigrations`). |
| World | `clubs.js`, `players.js`, `names-data.js`, `world-ext.js` | ~850 clubs in 9 countries from `LEAGUES_DATA`, player generation, created (custom) countries. The six young players a new agency already knows are `PlayerGen.CONTACTS` (ability and potential ranges; the walkthrough's last card names the number). |
| Ageing | `players.js` (`AGEING`, `PlayerDev`), `simulation.js` | Growth to a peak age, a plateau, then decline, in four position groups (keepers; CB, CDM, CM, ST; CAM; full-backs and wingers). `PlayerDev.declineFactors` scales the weekly decline by age, playing time, morale, form and personality; an injured week counts as the costliest kind, and `PlayerDev.injurySetback` (called from `Agency.recoverInjury`) takes points off for a long structural injury. The retirement age is drawn per position (`PlayerGen.retireAgeFor`); announcing and playing on are in `Sim._rollNewSeason` / `_endOfSeason`. Only tracked players age (clients, ex-clients, known prospects); only clients and ex-clients retire. Tests: `tests/test_ageing.js`. |
| Season and matches | `league.js`, `simulation.js`, `live-sim*.js`, `attend.js` | Fixtures, tables, cups, play-offs, promotion/relegation, the weekly tick `Sim.advanceWeek()`, the watchable live match. |
| No spoilers | `attend.js` | The finals you are invited to watch are already played when the invitation opens. Until you watch one, or advance past it, nothing may give it away: chats are stamped `afterFinal` (`Attend.holdSpoilers`, `sceneHeld`), mails wait in the final's `held` list (`holdMail`, or `matchNews: true` on the mail). A new chat about a match needs its type in `Attend.MATCH_SCENES`; a new mail about one needs `matchNews` or `holdMail`. |
| Injuries | `simulation.js` (`_injuries`), `agency.js` (`INJ`) | Rolled at the start of the tick for the week just finished (`prevWeek`, `_weekApps`), before this week's matches: the news always concerns last week, and an injured client misses the coming games. |
| Season review | `season-review.js` | The numbers behind the end-of-season report, stored on the review mail as `m.review` (ids and numbers only, no text). Built in week 48; the clients' promotions/relegations join it at the rollover. `agency.seasonLog` and `agency.repStart` feed the verdict ("your best season yet"). Drawn by `ui/js/screen-review.js` (report, pinned inbox card, Season Wrapped cards). |
| Europe and internationals | `europe*.js`, `nations.js`, `intl-*.js`, `internationals.js` | Club competitions and national-team football with call-ups. |
| The agency | `agency.js`, `scouting.js`, `scouts.js`, `upgrades.js`, `achievements.js`, `league-records*.js`, `intl-records-data.js`, `nt-records-data.js`, `badges.js` | Clients, contracts, negotiations, transfers, loans, scouting, reputation, prestige, upgrades, records (leagues, international tournaments, UEFA club competitions, national teams), titles and the device-wide badge ledger (AchLedger in `ui/js/prefs.js`). |
| Money | `game-state.js` (`addFinance`, `finWeeks`, `creditClient`), `simulation.js` (weekly pass, season change), `ui/js/screen-finance.js` | Every flow goes through `GameState.addFinance(category, amount, client)`: the ledgers by category (`ledger` this season, `ledgerLast`, `ledgerAll`), week by week for this season and the last (`finWeeks`, `finWeeksLast`, with one-offs noted per week), one total per finished season (`finSeasons`) and, when a client is named, what he earned you (`p.earned` per season, `p.earnedAll`). The weekly commission is credited per client in the weekly pass. Saves from before December 2026 are recorded from the week they are opened (`from`, `base`). Test: `test_finance.js`. |
| Records | `league-records.js` (engine), `league-records-data.js`, `intl-records-data.js`, `nt-records-data.js` (generated) | One system for every real-life record a client can break, keyed by a "division": a league (`PREM`), a competition (`INTL_WC`, `UCL`) or a national team (`NT_ger`, with its own keys: `LeagueRecords.keysOf`). Broken weekly by current clients, +1 reputation collected by hand in the Achievements tab (the league's, the competition's, or the Nation screen's). Data: `league_records.xlsx` -> `node scripts/parse-league-records-xlsx.mjs`, `international_records.xlsx` -> `parse-intl-records-xlsx.mjs`, `national_team_records.xlsx` -> `parse-nt-records-xlsx.mjs` (numbers only; `--pack` writes the real holders into the local names pack). A badge (`badges.js`) needs its country's league records, its national team's records and its titles; once complete it is kept as `b:<code>` in the ledger. Tests: `test_league_records.js`, `test_intl_records.js`, `test_nt_records.js`. |
| Story | `dialogue*.js` | Client conversations, career moments (data files generated from `dialogue_lines.xlsx`). |
| Personality | `personality-data.js` | What each personality pole changes outside the chat (`PERSONALITY_EFFECTS`, about 10% each). Read only through `Dialogue.traitMult` / `traitDelta` / `traitFlat`; what you SAY to a client is scored by the fit columns of the workbook's Choices sheet (`Dialogue.react`). `League.playMatch` reports every match to `Dialogue.onMatchPlayed`, with `big` (a final or the play-off phase) and the title deciders of a last league round (`League._lastDayTitleDeciders`, shared with the invitations): a fit client left out of such a match loses club morale (`Dialogue._bigBench`, sizes in `MORALE.BIG_BENCH_*`). |
| Prestige shop | `agency.js` (`PRESTIGE_SHOP`), `ui/js/screen-agency.js` | Earned only past the reputation limit, at most 5. Items marked `item: true` are stored in `agency.prestigeItems` (2 of a kind at most) and used on a client's page. `postpone`: one more season for a client who has announced his retirement, 3 times per player (`Agency.postponeRetirement`). `smooth`: lifts one morale bar to 70 and keeps it from falling below for 26 weeks (`p.moraleHold`; `Agency.holdMorale` runs after every morale change of the week). Claiming a record at the limit of both shows a warning first (`LeagueRecords.prestigeFull`, `collect(div, key, waste)`). |
| Rivalries | `rivalries-data.js` | Which league games are a derby or a classic, by club id, for the nine countries. `Dialogue.onMatchPlayed` asks `Rivalries.between`. |
| Talks | `dialogue.js` (`TALKS`, `Dialogue.talks`) | The talk budget: event-driven talks (homesick, itchy feet, contract-year nerves, benched, bust-up, spotlight, call-up or snub, rival agent, client requests) are proposed by hooks in `league.js`, `simulation.js` and `intl-callups.js` and granted once a week by tokens (`settleTalks`). A granted talk waits in `agency.pendingScenes` (`talk: true`) for 3 weeks. A talk must state only what the game knows: a goal, a score, an offer or an opponent named in a line has to come from the event that raised it. A request must also fit his mood: the money request (`reqmoney`) only comes below 60 wage morale, and a queued request whose reason has gone is dropped quietly (`Dialogue._talkStillFits`). |
| Promises | `agency.js` (`Agency.promisesOf`, `openPromises`), `screen-clients.js` (`PromisesScreen`, route `#promises`) | Two kinds: the promise made over a complaint (`moraleCase.promise`, kept by `_checkPromiseKept`) and a pledge given in a chat (`p.pledge`, `Dialogue.PLEDGE`, checked weekly by `_pledgeTick`). Both are listed in the notebook (Clients tab row, his Morale tab, a Home nudge 4 weeks before a pledge is due); kept or broken, a mail says so. |
| Club requests | `club-requests.js` (`ClubRequests`), `screen-negotiations.js` (`Nego.request`) | A club at relationship 80+ asks for a player, to buy or to borrow, before and during each window up to one week before it closes (`ClubRequests.weekly`, from `Sim.advanceWeek`): once every 8 seasons at 80, every 3 at 100; at most 2 open, 3 a season, one per club. A request is built from blocks (`_wish`): the level (always: rotation or better), a position (most; never one where you already have a client there, two for CB/CDM/CM/CAM), a scouting style (only with a position), an age limit, a home nationality (rare), a budget (`budgetFor`, transfers only). It goes out whether or not anyone fits. `fitOf`: position and nationality decide who is in the frame, the rest are hard requirements with a reason; the other side (LB for RB) and another style are "not ideal" and each halves the chance the club takes him (`SOFT_YES`). Proposing makes a real offer marked `requested` (+5 relationship when agreed, in `acceptTransfer` / `acceptLoanOffer`); "Nobody for them" is free; unanswered at the window's end costs 3. Mail kind `request`. Tests: `tests/test_club_requests.js`. |
| Wage level and sponsorships | `players.js` (`PlayerGen.wageScale`, `wageFor`), `simulation.js` (`_sponsorOffers`, `_sponsorLevelFor`), `agency.js` (`SPONSOR_COMMISSION_EXTRA`) | Rebalanced in December 2026 so sponsorships are a real share of an agency's income (2-4% of a young agency's, ~35% at the top before; ~20% / ~45% after). Every wage is 90% of the old curve, less again below club reputation 58 (`wageScale`); everything priced off a wage follows. Sponsor deals: local 150, regional 400, national 1,300 a week (international and worldwide unchanged), and a third-tier-or-lower player draws one after 10 league games (`SPONSOR_LOWER_APPS`). A client concedes up to 5 points more of his sponsorships than of his wage. Contracts from before the change keep their wage and carry `_oldWages` (save migration 13), so `renewalStance` does not release them as overpaid; the next contract drops the mark. Tests: `tests/test_batch_2026_12_23.js`. |
| Best XI | `screen-bestxi.js` (`BestXI`), `router.js` (`barRight`) | Up to 20 saved hall-of-fame XIs in `GameState.bestXI = { v: 2, seq, open, list }`, each with a name (required), formation, picks and filters (nationality, league, club, era: a player counts if he played one senior league game there, read from his season stats by `_career`). The open XI's name is on the top bar (a route with `barRight` gets back, title, its control and the inbox, no money strip) and opens the XI menu: new (empty or a copy), open, rename, delete. A new formation keeps every player who fits it; a placed player who stops matching the filters stays, marked. Ratings are career highs (`peakAbilityOf`). An older save's single XI becomes "My Best XI". `Achievements._xi` reads the best saved XI. Tests: `tests/test_bestxi.js`. |
| Dialogue text | `dialogue_lines.xlsx` | Every line, button and spoken line (sheets Complaint, Gifts, Final, Farewell, Checkin, Moments, Opinion, Choices, Say). `node scripts/parse-dialogue-xlsx.mjs` builds `js/dialogue-data.js`; `node scripts/check-dialogue-coverage.mjs` prints the per-pole table and fails on gaps. The six translations live in the hand-written packs `js/dialogue-data-<loc>.js`, keyed by line id (`lines`), `scene:choice` plus `scene:choice#n` for the formal and friendly variants (`say`) and `scene|choice` (`choices`): reword an English line and its six translations need the same touch. `tests/test_dialogue_packs.js` gates coverage and placeholders, `tests/test_personality_locales.js` plays the scenes in every language. |
| Text | `i18n.js`, `i18n-<lang>.js` | Engine strings (formal register: Sie/vous/Lei/u). `I18n.agree` bends the word in front of an inserted name in Italian and French ("il {club}" becomes "l'Amsterdam" or "lo Stuttgart", "de {name}" becomes "d'Alex"): translators write the plain form, and every place that inserts names into translated text marks its values with `I18n.mark()` (`I18n.t`, `Dialogue.fill`, `LiveSim.renderPiece`, `Scouting.descFor`). |

The game advances one week per tap. `Sim.advanceWeek()` returns a result object that the Home screen
turns into the weekly summary, scenes and pop-ups.

## 4. UI architecture (`ui/js/`)

- `router.js`: hash routes (`#home`, `#client/<id>`, ...), `Router.register(name, {render})`,
  `Router.modal()`, `Router.sheet()`. The Android hardware back button is wired here through
  `@capacitor/app` (iOS has none; nothing to do). A new address is drawn only on the `hashchange`
  event, a moment later: anything that should open on top of the new screen (a chat) goes into
  `Router.go(hash, after)`, or the screen is drawn over it (`tests/test_final_return.js`).
  Back (the arrow and the hardware button) walks `Router.navStack`: one press undoes one tap,
  but mail (`Router.TRANSIENT`) is never kept and revisiting a screen in the trail cuts the trail
  back to it. A screen reads `Router.isBackNav` to come back on the tab it was left on; a sheet
  passed a `reopen` function (`Router.sheet(html, reopen)`) comes back with its screen
  (`tests/test_back_nav.js`).
- `screen-*.js`: one file per screen. They render HTML strings into `#app`.
- Competition links: a competition's NAME goes through `compLink` (its current season, `screen-leagues.js`),
  its TROPHY or title through `trophyLink` (its history page, `screen-intl.js`). The history button of every
  competition page comes from `LeaguesScreen.compHistLink` and stands first on the page.
- `shim.js`: the `UI` helper object (money formatting, flags, crests, position tags, external links
  `APP_LINKS`).
- `walkthrough.js`: the first-run tour (30 steps: find a talent, sign him, loan him out). It runs on the
  real screens with a demo save swapped into `GameState` (`demoMode` blocks every save) and puts the real
  game back at the end. Texts are `wt.*`; button names and numbers are filled in by `Walkthrough.vars()`,
  never typed into a text. The long first version is kept in `archive/onboarding-v1` (inert, with a README).
- `tips.js`: everything else a new player should know, as small cards shown once per device the first time
  he reaches the screen (`Tips.LIST`, texts `tip.*`, called from `Router.route`). Settings > Show tips again.
- `prefs.js`: device-level settings in localStorage (language, theme, purchases, review and trial
  records). Device-level means shared across saves.
- `i18n-<lang>.js` (UI): UI strings in the informal register (du/tu/tú/je). Every key must exist in
  all 7 packs.
- Design system: tokens in `ui/files/design-tokens.css` (dark default, light via
  `html[data-theme="light"]`), components in `ui/files/components.css`. Use the tokens; don't hard-code
  colours.

## 5. Native features and their plugins

| Feature | Code | Plugin | iOS work needed |
|---|---|---|---|
| Ads (interstitial, rewarded "See potential") | `ui/js/ads.js` | `@capacitor-community/admob` | iOS AdMob app + ad units. **`AD_CONFIG` currently holds one ID per ad type for both platforms; make it platform-aware** (like `revenuecat.js` does). Info.plist: `GADApplicationIdentifier`, `SKAdNetworkItems`, `NSUserTrackingUsageDescription` (ATT). The consent flow (UMP) is already implemented. |
| In-app purchases | `ui/js/monetization.js` (store-agnostic), `ui/js/revenuecat.js` (adapter) | `@revenuecat/purchases-capacitor` | RevenueCat iOS app; fill `apiKeyIos` in `revenuecat.js`; create the same product IDs in App Store Connect (below). |
| In-app review | `ui/js/review.js` | `@capacitor-community/in-app-review` | None. Uses Apple's review sheet on iOS. |
| Save export / share | `screen-settings.js` | `@capacitor/share`, `@capacitor/filesystem` | Test on a device. |
| Status bar, splash | `capacitor.config.json` | `@capacitor/status-bar`, `@capacitor/splash-screen` | Check safe-area insets on notched iPhones. |

**Store product IDs** (`Monetization.PRODUCTS[*].storeId`), to create identically in App Store Connect:

| Product | Store ID | Kind |
|---|---|---|
| Remove ads | `remove_ads` | non-consumable |
| Enhanced Insights | `enhanced_insights` | non-consumable |
| Database editor | `database_editor` | non-consumable |
| Agent Pro bundle | `agent_pro` | non-consumable |
| Sandbox editor | `sandbox_editor` | non-consumable |
| Supporter packs | `sup_1`, `sup_2`, `sup_3` | consumable |

Feature code only ever asks `Monetization.owns('<entitlement>')`; it never talks to a store directly.
`Monetization.TRIAL` is a time-limited local free trial (the November 2026 launch bonus).

## 6. Content and legal rules (please keep)

- **The game ships generic, copyright-safe names.** Clubs have fictional display names ("Manchester
  Red"); competitions have generic names ("English First Division"). Internal club **IDs** are real
  names: they are keys, never shown, and must not be renamed (other files reference them).
- **Real names and logos are never shipped, hosted or linked by the app.** Players can import their
  own packs (Settings > Import names / Import logos; the Customize screen). A real-names file is kept
  **only on the owner's machine** and is not in this repository. Don't add one, and don't put real
  names or logos in the iOS app, its screenshots or the store listing.
- `Settings > Remove imported names & logos` returns a save to the generic names (useful for store
  screenshots).
- Privacy texts exist in the game (`settings.privacyBody`) and as `docs/privacy-policy.html` (hosted).
  If the iOS build adds a data-processing feature (for example App Tracking Transparency), update both.

## 7. iOS port checklist

**App Store Connect and App ID settings** (decided by the owner; use exactly these):

| Setting | Value |
|---|---|
| Name | Football Agency Simulator |
| Primary language | English (U.K.). The game uses British spelling. The other six languages can be added as listing localisations. |
| Bundle ID | `ch.jens.footballagent` (explicit App ID, same as Android) |
| SKU | `football-agency-simulator` |
| User access | Full access |
| App ID description | Football Agency Simulator |
| Capabilities | In-App Purchase only (no push, iCloud, Game Center or Sign in with Apple) |
| App Services | None |
| Capability requests | None |

AdMob needs no capability, only the Info.plist entries in section 5.

On a Mac with Xcode and the owner's Apple Developer account:

1. `npm install`, then `npm run build:mobile`, then `npx cap add ios`, then `npx cap sync ios`.
2. App icons and splash: `npx @capacitor/assets generate --ios` (installed as a dev dependency), from
   `resources/` (source logo: `resources/FAS-Logo.png`).
3. Info.plist: AdMob keys and ATT text (section 5). Display name: "Football Agency Simulator". Signing uses
   the owner's Apple Developer team.
4. Ads: create the iOS AdMob app and units, then make `AD_CONFIG` in `ui/js/ads.js` platform-aware
   (`Capacitor.getPlatform() === 'ios'`).
5. Purchases: App Store Connect products with the IDs above, the Paid Apps agreement, the RevenueCat iOS
   app, and `apiKeyIos` in `ui/js/revenuecat.js`.
6. Test on a device: saves persist after a restart, purchases (sandbox), ads (test mode),
   import/export through the Files app, safe areas, light/dark theme, all 7 languages.
7. Archive, TestFlight, then App Store review.

8. **Commit the generated `ios/` folder** (minus build output; Capacitor's own `.gitignore` inside it
   handles that) and write down anything that was set by hand in Xcode, so the owner can ship updates
   without you.

**Shipping an update to iOS (after the first release):** game changes live in `js/` and `ui/` and are
shared by both apps. On the Mac:

```
git pull
npm install                  # only when package.json changed
npm run build:mobile
npx cap sync ios
npx cap open ios             # Xcode: raise Version / Build, then Product > Archive > Distribute (App Store Connect)
```

Then submit the build in App Store Connect (or test it via TestFlight first). Only native changes need
iOS expertise: a new Capacitor plugin, Info.plist or entitlement changes, or signing problems.

**Things that differ from Android:**
- There is no back button; the in-app back arrows already cover navigation.
- WebView storage can be cleared by iOS under storage pressure. Saves use IndexedDB, and the
  Settings > Save export exists as a backup.
- Apple limits the review sheet to 3 prompts a year by itself.

## 8. Tests

```
node tests/run.js          # all suites (about 2.5 minutes); must be green before any build
node tests/test_xyz.js     # a single suite
# tests/mini-dom.js: the real screens on a tiny DOM, for tests that tap through a flow
```

Tests load the real engine files into a Node `vm` sandbox (the file list comes from
`scripts/build-mobile.js`) and call the game directly. No browser is needed. UI screens are tested by
rendering their HTML strings. When behaviour changes on purpose, update the test that pins it in
the same change.

## 9. Conventions

- Plain ES2017+ in classic scripts. No modules, no bundler, no framework.
- Match the surrounding code's style and comment density. Comments explain *why*.
- New player-facing text goes into all 7 language packs: engine strings in `js/i18n-*.js` (formal
  register), UI strings in `ui/js/i18n-*.js` (informal register).
- Game data that designers edit lives in the `.xlsx` workbooks; regenerate the matching `js/` file
  with the script in `scripts/` rather than hand-editing generated data.
- Don't commit build output (`dist/`, APK/AAB), `android/app/google-services.json`, signing files,
  `real-club-names.json`, or Office lock files (`~$*.xlsx`).

## 10. Where to read more

- `BUILD.md`: building the Android APK on Windows.
- `MONETIZATION_SETUP.md`: store, RevenueCat and AdMob setup steps.
- `DESIGN_DOC.md` and `docs/*.md`: feature designs (negotiation, reputation, Europe, internationals,
  dialogue, scouting, live match).
