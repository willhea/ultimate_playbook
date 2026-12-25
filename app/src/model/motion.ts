/**
 * How players move along their paths over time: no stopping between steps, and a
 * quick plant where a run changes direction (decision #24).
 *
 * A player's path in one step is a leg. Along a leg the speed ramps from its starting
 * speed up to a steady running speed, holds, and ramps to its ending speed. Where two
 * legs meet (at the end of a step):
 *  - a player who stands still on either side starts or stops there;
 *  - a player running on in about the same direction keeps their speed;
 *  - a sharper change of direction is a plant: the speed drops for a moment, more the
 *    sharper the turn, then the player drives out of it.
 *
 * Defenders react a beat late (decision #26, values in defense.ts). When their player
 * starts or plants, a defender carries on the way they were going for the reaction
 * time, slowing to a plant of their own (standing, if they were standing), then runs
 * the rest of their path in what's left of the step.
 *
 * The fraction of a leg covered is the fraction along its curve parameter, as the
 * automatic defenders assume (their paths are built point for point against their
 * player's). Pure functions, cached per play (plays are never changed in place).
 */
import type { Frame, Play, RunWindow, Vec } from './types';
import { add, angleDiff, angleLerp, angleOfVec, clamp, controlPoint, dist, polar, quad, quadDeriv, sub } from './geometry';
import { defenseOf } from './defense';

/** Seconds to get going from standing, or to come to a stop. */
export const START_RAMP = 0.6;
/** Seconds to slow into a plant, and again to drive out of it. */
export const PLANT_RAMP = 0.3;
/** Shorter than this (yards), a path counts as standing still. */
const STILL = 0.05;
/** Speed through a join is never more than this times either leg's average, so every leg can still reach its end in time. */
const MAX_JOIN_RATIO = 1.5;
const SAMPLES = 24;
/** A defender stepping up to mark hustles there at this speed (yd/s), then holds the mark. */
export const MARK_HUSTLE = 6;
/** A change of direction sharper than this (degrees) is a plant that a defender has to read. */
export const PLANT_TURN = 60;

export interface Leg {
  p0: Vec;
  c: Vec;
  p1: Vec;
  /** Length along the curve, yards. */
  length: number;
  /** Seconds. */
  duration: number;
}

/** Where two legs meet, at the end of a step. */
export interface Join {
  /** Speed through the join, yd/s. 0 when the player stands still on either side. */
  speed: number;
  /** 1 running straight on, falling to 0 for a full turn back. 0 when standing. */
  flow: number;
  /** Direction of running through the join (halfway between the two legs), degrees. */
  dir: number;
}

/** A leg's speed over time: a ramp from v0 to vc over ta seconds, steady, then a ramp to v1 over td. */
export interface Profile {
  v0: number;
  v1: number;
  vc: number;
  ta: number;
  td: number;
  length: number;
  duration: number;
}

/** How a player moves in one step. */
export interface StepMotion {
  /** Seconds before the run itself starts: a defender's reaction, otherwise 0. */
  delay: number;
  /** During the delay, a defender who was running carries on the old way, slowing to a plant. */
  overrun: { from: Vec; dir: number; speed: number } | null;
  /** The run itself, after the delay: from the plant (or the start) to the end of the step.
   * Its duration is what's left of the step, or less for a defender hustling to mark, who
   * then holds the mark for the rest of the step. */
  main: Leg;
  /** Speed along `main`. */
  profile: Profile;
  /** The whole step, seconds. */
  duration: number;
}

const cache = new WeakMap<Play, Map<string, Leg | Track>>();

function cached<T extends Leg | Track>(play: Play, key: string, make: () => T): T {
  let m = cache.get(play);
  if (!m) cache.set(play, (m = new Map()));
  let v = m.get(key) as T | undefined;
  if (!v) m.set(key, (v = make()));
  return v;
}

/** A path from p0 to p1 bending through control point c, run in `duration` seconds. */
export function makeLeg(p0: Vec, c: Vec, p1: Vec, duration: number): Leg {
  let length = 0;
  let last = p0;
  for (let k = 1; k <= SAMPLES; k++) {
    const p = quad(p0, c, p1, k / SAMPLES);
    length += dist(last, p);
    last = p;
  }
  return { p0, c, p1, length, duration };
}

/** A player who moves more than this (yd) in a step is running. */
export const SHIFTED = 1;
/** The whole step. */
const WHOLE: RunWindow = { start: 0, end: 1 };

/**
 * When player `id` runs within a step. A defender follows their player's timing, a
 * reaction later at the end. One whose player stands still through a throw to someone else
 * moves when the disc does: from the release.
 */
export function runWindow(frames: Frame[], i: number, id: string, guarded: string | null, reaction: number): RunWindow {
  const f = frames[i];
  const own = f.timing?.[id];
  if (own) return own;
  const theirs = guarded ? f.timing?.[guarded] : undefined;
  if (!theirs) {
    const [o0, o1] = [frames[i - 1].positions[guarded ?? ''], f.positions[guarded ?? '']];
    const thrown = frames[i - 1].discHolder !== f.discHolder && f.discHolder !== guarded;
    // Stepping up to mark someone who just caught it: straight away, even if they throw it on.
    const justCaught = i > 1 && frames[i - 1].discHolder === guarded && frames[i - 2].discHolder !== guarded;
    if (!thrown || justCaught || !o0 || !o1 || dist(o0, o1) > SHIFTED) return WHOLE;
    return { start: clamp(f.release, 0.05, 0.6), end: 1 };
  }
  return { start: theirs.start, end: Math.min(1, theirs.end + (f.duration > 0 ? reaction / f.duration : 0)) };
}

function windowOf(play: Play, i: number, id: string): RunWindow {
  const player = play.players.find((p) => p.id === id);
  return runWindow(play.frames, i, id, player?.guards ?? null, defenseOf(play).reaction);
}

/** Whether player `id` waits before running, and finishes early, in step i. */
export function partOfStep(play: Play, i: number, id: string): { waits: boolean; early: boolean } {
  const w = windowOf(play, i, id);
  return { waits: w.start > 0, early: w.end < 1 };
}

/** Player `id`'s path in step i (from frame i − 1 to frame i), as drawn, in the time they run it. */
export function leg(play: Play, i: number, id: string): Leg {
  return cached(play, `leg ${i} ${id}`, () => {
    const p0 = play.frames[i - 1].positions[id];
    const p1 = play.frames[i].positions[id];
    const w = windowOf(play, i, id);
    return makeLeg(p0, controlPoint(p0, p1, play.frames[i].curves[id]), p1, play.frames[i].duration * (w.end - w.start));
  });
}

export const moves = (l: Leg) => l.length > STILL && l.duration > 0;
const average = (l: Leg) => (l.duration > 0 ? l.length / l.duration : 0);

/** Running direction at a point on a leg (curve parameter t), degrees. */
export function legDirection(l: Leg, t: number): number {
  return angleOfVec(quadDeriv(l.p0, l.c, l.p1, t), angleOfVec({ x: l.p1.x - l.p0.x, y: l.p1.y - l.p0.y }));
}

/** How sharply a run turns from leg a into leg b, degrees (0 straight on, 180 straight back). */
export function turnBetween(a: Leg, b: Leg): number {
  return Math.abs(angleDiff(legDirection(a, 1), legDirection(b, 0)));
}

const STANDING: Join = { speed: 0, flow: 0, dir: 0 };

/** Seconds to get going and to finish a leg of `duration`: quicker out of a plant, or into a moving finish. */
function ramps(duration: number, fast: boolean, slowEnd: boolean): { ta: number; td: number } {
  let ta = fast ? PLANT_RAMP : START_RAMP;
  let td = slowEnd ? START_RAMP : PLANT_RAMP;
  if (ta + td > duration) {
    const s = duration / (ta + td);
    ta *= s;
    td *= s;
  }
  return { ta, td };
}

/**
 * A leg's speed over time, given its speeds at each end. `planted`: the leg starts from
 * the player's own plant, so they drive out of it quickly even from a near stop.
 */
function shape(l: Leg, v0: number, v1: number, planted = false): Profile {
  const T = l.duration;
  const { ta, td } = ramps(T, v0 > 0 || planted, v1 <= 0);
  // The steady speed that covers the leg in time. Join speeds are capped, so it's never negative.
  const vc = T > 0 ? Math.max(0, (l.length - (ta * v0) / 2 - (td * v1) / 2) / (T - ta / 2 - td / 2)) : 0;
  return { v0, v1, vc, ta, td, length: l.length, duration: T };
}

/** Player `id`'s path in step i, straight from the frames. */
function frameLeg(frames: Frame[], i: number, id: string): Leg | null {
  const p0 = frames[i - 1].positions[id];
  const p1 = frames[i].positions[id];
  return p0 && p1 ? makeLeg(p0, controlPoint(p0, p1, frames[i].curves[id]), p1, frames[i].duration) : null;
}

/**
 * True when a defender has to react to `guarded` in step i, so reacts a beat late: the
 * player they guard starts running, or plants (turns more than PLANT_TURN). Not while
 * marking (the thrower they guard has the disc), and not for a defender already ahead of
 * the run (a mark as the thrower cuts past, say), who would be run through if they waited.
 */
export function chases(frames: Frame[], i: number, defender: string, guarded: string): boolean {
  if (frames[i - 1].discHolder === guarded) return false;
  const run = frameLeg(frames, i, guarded);
  const d0 = frames[i - 1].positions[defender];
  if (!run || !d0 || !moves(run)) return false;
  const gap = sub(d0, run.p0);
  const heading = polar(legDirection(run, 0), 1);
  if (gap.x * heading.x + gap.y * heading.y > 0) return false;
  // Someone who waited first is starting from standing, whatever they did before.
  if ((frames[i].timing?.[guarded]?.start ?? 0) > 0) return true;
  const before = i > 1 ? frameLeg(frames, i - 1, guarded) : null;
  return !before || !moves(before) || turnBetween(before, run) > PLANT_TURN;
}

/** How long a defender who chases in a step of `duration` takes to react: never more than half the step. */
export function reactionTime(reaction: number, duration: number): number {
  return Math.min(reaction, duration / 2);
}

/**
 * The farthest a defender can run in `duration` seconds, from a standing start (or out of
 * their own plant) to a stop, never faster than `pace` yd/s.
 */
export function reach(duration: number, planted: boolean, pace: number): number {
  const { ta, td } = ramps(duration, planted, true);
  return Math.max(0, pace * (duration - ta / 2 - td / 2));
}

/**
 * A runner's steady speed in a leg, from a standing start (or out of a plant) to a stop.
 * Depends on this leg alone, so changing a later step never moves an earlier defender.
 */
export function steadySpeed(l: Leg, planted: boolean): number {
  const r = reach(l.duration, planted, 1);
  return r > 0 ? l.length / r : 0;
}

/** How long defender `id` takes to react in step i (see `chases`); 0 when they don't. */
function reactionIn(play: Play, i: number, id: string): number {
  const player = play.players.find((p) => p.id === id);
  if (!player || player.team !== 'D' || !player.guards) return 0;
  if (!moves(leg(play, i, id)) || !chases(play.frames, i, id, player.guards)) return 0;
  return reactionTime(defenseOf(play).reaction, leg(play, i, id).duration);
}

const NOWHERE = makeLeg({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, 0);

interface Track {
  joins: Join[];
  /** Index i is step i; index 0 (the setup) is unused. */
  steps: StepMotion[];
}

/** True when defender `id` steps up to mark in step i: the player they guard caught the disc in the step before. */
function marking(play: Play, i: number, id: string): boolean {
  const guarded = play.players.find((p) => p.id === id)?.guards;
  if (!guarded || i < 2) return false;
  return play.frames[i - 1].discHolder === guarded && play.frames[i - 2].discHolder !== guarded;
}

/**
 * How player `id` moves in every step, and passes through every frame. Running straight
 * on, the speed through a join settles on the steady speed of the legs either side (a few
 * rounds of adjusting, since each leg's steady speed depends on its joins); turning, it
 * drops; a defender who reacts late carries their speed through the join instead.
 */
function track(play: Play, id: string): Track {
  return cached(play, `track ${id}`, () => {
    const n = play.frames.length;
    const base = play.frames.map((_, i) => (i > 0 ? leg(play, i, id) : NOWHERE));
    // Seconds a player waits before they run (or, for a defender, before their player does).
    const wait = play.frames.map((f, i) => (i > 0 ? windowOf(play, i, id).start * f.duration : 0));
    const early = play.frames.map((_, i) => i > 0 && windowOf(play, i, id).end < 1);
    const delay = play.frames.map((_, i) => (i > 0 ? wait[i] + reactionIn(play, i, id) : 0));
    const joins: Join[] = play.frames.map(() => STANDING);
    // A defender stepping up to mark gets there as fast as they can, then holds it.
    const mains: Leg[] = base.map((b, i) =>
      i > 0 && moves(b) && marking(play, i, id) ? makeLeg(b.p0, b.c, b.p1, Math.min(b.duration, START_RAMP + b.length / MARK_HUSTLE)) : b,
    );
    const holds = (k: number) => early[k] || (delay[k] === wait[k] && mains[k].duration < base[k].duration);
    const overruns: StepMotion['overrun'][] = play.frames.map(() => null);
    const startSpeed = (i: number) => (delay[i] > 0 ? 0 : joins[i - 1].speed);
    const planted = (i: number) => overruns[i] !== null;
    const reacting = (k: number) => k + 1 < n && delay[k + 1] > 0 && wait[k + 1] === 0;

    /** The run itself in step i, given how fast the player comes into it. */
    const remake = (i: number) => {
      if (delay[i] === 0) return;
      const b = base[i];
      const v = joins[i - 1].speed;
      const from = v > 0 ? add(b.p0, polar(joins[i - 1].dir, (v * delay[i]) / 2)) : b.p0;
      overruns[i] = v > 0 ? { from: b.p0, dir: joins[i - 1].dir, speed: v } : null;
      mains[i] = makeLeg(from, controlPoint(from, b.p1, play.frames[i].curves[id]), b.p1, Math.min(mains[i].duration, b.duration - (delay[i] - wait[i])));
    };
    /** The fastest a player can pass through frame k and still finish both legs on time. */
    const cap = (k: number) => MAX_JOIN_RATIO * (reacting(k) ? average(mains[k]) : Math.min(average(mains[k]), average(mains[k + 1])));

    const settle = (k: number, steady: boolean): Join => {
      const a = mains[k];
      if (!moves(a) || holds(k) || wait[k + 1] > 0) return STANDING;
      if (reacting(k)) {
        // Reading the plant late: no plant here, just carry on.
        const target = steady ? shape(a, startSpeed(k), joins[k].speed, planted(k)).vc : average(a);
        return { speed: Math.min(target, cap(k)), flow: 1, dir: legDirection(a, 1) };
      }
      const b = mains[k + 1];
      if (!moves(b)) return STANDING;
      const inDir = legDirection(a, 1);
      const outDir = legDirection(b, 0);
      const turn = (Math.abs(angleDiff(inDir, outDir)) * Math.PI) / 180;
      const flow = ((1 + Math.cos(turn)) / 2) ** 2;
      const target = steady
        ? (shape(a, startSpeed(k), joins[k].speed, planted(k)).vc + shape(b, joins[k].speed, joins[k + 1].speed).vc) / 2
        : (average(a) + average(b)) / 2;
      return { speed: flow * Math.min(target, cap(k)), flow, dir: angleLerp(inDir, outDir, 0.5) };
    };

    for (let round = 0; round < 6; round++) {
      for (let i = 1; i < n; i++) remake(i);
      for (let k = 1; k < n - 1; k++) joins[k] = settle(k, round > 0);
    }
    // Make every leg agree with the final speeds, front to back, keeping each join within reach of both its legs.
    for (let k = 1; k < n; k++) {
      remake(k);
      if (k < n - 1 && joins[k].speed > cap(k)) joins[k] = { ...joins[k], speed: cap(k) };
    }

    const steps = play.frames.map(
      (_, i): StepMotion =>
        i === 0
          ? { delay: 0, overrun: null, main: NOWHERE, profile: shape(NOWHERE, 0, 0), duration: 0 }
          : {
              delay: delay[i],
              overrun: overruns[i],
              main: mains[i],
              profile: shape(mains[i], startSpeed(i), i < n - 1 ? joins[i].speed : 0, planted(i)),
              duration: play.frames[i].duration,
            },
    );
    return { joins, steps };
  });
}

/** How player `id` passes through frame k: starts, stops, runs on, or plants. */
export function join(play: Play, k: number, id: string): Join {
  if (k <= 0 || k >= play.frames.length - 1) return STANDING;
  return track(play, id).joins[k];
}

/** How player `id` moves in step i. */
export function stepMotion(play: Play, i: number, id: string): StepMotion {
  return track(play, id).steps[i];
}

/** Player `id`'s speed over the run in step i (after any reaction delay). */
export function profile(play: Play, i: number, id: string): Profile {
  return stepMotion(play, i, id).profile;
}

/** Distance covered `t` seconds into the leg. */
export function travelled(p: Profile, t: number): number {
  const { v0, v1, vc, ta, td, duration: T } = p;
  if (T <= 0 || p.length <= 0) return t > 0 ? p.length : 0;
  t = clamp(t, 0, T);
  const rampUp = ta > 0 ? (v0 * Math.min(t, ta) + ((vc - v0) * Math.min(t, ta) ** 2) / (2 * ta)) : 0;
  if (t <= ta) return clamp(rampUp, 0, p.length);
  const steadyEnd = T - td;
  const steady = vc * (Math.min(t, steadyEnd) - ta);
  if (t <= steadyEnd) return clamp(rampUp + steady, 0, p.length);
  const s = t - steadyEnd;
  const rampDown = vc * s + ((v1 - vc) * s * s) / (2 * td);
  return clamp(rampUp + steady + rampDown, 0, p.length);
}

/** Speed `t` seconds into the leg, yd/s. */
export function speedAt(p: Profile, t: number): number {
  const { v0, v1, vc, ta, td, duration: T } = p;
  if (T <= 0) return 0;
  if (t < ta) return v0 + ((vc - v0) * t) / ta;
  if (t <= T - td) return vc;
  return vc + ((v1 - vc) * (t - (T - td))) / td;
}

export interface Moment {
  pos: Vec;
  /** Curve parameter along the run itself, 0–1, for the running direction. */
  param: number;
  /** Seconds into the step. */
  t: number;
}

/** Where player `id` is `u` of the way (in time) through step i. */
export function momentAt(play: Play, i: number, id: string, u: number): Moment {
  const s = stepMotion(play, i, id);
  const { main } = s;
  if (u >= 1 || u * s.duration >= s.delay + main.duration) return { pos: main.p1, param: 1, t: Math.min(u, 1) * s.duration };
  if (u <= 0) return { pos: s.overrun ? s.overrun.from : main.p0, param: 0, t: 0 };
  const t = u * s.duration;
  if (t < s.delay) {
    if (!s.overrun) return { pos: main.p0, param: 0, t };
    const { from, dir, speed } = s.overrun;
    return { pos: add(from, polar(dir, speed * t - (speed * t * t) / (2 * s.delay))), param: 0, t };
  }
  const param = main.length > 0 ? clamp(travelled(s.profile, t - s.delay) / main.length, 0, 1) : 1;
  return { pos: quad(main.p0, main.c, main.p1, param), param, t };
}
