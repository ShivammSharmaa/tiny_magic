import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Player } from '../../game/world';
import { STEPS } from '../../game/weapons';
import { part, ring, rod } from '../figure';
import { mesh } from '../models';
import type { Point } from '../motion';
import { SpellGlow, SpellLights, light, shade, swell, vertexPaint, type HeldWeapon, type Stance } from './held';

const BRONZE = 0xc58d47, DEEP = 0x8c5d33, PALE = 0xe6b970, WOOD = 0x6d4936;
/** The side of the bell from its shoulder to its lip, as a distance from the middle and a height. */
const SIDE: [number, number][] = [[0.012, 0], [0.06, -0.012], [0.082, -0.05], [0.092, -0.12], [0.112, -0.18], [0.15, -0.225], [0.156, -0.245]];

/** Mora's hand bell. Three small lights hang round its lip, one for each element, and light up as the toll comes near. */
export class Bell implements HeldWeapon {
  readonly root = new THREE.Group();
  readonly glow = new SpellGlow();
  private readonly bell = new THREE.Group();
  private readonly ribbon: THREE.Mesh;
  private readonly lights = [0, 1, 2].map(() => {
    const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.03).scale(0.8, 1.4, 0.8), light(0xffffff)), halo = new THREE.Mesh(new THREE.OctahedronGeometry(0.052).scale(0.8, 1.4, 0.8), light(0xffffff, 0.3));
    drop.add(halo);
    return { drop, halo };
  });
  private readonly spells = new SpellLights();

  constructor(band: number) {
    const paint = vertexPaint(), body = new THREE.LatheGeometry(SIDE.map(([r, y]) => new THREE.Vector2(r, y)), 12);
    const inside = new THREE.LatheGeometry(SIDE.slice().reverse().map(([r, y]) => new THREE.Vector2(r * 0.93, y - 0.004)), 12);
    this.bell.add(mesh(mergeGeometries([
      part(body, BRONZE), part(inside, DEEP), part(ring(0.154, 0.013), PALE, [0, -0.24, 0]), part(ring(0.097, 0.008), PALE, [0, -0.125, 0]),
      rod([0, -0.005, 0], [0, 0.17, 0], 0.024, WOOD, 0.03), part(new THREE.IcosahedronGeometry(0.036, 1), PALE, [0, 0.185, 0]), part(ring(0.03, 0.01), PALE, [0, 0.012, 0]),
      rod([0, -0.06, 0], [0, -0.23, 0], 0.01, DEEP), part(new THREE.IcosahedronGeometry(0.036, 0), PALE, [0, -0.245, 0]), // its tongue
    ]), paint));
    this.ribbon = mesh(mergeGeometries([part(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 7), band), part(new THREE.BoxGeometry(0.03, 0.2, 0.008), band, [0.035, -0.1, 0.03], [0.1, 0, 0.16]), part(new THREE.BoxGeometry(0.026, 0.15, 0.008), band, [-0.03, -0.08, 0.035], [0.16, 0, -0.12])]), paint, 0, 0.06, 0);
    this.bell.add(this.ribbon, ...this.lights.map(l => l.drop), this.glow.lamp);
    this.root.add(this.bell, ...this.spells.balls.map(b => b.ball));
  }

  draw(p: Player, s: Stance): { left: Point; right: Point } {
    const { cast, clock, wave, run, fallen } = s, { bell } = this, t = s.strike, ringing = t < 1, toll = ringing && s.kind === 'toll', much = swell(t);
    // Held out in front at the side, mouth down. A ring is a flick of the wrist, and a toll a wide swing from above.
    const swing = ringing ? Math.sin(t * Math.PI * (toll ? 2 : 3)) * (1 - t * 0.5) : Math.sin(clock * 2.1) * 0.05 + wave * 0.12 * run, lift = toll ? much * 0.34 : much * 0.12;
    bell.position.set(0.36 - much * 0.12, 0.2 + lift + cast * 0.2 + wave * 0.02 * run - fallen * 0.1, -0.28 - much * 0.14 - cast * 0.12);
    bell.rotation.set(-0.12 - swing * (toll ? 1 : 0.7) - cast * 0.4, 0, swing * 0.35 - fallen * 0.8);
    bell.scale.setScalar(toll ? 1 + much * 0.22 : 1);
    this.ribbon.rotation.set(s.ahead * 0.35 + Math.sin(clock * 2.4) * 0.06, 0, -s.right * 0.35);
    const due = p.weapon.count >= STEPS - 1 && p.weapon.until > s.time;
    this.lights.forEach(({ drop, halo }, i) => {
      const a = clock * 0.9 + (i * Math.PI * 2) / 3, filled = due || (i < p.weapon.count && p.weapon.until > s.time), color = shade(s.elements[i]);
      drop.position.set(Math.sin(a) * 0.2, -0.24 + Math.sin(clock * 2 + i * 2) * 0.015, Math.cos(a) * 0.2);
      drop.scale.setScalar(p.weapon.turn === i ? 1.15 : 0.85);
      drop.material.color.setHex(color);
      halo.material.color.setHex(color);
      halo.scale.setScalar(filled ? 1.7 + Math.sin(clock * 9) * 0.15 : 1);
      halo.material.opacity = filled ? 0.5 : 0.2;
    });
    const right = new THREE.Vector3(0, 0.1, 0).applyQuaternion(bell.quaternion).add(bell.position);
    const left = { x: -0.32 + cast * 0.04, y: 0.02 + run * 0.08 + cast * 0.34 + s.breath * 0.006 + fallen * 0.4 + much * 0.05, z: -0.12 + wave * 0.22 * run - cast * 0.28 };
    this.spells.draw(p, clock, [{ x: left.x, y: left.y + 0.2, z: left.z - 0.06 }, { x: left.x - 0.12, y: left.y + 0.44, z: left.z }]);
    this.glow.lamp.position.set(-0.3, 0.3, 0);
    this.glow.draw(p);
    return { left, right };
  }
}
