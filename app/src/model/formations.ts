/**
 * Starting formations: where all 14 players stand. Where defenders stand is worked out in Rust
 * (engine/src/formations.rs), so a stack and a play agree about it.
 *
 * "bottom" means the open side is toward y = 40, the home sideline at the bottom of the screen. It's the
 * default: force home, with a right-handed thrower forced to flick (decision 8).
 */
import type { OpenSide, StackSpacing, Vec } from './types';
import { ask } from '../engine/rust';
import { NUMBERS } from '../engine/numbers';
import { FIELD } from './field';

export type { OpenSide, StackSpacing };

export interface FormationOptions {
  /** Where the disc (and O1) is. */
  disc?: Vec;
  open?: OpenSide;
}

export interface VerticalOptions extends FormationOptions {
  /** Yards from the disc to the front of the stack. Sources say 10–15. */
  depth?: number;
  /** Yards between players in the stack. Sources say 3–7. */
  spacing?: number;
}

export interface HorizontalOptions extends FormationOptions {
  /** Yards from the disc to the line of cutters. Sources say 10–20. */
  depth?: number;
}

/** +1 when the open side is toward y = 40, −1 when it's toward y = 0. */
export const openSign = (open: OpenSide = 'bottom'): number => (open === 'bottom' ? 1 : -1);

/** Where a mark stands: just downfield of the thrower, on the break side. */
export function markSpot(thrower: Vec, open: OpenSide = 'bottom'): Vec {
  return ask({ op: 'markSpot', thrower, open });
}

/** Centre to centre: about 2 yd of grass between the two circles (decision 29). */
export const GUARD_GAP = NUMBERS.guardGap;
/** The horizontal stack keeps its first, tighter spacing until it's revisited (decision 23). */
export const HORIZONTAL_GUARD_GAP = NUMBERS.horizontalGuardGap;

/** The spacing a stack's defenders start at. */
export const guardGap = (kind: StackSpacing['kind']): number => (kind === 'horizontal' ? HORIZONTAL_GUARD_GAP : GUARD_GAP);

/** Where a downfield defender lines up (decision 12). */
export function guardSpot(cutter: Vec, disc: Vec, open: OpenSide = 'bottom', gap: number = GUARD_GAP): Vec {
  return ask({ op: 'guardSpot', cutter, disc, open, gap });
}

/** Where a defender guards the dump (decision 28). */
export function dumpGuardSpot(dump: Vec, disc: Vec, gap: number = GUARD_GAP): Vec {
  return ask({ op: 'dumpGuardSpot', dump, disc, gap });
}

/** Where the dump stands, from the thrower: yards to the break side, and behind (decision 28). */
export const DUMP = { break: 10, back: 2 };
/** The front of a vertical stack stands this far to the break side of the thrower (decision 28). */
export const STACK_OFFSET = 5;
/** Each cutter behind the front stands this much further over, so the stack angles away from the open side (decision 28). */
export const STACK_SLANT = 0.4;
/** With the disc this close to the break sideline, the stack stands on the open side instead (decision 28). A guess. */
export const BREAK_SIDELINE_ZONE = 12;
/** How close to a sideline a formation puts anyone. */
const SIDELINE_ROOM = 2;

const onField = (y: number) => Math.min(FIELD.width - SIDELINE_ROOM, Math.max(SIDELINE_ROOM, y));

/** The spacing new plays start with. The coach confirmed these match the whiteboard. */
export const DEFAULT_STACK: { vertical: StackSpacing; horizontal: StackSpacing } = {
  // Vertical: 15 yd deep, so the inside-out break to a flat cut from the front is on (decision 38).
  vertical: { kind: 'vertical', depth: 15, spacing: 5 },
  horizontal: { kind: 'horizontal', depth: 15 },
};

/** The cutters a stack lines up; the handlers stay put when the stack is re-spaced. */
export const STACK_CUTTERS: Record<StackSpacing['kind'], string[]> = {
  vertical: ['O3', 'O4', 'O5', 'O6', 'O7'],
  horizontal: ['O4', 'O5', 'O6', 'O7'],
};

/** Everyone's starting spot for a stack, with the disc at `disc`. */
export function stackPositions(stack: StackSpacing, disc?: Vec, open?: OpenSide): Record<string, Vec> {
  return stack.kind === 'vertical'
    ? verticalStack({ disc, open, depth: stack.depth, spacing: stack.spacing })
    : horizontalStack({ disc, open, depth: stack.depth });
}

/**
 * Vertical stack: O1 with the disc, O2 as the dump behind on the break side, and
 * O3–O7 in a line downfield (O3 at the front), to the break side of the thrower, which
 * opens the open side for cuts and throws (decision 28).
 */
export function verticalStack(opts: VerticalOptions = {}): Record<string, Vec> {
  const disc = opts.disc ?? { x: 35, y: FIELD.width / 2 };
  const open = opts.open ?? 'bottom';
  const s = openSign(open);
  const depth = opts.depth ?? DEFAULT_STACK.vertical.depth;
  const spacing = opts.spacing ?? 5;

  // Distance from the disc to the break sideline: y = 0 when the open side is the bottom.
  const toBreakSideline = s > 0 ? disc.y : FIELD.width - disc.y;
  const stackSide = toBreakSideline < BREAK_SIDELINE_ZONE ? s : -s; // which way the stack moves across the field

  const pos: Record<string, Vec> = {
    O1: disc,
    O2: { x: disc.x - DUMP.back, y: onField(disc.y - DUMP.break * s) },
  };
  pos.D1 = markSpot(disc, open);
  pos.D2 = dumpGuardSpot(pos.O2, disc);
  for (let n = 3; n <= 7; n++) {
    const across = STACK_OFFSET + (n - 3) * STACK_SLANT;
    const cutter = { x: disc.x + depth + (n - 3) * spacing, y: onField(disc.y + across * stackSide) };
    pos[`O${n}`] = cutter;
    pos[`D${n}`] = guardSpot(cutter, disc, open);
  }
  return pos;
}

/**
 * Horizontal stack ("3-4"): three handlers across the field (O1 in the middle
 * with the disc, O2 and O3 either side) and four cutters in a line across the
 * field. O4 and O7 are the wings near the sidelines; O5 and O6 are the
 * "poppers" in the middle, who usually start the offense.
 */
export function horizontalStack(opts: HorizontalOptions = {}): Record<string, Vec> {
  const disc = opts.disc ?? { x: 40, y: FIELD.width / 2 };
  const open = opts.open ?? 'bottom';
  const depth = opts.depth ?? 15;
  const W = FIELD.width;

  const pos: Record<string, Vec> = {
    O1: disc,
    O2: { x: disc.x - 3, y: W * 0.2 },
    O3: { x: disc.x - 3, y: W * 0.8 },
  };
  pos.D1 = markSpot(disc, open);
  // Handler defenders stand a little downfield and inside, toward the disc.
  pos.D2 = { x: pos.O2.x + 1.6, y: pos.O2.y + 1.6 };
  pos.D3 = { x: pos.O3.x + 1.6, y: pos.O3.y - 1.6 };

  const lanes = [W * 0.125, W * 0.375, W * 0.625, W * 0.875];
  lanes.forEach((y, k) => {
    const cutter = { x: disc.x + depth, y };
    pos[`O${k + 4}`] = cutter;
    pos[`D${k + 4}`] = guardSpot(cutter, disc, open, HORIZONTAL_GUARD_GAP);
  });
  return pos;
}
