/** The stall count, in the corner of the board or 3D: just the number, redder as it gets closer to ten (decision #61). */
import type { CSSProperties } from 'react';
import type { Play } from '../model/types';
import type { PlayView } from '../model/engine';
import { stallCount, STALLED } from '../model/stall';

export function StallCount({ play, view }: { play: Play; view: PlayView }) {
  const count = stallCount(play, view);
  if (count === null) return null;
  const heat = `${Math.round(((count - 1) / (STALLED - 1)) * 100)}%`;
  return (
    <p className="stall-count" role="img" aria-label={`Stall count ${count}`} style={{ '--heat': heat } as CSSProperties} data-testid="stall">
      {count}
    </p>
  );
}
