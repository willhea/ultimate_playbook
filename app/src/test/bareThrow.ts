import { createPlay } from '../model/defaults';
import { addStep, setHolder, updateFrame } from '../model/edit';
import { shapeThrow, type ThrowWords } from '../model/throws';
import type { Play } from '../model/types';

const WIND_UP = 0.6;

/** O1 throws straight downfield to O7, who stands and waits, with nobody else on the field. `hang` is seconds in the air. */
export function bareThrow(words: ThrowWords, yards: number, hang: number): Play {
  let play = createPlay('A throw');
  play = { ...play, stack: undefined, players: play.players.filter((p) => p.id === 'O1' || p.id === 'O7') };
  const { O1 } = play.frames[0].positions;
  play = { ...play, frames: [{ ...play.frames[0], positions: { O1, O7: { x: O1.x + yards, y: O1.y } } }] };
  const duration = WIND_UP + hang;
  play = updateFrame(setHolder(addStep(play, 0), 1, 'O7'), 1, { duration, release: WIND_UP / duration });
  return shapeThrow(play, 1, words);
}
