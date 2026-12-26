import { describe, expect, it } from 'vitest';
import { underThenDeep } from '../plays/vertical';
import { scriptPlay } from '../plays/script';
import { buildExamplePlays } from '../plays';
import { evaluate, frameTimes, throwFlight } from './engine';
import { flipForce, movePlayer, updateFrame } from './edit';
import { placeDefenders } from './defenders';
import { forceLabel, forceView, openDirection } from './force';
import { validatePlay } from './validate';

const play = scriptPlay(underThenDeep);
const times = frameTimes(play);

describe('the force', () => {
  it('in the setup, the mark takes away the break side toward the away sideline (force home)', () => {
    const force = forceView(play, evaluate(play, 0));
    expect(force).toMatchObject({ thrower: 'O1', mark: 'D1', strength: 1 });
    expect(force!.breakSide.y).toBeLessThan(0); // up the screen, toward the away sideline
    expect(forceLabel(play.open)).toBe('Force home (flick)');
  });

  it('disappears while the disc is in the air, and comes back on the receiver in the next step, as their defender marks', () => {
    // Step 2 is O7's catch; step 3 is O7's throw.
    const step = play.frames[2];
    expect(step.discHolder).toBe('O7');
    const inFlight = times[1] + throwFlight(play, 2)!.release + 0.2;
    expect(forceView(play, evaluate(play, inFlight))).toBeNull();
    // On the catch, D7 is still chasing O7: no force yet (decision #27).
    expect(forceView(play, evaluate(play, times[2]))).toBeNull();
    // In the next step D7 hustles in to set the mark. If O7 holds the disc long enough
    // (the play's huck goes up sooner), the force shows until they throw.
    const held = updateFrame(play, 3, { release: 0.6 });
    const beforeThrow = times[2] + throwFlight(held, 3)!.release * 0.9;
    expect(forceView(held, evaluate(held, beforeThrow))).toMatchObject({ thrower: 'O7', mark: 'D7', strength: 1 });
  });

  it('stays on the thrower until the release, and fades in as a new mark arrives', () => {
    const step = play.frames[1];
    const beforeRelease = forceView(play, evaluate(play, times[0] + step.duration * step.release * 0.5));
    expect(beforeRelease).toMatchObject({ thrower: 'O1', mark: 'D1', strength: 1 });
    const b = beforeRelease!.breakSide;
    expect(Math.hypot(b.x, b.y)).toBeCloseTo(1, 6); // a direction, toward the mark
    // Move the mark away step by step: the force fades, then disappears.
    const o1 = play.frames[0].positions.O1;
    const markAt = (gap: number) => {
      const moved = movePlayer(play, 0, 'D1', { x: o1.x, y: o1.y - gap });
      return forceView(moved, evaluate(moved, 0));
    };
    const fading = markAt(3.8);
    expect(fading?.strength).toBeGreaterThan(0);
    expect(fading?.strength).toBeLessThan(1);
    expect(markAt(5)).toBeNull();
  });

  it('points to the open sideline on the screen, whichever way the play attacks (decision #63)', () => {
    expect(openDirection()).toEqual({ x: 0, y: 1 }); // home, at the bottom
    expect(openDirection('top')).toEqual({ x: 0, y: -1 });
    expect(openDirection('bottom', true)).toEqual({ x: 1, y: 0 }); // turned: home, on the right
    expect(openDirection('top', true)).toEqual({ x: -1, y: 0 });
  });

  it('flips between force home and force away by mirroring the play', () => {
    const flipped = flipForce(play);
    expect(forceLabel(flipped.open)).toBe('Force away (backhand)');
    expect(forceView(flipped, evaluate(flipped, 0))!.breakSide.y).toBeGreaterThan(0);
    // Automatic defenders agree with the mirror image: re-placing them changes nothing.
    const replaced = placeDefenders(flipped);
    replaced.frames.forEach((f, i) => {
      for (const [id, p] of Object.entries(f.positions)) {
        expect(p.x).toBeCloseTo(flipped.frames[i].positions[id].x, 6);
        expect(p.y).toBeCloseTo(flipped.frames[i].positions[id].y, 6);
      }
    });
    const back = flipForce(flipped);
    expect(back.open).toBe('bottom');
    back.frames.forEach((f, i) => {
      for (const [id, p] of Object.entries(f.positions)) expect(p.y).toBeCloseTo(play.frames[i].positions[id].y, 9);
      expect(f.facing).toEqual(play.frames[i].facing);
    });
  });

  it('keeps every example play valid when flipped', () => {
    for (const p of buildExamplePlays()) expect(validatePlay(flipForce(p)), p.title).toEqual([]);
  });
});
