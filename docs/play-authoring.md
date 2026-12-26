# Writing plays: a guide for Claude

How an AI session (Claude, working in this repository) turns the coach's description of a
play into a draft the coach can watch, and then into a playbook play. The direction is
decision #21: the coach describes a play in their own words, Claude builds it, the coach
watches it from a link and asks for changes in the chat.

**Read first:** the coaching decisions in [`00-open-questions.md`](00-open-questions.md)
(they're rules), the words in [`glossary.md`](glossary.md) (write "open side" and "break
side"), and [the first vocabulary](strategy.md#the-first-vocabulary-vertical-stack).
Focus for now: **the vertical stack** (decision #23).

## The loop

1. The coach describes a play.
2. Write it as a script in `app/drafts/<name>.json` (the folder is ignored by git).
3. In `app/`, run `npm run play -- drafts/<name>.json`. It:
   - explains anything malformed in the script, in plain words;
   - runs the same checks as every built-in play (`validatePlay`): players on the field,
     nobody on top of anyone or running through anyone, believable running and throwing
     speeds, and nobody still holding the disc at stall 10 (9 seconds after the catch, #61);
   - saves a picture of each step to `app/drafts/pictures/`;
   - prints a **draft link** to the live app, with the whole play inside the link.
4. **Look at every picture** and fix the errors and warnings before the coach sees anything.
   Check it against the coach's rules below too; the checks don't know them all yet.
5. Send the coach the draft link and a one-line summary of each step. They watch it on their
   computer, and use **Phone preview** (in the watch view) to see it as teammates will
   (decision #22).
6. Change the script from the coach's notes, run the check again, send the new link. Repeat.
7. When the coach is happy, add the play to `app/src/plays/vertical.ts` as a `PlayScript`
   (it's the same shape, written in TypeScript), list it in `verticalPlays`, run
   `npm run check` and `npm run screenshots`, and open a pull request.

## When the coach sends a drawing

The coach can draw corrections on a play (**Draw** in the watch view, decision #70) and paste
them in the chat. Each line of the message is one mark: the step and the moment it was drawn
on, whose run it is or that it's a throw, then its length, angle, plants, bend and end spot.
Work from those numbers. Angles are off straight ahead or straight back along the field, spots
are in the coordinates below, and a throw's right and left are the thrower's.
- The link opens the drawing on the play. To look at it on your branch, open the part after
  `#` in `npm run dev`. A playbook link shows the play as it is now, so after a change you see
  the coach's lines over the new version: compare them before sending it back.
- A drawing is where to go, not when to arrive or how fast. Work out the timing as usual, and
  ask if the coach's note doesn't settle it.
- If a drawn cut or throw breaks one of the coach's rules, say so rather than changing the line.

## The field

All positions are in **yards**, as `{ "x": …, "y": … }`.
- **x runs along the field, 0 to 110,** and the offense attacks to the **right**. The left
  end zone is x 0–20, the central zone x 20–90, and the end zone being attacked x 90–110.
  The brick marks are at x 40 and x 70, y 20.
- **y runs across the field, 0 to 40.** y = 0 is the **away** sideline (top of the screen);
  y = 40 is the **home** sideline (bottom). The middle is y = 20.
- With the default force (home, decision #8) the **open side is toward y = 40** and the
  **break side toward y = 0**.

## The script

```json
{
  "title": "Vertical stack: back cuts in",
  "setup": {
    "notes": "What to say over the starting positions.",
    "positions": {},
    "holder": "O1"
  },
  "steps": [
    {
      "name": "O7 sets up",
      "notes": "What to say over this step.",
      "duration": 1.6,
      "runs": {
        "O7": { "from": "O7", "open": 9, "ahead": 4 },
        "D7": { "from": "O7", "open": 3.5, "ahead": 3.5 }
      }
    },
    {
      "name": "O7 plants and cuts in",
      "notes": "What to say over this step.",
      "duration": 3.4,
      "runs": { "O7": { "from": "disc", "ahead": 15, "open": 8 } },
      "throwTo": "O7",
      "release": 0.45,
      "throwBend": { "x": 1.5, "y": 1.5 }
    }
  ]
}
```

- **Players** are `O1`–`O7` (offense, blue) and `D1`–`D7` (defense, orange). D*n* guards O*n*.
- **A spot** is either field yards, `{ "x": 50, "y": 28 }`, or **relative to a player**, the
  way the coach thinks (decision #30): `{ "from": "O1", "break": 10, "back": 2 }` is 10 yd to
  the break side of O1 and 2 yd behind. Use `open` or `break`, and `ahead` (downfield) or
  `back`. They flip with the force. `"from": "disc"` means whoever has the disc at the start
  of the step. **Prefer relative spots:** they say what the coach means, and survive a change
  to the setup.
  - In a step, a spot is relative to where that player **ends** the step, so
    `"D7": { "from": "O7", … }` follows O7's new spot. A player placed from **themselves**
    moves from where they started the step: `"O7": { "from": "O7", "open": 9, "ahead": 4 }`
    is a 10 yd set-up, mostly across into the open side.
- **`setup.positions`** only needs the players that differ from the default vertical stack
  (decision #28), with O1 at (35, 20):
  - O2, the dump: 10 yd to the break side and 2 yd behind O1, at (33, 10);
  - O3–O7 at x = 50, 55, 60, 65, 70 (the stack is 15 yd deep, decision #38): O3 5 yd to the
    break side of O1 (y = 15), and each cutter
    behind 0.4 yd further over (y = 14.6, 14.2, 13.8, 13.4);
  - the defenders on the open side of their player, about 2 yd of grass between them; D2
    downfield of O2, shaded toward O1 (guarding the upline); the mark on the break side of O1.

  Moving an offensive player in the setup brings their defender along, unless the script
  places that defender too. `holder` is who has the disc (default O1).
- **A step** is one coaching beat. Everyone moves from where they were to where the step
  says, over `duration` seconds. Players not in `runs` stay where they are.
- **`runs`**: where a player ends the step, either a spot or `{ "to": spot, "bend": { "x", "y" } }`.
  The bend is an offset from the middle of the straight path, which curves the run. No bend
  means a straight run.
  A run can also take only part of the step: `{ "to": spot, "start": 0.6, "finish": 2.4 }`,
  in seconds into the step. The player waits, runs, then stands watching the play. Use it so
  players don't all move at once. Their defender follows, a reaction later.
- **`throwTo`**: who catches the disc in this step.
- **`throw`** (optional) says the throw in coaching words (decision #36):
  `{ "kind": "flick", "shape": "slight", "pace": "normal" }`, each optional.
  - `kind`: `flick` (default), `backhand`, `hammer` or `scoober`. A hammer leaves the hand on
    edge and turns over; a scoober flies upside down. Both go out to the thrower's left and drop back right.
  - `shape`: `slight` (default), `big`, `straight`, `io` (inside-out) or `oi` (outside-in).
    Seen by a right-handed thrower: an inside-out flick bows out to their left and flattens
    back right (the break-side flick, #38); outside-in bows right. A backhand is the mirror
    image. `slight` and `big` are outside-in: out away from the mark and back in.
  - `pace`: `hard` (17 yd/s), `normal` (13), `floaty` (9) or `huck` (13, and long, so it hangs).
    With a pace, leave out `release`: the app releases the throw so it reaches the receiver
    as they catch it.
- **`release`**: when the disc leaves the thrower's hand, either a fraction of the step
  (default 0.4) or `"plant"`: a **lead pass released on the plant**. The thrower lets go as
  the step starts (where the cutter plants), at the throw's pace (default normal). The
  receiver runs the way their `runs` spot says, at the same speed, but only as far as they
  need: the app works out where they catch it, where they stop, and the step's length.
- **`throwBend`** curves the throw by hand, the same way `bend` curves a run; it overrides
  the shape.
- **`facing`** (rare): `{ "D7": 90 }` fixes a player's facing in degrees at the end of the
  step (0 = toward the attacking end zone, 90 = toward the home sideline).

## What the app does by itself

So a script describes the offense, and any deliberate defense, and nothing else:
- **Defenders** chase a step behind a player who cuts. When the disc moves, or their player
  only shifts, they go back into position: open side, from where the disc now is (a handler
  behind the disc is guarded like the dump). Otherwise they keep their spacing.
  While the disc is in the air to their player they stay with them; they **mark in the step
  after the catch** (decision #27), so a play whose last step is a catch ends without a new
  mark. Nobody marks after a score. Moving a defender in `runs` places them by hand for that
  step only.
- **The force** shows on the mark, and only for a thrower who had the disc when the step
  began.
- **The setup's defenders** line up on the open side: even with their player near the disc,
  deep further downfield (decision #12). The dump's defender guards the upline: downfield of
  the dump, shaded toward the thrower, taking away the upline cut and the around swing.
- **Defenders run straight**, like cutters, unless a straight line would take them through
  their player; then they go round.
- **Motion** (#24): players carry their speed from one step into the next. Running straight
  on, they don't slow down; where the run changes direction they **plant** (a quick
  slow-down, harder the sharper the turn, then drive out); they stop only when the next
  step leaves them standing. Getting going from standing takes about 0.6 s. A step's
  `duration` covers the whole leg, so a short step for a long run means a fast run: a 10 yd
  set-up in 1.6 s peaks at about 8 yd/s.
- **Defenders react a beat late** (#26): when their player starts running or plants, a
  defender chasing from behind keeps going the old way for about 0.35 s (or stands, if they
  were standing), then plants and chases. They lose ground because of that, not by a set
  amount, so a sharper or quicker cut beats them by more. A defender already ahead of the run
  (a mark the thrower cuts past) doesn't wait. A defender stepping up to mark hustles there
  and sets the mark before the throw. The values are first guesses until the coach picks on
  the comparison page (`#compare=defense` on the live site).
- **Catching on the run:** a receiver running onto a throw catches it at full speed, as
  they start to slow, then takes a few steps (about 2–3 yd) to stop where their step ends.
  So the throw is aimed a little short of the receiver's end spot. A receiver standing
  still catches it as the step ends. Each throw's height comes from how long it hangs.
- **Facing:** runners face where they run (on a hard plant a cutter glances back at the
  disc), defenders face their player, the offense faces the disc.

## The coach's rules (from the decisions)

- **Everyone has a job** (#41): the players not cutting hold the lane open, come up to be the
  dump, or re-form the stack ahead of the disc. "Back cuts under, then deep" is the model.
- **The rules in `engine/src/rules.rs` hold** (#40). `npm run play` lists any the draft breaks,
  as "Rule · …" lines.
- **Make the throw easy** (#51): a good offense doesn't rely on great throws. Use a fake or
  better spacing to get the cutter open, and send them where the thrower already looks, before
  reaching for a bigger bend or a longer throw. In "Back cuts under, then deep", O6 fakes in,
  then goes to the near corner.
- **If a throw does have to be a huck, it goes around the defender** (#42): `"shape": "big"`, landing well into the end zone,
  with the receiver's body between their defender and the disc.

- **Vertical stack: cuts come from the back of the stack.** End-zone sets and break-side
  cuts come from the front (decision #7; a test enforces it for the built-in plays).
- **A vertical stack cut has three parts** (#52, #53; `npm run play` checks them):
  1. **Separate:** one straight run, about 10 yd, away from the stack (#54). Don't
     run in toward the thrower first: it takes too long. Plant at least 8 yd from the stack.
     Too close to the thrower and they can only cut out. Too close to the stack is a pick.
     Stay at least 3 yd from the other defenders, and more is better: they don't step aside
     (#60), and going through one is a foul or a pick (#68). From the back of the stack, one straight run out toward
     the end zone and the sideline separates and fakes in one step (#64).
  2. **Fake** 3 to 5 yd one way. Out is toward the end zone and the sideline; in is back toward
     the disc. Place the defender by hand, going a bit further than the cutter does.
  3. **Plant and cut the other way, at an angle,** rarely straight in or out, so the throw goes to
     the side away from the defender. Start the defender's chase about 0.35 s late, on the inside.

  "Back cuts under, then deep" is the example. After a swing to the break side the stack stays
  put, and the next cut comes from the back, on the break side (#55). They're open because of
  the side, so the distance isn't checked.
- **Cuts are straight legs with hard changes of direction**, not smooth arcs, with no bend: the
  app plants where the steps meet (#24).
- **Throws lead the receiver to space,** on the side away from their defender, at a good
  angle. Most throws bend slightly (#25).
- **Timing throws** (a break-side cut from the front, the dump and swing) go up as the cut
  starts or before, and the receiver runs onto the disc: use an early `release`, about 0.2
  (#26).
- **The break-side cut from the front** is flat across, and the throw is an inside-out flick
  past the mark's low hand: it leaves toward the break side and flattens into the cutter's path
  (a bend toward the break side and downfield, like `{ "x": 4, "y": -6.4 }` for an 8 yd cut).
  A backhand would have to go around the mark. Don't draw step-outs (#38).
- **What the thrower looks for goes with the stall count** (#62). The coach's rules of thumb, not
  checks; it depends on the situation:
  - A **cutter** who has just caught it: 1–2 continuation, where the cutter was running (most
    often the break side), or a huck if it's open; 3–4 throws downfield; 5–6 the dump, facing
    them with their chest and staying with them; 7–8 a second reset; 9 punt, as far downfield
    as they can, quickly.
  - A **handler:** 1–2 a quick swing, or a huck if it's open; 3–5 throws downfield; 6–7 the
    dump; 8 a second reset; 9 punt.
  - Nothing is planned for 10. That's the turnover.
- **Talk to the coach in relative terms** too: "O2 is 10 yd break side, 2 yd behind O1",
  not coordinates (#30).

The order they'll arrive in is in [`strategy.md`](strategy.md#recommended-order-updated-after-the-strategy-session).
