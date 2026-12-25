import { describe, expect, it } from 'vitest';
import { buildExamplePlays } from '../plays';
import { AFTER_CATCH, Cameras, howFarOut, type CameraName } from './cameras';
import { buildTrack, sampleAt } from './track';

const names: CameraName[] = ['free', 'behind', 'sideline', 'cutter'];

describe('the cameras', () => {
  const plays = buildExamplePlays().map((p) => buildTrack(p));

  it.each([
    ['a computer', 16 / 9],
    ['a phone held upright', 0.95],
  ])('keep the thrower and the receiver in the picture on %s', (_, aspect) => {
    for (const track of plays) {
      const cameras = new Cameras(track);
      for (const name of names) {
        for (const h of track.throws) {
          const shot = cameras.shot(name, h.release, aspect);
          const { bodies } = sampleAt(track, h.release);
          for (const id of [h.from, h.to]) {
            expect(howFarOut(shot, aspect, bodies[id].pos), `${track.play.title}: ${id} from ${name}`).toBeLessThan(1);
          }
        }
      }
    }
  });

  it.each([
    ['a computer', 2.1],
    ['a phone held upright', 1.37],
    ['a phone held sideways', 1.56],
  ])('show all 14 players when the free view opens on %s', (_, aspect) => {
    for (const track of plays) {
      const shot = new Cameras(track).shot('free', 0, aspect);
      for (const [id, { pos }] of Object.entries(sampleAt(track, 0).bodies)) {
        expect(howFarOut(shot, aspect, pos), `${track.play.title}: ${id}`).toBeLessThan(1);
      }
    }
  });

  it.each([
    ['a computer', 2.1],
    ['a phone held upright', 1.37],
  ])('the thrower sees the cutter, and the mark when throwing downfield, on %s', (_, aspect) => {
    for (const track of plays) {
      for (const h of track.throws) {
        const t = h.release - 0.3;
        const shot = new Cameras(track).shot('eyes', t, aspect);
        const { bodies } = sampleAt(track, t);
        expect(howFarOut(shot, aspect, bodies[h.to].pos), `${track.play.title}: ${h.to}`).toBeLessThan(0.95);
        const mark = Object.values(bodies).find((b) => b.marking > 0.9);
        const me = bodies[h.from].pos;
        const angle = (p: { x: number; y: number }) => Math.atan2(p.y - me.y, p.x - me.x);
        if (mark && Math.abs(angle(mark.pos) - angle(bodies[h.to].pos)) < 1.25) {
          expect(howFarOut(shot, aspect, mark.pos), `${track.play.title}: the mark on ${h.from}`).toBeLessThan(1);
        }
      }
    }
  });

  it('move smoothly: the middle of the action never jumps', () => {
    for (const track of plays) {
      const cameras = new Cameras(track);
      for (let t = 0; t < track.duration; t += 0.1) {
        expect(cameras.focus(t + 0.1).distanceTo(cameras.focus(t))).toBeLessThan(3);
        for (const name of ['eyes', 'cutter'] as const) {
          const [a, b] = [cameras.shot(name, t, 1.6), cameras.shot(name, t + 0.1, 1.6)];
          // These cut to the next player at the catch, or just after it.
          const cut = name === 'eyes' ? 0 : AFTER_CATCH;
          if (track.throws.some((h) => h.arrive + cut >= t - 0.05 && h.arrive + cut <= t + 0.15)) continue;
          const aim = (s: typeof a) => s.target.clone().sub(s.position).setY(0);
          expect(aim(a).angleTo(aim(b)), `${track.play.title}: ${name} turns too fast at ${t.toFixed(1)} s`).toBeLessThan(0.6);
        }
      }
    }
  });
});
