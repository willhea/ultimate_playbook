/** How a disc flies, for drawing a throw, worked out in engine/src/flight.rs. A step stores one bend for the throw. */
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
}

const flight = (from: Vec, to: Vec, bend: Bend) => ask<Flight>({ op: 'flight', from, to, bend });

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
