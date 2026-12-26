# Decision 42: The disc flies like a disc

- **Status:** Accepted
- **Date:** December 2026

## Question

How does the disc fly, and where?

## Decision

**Like a disc, not a ball. A deep throw goes outside-in around the defender and lands deeper in the end zone, where the receiver can box the defender out with their body.**

## What follows

`engine/src/flight.rs`: it leaves fast and slows down, and curves most late. The exact shape and the rules' distances are first guesses. The coach watched six examples (`#compare=throws`): mostly a good start, with **more curve**, and a **hammer turns over as it flies and a scoober is upside down**. The app now curves throws half again as much (`Shape::swing` in `engine/src/throws.rs`); the coach picked this amount, B at `#compare=curve` (Dec 25). The hammer and scoober look good to the coach, also in 3D (Dec 25); their exact heights and times are still estimates.
