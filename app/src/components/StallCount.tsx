/**
 * The stall count, in the corner of the board or 3D, with what the thrower looks for at
 * that count (decisions #56, #57). It turns red at ten, when it's a turnover.
 */
import type { Play } from '../model/types';
import type { PlayView } from '../model/engine';
import { stallView, STALLED, type StallView } from '../model/stall';

const LOOKS: Record<StallView['look'], string> = {
  continuation: 'Continuation',
  downfield: 'Downfield',
  dump: 'Dump',
  punt: 'Punt',
  turnover: 'Turnover',
};

export function StallCount({ play, view }: { play: Play; view: PlayView }) {
  const stall = stallView(play, view);
  if (!stall) return null;
  return (
    <p className={`stall-count ${stall.count >= STALLED ? 'is-out' : ''}`} data-testid="stall">
      Stall <strong>{stall.count}</strong> {LOOKS[stall.look]}
    </p>
  );
}
