//! What the app can ask the engine, as JSON in and JSON out. A play is loaded once and kept,
//! then asked about by its handle, so animating it doesn't send the whole play every frame.
//!
//! Anything wrong with a request comes back as `{"error": "…"}`. Requests never panic: a
//! panic would take the whole engine down with it in the browser.

use crate::defense::DefenseTiming;
use crate::geometry::Vec2;
use crate::model::{Incomplete, Play, RawPlay};
use crate::motion::{Leg, Motion, Profile, StepMotion};
use serde::Deserialize;
use serde_json::{Value, json};
use std::collections::HashMap;

/// A play ready to be asked about.
struct Loaded {
    play: Play,
    motion: Motion,
}

#[derive(Default)]
pub struct Engine {
    plays: HashMap<u32, Loaded>,
    last: u32,
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", rename_all_fields = "camelCase")]
enum Request {
    /// Keep a play and get a handle for it.
    Load {
        play: RawPlay,
        #[serde(default)]
        timing: DefenseTiming,
    },
    /// Forget a play.
    Unload { handle: u32 },
    /// How everyone moves in every step.
    Motion { handle: u32 },
}

impl From<Incomplete> for String {
    fn from(problem: Incomplete) -> String {
        problem.to_string()
    }
}

impl Engine {
    /// Answer one request: `{"ok": …}` or `{"error": "…"}`.
    pub fn answer(&mut self, request: &[u8]) -> String {
        let answer = serde_json::from_slice(request).map_err(|e| e.to_string()).and_then(|r| self.run(r));
        match answer {
            Ok(value) => json!({ "ok": value }),
            Err(problem) => json!({ "error": problem }),
        }
        .to_string()
    }

    fn run(&mut self, request: Request) -> Result<Value, String> {
        Ok(match request {
            Request::Load { play, timing } => {
                let play = Play::try_from(&play)?;
                let motion = Motion::new(&play, timing);
                self.last += 1;
                self.plays.insert(self.last, Loaded { play, motion });
                json!(self.last)
            }
            Request::Unload { handle } => json!(self.plays.remove(&handle).is_some()),
            Request::Motion { handle } => motion_json(self.loaded(handle)?),
        })
    }

    fn loaded(&self, handle: u32) -> Result<&Loaded, String> {
        self.plays.get(&handle).ok_or_else(|| format!("No play is loaded as {handle}."))
    }
}

/// `{ player id: { joins, steps } }`, in the shapes the TypeScript engine uses.
fn motion_json(loaded: &Loaded) -> Value {
    let Loaded { play, motion } = loaded;
    let of = |p: usize| {
        let frames = 0..play.frames.len();
        let joins: Vec<Value> = frames
            .clone()
            .map(|k| motion.join(k, p))
            .map(|j| json!({ "speed": j.speed, "flow": j.flow, "dir": j.dir }))
            .collect();
        let steps: Vec<Value> = frames.map(|i| step_json(motion.step(i, p))).collect();
        json!({ "joins": joins, "steps": steps })
    };
    play.players.iter().enumerate().map(|(p, player)| (player.id.clone(), of(p))).collect()
}

fn step_json(s: &StepMotion) -> Value {
    let Leg { path, length, duration } = s.main;
    let Profile { v0, v1, vc, ta, td, .. } = s.profile;
    json!({
        "delay": s.delay,
        "overrun": s.overrun.map(|o| json!({ "from": point(o.from), "dir": o.dir, "speed": o.speed })),
        "main": { "p0": point(path.p0), "c": point(path.c), "p1": point(path.p1), "length": length, "duration": duration },
        "profile": { "v0": v0, "v1": v1, "vc": vc, "ta": ta, "td": td, "length": length, "duration": duration },
        "duration": s.duration,
    })
}

fn point(v: Vec2) -> Value {
    json!({ "x": v.x, "y": v.y })
}

#[cfg(test)]
mod tests {
    use super::*;

    const LOAD: &str = r#"{"op":"load","play":{"players":[{"id":"O1","team":"O","guards":null}],"frames":[{"duration":0,
        "positions":{"O1":{"x":35,"y":20}},"facing":{},"curves":{},"discHolder":"O1","throwCurve":null,"release":0.4}]}}"#;

    #[test]
    fn keeps_a_play_until_its_unloaded() {
        let mut engine = Engine::default();
        assert_eq!(engine.answer(LOAD.as_bytes()), r#"{"ok":1}"#);
        assert!(engine.answer(br#"{"op":"motion","handle":1}"#).starts_with(r#"{"ok":{"O1""#));
        assert_eq!(engine.answer(br#"{"op":"unload","handle":1}"#), r#"{"ok":true}"#);
        assert!(engine.answer(br#"{"op":"motion","handle":1}"#).contains("error"));
    }

    #[test]
    fn explains_a_bad_request_and_carries_on() {
        let mut engine = Engine::default();
        assert!(engine.answer(b"not json").contains("error"));
        assert!(
            engine
                .answer(LOAD.replace(r#""discHolder":"O1""#, r#""discHolder":"O2""#).as_bytes())
                .contains("held by O2")
        );
        assert_eq!(engine.answer(LOAD.as_bytes()), r#"{"ok":1}"#);
    }
}
