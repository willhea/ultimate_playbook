/** Draws one play in 3D onto a canvas. The React side (components/View3D.tsx) says what time it is. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Play } from '../model/types';
import { Cameras, type CameraName } from './cameras';
import { buildTrack } from './track';
import { World } from './world';

/** Seconds to swing from one set angle to another. */
const SWING = 0.7;

export class Viewer {
  private gl: THREE.WebGLRenderer;
  private world: World;
  private lens = new THREE.PerspectiveCamera(42, 1, 0.12, 600);
  private orbit: OrbitControls;
  private cameras!: Cameras;
  private camera: CameraName = 'free';
  private time = 0;
  /** The free camera's last look at the middle of the action, so it can move with it. */
  private lastFocus: THREE.Vector3 | null = null;
  private swing: { position: THREE.Vector3; target: THREE.Vector3; lens: number; start: number } | null = null;
  private playId = '';
  private queued = 0;
  private resize: ResizeObserver;

  /** Throws if this browser can't draw 3D. `onFree` is called when someone takes hold of the camera. */
  constructor(
    private canvas: HTMLCanvasElement,
    onFree: () => void,
  ) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.gl.shadowMap.enabled = true;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    const phone = window.matchMedia('(pointer: coarse)').matches;
    this.world = new World(phone ? 2048 : 4096);
    this.orbit = new OrbitControls(this.lens, canvas);
    this.orbit.maxPolarAngle = 1.53; // never under the grass
    this.orbit.minDistance = 3;
    this.orbit.maxDistance = 110;
    this.orbit.addEventListener('start', () => {
      this.swing = null;
      if (this.camera !== 'free') this.setCamera('free');
      onFree();
    });
    this.orbit.addEventListener('change', this.redraw);
    this.resize = new ResizeObserver(this.redraw);
    this.resize.observe(canvas);
  }

  setPlay(play: Play) {
    const track = buildTrack(play);
    // An edit keeps your angle; a different play opens afresh.
    if (play.id !== this.playId) this.lastFocus = null;
    this.playId = play.id;
    this.world.load(track);
    this.cameras = new Cameras(track);
    this.redraw();
  }

  setTime(time: number) {
    this.time = time;
    this.redraw();
  }

  setCamera(name: CameraName) {
    if (name === this.camera) return;
    this.camera = name;
    // Going free keeps the angle you're at; the set angles swing round to theirs.
    if (name === 'free') this.lastFocus = this.cameras.focus(this.time);
    else if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.swing = { position: this.lens.position.clone(), target: this.orbit.target.clone(), lens: this.lens.fov, start: performance.now() };
    }
    this.redraw();
  }

  /** Back to where the free camera opens. */
  resetFree() {
    this.camera = 'free';
    this.swing = null;
    this.lastFocus = null;
    this.redraw();
  }

  /** However many things change at once, draw once. */
  private redraw = () => {
    this.queued ||= requestAnimationFrame(() => {
      this.queued = 0;
      this.draw();
    });
  };

  private draw() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!this.cameras || !w || !h) return;
    const size = this.gl.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) {
      this.gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.gl.setSize(w, h, false);
      this.lens.aspect = w / h;
      this.lens.updateProjectionMatrix();
    }
    const focus = this.cameras.focus(this.time);
    this.aim(focus);
    this.world.update(this.time, focus, this.lens.position);
    this.gl.render(this.world.scene, this.lens);
  }

  private aim(focus: THREE.Vector3) {
    const { position } = this.lens;
    const { target } = this.orbit;
    if (this.camera === 'free' && this.lastFocus) {
      // Keep the viewer's own angle and distance, and move along with the play.
      const moved = focus.clone().sub(this.lastFocus);
      position.add(moved);
      target.add(moved);
    } else {
      const shot = this.cameras.shot(this.camera, this.time, this.lens.aspect);
      if (this.swing) {
        const k = Math.min(1, (performance.now() - this.swing.start) / 1000 / SWING);
        const e = k * k * (3 - 2 * k);
        shot.position.lerpVectors(this.swing.position, shot.position, e);
        shot.target.lerpVectors(this.swing.target, shot.target, e);
        shot.lens = THREE.MathUtils.lerp(this.swing.lens, shot.lens, e);
        if (k < 1) this.redraw();
        else this.swing = null;
      }
      position.copy(shot.position);
      target.copy(shot.target);
      if (this.lens.fov !== shot.lens) {
        this.lens.fov = shot.lens;
        this.lens.updateProjectionMatrix();
      }
    }
    this.lastFocus = focus;
    this.lens.lookAt(target);
  }

  dispose() {
    cancelAnimationFrame(this.queued);
    this.resize.disconnect();
    this.orbit.dispose();
    this.world.dispose();
    this.gl.dispose();
  }
}
