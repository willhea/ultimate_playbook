/** Comparing answers from the two engines, and the plays they're compared on. */
import fc from 'fast-check';
import type { Play } from '../src/model/types';
import { playbook } from '../src/plays';
import { anyPlay } from '../src/test/arbitraries';

/** Yards, seconds and degrees may differ by this much: the last digits of sines and square roots. */
export const CLOSE = 1e-6;

/**
 * Where two answers differ, or null when they're the same: the same shape, and every
 * number within CLOSE. A field that's undefined counts as missing.
 */
export function difference(ours: unknown, theirs: unknown, at = 'answer'): string | null {
  if (typeof ours === 'number' && typeof theirs === 'number') {
    return ours === theirs || Math.abs(ours - theirs) <= CLOSE ? null : `${at}: TypeScript ${ours}, Rust ${theirs}`;
  }
  if (ours && theirs && typeof ours === 'object' && typeof theirs === 'object') {
    const a = ours as Record<string, unknown>;
    const b = theirs as Record<string, unknown>;
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const found = difference(a[key], b[key], `${at}.${key}`);
      if (found) return found;
    }
    return null;
  }
  return ours === theirs ? null : `${at}: TypeScript ${JSON.stringify(ours)}, Rust ${JSON.stringify(theirs)}`;
}

/** Check something on every built-in play, then on generated ones. `check` returns what's wrong, or null. */
export function onEveryPlay(check: (play: Play) => string | null, numRuns = 300): void {
  for (const { slug, play } of playbook()) {
    const wrong = check(play);
    if (wrong) throw new Error(`${slug}: ${wrong}`);
  }
  fc.assert(
    fc.property(anyPlay, (play) => {
      const wrong = check(play);
      if (wrong) throw new Error(wrong);
    }),
    { numRuns },
  );
}
