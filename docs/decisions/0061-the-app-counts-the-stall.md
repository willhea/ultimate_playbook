# Decision 61: The app counts the stall

- **Status:** Accepted
- **Date:** December 2026

## Question

Does the app count the stall?

## Decision

**Yes, 1 to 10. It starts when the disc is caught, and stops when it's thrown or at 10, which is a turnover.** "This keeps us from diagramming unrealistic plays that take too long." (December 2026)

## What follows

`engine/src/stall.rs`: one number a second of play time, with "one" at the catch, so ten comes 9 seconds later. The first thrower's count starts with the play, and a goal ends the counting. Someone still holding the disc at ten is an error in `validatePlay`, so no built-in play can do it, and the editor says so while you draw. This replaces the part of [decision 43](0043-basics-first.md) that left the stall count out; other timing stays situational. It's just a number in the corner (under the field on an upright phone), getting redder as it nears 10; the coach didn't want words with it.
