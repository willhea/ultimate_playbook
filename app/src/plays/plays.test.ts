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

it('in "under, then deep", both fakes move the defender, and O6 catches it in the near corner (decisions #51, #52)', () => {
  // Where a throw lands is a coaching choice for each play, so it's checked here, not in the rules.
  const play = buildExamplePlays().find((p) => p.title === 'Vertical stack: back cuts under, then deep')!;
  const at = (step: number) => play.frames[step].positions;
  const [first, second] = ['O7', 'O6'].map((id) => play.frames.findIndex((f) => f.discHolder === id));
  expect(at(first - 1).D7.x).toBeGreaterThan(at(first - 1).O7.x); // O7 fakes out, and D7 goes further
  expect(at(second - 1).D6.x).toBeLessThan(at(second - 1).O6.x); // O6 fakes in, and D6 comes in further
  // So both are wide open when the disc goes up.
  for (const [step, cutter, defender] of [[first, 'O7', 'D7'], [second, 'O6', 'D6']] as const) {
    const view = evaluate(play, frameTimes(play)[step - 1] + throwFlight(play, step)!.release);
    expect(dist(view.players[cutter].pos, view.players[defender].pos), cutter).toBeGreaterThan(5);
  }
  const { to } = throwFlight(play, second)!;
  expect(to.x).toBeGreaterThan(GOAL_LINES[1]);
  expect(to.x).toBeLessThan(GOAL_LINES[1] + 7);
  expect(to.y).toBeGreaterThan(33); // the home sideline is y = 40
});

it('three plays start the same way, and where D7 goes decides what O7 does (decision #66)', () => {
  const play = (title: string) => buildExamplePlays().find((p) => p.title === `Vertical stack: ${title}`)!;
  const after = (title: string) => {
    const [, fake, ...rest] = play(title).frames;
    const next = rest.map((f) => f.positions.O7.x);
    // How far beyond O7 D7 is after the fake, and whether O7's cut ends nearer the end zone.
    return { d7: fake.positions.D7.x - fake.positions.O7.x, deep: Math.max(...next) > fake.positions.O7.x + 10, caught: rest.some((f) => f.discHolder === 'O7') };
  };
  const behind = after('back cuts under, then deep');
  expect(behind.d7).toBeGreaterThan(1.5);
  expect(behind).toMatchObject({ deep: false, caught: true });
  const front = after('defender stays in front, so go deep');
  expect(front.d7).toBeLessThan(-1.5);
  expect(front).toMatchObject({ deep: true, caught: true });
  const level = after('clear, then the next cut');
  expect(Math.abs(level.d7)).toBeLessThan(1.5);
  expect(level.caught).toBe(false);
  // The first two line up exactly alike, so the only difference is what D7 does.
  expect(play('defender stays in front, so go deep').frames[0].positions).toEqual(play('back cuts under, then deep').frames[0].positions);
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
