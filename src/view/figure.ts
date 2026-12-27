import * as THREE from 'three';
import type { CharacterId } from '../spells';
import type { Point } from './motion';

/** What a wizard is made of. Every character has the same joints and moves the same way, and only the pieces differ. */
export interface Outfit {
  /** Shapes for each part of the body, measured from the joint they hang on. `accent` is the wizard's own colour. */
  head(accent: number): THREE.BufferGeometry;
  torso(accent: number): THREE.BufferGeometry;
  thigh(accent: number): THREE.BufferGeometry;
  shin(accent: number): THREE.BufferGeometry;
  /** The upper arm, and the lower arm with its hand. */
  upper(accent: number): THREE.BufferGeometry;
  lower(accent: number): THREE.BufferGeometry;
  /** A cape, or long hair, that streams behind. */
  cloth?: Cloth;
  /** Layers of a skirt, a robe or a coat below the belt. The legs push them out of the way. */
  skirts?: Skirt[];
  /** Strings of beads or hair that swing. They hang from the head. */
  braids: Braid[];
}
export interface Cloth {
  top: Point; length: number;
  /** Strips side by side. `u` runs from the left edge of a strip to its right, and `t` from the top to the bottom. */
  strips: { across(u: number, t: number): number; /** Its length there, as a share. */ hem(u: number): number }[];
  /** How easily the wind lifts it. A light cape is 1. */
  loose?: number;
  /** How far it wraps around the back. */
  bend(t: number): number;
  paint(accent: number): THREE.CanvasTexture;
  /** A brooch or a point of metal that holds it. */
  clasp?(accent: number): THREE.BufferGeometry;
}
export interface Skirt {
  /** Its height above the hips, and how far it hangs. */
  top: number; length: number;
  /** Its width at the belt and at the hem, and how flat it is from front to back. */
  from: number; to: number; flat: number;
  /** How wide it is open in front, in radians. */
  open?: number;
  /** How long it is at a place round the hem, as a share. 0 is at the back and 0.5 in front. */
  hem?(round: number): number;
  /** Its colours from the top to the hem. The same place twice gives a sharp edge. */
  rows(accent: number): [at: number, color: number][];
  /** Speckles of another colour. */
  fleck?: number;
}
export interface Braid { at: Three; beads: number; size: number; color: number; tip(accent: number): number; /** Two beads to a piece, with petals tied between them. */ petals?: boolean }
export type Outfits = Record<CharacterId, Outfit>;

export const CLOTH = { cream: 0xfff0d2, fold: 0xe4cfac, brown: 0x74503f, dark: 0x40313a, bronze: 0xd99c58, slate: 0x4d5674, hair: 0x6d4a3d, eye: 0xf09038 };
/** Lengths of the arm, above and below the elbow. */
export const UPPER = 0.25, LOWER = 0.25;
export type Three = [number, number, number];

/** One small coloured shape. Many are joined into one piece, so a whole wizard takes only a few draws. */
export function part(shape: THREE.BufferGeometry, color: number, at: Three = [0, 0, 0], turn: Three = [0, 0, 0], size: Three = [1, 1, 1], tip?: number): THREE.BufferGeometry {
  const g = shape.index ? shape.toNonIndexed() : shape, spots = g.attributes.position, paint = new Float32Array(spots.count * 3);
  g.deleteAttribute('uv');
  g.computeBoundingBox();
  const top = g.boundingBox!.max.y - 1e-4, base = new THREE.Color(color), end = new THREE.Color(tip ?? color);
  for (let i = 0; i < spots.count; i++) (spots.getY(i) > top ? end : base).toArray(paint, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(paint, 3));
  return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
}

const UP = new THREE.Vector3(0, 1, 0);
/** A pointed lock of hair from one place to another. */
export function lock(from: Three, to: Three, width: number, tip: number = CLOTH.hair, root: number = CLOTH.hair): THREE.BufferGeometry {
  const way = new THREE.Vector3(...to).sub(new THREE.Vector3(...from)), long = way.length();
  const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way.normalize()));
  return part(new THREE.ConeGeometry(width, long, 5).translate(0, long / 2, 0), root, from, [turn.x, turn.y, turn.z], [1, 1, 1], tip);
}
/** A flat bronze diamond with a coloured stone. */
export const diamond = (accent: number, size: number, at: Three, side = -1) => [
  part(new THREE.OctahedronGeometry(size), CLOTH.bronze, at, [0, 0, 0], [0.72, 1.15, 0.3]),
  part(new THREE.OctahedronGeometry(size * 0.55), accent, [at[0], at[1], at[2] + side * size * 0.2], [0, 0, 0], [0.72, 1.15, 0.3]),
];
export const ring = (radius: number, thick: number) => new THREE.TorusGeometry(radius, thick, 4, 12).rotateX(Math.PI / 2);
/** A straight stick between two places, thinner at its end if you like. */
export function rod(from: Three, to: Three, thick: number, color: number, end = thick, tip?: number): THREE.BufferGeometry {
  const way = new THREE.Vector3(...to).sub(new THREE.Vector3(...from)), long = way.length();
  const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way.normalize()));
  return part(new THREE.CylinderGeometry(end, thick, long, 5).translate(0, long / 2, 0), color, from, [turn.x, turn.y, turn.z], [1, 1, 1], tip);
}
/** A flat patch of colour on the skin of the head, in the direction given. */
export function blush(toward: Three, size: number, color: number, tall = 1): THREE.BufferGeometry {
  const out = new THREE.Vector3(...toward).normalize(), turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), out)), at = out.multiplyScalar(0.18);
  return part(new THREE.IcosahedronGeometry(size, 1), color, [at.x, at.y, at.z], [turn.x, turn.y, turn.z], [1, tall, 0.16]);
}
/** An eye that looks ahead: a dark shape, the colour in it, and a spark of light. */
export const eye = (side: number, color: number, lash = 0x33222a) => [
  part(new THREE.BoxGeometry(0.044, 0.064, 0.02), lash, [side * 0.07, -0.022, -0.17], [0, side * -0.35, 0]),
  part(new THREE.BoxGeometry(0.031, 0.036, 0.02), color, [side * 0.07, -0.032, -0.174], [0, side * -0.35, 0]),
  part(new THREE.BoxGeometry(0.012, 0.014, 0.02), 0xffffff, [side * 0.07 + 0.009, -0.012, -0.176], [0, side * -0.35, 0]),
];
/** A picture to paint cloth with, `wide` by `high` dots. */
export function canvas(wide: number, high: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const sheet = document.createElement('canvas');
  Object.assign(sheet, { width: wide, height: high });
  draw(sheet.getContext('2d')!);
  const cloth = new THREE.CanvasTexture(sheet);
  cloth.colorSpace = THREE.SRGBColorSpace;
  cloth.anisotropy = 4;
  return cloth;
}
/** A colour for a canvas, mixed with another if you like. */
export const mix = (a: number, b = a, k = 0) => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
