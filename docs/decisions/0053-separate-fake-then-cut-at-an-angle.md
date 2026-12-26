# Decision 53: Separate, fake, then cut at an angle

- **Status:** Accepted. [Decision 54](0054-how-far-from-the-thrower-a-cut-starts.md), [decision 64](0064-one-straight-run-out-of-the-stack.md) and [decision 65](0065-a-fake-is-three-hard-steps.md) refined the numbers.
- **Date:** December 2026

## Question

Where does a vertical stack cut start, and which way does it go?

## Decision

**Separate from the stack first, across and up or down the field. Then fake from a spot where the thrower can threaten to throw in or deep. Then cut at an angle,** so the throw goes to the side away from the defender and the cutter's body protects the disc. Too far away, a cutter can only cut in; too close, only out: that telegraphs the play. A cut too close to the stack is a pick. Cuts are rarely straight in or out.

## What follows

Four rules in `engine/src/rules.rs`, for cuts out of a vertical stack ([decision 44](0044-each-offense-has-its-own-rules.md)): a fake first, where the cutter plants ([decision 54](0054-how-far-from-the-thrower-a-cut-starts.md)), how clear they stay of teammates, and the cut's angle. A cut takes three steps in a script: separate, fake, cut.
