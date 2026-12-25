/**
 * What a 3D body needs to know that a dot on a board doesn't: how fast the player is
 * going, how far through a stride they are, when they throw and when they catch. It's
 * all sampled from the animation engine once per play, so 3D shows exactly what the
 * board shows and scrubbing gives the same picture as playing. No drawing here, and this
 * is the only file in the 3D view that calls the engine, so the engine can change underneath.
 */
import { evaluate, frameTimes, throwFlight, totalDuration } from '../model/engine';
import { forceView, holderAt, type ForceView } from '../model/force';
import type { Play, ThrowKind, Vec } from '../model/types';

const HZ = 60;
/** A very long play gets fewer samples per second instead of more memory. */
const MAX_SAMPLES = 9000;
/** The disc is held and caught at about waist height. Yards. */
export const HAND_HEIGHT = 1.12;
/** How high a three-second huck peaks above the hand, in yards. The engine gives 0 to 1. */
export const PEAK = 5;


export interface Body {
  pos: Vec;
  /** Radians, 0 = toward the attacking end zone, growing toward y = 40. */
  facing: number;
  velocity: Vec;
  speed: number;
  acceleration: Vec;
  /** Strides so far (left foot to left foot). Counted by distance, so planted feet don't slide. */
  strides: number;
  /** 0 to 1: how much this player is marking the thrower. */
  marking: number;
}

export interface Throw {
  step: number;
  from: string;
  to: string;
  /** Seconds into the play. */
  release: number;
  arrive: number;
  /** A flick is drawn back on the right, a backhand across the body; a hammer and a scoober go up overhead. */
  kind: ThrowKind;
  /** Unit vector from the thrower toward the catch. */
  dir: Vec;
}

export interface Sample {
  bodies: Record<string, Body>;
  disc: Vec & {
    height: number;
    inFlight: boolean;
    /**
     * Which way the top of the disc is tipped, and how far (radians): a lean toward the inside
     * of its curve, or for a hammer or a scoober all the way over. A half turn is upside down.
     */
    bank: Vec;
  };
  holder: string | null;
  force: ForceView | null;
}

export interface Track {
  play: Play;
  samples: Sample[];
  /** Samples per second. */
  rate: number;
  duration: number;
  /** When each step is reached. */
  times: number[];
  throws: Throw[];
}

/** Yards covered in one full stride (two steps) at a given speed: longer when sprinting. */
export const strideLength = (speed: number) => 1 + 0.38 * speed;

export function buildTrack(play: Play): Track {
  const duration = totalDuration(play);
  const rate = Math.min(HZ, MAX_SAMPLES / Math.max(duration, 1));
  const n = Math.floor(duration * rate) + 2;
  const views = Array.from({ length: n }, (_, k) => evaluate(play, Math.min(k / rate, duration)));
  const times = frameTimes(play);

  const samples: Sample[] = views.map((v) => ({
    bodies: {},
    disc: { x: v.disc.pos.x, y: v.disc.pos.y, height: HAND_HEIGHT + v.disc.height * PEAK, inFlight: v.disc.inFlight, bank: v.disc.tilt ?? { x: 0, y: 0 } },
    holder: holderAt(play, v),
    force: forceView(play, v),
  }));

  const at = (k: number) => Math.min(n - 1, Math.max(0, k));
  // Speeds are measured over about a sixth of a second, so a plant is a push and not a jolt.
  const span = Math.max(1, Math.round(rate / 12));
  for (const { id, number } of play.players) {
    const pos = views.map((v) => v.players[id].pos);
    const slope = (a: Vec[], k: number): Vec => {
      const [i, j] = [at(k - span), at(k + span)];
      const dt = (j - i) / rate || 1;
      return { x: (a[j].x - a[i].x) / dt, y: (a[j].y - a[i].y) / dt };
    };
    const velocity = pos.map((_, k) => slope(pos, k));
    let strides = (number * 0.37) % 1; // so the players aren't all in step
    for (let k = 0; k < n; k++) {
      const speed = Math.hypot(velocity[k].x, velocity[k].y);
      if (k > 0) strides += Math.hypot(pos[k].x - pos[k - 1].x, pos[k].y - pos[k - 1].y) / strideLength(speed);
      const { force } = samples[k];
      samples[k].bodies[id] = {
        pos: pos[k],
        facing: (views[k].players[id].facing * Math.PI) / 180,
        velocity: velocity[k],
        speed,
        acceleration: slope(velocity, k),
        strides,
        marking: force?.mark === id ? force.strength : 0,
      };
    }
  }
  const throws = findThrows(play, times, samples, rate);
  for (const h of throws) {
    const [first, last] = flightOf(h, rate);
    if (isOverhead(h.kind)) {
      for (let k = first; k <= last; k++) {
        // The engine says how it turns over; only where it leaves the hand is added here.
        samples[k].disc.height += OVERHEAD_LIFT * Math.min(1, Math.max(0, (h.arrive - k / rate) / (h.arrive - h.release)));
      }
      continue;
    }
    // Look an eighth of a second each way, over the part of the flight where the curve is steady.
    const reach = Math.max(1, Math.min(Math.round(rate / 8), Math.floor((last - first) / 2)));
    const left = { x: h.dir.y, y: -h.dir.x };
    let most = 0;
    for (let c = first + Math.max(reach, Math.round((last - first) * 0.2)); c <= last - reach; c++) {
      const bank = bankFor(samples[at(c - reach)].disc, samples[at(c)].disc, samples[at(c + reach)].disc, (2 * reach) / rate);
      const lean = Math.hypot(bank.x, bank.y) * Math.sign(bank.x * left.x + bank.y * left.y);
      if (Math.abs(lean) > Math.abs(most)) most = lean;
    }
    for (let k = first; k <= last; k++) {
      const lean = most * leanSoFar(Math.min(1, Math.max(0, (k / rate - h.release) / (h.arrive - h.release))), h.arrive - h.release);
      samples[k].disc.bank = { x: left.x * lean, y: left.y * lean };
    }
  }
  return { play, samples, rate, duration, times, throws };
}

/** The samples in which a throw is in the air, first and last. */
const flightOf = (h: Throw, rate: number): [number, number] => [Math.ceil(h.release * rate), Math.max(Math.ceil(h.release * rate), Math.floor(h.arrive * rate))];

export const isOverhead = (kind: ThrowKind): boolean => kind === 'hammer' || kind === 'scoober';

/** How much higher than a flick a hammer or a scoober is let go: about 2.2 yd up. */
export const OVERHEAD_LIFT = 1.08;

/** Yards per second, per second. */
const GRAVITY = 10.7;
const MAX_BANK = (60 * Math.PI) / 180;

/**
 * A disc curves because it's tilted: its lift holds it up and pulls it sideways at once.
 * So the tilt follows from how sharply the path bends, the same as a plane in a turn.
 */
export function bankFor(from: Vec, middle: Vec, to: Vec, seconds: number): Vec {
  const pull = { x: (4 * (from.x + to.x - 2 * middle.x)) / seconds ** 2, y: (4 * (from.y + to.y - 2 * middle.y)) / seconds ** 2 };
  const d = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const across = { x: -(to.y - from.y) / d, y: (to.x - from.x) / d };
  const sideways = pull.x * across.x + pull.y * across.y; // speeding up or slowing down isn't a curve
  const angle = Math.max(-MAX_BANK, Math.min(MAX_BANK, Math.atan2(sideways, GRAVITY)));
  return { x: across.x * angle, y: across.y * angle };
}

/**
 * How much of its full lean a flick or backhand has, `v` of the way through `seconds` in the air.
 * From a flight simulation: a short throw leaves the hand already leaning, a huck leaves nearly
 * flat, and both keep tipping over until the catch, fastest at first.
 */
export function leanSoFar(v: number, seconds: number): number {
  const start = 0.65 - 0.6 * Math.min(1, Math.max(0, (seconds - 1.2) / 1.6));
  return start + (1 - start) * (1 - (1 - v) ** 2);
}

/** For a play that doesn't say: a right-handed thrower forced home flicks, and forced away throws backhands (decisions #8, #9, #38). */
function guessKind(play: Play): ThrowKind {
  return (play.open ?? 'bottom') === 'bottom' ? 'flick' : 'backhand';
}

function findThrows(play: Play, times: number[], samples: Sample[], rate: number): Throw[] {
  const throws: Throw[] = [];
  for (let i = 1; i < play.frames.length; i++) {
    const from = play.frames[i - 1].discHolder;
    const to = play.frames[i].discHolder;
    if (from === to) continue;
    const flight = throwFlight(play, i);
    if (!flight) continue;
    const release = times[i - 1] + flight.release;
    const arrive = times[i - 1] + flight.caught;
    const a = sampleAt({ samples, rate }, release).bodies[from].pos;
    const b = sampleAt({ samples, rate }, arrive).bodies[to].pos;
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const dir = { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
    throws.push({ step: i, from, to, release, arrive, kind: flight.kind ?? guessKind(play), dir });
  }
  return throws;
}

export function sampleAt({ samples, rate }: Pick<Track, 'samples' | 'rate'>, time: number): Sample {
  return samples[Math.min(samples.length - 1, Math.max(0, Math.round(time * rate)))];
}

/** Which step `time` is in: 0 only at the very start (the setup). */
export function stepAt(times: number[], time: number): number {
  const i = times.findIndex((t) => time <= t + 1e-6);
  return i === -1 ? times.length - 1 : i;
}
