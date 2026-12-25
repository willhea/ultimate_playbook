//! How players move along their paths over time: no stopping between steps, and a quick
//! plant where a run changes direction (decision #24).
//!
//! A player's path in one step is a leg. Along a leg the speed ramps up to a steady running
//! speed, holds, and ramps to its ending speed. Where two legs meet:
//!  - a player who stands still on either side starts or stops there;
//!  - a player running on in about the same direction keeps their speed;
//!  - a sharper change of direction is a plant: the sharper the turn, the slower.
//!
//! Defenders react a beat late (decision #26). When their player starts or plants, a
//! defender carries on the way they were going for the reaction time, slowing to a plant of
//! their own, then runs the rest of their path in what's left of the step.
//!
//! The fraction of a leg covered is the fraction along its curve parameter, not its length,
//! because the automatic defenders' paths are built point for point against their player's.

use crate::defense::DefenseTiming;
use crate::geometry::{Curve, Vec2, angle_diff, angle_lerp, clamp, dist, polar};
use crate::model::{Play, Player, PlayerIx, RunWindow, Team};

/// Seconds to get going from standing, or to come to a stop.
pub const START_RAMP: f64 = 0.6;
/// Seconds to slow into a plant, and again to drive out of it.
pub const PLANT_RAMP: f64 = 0.3;
/// Shorter than this (yards), a path counts as standing still.
const STILL: f64 = 0.05;
/// Speed through a join is never more than this times either leg's average, so every leg
/// can still reach its end in time.
const MAX_JOIN_RATIO: f64 = 1.5;
/// A defender stepping up to mark hustles there at this speed (yd/s), then holds the mark.
pub const MARK_HUSTLE: f64 = 6.0;
/// A change of direction sharper than this (degrees) is a plant that a defender has to read.
pub const PLANT_TURN: f64 = 60.0;
/// A player who moves more than this (yd) in a step is running.
pub const SHIFTED: f64 = 1.0;
/// Rounds of settling the joins, since each leg's steady speed depends on the joins at its ends.
const SETTLE_ROUNDS: usize = 6;

/// A path run in a certain time.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Leg {
    pub path: Curve,
    /// Yards.
    pub length: f64,
    /// Seconds.
    pub duration: f64,
}

impl Leg {
    pub fn new(path: Curve, duration: f64) -> Leg {
        Leg { path, length: path.length(), duration }
    }

    pub fn moves(&self) -> bool {
        self.length > STILL && self.duration > 0.0
    }

    fn average(&self) -> f64 {
        if self.duration > 0.0 { self.length / self.duration } else { 0.0 }
    }

    /// How sharply a run turns from this leg into the next, degrees (180 is straight back).
    pub fn turn_into(&self, next: &Leg) -> f64 {
        angle_diff(self.path.direction(1.0), next.path.direction(0.0)).abs()
    }
}

/// When player `p` runs within step `i`. A defender follows their player's timing, a
/// reaction later at the end. One whose player stands still through a throw to someone else
/// moves when the disc does: from the release.
pub fn run_window(play: &Play, timing: DefenseTiming, i: usize, p: PlayerIx) -> RunWindow {
    let f = &play.frames[i];
    if let Some(own) = f.timing[p] {
        return own;
    }
    let Some(guarded) = play.players[p].guards else { return RunWindow::WHOLE };
    if let Some(theirs) = f.timing[guarded] {
        let late = if f.duration > 0.0 { timing.reaction / f.duration } else { 0.0 };
        return RunWindow { start: theirs.start, end: (theirs.end + late).min(1.0) };
    }
    let before = &play.frames[i - 1];
    let thrown_to_another = before.holder != f.holder && f.holder != guarded;
    // Stepping up to mark someone who just caught it: straight away, even if they throw it on.
    let runs = dist(before.positions[guarded], f.positions[guarded]) > SHIFTED;
    if !thrown_to_another || caught_in(play, i - 1, guarded) || runs {
        return RunWindow::WHOLE;
    }
    RunWindow { start: clamp(f.release, 0.05, 0.6), end: 1.0 }
}

/// True when `p` caught the disc in step `i`.
fn caught_in(play: &Play, i: usize, p: PlayerIx) -> bool {
    i > 0 && play.frames[i].holder == p && play.frames[i - 1].holder != p
}

/// Player `p`'s path in step `i`, as drawn, in the time they run it.
pub fn leg(play: &Play, timing: DefenseTiming, i: usize, p: PlayerIx) -> Leg {
    Leg::new(play.path(i, p), play.frames[i].duration * run_window(play, timing, i, p).share())
}

/// Player `p`'s path in step `i`, as if they took the whole step over it.
pub fn whole_leg(play: &Play, i: usize, p: PlayerIx) -> Leg {
    Leg::new(play.path(i, p), play.frames[i].duration)
}

/// How a player passes through the end of a step.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Join {
    /// yd/s. 0 when the player stands still on either side.
    pub speed: f64,
    /// 1 running straight on, falling to 0 for a full turn back. 0 when standing.
    pub flow: f64,
    /// Direction of running through the join (halfway between the two legs), degrees.
    pub dir: f64,
}

const STANDING: Join = Join { speed: 0.0, flow: 0.0, dir: 0.0 };

/// Seconds to get going and to finish: quicker out of a plant, or into a moving finish.
fn ramps(duration: f64, fast: bool, slow_end: bool) -> (f64, f64) {
    let ta = if fast { PLANT_RAMP } else { START_RAMP };
    let td = if slow_end { START_RAMP } else { PLANT_RAMP };
    if ta + td > duration {
        let s = duration / (ta + td);
        (ta * s, td * s)
    } else {
        (ta, td)
    }
}

/// A leg's speed over time: a ramp from `v0` to `vc` over `ta` seconds, steady, then a ramp
/// to `v1` over `td`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Profile {
    pub v0: f64,
    pub v1: f64,
    pub vc: f64,
    pub ta: f64,
    pub td: f64,
    pub length: f64,
    pub duration: f64,
}

impl Profile {
    /// `planted`: the leg starts from the player's own plant, so they drive out of it
    /// quickly even from a near stop.
    fn new(leg: &Leg, v0: f64, v1: f64, planted: bool) -> Profile {
        let t = leg.duration;
        let (ta, td) = ramps(t, v0 > 0.0 || planted, v1 <= 0.0);
        // The steady speed that covers the leg in time. Join speeds are capped, so it's never negative.
        let vc = if t > 0.0 {
            ((leg.length - (ta * v0) / 2.0 - (td * v1) / 2.0) / (t - ta / 2.0 - td / 2.0)).max(0.0)
        } else {
            0.0
        };
        Profile { v0, v1, vc, ta, td, length: leg.length, duration: t }
    }

    /// Distance covered `t` seconds in.
    pub fn travelled(&self, t: f64) -> f64 {
        let Profile { v0, v1, vc, ta, td, length, duration } = *self;
        if duration <= 0.0 || length <= 0.0 {
            return if t > 0.0 { length } else { 0.0 };
        }
        let t = clamp(t, 0.0, duration);
        let up = t.min(ta);
        let ramp_up = if ta > 0.0 { v0 * up + ((vc - v0) * up * up) / (2.0 * ta) } else { 0.0 };
        if t <= ta {
            return clamp(ramp_up, 0.0, length);
        }
        let steady_end = duration - td;
        let steady = vc * (t.min(steady_end) - ta);
        if t <= steady_end {
            return clamp(ramp_up + steady, 0.0, length);
        }
        let s = t - steady_end;
        let ramp_down = vc * s + ((v1 - vc) * s * s) / (2.0 * td);
        clamp(ramp_up + steady + ramp_down, 0.0, length)
    }

    /// Speed `t` seconds in, yd/s.
    pub fn speed_at(&self, t: f64) -> f64 {
        let Profile { v0, v1, vc, ta, td, duration, .. } = *self;
        if duration <= 0.0 {
            0.0
        } else if t < ta {
            v0 + ((vc - v0) * t) / ta
        } else if t <= duration - td {
            vc
        } else {
            vc + ((v1 - vc) * (t - (duration - td))) / td
        }
    }
}

/// A defender still carrying on the old way before they react.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Overrun {
    pub from: Vec2,
    pub dir: f64,
    pub speed: f64,
}

/// How a player moves in one step.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct StepMotion {
    /// Seconds before the run itself starts: a defender's reaction, otherwise 0.
    pub delay: f64,
    /// What a defender who was running does during the delay. None if they were standing.
    pub overrun: Option<Overrun>,
    /// The run itself, after the delay. It can end early: a defender who hustles up to mark
    /// holds the mark for the rest of the step.
    pub main: Leg,
    pub profile: Profile,
    /// The whole step, seconds.
    pub duration: f64,
    /// Whether they wait before running, and whether they finish before the step does.
    pub waits: bool,
    pub early: bool,
}

/// Where a player is at one moment of a step.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Moment {
    pub pos: Vec2,
    /// How far along the run's curve, 0–1, for the running direction.
    pub param: f64,
    /// Seconds into the step.
    pub t: f64,
}

impl StepMotion {
    /// Where the player is `u` of the way (in time) through the step.
    pub fn at(&self, u: f64) -> Moment {
        let StepMotion { delay, overrun, main, profile, duration, .. } = self;
        if u >= 1.0 || u * duration >= delay + main.duration {
            return Moment { pos: main.path.p1, param: 1.0, t: u.min(1.0) * duration };
        }
        if u <= 0.0 {
            return Moment { pos: overrun.map_or(main.path.p0, |o| o.from), param: 0.0, t: 0.0 };
        }
        let t = u * duration;
        if t < *delay {
            let pos = match overrun {
                None => main.path.p0,
                Some(o) => o.from + polar(o.dir, o.speed * t - (o.speed * t * t) / (2.0 * delay)),
            };
            return Moment { pos, param: 0.0, t };
        }
        let param = if main.length > 0.0 { clamp(profile.travelled(t - delay) / main.length, 0.0, 1.0) } else { 1.0 };
        Moment { pos: main.path.at(param), param, t }
    }
}

/// True when defender `d` has to react to `guarded` in step `i`, so reacts a beat late: the
/// player they guard starts running, or plants. Not while marking (the thrower they guard
/// has the disc), and not for a defender already ahead of the run (a mark as the thrower
/// cuts past, say), who would be run through if they waited.
pub fn chases(play: &Play, i: usize, d: PlayerIx, guarded: PlayerIx) -> bool {
    let before = &play.frames[i - 1];
    let run = whole_leg(play, i, guarded);
    if before.holder == guarded || !run.moves() {
        return false;
    }
    let gap = before.positions[d] - run.path.p0;
    if gap.dot(polar(run.path.direction(0.0), 1.0)) > 0.0 {
        return false;
    }
    // Someone who waited first is starting from standing, whatever they did before.
    let waited = play.frames[i].timing[guarded].is_some_and(|w| w.start > 0.0);
    if waited || i == 1 {
        return true;
    }
    let last = whole_leg(play, i - 1, guarded);
    !last.moves() || last.turn_into(&run) > PLANT_TURN
}

/// How long a defender who chases takes to react: never more than half the step.
pub fn reaction_time(reaction: f64, duration: f64) -> f64 {
    reaction.min(duration / 2.0)
}

/// The farthest a defender can run in `duration` seconds, from a standing start (or out of
/// their own plant) to a stop, never faster than `pace` yd/s.
pub fn reach(duration: f64, planted: bool, pace: f64) -> f64 {
    let (ta, td) = ramps(duration, planted, true);
    (pace * (duration - ta / 2.0 - td / 2.0)).max(0.0)
}

/// A runner's steady speed in a leg, from a standing start (or out of a plant) to a stop.
/// Depends on this leg alone, so changing a later step never moves an earlier defender.
pub fn steady_speed(leg: &Leg, planted: bool) -> f64 {
    let r = reach(leg.duration, planted, 1.0);
    if r > 0.0 { leg.length / r } else { 0.0 }
}

/// How long player `p` takes to react in step `i`. 0 for anyone who doesn't have to.
fn reaction_in(play: &Play, timing: DefenseTiming, i: usize, p: PlayerIx) -> f64 {
    let Player { team: Team::D, guards: Some(guarded), .. } = play.players[p] else { return 0.0 };
    let run = leg(play, timing, i, p);
    if !run.moves() || !chases(play, i, p, guarded) {
        return 0.0;
    }
    reaction_time(timing.reaction, run.duration)
}

/// True when `p` steps up to mark in step `i`: the player they guard caught the disc in the step before.
fn marking(play: &Play, i: usize, p: PlayerIx) -> bool {
    i > 0 && play.players[p].guards.is_some_and(|guarded| caught_in(play, i - 1, guarded))
}

/// How one player moves through the whole play.
#[derive(Clone, Debug)]
pub struct Track {
    /// How they pass through the end of each frame. Standing at the first and the last.
    pub joins: Vec<Join>,
    /// How they move into each frame. The setup's entry is a player standing still.
    pub steps: Vec<StepMotion>,
}

/// Works out one player's track. The legs and the speeds at their ends depend on each
/// other, so `Track::new` settles them together over a few rounds.
struct Settling<'a> {
    play: &'a Play,
    player: PlayerIx,
    /// Each step's leg as drawn.
    base: Vec<Leg>,
    /// Seconds before they run in each step, because they (or, for a defender, their player) wait.
    wait: Vec<f64>,
    /// Whether they finish before the step does.
    early: Vec<bool>,
    /// Seconds before the run starts: the wait, then any late reaction.
    delay: Vec<f64>,
    /// Each step's leg as run: after a late reaction, or hustled to a mark.
    mains: Vec<Leg>,
    overruns: Vec<Option<Overrun>>,
    joins: Vec<Join>,
}

impl Settling<'_> {
    fn start_speed(&self, i: usize) -> f64 {
        if self.delay[i] > 0.0 { 0.0 } else { self.joins[i - 1].speed }
    }

    /// Whether the player arrives before the step ends and stands there (or holds the mark).
    fn holds(&self, k: usize) -> bool {
        self.early[k] || (self.delay[k] == self.wait[k] && self.mains[k].duration < self.base[k].duration)
    }

    /// Whether the player waits at the start of the step after frame `k`. None at the last frame.
    fn waits_after(&self, k: usize) -> Option<bool> {
        self.wait.get(k + 1).map(|w| *w > 0.0)
    }

    /// Whether the player reads a plant late in the step after frame `k`.
    fn reacting(&self, k: usize) -> bool {
        self.waits_after(k) == Some(false) && self.delay[k + 1] > 0.0
    }

    /// The run itself in step `i`, given how fast the player comes into it.
    fn remake(&mut self, i: usize) {
        if self.delay[i] == 0.0 {
            return;
        }
        let Leg { path: base, duration, .. } = self.base[i];
        let Join { speed, dir, .. } = self.joins[i - 1];
        let (from, overrun) = if speed > 0.0 {
            let from = base.p0 + polar(dir, (speed * self.delay[i]) / 2.0);
            (from, Some(Overrun { from: base.p0, dir, speed }))
        } else {
            (base.p0, None)
        };
        self.overruns[i] = overrun;
        let bend = self.play.frames[i].curves[self.player];
        self.mains[i] = {
            let left = duration - (self.delay[i] - self.wait[i]);
            Leg::new(Curve::bent(from, base.p1, bend), left.min(self.mains[i].duration))
        };
    }

    /// The fastest the player can pass through frame `k` and still finish both legs on time.
    fn cap(&self, k: usize) -> f64 {
        let before = self.mains[k].average();
        MAX_JOIN_RATIO * if self.reacting(k) { before } else { before.min(self.mains[k + 1].average()) }
    }

    /// The steady speed of the leg into frame `k`, with the joins as they are now.
    fn steady_into(&self, k: usize) -> f64 {
        let planted = self.overruns[k].is_some();
        Profile::new(&self.mains[k], self.start_speed(k), self.joins[k].speed, planted).vc
    }

    /// The join at frame `k`. The first round goes by average speeds; later ones by steady speeds.
    fn settle(&self, k: usize, steady: bool) -> Join {
        let a = &self.mains[k];
        if !a.moves() || self.holds(k) || self.waits_after(k) == Some(true) {
            return STANDING;
        }
        let in_dir = a.path.direction(1.0);
        if self.reacting(k) {
            // Reading the plant late: no plant here, just carry on.
            let target = if steady { self.steady_into(k) } else { a.average() };
            return Join { speed: target.min(self.cap(k)), flow: 1.0, dir: in_dir };
        }
        let b = &self.mains[k + 1];
        if !b.moves() {
            return STANDING;
        }
        let out_dir = b.path.direction(0.0);
        let turn = angle_diff(in_dir, out_dir).abs().to_radians();
        let flow = ((1.0 + turn.cos()) / 2.0).powi(2);
        let target = if steady {
            let out_of = Profile::new(b, self.joins[k].speed, self.joins[k + 1].speed, false).vc;
            (self.steady_into(k) + out_of) / 2.0
        } else {
            (a.average() + b.average()) / 2.0
        };
        Join { speed: flow * target.min(self.cap(k)), flow, dir: angle_lerp(in_dir, out_dir, 0.5) }
    }
}

impl Track {
    pub fn new(play: &Play, timing: DefenseTiming, player: PlayerIx) -> Track {
        let n = play.frames.len();
        let spot = play.frames[0].positions[player];
        let still = Leg::new(Curve::bent(spot, spot, None), 0.0);
        let windows: Vec<RunWindow> =
            (0..n).map(|i| if i > 0 { run_window(play, timing, i, player) } else { RunWindow::WHOLE }).collect();
        let wait: Vec<f64> = windows.iter().zip(&play.frames).map(|(w, f)| w.start * f.duration).collect();
        let base: Vec<Leg> = (0..n).map(|i| if i > 0 { leg(play, timing, i, player) } else { still }).collect();
        // A defender stepping up to mark gets there as fast as they can, then holds it.
        let mains = base
            .iter()
            .enumerate()
            .map(|(i, b)| {
                if b.moves() && marking(play, i, player) {
                    Leg { duration: b.duration.min(START_RAMP + b.length / MARK_HUSTLE), ..*b }
                } else {
                    *b
                }
            })
            .collect();
        let mut s = Settling {
            play,
            player,
            delay: wait
                .iter()
                .enumerate()
                .map(|(i, w)| if i > 0 { w + reaction_in(play, timing, i, player) } else { 0.0 })
                .collect(),
            wait,
            early: windows.iter().map(|w| w.end < 1.0).collect(),
            base,
            mains,
            overruns: vec![None; n],
            joins: vec![STANDING; n],
        };

        for round in 0..SETTLE_ROUNDS {
            for i in 1..n {
                s.remake(i);
            }
            for k in 1..n.saturating_sub(1) {
                s.joins[k] = s.settle(k, round > 0);
            }
        }
        // Make every leg agree with the final speeds, front to back, keeping each join
        // within reach of both its legs.
        for k in 1..n {
            s.remake(k);
            if k < n - 1 {
                s.joins[k].speed = s.joins[k].speed.min(s.cap(k));
            }
        }

        let steps = (0..n)
            .map(|i| {
                let (v0, v1) = if i > 0 { (s.start_speed(i), s.joins[i].speed) } else { (0.0, 0.0) };
                StepMotion {
                    delay: s.delay[i],
                    overrun: s.overruns[i],
                    main: s.mains[i],
                    profile: Profile::new(&s.mains[i], v0, v1, s.overruns[i].is_some()),
                    duration: if i > 0 { play.frames[i].duration } else { 0.0 },
                    waits: windows[i].start > 0.0,
                    early: s.early[i],
                }
            })
            .collect();
        Track { joins: s.joins, steps }
    }
}

/// How everyone moves through a play, worked out once.
#[derive(Clone, Debug)]
pub struct Motion {
    tracks: Vec<Track>,
}

impl Motion {
    pub fn new(play: &Play, timing: DefenseTiming) -> Motion {
        Motion { tracks: (0..play.players.len()).map(|p| Track::new(play, timing, p)).collect() }
    }

    /// How player `p` passes through frame `k`: starts, stops, runs on, or plants.
    pub fn join(&self, k: usize, p: PlayerIx) -> Join {
        self.tracks[p].joins[k]
    }

    /// How player `p` moves in step `i`.
    pub fn step(&self, i: usize, p: PlayerIx) -> &StepMotion {
        &self.tracks[p].steps[i]
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::geometry::vec2;
    use crate::model::testing::play;
    use proptest::prelude::*;

    /// One player running from (70, 20) through two more spots, 2 s each.
    fn two_legs(first: Vec2, second: Vec2) -> Track {
        Track::new(&play(&[("O7", None, &[vec2(70.0, 20.0), first, second])]), DefenseTiming::default(), 0)
    }

    #[test]
    fn a_player_who_runs_straight_on_keeps_their_speed() {
        let t = two_legs(vec2(80.0, 20.0), vec2(90.0, 20.0));
        assert!((t.joins[1].speed - t.steps[1].profile.vc).abs() < 0.01);
        assert!(t.joins[1].speed > 5.0);
    }

    #[test]
    fn the_sharper_the_turn_the_bigger_the_slowdown_but_never_a_dead_stop() {
        let slight = two_legs(vec2(80.0, 20.0), vec2(89.4, 23.4)).joins[1].speed;
        let square = two_legs(vec2(80.0, 20.0), vec2(80.0, 30.0)).joins[1].speed;
        let back = two_legs(vec2(80.0, 20.0), vec2(72.9, 27.1)).joins[1].speed;
        assert!(slight > square && square > back && back > 0.0, "{slight} {square} {back}");
    }

    #[test]
    fn a_player_stops_where_they_stand_still_next() {
        let t = two_legs(vec2(80.0, 20.0), vec2(80.0, 20.0));
        assert_eq!(t.joins[1].speed, 0.0);
        assert_eq!(t.steps[1].profile.ta, START_RAMP);
    }

    #[test]
    fn a_defender_reads_a_cut_late_but_not_one_already_ahead_of_it() {
        let o1 = [vec2(35.0, 20.0), vec2(35.0, 20.0)];
        let cut = [vec2(60.0, 20.0), vec2(50.0, 20.0)];
        let late = |from: Vec2| {
            let d = [from, vec2(53.0, 22.0)];
            let p = play(&[("O1", None, &o1), ("O7", None, &cut), ("D7", Some("O7"), &d)]);
            Track::new(&p, DefenseTiming::default(), 2).steps[1].delay
        };
        assert_eq!(late(vec2(63.0, 22.0)), 0.35);
        assert_eq!(late(vec2(57.0, 22.0)), 0.0);
    }

    #[test]
    fn a_player_can_wait_run_and_then_stand_within_a_step() {
        let mut p = play(&[("O7", None, &[vec2(70.0, 20.0), vec2(80.0, 20.0)])]);
        p.frames[1].timing[0] = Some(RunWindow { start: 0.25, end: 0.75 });
        let step = Track::new(&p, DefenseTiming::default(), 0).steps[1];
        assert_eq!(step.at(0.25).pos, vec2(70.0, 20.0));
        assert!(step.at(0.5).pos.x > 71.0 && step.at(0.5).pos.x < 79.0);
        assert_eq!(step.at(0.75).pos, vec2(80.0, 20.0));
    }

    fn spot() -> impl Strategy<Value = Vec2> {
        (0.0..110.0f64, 0.0..40.0f64).prop_map(|(x, y)| vec2(x, y))
    }

    proptest! {
        /// Whatever the run, everyone is where the play says at the end of every step,
        /// and never goes backwards along their path.
        #[test]
        fn every_leg_is_covered_exactly_in_time(o in prop::collection::vec(spot(), 5), d in prop::collection::vec(spot(), 5)) {
            let still = [vec2(35.0, 20.0); 5];
            let p = play(&[("O1", None, &still), ("O7", None, &o), ("D7", Some("O7"), &d)]);
            let motion = Motion::new(&p, DefenseTiming::default());
            for i in 1..5 {
                for ix in 0..3 {
                    let s = motion.step(i, ix);
                    prop_assert!((s.profile.travelled(s.main.duration) - s.main.length).abs() < 1e-6);
                    let mut last = 0.0;
                    for k in 1..=20 {
                        let now = s.profile.travelled(s.main.duration * f64::from(k) / 20.0);
                        prop_assert!(now >= last - 1e-9);
                        last = now;
                    }
                    prop_assert_eq!(s.at(1.0).pos, p.frames[i].positions[ix]);
                }
            }
        }

        /// Nobody changes speed in an instant: each step starts at the speed the last one ended.
        #[test]
        fn speed_carries_over_from_step_to_step(o in prop::collection::vec(spot(), 5), d in prop::collection::vec(spot(), 5)) {
            let still = [vec2(35.0, 20.0); 5];
            let p = play(&[("O1", None, &still), ("O7", None, &o), ("D7", Some("O7"), &d)]);
            let motion = Motion::new(&p, DefenseTiming::default());
            for i in 1..4 {
                for ix in 0..3 {
                    let end = motion.step(i, ix).profile;
                    let next = motion.step(i + 1, ix);
                    let start = next.overrun.map_or(next.profile.speed_at(0.0), |o| o.speed);
                    prop_assert!((end.speed_at(end.duration) - start).abs() < 1e-9);
                }
            }
        }
    }
}
