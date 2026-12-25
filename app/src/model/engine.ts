/**
 * The animation engine: given a play and a time in seconds, work out where every
 * player and the disc are and which way each player faces. Pure functions only,
 * so playback, scrubbing and (later) video export all agree.
 */
import type { Frame, Play, Player, ThrowKind, Vec } from './types';
import {
  add,
  angleDiff,
  angleLerp,
  directionBlend,
  angleTo,
  clamp,
  dist,
  easeInOut,
  normalizeAngle,
  polar,
  smoothstep,
} from './geometry';
import { flightHeight, overheadTilt, flightProgress, throwLength, throwPoint } from './flight';
import { join, legDirection, momentAt, partOfStep, stepMotion, type Moment } from './motion';

/** The disc is carried slightly in front of and to the right of the holder. */
const HAND_REACH = 0.95;
const HAND_ANGLE = 35;
/** Paths shorter than this (yards) count as standing still for facing purposes. */
const MIN_RUN = 0.75;

export interface PlayerView {
  pos: Vec;
  facing: number;
}

export interface DiscView {
  pos: Vec;
  inFlight: boolean;
  /** 0 on the ground/in hand, up to 1 at the top of a long throw. Used to draw height. */
  height: number;
  /** Only a hammer or scoober in the air: which way the disc's top faces, and how far it has turned from the sky (radians). See `overheadTilt`. */
  tilt?: Vec;
}

export interface PlayView {
  players: Record<string, PlayerView>;
  disc: DiscView;
  /** Frame being animated into (0 = setup). */
  index: number;
  /** Progress through that step, 0–1. 1 means the frame is reached. */
  u: number;
}

export function handOffset(facing: number): Vec {
  return polar(facing + HAND_ANGLE, HAND_REACH);
}

/** Time (s) at which each frame is reached. */
export function frameTimes(play: Play): number[] {
  const times = [0];
  for (let i = 1; i < play.frames.length; i++) times.push(times[i - 1] + play.frames[i].duration);
  return times;
}

export function totalDuration(play: Play): number {
  const t = frameTimes(play);
  return t[t.length - 1];
}

/** Index of the frame exactly at `time`, or null when between frames. */
export function frameAtTime(play: Play, time: number): number | null {
  const times = frameTimes(play);
  const i = times.findIndex((t) => Math.abs(t - time) < 1e-6);
  return i === -1 ? null : i;
}

/** Which step `time` falls in, and how far through it. */
export function locate(play: Play, time: number): { index: number; u: number } {
  const times = frameTimes(play);
  if (time <= 0 || play.frames.length === 1) return { index: 0, u: 1 };
  for (let i = 1; i < times.length; i++) {
    if (time <= times[i] + 1e-9) {
      // Step times are sums of floats, so treat "a hair before step i" as on step i.
      if (Math.abs(time - times[i]) < 1e-9) return { index: i, u: 1 };
      const d = play.frames[i].duration;
      return { index: i, u: d > 0 ? clamp((time - times[i - 1]) / d, 0, 1) : 1 };
    }
  }
  return { index: times.length - 1, u: 1 };
}

/** Of the turns equivalent to `d` (d ± 360°), the one closest to the reference turn `ref`. */
function closestTurn(d: number, ref: number): number {
  while (d - ref > 180) d -= 360;
  while (ref - d > 180) d += 360;
  return d;
}

function playerById(play: Play, id: string): Player | undefined {
  return play.players.find((p) => p.id === id);
}

/**
 * Position of a player `u` of the way (in time) through the step into frame i.
 * Players carry their speed from one step into the next and plant where they change
 * direction (see motion.ts).
 */
export function pathPos(play: Play, i: number, id: string, u: number): Vec {
  return momentAt(play, i, id, u).pos;
}

function isThrowStep(play: Play, i: number): boolean {
  return i > 0 && play.frames[i - 1].discHolder !== play.frames[i].discHolder;
}

/** When the disc leaves the thrower's hand, as a fraction of the step. Never exactly at the start, so the thrower has time to turn. */
export function releaseAt(f: Frame): number {
  return clamp(f.release, 0.05, 0.95);
}

/** The disc is in the air for at least this share of a step. */
const MIN_FLIGHT = 0.1;

/**
 * When the receiver catches the disc in step i, as a fraction of the step. A receiver
 * running onto a throw catches it on the run, as they start to slow, then takes a few
 * steps to stop where the step ends. A receiver standing still (or with their facing set
 * by hand, or a throw that would be too rushed) catches it as the step ends.
 */
export function catchAt(play: Play, i: number): number {
  if (!isThrowStep(play, i)) return 1;
  const cur = play.frames[i];
  const receiver = cur.discHolder;
  if (!facesRun(play, i, receiver) || cur.duration <= 0) return 1;
  const m = stepMotion(play, i, receiver);
  const p = m.profile;
  // Still running at the end (onto the next step): they catch it as the step ends, at speed.
  if (p.v1 > 0.25 * p.vc) return 1;
  const c = (m.delay + p.duration - p.td) / cur.duration;
  return c >= releaseAt(cur) + MIN_FLIGHT && c < 1 ? c : 1;
}

/** Where the receiver is when they catch the throw in step i. */
function catchBody(play: Play, i: number): Vec {
  return pathPos(play, i, play.frames[i].discHolder, catchAt(play, i));
}

/** Where the disc is caught in step i: in the receiver's hand, on the run or standing. */
function catchPoint(play: Play, i: number): Vec {
  const receiver = play.frames[i].discHolder;
  const c = catchAt(play, i);
  if (c >= 1) return add(play.frames[i].positions[receiver], handOffset(staticFacing(play, i, receiver)));
  const m = momentAt(play, i, receiver, c);
  return add(m.pos, handOffset(legDirection(stepMotion(play, i, receiver).main, m.param)));
}

/** Where the thrower's body is when the disc leaves their hand in step i. */
function releaseBody(play: Play, i: number): Vec {
  return pathPos(play, i, play.frames[i - 1].discHolder, releaseAt(play.frames[i]));
}

/** The angle the thrower faces at release: toward where the receiver will catch it. */
function throwAngle(play: Play, i: number): number {
  return angleTo(releaseBody(play, i), catchBody(play, i));
}

function releasePoint(play: Play, i: number): Vec {
  return add(releaseBody(play, i), handOffset(throwAngle(play, i)));
}

/** Automatic facing for a player standing at frame k. */
export function autoFacing(play: Play, k: number, id: string): number {
  const f = play.frames[k];
  const pos = f.positions[id];
  const player = playerById(play, id);
  if (!player || !pos) return 0;

  if (player.team === 'D') {
    const target = player.guards && f.positions[player.guards] ? f.positions[player.guards] : staticDisc(play, k);
    return angleTo(pos, target, 180);
  }
  if (id === f.discHolder) {
    // Just caught it: still facing the throw. Otherwise face the attacking end zone.
    if (isThrowStep(play, k)) return angleTo(pos, releasePoint(play, k));
    return 0;
  }
  return angleTo(pos, staticDisc(play, k));
}

/** The facing at frame k for a player standing there: set by hand, or automatic. */
function standingFacing(play: Play, k: number, id: string): number {
  const override = play.frames[k].facing[id];
  return override !== undefined ? override : autoFacing(play, k, id);
}

/** Whether a player turns to face where they run during step i. */
function facesRun(play: Play, i: number, id: string): boolean {
  const prev = play.frames[i - 1];
  const cur = play.frames[i];
  const player = playerById(play, id);
  if (!player || cur.facing[id] !== undefined) return false;
  // A mark shuffling with the thrower keeps facing them rather than turning to run.
  if (player.team === 'D' && player.guards !== null && player.guards === prev.discHolder && player.guards === cur.discHolder) return false;
  return dist(prev.positions[id], cur.positions[id]) >= MIN_RUN;
}

/**
 * How far a player passing through frame k faces where they're running, rather than
 * their standing facing: 0 for someone who stops there or plants hard, up to 1 for
 * someone running straight on.
 */
function runWeightAt(play: Play, k: number, id: string): number {
  if (k <= 0 || k >= play.frames.length - 1 || play.frames[k].facing[id] !== undefined) return 0;
  if (!facesRun(play, k, id) || !facesRun(play, k + 1, id)) return 0;
  return join(play, k, id).flow;
}

export function staticFacing(play: Play, k: number, id: string): number {
  const standing = standingFacing(play, k, id);
  const w = runWeightAt(play, k, id);
  return w > 0 ? normalizeAngle(standing + angleDiff(standing, join(play, k, id).dir) * w) : standing;
}

function staticDisc(play: Play, k: number): Vec {
  const f: Frame = play.frames[k];
  const h = f.discHolder;
  return add(f.positions[h], handOffset(staticFacing(play, k, h)));
}

function evaluateFrame(play: Play, k: number): PlayView {
  const f = play.frames[k];
  const players: Record<string, PlayerView> = {};
  for (const p of play.players) {
    players[p.id] = { pos: f.positions[p.id], facing: staticFacing(play, k, p.id) };
  }
  return { players, disc: { pos: staticDisc(play, k), inFlight: false, height: 0 }, index: k, u: 1 };
}

export function evaluate(play: Play, time: number): PlayView {
  const { index: i, u } = locate(play, time);
  if (i === 0 || u >= 1) return evaluateFrame(play, i);

  const prev = play.frames[i - 1];
  const cur = play.frames[i];
  const thrower = prev.discHolder;
  const receiver = cur.discHolder;
  const throwing = thrower !== receiver;
  const r = releaseAt(cur);
  const c = throwing ? catchAt(play, i) : 1;
  const e = easeInOut(u);

  const moments: Record<string, Moment> = {};
  const positions: Record<string, Vec> = {};
  for (const p of play.players) {
    moments[p.id] = momentAt(play, i, p.id, u);
    positions[p.id] = moments[p.id].pos;
  }

  const facing: Record<string, number> = {};

  /** Blend automatic facing with overrides and with the direction of running. */
  const finish = (player: Player, live: number): number => {
    const id = player.id;
    const fromOverride = prev.facing[id];
    const toOverride = cur.facing[id];
    let base = live;
    if (fromOverride !== undefined && toOverride !== undefined) {
      // Both ends set by hand: turn the short way between them, the same way for the whole step.
      base = normalizeAngle(fromOverride + angleDiff(fromOverride, toOverride) * e);
    } else if (fromOverride !== undefined || toOverride !== undefined) {
      // One end set by hand, the other automatic (and possibly moving).
      base = directionBlend(fromOverride ?? live, toOverride ?? live, e);
    }
    if (!facesRun(play, i, id)) return base;

    // Turn toward the running direction as the player gets going, and back toward the
    // standing facing as they stop or plant. Someone running on through the end of a
    // step keeps facing (mostly) where they run, turning through the halfway direction
    // between the two legs.
    const motion = stepMotion(play, i, id);
    const part = partOfStep(play, i, id);
    const w0 = runWeightAt(play, i - 1, id);
    if (moments[id].t < motion.delay) {
      // A defender reacting late: still carrying on the old way, slowing to a plant (or still standing).
      const anchor = standingFacing(play, i - 1, id);
      if (!motion.overrun) return part.waits ? base : anchor;
      const run = motion.overrun.dir;
      const w = w0 * (1 - moments[id].t / motion.delay);
      return normalizeAngle(anchor + closestTurn(angleDiff(anchor, run), angleDiff(anchor, run)) * w);
    }
    const l = motion.main;
    const { ta, td, duration: T } = motion.profile;
    const t = moments[id].t - motion.delay;
    const { param } = moments[id];
    const wStart = motion.delay > 0 ? 0 : w0;
    const w1 = runWeightAt(play, i, id);
    const runAtStart = wStart > 0 ? join(play, i - 1, id).dir : legDirection(l, 0);
    const runAtEnd = w1 > 0 ? join(play, i, id).dir : legDirection(l, 1);
    let run = legDirection(l, param);
    let w = 1;
    if (t >= T) {
      // Done early (a defender holding the mark they hustled to).
      w = w1;
      run = runAtEnd;
    } else if (t < ta) {
      const f = t / ta;
      w = wStart + (1 - wStart) * f;
      run = angleLerp(runAtStart, run, f);
    } else if (t > T - td) {
      const f = (T - t) / td;
      w = w1 + (1 - w1) * f;
      run = angleLerp(runAtEnd, run, f);
    }
    if (w >= 1) return run;
    // Waiting before the run, or standing after it, they keep watching the play.
    if (t < ta ? part.waits : part.early) return directionBlend(base, run, w);
    // Turning into (or out of) the run can mean a turn of nearly 180°. Blend from
    // the standing facing at that end of the step, and pick the turn direction once
    // from where the run starts (or ends), so the player never flips between turning
    // left and right partway through.
    const starting = t < ta;
    const anchor = starting ? standingFacing(play, i - 1, id) : standingFacing(play, i, id);
    const ref = starting ? runAtStart : runAtEnd;
    return normalizeAngle(anchor + closestTurn(angleDiff(anchor, run), angleDiff(anchor, ref)) * w);
  };

  // 1. Whoever has the disc at the start of the step, since the disc's position depends on them.
  const holderPlayer = playerById(play, thrower)!;
  let toCatch = 0;
  if (throwing) {
    // The thrower squares up to the receiver by the moment of release, whatever they
    // were doing before (running, facing set by hand), so the disc leaves from the
    // same spot the flight starts from.
    toCatch = throwAngle(play, i);
    if (u < r) {
      const natural = finish(holderPlayer, autoFacing(play, i - 1, thrower));
      facing[thrower] = directionBlend(natural, toCatch, smoothstep(0, r, u));
    } else {
      facing[thrower] = toCatch;
    }
  } else {
    const live = angleLerp(autoFacing(play, i - 1, thrower), autoFacing(play, i, thrower), e);
    facing[thrower] = finish(holderPlayer, live);
  }

  // 2. The disc.
  let disc: DiscView;
  if (throwing && u >= c) {
    // Caught on the run: the receiver has it while they slow to a stop.
    const p = playerById(play, receiver)!;
    facing[receiver] = finish(p, angleTo(positions[receiver], releasePoint(play, i)));
    disc = { pos: add(positions[receiver], handOffset(facing[receiver])), inFlight: false, height: 0 };
  } else if (throwing && u >= r) {
    const from = releasePoint(play, i);
    const to = catchPoint(play, i);
    const v = (u - r) / (c - r);
    const air = (c - r) * cur.duration;
    const tilt = overheadTilt(from, to, cur.throwCurve, cur.throwKind, v);
    disc = { pos: throwPoint(from, to, cur.throwCurve, flightProgress(v, air)), inFlight: true, height: flightHeight(v, air, cur.throwKind), ...(tilt && { tilt }) };
  } else {
    disc = { pos: add(positions[thrower], handOffset(facing[thrower])), inFlight: false, height: 0 };
  }

  // 3. Everyone else.
  for (const p of play.players) {
    if (p.id === thrower || facing[p.id] !== undefined) continue;
    const pos = positions[p.id];
    let live: number;
    if (p.team === 'D') {
      const target = p.guards && positions[p.guards] ? positions[p.guards] : disc.pos;
      live = angleTo(pos, target, 180);
    } else if (throwing && p.id === receiver) {
      live = angleTo(pos, u < r ? disc.pos : releasePoint(play, i));
    } else {
      live = angleTo(pos, disc.pos);
    }
    facing[p.id] = finish(p, live);
  }

  // After letting go, the thrower eases out of the throw back to their normal facing.
  if (throwing && u >= r) {
    const natural = finish(holderPlayer, angleTo(positions[thrower], disc.pos, toCatch));
    facing[thrower] = directionBlend(toCatch, natural, smoothstep(r, r + (1 - r) * 0.5, u));
  }

  const players: Record<string, PlayerView> = {};
  for (const p of play.players) players[p.id] = { pos: positions[p.id], facing: facing[p.id] };
  return { players, disc, index: i, u };
}

/** Geometry of the throw in step i, for drawing it in the editor: where it leaves the hand and where it's caught. */
export function throwGeometry(play: Play, i: number): { from: Vec; to: Vec } | null {
  if (!isThrowStep(play, i)) return null;
  return { from: releasePoint(play, i), to: catchPoint(play, i) };
}

/** The throw in step i: which throw, where and when (s into the step) it's released and caught, and its average speed (yd/s). */
export function throwFlight(play: Play, i: number): { from: Vec; to: Vec; release: number; caught: number; speed: number; kind?: ThrowKind } | null {
  const g = throwGeometry(play, i);
  if (!g) return null;
  const f = play.frames[i];
  const release = releaseAt(f) * f.duration;
  const caught = catchAt(play, i) * f.duration;
  const length = throwLength(g.from, g.to, f.throwCurve);
  return { ...g, kind: f.throwKind, release, caught, speed: caught > release ? length / (caught - release) : Infinity };
}
