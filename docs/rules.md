# The rules plays follow

The coach's rules in force today, for anyone drawing up a play or changing the app. Why each one is
the way it is, and what it replaced, is in the decision beside it ([all decisions](decisions/README.md)).

**Checked** means the computer catches a play that breaks it. Those checks are in
[`engine/src/rules.rs`](../engine/src/rules.rs), with their numbers at the top, and every built-in play
has to pass them. The three horizontal stack plays are still to be rebuilt, so for now only the "no picks" check
applies to them. The other rules are for whoever draws the play, and whoever reviews it.

When a rule changes, change it here, in its check, and in a new decision, in the same pull request.

## Every play

- **Everyone has a job.** Players who aren't cutting hold the lane open, come up to be the dump, or
  re-form the stack. Checked: every player moves at some point. (decision 41)
- **A good offense doesn't rely on great throws.** Look for a fake or better spacing before a longer
  throw or a bigger bend. (decision 51)
- **Nobody runs through someone else's defender, or sets a pick.** While either is running, a player and
  a defender who isn't theirs stay at least 3 yd apart. Checked. (decision 68)
- **Nobody still has the disc at stall 10.** That's a turnover. Checked, by `validatePlay`. (decision 61)
- **The offense is scripted and defenders react.** In a play about defense, both teams are scripted. (decisions 26, 71)
- **Each offense has its own rules.** The horizontal stack's aren't written yet. (decision 44)

## Throws

- **Clear of defenders.** The disc stays out of reach of every defender, all the way to the catch.
  Checked. (decision 25)
- **To space, on the side away from the defender.** At the catch, the receiver's body is between the
  defender and the disc. Checked: the receiver is clearly nearer to it. (decisions 25, 42)
- **Most throws bend a little,** some a lot, some not at all. (decision 25)
- **A deep throw goes around the defender** and lands well into the end zone. (decision 42)
- **There's a dump.** Whoever catches it short of the end zone soon has a teammate level with them or
  behind, 5 to 13 yd away, unless they've already moved it on with a short pass. Checked. (decision 40)
- **Timing throws go up as the cut starts,** or before: the break-side cut from the front, and the dump and
  swing. The receiver runs onto the disc. (decision 26)

## Vertical stack: setting up

- **The dump** stands 10 yd to the break side and 2 yd behind the thrower. (decision 28)
- **The stack** starts 15 yd deep and 5 yd to the break side, with 5 yd between cutters, and angles
  further toward the break side. Near the break sideline it goes to the open side instead. The aim is
  always an open cutting lane. (decisions 28, 38)

## Vertical stack: cutting

- **Cuts come from the back of the stack.** The exceptions are in the end zone and on the break side,
  where they come from the front. Checked, for the first cut. (decision 7)
- **One cutter at a time** in the open-side lane. (decision 44)
- **A cut has three parts:** separate from the stack, fake, then cut the other way. Checked. (decisions 52, 53)
  1. **Separate** with one straight run, clear of the defenders. Don't run in toward the thrower
     first. The plant is 12 to 35 yd from the thrower and at least 8 yd from the stack. (decisions 54, 64)
  2. **Fake** with about three hard steps, 3 to 7 yd. Out is toward the end zone and the sideline; in
     is back toward the disc. From the back of the stack, separating and faking are one run. (decisions 64, 65)
  3. **Cut** at an angle, rarely straight in or out, so the throw goes to the side away from the
     defender. (decision 53)
- **The defender decides the cut.** Behind the cutter, cut in. On the disc side, go deep. Level, it's
  covered, so clear. Show each as its own play. Checked: no cut toward a defender who's already there. (decision 66)
- **A cleared cutter goes back to the stack** by the end of the play. Checked. (decision 67)
- **Cuts are straight, with hard turns.** Curves are for adjusting to the disc in the air. (decision 24)
- **The break-side cut from the front is flat across,** with an inside-out flick past the mark's low
  hand. Step-outs aren't drawn. (decision 38)
- **After a swing to the break side the stack stays put,** and the next cut comes from the back, on the
  break side. (decision 55)

## Defenders

In a play about offense:

- **They stand on the open side.** Near the disc they're level with their player; far downfield they
  play deep, to force the cut under. (decision 12)
- **The dump's defender** guards the upline, and doesn't overcommit to the open side on a swing. (decisions 28, 57)
- **They don't make room** for someone else's cut. Checked. (decision 60)
- **They mark after the catch,** not while the disc is in the air, and nobody marks after a score. (decision 27)
- **The force is home,** with a right-handed thrower forced to flick, unless a play says otherwise. (decisions 8, 9)

## What the thrower looks for

The coach's rules of thumb as the stall count goes up. They depend on the situation, so plays aren't
checked against them. Nothing is planned for 10: that's the turnover. (decision 62)

| | A cutter who has just caught it | A handler |
|---|---|---|
| **Continuation or swing** | 1–2: where the cutter was running, most often the break side, or a huck if it's open | 1–2: a quick swing, or a huck if it's open |
| **Downfield** | 3–4 | 3–5 |
| **Dump** | 5–6: face the dump with your chest and stay with them | 6–7 |
| **Second reset** | 7–8 | 8 |
| **Punt** | 9: as far downfield as you can, quickly | 9 |
