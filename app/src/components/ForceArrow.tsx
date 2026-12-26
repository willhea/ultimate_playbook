/**
 * Which way the defense is forcing, at a glance: an F with an arrow toward the open side
 * (decision #63). It keeps to the away corner of the end zone being attacked, under the
 * players, and is the same size on the screen however much of the field shows.
 */
import type { Vec } from '../model/types';
import type { ViewBox } from '../model/field';

/** How far the F and the arrow's tip are from the middle, in the arrow's own units. */
const [F_BACK, TIP] = [2.3, 2.3];

interface Props {
  /** Which way the arrow points on the screen. */
  dir: Vec;
  /** The part of the field that's shown. */
  view: ViewBox;
  /** The play attacks up the screen, so the field is turned. */
  upright: boolean;
}

export function ForceArrow({ dir, view, upright }: Props) {
  const scale = upright ? view.h * 0.019 : view.w * 0.011;
  // The corner, measured on the screen: top left when the field is turned, top right under the labels when it isn't.
  const at = upright
    ? { x: view.y + scale * 9.5, y: -view.x - view.w + scale * 5.5 }
    : { x: view.x + view.w - scale * 4, y: view.y + scale * 8.5 };
  const angle = Math.round((Math.atan2(dir.y, dir.x) * 180) / Math.PI);
  return (
    <g transform={`${upright ? 'rotate(90) ' : ''}translate(${at.x} ${at.y}) scale(${scale})`} className="force-arrow" data-testid="force-arrow" aria-hidden="true">
      <text x={-dir.x * F_BACK} y={-dir.y * F_BACK} dy="1.25">
        F
      </text>
      <path transform={`rotate(${angle})`} d={`M-0.5,0 H${TIP} M${TIP - 1.4},-1.3 L${TIP},0 L${TIP - 1.4},1.3`} />
    </g>
  );
}
