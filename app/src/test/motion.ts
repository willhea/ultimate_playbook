/** How players move through each step, from the engine: the parts the tests look inside. */
import type { Play, Vec } from '../model/types';
import { askOnce } from '../engine/plays';

/** Passing through the end of a step: how fast, and which way. */
interface Join {
  speed: number;
  dir: number;
}

interface StepMotion {
  /** Seconds before a defender reacts. */
  delay: number;
  /** What they do meanwhile: carry on the old way, or null if they were standing. */
  overrun: { from: Vec; dir: number; speed: number } | null;
  main: { p0: Vec; duration: number };
  /** Steady speed, and the seconds spent getting up to it and slowing down. */
  profile: { vc: number; ta: number; td: number };
}

const motionOf = (play: Play, id: string) => askOnce<Record<string, { joins: Join[]; steps: StepMotion[] }>>(play, 'motion')[id];

export const join = (play: Play, k: number, id: string): Join => motionOf(play, id).joins[k];
export const stepMotion = (play: Play, i: number, id: string): StepMotion => motionOf(play, id).steps[i];
