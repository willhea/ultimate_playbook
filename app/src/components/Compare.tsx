/**
 * A hidden comparison page (see plays/compare.ts): every version of the cut plays on one
 * clock, so the coach can watch them side by side, slow them down, or stop on the plant,
 * and say which looks right ("E").
 */
import { useMemo, useState } from 'react';
import { evaluate, totalDuration } from '../model/engine';
import { fitView } from '../model/view';
import { usePlayback } from '../state/usePlayback';
import { compare, comparePlay, THROWS, type Topic } from '../plays/compare';
import { Field } from './Field';
import { Icon } from './Icon';
import { ThrowSide } from './ThrowSide';

const LONGEST_THROW = Math.max(...THROWS.map((t) => t.yards));
const SPEEDS = [1, 0.5, 0.25];

export function Compare({ topic, slug }: { topic: Topic; slug: string | null }) {
  const comparison = useMemo(() => compare(topic, comparePlay(slug)), [topic, slug]);
  // The clock runs as long as the longest version.
  const base = useMemo(
    () => comparison.variants.reduce((a, v) => (totalDuration(v.play) > totalDuration(a) ? v.play : a), comparison.variants[0].play),
    [comparison],
  );
  /** Throws on their own, with nobody else on the field. */
  const bare = topic === 'throws' || topic === 'curve' || topic === 'overheads';
  const playback = usePlayback(base);
  const [started, setStarted] = useState(false);
  const total = totalDuration(base);
  // Close in on the cut: the thrower, the receiver and their defender.
  const viewBox = useMemo(
    () => fitView(base, comparison.focus.length > 1 ? comparison.focus : undefined),
    [base, comparison],
  );

  const play = () => {
    if (!started) {
      playback.setLoop(true);
      setStarted(true);
    }
    playback.toggle();
  };

  return (
    <main className="compare">
      <header className="compare-head">
        <p className="eyebrow">{comparison.eyebrow}</p>
        <h1>{comparison.title}</h1>
        <p className="compare-intro">{comparison.intro}</p>
      </header>

      <nav className="compare-controls" aria-label="Playback">
        <button type="button" className="round-btn round-btn-big" aria-label={playback.playing ? 'Pause' : 'Play'} onClick={play}>
          <Icon name={playback.playing ? 'pause' : 'play'} size={26} />
        </button>
        <label className="compare-scrub">
          <input
            type="range"
            min={0}
            max={total}
            step={0.01}
            value={playback.time}
            onChange={(e) => playback.seek(Number(e.target.value))}
            aria-label="Time"
          />
          <span className="compare-time">{playback.time.toFixed(1)} s</span>
        </label>
        <div className="segmented" role="group" aria-label="Speed">
          {SPEEDS.map((s) => (
            <button key={s} type="button" className={playback.speed === s ? 'is-on' : ''} aria-pressed={playback.speed === s} onClick={() => playback.setSpeed(s)}>
              {s === 1 ? 'Real speed' : s === 0.5 ? '½' : '¼'}
            </button>
          ))}
        </div>
      </nav>

      <ol className={`compare-grid${comparison.variants.length === 4 || topic === 'curve' ? ' is-pairs' : ''}`}>
        {comparison.variants.map((v) => (
          <li key={`${v.key} ${v.title}`} className={`compare-cell${v.current ? ' is-current' : ''}`} aria-label={`${v.key}: ${v.title}, ${v.detail}`}>
            <div className="compare-label">
              <span className="compare-key">{v.key}</span>
              <span>
                <strong>{v.title}</strong>, {v.detail}
                {v.current && <span className="compare-now">now</span>}
              </span>
            </div>
            <Field
              play={v.play}
              view={evaluate(v.play, playback.time)}
              viewBox={viewBox}
              editIndex={null}
              selectedId={null}
              showRoutes
              showForce={!bare}
              time={playback.time}
              className="field-compare"
            />
            {bare && <ThrowSide play={v.play} view={evaluate(v.play, playback.time)} length={LONGEST_THROW} />}
            {v.result && <p className="compare-result">{v.result}</p>}
          </li>
        ))}
      </ol>
    </main>
  );
}
