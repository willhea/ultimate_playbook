import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { evaluate } from '../model/engine';
import { flipForce } from '../model/edit';
import { buildExamplePlays, createDemoPlay } from '../plays';
import type { ThrowKind } from '../model/types';
import type { ThrowShape } from '../model/throws';
import { bareThrow } from '../test/bareThrow';
import { anyPlay } from '../test/arbitraries';
import { discTilt } from './world';
import { bankFor, buildTrack, sampleAt, stepAt } from './track';

describe('buildTrack', () => {
  it('has everyone and the disc where the board has them', () => {
    for (const play of buildExamplePlays()) {
      const track = buildTrack(play);
      for (let t = 0; t <= track.duration; t += 0.35) {
        const k = Math.round(t * track.rate) / track.rate;
        const board = evaluate(play, Math.min(k, track.duration));
        const s = sampleAt(track, t);
        for (const p of play.players) expect(s.bodies[p.id].pos).toEqual(board.players[p.id].pos);
        expect({ x: s.disc.x, y: s.disc.y }).toEqual(board.disc.pos);
      }
    }
  });

  it('knows each throw: who, and in the air only between the release and the catch', () => {
    const track = buildTrack(createDemoPlay());
    expect(track.throws.map((h) => [h.from, h.to])).toEqual([
      ['O1', 'O7'],
      ['O7', 'O6'],
    ]);
    for (const h of track.throws) {
      expect(sampleAt(track, h.release - 0.05).holder).toBe(h.from);
      expect(sampleAt(track, (h.release + h.arrive) / 2).disc.inFlight).toBe(true);
      expect(sampleAt(track, h.arrive + 0.05).holder).toBe(h.to);
    }
  });

  it('draws a flick when forced home and a backhand when the force is flipped', () => {
    expect(buildTrack(createDemoPlay()).throws[0].kind).toBe('flick');
    expect(buildTrack(flipForce(createDemoPlay())).throws[0].kind).toBe('backhand');
  });

  it('gives a very long play fewer samples, not more memory', () => {
    const play = createDemoPlay();
    const long = { ...play, frames: Array.from({ length: 60 }, (_, i) => ({ ...play.frames[i % 2], id: `f${i}`, duration: i ? 60 : 0 })) };
    expect(buildTrack(long).samples.length).toBeLessThan(9100);
  });

  it('copes with any play the app accepts', async () => {
    await fc.assert(
      fc.property(anyPlay, (play) => {
        for (const s of buildTrack(play).samples) {
          for (const b of Object.values(s.bodies)) expect([b.speed, b.strides, b.facing, b.acceleration.x].every(Number.isFinite)).toBe(true);
          expect([s.disc.x, s.disc.height, s.disc.bank.x, s.disc.bank.y].every(Number.isFinite)).toBe(true);
        }
      }),
      { numRuns: 25 },
    );
  });
});

describe('the tilt of the disc', () => {
  it('is flat for a straight throw, even one that slows down', () => {
    const b = bankFor({ x: 0, y: 0 }, { x: 12, y: 0 }, { x: 20, y: 0 }, 1);
    expect(Math.hypot(b.x, b.y)).toBeCloseTo(0);
  });

  it('tips toward the inside of the curve, more for a sharper one', () => {
    // Bows out to y = 1 and comes back: it curves toward y = 0, so that edge is down.
    const slight = bankFor({ x: 0, y: 0 }, { x: 10, y: 1 }, { x: 20, y: 0 }, 1);
    const sharp = bankFor({ x: 0, y: 0 }, { x: 10, y: 2 }, { x: 20, y: 0 }, 1);
    expect(slight.y).toBeLessThan(-0.1);
    expect(sharp.y).toBeLessThan(slight.y);
    expect(slight.x).toBeCloseTo(0);
  });
});

it('stepAt: the setup only at the very start', () => {
  expect([0, 0.1, 2, 2.1, 9].map((t) => stepAt([0, 2, 5], t))).toEqual([0, 1, 1, 2, 2]);
});

describe('the lean of a flick or a backhand', () => {
  /** Degrees toward the thrower's left (minus is right), at the release, halfway and the catch. */
  const leans = (kind: ThrowKind, shape: ThrowShape, yards: number, hang: number) => {
    const track = buildTrack(bareThrow({ kind, shape }, yards, hang));
    const { release, arrive, dir } = track.throws[0];
    return [0.02, 0.5, 0.98].map((v) => {
      const { bank } = sampleAt(track, release + v * (arrive - release)).disc;
      return ((bank.x * dir.y - bank.y * dir.x) * 180) / Math.PI;
    });
  };

  it('is toward the inside of the curve: left for an outside-in flick, right for an inside-out one or a backhand', () => {
    for (const lean of leans('flick', 'oi', 17, 1.2)) expect(lean).toBeGreaterThan(20);
    for (const lean of leans('flick', 'io', 17, 1.2)) expect(lean).toBeLessThan(-20);
    for (const lean of leans('backhand', 'oi', 17, 1.2)) expect(lean).toBeLessThan(-20);
  });

  it('starts nearly flat on a huck and builds until the catch', () => {
    const [start, middle, end] = leans('flick', 'big', 40, 2.8);
    expect(Math.abs(start)).toBeLessThan(6);
    expect(middle).toBeGreaterThan(15);
    expect(end).toBeGreaterThan(middle);
  });
});

describe('hammers and scoobers', () => {
  /** One throw straight downfield to a teammate. */
  const thrown = (kind: ThrowKind) => buildTrack(bareThrow({ kind, shape: 'oi' }, 20, 1.8));
  /** How high the top of the disc points: 1 is flat, 0 on edge, -1 upside down. */
  const top = (kind: ThrowKind, v: number) => {
    const track = thrown(kind);
    const h = track.throws[0];
    return discTilt(track, h.release + v * (h.arrive - h.release));
  };

  it('a hammer leaves nearly on edge and turns over to come down upside down', () => {
    expect(Math.abs(top('hammer', 0.01).y)).toBeLessThan(0.35);
    const turning = [0.1, 0.3, 0.5, 0.7, 0.9].map((v) => top('hammer', v).y);
    expect([...turning].sort((a, b) => b - a)).toEqual(turning);
    expect(top('hammer', 0.98).y).toBeLessThan(-0.85);
  });

  it('a hammer’s top faces the thrower’s left as it leaves', () => {
    const { dir } = thrown('hammer').throws[0];
    const n = top('hammer', 0.02);
    // Downfield is +x and the thrower's right is +y, so left of `dir` is (dir.y, -dir.x).
    expect(n.x * dir.y - n.z * dir.x).toBeGreaterThan(0.9);
  });

  it('a scoober flies upside down the whole way, and a flick never does', () => {
    for (const v of [0.02, 0.5, 0.98]) {
      expect(top('scoober', v).y).toBeLessThan(-0.85);
      expect(top('flick', v).y).toBeGreaterThan(0.5);
    }
  });

  it('leave from overhead, and are caught where any throw is', () => {
    const height = (kind: ThrowKind, v: number) => {
      const track = thrown(kind);
      const h = track.throws[0];
      return sampleAt(track, h.release + v * (h.arrive - h.release)).disc.height;
    };
    expect(height('hammer', 0)).toBeGreaterThan(2.1);
    expect(height('hammer', 1)).toBeCloseTo(height('flick', 1), 1);
  });
});
