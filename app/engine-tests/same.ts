/** Comparing answers from the two engines, and the plays they're compared on. */
import fc from 'fast-check';
import { THROW_KINDS } from '../src/model/flight';
import type { Play } from '../src/model/types';
import { playbook } from '../src/plays';
import { anyPlay } from '../src/test/arbitraries';

/** Yards, seconds and degrees may differ by this much: the last digits of sines and square roots. */
export const CLOSE = 1e-6;

/**
 * Where two answers differ, or null when they're the same: the same shape, and every
 * number within CLOSE. A field that's undefined counts as missing. Where `isAngle` says the
 * number is a direction in degrees, it's compared round the circle: 359.9999999 is 0.0000001.
 */
export function difference(ours: unknown, theirs: unknown, at = 'answer', isAngle?: (at: string) => boolean): string | null {
  if (typeof ours === 'number' && typeof theirs === 'number') {
    let apart = Math.abs(ours - theirs);
    if (isAngle?.(at)) apart = Math.min(apart % 360, 360 - (apart % 360));
    return ours === theirs || apart <= CLOSE ? null : `${at}: TypeScript ${ours}, Rust ${theirs}`;
  }
  if (ours && theirs && typeof ours === 'object' && typeof theirs === 'object') {
    const a = ours as Record<string, unknown>;
    const b = theirs as Record<string, unknown>;
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const found = difference(a[key], b[key], `${at}.${key}`, isAngle);
      if (found) return found;
    }
    return null;
  }
  return ours === theirs ? null : `${at}: TypeScript ${JSON.stringify(ours)}, Rust ${JSON.stringify(theirs)}`;
}

/** Any play, with any kinds of throw in it. */
const anyThrows: fc.Arbitrary<Play> = fc
  .tuple(anyPlay, fc.array(fc.option(fc.constantFrom(...THROW_KINDS), { nil: undefined }), { minLength: 4, maxLength: 4 }))
  .map(([play, kinds]) => ({ ...play, frames: play.frames.map((f, i) => ({ ...f, throwKind: kinds[i] })) }));

/** Check something on every built-in play, then on generated ones. `check` returns what's wrong, or null. */
export function onEveryPlay(check: (play: Play) => string | null, numRuns = 300): void {
  for (const { slug, play } of playbook()) {
    const wrong = check(play);
    if (wrong) throw new Error(`${slug}: ${wrong}`);
  }
  fc.assert(
    fc.property(anyThrows, (play) => {
      const wrong = check(play);
      if (wrong) throw new Error(wrong);
    }),
    { numRuns },
  );
}
