# Football Math — handoff & working notes

A kids' football game where every play is a math problem. Built for Scott's 1st grader (great at + and −, ahead on ×, starting ÷), shared with a few friends. Live at **https://footballmath.pages.dev** (the link to share) and at the old address https://speiser11.github.io/football-math/ (GitHub Pages, deploys from `main`, root folder).

Read this first, then the file in `js/` for whatever you're changing (map in §2). Keep this file updated when anything below changes.

---

## 1. How it's built

- **Static site, no build step.** `index.html` is a ~30-line shell: it loads `css/style.css` and fifteen plain scripts from `js/` **in order** (`teams → core → audio → math → rewards → players → stadium → bodies → field → screens → game → save → family → coach → main`). They are classic scripts, not ES modules: they share globals, and a file may only *run* code at load time that uses things from files above it (calling later files from inside functions is fine). Every `<link>`/`<script>` has the same `?v=` number — **bump it on all of them when releasing** so phones don't mix cached old and new files. `snd/` holds recorded audio clips. `archive/` holds parked features that are **not loaded** by the page (currently player cards + locker room; see the header of `archive/player-cards.js` for how to restore). `manifest.json` + `icon-*.png` make "Add to Home Screen" work. `sw.js` is the service worker for **offline play** (v6.7): registered from an inline script at the bottom of `index.html` as `sw.js?v=…` (same number, so the usual bump installs a fresh cache). Page = network first (4 s timeout, then saved copy); every other file = saved copy first. It precaches every css/js the page links to, the fonts, icons and the `snd/` clips listed in its `EXTRA` array — **add new sound files or images there** (the Android app's self-update reads that list too).
- **Android / Fire tablet app (2026-12):** `android/` holds a tiny native app (one Java file, `MainActivity.java`, no Gradle) that shows the same game files full screen in a WebView. Reason: the Amazon Kids browser on Fire tablets would not run the game offline. The game files are built into the APK (works with no internet) and served at `https://appassets.androidplatform.net/`; Google Fonts are built in too. **When online, the app updates itself from the live site**: it compares the `?v=` in the live `index.html` with its own, downloads the css/js the page lists plus the files in `sw.js`'s `EXTRA` array, and switches to them the *next* time it starts. So normal releases to `main` reach the app with no rebuild. Rebuild the APK (`FM_KEYPASS=… android/build.sh` → `app/football-math.apk`) only when `android/` changes or to refresh the built-in copy. Download/install page: `app/index.html` (live at `/football-math/app/`). **The signing key is not in the repo** (Scott keeps `football-math-release.jks` + password); every APK update must be signed with it, or Android refuses to install over the old app. Without the key: uninstall + reinstall (restore progress with the backup code). Inside the app `sw.js` is never served (404) and links away from the game are blocked. App progress is separate from the website's. **Amazon Kids profiles:** on Scott's tablet the sideloaded app did not appear in Manage Content (2026-12), and Amazon says passing apps from a parent profile to a child's isn't supported. So it runs in the parent profile only; a store version (city names, invented players and numbers, no stadium names, no self-update) is the likely fix, for later.
- **No accounts, no analytics.** One optional online piece: family saving (§3, `js/family.js` + `server/`), off until a parent turns it on. Everything else lives in `localStorage` under key `footballMath1`: device settings at the top level, and one entry per kid in `saved.players` (see `js/core.js` for the shape). Progress survives a wipe through family saving or the **backup code** (§3). Scott approved family saving on 2026-12-28; don't send anything else off the device without asking him — kids under 13 play this (COPPA).
- **Rendering:** the field is a `<canvas>` drawn every frame (`draw()` / `drawPlayer()`) with a perspective "broadcast" camera. All UI around it is DOM.
- **Fonts:** Google Fonts (Saira Condensed, Saira, DotGothic16 for the halftime LED board).
- **Audio:** Web Audio API. Recorded clips for stadium sounds; synthesized 8-bit for jingles/UI. Built-in speech (speechSynthesis) was removed — it never played in the Claude iOS app and is unreliable on iPhone. Do not reintroduce TTS; if voice is wanted, use recorded clips (Scott has floated recording his own "Hike!", "Touchdown!").

### Running locally
```bash
python3 -m http.server 8765        # from repo root, then open http://localhost:8765
python3 tests/smoke_test.py        # plays a full automated game in headless Chrome (needs playwright)
```
`file://` won't load the sound clips (fetch is blocked) — always use a local server.

---

## 2. Code map

| File | Lines | Sections inside |
|---|---|---|
| `css/style.css` | ~170 | all styles |
| `js/teams.js` | ~85 | `LEAGUE`, `ROSTERS` |
| `js/core.js` | ~25 | `saved` (device settings), `newPlayer()` (shape of one kid's data), `me()` (current player), `helpers` |
| `js/audio.js` | ~130 | `sound`, `stadium sound engine`, `REAL STADIUM AUDIO`, jingles, theme, `unlockAudio` |
| `js/math.js` | ~150 | `PROBLEMS` (ladder, adaptive, hints, tap choices) |
| `js/rewards.js` | ~310 | `PRIZES` (`ITEMS`, `earnStar()`, `answerStars()`, `prizeChoices()`), `CELEBRATIONS` (`CELES`, `celebrate()`), `BALL TRAIL`, `PRIZE PICTURES` (`drawItem()`), star row / prize box / prize shelf |
| `js/players.js` | ~175 | `SAVE MIGRATION` (`migrateSave()`, `fixPlayer()` — runs at load, call stays at the bottom), `PLAYER PROFILES` (`playersModal()`), `BACKUP CODE` (`backupCode()`, `readCode()`, Settings rows) |
| `js/stadium.js` | ~120 | `WEATHER` (`WEATHERS`, `rollWeather()`, `weatherModal()`), `STADIUM` (`drawStadium()`, crowd `deck()`, `baked()` cache), `drawBench()`, `drawWeather()` |
| `js/bodies.js` | ~130 | `PLAYER BODY` (`drawBody()`, `kit()` colors), `MOVES` (throw, reach, hand off, snap, kneel, kick, punt), `tackle()`, `resetMoves()`, `drawPlayer()` |
| `js/field.js` | ~290 | `GAME STATE`, `FIELD + PLAYERS`, `BROADCAST CAMERA` (`draw()`), `PLAY ANIMATIONS` |
| `js/screens.js` | ~110 | `SCREENS`, `game screen` |
| `js/game.js` | ~365 | `THE SNAP`, `FLOW`, `defensive looks`, `defense`, `HALFTIME STAT ATTACK`, `end` |
| `js/save.js` | ~150 | `GAME IN PROGRESS` (`checkpoint()`, `saveAnswer()`, `resumeGame()`), `SAVE STATUS`, `BACKUP LINK`, `STARTUP` (`openGame()`, `catchUp()`) |
| `js/family.js` | ~260 | `MERGING` (`mergeKid()`, `applyFamily()`), `SCRAMBLING`, `SYNC` (`familySync()`), turning on / joining / leaving, `FAMILY BOARD` |
| `server/` | ~70 | `worker.js` (site + family saving, runs on Cloudflare Pages) + `schema.sql` (D1 table). Not part of the website |
| `js/coach.js` | ~110 | Coach's Corner (`coachCorner(tab)`): read-only parent view of `me()` |
| `js/main.js` | 2 | `openGame()` (save.js) → `startScreen()` |

Details by section (search for the banner comment):

| Section | What's there |
|---|---|
| `LEAGUE` | `TEAMS` — all 32 NFL teams: city, name, colors (`c1` main, `c2` accent, `h` helmet), stadium |
| `ROSTERS` | QB / RB / 3 WR / K per team as `[number, name]`, from Ourlads depth charts on 2026-11-22. Will go stale — refresh each season |
| `saved settings` | `store` + `saved` defaults: `grade, stepId, win, ansMode, music, qLen, pclock, sound, opp, homeT, awayT, record, facts`, plus `v` (save version). `SAVE_VERSION` lives here; old data is upgraded only in `migrateSave()` |
| `sound` / `stadium sound engine` | Synth primitives `osc()`, `nz()`, legacy synth sounds (`*_syn` fallbacks) |
| `REAL STADIUM AUDIO` | `SND` map → `snd/*.mp3`, `loadSamples()`, `playS()`, wrappers `roar() aww() hit() boot() whistle() horn() claps() crowdBed()` that fall back to synth if a clip is missing |
| `8-bit jingles` / `menu theme` | `chip()` sequencer, `fanfare()` (TD), `winJingle()`, `loseJingle()`, `ding()`, `bonk()`, looping menu theme `musicStart()/musicStop()` (original composition — don't swap in a real copyrighted theme) |
| `musicStart/musicStop` | Menu theme plays through its own gain bus (`MUSBUS`); `musicStop()` fades and drops it so already-queued notes stop too. `musicStart()` does nothing unless `musicOn()` (Sound on **and** `saved.music`). The title screen's 🎵 button (`#tsnd`, top right) toggles **only** the title theme (`saved.music`); Settings → Sound and the in-game 🔊 still control all sound |
| `unlockAudio` | iPhone audio unlock: runs on every tap; sets `navigator.audioSession.type='playback'`, resumes AudioContext, keeps a silent looping `<audio>` playing. **That silent track is what makes sounds play on Scott's iPhone — don't remove it.** |
| `PROBLEMS` | Generators (`pAdd pTens pAddRe pAddDD p3 pMul pMulBig pDivR …`), the **`STEPS` ladder** (21 skills K→4th, each `{id, g, tag, f}`), `SI` (id → position), `GRADES` (start step **id** per grade), `curStep()/setStep()/resetLadder()`, `mathBand()` (size of extra-point / field-goal questions), `migrateSave()`, `stepFor(diff)` (which step Run/Pass/Bomb draw from), `playTag()`, `adaptRecord()` (step up/down), `gen()` with repeat-avoidance (`norm()`, last 12 facts) and missed-fact replay (after ≥4 other problems), `choicesFor()` (tap-mode distractors), `hintHTML()` hint pictures |
| `GAME STATE` | `G` (per-game state), `newGame()`, `spotText()`, `ord()`, `factLog()` |
| `FIELD + PLAYERS` / `BROADCAST CAMERA` | Formations (`OFF_POS`, `DEF_POS`, kick/punt variants), `setFormation()`, animation engine (`runAnim`, keyframes `kf`, `BALL.segs`), `draw()`, jersey numbers from rosters |
| `PLAY ANIMATIONS` | `animPlay(side, losPos, spec)` — kinds `run pass bomb inc int sack fg punt`; `confetti()` (`celebrate()` is in rewards.js) |
| `SCREENS` | `startScreen()` (two main dials only: Grade + Opponent, with ladder status `ladderText()`; Quarter length, Play clock, Sound, Answers and ladder reset live in Settings; 🎵 top right mutes just the title music), `teamPicker()`, `gameScreen()`, `updateBoard()`, `lower()` ticker |
| `THE SNAP` | `ask(problem, opts)` → Promise `{ok, fast}`. Keypad (up to 4 digits) or 4 tap buttons (`useTap()`), optional play clock (`opts.clock`), "Film room" hint, feedback screen. Records stats, missed facts, `factLog()`. **`recordAnswer(p, ok)`** is the one place an answer is scored (stats, missed-fact replay, fact log, ladder); Stat Attack uses it too |
| `FLOW` | `goTo()`, `quarterBreak()` (halftime → Stat Attack, OT), `startDrive()` |
| `defensive looks` | `LOOKS` (blitz / box / deep), `chooseLook()`, `LOOK_POS` (defenders visibly line up differently), `callPlay()`, `runPlay()` — outcome table: right answer + right call = big play |
| `defense` | `OPP` difficulty table, `defense()` — opponent drives play-by-play with real downs; each snap is one problem |
| `HALFTIME STAT ATTACK` | `statAttack()` — retro LED "match the team to the yards" puzzle, reward = better starting field position |
| `end` | `endGame()` — score, accuracy, practice list of missed facts |

Problem objects look like `{text, answer, key, vis, diff, story?}`. `key` is the fact id (`"7x6"`, `"12/3"`, `"8+5"`); `vis` drives the hint (`add sub up sub2 tens col mul mtens split div divr ldiv`). `gen()` also sets `step` and `adapt:true` (only `adapt` problems move the ladder — extra point / field goal don't).

---

## 3. Gameplay as it stands (v7.7)

- **Offense:** before each snap the defense shows a look (Blitz / Stacked box / Deep coverage) with a coaching tip. Player picks Run (easy math) / Pass (medium) / Deep Bomb (hard). Right answer + right call = big gain; right answer + OK call = small gain; Deep Bomb vs Blitz risks a sack; a **wrong** Deep Bomb can be intercepted. 4th down: go for it, punt, or field goal (in range).
- **Defense:** opponent drives one play at a time; each snap = one problem. Right answer usually stops the play; the `OPP` setting (Easy/Normal/Tough) sets how often they make a play anyway (`luck` 0.03 / 0.25 / 0.30). Tuned by simulation so a ~95%-accurate kid on Normal gives up roughly one score a game.
- **Math ladder (v6):** one continuous ladder of 21 steps, K → 4th (`STEPS`). The **Grade** setting (K/1st/2nd/3rd/4th) only picks the starting step (K=3, 1st=7, 2nd=11, 3rd=15, 4th=19, 1-based). Pass = current step (sometimes 1–2 below), Run = 4–5 steps below (review), Deep Bomb = always one step above. Defense draws Run/Pass problems. At grade starts this reproduces the review / on-grade / stretch table that used to be in the roadmap.
- **Adaptive:** rolling window of the last 10 ladder answers (`saved.win`, all play types together). 9+ of 10 right → step up (ding + "LEVEL UP!" on the feedback card and ticker). 4 misses in the window (≤60%) → quiet step down. The window clears after every change. `saved.stepId` persists, so the next game starts where he left off; the start screen shows "Math step N of 21: <skill>". Picking a different grade restarts the ladder at that grade; Settings → "Restart at … grade start" does the same for the current grade.
- **Answers:** Settings → Answers: Auto (Tap for K–1st, Type for 2nd+), Tap (4 big buttons, keys 1–4 on a keyboard), Type (keypad). Tap distractors come from `choicesFor()`: ±1/±2, ±10, swapped digits, neighbor facts (7×6 → 7×7, 6×6), wrong-operation answers; remainders only offer values below the divisor. Never negative, never duplicated.
- **Players (v6.3):** "Who's playing?" button on the start screen (helmet + name). Up to 6 kids per device, each with their own grade, ladder step, answer mode, opponent level, teams, record and fact stats. Sound, music, quarter length and play clock are shared by the device. Rename/remove are under "Parents" in that dialog. Old saves become "Player 1". Code reads the current kid with `me()`; never put per-kid data at the top level of `saved`.
- **Backup code ("game password"):** Settings → "<Name>'s backup code", e.g. `J8DC-5EX5-XXJX-FZNC-FT5P`, plus Copy and "Enter a code" (shows what the code holds and asks before replacing the current player's progress). Holds grade, ladder step, both teams, opponent level, answer mode, W-L-T record, prizes won and stars toward the next one; **not** the name or fact stats. Format 2 (v7.0) is 20 characters: 84 data bits (scrambled) + CRC-16 in Crockford base-32; format 1 codes (16 characters, no prizes) still work and leave the player's prizes alone; any single mistyped character is rejected (tested over 99,200 typos), and O/I/L, lowercase and spaces are accepted. **`CODE_STEP_IDS`, `CODE_TEAMS` and `CODE_ITEMS` are append-only** — reordering them breaks every code already written down. For new data, bump `CODE_FORMAT`, add its `CODE_FIELDS` entry and keep reading the old ones (length tells them apart).
- **Stars and prizes (v7.0):** the kids love winning small things; Scott wanted them *earned* (win / good math), not random. A star for: finishing any game, winning, 5 right in a row (once a game), beating a tricky fact (a `troubleFacts()` fact that rises to 80%+; once a game), each level up. Saved the moment it's earned, never taken away. **Every 5 stars = pick 1 of 3** (`prizeChoices()`: same 3 until one is taken; scuba and the dunk are always offered until won). 12 prizes in `ITEMS`: 7 touchdown celebrations (scuba is the kids' favorite), 2 ball trails, 3 team looks; one of each kind on at a time (`gear`), changed on the prize shelf. The start screen shows one star row / "Open your prize!" button. Players are only ~50px tall, so gear must change the whole outline (capes, giant heads), and `draw()` zooms in on the scorer during celebrations (`cam.z`). Prize pictures use the same drawing code as the field. Save v6 gave one star per game already played, up to 5. **New prize:** add to `ITEMS`, draw it (`CELES` / `drawTrail()` / `drawPlayer()`), and append its id to `CODE_ITEMS`. Next ideas: trophies, a "win 5, play a championship" mini season.
- **Graphics (v7.1):** Scott picked the "Sharp" look from mockups (also tried: pixel, cartoon). Players have jointed arms and legs, a stride matched to distance covered, stances, and named moves that `animPlay()` starts with `act(player,'throw')`. The QB is locked facing downfield (`a.lock`) while he drops back, and the ball leaves from over his head (`z0`/`z1` on a `fly` segment = height at each end); without those two a throw looks like a hike. `THROW_AT` / `KICK_AT` = ms into the move when the ball leaves. Tackles knock both players down, with a small camera shake (off for reduced motion).
- **Goal posts and kicks (v7.6):** `post()` in `draw()`. The crossbar runs across the end line (y), wider than real (`POST_W`) and turned a little toward the camera, because a true side view looks like one pole. The near upright is drawn after the ball so good kicks pass between the two. A miss bounces off the post or lands short; a kick that sails wide looks good from the side.
- **Stadiums (v7.1):** `TEAMS[..].place` = `dome`, `city` (skyline) or `bowl`, set at the end of the team list in teams.js. The scoreboard shows the stadium name.
- **Weather (v7.1):** button on the start screen; per kid (`weather`, not in the backup code). "Surprise me" (default) picks a new one each game, never the same twice in a row. Dome teams also have "Roof closed"; any other weather opens their roof, so kids with a dome team still get snow. Looks only, no effect on play.
- **Saving (v7.2):** a kid lost a game by closing the page, and Scott stopped trusting saves, so treat this as the most important feature.
  - **Game in progress:** `me().game` = a copy of `G` + what happens next. `checkpoint(next,arg)` runs as soon as a play's result is decided (before the pause or animation after it); `saveAnswer()` after every answer. Start screen shows "▶ KEEP PLAYING"; "New game" asks first. Not in the backup code. **New flow step in game.js? Add a `checkpoint()`** and run `tests/crash_test.js`.
  - **Two copies:** every `store.set()` writes localStorage (read back; `store.ok` false → red warning on the start screen) and IndexedDB. At startup the newer `savedAt` wins; a blank copy never beats a real one. Both live in the same browser, so clearing site data removes both: only the backup code or link survives that. `navigator.storage.persist()` is requested on the first tap.
  - **Two tabs / home screen icon + browser:** `store.set()` refuses to write over a newer save and `catchUp()` loads the newer one.
  - **Backup link:** Settings → "Send backup link" = `…/#restore=<name>~<code>` (after the #, so never sent to a server). Hidden in the Android app, which can't be opened by a link. The start screen reminds a grown-up every 5 finished games (`BACKUP_EVERY`, `backedUp`).
- **Family saving (v7.3):** optional; a random 16-character **family code** (in a link, `…/#family=CODE`) is the only key. **It only shows at the new address and in the Fire app** (`FAMILY_URL` in family.js; hidden on the old GitHub address and localhost). Friends use the normal link: they save on their own device, and can start their own separate family.
  - The save (nicknames included) is encrypted on the device; the server stores a hash of the code and an unreadable blob. Lost code = lost online copy. Never log or commit a family code.
  - **Merging:** what changed on this device since `saved.family.base` is added to what's online (`w/l/t`, stars, fact and skill counts add; prizes are a union; settings: whichever changed, else last played). `pend` + `seen` stop double counting when an answer gets lost. A game in progress is shared too (since v7.4); the one being played right now on a device is never replaced. Sync runs about 6 s after a change. **New per-kid field? Handle it in `mergeKid()`** (otherwise the online copy wins) and run `tests/family_test.js`.
  - **Tablets that forget (v7.4):** on Scott's Fire tablet the game came back empty after closing the browser, with cookies allowed. Likely the browser erases site data on close (not confirmed). Fix: a "home" link, `…/#home=CODE`, to bookmark; on an empty device it brings the family back with no taps, on a device with its own progress it asks first. After joining, Amazon tablets (`AMAZON`, by user agent) get it in the address bar (no pop-up since v7.7); elsewhere it's Settings → "Tablet forgets?". Never send a home link to friends: it opens the family without asking.
  - **`sw.js` must never touch `/s/…`** (v7.5): in v7.3 and v7.4 it saved the family data like any other file and kept answering with the old copy, so tablets stopped seeing each other's progress.
  - **Family number (v7.7):** Scott lost the long code and wanted something the kids can type themselves. A parent picks 4–8 digits (`pickLogin()`); "Join family" at the top of the start screen takes it (`signIn()`). PBKDF2 turns it into a key; under it the server holds a second small encrypted record with only the long family code (`readLogin()` / `putLogin()`); long codes and links still work. `saved.family.login` = {pin, key}, shared through the family save and shown in Settings. Obvious numbers are refused (`easyPin()`), since friends use the same site. **The server allows 20 wrong tries an hour per place** (`misses` table: a hash of the address, dropped after the hour) and tells small records by size (`NOTE`), so joined devices keep syncing. **Don't change the salt text or the iteration count**: every number would stop working.
  - **Signing back in with an old save (v7.7):** `rejoinKid()` takes the higher counts, and settings + game in progress from whoever played last. Before this, an old device could overwrite a newer game when it joined.
  - The old address looks identical but never shows family saving, which can look like being signed out.
  - Kids are matched by `id` (save v9). Joining with the same name but a different id asks: add together, or use the family's.
  - **New address (2026-12-29): https://footballmath.pages.dev**, a Cloudflare Pages site in Scott's account running `server/worker.js`. It serves the game files from `SITE_SRC` and family saving at `/s/…` (D1 database `football-math-save`). A Worker with that same name only runs the daily cleanup. Set up or update with `server/deploy.sh`. It follows GitHub Pages, so a normal push to `main` updates both addresses. Run `server/deploy.sh` only when `server/` changes. Scott didn't want a "We moved" notice on the old address for now. Don't touch the other project in that account. Moving also means everyone starts over (saves belong to the address), which Scott wanted; the old address keeps its saves and must keep working, because the Fire app updates from it.
  - Removing a player removes them on all the family's devices. Families unused for 18 months are deleted by a daily job.
  - "Our family" board shows record, stars and prizes, with no ranking and no math levels, on purpose (a younger sibling shouldn't look behind).
- **Slow tablets:** crowd, bench, skyline and lights are drawn once and reused (`baked()`; cleared each game). `watchSpeed()` lowers the resolution, then the snow/rain, if frames stay above 30 ms. Don't add `shadowBlur` or big gradients to per-frame drawing.
- **Coach's Corner (v6.4):** "📋 Coach's Corner" button on the start screen (no parent gate; it's read-only). For the current player: stat tiles (math step, % right in the last 5 games, record), the ladder with recent moves up/down, **How it's going** (per-skill accuracy bars with ✓ going well = 85%+ over 8+ answers / ! working on = under 70% over 6+), **Practice these** (most-missed facts, 2+ tries, under 80%), a **fact map** (× 2–10 and + 1–10; − and ÷ fold into their fact family; ✓ mastered = 3+ right & 80%+, ! needs practice = 2+ misses & under 60%, • learning; tap a square for its numbers), and the last 10 games. Status colors always come with an icon and a word. Data it reads: `facts` (now all four operations, numbers ≤ 12), `skills`, `games`, `ladderLog` — the last three started being recorded in save v4, so older games don't show there.
- **Practice facts (v6.5):** `troubleFacts()` (math.js) = the kid's most-missed facts (2+ tries, under 80%), shown in Coach's Corner → "Practice these". Two ways they get used:
  - **In games** (per-kid switch `focus`, on by default): `gen()` serves one on `FOCUS_RATE` = 25% of Run/Pass/defense problems (never Deep Bomb), built by `factProblem(key)`, with a "⭐ Practice fact" badge. They have `focus:true, adapt:false`: counted in `facts` and game stats, **never in the ladder window**, so working on weak facts can't drop his step.
  - **Practice drill** (`practiceDrill()` in coach.js): "⭐ Practice drill" button → "Practice Field": 10 questions from the list, no football, a missed fact comes back later in the same drill, 🏈 per right answer. Uses `ask(p,{noStat:true})` and logs only `facts` (no game stats, no ladder, no record).
- **Film room hint (v6.6):** the 🎬 button during a question shows `hintHTML(p,false)`: the same picture/strategy but **never the answer** (Scott's son figured out the old one just printed it). The worked answer (`hintHTML(p)`, reveal) only appears on the "Almost! Let's look" card after a miss.
- **Title music** is on by default. Phones play no sound until the first tap, so the 🎵 button says "Tap for music" until then and a tap starts it rather than switching it off (that was why it seemed off by default). Save v4 turned music back on once for everyone.
- **Clock:** 2/3/5-minute quarters, halftime Stat Attack, overtime if tied.
- **Play clock:** optional, **off by default** — Scott's son may know an answer but type slowly. When on, beating it = +5 yards (offense) / sack (defense). Never a penalty.
- **Removed on purpose** (Scott found them clutter for a 6-year-old): player cards / locker room / ratings (**parked in `archive/`, planned to return**; card progress was never live, so nothing was lost), Coach's Bonus field-math questions, Momentum + Boost meter, win-probability bar, announcer voice, frequent whistles.

---

## 4. Roadmap

**A, B and C below shipped in v6** (see §3 for how they ended up). Kept for the reasoning; tune from here.

### A. Grade-level math (replace Rookie / Pro / All-Pro) — done
Settings pick a **grade** instead of a generic level. Each grade maps the three play types to *review / on-grade / stretch*, loosely following Common Core:

| Grade | Run (review) | Pass (on grade) | Deep Bomb (stretch) |
|---|---|---|---|
| K | count on, + within 5 | + − within 10 | + within 20 |
| 1st | + − within 10 | + − within 20, +10s, 2-digit + 1-digit | ×2, ×5, ×10 as groups/arrays |
| 2nd | + − within 20 | 2-digit + − with regrouping (within 100) | × tables 2–5, ÷ by 2, 5, 10 |
| 3rd | 2-digit + − | × / ÷ within 100 (all tables) | 3-digit + −, ×6–9, ÷ with bigger facts |
| 4th (stretch) | × / ÷ facts | multi-digit × 1-digit | ÷ with remainders |

- **Grade is a starting point, not a ceiling.** Adaptive steps (B) keep climbing past the selected grade into the next grade's skills (and drop below it if needed). Deep Bomb always stays one notch above the current step. Reason: Scott's son is in 1st grade but already does harder multiplication — a 1st-grade cap would hide ×6–9 from him.
- Defense problems: mix of review + on-grade (no stretch).
- Halftime Stat Attack numbers should scale with grade too.
- Scott's son: probably **1st grade with stretch**, or 2nd.

### B. Adaptive difficulty ("progressively harder or easier") — done (one shared window, not per play type)
- Split each grade into ~5 sub-steps (e.g. 1st: +within 10 → +within 20 → +10s → 2-digit+1-digit → ×2/5/10 intro), chained into one continuous ladder K → 4th so a kid can climb across grade lines.
- No manual difficulty setting inside a grade (decided with Scott): the start screen has just **Grade** (the math) and **Opponent** (the football). Optional parent-only "start step" at most.
- Track a rolling window (last ~10 answers per play type). ≥90% right → step up; ≤60% → step down. Keep it quiet — a small "Level up!" moment at most, never a "too hard" message.
- Persist per-device in `saved` so the next game starts where he left off. Show the current step on the start screen for the parent.

### C. Answer mode: **Tap cards vs Typing** — done
- Setting: *Tap* (4 big answer buttons) / *Type* (current keypad). Default Tap for K–1st, Type for 2nd+.
- Distractors must be plausible, not random: answer ±1, ±2, ±10, swapped digits (e.g. 42 ↔ 24), neighbor fact in the same table (7×6 → 7×7=49, 6×6=36). No duplicates, no negatives.
- Still log right/wrong the same way; play clock still optional.

### Possible follow-ups to v6
- Watch how fast the ladder moves for Scott's son. If it's too slow/fast, change the window (10) or thresholds in `adaptRecord()`.
- Halftime Stat Attack only has 3 sizes (keyed off the step); could scale more finely.
- "Coach's report" could show the step history.

### Next up candidates (Scott, 2026-11-25)
- **Backup code ("game password")** — DONE in v6.3 (see §3). Original notes: Like old console passwords: a short code a parent writes down that restores a kid's progress on any device if storage gets wiped (Safari clears it, new phone, etc.). Ideas: encode the essentials only (grade, ladder `stepId`, W-L-T record, answer mode, team; later season + cards) into ~10–14 characters from an unambiguous alphabet (no 0/O/1/I/L), with a checksum so a typo is caught instead of loading garbage. Restore from Settings ("Enter code"). No server needed. Fact stats are too big for a short code — leave them out or offer a separate long "full backup" text.
- **Player profiles** — DONE in v6.3.
- **Coach's Corner** — DONE in v6.4. Original idea: times-table mastery map from `saved.facts` (green mastered / yellow learning / red needs practice), ladder step history. The old map drawing is in `archive/player-cards.js` (`factState()` + the grid in `lockerRoom()`).

### Coach's Corner ideas not built yet (2026-11-25)
- **Parent start-step override** (pick an exact ladder step, not just a grade start).
- ~~"Practice the 7s" mode~~ — DONE in v6.5 (drill + practice facts in games).
- **Weekly summary:** time played, answers per day, streak of days played.
- **Share/print the report** (e.g. for a teacher) — render the Corner to a printable page.
- **Speed per fact** (seconds to answer); mastery = right *and* quick.
- **A parent gate** if anything editable is ever added here (e.g. "hold for 2 seconds"; a math question won't stop these kids).

### Later: player cards + season mode (Scott wants both eventually)
- **Player cards** are parked in `archive/player-cards.js` / `.css` (working; checked against v6). Bring back as a reward layer once the core math loop feels right.
- **Season mode** (a set number of games, standings, a playoff/championship, then a fresh season). **Can be fully local** — same `localStorage` as today, no server needed. A server is only needed for: the same season on several devices, several kids' profiles synced across devices, or friends' leagues.
  - Recommended path: (1) local seasons; (2) a parent-only **"Backup code / Restore"** (export `saved` as text or a QR code, import on another device) — moves progress without accounts; (3) only if really wanted, a backend (e.g. Supabase/Firebase) behind a **parent** login. Step 3 means accounts for kids under 13 → COPPA (verifiable parental consent, privacy policy, data deletion), so avoid it unless sync is essential.
  - Also worth adding with seasons: **player profiles on one device** (pick "who's playing"), since today one device = one ladder step + one record.

### Also worth doing (lower priority)
- ~~**Resume a game**~~ — DONE in v7.2 (see Saving in §3).
- ~~**Works offline**~~ — DONE in v6.7 (`sw.js`). Kids play it in the Amazon Kids browser on Fire tablets (Scott, 2026-12), which is why this mattered.
- **Coach's Corner** — built in v6.4 (see §3). Original note: `saved.facts` still records right/wrong per × fact (`{"6x7":[right,wrong]}`) but nothing shows it. A simple "Coach's report" (the old times-table map idea, without player cards) could read it. The old drawing code (`factState()`, `lockerRoom()`) was deleted in the v6 cleanup; it's in git history (commit `ae9d1df`).
- **Dad vs kid / sibling mode** — two players, one device, each at their own grade.
- **Recorded voice clips** (Scott's own) for "Hike!", "Touchdown!", "First down!".
- Code health: done in v6 (dead code removed, `index.html` split into `css/` + `js/`).

---

## 5. Things to keep in mind

**Rules that keep the code from drifting (added in the v6 cleanup):**
- **Releasing? Bump `?v=`** on every `<link>`/`<script>` in `index.html` **and the `sw.js?v=` registration** (all the same number; `sed -i 's/?v=OLD/?v=NEW/g' index.html` does all of them). Otherwise a phone can run a cached old `js/` file with a new one and break.
- **New file in `js/`?** Add it to `index.html` in the right spot of the load order, and list it in §2.
- **Ladder skills are referred to by `id`, never by position.** To add a skill, insert `{id, g, tag, f}` anywhere in `STEPS`; saved progress, grade starts and `mathBand()` all key off ids, so nothing shifts. Never write `curStep() < 7`; write `curStep() < SI.mul2510`. Don't rename or delete an id without a `migrateSave()` step for it.
- **Changing what's saved?** Bump `SAVE_VERSION` (core.js) and add one `if(v < N){…}` block to `migrateSave()` (players.js); per-kid fields also go in `newPlayer()` and get validated in `fixPlayer()`. Don't patch old saved data anywhere else.
- **Every scored question goes through `recordAnswer()`** (via `ask()`, or directly like Stat Attack). Only problems from `gen()` (`adapt:true`) move the ladder.
- **Removing a feature?** Don't leave it switched off in the live code. If it may come back, move it to `archive/` with a how-to-restore note; otherwise delete it (git history keeps it). Clean up its saved keys in `migrateSave()`.


- **Audience is a 6–7 year old.** Big tap targets, no harsh failure (wrong answers show a dot-picture hint and the play still runs), short text, no reading-heavy screens, nothing that punishes slow typing.
- **Real NFL teams and player names** are used knowingly for a small friends-and-family game: free, no ads, shared by link only. If it ever goes broader or makes money, switch to fictional teams/players first (team names are trademarks; player names in a game that depicts them playing are a right-of-publicity issue — see the EA/Keller line of cases).
- **Sounds:** `snd/` clips are from Mixkit (free license), trimmed and loudness-matched with ffmpeg. Two source clips were unused. Keep clips short (crowd reactions ≤ 2s except the TD roar).
- **iPhone audio is fragile** — test any audio change on a real iPhone (silent switch on and off).
- **Testing:** `tests/smoke_test.py [w h tag secs grade auto|tap|type]` plays a whole game (picks the right call ~80% of the time, answers ~92% right, in either answer mode) and reports score, accuracy, start/end ladder step and JS errors. Run it after gameplay changes. After any change to saving or game flow also run `node tests/crash_test.js 1` (closes the page at random moments) and `node tests/save_test.js /tmp` and `node tests/family_test.js /tmp` (several pretend tablets against the real server code) and `node tests/family_offline_test.js` (the same with `sw.js` on; run it after any change to `sw.js` or the server). If Playwright's own browser isn't installed, set `CHROMIUM_PATH` to an existing Chromium binary. For balance changes, simulate drives in Python first (that's how the `OPP` numbers were tuned).
- **Deploy:** push to `main` → GitHub Pages updates in ~1 minute. There is also an older copy as a Claude artifact; GitHub is now the source of truth.
