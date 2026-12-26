import { describe, expect, it } from 'vitest';
import { describeMark, drawingMessage, legs, markFrom, momentIn, readDrawing, simplify, whenDrawn, type Mark } from './drawing';
import { evaluate, frameTimes } from './engine';
import { flipForce } from './edit';
import { dist } from './geometry';
import type { Vec } from './types';
import { decodeDrawing, drawingLink, parseHash } from './share';
import { createDemoPlay } from '../plays';

const play = createDemoPlay();
const start = evaluate(play, 0);
const o7 = start.players.O7.pos;
/** Points along straight lines between the corners, as a finger leaves them: a few to the yard, with a wobble. */
const stroke = (...corners: Vec[]): Vec[] =>
  corners.slice(1).flatMap((b, i) => {
    const a = corners[i];
    const n = Math.ceil(dist(a, b) * 3);
    return Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n + (k % 2 ? 0.08 : -0.08), y: a.y + ((b.y - a.y) * k) / n }));
  });
const near = (p: Vec, dx: number, dy: number) => ({ x: p.x + dx, y: p.y + dy });

describe('drawing a run', () => {
  const plant = near(o7, 2, 9);
  const catchIt = near(plant, -12, 4);
  const mark = markFrom('run', stroke(near(o7, 0.5, 1), plant, catchIt), start, 0)!;

  it('starts from the player nearest to where it was started', () => {
    expect(mark.who).toBe('O7');
    expect(mark.points[0]).toEqual(o7);
  });

  it('is split where the player plants, and measured in yards and degrees', () => {
    expect(legs(mark.points)).toHaveLength(2);
    const words = describeMark(play, mark, start);
    expect(words).toMatch(/^O7 runs from \(\d+\.\d, \d+\.\d\): 9 yd, 7\d° off straight ahead, toward the open side; plants at/);
    expect(words).toMatch(/turns 8[0-9]°|turns 9[0-9]°/);
    expect(words).toMatch(/then 1[23] yd, (1[6-9]|20)° off straight back, toward the open side/);
  });

  it('names the sides for the force the play has', () => {
    const flipped = flipForce(play);
    expect(describeMark(flipped, mark, evaluate(flipped, 0))).toContain('toward the break side; plants');
  });

  it('calls a wide turn a curve, not a plant', () => {
    const arc = Array.from({ length: 40 }, (_, k) => ({ x: o7.x + 10 * Math.sin((k / 39) * 1.5), y: o7.y + 10 - 10 * Math.cos((k / 39) * 1.5) }));
    const curved = markFrom('run', arc, start, 0)!;
    expect(legs(curved.points)).toHaveLength(1);
    expect(describeMark(play, curved, start)).toMatch(/bending 2\.\d yd to its left/);
  });

  it('ignores a tap', () => {
    expect(markFrom('run', [o7, near(o7, 0.3, 0)], start, 0)).toBeNull();
    expect(markFrom('pen', [o7], start, 0)).toBeNull();
  });
});

it('a throw starts at the disc, and says how it bends and how high it goes', () => {
  const from = start.disc.pos;
  const drawn = Array.from({ length: 60 }, (_, k) => near(from, (k / 59) * 30, 4 * Math.sin((k / 59) * Math.PI)));
  const mark = { ...markFrom('throw', [near(from, -1, 0.5), ...drawn.slice(4)], start, 0)!, peak: { along: 0.6, height: 4 } };
  expect(mark.points[0]).toEqual(from);
  const words = describeMark(play, mark, start);
  expect(words).toMatch(/3[01] yd, straight ahead, bending 4\.0 yd to its right, most at (49|50|51)% of the way/);
  expect(words).toContain('30 yd ahead of the disc');
  expect(words).toContain('highest point is 4.0 yd up, 60% of the way');
});

it('a loop drawn with the pen says who is inside it', () => {
  const loop = Array.from({ length: 30 }, (_, k) => near(o7, 1.2 * Math.cos((k / 29) * 2 * Math.PI), 1.2 * Math.sin((k / 29) * 2 * Math.PI)));
  expect(describeMark(play, markFrom('pen', loop, start, 0)!, start)).toMatch(/^A loop around O7, centred near/);
});

it('simplifying keeps the corners and drops the wobble', () => {
  const [a, b, c] = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
  const kept = simplify(stroke(a, b, c));
  expect(kept.length).toBeLessThanOrEqual(5);
  expect(Math.min(...kept.map((p) => dist(p, b)))).toBeLessThan(0.3);
});

it('a moment at the end of a step belongs to the next step, which is the one being corrected', () => {
  const times = frameTimes(play);
  const last = times.length - 1;
  expect(momentIn(play, 0)).toEqual({ step: 1, into: 0 });
  expect(momentIn(play, times[1])).toEqual({ step: 2, into: 0 });
  const mid = momentIn(play, times[1] + 0.5);
  expect(mid.step).toBe(2);
  expect(mid.into).toBeCloseTo(0.5);
  expect(momentIn(play, times[last]).step).toBe(last);
  expect(whenDrawn(play, { tool: 'pen', time: times[1], points: [] })).toBe('Step 2, as it starts');
});

describe('sending a drawing', () => {
  const marks: Mark[] = [
    { tool: 'run', time: 0, points: [o7, near(o7, 0, 8)], who: 'O7', note: 'Shorter & sharper' },
    { tool: 'throw', time: 1, points: [start.disc.pos, near(start.disc.pos, 20, 5)], peak: { along: 0.5, height: 3 } },
  ];

  it('the link opens the same drawing', async () => {
    const route = parseHash(new URL(await drawingLink('https://example.com/', play, marks, 'a-play')).hash);
    expect(route).toMatchObject({ kind: 'playbook', slug: 'a-play' });
    const back = await decodeDrawing((route as { draw: string }).draw, play);
    expect(back.map((m) => ({ ...m, points: m.points.length }))).toEqual(marks.map((m) => ({ ...m, points: m.points.length })));
    back.forEach((m, i) => m.points.forEach((p, k) => expect(dist(p, marks[i].points[k])).toBeLessThan(0.01)));
    await expect(decodeDrawing('broken', play)).rejects.toThrow(/cut off/);
  });

  it('the message has every mark in words, the notes and the link', () => {
    const text = drawingMessage(play, marks, (t) => evaluate(play, t), 'https://example.com/#x');
    expect(text).toContain(play.title);
    expect(text).toMatch(/\n1\. Step 1, as it starts \(.+\): O7 runs .+ Note: Shorter & sharper\n2\. /);
    expect(text.endsWith('https://example.com/#x')).toBe(true);
  });

  it('keeps only marks that make sense, since anyone can make a link', () => {
    const good = { tool: 'run', time: 0, points: [{ x: 1, y: 1 }, { x: 9, y: 9 }] };
    const bad = [null, 7, {}, { ...good, tool: 'eval' }, { ...good, time: 'x' }, { ...good, points: [null, { x: 1 }] }, { ...good, points: [{ x: 1e9, y: 0 }, { x: 1, y: 1 }] }];
    expect(readDrawing([...bad, good], play)).toEqual([good]);
    expect(readDrawing('nope', play)).toEqual([]);
    const [odd] = readDrawing([{ ...good, tool: 'throw', time: 1e9, who: 'O7', peak: { along: 9, height: -4 }, note: 'n'.repeat(9999) }], play);
    expect(odd.time).toBe(frameTimes(play).at(-1));
    expect(odd.who).toBeUndefined();
    expect(odd.peak).toEqual({ along: 1, height: 0 });
    expect(odd.note).toHaveLength(500);
    expect(readDrawing(Array(500).fill(good), play)).toHaveLength(50);
  });
});
