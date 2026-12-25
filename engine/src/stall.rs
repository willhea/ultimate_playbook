//! The stall count. A thrower has until the mark counts to ten; still holding the disc at
//! ten is a turnover. The count is here to keep plays realistic: a play where someone needs
//! that long to throw isn't one to draw up (decision #56).
//!
//! It's one number a second of play time. "One" comes as the disc is caught (the coach's
//! choice: on the field it starts once the mark is there and says "stalling"), so "ten"
//! comes nine seconds later. The play starts with a live disc, so the first thrower's count
//! starts with it.
//!
//! The count also says what to look for, in the coach's own progressions (decision #57).
//! That's guidance for the thrower, not a rule a play is checked against: when to throw
//! depends on the situation (decision #43).

use crate::field::GOAL_LINE;
use crate::model::{Play, PlayerIx};
use crate::playback::Playback;
use serde::Serialize;

/// Still holding the disc at this count is a turnover.
pub const STALLED: u8 = 10;
/// Anyone who starts the play less than this far (yd) downfield of the disc is a handler; the rest are cutters.
const HANDLERS_WITHIN: f64 = 5.0;
/// Seconds from one number to the next.
const BEAT: f64 = 1.0;
/// Step times are sums of floats, so a hair before a beat is on it.
const A_HAIR: f64 = 1e-9;

/// What a thrower looks for.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Look {
    /// The next cut the way the disc was already going, most often to the break side.
    Continuation,
    Downfield,
    Dump,
    /// Throw it as far downfield as you can, quickly.
    Punt,
    /// Too late.
    Turnover,
}

/// The count, and what whoever has the disc looks for at it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct StallView {
    pub count: u8,
    pub look: Look,
}

/// The coach's progressions. A cutter who has just caught it looks to keep the disc moving
/// first; a handler has longer to look downfield. (The coach didn't say what a cutter does
/// at five; it's taken as still looking downfield. At nine they said dump or punt.)
fn look(handler: bool, count: u8) -> Look {
    match (handler, count) {
        (_, STALLED..) => Look::Turnover,
        (true, ..=6) => Look::Downfield,
        (true, _) => Look::Dump,
        (false, ..=2) => Look::Continuation,
        (false, 3..=5) => Look::Downfield,
        (false, 6..=8) => Look::Dump,
        (false, _) => Look::Punt,
    }
}

/// Handlers start level with the disc or behind it; cutters start downfield.
fn is_handler(play: &Play, player: PlayerIx) -> bool {
    let setup = &play.frames[0];
    setup.positions[player].x - setup.positions[setup.holder].x < HANDLERS_WITHIN
}

/// Someone holding the disc, from the catch to the release, in seconds into the play.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Hold {
    player: PlayerIx,
    from: f64,
    /// When they throw it, or the end of the play.
    until: f64,
}

/// A thrower who ran out of time.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Stall {
    pub player: String,
    /// The step in which the count reaches ten.
    pub step: usize,
}

/// Everyone who has to throw the disc, in order. A catch in the end zone is a goal, so nobody counts.
fn holds(playback: &Playback) -> Vec<Hold> {
    let times = playback.frame_times();
    let frames = &playback.play.frames;
    let mut holds = Vec::new();
    let mut holding = Some((frames[0].holder, 0.0));
    for i in 1..frames.len() {
        let Some(throw) = playback.throw_flight(i) else { continue };
        if let Some((player, from)) = holding {
            holds.push(Hold { player, from, until: times[i - 1] + throw.release });
        }
        let goal = throw.to.x >= GOAL_LINE;
        holding = (!goal).then_some((frames[i].holder, times[i - 1] + throw.caught));
    }
    if let Some((player, from)) = holding {
        holds.push(Hold { player, from, until: playback.total_duration() });
    }
    holds
}

/// The count `time` seconds in, 1 to 10. It stays on ten once it gets there. None while the
/// disc is in the air, and after a goal.
pub fn stall_view(playback: &Playback, time: f64) -> Option<StallView> {
    let time = time.clamp(0.0, playback.total_duration());
    if playback.evaluate(time).disc.in_flight {
        return None;
    }
    let hold = holds(playback).into_iter().rfind(|h| h.from <= time + A_HAIR)?;
    // After a goal, the last hold is the scorer's thrower, who has let go.
    if time > hold.until + A_HAIR {
        return None;
    }
    let beats = ((time - hold.from + A_HAIR) / BEAT).floor();
    let count = (beats + 1.0).clamp(1.0, f64::from(STALLED)) as u8;
    Some(StallView { count, look: look(is_handler(&playback.play, hold.player), count) })
}

/// Everyone who still has the disc at ten.
pub fn stalls(playback: &Playback) -> Vec<Stall> {
    let limit = f64::from(STALLED - 1) * BEAT;
    holds(playback)
        .into_iter()
        .filter(|h| h.until - h.from >= limit - A_HAIR)
        .map(|h| Stall { player: playback.play.players[h.player].id.clone(), step: playback.locate(h.from + limit).0 })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::defense::DefenseTiming;
    use crate::geometry::vec2;
    use crate::playback::testing::throw_to_a_cut;

    /// O1 throws to O7 in step 1 (2 s), and O7 then holds it for `after` seconds.
    fn throw_then_hold(to_x: f64, after: f64) -> Playback {
        let mut play = throw_to_a_cut(vec2(to_x + 15.0, 20.0), vec2(to_x, 25.0)).play;
        let mut hold = play.frames[1].clone();
        hold.duration = after;
        play.frames.push(hold);
        Playback::new(play, DefenseTiming::default())
    }

    fn stall_count(p: &Playback, time: f64) -> Option<u8> {
        stall_view(p, time).map(|s| s.count)
    }

    #[test]
    fn a_cutter_and_a_handler_look_for_different_things() {
        use Look::*;
        let looks = |p: &Playback, from: f64| -> Vec<Look> {
            (0..10).map(|k| stall_view(p, from + f64::from(k)).expect("a count").look).collect()
        };
        let cutter = throw_then_hold(50.0, 12.0);
        let caught = cutter.throw_flight(1).expect("a throw").caught;
        assert_eq!(
            looks(&cutter, caught),
            [Continuation, Continuation, Downfield, Downfield, Downfield, Dump, Dump, Dump, Punt, Turnover]
        );
        // O1, who starts with the disc, never throws it.
        let mut play = cutter.play;
        play.frames[1].holder = 0;
        play.frames[2].holder = 0;
        let handler = Playback::new(play, DefenseTiming::default());
        assert_eq!(
            looks(&handler, 0.0),
            [Downfield, Downfield, Downfield, Downfield, Downfield, Downfield, Dump, Dump, Dump, Turnover]
        );
    }

    #[test]
    fn it_starts_at_one_on_the_catch_and_goes_up_every_second() {
        let p = throw_then_hold(50.0, 6.0);
        let throw = p.throw_flight(1).expect("a throw");
        assert_eq!(stall_count(&p, 0.0), Some(1));
        assert_eq!(stall_count(&p, throw.release - 0.01), Some(1));
        assert_eq!(stall_count(&p, (throw.release + throw.caught) / 2.0), None);
        assert_eq!(stall_count(&p, throw.caught), Some(1));
        assert_eq!(stall_count(&p, throw.caught + 0.99), Some(1));
        assert_eq!(stall_count(&p, throw.caught + 1.0), Some(2));
        assert_eq!(stall_count(&p, throw.caught + 4.5), Some(5));
    }

    #[test]
    fn holding_it_to_ten_is_a_stall_and_the_count_stops_there() {
        let p = throw_then_hold(50.0, 12.0);
        let caught = p.throw_flight(1).expect("a throw").caught;
        assert_eq!(stall_count(&p, caught + 8.9), Some(9));
        assert_eq!(stall_count(&p, caught + 9.0), Some(10));
        assert_eq!(stall_count(&p, 14.0), Some(10));
        assert_eq!(stalls(&p), [Stall { player: "O7".into(), step: 2 }]);
        assert_eq!(stalls(&throw_then_hold(50.0, 8.0)), []);
    }

    #[test]
    fn a_thrower_who_never_throws_is_stalled_too() {
        let mut play = throw_to_a_cut(vec2(65.0, 20.0), vec2(50.0, 25.0)).play;
        play.frames[1].holder = 0;
        play.frames[1].duration = 9.0;
        let p = Playback::new(play, DefenseTiming::default());
        assert_eq!(stalls(&p), [Stall { player: "O1".into(), step: 1 }]);
    }

    #[test]
    fn nobody_counts_after_a_goal() {
        let p = throw_then_hold(95.0, 12.0);
        let caught = p.throw_flight(1).expect("a throw").caught;
        assert_eq!(stall_count(&p, caught + 0.01), None);
        assert_eq!(stall_count(&p, 13.0), None);
        assert_eq!(stalls(&p), []);
    }
}
