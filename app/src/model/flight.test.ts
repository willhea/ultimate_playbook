// How a disc flies is tested in Rust (engine/src/flight.rs). These check what the app draws from it.
import { expect, it } from 'vitest';
import { dist } from './geometry';
import { throwBendFromHandle, throwHandle, throwMoments, throwPath } from './flight';

const from = { x: 40, y: 20 };
const to = { x: 80, y: 20 };
const bend = { x: 0, y: 8 };

it('draws a throw from the hand to the catch, doing most of its curving late', () => {
  const path = throwPath(from, to, bend);
  expect(path[0]).toEqual(from);
  expect(dist(path[path.length - 1], to)).toBeLessThan(1e-9);
  const wide = path.reduce((a, b) => (b.y > a.y ? b : a));
  expect(wide.x).toBeGreaterThan(62);
  expect(wide.y).toBeCloseTo(24, 1);
});

it('puts the bend handle on the throw, and reads it back', () => {
  expect(throwHandle(from, to, bend).y).toBeCloseTo(24, 6);
  const again = throwBendFromHandle(from, to, throwHandle(from, to, bend));
  expect(dist(again, bend)).toBeLessThan(1e-9);
});

it('shows a throw from the side: up from the hand and down to the catch, a hammer higher than a flick', () => {
  const heights = (kind: 'flick' | 'hammer') => throwMoments(from, to, bend, 2.1, kind).map((m) => m.height);
  const flick = heights('flick');
  expect([flick[0], flick[flick.length - 1]]).toEqual([0, 0]);
  expect(Math.max(...heights('hammer'))).toBeGreaterThan(Math.max(...flick) + 0.1);
});
