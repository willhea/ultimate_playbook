/**
 * How a disc flies, which isn't how a ball flies (the coach, December 2026):
 * - it leaves the hand fast and slows down all the way (drag);
 * - it holds its line early and does most of its curving late, as it slows;
 * - because it slows, it's past halfway when it's highest, then drops more steeply.
 *
 * A step stores one bend for the throw. These functions turn that into the path, how far
 * along it the disc is, and its height. The numbers are
 * simple stand-ins that agree with a simulation, not a simulation themselves.
 */
import type { ThrowKind, Vec } from './types';
import { add, clamp, dist, scale, sub } from './geometry';

/**
 * Where along the throw it's furthest from the straight line (0.5 would be an even curve).
 * A short throw doesn't have time to slow much, so it bends nearly evenly; a long one
 * turns late. From a simulation of disc flight (yards of throw, then the share of it).
 */
const TURN = { short: { length: 20, at: 0.53 }, long: { length: 35, at: 0.6 } };
export function turnAt(from: Vec, to: Vec): number {
  const { short, long } = TURN;
  return short.at + (long.at - short.at) * clamp((dist(from, to) - short.length) / (long.length - short.length), 0, 1);
}

/** How quickly a disc slows, per second in the air: after 2.5 s it's at about half the speed it left with. */
const DRAG = 0.28;
/** Seconds in the air for the highest throw drawn (a huck). */
const HANG_FOR_TOP = 3;
/** The point a fraction `s` of the way along a throw. The bend is stored like a run's: twice as far out as the path gets. */
export function throwPoint(from: Vec, to: Vec, bend: Vec | null | undefined, s: number): Vec {
  const straight = add(from, scale(sub(to, from), s));
  if (!bend) return straight;
  const turn = turnAt(from, to);
  const power = turn / (1 - turn);
  return add(straight, scale(bend, (s ** power * (1 - s)) / (turn ** power * (1 - turn)) / 2));
}

/** Where the throw's bend handle is drawn: where the throw is furthest off the straight line. */
export function throwHandle(from: Vec, to: Vec, bend: Vec | null | undefined): Vec {
  return throwPoint(from, to, bend, turnAt(from, to));
}

/** Inverse of `throwHandle`: the bend that puts the widest part of the throw at `handle`. */
export function throwBendFromHandle(from: Vec, to: Vec, handle: Vec): Vec {
  return scale(sub(handle, throwPoint(from, to, null, turnAt(from, to))), 2);
}

const PIECES = 24;

/** The throw's path as points, for drawing and measuring it. */
export function throwPath(from: Vec, to: Vec, bend: Vec | null | undefined): Vec[] {
  return Array.from({ length: PIECES + 1 }, (_, k) => throwPoint(from, to, bend, k / PIECES));
}

export function throwLength(from: Vec, to: Vec, bend: Vec | null | undefined): number {
  const points = throwPath(from, to, bend);
  return points.slice(1).reduce((sum, p, k) => sum + dist(points[k], p), 0);
}

/** How far along the throw the disc is, `v` of the way (in time) through `seconds` in the air. */
export function flightProgress(v: number, seconds: number): number {
  const k = DRAG * Math.max(0, seconds);
  return k < 1e-6 ? v : (1 - Math.exp(-k * v)) / (1 - Math.exp(-k));
}

export const THROW_KINDS: ThrowKind[] = ['flick', 'backhand', 'hammer', 'scoober'];

/**
 * The throws that go over the top and fly upside down (the coach, December 2026). A hammer
 * leaves the hand on edge and turns over on the way; a scoober is upside down from the start.
 * - `roll`: degrees the top of the disc has turned from facing the sky, at the release and at the catch;
 * - `top`: how high it gets (0–1) after `hang` seconds in the air. Upside down there's little
 *   lift, so it goes up and drops like a ball: twice the time is four times the height.
 */
const OVERHEAD_FLIGHT = {
  hammer: { roll: [95, 155], hang: 2.1, top: 0.85 },
  scoober: { roll: [155, 165], hang: 1.7, top: 0.38 },
};
const overheadFlight = (kind: ThrowKind | undefined) => (kind === 'hammer' || kind === 'scoober' ? OVERHEAD_FLIGHT[kind] : null);

/** The disc's height, 0–1 (1 = the top of a long huck), `v` of the way through `seconds` in the air. */
export function flightHeight(v: number, seconds: number, kind?: ThrowKind): number {
  if (v <= 0 || v >= 1) return 0;
  const over = overheadFlight(kind);
  const top = over ? over.top * (seconds / over.hang) ** 2 : seconds / HANG_FOR_TOP;
  return 4 * v * (1 - v) * clamp(top, 0.15, 1);
}

/** Degrees the top of a hammer or scoober has turned from facing the sky, `v` of the way through the flight. 0 for other throws. */
export function overheadRoll(kind: ThrowKind | undefined, v: number): number {
  const over = overheadFlight(kind);
  if (!over) return 0;
  const [start, end] = over.roll;
  return start + (end - start) * clamp(v, 0, 1);
}

/**
 * How a hammer or scoober is turned over: a vector toward the side its top faces, as long as
 * the angle in radians. That's the side the throw bows out to (the thrower's left, for a
 * right-hander), which is why it drops back the other way. Null for other throws.
 */
export function overheadTilt(from: Vec, to: Vec, bend: Vec | null | undefined, kind: ThrowKind | undefined, v: number): Vec | null {
  const length = dist(from, to);
  if (!overheadFlight(kind) || length === 0) return null;
  const left = { x: (to.y - from.y) / length, y: -(to.x - from.x) / length };
  const side = bend && bend.x * left.x + bend.y * left.y < 0 ? -1 : 1;
  return scale(left, side * ((overheadRoll(kind, v) * Math.PI) / 180));
}
