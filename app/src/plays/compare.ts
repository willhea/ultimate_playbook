/**
 * Hidden comparison pages: the same cut, side by side, played several ways, so the coach
 * can pick by eye. Opened at the app's address with #compare=<topic> (add
 * &play=<playbook slug> to compare another play):
 * - defense: defender timing (decision #26), each reaction time and chasing speed in COMPARE;
 * - release: when the throw goes up (decision #36), released late as the plays are now,
 *   or a lead pass released on the plant at each pace;
 * - throws: how the disc flies, one example of each kind of throw (decision #42), seen from
 *   above and from the side;
 * - curve: a short flick and a huck with three amounts of curve;
 * - overheads: the hammer and scoober, as first drawn and with their own flight.
 *   The last three are bare throws, so &play= doesn't apply.
 */
import type { Play } from '../model/types';
import { COMPARE, DEFENSE } from '../model/defense';
import { withDefense } from '../model/defenders';
import { catchAt, evaluate, frameTimes, throwFlight } from '../model/engine';
import { dist } from '../model/geometry';
import { createPlay } from '../model/defaults';
import { addStep, setHolder, setThrowCurve, updateFrame } from '../model/edit';
import { CURVE, CURVES, leadOnThePlant, PACE_SPEED, shapeThrow, throwBend, type ThrowPace, type ThrowWords } from '../model/throws';
import { scriptPlay } from './script';
import { underThenDeep } from './vertical';
import { playbook } from './index';

export type Topic = 'defense' | 'release' | 'throws' | 'curve' | 'overheads';
const TOPICS: Topic[] = ['defense', 'release', 'throws', 'curve', 'overheads'];

export interface Variant {
  /** A letter to name it by, in order. Versions that are the same choice share one. */
  key: string;
  /** What's different about this one, in a few words, and the rest of the description. */
  title: string;
  detail: string;
  play: Play;
  /** What came of it, for the line under the field. */
  result: string | null;
  /** True for what the app does now. */
  current: boolean;
}

export interface Comparison {
  topic: Topic;
  eyebrow: string;
  title: string;
  intro: string;
  /** The players to close in on: the thrower, the receiver and their defender. */
  focus: string[];
  variants: Variant[];
}

/** The default cut: a set-up out of the back of the stack, the plant, and the cut in to the catch. D7 chases by themselves, which is what's being compared. */
export function defaultCut(): Play {
  return scriptPlay({
    title: 'Back of the stack: set up, plant, cut under',
    setup: underThenDeep.setup,
    steps: [
      {
        name: 'O7 sets up',
        notes: 'O7 takes about 10 yards out into the open side, away from the stack.',
        duration: 1.6,
        runs: { O7: { from: 'O7', open: 9, ahead: 4 }, D7: { from: 'O7', open: 3.5, ahead: 3.5 } },
      },
      {
        name: 'O7 plants and cuts in',
        notes: 'O7 plants hard and cuts back toward the disc in the open-side lane. O1 hits them with the flick.',
        duration: 3.4,
        runs: { O7: { x: 55, y: 28 } },
        throwTo: 'O7',
        release: 0.45,
      },
    ],
  });
}

/** The page an address asks for, with an optional playbook play; null for any other address. */
export function compareRoute(hash: string): { topic: Topic; slug: string | null } | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const topic = params.get('compare') as Topic | null;
  if (!topic || !TOPICS.includes(topic)) return null;
  return { topic, slug: params.get('play') };
}

/** The play to compare: a playbook play by its slug, or the default cut. */
export function comparePlay(slug: string | null): Play {
  return (slug && playbook().find((e) => e.slug === slug)?.play) || defaultCut();
}

export function reactionLabel(reaction: number): string {
  return `${reaction} s late`;
}

export function paceLabel(pace: number): string {
  return pace >= 1 ? 'chases at full speed' : `chases a step slower (${Math.round(pace * 100)}%)`;
}

/** The first step with a throw, who throws, who catches it, and who guards the receiver. */
function firstThrow(play: Play) {
  const step = play.frames.findIndex((f, i) => i > 0 && f.discHolder !== play.frames[i - 1].discHolder);
  const receiver = step > 0 ? play.frames[step].discHolder : null;
  const defender = receiver ? (play.players.find((p) => p.team === 'D' && p.guards === receiver)?.id ?? null) : null;
  const thrower = step > 0 ? play.frames[step - 1].discHolder : play.frames[0].discHolder;
  return { step, thrower, receiver, defender };
}

/** How far the receiver's defender is from them at the catch. */
function gapAtCatch(play: Play, step: number, receiver: string, defender: string): number | null {
  if (!play.frames[step].positions[defender]) return null;
  const view = evaluate(play, frameTimes(play)[step - 1] + catchAt(play, step) * play.frames[step].duration);
  return dist(view.players[defender].pos, view.players[receiver].pos);
}

const letter = (n: number) => String.fromCharCode(65 + n);
const listed = (items: string[]) => items.join(', ').replace(/, ([^,]*)$/, ' or $1');

export function compare(topic: Topic, base: Play): Comparison {
  if (topic === 'throws') return compareThrows();
  if (topic === 'curve') return compareCurve();
  if (topic === 'overheads') return compareOverheads();
  return topic === 'release' ? compareRelease(base) : compareDefense(base);
}

export function compareDefense(base: Play): Comparison {
  const { step, thrower, receiver, defender } = firstThrow(base);
  const gap = (p: Play) => (step > 0 && receiver && defender ? gapAtCatch(p, step, receiver, defender) : null);
  // A defender who reacts at once and can always keep up: the yardstick for ground lost.
  const level = gap(withDefense(base, { reaction: 0, pace: 100 }));

  const variants: Variant[] = [];
  for (const pace of COMPARE.pace) {
    for (const reaction of COMPARE.reaction) {
      const play = withDefense(base, { reaction, pace });
      const g = gap(play);
      const beatenBy = g !== null && level !== null ? Math.max(0, g - level) : null;
      variants.push({
        key: letter(variants.length),
        title: reactionLabel(reaction),
        detail: paceLabel(pace),
        play,
        result: beatenBy === null ? null : beatenBy < 0.25 ? 'Level at the catch' : `Beaten by ${beatenBy.toFixed(1)} yd at the catch`,
        current: reaction === DEFENSE.reaction && pace === DEFENSE.pace,
      });
    }
  }
  const who = receiver && defender ? `${defender} on ${receiver}` : 'the defenders';
  return {
    topic: 'defense',
    eyebrow: 'Defender timing · decision #26',
    title: base.title,
    intro:
      `The same play ${variants.length} ways: defenders reacting ${listed(COMPARE.reaction.map(String))} s after their player starts or plants, ` +
      `and chasing ${listed(COMPARE.pace.map((p) => paceLabel(p).replace('chases ', '')))}. Watch ${who}. ` +
      'How far behind they end up isn’t set: it follows from how late they react and how fast they chase. ' +
      'Pick the one that looks right and say its letter. “Now” marks what the app uses today.',
    focus: [thrower, receiver, defender].filter((id): id is string => !!id),
    variants,
  };
}

/** The paces shown for a lead pass released on the plant. */
export const RELEASE_PACES: ThrowPace[] = ['hard', 'normal', 'floaty'];

export function compareRelease(base: Play): Comparison {
  const { step, thrower, receiver, defender } = firstThrow(base);
  const describe = (play: Play): string | null => {
    const g = throwFlight(play, step);
    if (!g || !receiver) return null;
    const start = play.frames[step - 1].positions[receiver];
    const caught = evaluate(play, frameTimes(play)[step - 1] + g.caught).players[receiver].pos;
    return `In the air ${(g.caught - g.release).toFixed(1)} s at ${g.speed.toFixed(0)} yd/s, caught ${dist(start, caught).toFixed(0)} yd into the cut`;
  };
  const variants: Variant[] = [];
  if (step > 0) {
    variants.push({ key: 'A', title: 'Released late', detail: 'as the plays are now', play: base, result: describe(base), current: true });
    for (const pace of RELEASE_PACES) {
      const play = leadOnThePlant(base, step, PACE_SPEED[pace], { bend: base.frames[step].throwCurve ?? undefined });
      variants.push({ key: letter(variants.length), title: 'On the plant', detail: `a ${pace} lead pass`, play, result: describe(play), current: false });
    }
  }
  const who = receiver ? `${thrower} and ${receiver}` : 'the thrower';
  return {
    topic: 'release',
    eyebrow: 'When the throw goes up · decision #36',
    title: base.title,
    intro:
      `The same throw ${variants.length} ways: released late, as the plays are now, or released on the plant. ` +
      'On the plant, the thrower lets go as the cutter plants and leads them; the cutter catches it on the run and stops a few steps later, ' +
      `and a harder throw meets them sooner. Watch ${who}${defender ? ` (and ${defender})` : ''}. ` +
      'Say which looks right and its letter. If it’s one released on the plant, that becomes the default for new plays.',
    focus: [thrower, receiver, defender].filter((id): id is string => !!id),
    variants,
  };
}

/** One example of each kind of throw: how far, and how long it's in the air (s), from a simulation of disc flight. */
export const THROWS: { title: string; detail: string; words: ThrowWords; yards: number; hang: number }[] = [
  { title: 'Outside-in flick', detail: 'bows right, comes back left', words: { kind: 'flick', shape: 'oi' }, yards: 17, hang: 1.2 },
  { title: 'Inside-out flick', detail: 'bows left, comes back right', words: { kind: 'flick', shape: 'io' }, yards: 17, hang: 1.2 },
  { title: 'Backhand', detail: 'the mirror of an outside-in flick', words: { kind: 'backhand', shape: 'oi' }, yards: 17, hang: 1.2 },
  { title: 'Flick huck', detail: 'long, curving most at the end', words: { kind: 'flick', shape: 'big' }, yards: 40, hang: 2.8 },
  { title: 'Hammer', detail: 'on edge, turns over on the way', words: { kind: 'hammer', shape: 'oi' }, yards: 27, hang: 2.1 },
  { title: 'Scoober', detail: 'upside down all the way', words: { kind: 'scoober', shape: 'oi' }, yards: 15, hang: 1.7 },
];
/** Every throw goes up this long into its play, so they leave together. */
const WIND_UP = 0.6;

type Curve = keyof typeof CURVES;

/** O1 throws straight downfield to O7, who stands and waits. Nobody else is on the field. */
export function bareThrow(words: ThrowWords, yards: number, hang: number, curve?: Curve): Play {
  let play = createPlay('A throw');
  play = { ...play, stack: undefined, players: play.players.filter((p) => p.id === 'O1' || p.id === 'O7') };
  const { O1 } = play.frames[0].positions;
  play = { ...play, frames: [{ ...play.frames[0], positions: { O1, O7: { x: O1.x + yards, y: O1.y } } }] };
  const duration = WIND_UP + hang;
  play = updateFrame(setHolder(addStep(play, 0), 1, 'O7'), 1, { duration, release: WIND_UP / duration });
  play = shapeThrow(play, 1, words);
  if (!curve) return play;
  const { from, to } = throwFlight(play, 1)!;
  return setThrowCurve(play, 1, throwBend(from, to, words.kind, words.shape, curve));
}

export function compareThrows(): Comparison {
  return {
    topic: 'throws',
    eyebrow: 'How the disc flies · decision #42',
    title: 'Six throws',
    intro:
      'One example of each throw by a right-handed thrower, from above and then from the side. They all leave the hand together. ' +
      'The underside of the disc is yellow. ' +
      'Say the letter of any that looks wrong, and what a real one does. The hammer and scoober are the least certain.',
    focus: ['O1', 'O7'],
    variants: THROWS.map((t, k) => {
      const play = bareThrow(t.words, t.yards, t.hang);
      return { key: letter(k), title: t.title, detail: t.detail, play, result: `${t.yards} yd, ${t.hang} s in the air`, current: false };
    }),
  };
}

const CURVE_WORDS: Record<Curve, string> = { first: 'the first try', more: 'half again as much', most: 'twice as much' };

/** How much a throw curves: a short flick and a huck at each amount. Both throws of one amount share its letter. */
export function compareCurve(): Comparison {
  const [short, , , huck] = THROWS;
  return {
    topic: 'curve',
    eyebrow: 'How much throws curve · decision #42',
    title: 'More curve',
    intro: 'A short outside-in flick and a flick huck, with three amounts of curve. Say the letter of the one that looks right.',
    focus: ['O1', 'O7'],
    variants: (Object.keys(CURVES) as Curve[]).flatMap((curve, k) =>
      [short, huck].map((t) => {
        const share = CURVES[curve][t.words.shape!];
        const result = `Swings ${(share * t.yards).toFixed(1)} yd wide over ${t.yards} yd`;
        return { key: letter(k), title: t.title, detail: CURVE_WORDS[curve], play: bareThrow(t.words, t.yards, t.hang, curve), result, current: curve === CURVE };
      }),
    ),
  };
}

/** The hammer and scoober as they were first drawn, like a backhand, and with their own flight. */
export function compareOverheads(): Comparison {
  const variants = THROWS.slice(4).flatMap((t): Variant[] => {
    const result = `${t.yards} yd, ${t.hang} s in the air`;
    return [
      { key: '', title: t.title, detail: 'before', play: bareThrow({ ...t.words, kind: 'backhand' }, t.yards, t.hang, 'first'), result, current: false },
      { key: '', title: t.title, detail: t.detail, play: bareThrow(t.words, t.yards, t.hang), result, current: true },
    ];
  });
  return {
    topic: 'overheads',
    eyebrow: 'Hammers and scoobers · decision #42',
    title: 'Upside down',
    intro:
      'Before, both flew like a backhand. Now a hammer leaves the hand on edge and turns over on the way, and a scoober is upside down from the start. ' +
      'The underside of the disc is yellow. Say the letter of any that looks wrong, and what a real one does.',
    focus: ['O1', 'O7'],
    variants: variants.map((v, k) => ({ ...v, key: letter(k) })),
  };
}
