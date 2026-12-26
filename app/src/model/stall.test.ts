// The counting is tested in Rust (engine/src/stall.rs); these check the app asks for it right.
import { describe, expect, it } from 'vitest';
import { createPlay } from './defaults';
import { addStep, updateFrame } from './edit';
import { evaluate } from './engine';
import { stallCount, stalls } from './stall';
import { validatePlay } from './validate';

const held = (seconds: number) => updateFrame(addStep(createPlay(), 0), 1, { duration: seconds });

describe('the stall count', () => {
  it('goes up every second while someone has the disc', () => {
    const play = held(12);
    const at = (time: number) => stallCount(play, evaluate(play, time));
    expect(at(0)).toBe(1);
    expect(at(6)).toBe(7);
    expect(at(11)).toBe(10);
  });

  it('makes a play that reaches ten impossible', () => {
    expect(stalls(held(9))).toEqual([{ player: 'O1', step: 1 }]);
    expect(validatePlay(held(9)).map((i) => i.code)).toEqual(['stalled']);
    expect(stalls(held(8.5))).toEqual([]);
    expect(validatePlay(held(8.5))).toEqual([]);
  });
});
