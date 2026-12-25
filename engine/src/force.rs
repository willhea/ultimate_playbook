//! Showing the force (spec A-2/A-3). The coach's design: the mark holds both arms straight
//! out, and the break side, the half of the field the mark takes away, is shaded. The line
//! splitting the field runs through the thrower, parallel to the mark's arms. It's a simple
//! 180° split; real break throws can bend round it.

use crate::geometry::{Vec2, dist, smoothstep, vec2};
use crate::model::{Play, PlayerIx, Team};
use crate::playback::{PlayView, release_in};

/// A defender this close to the thrower is marking them: the force is shown fully here (yards)...
pub const MARK_FULL: f64 = 3.2;
/// ...and not at all from here, fading in between as they arrive.
pub const MARK_NONE: f64 = 4.5;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ForceView {
    pub thrower: PlayerIx,
    pub mark: PlayerIx,
    /// Unit vector from the thrower toward the break side (toward the mark).
    pub break_side: Vec2,
    /// 0–1: how fully the force is shown (fades in while the mark sets up).
    pub strength: f64,
}

/// Who has the disc at this moment, or None while it's in the air. `view` is of this `play`.
pub fn holder_at(play: &Play, view: &PlayView) -> Option<PlayerIx> {
    if view.disc.in_flight {
        return None;
    }
    let f = &play.frames[view.index];
    if view.index == 0 || view.u >= 1.0 {
        return Some(f.holder);
    }
    let prev = &play.frames[view.index - 1];
    let released = view.u >= release_in(f);
    Some(if prev.holder != f.holder && !released { prev.holder } else { f.holder })
}

pub fn force_view(play: &Play, view: &PlayView) -> Option<ForceView> {
    let thrower = holder_at(play, view)?;
    // A player who caught the disc in this step isn't marked yet: the mark sets up in the next step (decision #27).
    let start_holder = play.frames[view.index.saturating_sub(1)].holder;
    if view.index > 0 && thrower != start_holder {
        return None;
    }
    let t = view.players[thrower].pos;
    let mut best: Option<(PlayerIx, f64)> = None;
    for (p, player) in play.players.iter().enumerate() {
        if player.team != Team::D || player.guards != Some(thrower) {
            continue;
        }
        let d = dist(view.players[p].pos, t);
        if best.is_none_or(|(_, nearest)| d < nearest) {
            best = Some((p, d));
        }
    }
    let (mark, d) = best?;
    if d < 1e-6 {
        return None;
    }
    let strength = 1.0 - smoothstep(MARK_FULL, MARK_NONE, d);
    if strength <= 0.0 {
        return None;
    }
    let m = view.players[mark].pos;
    Some(ForceView { thrower, mark, break_side: vec2((m.x - t.x) / d, (m.y - t.y) / d), strength })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::defense::DefenseTiming;
    use crate::playback::Playback;
    use crate::playback::testing::throw_to_a_cut;

    fn cut() -> Playback {
        throw_to_a_cut(vec2(65.0, 20.0), vec2(50.0, 25.0))
    }

    fn at(playback: &Playback, time: f64) -> Option<ForceView> {
        force_view(&playback.play, &playback.evaluate(time))
    }

    #[test]
    fn the_break_side_is_toward_the_mark() {
        let force = at(&cut(), 0.0).expect("marked");
        assert_eq!((force.thrower, force.mark, force.strength), (0, 2, 1.0));
        assert!(force.break_side.x > 0.0 && force.break_side.y < 0.0);
    }

    #[test]
    fn no_force_while_the_disc_is_in_the_air_or_just_after_a_catch() {
        let p = cut();
        let (release, caught) = (2.0 * p.release_at(1), 2.0 * p.catch_at(1));
        assert!(at(&p, release - 0.01).is_some());
        assert!(at(&p, (release + caught) / 2.0).is_none());
        assert!(at(&p, caught + 0.01).is_none());
        assert!(at(&p, 2.0).is_none());
    }

    #[test]
    fn a_defender_too_far_off_isnt_a_mark() {
        let mut play = cut().play;
        play.frames[0].positions[2] = vec2(40.0, 20.0);
        assert!(at(&Playback::new(play, DefenseTiming::default()), 0.0).is_none());
    }
}
