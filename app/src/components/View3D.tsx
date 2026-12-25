/**
 * The play in 3D (decision #39): the same play and the same clock as the board, seen
 * from any angle. Loaded only when someone asks for it, because the 3D library is
 * bigger than the rest of the app.
 */
import { useEffect, useRef, useState } from 'react';
import type { Play } from '../model/types';
import type { CameraName } from '../three/cameras';
import { Viewer } from '../three/viewer';
import './View3D.css';

const CAMERAS: [CameraName, string][] = [
  ['free', 'Free'],
  ['behind', 'Behind the disc'],
  ['sideline', 'Sideline'],
  ['eyes', 'Thrower’s eyes'],
  ['cutter', 'With the cutter'],
];

/** Some browsers, and some locked-down computers, have no 3D graphics. */
function canDraw3D(): boolean {
  return document.createElement('canvas').getContext('webgl2') !== null;
}

export default function View3D({ play, time }: { play: Play; time: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const [camera, setCamera] = useState<CameraName>('free');
  const [hint, setHint] = useState(true);
  const [supported] = useState(canDraw3D);

  useEffect(() => {
    if (!canvas.current) return;
    viewer.current = new Viewer(canvas.current, () => {
      setCamera('free');
      setHint(false);
    });
    return () => {
      viewer.current?.dispose();
      viewer.current = null;
    };
  }, []);
  useEffect(() => viewer.current?.setPlay(play), [play]);
  useEffect(() => viewer.current?.setTime(time), [time]);

  if (!supported) return <p className="view3d-message">This browser can’t show 3D. The board view has the same play.</p>;
  return (
    <div className="view3d">
      <canvas ref={canvas} role="img" aria-label={`${play.title || 'The play'} in 3D`} />
      <div className="view3d-cameras" role="group" aria-label="Camera">
        {CAMERAS.map(([name, label]) => (
          <button
            key={name}
            type="button"
            className="view3d-btn"
            aria-pressed={camera === name}
            onClick={() => {
              if (name === 'free' && camera === 'free') viewer.current?.resetFree();
              else viewer.current?.setCamera(name);
              setCamera(name);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {hint && camera === 'free' && (
        <p className="view3d-hint">
          Drag to look around.<span> Pinch or scroll to zoom.</span>
        </p>
      )}
    </div>
  );
}
