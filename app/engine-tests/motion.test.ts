import { expect, it } from 'vitest';
import type { Play } from '../src/model/types';
import { COMPARE } from '../src/model/defense';
import { withDefense } from '../src/model/defenders';
import { join, stepMotion } from '../src/model/motion';
import { playbook } from '../src/plays';
import { ask, withPlay } from './rust';
import { difference, onEveryPlay } from './same';

/** How everyone moves in every step after the setup, and passes through every frame. */
function motion(play: Play) {
  const frames = play.frames.map((_, i) => i);
  return Object.fromEntries(
    play.players.map((p) => [
      p.id,
      { joins: frames.map((k) => join(play, k, p.id)), steps: frames.slice(1).map((i) => stepMotion(play, i, p.id)) },
    ]),
  );
}

function rustMotion(play: Play, timing?: { reaction: number; pace: number }) {
  const all = withPlay(play, (handle) => ask<ReturnType<typeof motion>>({ op: 'motion', handle }), timing);
  for (const track of Object.values(all)) track.steps.shift(); // the setup isn't a step
  return all;
}

it('everyone runs, plants and reacts the same', () => {
  onEveryPlay((play) => difference(motion(play), rustMotion(play)));
});

it('and with every defense timing on the comparison page', () => {
  for (const { slug, play } of playbook()) {
    for (const reaction of COMPARE.reaction) {
      for (const pace of COMPARE.pace) {
        const timing = { reaction, pace };
        const timed = withDefense(play, timing);
        expect(difference(motion(timed), rustMotion(timed, timing)), slug).toBeNull();
      }
    }
  }
});

it('a real difference would be noticed', () => {
  const [{ play }] = playbook();
  const nudged = structuredClone(play);
  nudged.frames[1].positions.O7.x += 0.001;
  expect(difference(motion(play), rustMotion(nudged))).toMatch(/O7/);
});
