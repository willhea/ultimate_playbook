/**
 * Drawing on a play in the watch view, to show someone what should change (drawing.ts):
 * the layer the lines are drawn on, the tools and the list of what's drawn, and copying it
 * all as words and a link.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { Play, Vec } from '../model/types';
import type { Playback } from '../state/usePlayback';
import { describeMark, drawingMessage, MAX_MARKS, momentIn, timeOf, whenDrawn, type Mark, type Peak, type Tool } from '../model/drawing';
import { evaluate, frameTimes, throwFlight, totalDuration } from '../model/engine';
import { clamp, dist } from '../model/geometry';
import { drawingLink, LIVE_APP, pageAddress } from '../model/share';
import { insideFrame } from '../state/insideFrame';
import { HAND_HEIGHT, PEAK } from '../three/track';
import { Icon } from './Icon';

/** Closer together than this, points of a line being drawn add nothing. Yards. */
const FINE = 0.15;

const pathOf = (points: Vec[]) => `M${points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' L')}`;

interface LayerProps {
  marks: { mark: Mark; number: number }[];
  tool: Tool;
  upright: boolean;
  onStart: () => void;
  onDraw: (points: Vec[]) => void;
}

/** Goes inside the field, so it's in yards whichever way the field is turned. */
export function DrawLayer({ marks, tool, upright, onStart, onDraw }: LayerProps) {
  const layer = useRef<SVGGElement>(null);
  const line = useRef<{ pointer: number; points: Vec[] } | null>(null);
  const [live, setLive] = useState<Vec[]>([]);

  const at = (e: ReactPointerEvent): Vec => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(layer.current!.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };
  const down = (e: ReactPointerEvent) => {
    if (line.current || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    onStart();
    line.current = { pointer: e.pointerId, points: [at(e)] };
  };
  const move = (e: ReactPointerEvent) => {
    const l = line.current;
    if (!l || l.pointer !== e.pointerId) return;
    const p = at(e);
    if (dist(p, l.points[l.points.length - 1]) < FINE) return;
    l.points.push(p);
    setLive([...l.points]);
  };
  const end = (e: ReactPointerEvent, keep: boolean) => {
    const l = line.current;
    if (!l || l.pointer !== e.pointerId) return;
    line.current = null;
    setLive([]);
    if (keep) onDraw(l.points);
  };

  return (
    <g ref={layer} className="draw-layer">
      <defs>
        <marker id="arrow-mark" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3.6" markerHeight="3.6" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className="arrowhead-mark" />
        </marker>
      </defs>
      {marks.map(({ mark, number }) => (
        <g key={number} data-testid={`mark-${number}`}>
          <Line points={mark.points} tool={mark.tool} />
          <Badge number={number} at={mark.points} upright={upright} />
        </g>
      ))}
      {live.length > 1 && <Line points={live} tool={tool} />}
      <rect
        x={-50}
        y={-50}
        width={210}
        height={140}
        className="draw-surface"
        data-testid="draw-surface"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => end(e, true)}
        onPointerCancel={(e) => end(e, false)}
      />
    </g>
  );
}

function Line({ points, tool }: { points: Vec[]; tool: Tool }) {
  const d = pathOf(points);
  return (
    <>
      <path d={d} className="mark-outline" />
      <path d={d} className={`mark mark-${tool}`} markerEnd={tool === 'pen' ? undefined : 'url(#arrow-mark)'} />
    </>
  );
}

/** The mark's number, halfway along it, to match the list. */
function Badge({ number, at, upright }: { number: number; at: Vec[]; upright: boolean }) {
  const lengths = at.slice(1).map((p, i) => dist(at[i], p));
  let left = lengths.reduce((a, b) => a + b, 0) / 2;
  let k = 0;
  while (k < lengths.length - 1 && left > lengths[k]) left -= lengths[k++];
  const t = lengths[k] ? left / lengths[k] : 0;
  const x = at[k].x + (at[k + 1].x - at[k].x) * t;
  const y = at[k].y + (at[k + 1].y - at[k].y) * t;
  return (
    <g transform={`translate(${x} ${y})${upright ? ' rotate(90)' : ''}`} className="mark-badge">
      <circle r={0.95} />
      <text dy={0.45}>{number}</text>
    </g>
  );
}

const TOOL_NAMES: Record<Tool, string> = { run: 'Run', throw: 'Throw', pen: 'Pen' };
const TOOL_HINTS: Record<Tool, string> = {
  run: 'Start on a player and draw the path they should run, corners and all.',
  throw: 'Start on the disc and draw its path from above. Then set how high it goes.',
  pen: 'Draw anything: circle a gap, or mark a spot.',
};

interface PanelProps {
  play: Play;
  playback: Playback;
  tool: Tool;
  onTool: (tool: Tool) => void;
  marks: Mark[];
  onMarks: (marks: Mark[]) => void;
}

export function DrawPanel({ play, playback, tool, onTool, marks, onMarks }: PanelProps) {
  const change = (i: number, to: Partial<Mark>) => onMarks(marks.map((m, k) => (k === i ? { ...m, ...to } : m)));
  const { step, into } = momentIn(play, playback.time);
  // A new line goes to the top of the list, so show the top.
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
  }, [marks.length]);
  return (
    <section ref={panel} className="watch-step draw-panel" aria-label="Drawing">
      <div className="draw-tools">
        <div className="draw-pick" role="group" aria-label="What to draw">
          {(Object.keys(TOOL_NAMES) as Tool[]).map((t) => (
            <button key={t} type="button" aria-pressed={t === tool} onClick={() => onTool(t)}>
              {TOOL_NAMES[t]}
            </button>
          ))}
        </div>
        <button type="button" className="icon-btn" aria-label="Undo the last line" disabled={marks.length === 0} onClick={() => onMarks(marks.slice(0, -1))}>
          <Icon name="undo" />
        </button>
      </div>
      <label className="draw-moment">
        <span>{step === 0 ? 'Setup' : `Step ${step}, ${into.toFixed(1)} s in`}</span>
        <input
          type="range"
          min={0}
          max={totalDuration(play)}
          step={0.05}
          value={playback.time}
          onChange={(e) => playback.seek(Number(e.target.value))}
          aria-label="Moment of the play to draw on"
        />
      </label>
      {marks.length === 0 && <p className="hint">{TOOL_HINTS[tool]}</p>}
      {marks.length >= MAX_MARKS && <p className="hint">That’s {MAX_MARKS} lines, the most one drawing can hold. Copy it, or remove a line to draw another.</p>}
      <ol className="draw-list">
        {/* The newest first, so what you just drew is in sight. */}
        {marks.map((m, i) => ({ m, i })).reverse().map(({ m, i }) => (
          <li key={i}>
            {m.tool === 'throw' && <SideView play={play} mark={m} number={i + 1} onPeak={(peak) => change(i, { peak })} />}
            <div className="draw-item">
              <button type="button" className="draw-words" onClick={() => playback.seek(timeOf(play, m))} title="Go to this moment">
                <strong>
                  {i + 1}. {whenDrawn(play, m)}
                </strong>{' '}
                {describeMark(play, m, evaluate(play, timeOf(play, m)))}
              </button>
              <button type="button" className="icon-btn" aria-label={`Remove line ${i + 1}`} onClick={() => onMarks(marks.filter((_, k) => k !== i))}>
                <Icon name="close" size={16} />
              </button>
            </div>
            <input
              className="text-input"
              value={m.note ?? ''}
              maxLength={500}
              placeholder="Add a note (optional)"
              aria-label={`Note on line ${i + 1}`}
              onChange={(e) => change(i, { note: e.target.value || undefined })}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The side view is this many yards high. */
const TOP = 8;
const FIGURE = 2;

/** The throw from the side: drag its highest point. The dashed line is the throw the play has now. */
function SideView({ play, mark, number, onPeak }: { play: Play; mark: Mark; number: number; onPeak: (peak: Peak) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const reach = mark.points.slice(1).reduce((sum, p, i) => sum + dist(mark.points[i], p), 0);
  const peak = mark.peak ?? { along: 0.5, height: HAND_HEIGHT + 1 };
  const { step } = momentIn(play, timeOf(play, mark));
  const now = step > 0 ? throwFlight(play, step) : null;
  const wide = Math.max(reach, now ? dist(now.from, now.to) : 0, 15) + 4;
  const y = (height: number) => TOP - height;

  const drag = (e: ReactPointerEvent) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    onPeak({ along: clamp(p.x / reach, 0.1, 0.9), height: clamp(TOP - p.y, HAND_HEIGHT, TOP - 0.5) });
  };
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowUp: [0, 0.5], ArrowDown: [0, -0.5], ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0] }[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    onPeak({ along: clamp(peak.along + by[0], 0.1, 0.9), height: clamp(peak.height + by[1], HAND_HEIGHT, TOP - 0.5) });
  };

  const top = peak.along * reach;
  const hand = y(HAND_HEIGHT);
  const flight =
    now &&
    Array.from({ length: 31 }, (_, k) => {
      const { disc } = evaluate(play, frameTimes(play)[step - 1] + now.release + ((now.caught - now.release) * k) / 30);
      return { x: dist(now.from, disc.pos), y: y(HAND_HEIGHT + disc.height * PEAK) };
    });
  return (
    <div className="side-view">
      <svg
        ref={svg}
        viewBox={`-2 0 ${wide} ${TOP + 0.6}`}
        role="slider"
        tabIndex={0}
        aria-label={`How high throw ${number} goes`}
        aria-valuemin={1}
        aria-valuemax={TOP}
        aria-valuenow={Number(peak.height.toFixed(1))}
        aria-valuetext={`${peak.height.toFixed(1)} yards, ${Math.round(peak.along * 100)}% of the way`}
        onPointerDown={drag}
        onPointerMove={drag}
        onKeyDown={keys}
      >
        <rect x={-2} y={0} width={wide} height={TOP} className="side-sky" />
        <rect x={-2} y={TOP} width={wide} height={0.6} className="side-ground" />
        {[0, reach].map((x) => (
          <g key={x} transform={`translate(${x} ${TOP})`} className="side-player">
            <circle cy={-FIGURE + 0.3} r={0.3} />
            <line y1={-FIGURE + 0.6} y2={0} />
          </g>
        ))}
        {flight && <path d={pathOf(flight)} className="side-now" />}
        <path d={`M0,${hand} Q${top / 2},${y(peak.height)} ${top},${y(peak.height)} Q${(top + reach) / 2},${y(peak.height)} ${reach},${hand}`} className={mark.peak ? 'side-path' : 'side-path is-unset'} />
        <circle cx={top} cy={y(peak.height)} r={0.7} className="side-handle" />
      </svg>
      <p className="hint">
        {mark.peak ? `From the side: ${peak.height.toFixed(1)} yd at its highest.` : 'From the side: drag the dot to where the disc is highest, or leave it.'}
        {now && ' Dashed: the throw now.'}
      </p>
    </div>
  );
}

/** Copy text without the clipboard permission, which some embedded pages don't have. */
function copyFrom(area: HTMLTextAreaElement | null): boolean {
  area?.focus();
  area?.select();
  return document.execCommand('copy');
}

export function DrawFoot({ play, slug, marks, onDone }: { play: Play; slug?: string; marks: Mark[]; onDone: () => void }) {
  // Written ahead of the tap: Safari only lets a page copy during the tap itself.
  const [message, setMessage] = useState({ marks, text: '', problem: '' });
  const [copied, setCopied] = useState<{ marks: Mark[]; ok: boolean } | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    let live = true;
    // Inside another page, this page's own address opens for nobody else.
    drawingLink(insideFrame() ? LIVE_APP : pageAddress(), play, marks, slug).then(
      (link) => live && setMessage({ marks, text: drawingMessage(play, marks, (t) => evaluate(play, t), link), problem: '' }),
      (err: Error) => live && setMessage({ marks, text: '', problem: err.message }),
    );
    return () => {
      live = false;
    };
  }, [play, marks, slug]);

  const copy = async () => {
    let ok = true;
    try {
      await navigator.clipboard.writeText(message.text);
    } catch {
      ok = copyFrom(area.current);
    }
    setCopied({ marks, ok });
  };
  const result = copied?.marks === marks ? copied : null;

  return (
    <footer className="watch-foot draw-foot">
      <p className="status" role="status">
        {message.problem}
        {result && (result.ok ? 'Copied. Paste it into a message or the chat.' : 'Copying was blocked. Copy the text from this box:')}
      </p>
      <textarea ref={area} className={`text-input code ${result && !result.ok ? '' : 'visually-hidden'}`} readOnly aria-hidden={!(result && !result.ok)} tabIndex={result && !result.ok ? 0 : -1} aria-label="The drawing in words" value={message.text} rows={3} />
      <div className="button-row">
        <button type="button" className="btn btn-primary" onClick={copy} disabled={marks.length === 0 || message.marks !== marks || !message.text}>
          Copy drawing
        </button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>
          Done
        </button>
      </div>
    </footer>
  );
}
