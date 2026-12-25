/**
 * The stall count: one number a second from the catch, up to ten, which is a turnover
 * (decision #56). The counting is done in Rust (engine/src/stall.rs).
 */
import type { Play } from './types';
import { askOnce } from '../engine/plays';
import { momentOf, type PlayView } from './engine';

/** At this count the thrower has run out of time. */
export const STALLED = 10;

export interface StallView {
  /** 1 to 10. */
  count: number;
  /** What the coach looks for at this count, as a cutter or a handler (decision #57). Guidance, not a rule. */
  look: 'continuation' | 'downfield' | 'dump' | 'punt' | 'turnover';
}

/** The count at this moment. Null while the disc is in the air, and after a goal. */
export function stallView(play: Play, view: PlayView): StallView | null {
  return momentOf(play, view).stall;
}

/** Everyone who still has the disc at ten, and the step the count gets there. */
export function stalls(play: Play): { player: string; step: number }[] {
  return askOnce(play, 'stalls');
}
