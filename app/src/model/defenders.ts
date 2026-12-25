/**
 * Automatic defenders (spec E-8). A defender who guards someone follows them from
 * step to step, so building a play only takes moving the offense:
 *
 * - While the disc is in the air to their player, the defender stays on their side
 *   of them (decision #27). In the step **after** the catch they step up to **mark**,
 *   unless the catch was a score: then the play is over.
 * - When their player cuts, the defender **chases**: a step behind, along the run.
 * - When the disc moves, or their player shifts without cutting, the defender takes up their
 *   **position** again, from their player, the disc and the open side: `dumpGuardSpot`
 *   for a handler behind the disc, `guardSpot` for the rest. They
 *   go as far toward it as they can run, so after a long gain they're still getting back.
 * - Otherwise the defender **keeps the same spacing** they had at the end of the last step.
 *
 * Dragging a defender in a step places them *by hand* for that step
 * (`frame.manual[id]`). The setup is always where the coach put everyone.
 *
 * Automatic spots are written into `frame.positions` and `frame.curves`, so the
 * engine and the file format don't need to know about any of this.
 */
import type { Frame, OpenSide, Play, RunWindow, Vec } from './types';
import { add, clamp, controlPoint, dist, mid, polar, quad, scale, sub } from './geometry';
import { dumpGuardSpot, GUARD_GAP, guardGap, guardSpot, markSpot } from './formations';
import { FIELD, FIELD_MARGIN, GOAL_LINES, PLAYER_RADIUS } from './field';
import { defenseOf, setDefenseOf, type DefenseTiming } from './defense';
import { chases, leg, legDirection, makeLeg, moves, reach, reactionTime, runWindow, SHIFTED, steadySpeed } from './motion';

/** A player who moves more than this in a step is running. */
const RUN = SHIFTED;
/** A player running at least this fast (yd/s, on average) is cutting; slower, they're shifting. */
const CUT_SPEED = 5;
/** How fast a defender runs to get back into position, yd/s. */
const RECOVER_SPEED = 7.5;
/** A handler at least this far behind the disc (yd) is guarded like the dump. */
const BEHIND = 1;
/** How far behind a running player their defender ends up: a step behind, with the circles just clear of each other. */
export const TRAIL = 2 * PLAYER_RADIUS + 0.5;
/** Spacing up to this is close guarding: the defender swings around their player rather than passing through them. */
const CLOSE = GUARD_GAP + 1;
const SAME = 0.05;

const len = (v: Vec) => Math.hypot(v.x, v.y);

export function isManual(frame: Frame, id: string): boolean {
  return frame.manual?.[id] === true;
}

/**
 * True when `id` caught the disc in the step before step `i`, so their defender
 * steps up to mark them in step `i`. A catch in the end zone being attacked is a
 * score, and nobody marks after it.
 */
export function caughtJustBefore(frames: Frame[], i: number, id: string): boolean {
  if (i < 2) return false; // the setup's mark is placed by hand
  const caught = frames[i - 1].discHolder === id && frames[i - 2].discHolder !== id;
  const at = frames[i - 1].positions[id];
  return caught && !!at && at.x < GOAL_LINES[1];
}

/** What an automatic defender needs to know to chase a player who starts or plants (decision #26). */
export interface Chase extends DefenseTiming {
  /** Their player's running speed in the step, yd/s (see `steadySpeed`). */
  runnerSpeed: number;
  /** When in the step the defender runs. */
  window: RunWindow;
  /** How far from their player they stand. */
  gap: number;
}

/**
 * Where a defender who reacts late can get to by the end of step i, given where they'd
 * like to be (`to`). During the reaction they carry on the way they were going, slowing
 * to a plant; then they chase, never faster than `pace` times their player's speed. If
 * that doesn't get them to `to`, they end short of it: the ground they lost.
 * Not `late`: they go straight away. `speed` is for a run that isn't a chase.
 */
function caughtOut(frames: Frame[], i: number, defender: string, to: Vec, chase: Chase, late = true, speed = chase.pace * chase.runnerSpeed): Vec {
  const { window } = chase;
  const T = frames[i].duration * (window.end - window.start);
  const delay = late ? reactionTime(chase.reaction, T) : 0;
  const d0 = frames[i - 1].positions[defender];
  // Carrying on: the same overrun the animation shows, from how they came into the step.
  let from = d0;
  const before = i > 1 ? frames[i - 2].positions[defender] : null;
  if (late && window.start === 0 && before && frames[i - 1].duration > 0 && dist(before, d0) > RUN) {
    const l = makeLeg(before, controlPoint(before, d0, frames[i - 1].curves[defender]), d0, frames[i - 1].duration);
    from = add(d0, polar(legDirection(l, 1), (l.length / l.duration) * delay * 0.5));
  }
  const most = reach(T - delay, from !== d0, speed);
  const w = sub(to, from);
  // Running straight at where they want to be, they get this far.
  return len(w) <= most ? to : add(from, scale(w, most / len(w)));
}

/** Whether a defender goes back into position in step i, rather than chasing a cut or keeping their spacing. */
function takesPosition(frames: Frame[], i: number, guarded: string, chase: Chase): boolean {
  const f = frames[i];
  if (f.discHolder === guarded) return false; // chasing the receiver, or marking
  const run = dist(frames[i - 1].positions[guarded], f.positions[guarded]);
  if (run <= RUN) return frames[i - 1].discHolder !== f.discHolder;
  const time = f.timing?.[guarded] ?? { start: 0, end: 1 };
  return chase.runnerSpeed > 0 && run / (f.duration * (time.end - time.start)) < CUT_SPEED;
}

/** The spot to guard a player at `o`, from where the disc ends step i. After a score the disc's last spot counts: there's no next throw to guard. */
function positionOn(frames: Frame[], i: number, guarded: string, o: Vec, open: OpenSide, gap: number): Vec {
  const now = frames[i].positions[frames[i].discHolder];
  const disc = now.x >= GOAL_LINES[1] ? frames[i - 1].positions[frames[i - 1].discHolder] : now;
  // Handlers start level with the disc or behind it; everyone else came from the stack.
  const setup = frames[0].positions;
  const handler = setup[guarded].x <= setup[frames[0].discHolder].x;
  if (handler && o.x <= disc.x - BEHIND) return dumpGuardSpot(o, disc, gap);
  return guardSpot(o, disc, open, gap);
}

/** Where an automatic defender ends step `i`, and the bend of their path, given where everyone was before it. */
export function guardMove(
  frames: Frame[],
  i: number,
  defender: string,
  guarded: string,
  open: OpenSide = 'bottom',
  /** How the defender chases when their player starts or plants (decision #26). Without it they keep up. */
  chase?: Chase,
): { to: Vec; bend: Vec | null } | null {
  const prev = frames[i - 1];
  const f = frames[i];
  const o0 = prev.positions[guarded];
  const o1 = f.positions[guarded];
  const d0 = prev.positions[defender];
  if (!o0 || !o1 || !d0) return null;

  const oc = controlPoint(o0, o1, f.curves[guarded]);
  let to: Vec;
  if (caughtJustBefore(frames, i, guarded)) {
    to = markSpot(o1, open);
  } else if (chase && takesPosition(frames, i, guarded, chase)) {
    to = positionOn(frames, i, guarded, o1, open, chase.gap);
    to = caughtOut(frames, i, defender, to, chase, chases(frames, i, defender, guarded), RECOVER_SPEED);
    // Still on the way, they're beside their player, not on top of them.
    const beside = sub(to, o1);
    if (len(beside) < TRAIL) to = add(o1, scale(len(beside) > SAME ? beside : sub(d0, o0), TRAIL / (len(beside) > SAME ? len(beside) : len(sub(d0, o0)) || 1)));
  } else if (dist(o0, o1) > RUN) {
    // A step behind, angled toward the side of the run the defender started on,
    // the way a defender chases without running through their player.
    const raw = sub(o1, oc);
    const h = scale(raw, 1 / (len(raw) || 1));
    const g = sub(d0, o0);
    const side = h.x * g.y - h.y * g.x < 0 ? -1 : 1;
    const back = { x: -h.x - side * h.y, y: -h.y + side * h.x }; // −h turned 45° toward that side, length √2
    to = add(o1, scale(back, TRAIL / Math.SQRT2));
    // Reacting late, the defender may not get there: they end the cut further behind.
    if (chase && chase.runnerSpeed > 0 && chases(frames, i, defender, guarded)) to = caughtOut(frames, i, defender, to, chase);
  } else {
    to = add(o1, sub(d0, o0));
  }

  to = nearField(to);

  // Straight when that's safe: defenders cut in straight lines too (decision #24).
  if (straightIsClear(o0, oc, o1, d0, to)) return { to, bend: null };

  // Otherwise follow the runner's path, with the spacing between them turning smoothly
  // from the old spacing to the new one, so the defender goes round their player.
  const g0 = sub(d0, o0);
  const g1 = sub(to, o1);
  const r0 = len(g0);
  const r1 = len(g1);
  let gc: Vec;
  if (r0 < SAME || r1 < SAME || r0 > CLOSE || r1 > CLOSE) {
    gc = mid(g0, g1);
  } else {
    // A quadratic curve's control point that keeps the spacing near r all the way round.
    const r = (r0 + r1) / 2;
    const s = add(scale(g0, 1 / r0), scale(g1, 1 / r1));
    let cosHalf = len(s) / 2;
    let toward = cosHalf < 1e-6 ? { x: -g0.y / r0, y: g0.x / r0 } : scale(s, 1 / len(s));
    // Chasing a runner to the far side of them, swing round behind them, not across their path.
    const run = sub(o1, o0);
    if (dist(o0, o1) > RUN && cosHalf < 0.5 && toward.x * run.x + toward.y * run.y > 0) {
      toward = scale(toward, -1);
      cosHalf = -cosHalf;
    }
    gc = scale(toward, 2 * r - r * cosHalf);
  }
  const bend = sub(add(oc, gc), mid(d0, to));
  return { to, bend: len(bend) < SAME ? null : bend };
}

/** True if a defender running straight from `d0` to `d1` stays clear of their player all the way. */
function straightIsClear(o0: Vec, oc: Vec, o1: Vec, d0: Vec, d1: Vec): boolean {
  for (let k = 1; k < 24; k++) {
    const t = k / 24;
    const d = { x: d0.x + (d1.x - d0.x) * t, y: d0.y + (d1.y - d0.y) * t };
    if (dist(d, quad(o0, oc, o1, t)) < 2 * PLAYER_RADIUS) return false;
  }
  return true;
}

/** How a defender chases `guarded` in step i: the play's timing and their player's speed (which no defender changes). */
function chaseIn(play: Play, i: number, defender: string, guarded: string): Chase {
  const window = runWindow(play.frames, i, defender, guarded, defenseOf(play).reaction);
  const gap = guardGap(play.stack?.kind ?? 'vertical');
  if (!play.frames[i].positions[guarded] || !play.frames[i - 1].positions[guarded]) return { ...defenseOf(play), runnerSpeed: 0, window, gap };
  const waited = (play.frames[i].timing?.[guarded]?.start ?? 0) > 0;
  const planted = !waited && i > 1 && !!play.frames[i - 2].positions[guarded] && moves(leg(play, i - 1, guarded));
  return { ...defenseOf(play), runnerSpeed: steadySpeed(leg(play, i, guarded), planted), window, gap };
}

/** Off the field by a couple of yards at most, like the players. */
function nearField(p: Vec): Vec {
  return { x: clamp(p.x, -FIELD_MARGIN + 1, FIELD.length + FIELD_MARGIN - 1), y: clamp(p.y, -FIELD_MARGIN + 1, FIELD.width + FIELD_MARGIN - 1) };
}

/** Recompute every automatic defender in every step after the setup. */
export function placeDefenders(play: Play): Play {
  const guarding = play.players.filter((p) => p.team === 'D' && p.guards);
  if (guarding.length === 0) return play;
  const frames = [...play.frames];
  for (let i = 1; i < frames.length; i++) {
    for (const d of guarding) {
      const f = frames[i];
      if (isManual(f, d.id)) continue;
      const move = guardMove(frames, i, d.id, d.guards!, play.open, chaseIn(play, i, d.id, d.guards!));
      if (!move) continue;
      const curves = { ...f.curves };
      if (move.bend) curves[d.id] = move.bend;
      else delete curves[d.id];
      frames[i] = { ...f, positions: { ...f.positions, [d.id]: move.to }, curves };
    }
  }
  return { ...play, frames };
}

/**
 * Plays saved before automatic defenders (version 1) had every defender placed by hand.
 * Mark each defender as placed by hand wherever automatic placement would move them,
 * so old plays look exactly as they did.
 */
export function upgradeDefenders(play: Play): Play {
  const guarding = play.players.filter((p) => p.team === 'D' && p.guards);
  const frames = play.frames.map((f, i) => {
    if (i === 0) return f;
    const manual: Record<string, true> = { ...f.manual };
    for (const d of guarding) {
      const move = guardMove(play.frames, i, d.id, d.guards!, play.open, chaseIn(play, i, d.id, d.guards!));
      const bend = f.curves[d.id];
      const same =
        move &&
        dist(move.to, f.positions[d.id]) < SAME &&
        (move.bend && bend ? dist(move.bend, bend) < SAME : !move.bend && !bend);
      if (!same) manual[d.id] = true;
    }
    return Object.keys(manual).length ? { ...f, manual } : f;
  });
  return { ...play, version: 2, frames };
}

/** The play with other defense timing, defenders re-placed to match (the comparison page). */
export function withDefense(play: Play, timing: DefenseTiming): Play {
  return setDefenseOf(placeDefenders(setDefenseOf({ ...play }, timing)), timing);
}
