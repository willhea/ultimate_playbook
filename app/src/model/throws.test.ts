import { describe, expect, it } from 'vitest';
import { scriptPlay, type PlayScript } from '../plays/script';
import { underThenDeep, dumpSwing } from '../plays/vertical';
import { catchAt, evaluate, frameTimes, throwFlight } from './engine';
import { flipForce, setHolder } from './edit';
import { dist } from './geometry';
import { CURVE, CURVES, PACE_SPEED, throwBend } from './throws';
import { validatePlay } from './validate';
import { stepMotion } from '../test/motion';

/** O7 separates from the stack, then cuts under for O1's throw. Its own spots, so changing the built-in plays doesn't change these tests. */
const o7Separates = { name: 'O7 separates', notes: '', duration: 1.8, runs: { O7: { x: 76.5, y: 23.9 } } };
const o7Cut: PlayScript['steps'][number] = { name: 'O7 cuts in', notes: '', duration: 4, runs: { O7: { x: 57, y: 33 } }, throwTo: 'O7', throw: { pace: 'normal' } };
const cut = (step: Partial<PlayScript['steps'][number]> = {}): PlayScript => ({
  ...underThenDeep,
  steps: [o7Separates, { ...o7Cut, ...step }],
});

/** Which way a bend bows out from the line from `from` to `to`, seen by the thrower: +1 left, −1 right. */
const bows = (from: { x: number; y: number }, to: { x: number; y: number }, bend: { x: number; y: number } | null) => {
  if (!bend) return 0;
  const left = { x: to.y - from.y, y: -(to.x - from.x) };
  return Math.sign(bend.x * left.x + bend.y * left.y);
};

describe('catching on the run', () => {
  const play = scriptPlay(cut());
  const times = frameTimes(play);
  const c = catchAt(play, 2);
  const T = play.frames[2].duration;
  const at = (u: number) => evaluate(play, times[1] + T * u);

  it('catches a lead pass at full speed, then takes a few steps to stop where the step ends', () => {
    expect(c).toBeLessThan(1);
    const h = 1e-3;
    const speed = dist(at(c - h).players.O7.pos, at(c + h).players.O7.pos) / (2 * h * T);
    expect(speed).toBeGreaterThan(0.95 * stepMotion(play, 2, 'O7').profile.vc);
    const caughtAt = at(c).players.O7.pos;
    const stop = play.frames[2].positions.O7;
    expect(dist(caughtAt, stop)).toBeGreaterThan(1.5);
    expect(dist(caughtAt, stop)).toBeLessThan(5);
  });

  it('has the disc fly to where the receiver is when they catch it, then go with them', () => {
    const justBefore = at(c - 0.001).disc;
    const justAfter = at(c + 0.001).disc;
    expect(justBefore.inFlight).toBe(true);
    expect(justAfter.inFlight).toBe(false);
    expect(dist(justBefore.pos, justAfter.pos)).toBeLessThan(0.2);
    expect(dist(throwFlight(play, 2)!.to, justAfter.pos)).toBeLessThan(0.2);
    const later = at((c + 1) / 2);
    expect(dist(later.disc.pos, later.players.O7.pos)).toBeLessThan(1.2);
  });

  it('catches at the end of the step for a receiver standing still', () => {
    // The dump in "dump and swing", but O2 waits for it rather than running onto it.
    const standing = scriptPlay({ ...dumpSwing, steps: [{ ...dumpSwing.steps[0], runs: {} }] });
    expect(catchAt(standing, 1)).toBe(1);
  });

  it('draws a higher arc for a throw that hangs longer', () => {
    const peak = (p: ReturnType<typeof scriptPlay>) => {
      const g = throwFlight(p, 2)!;
      return evaluate(p, frameTimes(p)[1] + (g.release + g.caught) / 2).disc.height;
    };
    expect(peak(scriptPlay(cut({ release: undefined, throw: { pace: 'floaty' } })))).toBeGreaterThan(
      peak(scriptPlay(cut({ release: undefined, throw: { pace: 'hard' } }))) + 0.1,
    );
  });
});

describe('which throw it is', () => {
  const flight = (kind?: 'flick' | 'hammer') => throwFlight(scriptPlay(cut({ throw: { kind } })), 2)!;

  it('is stored with the throw, so it can be drawn that way', () => {
    expect(flight('hammer').kind).toBe('hammer');
    expect(flight().kind).toBeUndefined();
  });

  it('goes with the throw: a new receiver keeps it, and switching the force turns a flick into a backhand', () => {
    const play = scriptPlay(cut({ throw: { kind: 'flick' } }));
    expect(setHolder(play, 2, 'O6').frames[2].throwKind).toBe('flick');
    expect(flipForce(play).frames[2].throwKind).toBe('backhand');
  });
});

describe('throw shapes (decisions #25, #38)', () => {
  const from = { x: 40, y: 20 };
  const to = { x: 55, y: 9 };

  it('bows an inside-out flick to the thrower’s left and an outside-in flick to the right', () => {
    expect(bows(from, to, throwBend(from, to, 'flick', 'io'))).toBe(1);
    expect(bows(from, to, throwBend(from, to, 'flick', 'oi'))).toBe(-1);
  });

  it('mirrors a flick for a backhand, and bows an overhead the same way: out left, dropping back right', () => {
    expect(bows(from, to, throwBend(from, to, 'backhand', 'io'))).toBe(-1);
    expect(bows(from, to, throwBend(from, to, 'backhand', 'slight'))).toBe(1);
    expect(throwBend(from, to, 'hammer', 'big')).toEqual(throwBend(from, to, 'backhand', 'big'));
  });

  it('bends slightly by default, a lot when big, and not at all when straight', () => {
    const size = (b: { x: number; y: number } | null) => (b ? Math.hypot(b.x, b.y) / 2 / dist(from, to) : 0);
    expect(size(throwBend(from, to))).toBeCloseTo(CURVES[CURVE].slight, 6);
    expect(size(throwBend(from, to, 'flick', 'big'))).toBeCloseTo(CURVES[CURVE].big, 6);
    expect(throwBend(from, to, 'flick', 'straight')).toBeNull();
  });

  it('gives a script’s throw the slight bend unless it says otherwise', () => {
    const play = scriptPlay(cut({ throwBend: undefined }));
    const g = throwFlight(play, 2)!;
    expect(play.frames[2].throwCurve).toEqual(throwBend(g.from, g.to));
    const io = scriptPlay(cut({ throwBend: undefined, throw: { shape: 'io' } }));
    const gi = throwFlight(io, 2)!;
    expect(bows(gi.from, gi.to, io.frames[2].throwCurve)).toBe(1);
  });
});

describe('throw paces', () => {
  it('releases the throw so it flies at the pace and reaches the receiver as they catch it', () => {
    for (const pace of ['hard', 'normal', 'floaty'] as const) {
      const play = scriptPlay(cut({ release: undefined, throw: { pace } }));
      expect(throwFlight(play, 2)!.speed).toBeCloseTo(PACE_SPEED[pace], 1);
      expect(validatePlay(play)).toEqual([]);
    }
  });

  it('releases a harder throw later', () => {
    const release = (pace: 'hard' | 'floaty') => scriptPlay(cut({ release: undefined, throw: { pace } })).frames[2].release;
    expect(release('hard')).toBeGreaterThan(release('floaty'));
  });

  it('says so when the step is too short for the pace, or the script gives a release and a pace', () => {
    expect(() => scriptPlay(cut({ duration: 1.2, release: undefined, throw: { pace: 'floaty' } }))).toThrow(/longer or throw it harder/);
    expect(() => scriptPlay(cut({ release: 0.4, throw: { pace: 'hard' } }))).toThrow(/not both/);
  });
});

describe('a lead pass released on the plant (decision #36)', () => {
  const written = scriptPlay(cut());
  const lead = scriptPlay(cut({ release: 'plant', throw: { pace: 'normal' } }));
  const g = throwFlight(lead, 2)!;

  it('lets go as the cut starts, at the pace, and the receiver catches it on the run', () => {
    expect(g.release).toBeLessThan(0.1 * lead.frames[2].duration + 1e-9);
    expect(g.speed).toBeCloseTo(PACE_SPEED.normal, 1);
    expect(catchAt(lead, 2)).toBeLessThan(1);
  });

  it('keeps the receiver’s direction and pace, and only shortens their run', () => {
    const start = written.frames[1].positions.O7;
    const a = written.frames[2].positions.O7;
    const b = lead.frames[2].positions.O7;
    const dirA = Math.atan2(a.y - start.y, a.x - start.x);
    const dirB = Math.atan2(b.y - start.y, b.x - start.x);
    expect(Math.abs(dirA - dirB)).toBeLessThan(0.01);
    expect(dist(start, b) / lead.frames[2].duration).toBeCloseTo(dist(start, a) / written.frames[2].duration, 6);
    expect(validatePlay(lead)).toEqual([]);
  });

  it('needs a throw and a running receiver', () => {
    expect(() => scriptPlay(cut({ throwTo: undefined, release: 'plant' }))).toThrow(/needs a throw/);
  });
});
