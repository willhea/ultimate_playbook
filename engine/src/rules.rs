//! What good ultimate looks like, as rules a play is checked against (decision #40).
//! `validate` asks whether a play is possible; these ask whether a coach would teach it.
//!
//! Each rule is one function, with its numbers at the top. It watches a play and lists what
//! breaks the rule, in words. To add a rule, write the function and add it to `check_rules`.
//! Rules only read the play's animation, so they hold whatever moves the players.

use crate::field::GOAL_LINE;
use crate::geometry::{Vec2, dist};
use crate::model::{OpenSide, Play, PlayerIx, StackKind, Team};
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
    CutAfterAFake,
    CutThreatensInAndDeep,
    CutClearOfTheStack,
    CutAtAnAngle,
    DefendersHoldTheirGround,
    NoPicks,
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

/// Someone who moves less than this (yd) in a step is standing still. A guess.
pub const HOLDS: f64 = 1.0;

/// Centre to centre, a runner stays at least this far (yd) from everyone on the other team except
/// the player they guard or who guards them. Nearer is a foul or a pick (#63). A guess.
pub const NO_PICK: f64 = 3.0;

// The next four are for cuts out of a vertical stack (decision #53): get clear of it, fake
// from where the disc could come in or go deep, then cut the other way at an angle.

/// Whoever starts at least this far (yd) downfield of the disc is in the stack, not a handler.
pub const IN_THE_STACK: f64 = 10.0;
/// A fake is a run of at least this far (yd), and the cut turns back the other way.
pub const A_FAKE: f64 = 3.0;
/// On the open side, a cutter plants this far (yd) downfield of the thrower. Nearer, they can only
/// go out; further, only in, and the disc is in the air so long that the defender catches up
/// (#54). From the back of the stack it's better to plant deep, at about 32, than to spend 2 s
/// running in first. The coach found 38 too far.
pub const PLANT: std::ops::RangeInclusive<f64> = 12.0..=35.0;
/// On the open side, a cutter plants at least this far (yd) from every teammate (the cut study).
pub const PLANT_FROM_THE_STACK: f64 = 8.0;
/// From the fake to the catch, a cutter stays at least this far (yd) from every teammate, so nobody sets a pick.
pub const CLEAR_OF_THE_STACK: f64 = 4.0;
/// A cut goes at least this many degrees off straight up or down the field, so there's a side to throw to.
pub const CUT_ANGLE: f64 = 12.0;
/// An in cut on the open side is at most this many degrees off straight. Flatter, the defender gets there (the cut study).
pub const IN_CUT_ANGLE: f64 = 45.0;

/// How often a throw is checked on its way, seconds.
const TICK: f64 = 0.05;

/// Everything about a play that a coach would correct, rule by rule.
pub fn check_rules(playback: &Playback) -> Vec<RuleBreak> {
    let throws = throws_in(playback);
    let mut breaks = Vec::new();
    breaks.extend(throws.iter().flat_map(|t| throw_clear_of_defenders(playback, t)));
    breaks.extend(throws.iter().flat_map(|t| receiver_beats_defender_to_disc(playback, t)));
    breaks.extend(throws.iter().filter_map(|t| dump_in_reach(playback, &throws, t)));
    breaks.extend(throws.iter().flat_map(|t| vertical_stack_cut(playback, t)));
    breaks.extend(defenders_hold_their_ground(&playback.play));
    breaks.extend(no_picks(playback));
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

/// A cut out of a vertical stack that ends in a catch: a fake from the right distance, then
/// the cut the other way, clear of the stack and at an angle.
fn vertical_stack_cut(playback: &Playback, t: &Throw) -> Vec<RuleBreak> {
    let (play, r, i) = (&playback.play, t.receiver, t.step);
    let at = |k: usize, p: PlayerIx| play.frames[k].positions[p];
    if play.stack != StackKind::Vertical || at(0, r).x < at(0, play.frames[0].holder).x + IN_THE_STACK {
        return vec![];
    }
    let who = &play.players[r].id;
    let found = |rule: Rule, others: Vec<String>, message: String| RuleBreak {
        rule,
        step: i,
        players: [vec![who.clone()], others].concat(),
        message,
    };
    let mut breaks = Vec::new();

    let cut = at(i, r) - at(i - 1, r);
    let angle = cut.y.abs().atan2(cut.x.abs()).to_degrees();
    if angle < CUT_ANGLE {
        let message = format!(
            "{who} cuts almost straight up or down the field. Angle it, so the throw can go to the side away from their defender."
        );
        breaks.push(found(Rule::CutAtAnAngle, vec![], message));
    }
    // A break-side cut is open because of the side it's on, so where it starts matters less.
    let open_side = (cut.y > 0.0) == (play.open == OpenSide::Bottom);
    if open_side && cut.x < 0.0 && angle > IN_CUT_ANGLE {
        let message = format!("{who} cuts in too flat across the field. Their defender gets to the disc first.");
        breaks.push(found(Rule::CutAtAnAngle, vec![], message));
    }

    let fake = (i >= 2).then(|| at(i - 1, r) - at(i - 2, r)).filter(|f| f.length() >= A_FAKE && f.dot(cut) < 0.0);
    if fake.is_none() {
        let message = format!("{who} cuts without a fake the other way first, so nothing moves their defender.");
        breaks.push(found(Rule::CutAfterAFake, vec![], message));
        return breaks;
    }

    let away = at(i - 1, r).x - at(i - 1, t.thrower).x;
    if open_side && !PLANT.contains(&away) {
        let only = if away > *PLANT.end() { "in" } else { "out" };
        let message = format!(
            "{who} plants {} yd downfield, where they can only cut {only}. The defense knows what's coming.",
            one_place(away)
        );
        breaks.push(found(Rule::CutThreatensInAndDeep, vec![], message));
    }

    let teammate = |p: &PlayerIx| *p != r && play.players[*p].team == Team::O && *p != t.thrower;
    let at_the_plant = (0..play.players.len())
        .filter(teammate)
        .map(|p| (p, dist(at(i - 1, p), at(i - 1, r))))
        .filter(|&(_, gap)| open_side && gap < PLANT_FROM_THE_STACK)
        .min_by(|a, b| a.1.total_cmp(&b.1));
    if let Some((p, gap)) = at_the_plant {
        let mate = &play.players[p].id;
        let message = format!("{who} plants {} yd from {mate}. Get further from the stack first.", one_place(gap));
        breaks.push(found(Rule::CutClearOfTheStack, vec![mate.clone()], message));
        return breaks;
    }

    let mut nearest: Option<(PlayerIx, f64)> = None;
    let mut time = playback.frame_times()[i - 2];
    while time < t.caught {
        let view = playback.evaluate(time);
        for (p, player) in play.players.iter().enumerate() {
            let gap = dist(view.players[p].pos, view.players[r].pos);
            if p != r && player.team == Team::O && nearest.is_none_or(|(_, least)| gap < least) {
                nearest = Some((p, gap));
            }
        }
        time += TICK;
    }
    if let Some((p, gap)) = nearest.filter(|&(_, gap)| gap < CLEAR_OF_THE_STACK) {
        let mate = &play.players[p].id;
        let message = format!("{who} cuts {} yd from {mate}. That close to the stack, it's a pick.", one_place(gap));
        breaks.push(found(Rule::CutClearOfTheStack, vec![mate.clone()], message));
    }
    breaks
}

/// While nobody throws, a defender whose player stays put stays put too: they don't step out of
/// the way of someone else's cut (#60). A throw is different, because every defender shifts with
/// the disc, and so is whoever guards the thrower, who comes in to mark.
fn defenders_hold_their_ground(play: &Play) -> Vec<RuleBreak> {
    let mut breaks = Vec::new();
    for (step, pair) in play.frames.windows(2).enumerate() {
        let (from, to) = (&pair[0], &pair[1]);
        if from.holder != to.holder {
            continue;
        }
        let moved = |p: PlayerIx| dist(from.positions[p], to.positions[p]);
        for (d, defender) in play.players.iter().enumerate() {
            let Some(guarded) = defender.guards.filter(|&g| g != to.holder) else { continue };
            if moved(guarded) < HOLDS && moved(d) >= HOLDS {
                let (d, o) = (&defender.id, &play.players[guarded].id);
                breaks.push(RuleBreak {
                    rule: Rule::DefendersHoldTheirGround,
                    step: step + 1,
                    players: vec![d.clone(), o.clone()],
                    message: format!("{d} moves while {o} stands still. Defenders don't step out of the way."),
                });
            }
        }
    }
    breaks
}

/// A cutter runs around defenders, not through or past the shoulder of one, and a defender chasing
/// their player doesn't have to dodge anyone else's (#63). Each pair is listed once a step.
fn no_picks(playback: &Playback) -> Vec<RuleBreak> {
    let (play, times) = (&playback.play, playback.frame_times());
    let team = |t: Team| (0..play.players.len()).filter(move |&p| play.players[p].team == t);
    let mut breaks = Vec::new();
    for step in 1..play.frames.len() {
        let moves = |p: PlayerIx| dist(play.frames[step - 1].positions[p], play.frames[step].positions[p]) >= HOLDS;
        let ticks = ((times[step] - times[step - 1]) / TICK).ceil() as u32;
        let views: Vec<_> =
            (0..=ticks).map(|n| playback.evaluate((times[step - 1] + f64::from(n) * TICK).min(times[step]))).collect();
        for (o, d) in team(Team::O).flat_map(|o| team(Team::D).map(move |d| (o, d))) {
            if play.players[d].guards == Some(o) || !(moves(o) || moves(d)) {
                continue;
            }
            let gap = views.iter().map(|v| dist(v.players[o].pos, v.players[d].pos)).fold(f64::INFINITY, f64::min);
            if gap < NO_PICK {
                let (o, d) = (&play.players[o].id, &play.players[d].id);
                breaks.push(RuleBreak {
                    rule: Rule::NoPicks,
                    step,
                    players: vec![o.clone(), d.clone()],
                    message: format!(
                        "{o} and {d} pass {} yd apart. That's a foul or a pick: go around.",
                        one_place(gap)
                    ),
                });
            }
        }
    }
    breaks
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
            ("O2", None, &[vec2(70.0, 39.0), vec2(70.0, 39.0), o2]),
            ("D7", Some("O7"), &[vec2(67.0, 22.0), d7, d7]),
        ]);
        p.frames[1].holder = 1;
        p.frames[2].holder = 1;
        p.frames[2].duration = 3.0;
        p.stack = StackKind::Horizontal; // the rules for cuts from a vertical stack have their own tests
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

    /// O7 starts at 75 yd in a vertical stack behind O6, with the disc at (40, 20), and catches
    /// it at the last of these spots.
    fn stack_cut(spots: [Vec2; 3]) -> Vec<Rule> {
        let (o1, o6) = (vec2(40.0, 20.0), vec2(70.0, 14.0));
        let mut p = play(&[
            ("O1", None, &[o1; 4]),
            ("O6", None, &[o6; 4]),
            ("O7", None, &[vec2(75.0, 13.0), spots[0], spots[1], spots[2]]),
        ]);
        p.frames[3].holder = 2;
        let cut_rules =
            [Rule::CutAfterAFake, Rule::CutThreatensInAndDeep, Rule::CutClearOfTheStack, Rule::CutAtAnAngle];
        let mut found = rules(&check_rules(&Playback::new(p, DefenseTiming::default())));
        found.retain(|r| cut_rules.contains(r));
        found
    }

    #[test]
    fn a_vertical_stack_cut_separates_fakes_and_goes_at_an_angle() {
        let (clear, out, catch) = (vec2(57.0, 24.0), vec2(61.5, 26.0), vec2(46.0, 31.0));
        assert_eq!(stack_cut([clear, out, catch]), []);
        assert_eq!(stack_cut([clear, clear, catch]), [Rule::CutAfterAFake]);
        assert_eq!(stack_cut([clear, out, vec2(56.0, 36.0)]), [Rule::CutAtAnAngle]); // too flat
        // On the break side they can start further out.
        assert_eq!(stack_cut([vec2(75.0, 13.0), vec2(79.5, 11.5), vec2(66.0, 4.5)]), []);
        assert_eq!(stack_cut([clear, out, vec2(50.0, 27.0)]), [Rule::CutAtAnAngle]);
        assert_eq!(stack_cut([vec2(78.0, 24.0), vec2(83.0, 26.0), vec2(50.0, 36.0)]), [Rule::CutThreatensInAndDeep]);
        assert_eq!(stack_cut([vec2(60.0, 17.0), vec2(65.0, 18.5), catch]), [Rule::CutClearOfTheStack]);
    }

    #[test]
    fn a_defender_whose_player_stands_still_holds_their_ground() {
        let (o1, o6) = (vec2(40.0, 20.0), vec2(70.0, 14.0));
        let steps_aside = |o6_goes: Vec2, d6_goes: Vec2, thrown: bool| {
            let d6 = vec2(73.5, 17.5);
            let mut p = play(&[
                ("O1", None, &[o1, o1]),
                ("O6", None, &[o6, o6_goes]),
                ("D6", Some("O6"), &[d6, d6_goes]),
                ("O7", None, &[vec2(75.0, 13.0), vec2(69.0, 24.0)]),
            ]);
            p.frames[1].holder = if thrown { 3 } else { 0 };
            rules(&check_rules(&Playback::new(p, DefenseTiming::default()))).contains(&Rule::DefendersHoldTheirGround)
        };
        let aside = vec2(72.0, 17.5);
        assert!(steps_aside(o6, aside, false));
        assert!(!steps_aside(o6, vec2(73.5, 17.5), false));
        assert!(!steps_aside(vec2(68.5, 14.0), aside, false)); // goes with their player
        assert!(!steps_aside(o6, aside, true)); // shifts with the disc
    }

    #[test]
    fn a_cutter_goes_around_other_peoples_defenders() {
        let (o6, d6, o7) = (vec2(70.0, 14.0), vec2(73.5, 17.5), vec2(75.0, 13.0));
        let picks = |o7_goes: Vec2, bend: Option<Vec2>, guarded: &'static str| {
            let mut p =
                play(&[("O6", None, &[o6, o6]), ("O7", None, &[o7, o7_goes]), ("D6", Some(guarded), &[d6, d6])]);
            p.frames[1].curves[1] = bend;
            p.frames[1].duration = 2.0;
            rules(&check_rules(&Playback::new(p, DefenseTiming::default()))).contains(&Rule::NoPicks)
        };
        let lane = vec2(70.0, 24.0);
        assert!(picks(lane, None, "O6")); // straight through D6
        assert!(picks(lane, Some(vec2(-3.0, -2.0)), "O6")); // brushes past D6
        assert!(!picks(lane, Some(vec2(7.5, 2.5)), "O6")); // around D6
        assert!(!picks(lane, None, "O7")); // their own defender can be close
        assert!(!picks(o7, None, "O6")); // nobody runs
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
