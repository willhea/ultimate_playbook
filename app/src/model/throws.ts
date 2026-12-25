/**
 * The throw words (decisions #25, #36): which throw, its shape and its pace, turned into
 * what a step stores (the bend of the throw and when it's released). The engine then
 * flies the disc from the thrower's hand to where the receiver catches it on the run.
 * Throwers are right-handed. The work is done in Rust (engine/src/throws.rs).
 */
import type { Frame, Play, ThrowKind, Vec } from './types';
import { ask } from '../engine/rust';
import { NUMBERS } from '../engine/numbers';

export type ThrowShape = 'straight' | 'slight' | 'big' | 'io' | 'oi';
export type ThrowPace = 'hard' | 'normal' | 'floaty' | 'huck';

export { THROW_KINDS } from './flight';
export type { ThrowKind };
export const THROW_SHAPES: ThrowShape[] = ['straight', 'slight', 'big', 'io', 'oi'];
export const THROW_PACES: ThrowPace[] = ['hard', 'normal', 'floaty', 'huck'];

/** Average speed of the disc over its flight for each pace, yd/s. */
export const PACE_SPEED: Record<ThrowPace, number> = NUMBERS.paceSpeed;

/** How far the throw swings off a straight line at its widest, as a share of its length: the amounts the coach is choosing from. */
export const CURVES = NUMBERS.curves;
/** The one the app uses. */
export const CURVE = NUMBERS.curve;

/** The bend (as stored on a step: the offset of the curve's control point) for a throw from `from` to `to`. */
export function throwBend(from: Vec, to: Vec, kind: ThrowKind = 'flick', shape: ThrowShape = 'slight', curve: keyof typeof CURVES = CURVE): Vec | null {
  return ask({ op: 'bend', from, to, kind, shape, curve });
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

/** Set up the throw in step i. `when` is when it's released: see `Release` in engine/src/api.rs. */
function setUpThrow(play: Play, step: number, when: unknown, { kind, shape, bend }: ThrowShaping): Play {
  const changed = ask<Partial<Frame>[]>({ op: 'throw', play, step, when, words: { kind, shape, bend } });
  return { ...play, frames: play.frames.map((f, i) => ({ ...f, ...changed[i] })) };
}

/** Bend the throw in step i to match the words (or the bend set by hand). Done after the release is set, since the throw leaves from the thrower's hand. */
export function shapeThrow(play: Play, i: number, words: ThrowShaping): Play {
  return setUpThrow(play, i, 'asWritten', words);
}

/**
 * Release the throw in step i so it flies at `speed` yd/s and reaches the receiver when
 * they catch it. Throws an error (for the script to report) when the step is too short
 * for a throw that slow.
 */
export function releaseForSpeed(play: Play, i: number, speed: number, words: ThrowShaping = {}): Play {
  return setUpThrow(play, i, { forSpeed: speed }, words);
}

/**
 * A lead pass released on the plant (decision #36): the thrower lets go as the step
 * starts, at `speed` yd/s, to where the receiver will be. The receiver runs the same
 * way, at the same average speed as written, but only as far as they need: they catch
 * it on the run and stop a few steps later. So the receiver's end spot and the step's
 * length are worked out; everyone else's spots stay as written.
 */
export function leadOnThePlant(play: Play, i: number, speed: number, words: ThrowShaping = {}): Play {
  return setUpThrow(play, i, { onThePlant: speed }, words);
}
