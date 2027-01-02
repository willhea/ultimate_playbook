/**
 * Watching a play, made for phones: the field as big as the screen
 * allows, thumb-sized controls, and the step's notes underneath. Share links and
 * the playbook open here; the editor is a tap away for your own plays.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Play } from '../model/types';
import type { Playback } from '../state/usePlayback';
import { evaluate } from '../model/engine';
import { stepLabel } from '../model/edit';
import { markFrom, MAX_MARKS, momentIn, momentOf, timeOf, type Mark, type Tool } from '../model/drawing';
import { WATCH_PLAYER_RADIUS } from '../model/field';
import { useFieldDirection } from '../state/useFieldDirection';
import { fullWidthView } from '../model/view';
import { Play3D, ViewSwitch } from './BoardOr3D';
import { Field } from './Field';
import { DrawFoot, DrawLayer, DrawPanel } from './Draw';
import { Icon } from './Icon';
import { StallCount } from './StallCount';

interface Props {
  play: Play;
  playback: Playback;
  /** Watching a play that isn't saved in this browser: from a share link or the playbook. */
  guest: boolean;
  in3d: boolean;
  onIn3d: (in3d: boolean) => void;
  /** A message to show above the field, e.g. that a link was broken or a copy was saved. */
  notice?: string;
  onPlays: () => void;
  onShare: () => void;
  /** Save a guest play to this browser's plays. */
  onCopy: () => void;
  /** Open your own play in the editor. */
  onEdit: () => void;
  /** Show the play in a phone-sized frame. Offered on computers only. */
  onPreview?: () => void;
  /** Set for playbook plays, whose links are short. */
  slug?: string;
  /** Drawing on the play instead of watching it. */
  drawing: boolean;
  onDrawing: (drawing: boolean) => void;
  marks: Mark[];
  onMarks: (marks: Mark[]) => void;
}

export function Watch({ play, playback, guest, in3d, onIn3d, notice, onPlays, onShare, onCopy, onEdit, onPreview, slug, drawing, onDrawing, marks, onMarks }: Props) {
  const [tool, setTool] = useState<Tool>('run');
  const view = evaluate(play, playback.time);
  const active = playback.frame ?? view.index;
  const frame = play.frames[active];
  const viewBox = fullWidthView(play);
  const { up: upright, rotate } = useFieldDirection();
  const steps = play.frames.length - 1;
  const { step } = momentIn(play, playback.time);
  const notes = useRef<HTMLElement>(null);
  // A long note scrolls, so each step's note has to start from its top.
  useLayoutEffect(() => {
    if (notes.current) notes.current.scrollTop = 0;
  }, [active]);
  const startDrawing = () => {
    playback.pause();
    onIn3d(false);
    onDrawing(true);
  };

  return (
    <div className={`watch ${drawing ? 'is-drawing' : ''} ${in3d ? 'is-3d' : upright ? 'is-up' : 'is-across'}`}>
      <header className="watch-bar">
        <button type="button" className="btn btn-quiet" onClick={onPlays}>
          <Icon name="list" size={16} /> Plays
        </button>
        <h1 className="watch-title" title={play.title}>
          {play.title || 'Untitled play'}
        </h1>
        {/* This sends the play without the drawing; Copy drawing sends both. */}
        {!drawing && (
          <button type="button" className="btn btn-quiet" onClick={onShare}>
            <Icon name="share" size={16} /> Share
          </button>
        )}
      </header>

      {notice && (
        <p className="watch-notice" role="status">
          {notice}
        </p>
      )}

      <section className="watch-stage" aria-label="Field" style={{ '--shape': upright ? viewBox.h / viewBox.w : viewBox.w / viewBox.h } as CSSProperties}>
        {in3d ? (
          <Play3D play={play} time={playback.time} />
        ) : (
          <Field
            play={play}
            view={view}
            viewBox={viewBox}
            radius={WATCH_PLAYER_RADIUS}
            upright={upright}
            editIndex={null}
            selectedId={null}
            showRoutes
            showForce
            time={playback.time}
            routesOf={drawing ? step : undefined}
            className="field-watch"
          >
            {drawing && (
              <DrawLayer
                marks={marks.map((mark, i) => ({ mark, number: i + 1 })).filter(({ mark }) => momentIn(play, timeOf(play, mark)).step === step)}
                tool={tool}
                upright={upright}
                onStart={playback.pause}
                onDraw={(points) => {
                  const mark = markFrom(tool, points, view, momentOf(play, playback.time));
                  if (mark && marks.length < MAX_MARKS) onMarks([...marks, mark]);
                }}
              />
            )}
          </Field>
        )}
        {!drawing && <StallCount play={play} view={view} />}
        {!drawing && <ViewSwitch in3d={in3d} onChange={onIn3d} onRotate={rotate} />}
      </section>

      {drawing ? (
        <DrawPanel play={play} playback={playback} tool={tool} onTool={setTool} marks={marks} onMarks={onMarks} />
      ) : (
        <section ref={notes} className="watch-step" aria-live="polite">
          <p className="eyebrow">{active === 0 ? 'Setup' : `Step ${active} of ${steps}`}</p>
          <h2 className="watch-step-name">{stepLabel(play, active)}</h2>
          {frame.notes && <p className="watch-notes">{frame.notes}</p>}
        </section>
      )}

      <nav className="watch-controls" aria-label="Playback">
        <button type="button" className="round-btn" aria-label="Back a step" onClick={playback.stepBack} disabled={playback.time <= 0}>
          <Icon name="stepBack" size={22} />
        </button>
        <button
          type="button"
          className="round-btn round-btn-big"
          aria-label={playback.playing ? 'Pause' : 'Play'}
          onClick={playback.toggle}
          disabled={steps === 0}
        >
          <Icon name={playback.playing ? 'pause' : 'play'} size={30} />
        </button>
        <button type="button" className="round-btn" aria-label="Next step" onClick={playback.stepForward} disabled={playback.frame === steps}>
          <Icon name="stepForward" size={22} />
        </button>
      </nav>

      {!drawing && (
        <ol className="watch-dots" aria-label="Steps">
          {play.frames.map((f, i) => (
            <li key={f.id}>
              <button
                type="button"
                className={`watch-dot ${i === active ? 'is-active' : ''}`}
                aria-label={i === 0 ? 'Setup' : `Step ${i}: ${stepLabel(play, i)}`}
                aria-current={i === active ? 'step' : undefined}
                onClick={() => playback.goToFrame(i)}
              />
            </li>
          ))}
        </ol>
      )}

      {drawing ? (
        <DrawFoot play={play} slug={slug} marks={marks} onDone={() => onDrawing(false)} />
      ) : (
        <footer className="watch-foot">
          <button type="button" className="btn btn-quiet" onClick={startDrawing} title="Draw a run, a throw or anything else on the play, and send it">
            <Icon name="draw" size={16} /> {marks.length ? `Draw (${marks.length})` : 'Draw'}
          </button>
          {guest ? (
            <button type="button" className="btn btn-primary" onClick={onCopy}>
              Make my own copy
            </button>
          ) : (
            <button type="button" className="btn btn-quiet" onClick={onEdit}>
              Edit this play
            </button>
          )}
          {onPreview && (
            <button type="button" className="btn btn-quiet" onClick={onPreview} title="See the play the way your team will on a phone">
              <Icon name="phone" size={16} /> Phone preview
            </button>
          )}
        </footer>
      )}
    </div>
  );
}
