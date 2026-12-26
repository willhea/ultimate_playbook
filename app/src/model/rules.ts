/**
 * What good ultimate looks like, as rules a play is checked against (decision #40).
 * `validatePlay` asks whether a play is possible; these ask whether a coach would teach
 * it. Each rule is a function in Rust, with its numbers beside it (engine/src/rules.rs).
 */
import type { Play } from './types';
import { askOnce } from '../engine/plays';

export type RuleName =
  | 'throw-clear-of-defenders'
  | 'receiver-beats-defender-to-disc'
  | 'dump-in-reach'
  | 'everyone-has-a-job'
  // Cuts out of a vertical stack (decision #53).
  | 'cut-after-a-fake'
  | 'cut-threatens-in-and-deep'
  | 'cut-clear-of-the-stack'
  | 'cut-at-an-angle'
  | 'defenders-hold-their-ground'
  | 'no-picks'
  // Short fakes, the read, and clearing (decisions #65–#67).
  | 'short-fake'
  | 'cut-away-from-the-defender'
  | 'cleared-cutter-rejoins-the-stack';

export interface RuleBreak {
  rule: RuleName;
  /** Step it happens in (0 = the whole play). */
  step: number;
  players: string[];
  message: string;
}

/** Every way a play breaks the rules, in words. */
export function checkRules(play: Play): RuleBreak[] {
  return askOnce<RuleBreak[]>(play, 'rules');
}

/** Only the breaks of one rule. */
export function breaksOf(play: Play, rule: RuleName): RuleBreak[] {
  return checkRules(play).filter((b) => b.rule === rule);
}
