---
paths:
  - "engine/**"
  - "app/src/engine/**"
  - "app/src/model/**"
---

# The engine

- How players and the disc move, the automatic defenders and the coaching rules live in Rust. `app/src/model` asks
  it questions; don't work any of it out again in TypeScript.
- Explain how something works once, in the Rust. The TypeScript that asks for it only says what comes back.
- A coaching rule is a function in `engine/src/rules.rs` with a test of a play that breaks it, and a line in
  `docs/rules.md` marked "Checked".
- Numbers to tune are named constants at the top of their file. Say which are guesses.
- [`engine/README.md`](../../engine/README.md) has the steps for changing a number, a rule or a field.
