# Ultimate Playbook

A web app for teaching ultimate frisbee with animated plays. The app is in `app/` (React, TypeScript), its play
engine in `engine/` (Rust, run as WebAssembly), and everything written down is in `docs/`.

**Start with [`docs/plan.md`](docs/plan.md):** the focus, how work is tracked, and where everything is.
More rules for the engine, for plays and for docs are in `.claude/rules/`. Read the one for what you're changing.

## Working with the coach
- The user coaches ultimate, decides the ultimate, and merges. Explain in plain language.
- Follow the coach's rules in [`docs/rules.md`](docs/rules.md). If an ask conflicts with one, or with a
  [decision](docs/decisions/README.md), say so before building it.
- When the coach decides something, add a decision file and update the rules in the same pull request.
- Use the words in [`docs/glossary.md`](docs/glossary.md). Write "open side" and "break side", never "force side":
  the coach says it for the open side, but sources disagree. "Turn" means turnover, so the field "rotates".

## Working in the repo
- **Work is a GitHub issue** under its epic, not a note in a file. A pull request says "Closes #75".
  `#75` always means an issue or pull request; a decision is written "decision 64". The repo is public, so keep
  private details out of both.
- **`main` is protected.** Work on the branch named in the session instructions, from the latest `main`, and open a
  pull request that fills in `.github/pull_request_template.md`. CI must pass; the coach merges.
- **Run `npm run check` in `app/` before every push.** After changing a play or how anything is drawn, run
  `npm run screenshots` and look at the pictures.
- **Tests:** logic goes in unit tests, a browser test covers one thing a person does, and there are no screenshot
  comparisons. More in [`app/README.md`](app/README.md#tests).
- **Plays from outside are untrusted.** Links, imports and saved data go through `readPlay()`
  (`app/src/model/sanitize.ts`). A new field on `Play` or `Frame` is dropped on share and reload unless it's added
  there, and the engine only sees it if it's in `engine/src/model.rs`.

## Comments
Write one only for what the code can't say: the reason behind a number or an odd step, a unit, a coaching decision
("decision 64"), or a trap. Don't restate the name or the code below it, and don't tell the history; git has that.
If a comment says "always" or "never", see if a test or a type can say it instead.
