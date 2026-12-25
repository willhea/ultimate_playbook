//! Given a play and a time in seconds, where every player and the disc are and which way each
//! player faces. Nothing here changes anything, so playback, scrubbing and (later) video
//! export all agree.

use crate::defense::DefenseTiming;
use crate::flight::{self, Flight};
use crate::geometry::{
    Vec2, angle_diff, angle_lerp, angle_to, clamp, direction_blend, ease_in_out, normalize_angle, polar, smoothstep,
};
use crate::model::{Frame, Play, PlayerIx, Team, ThrowKind};
use crate::motion::{Motion, Profile};

/// The disc is carried slightly in front of and to the right of the holder.
const HAND_REACH: f64 = 0.95;
const HAND_ANGLE: f64 = 35.0;
/// Paths shorter than this (yards) count as standing still for facing purposes.
const MIN_RUN: f64 = 0.75;
/// The disc is in the air for at least this share of a step.
const MIN_FLIGHT: f64 = 0.1;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PlayerView {
    pub pos: Vec2,
    pub facing: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct DiscView {
    pub pos: Vec2,
    pub in_flight: bool,
    /// 0 on the ground or in hand, up to 1 at the top of a long throw. Used to draw height.
    pub height: f64,
    /// Only a hammer or scoober in the air: which way the disc's top faces, and how far it
    /// has turned from the sky (radians). See `Flight::tilt`.
    pub tilt: Option<Vec2>,
}

impl DiscView {
    fn in_hand(pos: Vec2) -> DiscView {
        DiscView { pos, in_flight: false, height: 0.0, tilt: None }
    }
}

/// One moment of a play.
#[derive(Clone, Debug, PartialEq)]
pub struct PlayView {
    /// In the same order as `Play::players`.
    pub players: Vec<PlayerView>,
    pub disc: DiscView,
    /// Frame being animated into (0 = setup).
    pub index: usize,
    /// Progress through that step, 0–1. 1 means the frame is reached.
    pub u: f64,
}

/// A throw: which one, where and when (seconds into the step) it's released and caught.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ThrowFlight {
    pub kind: Option<ThrowKind>,
    pub from: Vec2,
    pub to: Vec2,
    pub release: f64,
    pub caught: f64,
    /// Average, yd/s. Infinite when there's no time in the air.
    pub speed: f64,
}

/// Where the disc is carried, from the holder's body.
pub fn hand_offset(facing: f64) -> Vec2 {
    polar(facing + HAND_ANGLE, HAND_REACH)
}

/// When the disc leaves the thrower's hand, as a fraction of the step. Never exactly at the
/// start, so the thrower has time to turn.
pub(crate) fn release_in(f: &Frame) -> f64 {
    clamp(f.release, 0.05, 0.95)
}

/// Of the turns equivalent to `d` (d ± 360°), the one closest to the reference turn `reference`.
fn closest_turn(mut d: f64, reference: f64) -> f64 {
    while d - reference > 180.0 {
        d -= 360.0;
    }
    while reference - d > 180.0 {
        d += 360.0;
    }
    d
}

/// Where everyone is, at one moment of a step, while their facing is worked out.
struct Step<'a> {
    playback: &'a Playback,
    /// The step, 1 or later.
    i: usize,
    u: f64,
}

impl Step<'_> {
    /// Blend automatic facing (`live`) with facing set by hand and with the direction of running.
    fn facing(&self, p: PlayerIx, live: f64) -> f64 {
        let Step { playback, i, u } = *self;
        let Playback { play, motion } = playback;
        let from_override = play.frames[i - 1].facing[p];
        let to_override = play.frames[i].facing[p];
        let e = ease_in_out(u);
        let base = match (from_override, to_override) {
            // Both ends set by hand: turn the short way between them, the same way for the whole step.
            (Some(from), Some(to)) => normalize_angle(from + angle_diff(from, to) * e),
            (None, None) => live,
            // One end set by hand, the other automatic (and possibly moving).
            (from, to) => direction_blend(from.unwrap_or(live), to.unwrap_or(live), e),
        };
        if !playback.faces_run(i, p) {
            return base;
        }

        // Turn toward the running direction as the player gets going, and back toward the
        // standing facing as they stop or plant. Someone running on through the end of a
        // step keeps facing (mostly) where they run, turning through the halfway direction
        // between the two legs.
        let step = motion.step(i, p);
        let w0 = playback.run_weight_at(i - 1, p);
        let moment = step.at(u);
        if moment.t < step.delay {
            // A defender reacting late: still carrying on the old way, slowing to a plant (or still standing).
            let anchor = playback.standing_facing(i - 1, p);
            let Some(overrun) = step.overrun else { return if step.waits { base } else { anchor } };
            let turn = angle_diff(anchor, overrun.dir);
            let w = w0 * (1.0 - moment.t / step.delay);
            return normalize_angle(anchor + closest_turn(turn, turn) * w);
        }
        let leg = step.main.path;
        let Profile { ta, td, duration, .. } = step.profile;
        let t = moment.t - step.delay;
        let w_start = if step.delay > 0.0 { 0.0 } else { w0 };
        let w1 = playback.run_weight_at(i, p);
        let run_at_start = if w_start > 0.0 { motion.join(i - 1, p).dir } else { leg.direction(0.0) };
        let run_at_end = if w1 > 0.0 { motion.join(i, p).dir } else { leg.direction(1.0) };
        let mut run = leg.direction(moment.param);
        let mut w = 1.0;
        if t >= duration {
            // Done early (a defender holding the mark they hustled to).
            w = w1;
            run = run_at_end;
        } else if t < ta {
            let f = t / ta;
            w = w_start + (1.0 - w_start) * f;
            run = angle_lerp(run_at_start, run, f);
        } else if t > duration - td {
            let f = (duration - t) / td;
            w = w1 + (1.0 - w1) * f;
            run = angle_lerp(run_at_end, run, f);
        }
        if w >= 1.0 {
            return run;
        }
        // Waiting before the run, or standing after it, they keep watching the play.
        let watching = if t < ta { step.waits } else { step.early };
        if watching {
            return direction_blend(base, run, w);
        }
        // Turning into (or out of) the run can mean a turn of nearly 180°. Blend from
        // the standing facing at that end of the step, and pick the turn direction once
        // from where the run starts (or ends), so the player never flips between turning
        // left and right partway through.
        let starting = t < ta;
        let anchor = playback.standing_facing(if starting { i - 1 } else { i }, p);
        let reference = if starting { run_at_start } else { run_at_end };
        normalize_angle(anchor + closest_turn(angle_diff(anchor, run), angle_diff(anchor, reference)) * w)
    }
}

/// A play ready to be watched: the play and how everyone moves through it, worked out once.
#[derive(Clone, Debug)]
pub struct Playback {
    pub play: Play,
    pub motion: Motion,
}

impl Playback {
    pub fn new(play: Play, timing: DefenseTiming) -> Playback {
        let motion = Motion::new(&play, timing);
        Playback { play, motion }
    }

    /// Time (s) at which each frame is reached.
    pub fn frame_times(&self) -> Vec<f64> {
        let mut total = 0.0;
        let steps = self.play.frames.iter().skip(1).map(|f| {
            total += f.duration;
            total
        });
        std::iter::once(0.0).chain(steps).collect()
    }

    pub fn total_duration(&self) -> f64 {
        self.frame_times().last().copied().unwrap_or(0.0)
    }

    /// Index of the frame exactly at `time`, or None when between frames.
    pub fn frame_at_time(&self, time: f64) -> Option<usize> {
        self.frame_times().iter().position(|t| (t - time).abs() < 1e-6)
    }

    /// Which step `time` falls in, and how far through it.
    pub fn locate(&self, time: f64) -> (usize, f64) {
        if time <= 0.0 || self.play.frames.len() == 1 {
            return (0, 1.0);
        }
        let times = self.frame_times();
        for i in 1..times.len() {
            if time <= times[i] + 1e-9 {
                // Step times are sums of floats, so treat "a hair before step i" as on step i.
                if (time - times[i]).abs() < 1e-9 {
                    return (i, 1.0);
                }
                let d = self.play.frames[i].duration;
                let u = if d > 0.0 { clamp((time - times[i - 1]) / d, 0.0, 1.0) } else { 1.0 };
                return (i, u);
            }
        }
        (times.len() - 1, 1.0)
    }

    /// Position of player `p`, `u` of the way (in time) through the step into frame `i`.
    /// Players carry their speed from one step into the next and plant where they change
    /// direction (see motion.rs).
    pub fn path_pos(&self, i: usize, p: PlayerIx, u: f64) -> Vec2 {
        self.motion.step(i, p).at(u).pos
    }

    fn is_throw_step(&self, i: usize) -> bool {
        i > 0 && self.play.frames[i - 1].holder != self.play.frames[i].holder
    }

    /// When the disc leaves the thrower's hand in step `i`, as a fraction of the step.
    pub fn release_at(&self, i: usize) -> f64 {
        release_in(&self.play.frames[i])
    }

    /// When the receiver catches the disc in step `i`, as a fraction of the step. A receiver
    /// running onto a throw catches it on the run, as they start to slow, then takes a few
    /// steps to stop where the step ends. A receiver standing still (or with their facing set
    /// by hand, or a throw that would be too rushed) catches it as the step ends.
    pub fn catch_at(&self, i: usize) -> f64 {
        if !self.is_throw_step(i) {
            return 1.0;
        }
        let cur = &self.play.frames[i];
        let receiver = cur.holder;
        if !self.faces_run(i, receiver) || cur.duration <= 0.0 {
            return 1.0;
        }
        let m = self.motion.step(i, receiver);
        let p = m.profile;
        // Still running at the end (onto the next step): they catch it as the step ends, at speed.
        if p.v1 > 0.25 * p.vc {
            return 1.0;
        }
        let c = (m.delay + p.duration - p.td) / cur.duration;
        if c >= release_in(cur) + MIN_FLIGHT && c < 1.0 { c } else { 1.0 }
    }

    /// Where the receiver is when they catch the throw in step `i`.
    fn catch_body(&self, i: usize) -> Vec2 {
        self.path_pos(i, self.play.frames[i].holder, self.catch_at(i))
    }

    /// Where the disc is caught in step `i`: in the receiver's hand, on the run or standing.
    fn catch_point(&self, i: usize) -> Vec2 {
        let receiver = self.play.frames[i].holder;
        let c = self.catch_at(i);
        if c >= 1.0 {
            return self.play.frames[i].positions[receiver] + hand_offset(self.static_facing(i, receiver));
        }
        let step = self.motion.step(i, receiver);
        let m = step.at(c);
        m.pos + hand_offset(step.main.path.direction(m.param))
    }

    /// Where the thrower's body is when the disc leaves their hand in step `i`.
    fn release_body(&self, i: usize) -> Vec2 {
        self.path_pos(i, self.play.frames[i - 1].holder, self.release_at(i))
    }

    /// The angle the thrower faces at release: toward where the receiver will catch it.
    fn throw_angle(&self, i: usize) -> f64 {
        angle_to(self.release_body(i), self.catch_body(i), 0.0)
    }

    fn release_point(&self, i: usize) -> Vec2 {
        self.release_body(i) + hand_offset(self.throw_angle(i))
    }

    /// Automatic facing for a player standing at frame `k`.
    pub fn auto_facing(&self, k: usize, p: PlayerIx) -> f64 {
        let f = &self.play.frames[k];
        let pos = f.positions[p];
        let player = &self.play.players[p];

        if player.team == Team::D {
            let target = match player.guards {
                Some(g) => f.positions[g],
                // A defender with the disc and nobody to guard has nothing to look at. The app
                // never makes such a play (and the TypeScript engine can't draw one).
                None if f.holder == p => return 180.0,
                None => self.static_disc(k),
            };
            return angle_to(pos, target, 180.0);
        }
        if p == f.holder {
            // Just caught it: still facing the throw. Otherwise face the attacking end zone.
            if self.is_throw_step(k) {
                return angle_to(pos, self.release_point(k), 0.0);
            }
            return 0.0;
        }
        angle_to(pos, self.static_disc(k), 0.0)
    }

    /// The facing at frame `k` for a player standing there: set by hand, or automatic.
    fn standing_facing(&self, k: usize, p: PlayerIx) -> f64 {
        self.play.frames[k].facing[p].unwrap_or_else(|| self.auto_facing(k, p))
    }

    /// Whether a player turns to face where they run during step `i`.
    fn faces_run(&self, i: usize, p: PlayerIx) -> bool {
        let prev = &self.play.frames[i - 1];
        let cur = &self.play.frames[i];
        let player = &self.play.players[p];
        if cur.facing[p].is_some() {
            return false;
        }
        // A mark shuffling with the thrower keeps facing them rather than turning to run.
        if player.team == Team::D && player.guards == Some(prev.holder) && player.guards == Some(cur.holder) {
            return false;
        }
        (cur.positions[p] - prev.positions[p]).length() >= MIN_RUN
    }

    /// How far a player passing through frame `k` faces where they're running, rather than
    /// their standing facing: 0 for someone who stops there or plants hard, up to 1 for
    /// someone running straight on.
    fn run_weight_at(&self, k: usize, p: PlayerIx) -> f64 {
        if k == 0 || k + 1 >= self.play.frames.len() || self.play.frames[k].facing[p].is_some() {
            return 0.0;
        }
        if !self.faces_run(k, p) || !self.faces_run(k + 1, p) {
            return 0.0;
        }
        self.motion.join(k, p).flow
    }

    /// Player `p`'s facing with the play stopped on frame `k`.
    pub fn static_facing(&self, k: usize, p: PlayerIx) -> f64 {
        let standing = self.standing_facing(k, p);
        let w = self.run_weight_at(k, p);
        if w > 0.0 {
            normalize_angle(standing + angle_diff(standing, self.motion.join(k, p).dir) * w)
        } else {
            standing
        }
    }

    fn static_disc(&self, k: usize) -> Vec2 {
        let f = &self.play.frames[k];
        f.positions[f.holder] + hand_offset(self.static_facing(k, f.holder))
    }

    fn evaluate_frame(&self, k: usize) -> PlayView {
        let f = &self.play.frames[k];
        let players =
            f.positions.iter().enumerate().map(|(p, &pos)| PlayerView { pos, facing: self.static_facing(k, p) });
        PlayView { players: players.collect(), disc: DiscView::in_hand(self.static_disc(k)), index: k, u: 1.0 }
    }

    /// The play `time` seconds in.
    pub fn evaluate(&self, time: f64) -> PlayView {
        let (i, u) = self.locate(time);
        if i == 0 || u >= 1.0 {
            return self.evaluate_frame(i);
        }

        let prev = &self.play.frames[i - 1];
        let cur = &self.play.frames[i];
        let thrower = prev.holder;
        let receiver = cur.holder;
        let throwing = thrower != receiver;
        let r = release_in(cur);
        let c = if throwing { self.catch_at(i) } else { 1.0 };
        let step = Step { playback: self, i, u };

        let positions: Vec<Vec2> = (0..self.play.players.len()).map(|p| self.path_pos(i, p, u)).collect();
        let mut facing: Vec<Option<f64>> = vec![None; positions.len()];

        // 1. Whoever has the disc at the start of the step, since the disc's position depends on them.
        let mut to_catch = 0.0;
        let thrower_facing = if throwing {
            // The thrower squares up to the receiver by the moment of release, whatever they
            // were doing before (running, facing set by hand), so the disc leaves from the
            // same spot the flight starts from.
            to_catch = self.throw_angle(i);
            if u < r {
                let natural = step.facing(thrower, self.auto_facing(i - 1, thrower));
                direction_blend(natural, to_catch, smoothstep(0.0, r, u))
            } else {
                to_catch
            }
        } else {
            let live = angle_lerp(self.auto_facing(i - 1, thrower), self.auto_facing(i, thrower), ease_in_out(u));
            step.facing(thrower, live)
        };
        facing[thrower] = Some(thrower_facing);

        // 2. The disc.
        let disc = if throwing && u >= c {
            // Caught on the run: the receiver has it while they slow to a stop.
            let catching = step.facing(receiver, angle_to(positions[receiver], self.release_point(i), 0.0));
            facing[receiver] = Some(catching);
            DiscView::in_hand(positions[receiver] + hand_offset(catching))
        } else if throwing && u >= r {
            let flight = Flight::new(self.release_point(i), self.catch_point(i), cur.throw_curve);
            let v = (u - r) / (c - r);
            let air = (c - r) * cur.duration;
            DiscView {
                pos: flight.at(flight::progress(v, air)),
                in_flight: true,
                height: flight::height(v, air, cur.throw_kind),
                tilt: flight.tilt(cur.throw_kind, v),
            }
        } else {
            DiscView::in_hand(positions[thrower] + hand_offset(thrower_facing))
        };

        // 3. Everyone else.
        let mut players: Vec<PlayerView> = self
            .play
            .players
            .iter()
            .enumerate()
            .map(|(p, player)| {
                let pos = positions[p];
                let facing = facing[p].unwrap_or_else(|| {
                    let live = if player.team == Team::D {
                        let target = player.guards.map_or(disc.pos, |g| positions[g]);
                        angle_to(pos, target, 180.0)
                    } else if throwing && p == receiver {
                        angle_to(pos, if u < r { disc.pos } else { self.release_point(i) }, 0.0)
                    } else {
                        angle_to(pos, disc.pos, 0.0)
                    };
                    step.facing(p, live)
                });
                PlayerView { pos, facing }
            })
            .collect();

        // After letting go, the thrower eases out of the throw back to their normal facing.
        if throwing && u >= r {
            let natural = step.facing(thrower, angle_to(positions[thrower], disc.pos, to_catch));
            players[thrower].facing = direction_blend(to_catch, natural, smoothstep(r, r + (1.0 - r) * 0.5, u));
        }

        PlayView { players, disc, index: i, u }
    }

    /// The throw in step `i`, for drawing it: where it leaves the hand and where it's caught.
    pub fn throw_geometry(&self, i: usize) -> Option<(Vec2, Vec2)> {
        self.is_throw_step(i).then(|| (self.release_point(i), self.catch_point(i)))
    }

    /// The throw in step `i`: where and when (seconds into the step) it's released and caught,
    /// and its average speed.
    pub fn throw_flight(&self, i: usize) -> Option<ThrowFlight> {
        let (from, to) = self.throw_geometry(i)?;
        let f = &self.play.frames[i];
        let release = release_in(f) * f.duration;
        let caught = self.catch_at(i) * f.duration;
        let length = Flight::new(from, to, f.throw_curve).length();
        let speed = if caught > release { length / (caught - release) } else { f64::INFINITY };
        Some(ThrowFlight { kind: f.throw_kind, from, to, release, caught, speed })
    }
}

#[cfg(test)]
pub(crate) mod testing {
    use super::*;
    use crate::geometry::vec2;
    use crate::model::testing::play;

    /// O1 throws to O7, who runs from `from` to `to`, in one 2-second step. D1 marks.
    pub fn throw_to_a_cut(from: Vec2, to: Vec2) -> Playback {
        let mut p = play(&[
            ("O1", None, &[vec2(35.0, 20.0), vec2(35.0, 20.0)]),
            ("O7", None, &[from, to]),
            ("D1", Some("O1"), &[vec2(37.0, 19.0), vec2(37.0, 19.0)]),
        ]);
        p.frames[1].holder = 1;
        Playback::new(p, DefenseTiming::default())
    }
}

#[cfg(test)]
mod tests {
    use super::testing::throw_to_a_cut;
    use super::*;
    use crate::geometry::{dist, vec2};
    use proptest::prelude::*;

    #[test]
    fn a_receiver_on_the_run_catches_before_the_step_ends() {
        let cut = throw_to_a_cut(vec2(65.0, 20.0), vec2(50.0, 25.0));
        assert!(cut.catch_at(1) < 1.0 && cut.catch_at(1) > cut.release_at(1));
        let standing = throw_to_a_cut(vec2(50.0, 25.0), vec2(50.0, 25.0));
        assert_eq!(standing.catch_at(1), 1.0);
    }

    #[test]
    fn the_disc_is_in_the_air_only_between_the_release_and_the_catch() {
        let cut = throw_to_a_cut(vec2(65.0, 20.0), vec2(50.0, 25.0));
        let (release, caught) = (2.0 * cut.release_at(1), 2.0 * cut.catch_at(1));
        assert!(!cut.evaluate(release - 0.01).disc.in_flight);
        assert!(cut.evaluate((release + caught) / 2.0).disc.in_flight);
        assert!(!cut.evaluate(caught + 0.01).disc.in_flight);
    }

    #[test]
    fn time_before_the_start_or_after_the_end_holds_the_first_or_last_frame() {
        let cut = throw_to_a_cut(vec2(65.0, 20.0), vec2(50.0, 25.0));
        assert_eq!(cut.evaluate(-1.0), cut.evaluate(0.0));
        assert_eq!(cut.evaluate(99.0), cut.evaluate(cut.total_duration()));
    }

    #[test]
    fn a_defender_holding_the_disc_with_nobody_to_guard_still_draws() {
        let mut p = throw_to_a_cut(vec2(65.0, 20.0), vec2(50.0, 25.0)).play;
        p.players[2].guards = None;
        p.frames[0].holder = 2;
        p.frames[1].holder = 2;
        assert_eq!(Playback::new(p, DefenseTiming::default()).evaluate(0.0).players[2].facing, 180.0);
    }

    fn spot() -> impl Strategy<Value = Vec2> {
        (0.0..110.0f64, 0.0..40.0f64).prop_map(|(x, y)| vec2(x, y))
    }

    proptest! {
        /// The disc leaves from the thrower's hand and arrives at the receiver without jumping.
        #[test]
        fn the_disc_never_jumps_at_the_release_or_the_catch(from in spot(), to in spot()) {
            let cut = throw_to_a_cut(from, to);
            for moment in [2.0 * cut.release_at(1), 2.0 * cut.catch_at(1)] {
                let before = cut.evaluate(moment - 1e-7).disc.pos;
                let after = cut.evaluate(moment + 1e-7).disc.pos;
                prop_assert!(dist(before, after) < 0.01, "{moment}: {before:?} {after:?}");
            }
        }
    }
}
