# Decision 40: Coaching rules are enforced by tests

- **Status:** Accepted
- **Date:** December 2026

## Question

How do we keep plays realistic?

## Decision

**Write the rules of good ultimate down, and enforce them with tests.** In the coach's words: rules for defenders, throws and offensive play, which can also be learned from studying high-level play.

## What follows

`src/model/rules.ts`: one plain function per rule, each with its numbers beside it. A rule starts as a check that fails on the play as it was; then the play is rebuilt to pass. This comes with each play, not as a separate step after them (it was "checks first" in [decision 37](0037-checks-are-code.md)).
