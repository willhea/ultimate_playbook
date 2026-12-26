/**
 * Which way the defense is forcing, at a glance: an F with an arrow toward the open side,
 * just behind the thrower (decision #63). It moves with them, and comes and goes with the
 * mark, like the break-side shading.
 */
import type { Vec } from '../model/types';
import { FIELD, type ViewBox } from '../model/field';
import { clamp } from '../model/geometry';

/** How far behind the thrower it is, in player radii. */
const BEHIND = 3.6;
/** From the middle to the F, and to the arrow's tip, in the arrow's own units. */
const REACH = 2.3;

interface Props {
  /** Where the thrower is. */
  thrower: Vec;
  /** Which way the arrow points on the screen. */
  dir: Vec;
  /** The part of the field that's shown. */
  view: ViewBox;
  /** Drawn radius of a player, in yards. */
  radius: number;
  /** The play attacks up the screen, so the field is turned. */
  upright: boolean;
  /** 0–1: how fully the force is shown. */
  strength: number;
}

export function ForceArrow({ thrower, dir, view, radius, upright, strength }: Props) {
  const scale = radius * 0.75;
  const toward = upright ? dir.x : dir.y; // the open side, across the field
  // The F is level with the thrower. Near a sideline, or the edge of the view, the whole arrow stays in sight.
  const room = (REACH + 1.7) * scale;
  const x = Math.max(thrower.x - BEHIND * radius, view.x + 1.6 * scale);
  const y = clamp(thrower.y + toward * REACH * scale, room, FIELD.width - room);
  const angle = Math.round((Math.atan2(dir.y, dir.x) * 180) / Math.PI);
  return (
    <g
      transform={`translate(${x} ${y})${upright ? ' rotate(90)' : ''} scale(${scale})`}
      className="force-arrow"
      style={{ opacity: strength }}
      data-testid="force-arrow"
      aria-hidden="true"
    >
      <text x={-dir.x * REACH} y={-dir.y * REACH} dy="1.25">
        F
      </text>
      <path transform={`rotate(${angle})`} d={`M-0.5,0 H${REACH} M${REACH - 1.4},-1.3 L${REACH},0 L${REACH - 1.4},1.3`} />
    </g>
  );
}
