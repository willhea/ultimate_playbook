# How it works

Why the app is built the way it is, and the traps we've hit. For someone about to change the code. How each part works
is explained at the top of its file; the layout is in the [app's](../app/README.md) and [engine's](../engine/README.md)
READMEs; the choices behind it are in [`decisions/`](decisions/README.md).

## Starting positions

- The vertical stack is `verticalStack` in `app/src/model/formations.ts`, with its numbers beside it. Where defenders
  stand is `engine/src/formations.rs`.
- The horizontal stack keeps its old, tighter spacing (`HORIZONTAL_GUARD_GAP`) until it's revisited (decision 23).
- Moving an offensive player in the setup brings their defender along, in the editor and in a script.

## How players move

`engine/src/motion.rs`. Players carry their speed from step to step, and plant where they turn (decision 24).

- **Sharper turns are slower:** the speed through a turn is scaled by ((1 + cos turn) / 2)², so 20° keeps about 94%, 90°
  about 25% and 135° about 2%.
- **Progress is measured along the curve's parameter, not its length,** because the automatic defenders' paths are built
  point for point against their player's. Using length put a bent runner and their straight-running defender out of
  step, and D1 brushed O1 in "dump and swing".
- **Plants happen where steps meet.** A set-up and a cut stay two steps, which are also the coaching beats. Several legs
  inside one step would need a new field on `Frame`.
- **Part of a step:** `Frame.timing` holds fractions of the step. In a script, `start` and `finish` are seconds.

## Defenders

`engine/src/defenders.rs` decides where they end up, `motion.rs` how they get there, `defense.rs` how late and how fast
(decisions 26, 27, 46).

- **Every edit re-places them.** The edit operations call `placeDefenders(play)` and store the result in
  `frame.positions` and `frame.curves`. Adding a step, changing its length or changing the release also moves defenders;
  the edit fuzzer caught two of those being missed.
- **By hand lasts one step** (`Frame.manual`). The next step's automatic defender keeps the spacing you set.
- **Ground lost isn't a setting.** Set directly, it made defenders outrun their player to keep to it (D7 at 9.9 yd/s
  chasing O7 at 8.3). It follows from the reaction time and the chasing speed.
- **Some defenders don't react late:** one who is marking, and one already ahead of the run. Making them wait had D1 and
  O1 run through each other in "dump and swing".
- **A chasing defender's speed comes from that step alone,** so editing a later step never moves an earlier one.
- **Plays saved before automatic defenders are version 1.** Opening one marks a defender as placed by hand wherever the
  app would have moved them, so old plays look as they did (`upgradeDefenders`).

## The force

`engine/src/force.rs` and `Field.tsx` (decisions 10, 63). The shading turns with the mark, so placing the mark by hand
turns it too. It fades in as the mark arrives and goes while the disc is in the air. **Flip force** mirrors the whole
play top to bottom. The force arrow isn't in 3D yet.

## Throws

The flight is in `engine/src/playback.rs` and `flight.rs`, the words in `throws.rs` (decisions 25, 36, 42). What's
measured and what's guessed is in [`research/disc-flight.md`](research/disc-flight.md).

- **Catching on the run:** a receiver running onto a throw catches it at full speed, as they start to slow, and stops
  2–3 yd later. The throw is aimed at the catch, not at where the step ends.
- **Released on the plant** (`"release": "plant"`) isn't the default until the coach picks it.
- **`CURVE` doesn't touch bends set by hand** in a play.

## Comparison pages

Hidden pages where the coach picks between versions side by side: `#compare=defense` and `#compare=release` are still to
be chosen; `#compare=throws`, `#compare=curve` and `#compare=overheads` are settled (decision 42).
Add `&play=<playbook slug>` to the first two to compare another play.

## Watching and sharing

- **Phones open the watch view:** `(max-width: 760px), (pointer: coarse) and (max-height: 520px)`.
- **Share links** (`#play=<code>`) hold the whole play, compressed to about 2 KB. There's no server and nothing is stored.
- **Playbook links** (`#playbook=<slug>`) always show the latest version. A copy saved in a browser stays as it was copied.
- **First visits** start with one copy of the first playbook play. The next new play replaces it if it was never edited.
- **Phone preview** runs the app itself in a phone-sized frame, so its own phone layout is what you see.

## Plays from outside

Crafted links once crashed the app for whoever opened them: steps missing their curves, notes that aren't text, 10,000
steps, a step a trillion seconds long. So links, imports and saved data all go through `readPlay`
(`app/src/model/sanitize.ts`), which rebuilds a play field by field, within limits, or refuses it. A field it doesn't
know is dropped; the example-plays test in `sanitize.test.ts` catches that. If drawing ever fails anyway,
`Recover.tsx` shows a way back instead of a blank page.

## 3D

`app/src/three/`, with three.js. It loads only when someone picks 3D.

- **Only `track.ts` calls the engine.** The disc's path, timing and height come from the engine; the 3D view adds the lean
  of a flick or backhand and the height an overhead throw is let go.
- **Strides are counted by distance covered,** so feet don't slide and scrubbing matches playing.
- Test machines have no graphics card, so Playwright starts Chromium with `--enable-unsafe-swiftshader`.

## Testing traps

- **Playwright is pinned to 1.56.1,** and CI runs it in the matching `mcr.microsoft.com/playwright` container, because
  GitHub's `ubuntu-latest` can't install that version's browser. Cloud sessions have a newer Chromium, which
  `playwright.config.ts` uses directly. Upgrading Playwright means changing both.
- **TypeScript is 6.0,** because `typescript-eslint` doesn't support 7 yet.
- **Browser tests read what's drawn,** from the SVG's own transforms. Read a whole frame at once with `snapshot()` in
  `e2e/fixtures.ts`; one attribute at a time goes wrong while an animation runs.
- **The edit fuzzer** (`src/model/fuzz.test.ts`) tries random sequences of edits, and has found bugs nobody thought to
  test for, such as a defender removed and added back standing on the sideline.

## Publishing

- **Every merge into `main` goes live** at https://willhea.github.io/ultimate_playbook/, and a step then checks the live
  site works. A later merge doesn't cancel one partway through.
- **A pull request can't merge** until "Lint, types and unit tests" and "Browser tests" pass. If those jobs are renamed
  in `.github/workflows/ci.yml`, the ruleset (Settings → Rules) needs the new names. They have no path filters, because
  a skipped required check would block the merge forever.
- **Each pull request builds the app as one HTML file** to download: `ultimate-playbook-pr-<number>`, kept 14 days.
- **Releases** are tags the coach makes on GitHub, because cloud sessions can't push tags.
- **The prototype artifact** (https://claude.ai/artifact/HqEAW4ffwiQ3BZGMWdpdaJ) is published by hand after
  `npm run build:single`:
  - with the `Artifact` tool, publish `dist-single/ultimate-playbook.html` with `url` set to the link;
  - with the claude-artifacts connector, publish `dist-single/index.html` as `index.html`, slug
    `884e0831-9ebb-4784-a3bf-b182a257c5d3`, after changing the doctype to `<!DOCTYPE html>` and removing
    `viewport-fit=cover`.
