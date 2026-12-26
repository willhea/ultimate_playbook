/**
 * How late defenders react and how fast they chase (decision 26). The values are in engine/src/defense.rs.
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

// Tests try other values on a play. Plays are never changed in place, so each copy carries its values by identity.
const other = new WeakMap<Play, DefenseTiming>();

/** The defense timing for a play: the app's, unless a test set others. */
export function defenseOf(play: Play): DefenseTiming {
  return other.get(play) ?? DEFENSE;
}

/** Mark this play object as using other defense timing (tests only). */
export function setDefenseOf(play: Play, timing: DefenseTiming): Play {
  other.set(play, timing);
  return play;
}
