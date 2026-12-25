/** Asking the engine about a play. It's sent once and kept, so animating it doesn't send it every frame. */
import type { Play } from '../model/types';
import { defenseOf } from '../model/defense';
import { ask } from './rust';

interface Loaded {
  handle: number;
  /** Answers about the whole play, kept so they're worked out once. */
  answers: Map<string, unknown>;
}

/** Plays the engine is holding, most recently used last. Dragging a player makes a new play every moment, so old ones are let go. */
const loaded = new Map<Play, Loaded>();
const MOST_LOADED = 40;

/** Plays are never changed in place, so the same object is always the same play. */
function load(play: Play): Loaded {
  let entry = loaded.get(play);
  if (entry) loaded.delete(play);
  else entry = { handle: ask<number>({ op: 'load', play, timing: defenseOf(play) }), answers: new Map() };
  loaded.set(play, entry);
  if (loaded.size > MOST_LOADED) {
    const [oldest, { handle }] = loaded.entries().next().value!;
    loaded.delete(oldest);
    ask({ op: 'unload', handle });
  }
  return entry;
}

/** Ask about one moment of a play. */
export function askAbout<T>(play: Play, op: string, fields: Record<string, unknown> = {}): T {
  return ask<T>({ op, handle: load(play).handle, ...fields });
}

/** Ask about a whole play, once. */
export function askOnce<T>(play: Play, op: string): T {
  const { handle, answers } = load(play);
  if (!answers.has(op)) answers.set(op, ask({ op, handle }));
  return answers.get(op) as T;
}
