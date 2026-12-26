/**
 * Showing the force (spec A-2/A-3). The coach's design: the mark holds both arms
 * straight out, and the break side, the half of the field the mark takes away, is
 * shaded. The line splitting the field runs through the thrower, parallel to the
 * mark's arms. The work is done in Rust (engine/src/force.rs).
 */
import type { OpenSide, Play, Vec } from './types';
import { momentOf, type PlayView } from './engine';

export interface ForceView {
  thrower: string;
  mark: string;
  /** Unit vector from the thrower toward the break side (toward the mark). */
  breakSide: Vec;
  /** 0–1: how fully the force is shown (fades in while the mark sets up). */
  strength: number;
}

/** Who has the disc at this moment, or null while it's in the air. */
export function holderAt(play: Play, view: PlayView): string | null {
  return momentOf(play, view).holder;
}

/** The force at this moment, or null when there isn't one: the disc is in the air, or nobody is marking yet. */
export function forceView(play: Play, view: PlayView): ForceView | null {
  return momentOf(play, view).force;
}

/** The force in the coach's words, for a right-handed thrower. */
export function forceLabel(open: OpenSide = 'bottom'): string {
  return open === 'bottom' ? 'Force home (flick)' : 'Force away (backhand)';
}

/**
 * Which way the open side is on the screen, as a unit vector. The home sideline is at the bottom when
 * the play attacks to the right, and on the right when it attacks up the screen (`upright`).
 */
export function openDirection(open: OpenSide = 'bottom', upright = false): Vec {
  const toward = open === 'bottom' ? 1 : -1;
  return upright ? { x: toward, y: 0 } : { x: 0, y: toward };
}
