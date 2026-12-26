//! How defenders react to their player (decision 26): a beat late, and losing ground on a
//! plant. The ground lost isn't set directly; it follows from these two values. Set on its own it
//! contradicts them: a defender who reacts late but ends only a yard behind has to outrun the cutter.

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct DefenseTiming {
    /// Seconds between a player starting or planting and their defender reacting.
    pub reaction: f64,
    /// How fast a defender who reacted late can chase, as a share of their player's running speed.
    pub pace: f64,
}

/// First guesses, until the coach picks on the comparison page.
impl Default for DefenseTiming {
    fn default() -> Self {
        DefenseTiming { reaction: 0.35, pace: 1.0 }
    }
}
