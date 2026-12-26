# Decision 37: Checks are code

- **Status:** Accepted. [Decision 40](0040-coaching-rules-are-enforced-by-tests.md) changed the order: each rule comes with its play.
- **Date:** November 2026

## Question

Checks

## Decision

**Checks are code, so they cost nothing to run.**

## What follows

Bad throw angles and cuts through the stack (picks) are flagged by `validatePlay`, with deliberately bad plays in the tests to prove the checks catch them.
