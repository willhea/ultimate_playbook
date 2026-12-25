/**
 * The throw words (decisions #25, #36): which throw, its shape and its pace, turned into
 * what a step stores (the bend of the throw and when it's released). The engine then
 * flies the disc from the thrower's hand to where the receiver catches it on the run.
 * Throwers are right-handed.
 */
import type { Play, ThrowKind, Vec } from './types';
import { add, dist, polar } from './geometry';
import { setThrowCurve, setThrowKind, updateFrame, movePlayer } from './edit';
import { throwFlight } from './engine';
import { leg, legDirection } from './motion';

export type ThrowShape = 'straight' | 'slight' | 'big' | 'io' | 'oi';
export type ThrowPace = 'hard' | 'normal' | 'floaty' | 'huck';

export { THROW_KINDS } from './flight';
export type { ThrowKind };
export const THROW_SHAPES: ThrowShape[] = ['straight', 'slight', 'big', 'io', 'oi'];
export const THROW_PACES: ThrowPace[] = ['hard', 'normal', 'floaty', 'huck'];

/** Average speed of the disc over its flight for each pace, yd/s. A huck hangs because it's long, not because it's slow. */
export const PACE_SPEED: Record<ThrowPace, number> = { hard: 20, normal: 14, floaty: 9, huck: 13 };

/** How far the throw swings off a straight line at its widest, as a share of its length. The coach asked for more curve than the first try (`CURVES.first`). */
export const CURVES = {
  first: { straight: 0, slight: 0.04, big: 0.12, io: 0.08, oi: 0.08 },
  more: { straight: 0, slight: 0.07, big: 0.18, io: 0.12, oi: 0.12 },
  most: { straight: 0, slight: 0.1, big: 0.24, io: 0.16, oi: 0.16 },
} satisfies Record<string, Record<ThrowShape, number>>;
/** The one the app uses. */
export const CURVE: keyof typeof CURVES = 'more';

/**
 * Which side of the straight line the throw bows out to, seen by the thrower: +1 left,
 * −1 right. An inside-out flick leaves to the thrower's left (past the mark's low hand,
 * toward the break side when forced to flick) and flattens back right (decision #38).
 * Outside-in is the opposite, and a backhand mirrors a flick. "Slight" and "big" are
 * outside-in: out away from the mark and back in, the everyday throw. A hammer or
 * scoober goes out to the left and drops back right, so it bows like a backhand.
 */
function side(kind: ThrowKind, shape: ThrowShape): number {
  const io = shape === 'io';
  const flickLike = kind === 'flick';
  return (io ? 1 : -1) * (flickLike ? 1 : -1);
}

/** The bend (as stored on a step: the offset of the curve's control point) for a throw from `from` to `to`. */
export function throwBend(from: Vec, to: Vec, kind: ThrowKind = 'flick', shape: ThrowShape = 'slight', curve: keyof typeof CURVES = CURVE): Vec | null {
  const length = dist(from, to);
  const share = CURVES[curve][shape];
  if (share === 0 || length === 0) return null;
  // The control point sits twice as far out as the middle of the curve.
  const left = { x: (to.y - from.y) / length, y: -(to.x - from.x) / length };
  const k = 2 * share * length * side(kind, shape);
  return { x: left.x * k, y: left.y * k };
}

export interface ThrowWords {
  kind?: ThrowKind;
  shape?: ThrowShape;
  pace?: ThrowPace;
}

/** The words, or a bend set by hand that overrides the shape. */
export interface ThrowShaping extends ThrowWords {
  bend?: Vec;
}

/** Bend the throw in step i to match the words (or the bend set by hand). Done after the release is set, since the throw leaves from the thrower's hand. */
export function shapeThrow(play: Play, i: number, words: ThrowShaping): Play {
  if (words.kind && play.frames[i].throwKind !== words.kind) play = setThrowKind(play, i, words.kind);
  if (words.bend) return setThrowCurve(play, i, words.bend);
  const g = throwFlight(play, i);
  return g ? setThrowCurve(play, i, throwBend(g.from, g.to, words.kind, words.shape)) : play;
}

/**
 * Release the throw in step i so it flies at `speed` yd/s and reaches the receiver when
 * they catch it. Throws an error (for the script to report) when the step is too short
 * for a throw that slow.
 */
export function releaseForSpeed(play: Play, i: number, speed: number, words: ThrowShaping = {}): Play {
  let p = play;
  // Where it leaves from depends on when, so settle the two over a few rounds.
  for (let round = 0; round < 10; round++) {
    p = shapeThrow(p, i, words);
    const g = throwFlight(p, i)!;
    const length = g.speed * (g.caught - g.release);
    const release = (g.caught - length / speed) / p.frames[i].duration;
    if (release < 0) {
      const need = (length / speed).toFixed(1);
      throw new Error(
        `Step ${i}: the throw to ${p.frames[i].discHolder} needs ${need} s in the air at that pace, ` +
          `but they catch it ${g.caught.toFixed(1)} s into the step. Make the step longer or throw it harder.`,
      );
    }
    p = updateFrame(p, i, { release });
  }
  return shapeThrow(p, i, words);
}

/**
 * A lead pass released on the plant (decision #36): the thrower lets go as the step
 * starts, at `speed` yd/s, to where the receiver will be. The receiver runs the same
 * way, at the same average speed as written, but only as far as they need: they catch
 * it on the run and stop a few steps later. So the receiver's end spot and the step's
 * length are worked out; everyone else's spots stay as written.
 */
export function leadOnThePlant(play: Play, i: number, speed: number, words: ThrowShaping = {}): Play {
  const receiver = play.frames[i].discHolder;
  const written = leg(play, i, receiver);
  const start = play.frames[i - 1].positions[receiver];
  if (written.length < 1) throw new Error(`Step ${i}: ${receiver} has to be running for a lead pass on the plant.`);
  const runSpeed = written.length / written.duration;
  const dir = legDirection(written, 0.5);
  const build = (duration: number) => {
    let p = updateFrame(play, i, { duration, release: 0 });
    p = movePlayer(p, i, receiver, add(start, polar(dir, runSpeed * duration)));
    return shapeThrow(p, i, words);
  };
  // A longer step means a longer throw that hangs longer: slower. Find the length that gives this pace.
  let lo = 0.6;
  let hi = Math.max(6, written.duration * 2);
  for (let round = 0; round < 40; round++) {
    const mid = (lo + hi) / 2;
    const g = throwFlight(build(mid), i)!;
    if (g.speed > speed) lo = mid;
    else hi = mid;
  }
  return build((lo + hi) / 2);
}

