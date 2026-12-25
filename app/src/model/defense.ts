/**
 * How defenders react to their player (decision #26): a beat late, and losing ground
 * on a plant. The values live in one place (engine/src/defense.rs), not as settings in the app. The
 * coach picks them on the comparison page (the app's address with #compare=defense).
 *
 * The ground a defender loses isn't set directly: it follows from how late they react
 * and how fast they can chase. Set separately, the two contradict each other: a
 * defender who reacts late but must end only a yard behind has to outrun the cutter.
 */
import type { Play } from './types';
import { NUMBERS } from '../engine/numbers';

export interface DefenseTiming {
  /** Seconds between a player starting or planting and their defender reacting. */
  reaction: number;
  /** How fast a defender who reacted late can chase, as a fraction of their player's running speed. */
  pace: number;
}

/** What the app uses. */
export const DEFENSE: DefenseTiming = NUMBERS.defense;

/** The values shown side by side on the comparison page. */
export const COMPARE = { reaction: [0.2, 0.35, 0.5], pace: [1, 0.9] };

// The comparison page builds the same play several times with other values. Plays are
// never changed in place, so each copy carries its values by identity.
const other = new WeakMap<Play, DefenseTiming>();

/** The defense timing for a play: the app's, unless the comparison page set others. */
export function defenseOf(play: Play): DefenseTiming {
  return other.get(play) ?? DEFENSE;
}

/** Mark this play object as using other defense timing (the comparison page only). */
export function setDefenseOf(play: Play, timing: DefenseTiming): Play {
  other.set(play, timing);
  return play;
}
