import { describe, expect, it } from 'vitest';
import { buildExamplePlays } from './index';
import { validatePlay } from '../model/validate';
import { GOAL_LINES } from '../model/field';
import { evaluate, frameTimes, throwFlight, totalDuration } from '../model/engine';
import { dist } from '../model/geometry';
import { createPlay } from '../model/defaults';
import { scriptPlay } from './script';

describe('example plays', () => {
  // Coaching rule: in a vertical stack, the first cut comes from the back of the stack,
  // unless it's a break-side cut (or an end-zone set), which comes from the front.
  for (const play of buildExamplePlays().filter((p) => p.title.startsWith('Vertical stack'))) {
    it(`${play.title}: the first cut comes from the back of the stack, unless it is to the break side`, () => {
      const stack = ['O3', 'O4', 'O5', 'O6', 'O7'];
      const setup = play.frames[0].positions;
      const moves = (k: number) => stack.filter((id) => dist(play.frames[k].positions[id], play.frames[k - 1].positions[id]) > 3);
      // All five moving at once is the stack sliding over, not a cut.
      const step = play.frames.findIndex((_, k) => k > 0 && moves(k).length > 0 && moves(k).length < stack.length);
      if (step === -1) return; // a handler-only play, like the dump and swing
      const cutter = moves(step)[0];
      const back = stack.reduce((a, b) => (setup[b].x > setup[a].x ? b : a));
      // The first move may be a fake the other way (decision #52), so look at the step after it too.
      const breakSide = play.frames.slice(step, step + 2).some((f) => f.positions[cutter].y < setup[cutter].y); // the open side is the bottom (y → 40)
      expect(cutter === back || breakSide, `${cutter} cut first`).toBe(true);
    });
  }

  for (const play of buildExamplePlays()) {
    it(`${play.title}: makes sense as ultimate and is ready to narrate`, () => {
      expect(validatePlay(play)).toEqual([]);

      // At least one throw, and the disc ends up caught.
      expect(play.frames.some((f, k) => k > 0 && f.discHolder !== play.frames[k - 1].discHolder)).toBe(true);
      const end = evaluate(play, totalDuration(play));
      const holder = play.frames[play.frames.length - 1].discHolder;
      expect(dist(end.disc.pos, end.players[holder].pos)).toBeLessThan(1.5);

      // Nobody runs with the disc.
      play.frames.forEach((f, k) => {
        const prev = play.frames[k - 1];
        if (prev && prev.discHolder === f.discHolder) {
          expect(dist(prev.positions[f.discHolder], f.positions[f.discHolder])).toBeLessThan(1);
        }
      });

      // Every step has a name and something to say over it.
      for (const f of play.frames) expect(f.name.trim() && f.notes.trim()).toBeTruthy();
    });
  }
});

it('in "under, then deep", both cutters fake one way, move their defender, and cut the other (decisions #51, #52)', () => {
  // Which way to fake is a coaching choice for each play, so it's checked here, not in the rules.
  const play = buildExamplePlays().find((p) => p.title === 'Vertical stack: back cuts under, then deep')!;
  const [setup, out, , fakeIn] = play.frames.map((f) => f.positions);
  // O7 goes out, toward the end zone and the sideline (y = 40), and D7 goes deeper still.
  expect(out.O7.x - setup.O7.x).toBeGreaterThan(6);
  expect(out.O7.y - setup.O7.y).toBeGreaterThan(6);
  expect(out.D7.x).toBeGreaterThan(out.O7.x);
  // O6 goes in, and D6 comes in further.
  expect(fakeIn.O6.x).toBeLessThan(play.frames[2].positions.O6.x - 5);
  expect(fakeIn.D6.x).toBeLessThan(fakeIn.O6.x);
  // So both are wide open when the disc goes up.
  for (const [step, cutter, defender] of [[2, 'O7', 'D7'], [4, 'O6', 'D6']] as const) {
    const view = evaluate(play, frameTimes(play)[step - 1] + throwFlight(play, step)!.release);
    expect(dist(view.players[cutter].pos, view.players[defender].pos), cutter).toBeGreaterThan(5);
  }
  // O6 catches it in the near corner of the end zone.
  const { to } = throwFlight(play, 4)!;
  expect(to.x).toBeGreaterThan(GOAL_LINES[1]);
  expect(to.x).toBeLessThan(GOAL_LINES[1] + 7);
  expect(to.y).toBeGreaterThan(33);
});

it('scriptPlay makes a defender placed by hand without a bend run straight', () => {
  // Moving O7 first gives D7 an automatic, curved chase; placing D7 by hand replaces it.
  const play = scriptPlay({
    title: 'T',
    setup: { positions: {}, notes: '' },
    steps: [{ name: 's', notes: '', duration: 2, runs: { O7: { x: 50, y: 30 }, D7: { x: 60, y: 30 } } }],
  });
  expect(play.frames[1].positions.D7).toEqual({ x: 60, y: 30 });
  expect(play.frames[1].curves.D7).toBeUndefined();
  expect(play.frames[1].manual).toEqual({ D7: true });
});

it('scriptPlay applies each step’s runs, bends, throw and facing', () => {
  const setup = createPlay().frames[0].positions;
  const play = scriptPlay({
    title: 'T',
    setup: { positions: setup, notes: 'n' },
    steps: [{ name: 's', notes: 'n', duration: 2, runs: { O3: { to: { x: 40, y: 30 }, bend: { x: 2, y: 0 } }, O4: { x: 50, y: 5 } }, throwTo: 'O3', throwBend: { x: 0, y: 3 }, release: 0.6, facing: { D5: 90 } }],
  });
  const f = play.frames[1];
  expect(f.positions.O3).toEqual({ x: 40, y: 30 });
  expect(f.positions.O4).toEqual({ x: 50, y: 5 });
  expect(f.curves.O3).toEqual({ x: 2, y: 0 });
  expect([f.discHolder, f.throwCurve, f.release, f.facing.D5]).toEqual(['O3', { x: 0, y: 3 }, 0.6, 90]);
});
