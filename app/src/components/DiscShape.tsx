import type { Vec } from '../model/types';

/** A disc on edge is still this thick, as a share of its width. */
const RIM = 0.25;

/**
 * The disc as seen from straight above, turned over by `tilt` (which side its top faces, and
 * how far in radians). A tilted disc looks narrower, and one that's past its edge shows its
 * underside, in another color.
 */
export function DiscShape({ r, tilt }: { r: number; tilt?: Vec }) {
  const roll = tilt ? Math.hypot(tilt.x, tilt.y) : 0;
  const width = Math.max(RIM, Math.abs(Math.cos(roll)));
  const turn = tilt && roll > 0 ? (Math.atan2(tilt.y, tilt.x) * 180) / Math.PI : 0;
  return (
    <g transform={roll > 0 ? `rotate(${turn})` : undefined}>
      <ellipse rx={r * width} ry={r} className={`disc-body ${Math.cos(roll) < 0 ? 'is-underside' : ''}`} />
      <ellipse rx={r * 0.52 * width} ry={r * 0.52} className="disc-ring" />
    </g>
  );
}
