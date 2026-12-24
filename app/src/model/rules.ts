/**
 * What good ultimate looks like, as rules a play is checked against (decision #40).
 * `validatePlay` asks whether a play is possible; these ask whether a coach would teach
 * it. Each rule is one function with its numbers beside it: it takes a play and returns
 * what breaks the rule, in words. They only read the play's animation (`evaluate` and
 * the throw's flight), so they hold whatever draws or moves the players.
 */
import type { Play, Vec } from './types';
import { evaluate, frameTimes, throwFlight, totalDuration } from './engine';
import { GOAL_LINES } from './field';
import { dist } from './geometry';

export interface RuleBreak {
  rule: RuleName;
  /** Step it happens in (0 = the whole play). */
  step: number;
  players: string[];
  message: string;
}

export type RuleName = 'throw-clear-of-defenders' | 'receiver-beats-defender-to-disc' | 'huck-lands-deep' | 'dump-in-reach' | 'everyone-has-a-job';

/** The disc has to pass at least this far (yd) from the middle of any defender who could reach it. */
export const CLEAR_OF_DEFENDER = 2.5;
/** Above this height (0–1, see DiscView) the disc is over everyone's head. */
export const OVERHEAD = 0.6;
/** The mark is beside the thrower at the release; the throw is past them after this long (s). */
export const PAST_THE_MARK = 0.35;
/** At the catch, the receiver's defender is at least this much further (yd) from the disc than the receiver. */
export const BODY_POSITION = 2;
/** A throw this long (yd) or longer is a huck. */
export const HUCK = 30;
/** A huck caught in the end zone comes down at least this far (yd) past the goal line. */
export const HUCK_DEPTH = 6;
/** After a catch short of the end zone, a dump is this far (yd) from the disc, level or behind, within this long (s). */
export const DUMP_REACH = { min: 5, max: 13, within: 2 };
/** Someone who never gets this far (yd) from where they started has no job in the play. */
export const A_JOB = 2;

const TICK = 0.05;

interface Throw {
  step: number;
  thrower: string;
  receiver: string;
  /** Seconds into the play. */
  release: number;
  caught: number;
  from: Vec;
  to: Vec;
}

function throwsIn(play: Play): Throw[] {
  const times = frameTimes(play);
  return play.frames.flatMap((f, i) => {
    const g = i > 0 ? throwFlight(play, i) : null;
    if (!g) return [];
    return [{ step: i, thrower: play.frames[i - 1].discHolder, receiver: f.discHolder, release: times[i - 1] + g.release, caught: times[i - 1] + g.caught, from: g.from, to: g.to }];
  });
}

/** A throw stays out of reach of every defender, all the way to the catch. */
export function throwClearOfDefenders(play: Play): RuleBreak[] {
  return throwsIn(play).flatMap((t) => {
    const closest = new Map<string, number>();
    for (let time = t.release; time < t.caught; time += TICK) {
      const view = evaluate(play, time);
      if (!view.disc.inFlight || view.disc.height > OVERHEAD) continue;
      for (const d of play.players) {
        if (d.team !== 'D' || (d.guards === t.thrower && time < t.release + PAST_THE_MARK)) continue;
        closest.set(d.id, Math.min(closest.get(d.id) ?? Infinity, dist(view.disc.pos, view.players[d.id].pos)));
      }
    }
    return [...closest]
      .filter(([, gap]) => gap < CLEAR_OF_DEFENDER)
      .map(([id, gap]) => ({
        rule: 'throw-clear-of-defenders' as const,
        step: t.step,
        players: [t.receiver, id],
        message: `The throw to ${t.receiver} passes ${gap.toFixed(1)} yd from ${id}, who could knock it down.`,
      }));
  });
}

/** At the catch, the receiver has their body between their defender and the disc: the defender is clearly further from it. */
export function receiverBeatsDefenderToDisc(play: Play): RuleBreak[] {
  return throwsIn(play).flatMap((t) => {
    const view = evaluate(play, t.caught);
    const own = dist(view.players[t.receiver].pos, t.to);
    return play.players
      .filter((d) => d.guards === t.receiver && dist(view.players[d.id].pos, t.to) - own < BODY_POSITION)
      .map((d) => ({
        rule: 'receiver-beats-defender-to-disc' as const,
        step: t.step,
        players: [t.receiver, d.id],
        message: `${d.id} is as close to the disc as ${t.receiver} when it arrives. Lead ${t.receiver} away from ${d.id}.`,
      }));
  });
}

/** A huck for a score leads the receiver into the end zone, not to the goal line. */
export function huckLandsDeep(play: Play): RuleBreak[] {
  return throwsIn(play)
    .filter((t) => dist(t.from, t.to) >= HUCK && t.to.x >= GOAL_LINES[1] && t.to.x < GOAL_LINES[1] + HUCK_DEPTH)
    .map((t) => ({
      rule: 'huck-lands-deep' as const,
      step: t.step,
      players: [t.receiver],
      message: `The huck to ${t.receiver} comes down ${(t.to.x - GOAL_LINES[1]).toFixed(1)} yd into the end zone. Lead them deeper.`,
    }));
}

/** Whoever catches the disc short of the end zone soon has a teammate beside or behind them to dump it to. */
export function dumpInReach(play: Play): RuleBreak[] {
  const end = totalDuration(play);
  return throwsIn(play).flatMap((t) => {
    if (t.to.x >= GOAL_LINES[1] || t.caught + DUMP_REACH.within > end) return [];
    const view = evaluate(play, t.caught + DUMP_REACH.within);
    const at = view.players[t.receiver].pos;
    const near = play.players.some((p) => {
      const pos = view.players[p.id].pos;
      const gap = dist(pos, at);
      return p.team === 'O' && pos.x <= at.x + 1 && gap >= DUMP_REACH.min && gap <= DUMP_REACH.max;
    });
    return near
      ? []
      : [{ rule: 'dump-in-reach' as const, step: t.step, players: [t.receiver], message: `${t.receiver} catches it and nobody comes up to be the dump within ${DUMP_REACH.within} s.` }];
  });
}

/** Nobody watches the whole play from one spot: every player, on both teams, moves at some point. */
export function everyoneHasAJob(play: Play): RuleBreak[] {
  const still = play.players.filter((p) => play.frames.every((f) => dist(f.positions[p.id], play.frames[0].positions[p.id]) < A_JOB)).map((p) => p.id);
  return still.length ? [{ rule: 'everyone-has-a-job', step: 0, players: still, message: `${still.join(', ')} never move${still.length === 1 ? 's' : ''}.` }] : [];
}

/** Every rule a play is held to. */
export const RULES = [throwClearOfDefenders, receiverBeatsDefenderToDisc, huckLandsDeep, dumpInReach, everyoneHasAJob];

export function checkRules(play: Play): RuleBreak[] {
  return RULES.flatMap((rule) => rule(play));
}
