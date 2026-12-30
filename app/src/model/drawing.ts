/**
 * Drawing on a play to show what should change: a run, a throw, or a line drawn with the pen,
 * made on the board at one moment of the play. A drawing is kept in yards, so it can be put
 * into words with real distances and angles, for a person or for Claude to change the play from.
 */
import type { Play, Vec } from './types';
import { frameTimes, locate, type PlayView } from './engine';
import { stepLabel } from './edit';
import { add, angleDiff, angleTo, clamp, dist, scale, sub } from './geometry';

export type Tool = 'run' | 'throw' | 'pen';
export const TOOLS: Tool[] = ['run', 'throw', 'pen'];

/** The highest point of a throw: how far along it (0–1), and how high in yards. */
export interface Peak {
  along: number;
  height: number;
}

/** A moment as the step and how far through it (0–1), so it stays on its step when the play's timing changes. */
export interface Moment {
  step: number;
  part: number;
}

/** A line, and the moment of the play it was drawn on. */
export interface Mark extends Moment {
  tool: Tool;
  points: Vec[];
  /** Whose run it is, when it starts at a player. */
  who?: string;
  /** Throws only, and only when it was set in the side view. */
  peak?: Peak;
  note?: string;
}

/** A line that starts this close to a player (or the disc, for a throw) starts from them. Yards. */
const SNAP = 3;
/** Shorter than this is a tap, not a line. Yards. */
const SHORTEST = 1;
/** How far a drawn point can be off the line through its neighbours before it's kept: about a finger's wobble. Yards. */
const WOBBLE = 0.25;
/** A run that turns this sharply (degrees) within a couple of yards is a plant; anything gentler is a curve. */
const PLANT = 45;
const PLANT_REACH = 2;
/** A line this far off straight (yards) is worth calling curved. */
const CURVED = 0.7;

/** The most lines a drawing can hold. */
export const MAX_MARKS = 50;
/** The most points and yards one line can have: far more than a play needs, and quick to work through. */
const MAX_POINTS = 400;
const MAX_LENGTH = 1000;

const length = (points: Vec[]) => points.slice(1).reduce((sum, p, i) => sum + dist(points[i], p), 0);

/**
 * How far p is from the line between a and b, with a sign: positive is to the right for someone facing along it.
 * Past either end it's the distance to that end, so a cut straight out and back isn't lost.
 */
function offLine(p: Vec, a: Vec, b: Vec): number {
  const len = dist(a, b);
  if (len < 1e-6) return dist(p, a);
  const [way, to] = [sub(b, a), sub(p, a)];
  const across = (way.x * to.y - way.y * to.x) / len;
  const along = (way.x * to.x + way.y * to.y) / len;
  if (along >= 0 && along <= len) return across;
  return (across < 0 ? -1 : 1) * dist(p, along < 0 ? a : b);
}

/** The point furthest off the straight line between the ends. */
function widest(points: Vec[]): { index: number; off: number } {
  let best = { index: 0, off: 0 };
  points.forEach((p, index) => {
    const off = offLine(p, points[0], points[points.length - 1]);
    if (Math.abs(off) > Math.abs(best.off)) best = { index, off };
  });
  return best;
}

/** Drop the points that don't change the shape of the line. */
export function simplify(points: Vec[]): Vec[] {
  if (points.length < 3) return points;
  const { index, off } = widest(points);
  if (Math.abs(off) <= WOBBLE) return [points[0], points[points.length - 1]];
  return [...simplify(points.slice(0, index + 1)), ...simplify(points.slice(index)).slice(1)];
}

/** As much of a line as a drawing can hold. Used when drawing and when opening a link, so what's drawn is what arrives. */
function fit(points: Vec[]): Vec[] {
  let left = MAX_LENGTH;
  const end = points.findIndex((p, i) => i >= MAX_POINTS || (i > 0 && (left -= dist(points[i - 1], p)) < 0));
  return end < 0 ? points : points.slice(0, end);
}

/** The same line with a point about every half yard. */
function evenly(points: Vec[]): Vec[] {
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const n = Math.max(1, Math.round(dist(a, b) / 0.5));
    for (let k = 1; k <= n; k++) out.push(add(a, scale(sub(b, a), k / n)));
  }
  return out;
}

/** Split a run where the player plants. Each leg shares its first point with the end of the one before. */
export function legs(points: Vec[]): Vec[][] {
  const line = evenly(points);
  const reach = PLANT_REACH * 2;
  const turn = line.map((p, i) => {
    if (i < 2 || i > line.length - 3) return 0;
    const [before, after] = [line[Math.max(0, i - reach)], line[Math.min(line.length - 1, i + reach)]];
    // Near a turn straight back, these can be all but the same spot, which says nothing about direction.
    if (dist(before, p) < 0.25 || dist(p, after) < 0.25) return 0;
    return Math.abs(angleDiff(angleTo(before, p), angleTo(p, after)));
  });
  const plants: number[] = [];
  for (let i = 0; i < line.length; i++) {
    if (turn[i] < PLANT || turn.slice(Math.max(0, i - reach), i + reach + 1).some((t) => t > turn[i])) continue;
    if (plants.length > 0 && i - plants[plants.length - 1] <= reach) continue;
    // Around a turn straight back, a few points tie: the plant is the furthest out.
    const from = line[Math.max(0, i - reach)];
    let plant = i;
    for (let k = i + 1; turn[k] > turn[i] - 0.01; k++) if (dist(from, line[k]) > dist(from, line[plant])) plant = k;
    plants.push(plant);
  }
  const cuts = [0, ...plants, line.length - 1];
  return cuts.slice(1).map((end, k) => line.slice(cuts[k], end + 1));
}

/** The step a moment belongs to, and how far into it. Stopped at the end of a step, that's the start of the next one. */
export function momentIn(play: Play, time: number): { step: number; into: number } {
  const { index, u } = locate(play, time);
  const last = play.frames.length - 1;
  if (u >= 1 && index < last) return { step: index + 1, into: 0 };
  return { step: index, into: index === 0 ? 0 : u * play.frames[index].duration };
}

/** The same moment, in the form a mark keeps. */
export function momentOf(play: Play, time: number): Moment {
  const { step, into } = momentIn(play, time);
  return { step, part: step === 0 ? 0 : into / play.frames[step].duration };
}

/** When a moment is, in seconds, in the play as it is now. */
export function timeOf(play: Play, { step, part }: Moment): number {
  const at = clamp(step, 0, play.frames.length - 1);
  return at === 0 ? 0 : frameTimes(play)[at - 1] + part * play.frames[at].duration;
}

/** To the centimetre, which nobody can see, to keep links short. Rounded when drawn, so what's drawn is what's sent. */
const cm = ({ x, y }: Vec): Vec => ({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });

/** Turn what was drawn into a mark, or null if it was only a tap. */
export function markFrom(tool: Tool, drawn: Vec[], view: PlayView, moment: Moment): Mark | null {
  if (drawn.length < 2) return null;
  let points = drawn;
  let who: string | undefined;
  if (tool === 'run') {
    const [near] = Object.entries(view.players)
      .map(([id, p]) => ({ id, pos: p.pos, away: dist(p.pos, drawn[0]) }))
      .sort((a, b) => a.away - b.away);
    if (near && near.away <= SNAP) {
      who = near.id;
      // Leave out the first bit, or joining it to the player looks like a turn.
      const clear = drawn.findIndex((p) => dist(p, near.pos) > near.away + 0.5);
      points = [near.pos, ...(clear < 0 ? [] : drawn.slice(clear))];
    }
  } else if (tool === 'throw' && dist(view.disc.pos, drawn[0]) <= SNAP) {
    points = [view.disc.pos, ...drawn.slice(1)];
  }
  points = points.length < 2 ? points : fit(simplify(points).map(cm));
  if (length(points) < SHORTEST) return null;
  return { tool, ...moment, points, ...(who && { who }) };
}

/* ---------- In words ---------- */

const yd = (n: number) => `${Math.round(n)} yd`;
const spot = (p: Vec) => `(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`;

/** Which way a line points: how far off straight ahead or straight back, and toward which side. */
function heading(play: Play, from: Vec, to: Vec): string {
  const ahead = to.x >= from.x;
  const angle = Math.round((Math.atan2(Math.abs(to.y - from.y), Math.abs(to.x - from.x)) * 180) / Math.PI);
  const way = ahead ? 'straight ahead' : 'straight back';
  if (angle < 3) return way;
  const side = sideOf(play, to.y - from.y);
  return angle > 87 ? `straight across to the ${side}` : `${angle}° off ${way}, toward the ${side}`;
}

const sideOf = (play: Play, dy: number) => (dy > 0 === (play.open !== 'top') ? 'open side' : 'break side');

function curve(points: Vec[]): string {
  const { index, off } = widest(points);
  if (Math.abs(off) < CURVED) return '';
  const along = Math.round((length(points.slice(0, index + 1)) / length(points)) * 100);
  return `bending ${Math.abs(off).toFixed(1)} yd to its ${off > 0 ? 'right' : 'left'}, most at ${along}% of the way`;
}

const leg = (play: Play, points: Vec[]) =>
  [`${yd(length(points))}, ${heading(play, points[0], points[points.length - 1])}`, curve(points)].filter(Boolean).join(', ');

/** Where a spot is from the disc, the way plays are described. */
function fromDisc(play: Play, view: PlayView, p: Vec): string {
  const d = sub(p, view.disc.pos);
  const parts = [
    Math.abs(d.x) >= 0.5 && `${yd(Math.abs(d.x))} ${d.x > 0 ? 'ahead of' : 'behind'} the disc`,
    Math.abs(d.y) >= 0.5 && `${yd(Math.abs(d.y))} to its ${sideOf(play, d.y)}`,
  ].filter(Boolean);
  return parts.length ? parts.join(' and ') : 'at the disc';
}

/** Whether p is inside a loop. */
function inside(p: Vec, loop: Vec[]): boolean {
  let hit = false;
  loop.forEach((a, i) => {
    const b = loop[(i + 1) % loop.length];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  });
  return hit;
}

/** What a mark shows, in words, without its note. `view` is the play at the mark's moment. */
export function describeMark(play: Play, mark: Mark, view: PlayView): string {
  const { points } = mark;
  const [start, end] = [points[0], points[points.length - 1]];
  if (mark.tool === 'pen') {
    if (dist(start, end) < length(points) / 4) {
      const around = Object.keys(view.players).filter((id) => inside(view.players[id].pos, points));
      const middle = scale(points.reduce(add), 1 / points.length);
      return `A loop around ${around.length ? around.join(', ') : 'open grass'}, centred near ${spot(middle)}.`;
    }
    return `A line from ${spot(start)} to ${spot(end)}: ${leg(play, points)}.`;
  }
  const ends = `It ends at ${spot(end)}, ${fromDisc(play, view, end)}.`;
  if (mark.tool === 'throw') {
    const peak = mark.peak ? ` Its highest point is ${mark.peak.height.toFixed(1)} yd up, ${Math.round(mark.peak.along * 100)}% of the way.` : '';
    return `A throw from ${spot(start)}: ${leg(play, points)}. ${ends}${peak}`;
  }
  const parts = legs(points).map((l, i, all) => {
    if (i === 0) return leg(play, l);
    const before = all[i - 1];
    const turn = Math.abs(angleDiff(angleTo(before[0], before[before.length - 1]), angleTo(l[0], l[l.length - 1])));
    return `plants at ${spot(l[0])} and turns ${Math.round(turn)}°, then ${leg(play, l)}`;
  });
  return `${mark.who ?? 'Someone'} runs from ${spot(start)}: ${parts.join('; ')}. ${ends}`;
}

/** When a mark was drawn, e.g. "Step 2, 0.6 s in". */
export function whenDrawn(play: Play, mark: Mark): string {
  const { step, into } = momentIn(play, timeOf(play, mark));
  if (step === 0) return 'Setup';
  return `Step ${step}, ${into < 0.05 ? 'as it starts' : `${into.toFixed(1)} s in`}`;
}

/** The whole drawing as a message to paste to someone, with the link that opens it. */
export function drawingMessage(play: Play, marks: Mark[], viewAt: (time: number) => PlayView, link: string): string {
  const lines = marks.map((m, i) => {
    const { step } = momentIn(play, timeOf(play, m));
    const name = step > 0 ? ` (${stepLabel(play, step)})` : '';
    return `${i + 1}. ${whenDrawn(play, m)}${name}: ${describeMark(play, m, viewAt(timeOf(play, m)))}${m.note ? ` Note: ${m.note}` : ''}`;
  });
  return [
    `My drawing on “${play.title || 'Untitled play'}”`,
    ...lines,
    'Spots are in yards: along the field toward the end zone being attacked (0 to 110), then across it from the away sideline (0 to 40).',
    link,
  ].join('\n');
}

/* ---------- In a link ---------- */

const LIMITS = { note: 500, coordinate: 200, height: 20 };

/** Rebuild a drawing from outside the app, keeping only well-formed marks that fit the play. Links aren't trusted. */
export function readDrawing(raw: unknown, play: Play): Mark[] {
  if (!Array.isArray(raw)) return [];
  const last = play.frames.length - 1;
  const number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const marks: Mark[] = [];
  for (const item of raw.slice(0, MAX_MARKS) as unknown[]) {
    if (typeof item !== 'object' || item === null) continue;
    const m = item as Record<string, unknown>;
    const tool = TOOLS.find((t) => t === m.tool);
    if (!tool || !number(m.step) || !Number.isInteger(m.step) || !number(m.part) || !Array.isArray(m.points)) continue;
    const spots = (m.points as unknown[]).slice(0, MAX_POINTS).flatMap((p) => {
      const { x, y } = (p ?? {}) as Record<string, unknown>;
      return number(x) && number(y) && Math.max(Math.abs(x), Math.abs(y)) <= LIMITS.coordinate ? [{ x, y }] : [];
    });
    const points = fit(spots);
    if (points.length < 2 || length(points) < SHORTEST / 2) continue;
    const mark: Mark = { tool, step: clamp(m.step, 0, last), part: clamp(m.part, 0, 1), points };
    if (tool === 'run' && play.players.some((p) => p.id === m.who)) mark.who = m.who as string;
    const peak = (m.peak ?? {}) as Record<string, unknown>;
    if (tool === 'throw' && number(peak.along) && number(peak.height)) {
      mark.peak = { along: clamp(peak.along, 0, 1), height: clamp(peak.height, 0, LIMITS.height) };
    }
    if (typeof m.note === 'string' && m.note) mark.note = m.note.slice(0, LIMITS.note);
    marks.push(mark);
  }
  return marks;
}
