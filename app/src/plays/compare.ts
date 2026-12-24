/**
 * The comparison page for defender timing (decision #26): the same cut, side by side,
 * with each reaction time and chasing speed in COMPARE, so the coach can pick the values
 * for DEFENSE by eye. Hidden: opened at the app's address with #compare=defense (add
 * &play=<playbook slug> to compare another play).
 */
import type { Play } from '../model/types';
import { COMPARE, DEFENSE, type DefenseTiming } from '../model/defense';
import { withDefense } from '../model/defenders';
import { dist } from '../model/geometry';
import { scriptPlay } from './script';
import { underThenDeep } from './vertical';
import { playbook } from './index';

export interface Variant {
  /** A letter to name it by: A, B, C along the first row, then D, E, F. */
  key: string;
  timing: DefenseTiming;
  play: Play;
  /** How much further from the receiver their defender ends up at the catch than a defender who reacts instantly, yards. */
  beatenBy: number | null;
  /** True for the values the app uses now. */
  current: boolean;
}

export interface Comparison {
  title: string;
  /** Who catches the first throw, and who guards them: the cut being compared. */
  receiver: string | null;
  defender: string | null;
  variants: Variant[];
}

/** The default cut: a back-of-stack set-up, the plant, and the cut under to the catch. */
export function defaultCut(): Play {
  return scriptPlay({ ...underThenDeep, title: 'Back of the stack: set up, plant, cut under', steps: underThenDeep.steps.slice(0, 2) });
}

/** The address #compare=defense asks for, with an optional playbook play; null for any other address. */
export function compareRoute(hash: string): { slug: string | null } | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (params.get('compare') !== 'defense') return null;
  return { slug: params.get('play') };
}

/** The play to compare: a playbook play by its slug, or the default cut. */
export function comparePlay(slug: string | null): Play {
  return (slug && playbook().find((e) => e.slug === slug)?.play) || defaultCut();
}

export function reactionLabel(reaction: number): string {
  return `${reaction} s late`;
}

export function paceLabel(pace: number): string {
  return pace >= 1 ? 'chases at full speed' : `chases a step slower (${Math.round(pace * 100)}%)`;
}

export function compare(base: Play): Comparison {
  const catchAt = base.frames.findIndex((f, i) => i > 0 && f.discHolder !== base.frames[i - 1].discHolder);
  const receiver = catchAt > 0 ? base.frames[catchAt].discHolder : null;
  const defender = receiver ? (base.players.find((p) => p.team === 'D' && p.guards === receiver)?.id ?? null) : null;
  const gap = (p: Play) =>
    receiver && defender && p.frames[catchAt].positions[defender] ? dist(p.frames[catchAt].positions[defender], p.frames[catchAt].positions[receiver]) : null;
  // A defender who reacts at once and can always keep up: the yardstick for ground lost.
  const level = gap(withDefense(base, { reaction: 0, pace: 100 }));

  const variants: Variant[] = [];
  for (const pace of COMPARE.pace) {
    for (const reaction of COMPARE.reaction) {
      const timing = { reaction, pace };
      const play = withDefense(base, timing);
      const g = gap(play);
      variants.push({
        key: String.fromCharCode(65 + variants.length),
        timing,
        play,
        beatenBy: g !== null && level !== null ? Math.max(0, g - level) : null,
        current: reaction === DEFENSE.reaction && pace === DEFENSE.pace,
      });
    }
  }
  return { title: base.title, receiver, defender, variants };
}
