/**
 * Where the camera goes. Every move is worked out for the whole play up front, so
 * scrubbing to a moment shows the same picture as playing through it.
 */
import * as THREE from 'three';
import type { Vec } from '../model/types';
import type { Track } from './track';

const V = THREE.Vector3;

/** Free starts where you are and stays with the play; the others are set angles. */
export type CameraName = 'free' | 'behind' | 'sideline';

export interface Shot {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/** How tall the camera sees, in degrees. */
export const LENS = 42;

/** Where a spot on the field (at waist height) falls in the picture: 0 is the middle, 1 the edge, more is outside. */
export function howFarOut({ position, target }: Shot, aspect: number, { x, y }: Vec): number {
  const lens = new THREE.PerspectiveCamera(LENS, aspect, 0.1, 600);
  lens.position.copy(position);
  lens.lookAt(target);
  lens.updateMatrixWorld();
  const seen = new V(x, 1, y).project(lens);
  return Math.max(Math.abs(seen.x), Math.abs(seen.y));
}

/** Smooth a path forwards and then backwards, so the camera is steady but never lags the play. */
function steady(values: number[], rate: number, seconds: number): number[] {
  const k = 1 - Math.exp(-1 / (rate * seconds));
  const out = values.slice();
  for (let i = 1; i < out.length; i++) out[i] = out[i - 1] + (out[i] - out[i - 1]) * k;
  for (let i = out.length - 2; i >= 0; i--) out[i] = out[i + 1] + (out[i] - out[i + 1]) * k;
  return out;
}

export class Cameras {
  private disc: { x: number[]; z: number[] };
  /** Whoever catches next (or caught last). */
  private receiver: { x: number[]; z: number[] };

  constructor(private track: Track) {
    const { samples, rate, throws } = track;
    const smooth = (a: number[]) => steady(a, rate, 0.35);
    this.disc = { x: smooth(samples.map((s) => s.disc.x)), z: smooth(samples.map((s) => s.disc.y)) };
    const receivers = samples.map((s, k) => {
      const next = throws.find((h) => k / rate < h.arrive) ?? throws[throws.length - 1];
      // Nobody throws in this play: look a little ahead of the disc.
      return next ? s.bodies[next.to].pos : { x: s.disc.x + 15, y: s.disc.y };
    });
    this.receiver = { x: smooth(receivers.map((p) => p.x)), z: smooth(receivers.map((p) => p.y)) };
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
      };
    }
    const focus = this.focus(t);
    if (name === 'sideline') {
      const away = (17 + apart * 0.5) * back;
      return { position: new V(focus.x - 4, 5 + away * 0.45, focus.z * 0.35 + 13 + away), target: new V(focus.x, 0.8, focus.z * 0.35 + 10) };
    }
    // Free opens from behind the play and off to the home side, looking up the field,
    // stepping back until all the players are in the picture.
    const from = (away: number): Shot => ({
      position: new V(focus.x - away * 0.85, 3 + away * 0.42, focus.z + away * 0.62),
      target: focus,
    });
    const players = Object.values(this.track.samples[this.index(t)].bodies).map((b) => b.pos);
    let away = 13 + apart * 0.45;
    while (away < 80 && players.some((p) => howFarOut(from(away), aspect, p) > 0.93)) away += 1;
    return from(away);
  }
}
