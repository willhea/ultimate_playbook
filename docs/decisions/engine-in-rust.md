# The engine is in Rust, and the app in TypeScript

The part that moves players and the disc and checks the coaching rules is Rust, run as WebAssembly. The screens are
TypeScript.

**Why:** the coach wants the rules of ultimate written as tests and enforced, in a language that suits that, and may
later have the computer search for better cuts and throws. The screens stay in TypeScript because the coach wants
something "easy to maintain, test and run".

**The cost:** the app has to ask the engine for everything, and a new field on a play is added in both places. Nothing
the engine works out is worked out again in TypeScript.
