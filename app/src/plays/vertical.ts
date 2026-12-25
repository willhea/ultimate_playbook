/** Example plays from a vertical stack. See docs/research/stacks.md. */
import { DEFAULT_STACK, stackPositions } from '../model/formations';
import type { PlayScript } from './script';

const stack = DEFAULT_STACK.vertical;
const setup = stackPositions(stack, { x: 40, y: 20 });
// Stack (decisions #28, #38): O3 (55,15), O4 (60,14.6), O5 (65,14.2), O6 (70,13.8), O7 (75,13.4): the front
// 5 yd to the break side of O1 (40,20), angling slightly further. The dump O2 is at (38,10).
// Open side is the bottom (y → 40).
//
// The formula for a cut (decisions #52–#54), one step each:
// 1. separate: get clear of the stack with one short, straight run across, to where the
//    thrower could throw it in or deep. Too close and they can only cut out;
// 2. fake one way, so the defender has to go with it. Out is toward the end zone and the
//    sideline; in is back toward the disc;
// 3. plant and cut the other way, at an angle, so the throw goes to the side away from the
//    defender and the cutter's body protects it.
// Straight legs (#24). Defenders who bite on a fake are placed by hand.

// Coaching rule (see docs/research/stacks.md): cuts come from the back of the stack,
// where the cutter has the most room to build speed. The exceptions are end-zone sets
// and break-side cuts, which come from the front. After a swing to the break side, the next
// cut comes from the back again, and the stack stays put (#55).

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
        'O7 gets clear of the stack: one short, straight run across into the open side. They stay deep, so D7 has to respect the deep throw as well as the in cut. The rest of the stack holds still to keep the lane open, and O2 is there if O1 needs the dump.',
      duration: 1.7,
      runs: {
        O7: { from: 'O7', open: 9.5, ahead: 0.5 },
        // Placed by hand: D7 stays on the open side of O7, and deep.
        D7: { from: 'O7', open: 2.5, ahead: 3 },
        // Placed by hand: D6 takes a step out of the way as O7 comes by.
        D6: { to: { from: 'O6', open: 3.5, ahead: 2.3 }, finish: 0.8 },
      },
    },
    {
      name: 'O7 fakes out',
      notes:
        'O7 takes a few hard steps toward the end zone and the sideline, as if they want the deep throw. D7 has to turn and run with them, which leaves the space in front open.',
      duration: 0.9,
      runs: {
        O7: { from: 'O7', open: 1.5, ahead: 3 },
        // Placed by hand: D7 bites on the fake, and goes a bit further.
        D7: { from: 'O7', open: 0.5, ahead: 4 },
      },
    },
    {
      name: 'O7 plants and cuts in',
      notes:
        'O7 plants hard and cuts back in at an angle, toward the sideline. D7 is still going the other way. O1 throws to the sideline side, so O7 catches it with their body between D7 and the disc. While it’s in the air, O6 separates from the stack too, so they’re in the lane as O7 catches it, and the handlers start moving up.',
      duration: 3.6,
      runs: {
        O7: { x: 56, y: 32.5 },
        // Placed by hand: D7 turns around a beat late and chases, on the inside.
        D7: { to: { from: 'O7', break: 1.5, ahead: 5 }, start: 0.35 },
        O6: { to: { from: 'O6', open: 10, ahead: 4.5 }, start: 1.3, finish: 3.2 },
        // Placed by hand: D6 stays on the open side of O6, about level, watching the in cut.
        D6: { to: { from: 'O6', open: 3.5, ahead: 0.5 }, start: 1.5, finish: 3.4 },
        O1: { to: { from: 'O1', ahead: 7 }, start: 2 },
        O2: { to: { from: 'O2', ahead: 5 }, start: 2.3 },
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
        O6: { from: 'O6', ahead: -5, open: 1.5 },
        // Placed by hand: D6 bites on the fake, and ends up between O6 and the disc.
        D6: { from: 'O6', ahead: -2.5, open: 1 },
        O1: { from: 'disc', break: 9, back: 5 },
      },
    },
    {
      name: 'O6 plants and cuts out',
      notes:
        'O6 plants and cuts out at an angle, toward the end zone and the sideline, to the near corner. D6 is going the wrong way and has to turn and chase. It’s an easy throw for O7: they’re already facing that way, there’s nobody in between, and they put it out in front of O6, on the side away from D6. O2 fills in behind, and the stack moves up to re-form ahead of the disc.',
      duration: 4.4,
      runs: {
        O6: { x: 94, y: 35.5 },
        // Placed by hand: D6 turns a beat late and chases from behind, on the inside. D7 stays with O7 after the throw.
        D6: { to: { x: 90, y: 31.5 }, start: 0.35 },
        D7: { from: 'O7', break: 3, ahead: 2 },
        O2: { to: { from: 'disc', break: 18, back: 4 }, finish: 2 },
        // Placed by hand: D2 moves up with O2, between them and the end zone.
        D2: { to: { from: 'O2', open: 2, ahead: 3 }, finish: 2.2 },
        O3: { to: { from: 'O3', ahead: 11 }, start: 0.8 },
        O4: { to: { from: 'O4', ahead: 11 }, start: 0.7 },
        O5: { to: { from: 'O5', ahead: 11 }, start: 0.6 },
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
      name: 'O7 separates',
      notes:
        'It starts like “Back cuts under, then deep”: O7 gets clear of the stack with one short, straight run across into the open side. The rest of the stack holds still to keep the lane open.',
      duration: 1.6,
      runs: {
        O7: { from: 'O7', open: 9.5, ahead: 0.5 },
        // Placed by hand: D7 stays level, on the open side.
        D7: { from: 'O7', open: 3.5, ahead: 0.5 },
        // Placed by hand: D6 takes a step out of the way as O7 comes by.
        D6: { to: { from: 'O6', open: 3.5, ahead: 2.3 }, finish: 0.8 },
      },
    },
    {
      name: 'O7 fakes out, but D7 doesn’t bite',
      notes:
        'O7 takes a few hard steps toward the end zone and the sideline, as if they want the deep throw. This time D7 doesn’t go for it. They stay on the side the disc would come from.',
      duration: 0.8,
      runs: {
        O7: { from: 'O7', open: 1.5, ahead: 3 },
        // Placed by hand: D7 waits for the in cut.
        D7: { from: 'O7', open: 2.5, ahead: -2 },
      },
    },
    {
      name: 'O7 cuts in, but it’s covered',
      notes:
        'O7 plants and cuts in, and D7 is there, between them and the disc. O1 looks and doesn’t force it. O6 is now the back of the stack. They see right away that O7 is covered, and separate from the stack while O7 is still cutting, so no time is lost.',
      duration: 1.5,
      runs: {
        O7: { x: 69, y: 27.6 },
        // Placed by hand: D7 stays between O7 and the disc.
        D7: { from: 'O7', open: 1.5, ahead: -2.5 },
        O6: { to: { from: 'O6', open: 9.5, ahead: 1.5 } },
        // Placed by hand: D6 stays on the open side of O6, and deep.
        D6: { to: { from: 'O6', open: 2.5, ahead: 3 } },
      },
    },
    {
      name: 'O7 clears, O6 fakes out',
      notes:
        'O7 doesn’t wait around: they clear in front of the stack toward the break side, and take D7 along. That empties the lane. O6 fakes out, as if they want the deep throw, and D6 has to turn and run with them.',
      duration: 1,
      runs: {
        O7: { x: 62.5, y: 25.8 },
        // Placed by hand: D7 stays with O7, on the side toward the disc.
        D7: { from: 'O7', open: 1, ahead: -2.5 },
        O6: { to: { from: 'O6', open: 1.5, ahead: 3 }, start: 0.1 },
        // Placed by hand: D6 bites on the fake, and goes a bit further.
        D6: { to: { from: 'O6', open: 0.5, ahead: 4 }, start: 0.1 },
      },
    },
    {
      name: 'O6 plants and cuts in',
      notes:
        'O6 plants and cuts in at an angle, toward the sideline, into the lane O7 just cleared. D6 is still going the other way, so it’s an easy flick, out on the side away from D6. O7 keeps going to the break side, and the handlers start moving up while the disc is in the air.',
      duration: 2.9,
      runs: {
        O6: { x: 58, y: 31.5 },
        // Placed by hand: D6 turns around a beat late and chases, on the inside.
        D6: { to: { from: 'O6', break: 1.5, ahead: 5 }, start: 0.35 },
        O7: { to: { x: 50.5, y: 12.5 }, bend: { x: -8, y: 2 } },
        D7: { to: { from: 'O7', open: 2, ahead: -2 }, bend: { x: -8, y: 2 } },
        O1: { to: { from: 'O1', ahead: 6 }, start: 1.8 },
        O2: { to: { from: 'O2', ahead: 2.5 }, start: 2.1 },
      },
      throwTo: 'O6',
      throw: { pace: 'normal' },
    },
    {
      name: 'The handlers move up',
      notes:
        'O6 looks upfield. O1 comes up to be the dump, O2 fills in behind, and the stack only steps up a little: it’s already ahead of the disc, and the open-side lane is clear for the next cut from the back. O7 jogs up the break side to get back in line.',
      duration: 2.6,
      runs: {
        O1: { to: { from: 'disc', break: 9, back: 5 }, finish: 1.6 },
        O2: { to: { from: 'disc', break: 18, back: 5 }, finish: 2 },
        // Placed by hand: D2 moves up with O2, between them and the end zone.
        D2: { to: { from: 'O2', open: 2, ahead: 3 }, finish: 2.2 },
        O3: { to: { from: 'O3', ahead: 4.5 }, start: 0.4 },
        O4: { to: { from: 'O4', ahead: 4.5 }, start: 0.3 },
        O5: { to: { from: 'O5', ahead: 4.5 }, start: 0.2 },
        O7: { x: 62, y: 7.5 },
        // Placed by hand: D7 goes with O7, outside the stack.
        D7: { from: 'O7', open: 0.5, ahead: -3 },
      },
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
      name: 'O3 fakes to the open side',
      notes:
        'O3 takes a few hard steps to the open side, as if they want the easy flick. D3 is already cheating that way, and goes further to take it away. That leaves the whole break side open behind them.',
      duration: 1.1,
      runs: {
        O3: { from: 'O3', open: 4 },
        // Placed by hand: D3 bites on the fake, and stays on the open side of O3.
        D3: { from: 'O3', open: 3.5, ahead: 1 },
      },
    },
    {
      name: 'O3 cuts flat to the break side',
      notes:
        'O3 plants and makes a flat cut across to the break side. O1 throws as the cut starts: an inside-out flick past the mark’s low hand, the hard part, that bends back into O3’s path. It only works if that angle is open, and it has to be on for the stack to work. A backhand would have to go around the mark. O2 starts up the break side as the disc goes by. At the back of the stack, O7 fakes out, ready to go next.',
      duration: 2.1,
      runs: {
        O3: { from: 'O3', break: 12 },
        O2: { to: { from: 'O2', ahead: 4 }, start: 0.9 },
        O7: { to: { from: 'O7', ahead: 4.5, break: 1.5 }, start: 0.8 },
      },
      throwTo: 'O3',
      release: 0.1,
      // Inside-out: the disc leaves toward the break side, then flattens into O3's path.
      throwBend: { x: 4, y: -6.4 },
    },
    {
      name: 'O7 cuts in on the break side',
      notes:
        'O3 turns upfield with the disc on the break side, and the next cut is already on its way. O7 plants and cuts in from the back of the stack, at an angle toward the sideline. The stack doesn’t need to run away: D7 is on the open side of it, so O7 is already open just because it’s the break side. O3 throws before D3 can set the mark, and O2 comes up to be the next dump.',
      duration: 2.6,
      runs: {
        O7: { x: 66, y: 4.5 },
        // Placed by hand: D3 is still catching up from the open side.
        D3: { from: 'O3', open: 3.5, ahead: 1.5 },
        O2: { to: { x: 47.5, y: 10 }, finish: 2.2 },
        O1: { to: { x: 47, y: 21 }, start: 0.3 },
        O4: { to: { from: 'O4', ahead: 4 }, start: 0.6 },
        O5: { to: { from: 'O5', ahead: 4 }, start: 0.6 },
        O6: { to: { from: 'O6', ahead: 4 }, start: 0.6 },
      },
      throwTo: 'O7',
      throw: { pace: 'normal' },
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
      name: 'The dump fakes upline',
      notes:
        'O2 takes a few hard steps up the break side, as if they want the disc going forward. D2 has to go with them, because that’s the throw that hurts, but stays close.',
      duration: 1.1,
      runs: {
        O2: { from: 'O2', ahead: 4.5 },
        // Placed by hand: D2 stays just upfield, close enough to stop the upline throw.
        D2: { from: 'O2', ahead: 3, open: 1.5 },
      },
    },
    {
      name: 'The dump comes back',
      notes:
        'O2 plants and comes back behind the thrower, and O1 throws as they start, in front of them. O2 runs onto the disc. The stall count starts over.',
      duration: 1.9,
      runs: {
        O2: { x: 33, y: 14 },
        // Placed by hand: D2 was going upline, so they follow a beat late, just upfield of O2.
        D2: { to: { from: 'O2', open: 0.6, ahead: 3 }, start: 0.3 },
        // Placed by hand: O1 is the dump now. D1 drops a step to stay between them and the
        // end zone, instead of running around to the open side.
        D1: { to: { from: 'O1', open: 0.5, ahead: 3 }, start: 0.5 },
      },
      throwTo: 'O2',
      release: 0.25,
    },
    {
      name: 'Swing to the break side',
      notes:
        'O1 cuts up the break side, and O2 swings it as they go, into the space ahead of them. D2 steps across to the break side to stop it, a moment too late. D1 is right with O1, but O1 gets the first step, on the side away from them. The disc is now on the side the defense was forcing away from. The stack stays where it is, and at the back O7 fakes out, ready to go next.',
      duration: 2.2,
      runs: {
        O1: { to: { x: 47, y: 10 }, bend: { x: -2, y: -1.5 } },
        // Placed by hand: D1 chases, a beat late.
        D1: { to: { from: 'O1', open: 3, ahead: 1 }, start: 0.35 },
        // Placed by hand: D2 sets the mark on the break side, just after the disc has gone.
        D2: { to: { from: 'O2', break: 1.5, ahead: 2.5 }, start: 0.7 },
        O7: { to: { from: 'O7', ahead: 4.5, break: 1.5 }, start: 0.9 },
      },
      throwTo: 'O1',
      release: 0.2,
      throwBend: { x: -1.5, y: -3 },
    },
    {
      name: 'O7 cuts in on the break side',
      notes:
        'O1 looks up the break side, and O7 plants and cuts in from the back of the stack, at an angle toward the sideline. The stack doesn’t need to run away: D7 is on the open side of it, so O7 is already open just because it’s the break side. O1 throws before D1 can set the mark, and O2 comes up behind to be the next dump.',
      duration: 2.6,
      runs: {
        O7: { x: 63, y: 5 },
        // Placed by hand: D1 is still catching up from the open side.
        D1: { from: 'O1', open: 3.5, ahead: 1.5 },
        O2: { x: 39, y: 16 },
        O3: { to: { from: 'O3', ahead: 5 }, start: 0.4 },
        O4: { to: { from: 'O4', ahead: 5 }, start: 0.4 },
        O5: { to: { from: 'O5', ahead: 5 }, start: 0.4 },
        O6: { to: { from: 'O6', ahead: 5 }, start: 0.4 },
      },
      throwTo: 'O7',
      throw: { pace: 'normal' },
    },
  ],
};

export const verticalPlays: PlayScript[] = [underThenDeep, clearAndReCut, breakSideFromFront, dumpSwing];
