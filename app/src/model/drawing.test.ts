import { describe, expect, it } from 'vitest';
import { describeMark, drawingMessage, legs, markFrom, momentIn, momentOf, readDrawing, MAX_MARKS, simplify, timeOf, whenDrawn, type Mark } from './drawing';
import { evaluate, frameTimes } from './engine';
import { flipForce } from './edit';
import { dist } from './geometry';
import type { Vec } from './types';
import { decodeDrawing, drawingLink, parseHash } from './share';
import { createDemoPlay } from '../plays';

const play = createDemoPlay();
const start = evaluate(play, 0);
const o7 = start.players.O7.pos;
const AT_START = { step: 1, part: 0 };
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
  const mark = markFrom('run', stroke(near(o7, 0.5, 1), plant, catchIt), start, AT_START)!;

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
    const curved = markFrom('run', arc, start, AT_START)!;
    expect(legs(curved.points)).toHaveLength(1);
    expect(describeMark(play, curved, start)).toMatch(/bending 2\.\d yd to its left/);
  });

  it('keeps a cut that comes straight back along its own line', () => {
    const outAndBack = (back: number) => legs(markFrom('run', stroke(o7, near(o7, 8, 0), near(o7, back, 0)), start, AT_START)!.points);
    // Part of the way back, and all of it, which ends where it started but isn't a tap.
    for (const back of [2, 0.3]) {
      const [out, home, ...more] = outAndBack(back);
      expect(more).toHaveLength(0);
      expect(dist(out[0], out.at(-1)!)).toBeCloseTo(8, 0);
      expect(dist(home[0], home.at(-1)!)).toBeCloseTo(8 - back, 0);
    }
  });

  it('puts the plant at the furthest spot when the way back is short', () => {
    const [out, home] = legs([o7, near(o7, 8, 0), near(o7, 7, 0)]);
    expect(dist(out[0], out.at(-1)!)).toBeCloseTo(8);
    expect(dist(home[0], home.at(-1)!)).toBeCloseTo(1);
  });

  it('ignores a tap', () => {
    expect(markFrom('run', [o7, near(o7, 0.3, 0)], start, AT_START)).toBeNull();
    expect(markFrom('pen', [o7], start, AT_START)).toBeNull();
  });
});

it('a throw starts at the disc, and says how it bends and how high it goes', () => {
  const from = start.disc.pos;
  const drawn = Array.from({ length: 60 }, (_, k) => near(from, (k / 59) * 30, 4 * Math.sin((k / 59) * Math.PI)));
  const mark = { ...markFrom('throw', [near(from, -1, 0.5), ...drawn.slice(4)], start, AT_START)!, peak: { along: 0.6, height: 4 } };
  expect(dist(mark.points[0], from)).toBeLessThan(0.01);
  const words = describeMark(play, mark, start);
  expect(words).toMatch(/3[01] yd, straight ahead, bending 4\.0 yd to its right, most at (49|50|51)% of the way/);
  expect(words).toContain('30 yd ahead of the disc');
  expect(words).toContain('highest point is 4.0 yd up, 60% of the way');
});

it('a loop drawn with the pen says who is inside it', () => {
  const loop = Array.from({ length: 30 }, (_, k) => near(o7, 1.2 * Math.cos((k / 29) * 2 * Math.PI), 1.2 * Math.sin((k / 29) * 2 * Math.PI)));
  expect(describeMark(play, markFrom('pen', loop, start, AT_START)!, start)).toMatch(/^A loop around O7, centred near/);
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
  expect(whenDrawn(play, { tool: 'pen', ...momentOf(play, times[1]), points: [] })).toBe('Step 2, as it starts');
});

describe('sending a drawing', () => {
  const sendAndOpen = async (sent: Mark[], on = play) => {
    const route = parseHash(new URL(await drawingLink('https://example.com/', play, sent, 'a-play')).hash);
    return decodeDrawing((route as { draw: string }).draw, on);
  };
  const marks: Mark[] = [
    { tool: 'run', ...AT_START, points: [o7, near(o7, 0, 8)], who: 'O7', note: 'Shorter & sharper' },
    { tool: 'throw', step: 1, part: 0.9, points: [start.disc.pos, near(start.disc.pos, 20, 5)], peak: { along: 0.5, height: 3 } },
  ];

  it('the link opens the same drawing', async () => {
    const route = parseHash(new URL(await drawingLink('https://example.com/', play, marks, 'a-play')).hash);
    expect(route).toMatchObject({ kind: 'playbook', slug: 'a-play' });
    const back = await decodeDrawing((route as { draw: string }).draw, play);
    expect(back).toEqual(marks);
    await expect(decodeDrawing('broken', play)).rejects.toThrow(/cut off/);
  });

  it('a line stays on the step it was drawn on, however near the end of it, and if the timing changes later', async () => {
    const times = frameTimes(play);
    const slower = { ...play, frames: play.frames.map((f) => ({ ...f, duration: f.duration * 1.5 })) };
    for (const time of [0, times[1] - 0.00002, times[1], times[1] + 0.5, times.at(-1)!]) {
      const mark = { ...marks[0], ...momentOf(play, time) };
      const [sent] = await sendAndOpen([mark], slower);
      expect(timeOf(play, mark)).toBeCloseTo(time);
      expect(momentIn(play, timeOf(play, mark)).step).toBe(momentIn(play, time).step);
      expect(momentIn(slower, timeOf(slower, sent)).step).toBe(momentIn(play, time).step);
    }
  });

  it('what is drawn is what arrives: a long scribble is cut while drawing, not on the way', async () => {
    const scribble = Array.from({ length: 3000 }, (_, k) => ({ x: 20 + (k % 60), y: k % 2 ? 5 : 35 }));
    const mark = markFrom('pen', scribble, start, AT_START)!;
    // This one is just under the limit until its spots are rounded.
    const close = markFrom('pen', Array.from({ length: 22 }, (_, k) => ({ x: k % 2 ? 67.622 : 20.004, y: 10 + k * 0.3 })), start, AT_START)!;
    expect(await sendAndOpen([mark, close])).toEqual([mark, close]);
  });

  it('says so when a drawing is too long for a link, instead of making one that will not open', async () => {
    let seed = 1;
    const letters = () => String.fromCharCode(0x4e00 + ((seed = (seed * 48271) % 2147483647) % 20000));
    const long = Array.from({ length: MAX_MARKS }, () => ({ ...marks[0], note: Array.from({ length: 500 }, letters).join('') }));
    await expect(drawingLink('https://example.com/', play, long, 'a-play')).rejects.toThrow(/too long/);
    // The same when it's the play that's too long.
    const wordy = { ...play, frames: Array.from({ length: 100 }, (_, i) => ({ ...play.frames[Math.min(i, 1)], id: `f${i}`, notes: 'a'.repeat(5000) })) };
    await expect(drawingLink('https://example.com/', wordy, marks)).rejects.toThrow(/too long/);
  });

  it('the message has every mark in words, the notes and the link', () => {
    const text = drawingMessage(play, marks, (t) => evaluate(play, t), 'https://example.com/#x');
    expect(text).toContain(play.title);
    expect(text).toMatch(/\n1\. Step 1, as it starts \(.+\): O7 runs .+ Note: Shorter & sharper\n2\. /);
    expect(text.endsWith('https://example.com/#x')).toBe(true);
  });

  it('keeps only marks that make sense, since anyone can make a link', () => {
    const good = { tool: 'run', step: 1, part: 0, points: [{ x: 1, y: 1 }, { x: 9, y: 9 }] };
        const bad = [null, 7, {}, { ...good, tool: 'eval' }, { ...good, step: 'x' }, { ...good, step: 0.5 }, { ...good, points: [null, { x: 1 }] }, { ...good, points: [{ x: 1e9, y: 0 }, { x: 1, y: 1 }] }];
    expect(readDrawing([...bad, good], play)).toEqual([good]);
    expect(readDrawing('nope', play)).toEqual([]);
    const [odd] = readDrawing([{ ...good, tool: 'throw', step: 1e9, part: 1e9, who: 'O7', peak: { along: 9, height: -4 }, note: 'n'.repeat(9999) }], play);
    expect(timeOf(play, odd)).toBe(frameTimes(play).at(-1));
    expect(odd.who).toBeUndefined();
    expect(odd.peak).toEqual({ along: 1, height: 0 });
    expect(odd.note).toHaveLength(500);
    expect(readDrawing(Array(500).fill(good), play)).toHaveLength(MAX_MARKS);
    // Back and forth across the world: short to send, but endless to measure half a yard at a time.
    const [huge] = readDrawing([{ ...good, points: Array.from({ length: 400 }, (_, k) => (k % 2 ? { x: 200, y: 200 } : { x: -200, y: -200 })) }], play);
    expect(huge.points.slice(1).reduce((sum, p, i) => sum + dist(huge.points[i], p), 0)).toBeLessThan(2000);
  });
});
