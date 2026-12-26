# The coach's rules

What's true today, for anyone drawing up a play or changing the app. When the coach changes their mind, change the line
here, and its check, in the same pull request.

**Checked** means the computer catches a play that breaks it. Those checks are in
[`engine/src/rules.rs`](../engine/src/rules.rs), with their numbers at the top, and every built-in play
has to pass them. The three horizontal stack plays are still to be rebuilt, so for now only the "no picks" check
applies to them. The other rules are for whoever draws the play, and whoever reviews it.

## Every play

- **Everyone has a job.** Players who aren't cutting hold the lane open, come up to be the dump, or
  re-form the stack. Checked: every player moves at some point.
- **A good offense doesn't rely on great throws.** Look for a fake or better spacing before a longer
  throw or a bigger bend.
- **Nobody runs through someone else's defender, or sets a pick.** While either is running, a player and
  a defender who isn't theirs stay at least 3 yd apart. Checked.
- **Nobody still has the disc at stall 10.** That's a turnover. Checked, by `validatePlay`. It keeps plays from taking
  unrealistically long.
- **The offense is scripted and defenders react.** In a play about defense, both teams are scripted
  ([why](decisions/offense-scripted-defenders-react.md)).
- **Each offense has its own rules.** The horizontal stack's aren't written yet.
- **Basics first.** Get simple plays right, keep the rules few, and leave out what doesn't translate to dots on a board,
  such as the thrower stepping out.
- **Show a choice as separate plays that start alike,** one for each answer, never at random.

## Throws

- **Clear of defenders.** The disc stays out of reach of every defender, all the way to the catch. Checked.
- **To space, on the side away from the defender.** At the catch, the receiver's body is between the
  defender and the disc. Checked: the receiver is clearly nearer to it.
- **Most throws bend a little,** some a lot, some not at all. The coach picked how much by eye.
- **A deep throw goes around the defender** and lands well into the end zone, where the receiver can box them out.
- **There's a dump.** Whoever catches it short of the end zone soon has a teammate level with them or
  behind, 5 to 13 yd away, unless they've already moved it on with a short pass. Checked.
- **Timing throws go up as the cut starts,** or before: the break-side cut from the front, and the dump and
  swing. The receiver runs onto the disc.
- **Speeds match real throws:** a normal throw averages 13 yd/s and a hard one 17
  ([measured](research/disc-flight.md)).

## Vertical stack: setting up

- **The dump** stands 10 yd to the break side and 2 yd behind the thrower.
- **The stack** starts 15 yd deep and 5 yd to the break side, with 5 yd between cutters, and angles
  further toward the break side. Near the break sideline it goes to the open side instead. The aim is
  always an open cutting lane.
  - 15 yd leaves room for the break-side throw to the front cutter, which has to be on for the stack to work.
  - 5 yd over keeps the front defender about in line with the thrower, which clears the open side.
  - "Back cuts under, then deep" starts at 10 yd. The coach chose that for this play.

## Vertical stack: cutting

- **Cuts come from the back of the stack.** The exceptions are in the end zone and on the break side,
  where they come from the front. Checked, for the first cut.
- **One cutter at a time** in the open-side lane.
- **A cut has three parts:** separate from the stack, fake, then cut the other way. Checked.
  1. **Separate** with one straight run, clear of the defenders. Don't run in toward the thrower
     first. The plant is 12 to 35 yd from the thrower and at least 8 yd from the stack: too far and the cutter can only
     go in, too close and they can only go out, which gives the play away. Shorter is better, because a long throw
     gives the defender time to catch up.
  2. **Fake** with about three hard steps, 3 to 7 yd. Out is toward the end zone and the sideline; in
     is back toward the disc. From the back of the stack, separating and faking are one run.
  3. **Cut** at an angle, rarely straight in or out, so the throw goes to the side away from the defender.
- **The defender decides the cut.** Behind the cutter, cut in. On the disc side, go deep. Level, it's
  covered, so clear. Show each as its own play. Checked: no cut toward a defender who's already there.
- **A cleared cutter goes back to the stack** by the end of the play: the back, the middle or the front. Checked.
- **Cuts are straight, with hard turns.** Curves are for adjusting to the disc in the air.
- **The break-side cut from the front is flat across,** with an inside-out flick past the mark's low
  hand. A backhand would have to go around the mark. It punishes the front defender for cheating to the open side.
- **After a swing to the break side the stack stays put,** and the next cut comes from the back, on the
  break side. They're already open, just because it's the break side.

## Defenders

In a play about offense:

- **They stand on the open side.** Near the disc they're level with their player; far downfield they
  play deep, to force the cut under. There's about 2 yd of grass between them.
- **The dump's defender** guards the upline, and doesn't overcommit to the open side on a swing.
- **They don't make room** for someone else's cut. Checked.
- **They mark after the catch,** not while the disc is in the air, and nobody marks after a score.
- **The force is home,** with a right-handed thrower forced to flick, unless a play says otherwise. It's called home or
  away because that doesn't change with the thrower's hand.

## What the thrower looks for

The coach's rules of thumb as the stall count goes up. They depend on the situation, so plays aren't
checked against them, and the app doesn't show them. Nothing is planned for 10: that's the turnover.

| | A cutter who has just caught it | A handler |
|---|---|---|
| **Continuation or swing** | 1–2: where the cutter was running, most often the break side, or a huck if it's open | 1–2: a quick swing, or a huck if it's open |
| **Downfield** | 3–4 | 3–5 |
| **Dump** | 5–6: face the dump with your chest and stay with them | 6–7 |
| **Second reset** | 7–8 | 8 |
| **Punt** | 9: as far downfield as you can, quickly | 9 |

## The app

What the coach has picked for how it looks and works:

- **Plays are made on a computer and watched on phones.** Drafts are reviewed on the computer, with a phone preview.
- **The field is USA Ultimate's,** with no grid and no yardage on the sideline labels.
- **Players are big numbered circles** with a wedge for the way they face, offense blue and defense orange. When
  watching they're about a quarter smaller, with more grass between them.
- **Watching always shows both sidelines.** The play attacks up the screen on an upright phone and to the right
  everywhere else, until the viewer rotates it.
- **The force** is a shaded break side, plus an F with an arrow pointing the way the defense is forcing. Only the mark
  has arms.
- **The stall count** is only a number in the corner, redder as it nears 10. It starts at the catch.
- **In 3D,** players have faces, a number on the back and a smaller one on the chest, and no caps, because the brim hid
  the face.
- **Defender timing isn't a setting** in the app. The stack's depth and spacing are.
