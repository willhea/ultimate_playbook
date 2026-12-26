# The engine, in Rust

Works out where every player and the disc are at any moment of a play, where automatic
defenders go, and whether a play is possible and keeps the coaching rules. The app
(`app/`) runs it as WebAssembly. It's in Rust so the rules of ultimate can be written down
once, tested hard, and later used to search for better cuts and throws (decision 50).

| | |
|---|---|
| `src/model.rs` | A play. `Play` is only ever a whole play, so the rest never checks for missing players. |
| `src/geometry.rs` | Points, angles, curves. |
| `src/motion.rs`, `src/defense.rs` | How players run, plant and react. |
| `src/flight.rs` | How a disc flies. What's measured and what's a guess is in [`disc-flight.md`](../docs/research/disc-flight.md). |
| `src/playback.rs` | The play at any moment: where everyone is, which way they face, throws in flight. |
| `src/force.rs` | The force: who's marking, and which side they take away. |
| `src/defenders.rs`, `src/formations.rs` | Where automatic defenders go. The numbers to tune are at the top. |
| `src/validate.rs`, `src/field.rs` | Whether a play is possible: speeds, collisions, the field. |
| `src/rules.rs` | What good ultimate looks like: throws clear of defenders, a dump in reach, a job for everyone. |
| `src/stall.rs` | The stall count, and who holds the disc too long. |
| `src/throws.rs` | The throw words: a kind, shape and pace, turned into a bend and a release. |
| `src/api.rs` | What can be asked, as JSON in and out. |
| `src/wasm.rs` | The way in from the browser. The only `unsafe` code. |

## Running it

Needs [Rust](https://rustup.rs); the version and the WebAssembly target install themselves
from `rust-toolchain.toml`.

- `cargo test` here runs the engine's tests, including properties checked on random plays.
- `npm run test:rust` in `app/` runs those plus the format and lint checks. It's part of
  `npm run check`.
- The app builds the engine by itself before it starts, builds or tests (`npm run engine`).

## Changing it

- **A number** (how fast a defender recovers, how high a hammer goes): it's a named constant
  at the top of its file. Then run `npm run check`, and look at the plays.
- **A new coaching rule:** write the function in `src/rules.rs` and add it to `check_rules`,
  with a test of a play that breaks it. Add its name to `RuleName` in `app/src/model/rules.ts`.
- **A new field on a play:** add it to `RawFrame` or `RawPlay` in `src/model.rs`, as well as
  the app's `types.ts` and `sanitize.ts`.
- **Something new for the app to ask:** a `Request` in `src/api.rs`, and a function in
  `app/src/model` that asks it.
