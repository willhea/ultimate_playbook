import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Figure } from './figure';
import { NUMBERS } from './kit';

/** The middle of a part, in the player's own terms: +x is forward and +z is their right. */
const middle = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getCenter(new THREE.Vector3()); };
const width = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.max.z - g.boundingBox!.min.z; };

describe('telling a player’s front from their back', () => {
  it('has a large number in the middle of the back and a small one on the left of the chest', () => {
    expect(middle(NUMBERS.back).x).toBeLessThan(0);
    expect(middle(NUMBERS.back).z).toBeCloseTo(0);
    expect(middle(NUMBERS.chest).x).toBeGreaterThan(0);
    expect(middle(NUMBERS.chest).z).toBeLessThan(-0.05);
    expect(width(NUMBERS.back)).toBeGreaterThan(1.5 * width(NUMBERS.chest));
  });

  it('prints both numbers the right way round for someone looking at them', () => {
    // From behind, left to right runs toward the player's right; from in front, toward their left.
    const run = (g: THREE.BufferGeometry) => { const p = g.getAttribute('position'); return p.getZ(1) - p.getZ(0); };
    expect(run(NUMBERS.back)).toBeGreaterThan(0);
    expect(run(NUMBERS.chest)).toBeLessThan(0);
  });

  it('puts the face in front and the hair behind, and both numbers on the shirt', () => {
    const { root } = new Figure('O3', 3, 'O', new THREE.Texture());
    const part = (name: string) => root.getObjectByName(`O3_${name}`) as THREE.Mesh;
    expect(middle(part('face').geometry).x).toBeGreaterThan(0.08);
    expect(middle(part('hair').geometry).x).toBeLessThan(0);
    expect(part('backNumber').parent!.name).toBe('O3_torso');
    expect(part('chestNumber').parent!.name).toBe('O3_torso');
    expect(part('face').parent!.name).toBe('O3_head'); // so it turns with the head, and hides with it
  });
});
