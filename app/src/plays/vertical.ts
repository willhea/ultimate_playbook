/** Example plays from a vertical stack. See docs/research/stacks.md. */
import { DEFAULT_STACK, stackPositions } from '../model/formations';
import type { PlayScript } from './script';

const stack = DEFAULT_STACK.vertical;
const setup = stackPositions(stack, { x: 40, y: 20 });
// Stack (decisions #28, #38): O3 (55,15), O4 (60,14.6), O5 (65,14.2), O6 (70,13.8), O7 (75,13.4): the front
// 5 yd to the break side of O1 (40,20), angling slightly further. The dump O2 is at (38,10).
// Open side is the bottom (y → 40).
//
// A cutter separates before cutting (decision #31): a set-up of about 10 yd, mostly across
// into the open side to get clear of the stack, a hard plant, then the cut, in straight legs
// (#24). Their defender stays on the open side, deep (placed by hand until the app does it).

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
      name: 'O7 sets up',
      notes:
        'O7 takes about 10 yards out into the open side, away from the stack, to get clear of it. That opens the whole field for a deep cut or an in cut, and makes D7 choose. D7 stays on the open side and respects the deep threat. The rest of the stack holds still to keep the lane open, and O2 is there if O1 needs the dump.',
      duration: 1.6,
      runs: {
        O7: { from: 'O7', open: 9, ahead: 4 },
        // Placed by hand: D7 stays deep and on the open side of O7.
        D7: { from: 'O7', open: 3.5, ahead: 3.5 },
      },
    },
    {
      name: 'O7 plants and cuts in',
      notes:
        'O7 plants hard and cuts back toward the disc in the open-side lane, away from the stack. O1 hits them with the flick. While the disc is in the air, O6 steps out into the lane behind O7, so they’re there as O7 catches it, and the handlers start moving up.',
      duration: 3.4,
      runs: {
        O7: { x: 55, y: 28 },
        O6: { to: { from: 'O6', open: 9, ahead: 4 }, start: 1, finish: 2.9 },
        // Placed by hand: D6 stays on the open side of O6, about level, watching the in cut.
        D6: { to: { from: 'O6', open: 3.5, ahead: 0.5 }, start: 1.2, finish: 3.1 },
        O1: { to: { from: 'O1', ahead: 7 }, start: 1.8 },
        O2: { to: { from: 'O2', ahead: 5 }, start: 2.2 },
      },
      throwTo: 'O7',
      release: 0.45,
    },
    {
      name: 'O6 fakes in',
      notes:
        'O7 has the disc and looks up. O6 takes a few hard steps in, as if they want the disc right there. D6 has to come down with them, which leaves the space behind open. O1 comes up to be the dump.',
      duration: 1.3,
      runs: {
        O6: { from: 'O6', ahead: -5, open: 0.5 },
        // Placed by hand: D6 bites on the fake, and ends up between O6 and the disc.
        D6: { from: 'O6', ahead: -1, open: 2 },
        O1: { from: 'disc', break: 9, back: 5 },
        O2: { from: 'O2', ahead: 4 },
        O3: { to: { from: 'O3', ahead: 4 }, start: 0.4 },
        O4: { to: { from: 'O4', ahead: 5 }, start: 0.2 },
        O5: { from: 'O5', ahead: 6 },
      },
    },
    {
      name: 'O6 cuts to the corner',
      notes:
        'O6 plants and cuts away on a diagonal, up and across to the near corner of the end zone, with D6 a step behind. It’s an easy throw for O7: they’re already facing that way, there’s nobody in between, and they put it out in front of O6 in the corner. O2 fills in behind, and the stack moves up to re-form ahead of the disc.',
      duration: 4.4,
      runs: {
        O6: { x: 95, y: 36 },
        // Placed by hand: D6 turns a beat late and chases from behind, on the inside. D7 stays with O7 after the throw.
        D6: { to: { x: 91, y: 32 }, start: 0.4 },
        D7: { from: 'O7', break: 3, ahead: 2 },
        O2: { to: { from: 'disc', break: 18, back: 6 }, finish: 2 },
        O3: { to: { from: 'O3', ahead: 7 }, finish: 2.4 },
        O4: { to: { from: 'O4', ahead: 6 }, finish: 2.1 },
        O5: { to: { from: 'O5', ahead: 5 }, finish: 1.8 },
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
      notes:
        'O7 cuts deep from the back of the stack, but D7 is already playing deep and stays with them. It would take a great throw, so O1 doesn’t force it. The rest of the stack holds still to keep the lane open.',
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
        'O7 clears across to the break side, out of the open-side lane, and takes D7 along. O6 is now the back of the stack. As O7 leaves, O6 takes about 10 yards out into the open side to get clear of the stack.',
      duration: 2.4,
      runs: {
        O7: { x: 86, y: 6 },
        O6: { to: { from: 'O6', open: 9, ahead: 4 }, start: 0.6 },
        // Placed by hand: D6 stays deep and on the open side of O6.
        D6: { to: { from: 'O6', open: 3.5, ahead: 3.5 }, start: 0.7 },
      },
    },
    {
      name: 'O6 plants and cuts in',
      notes:
        'O6 plants and cuts in, into the open-side lane O7 just cleared, for an easy flick. While the disc is in the air, the handlers start moving up, and O7 jogs back in to be the back of the stack again.',
      duration: 3.2,
      runs: {
        O6: { x: 55, y: 27 },
        O7: { to: { from: 'O5', break: 1, ahead: 14 }, start: 0.4 },
        O1: { to: { from: 'O1', ahead: 7 }, start: 1.6 },
        O2: { to: { from: 'O2', ahead: 5 }, start: 2 },
      },
      throwTo: 'O6',
      release: 0.42,
    },
    {
      name: 'Everyone moves up',
      notes:
        'O6 looks upfield. O1 comes up to be the dump, O2 fills in behind, and the stack moves up to re-form ahead of the disc, with the open-side lane clear for the next cut.',
      duration: 2.6,
      runs: {
        O1: { to: { from: 'disc', break: 9, back: 5 }, finish: 1.6 },
        O2: { to: { from: 'disc', break: 18, back: 6 }, finish: 2 },
        O3: { to: { from: 'O3', ahead: 11 }, start: 0.4 },
        O4: { to: { from: 'O4', ahead: 11 }, start: 0.2 },
        O5: { to: { from: 'O5', ahead: 11 }, finish: 2.4 },
        O7: { to: { from: 'O5', ahead: 5, break: 0.4 }, finish: 2.2 },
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
      name: 'O3 cuts flat to the break side',
      notes:
        'O3 makes a flat cut across to the break side. O1 throws as the cut starts: an inside-out flick past the mark’s low hand, the hard part, that bends back into O3’s path. It only works if that angle is open, and it has to be on for the stack to work. A backhand would have to go around the mark. O2 starts up the break side as the disc goes by.',
      duration: 1.6,
      runs: {
        O3: { from: 'O3', break: 8 },
        O2: { to: { from: 'O2', ahead: 4 }, start: 0.5 },
      },
      throwTo: 'O3',
      release: 0.1,
      // Inside-out: the disc leaves toward the break side, then flattens into O3's path.
      throwBend: { x: 4, y: -6.4 },
    },
    {
      name: 'Everyone moves up',
      notes:
        'O3 turns upfield with the disc on the break side, where the defense didn’t want it. O2 comes up to be the dump, O1 fills in behind, and the stack slides across and up to re-form ahead of the disc, leaving the break-side lane open for the next cut.',
      duration: 2.8,
      runs: {
        // Placed by hand: D3 goes around O3 to mark, not through them.
        D3: { to: { x: 57, y: 4.6 }, bend: { x: 5, y: 0 }, finish: 2 },
        O2: { to: { x: 47.5, y: 10 }, finish: 1.4 },
        O1: { to: { x: 48, y: 21 }, start: 0.3, finish: 2.2 },
        O4: { to: { from: 'O4', open: 4, ahead: 10 }, start: 0.4 },
        O5: { to: { from: 'O5', open: 4, ahead: 10 }, start: 0.2, finish: 2.6 },
        O6: { to: { from: 'O6', open: 4, ahead: 10 }, start: 0.1, finish: 2.5 },
        O7: { to: { from: 'O7', open: 4, ahead: 10 }, finish: 2.4 },
      },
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
      notes:
        'O2 comes back behind the thrower, and O1 throws as they start, in front of them. O2 runs onto the disc. The stall count starts over. Downfield, the stack starts sliding away from the break side, to open it up.',
      duration: 1.6,
      runs: {
        O2: { x: 33, y: 14 },
        O3: { to: { from: 'O3', open: 3, ahead: 3 }, start: 0.5 },
        O4: { to: { from: 'O4', open: 3, ahead: 3 }, start: 0.5 },
        O5: { to: { from: 'O5', open: 3, ahead: 3 }, start: 0.5 },
        O6: { to: { from: 'O6', open: 3, ahead: 3 }, start: 0.5 },
        O7: { to: { from: 'O7', open: 3, ahead: 3 }, start: 0.5 },
      },
      throwTo: 'O2',
      release: 0.25,
    },
    {
      name: 'Swing to the break side',
      notes:
        'O1 cuts up the break side, and O2 swings it as they go, into the space ahead of them. D2 steps up to mark O2. The disc is now on the side the defense was forcing away from, and the stack has moved over to leave the break-side lane open.',
      duration: 2.2,
      runs: {
        O1: { to: { x: 47, y: 10 }, bend: { x: 3, y: 1 } },
        O3: { from: 'O3', open: 4, ahead: 4 },
        O4: { from: 'O4', open: 4, ahead: 4 },
        O5: { from: 'O5', open: 4, ahead: 4 },
        O6: { from: 'O6', open: 4, ahead: 4 },
        O7: { from: 'O7', open: 4, ahead: 4 },
      },
      throwTo: 'O1',
      release: 0.2,
      throwBend: { x: -1.5, y: -1 },
    },
    {
      name: 'O2 comes up behind',
      notes: 'O1 looks up the break side, which is wide open for the next cut. O2 comes up behind to be the dump again.',
      duration: 2,
      runs: {
        O2: { to: { x: 41, y: 16 }, finish: 1.5 },
      },
    },
  ],
};

export const verticalPlays: PlayScript[] = [underThenDeep, clearAndReCut, breakSideFromFront, dumpSwing];
