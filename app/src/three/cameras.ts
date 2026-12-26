/**
 * Where the camera goes. Every move is worked out for the whole play up front, so
 * scrubbing to a moment shows the same picture as playing through it.
 */
import * as THREE from 'three';
import type { Vec } from '../model/types';
import type { Track } from './track';

const V = THREE.Vector3;

/** Free starts where you are and stays with the play; the others are set angles. */
export type CameraName = 'free' | 'behind' | 'sideline' | 'eyes' | 'cutter';

export interface Shot {
  position: THREE.Vector3;
  target: THREE.Vector3;
  /** How tall the camera sees, in degrees. */
  lens: number;
}

const LENS = 42;
/** The thrower's eyes take in this much from side to side, in degrees: wide enough for the mark and an open-side cutter together. */
const EYES = 95;
const EYE_HEIGHT = 1.85;
/** Seconds the thrower keeps the mark in view after letting go. The camera turns smoothly, so it starts turning away before this. */
const MARK_AFTER = 0.5;
/** Seconds the cutter's view stays after a catch, so you see it made, before cutting to the next cutter. */
export const AFTER_CATCH = 0.4;

/** Where a spot on the field (at waist height) falls in the picture: 0 is the middle, 1 the edge, more is outside. */
export function howFarOut({ position, target, lens: tall }: Shot, aspect: number, { x, y }: Vec): number {
  const lens = new THREE.PerspectiveCamera(tall, aspect, 0.1, 600);
  lens.position.copy(position);
  lens.lookAt(target);
  lens.updateMatrixWorld();
  const seen = new V(x, 1, y).project(lens);
  return Math.max(Math.abs(seen.x), Math.abs(seen.y));
}

/** The direction from one spot to another, one yard long. */
function toward(from: Vec, to: Vec): Vec {
  const d = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return { x: (to.x - from.x) / d, y: (to.y - from.y) / d };
}

/** Smooth a path forwards and then backwards, so the camera is steady but never lags the play. */
function steady(values: number[], rate: number, seconds: number): number[] {
  const k = 1 - Math.exp(-1 / (rate * seconds));
  const out = values.slice();
  for (let i = 1; i < out.length; i++) out[i] = out[i - 1] + (out[i] - out[i - 1]) * k;
  for (let i = out.length - 2; i >= 0; i--) out[i] = out[i + 1] + (out[i] - out[i + 1]) * k;
  return out;
}

interface Path {
  x: number[];
  z: number[];
}

export class Cameras {
  private disc: Path;
  /** Whoever catches next (or caught last). */
  private receiver: Path;
  /** Whoever throws next, until that throw is caught. */
  private thrower: Path;
  /** Which way the thrower looks: at the receiver, then at the disc once it's gone. */
  private look: Path;
  /** From the thrower toward the mark, fading to nothing when there's no mark or the disc has gone. */
  private mark: Path;
  /** The cutter being followed, and the direction to them from their thrower. */
  private cutter: Path;
  private line: Path;

  constructor(private track: Track) {
    const { samples, rate, throws } = track;
    const smooth = (a: number[]) => steady(a, rate, 0.35);
    const path = (points: Vec[]): Path => ({ x: smooth(points.map((p) => p.x)), z: smooth(points.map((p) => p.y)) });
    this.disc = path(samples.map((s) => s.disc));
    const throwAt = (k: number) => throws.find((h) => k / rate < h.arrive) ?? throws[throws.length - 1];
    const receivers = samples.map((s, k) => {
      const next = throwAt(k);
      // Nobody throws in this play: look a little ahead of the disc.
      return next ? s.bodies[next.to].pos : { x: s.disc.x + 15, y: s.disc.y };
    });
    this.receiver = path(receivers);
    // Each throw is seen through its own thrower's eyes, and the catch cuts to the next thrower:
    // flying from one head to the other would go through people.
    const eachThrow = (points: Vec[], later = 0): Path => {
      const cuts = throws.slice(0, -1).map((h) => Math.min(samples.length, Math.ceil((h.arrive + later) * rate)));
      const parts = [0, ...cuts].map((start, n) => path(points.slice(start, cuts[n])));
      return { x: parts.flatMap((p) => p.x), z: parts.flatMap((p) => p.z) };
    };
    const throwers = samples.map((s, k) => {
      const id = throwAt(k)?.from ?? s.holder;
      return id ? s.bodies[id].pos : s.disc;
    });
    this.thrower = { x: throwers.map((p) => p.x), z: throwers.map((p) => p.y) };
    const held = (k: number) => throwAt(Math.max(0, k - AFTER_CATCH * rate));
    const cutters = samples.map((s, k) => (throws.length ? s.bodies[held(k).to].pos : receivers[k]));
    this.cutter = eachThrow(cutters, AFTER_CATCH);
    this.line = eachThrow(samples.map((s, k) => toward(throws.length ? s.bodies[held(k).from].pos : throwers[k], cutters[k])), AFTER_CATCH);
    const gone = (k: number) => k / rate >= (throwAt(k)?.release ?? Infinity);
    // The disc is worth following once it's clear of the hand; before that its direction is all over the place.
    const away = (s: Track['samples'][number], k: number) => gone(k) && Math.hypot(s.disc.x - throwers[k].x, s.disc.y - throwers[k].y) > 4;
    this.look = eachThrow(samples.map((s, k) => toward(throwers[k], away(s, k) ? s.disc : receivers[k])));
    this.mark = eachThrow(
      samples.map((s, k) => {
        // Nobody is marking once the disc is gone, so just after the release, look where the mark was.
        const release = Math.floor((throwAt(k)?.release ?? Infinity) * rate);
        const { bodies } = gone(k) ? samples[release] : s;
        const mark = Object.values(bodies).reduce((a, b) => (b.marking > a.marking ? b : a));
        const { x, y } = toward(throwers[k], mark.pos);
        const there = gone(k - MARK_AFTER * rate) ? 0 : mark.marking;
        return { x: x * there, y: y * there };
      }),
    );
  }

  private index(t: number) {
    return Math.min(this.disc.x.length - 1, Math.max(0, Math.round(t * this.track.rate)));
  }

  private at(t: number) {
    const i = this.index(t);
    return { disc: new V(this.disc.x[i], 0, this.disc.z[i]), receiver: new V(this.receiver.x[i], 0, this.receiver.z[i]) };
  }

  /** The middle of the action, which the free camera keeps in view as the play moves up the field. */
  focus(t: number): THREE.Vector3 {
    const { disc, receiver } = this.at(t);
    return disc.lerp(receiver, 0.45).setY(1);
  }

  /** `aspect` is the picture's width over its height; a tall phone picture needs more distance. */
  shot(name: CameraName, t: number, aspect: number): Shot {
    const { disc, receiver } = this.at(t);
    const back = Math.max(1, 1.35 / aspect);
    const apart = disc.distanceTo(receiver);
    if (name === 'behind') {
      const dir = new V(18 + Math.max(0, receiver.x - disc.x), 0, (receiver.z - disc.z) * 0.8).normalize();
      // Step back further for a dump or a swing, so a receiver level with the disc or behind it is in the picture.
      const ahead = THREE.MathUtils.clamp((receiver.x - disc.x) / 15, 0, 1);
      const away = 10.5 * back + Math.max(0, disc.x - receiver.x) * 1.2 + Math.abs(receiver.z - disc.z) * (1 - ahead) * back;
      return {
        position: disc.clone().addScaledVector(dir, -away).setY(4.4),
        target: disc.clone().addScaledVector(dir, 7).setY(0.4),
        lens: LENS,
      };
    }
    const i = this.index(t);
    const on = (p: Path) => new V(p.x[i], 0, p.z[i]);
    if (name === 'eyes') {
      const half = THREE.MathUtils.degToRad(EYES / 2);
      const look = on(this.look).normalize();
      // Turn toward the mark as far as you can without losing the cutter. A mark behind you isn't worth turning for.
      const mark = on(this.mark);
      const apartBy = Math.atan2(look.x * mark.z - look.z * mark.x, look.dot(mark));
      const worth = mark.length() * (1 - THREE.MathUtils.smoothstep(Math.abs(apartBy), 1.7, 2.3));
      const turn = Math.sign(apartBy) * Math.min(Math.abs(apartBy) / 2, half * 0.62) * worth;
      look.applyAxisAngle(new V(0, 1, 0), -turn);
      const position = on(this.thrower).addScaledVector(look, 0.15).setY(EYE_HEIGHT);
      const tall = 2 * Math.atan(Math.tan(half) / aspect);
      return { position, target: position.clone().addScaledVector(look, 12).setY(1.2), lens: Math.min(75, THREE.MathUtils.radToDeg(tall)) };
    }
    if (name === 'cutter') {
      // Over the cutter's shoulder, looking back at the thrower, a step to the side so neither hides the other.
      const cutter = on(this.cutter);
      const line = on(this.line).normalize();
      const side = new V(-line.z, 0, line.x);
      return {
        position: cutter.clone().addScaledVector(line, 6.5 * back).addScaledVector(side, 1.8).setY(3.2),
        target: cutter.clone().addScaledVector(line, -4).setY(1.2),
        lens: LENS,
      };
    }
    const focus = this.focus(t);
    if (name === 'sideline') {
      const away = (17 + apart * 0.5) * back;
      return { position: new V(focus.x - 4, 5 + away * 0.45, focus.z * 0.35 + 13 + away), target: new V(focus.x, 0.8, focus.z * 0.35 + 10), lens: LENS };
    }
    // Free opens from behind the play and off to the home side, looking up the field,
    // stepping back until all the players are in the picture.
    const from = (away: number): Shot => ({
      position: new V(focus.x - away * 0.85, 3 + away * 0.42, focus.z + away * 0.62),
      target: focus,
      lens: LENS,
    });
    const players = Object.values(this.track.samples[this.index(t)].bodies).map((b) => b.pos);
    let away = 13 + apart * 0.45;
    while (away < 80 && players.some((p) => howFarOut(from(away), aspect, p) > 0.93)) away += 1;
    return from(away);
  }
}
