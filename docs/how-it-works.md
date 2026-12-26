# How it works

How the app does what it does, and what we've learned building it. For someone about to change
the code. What to build next is in the [issues](https://github.com/willhea/ultimate_playbook/issues),
the choices behind it are in [`decisions/`](decisions/README.md), and the code's layout is in the
[app's](../app/README.md) and [engine's](../engine/README.md) READMEs.

- **The app** is in [`app/`](../app/): React, TypeScript, Vite, an SVG field, and three.js for 3D.
- **The engine** is in [`engine/`](../engine/README.md), in Rust, run as WebAssembly (decision 50).
  It moves the players and the disc, places the defenders, and checks plays and the coaching rules.
  To change how plays move, or a rule, change the Rust. The numbers are at the top of each file.
- **Live:** https://willhea.github.io/ultimate_playbook/, published by every merge into `main`.

## The starting positions

- **The setup** (`verticalStack` in `app/src/model/formations.ts`, decision 28): the dump 10 yd to the
  break side and 2 yd behind the thrower (`DUMP`), with D2 guarding the upline (downfield
  of O2, shaded toward the thrower); O3 5 yd
  to the break side of the thrower (`STACK_OFFSET`), each cutter behind 0.4 yd further
  (`STACK_SLANT`). With the disc within 12 yd of the break sideline
  (`BREAK_SIDELINE_ZONE`, a first guess) the stack goes to the open side instead.
- **Spacing** (decision 29): downfield defenders start `GUARD_GAP` (about 2 yd of grass) from
  their player, and a trailing defender ends `TRAIL` (just clear of the circles) behind.
  The horizontal stack keeps its old, tighter spacing (`HORIZONTAL_GUARD_GAP`) until it's
  revisited (decision 23).
- **Defenders run straight** when a straight line keeps them clear of their player
  (`straight_is_clear` in `engine/src/defenders.rs`), and only swing round when it wouldn't.
- **Marks** (decision 27, `caught_just_before` in `engine/src/defenders.rs`): a defender stays with their player
  while the disc is in the air and marks in the step after the catch; nobody marks after
  a catch in the end zone being attacked. The force shows only for a thrower
  who had the disc when the step began. `addStep` re-places defenders, so a step added
  after a catch brings the mark in (found by the edit fuzzer).
- **Relative positions** in scripts (decision 30, `Relative` in `src/plays/script.ts`):
  `{ "from": "O1", "break": 10, "back": 2 }`, with `open`/`break`, `ahead`/`back`,
  `"from": "disc"`, and a player placed from themselves moving from where they start.
  In a script's setup, an offensive player who moves brings their defender along, as in
  the editor. A run without a bend is straight, even for a defender placed by hand.
- **Sideline labels** in the close-up view: arrows, no yardage (decision 32).

## How players move

In `engine/src/motion.rs`, used by `path_pos` and the facing in `playback.rs`:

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
  toward their standing facing (the disc, for a cutter) for a moment. A
  facing set by hand at a step still holds there.
- Fraction of a leg covered = fraction along the curve's parameter (not arc length),
  because the automatic defenders' paths are built point for point against their
  player's. A first try with arc length put a bent runner and their straight-running
  defender out of step (D1 brushed O1 in "dump and swing").
- Plants happen at the ends of steps; a set-up and a cut stay two steps (coaching
  beats). Several legs inside one step would need a new field on `Frame`; not needed
  while steps flow into each other.
- **Part of a step** (`Frame.timing`, as fractions; `start` and `finish` in seconds in a script): a
  player waits, runs, then stands. Their defender follows, a reaction later.

## How defenders follow

The rules are in the header comment of `engine/src/defenders.rs`:

- A defender who guards someone is **automatic** in every step unless placed by hand. In each step they:
  - **mark** their player if that player catches the disc in that step (`markSpot`);
  - **trail** a step behind (`TRAIL`, just clear of the circles, angled 45° toward the side they started on) if their player runs;
  - otherwise **keep the same spacing** they had at the end of the last step.
- Their path is curved so the spacing turns smoothly, and swings round *behind* a runner rather than through them.
- The edit operations call `placeDefenders(play)` after every change, and the results are stored in `frame.positions` and `frame.curves`.
- **The setup is always by hand.** Moving a player in the setup brings their defender along. Changing who a defender guards moves them next to their new player.
- **Dragging a defender in a step** (or bending their run) places them by hand in that step: `Frame.manual`. The player panel has **Position: Automatic / By hand**. "By hand" doesn't carry forward. The next step's automatic defender just keeps the spacing you set.
- **Plays saved before this are version 1.** Loading or importing one marks a defender as placed by hand wherever automatic placement would have moved them, so old plays look exactly as they did (`upgradeDefenders`). New plays are version 2.
- `validatePlay` flags players who **run through each other** partway through a step (`run-through`, closer than 1.8 yd).

**Getting back into position** (decision 46): when the disc moves, or their player shifts without cutting (under 5 yd/s), a defender goes back to the spot the setup would give them, worked out from their player, the disc and the open side, as far as they can run (7.5 yd/s). They go when the disc is thrown. A handler behind the disc is guarded as the dump is. A defender whose player cuts still chases a step behind, a beat late, and the receiver's defender still marks after the catch. The speeds are first guesses.

**Reacting late** (decision 26, provisional), in `engine/src/motion.rs` (how a defender moves) and
`engine/src/defenders.rs` (where they end up), with the values in `engine/src/defense.rs`:

- Two values, `reaction` (s) and `pace` (the defender's chasing speed as a share of
  their player's). First guesses: 0.35 s and full speed. **Ground lost isn't a value:**
  the decision named it, but setting it directly forced defenders to outrun their
  player to keep to it (D7 at 9.9 yd/s chasing O7 at 8.3). Now it follows from the two
  values, and the comparison page shows it as "beaten by N yd at the catch".
- When their player starts running or plants (turns more than 60°), a defender reacts
  `reaction` s late (at most half the step). A defender who was running carries on the
  old way for that long, slowing to a plant; one who was standing waits. Then they
  drive out and run straight at their trail spot, getting as far as `pace` × their
  player's speed allows. Their player's speed is worked out from that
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
- Changing a step's duration re-places the automatic defenders (found by the
  edit fuzzer).

## The force

Built in `engine/src/force.rs` and `Field.tsx` (decision 10):

- **Only the mark has arms:** straight out to each side, 180° apart, at right angles to the way the mark faces, each one player radius past the body.
- **The break side is shaded:** a half circle (10 yd) around the thrower on the mark's side, split from the open side by a dashed line through the thrower, parallel to the mark's arms. So moving the mark by hand (straight up, flat mark) turns the shading with it.
- **The mark** is the defender guarding the player with the disc. The force fades in as they arrive (from 4.5 yd to 3.2 yd away) and disappears while the disc is in the air.
- **The label** reads "Force home (flick)" or "Force away (backhand)", under "Attacking →".
- **The arrow** (`ForceArrow.tsx`, decision 63): an F with an arrow toward the open side, just behind the thrower. It comes and goes with the mark, like the shading. Not in 3D yet.
- **Show force** (on by default) sits next to "Show runs while playing", and Present mode follows it.
- **`Play.open`** ('bottom' = force home, the default) is used by automatic marks. **Flip force** mirrors the whole play top to bottom (positions, bends, facing) and is undoable.

## Throws

The flight is in `engine/src/playback.rs` and `flight.rs`, the words in `throws.rs` (decisions 25, 36, 42).
The disc leaves fast, slows down, and curves most late. What's measured and what's guessed is in
[`research/disc-flight.md`](research/disc-flight.md).

- **Catching on the run** (`catchAt`): a receiver running onto a throw catches it as
  they start to slow (at full speed), then stops where the step ends, about 2–3 yd
  on. A receiver standing still, with a facing set by hand, or still running at the
  end of the step catches it as the step ends. The throw is aimed at the catch
  point, the editor draws it there, and the speed check uses the real time in the
  air (`throwFlight`). A throw's height comes from how long it hangs (3 s = the top).
- **Shape** (`throwBend`): slight 4% of the throw's length off the straight line,
  big 12%, IO/OI 8%; right-handed. An IO flick bows to the thrower's left (decision 38's
  break-side flick); OI and the default slight/big bow right (out away from the mark
  and back in, which is what the plays already drew); a backhand mirrors a flick, an
  overhead is drawn like a flick. A script's throw gets the slight bend unless it
  says otherwise or gives `throwBend`.
- **Pace** (`PACE_SPEED`, average yd/s): hard 17, normal 13, floaty 9, huck 13 (decision 56). With a
  pace, the release follows: the throw reaches the receiver as they catch it
  (`releaseForSpeed`). The script says so when the step is too short for the pace,
  or gives both a release and a pace.
- **Released on the plant** (`"release": "plant"`, `leadOnThePlant`): the thrower lets
  go as the step starts, at the pace; the receiver keeps their direction and average
  speed but runs only as far as they need, so their end spot and the step's length
  are worked out. It's not the default until the coach picks it on
  `#compare=release` (A is today's late release; B–D on the plant, hard, normal,
  floaty).
- **Curve:** `CURVE` in `throws.rs` makes every throw curve half again as much (decision 42). Bends
  set by hand in a play aren't changed by it.
- **Hammers and scoobers:** a step stores which throw it is (`Frame.throwKind`), and `flight.rs` turns
  the disc over, for the board and 3D alike.

## Comparison pages

Hidden pages (no link in the app) where the coach picks between versions shown side by side:
`#compare=defense`, `#compare=release`, `#compare=throws`, `#compare=curve` and `#compare=overheads`.

## Watching and sharing

- **Watch view** (`src/components/Watch.tsx`). The field, play/pause and step buttons sized for thumbs, the step's notes, step dots, and Share. Phones open it by default (`(max-width: 760px), (pointer: coarse) and (max-height: 520px)`); portrait puts the controls at the bottom, landscape puts the field on the left. The editor's **Watch** button opens it on a computer.
- **Share links** (`src/model/share.ts`, spec D-3). `#play=<code>`: the play, rounded to the centimetre, deflate-compressed and base64url-encoded (about 2 KB for an example play). No server, nothing stored. Opening a link shows the watch view with **Make my own copy**. Broken or cut-off links get a plain explanation. The editor and the watch view both have **Share** (the phone's share sheet when there is one, otherwise Copy link).
- **The public playbook** (`playbook()` in `src/plays/index.ts`). The built-in plays, always the latest version, each with a short link: `#playbook=<slug>`. The watch view's **Plays** list shows the playbook, then the plays saved in this browser. **First visits** start with one copy of the first playbook play (not all of them); a phone's first visit watches the playbook. The next new play replaces that starter copy if it was never edited.
- **Phone preview** (`src/components/PhonePreview.tsx`): a button in the watch view on computers. The
  app itself runs in a phone-sized frame (390 × 844, upright or sideways), opened with the play's
  link, so its own phone layout is what you see. It isn't offered on phones or inside the frame.
- **Which way the field runs** (decisions 58, 69): the watch view always shows both sidelines. The
  play attacks up the screen on a phone held upright and to the right elsewhere; **Rotate** switches it.

## Making plays from a script

`PlayScript` in `src/plays/script.ts` is the format: a stack, then steps of runs, throws and notes.
The built-in plays are written this way, and [`play-authoring.md`](play-authoring.md) explains it.
`npm run play -- <script.json>` (`scripts/play.mjs`, which runs `e2e/draft.spec.ts` in a browser)
explains anything malformed (`parseScript` in `src/plays/draft.ts`), lists what `validatePlay` finds,
saves a picture of each step to `app/drafts/pictures/`, and prints a draft link to the live app. It
exits 1 on errors; warnings are allowed.

## Safety and publishing

- **`main` is protected** by a ruleset: a pull request can't merge until "Lint, types and unit tests"
  and "Browser tests" pass. This was tested by pushing deliberate bugs. If those two jobs are renamed
  in `.github/workflows/ci.yml`, the ruleset (Settings → Rules) has to be updated too.
- **CI** runs on every pull request, with no path filters, so a required check never hangs. It also
  builds the app as one downloadable HTML file: `ultimate-playbook-pr-<number>` on a pull request
  (kept 14 days) and `ultimate-playbook-<commit>` on `main` (kept 90 days).
- **Releases** are made by the coach on GitHub (a new tag on `main`), because cloud sessions can't
  push tags. The last one was v0.8.
- **Dependabot** opens grouped weekly updates. It skips `@playwright/test` (pinned) and TypeScript 7.
- **Crafted links once crashed the app** for whoever opened them: steps missing their curves or facing, notes that aren't text, 10,000 steps, a step a trillion seconds long. So every play from outside (links, imports, saved data) goes through `readPlay` in `src/model/sanitize.ts`, which rebuilds it field by field within limits, or refuses it. A short link that unpacks into megabytes is refused. Tests: `sanitize.test.ts` damages the example plays at random 600 times.
- **A random-editing fuzzer** (`src/model/fuzz.test.ts`: random sequences of every editing operation, checked after each one) catches what nobody thought to test, such as a defender who was removed and added back standing on the sideline.
- **A recovery screen** (`src/components/Recover.tsx`) replaces a blank page if drawing ever fails, with a way into the playbook (which doesn't touch saved plays).
- **Publishing:** a later merge doesn't cancel a run on `main` partway through; the workflow's token is read-only except for publishing; and after publishing, a step checks the live site serves the page and its script (tested against a working and a broken copy).
- **The repository is public.** Before that, every file and the whole history were checked for
  secrets, personal details and private hosts, and had none.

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
