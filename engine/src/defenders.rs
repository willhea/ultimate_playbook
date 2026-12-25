//! Automatic defenders (spec E-8). A defender who guards someone follows them from step to
//! step, so building a play only takes moving the offense:
//!
//! - While the disc is in the air to their player, the defender stays on their side of them
//!   (decision #27). In the step **after** the catch they step up to **mark**, unless the
//!   catch was a score: then the play is over.
//! - When their player cuts, the defender **chases**: a step behind, along the run.
//! - When the disc moves, or their player shifts without cutting, the defender takes up
//!   their **position** again, from their player, the disc and the open side. They go as far
//!   toward it as they can run, so after a long gain they're still getting back.
//! - Otherwise the defender **keeps the same spacing** they had at the end of the last step.
//!
//! A defender dragged in a step is placed *by hand* for that step. The setup is always
//! where the coach put everyone.

use crate::defense::DefenseTiming;
use crate::field::{GOAL_LINE, LENGTH, MARGIN, PLAYER_RADIUS, WIDTH};
use crate::formations::{GUARD_GAP, dump_guard_spot, guard_gap, guard_spot, mark_spot};
use crate::geometry::{Curve, Vec2, clamp, dist, mid, polar, vec2};
use crate::model::{Play, PlayerIx, RunWindow, Team};
use crate::motion::{SHIFTED, chases, leg, reach, reaction_time, run_window, steady_speed, whole_leg};

/// A player who moves more than this in a step is running.
const RUN: f64 = SHIFTED;
/// A player running at least this fast (yd/s, on average) is cutting; slower, they're shifting.
const CUT_SPEED: f64 = 5.0;
/// How fast a defender runs to get back into position, yd/s.
const RECOVER_SPEED: f64 = 7.5;
/// A handler at least this far behind the disc (yd) is guarded like the dump.
const BEHIND: f64 = 1.0;
/// How far behind a running player their defender ends up: a step behind, with the circles
/// just clear of each other.
pub const TRAIL: f64 = 2.0 * PLAYER_RADIUS + 0.5;
/// Spacing up to this is close guarding: the defender swings around their player rather than
/// passing through them.
const CLOSE: f64 = GUARD_GAP + 1.0;
/// Spots or bends closer than this (yards) count as the same.
const SAME: f64 = 0.05;

/// Where an automatic defender ends a step, and the bend of their path there.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Move {
    pub to: Vec2,
    pub bend: Option<Vec2>,
}

/// What an automatic defender needs to know to chase a player who starts or plants
/// (decision #26).
#[derive(Clone, Copy, Debug)]
struct Chase {
    timing: DefenseTiming,
    /// Their player's running speed in the step, yd/s (see `steady_speed`).
    runner_speed: f64,
    /// When in the step the defender runs.
    window: RunWindow,
}

/// Every defender who guards someone, with the player they guard, in the play's order.
pub fn guarding(play: &Play) -> impl Iterator<Item = (PlayerIx, PlayerIx)> + '_ {
    play.players.iter().enumerate().filter(|(_, p)| p.team == Team::D).filter_map(|(d, p)| Some((d, p.guards?)))
}

/// True when `p` caught the disc in the step before step `i`, so their defender steps up to
/// mark them in step `i`. A catch in the end zone being attacked is a score, and nobody
/// marks after it.
fn caught_just_before(play: &Play, i: usize, p: PlayerIx) -> bool {
    if i < 2 {
        return false; // the setup's mark is placed by hand
    }
    let caught = play.frames[i - 1].holder == p && play.frames[i - 2].holder != p;
    caught && play.frames[i - 1].positions[p].x < GOAL_LINE
}

/// How a defender chases `guarded` in step `i`: the timing and their player's speed (which
/// no defender changes).
fn chase_in(play: &Play, timing: DefenseTiming, i: usize, d: PlayerIx, guarded: PlayerIx) -> Chase {
    let waited = play.frames[i].timing[guarded].is_some_and(|w| w.start > 0.0);
    let planted = !waited && i > 1 && leg(play, timing, i - 1, guarded).moves();
    let runner_speed = steady_speed(&leg(play, timing, i, guarded), planted);
    Chase { timing, runner_speed, window: run_window(play, timing, i, d) }
}

/// Where a defender who was running gets to while still reacting: the same overrun the
/// animation shows, from how they came into the step. None if they weren't running.
fn carried_on(play: &Play, i: usize, d: PlayerIx, delay: f64) -> Option<Vec2> {
    if i < 2 || play.frames[i - 1].duration <= 0.0 {
        return None;
    }
    let before = play.frames[i - 2].positions[d];
    let d0 = play.frames[i - 1].positions[d];
    if dist(before, d0) <= RUN {
        return None;
    }
    let last = whole_leg(play, i - 1, d);
    Some(d0 + polar(last.path.direction(1.0), (last.length / last.duration) * delay * 0.5))
}

/// How a defender runs to where they'd like to be.
#[derive(Clone, Copy, Debug)]
struct Dash {
    /// Whether they react a beat late, carrying on the way they were going first.
    late: bool,
    /// The fastest they go, yd/s.
    speed: f64,
}

/// Where a defender can get to by the end of step `i`, given where they'd like to be
/// (`to`). If they can't get there in the time, they end short of it: the ground they lost.
fn as_far_as_they_can(play: &Play, i: usize, d: PlayerIx, to: Vec2, chase: Chase, dash: Dash) -> Vec2 {
    let duration = play.frames[i].duration * chase.window.share();
    let delay = if dash.late { reaction_time(chase.timing.reaction, duration) } else { 0.0 };
    let carried = if dash.late && chase.window.start == 0.0 { carried_on(play, i, d, delay) } else { None };
    let from = carried.unwrap_or(play.frames[i - 1].positions[d]);
    let most = reach(duration - delay, carried.is_some(), dash.speed);
    let w = to - from;
    // Running straight at where they want to be, they get this far.
    if w.length() <= most { to } else { from + w * (most / w.length()) }
}

/// Whether a defender goes back into position in step `i`, rather than chasing a cut or
/// keeping their spacing.
fn takes_position(play: &Play, i: usize, guarded: PlayerIx, chase: Chase) -> bool {
    let (before, f) = (&play.frames[i - 1], &play.frames[i]);
    if f.holder == guarded {
        return false; // chasing the receiver, or marking
    }
    let run = dist(before.positions[guarded], f.positions[guarded]);
    if run <= RUN {
        return before.holder != f.holder;
    }
    let time = f.duration * f.timing[guarded].unwrap_or(RunWindow::WHOLE).share();
    chase.runner_speed > 0.0 && run / time < CUT_SPEED
}

/// The spot to guard `guarded` at the end of step `i`, from where the disc is then. After a
/// score the disc's last spot counts: there's no next throw to guard.
fn position_on(play: &Play, i: usize, guarded: PlayerIx) -> Vec2 {
    let disc_at = |k: usize| play.frames[k].positions[play.frames[k].holder];
    let disc = if disc_at(i).x >= GOAL_LINE { disc_at(i - 1) } else { disc_at(i) };
    let player = play.frames[i].positions[guarded];
    let gap = guard_gap(play.stack);
    // Handlers start level with the disc or behind it; everyone else came from the stack.
    let handler = play.frames[0].positions[guarded].x <= disc_at(0).x;
    if handler && player.x <= disc.x - BEHIND {
        dump_guard_spot(player, disc, gap)
    } else {
        guard_spot(player, disc, play.open, gap)
    }
}

/// Where a defender going back into position gets to by the end of step `i`. Still on the
/// way, they're beside their player, not on top of them.
fn recover(play: &Play, i: usize, d: PlayerIx, guarded: PlayerIx, chase: Chase) -> Vec2 {
    let player = play.frames[i].positions[guarded];
    let dash = Dash { late: chases(play, i, d, guarded), speed: RECOVER_SPEED };
    let to = as_far_as_they_can(play, i, d, position_on(play, i, guarded), chase, dash);
    let beside = to - player;
    if beside.length() >= TRAIL {
        return to;
    }
    let before = &play.frames[i - 1].positions;
    let way = if beside.length() > SAME { beside } else { before[d] - before[guarded] };
    let length = way.length();
    player + way * (TRAIL / if length > 0.0 { length } else { 1.0 })
}

/// Off the field by a couple of yards at most, like the players.
fn near_field(p: Vec2) -> Vec2 {
    let near = |v: f64, size: f64| clamp(v, -MARGIN + 1.0, size + MARGIN - 1.0);
    vec2(near(p.x, LENGTH), near(p.y, WIDTH))
}

/// A step behind a runner going from `o0` to `o1`, angled toward the side of the run the
/// defender started on (`d0`), the way a defender chases without running through their player.
fn trail_spot(o0: Vec2, oc: Vec2, o1: Vec2, d0: Vec2) -> Vec2 {
    let raw = o1 - oc;
    let length = raw.length();
    let h = raw * (1.0 / if length > 0.0 { length } else { 1.0 });
    let g = d0 - o0;
    let side = if h.x * g.y - h.y * g.x < 0.0 { -1.0 } else { 1.0 };
    // −h turned 45° toward that side, length √2
    let back = vec2(-h.x - side * h.y, -h.y + side * h.x);
    o1 + back * (TRAIL / std::f64::consts::SQRT_2)
}

/// True if a defender running straight from `d0` to `d1` stays clear of their player all the way.
fn straight_is_clear(run: Curve, d0: Vec2, d1: Vec2) -> bool {
    (1..24).all(|k| {
        let t = f64::from(k) / 24.0;
        dist(d0 + (d1 - d0) * t, run.at(t)) >= 2.0 * PLAYER_RADIUS
    })
}

/// The bend that takes a defender from `d0` to `to` along their player's `run`, with the
/// spacing between them turning smoothly from the old spacing to the new one, so the
/// defender goes round their player. None when that's as good as straight.
fn bend_round(run: Curve, d0: Vec2, to: Vec2) -> Option<Vec2> {
    let Curve { p0: o0, c: oc, p1: o1 } = run;
    let g0 = d0 - o0;
    let g1 = to - o1;
    let r0 = g0.length();
    let r1 = g1.length();
    let gc = if r0 < SAME || r1 < SAME || r0 > CLOSE || r1 > CLOSE {
        mid(g0, g1)
    } else {
        // A quadratic curve's control point that keeps the spacing near r all the way round.
        let r = (r0 + r1) / 2.0;
        let s = g0 * (1.0 / r0) + g1 * (1.0 / r1);
        let mut cos_half = s.length() / 2.0;
        let mut toward = if cos_half < 1e-6 { vec2(-g0.y / r0, g0.x / r0) } else { s * (1.0 / s.length()) };
        // Chasing a runner to the far side of them, swing round behind them, not across their path.
        if dist(o0, o1) > RUN && cos_half < 0.5 && toward.dot(o1 - o0) > 0.0 {
            toward = toward * -1.0;
            cos_half = -cos_half;
        }
        toward * (2.0 * r - r * cos_half)
    };
    let bend = (oc + gc) - mid(d0, to);
    if bend.length() < SAME { None } else { Some(bend) }
}

/// Where automatic defender `d`, guarding `guarded`, ends step `i`, given where everyone
/// was before it.
fn guard_move(play: &Play, i: usize, d: PlayerIx, guarded: PlayerIx, chase: Chase) -> Move {
    let o0 = play.frames[i - 1].positions[guarded];
    let o1 = play.frames[i].positions[guarded];
    let d0 = play.frames[i - 1].positions[d];
    let run = play.path(i, guarded);

    let to = if caught_just_before(play, i, guarded) {
        mark_spot(o1, play.open)
    } else if takes_position(play, i, guarded, chase) {
        recover(play, i, d, guarded, chase)
    } else if dist(o0, o1) > RUN {
        let spot = trail_spot(o0, run.c, o1, d0);
        // Reacting late, the defender may not get there: they end the cut further behind.
        if chase.runner_speed > 0.0 && chases(play, i, d, guarded) {
            // Never faster than `pace` times their player's speed.
            let dash = Dash { late: true, speed: chase.timing.pace * chase.runner_speed };
            as_far_as_they_can(play, i, d, spot, chase, dash)
        } else {
            spot
        }
    } else {
        o1 + (d0 - o0)
    };
    let to = near_field(to);

    // Straight when that's safe: defenders cut in straight lines too (decision #24).
    let bend = if straight_is_clear(run, d0, to) { None } else { bend_round(run, d0, to) };
    Move { to, bend }
}

/// Recompute every automatic defender in every step after the setup. Those placed by hand
/// stay where they are.
pub fn place_defenders(play: &Play, timing: DefenseTiming) -> Play {
    let mut placed = play.clone();
    for i in 1..play.frames.len() {
        for (d, guarded) in guarding(play) {
            if play.frames[i].manual[d] {
                continue;
            }
            // Speeds come from the play as given; positions from the steps placed so far.
            let chase = chase_in(play, timing, i, d, guarded);
            let Move { to, bend } = guard_move(&placed, i, d, guarded, chase);
            placed.frames[i].positions[d] = to;
            placed.frames[i].curves[d] = bend;
        }
    }
    placed
}

/// True when a defender is already where automatic placement would put them.
fn same_move(auto: Move, to: Vec2, bend: Option<Vec2>) -> bool {
    dist(auto.to, to) < SAME
        && match (auto.bend, bend) {
            (Some(a), Some(b)) => dist(a, b) < SAME,
            (a, b) => a.is_none() && b.is_none(),
        }
}

/// Plays saved before automatic defenders (version 1) had every defender placed by hand.
/// These are the (step, defender) pairs to mark as placed by hand, because automatic
/// placement would move them, so that old plays look exactly as they did.
pub fn placed_by_hand(play: &Play, timing: DefenseTiming) -> Vec<(usize, PlayerIx)> {
    let mut by_hand = Vec::new();
    for (i, frame) in play.frames.iter().enumerate().skip(1) {
        for (d, guarded) in guarding(play) {
            let auto = guard_move(play, i, d, guarded, chase_in(play, timing, i, d, guarded));
            if !frame.manual[d] && !same_move(auto, frame.positions[d], frame.curves[d]) {
                by_hand.push((i, d));
            }
        }
    }
    by_hand
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::OpenSide;
    use crate::model::testing::play;
    use proptest::prelude::*;

    const KEEPS_UP: DefenseTiming = DefenseTiming { reaction: 0.0, pace: 1.0 };
    const THROWER: [Vec2; 3] = [vec2(35.0, 20.0); 3];

    /// O1 has the disc; D7 guards O7. Spots are for the setup and two steps.
    fn cut(o7: [Vec2; 3], d7: Vec2) -> Play {
        play(&[("O1", None, &THROWER), ("O7", None, &o7), ("D7", Some("O7"), &[d7; 3])])
    }

    #[test]
    fn a_defender_trails_a_runner_a_step_behind_on_the_side_they_started() {
        let run = [vec2(60.0, 20.0), vec2(70.0, 20.0), vec2(70.0, 20.0)];
        for side in [1.0, -1.0] {
            let placed = place_defenders(&cut(run, vec2(60.0, 20.0 + 3.0 * side)), KEEPS_UP);
            let gap = placed.frames[1].positions[2] - placed.frames[1].positions[1];
            assert!(gap.x < 0.0 && gap.y * side > 0.0, "{gap:?}");
            assert!((gap.length() - TRAIL).abs() < 1e-9);
        }
    }

    #[test]
    fn a_defender_stays_with_their_player_in_the_air_and_marks_the_step_after_the_catch() {
        let mut p = cut([vec2(60.0, 20.0); 3], vec2(60.0, 24.0));
        p.frames[1].holder = 1;
        p.frames[2].holder = 1;
        for (open, break_side) in [(OpenSide::Bottom, -1.0), (OpenSide::Top, 1.0)] {
            p.open = open;
            let placed = place_defenders(&p, DefenseTiming::default());
            assert_eq!(placed.frames[1].positions[2], vec2(60.0, 24.0));
            let mark = placed.frames[2].positions[2] - vec2(60.0, 20.0);
            assert!(mark.x > 0.0 && mark.y * break_side > 0.0, "{mark:?}");
        }
    }

    #[test]
    fn nobody_marks_after_a_score() {
        let mut p = cut([vec2(95.0, 20.0); 3], vec2(95.0, 24.0));
        p.frames[1].holder = 1;
        p.frames[2].holder = 1;
        let placed = place_defenders(&p, DefenseTiming::default());
        assert_eq!(placed.frames[2].positions[2], vec2(95.0, 24.0));
    }

    #[test]
    fn the_later_a_defender_reacts_the_further_behind_they_end() {
        let p = cut([vec2(60.0, 20.0), vec2(75.0, 20.0), vec2(75.0, 20.0)], vec2(60.0, 23.0));
        let behind = |reaction: f64| {
            let placed = place_defenders(&p, DefenseTiming { reaction, pace: 1.0 });
            dist(placed.frames[1].positions[2], placed.frames[1].positions[1])
        };
        assert!(behind(0.5) > behind(0.35) && behind(0.35) > behind(0.0));
    }

    #[test]
    fn when_the_disc_moves_a_defender_goes_back_to_the_open_side_as_far_as_they_can() {
        // O1 throws to O6 while O7 stands still, with D7 caught on the break side.
        let setup = |d7: Vec2| {
            let o6 = [vec2(45.0, 30.0); 2];
            let o7 = [vec2(70.0, 20.0); 2];
            let players: &[(&str, Option<&str>, &[Vec2])] =
                &[("O1", None, &THROWER[..2]), ("O6", None, &o6), ("O7", None, &o7), ("D7", Some("O7"), &[d7; 2])];
            let mut p = play(players);
            p.frames[1].holder = 1;
            p.frames[1].duration = 4.0;
            place_defenders(&p, DefenseTiming::default()).frames[1].positions[3]
        };
        let there = setup(vec2(70.0, 15.0));
        assert!(there.y > 20.0 && there.x > 70.0, "{there:?}");
        let on_the_way = setup(vec2(100.0, 15.0));
        assert!(on_the_way.x > there.x + 5.0 && on_the_way.x < 100.0, "{on_the_way:?}");
    }

    #[test]
    fn a_defender_placed_by_hand_stays_put() {
        let mut p = cut([vec2(60.0, 20.0), vec2(70.0, 20.0), vec2(80.0, 20.0)], vec2(60.0, 23.0));
        p.frames[1].manual[2] = true;
        let placed = place_defenders(&p, DefenseTiming::default());
        assert_eq!(placed.frames[1].positions[2], vec2(60.0, 23.0));
        assert_ne!(placed.frames[2].positions[2], vec2(60.0, 23.0));
        // An old play keeps its look: whoever would be moved is marked as placed by hand.
        assert_eq!(placed_by_hand(&p, DefenseTiming::default()), vec![(2, 2)]);
        assert!(placed_by_hand(&placed, DefenseTiming::default()).is_empty());
    }

    #[test]
    fn a_defender_exactly_in_line_with_a_run_gets_the_side_typescript_gives_them() {
        // Found while porting this from TypeScript: the defender waits where the run ends,
        // so is on neither side of it, and the last digit of the run's length decides.
        let o7 = [vec2(50.0, 15.0), vec2(1.776356839400251e-15, 0.0)];
        let d7 = [vec2(0.0, 0.0); 2];
        let still = [vec2(35.0, 20.0); 2];
        let p = play(&[("O1", None, &still), ("O7", None, &o7), ("D7", Some("O7"), &d7)]);
        let at = place_defenders(&p, KEEPS_UP).frames[1].positions[2];
        assert!(dist(at, vec2(2.993601739735397, -1.6119393983190589)) < 1e-9, "{at:?}");
    }

    fn spot() -> impl Strategy<Value = Vec2> {
        (0.0..110.0f64, 0.0..40.0f64).prop_map(|(x, y)| vec2(x, y))
    }

    proptest! {
        #[test]
        fn placing_twice_changes_nothing_the_second_time(
            o in prop::collection::vec(spot(), 4),
            d in prop::collection::vec(spot(), 4),
            holders in prop::collection::vec(0..2usize, 4),
        ) {
            let still = [vec2(35.0, 20.0); 4];
            let mut p = play(&[("O1", None, &still), ("O7", None, &o), ("D7", Some("O7"), &d)]);
            for (frame, holder) in p.frames.iter_mut().zip(holders) {
                frame.holder = holder;
            }
            let once = place_defenders(&p, DefenseTiming::default());
            let twice = place_defenders(&once, DefenseTiming::default());
            for (a, b) in once.frames.iter().zip(&twice.frames) {
                prop_assert_eq!(&a.positions, &b.positions);
                prop_assert_eq!(&a.curves, &b.curves);
            }
        }
    }
}
