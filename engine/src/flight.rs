//! How a disc flies, which isn't how a ball flies: it leaves the hand fast and slows down
//! all the way, does most of its curving late, and is past halfway when it's highest.
//!
//! Hammers and scoobers fly upside down, with little lift, so they go up and drop like a ball.
//!
//! The coach is still settling the numbers, so expect them to change with `flight.ts`.

use crate::geometry::{Vec2, clamp, dist, vec2};
use crate::model::ThrowKind;

/// Where along a throw it's furthest from the straight line, by length (yd): a short throw
/// doesn't have time to slow much, so it bends nearly evenly; a long one turns late.
const TURN_SHORT: (f64, f64) = (20.0, 0.53);
const TURN_LONG: (f64, f64) = (35.0, 0.6);
/// How quickly a disc slows, per second in the air.
const DRAG: f64 = 0.28;
/// Seconds in the air for the highest throw drawn (a huck).
const HANG_FOR_TOP: f64 = 3.0;
const PIECES: u32 = 24;

/// A throw that goes over the top and flies upside down.
struct Overhead {
    /// Degrees the top of the disc has turned from facing the sky, at the release and at the catch.
    roll: (f64, f64),
    /// How high it gets (0–1) after `hang` seconds in the air. Twice the time is four times the height.
    top: f64,
    hang: f64,
}
/// Leaves the hand on edge and turns over on the way.
const HAMMER: Overhead = Overhead { roll: (95.0, 155.0), hang: 2.1, top: 0.85 };
/// Upside down from the start.
const SCOOBER: Overhead = Overhead { roll: (155.0, 165.0), hang: 1.7, top: 0.38 };

fn overhead(kind: Option<ThrowKind>) -> Option<Overhead> {
    match kind? {
        ThrowKind::Hammer => Some(HAMMER),
        ThrowKind::Scoober => Some(SCOOBER),
        ThrowKind::Flick | ThrowKind::Backhand => None,
    }
}

/// A throw's path along the ground.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Flight {
    from: Vec2,
    to: Vec2,
    /// Twice as far out as the path gets, like a run's bend.
    bend: Option<Vec2>,
    /// Where along the throw it's furthest out, 0–1.
    turn: f64,
}

impl Flight {
    pub fn new(from: Vec2, to: Vec2, bend: Option<Vec2>) -> Flight {
        let ((short, early), (long, late)) = (TURN_SHORT, TURN_LONG);
        let turn = early + (late - early) * clamp((dist(from, to) - short) / (long - short), 0.0, 1.0);
        Flight { from, to, bend, turn }
    }

    /// The point a fraction `s` of the way along.
    pub fn at(&self, s: f64) -> Vec2 {
        let straight = self.from + (self.to - self.from) * s;
        let Some(bend) = self.bend else { return straight };
        let power = self.turn / (1.0 - self.turn);
        let out = |s: f64| s.powf(power) * (1.0 - s);
        straight + bend * (out(s) / out(self.turn) / 2.0)
    }

    /// Yards, along the curve.
    pub fn length(&self) -> f64 {
        self.path().windows(2).map(|ends| dist(ends[0], ends[1])).sum()
    }

    /// The path as points, for drawing it.
    pub fn path(&self) -> Vec<Vec2> {
        (0..=PIECES).map(|k| self.at(f64::from(k) / f64::from(PIECES))).collect()
    }

    /// Where the throw is furthest off the straight line: its bend handle is drawn there.
    pub fn widest(&self) -> Vec2 {
        self.at(self.turn)
    }

    /// How a hammer or scoober is turned over, `v` of the way (in time) through the flight: a
    /// vector toward the side its top faces, as long as the angle in radians. That's the side
    /// the throw bows out to, which is why it drops back the other way. None for other throws.
    pub fn tilt(&self, kind: Option<ThrowKind>, v: f64) -> Option<Vec2> {
        let (start, end) = overhead(kind)?.roll;
        let (way, length) = (self.to - self.from, dist(self.from, self.to));
        if length == 0.0 {
            return None;
        }
        let left = vec2(way.y / length, -way.x / length);
        let bows_right = self.bend.is_some_and(|b| b.x * left.x + b.y * left.y < 0.0);
        let roll = start + (end - start) * clamp(v, 0.0, 1.0);
        Some(left * if bows_right { -roll.to_radians() } else { roll.to_radians() })
    }
}

/// How far along the throw the disc is, `v` of the way (in time) through `seconds` in the air.
pub fn progress(v: f64, seconds: f64) -> f64 {
    let k = DRAG * seconds.max(0.0);
    if k < 1e-6 { v } else { (1.0 - (-k * v).exp()) / (1.0 - (-k).exp()) }
}

/// The disc's height, 0–1 (1 = the top of a long huck), `v` of the way through `seconds` in the air.
pub fn height(v: f64, seconds: f64, kind: Option<ThrowKind>) -> f64 {
    if v <= 0.0 || v >= 1.0 {
        return 0.0;
    }
    let top = overhead(kind).map_or(seconds / HANG_FOR_TOP, |over| over.top * (seconds / over.hang).powi(2));
    4.0 * v * (1.0 - v) * clamp(top, 0.15, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_disc_slows_down_and_a_long_throw_turns_late() {
        assert!(progress(0.5, 2.5) > 0.55);
        let huck = Flight::new(vec2(40.0, 20.0), vec2(80.0, 20.0), Some(vec2(0.0, 8.0)));
        assert!(huck.at(0.6).y > huck.at(0.5).y && huck.at(0.6).y > huck.at(0.7).y);
        assert!((huck.at(0.6).y - 24.0).abs() < 1e-9);
        assert!((huck.at(1.0) - vec2(80.0, 20.0)).length() < 1e-9);
    }

    #[test]
    fn a_disc_leaves_fast_and_slows_down_and_is_highest_past_halfway() {
        assert!(progress(0.1, 2.5) > 1.7 * (1.0 - progress(0.9, 2.5)));
        assert!(progress(0.1, 0.5) < progress(0.1, 2.5));
        assert_eq!(progress(0.0, 2.5), 0.0);
        assert!((progress(1.0, 2.5) - 1.0).abs() < 1e-9);
        // Highest halfway through its time in the air, when it's already more than halfway there.
        assert_eq!(height(0.5, 3.0, None), 1.0);
        assert!(progress(0.5, 3.0) > 0.55);
        assert_eq!((height(0.0, 3.0, None), height(1.0, 3.0, None)), (0.0, 0.0));
    }

    #[test]
    fn a_short_throw_bends_more_evenly_than_a_long_one() {
        let widest = |yards: f64| Flight::new(vec2(40.0, 20.0), vec2(40.0 + yards, 20.0), None).widest().x - 40.0;
        assert!((widest(15.0) / 15.0 - 0.53).abs() < 1e-9 && (widest(40.0) / 40.0 - 0.6).abs() < 1e-9);
    }

    #[test]
    fn a_scoober_is_upside_down_all_the_way_and_a_hammer_goes_higher_than_a_flick() {
        let throw = Flight::new(vec2(40.0, 20.0), vec2(55.0, 20.0), None);
        for v in [0.0, 0.5, 1.0] {
            let turned = throw.tilt(Some(ThrowKind::Scoober), v).expect("turned over").length();
            assert!(turned > 145f64.to_radians());
        }
        assert!(height(0.5, 2.1, Some(ThrowKind::Hammer)) > height(0.5, 2.1, Some(ThrowKind::Flick)) + 0.1);
    }

    #[test]
    fn a_hammer_turns_over_toward_the_side_it_bows_to_and_a_flick_stays_flat() {
        // Thrown toward the attacking end zone, bowing to the thrower's left (up the page).
        let throw = Flight::new(vec2(40.0, 20.0), vec2(65.0, 20.0), Some(vec2(0.0, -6.0)));
        let hammer = |v| throw.tilt(Some(ThrowKind::Hammer), v).expect("turned over");
        assert!(hammer(0.0).y < 0.0 && hammer(0.0).length() < 100f64.to_radians());
        assert!(hammer(1.0).length() > 150f64.to_radians());
        assert_eq!(throw.tilt(Some(ThrowKind::Flick), 0.5), None);
        assert_eq!(throw.tilt(None, 0.5), None);
    }

    #[test]
    fn a_hammer_in_the_air_twice_as_long_goes_four_times_as_high() {
        let top = |seconds| height(0.5, seconds, Some(ThrowKind::Hammer));
        assert!((top(2.0) / top(1.0) - 4.0).abs() < 1e-9);
    }
}
