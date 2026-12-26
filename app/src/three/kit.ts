/** What tells one player from another, and their front from their back: a face, hair, and the numbers on the shirt. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** The torso's outline, as [half width, height up the spine]. */
export const TORSO: [number, number][] = [[0.0, -0.05], [0.13, -0.05], [0.155, 0.0], [0.15, 0.12], [0.172, 0.28], [0.205, 0.42], [0.2, 0.5], [0.14, 0.56], [0.06, 0.585], [0, 0.59]];
/** How deep the torso is, front to back, against its width. */
export const TORSO_DEPTH = 0.66;
const HEAD = 0.12;

const halfWidth = (y: number) => {
  const i = Math.max(1, TORSO.findIndex(([, h], k) => k > 1 && h >= y));
  const [w0, y0] = TORSO[i - 1], [w1, y1] = TORSO[i];
  return w0 + ((w1 - w0) * (y - y0)) / (y1 - y0);
};

/**
 * A square of shirt that follows the body, to print a number on. `side` is 1 for the chest and
 * -1 for the back. `across` is toward the player's right.
 */
function shirtPatch(side: 1 | -1, size: number, height: number, across = 0): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(size, size, 10, 10);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    // Read from outside, so left to right runs the other way on the chest than on the back.
    const z = across - side * p.getX(i), y = height + p.getY(i);
    const x = TORSO_DEPTH * Math.sqrt(Math.max(0, halfWidth(y) ** 2 - z ** 2)) + 0.004;
    p.setXYZ(i, side * x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

/** Large on the back; small on the chest, over the heart. The coach picked both sizes. */
export const NUMBERS = { back: shirtPatch(-1, 0.3, 0.31), chest: shirtPatch(1, 0.17, 0.39, -0.085) };

/** Put a feature on the head, `up` and `right` in radians from straight ahead, facing out. */
function onHead(g: THREE.BufferGeometry, up: number, right: number, out = HEAD): THREE.BufferGeometry {
  return g.rotateZ(up).rotateY(-right).translate(out * Math.cos(up) * Math.cos(right), out * Math.sin(up), out * Math.cos(up) * Math.sin(right));
}
/** A flattened ball: depth, height, width. */
const blob = (x: number, y: number, z: number) => new THREE.SphereGeometry(1, 14, 10).scale(x, y, z);
const painted = (g: THREE.BufferGeometry, color: number) => {
  const c = new THREE.Color(color), n = g.getAttribute('position').count;
  return g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => c.toArray()).flat(), 3));
};
const both = (make: (side: 1 | -1) => THREE.BufferGeometry) => [make(1), make(-1)];

/** Eyes, brows and mouth, a little larger than life so they read from across the field. One shape, with its own colors. */
const FEATURES = mergeGeometries([
  ...both((s) => painted(onHead(blob(0.012, 0.021, 0.026), 0.06, s * 0.36), 0xffffff)),
  ...both((s) => painted(onHead(blob(0.008, 0.014, 0.013), 0.06, s * 0.34, HEAD + 0.008), 0x17120f)),
  ...both((s) => painted(onHead(blob(0.008, 0.006, 0.03).rotateX(s * 0.12), 0.32, s * 0.37), 0x2a1a12)),
  painted(onHead(new THREE.TorusGeometry(0.036, 0.007, 6, 16, Math.PI * 0.8).rotateZ(Math.PI * 1.1).rotateY(Math.PI / 2), -0.26, 0, HEAD - 0.001), 0x6d1f1c),
]);
const NOSE_AND_EARS = mergeGeometries([
  onHead(blob(0.022, 0.026, 0.016), -0.1, 0),
  ...both((s) => onHead(blob(0.012, 0.03, 0.02), 0, s * 1.62)),
]);
/** Short hair: the hairline runs across the forehead, down in front of the ears and round the neck. */
const HAIR = (() => {
  const g = new THREE.PlaneGeometry(1, 1, 40, 10), p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const around = uv.getX(i) * Math.PI * 2, fromFront = Math.min(around, Math.PI * 2 - around);
    const edge = 0.5 - 0.55 * THREE.MathUtils.smoothstep(fromFront, 0.85, 1.25) - 0.6 * THREE.MathUtils.smoothstep(fromFront, 1.5, 2.2);
    const up = THREE.MathUtils.lerp(edge, Math.PI / 2, uv.getY(i)), out = HEAD + 0.009;
    p.setXYZ(i, out * Math.cos(up) * Math.cos(around), out * Math.sin(up), -out * Math.cos(up) * Math.sin(around));
  }
  g.computeVertexNormals();
  return g;
})();
const HAIRS = [0x2b1a10, 0x15110f, 0x5a3a1e, 0x1c1410, 0xa9793c, 0x3a2416, 0x7a3b1c];

export function addFace(head: THREE.Object3D, id: string, number: number, skin: THREE.Material): void {
  const add = (name: string, g: THREE.BufferGeometry, m: THREE.Material) => {
    const o = new THREE.Mesh(g, m); o.name = `${id}_${name}`; head.add(o); return o;
  };
  add('face', FEATURES, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
  add('nose', NOSE_AND_EARS, skin);
  add('hair', HAIR, new THREE.MeshStandardMaterial({ color: HAIRS[(number * 2) % HAIRS.length], roughness: 0.95 })).castShadow = true;
}

export function addNumbers(torso: THREE.Object3D, id: string, picture: THREE.Texture): void {
  const ink = new THREE.MeshStandardMaterial({ map: picture, transparent: true, roughness: 0.8, emissive: 0xffffff, emissiveMap: picture, emissiveIntensity: 0.35, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const [where, g] of Object.entries(NUMBERS)) {
    const o = new THREE.Mesh(g, ink); o.name = `${id}_${where}Number`; torso.add(o);
  }
}
