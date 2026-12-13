/**
 * The comparison page for defender timing (decision #26). Every version of the cut plays
 * on one clock, so the coach can watch them side by side, slow them down, or stop on the
 * plant, and say which looks right ("E").
 */
import { useMemo, useState } from 'react';
import { evaluate, totalDuration } from '../model/engine';
import { COMPARE } from '../model/defense';
import { fitView } from '../model/view';
import { usePlayback } from '../state/usePlayback';
import { compare, comparePlay, paceLabel, reactionLabel } from '../plays/compare';
import { Field } from './Field';
import { Icon } from './Icon';

const SPEEDS = [1, 0.5, 0.25];

export function Compare({ slug }: { slug: string | null }) {
  const comparison = useMemo(() => compare(comparePlay(slug)), [slug]);
  const base = comparison.variants[0].play;
  const playback = usePlayback(base);
  const [started, setStarted] = useState(false);
  const total = totalDuration(base);
  // Close in on the cut: the thrower, the receiver and their defender.
  const viewBox = useMemo(() => {
    const ids = [base.frames[0].discHolder, comparison.receiver, comparison.defender].filter((id): id is string => !!id);
    return fitView(base, ids.length > 1 ? ids : undefined);
  }, [base, comparison]);
  const who = comparison.receiver && comparison.defender ? `${comparison.defender} on ${comparison.receiver}` : 'the defenders';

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
        <p className="eyebrow">Defender timing · decision #26</p>
        <h1>{comparison.title}</h1>
        <p className="compare-intro">
          The same play {comparison.variants.length} ways: defenders reacting {COMPARE.reaction.join(', ').replace(/, ([^,]*)$/, ' or $1')} s
          after their player starts or plants, and chasing {COMPARE.pace.map(paceLabel).map((l) => l.replace('chases ', '')).join(' or ')}.
          Watch {who}. How far behind they end up isn’t set: it follows from how late they react and how fast they chase. Pick the one
          that looks right and say its letter. “Now” marks what the app uses today.
        </p>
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

      <ol className="compare-grid">
        {comparison.variants.map((v) => (
          <li key={v.key} className={`compare-cell${v.current ? ' is-current' : ''}`} aria-label={`${v.key}: ${reactionLabel(v.timing.reaction)}, ${paceLabel(v.timing.pace)}`}>
            <div className="compare-label">
              <span className="compare-key">{v.key}</span>
              <span>
                <strong>{reactionLabel(v.timing.reaction)}</strong>, {paceLabel(v.timing.pace)}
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
              showForce
              time={playback.time}
              className="field-compare"
            />
            {v.beatenBy !== null && (
              <p className="compare-result">
                {v.beatenBy < 0.25 ? 'Level at the catch' : `Beaten by ${v.beatenBy.toFixed(1)} yd at the catch`}
              </p>
            )}
          </li>
        ))}
      </ol>
    </main>
  );
}
