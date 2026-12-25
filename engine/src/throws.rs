//! The throw words (decisions #25, #36): which throw, its shape and its pace, turned into
//! what a step stores (the bend of the throw and when it's released). Throwers are right-handed.
//!
//! These change a play, so each takes one and gives back a new one.

use crate::defenders::place_defenders;
use crate::defense::DefenseTiming;
use crate::geometry::{Vec2, dist, polar, vec2};
use crate::model::{Play, PlayerIx, ThrowKind};
use crate::motion::leg;
use crate::playback::{Playback, ThrowFlight};
use crate::validate::one_place;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Shape {
    Straight,
    /// Out away from the mark and back in, a little: the everyday throw.
    #[default]
    Slight,
    /// The same, a lot.
    Big,
    /// Inside-out.
    Io,
    /// Outside-in.
    Oi,
}

/// How far each shape of throw swings off a straight line at its widest, as a share of its length.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Swings {
    pub straight: f64,
    pub slight: f64,
    pub big: f64,
    pub io: f64,
    pub oi: f64,
}

/// The amounts of curve the coach chose from (B, `More`; the app's address with #compare=curve).
/// They asked for more than the first try.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Curviness {
    First,
    More,
    Most,
}

/// The one the app uses.
pub const CURVE: Curviness = Curviness::More;

impl Curviness {
    pub fn swings(self) -> Swings {
        match self {
            Curviness::First => Swings { straight: 0.0, slight: 0.04, big: 0.12, io: 0.08, oi: 0.08 },
            Curviness::More => Swings { straight: 0.0, slight: 0.07, big: 0.18, io: 0.12, oi: 0.12 },
            Curviness::Most => Swings { straight: 0.0, slight: 0.1, big: 0.24, io: 0.16, oi: 0.16 },
        }
    }

    fn swing(self, shape: Shape) -> f64 {
        let swings = self.swings();
        match shape {
            Shape::Straight => swings.straight,
            Shape::Slight => swings.slight,
            Shape::Big => swings.big,
            Shape::Io => swings.io,
            Shape::Oi => swings.oi,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Pace {
    Hard,
    Normal,
    Floaty,
    Huck,
}

impl Pace {
    /// Average speed of the disc over its flight, yd/s, from timing 252 real throws (decision #56,
    /// `docs/research/disc-flight.md`): the fastest averaged 18. A huck hangs because it's long, not
    /// because it's slow.
    pub fn speed(self) -> f64 {
        match self {
            Pace::Hard => 17.0,
            Pace::Normal => 13.0,
            Pace::Floaty => 9.0,
            Pace::Huck => 13.0,
        }
    }
}

/// How to throw it. Nothing said is a flick with a slight bend.
#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize)]
pub struct Words {
    pub kind: Option<ThrowKind>,
    pub shape: Option<Shape>,
    /// A bend set by hand, which overrides the shape.
    pub bend: Option<Vec2>,
}

/// How many times to go back and forth between when a throw leaves and where it leaves from.
const ROUNDS: u32 = 10;
/// How many times to halve the range a step's length could be in.
const HALVINGS: u32 = 40;
/// The range starts at this many seconds, or twice the written length if that's more.
const STEP_LENGTHS: (f64, f64) = (0.6, 6.0);

/// The bend (as stored on a step) for a throw from `from` to `to`. None is straight.
///
/// An inside-out flick leaves to the thrower's left (past the mark's low hand) and flattens
/// back right (decision #38). Everything else goes the other way, and a backhand mirrors a
/// flick. A hammer or scoober goes out to the left and drops back right, like a backhand.
pub fn bend(from: Vec2, to: Vec2, kind: ThrowKind, shape: Shape, curve: Curviness) -> Option<Vec2> {
    let length = dist(from, to);
    let swing = curve.swing(shape);
    if swing == 0.0 || length == 0.0 {
        return None;
    }
    let left = vec2((to.y - from.y) / length, -(to.x - from.x) / length);
    let bows_left = (shape == Shape::Io) == (kind == ThrowKind::Flick);
    // A bend is stored as the control point, twice as far out as the curve gets.
    let out = 2.0 * swing * length;
    Some(left * if bows_left { out } else { -out })
}

fn flight(play: &Play, i: usize) -> Option<ThrowFlight> {
    Playback::new(play.clone(), DefenseTiming::default()).throw_flight(i)
}

/// Bend the throw in step `i` to match the words. Done after the release is set, since the
/// throw leaves from the thrower's hand.
pub fn shape_throw(play: &Play, i: usize, words: Words) -> Play {
    let mut out = play.clone();
    if words.kind.is_some() {
        out.frames[i].throw_kind = words.kind;
    }
    if words.bend.is_some() {
        out.frames[i].throw_curve = words.bend;
    } else if let Some(ThrowFlight { from, to, .. }) = flight(&out, i) {
        let kind = words.kind.unwrap_or(ThrowKind::Flick);
        out.frames[i].throw_curve = bend(from, to, kind, words.shape.unwrap_or_default(), CURVE);
    }
    out
}

fn no_throw(i: usize) -> String {
    format!("Step {i}: nobody throws.")
}

/// Release the throw in step `i` so it flies at `speed` yd/s and reaches the receiver when
/// they catch it. An error, in words, when the step is too short for a throw that slow.
pub fn release_for_speed(play: &Play, i: usize, speed: f64, words: Words) -> Result<Play, String> {
    let mut p = play.clone();
    // Where it leaves from depends on when, so settle the two over a few rounds.
    for _ in 0..ROUNDS {
        p = shape_throw(&p, i, words);
        let g = flight(&p, i).ok_or_else(|| no_throw(i))?;
        let length = g.speed * (g.caught - g.release);
        let release = (g.caught - length / speed) / p.frames[i].duration;
        if release < 0.0 {
            return Err(format!(
                "Step {i}: the throw to {} needs {} s in the air at that pace, but they catch it {} s into the step. \
                 Make the step longer or throw it harder.",
                p.players[p.frames[i].holder].id,
                one_place(length / speed),
                one_place(g.caught),
            ));
        }
        if release != p.frames[i].release {
            p.frames[i].release = release;
            // When the disc goes up changes when the defenders react.
            p = place_defenders(&p, DefenseTiming::default());
        }
    }
    Ok(shape_throw(&p, i, words))
}

/// Move a player at the end of step `i`, and in later steps where they hadn't moved yet.
fn move_player(play: &mut Play, i: usize, p: PlayerIx, to: Vec2) {
    const SAME_SPOT: f64 = 0.01;
    let old = std::mem::replace(&mut play.frames[i].positions[p], to);
    for later in &mut play.frames[i + 1..] {
        if dist(later.positions[p], old) > SAME_SPOT {
            break;
        }
        later.positions[p] = to;
    }
}

/// A lead pass released on the plant (decision #36): the thrower lets go as the step starts,
/// at `speed` yd/s, to where the receiver will be. The receiver runs the same way, at the
/// same average speed as written, but only as far as they need: they catch it on the run and
/// stop a few steps later. So the receiver's end spot and the step's length are worked out;
/// everyone else's spots stay as written.
pub fn lead_on_the_plant(play: &Play, i: usize, speed: f64, words: Words) -> Result<Play, String> {
    let receiver = play.frames[i].holder;
    if play.frames[i - 1].holder == receiver {
        return Err(no_throw(i));
    }
    let written = leg(play, DefenseTiming::default(), i, receiver);
    if written.length < 1.0 {
        let id = &play.players[receiver].id;
        return Err(format!("Step {i}: {id} has to be running for a lead pass on the plant."));
    }
    let start = play.frames[i - 1].positions[receiver];
    let run_speed = written.length / written.duration;
    let dir = written.path.direction(0.5);
    let build = |duration: f64| {
        let mut p = play.clone();
        p.frames[i].duration = duration;
        p.frames[i].release = 0.0;
        move_player(&mut p, i, receiver, start + polar(dir, run_speed * duration));
        shape_throw(&place_defenders(&p, DefenseTiming::default()), i, words)
    };
    // A longer step means a longer throw that hangs longer: slower. Find the length that gives this pace.
    let (mut lo, mut hi) = (STEP_LENGTHS.0, STEP_LENGTHS.1.max(written.duration * 2.0));
    for _ in 0..HALVINGS {
        let mid = (lo + hi) / 2.0;
        if flight(&build(mid), i).is_some_and(|g| g.speed > speed) {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    Ok(build((lo + hi) / 2.0))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::playback::testing::throw_to_a_cut;

    fn cut() -> Play {
        throw_to_a_cut(vec2(65.0, 20.0), vec2(50.0, 25.0)).play
    }

    #[test]
    fn an_inside_out_flick_bows_left_and_everything_else_mirrors_it() {
        // Thrown up the field, so the thrower's left is toward y = 0.
        let side = |kind, shape| bend(vec2(40.0, 20.0), vec2(60.0, 20.0), kind, shape, CURVE).map(|b| b.y < 0.0);
        assert_eq!(side(ThrowKind::Flick, Shape::Io), Some(true));
        assert_eq!(side(ThrowKind::Flick, Shape::Slight), Some(false));
        assert_eq!(side(ThrowKind::Backhand, Shape::Io), Some(false));
        assert_eq!(side(ThrowKind::Hammer, Shape::Big), Some(true));
        assert_eq!(side(ThrowKind::Flick, Shape::Straight), None);
    }

    #[test]
    fn a_throw_flies_at_its_pace() {
        // Long enough that neither has to leave right as the step starts.
        let mut play = cut();
        play.frames[1].duration = 2.5;
        for pace in [Pace::Hard, Pace::Normal] {
            let thrown = release_for_speed(&play, 1, pace.speed(), Words::default()).expect("time for it");
            let speed = flight(&thrown, 1).expect("a throw").speed;
            assert!((speed - pace.speed()).abs() < 0.1, "{pace:?}: {speed}");
        }
    }

    #[test]
    fn a_throw_too_slow_for_the_step_is_explained() {
        let problem = release_for_speed(&cut(), 1, 3.0, Words::default()).unwrap_err();
        assert!(problem.starts_with("Step 1: the throw to O7 needs"), "{problem}");
    }

    #[test]
    fn a_lead_on_the_plant_leaves_at_once_and_meets_the_receiver_on_their_way() {
        let thrown = lead_on_the_plant(&cut(), 1, Pace::Normal.speed(), Words::default()).expect("a lead");
        let g = flight(&thrown, 1).expect("a throw");
        assert!((g.speed - Pace::Normal.speed()).abs() < 0.1 && g.release < 0.2);
        // Still on the line from 65,20 through 50,25.
        let end = thrown.frames[1].positions[1];
        assert!(((65.0 - end.x) / 15.0 - (end.y - 20.0) / 5.0).abs() < 1e-9, "{end:?}");
    }
}
