import { describe, expect, it } from 'vitest';
import { dist } from './geometry';
import { flightHeight, flightProgress, overheadRoll, overheadTilt, throwBendFromHandle, throwHandle, throwPath, throwPoint, turnAt } from './flight';

const from = { x: 40, y: 20 };
const to = { x: 80, y: 20 };
const bend = { x: 0, y: 8 };

describe('how a disc flies', () => {
  it('starts at the hand and ends at the catch', () => {
    expect(throwPoint(from, to, bend, 0)).toEqual(from);
    expect(dist(throwPoint(from, to, bend, 1), to)).toBeLessThan(1e-9);
  });

  it('does most of its curving late', () => {
    const wide = throwPath(from, to, bend).reduce((a, b) => (b.y > a.y ? b : a));
    expect(wide.x).toBeGreaterThan(62);
    expect(wide.y).toBeCloseTo(24, 1);
    // It comes back faster than it went out.
    const early = Math.abs(throwPoint(from, to, bend, 0.2).y - 20);
    const late = Math.abs(throwPoint(from, to, bend, 0.8).y - 20);
    expect(late).toBeGreaterThan(early);
  });

  it('bends a short throw more evenly than a long one', () => {
    expect(turnAt(from, { x: 55, y: 20 })).toBeCloseTo(0.53, 6);
    expect(turnAt(from, to)).toBeCloseTo(0.6, 6);
  });

  it('leaves fast and slows down, more so the longer it is in the air', () => {
    const first = flightProgress(0.1, 2.5);
    const last = 1 - flightProgress(0.9, 2.5);
    expect(first / last).toBeGreaterThan(1.7);
    expect(flightProgress(0.1, 0.5)).toBeLessThan(first);
    expect(flightProgress(0, 2.5)).toBe(0);
    expect(flightProgress(1, 2.5)).toBeCloseTo(1, 9);
  });

  it('is past halfway along the throw when it is highest', () => {
    const top = Array.from({ length: 99 }, (_, k) => (k + 1) / 100).reduce((a, b) => (flightHeight(b, 3) > flightHeight(a, 3) ? b : a));
    expect(flightHeight(top, 3)).toBeCloseTo(1, 2);
    expect(flightProgress(top, 3)).toBeGreaterThan(0.55);
    expect([flightHeight(0, 3), flightHeight(1, 3)]).toEqual([0, 0]);
  });

  it('turns a hammer over from on edge to upside down, and flies a scoober upside down all the way', () => {
    expect(Math.abs(overheadRoll('hammer', 0) - 90)).toBeLessThan(15);
    for (let v = 0.1; v <= 1; v += 0.1) expect(overheadRoll('hammer', v)).toBeGreaterThan(overheadRoll('hammer', v - 0.1));
    expect(overheadRoll('hammer', 1)).toBeGreaterThan(145);
    for (const v of [0, 0.5, 1]) expect(overheadRoll('scoober', v)).toBeGreaterThan(145);
    expect(overheadRoll('flick', 0.5)).toBe(0);
    // Its top faces the side it bows out to; attacking right, the thrower's left is up (-y).
    expect(overheadTilt(from, to, { x: 0, y: -8 }, 'hammer', 0)!.y).toBeLessThan(0);
    expect(overheadTilt(from, to, bend, 'hammer', 0)!.y).toBeGreaterThan(0);
    expect(overheadTilt(from, to, bend, 'flick', 0.5)).toBeNull();
  });

  it('sends a hammer higher than a flick that hangs as long', () => {
    expect(flightHeight(0.5, 2.1, 'hammer')).toBeGreaterThan(flightHeight(0.5, 2.1, 'flick') + 0.1);
  });

  it('puts the bend handle on the throw, and reads it back', () => {
    expect(throwHandle(from, to, bend)).toEqual(throwPoint(from, to, bend, turnAt(from, to)));
    const again = throwBendFromHandle(from, to, throwHandle(from, to, bend));
    expect(dist(again, bend)).toBeLessThan(1e-9);
  });
});
