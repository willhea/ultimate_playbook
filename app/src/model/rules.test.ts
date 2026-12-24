import { describe, expect, it } from 'vitest';
import { examplePlays } from '../plays';
import { scriptPlay, type PlayScript, type StepScript } from '../plays/script';
import { underThenDeep } from '../plays/vertical';
import { checkRules, dumpInReach, everyoneHasAJob, huckLandsDeep, receiverBeatsDefenderToDisc, throwClearOfDefenders } from './rules';

/** "Under, then deep" with its last step changed. */
const deep = (step: Partial<StepScript>): PlayScript => ({ ...underThenDeep, steps: [...underThenDeep.steps.slice(0, 2), { ...underThenDeep.steps[2], ...step }] });

/** The huck as it was before December 2026: across D6's side, to the front of the end zone. */
const oldHuck = scriptPlay({
  ...underThenDeep,
  steps: [
    underThenDeep.steps[0],
    { ...underThenDeep.steps[1], runs: { O7: { x: 55, y: 28 } } },
    { name: 'O6 goes deep', notes: '', duration: 3.8, runs: { O6: { x: 93, y: 22 } }, throwTo: 'O6', throw: { pace: 'huck' }, throwBend: { x: -2, y: 5 } },
  ],
});

describe('the rules catch what the coach saw', () => {
  it('a huck that crosses the defender', () => {
    expect(throwClearOfDefenders(oldHuck).map((b) => b.players)).toEqual([['O6', 'D6']]);
  });

  it('a huck that comes down at the goal line', () => {
    expect(huckLandsDeep(oldHuck).map((b) => b.step)).toEqual([3]);
  });

  it('players who never move', () => {
    expect(everyoneHasAJob(oldHuck)[0].players).toEqual(['O1', 'O2', 'O3', 'O4', 'O5', 'D1', 'D2', 'D3', 'D4', 'D5']);
  });

  it('a thrower left with no dump', () => {
    expect(dumpInReach(oldHuck).map((b) => [b.step, b.players[0]])).toEqual([[2, 'O7']]);
  });

  it('a defender with the inside position on the receiver', () => {
    // D6 gets to where the disc is going first.
    const beaten = scriptPlay(deep({ runs: { ...underThenDeep.steps[2].runs, D6: { to: { x: 104, y: 19.5 }, finish: 4 } } }));
    expect(receiverBeatsDefenderToDisc(beaten).map((b) => b.players)).toEqual([['O6', 'D6']]);
  });
});

/**
 * Plays not yet rebuilt to the rules. A rebuilt play comes off this list, and the test
 * below fails if a play on it already passes.
 */
const TO_REBUILD = [
  'Vertical stack: clear, then the next cut',
  'Vertical stack: break-side cut from the front',
  'Vertical stack: dump and swing',
  'Horizontal stack: poppers split',
  'Horizontal stack: wing isolation',
  'Horizontal stack: swing, then cut',
];

describe('the playbook keeps the rules', () => {
  for (const script of examplePlays) {
    const waiting = TO_REBUILD.includes(script.title);
    it(`${script.title}: ${waiting ? 'still to be rebuilt' : 'keeps every rule'}`, () => {
      const breaks = checkRules(scriptPlay(script));
      if (waiting) expect(breaks).not.toEqual([]);
      else expect(breaks).toEqual([]);
    });
  }
});
