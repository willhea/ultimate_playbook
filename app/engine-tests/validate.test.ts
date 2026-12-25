import fc from 'fast-check';
import { expect, it } from 'vitest';
import type { Play } from '../src/model/types';
import { validatePlay, type Issue } from '../src/model/validate';
import { anyPlay, fieldPoint } from '../src/test/arbitraries';
import { playbook } from '../src/plays';
import { ask } from './rust';
import { difference, onEveryPlay } from './same';

const compare = (play: Play) => difference(validatePlay(play), ask<Issue[]>({ op: 'validate', play }), 'issues');

it('finds the same problems, in the same words and order', () => {
  onEveryPlay(compare);
});

/** Ways to spoil a play, so every kind of problem comes up. */
const spoil: fc.Arbitrary<(play: Play) => void> = fc.oneof(
  fc.constantFrom(-1, 0, 0.2, 40).map((duration) => (p: Play) => void (p.frames[1].duration = duration)),
  fc.constantFrom(-0.1, 0.96).map((release) => (p: Play) => void (p.frames[1].release = release)),
  fc.record({ k: fc.nat(), at: fieldPoint }).map(({ k, at }) => (p: Play) => {
    // Two players on nearly the same spot.
    const [a, b] = [p.players[k % 14], p.players[(k + 5) % 14]];
    p.frames[1].positions[a.id] = at;
    p.frames[1].positions[b.id] = { x: at.x + 1, y: at.y };
  }),
  fc.nat(13).map((k) => (p: Play) => void (p.frames[0].positions[p.players[k].id] = { x: 114, y: -4 })),
  fc.constant((p: Play) => {
    const number = p.players.length;
    p.players.push({ id: `O${number}`, team: 'O', number, guards: null });
    for (const f of p.frames) f.positions[`O${number}`] = { x: 5, y: 5 };
  }),
  fc.constant((p: Play) => {
    p.frames[1].discHolder = 'D3';
  }),
);

it('and on spoiled plays, where every kind of problem comes up', () => {
  const seen = new Set<string>();
  fc.assert(
    fc.property(anyPlay, fc.array(spoil, { minLength: 1, maxLength: 3 }), (play, spoils) => {
      const spoiled = structuredClone(play);
      for (const s of spoils) s(spoiled);
      for (const issue of validatePlay(spoiled)) seen.add(issue.code);
      expect(compare(spoiled)).toBeNull();
    }),
    { numRuns: 500 },
  );
  const codes = ['bad-duration', 'bad-release', 'defender-far', 'holder-not-offense', 'out-of-bounds', 'overlap', 'run-through', 'throw-too-fast', 'throw-too-slow', 'too-fast', 'too-many-players'];
  expect([...seen].sort()).toEqual(codes);
});

it('a player with no position is explained, where the play can’t be animated', () => {
  const play = structuredClone(playbook()[0].play);
  delete play.frames[1].positions.O4;
  const codes = ask<Issue[]>({ op: 'validate', play }).map((i) => [i.code, i.frame, i.players]);
  expect(codes).toContainEqual(['missing-position', 1, ['O4']]);
});
