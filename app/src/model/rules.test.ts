import { describe, expect, it } from 'vitest';
import { examplePlays } from '../plays';
import { scriptPlay, type PlayScript, type StepScript } from '../plays/script';
import { underThenDeep } from '../plays/vertical';
import type { Play } from './types';
import { checkRules, type RuleName } from './rules';

const breaksOf = (play: Play, rule: RuleName) => checkRules(play).filter((b) => b.rule === rule);

/** "Under, then deep" with its last step changed. */
const lastStep = underThenDeep.steps[underThenDeep.steps.length - 1];
const deep = (step: Partial<StepScript>): PlayScript => ({ ...underThenDeep, steps: [...underThenDeep.steps.slice(0, -1), { ...lastStep, ...step }] });

/** The huck as it was before December 2026: across D6's side, to the front of the end zone. */
const oldHuck = scriptPlay({
  ...underThenDeep,
  steps: [
    { name: 'O7 separates', notes: '', duration: 1.8, runs: { O7: { x: 76.5, y: 23.9 } } },
    { name: 'O7 cuts in', notes: '', duration: 4, runs: { O7: { x: 55, y: 28 } }, throwTo: 'O7', throw: { pace: 'normal' } },
    { name: 'O6 goes deep', notes: '', duration: 3.8, runs: { O6: { x: 93, y: 22 } }, throwTo: 'O6', throw: { pace: 'huck' }, throwBend: { x: -2, y: 5 } },
  ],
});

describe('the rules catch what the coach saw', () => {
  it('a huck that crosses the defender', () => {
    expect(breaksOf(oldHuck, 'throw-clear-of-defenders').map((b) => b.players)).toEqual([['O6', 'D6']]);
  });

  it('players who never move', () => {
    expect(breaksOf(oldHuck, 'everyone-has-a-job')[0].players).toEqual(expect.arrayContaining(['O1', 'O2', 'O3', 'O4', 'O5']));
  });

  it('a thrower left with no dump', () => {
    expect(breaksOf(oldHuck, 'dump-in-reach').map((b) => [b.step, b.players[0]])).toEqual([[2, 'O7']]);
  });

  it('a defender with the inside position on the receiver', () => {
    // D6 gets to where the disc is going first.
    const beaten = scriptPlay(deep({ runs: { ...lastStep.runs, D6: { x: 94.5, y: 35 } } }));
    expect(breaksOf(beaten, 'receiver-beats-defender-to-disc').map((b) => b.players)).toEqual([['O6', 'D6']]);
  });
});

/**
 * Plays not yet rebuilt to the rules. A rebuilt play comes off this list, and the test
 * below fails if a play on it already passes.
 */
const TO_REBUILD = [
  'Horizontal stack: poppers split',
  'Horizontal stack: wing isolation',
  'Horizontal stack: swing, then cut',
];

describe('the playbook keeps the rules', () => {
  // Also for the plays still to be rebuilt.
  it('nobody runs through a defender or sets a pick', () => {
    expect(examplePlays.flatMap((script) => breaksOf(scriptPlay(script), 'no-picks'))).toEqual([]);
  });

  for (const script of examplePlays) {
    const waiting = TO_REBUILD.includes(script.title);
    it(`${script.title}: ${waiting ? 'still to be rebuilt' : 'keeps every rule'}`, () => {
      const breaks = checkRules(scriptPlay(script));
      if (waiting) expect(breaks).not.toEqual([]);
      else expect(breaks).toEqual([]);
    });
  }
});
