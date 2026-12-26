import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildExamplePlays, createDemoPlay } from '../plays';
import { frameTimes } from '../model/engine';
import { bareThrow } from '../test/bareThrow';
import { discPosition, Figure } from './figure';
import { buildTrack, sampleAt, type Track } from './track';

/** Pose one player and read where a body part ended up, in yards on the field. */
function poser(track: Track, id: string) {
  const { number, team } = track.play.players.find((p) => p.id === id)!;
  const figure = new Figure(id, number, team);
  return (t: number, part: string) => {
    const s = sampleAt(track, t);
    figure.pose(s, t, track.throws, discPosition(s, t, track.throws));
    figure.root.updateMatrixWorld(true);
    return { at: figure.root.getObjectByName(`${id}_${part}`)!.getWorldPosition(new THREE.Vector3()), figure };
  };
}

describe('the mannequins', () => {
  it('keep a planted foot planted while they sprint', () => {
    const track = buildTrack(createDemoPlay());
    const pose = poser(track, 'O7');
    // O7's cut in, up to speed (step 3): whenever the left foot is flat on the ground two frames running, it hardly moves.
    let planted = 0;
    let worst = 0;
    const cut = frameTimes(track.play)[2];
    for (let t = cut + 0.6; t < cut + 1.8; t += 1 / 60) {
      const a = pose(t, 'footL').at;
      const b = pose(t + 1 / 60, 'footL').at;
      if (a.y > 0.102 || b.y > 0.102) continue;
      planted++;
      worst = Math.max(worst, Math.hypot(a.x - b.x, a.z - b.z));
    }
    expect(planted).toBeGreaterThan(5);
    expect(worst).toBeLessThan(0.05); // the body covers about 0.1 yd in that time
  });

  it('hold the disc in the right hand, near where the board has it', () => {
    for (const play of buildExamplePlays()) {
      const track = buildTrack(play);
      const holder = play.frames[0].discHolder;
      const { figure } = poser(track, holder)(0, 'handR');
      const { disc } = sampleAt(track, 0);
      expect(figure.grip.distanceTo(new THREE.Vector3(disc.x, disc.height, disc.y))).toBeLessThan(0.35);
    }
  });

  it('let go of every kind of throw where its flight starts', () => {
    for (const kind of ['flick', 'backhand', 'hammer', 'scoober'] as const) {
      const track = buildTrack(bareThrow({ kind, shape: 'oi' }, 20, 1.8));
      const h = track.throws[0];
      const { figure } = poser(track, h.from)(h.release - 1 / track.rate, 'handR');
      const { disc } = sampleAt(track, h.release + 1 / track.rate);
      expect(figure.grip.distanceTo(new THREE.Vector3(disc.x, disc.height, disc.y)), kind).toBeLessThan(0.6); // a few hundredths of a second at throwing speed
    }
  });

  it('put the mark’s arms out wide', () => {
    const track = buildTrack(createDemoPlay());
    const pose = poser(track, 'D1');
    expect(pose(0, 'handL').at.distanceTo(pose(0, 'handR').at)).toBeGreaterThan(1.4);
  });

  it('never break: every part of every player stays a real number and above the ground', () => {
    for (const play of buildExamplePlays()) {
      const track = buildTrack(play);
      for (const p of play.players) {
        const pose = poser(track, p.id);
        for (let t = 0; t <= track.duration; t += 0.23) {
          for (const c of pose(t, 'head').figure.root.children) {
            expect([...c.position.toArray(), ...c.quaternion.toArray()].every(Number.isFinite), `${p.id} ${c.name} at ${t}`).toBe(true);
            expect(c.position.y, `${p.id} ${c.name} at ${t}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});
