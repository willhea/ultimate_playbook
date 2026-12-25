/** Example plays from a vertical stack. See docs/research/stacks.md. */
import { DEFAULT_STACK, stackPositions } from '../model/formations';
import type { PlayScript } from './script';

const stack = DEFAULT_STACK.vertical;
const setup = stackPositions(stack, { x: 40, y: 20 });
// Stack (decisions #28, #38): O3 (55,15), O4 (60,14.6), O5 (65,14.2), O6 (70,13.8), O7 (75,13.4): the front
// 5 yd to the break side of O1 (40,20), angling slightly further. The dump O2 is at (38,10).
// Open side is the bottom (y → 40).
//
// The formula for a cut (decisions #52, #53), one step each:
// 1. separate: get clear of the stack, across and up or down the field, to where the thrower
//    could throw it in or deep. Too far away and they can only cut in; too close, only out;
// 2. fake one way, so the defender has to go with it. Out is toward the end zone and the
//    sideline; in is back toward the disc;
// 3. plant and cut the other way, at an angle, so the throw goes to the side away from the
//    defender and the cutter's body protects it.
// Straight legs (#24). Defenders who bite on a fake are placed by hand.

// Coaching rule (see docs/research/stacks.md): cuts come from the back of the stack,
// where the cutter has the most room to build speed. The exceptions are end-zone sets
// and break-side cuts, which come from the front.

// Everyone has a job (decision #41): while O7 and O6 cut, the rest hold the lane open, then
// move up with the disc. `start` and `finish` are seconds into the step.

export const underThenDeep: PlayScript = {
  title: 'Vertical stack: back cuts under, then deep',
  setup: {
    positions: setup,
    stack,
    notes:
      'A vertical stack: O1 has the disc, O2 is the dump, well over on the break side, and five cutters line up downfield. The front of the stack stands to the break side of O1, so the open side is clear. The mark forces home: our right-handed thrower is forced to flick toward the home sideline, the bottom of the screen. Cuts start from the back of the stack.',
  },
  steps: [
    {
      name: 'O7 separates',
      notes:
        'O7 gets clear of the stack, across into the open side. From here O1 could hit them coming in or going deep, so D7 has to respect both. The rest of the stack holds still to keep the lane open, and O2 is there if O1 needs the dump.',
      duration: 1.8,
      runs: {
        O7: { from: 'O7', open: 10.5, ahead: 1.5 },
        // Placed by hand: D7 stays on the open side of O7, and deep.
        D7: { from: 'O7', open: 2.5, ahead: 3.5 },
      },
    },
    {
      name: 'O7 fakes out',
      notes:
        'O7 goes hard toward the end zone and the sideline, as if they want the deep throw. D7 has to turn and run with them, which leaves the space in front open.',
      duration: 1.1,
      runs: {
        O7: { from: 'O7', open: 2.5, ahead: 4.5 },
        // Placed by hand: D7 bites on the fake, and goes a bit further.
        D7: { from: 'O7', open: 0.5, ahead: 4 },
      },
    },
    {
      name: 'O7 plants and cuts in',
      notes:
        'O7 plants hard and cuts back in at an angle, toward the sideline. D7 is still going the other way. O1 throws to the sideline side, so O7 catches it with their body between D7 and the disc. While it’s in the air, O6 separates from the stack too, so they’re in the lane as O7 catches it, and the handlers start moving up.',
      duration: 4,
      runs: {
        O7: { x: 57, y: 33 },
        // Placed by hand: D7 turns around a beat late and chases, on the inside.
        D7: { to: { from: 'O7', break: 1.5, ahead: 5 }, start: 0.35 },
        O6: { to: { from: 'O6', open: 10, ahead: 4 }, start: 1.5, finish: 3.5 },
        // Placed by hand: D6 stays on the open side of O6, about level, watching the in cut.
        D6: { to: { from: 'O6', open: 3.5, ahead: 0.5 }, start: 1.7, finish: 3.7 },
        O1: { to: { from: 'O1', ahead: 7 }, start: 2.3 },
        O2: { to: { from: 'O2', ahead: 5 }, start: 2.7 },
      },
      throwTo: 'O7',
      throw: { pace: 'normal' },
    },
    {
      name: 'O6 fakes in',
      notes:
        'Now the same thing the other way around. O7 has the disc and looks up, and O6 is where the throw could come in or go deep. O6 goes hard in, as if they want the disc right there. D6 has to come down with them to stop it, which leaves the space behind open. O1 comes up to be the dump.',
      duration: 1.3,
      runs: {
        O6: { from: 'O6', ahead: -5.5, open: 1.5 },
        // Placed by hand: D6 bites on the fake, and ends up between O6 and the disc.
        D6: { from: 'O6', ahead: -2.5, open: 1 },
        O1: { from: 'disc', break: 9, back: 5 },
        O2: { from: 'O2', ahead: 4 },
        O3: { to: { from: 'O3', ahead: 4.5 }, start: 0.1 },
        O4: { from: 'O4', ahead: 5 },
        O5: { from: 'O5', ahead: 5.5 },
      },
    },
    {
      name: 'O6 plants and cuts out',
      notes:
        'O6 plants and cuts out at an angle, toward the end zone and the sideline, to the near corner. D6 is going the wrong way and has to turn and chase. It’s an easy throw for O7: they’re already facing that way, there’s nobody in between, and they put it out in front of O6, on the side away from D6. O2 fills in behind, and the stack moves up to re-form ahead of the disc.',
      duration: 4.4,
      runs: {
        O6: { x: 95, y: 35.5 },
        // Placed by hand: D6 turns a beat late and chases from behind, on the inside. D7 stays with O7 after the throw.
        D6: { to: { x: 91, y: 31.5 }, start: 0.35 },
        D7: { from: 'O7', break: 3, ahead: 2 },
        O2: { to: { from: 'disc', break: 18, back: 6 }, finish: 2 },
        O3: { to: { from: 'O3', ahead: 6.5 }, finish: 2.4 },
        O4: { to: { from: 'O4', ahead: 6 }, finish: 2.1 },
        O5: { to: { from: 'O5', ahead: 5.5 }, finish: 1.8 },
      },
      throwTo: 'O6',
      throw: { shape: 'slight', pace: 'normal' },
    },
  ],
};

export const clearAndReCut: PlayScript = {
  title: 'Vertical stack: clear, then the next cut',
  setup: {
    positions: setup,
    stack,
    notes:
      'Same stack. The downfield defenders line up on the open side and play deep, so they make their cutters come in. Watch how a cutter who doesn’t get the disc gets out of the way for the next one.',
  },
  steps: [
    {
      name: 'O7 goes deep, but it’s covered',
      notes: 'O7 cuts deep from the back of the stack, but D7 is already playing deep and stays with them, so there’s no huck.',
      duration: 3.2,
      runs: {
        O7: { to: { x: 90, y: 24 }, bend: { x: 0, y: 1 } },
        // Placed by hand: D7 runs step for step on the deep side.
        D7: { to: { x: 92.5, y: 27 }, bend: { x: 0, y: 1 } },
      },
    },
    {
      name: 'O7 clears, O6 sets up',
      notes:
        'O7 clears across to the break side, out of the open-side lane. O6 is now the back of the stack, and takes about 10 yards out into the open side to get clear of it.',
      duration: 2.4,
      runs: {
        O7: { x: 86, y: 6 },
        O6: { from: 'O6', open: 9, ahead: 4 },
        // Placed by hand: D6 stays deep and on the open side of O6.
        D6: { from: 'O6', open: 3.5, ahead: 3.5 },
      },
    },
    {
      name: 'O6 plants and cuts in',
      notes: 'O6 plants and cuts in, into the open-side lane O7 just cleared, for the flick.',
      duration: 2.8,
      runs: {
        O6: { x: 55, y: 27 },
      },
      throwTo: 'O6',
      release: 0.45,
    },
  ],
};

export const breakSideFromFront: PlayScript = {
  title: 'Vertical stack: break-side cut from the front',
  setup: {
    positions: setup,
    stack,
    notes:
      'The exception to cutting from the back: a break-side cut comes from the front of the stack, which is closest to the break-side space. It punishes D3 for cheating into the open side. The stack stands 15 yards deep so this throw is on.',
  },
  steps: [
    {
      name: 'O3 cuts flat to the break side',
      notes:
        'O3 makes a flat cut across to the break side. O1 throws as the cut starts: an inside-out flick past the mark’s low hand, the hard part, that bends back into O3’s path. It only works if that angle is open, and it has to be on for the stack to work. A backhand would have to go around the mark.',
      duration: 1.6,
      runs: {
        O3: { from: 'O3', break: 8 },
      },
      throwTo: 'O3',
      release: 0.1,
      // Inside-out: the disc leaves toward the break side, then flattens into O3's path.
      throwBend: { x: 4, y: -6.4 },
    },
  ],
};

export const dumpSwing: PlayScript = {
  title: 'Vertical stack: dump and swing',
  setup: {
    positions: setup,
    stack,
    notes:
      'The stall count is climbing and no cutter is open. The dump starts well over on the break side, a little behind the thrower, where they can cut upline or come back. The handlers reset the count and move the disc to the break side.',
  },
  steps: [
    {
      name: 'The dump comes back',
      notes: 'O2 comes back behind the thrower, and O1 throws as they start, in front of them. O2 runs onto the disc. The stall count starts over.',
      duration: 1.6,
      runs: {
        O2: { x: 33, y: 14 },
      },
      throwTo: 'O2',
      release: 0.25,
    },
    {
      name: 'Swing to the break side',
      notes:
        'O1 cuts up the break side, and O2 swings it as they go, into the space ahead of them. D2 steps up to mark O2. The disc is now on the side the defense was forcing away from, and the break-side lane is open.',
      duration: 2.2,
      runs: {
        O1: { to: { x: 47, y: 10 }, bend: { x: 3, y: 1 } },
      },
      throwTo: 'O1',
      release: 0.2,
      throwBend: { x: -1.5, y: -1 },
    },
  ],
};

export const verticalPlays: PlayScript[] = [underThenDeep, clearAndReCut, breakSideFromFront, dumpSwing];
