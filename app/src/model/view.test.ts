import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { createPlay } from './defaults';
import { FIELD, FULL_VIEW, VIEW_ASPECT } from './field';
import { fitView, fullWidthView } from './view';
import { anyPlay } from '../test/arbitraries';

describe('the view for watching', () => {
  it('always shows both sidelines and every position along the field, without leaving the field', async () => {
    await fc.assert(
      fc.property(anyPlay, (play) => {
        const v = fullWidthView(play);
        expect(v.y).toBeLessThan(0);
        expect(v.y + v.h).toBeGreaterThan(FIELD.width);
        expect(v.x).toBeGreaterThanOrEqual(FULL_VIEW.x - 1e-9);
        expect(v.x + v.w).toBeLessThanOrEqual(FULL_VIEW.x + FULL_VIEW.w + 1e-9);
        for (const f of play.frames) {
          for (const p of Object.values(f.positions)) {
            expect(p.x).toBeGreaterThanOrEqual(v.x - 1e-9);
            expect(p.x).toBeLessThanOrEqual(v.x + v.w + 1e-9);
          }
        }
      }),
    );
  });

  it('crops the length to the part the play uses', () => {
    expect(fullWidthView(createPlay()).w).toBeLessThan(60);
  });
});

describe('close-up view', () => {
  it('contains every position the play uses, at the field’s aspect ratio, inside the field', async () => {
    await fc.assert(
      fc.property(anyPlay, (play) => {
        const v = fitView(play);
        expect(v.w / v.h).toBeCloseTo(VIEW_ASPECT, 6);
        expect(v.x).toBeGreaterThanOrEqual(FULL_VIEW.x - 1e-9);
        expect(v.y).toBeGreaterThanOrEqual(FULL_VIEW.y - 1e-9);
        expect(v.x + v.w).toBeLessThanOrEqual(FULL_VIEW.x + FULL_VIEW.w + 1e-9);
        expect(v.y + v.h).toBeLessThanOrEqual(FULL_VIEW.y + FULL_VIEW.h + 1e-9);
        for (const f of play.frames) {
          for (const p of Object.values(f.positions)) {
            expect(p.x).toBeGreaterThanOrEqual(v.x - 1e-9);
            expect(p.x).toBeLessThanOrEqual(v.x + v.w + 1e-9);
            expect(p.y).toBeGreaterThanOrEqual(v.y - 1e-9);
            expect(p.y).toBeLessThanOrEqual(v.y + v.h + 1e-9);
          }
        }
      }),
    );
  });

  it('zooms in close on a play that uses only part of the field, without leaving the field', () => {
    // The default stack spans about 40 yards, so a close-up should be well under the 116-yard full view.
    expect(fitView(createPlay()).w).toBeLessThan(60);
    const nearEndZone = createPlay();
    nearEndZone.frames[0].positions = Object.fromEntries(
      Object.keys(nearEndZone.frames[0].positions).map((id, k) => [id, { x: 100 + (k % 7), y: 30 + (k % 5) }]),
    );
    const v = fitView(nearEndZone);
    expect(v.x + v.w).toBeLessThanOrEqual(FULL_VIEW.x + FULL_VIEW.w + 1e-9);
    expect(v.y + v.h).toBeLessThanOrEqual(FULL_VIEW.y + FULL_VIEW.h + 1e-9);
  });
});
