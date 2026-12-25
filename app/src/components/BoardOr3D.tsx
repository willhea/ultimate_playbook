/**
 * The switch between the board and the 3D view (decision #39), used wherever a play is
 * shown. The 3D view loads the first time someone picks it.
 */
import { lazy, Suspense } from 'react';
import type { Play } from '../model/types';

const View3D = lazy(() =>
  import('./View3D').catch(() => ({ default: () => <p className="wait-3d">The 3D view didn’t load. Check your connection, then reload the page.</p> })),
);

export function Play3D({ play, time }: { play: Play; time: number }) {
  return (
    <Suspense fallback={<p className="wait-3d">Loading 3D…</p>}>
      <View3D play={play} time={time} />
    </Suspense>
  );
}

export function ViewSwitch({ in3d, onChange }: { in3d: boolean; onChange: (in3d: boolean) => void }) {
  return (
    <div className="view-switch" role="group" aria-label="Board or 3D">
      <button type="button" aria-pressed={!in3d} onClick={() => onChange(false)}>
        Board
      </button>
      <button type="button" aria-pressed={in3d} onClick={() => onChange(true)}>
        3D
      </button>
    </div>
  );
}
