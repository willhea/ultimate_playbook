//! Whether a play is possible: players on the field, nobody standing on or running through
//! anyone else, believable running and throwing speeds.
//!
//! Each check is one function that lists what's wrong in one step. To add a check, write the
//! function and add it to `validate`. These read a `RawPlay`, because a play with someone
//! missing should be explained, not refused.

use crate::defense::DefenseTiming;
use crate::field::{LENGTH, MARGIN, PLAYER_RADIUS, WIDTH};
use crate::geometry::{Vec2, dist};
use crate::model::{Play, RawFrame, RawPlay, RawPlayer, Team};
use crate::motion::leg;
use crate::playback::Playback;
use crate::stall::{STALLED, Stall, stalls};
use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Level {
    Error,
    Warning,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Code {
    TooManyPlayers,
    MissingPosition,
    OutOfBounds,
    HolderNotOffense,
    BadDuration,
    BadRelease,
    Overlap,
    RunThrough,
    TooFast,
    ThrowTooFast,
    ThrowTooSlow,
    Stalled,
    DefenderFar,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Issue {
    pub level: Level,
    pub code: Code,
    /// Frame the issue is in (0 = setup).
    pub frame: usize,
    pub players: Vec<String>,
    pub message: String,
}

/// Fast but human: elite players top out around 10 yd/s.
pub const MAX_RUN_SPEED: f64 = 9.0;
/// Slowest and fastest average disc speed over a throw, yd/s.
pub const THROW_SPEED: (f64, f64) = (5.0, 30.0);
/// How far a person-to-person defender can start from their player.
pub const MAX_GUARD_DISTANCE: f64 = 6.0;
/// A defender can stand tighter on the player they guard than anyone else can stand to anyone.
pub const MIN_GUARD_DISTANCE: f64 = 2.2;
/// Partway through a step, players can brush past each other, but not run through each other.
pub const MIN_PASSING_DISTANCE: f64 = 1.8;
const TEAM_SIZE: usize = 7;
/// How many moments of a step are checked for players running through each other.
const MOMENTS: u32 = 24;

/// Everything wrong with a play, in the order it happens. When someone's position or the disc
/// is missing, the play can't be animated, so runs and throws aren't checked.
pub fn validate(play: &RawPlay, timing: DefenseTiming) -> Vec<Issue> {
    let playback = Play::try_from(play).ok().map(|whole| Playback::new(whole, timing));
    let mut issues = team_sizes(play);
    let stalls = playback.as_ref().map(stalls).unwrap_or_default();
    for (k, f) in play.frames.iter().enumerate() {
        issues.extend(positions(play, k, f));
        issues.extend(holder(play, k, f));
        issues.extend(step_timing(k, f));
        issues.extend(overlaps(play, k, f));
        if k > 0
            && let Some(playback) = &playback
        {
            issues.extend(running_speeds(playback, timing, k));
            issues.extend(run_throughs(playback, k));
            issues.extend(throw_speed(playback, k));
        }
        issues.extend(stalls.iter().filter(|s| s.step == k).map(stalled));
    }
    issues.extend(guarding_distances(play));
    issues
}

fn issue(level: Level, code: Code, frame: usize, players: &[&str], message: String) -> Issue {
    Issue { level, code, frame, players: players.iter().map(|p| p.to_string()).collect(), message }
}

fn team_sizes(play: &RawPlay) -> Vec<Issue> {
    [(Team::O, "Offense"), (Team::D, "Defense")]
        .into_iter()
        .filter_map(|(team, name)| {
            let n = play.players.iter().filter(|p| p.team == team).count();
            (n > TEAM_SIZE).then(|| {
                let message = format!("{name} has {n} players; the limit is {TEAM_SIZE}.");
                issue(Level::Error, Code::TooManyPlayers, 0, &[], message)
            })
        })
        .collect()
}

fn positions(play: &RawPlay, k: usize, f: &RawFrame) -> Vec<Issue> {
    let on = |v: f64, size: f64| (-MARGIN..=size + MARGIN).contains(&v);
    play.players
        .iter()
        .filter_map(|RawPlayer { id, .. }| match f.positions.get(id) {
            None => Some(issue(Level::Error, Code::MissingPosition, k, &[id], format!("{id} has no position."))),
            Some(at) if on(at.x, LENGTH) && on(at.y, WIDTH) => None,
            Some(_) => {
                Some(issue(Level::Error, Code::OutOfBounds, k, &[id], format!("{id} is off the edge of the field.")))
            }
        })
        .collect()
}

fn holder(play: &RawPlay, k: usize, f: &RawFrame) -> Option<Issue> {
    let id = &f.disc_holder;
    let on_offense = play.players.iter().find(|p| p.id == *id).is_some_and(|p| p.team == Team::O);
    (!on_offense).then(|| {
        let message = format!("The disc is held by {id}, who isn't on offense.");
        issue(Level::Error, Code::HolderNotOffense, k, &[id], message)
    })
}

fn step_timing(k: usize, f: &RawFrame) -> Vec<Issue> {
    let mut issues = Vec::new();
    let lasts = f.duration > 0.0;
    if k > 0 && !lasts {
        let message = "Steps need a length greater than zero.".to_string();
        issues.push(issue(Level::Error, Code::BadDuration, k, &[], message));
    }
    if f.release < 0.0 || f.release > 0.95 {
        let message = "The release has to be between the start and end of the step.".to_string();
        issues.push(issue(Level::Error, Code::BadRelease, k, &[], message));
    }
    issues
}

/// Every pair of things in a list, once each.
fn pairs<T>(list: &[T]) -> impl Iterator<Item = (&T, &T)> {
    list.iter().enumerate().flat_map(|(i, a)| list[i + 1..].iter().map(move |b| (a, b)))
}

/// Nobody standing on top of anybody at the end of a step.
fn overlaps(play: &RawPlay, k: usize, f: &RawFrame) -> Vec<Issue> {
    pairs(&play.players)
        .filter(|(a, b)| {
            let guarding = a.guards.as_ref() == Some(&b.id) || b.guards.as_ref() == Some(&a.id);
            let minimum = if guarding { MIN_GUARD_DISTANCE } else { PLAYER_RADIUS * 2.0 };
            apart(f, &a.id, &b.id).is_some_and(|d| d < minimum)
        })
        .map(|(a, b)| {
            let message = format!("{} and {} overlap.", a.id, b.id);
            issue(Level::Warning, Code::Overlap, k, &[&a.id, &b.id], message)
        })
        .collect()
}

fn apart(f: &RawFrame, a: &str, b: &str) -> Option<f64> {
    Some(dist(*f.positions.get(a)?, *f.positions.get(b)?))
}

fn running_speeds(playback: &Playback, timing: DefenseTiming, k: usize) -> Vec<Issue> {
    let play = &playback.play;
    play.players
        .iter()
        .enumerate()
        .filter_map(|(p, player)| {
            let run = leg(play, timing, k, p);
            let speed = run.length / run.duration;
            (speed > MAX_RUN_SPEED).then(|| {
                let id = &player.id;
                let message = format!("{id} runs {} yd/s; that's faster than a person can run.", one_place(speed));
                issue(Level::Warning, Code::TooFast, k, &[id], message)
            })
        })
        .collect()
}

/// Nobody runs through anybody partway through a step. Each pair is listed once, in the order they meet.
fn run_throughs(playback: &Playback, k: usize) -> Vec<Issue> {
    let players = &playback.play.players;
    let mut met: Vec<(usize, usize)> = Vec::new();
    for s in 1..MOMENTS {
        let u = f64::from(s) / f64::from(MOMENTS);
        let at: Vec<(usize, Vec2)> = (0..players.len()).map(|p| (p, playback.path_pos(k, p, u))).collect();
        for ((a, pa), (b, pb)) in pairs(&at) {
            if dist(*pa, *pb) < MIN_PASSING_DISTANCE && !met.contains(&(*a, *b)) {
                met.push((*a, *b));
            }
        }
    }
    met.into_iter()
        .map(|(a, b)| {
            let (a, b) = (&players[a].id, &players[b].id);
            issue(Level::Warning, Code::RunThrough, k, &[a, b], format!("{a} and {b} run through each other."))
        })
        .collect()
}

fn throw_speed(playback: &Playback, k: usize) -> Option<Issue> {
    let speed = playback.throw_flight(k)?.speed;
    let (slowest, fastest) = THROW_SPEED;
    let shown = one_place(speed);
    let (code, message) = if speed > fastest {
        (Code::ThrowTooFast, format!("The throw travels {shown} yd/s; give it more time."))
    } else if speed < slowest {
        (Code::ThrowTooSlow, format!("The throw floats at {shown} yd/s; it would be easy to block."))
    } else {
        return None;
    };
    let play = &playback.play;
    let id = |frame: usize| play.players[play.frames[frame].holder].id.as_str();
    Some(issue(Level::Warning, code, k, &[id(k - 1), id(k)], message))
}

/// Nobody still has the disc when the stall count reaches ten: that's a turnover.
fn stalled(Stall { player, step }: &Stall) -> Issue {
    let message = format!("{player} still has the disc at stall {STALLED}. That's a turnover.");
    issue(Level::Error, Code::Stalled, *step, &[player], message)
}

fn guarding_distances(play: &RawPlay) -> Vec<Issue> {
    let Some(setup) = play.frames.first() else { return Vec::new() };
    play.players
        .iter()
        .filter(|p| p.team == Team::D)
        .filter_map(|RawPlayer { id, guards, .. }| {
            let guarded = guards.as_ref()?;
            let d = apart(setup, id, guarded)?;
            (d > MAX_GUARD_DISTANCE).then(|| {
                let message = format!("{id} starts {} yd from {guarded}, who they guard.", one_place(d));
                issue(Level::Warning, Code::DefenderFar, 0, &[id, guarded], message)
            })
        })
        .collect()
}

/// A number to one decimal place, worded as JavaScript's `toFixed(1)` does: exact halves
/// round up (Rust rounds them to even), and too big to count is "Infinity".
pub(crate) fn one_place(x: f64) -> String {
    if x.is_infinite() {
        return "Infinity".to_string();
    }
    let exact_half = (x * 4.0).fract() == 0.0 && (x * 2.0).fract() != 0.0;
    format!("{:.1}", if exact_half { x + 0.01 } else { x })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::geometry::vec2;
    use crate::model::OpenSide;
    use std::collections::BTreeMap;

    type Spots<'a> = &'a [(&'a str, Vec2)];

    /// A play from where everyone is in each frame. Whoever has the disc comes first. D7 guards O7, and so on.
    fn play(frames: &[Spots]) -> RawPlay {
        let players = frames[0].iter().map(|(id, _)| RawPlayer {
            id: id.to_string(),
            team: if id.starts_with('O') { Team::O } else { Team::D },
            guards: id.strip_prefix('D').map(|n| format!("O{n}")),
        });
        let frame = |spots: &Spots| RawFrame {
            duration: 2.0,
            positions: spots.iter().map(|(id, at)| (id.to_string(), *at)).collect(),
            facing: BTreeMap::new(),
            curves: BTreeMap::new(),
            disc_holder: spots[0].0.to_string(),
            throw_curve: None,
            throw_kind: None,
            release: 0.4,
            manual: BTreeMap::new(),
            timing: BTreeMap::new(),
        };
        RawPlay {
            players: players.collect(),
            frames: frames.iter().map(frame).collect(),
            open: OpenSide::Bottom,
            stack: None,
        }
    }

    fn found(play: &RawPlay) -> Vec<Code> {
        validate(play, DefenseTiming::default()).into_iter().map(|i| i.code).collect()
    }

    const O1: (&str, Vec2) = ("O1", vec2(35.0, 20.0));

    #[test]
    fn an_easy_cut_and_throw_is_fine() {
        let set: Spots = &[O1, ("O7", vec2(65.0, 15.0)), ("D7", vec2(69.0, 17.0))];
        let cut: Spots = &[O1, ("O7", vec2(55.0, 18.0)), ("D7", vec2(58.0, 20.0))];
        let caught: Spots = &[("O7", vec2(55.0, 18.0)), O1, ("D7", vec2(58.0, 20.0))];
        assert_eq!(found(&play(&[set, cut, caught])), []);
    }

    #[test]
    fn nobody_outruns_a_person_or_leaves_the_field() {
        let fast = play(&[&[O1, ("O7", vec2(60.0, 20.0))], &[O1, ("O7", vec2(90.0, 20.0))]]);
        assert_eq!(found(&fast), [Code::TooFast]);
        assert_eq!(found(&play(&[&[O1, ("O7", vec2(60.0, 44.0))]])), [Code::OutOfBounds]);
    }

    #[test]
    fn nobody_runs_through_anybody() {
        let from: Spots = &[O1, ("O6", vec2(60.0, 10.0)), ("O7", vec2(60.0, 20.0))];
        let swap: Spots = &[O1, ("O6", vec2(60.0, 20.0)), ("O7", vec2(60.0, 10.0))];
        assert_eq!(found(&play(&[from, swap])), [Code::RunThrough]);
    }

    #[test]
    fn a_defender_can_stand_tighter_on_their_own_player_than_on_anyone_else() {
        let near = |d: &'static str| {
            let frame: Spots = &[O1, ("O7", vec2(60.0, 20.0)), (d, vec2(62.5, 20.0))];
            found(&play(&[frame]))
        };
        assert_eq!(near("D7"), []);
        assert_eq!(near("D6"), [Code::Overlap]);
    }

    #[test]
    fn nobody_holds_the_disc_to_ten() {
        let still: Spots = &[O1, ("O7", vec2(60.0, 20.0))];
        let mut p = play(&[still, still, still]);
        assert_eq!(found(&p), []);
        p.frames[2].duration = 7.0;
        let issues = validate(&p, DefenseTiming::default());
        assert_eq!(issues.len(), 1);
        assert_eq!((issues[0].code, issues[0].level, issues[0].frame), (Code::Stalled, Level::Error, 2));
    }

    #[test]
    fn a_missing_player_is_explained_rather_than_refused() {
        let mut p = play(&[&[O1, ("O7", vec2(60.0, 20.0))], &[O1, ("O7", vec2(60.0, 20.0))]]);
        p.frames[1].positions.remove("O7");
        assert_eq!(found(&p), [Code::MissingPosition]);
    }

    #[test]
    fn numbers_read_the_way_the_app_writes_them() {
        assert_eq!([6.25, 6.75, 6.349, 9.0].map(one_place), ["6.3", "6.8", "6.3", "9.0"]);
        assert_eq!(one_place(f64::INFINITY), "Infinity");
    }
}
