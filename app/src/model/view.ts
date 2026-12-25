import type { Play } from './types';
import { FULL_VIEW, VIEW_ASPECT, type ViewBox } from './field';

const PAD = 7;
const MIN_WIDTH = 48;

/**
 * The view for watching: cropped along the field only, so both sidelines always show and the
 * field looks as wide as it is (decision #58). Unlike the other views, it has its own shape.
 */
export function fullWidthView(play: Play): ViewBox {
  const xs = play.frames.flatMap((f) => Object.values(f.positions).map((p) => p.x));
  if (xs.length === 0) return FULL_VIEW;
  const [min, max] = [Math.min(...xs), Math.max(...xs)];
  const w = Math.min(FULL_VIEW.w, Math.max(max - min + PAD * 2, MIN_WIDTH));
  const x = Math.min(Math.max((min + max) / 2 - w / 2, FULL_VIEW.x), FULL_VIEW.x + FULL_VIEW.w - w);
  return { ...FULL_VIEW, x, w };
}

/** A close-up that contains every position the play uses (or just these players'), at the field's aspect ratio. */
export function fitView(play: Play, only?: string[]): ViewBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const f of play.frames) {
    for (const [id, p] of Object.entries(f.positions)) {
      if (only && !only.includes(id)) continue;
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
  }
  if (!Number.isFinite(minX)) return FULL_VIEW;

  let w = Math.max(maxX - minX + PAD * 2, (maxY - minY + PAD * 2) * VIEW_ASPECT, MIN_WIDTH);
  if (w >= FULL_VIEW.w) return FULL_VIEW;
  const h = w / VIEW_ASPECT;
  w = h * VIEW_ASPECT;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const x = Math.min(Math.max(cx - w / 2, FULL_VIEW.x), FULL_VIEW.x + FULL_VIEW.w - w);
  const y = Math.min(Math.max(cy - h / 2, FULL_VIEW.y), FULL_VIEW.y + FULL_VIEW.h - h);
  return { x, y, w, h };
}
