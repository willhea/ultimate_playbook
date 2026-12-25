import { expect, it } from 'vitest';
import type { Play, Vec } from '../src/model/types';
import { COMPARE, type DefenseTiming } from '../src/model/defense';
import { placeDefenders, upgradeDefenders, withDefense } from '../src/model/defenders';
import { ask } from './rust';
import { difference, onEveryPlay } from './same';

type Placed = Record<string, { to: Vec; bend: Vec | null }>[];

/** Where everyone is and how they get there, in every frame. */
const shape = (play: Play) => play.frames.map((f) => ({ positions: f.positions, curves: f.curves }));

/** The play with the Rust engine's defenders patched in, as the app would do it. */
function rustPlaced(play: Play, timing?: DefenseTiming): Play {
  const placed = ask<Placed>({ op: 'placeDefenders', play, timing });
  const out = structuredClone(play);
  placed.forEach((moves, i) => {
    for (const [id, { to, bend }] of Object.entries(moves)) {
      out.frames[i].positions[id] = to;
      if (bend) out.frames[i].curves[id] = bend;
      else delete out.frames[i].curves[id];
    }
  });
  return out;
}

/** Which defenders the Rust engine says it placed, against those that should be. */
function placedWrong(play: Play): string | null {
  const placed = ask<Placed>({ op: 'placeDefenders', play });
  const expected = play.frames.map((f, i) =>
    play.players.filter((p) => i > 0 && p.team === 'D' && p.guards && !f.manual?.[p.id]).map((p) => p.id).sort(),
  );
  return difference(expected, placed.map((moves) => Object.keys(moves).sort()), 'placed');
}

/** Random numbers in [0, 1) that depend only on the play, so a failure can be run again. */
function random(play: Play): () => number {
  let seed = 0;
  for (const c of JSON.stringify(shape(play))) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) | 0;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generated plays already have their defenders placed, so knock them about: shift and bend
 * some (a little or a lot), mark some as placed by hand, and sometimes change the force or
 * who someone guards.
 */
function disturb(play: Play): Play {
  const next = random(play);
  const out = structuredClone(play);
  const off = () => (next() - 0.5) * (next() < 0.3 ? 0.08 : 12);
  if (next() < 0.5) out.open = out.open === 'top' ? 'bottom' : 'top';
  for (const p of out.players) {
    if (p.team === 'D' && next() < 0.1) p.guards = next() < 0.3 ? null : `O${1 + Math.floor(next() * 7)}`;
  }
  out.frames.forEach((f, i) => {
    if (i === 0) return;
    for (const p of out.players) {
      if (p.team !== 'D') continue;
      const at = f.positions[p.id];
      if (next() < 0.5) f.positions[p.id] = { x: at.x + off(), y: at.y + off() };
      const bend = next();
      if (bend < 0.25) f.curves[p.id] = { x: off(), y: off() };
      else if (bend < 0.45) delete f.curves[p.id];
      if (next() < 0.15) f.manual = { ...f.manual, [p.id]: true };
    }
  });
  return out;
}

/** Cases checked, and how many of them had a defender to move. */
function tally() {
  let cases = 0;
  let moved = 0;
  return {
    count(before: Play, after: Play) {
      cases++;
      if (difference(shape(before), shape(after))) moved++;
    },
    share: () => moved / cases,
  };
}

it('automatic defenders go to the same places', () => {
  const work = tally();
  onEveryPlay((play) => {
    for (const p of [play, disturb(play)]) {
      const theirs = placeDefenders(p);
      if (p !== play) work.count(p, theirs);
      const wrong = difference(shape(theirs), shape(rustPlaced(p))) ?? placedWrong(p);
      if (wrong) return wrong;
    }
    return null;
  });
  expect(work.share()).toBeGreaterThan(0.8);
});

it('and with every defense timing on the comparison page', () => {
  const work = tally();
  onEveryPlay((play) => {
    const p = disturb(play);
    for (const reaction of COMPARE.reaction) {
      for (const pace of COMPARE.pace) {
        const timing = { reaction, pace };
        const theirs = withDefense(p, timing);
        work.count(p, theirs);
        const wrong = difference(shape(theirs), shape(rustPlaced(p, timing)));
        if (wrong) return `${reaction}/${pace} ${wrong}`;
      }
    }
    return null;
  }, 100);
  expect(work.share()).toBeGreaterThan(0.8);
});

it('old plays get the same defenders marked as placed by hand', () => {
  let marked = 0;
  let left = 0;
  onEveryPlay((play) => {
    for (const p of [play, disturb(play)]) {
      const theirs = upgradeDefenders(p).frames.map((f) => f.manual ?? {});
      const byHand = ask<string[][]>({ op: 'upgradeDefenders', play: p });
      const ours = p.frames.map((f, i) => ({ ...f.manual, ...Object.fromEntries(byHand[i].map((id) => [id, true])) }));
      const wrong = difference(theirs, ours, 'manual');
      if (wrong) return wrong;
      p.frames.forEach((f, i) => {
        if (i === 0) return;
        for (const d of p.players.filter((q) => q.team === 'D' && q.guards && !f.manual?.[q.id])) {
          if (byHand[i].includes(d.id)) marked++;
          else left++;
        }
      });
    }
    return null;
  });
  expect(marked).toBeGreaterThan(100);
  expect(left).toBeGreaterThan(100);
});
