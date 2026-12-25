# The engine, in Rust

Works out where every player and the disc are at any moment of a play. The app's
TypeScript engine (`app/src/model`) is being ported here piece by piece, so that the rules
of ultimate can be written down once, tested hard, and later used to search for better
cuts and throws. **The app doesn't use this yet.** Until it does, the TypeScript engine is
the reference, and every piece here has to give the same answers.

| | |
|---|---|
| `src/model.rs` | A play. `Play` is only ever a whole play, so the rest never checks for missing players. |
| `src/geometry.rs` | Points, angles, curves. |
| `src/motion.rs`, `src/defense.rs` | How players run, plant and react. |
| `src/flight.rs` | How a disc flies. The numbers are still being settled with the coach. |
| `src/playback.rs` | The play at any moment: where everyone is, which way they face, throws in flight. |
| `src/force.rs` | The force: who's marking, and which side they take away. |
| `src/defenders.rs`, `src/formations.rs` | Where automatic defenders go. The numbers to tune are at the top. |
| `src/validate.rs`, `src/field.rs` | Whether a play is possible: speeds, collisions, the field. |
| `src/rules.rs` | What good ultimate looks like: throws clear of defenders, a dump in reach, a job for everyone. |
| `src/throws.rs` | The throw words: a kind, shape and pace, turned into a bend and a release. |
| `src/api.rs` | What can be asked, as JSON in and out. |
| `src/wasm.rs` | The way in from the browser. The only `unsafe` code. |

## Running it

Needs [Rust](https://rustup.rs); the version and the WebAssembly target install themselves
from `rust-toolchain.toml`.

- `cargo test` here runs the engine's own tests, including properties checked on random plays.
- `npm run test:engine` in `app/` runs those, builds the WebAssembly, and compares the two
  engines on every built-in play and hundreds of generated ones (`app/engine-tests/`).
  `FC_SEED=random` tries new plays.

Working on the app doesn't need Rust. CI runs these checks when a pull request touches
`engine/` or `app/engine-tests/`. If the TypeScript engine has changed since, they fail
until the change is ported.
