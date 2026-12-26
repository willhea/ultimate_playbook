# Decision 63: An F and an arrow show the force

- **Status:** Accepted
- **Date:** December 2026

## Question

How can a viewer see the force at a glance?

## Decision

**An F with an arrow pointing the way the defense is forcing, such as "F →" or "← F", just behind the thrower, moving with them.** Picked from three looks shown side by side (December 2026).

## What follows

`ForceArrow.tsx`, on the board everywhere the force shows; "Show force" hides it. Like the shading, it goes away during a throw and comes back when the mark sets up. It points at the open sideline as drawn: to the right for force home on an upright phone, down on a computer. Not in 3D yet.
