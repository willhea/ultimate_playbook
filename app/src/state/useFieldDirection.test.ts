import { describe, expect, it } from 'vitest';
import { pickAfterRotate } from './useFieldDirection';

describe('rotating the field (decision #69)', () => {
  it.each([true, false])('remembers a pick that differs from the device, and forgets it when rotated back (automatic up: %s)', (automatic) => {
    const pick = pickAfterRotate(automatic, automatic);
    expect(pick).toBe(!automatic);
    expect(pickAfterRotate(pick!, automatic)).toBeNull();
  });

  it('a pick made on an upright phone still counts as a pick once the phone is turned', () => {
    const across = pickAfterRotate(true, true);
    expect(across).toBe(false);
    // Sideways, the device agrees with the pick, so rotating the field makes a new pick.
    expect(pickAfterRotate(across!, false)).toBe(true);
  });
});
