/**
 * How a disc flies, for drawing a throw: it leaves the hand fast and slows down, and does
 * most of its curving late. A step stores one bend for the throw; the engine turns that into
 * a path and a height. The numbers are in Rust (engine/src/flight.rs).
 */
import type { ThrowKind, Vec } from './types';
import { ask } from '../engine/rust';
import { scale, sub } from './geometry';

export const THROW_KINDS: ThrowKind[] = ['flick', 'backhand', 'hammer', 'scoober'];

type Bend = Vec | null | undefined;

interface Flight {
  /** The throw from above, as points. */
  path: Vec[];
  /** Where it's furthest off the straight line. */
  widest: Vec;
  /** Where the disc is, and how high (0–1), at even moments of its time in the air. */
  side: { pos: Vec; height: number }[];
}

const flight = (from: Vec, to: Vec, bend: Bend, seconds = 0, kind?: ThrowKind) => ask<Flight>({ op: 'flight', from, to, bend, seconds, kind });

/** The throw's path as points, for drawing it. */
export function throwPath(from: Vec, to: Vec, bend: Bend): Vec[] {
  return flight(from, to, bend).path;
}

/** Where the throw's bend handle is drawn: where the throw is furthest off the straight line. */
export function throwHandle(from: Vec, to: Vec, bend: Bend): Vec {
  return flight(from, to, bend).widest;
}

/** Inverse of `throwHandle`: the bend that puts the widest part of the throw at `handle`. A bend is stored twice as far out as the path gets. */
export function throwBendFromHandle(from: Vec, to: Vec, handle: Vec): Vec {
  return scale(sub(handle, throwHandle(from, to, null)), 2);
}

/** Where the disc is and how high, at even moments of a throw that's in the air for `seconds`. */
export function throwMoments(from: Vec, to: Vec, bend: Bend, seconds: number, kind?: ThrowKind): Flight['side'] {
  return flight(from, to, bend, seconds, kind).side;
}
