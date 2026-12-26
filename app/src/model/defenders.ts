/**
 * Automatic defenders. The rules they follow are at the top of engine/src/defenders.rs. Their spots are written
 * into `frame.positions` and `frame.curves`, so the file format doesn't need to know about any of this.
 */
import type { Frame, Play, Vec } from './types';
import { ask } from '../engine/rust';
import { NUMBERS } from '../engine/numbers';
import { defenseOf, setDefenseOf, type DefenseTiming } from './defense';

/** Yards behind a running player their defender ends up. */
export const TRAIL = NUMBERS.trail;

export function isManual(frame: Frame, id: string): boolean {
  return frame.manual?.[id] === true;
}

/** Recompute every automatic defender in every step after the setup. */
export function placeDefenders(play: Play): Play {
  if (!play.players.some((p) => p.team === 'D' && p.guards)) return play;
  /** For each frame, where each automatic defender goes and the bend of their run. */
  const placed = ask<Record<string, { to: Vec; bend: Vec | null }>[]>({ op: 'placeDefenders', play, timing: defenseOf(play) });
  const frames = play.frames.map((f, i) => {
    const moves = Object.entries(placed[i]);
    if (moves.length === 0) return f;
    const positions = { ...f.positions };
    const curves = { ...f.curves };
    for (const [id, { to, bend }] of moves) {
      positions[id] = to;
      if (bend) curves[id] = bend;
      else delete curves[id];
    }
    return { ...f, positions, curves };
  });
  return { ...play, frames };
}

/**
 * Plays saved before automatic defenders (version 1) had every defender placed by hand.
 * Mark each defender as placed by hand wherever automatic placement would move them,
 * so old plays look exactly as they did.
 */
export function upgradeDefenders(play: Play): Play {
  const byHand = ask<string[][]>({ op: 'upgradeDefenders', play });
  const frames = play.frames.map((f, i) =>
    byHand[i].length === 0 ? f : { ...f, manual: { ...f.manual, ...Object.fromEntries(byHand[i].map((id) => [id, true as const])) } },
  );
  return { ...play, version: 2, frames };
}

/** The play with other defense timing, defenders re-placed to match (the comparison page). */
export function withDefense(play: Play, timing: DefenseTiming): Play {
  return setDefenseOf(placeDefenders(setDefenseOf({ ...play }, timing)), timing);
}
