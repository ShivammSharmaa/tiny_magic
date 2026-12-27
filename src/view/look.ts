import * as THREE from 'three';
import type { Effect } from '../game/effects';
import type { World } from '../game/world';
import { shine } from './shine';

/** How high spells fly. */
export const UP = 1.1;
export type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
/** What is on screen for one spell. `update` moves it, and `t` runs from 0 to 1 over the spell's life. */
export interface Look { root: THREE.Group; update(e: Effect, t: number, w: World): void }

/** Magic is painted too: a bright middle, and a deeper colour round the edge that begins in a hard step. Flat shapes have no edge to turn away. */
const painted = (m: THREE.MeshBasicMaterial, flat: boolean) => {
  m.onBeforeCompile = shader => {
    shader.uniforms.turned = { value: flat ? 0 : 1 };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 side, spot;').replace('#include <project_vertex>', '#include <project_vertex>\nside = normalMatrix * normal; spot = mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 side, spot; uniform float turned;').replace('#include <opaque_fragment>', `
      float rim = turned * smoothstep( 0.3, 0.36, 1.0 - abs( dot( normalize( side + 1e-5 ), normalize( spot ) ) ) );
      outgoingLight = mix( outgoingLight, outgoingLight * mix( outgoingLight, vec3( 0.62, 0.76, 1.0 ), 0.3 ) * 0.86, rim );
      diffuseColor.a = mix( diffuseColor.a, min( 1.0, diffuseColor.a * 1.35 ), rim );
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'painted-magic';
  return m;
};
/** Both sides have one colour, so drawing them in a single pass looks the same as in two and costs half. Thin mist doesn't shine, or many layers of it would hide the fight. */
const glow = (color: number, opacity = 1, flat = false) =>
  painted(new THREE.MeshBasicMaterial({ color: shine(new THREE.Color(color), opacity > 0.5 ? 0.9 : 0), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), flat);
export function part(shape: THREE.BufferGeometry, color: number, opacity = 1, x = 0, y = 0, z = 0): Part {
  const m = new THREE.Mesh(shape, glow(color, opacity, /Ring|Circle|Plane/.test(shape.type)));
  m.position.set(x, y, z);
  return m;
}
export const solid = (shape: THREE.BufferGeometry, color: number, shine: number) =>
  new THREE.Mesh(shape, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: shine, flatShading: true }));
/** A sweep of air, fire or water: part of a ring, broad in the middle and pointed at both ends, like one stroke of a brush. */
export function swirl(radius: number, thick: number, sides: number, steps: number, arc: number, tall = 1.9): THREE.BufferGeometry {
  const shape = new THREE.TorusGeometry(radius, thick, sides, steps, arc), at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const t = (i % (steps + 1)) / steps, k = Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.7, x = Math.cos(t * arc) * radius, y = Math.sin(t * arc) * radius;
    at.setXYZ(i, x + (at.getX(i) - x) * k, y + (at.getY(i) - y) * k, at.getZ(i) * k * tall);
  }
  shape.computeVertexNormals();
  return shape;
}
/** A ring on the ground that shows how far an area spell reaches. */
export const circle = (radius: number, color: number) => part(new THREE.RingGeometry(radius - 0.14, radius, 48).rotateX(-Math.PI / 2), color, 0.75, 0, 0.08);
export const spread = (n: number) => Array.from({ length: n }, (_, i) => i);
/** Grows quickly at first, then settles. */
export const burst = (t: number) => 1 - (1 - Math.min(1, t)) ** 3;
/** How much things may bob and sway, from 0 to 1. The scene sets it to what the player has chosen. */
export const sway = { much: 1 };
export const fadeEnds = (t: number) => Math.min(1, t * 8, (1 - t) * 6);
