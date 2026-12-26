# Ultimate Playbook

Tools and videos for teaching ultimate frisbee. The main code is the Ultimate Playbook web
app in `app/`, whose play engine is in Rust in `engine/`. The specs and research are in `docs/`.

**Start with [`docs/plan.md`](docs/plan.md)**: it has the focus, how we track work, and where everything is.
Work is in [GitHub issues](https://github.com/willhea/ultimate_playbook/issues). How the app works, and the gotchas
we've hit, are in [`docs/how-it-works.md`](docs/how-it-works.md).

## Conventions
- The user coaches ultimate. Explain in plain language, and look at `npm run screenshots`
  output after changing a play. Drafts are reviewed on a computer, with a phone preview for
  what teammates will see (decision 22); the user sometimes reviews from a phone.
- Use the ultimate terms as defined in [`docs/glossary.md`](docs/glossary.md). Write "open side" and
  "break side". The coach says "force side" for the open side, but sources disagree, so don't write it.
- The coach's rules are in [`docs/rules.md`](docs/rules.md); follow them. Why they are that way is in
  [`docs/decisions/`](docs/decisions/README.md), one file per decision. When the coach decides something, add a
  decision file and update the rules in the same pull request.
- **Something to build, fix or decide is a GitHub issue,** under its epic, not a note in a file. A pull request says
  "Closes #75". `#75` always means an issue or pull request; a decision is written "decision 64", never with a `#`.
  Issues are public, so keep private details out.
- Run `npm run check` in `app/` before every push. Logic goes in unit tests;
  browser tests cover one user journey each; no screenshot comparisons. See the testing
  section of `app/README.md`.
- How players and the disc move, the automatic defenders, and the rules a play is checked against are in
  Rust (`engine/`, see its README). Coaching rules go there, each with a test. `app/src/model` asks it questions.
- Every built-in play must pass `validatePlay()` (`engine/src/validate.rs`).
- Plays from outside (share links, imports, saved data) go through `readPlay()` (`src/model/sanitize.ts`).
  A new field on `Play` or `Frame` must be added there, or it's dropped on share and reload, and to `engine/src/model.rs` if the engine uses it.
- **`main` is protected; every change goes through a pull request.** Work on the branch named in
  the session instructions, commit and push when a step lands, and open a pull request into `main`
  (fill in `.github/pull_request_template.md`). CI must pass; the coach merges. Never push to `main`.
- After a pull request merges, start the next piece of work from the latest `main`.
