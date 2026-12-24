import { describe, expect, it } from 'vitest';
import { compare, compareRoute, comparePlay, RELEASE_PACES } from './compare';
import { COMPARE } from '../model/defense';
import { PACE_SPEED } from '../model/throws';
import { throwFlight } from '../model/engine';
import { validatePlay } from '../model/validate';

describe('the comparison pages', () => {
  it('opens only at #compare=defense or #compare=release, with an optional playbook play', () => {
    expect(compareRoute('#compare=defense')).toEqual({ topic: 'defense', slug: null });
    expect(compareRoute('#compare=release&play=vertical-stack-dump-and-swing')).toEqual({ topic: 'release', slug: 'vertical-stack-dump-and-swing' });
    expect(compareRoute('#compare=nothing')).toBeNull();
    expect(compareRoute('#playbook=x')).toBeNull();
  });

  it('shows defender timing six ways, losing more ground the later and slower they chase', () => {
    const c = compare('defense', comparePlay(null));
    expect(c.variants.map((v) => v.key)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(c.variants.filter((v) => v.current)).toHaveLength(1);
    expect(c.focus).toEqual(['O1', 'O7', 'D7']);
    const yards = c.variants.map((v) => Number(/Beaten by ([\d.]+)/.exec(v.result ?? '')?.[1] ?? 0));
    const n = COMPARE.reaction.length;
    for (let k = 1; k < n; k++) {
      expect(yards[k]).toBeGreaterThan(yards[k - 1]); // later
      expect(yards[n + k]).toBeGreaterThan(yards[n + k - 1]);
    }
    for (let k = 0; k < n; k++) expect(yards[n + k]).toBeGreaterThan(yards[k]); // slower
  });

  it('shows the release late as now, then a lead pass on the plant at each pace, all valid plays', () => {
    const c = compare('release', comparePlay(null));
    expect(c.variants.map((v) => [v.key, v.title, v.current])).toEqual([
      ['A', 'Released late', true],
      ['B', 'On the plant', false],
      ['C', 'On the plant', false],
      ['D', 'On the plant', false],
    ]);
    RELEASE_PACES.forEach((pace, k) => {
      const play = c.variants[k + 1].play;
      expect(throwFlight(play, 2)!.speed).toBeCloseTo(PACE_SPEED[pace], 1);
      expect(validatePlay(play)).toEqual([]);
    });
    for (const v of c.variants) expect(v.result).toMatch(/^In the air [\d.]+ s at \d+ yd\/s, caught \d+ yd into the cut$/);
  });
});
