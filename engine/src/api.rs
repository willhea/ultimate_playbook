//! What the app can ask the engine, as JSON in and JSON out. A play is loaded once and kept,
//! then asked about by its handle, so animating it doesn't send the whole play every frame.
//! Editing questions (where the defenders go) take the play itself.
//!
//! Anything wrong with a request comes back as `{"error": "…"}`. Requests never panic: a
//! panic would take the whole engine down with it in the browser.

use crate::defenders::{TRAIL, guarding, place_defenders, placed_by_hand};
use crate::defense::DefenseTiming;
use crate::flight::{self, Flight};
use crate::force::{ForceView, force_view, holder_at};
use crate::formations::{GUARD_GAP, HORIZONTAL_GUARD_GAP, dump_guard_spot, guard_spot, mark_spot};
use crate::geometry::Vec2;
use crate::model::{Frame, Incomplete, OpenSide, Play, RawPlay, ThrowKind};
use crate::motion::{Leg, Profile, StepMotion};
use crate::playback::{DiscView, Playback};
use crate::rules::check_rules;
use crate::stall::{StallView, stall_view, stalls};
use crate::throws::{self, CURVE, Curviness, Pace, Shape, Words, lead_on_the_plant, release_for_speed, shape_throw};
use crate::validate::validate;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::collections::HashMap;

#[derive(Default)]
pub struct Engine {
    plays: HashMap<u32, Playback>,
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
    /// The time each frame is reached, seconds.
    Times { handle: u32 },
    /// Where everyone and the disc are `time` seconds in, the force, and the stall count.
    Evaluate { handle: u32, time: f64 },
    /// Which way each player faces with the play stopped on each frame.
    Standing { handle: u32 },
    /// The throw into each frame, if there is one.
    Throws { handle: u32 },
    /// Where a play breaks the coaching rules.
    Rules { handle: u32 },
    /// Everyone who holds the disc until the stall count reaches ten.
    Stalls { handle: u32 },
    /// What's wrong with a play. Takes the play itself, since it may not be whole enough to load.
    Validate {
        play: RawPlay,
        #[serde(default)]
        timing: DefenseTiming,
    },
    /// Where the automatic defenders go in every frame.
    PlaceDefenders {
        play: RawPlay,
        #[serde(default)]
        timing: DefenseTiming,
    },
    /// Set up the throw in a step to match the words. Answers with every frame, as changed.
    Throw {
        play: RawPlay,
        step: usize,
        when: Release,
        #[serde(default)]
        words: Words,
    },
    /// Who to mark as placed by hand in an old play.
    UpgradeDefenders { play: RawPlay },
    /// The numbers the app shows or measures with.
    Numbers,
    /// The bend for a throw in words.
    Bend { from: Vec2, to: Vec2, kind: ThrowKind, shape: Shape, curve: Curviness },
    /// A throw to draw: its path from above, and how high it is along the way if it's `seconds` in the air.
    Flight { from: Vec2, to: Vec2, bend: Option<Vec2>, kind: Option<ThrowKind>, seconds: f64 },
    /// Where a mark stands.
    MarkSpot { thrower: Vec2, open: OpenSide },
    /// Where a defender guards someone downfield of the disc.
    GuardSpot { cutter: Vec2, disc: Vec2, open: OpenSide, gap: f64 },
    /// Where a defender guards someone behind the disc.
    DumpGuardSpot { dump: Vec2, disc: Vec2, gap: f64 },
}

/// When a throw is released.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum Release {
    /// When the step says; only its shape changes.
    AsWritten,
    /// So it flies at this speed (yd/s) and reaches the receiver as they catch it.
    ForSpeed(f64),
    /// As the receiver plants, leading them. Changes how long the step is and how far they run.
    OnThePlant(f64),
}

impl From<Incomplete> for String {
    fn from(problem: Incomplete) -> String {
        problem.to_string()
    }
}

impl Engine {
    /// Answer one request: `{"ok": …}` or `{"error": "…"}`.
    pub fn answer(&mut self, request: &[u8]) -> String {
        let request = serde_json::from_slice(request).map_err(|e| e.to_string());
        // Straight to text: this one is asked many times a second.
        if let Ok(Request::Evaluate { handle, time }) = request {
            let ok =
                self.loaded(handle).and_then(|p| serde_json::to_string(&moment(p, time)).map_err(|e| e.to_string()));
            return ok.map_or_else(|e| json!({ "error": e }).to_string(), |ok| format!(r#"{{"ok":{ok}}}"#));
        }
        match request.and_then(|r| self.run(r)) {
            Ok(value) => json!({ "ok": value }),
            Err(problem) => json!({ "error": problem }),
        }
        .to_string()
    }

    fn run(&mut self, request: Request) -> Result<Value, String> {
        Ok(match request {
            Request::Load { play, timing } => {
                let play = Play::try_from(&play)?;
                self.last += 1;
                self.plays.insert(self.last, Playback::new(play, timing));
                json!(self.last)
            }
            Request::Unload { handle } => json!(self.plays.remove(&handle).is_some()),
            Request::Motion { handle } => motion_json(self.loaded(handle)?),
            Request::Times { handle } => json!(self.loaded(handle)?.frame_times()),
            Request::Evaluate { handle, time } => json!(moment(self.loaded(handle)?, time)),
            Request::Standing { handle } => standing_json(self.loaded(handle)?),
            Request::Throws { handle } => throws_json(self.loaded(handle)?),
            Request::Rules { handle } => json!(check_rules(self.loaded(handle)?)),
            Request::Stalls { handle } => json!(stalls(self.loaded(handle)?)),
            Request::PlaceDefenders { play, timing } => placed_json(&Play::try_from(&play)?, timing),
            Request::Throw { play, step, when, words } => thrown_json(&throw(&play, step, when, words)?),
            Request::UpgradeDefenders { play } => by_hand_json(&Play::try_from(&play)?),
            Request::Numbers => numbers_json(),
            Request::Bend { from, to, kind, shape, curve } => {
                json!(throws::bend(from, to, kind, shape, curve).map(point))
            }
            Request::Flight { from, to, bend, kind, seconds } => {
                flight_json(&Flight::new(from, to, bend), kind, seconds)
            }
            Request::MarkSpot { thrower, open } => point(mark_spot(thrower, open)),
            Request::GuardSpot { cutter, disc, open, gap } => point(guard_spot(cutter, disc, open, gap)),
            Request::DumpGuardSpot { dump, disc, gap } => point(dump_guard_spot(dump, disc, gap)),
            Request::Validate { play, timing } => json!(validate(&play, timing)),
        })
    }

    fn loaded(&self, handle: u32) -> Result<&Playback, String> {
        self.plays.get(&handle).ok_or_else(|| format!("No play is loaded as {handle}."))
    }
}

fn throw(play: &RawPlay, step: usize, when: Release, words: Words) -> Result<Play, String> {
    let play = Play::try_from(play)?;
    if step == 0 || step >= play.frames.len() {
        return Err(format!("There's no step {step}."));
    }
    match when {
        Release::AsWritten => Ok(shape_throw(&play, step, words)),
        Release::ForSpeed(speed) => release_for_speed(&play, step, speed, words),
        Release::OnThePlant(speed) => lead_on_the_plant(&play, step, speed, words),
    }
}

/// For every frame, the fields that setting up a throw can change, as the app stores them.
fn thrown_json(play: &Play) -> Value {
    let of = |f: &Frame| {
        let by_id = |of: &dyn Fn(usize) -> Option<Vec2>| -> Value {
            let ids = play.players.iter().enumerate();
            ids.filter_map(|(p, player)| Some((player.id.clone(), point(of(p)?)))).collect()
        };
        let mut frame = json!({
            "duration": f.duration,
            "release": f.release,
            "throwCurve": f.throw_curve.map(point),
            "positions": by_id(&|p| Some(f.positions[p])),
            "curves": by_id(&|p| f.curves[p]),
        });
        if let Some(kind) = f.throw_kind {
            frame["throwKind"] = json!(kind);
        }
        frame
    };
    play.frames.iter().map(of).collect()
}

/// `{ player id: { joins, steps } }`, for the app's tests.
fn motion_json(loaded: &Playback) -> Value {
    let Playback { play, motion } = loaded;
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

/// One moment of a play. Asked for on every frame while a play runs, so it's kept small: the
/// players are one list of numbers, x, y and facing for each, in the play's order.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Moment<'a> {
    players: Vec<f64>,
    disc: Vec2,
    in_flight: bool,
    height: f64,
    /// Only for a hammer or scoober in the air.
    #[serde(skip_serializing_if = "Option::is_none")]
    tilt: Option<Vec2>,
    index: usize,
    u: f64,
    force: Option<Value>,
    /// Who has the disc. Null in the air.
    holder: Option<&'a str>,
    /// The stall count and what to look for. Null in the air and after a goal.
    stall: Option<StallView>,
}

fn moment(loaded: &Playback, time: f64) -> Moment<'_> {
    let play = &loaded.play;
    let view = loaded.evaluate(time);
    let DiscView { pos, in_flight, height, tilt } = view.disc;
    Moment {
        players: view.players.iter().flat_map(|p| [p.pos.x, p.pos.y, p.facing]).collect(),
        disc: pos,
        in_flight,
        height,
        tilt,
        index: view.index,
        u: view.u,
        force: force_view(play, &view).map(|f| force_json(play, f)),
        holder: holder_at(play, &view).map(|p| play.players[p].id.as_str()),
        stall: stall_view(loaded, time),
    }
}

fn force_json(play: &Play, f: ForceView) -> Value {
    json!({
        "thrower": play.players[f.thrower].id,
        "mark": play.players[f.mark].id,
        "breakSide": point(f.break_side),
        "strength": f.strength,
    })
}

/// `{ player id: [facing at each frame] }`.
fn standing_json(loaded: &Playback) -> Value {
    let play = &loaded.play;
    let of = |p: usize| (0..play.frames.len()).map(|k| loaded.static_facing(k, p)).collect::<Vec<f64>>();
    play.players.iter().enumerate().map(|(p, player)| (player.id.clone(), json!(of(p)))).collect()
}

/// One entry per frame, null where there's no throw. An infinite speed is null too: JSON has no infinity.
fn throws_json(loaded: &Playback) -> Value {
    let throw = |i: usize| {
        loaded.throw_flight(i).map(|t| {
            let mut throw = json!({
                "from": point(t.from),
                "to": point(t.to),
                "release": t.release,
                "caught": t.caught,
                "speed": t.speed,
                "catchAt": loaded.catch_at(i),
                "releaseAt": loaded.release_at(i),
            });
            if let Some(kind) = t.kind {
                throw["kind"] = json!(kind);
            }
            throw
        })
    };
    json!((0..loaded.play.frames.len()).map(throw).collect::<Vec<_>>())
}

/// For every frame, `{ defender id: { to, bend } }` for those placed automatically in it.
fn placed_json(play: &Play, timing: DefenseTiming) -> Value {
    let placed = place_defenders(play, timing);
    let of = |(i, frame): (usize, &Frame)| -> Value {
        guarding(&placed)
            .filter(|&(d, _)| i > 0 && !frame.manual[d])
            .map(|(d, _)| {
                let to = point(frame.positions[d]);
                let bend = frame.curves[d].map(point);
                (placed.players[d].id.clone(), json!({ "to": to, "bend": bend }))
            })
            .collect::<serde_json::Map<String, Value>>()
            .into()
    };
    placed.frames.iter().enumerate().map(of).collect()
}

/// For every frame, the ids of the defenders to mark as placed by hand.
fn by_hand_json(play: &Play) -> Value {
    let by_hand = placed_by_hand(play, DefenseTiming::default());
    let of = |i: usize| -> Value {
        by_hand.iter().filter(|(k, _)| *k == i).map(|&(_, d)| json!(play.players[d].id)).collect()
    };
    (0..play.frames.len()).map(of).collect()
}

fn numbers_json() -> Value {
    let paces = [("hard", Pace::Hard), ("normal", Pace::Normal), ("floaty", Pace::Floaty), ("huck", Pace::Huck)];
    json!({
        "trail": TRAIL,
        "guardGap": GUARD_GAP,
        "horizontalGuardGap": HORIZONTAL_GUARD_GAP,
        "defense": DefenseTiming::default(),
        "paceSpeed": paces.iter().map(|(name, pace)| (name.to_string(), json!(pace.speed()))).collect::<Value>(),
        "curves": {
            "first": Curviness::First.swings(),
            "more": Curviness::More.swings(),
            "most": Curviness::Most.swings(),
        },
        "curve": CURVE,
    })
}

/// `{ path, widest, side }`: points from above, the point furthest from straight, and where the
/// disc is and how high (0–1) at even moments of the flight.
fn flight_json(throw: &Flight, kind: Option<ThrowKind>, seconds: f64) -> Value {
    const MOMENTS: u32 = 40;
    let moment = |k: u32| {
        let v = f64::from(k) / f64::from(MOMENTS);
        let pos = throw.at(flight::progress(v, seconds));
        json!({ "pos": point(pos), "height": flight::height(v, seconds, kind) })
    };
    json!({
        "path": throw.path().into_iter().map(point).collect::<Vec<_>>(),
        "widest": point(throw.widest()),
        "side": (0..=MOMENTS).map(moment).collect::<Vec<_>>(),
    })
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
    fn answers_about_the_play_at_any_time() {
        let mut engine = Engine::default();
        engine.answer(LOAD.as_bytes());
        assert_eq!(engine.answer(br#"{"op":"times","handle":1}"#), r#"{"ok":[0.0]}"#);
        assert_eq!(engine.answer(br#"{"op":"throws","handle":1}"#), r#"{"ok":[null]}"#);
        assert_eq!(engine.answer(br#"{"op":"standing","handle":1}"#), r#"{"ok":{"O1":[0.0]}}"#);
        let now = engine.answer(br#"{"op":"evaluate","handle":1,"time":1e300}"#);
        assert!(now.contains(r#""force":null"#) && now.contains(r#""inFlight":false"#), "{now}");
        assert!(engine.answer(br#"{"op":"evaluate","handle":2,"time":0}"#).contains("error"));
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

    #[test]
    fn places_defenders_in_a_play_sent_with_the_question() {
        let mut engine = Engine::default();
        let request = LOAD.replace(r#""op":"load""#, r#""op":"placeDefenders""#);
        assert_eq!(engine.answer(request.as_bytes()), r#"{"ok":[{}]}"#);
        let request = LOAD.replace(r#""op":"load""#, r#""op":"upgradeDefenders""#);
        assert_eq!(engine.answer(request.as_bytes()), r#"{"ok":[[]]}"#);
    }

    #[test]
    fn a_throw_in_a_step_that_isnt_there_is_refused() {
        let mut engine = Engine::default();
        for step in ["0", "1", "99"] {
            let ask = format!(r#""op":"throw","step":{step},"when":{{"forSpeed":14}}"#);
            assert!(engine.answer(LOAD.replace(r#""op":"load""#, &ask).as_bytes()).contains("There's no step"));
        }
    }
}
