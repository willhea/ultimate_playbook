import { expect, it } from 'vitest';
import type { Frame, Play } from '../src/model/types';
import { leadOnThePlant, PACE_SPEED, releaseForSpeed, shapeThrow, THROW_KINDS, THROW_PACES, THROW_SHAPES, type ThrowShaping } from '../src/model/throws';
import { ask } from './rust';
import { difference, onEveryPlay } from './same';

/** What setting up a throw can change. */
const changed = (play: Play) =>
  play.frames.map(({ duration, release, throwCurve, throwKind, positions, curves }) => ({ duration, release, throwCurve, throwKind, positions, curves }));

/** What an engine says: the changed frames, or why it can't be done. */
function outcome(work: () => unknown): unknown {
  try {
    return work();
  } catch (e) {
    return (e as Error).message;
  }
}

const throwSteps = (play: Play) => play.frames.flatMap((f: Frame, i) => (i > 0 && f.discHolder !== play.frames[i - 1].discHolder ? [i] : []));

it('every kind, shape and pace of throw is set up the same way', () => {
  const seen = { done: 0, refused: 0 };
  let n = 0;
  onEveryPlay((play) => {
    for (const step of throwSteps(play)) {
      // Take turns, so every kind meets every shape and pace over the run.
      n++;
      const pace = THROW_PACES[n % 4];
      const words: ThrowShaping = {
        kind: [undefined, ...THROW_KINDS][n % 5],
        shape: [undefined, ...THROW_SHAPES][(n >> 2) % 6],
        bend: n % 7 === 0 ? { x: 2, y: -3 } : undefined,
      };
      const ways = [
        ['asWritten', () => shapeThrow(play, step, words)],
        [{ forPace: pace }, () => releaseForSpeed(play, step, PACE_SPEED[pace], words)],
        [{ onThePlant: pace }, () => leadOnThePlant(play, step, PACE_SPEED[pace], words)],
      ] as const;
      for (const [when, typescript] of ways) {
        const ours = outcome(() => changed(typescript()));
        const theirs = outcome(() => ask({ op: 'throw', play, step, when, words }));
        if (typeof ours === 'string') seen.refused++;
        else seen.done++;
        const wrong = difference(ours, theirs, `step ${step} ${JSON.stringify(when)}`);
        if (wrong) return wrong;
      }
    }
    return null;
  }, 150);
  expect(seen.done).toBeGreaterThan(100);
  expect(seen.refused).toBeGreaterThan(10);
});
