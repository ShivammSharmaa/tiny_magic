import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blush, canvas, eye, lock, LOWER, mix, part, ring, rod, type Outfit, type Three } from '../figure';

const SKIN = 0xa06a48, HAIR = 0x3b2a3c, HAIR_LIGHT = 0x5b4259, CREAM = 0xfbeed3, FOLD = 0xe2cfae, SLATE = 0x4b5573, DEEP_SLATE = 0x39415c, BLOUSE = 0xf6e6cb, WOOD = 0xb07c4c, WOOD_DARK = 0x7a5136, BONE = 0xf7ecd6, BRASS = 0xc89a55, BOOT = 0x5a4038;
export const PETAL = 0xf2b93c, PETAL_DEEP = 0xd99a2b;

/** A marigold: a ring of petals round a darker middle, facing the way given. */
export function flower(at: Three, size: number, turn: Three = [0, 0, 0]): THREE.BufferGeometry[] {
  const face = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1));
  return [
    ...[0, 1, 2, 3, 4].map(i => part(new THREE.OctahedronGeometry(size * 0.62), PETAL, [Math.sin(i * 1.2566) * size * 0.62, Math.cos(i * 1.2566) * size * 0.62, 0], [0, 0, -i * 1.2566], [0.8, 1, 0.45]).applyMatrix4(face)),
    part(new THREE.OctahedronGeometry(size * 0.42), PETAL_DEEP, [0, 0, 0], [0, 0, 0], [1, 1, 0.9]).applyMatrix4(face),
  ];
}

function head(): THREE.BufferGeometry {
  const parts = [
    part(new THREE.IcosahedronGeometry(0.188, 2), SKIN, [0, 0, 0], [0, 0, 0], [0.96, 1.02, 0.95]), part(new THREE.CylinderGeometry(0.062, 0.072, 0.15, 7), SKIN, [0, -0.2, 0.02]),
    part(new THREE.BoxGeometry(0.044, 0.007, 0.01), 0x6b3a2e, [0, -0.1, -0.168]), blush([0.62, -0.42, -0.85], 0.03, 0xc07a5c, 0.7), blush([-0.62, -0.42, -0.85], 0.03, 0xc07a5c, 0.7),
    ...eye(-1, 0x9b6bc4, 0x2b1c28), ...eye(1, 0x9b6bc4, 0x2b1c28),
    // Smooth hair, parted in the middle and drawn back over the ears.
    part(new THREE.IcosahedronGeometry(0.212, 2), HAIR, [0, 0.045, 0.045], [0, 0, 0], [1, 0.98, 0.98]),
    part(new THREE.IcosahedronGeometry(0.1, 1), HAIR, [0, -0.07, 0.19], [0, 0, 0], [1, 1.05, 0.8]), // where the braid begins
  ];
  for (const x of [-1, 1]) parts.push(
    lock([x * 0.012, 0.215, -0.11], [x * 0.17, 0.035, -0.165], 0.062, HAIR, HAIR_LIGHT), lock([x * 0.03, 0.2, -0.13], [x * 0.115, 0.075, -0.196], 0.04, HAIR, HAIR_LIGHT),
    lock([x * 0.165, 0.11, -0.09], [x * 0.195, -0.13, -0.075], 0.05, HAIR, HAIR), lock([x * 0.17, -0.02, -0.1], [x * 0.17, -0.19, -0.13], 0.02, HAIR_LIGHT, HAIR),
    // Round glasses.
    part(new THREE.TorusGeometry(0.056, 0.0075, 4, 14), BRASS, [x * 0.074, -0.028, -0.187], [0, x * -0.3, 0]), rod([x * 0.127, -0.02, -0.168], [x * 0.186, -0.005, -0.02], 0.006, BRASS),
  );
  parts.push(rod([-0.02, -0.022, -0.197], [0.02, -0.022, -0.197], 0.006, BRASS), ...flower([0.17, 0.12, 0.09], 0.062, [0, -2.1, 0]), ...flower([0.13, 0.19, 0.1], 0.045, [-0.6, -2.4, 0]));
  return mergeGeometries(parts);
}

/** The mask of an owl, carved from wood, that she never puts on. */
function owl(at: Three, turn: Three): THREE.BufferGeometry[] {
  const place = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1));
  return [
    part(new THREE.IcosahedronGeometry(0.105, 1), WOOD, [0, 0, 0], [0, 0, 0], [1, 1.08, 0.42]),
    ...[-1, 1].flatMap(x => [
      part(new THREE.CylinderGeometry(0.047, 0.047, 0.03, 9).rotateX(Math.PI / 2), BONE, [x * 0.042, 0.016, 0.04]), part(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 7).rotateX(Math.PI / 2), WOOD_DARK, [x * 0.04, 0.016, 0.047]),
      lock([x * 0.05, 0.075, 0], [x * 0.1, 0.165, 0], 0.03, WOOD_DARK, WOOD),
    ]),
    part(new THREE.ConeGeometry(0.02, 0.055, 4).rotateX(Math.PI), PETAL_DEEP, [0, -0.028, 0.056]),
  ].map(g => g.applyMatrix4(place));
}

function torso(accent: number): THREE.BufferGeometry {
  const deep = new THREE.Color(accent).multiplyScalar(0.72).getHex(), pale = new THREE.Color(accent).lerp(new THREE.Color(0xffffff), 0.25).getHex();
  return mergeGeometries([
    part(new THREE.CylinderGeometry(0.168, 0.15, 0.36, 9), BLOUSE, [0, 0.18, 0], [0, 0, 0], [1, 1, 0.76]), part(new THREE.CylinderGeometry(0.085, 0.16, 0.12, 9), BLOUSE, [0, 0.41, 0], [0, 0, 0], [1, 1, 0.76]),
    part(new THREE.CylinderGeometry(0.172, 0.176, 0.11, 10), SLATE, [0, 0.07, 0], [0, 0, 0], [1, 1, 0.8]), part(new THREE.CylinderGeometry(0.178, 0.18, 0.022, 10), PETAL_DEEP, [0, 0.125, 0], [0, 0, 0], [1, 1, 0.8]),
    // The shawl round her shoulders, crossed in front.
    part(new THREE.CylinderGeometry(0.13, 0.272, 0.19, 14, 1, true), accent, [0, 0.415, 0.012], [0, 0, 0], [1, 1, 0.8]), part(new THREE.CylinderGeometry(0.272, 0.255, 0.055, 14, 1, true), deep, [0, 0.295, 0.012], [0, 0, 0], [1, 1, 0.8]), part(new THREE.CylinderGeometry(0.262, 0.2, 0.012, 14), deep, [0, 0.27, 0.012], [0, 0, 0], [1, 1, 0.8]),
    part(new THREE.BoxGeometry(0.105, 0.33, 0.03), accent, [-0.06, 0.3, -0.172], [0.13, 0.12, -0.42]), part(new THREE.BoxGeometry(0.105, 0.33, 0.03), pale, [0.06, 0.3, -0.182], [0.13, -0.12, 0.42]),
    // The hood, worn down: a soft roll behind the neck that ends in a point.
    part(new THREE.TorusGeometry(0.145, 0.052, 6, 14, Math.PI * 1.36).rotateX(Math.PI / 2).rotateY(Math.PI * 1.18), accent, [0, 0.505, 0.035], [0.16, 0, 0], [1.08, 1, 1]),
    part(new THREE.ConeGeometry(0.15, 0.26, 7).rotateX(Math.PI), deep, [0, 0.4, 0.215], [-0.3, 0, 0], [1, 1, 0.48]),
    ...flower([0.0, 0.41, -0.198], 0.05, [0, Math.PI, 0]),
    // At one hip the owl, and at the other a small lamp and a bundle of petals.
    ...owl([0.245, -0.03, 0.075], [-0.12, 1.15, 0.08]), rod([0.19, 0.07, 0.05], [0.24, 0.05, 0.075], 0.008, WOOD_DARK),
    rod([-0.2, 0.08, 0.03], [-0.255, -0.02, 0.04], 0.007, WOOD_DARK), part(new THREE.ConeGeometry(0.05, 0.045, 6), BRASS, [-0.257, -0.04, 0.04]), part(new THREE.CylinderGeometry(0.034, 0.034, 0.08, 6), 0xffe7a6, [-0.257, -0.1, 0.04]), part(new THREE.CylinderGeometry(0.044, 0.044, 0.018, 6), BRASS, [-0.257, -0.148, 0.04]),
  ]);
}

const thigh = () => mergeGeometries([part(new THREE.CylinderGeometry(0.085, 0.08, 0.3, 7), DEEP_SLATE, [0, -0.15, 0])]);
const shin = () => mergeGeometries([
  part(new THREE.CylinderGeometry(0.07, 0.055, 0.2, 7), DEEP_SLATE, [0, -0.09, 0]), part(new THREE.CylinderGeometry(0.07, 0.062, 0.15, 7), BOOT, [0, -0.2, 0]), part(ring(0.068, 0.014), CREAM, [0, -0.13, 0]),
  part(new THREE.BoxGeometry(0.1, 0.065, 0.195), BOOT, [0, -0.27, -0.04]), part(new THREE.BoxGeometry(0.106, 0.02, 0.21), 0x382a2a, [0, -0.311, -0.04]),
]);
const upper = (accent: number) => mergeGeometries([
  part(new THREE.IcosahedronGeometry(0.105, 1), accent, [0, -0.015, 0]), part(new THREE.CylinderGeometry(0.075, 0.115, 0.2, 8), BLOUSE, [0, -0.13, 0]),
]);
const lower = () => mergeGeometries([
  part(new THREE.CylinderGeometry(0.115, 0.062, 0.12, 8), BLOUSE, [0, -0.045, 0]), part(new THREE.CylinderGeometry(0.057, 0.054, 0.035, 8), PETAL_DEEP, [0, -0.115, 0]),
  part(new THREE.CylinderGeometry(0.04, 0.036, 0.13, 7), SKIN, [0, -0.17, 0]), part(new THREE.IcosahedronGeometry(0.053, 1), SKIN, [0, -LOWER, 0]),
]);

/** The shawl on her back: her own colour, with a border of petals and little bones, and a fringe. */
const shawl = (accent: number) => canvas(256, 256, c => {
  const S = 256, hem = (u: number) => 1 - Math.abs(u - 0.5) * 1.1;
  c.fillStyle = mix(accent); c.fillRect(0, 0, S, S);
  c.fillStyle = mix(accent, 0x2c1a3c, 0.3);
  for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(28 + (i % 3) * 100, 24 + Math.floor(i / 3) * 74, 6, 0, Math.PI * 2); c.fill(); }
  // The picture is stretched along the cloth, so the borders run straight across.
  c.fillStyle = mix(accent, 0x2c1a3c, 0.45); c.fillRect(0, S * 0.66, S, S * 0.2);
  c.fillStyle = mix(PETAL); c.fillRect(0, S * 0.645, S, 6); c.fillRect(0, S * 0.855, S, 6);
  for (let i = 0; i < 6; i++) {
    const x = S * (i + 0.5) / 6, y = S * 0.76;
    if (i % 2) { // a marigold
      for (let k = 0; k < 6; k++) { c.fillStyle = mix(PETAL); c.beginPath(); c.arc(x + Math.sin(k * 1.047) * 10, y + Math.cos(k * 1.047) * 9, 6.5, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = mix(PETAL_DEEP); c.beginPath(); c.arc(x, y, 5.5, 0, Math.PI * 2); c.fill();
    } else { // a small bone
      c.fillStyle = mix(BONE); c.fillRect(x - 11, y - 3, 22, 6);
      for (const [a, b] of [[-12, -4], [-12, 4], [12, -4], [12, 4]]) { c.beginPath(); c.arc(x + a, y + b, 5, 0, Math.PI * 2); c.fill(); }
    }
  }
  for (let i = 0; i < 26; i++) { c.fillStyle = i % 2 ? mix(CREAM) : mix(accent, 0x2c1a3c, 0.25); c.fillRect((i / 26) * S, S * 0.9, S / 26, S * 0.1 * hem(i / 26) + 26); }
});

/** Mora, who keeps the lamps lit for the old families, and listens to them. */
export const mora: Outfit = {
  head, torso, thigh, shin, upper, lower,
  cloth: {
    top: { x: 0, y: 0.44, z: 0.2 }, length: 0.66, loose: 0.7, paint: shawl, bend: t => 0.95 - 0.5 * t,
    strips: [{ across: (u, t) => (u - 0.5) * (0.56 + t * 0.1), hem: u => 1 - Math.abs(u - 0.5) * 0.95 }],
  },
  skirts: [
    { top: 0.03, length: 0.54, from: 0.165, to: 0.37, flat: 0.92, hem: r => 0.98 + 0.03 * Math.cos(r * Math.PI * 14), rows: () => [[0, SLATE], [0.6, SLATE], [0.86, SLATE], [0.86, PETAL_DEEP], [0.9, PETAL_DEEP], [0.9, DEEP_SLATE], [1, DEEP_SLATE]] },
    { top: 0.05, length: 0.42, from: 0.18, to: 0.375, flat: 0.92, hem: r => 0.93 + 0.1 * Math.cos(r * Math.PI * 8), rows: () => [[0, CREAM], [0.5, CREAM], [0.84, CREAM], [0.84, FOLD], [0.9, FOLD], [0.9, CREAM], [1, CREAM]] },
  ],
  braids: [{ at: [0, -0.1, 0.24], beads: 4, size: 0.058, color: HAIR, tip: () => HAIR_LIGHT, petals: true }],
};
