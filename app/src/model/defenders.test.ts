import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createPlay } from './defaults';
import { addPlayer, addStep, movePlayer, removePlayer, setGuards, setHolder, setManual, updateFrame } from './edit';
import { dumpGuardSpot, GUARD_GAP, guardSpot, markSpot } from './formations';
import { dist } from './geometry';
import { evaluate, frameTimes } from './engine';
import { PLAYER_RADIUS } from './field';
import { TRAIL, withDefense } from './defenders';
import { DEFENSE } from './defense';
import { join, stepMotion } from '../test/motion';
import { evaluate as at } from './engine';
import { exportPlay, importPlay } from './storage';
import { buildPlay, stepScript } from '../test/arbitraries';

const oneStep = () => addStep(createPlay(), 0);
/** Where defenders end up when they react instantly and can always keep up: the shape of the trail, before any ground lost (tested below). */
const onTime = (play: ReturnType<typeof oneStep>) => withDefense(play, { reaction: 0, pace: 100 });

describe('automatic defenders', () => {
  it('trail a step behind a runner, and keep their spacing when their player stands still', () => {
    const play = onTime(movePlayer(oneStep(), 1, 'O7', { x: 50, y: 30 }));
    const [setup, step] = play.frames;
    expect(dist(step.positions.D7, step.positions.O7)).toBeCloseTo(TRAIL, 5);
    expect(step.positions.D7.x).toBeGreaterThan(50); // behind O7, who ran back toward the disc
    expect(step.positions.D6).toEqual(setup.positions.D6);
  });

  it('trail on the side of the run they started on', () => {
    // O5 runs straight downfield; D5 starts on the open (home, bottom) side, so trails on that side.
    const o5 = createPlay().frames[0].positions.O5;
    const play = movePlayer(oneStep(), 1, 'O5', { x: o5.x + 15, y: o5.y });
    const { D5, O5 } = play.frames[1].positions;
    expect(D5.y).toBeGreaterThan(O5.y + 1);
    expect(D5.x).toBeLessThan(O5.x - 1);
  });

  it('stay close to their player all the way through a cut, swinging round behind them', () => {
    // O7 cuts under from the back; D7 starts on the deep, open side and ends trailing.
    // The shape of the path, without the reaction delay (that's tested below).
    const play = withDefense(movePlayer(oneStep(), 1, 'O7', { x: 50, y: 30 }), { reaction: 0, pace: 100 });
    const times = frameTimes(play);
    for (let k = 1; k < 20; k++) {
      const view = evaluate(play, (times[1] * k) / 20);
      const gap = dist(view.players.D7.pos, view.players.O7.pos);
      expect(gap, `${k}/20 of the way`).toBeGreaterThan(2);
      expect(gap, `${k}/20 of the way`).toBeLessThan(GUARD_GAP + 0.5);
    }
  });

  it('come along when their player is moved in the setup', () => {
    const play = movePlayer(oneStep(), 0, 'O4', { x: 60, y: 10 });
    const gap = (f: number) => ({ x: play.frames[f].positions.D4.x - 60, y: play.frames[f].positions.D4.y - 10 });
    const before = createPlay().frames[0].positions;
    expect(gap(0)).toEqual({ x: expect.closeTo(before.D4.x - before.O4.x), y: expect.closeTo(before.D4.y - before.O4.y) });
    expect(gap(1)).toEqual(gap(0));
  });

  it('stay with their player while the disc is in the air, then step up to mark in the next step (decision #27)', () => {
    let play = onTime(setHolder(movePlayer(oneStep(), 1, 'O7', { x: 50, y: 30 }), 1, 'O7'));
    const { D7, O7 } = play.frames[1].positions;
    expect(dist(D7, O7)).toBeCloseTo(TRAIL, 5); // still chasing on the catch, not crossing over to mark
    expect(D7.y).toBeGreaterThan(markSpot(O7).y); // on the open side of where the mark will stand
    play = addStep(play, 1);
    expect(play.frames[2].positions.D7).toEqual(markSpot(O7));
  });

  it('take up their position again when the disc moves, going when it is thrown', () => {
    // O1 throws to O7, who catches it 15 yd downfield on the open side; nobody else moves.
    let play = setHolder(movePlayer(oneStep(), 1, 'O7', { x: 50, y: 30 }), 1, 'O7');
    play = updateFrame(play, 1, { duration: 4, release: 0.4 });
    const { D3, D6, O3, O6, O7 } = play.frames[1].positions;
    expect(D3).toEqual(guardSpot(O3, O7));
    expect(D6).toEqual(guardSpot(O6, O7));
    expect(D3).not.toEqual(play.frames[0].positions.D3);
    expect(evaluate(play, 1.5).players.D3.pos).toEqual(play.frames[0].positions.D3);
  });

  it('get back downfield after a long gain, as far as they can run in the time', () => {
    // O1 throws deep to O7 and jogs up behind; D1 guards the upline, or is on the way there.
    const gain = (duration: number) => {
      let play = setHolder(movePlayer(oneStep(), 1, 'O7', { x: 70, y: 30 }), 1, 'O7');
      play = movePlayer(play, 1, 'O1', { x: 59, y: 26 });
      return updateFrame(play, 1, { duration, release: 0.1 });
    };
    const there = gain(8).frames[1].positions;
    expect(there.D1).toEqual(dumpGuardSpot(there.O1, there.O7));
    const short = gain(4.2).frames[1].positions;
    expect(short.D1.x).toBeGreaterThan(gain(4.2).frames[0].positions.D1.x + 8);
    expect(short.D1.x).toBeLessThanOrEqual(there.D1.x);
  });

  it('nobody marks after a score: a catch in the end zone ends the play', () => {
    let play = movePlayer(oneStep(), 1, 'O7', { x: 95, y: 20 });
    play = addStep(setHolder(play, 1, 'O7'), 1);
    const caught = play.frames[1].positions;
    expect(play.frames[2].positions.D7).toEqual(caught.D7);
  });

  it('stay where they are dragged in a step, until set back to automatic', () => {
    let play = movePlayer(oneStep(), 1, 'D5', { x: 70, y: 30 });
    play = movePlayer(play, 1, 'O5', { x: 50, y: 10 });
    expect(play.frames[1].positions.D5).toEqual({ x: 70, y: 30 });
    play = onTime(setManual(play, 1, 'D5', false));
    expect(dist(play.frames[1].positions.D5, play.frames[1].positions.O5)).toBeCloseTo(TRAIL, 5);
  });

  it('move to guard a new player, and follow them from then on', () => {
    let play = setGuards(oneStep(), 'D3', 'O7');
    expect(play.frames[0].positions.D3).toEqual(guardSpot(play.frames[0].positions.O7, play.frames[0].positions.O1));
    play = movePlayer(play, 1, 'O7', { x: 90, y: 30 });
    expect(dist(play.frames[1].positions.D3, play.frames[1].positions.O7)).toBeCloseTo(TRAIL, 5);
  });

  it('includes a defender added back to the play: they mark or follow straight away', () => {
    // Found by the edit fuzzer: a re-added defender stood on the sideline until the next edit.
    let play = addStep(setHolder(oneStep(), 1, 'O2'), 1);
    play = addPlayer(removePlayer(play, 'D2'), 'D');
    expect(play.frames[2].positions.D2).toEqual(markSpot(play.frames[2].positions.O2));
  });

  it('never run through the player they guard', () => {
    const offenseOnly = fc
      .array(stepScript, { minLength: 1, maxLength: 3 })
      .map((steps) => buildPlay(steps.map((s) => ({ ...s, moves: s.moves.filter((m) => m.player.startsWith('O')), timing: s.timing?.player.startsWith('O') ? s.timing : null }))));
    fc.assert(
      fc.property(offenseOnly, (play) => {
        const times = frameTimes(play);
        for (let i = 1; i < play.frames.length; i++) {
          for (let k = 1; k < 40; k++) {
            const view = evaluate(play, times[i - 1] + ((times[i] - times[i - 1]) * k) / 40);
            for (let n = 1; n <= 7; n++) {
              expect(dist(view.players[`D${n}`].pos, view.players[`O${n}`].pos)).toBeGreaterThan(PLAYER_RADIUS);
            }
          }
        }
      }),
      { numRuns: 60 },
    );
  });

  it('leave plays saved before automatic defenders looking exactly as they did', () => {
    // An old (version 1) file: every defender was placed by hand.
    const old = JSON.parse(exportPlay(movePlayer(oneStep(), 1, 'O7', { x: 50, y: 30 })));
    old.version = 1;
    old.frames[1].positions.D7 = { x: 47, y: 31 };
    delete old.frames[1].manual;

    const play = importPlay(JSON.stringify(old));
    expect(play.version).toBe(2);
    expect(play.frames.map((f) => f.positions)).toEqual(old.frames.map((f: { positions: unknown }) => f.positions));
    expect(play.frames[1].manual).toEqual({ D7: true }); // D6 was where automatic would put them anyway
    // D6 in the right spot but on a different curve still counts as placed by hand.
    const curved = JSON.parse(JSON.stringify(old));
    curved.frames[1].curves.D6 = { x: 3, y: 3 };
    expect(importPlay(JSON.stringify(curved)).frames[1].manual).toEqual({ D7: true, D6: true });
    expect(movePlayer(play, 1, 'O7', { x: 60, y: 35 }).frames[1].positions.D7).toEqual({ x: 47, y: 31 });
  });
});

describe('defenders react a beat late (decision #26)', () => {
  const o7 = createPlay().frames[0].positions.O7;
  /** O7 sets up 8 yd into the open side, then cuts back under toward the disc; each step 2 s. */
  const setUpAndCut = () => {
    let play = addStep(addStep(createPlay(), 0), 1);
    play = movePlayer(play, 1, 'O7', { x: o7.x + 3, y: o7.y + 8 });
    return movePlayer(play, 2, 'O7', { x: o7.x - 14, y: o7.y + 10 });
  };
  const timing = (reaction: number, pace: number) => ({ reaction, pace });

  it('stand for the reaction time when their player starts a cut, then still end the step on time', () => {
    const play = withDefense(movePlayer(oneStep(), 1, 'O7', { x: 50, y: 30 }), timing(0.4, 1));
    const start = play.frames[0].positions;
    const early = at(play, 0.3).players;
    expect(early.D7.pos).toEqual(start.D7);
    expect(dist(early.O7.pos, start.O7)).toBeGreaterThan(0.3);
    expect(at(play, frameTimes(play)[1]).players.D7.pos).toEqual(play.frames[1].positions.D7);
  });

  it('carry on the old way through their player’s plant, then plant themselves', () => {
    const play = withDefense(setUpAndCut(), timing(0.5, 1));
    const motion = stepMotion(play, 2, 'D7');
    expect(motion.delay).toBe(0.5);
    expect(motion.overrun).not.toBeNull();
    expect(motion.overrun!.dir).toBeCloseTo(join(play, 1, 'D7').dir, 9); // the way D7 was running into the end of the set-up
    const atJoin = play.frames[1].positions.D7;
    const late = at(play, 2 + 0.5).players.D7.pos;
    // Still going the way D7 was running in the set-up, after O7 has turned back.
    const dir = motion.overrun!.dir;
    const ahead = (late.x - atJoin.x) * Math.cos((dir * Math.PI) / 180) + (late.y - atJoin.y) * Math.sin((dir * Math.PI) / 180);
    expect(ahead).toBeGreaterThan(0.5);
    expect(dist(late, motion.main.p0)).toBeLessThan(1e-9);
  });

  /** D7's top speed in step 2, measured from the animation. */
  const topSpeed = (play: ReturnType<typeof setUpAndCut>, id: string) => {
    const times = frameTimes(play);
    let top = 0;
    for (let t = times[1]; t < times[2]; t += 0.01) top = Math.max(top, dist(at(play, t).players[id].pos, at(play, t + 0.01).players[id].pos) / 0.01);
    return top;
  };

  it('lose ground on a plant: they end the cut behind, rather than outrunning the cutter to catch up', () => {
    const onTime = withDefense(setUpAndCut(), timing(0, 1));
    const late = withDefense(setUpAndCut(), timing(0.35, 1));
    const gap = (p: typeof late) => dist(p.frames[2].positions.D7, p.frames[2].positions.O7);
    expect(gap(late)).toBeGreaterThan(gap(onTime) + 1);
    expect(topSpeed(late, 'D7')).toBeLessThan(topSpeed(late, 'O7') * 1.05);
    // A slower chase loses more.
    const slower = withDefense(setUpAndCut(), timing(0.35, 0.9));
    expect(gap(slower)).toBeGreaterThan(gap(late) + 0.5);
    expect(topSpeed(slower, 'D7')).toBeLessThan(topSpeed(slower, 'O7') * 0.95);
  });

  it('don’t wait when they are already ahead of the run: a mark the thrower cuts past', () => {
    // O1 throws to O2, then cuts upfield past D1.
    let play = addStep(addStep(createPlay(), 0), 1);
    play = setHolder(play, 1, 'O2');
    play = setManual(play, 1, 'D1', true); // D1 hasn't moved off yet
    play = movePlayer(play, 1, 'D1', play.frames[0].positions.D1);
    const o1 = play.frames[1].positions.O1;
    play = movePlayer(play, 2, 'O1', { x: o1.x + 12, y: o1.y - 8 });
    expect(stepMotion(play, 2, 'D1').delay).toBe(0);
  });

  it('use the app’s timing unless told otherwise', () => {
    const play = movePlayer(oneStep(), 1, 'O7', { x: 50, y: 30 });
    expect(stepMotion(play, 1, 'D7').delay).toBe(DEFENSE.reaction);
  });

  it('hustle to set the mark after a catch, then hold it', () => {
    let play = movePlayer(oneStep(), 1, 'O7', { x: 50, y: 30 });
    play = setHolder(play, 1, 'O7');
    play = addStep(play, 1);
    const motion = stepMotion(play, 2, 'D7');
    expect(motion.main.duration).toBeLessThan(play.frames[2].duration);
    const times = frameTimes(play);
    const mark = play.frames[2].positions.D7;
    expect(at(play, times[1] + motion.main.duration + 0.01).players.D7.pos).toEqual(mark);
  });
});
