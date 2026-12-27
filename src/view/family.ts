import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { part, ring, rod, type Three } from './figure';

/** Mora's family. They are pale and soft, like a sheet in the wind, and each still carries something they loved. */
const MIST = 0xb4e2c9, HEM = 0x86c4b4, FACE = 0x4d5a78, CHEEK = 0xe9b7a4, CLAY = 0xb9785a, WOOD = 0x8a6246, PAPER = 0xf7e7c4, BOOK = 0x7d5fa0, SILVER = 0xc4cbd6, LIGHT = 0xffe08a;
const BONE = 0xfff0cc, BONE_SHADE = 0xe8cf9e, MOSS = 0x7fae58;
export const ITEMS = 3;

/** The sheet: a round head that widens to a hem in waves. It faces -z. */
function sheet(): THREE.BufferGeometry {
  const AROUND = 14, LINE: [number, number][] = [[0.02, 1.62], [0.2, 1.56], [0.31, 1.4], [0.33, 1.2], [0.31, 1.02], [0.38, 0.78], [0.47, 0.5], [0.56, 0.2]], spots: number[] = [], index: number[] = [];
  LINE.forEach(([r, y], k) => {
    const low = Math.max(0, (k - 4) / 3);
    for (let i = 0; i < AROUND; i++) {
      const a = (i / AROUND) * Math.PI * 2, wave = i % 2 ? 1 : -1;
      spots.push(Math.sin(a) * r * (1 + wave * 0.09 * low), y + wave * 0.1 * low ** 2, Math.cos(a) * r * (1 + wave * 0.09 * low) + low * low * 0.22);
      if (k === LINE.length - 1) continue;
      const p = k * AROUND + i, q = k * AROUND + ((i + 1) % AROUND);
      index.push(p, p + AROUND, q, q, p + AROUND, q + AROUND);
    }
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  const cloth = part(shape, MIST), at = cloth.attributes.position, paint = cloth.attributes.color, top = new THREE.Color(MIST), low = new THREE.Color(HEM), c = new THREE.Color();
  for (let i = 0; i < at.count; i++) c.copy(low).lerp(top, Math.min(1, at.getY(i) / 1.1)).toArray(paint.array, i * 3);
  return cloth;
}
/** Eyes closed in a smile, and warm cheeks. */
const face = () => [-1, 1].flatMap(x => [
  part(new THREE.TorusGeometry(0.045, 0.012, 4, 8, Math.PI), FACE, [x * 0.115, 1.34, -0.318], [0, x * -0.35, 0]), part(new THREE.IcosahedronGeometry(0.036, 0), CHEEK, [x * 0.19, 1.25, -0.275], [0, x * -0.6, 0], [1, 0.7, 0.4]),
]);
const arms = (to: Three) => [-1, 1].map(x => rod([x * 0.3, 1.02, -0.05], [to[0] + x * 0.12, to[1], to[2]], 0.09, MIST, 0.055));

const items: (() => THREE.BufferGeometry[])[] = [
  () => [ // a teapot
    part(new THREE.IcosahedronGeometry(0.17, 1), CLAY, [0, 0.92, -0.5], [0, 0, 0], [1, 0.85, 1]), part(new THREE.CylinderGeometry(0.07, 0.09, 0.04, 7), PAPER, [0, 1.06, -0.5]), part(new THREE.IcosahedronGeometry(0.03, 0), PAPER, [0, 1.1, -0.5]),
    rod([0.13, 0.9, -0.52], [0.29, 1.03, -0.56], 0.04, CLAY, 0.02), part(new THREE.TorusGeometry(0.08, 0.018, 4, 8), CLAY, [-0.19, 0.93, -0.5]), ...arms([0, 0.9, -0.42]),
  ],
  () => [rod([0.05, 0.7, -0.3], [0.3, 2.05, -1.0], 0.026, WOOD, 0.01), rod([0.3, 2.05, -1.0], [0.32, 1.25, -1.1], 0.005, SILVER), part(new THREE.OctahedronGeometry(0.06), SILVER, [0.32, 1.18, -1.1], [0, 0, 0], [0.5, 1.3, 0.8]), part(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 7).rotateZ(Math.PI / 2), SILVER, [0.1, 0.94, -0.42]), ...arms([0.09, 0.92, -0.4])], // a fishing rod
  () => [-1, 1].flatMap(x => [part(new THREE.BoxGeometry(0.21, 0.03, 0.27), BOOK, [x * 0.1, 0.95, -0.5], [0.5, 0, x * 0.22]), part(new THREE.BoxGeometry(0.19, 0.035, 0.24), PAPER, [x * 0.097, 0.972, -0.49], [0.5, 0, x * 0.22])]).concat(arms([0, 0.9, -0.42])), // a book
];
/** One of the family, with one of the three things. */
export const relative = (which: number): THREE.BufferGeometry => mergeGeometries([sheet(), ...face(), ...items[which % ITEMS]()]);
/** One of the family, who carries a paper lantern on a stick. */
export const walker = (): THREE.BufferGeometry => mergeGeometries([
  sheet(), ...face(), ...arms([0.18, 1.0, -0.36]), rod([0.18, 0.85, -0.3], [0.24, 1.75, -0.72], 0.024, WOOD), rod([0.24, 1.74, -0.72], [0.24, 1.6, -0.74], 0.006, WOOD),
  part(new THREE.IcosahedronGeometry(0.17, 1), LIGHT, [0.24, 1.42, -0.74], [0, 0, 0], [1, 1.15, 1]), part(ring(0.09, 0.016), WOOD, [0.24, 1.6, -0.74]), part(ring(0.09, 0.016), WOOD, [0.24, 1.24, -0.74]),
]);
/** What they are made of. The light inside keeps them from ever looking grey. */
export const spirit = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0, emissive: 0x4d7a62, side: THREE.DoubleSide });

/** Bone that stays warm and creamy in the shade too. */
export const ivory = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x6b5638 });
/** A long bone, standing up, with two knobs at each end. */
function bone(x: number, z: number, tall: number, thick: number, lean: number, turn: number): THREE.BufferGeometry[] {
  const place = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, lean)), new THREE.Vector3(1, 1, 1));
  const knob = (side: number, y: number) => part(new THREE.IcosahedronGeometry(thick * 1.25, 1), BONE, [side * thick * 0.95, y, 0], [0, 0, 0], [1, 0.95, 0.95]);
  return [part(new THREE.CylinderGeometry(thick * 0.8, thick * 0.92, tall, 7).translate(0, tall / 2, 0), BONE_SHADE, [0, 0, 0], [0, 0, 0], [1, 1, 1], BONE), knob(-1, tall), knob(1, tall), knob(-1, 0.1), knob(1, 0.1)].map(g => g.applyMatrix4(place));
}
/** A wall of bones this wide, bent a little round whoever is behind it, with moss at its foot. */
export function boneWall(wide: number): THREE.BufferGeometry {
  const MANY = 13, back = (x: number) => 0.55 * (x / (wide / 2)) ** 2;
  return mergeGeometries([
    ...Array.from({ length: MANY }, (_, i) => { const x = ((i - (MANY - 1) / 2) / (MANY - 1)) * (wide - 0.5); return bone(x, back(x) + (i % 2 ? 0.08 : -0.06), 1.35 + ((i * 0.618) % 1) * 0.75, 0.21 + (i % 3) * 0.025, Math.sin(i * 2.3) * 0.09, i * 0.7); }).flat(),
    ...[0.62, 1.12].flatMap((y, k) => Array.from({ length: 4 }, (_, i) => { const w = wide / 4, x = (i - 1.5) * w * 0.96, slope = Math.atan2(back(x + 0.5) - back(x - 0.5), 1); return part(new THREE.CylinderGeometry(0.15, 0.15, w * 0.98, 7).rotateZ(Math.PI / 2), BONE, [x, y + (i % 2) * 0.1, back(x) - 0.17 - k * 0.02], [0, -slope, (i % 2 ? 1 : -1) * 0.09]); })), // bones laid across
    ...Array.from({ length: 9 }, (_, i) => { const x = ((i - 4) / 8) * (wide - 0.4); return part(new THREE.IcosahedronGeometry(0.24, 0), i % 2 ? MOSS : 0x93c06a, [x, 0.05, back(x) + (i % 2 ? 0.2 : -0.25)], [0, i, 0], [1.3, 0.5, 0.9]); }),
  ]);
}
export const oneBone = (): THREE.BufferGeometry => mergeGeometries(bone(0, 0, 0.7, 0.11, 0, 0).map(g => g.translate(0, -0.35, 0)));
