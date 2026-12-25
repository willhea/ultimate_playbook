import { expect, it } from 'vitest';
import { checkRules, type RuleBreak } from '../src/model/rules';
import { ask, withPlay } from './rust';
import { difference, onEveryPlay } from './same';

it('finds the same broken rules, in the same words and order', () => {
  const seen = new Set<string>();
  onEveryPlay((play) => {
    const ours = checkRules(play);
    for (const b of ours) seen.add(b.rule);
    return difference(ours, withPlay(play, (handle) => ask<RuleBreak[]>({ op: 'rules', handle })), 'rules');
  });
  expect([...seen].sort()).toEqual(['dump-in-reach', 'everyone-has-a-job', 'receiver-beats-defender-to-disc', 'throw-clear-of-defenders']);
});
