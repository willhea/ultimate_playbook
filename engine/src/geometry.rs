//! Points, angles and the curves that players and the disc follow.

use serde::{Deserialize, Serialize};
use std::ops::{Add, Mul, Sub};

/// A position or an offset, in yards.
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Vec2 {
    pub x: f64,
    pub y: f64,
}

pub const fn vec2(x: f64, y: f64) -> Vec2 {
    Vec2 { x, y }
}

impl Add for Vec2 {
    type Output = Vec2;
    fn add(self, o: Vec2) -> Vec2 {
        vec2(self.x + o.x, self.y + o.y)
    }
}

impl Sub for Vec2 {
    type Output = Vec2;
    fn sub(self, o: Vec2) -> Vec2 {
        vec2(self.x - o.x, self.y - o.y)
    }
}

impl Mul<f64> for Vec2 {
    type Output = Vec2;
    fn mul(self, s: f64) -> Vec2 {
        vec2(self.x * s, self.y * s)
    }
}

impl Vec2 {
    /// Worked out the way JavaScript's `Math.hypot` does it, to the last digit. When a
    /// player is exactly on a line, that digit can decide which side of it they're on.
    pub fn length(self) -> f64 {
        let max = self.x.abs().max(self.y.abs());
        if max == 0.0 {
            return 0.0;
        }
        let (x, y) = (self.x / max, self.y / max);
        (x * x + y * y).sqrt() * max
    }

    pub fn dot(self, o: Vec2) -> f64 {
        self.x * o.x + self.y * o.y
    }
}

pub fn mid(a: Vec2, b: Vec2) -> Vec2 {
    vec2((a.x + b.x) / 2.0, (a.y + b.y) / 2.0)
}

pub fn dist(a: Vec2, b: Vec2) -> f64 {
    (b - a).length()
}

/// Like `f64::clamp`, but when `lo > hi` the answer is `hi` instead of a panic.
pub fn clamp(x: f64, lo: f64, hi: f64) -> f64 {
    x.max(lo).min(hi)
}

/// A quadratic Bézier curve from `p0` to `p1`, pulled toward the control point `c`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Curve {
    pub p0: Vec2,
    pub c: Vec2,
    pub p1: Vec2,
}

/// How many straight pieces a curve's length is measured along.
const SAMPLES: u32 = 24;

impl Curve {
    /// The curve whose bend is stored as an offset from the midpoint. No bend is a straight line.
    pub fn bent(p0: Vec2, p1: Vec2, bend: Option<Vec2>) -> Curve {
        Curve { p0, c: mid(p0, p1) + bend.unwrap_or_default(), p1 }
    }

    pub fn at(&self, t: f64) -> Vec2 {
        let m = 1.0 - t;
        self.p0 * (m * m) + self.c * (2.0 * m * t) + self.p1 * (t * t)
    }

    /// Direction of travel at `t`, degrees. Falls back to the straight line's direction
    /// where the curve has none (a control point sitting on an end).
    pub fn direction(&self, t: f64) -> f64 {
        let along = (self.c - self.p0) * (2.0 * (1.0 - t)) + (self.p1 - self.c) * (2.0 * t);
        angle_of(along, angle_of(self.p1 - self.p0, 0.0))
    }

    /// Length in yards.
    pub fn length(&self) -> f64 {
        let mut total = 0.0;
        let mut last = self.p0;
        for k in 1..=SAMPLES {
            let p = self.at(f64::from(k) / f64::from(SAMPLES));
            total += dist(last, p);
            last = p;
        }
        total
    }
}

/// The same direction in [0, 360).
pub fn normalize_angle(a: f64) -> f64 {
    ((a % 360.0) + 360.0) % 360.0
}

/// Signed shortest rotation from `a` to `b`, in degrees (−180, 180].
pub fn angle_diff(a: f64, b: f64) -> f64 {
    let d = ((b - a) % 360.0 + 540.0) % 360.0 - 180.0;
    if d == -180.0 { 180.0 } else { d }
}

pub fn angle_lerp(a: f64, b: f64, t: f64) -> f64 {
    normalize_angle(a + angle_diff(a, b) * t)
}

/// Blend two directions by mixing their unit vectors. Unlike `angle_lerp` it never jumps
/// when the two directions are themselves changing over time. A small sideways nudge in the
/// middle of the blend means an exact about-turn (very common: players in a stack stand in a
/// straight line) still rotates smoothly, turning to the left of `a`, instead of flipping
/// all at once.
pub fn direction_blend(a: f64, b: f64, t: f64) -> f64 {
    let ra = a * std::f64::consts::PI / 180.0;
    let rb = b * std::f64::consts::PI / 180.0;
    let nudge = t * (1.0 - t);
    let x = (1.0 - t) * ra.cos() + t * rb.cos() - nudge * ra.sin();
    let y = (1.0 - t) * ra.sin() + t * rb.sin() + nudge * ra.cos();
    if x.hypot(y) < 1e-9 {
        return angle_lerp(a, b, t);
    }
    normalize_angle(y.atan2(x) * 180.0 / std::f64::consts::PI)
}

/// Cubic ease-in-out, so players accelerate and slow down instead of moving like robots.
pub fn ease_in_out(u: f64) -> f64 {
    if u < 0.5 { 4.0 * u * u * u } else { 1.0 - (-2.0 * u + 2.0).powi(3) / 2.0 }
}

/// 0 up to `e0`, 1 from `e1`, easing between them.
pub fn smoothstep(e0: f64, e1: f64, x: f64) -> f64 {
    if e1 <= e0 {
        return if x >= e1 { 1.0 } else { 0.0 };
    }
    let t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Direction from `a` to `b`, or `fallback` when the points coincide.
pub fn angle_to(a: Vec2, b: Vec2, fallback: f64) -> f64 {
    angle_of(b - a, fallback)
}

/// Direction of a vector, or `fallback` when it has no length.
pub fn angle_of(v: Vec2, fallback: f64) -> f64 {
    if v.length() < 1e-6 {
        return fallback;
    }
    normalize_angle(v.y.atan2(v.x) * 180.0 / std::f64::consts::PI)
}

pub fn polar(degrees: f64, r: f64) -> Vec2 {
    let a = degrees * std::f64::consts::PI / 180.0;
    vec2(a.cos() * r, a.sin() * r)
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    #[test]
    fn directions_follow_the_screen() {
        assert_eq!(angle_to(vec2(0.0, 0.0), vec2(5.0, 0.0), 0.0), 0.0);
        assert_eq!(angle_to(vec2(0.0, 0.0), vec2(0.0, 5.0), 0.0), 90.0);
        assert_eq!(angle_to(vec2(3.0, 3.0), vec2(3.0, 3.0), 180.0), 180.0);
    }

    #[test]
    fn a_curve_without_a_bend_is_straight() {
        let c = Curve::bent(vec2(0.0, 0.0), vec2(3.0, 4.0), None);
        assert!((c.length() - 5.0).abs() < 1e-12);
        assert_eq!(c.at(0.5), vec2(1.5, 2.0));
    }

    #[test]
    fn a_bend_makes_the_path_longer_and_starts_it_off_to_that_side() {
        let c = Curve::bent(vec2(0.0, 0.0), vec2(10.0, 0.0), Some(vec2(0.0, 5.0)));
        assert!(c.length() > 10.5);
        assert!(c.direction(0.0) > 0.0 && c.direction(0.0) < 90.0);
        assert!(c.direction(1.0) > 270.0);
    }

    #[test]
    fn an_about_turn_goes_round_to_the_left_instead_of_flipping() {
        assert!((direction_blend(0.0, 180.0, 0.5) - 90.0).abs() < 1e-9);
        assert!(direction_blend(0.0, 180.0, 0.25) < direction_blend(0.0, 180.0, 0.75));
    }

    proptest! {
        #[test]
        fn turning_by_the_difference_arrives(a in -720.0..720.0f64, b in -720.0..720.0f64) {
            let d = angle_diff(a, b);
            prop_assert!(d > -180.0 && d <= 180.0);
            prop_assert!(angle_diff(a + d, b).abs() < 1e-9);
        }

        #[test]
        fn polar_and_angle_of_are_inverses(a in 0.0..360.0f64, r in 0.1..100.0f64) {
            prop_assert!(angle_diff(angle_of(polar(a, r), 0.0), a).abs() < 1e-9);
        }
    }
}
