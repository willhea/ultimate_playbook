/**
 * Which way the play attacks in the watch view: up the screen on a phone held upright, to
 * the right everywhere else, unless the viewer rotated the field (decision #69).
 */
import { useState, useSyncExternalStore } from 'react';
import { loadFieldUp, saveFieldUp } from '../model/storage';
import { insideFrame } from './insideFrame';

/** A phone held upright. The same rule lays out the watch view in styles.css. */
const UPRIGHT_PHONE = '(orientation: portrait) and (max-width: 760px)';

/** Whether this is a phone held upright, kept up to date as it's turned. */
function useUprightPhone(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(UPRIGHT_PHONE);
      query.addEventListener('change', changed);
      return () => query.removeEventListener('change', changed);
    },
    () => window.matchMedia(UPRIGHT_PHONE).matches,
  );
}

/**
 * What to remember when the viewer rotates the field. A pick holds however the device is held;
 * rotating the field back to what the device would show anyway goes back to automatic (null).
 */
export function pickAfterRotate(up: boolean, automatic: boolean): boolean | null {
  return !up === automatic ? null : !up;
}

export function useFieldDirection(): { up: boolean; rotate: () => void } {
  const automatic = useUprightPhone();
  // The phone preview shows what the team will see, so it neither uses nor changes your own pick.
  const [pick, setPick] = useState(() => (insideFrame() ? null : loadFieldUp()));
  const up = pick ?? automatic;
  return {
    up,
    rotate: () => {
      const next = pickAfterRotate(up, automatic);
      setPick(next);
      if (!insideFrame()) saveFieldUp(next);
    },
  };
}
