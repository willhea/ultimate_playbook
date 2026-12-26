import { describe, expect, it } from 'vitest';
import { pickAfterTurn } from './useFieldDirection';

describe('turning the field (decision #65)', () => {
  it.each([true, false])('remembers a pick that differs from the device, and forgets it when turned back (automatic up: %s)', (automatic) => {
    const pick = pickAfterTurn(automatic, automatic);
    expect(pick).toBe(!automatic);
    expect(pickAfterTurn(pick!, automatic)).toBeNull();
  });

  it('a pick made on an upright phone still counts as a pick once the phone is turned', () => {
    const across = pickAfterTurn(true, true);
    expect(across).toBe(false);
    // Sideways, the device agrees with the pick, so turning the field makes a new pick.
    expect(pickAfterTurn(across!, false)).toBe(true);
  });
});
