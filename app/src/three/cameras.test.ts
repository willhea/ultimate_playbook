import { describe, expect, it } from 'vitest';
import { buildExamplePlays } from '../plays';
import { Cameras, howFarOut, type CameraName } from './cameras';
import { buildTrack, sampleAt } from './track';

const names: CameraName[] = ['free', 'behind', 'sideline'];

describe('the cameras', () => {
  const plays = buildExamplePlays().map(buildTrack);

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

  it('move smoothly: the middle of the action never jumps', () => {
    for (const track of plays) {
      const cameras = new Cameras(track);
      for (let t = 0; t < track.duration; t += 0.1) expect(cameras.focus(t + 0.1).distanceTo(cameras.focus(t))).toBeLessThan(3);
    }
  });
});
