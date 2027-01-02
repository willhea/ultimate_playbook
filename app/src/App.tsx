import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { Play } from './model/types';
import { evaluate, staticFacing } from './model/engine';
import { addStep, flipForce, newId, setFacing } from './model/edit';
import { createPlay } from './model/defaults';
import { examplePlays, playbook } from './plays';
import { decodeDrawing, decodePlay, pageAddress, parseHash } from './model/share';
import { timeOf, type Mark } from './model/drawing';
import { scriptPlay } from './plays/script';
import { saveCurrentId, savePlays } from './model/storage';
import { FULL_VIEW, type ViewBox } from './model/field';
import { fitView } from './model/view';
import { stalls } from './model/stall';
import { currentPlay, initLibrary, libraryReducer } from './state/library';
import { usePlayback } from './state/usePlayback';
import { Play3D, ViewSwitch } from './components/BoardOr3D';
import { Field } from './components/Field';
import { StallCount } from './components/StallCount';
import { Inspector } from './components/Inspector';
import { Timeline } from './components/Timeline';
import { ExportDialog, ImportDialog, PlaysDialog, ShareDialog, ShortcutsDialog, WatchPlaysDialog } from './components/Dialogs';
import { Watch } from './components/Watch';
import { PhonePreview } from './components/PhonePreview';
import { Credits } from './components/Credits';
import { insideFrame } from './state/insideFrame';
import { Icon } from './components/Icon';

const NO_MARKS: Mark[] = [];

const CREDITS = '#credits';

type DialogName = 'plays' | 'export' | 'import' | 'shortcuts' | 'share' | 'watchPlays' | null;

/** Phones open the watch view; the editor is for bigger screens. */
const PHONE = '(max-width: 760px), (pointer: coarse) and (max-height: 520px)';
const isPhone = () => window.matchMedia?.(PHONE).matches ?? false;

/** A play being watched that isn't saved in this browser: from a share link or the playbook. */
interface Guest {
  play: Play;
  /** Set for playbook plays, whose links are short. */
  slug?: string;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLInputElement && !['range', 'checkbox', 'button'].includes(target.type);
}

export function App() {
  const [library, dispatch] = useReducer(libraryReducer, undefined, initLibrary);
  const play = currentPlay(library);
  const [watching, setWatching] = useState(() => isPhone() || parseHash(window.location.hash).kind !== 'none');
  // A first visit on a phone watches the playbook's first play.
  const [guest, setGuest] = useState<Guest | null>(() =>
    library.firstVisit && isPhone() && parseHash(window.location.hash).kind === 'none' ? playbook()[0] : null,
  );
  const [notice, setNotice] = useState('');
  const shown = guest?.play ?? play;
  const playback = usePlayback(shown);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showRoutes, setShowRoutes] = useState(true);
  const [showForce, setShowForce] = useState(true);
  const [closeUp, setCloseUp] = useState(true);
  const [in3d, setIn3d] = useState(() => {
    const route = parseHash(window.location.hash);
    return route.kind !== 'none' && route.in3d;
  });
  const [presenting, setPresenting] = useState(false);
  const [dialog, setDialog] = useState<DialogName>(null);
  const [drawing, setDrawing] = useState(false);
  /** What's been drawn on each play, by the play's id, until the page is closed. */
  const [drawn, setDrawn] = useState<Record<string, Mark[]>>({});
  const drawOn = (id: string, marks: Mark[]) => setDrawn((all) => ({ ...all, [id]: marks }));
  const [previewing, setPreviewing] = useState(false);
  const [atCredits, setAtCredits] = useState(() => window.location.hash === CREDITS);
  /** The address Credits was opened from, if it was opened from inside the app. */
  const beforeCredits = useRef<string | null>(null);

  const view = evaluate(shown, playback.time);
  // Frame the close-up from the play as it was before a drag, so the view doesn't move under the pointer.
  const viewBox = closeUp ? fitView(library.dragBase ?? play) : FULL_VIEW;
  const editIndex = playback.frame;
  const activeIndex = editIndex ?? view.index;

  // Links: #play=… opens a shared play, #playbook=… a playbook play, both in the watch view.
  // Reading a link takes a moment. Each time another play is opened this goes up, so a link still
  // being read knows it's too late to show itself.
  const opening = useRef(0);
  const playbackRef = useRef(playback);
  useEffect(() => {
    playbackRef.current = playback;
  });
  useEffect(() => {
    let mounted = true;
    const apply = async (event?: HashChangeEvent) => {
      const from = event ? new URL(event.oldURL).hash : null;
      const credits = window.location.hash === CREDITS;
      setAtCredits(credits);
      if (credits) {
        beforeCredits.current = from;
        setDialog(null);
        playbackRef.current.pause();
        return;
      }
      // Back from Credits: the play is still as it was left, so don't open its link again.
      if (from === CREDITS && window.location.hash === beforeCredits.current) return;
      const route = parseHash(window.location.hash);
      if (route.kind === 'none') return;
      const mine = ++opening.current;
      const live = () => mounted && mine === opening.current;
      setWatching(true);
      setIn3d(route.in3d);
      setDialog(null);
      setPresenting(false);
      setDrawing(false);
      /** Open the drawing in the link, if there is one, at the moment of its first mark. */
      const showDrawing = async (on: Play) => {
        if (!route.draw) return;
        try {
          const marks = await decodeDrawing(route.draw, on);
          if (!live()) return;
          setDrawn((all) => ({ ...all, [on.id]: marks }));
          setDrawing(true);
          setDialog(null);
          setIn3d(false);
          playbackRef.current.seek(timeOf(on, marks[0]), on);
        } catch (err) {
          if (live() && err instanceof Error) setNotice(err.message);
        }
      };
      playbackRef.current.goToFrame(0);
      if (route.kind === 'playbook') {
        const found = playbook().find((e) => e.slug === route.slug);
        // With a drawing it's opened as a separate play, so it never replaces what you've drawn on yours.
        const entry = found && route.draw ? { ...found, play: { ...found.play, id: newId('play') } } : found;
        setGuest(entry ?? null);
        setNotice(entry ? '' : 'That play isn’t in the playbook any more. Here is one of yours instead.');
        if (entry) await showDrawing(entry.play);
      } else {
        try {
          const shared = await decodePlay(route.code);
          if (!live()) return;
          setGuest({ play: shared });
          setNotice('');
          await showDrawing(shared);
        } catch (err) {
          if (!live()) return;
          setGuest(null);
          setNotice(err instanceof Error ? err.message : 'That link could not be opened.');
        }
      }
    };
    apply();
    window.addEventListener('hashchange', apply);
    return () => {
      mounted = false;
      window.removeEventListener('hashchange', apply);
    };
  }, []);

  const leaveCredits = () => {
    if (beforeCredits.current !== null) {
      window.history.back();
    } else {
      window.history.replaceState(null, '', pageAddress());
      setAtCredits(false);
    }
  };

  /** Forget the link in the address bar, so a reload shows your own plays. */
  const clearLink = () => {
    opening.current++;
    if (window.location.hash) window.history.replaceState(null, '', pageAddress());
  };
  const watchPlaybook = (slug: string) => {
    const entry = playbook().find((e) => e.slug === slug);
    if (!entry) return;
    opening.current++;
    window.history.replaceState(null, '', `${pageAddress()}#playbook=${slug}`);
    setGuest(entry);
    setNotice('');
    setDrawing(false);
    playback.goToFrame(0, entry.play);
    setDialog(null);
  };
  const watchMine = (id: string) => {
    clearLink();
    setGuest(null);
    setNotice('');
    setDrawing(false);
    dispatch({ type: 'open', id });
    playback.goToFrame(0);
    setDialog(null);
  };
  /** Players are moved on the board, so editing starts there. */
  const showEditor = () => {
    setIn3d(false);
    setWatching(false);
  };
  const copyGuest = () => {
    if (!guest) return;
    const now = Date.now();
    const id = newId('play');
    dispatch({ type: 'create', play: { ...guest.play, id, createdAt: now, updatedAt: now } });
    if (drawn[guest.play.id]) drawOn(id, drawn[guest.play.id]);
    clearLink();
    setGuest(null);
    setSelectedId(null);
    playback.goToFrame(0);
    // On a phone, keep watching your new copy; on a computer, start editing it.
    if (isPhone()) setNotice('Saved to your plays. Open “Plays” to find it again.');
    else showEditor();
  };
  const startEditing = () => {
    clearLink();
    setGuest(null);
    setNotice('');
    showEditor();
    playback.goToFrame(0);
  };

  // Save to the browser shortly after each change.
  useEffect(() => {
    const t = setTimeout(() => savePlays(library.plays), 300);
    return () => clearTimeout(t);
  }, [library.plays]);
  useEffect(() => saveCurrentId(library.currentId), [library.currentId]);

  const edit = useCallback((p: Play) => dispatch({ type: 'edit', play: p }), []);
  const preview = useCallback((p: Play) => dispatch({ type: 'preview', play: p }), []);
  const endPreview = useCallback(() => dispatch({ type: 'endPreview' }), []);
  const exitPresenting = useCallback(() => setPresenting(false), []);

  const addStepHere = () => {
    const after = editIndex ?? view.index;
    const next = addStep(play, after);
    edit(next);
    playback.goToFrame(after + 1, next);
  };

  const openPlay = (id: string) => {
    dispatch({ type: 'open', id });
    setSelectedId(null);
    playback.goToFrame(0);
    setDialog(null);
  };

  // Keyboard shortcuts. The listener is added once and calls the latest handler through a ref.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  const onKey = (e: KeyboardEvent) => {
    if (atCredits || dialog || isTyping(e.target)) return;
    // A slider moves with these keys itself.
    if (e.target instanceof HTMLInputElement && e.target.type === 'range' && /^(Arrow|Home)/.test(e.key)) return;
    if (watching && !['ArrowRight', 'ArrowLeft', 'Home', ' '].includes(e.key)) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') {
      dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
    } else if (mod && e.key.toLowerCase() === 'y') {
      dispatch({ type: 'redo' });
    } else if (mod || e.altKey) {
      return;
    } else if (e.key === ' ') {
      playback.toggle();
    } else if (e.key === 'ArrowRight') {
      playback.stepForward();
    } else if (e.key === 'ArrowLeft') {
      playback.stepBack();
    } else if (e.key === 'Home') {
      playback.goToFrame(0);
    } else if (e.key === 'Escape') {
      if (presenting) setPresenting(false);
      else setSelectedId(null);
    } else if (/^Digit[1-7]$/.test(e.code)) {
      const id = `${e.shiftKey ? 'D' : 'O'}${e.code.slice(5)}`;
      if (play.players.some((p) => p.id === id)) setSelectedId(id);
    } else if ((e.key === 'q' || e.key === 'e') && selectedId && editIndex !== null) {
      const turn = e.key === 'q' ? -15 : 15;
      edit(setFacing(play, editIndex, selectedId, (staticFacing(play, editIndex, selectedId) + turn + 360) % 360));
    } else if (e.key === 'a' && selectedId && editIndex !== null) {
      edit(setFacing(play, editIndex, selectedId, null));
    } else if (e.key === 'n') {
      addStepHere();
    } else if (e.key === 'p') {
      setPresenting(true);
    } else if (e.key === '?') {
      setDialog('shortcuts');
    } else {
      return;
    }
    e.preventDefault();
  };
  useEffect(() => {
    keys.current = onKey;
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const steps = play.frames.length - 1;
  const stalled = stalls(play)[0];

  if (atCredits) return <Credits onBack={leaveCredits} />;

  if (watching) {
    return (
      <>
        <Watch
          play={shown}
          playback={playback}
          guest={guest !== null}
          in3d={in3d}
          onIn3d={setIn3d}
          notice={notice}
          slug={guest?.slug}
          drawing={drawing}
          onDrawing={setDrawing}
          marks={drawn[shown.id] ?? NO_MARKS}
          onMarks={(marks) => drawOn(shown.id, marks)}
          onPlays={() => setDialog('watchPlays')}
          onShare={() => setDialog('share')}
          onCopy={copyGuest}
          onEdit={startEditing}
          onPreview={isPhone() || insideFrame() ? undefined : () => setPreviewing(true)}
        />
        {previewing && <PhonePreview play={shown} slug={guest?.slug} in3d={in3d} onClose={() => setPreviewing(false)} />}
        {dialog === 'watchPlays' && (
          <WatchPlaysDialog
            entries={playbook()}
            mine={library.plays}
            onPlaybook={watchPlaybook}
            onMine={watchMine}
            onNew={() => {
              dispatch({ type: 'create', play: createPlay('Vertical stack play') });
              setDialog(null);
              startEditing();
            }}
            onClose={() => setDialog(null)}
          />
        )}
        {dialog === 'share' && <ShareDialog play={shown} slug={guest?.slug} in3d={in3d} onClose={() => setDialog(null)} />}
      </>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="26" height="26">
            <circle cx="12" cy="12" r="10" className="brand-disc" />
            <circle cx="12" cy="12" r="5.5" className="brand-ring" />
          </svg>
        </div>
        <div className="title-block">
          <label htmlFor="play-title" className="eyebrow">
            Ultimate Playbook
          </label>
          <input
            id="play-title"
            className="title-input"
            value={play.title}
            placeholder="Untitled play"
            onChange={(e) => preview({ ...play, title: e.target.value })}
            onBlur={endPreview}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        </div>
        <nav className="toolbar" aria-label="Play actions">
          <button type="button" className="btn btn-quiet" onClick={() => setDialog('plays')}>
            <Icon name="list" size={16} /> Plays
          </button>
          <span className="divider" aria-hidden="true" />
          <button type="button" className="icon-btn" aria-label="Undo" title="Undo (⌘/Ctrl+Z)" disabled={library.past.length === 0 && !library.dragBase} onClick={() => dispatch({ type: 'undo' })}>
            <Icon name="undo" />
          </button>
          <button type="button" className="icon-btn" aria-label="Redo" title="Redo (⌘/Ctrl+Shift+Z)" disabled={library.future.length === 0} onClick={() => dispatch({ type: 'redo' })}>
            <Icon name="redo" />
          </button>
          <span className="divider" aria-hidden="true" />
          <button type="button" className="btn btn-quiet" onClick={() => setDialog('import')}>
            Import
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setDialog('export')}>
            Export
          </button>
          <button type="button" className="icon-btn" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)" onClick={() => setDialog('shortcuts')}>
            <Icon name="keyboard" />
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setDialog('share')} title="A link that opens this play">
            <Icon name="share" size={16} /> Share
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => {
              setSelectedId(null);
              setWatching(true);
            }}
            title="Watch the play the way your team will see it"
          >
            <Icon name="watch" size={16} /> Watch
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setPresenting(true)} title="Clean full-screen view for recording (P)">
            <Icon name="present" size={16} /> Present
          </button>
        </nav>
      </header>

      <main className="workspace">
        <section className="stage" aria-label="Field">
          {in3d ? (
            <Play3D play={play} time={playback.time} />
          ) : (
            <Field
              play={play}
              view={view}
              editIndex={editIndex}
              selectedId={selectedId}
              showRoutes={showRoutes}
              showForce={showForce}
              viewBox={viewBox}
              time={playback.time}
              onSelect={setSelectedId}
              onPreview={preview}
              onEndPreview={endPreview}
              onEdit={edit}
              onNeedFrame={() => playback.goToFrame(view.index)}
            />
          )}
          <StallCount play={play} view={view} />
          <ViewSwitch in3d={in3d} onChange={setIn3d} />
          {stalled && (
            <p className="stage-callout is-problem" role="status">
              <strong>{stalled.player} still has the disc at stall 10</strong> in step {stalled.step}. That’s a turnover: throw sooner, or make the steps shorter.
            </p>
          )}
          {steps === 0 && editIndex === 0 && (
            <p className="stage-callout">
              Set up your starting positions, then press <strong>Add step</strong> to make players run.
            </p>
          )}
        </section>
        <Inspector
          play={play}
          in3d={in3d}
          editIndex={editIndex}
          playingIndex={view.index}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onEdit={edit}
          onPreview={preview}
          onEndPreview={endPreview}
          onGoToFrame={playback.goToFrame}
        />
      </main>

      <Timeline
        play={play}
        playback={playback}
        activeIndex={activeIndex}
        showRoutes={showRoutes}
        onShowRoutes={setShowRoutes}
        showForce={showForce}
        onShowForce={setShowForce}
        onFlipForce={() => edit(flipForce(play))}
        in3d={in3d}
        closeUp={closeUp}
        onCloseUp={setCloseUp}
        onAddStep={addStepHere}
      />

      {presenting && <Presenter play={play} view={view} viewBox={viewBox} showRoutes={showRoutes} showForce={showForce} playing={playback.playing} onExit={exitPresenting} />}

      {dialog === 'plays' && (
        <PlaysDialog
          plays={library.plays}
          currentId={library.currentId}
          onOpen={openPlay}
          onNew={(formation) => {
            dispatch({ type: 'create', play: createPlay(formation === 'horizontal' ? 'Horizontal stack play' : 'Vertical stack play', formation) });
            setSelectedId(null);
            playback.goToFrame(0);
            setDialog(null);
          }}
          examples={examplePlays.map((e) => e.title)}
          onAddExample={(i) => {
            dispatch({ type: 'create', play: scriptPlay(examplePlays[i]) });
            setSelectedId(null);
            playback.goToFrame(0);
            setDialog(null);
          }}
          onDuplicate={() => {
            dispatch({ type: 'duplicate' });
            setDialog(null);
          }}
          onDelete={(id) => dispatch({ type: 'delete', id })}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'export' && <ExportDialog play={play} onClose={() => setDialog(null)} />}
      {dialog === 'import' && (
        <ImportDialog
          onImport={(p) => {
            dispatch({ type: 'create', play: p });
            setSelectedId(null);
            playback.goToFrame(0);
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'shortcuts' && <ShortcutsDialog onClose={() => setDialog(null)} />}
      {dialog === 'share' && <ShareDialog play={play} in3d={in3d} onClose={() => setDialog(null)} />}
    </div>
  );
}

/** Clean view for recording: just the field. Keyboard controls keep working. */
function Presenter({
  play,
  view,
  viewBox,
  showRoutes,
  showForce,
  playing,
  onExit,
}: {
  play: Play;
  view: ReturnType<typeof evaluate>;
  viewBox: ViewBox;
  showRoutes: boolean;
  showForce: boolean;
  playing: boolean;
  onExit: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [hintVisible, setHintVisible] = useState(true);

  useEffect(() => {
    const el = ref.current;
    el?.requestFullscreen?.().catch(() => {});
    const t = setTimeout(() => setHintVisible(false), 3500);
    const onFs = () => {
      if (!document.fullscreenElement) onExit();
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      clearTimeout(t);
      document.removeEventListener('fullscreenchange', onFs);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [onExit]);

  return (
    <div className="presenter" ref={ref} onPointerMove={() => setHintVisible(true)}>
      <Field play={play} view={view} viewBox={viewBox} editIndex={null} selectedId={null} showRoutes={showRoutes} showForce={showForce} className="field-present" />
      <StallCount play={play} view={view} />
      <div className={`presenter-hint ${hintVisible && !playing ? 'is-visible' : ''}`}>
        <span>
          <kbd>Space</kbd> play / pause · <kbd>→</kbd> next step · <kbd>←</kbd> back · <kbd>Esc</kbd> exit
        </span>
        <button type="button" className="btn btn-quiet" onClick={onExit}>
          Exit
        </button>
      </div>
    </div>
  );
}
