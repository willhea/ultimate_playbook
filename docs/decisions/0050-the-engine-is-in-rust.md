# Decision 50: The engine is in Rust

- **Status:** Accepted
- **Date:** December 2026

## Question

What language is the engine in?

## Decision

**Rust, for the part that moves players and the disc and checks the rules. The app around it stays TypeScript.** The coach wants the rules of ultimate written as tests and enforced, in a language that suits that, and has time for a rewrite (December 2026).

## What follows

Done: built in `engine/` piece by piece, each compared with the TypeScript engine on the same plays, then the app switched over with every play looking the same. Share links, saved plays and the screens didn't change. See [`engine/README.md`](../../engine/README.md).
