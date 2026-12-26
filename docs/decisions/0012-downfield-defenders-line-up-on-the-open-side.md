# Decision 12: Downfield defenders line up on the open side

- **Status:** Accepted. [Decision 46](0046-defender-behavior-is-not-settled.md) may change how defenders behave.
- **Date:** November 2026

## Question

Where do downfield defenders line up?

## Decision

**On the open side, defending the open-side throw. Far downfield they play deep to force their player under (make them cut in); closer to the disc they play even.**

## What follows

`guardSpot` in `formations.ts`: always on the open side, level with the cutter near the disc, turning to 45° deep by about 24 yd downfield. Example cuts from the back now curve out wide around the defenders.
