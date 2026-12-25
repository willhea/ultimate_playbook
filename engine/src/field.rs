//! The USA Ultimate outdoor field, in yards: 70 × 40 with 20-yard end zones. The offense
//! attacks toward x = 110.

pub const LENGTH: f64 = 110.0;
pub const WIDTH: f64 = 40.0;
/// How far outside the lines a player can be.
pub const MARGIN: f64 = 3.0;
/// The end zone the offense attacks starts here.
pub const GOAL_LINE: f64 = 90.0;
/// Drawn radius of a player. Bigger than life so the numbers are readable.
pub const PLAYER_RADIUS: f64 = 1.45;
