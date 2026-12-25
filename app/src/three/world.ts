/** The 3D field, the players on it and what's drawn on the grass: runs, the force, the disc's trail. */
import * as THREE from 'three';
import { BRICKS, FIELD, GOAL_LINES } from '../model/field';
import type { Player } from '../model/types';
import { COLORS, discPosition, Figure } from './figure';
import { isOverhead, sampleAt, stepAt, type Throw, type Track } from './track';

const V = THREE.Vector3;
/** Width of the painted lines, in yards. */
const LINE = 0.12;
const TAG_HEIGHT = 2.95;
/** Tags stay the same size on screen, however far away the player is. */
const TAG_SIZE = 0.026;

function turf() {
  // Mown stripes every 5 yards, with fine noise so the grass doesn't look like felt
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 2; i++) { g.fillStyle = i ? '#3c7a3a' : '#458643'; g.fillRect(i * 512, 0, 512, 512); }
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26000; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,190,.05)' : 'rgba(0,30,0,.08)';
    g.fillRect(rnd() * 1024, rnd() * 512, 2, 3 + rnd() * 5);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}

export class World {
  readonly scene = new THREE.Scene();
  private players: { figure: Figure; tag: THREE.Sprite }[] = [];
  private disc: THREE.Group;
  private sun: THREE.DirectionalLight;
  private trail: THREE.Mesh; private force: THREE.Group; private routes = new THREE.Group(); private routeStep = -1;
  private routeMaterial = new THREE.MeshBasicMaterial({ color: 0xdce8ff, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false });
  private forceMaterial = new THREE.MeshBasicMaterial({ color: 0xff8a3c, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 });
  private track!: Track;

  constructor(shadows: number) {
    const s = this.scene;
    s.background = new THREE.Color(0xbfd9ea); s.fog = new THREE.Fog(0xc9dde6, 90, 260);
    s.add(new THREE.HemisphereLight(0xdcecff, 0x4d6b3a, 1.5));
    const sun = (this.sun = new THREE.DirectionalLight(0xfff0d2, 3.1));
    sun.castShadow = true; sun.shadow.mapSize.setScalar(shadows); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 34, bottom: -34, near: 5, far: 140 });
    s.add(sun, sun.target);

    const field = new THREE.Group(); field.name = 'field'; s.add(field);
    const tex = turf(); tex.repeat.set(40, 40);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(55, 0, 20); ground.receiveShadow = true; ground.name = 'grass'; field.add(ground);
    const chalk = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4 });
    const bar = (x0: number, z0: number, x1: number, z1: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(x1 - x0) + LINE, Math.abs(z1 - z0) + LINE), chalk);
      m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.012, (z0 + z1) / 2); m.receiveShadow = true; m.name = 'line'; field.add(m);
    };
    const { length: Lx, width: W } = FIELD;
    bar(0, 0, Lx, 0); bar(0, W, Lx, W); for (const x of [0, Lx, ...GOAL_LINES]) bar(x, 0, x, W);
    for (const b of BRICKS) { bar(b.x - 0.5, b.y, b.x + 0.5, b.y); bar(b.x, b.y - 0.5, b.x, b.y + 0.5); }
    const cone = new THREE.ConeGeometry(0.16, 0.36, 18), orange = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.6 });
    for (const x of [0, Lx, ...GOAL_LINES]) for (const z of [0, W]) { const c = new THREE.Mesh(cone, orange); c.position.set(x, 0.18, z); c.castShadow = true; c.name = 'cone'; field.add(c); }

    // A soft treeline, so the horizon gives a sense of distance
    const leaf = [0x4f7a4b, 0x5d8a55, 0x456e49].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 1 }));
    const ball = new THREE.IcosahedronGeometry(1, 2);
    const N = 150, trees = leaf.map((m) => new THREE.InstancedMesh(ball, m, N)); let k = 3;
    const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
    const o = new THREE.Object3D();
    trees.forEach((tr) => { for (let i = 0; i < N; i++) { const a = rnd() * Math.PI * 2, d = 1 + rnd() * 0.25, h = 4 + rnd() * 6; o.position.set(55 + Math.cos(a) * 105 * d, h * 0.55, 20 + Math.sin(a) * 78 * d); o.scale.set(h * 0.9, h, h * 0.9); o.updateMatrix(); tr.setMatrixAt(i, o.matrix); } tr.name = 'trees'; s.add(tr); });

    const disc = (this.disc = new THREE.Group()); disc.name = 'disc';
    const prof: [number, number][] = [[0, 0.03], [0.13, 0.03], [0.175, 0.018], [0.196, -0.008], [0.2, -0.036], [0.19, -0.036]];
    // The hollow underneath is yellow, as on the board.
    const under = new THREE.Mesh(new THREE.LatheGeometry([[0.19, -0.036], [0.182, -0.01], [0.165, 0.004], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 40), new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.45, side: THREE.DoubleSide, emissive: 0xf2b705, emissiveIntensity: 0.2 }));
    under.name = 'disc_under'; disc.add(under);
    const dm = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 40), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.12 }));
    dm.castShadow = true; dm.name = 'disc_mesh'; disc.add(dm);
    // Printed on the top only, so you can tell when it's upside down.
    const print = new THREE.MeshStandardMaterial({ color: 0x1f6b3a, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
    const top = Math.max(...prof.map(([, y]) => y)) + 0.002;
    for (const [inner, outer] of [[0, 0.045], [0.068, 0.092]]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 40), print);
      ring.rotation.x = -Math.PI / 2; ring.position.y = top; ring.name = 'disc_print'; disc.add(ring);
    }
    s.add(disc);

    this.trail = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    this.trail.frustumCulled = false; s.add(this.trail);
    this.force = new THREE.Group();
    const half = new THREE.Mesh(new THREE.CircleGeometry(10, 48, 0, Math.PI), this.forceMaterial);
    half.rotation.x = -Math.PI / 2; half.position.y = 0.03; this.force.add(half); s.add(this.force);
    s.add(this.routes);
  }

  load(track: Track) {
    this.clearPlayers();
    this.track = track;
    this.routeStep = -1;
    for (const p of track.play.players) {
      const figure = new Figure(p.id, p.number, p.team, numberTexture(p));
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTexture(p), sizeAttenuation: false, depthTest: false, transparent: true }));
      tag.renderOrder = 10; // always readable, even behind another player
      tag.scale.setScalar(TAG_SIZE);
      this.players.push({ figure, tag });
      this.scene.add(figure.root, tag);
    }
  }

  private clearPlayers() {
    for (const { figure, tag } of this.players) {
      this.scene.remove(figure.root, tag);
      // Body shapes are shared between players; only their materials and pictures are their own.
      for (const root of [figure.root, tag]) root.traverse((o) => freeMaterial(o));
    }
    this.players = [];
  }

  dispose() {
    this.clearPlayers();
    this.scene.traverse((o) => {
      freeMaterial(o);
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.sun.dispose();
  }

  /** The offense's runs in this step, drawn on the grass. */
  private drawRoutes(step: number) {
    if (step === this.routeStep) return;
    this.routeStep = step;
    for (const m of this.routes.children) (m as THREE.Mesh).geometry.dispose();
    this.routes.clear();
    const { times, play } = this.track;
    if (step < 1) return;
    for (const p of play.players) {
      if (p.team !== 'O') continue;
      const pts: THREE.Vector3[] = [];
      for (let t = times[step - 1]; t <= times[step]; t += 1 / 30) {
        const { x, y } = sampleAt(this.track, t).bodies[p.id].pos;
        const next = new V(x, 0.035, y);
        if (!pts.length || pts[pts.length - 1].distanceTo(next) > 0.25) pts.push(next);
      }
      if (pts.length < 6) continue; // a shuffle, not a run
      this.routes.add(new THREE.Mesh(ribbon(pts, () => 0.11), this.routeMaterial));
      const end = pts[pts.length - 1];
      const before = pts[pts.length - 4];
      const tip = new THREE.Mesh(new THREE.CircleGeometry(0.42, 3), this.routeMaterial);
      tip.rotation.set(-Math.PI / 2, 0, -Math.atan2(end.z - before.z, end.x - before.x));
      tip.position.copy(end);
      this.routes.add(tip);
    }
  }

  /** A streak behind the disc for its last moments of flight. */
  private drawTrail(t: number) {
    const th = this.track.throws.find((x) => t > x.release && t < x.arrive + 0.35);
    const pts: THREE.Vector3[] = [];
    if (th) {
      for (let u = Math.max(th.release, t - 0.7); u <= Math.min(t, th.arrive); u += 1 / 60) {
        const { disc } = sampleAt(this.track, u);
        if (disc.inFlight) pts.push(new V(disc.x, disc.height, disc.y));
      }
    }
    this.trail.visible = pts.length > 2;
    if (!this.trail.visible) return;
    this.trail.geometry.dispose();
    this.trail.geometry = ribbon(pts, (f) => 0.17 * f);
  }

  /** Put everything where it is at time t. */
  /** `eye` is where the camera is: a player it's inside of has their head out of the way. */
  update(t: number, focus: THREE.Vector3, eye: THREE.Vector3) {
    const { track } = this;
    const s = sampleAt(track, t);
    let disc = discPosition(s, t, track.throws);
    for (const { figure, tag } of this.players) {
      figure.pose(s, t, track.throws, disc);
      const { x, y } = s.bodies[figure.id].pos;
      tag.position.set(x, TAG_HEIGHT, y);
      const inside = eye.y < TAG_HEIGHT && Math.hypot(eye.x - x, eye.z - y) < 0.9;
      figure.showHead(!inside);
      tag.visible = !inside;
    }
    // A held disc is wherever the hand really got to.
    const holder = this.players.find((p) => p.figure.id === s.holder);
    if (holder) disc = holder.figure.grip.clone();
    this.disc.position.copy(disc);

    this.disc.quaternion.setFromUnitVectors(UP, discTilt(track, t));

    this.drawTrail(t);
    this.drawRoutes(stepAt(track.times, t));

    this.force.visible = s.force !== null;
    if (s.force) {
      const { pos } = s.bodies[s.force.thrower];
      this.force.position.set(pos.x, 0, pos.y);
      this.force.rotation.y = Math.atan2(-s.force.breakSide.y, s.force.breakSide.x) - Math.PI / 2;
      this.forceMaterial.opacity = 0.34 * s.force.strength;
    }

    // The sun follows the action, so shadows stay sharp wherever it goes.
    this.sun.position.set(focus.x - 26, 44, focus.z + 30);
    this.sun.target.position.copy(focus);
    this.sun.target.updateMatrixWorld();
  }
}

const UP = new V(0, 1, 0);
/** Seconds the disc takes to be tipped for a throw, and to level out once caught. */
const TIP = 0.25;
/** Turning it right over takes longer. */
const tipFor = (h: Throw) => (isOverhead(h.kind) ? 0.45 : TIP);

/** Which way the top of the disc points. */
export function discTilt(track: Track, t: number): THREE.Vector3 {
  const th = track.throws.find((h) => t > h.release - tipFor(h) && t < h.arrive + tipFor(h));
  if (!th) return UP.clone();
  const tip = tipFor(th);
  const ease = THREE.MathUtils.smoothstep(t, th.release - tip, th.release) * (1 - THREE.MathUtils.smoothstep(t, th.arrive, th.arrive + tip));
  // Tipped the way it's about to fly, and for a moment after the catch the way it was flying.
  const { bank } = sampleAt(track, THREE.MathUtils.clamp(t, th.release + 1 / track.rate, th.arrive - 1 / track.rate)).disc;
  const full = Math.hypot(bank.x, bank.y);
  const angle = full * ease;
  const lean = Math.sin(angle) / (full || 1);
  // The nose rides a few degrees up, which is what keeps it gliding.
  const nose = 0.09 * ease;
  return new V(lean * bank.x - nose * th.dir.x, Math.cos(angle), lean * bank.y - nose * th.dir.y).normalize();
}

/** A flat strip along some points. `half` gives its half width, from 0 at the start to 1 at the end. */
function ribbon(pts: THREE.Vector3[], half: (f: number) => number): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  pts.forEach((p, i) => {
    const along = new V().subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(0, i - 1)]).setY(0).normalize();
    const w = half(i / (pts.length - 1));
    pos.push(p.x - along.z * w, p.y, p.z + along.x * w, p.x + along.z * w, p.y, p.z - along.x * w);
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

function freeMaterial(o: THREE.Object3D) {
  if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
  for (const m of [o.material].flat() as (THREE.Material & { map?: THREE.Texture | null })[]) {
    m.map?.dispose();
    m.dispose();
  }
}

/** A square picture drawn by `draw`, for a number on a shirt or a tag. */
function picture(size: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (g) {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    draw(g);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const FONT = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';

const numberTexture = ({ number }: Player) =>
  picture(128, (g) => {
    g.fillStyle = '#fff';
    g.font = `700 118px ${FONT}`;
    g.fillText(String(number), 64, 70);
  });

/** The board's numbered circle, floating over the player's head. */
const tagTexture = ({ number, team }: Player) =>
  picture(96, (g) => {
    g.beginPath();
    g.arc(48, 48, 42, 0, 7);
    g.fillStyle = `#${COLORS[team].toString(16).padStart(6, '0')}`;
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = '#fff';
    g.stroke();
    g.fillStyle = '#fff';
    g.font = `700 60px ${FONT}`;
    g.fillText(String(number), 48, 52);
  });
