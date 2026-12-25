/**
 * A mannequin. Each frame it's posed from what the engine says the player is doing:
 * feet and hands are given places to be, and the knees and elbows are worked out to
 * reach them. Nothing is keyframed, so any play works.
 */
import * as THREE from 'three';
import type { Team } from '../model/types';
import { isOverhead, OVERHEAD_LIFT, strideLength, type Sample, type Throw } from './track';

const V = THREE.Vector3;
type V3 = THREE.Vector3;
const SCALE = 1.12; // a touch bigger than life, so numbers read from the sideline
const L = { thigh: 0.47, shin: 0.47, ankle: 0.09, upper: 0.32, fore: 0.31, hip: 0.1, shoulder: 0.215, spine: 0.52, neck: 0.13 };
export const COLORS: Record<Team, number> = { O: 0x1d4ed8, D: 0xe2560a };
/** Seconds before a throw that the wind-up starts, and after it that the arm comes down. */
const WIND_UP = 0.55;
const SKINS = [0x8d5a3b, 0xe0ac86, 0xc58c63, 0x5f3b27, 0xf0c5a2, 0xa8704a, 0x734628];

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const geo = (() => {
  const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 14);
  const lathe = (pts: [number, number][], depth: number) => {
    const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 28);
    g.scale(depth, 1, 1); g.computeVertexNormals(); return g;
  };
  const foot = new THREE.CapsuleGeometry(0.052, 0.17, 6, 12); foot.rotateZ(Math.PI / 2); foot.scale(1, 0.85, 1.05); foot.translate(0.06, -0.02, 0);
  const brim = new THREE.CylinderGeometry(0.115, 0.115, 0.014, 24, 1, false, 0, Math.PI); brim.scale(1, 1, 1.15);
  const cap2 = new THREE.SphereGeometry(0.128, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5); cap2.scale(1, 0.95, 1.06);
  return {
    thigh: cap(0.079, L.thigh), shorts: cap(0.1, L.thigh * 0.5), shin: cap(0.056, L.shin), sock: cap(0.061, L.shin * 0.42),
    upper: cap(0.05, L.upper), sleeve: cap(0.066, L.upper * 0.42), fore: cap(0.041, L.fore), hand: new THREE.SphereGeometry(0.056, 14, 10),
    // y runs up the spine; the lathe is squashed front to back, and +x is forward
    torso: lathe([[0.0, -0.05], [0.13, -0.05], [0.155, 0.0], [0.15, 0.12], [0.172, 0.28], [0.205, 0.42], [0.2, 0.5], [0.14, 0.56], [0.06, 0.585], [0, 0.59]], 0.66),
    hips: lathe([[0, -0.14], [0.1, -0.13], [0.16, -0.05], [0.158, 0.05], [0, 0.06]], 0.72),
    neck: cap(0.05, 0.08), head: new THREE.SphereGeometry(0.12, 24, 18), foot, brim, cap: cap2,
  };
})();

/** The joint between a and b, bent toward `pole`. Moves b in if it's out of reach. */
function ik(a: V3, b: V3, l1: number, l2: number, pole: V3): V3 {
  const d = new V().subVectors(b, a);
  const len = clamp(d.length(), 0.08, (l1 + l2) * 0.995);
  d.normalize(); b.copy(a).addScaledVector(d, len);
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  return new V().copy(a).addScaledVector(d, x).addScaledVector(p, h);
}

const M = new THREE.Matrix4();
/** Point a part's +y from a to b, with +x as near `fwd` as it can be. `along` is where on the line its centre goes. */
function place(o: THREE.Object3D, a: V3, b: V3, fwd: V3, along = 0.5) {
  const y = new V().subVectors(b, a).normalize();
  const x = fwd.clone().addScaledVector(y, -fwd.dot(y)).normalize();
  const z = new V().crossVectors(x, y);
  M.makeBasis(x, y, z); o.quaternion.setFromRotationMatrix(M);
  o.position.lerpVectors(a, b, along);
}

export class Figure {
  readonly root = new THREE.Group();
  /** Where a disc in this player's right hand sits, in field space. */
  readonly grip = new V();
  private parts: Record<string, THREE.Object3D> = {};
  /** `shirtNumber` is the picture of their number; without one the shirt is plain. */
  constructor(
    readonly id: string,
    number: number,
    team: Team,
    shirtNumber?: THREE.Texture,
  ) {
    const std = (color: number, roughness = 0.75) => new THREE.MeshStandardMaterial({ color, roughness });
    const shirt = std(COLORS[team]), skin = std(SKINS[(number * 3 + (team === 'D' ? 2 : 0)) % 7], 0.6);
    const shorts = std(team === 'O' ? 0x14213d : 0x2b1a12), sock = std(0xf2f2ee), shoe = std(0x1a1a1a, 0.5);
    const add = (k: string, g: THREE.BufferGeometry, m: THREE.Material) => {
      const o = new THREE.Mesh(g, m); o.name = `${id}_${k}`; o.castShadow = true; o.receiveShadow = true;
      this.parts[k] = o; this.root.add(o); return o;
    };
    this.root.name = id;
    const torso = add('torso', geo.torso, shirt); add('hips', geo.hips, shorts); add('neck', geo.neck, skin);
    const head = add('head', geo.head, skin);
    head.scale.set(1, 1.14, 0.92);
    const c = new THREE.Mesh(geo.cap, shirt); c.position.y = 0.028; c.castShadow = true; c.name = `${id}_cap`; head.add(c);
    const b = new THREE.Mesh(geo.brim, shirt); b.position.set(0.085, 0.03, 0); b.rotation.z = -0.12; b.name = `${id}_brim`; head.add(b);
    for (const s of ['L', 'R']) {
      add('thigh' + s, geo.thigh, skin); add('short' + s, geo.shorts, shorts); add('shin' + s, geo.shin, skin); add('sock' + s, geo.sock, sock);
      add('foot' + s, geo.foot, shoe); add('upper' + s, geo.upper, skin); add('sleeve' + s, geo.sleeve, shirt); add('fore' + s, geo.fore, skin); add('hand' + s, geo.hand, skin);
    }
    if (shirtNumber) for (const [dir, size] of [[1, 0.2], [-1, 0.3]] as const) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: shirtNumber, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
      // +x is forward on the torso, so the chest number faces +x and the back number -x.
      p.position.set(dir * (dir > 0 ? 0.137 : 0.141), 0.31, 0); p.rotation.y = (dir * Math.PI) / 2; p.name = `${id}_number${dir}`;
      torso.add(p);
    }
    this.root.scale.setScalar(SCALE);
  }

  /** Hidden when you're looking out of this player's eyes. */
  showHead(on: boolean): void {
    this.parts.head.visible = on;
    this.parts.neck.visible = on;
  }

  /** Pose for time t. `disc` is where the disc would like to be; `grip` says where the hand got to. */
  pose(s: Sample, t: number, throws: Throw[], disc: V3): void {
    const b = s.bodies[this.id], { velocity: vel, acceleration: accel } = b;
    const up = new V(0, 1, 0);
    const f = new V(Math.cos(b.facing), 0, Math.sin(b.facing)), r = new V(-f.z, 0, f.x);
    this.root.position.set(b.pos.x, 0, b.pos.y);
    const run = clamp((b.speed - 0.4) / 1.6), sprint = clamp((b.speed - 2) / 5);
    const mv = b.speed > 0.05 ? new V(vel.x, 0, vel.y).normalize() : f.clone();
    const toLocal = (p: V3) => p.clone().sub(this.root.position).divideScalar(SCALE);

    // What the player is doing with their hands
    const out = throws.find((h) => h.from === this.id && t > h.release - WIND_UP && t < h.release + WIND_UP);
    const inn = throws.find((h) => h.to === this.id && t > h.arrive - 0.5 && t <= h.arrive + 0.02);
    const holding = s.holder === this.id;
    const windup = out && t < out.release ? smooth(out.release - WIND_UP, out.release - 0.12, t) : 0;
    const follow = out && t >= out.release ? 1 - smooth(out.release + 0.12, out.release + WIND_UP, t) : 0;
    const reach = inn ? smooth(inn.arrive - 0.32, inn.arrive - 0.06, t) : 0;
    const mark = b.marking, still = 1 - run;

    // Hips and spine
    const acc = new V(accel.x, 0, accel.y); const g = acc.length();
    const crouch = 0.05 + 0.09 * clamp(g / 14) + 0.1 * mark * still + 0.05 * (holding ? still : 0) + 0.035 * sprint;
    const bob = run * 0.03 * Math.cos(b.strides * 4 * Math.PI);
    const pelvis = new V(0, L.ankle + L.thigh + L.shin - crouch + bob, 0);
    const lean = acc.clone().multiplyScalar(0.022).addScaledVector(mv, 0.03 * b.speed * run);
    lean.addScaledVector(f, 0.12 * still + 0.12 * mark + 0.16 * (windup + follow));
    if (lean.length() > 0.55) lean.setLength(0.55);
    const spine = up.clone().add(lean).normalize();
    // The body opens toward the way it runs, and the hips lean into a hard plant
    const chest = pelvis.clone().addScaledVector(spine, L.spine);
    pelvis.addScaledVector(lean, -0.12);

    // Shoulders twist against the legs
    const swing = Math.sin(b.strides * 2 * Math.PI) * run;
    let twist = -0.28 * swing * mix(0.5, 1, sprint);
    const throwSide = out?.kind === 'backhand' || out?.kind === 'scoober' ? -1 : 1;
    if (out) twist += throwSide * (0.5 * windup - 0.35 * follow);
    const tf = f.clone().applyAxisAngle(up, -twist), tr = r.clone().applyAxisAngle(up, -twist);
    const P = this.parts;
    place(P.torso, pelvis, chest, tf, 0); place(P.hips, pelvis, chest, f, 0);
    const neck = chest.clone().addScaledVector(spine, 0.05), headC = chest.clone().addScaledVector(up, 0.2).addScaledVector(lean, 0.06);
    place(P.neck, neck, headC, tf, 0.35);

    // Eyes on the disc, as far as the neck turns
    const dl = toLocal(disc).sub(headC);
    let look = Math.atan2(dl.z, dl.x) - b.facing; look = Math.atan2(Math.sin(look), Math.cos(look));
    if (holding) look = 0;
    look = clamp(look, -1.15, 1.15) * 0.85;
    const hf = f.clone().applyAxisAngle(up, -look);
    M.makeBasis(hf, up, new V().crossVectors(hf, up)); P.head.quaternion.setFromRotationMatrix(M); P.head.position.copy(headC);
    

    // Legs. During the planted part of a stride the foot moves back exactly as fast as the body moves on.
    const stride = strideLength(b.speed) / SCALE, planted = mix(0.62, 0.3, clamp(b.speed / 7)), half = (stride * planted) / 2;
    const stance = mix(0.13, 0.3, mark * still) + 0.04 * (holding ? still : 0);
    for (const [k, side] of [['L', -1], ['R', 1]] as const) {
      const p = (((b.strides + (side > 0 ? 0.5 : 0)) % 1) + 1) % 1;
      let along: number, lift: number, pitch: number;
      if (p < planted) { const q = p / planted; along = mix(half, -half, q); lift = 0; pitch = q > 0.7 ? -(q - 0.7) * 1.6 : 0; }
      else {
        const q = (p - planted) / (1 - planted), e = q * q * (3 - 2 * q);
        along = mix(-half, half, e); lift = Math.sin(Math.PI * Math.pow(q, 0.8)) * mix(0.1, 0.42, sprint); pitch = -Math.sin(Math.PI * q) * mix(0.3, 1.0, sprint) * (1 - q * 0.8);
      }
      const hip = pelvis.clone().addScaledVector(r, side * L.hip).addScaledVector(up, -0.03);
      const idle = r.clone().multiplyScalar(side * stance).addScaledVector(f, (side > 0 ? -0.05 : 0.07) * (1 - mark));
      const moving = mv.clone().multiplyScalar(along).addScaledVector(r, side * mix(0.12, 0.07, sprint));
      const ankle = idle.lerp(moving, run); ankle.y = L.ankle + lift * run;
      const toe = f.clone().lerp(mv.dot(f) > -0.3 ? mv : f, run * 0.8).addScaledVector(r, side * 0.18 * still).normalize();
      const knee = ik(hip, ankle, L.thigh, L.shin, toe.clone().addScaledVector(r, side * 0.12));
      place(P['thigh' + k], hip, knee, toe); place(P['short' + k], hip, knee, toe, 0.3);
      place(P['shin' + k], knee, ankle, toe); place(P['sock' + k], knee, ankle, toe, 0.74);
      const ft = P['foot' + k]; const td = toe.clone().addScaledVector(up, pitch * run).normalize();
      place(ft, ankle, ankle.clone().add(up.clone().addScaledVector(td, -up.dot(td))), td, 0);
    }

    // Arms
    const discL = toLocal(disc);
    for (const [k, side] of [['L', -1], ['R', 1]] as const) {
      const sh = chest.clone().addScaledVector(tr, side * L.shoulder).addScaledVector(spine, -0.035);
      const sw = swing * side;
      // running: bent elbows, driving opposite the leg. standing: loose and ready.
      const runH = sh.clone().addScaledVector(tf, 0.2 + sw * 0.3).addScaledVector(up, -0.3 + Math.max(0, sw) * 0.24).addScaledVector(tr, side * -0.03);
      const idleH = sh.clone().addScaledVector(f, 0.2).addScaledVector(up, -0.46).addScaledVector(r, side * 0.07);
      const hand = idleH.lerp(runH, run);
      const pole = tf.clone().multiplyScalar(-1).addScaledVector(up, -0.5).addScaledVector(tr, side * 0.35);
      if (mark > 0) {
        hand.lerp(sh.clone().addScaledVector(r, side * 0.56).addScaledVector(up, -0.13).addScaledVector(f, 0.12), mark);
        pole.lerp(up.clone().multiplyScalar(-1).addScaledVector(f, -0.3), mark);
      }
      if (reach > 0) hand.lerp(discL.clone().addScaledVector(r, side * 0.1), reach);
      if (holding && (side > 0 || (out?.kind === 'backhand' && windup > 0))) {
        const w = side > 0 ? 1 : windup * 0.7;
        const grip = discL.clone().sub(sh).setLength(0.13);
        hand.lerp(discL.clone().sub(grip), w);
      }
      if (follow > 0 && out && side > 0) hand.lerp(sh.clone().add(new V(out.dir.x * 0.55, -0.02, out.dir.y * 0.55)), follow);
      const elbow = ik(sh, hand, L.upper, L.fore, pole);
      place(P['upper' + k], sh, elbow, f); place(P['sleeve' + k], sh, elbow, f, 0.25);
      place(P['fore' + k], elbow, hand, f); P['hand' + k].position.copy(hand);
      if (side > 0) { const out = discL.clone().sub(sh).setY(0).normalize(); this.grip.copy(hand).addScaledVector(out, 0.15).multiplyScalar(SCALE).add(this.root.position); }
    }
  }
}

/** Where the disc is. Held, it's the engine's spot, drawn back (and across, for a backhand) in the wind-up. */
export function discPosition(s: Sample, t: number, throws: Throw[]): V3 {
  const out = new V(s.disc.x, s.disc.height, s.disc.y);
  const h = throws.find((x) => t > x.release - WIND_UP && t < x.release);
  if (!h || s.holder !== h.from) return out;
  const w = Math.sin(Math.PI * Math.pow((t - (h.release - WIND_UP)) / WIND_UP, 0.7));
  const { x: dx, y: dz } = h.dir;
  const across = { flick: 0.35, backhand: -0.7, hammer: 0.15, scoober: -0.45 }[h.kind]; // to the thrower's right is positive
  out.x += (-dx * 0.45 - dz * across) * w;
  out.z += (-dz * 0.45 + dx * across) * w;
  if (isOverhead(h.kind)) out.y += OVERHEAD_LIFT * smooth(h.release - WIND_UP, h.release - 0.15, t);
  else out.y -= 0.12 * w;
  return out;
}
