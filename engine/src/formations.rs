//! Where players stand: so far, only what defenders need. The starting stacks are still
//! in the app (`app/src/model/formations.ts`).

use crate::field::PLAYER_RADIUS;
use crate::geometry::{Vec2, smoothstep, vec2};
use crate::model::{OpenSide, StackKind};

/// How far a downfield defender starts from their player, centre to centre: about
/// 2 yd of grass between the two circles (decision #29).
pub const GUARD_GAP: f64 = 2.0 * PLAYER_RADIUS + 2.0;

/// The horizontal stack keeps its first, tighter spacing until it's revisited (decision #23).
pub const HORIZONTAL_GUARD_GAP: f64 = 2.7;

/// The spacing a stack's defenders start at.
pub fn guard_gap(stack: StackKind) -> f64 {
    match stack {
        StackKind::Vertical => GUARD_GAP,
        StackKind::Horizontal => HORIZONTAL_GUARD_GAP,
    }
}

/// +1 when the open side is toward y = 40, −1 when it's toward y = 0.
pub fn open_sign(open: OpenSide) -> f64 {
    match open {
        OpenSide::Bottom => 1.0,
        OpenSide::Top => -1.0,
    }
}

/// Where a mark stands: just downfield of the thrower, on the break side.
pub fn mark_spot(thrower: Vec2, open: OpenSide) -> Vec2 {
    vec2(thrower.x + 1.2, thrower.y - 2.4 * open_sign(open))
}

/// Where a downfield defender lines up: on the open side of their player. Level with them
/// near the disc, turning to 45° deep by about 24 yd downfield.
pub fn guard_spot(cutter: Vec2, disc: Vec2, open: OpenSide, gap: f64) -> Vec2 {
    let deep = std::f64::consts::FRAC_PI_4 * smoothstep(8.0, 24.0, cutter.x - disc.x);
    cutter + vec2(gap * deep.sin(), gap * deep.cos() * open_sign(open))
}

/// Where a defender guards someone behind the disc (the dump): downfield of them, shaded
/// toward the disc, halfway between the two. That takes away the upline cut and the around swing.
pub fn dump_guard_spot(dump: Vec2, disc: Vec2, gap: f64) -> Vec2 {
    let shade = unit(disc - dump) + vec2(1.0, 0.0);
    dump + unit(shade) * gap
}

/// The same direction, 1 yd long. No direction stays no direction.
fn unit(v: Vec2) -> Vec2 {
    let length = v.length();
    if length > 0.0 { vec2(v.x / length, v.y / length) } else { v }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defenders_guard_the_open_side_and_play_deep_far_downfield() {
        let disc = vec2(35.0, 20.0);
        let near = guard_spot(vec2(42.0, 20.0), disc, OpenSide::Bottom, 5.0);
        assert_eq!(near, vec2(42.0, 25.0));
        let far = guard_spot(vec2(70.0, 20.0), disc, OpenSide::Top, 5.0);
        assert!((far.x - 70.0 - (20.0 - far.y)).abs() < 1e-9 && far.x > 73.0);
    }

    #[test]
    fn the_dumps_defender_is_downfield_of_them_and_toward_the_disc() {
        let at = dump_guard_spot(vec2(33.0, 10.0), vec2(35.0, 20.0), 5.0);
        assert!(at.x > 35.0 && at.y > 12.0);
    }
}
