/**
 * Automatic defenders (spec E-8). A defender who guards someone follows them from
 * step to step, so building a play only takes moving the offense:
 *
 * - While the disc is in the air to their player, the defender stays on their side
 *   of them (decision #27). In the step **after** the catch they step up to **mark**,
 *   unless the catch was a score: then the play is over.
 * - When their player cuts, the defender **chases**: a step behind, along the run.
 * - When the disc moves, or their player shifts without cutting, the defender takes up their
 *   **position** again, from their player, the disc and the open side: one spot
 *   for a handler behind the disc, another for the rest. They
 *   go as far toward it as they can run, so after a long gain they're still getting back.
 * - Otherwise the defender **keeps the same spacing** they had at the end of the last step.
 *
 * Dragging a defender in a step places them *by hand* for that step
 * (`frame.manual[id]`). The setup is always where the coach put everyone.
 *
 * Where they go is worked out in Rust (engine/src/defenders.rs). The spots are written into
 * `frame.positions` and `frame.curves`, so the file format doesn't need to know about any of this.
 */
import type { Frame, Play, Vec } from './types';
import { ask } from '../engine/rust';
import { NUMBERS } from '../engine/numbers';
import { defenseOf, setDefenseOf, type DefenseTiming } from './defense';

/** How far behind a running player their defender ends up. */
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
