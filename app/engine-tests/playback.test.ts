import { expect, it } from 'vitest';
import type { Play } from '../src/model/types';
import { evaluate, frameTimes, releaseAt, catchAt, staticFacing, throwFlight, type PlayView } from '../src/model/engine';
import { forceView, type ForceView } from '../src/model/force';
import { playbook } from '../src/plays';
import { ask, withPlay } from './rust';
import { difference, onEveryPlay } from './same';

/** Every frame time, just either side of each, evenly through the play, and off both ends. */
function moments(play: Play): number[] {
  const times = frameTimes(play);
  const end = times[times.length - 1];
  const around = times.flatMap((t) => [t - 1e-3, t - 1e-10, t, t + 1e-10, t + 1e-3]);
  const spread = Array.from({ length: 41 }, (_, k) => (end * k) / 40);
  return [-1, ...around, ...spread, end + 1];
}

/** The answers that are facings, in degrees, where 359.9999999 and 0.0000001 are the same. */
const FACINGS = /\.facing$|^standing\./;

function same(ours: unknown, theirs: unknown, at: string): string | null {
  return difference(ours, theirs, at, (path) => FACINGS.test(path));
}

function compare(play: Play): string | null {
  return withPlay(play, (handle) => {
    const times = same(frameTimes(play), ask({ op: 'times', handle }), 'times');
    if (times) return times;

    for (const time of moments(play)) {
      const view = evaluate(play, time);
      const theirs = ask<{ view: PlayView; force: ForceView | null }>({ op: 'evaluate', handle, time });
      const wrong = same({ view, force: forceView(play, view) }, theirs, `at ${time}`);
      if (wrong) return wrong;
    }

    const standing = Object.fromEntries(play.players.map((p) => [p.id, play.frames.map((_, k) => staticFacing(play, k, p.id))]));
    const faced = same(standing, ask({ op: 'standing', handle }), 'standing');
    if (faced) return faced;

    const throws = play.frames.map((f, i) => {
      const t = throwFlight(play, i);
      if (!t) return null;
      return { ...t, speed: Number.isFinite(t.speed) ? t.speed : null, catchAt: catchAt(play, i), releaseAt: releaseAt(f) };
    });
    return same(throws, ask({ op: 'throws', handle }), 'throws');
  });
}

it('every moment, facing, throw and force is the same', () => {
  onEveryPlay(compare);
});

it('facings are compared round the circle, and nothing else is', () => {
  expect(same({ facing: 359.9999999 }, { facing: 0.0000001 }, 'view')).toBeNull();
  expect(same({ facing: 359 }, { facing: 1 }, 'view')).not.toBeNull();
  expect(same({ height: 360 }, { height: 0 }, 'view')).not.toBeNull();
});

it('a difference in where the disc is would be noticed', () => {
  const { play } = playbook()[0];
  const nudged = structuredClone(play);
  nudged.frames[0].positions[nudged.frames[0].discHolder].x += 0.001;
  const theirs = withPlay(nudged, (handle) => ask<{ view: PlayView }>({ op: 'evaluate', handle, time: 0 }));
  expect(same(evaluate(play, 0), theirs.view, 'view')).toMatch(/pos/);
});
