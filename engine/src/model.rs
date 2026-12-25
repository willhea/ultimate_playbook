//! A play. `RawPlay` is the app's saved format as it arrives; `Play` is the same play once
//! it's known to be whole (everyone has a position in every step, and someone has the disc),
//! so the rest of the engine never has to ask.

use crate::geometry::{Curve, Vec2};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fmt;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Team {
    O,
    D,
}

/// The side the mark leaves open. Bottom is toward y = 40, the home sideline.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OpenSide {
    #[default]
    Bottom,
    Top,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ThrowKind {
    Flick,
    Backhand,
    Hammer,
    Scoober,
}

#[derive(Clone, Debug, Deserialize)]
pub struct RawPlayer {
    pub id: String,
    pub team: Team,
    /// Defense only: the player this defender guards.
    pub guards: Option<String>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawFrame {
    pub duration: f64,
    pub positions: BTreeMap<String, Vec2>,
    pub facing: BTreeMap<String, f64>,
    pub curves: BTreeMap<String, Vec2>,
    pub disc_holder: String,
    pub throw_curve: Option<Vec2>,
    #[serde(default)]
    pub throw_kind: Option<ThrowKind>,
    pub release: f64,
    #[serde(default)]
    pub manual: BTreeMap<String, bool>,
    #[serde(default)]
    pub timing: BTreeMap<String, RunWindow>,
}

/// When a player runs within a step, as fractions of it: they wait until `start`, and stand
/// where they end up from `end` on.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize)]
pub struct RunWindow {
    pub start: f64,
    pub end: f64,
}

impl RunWindow {
    pub const WHOLE: RunWindow = RunWindow { start: 0.0, end: 1.0 };

    /// The share of the step spent running.
    pub fn share(self) -> f64 {
        self.end - self.start
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum StackKind {
    #[default]
    Vertical,
    Horizontal,
}

#[derive(Clone, Copy, Debug, Deserialize)]
pub struct RawStack {
    pub kind: StackKind,
}

/// The parts of the app's `Play` the engine needs. Titles, notes and dates are ignored.
#[derive(Clone, Debug, Deserialize)]
pub struct RawPlay {
    pub players: Vec<RawPlayer>,
    pub frames: Vec<RawFrame>,
    #[serde(default)]
    pub open: OpenSide,
    /// The stack the play started from, if any.
    #[serde(default)]
    pub stack: Option<RawStack>,
}

/// A player's place in `Play::players`. Every per-player list in the engine is in this order.
pub type PlayerIx = usize;

#[derive(Clone, Debug)]
pub struct Player {
    pub id: String,
    pub team: Team,
    pub guards: Option<PlayerIx>,
}

/// One step: where everyone is at its end. Frame 0 is the setup.
#[derive(Clone, Debug)]
pub struct Frame {
    /// Seconds to get here from the frame before.
    pub duration: f64,
    pub positions: Vec<Vec2>,
    /// Facing set by hand, degrees. None is automatic.
    pub facing: Vec<Option<f64>>,
    /// Bend of each player's path into this frame, from the path's midpoint.
    pub curves: Vec<Option<Vec2>>,
    pub holder: PlayerIx,
    pub throw_curve: Option<Vec2>,
    /// Which throw it is. None when nobody said.
    pub throw_kind: Option<ThrowKind>,
    /// When the disc is released, as a fraction of the step.
    pub release: f64,
    /// Defenders placed by hand in this step.
    pub manual: Vec<bool>,
    /// Players who run for only part of this step. None is the whole step, or for a
    /// defender, whatever their player does.
    pub timing: Vec<Option<RunWindow>>,
}

#[derive(Clone, Debug)]
pub struct Play {
    pub players: Vec<Player>,
    /// Never empty.
    pub frames: Vec<Frame>,
    pub open: OpenSide,
    /// Plays without a stack count as vertical.
    pub stack: StackKind,
}

/// Why a play can't be animated.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Incomplete {
    NoFrames,
    SamePlayerTwice(String),
    NoPosition { player: String, frame: usize },
    HolderNotPlaying { holder: String, frame: usize },
}

impl fmt::Display for Incomplete {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Incomplete::NoFrames => write!(f, "The play has no setup."),
            Incomplete::SamePlayerTwice(id) => write!(f, "{id} is in the play twice."),
            Incomplete::NoPosition { player, frame } => write!(f, "{player} has no position in frame {frame}."),
            Incomplete::HolderNotPlaying { holder, frame } => {
                write!(f, "The disc is held by {holder} in frame {frame}, who isn't in the play.")
            }
        }
    }
}

impl TryFrom<&RawPlay> for Play {
    type Error = Incomplete;

    fn try_from(raw: &RawPlay) -> Result<Play, Incomplete> {
        if raw.frames.is_empty() {
            return Err(Incomplete::NoFrames);
        }
        let mut index: BTreeMap<&str, PlayerIx> = BTreeMap::new();
        for (ix, p) in raw.players.iter().enumerate() {
            if index.insert(&p.id, ix).is_some() {
                return Err(Incomplete::SamePlayerTwice(p.id.clone()));
            }
        }
        let players: Vec<Player> = raw
            .players
            .iter()
            .map(|p| Player {
                id: p.id.clone(),
                team: p.team,
                guards: p.guards.as_deref().and_then(|g| index.get(g).copied()),
            })
            .collect();
        let frames = raw
            .frames
            .iter()
            .enumerate()
            .map(|(frame, f)| {
                let positions = players
                    .iter()
                    .map(|p| {
                        let at = f.positions.get(&p.id).copied();
                        at.ok_or_else(|| Incomplete::NoPosition { player: p.id.clone(), frame })
                    })
                    .collect::<Result<Vec<Vec2>, Incomplete>>()?;
                let holder = index.get(f.disc_holder.as_str()).copied();
                let holder =
                    holder.ok_or_else(|| Incomplete::HolderNotPlaying { holder: f.disc_holder.clone(), frame })?;
                Ok(Frame {
                    duration: f.duration,
                    positions,
                    facing: players.iter().map(|p| f.facing.get(&p.id).copied()).collect(),
                    curves: players.iter().map(|p| f.curves.get(&p.id).copied()).collect(),
                    holder,
                    throw_curve: f.throw_curve,
                    throw_kind: f.throw_kind,
                    release: f.release,
                    manual: players.iter().map(|p| f.manual.get(&p.id).copied().unwrap_or(false)).collect(),
                    timing: players.iter().map(|p| f.timing.get(&p.id).copied()).collect(),
                })
            })
            .collect::<Result<Vec<Frame>, Incomplete>>()?;
        Ok(Play { players, frames, open: raw.open, stack: raw.stack.map_or(StackKind::default(), |s| s.kind) })
    }
}

impl Play {
    /// Player `p`'s path into frame `i` (which must be a step, not the setup), as drawn.
    pub fn path(&self, i: usize, p: PlayerIx) -> Curve {
        let to = &self.frames[i];
        Curve::bent(self.frames[i - 1].positions[p], to.positions[p], to.curves[p])
    }
}

#[cfg(test)]
pub(crate) mod testing {
    use super::*;

    /// A play from each player's spots, one per frame, with 2-second steps. The first player has the disc.
    pub fn play(players: &[(&str, Option<&str>, &[Vec2])]) -> Play {
        let raw = RawPlay {
            players: players
                .iter()
                .map(|(id, guards, _)| RawPlayer {
                    id: id.to_string(),
                    team: if id.starts_with('O') { Team::O } else { Team::D },
                    guards: guards.map(str::to_string),
                })
                .collect(),
            frames: (0..players[0].2.len())
                .map(|i| RawFrame {
                    duration: 2.0,
                    positions: players.iter().map(|(id, _, at)| (id.to_string(), at[i])).collect(),
                    facing: BTreeMap::new(),
                    curves: BTreeMap::new(),
                    disc_holder: players[0].0.to_string(),
                    throw_curve: None,
                    throw_kind: None,
                    release: 0.4,
                    manual: BTreeMap::new(),
                    timing: BTreeMap::new(),
                })
                .collect(),
            open: OpenSide::Bottom,
            stack: None,
        };
        Play::try_from(&raw).expect("a whole play")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const WHOLE: &str = r#"{"players":[{"id":"O1","team":"O","number":1,"guards":null}],
        "frames":[{"id":"f","duration":0,"positions":{"O1":{"x":35,"y":20}},"facing":{},"curves":{},
        "discHolder":"O1","throwCurve":null,"release":0.4}]}"#;

    fn read(json: &str) -> Result<Play, Incomplete> {
        Play::try_from(&serde_json::from_str::<RawPlay>(json).expect("readable"))
    }

    #[test]
    fn reads_the_apps_format_and_forces_home_unless_told() {
        let play = read(WHOLE).expect("a whole play");
        assert_eq!(play.open, OpenSide::Bottom);
        assert_eq!(play.frames[0].holder, 0);
    }

    #[test]
    fn refuses_a_play_with_someone_or_the_disc_missing() {
        let nobody = read(&WHOLE.replace(r#""positions":{"O1""#, r#""positions":{"O9""#));
        assert_eq!(nobody.unwrap_err(), Incomplete::NoPosition { player: "O1".into(), frame: 0 });
        let disc = read(&WHOLE.replace(r#""discHolder":"O1""#, r#""discHolder":"O9""#));
        assert_eq!(disc.unwrap_err(), Incomplete::HolderNotPlaying { holder: "O9".into(), frame: 0 });
    }
}
