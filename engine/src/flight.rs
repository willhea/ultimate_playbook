//! How a disc flies, which isn't how a ball flies: it leaves the hand fast and slows down
//! all the way, does most of its curving late, and is past halfway when it's highest.
//!
//! The coach is still settling this, so expect it to change with `flight.ts`.

use crate::geometry::{Vec2, clamp, dist};

/// Where along a throw it's furthest from the straight line, by length (yd): a short throw
/// doesn't have time to slow much, so it bends nearly evenly; a long one turns late.
const TURN_SHORT: (f64, f64) = (20.0, 0.53);
const TURN_LONG: (f64, f64) = (35.0, 0.6);
/// How quickly a disc slows, per second in the air.
const DRAG: f64 = 0.28;
/// Seconds in the air for the highest throw drawn (a huck).
const HANG_FOR_TOP: f64 = 3.0;
const PIECES: u32 = 24;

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
        let at = |k: u32| self.at(f64::from(k) / f64::from(PIECES));
        (1..=PIECES).map(|k| dist(at(k - 1), at(k))).sum()
    }
}

/// How far along the throw the disc is, `v` of the way (in time) through `seconds` in the air.
pub fn progress(v: f64, seconds: f64) -> f64 {
    let k = DRAG * seconds.max(0.0);
    if k < 1e-6 { v } else { (1.0 - (-k * v).exp()) / (1.0 - (-k).exp()) }
}

/// The disc's height, 0–1 (1 = the top of a long huck), `v` of the way through `seconds` in the air.
pub fn height(v: f64, seconds: f64) -> f64 {
    if v <= 0.0 || v >= 1.0 {
        return 0.0;
    }
    4.0 * v * (1.0 - v) * clamp(seconds / HANG_FOR_TOP, 0.15, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::geometry::vec2;

    #[test]
    fn a_disc_slows_down_and_a_long_throw_turns_late() {
        assert!(progress(0.5, 2.5) > 0.55);
        let huck = Flight::new(vec2(40.0, 20.0), vec2(80.0, 20.0), Some(vec2(0.0, 8.0)));
        assert!(huck.at(0.6).y > huck.at(0.5).y && huck.at(0.6).y > huck.at(0.7).y);
        assert!((huck.at(0.6).y - 24.0).abs() < 1e-9);
        assert!((huck.at(1.0) - vec2(80.0, 20.0)).length() < 1e-9);
    }
}
