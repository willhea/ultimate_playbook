/**
 * Checks that a play makes sense as ultimate, not just as data: players on the
 * field, no one standing on top of anyone else, believable running and throwing
 * speeds. Used by the tests for every built-in play; the editor can show these
 * as warnings later. The checks and their numbers are in Rust (engine/src/validate.rs).
 */
import type { Play } from './types';
import { ask } from '../engine/rust';
import { defenseOf } from './defense';

export type IssueCode =
  | 'too-many-players'
  | 'missing-position'
  | 'out-of-bounds'
  | 'holder-not-offense'
  | 'bad-duration'
  | 'bad-release'
  | 'overlap'
  | 'run-through'
  | 'too-fast'
  | 'throw-too-fast'
  | 'throw-too-slow'
  | 'stalled'
  | 'defender-far';

export interface Issue {
  level: 'error' | 'warning';
  code: IssueCode;
  /** Frame index the issue is in (0 = setup). */
  frame: number;
  players: string[];
  message: string;
}

/** Everything wrong with a play, in the order it happens. */
export function validatePlay(play: Play): Issue[] {
  return ask<Issue[]>({ op: 'validate', play, timing: defenseOf(play) });
}
