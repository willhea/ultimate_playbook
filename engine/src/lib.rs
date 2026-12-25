//! The Ultimate Playbook engine: given a play, where every player and the disc are at any
//! moment, and whether the play makes sense as ultimate.
//!
//! It's a port of the TypeScript engine in `app/src/model`, which stays the reference until
//! the app switches over: `npm run test:engine` (in `app/`) runs both on the same plays.
//!
//! Positions are in yards. x runs along the field (0–110, attacking toward 110), y across
//! it (0–40). Angles are in degrees: 0 is toward x = 110, 90 toward y = 40.

pub mod api;
pub mod defenders;
pub mod defense;
pub mod field;
pub mod flight;
pub mod force;
pub mod formations;
pub mod geometry;
pub mod model;
pub mod motion;
pub mod playback;
pub mod rules;
pub mod throws;
pub mod validate;
mod wasm;
