//! What good ultimate looks like, as rules a play is checked against (decision #40).
//! `validate` asks whether a play is possible; these ask whether a coach would teach it.
//!
//! Each rule is one function, with its numbers at the top. It watches a play and lists what
//! breaks the rule, in words. To add a rule, write the function and add it to `check_rules`.
//! Rules only read the play's animation, so they hold whatever moves the players.

use crate::field::GOAL_LINE;
use crate::geometry::{Vec2, dist};
use crate::model::{Play, PlayerIx, Team};
use crate::playback::Playback;
use crate::validate::one_place;
use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Rule {
    ThrowClearOfDefenders,
    ReceiverBeatsDefenderToDisc,
    DumpInReach,
    EveryoneHasAJob,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct RuleBreak {
    pub rule: Rule,
    /// Step it happens in (0 = the whole play).
    pub step: usize,
    pub players: Vec<String>,
    pub message: String,
}

/// The disc has to pass at least this far (yd) from the middle of any defender who could reach it.
pub const CLEAR_OF_DEFENDER: f64 = 2.5;
/// Above this height (0–1, see `DiscView`) the disc is over everyone's head.
pub const OVERHEAD: f64 = 0.6;
/// The mark is beside the thrower at the release; the throw is past them after this long (s).
pub const PAST_THE_MARK: f64 = 0.35;
/// At the catch, the receiver's defender is at least this much further (yd) from the disc than the receiver.
pub const BODY_POSITION: f64 = 2.0;
/// After a catch short of the end zone, a dump is this far (yd) from the disc, level or behind…
pub const DUMP_REACH: std::ops::RangeInclusive<f64> = 5.0..=13.0;
/// …within this long (s).
pub const DUMP_WITHIN: f64 = 2.0;
/// …unless they've already moved the disc on with a pass no longer than this (yd), like a swing.
pub const SHORT_PASS: f64 = 16.0;
/// Someone who never gets this far (yd) from where they started has no job in the play.
pub const A_JOB: f64 = 2.0;

/// How often a throw is checked on its way, seconds.
const TICK: f64 = 0.05;

/// Everything about a play that a coach would correct, rule by rule.
pub fn check_rules(playback: &Playback) -> Vec<RuleBreak> {
    let throws = throws_in(playback);
    let mut breaks = Vec::new();
    breaks.extend(throws.iter().flat_map(|t| throw_clear_of_defenders(playback, t)));
    breaks.extend(throws.iter().flat_map(|t| receiver_beats_defender_to_disc(playback, t)));
    breaks.extend(throws.iter().filter_map(|t| dump_in_reach(playback, &throws, t)));
    breaks.extend(everyone_has_a_job(&playback.play));
    breaks
}

struct Throw {
    step: usize,
    thrower: PlayerIx,
    receiver: PlayerIx,
    /// Seconds into the play.
    release: f64,
    caught: f64,
    /// Where it's caught.
    to: Vec2,
}

fn throws_in(playback: &Playback) -> Vec<Throw> {
    let times = playback.frame_times();
    let frames = &playback.play.frames;
    let throw = |i: usize| {
        let flight = playback.throw_flight(i)?;
        Some(Throw {
            step: i,
            thrower: frames[i - 1].holder,
            receiver: frames[i].holder,
            release: times[i - 1] + flight.release,
            caught: times[i - 1] + flight.caught,
            to: flight.to,
        })
    };
    (1..frames.len()).filter_map(throw).collect()
}

/// A throw stays out of reach of every defender, all the way to the catch.
fn throw_clear_of_defenders(playback: &Playback, t: &Throw) -> Vec<RuleBreak> {
    let players = &playback.play.players;
    // How near the disc got to each defender it passed, in the order it came to them.
    let mut nearest: Vec<(PlayerIx, f64)> = Vec::new();
    let mut time = t.release;
    while time < t.caught {
        let view = playback.evaluate(time);
        if view.disc.in_flight && view.disc.height <= OVERHEAD {
            for (d, player) in players.iter().enumerate() {
                let marking = player.guards == Some(t.thrower) && time < t.release + PAST_THE_MARK;
                if player.team != Team::D || marking {
                    continue;
                }
                let gap = dist(view.disc.pos, view.players[d].pos);
                match nearest.iter_mut().find(|(other, _)| *other == d) {
                    Some((_, least)) => *least = least.min(gap),
                    None => nearest.push((d, gap)),
                }
            }
        }
        time += TICK;
    }
    let receiver = &players[t.receiver].id;
    nearest
        .into_iter()
        .filter(|&(_, gap)| gap < CLEAR_OF_DEFENDER)
        .map(|(d, gap)| {
            let (d, gap) = (&players[d].id, one_place(gap));
            RuleBreak {
                rule: Rule::ThrowClearOfDefenders,
                step: t.step,
                players: vec![receiver.clone(), d.clone()],
                message: format!("The throw to {receiver} passes {gap} yd from {d}, who could knock it down."),
            }
        })
        .collect()
}

/// At the catch, the receiver has their body between their defender and the disc: the
/// defender is clearly further from it.
fn receiver_beats_defender_to_disc(playback: &Playback, t: &Throw) -> Vec<RuleBreak> {
    let players = &playback.play.players;
    let view = playback.evaluate(t.caught);
    let to_disc = |p: PlayerIx| dist(view.players[p].pos, t.to);
    let receiver = &players[t.receiver].id;
    players
        .iter()
        .enumerate()
        .filter(|(d, player)| player.guards == Some(t.receiver) && to_disc(*d) - to_disc(t.receiver) < BODY_POSITION)
        .map(|(_, d)| RuleBreak {
            rule: Rule::ReceiverBeatsDefenderToDisc,
            step: t.step,
            players: vec![receiver.clone(), d.id.clone()],
            message: format!(
                "{0} is as close to the disc as {receiver} when it arrives. Lead {receiver} away from {0}.",
                d.id
            ),
        })
        .collect()
}

/// Whoever catches the disc short of the end zone soon has a teammate beside or behind them
/// to dump it to, unless they've already moved it on with a short pass.
fn dump_in_reach(playback: &Playback, throws: &[Throw], t: &Throw) -> Option<RuleBreak> {
    let ready = t.caught + DUMP_WITHIN;
    if t.to.x >= GOAL_LINE || ready > playback.total_duration() {
        return None;
    }
    if throws.iter().any(|next| {
        next.step > t.step && next.thrower == t.receiver && next.release <= ready && dist(t.to, next.to) <= SHORT_PASS
    }) {
        return None;
    }
    let view = playback.evaluate(ready);
    let at = view.players[t.receiver].pos;
    let near =
        playback.play.players.iter().zip(&view.players).any(|(player, v)| {
            player.team == Team::O && v.pos.x <= at.x + 1.0 && DUMP_REACH.contains(&dist(v.pos, at))
        });
    let receiver = &playback.play.players[t.receiver].id;
    (!near).then(|| RuleBreak {
        rule: Rule::DumpInReach,
        step: t.step,
        players: vec![receiver.clone()],
        message: format!("{receiver} catches it and nobody comes up to be the dump within {DUMP_WITHIN} s."),
    })
}

/// Nobody watches the whole play from one spot: every player, on both teams, moves at some point.
fn everyone_has_a_job(play: &Play) -> Option<RuleBreak> {
    let stays = |p: PlayerIx| play.frames.iter().all(|f| dist(f.positions[p], play.frames[0].positions[p]) < A_JOB);
    let still: Vec<String> =
        (0..play.players.len()).filter(|&p| stays(p)).map(|p| play.players[p].id.clone()).collect();
    (!still.is_empty()).then(|| RuleBreak {
        rule: Rule::EveryoneHasAJob,
        step: 0,
        message: format!("{} never move{}.", still.join(", "), if still.len() == 1 { "s" } else { "" }),
        players: still,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::defense::DefenseTiming;
    use crate::geometry::vec2;
    use crate::model::testing::play;

    /// O1 throws to O7, cutting under from 65 yd to 50 yd, with D7 ending up at `d7`. O2 comes
    /// up to `o2` in the 3 seconds after.
    fn cut_under(d7: Vec2, o2: Vec2) -> Vec<RuleBreak> {
        let (o7, o1) = (vec2(50.0, 25.0), vec2(35.0, 20.0));
        let mut p = play(&[
            ("O1", None, &[o1, o1, vec2(40.0, 30.0)]),
            ("O7", None, &[vec2(65.0, 20.0), o7, o7]),
            ("O2", None, &[vec2(80.0, 5.0), vec2(80.0, 5.0), o2]),
            ("D7", Some("O7"), &[vec2(67.0, 22.0), d7, d7]),
        ]);
        p.frames[1].holder = 1;
        p.frames[2].holder = 1;
        p.frames[2].duration = 3.0;
        check_rules(&Playback::new(p, DefenseTiming::default()))
    }

    fn rules(breaks: &[RuleBreak]) -> Vec<Rule> {
        breaks.iter().map(|b| b.rule).collect()
    }

    #[test]
    fn a_good_cut_with_a_dump_coming_up_keeps_every_rule() {
        assert_eq!(cut_under(vec2(54.0, 24.0), vec2(45.0, 32.0)), []);
    }

    #[test]
    fn a_defender_in_front_of_the_receiver_can_reach_the_throw() {
        let found = cut_under(vec2(46.0, 24.0), vec2(45.0, 32.0));
        assert_eq!(rules(&found), [Rule::ThrowClearOfDefenders, Rule::ReceiverBeatsDefenderToDisc]);
        assert_eq!(found[0].players, ["O7", "D7"]);
    }

    /// O1 throws to O7, and nobody comes up behind O7. O7 is holding the disc in the last
    /// step, or throws it on to O2, who is `ahead` of them.
    fn dump_missing(holder_after: usize, ahead: f64) -> bool {
        let (o1, o7, o2) = (vec2(20.0, 20.0), vec2(40.0, 25.0), vec2(40.0 + ahead, 25.0));
        let mut p = play(&[("O1", None, &[o1, o1, o1]), ("O7", None, &[o7, o7, o7]), ("O2", None, &[o2, o2, o2])]);
        p.frames[1].holder = 1;
        p.frames[2].holder = holder_after;
        p.frames[2].duration = 3.0;
        rules(&check_rules(&Playback::new(p, DefenseTiming::default()))).contains(&Rule::DumpInReach)
    }

    #[test]
    fn whoever_holds_the_disc_needs_a_dump_unless_they_swing_it_on() {
        assert!(dump_missing(1, 12.0));
        assert!(!dump_missing(2, 12.0)); // a swing
        assert!(dump_missing(2, 30.0)); // a huck with nobody behind
    }

    #[test]
    fn everyone_needs_a_job() {
        let there = vec2(35.0, 20.0);
        let away = vec2(60.0, 20.0);
        let p = play(&[("O1", None, &[there, away]), ("O7", None, &[away, away])]);
        let found = check_rules(&Playback::new(p, DefenseTiming::default()));
        assert_eq!(found.iter().map(|b| b.message.as_str()).collect::<Vec<_>>(), ["O7 never moves."]);
    }
}
