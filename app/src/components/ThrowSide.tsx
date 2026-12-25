import { throwFlight, type PlayView } from '../model/engine';
import { flightHeight, flightProgress, throwPoint } from '../model/flight';
import { dist } from '../model/geometry';
import type { Play } from '../model/types';
import { HAND_HEIGHT, PEAK } from '../three/track';

const POINTS = 40;
/** Yards: how tall a player is, the space before the thrower, and the height of the picture. */
const TALL = 2;
const ROOM = 3;
const SKY = 8;

/** The throw in step 1 seen from the sideline: how high the disc goes, in the same yards as its distance. `length` is how far the picture reaches. */
export function ThrowSide({ play, view, length }: { play: Play; view: PlayView; length: number }) {
  const g = throwFlight(play, 1);
  if (!g) return null;
  const seconds = g.caught - g.release;
  const bend = play.frames[1].throwCurve;
  const up = (height: number) => -(HAND_HEIGHT + height * PEAK);
  const path = Array.from({ length: POINTS + 1 }, (_, k) => {
    const v = k / POINTS;
    const p = throwPoint(g.from, g.to, bend, flightProgress(v, seconds));
    return `${(p.x - g.from.x).toFixed(2)},${up(flightHeight(v, seconds)).toFixed(2)}`;
  });
  return (
    <svg className="throw-side" viewBox={`${-ROOM} ${-SKY} ${length + ROOM * 2} ${SKY + 1}`} role="img" aria-label="The same throw from the side">
      <line x1={-ROOM} x2={length + ROOM} y1={0} y2={0} className="throw-side-ground" />
      {[0, dist(g.from, g.to)].map((x, k) => (
        <line key={k} x1={x + (k ? 0.7 : -0.7)} x2={x + (k ? 0.7 : -0.7)} y1={-0.4} y2={-TALL + 0.4} className="throw-side-player" />
      ))}
      <polyline points={path.join(' ')} className="throw-side-path" />
      <ellipse cx={view.disc.pos.x - g.from.x} cy={up(view.disc.height)} rx={0.7} ry={0.3} className="throw-side-disc" />
    </svg>
  );
}
