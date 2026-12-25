// The counting is tested in Rust (engine/src/stall.rs); these check the app asks for it right.
import { describe, expect, it } from 'vitest';
import { createPlay } from './defaults';
import { addStep, updateFrame } from './edit';
import { evaluate } from './engine';
import { stalls, stallView } from './stall';
import { validatePlay } from './validate';

const held = (seconds: number) => updateFrame(addStep(createPlay(), 0), 1, { duration: seconds });

describe('the stall count', () => {
  it('goes up every second while the handler has the disc', () => {
    const play = held(12);
    const at = (time: number) => stallView(play, evaluate(play, time));
    expect(at(0)).toEqual({ count: 1, look: 'downfield' });
    expect(at(6)).toEqual({ count: 7, look: 'dump' });
    expect(at(11)).toEqual({ count: 10, look: 'turnover' });
  });

  it('makes a play that reaches ten impossible', () => {
    expect(stalls(held(9))).toEqual([{ player: 'O1', step: 1 }]);
    expect(validatePlay(held(9)).map((i) => i.code)).toEqual(['stalled']);
    expect(stalls(held(8.5))).toEqual([]);
    expect(validatePlay(held(8.5))).toEqual([]);
  });
});
