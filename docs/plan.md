# Plan and handoff

Where the project stands, what to build next, and how. Written so that work can
continue in a fresh session with no other context. Update it when a step lands.

## Start here (next session)

1. **The strategy session is done** (November 2026, decisions #23–#38). Read
   [`strategy.md`](strategy.md) for the results: the coach's feedback on the vertical-stack
   plays, the first coaching vocabulary, and the order of work. **Focus: the vertical stack
   only, for now.**
2. **Built:** the authoring loop (strategy.md step 2: `npm run play`, Phone preview,
   [`play-authoring.md`](play-authoring.md)) and the vertical stack setup and quick fixes
   (step 3: the new setup, marks after the catch, relative positions), and motion and
   throws (step 4), in three pull requests:
   1. ~~no stopping between steps, and plants where a run changes direction~~ (built);
   2. ~~defenders reacting a beat late and losing ground on a plant~~ (built, with first
      guesses). The coach picks the values on the comparison page,
      https://willhea.github.io/ultimate_playbook/#compare=defense (the same cut side by
      side, three delays × two chasing paces), and says a letter A–F;
   3. ~~throws: catching on the run, release "on the plant", and the throw words~~ (built).
      The coach compares "released on the plant" with today's late release at
      https://willhea.github.io/ultimate_playbook/#compare=release and says a letter A–D.

   4. **"Back cuts under, then deep" rebuilt with everyone moving** (built, December 2026;
      decisions #40–#42), the model for the other plays:
      - **Rules** (`engine/src/rules.rs`), checked in tests and by `npm run play`: a throw stays
        clear of defenders, the receiver beats their defender to the disc, whoever catches it soon has a dump, everyone has a job. The three horizontal plays are still listed in
        `TO_REBUILD` in `rules.test.ts`; a rebuilt play comes off the list.
      - **Disc flight** (`engine/src/flight.rs`): slows down, curves late.
      - **Part of a step** (`Frame.timing`, fractions; `start`/`finish` in seconds in a script):
        a player waits, runs, then stands. Their defender follows, a reaction later. The
        editor keeps it but has no control for it yet.
   5. **Defenders take position** (built, December 2026; decision #46), in
      `engine/src/defenders.rs`. When the disc moves, or their player shifts without cutting
      (under 5 yd/s), a defender goes back to the spot the setup would give them, worked out from
      their player, the disc and the open side, as far as they can run (7.5 yd/s). They go
      when the disc is thrown. A handler behind the disc is guarded as the dump is. A
      defender whose player cuts still chases a step behind, a beat late, and the
      receiver's defender still marks after the catch. The speeds are first guesses.

   6. **Six throws to look at** (built, December 2026; decision #42): `#compare=throws` plays an
      outside-in flick, inside-out flick, backhand, flick huck, hammer and scoober side by side,
      from above and from the side. Distances and hang times are from a simulation; the bend and
      height are the app's own. Known difference from the simulation: the app sends flicks
      (short and long) about 1 yd higher. The coach's
      answer: mostly good, but more curve, and the hammer and scoober fly their own way.
   7. **More curve, and hammers and scoobers turned over** (built, December 2026; decision #42):
      throws curve half again as much (`CURVE` in `throws.ts`), and a step stores which throw it
      is (`Frame.throwKind`). `overheadTilt` in `flight.ts` turns a hammer or scoober over, for
      the board and 3D alike. The coach picked B at `#compare=curve` (A–C) and
      checks the overheads at `#compare=overheads`. Bends set by hand in the plays are unchanged,
      apart from two flicks to a cut under, which now take the usual curve. The editor can't set which throw it is yet.

   8. **The formula for a cut** (built, December 2026; decisions #51–#53), the coach's
      correction to that play: separate from the stack, fake from where the disc could come in or
      go deep, then cut the other way at an angle. O7 fakes out and cuts in; O6 fakes in and cuts
      out to the near corner, for an easy throw. Four new rules check it for vertical stack cuts.
      The coach approved the other players' jobs. Defenders who bite are placed by hand for now.

   9. **The other three vertical plays rebuilt** (built, December 2026; decisions #41, #51–#53):
      cuts follow the formula and everyone has a job. All four vertical plays keep every rule. The dump rule now leaves out a player who
      has already moved the disc on with a short pass, as in the dump and swing.

   10. **Shorter set-ups, and a stack that stays put** (built, December 2026; decisions #54, #55,
      #57, #60, #68): cutters separate with one straight run, clear of the defenders (#64). In "Clear, then the next cut" the
      first cut is a real one that's covered. After a swing to the break side, O7 cuts from the
      back and the stack holds. Defenders no longer step out of a cutter's way (#60),
      and nobody runs through one or sets a pick (#68).

   11. **Short fakes, and the read** (built, December 2026; decisions #65–#67): cutters fake with about three
      hard steps, then go where the defender isn't. Three plays start alike and show the three answers:
      cut in, go deep, or clear and go back to the stack. Three rules check it.

   **Next:** the coach's corrections to those plays, and perhaps the same three answers for the second cutter. Then the horizontal plays, which have
   their own rules (#44). Keep to the basics (#43). Still open with the coach: the
   release letter.
3. **3D view** (decision #39), in small pull requests:
   1. ~~a Board / 3D switch in the watch view, with free, behind-the-disc and sideline
      cameras~~ (built);
   2. ~~"Thrower's eyes" (wide enough to see the mark and the cutter together) and "With the
      cutter" cameras~~ (built). Both cut to the next player at a catch;
   3. ~~3D in the editor (it keeps your angle while you edit; players are still moved on the
      board), and links that open straight in 3D (`&view=3d`, "Open in 3D" when sharing)~~ (built);
   4. ~~the disc turns as it flies~~ (built): flicks and backhands lean into their curve, more as
      they go; hammers and scoobers turn over (`DiscView.tilt`) and are let go overhead. The top
      has a green print and the underside is yellow, so you can tell which way up it is.
   5. ~~players you can tell the front of from the back~~ (built, `src/three/kit.ts`): a face and hair
      instead of a cap, a number on the back and a smaller one on the chest.
4. **Stall count** (built, December 2026; decisions #61, #62): 1 to 10 in the corner, on the board and in 3D,
   redder toward ten. Reaching ten is an error, shown in the editor too. What to look for at each
   count is in `play-authoring.md`.
5. **Drawing on a play** (built, December 2026; decision #70), in `drawing.ts` and `Draw.tsx`. Possible next
   steps: Claude's own version drawn on the same play, and drawings shown in the editor.
6. The live app is https://willhea.github.io/ultimate_playbook/. Every merge into `main`
   publishes it, then checks it's being served.

## Where we are (November 2026)

- **Specs:** [`01-app-spec.md`](01-app-spec.md) for the tool (its §10 has a status table), plus [`02-video-series-spec.md`](02-video-series-spec.md) (parked) and [`03-3d-technique-videos-spec.md`](03-3d-technique-videos-spec.md) (not started). Decisions so far are in [`00-open-questions.md`](00-open-questions.md).
- **Research:** [`research/stacks.md`](research/stacks.md) covers the vertical and horizontal stack. [`research/disc-flight.md`](research/disc-flight.md) lists what we assume about throws, and which parts are measured, simulated or guessed.
- **App:** [`app/`](../app/), a laptop-first web app (React, TypeScript, Vite, SVG field).
  - Building a play: numbered players with automatic facing, defenders who follow their player, step-by-step plays, curved runs and throws.
  - Watching it: playback, a close-up view, Present mode, and a watch view made for phones, on the board or in 3D. The watch view always shows both sidelines, and on a phone held upright the play attacks up the screen (decision #58); **Rotate** switches it on any device (decision #69).
  - Keeping and sharing it: undo/redo, autosave, import/export, share links that carry the whole play, and a public playbook of the seven built-in plays (four vertical stack, three horizontal stack).
  - Live at https://willhea.github.io/ultimate_playbook/, published on every merge into `main`.
- **Rust engine:** [`engine/`](../engine/README.md) moves the players and the disc, places the defenders, and checks plays and the coaching rules (decision #50). The app runs it as WebAssembly; files in `app/src/model` like `engine.ts` and `rules.ts` only ask it questions. To change how plays move or a rule, change the Rust. The numbers are at the top of each file: how much throws curve is `CURVE` in `throws.rs`, and hammers and scoobers are in `flight.rs`.
- **Private preview link:** https://claude.ai/artifact/HqEAW4ffwiQ3BZGMWdpdaJ (only the owner can open it; for sharing, use the live app). Publishing steps are under "Working notes" below.
- **Tests:** the engine's own tests in Rust, unit tests (a few seconds, including two fuzzers) and browser tests (about half a minute). No counts here: they change in every pull request, and made each one conflict with the next. CI runs them all on every pull request and on `main`.
  - Mutation testing: Stryker catches 74% of planted bugs across the logic (78% on the newest code); see the audit in section 1.
  - Testing rules are in the app README.
- **Branches:** `main` holds the released code and is protected: a pull request can't merge until "Lint, types and unit tests" and "Browser tests" pass (tested by pushing a deliberate bug). Work happens on a `claude/…` branch and reaches `main` through pull requests.

### Coaching decisions to respect
- USA Ultimate field, with the stack spacing the coach confirmed (15 yd and 5 yd vertical, decision #38; 15 yd horizontal). Offense attacks left to right. **Force home**, with a right-handed thrower forced to flick for demos: the open side is the home sideline at the bottom of the screen (y → 40), and the mark stands on the top (backhand) side. The field labels the home and away sidelines.
- Players are numbered circles 1–7 on each team, with a facing wedge. Offense is blue, defense orange. Defender *n* guards offense *n*.
- **Downfield defenders line up on the open side:** deep far downfield (forcing the cut under), even near the disc.
- **Vertical stack: cuts come from the back of the stack. The exceptions are end-zone sets and break-side cuts, which come from the front.** A test in `src/plays/plays.test.ts` enforces this for the vertical examples.

**Words:** [`glossary.md`](glossary.md) defines the ultimate terms we use (open side, break side, mark, around and inside breaks, and so on). Use them in plays, notes and the UI.

## Next steps, in order

### Done: defenders follow their player automatically (spec E-8)

How it works (`engine/src/defenders.rs`; the rules are in its header comment):
- A defender who guards someone is **automatic** in every step unless placed by hand. In each step they:
  - **mark** their player if that player catches the disc in that step (`markSpot`);
  - **trail** a step behind (2.7 yd, angled 45° toward the side they started on) if their player runs;
  - otherwise **keep the same spacing** they had at the end of the last step.
- Their path is curved so the spacing turns smoothly, and swings round *behind* a runner rather than through them.
- The edit operations call `placeDefenders(play)` after every change, and the results are stored in `frame.positions` and `frame.curves`. The engine didn't change.
- **The setup is always by hand.** Moving a player in the setup brings their defender along. Changing who a defender guards moves them next to their new player.
- **Dragging a defender in a step** (or bending their run) places them by hand in that step: `Frame.manual`. The player panel has **Position: Automatic / By hand**. This differs from the earlier design: "by hand" doesn't carry forward. The next step's automatic defender just keeps the spacing you set.
- **Plays saved before this are version 1.** Loading or importing one marks a defender as placed by hand wherever automatic placement would have moved them, so old plays look exactly as they did (`upgradeDefenders`). New plays are version 2.
- The example plays no longer script defenders, except the fronting D7 in "clear, then the next cut".
- `validatePlay` now also flags players who **run through each other** partway through a step (`run-through`, closer than 1.8 yd). The hand-placed defenders in the old example plays did this; the automatic ones don't.

### Done: show the force (spec A-2/A-3), and flip it

The coach's design (decision #10), built in `engine/src/force.rs` and `Field.tsx`:
- **Only the mark has arms:** straight out to each side, 180° apart, at right angles to the way the mark faces, each one player radius past the body.
- **The break side is shaded:** a half circle (10 yd) around the thrower on the mark's side, split from the open side by a dashed line through the thrower, parallel to the mark's arms. So moving the mark by hand (straight up, flat mark) turns the shading with it.
- **The mark** is the defender guarding the player with the disc. The force fades in as they arrive (from 4.5 yd to 3.2 yd away) and disappears while the disc is in the air.
- **The label** reads "Force home (flick)" or "Force away (backhand)", under "Attacking →".
- **The arrow** (`ForceArrow.tsx`, decision #63): an F with an arrow toward the open side, just behind the thrower. It comes and goes with the mark, like the shading. Not in 3D yet.
- **Show force** (on by default) sits next to "Show runs while playing", and Present mode follows it.
- **`Play.open`** ('bottom' = force home, the default) is used by automatic marks. **Flip force** mirrors the whole play top to bottom (positions, bends, facing) and is undoable.
- Next ideas, if the coach wants to experiment: a narrower angle than 180°, or hatching instead of shading.

### Done: coach's feedback, November 2026
- **Stack spacing in the app:** in the setup step, with nothing selected, a panel has sliders for the thrower to the front of the stack, and the space between cutters (horizontal: the thrower to the cutters). `Play.stack` records the spacing; `setStack` in `edit.ts` lines the cutters and their defenders up again. Old plays without `Play.stack` don't show the panel.
- **Downfield defenders** line up on the open side: even near the disc, deep further downfield to force the cut under (decision #12, `guardSpot`). The old `underSpot` is gone. Back-of-stack under cuts in the examples now curve out wide around the defenders, and "clear, then the next cut" starts with a covered deep cut (a defender playing deep doesn't cover the under).
- **Force shading** uses a light orange tint that reads more clearly on the green.

### Direction: plays are described to an AI (decision #16)

The coach expects to build plays mostly by describing them to an AI like Claude, then refining them in conversation; editing by hand stays as an option. What that means for the work:
- **The play script is the main format.** `PlayScript` in `src/plays/script.ts` is already what an AI writes: a stack, then steps of runs (with bends), throws, release times and narration notes. The example plays are written this way.
- **Automatic behavior is the multiplier.** The more the app fills in by itself (defense, how cuts look, timing), the less an AI or a person has to spell out, and the more real every play looks. That is the next step.
- **An AI needs to check its own work,** because the coach reviews from a phone: `validatePlay` plus pictures of each step (as `npm run screenshots` does for the examples).

### 1. Version control and CI (November 2026; owner steps still open)

The coach asked for tighter version control: `main` is protected and every change goes through a pull request.
- **`main`** was created from the v0.7 code. This session's branch keeps working and opens pull requests into it.
- **CI** (`.github/workflows/ci.yml`) runs lint, types, unit and browser tests on every pull request (no path filters, so required checks never hang) and on every push to `main`. After the tests pass it builds the app as one downloadable HTML file: `ultimate-playbook-pr-<number>` on a pull request (kept 14 days, to try before merging) and `ultimate-playbook-<commit>` on `main` (kept 90 days).
- **Dependabot** (`.github/dependabot.yml`) opens grouped weekly updates into `main`. It skips `@playwright/test` (pinned) and TypeScript 7.
- **Pull request template** (`.github/pull_request_template.md`): what changes for the coach, how it was checked, and decisions.
- **Owner steps (only the repository owner can do these, in GitHub's settings on the website):**
  1. Settings → General → Default branch: switch to `main`.
  1. ~~Default branch: `main`.~~ Done.
  2. **Protect `main`** (done and tested, November 2026): Settings → Rules → Rulesets → New ruleset → New branch ruleset. Name it `main`, set Enforcement status to **Active**, Target branches → Add target → **Include default branch**. Turn on: **Restrict deletions**, **Require a pull request before merging** (required approvals 0: the coach is the only reviewer and GitHub won't let them approve their own pull requests), **Require status checks to pass** with "Lint, types and unit tests" and "Browser tests" added, and **Block force pushes**. Save. To confirm, the branch list should then show `main` as protected.
  3. ~~A release tag.~~ v0.8 published (Releases → Draft a new release → new tag on `main`; the cloud session can't push tags, so the coach makes them). Next releases: v0.9 and up, after a batch of changes.
  4. ~~Delete two stale branches.~~ Done.
  5. ~~Close Dependabot #1, #5.~~ Done (and the grouped update #11 replaced #7–#9).
  6. ~~GitHub Pages source: GitHub Actions.~~ Done.
- **The repository is public and was renamed `willhea/ultimate_playbook`** (November 2026), and everything followed the new name (decision #20): the app is "Ultimate Playbook" in `app/`, CI is `.github/workflows/ci.yml`, and browser storage keys start `ultimate-playbook:`. The cloud session's clone may still sit in a folder with the old name, and GitHub forwards the old repository name.
- **Audit: trying to break it (November 2026).** What held, what broke, and what changed:
  - **The merge gate: broken, then fixed.** A deliberately broken pull request (#12) turned both test jobs red and skipped the build and publish, but GitHub still reported it as mergeable ("unstable"): no ruleset. A first ruleset protected `main` but didn't require the checks (a second deliberate bug was still mergeable). After the coach added the two checks, a third deliberate bug was **blocked**. Publishing was safe throughout, because it only happens after the tests pass on `main`.
  - **Crafted links could crash the app** for whoever opened them: steps missing their curves or facing, notes that aren't text, 10,000 steps, a step a trillion seconds long. Every play from outside (links, imports, saved data) now goes through `readPlay` in `src/model/sanitize.ts`, which rebuilds it field by field within limits, or refuses it. A short link that unpacks into megabytes is refused. Tests: `sanitize.test.ts` damages the example plays at random 600 times.
  - **A random-editing fuzzer** (`src/model/fuzz.test.ts`: random sequences of every editing operation, checked after each one) found a real bug: a defender removed and added back stood on the sideline instead of marking or following. Fixed in `addPlayer`.
  - **A recovery screen** (`src/components/Recover.tsx`) replaces a blank page if drawing ever fails, with a way into the playbook (which doesn't touch saved plays).
  - **CI:** a later merge no longer cancels a run on `main` partway through publishing; the workflow's token is read-only except for publishing; and after publishing, a step checks the live site serves the page and its script (tested against a working and a broken copy).
  - **Phone interface:** hammering the controls, editing on a phone and sharing caused no errors or sideways scrolling. A 100-letter title took over half the watch screen; titles now stop at two lines.
  - **Mutation testing** (planting thousands of small bugs to see which the tests miss): 74% caught across the model and state code. On the newer code (defenders, force, share links, `readPlay`), targeted tests raised it from 63% to 78%: `readPlay` about 93%, the force 74%. Most of what's left are equivalent changes (for example `>` versus `>=` at a boundary no input can hit); the defenders' path-curving internals are covered by a distance check during a cut rather than exact numbers.
  - **Held up:** five runs of the property tests with fresh random seeds found nothing new; the live app has no known vulnerabilities (`npm audit --omit=dev`); the workflow uses `pull_request` (not `pull_request_target`), so pull requests from forks get no write access.
  - **Accepted for now:** GitHub Actions are pinned to version tags rather than exact commits (normal for GitHub's own actions); a moderate advisory in ESLint's `minimatch` needs a major ESLint upgrade and only affects development.
- **Repository check before going public (November 2026):** every file and the whole history of every branch were checked: no secrets, keys or tokens, no personal email or names (all commits are by "Claude <noreply@anthropic.com>" or Dependabot), and no private hosts. The only private things are claude.ai links (the prototype and session links), which only the owner can open.

### 2. Go public: a web address, share links, and a phone watch view (built, November 2026)

Decisions #17–#19: the plays are public (recreational league), anyone can make their own plays, most teammates will watch on phones, and GitHub Pages hosts it for free (`https://willhea.github.io/ultimate_playbook/`; the coach's `willhea.com` can be pointed at it later).

1. **Publish on every merge.** The `deploy` job in `.github/workflows/ci.yml` publishes `npm run build` to GitHub Pages after the tests pass on `main`. Owner step: Settings → Pages → Source: "GitHub Actions". Licensed MIT (`LICENSE`), the coach's choice.
2. **Watch view** (`src/components/Watch.tsx`). The field, play/pause and step buttons sized for thumbs, the step's notes, step dots, and Share. Phones open it by default (`(max-width: 760px), (pointer: coarse) and (max-height: 520px)`); portrait puts the controls at the bottom, landscape puts the field on the left. The editor's **Watch** button opens it on a computer. Open question: in portrait, turn the field so the offense attacks up the screen.
3. **Share links** (`src/model/share.ts`, spec D-3). `#play=<code>`: the play, rounded to the centimetre, deflate-compressed and base64url-encoded (about 2 KB for an example play). No server, nothing stored. Opening a link shows the watch view with **Make my own copy**. Broken or cut-off links get a plain explanation. The editor and the watch view both have **Share** (the phone's share sheet when there is one, otherwise Copy link).
4. **The public playbook** (`playbook()` in `src/plays/index.ts`). The built-in plays, always the latest version, each with a short link: `#playbook=<slug>`. The watch view's **Plays** list shows the playbook, then the plays saved in this browser. **First visits** now start with one copy of the first playbook play (not all of them); a phone's first visit watches the playbook. The next new play replaces that starter copy if it was never edited. Still to come: adding playbook plays through the AI authoring loop (step 4 below).

### 3. Next: the order from the strategy session

The strategy session (decisions #23–#38) replaced the old candidate lists for cutting and
AI tools. The order, with details, is in [`strategy.md`](strategy.md#recommended-order-updated-after-the-strategy-session):
1. ~~**The authoring loop.**~~ Built (November 2026):
   - **`npm run play -- <script.json>`** (`scripts/play.mjs`, which runs
     `e2e/draft.spec.ts` in a browser): reads a JSON play script and explains anything
     malformed (`parseScript` in `src/plays/draft.ts`), runs `validatePlay` and lists the
     issues by step name, saves a picture of each step to `app/drafts/pictures/`, and
     prints a draft link to the live app (`LIVE_APP`). It checks that the link survives
     `readPlay`, as any shared link must. Exits 1 on errors; warnings are allowed.
     `app/drafts/` is ignored by git.
   - **Phone preview** (`src/components/PhonePreview.tsx`): a button in the watch view on
     computers. The app itself runs in a phone-sized frame (390 × 844, upright or
     sideways), opened with the play's link, so its own phone layout is what you see. The
     frame shrinks to fit a small window. It isn't offered on phones or inside the frame.
   - **[`play-authoring.md`](play-authoring.md):** the loop, the field coordinates, the
     script, what the app does automatically, and the coach's rules.
   - Seen in the preview, to fix later: held sideways, the step's notes are cut off.
2. ~~**Vertical stack setup and quick fixes.**~~ Built (November 2026):
   - **The setup** (`verticalStack` in `formations.ts`, decision #28): the dump 10 yd to the
     break side and 2 yd behind the thrower (`DUMP`), with D2 guarding the upline (downfield
     of O2, shaded toward the thrower); O3 5 yd
     to the break side of the thrower (`STACK_OFFSET`), each cutter behind 0.4 yd further
     (`STACK_SLANT`). With the disc within 12 yd of the break sideline
     (`BREAK_SIDELINE_ZONE`, a first guess) the stack goes to the open side instead.
   - **Spacing** (#29): downfield defenders start `GUARD_GAP` (about 2 yd of grass) from
     their player, and a trailing defender ends `TRAIL` (just clear of the circles) behind.
     The horizontal stack keeps its old, tighter spacing (`HORIZONTAL_GUARD_GAP`) until it's
     revisited (#23).
   - **Defenders run straight** when a straight line keeps them clear of their player
     (`straightIsClear` in `defenders.ts`), and only swing round when it wouldn't.
   - **Marks** (#27, `caughtJustBefore` in `defenders.ts`): a defender stays with their player
     while the disc is in the air and marks in the step after the catch; nobody marks after
     a catch in the end zone being attacked. The force (`force.ts`) shows only for a thrower
     who had the disc when the step began. `addStep` now re-places defenders, so a step added
     after a catch brings the mark in (found by the edit fuzzer).
   - **Relative positions** in scripts (#30, `Relative` in `src/plays/script.ts`):
     `{ "from": "O1", "break": 10, "back": 2 }`, with `open`/`break`, `ahead`/`back`,
     `"from": "disc"`, and a player placed from themselves moving from where they start.
     In a script's setup, an offensive player who moves brings their defender along, as in
     the editor. A run without a bend is straight, even for a defender placed by hand.
   - **Sideline labels** in the close-up view: arrows, no yardage (#32).
   - **The four vertical plays** were adjusted to the new setup and rules, not yet rebuilt:
     back-of-stack cuts now have a set-up step, mostly across into the open side (with the
     defender staying deep and open side, placed by hand), before the cut, and the break-side and dump-and-swing throws go up as the cut
     starts. The vertical stack is now 15 yd deep (#38), so the break-side play's inside-out
     flick to O3's flat cut is on. The horizontal "swing, then cut" lost O2's 1-yd shuffle, so D2 marks cleanly.
   - Known, for step 4: a defender trailing a very short run (just over 1 yd) can swing
     through their player; the editor keeps an automatic defender's curve when they're
     dragged by hand.
3. **Motion and throws**, in three parts:
   1. ~~**No stopping between steps, and plants.**~~ Built (November 2026), in
      `engine/src/motion.rs`, used by `path_pos` and the facing in `playback.rs`:
      - Each player's path in a step is a leg. Its speed ramps up, holds steady, and ramps
        to the speed it leaves the step with (`profile`, a trapezoid). From standing it
        takes `START_RAMP` (0.6 s) to get going, and as long to stop.
      - Where two legs meet (`join`): a player who stands still on either side stops or
        starts there; running straight on, they keep their steady speed (the join speed
        settles on the legs' steady speeds over a few rounds); turning, they **plant**:
        the speed through the join is scaled by ((1 + cos turn) / 2)², so 20° keeps about
        94%, 90° about 25%, 135° about 2%. The plant takes `PLANT_RAMP` (0.3 s) each way.
        The join speed is capped at 1.5× either leg's average, so every leg still ends on
        time.
      - Facing follows: running on through a step, a player keeps facing where they run
        (through the halfway direction between the legs); on a hard plant they turn
        toward their standing facing (the disc, for a cutter) for a moment, as before. A
        facing set by hand at a step still holds there.
      - Fraction of a leg covered = fraction along the curve's parameter (not arc length),
        because the automatic defenders' paths are built point for point against their
        player's. A first try with arc length put a bent runner and their straight-running
        defender out of step (D1 brushed O1 in "dump and swing").
      - Plants happen at the ends of steps; a set-up and a cut stay two steps (coaching
        beats). Several legs inside one step would need a new field on `Frame`; not needed
        while steps flow into each other.
      - Seen in the numbers: the clear in "clear, then the next cut" peaks at 9.4 yd/s (D7
        10): the step is short for the distance. For the rebuild (step 5 below).
   2. ~~**Defenders react a beat late**~~ and lose ground on a plant (#26). Built (December
      2026), in `engine/src/motion.rs` (how a defender moves) and `engine/src/defenders.rs`
      (where they end up), with the values in `engine/src/defense.rs`:
      - Two values, `reaction` (s) and `pace` (the defender's chasing speed as a share of
        their player's). First guesses: 0.35 s and full speed. **Ground lost isn't a value:**
        the decision named it, but setting it directly forced defenders to outrun their
        player to keep to it (D7 at 9.9 yd/s chasing O7 at 8.3). Now it follows from the two
        values, and the comparison page shows it as "beaten by N yd at the catch".
      - When their player starts running or plants (turns more than 60°), a defender reacts
        `reaction` s late (at most half the step). A defender who was running carries on the
        old way for that long, slowing to a plant; one who was standing waits. Then they
        drive out and run straight at their trail spot, getting as far as `pace` × their
        player's speed allows (`caughtOut`). Their player's speed is worked out from that
        step alone, so editing a later step never moves an earlier one.
      - No late reaction for a defender who is **marking**, or who is **already ahead of the
        run** (a mark the thrower cuts past in a give-and-go: waiting made D1 and O1 run
        through each other in "dump and swing").
      - **Hustle to the mark:** a defender stepping up to mark runs at 6 yd/s
        (`MARK_HUSTLE`) and holds the mark, so it's set before the throw even in a long step.
      - **The comparison page** is `#compare=defense` (hidden: no link to it), optionally
        `&play=<playbook slug>`; by default it shows the first two steps of "under, then
        deep". Six versions, A–F, play on one clock with ½ and ¼ speed. The
        values compared are `COMPARE` in `defense.ts`; "now" marks `DEFENSE`.
      - The break-side play's cut step went from 1.3 s to 1.6 s: with smooth motion, O3
        peaked at 11.4 yd/s.
      - Changing a step's duration now re-places the automatic defenders (found by the
        edit fuzzer).
      - Known, for later: the editor draws a defender's route straight and doesn't show the
        carry-on before the plant; nothing checks top speed (only average speed), and the
        clear in "clear, then the next cut" is still fast.
   3. ~~**Throws**~~ (#25, #36). Built (December 2026), in `engine/src/playback.rs` (the
      flight) and `engine/src/throws.rs` (the words), used by play scripts:
      - **Catching on the run** (`catchAt`): a receiver running onto a throw catches it as
        they start to slow (at full speed), then stops where the step ends, about 2–3 yd
        on. A receiver standing still, with a facing set by hand, or still running at the
        end of the step catches it as the step ends. The throw is aimed at the catch
        point, the editor draws it there, and the speed check uses the real time in the
        air (`throwFlight`). A throw's height comes from how long it hangs (3 s = the top).
      - **Shape** (`throwBend`): slight 4% of the throw's length off the straight line,
        big 12%, IO/OI 8%; right-handed. An IO flick bows to the thrower's left (#38's
        break-side flick); OI and the default slight/big bow right (out away from the mark
        and back in, which is what the plays already drew); a backhand mirrors a flick, an
        overhead is drawn like a flick. A script's throw gets the slight bend unless it
        says otherwise or gives `throwBend`.
      - **Pace** (`PACE_SPEED`, average yd/s): hard 17, normal 13, floaty 9, huck 13 (decision #56). With a
        pace, the release follows: the throw reaches the receiver as they catch it
        (`releaseForSpeed`). The script says so when the step is too short for the pace,
        or gives both a release and a pace.
      - **Released on the plant** (`"release": "plant"`, `leadOnThePlant`): the thrower lets
        go as the step starts, at the pace; the receiver keeps their direction and average
        speed but runs only as far as they need, so their end spot and the step's length
        are worked out. It's not the default until the coach picks it on
        `#compare=release` (A is today's late release; B–D on the plant, hard, normal,
        floaty).
      - Catching earlier made several built-in throws too fast (up to 45 yd/s): the three
        horizontal throws now say `pace: normal` and the huck in "under, then deep" says
        `pace: huck`. Its huck now goes up before D7 has set the mark (a real option);
        the force test holds the disc instead.
      - The defense comparison now measures "beaten by" at the catch, not at the end of
        the step, so its numbers changed a little.
      - Known, for later: the editor has no controls for the throw words (they live in
        scripts, decision #33 later); the break-side throw is fast (about 22 yd/s) and the
        clear's is 18.
4. **Checks:** bad throw angles, cuts through the stack.
5. **Rebuild the four vertical plays** with the coach, then the end-zone play (front cuts
   first; the cut-from-the-back test then needs an end-zone exemption, by title or tag).

A "describe a play" box in the app that calls Claude directly stays out: it needs an API
key and a budget, and the app must stay complete without AI (decision #33).

### 5. Then
- **Video pilot (Spec 2):** record one stack play with a voiceover, to learn what the tool still needs for video.
- **Later:** iPad and touch editing, the 3D pilot, and branching plays (decision #14).

## Working notes (gotchas we've hit)

- **Commands** (run in `app/`): `npm run check` before every push. It runs lint, types, the engine's checks, unit tests and browser tests. They need Rust; `engine/rust-toolchain.toml` installs the right version. `npm run screenshots` saves pictures to `screenshots/` for checking plays by eye; look at them after changing a play. `npm run test:mutation` runs Stryker (about 10 min, report in `reports/mutation/`).
- **Playwright is pinned to 1.56.1** because that version matched the Chromium pre-installed in cloud sessions (`/opt/pw-browsers/chromium-1194`). **Since late October 2026 cloud sessions have Chromium 1243 instead,** which Playwright 1.56.1 doesn't look for. `playwright.config.ts` uses `/opt/pw-browsers/chromium` directly when it exists (not in CI), so local browser tests and screenshots still work. CI runs browser tests in the `mcr.microsoft.com/playwright:v1.56.1-noble` container, because GitHub's `ubuntu-latest` (26.04) can't install Playwright 1.56's browser. If you upgrade Playwright, update both.
- **3D view** (`src/three/`, three.js). It loads only when someone picks 3D, so the board stays quick to open.
  - Only `track.ts` calls the animation engine. The disc's path, timing and height, and how a hammer or scoober turns over, come from the engine. The 3D view adds the lean of a flick or backhand (how much comes from the sharpest part of the curve, how it builds from a flight simulation) and the overhead release height.
  - Running strides are counted by distance covered, so feet don't slide and scrubbing matches playing.
  - Test machines have no graphics card, so Playwright starts Chromium with `--enable-unsafe-swiftshader`. `npm run screenshots` saves `*-3d-step-N.png`.
- **TypeScript is 6.0**, not 7, because `typescript-eslint` doesn't support 7 yet.
- **Property tests use a fixed seed** (`src/test/setup.ts`). `FC_SEED=random npm test` explores new cases.
- **Plays from outside are untrusted.** Share links, imports and saved browser data all go through `readPlay` (`src/model/sanitize.ts`). A new field on `Play` or `Frame` must be added there too, or it will be dropped when a play is shared or reloaded; the example-plays test in `sanitize.test.ts` catches that.
- **Browser tests read what's drawn,** not test-only attributes: positions come from SVG transforms, and facing from the wedge's rotation. `e2e/fixtures.ts` `snapshot()` reads a whole frame in one go; don't read attributes one at a time while an animation runs.
- **The playbook is always current; saved copies aren't.** Playbook plays (watch view → Plays, or `#playbook=` links) always show the latest version. A copy saved in a browser keeps whatever version was copied.
- **Publishing the prototype link** (https://claude.ai/artifact/HqEAW4ffwiQ3BZGMWdpdaJ). Run `npm run build:single`, then use whichever publishing tool the session has:
  - **The `Artifact` tool:** publish `dist-single/ultimate-playbook.html` (a page fragment) with `url` set to the link. If it refuses because the live version came from a different tool, Read the saved copy it names, confirm it's only an older build of this app, and publish again.
  - **The claude-artifacts connector:** publish `dist-single/index.html` as `index.html` with `publish_files`, slug `884e0831-9ebb-4784-a3bf-b182a257c5d3`, and `base_version` from `get_artifact`. First change the doctype to `<!DOCTYPE html>` and remove `viewport-fit=cover`.
  - Either way, the artifact keeps its `downloads` capability, so Export's Download button works.
- **Network:** ultiworld.com and flikulti.com are blocked in cloud sessions, so research uses search results only.
