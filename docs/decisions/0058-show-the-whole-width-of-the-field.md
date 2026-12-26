# Decision 58: Show the whole width of the field

- **Status:** Accepted
- **Date:** December 2026

## Question

The field looks narrow when watching. What changes?

## Decision

**Always show both sidelines, and draw the players about a quarter smaller. On a phone held upright the play attacks up the screen; on a computer or a phone held sideways it attacks left to right.** Picked from looks shown side by side (December 2026).

## What follows

`fullWidthView`, `WATCH_PLAYER_RADIUS` and `Field`'s `upright`. The field was the right size (40 yd), but was drawn as a short strip on a phone, sometimes with a sideline cut off. Only the picture changes: spacing in the plays doesn't, nor do the editor, Present mode and 3D. Notes say "home sideline", not "the bottom of the screen", since that depends on the phone.
