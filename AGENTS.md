# Ultimate Playbook

A web app for teaching ultimate frisbee with animated plays. The app is in `app/` (React, TypeScript), its play
engine in `engine/` (Rust, run as WebAssembly), and everything written down is in `docs/`.

**What to work on** is in the [issues](https://github.com/willhea/ultimate_playbook/issues), grouped into epics. The focus is the
[vertical stack](https://github.com/willhea/ultimate_playbook/issues/53) and [how plays get made](https://github.com/willhea/ultimate_playbook/issues/66). The
horizontal stack isn't ready to start.

| Where | What |
|---|---|
| [`docs/rules.md`](docs/rules.md) | Every rule and choice of the coach's that's true today |
| [`docs/decisions/`](docs/decisions/README.md) | The few choices that would be costly to change, and why |
| [`docs/glossary.md`](docs/glossary.md) | The ultimate words we use |
| [`docs/play-authoring.md`](docs/play-authoring.md) | How to write a play |
| [`docs/how-it-works.md`](docs/how-it-works.md) | Why the app is built the way it is, and the traps we've hit |
| [`docs/research/`](docs/research/) | What we've read and measured |
| [`docs/videos.md`](docs/videos.md) | Notes for the teaching videos, which are parked |
| `.claude/rules/` | More rules for the engine, plays and docs. Read the one for what you're changing |

## Working with the coach
- The user coaches ultimate, decides the ultimate, and merges. Explain in plain language.
- Follow the coach's rules in [`docs/rules.md`](docs/rules.md). If an ask conflicts with one, or with a
  [decision](docs/decisions/README.md), say so before building it.
- **When the coach decides something or changes their mind,** edit the line in the rules in the same pull request. Say
  what's true now, not how we got here; the pull request has the history. Add a line only if someone would do the wrong
  thing without it, and prefer a test. Add a decision file only for a choice that's costly to reverse and that someone
  is likely to question. Most aren't.
- Use the words in [`docs/glossary.md`](docs/glossary.md). Write "open side" and "break side", never "force side":
  the coach says it for the open side, but sources disagree. "Turn" means turnover, so the field "rotates".

## Working in the repo
- **Work is a GitHub issue** under its epic, not a note in a file. It says what's wanted in the coach's words, and what
  "done" looks like. Labels: `epic`, `needs decision` (waiting on the coach), `later` (recorded, not being worked on).
  A pull request says "Closes #75".
  The repo is public, so keep private details out.
- **`main` is protected.** Work on the branch named in the session instructions, from the latest `main`, and open a
  pull request that fills in `.github/pull_request_template.md`. CI must pass; the coach merges.
- **Run `npm run check` in `app/` before every push.** After changing a play or how anything is drawn, run
  `npm run screenshots` and look at the pictures.
- **Tests:** logic goes in unit tests, a browser test covers one thing a person does, and there are no screenshot
  comparisons. More in [`app/README.md`](app/README.md#tests).
- **Plays from outside are untrusted.** Links, imports and saved data go through `readPlay()`
  (`app/src/model/sanitize.ts`). A new field on `Play` or `Frame` is dropped on share and reload unless it's added
  there, and the engine only sees it if it's in `engine/src/model.rs`.

- **Never copy code, text or images from other apps.** An older app called UltimatePlayBook is GPL, so its code can't go
  into ours.

## Comments
Write one only for what the code can't say: the reason behind a number or an odd step, a unit, that the
coach chose something, or a trap. Don't restate the name or the code below it, and don't tell the history; git has that.
If a comment says "always" or "never", see if a test or a type can say it instead.
