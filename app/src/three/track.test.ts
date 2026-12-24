import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { evaluate } from '../model/engine';
import { flipForce } from '../model/edit';
import { buildExamplePlays, createDemoPlay } from '../plays';
import { anyPlay } from '../test/arbitraries';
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

  it('copes with any play the app accepts', () => {
    fc.assert(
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
