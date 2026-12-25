/**
 * The animation engine: given a play and a time in seconds, where every player and the
 * disc are and which way each player faces. The work is done in Rust (../../../engine);
 * these are the questions the app asks it. Pure functions only, so playback, scrubbing
 * and (later) video export all agree.
 */
import type { Play, ThrowKind, Vec } from './types';
import { askAbout, askOnce } from '../engine/plays';
import { clamp } from './geometry';
import type { ForceView } from './force';
import type { StallView } from './stall';

export interface PlayerView {
  pos: Vec;
  facing: number;
}

export interface DiscView {
  pos: Vec;
  inFlight: boolean;
  /** 0 on the ground/in hand, up to 1 at the top of a long throw. Used to draw height. */
  height: number;
  /**
   * Only a hammer or scoober in the air: a vector toward the side the disc's top faces, as
   * long as the angle it has turned from the sky, in radians.
   */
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

/** What the engine says about one moment, besides the view. */
interface Moment {
  force: ForceView | null;
  /** Who has the disc, or null while it's in the air. */
  holder: string | null;
  /** The stall count, or null while the disc is in the air and after a goal. */
  stall: StallView | null;
}
/** The answer as it's sent: `players` is x, y and facing for each player in turn. */
interface Answer extends Moment, Omit<DiscView, 'pos'> {
  players: number[];
  disc: Vec;
  index: number;
  u: number;
}
const moments = new WeakMap<PlayView, Moment>();

/** The play `time` seconds in. */
export function evaluate(play: Play, time: number): PlayView {
  const { players: at, disc, inFlight, height, tilt, index, u, force, holder, stall } = askAbout<Answer>(play, 'evaluate', { time });
  const players: PlayView['players'] = {};
  play.players.forEach((p, k) => {
    players[p.id] = { pos: { x: at[3 * k], y: at[3 * k + 1] }, facing: at[3 * k + 2] };
  });
  const view: PlayView = { players, disc: { pos: disc, inFlight, height, ...(tilt && { tilt }) }, index, u };
  moments.set(view, { force, holder, stall });
  return view;
}

/** The rest of what's known about the moment a view shows: it came with the view, so asking costs nothing. */
export function momentOf(play: Play, view: PlayView): Moment {
  const time = view.index === 0 ? 0 : frameTimes(play)[view.index - 1] + view.u * play.frames[view.index].duration;
  return moments.get(view) ?? askAbout<Moment>(play, 'evaluate', { time });
}

/** Which way a player faces with the play stopped on frame k. */
export function staticFacing(play: Play, k: number, id: string): number {
  return askOnce<Record<string, number[]>>(play, 'standing')[id][k];
}

interface Throw {
  from: Vec;
  to: Vec;
  release: number;
  caught: number;
  /** Null when there's no time in the air: JSON has no infinity. */
  speed: number | null;
  kind?: ThrowKind;
  releaseAt: number;
  catchAt: number;
}

const throwInto = (play: Play, i: number) => askOnce<(Throw | null)[]>(play, 'throws')[i] ?? null;

/** When the receiver catches the disc in step i, as a fraction of the step: on the run if they're running onto it, or as the step ends. */
export function catchAt(play: Play, i: number): number {
  return throwInto(play, i)?.catchAt ?? 1;
}

/** The throw in step i, for drawing it: where it leaves the hand and where it's caught. Null when nobody throws. */
export function throwGeometry(play: Play, i: number): { from: Vec; to: Vec } | null {
  const t = throwInto(play, i);
  return t && { from: t.from, to: t.to };
}

/** The throw in step i: which throw, where and when (s into the step) it's released and caught, and its average speed (yd/s). */
export function throwFlight(play: Play, i: number): { from: Vec; to: Vec; release: number; caught: number; speed: number; kind?: ThrowKind } | null {
  const t = throwInto(play, i);
  return t && { from: t.from, to: t.to, release: t.release, caught: t.caught, speed: t.speed ?? Infinity, kind: t.kind };
}
