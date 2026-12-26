/** Numbers the app shows or measures with. They're set in Rust, next to the rules that use them. */
import { ask } from './rust';

export const NUMBERS = ask<{
  trail: number;
  guardGap: number;
  horizontalGuardGap: number;
  defense: { reaction: number; pace: number };
  paceSpeed: Record<'hard' | 'normal' | 'floaty' | 'huck', number>;
}>({ op: 'numbers' });
