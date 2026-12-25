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
import type { Vec } from './types';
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

/** The disc's height, 0–1 (1 = the top of a long huck), `v` of the way through `seconds` in the air. */
export function flightHeight(v: number, seconds: number): number {
  if (v <= 0 || v >= 1) return 0;
  return 4 * v * (1 - v) * clamp(seconds / HANG_FOR_TOP, 0.15, 1);
}
