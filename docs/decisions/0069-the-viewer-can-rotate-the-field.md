# Decision 69: The viewer can rotate the field

- **Status:** Accepted
- **Date:** December 2026

## Question

Who decides which way the field runs?

## Decision

**The viewer, on any device.** It starts the way [decision 58](0058-show-the-whole-width-of-the-field.md) says: up the screen on a phone held upright, left to right everywhere else (December 2026).

## What follows

A **Rotate** button beside Board / 3D in the watch view (`useFieldDirection`). The browser remembers the pick; rotating the field back to what the device would show makes it automatic again. The button says "Rotate", because a "turn" is a turnover. A shared link doesn't carry the pick, and the phone preview ignores it. Attacking up the screen on a computer puts the notes beside the field. The editor and Present mode don't rotate.
