import * as THREE from 'three';
import { ahead, angleTo, distance } from '../../game/combat';
import { POUND_REACH, RING_DEGREES, RING_REACH, SWEEP_REACH, type Strike } from '../../game/weapons';
import { seenBy } from '../../game/duel';
import type { GameEvent, World } from '../../game/world';
import { ivory, oneBone, relative, spirit } from '../family';
import { burst, part, UP } from '../look';
import type { SpellView } from '../spell-view';
import { magicCircle } from './circle';
import { shade } from './held';
import { SOUL } from './lanterns';
import { makeMoon } from './moons';

const BEAM_LONG = 12, SWEEP_WIDE = (130 * Math.PI) / 180;
const WHITE = 0xfffaf0;
/** Shapes that many attacks use. They are made once and kept. */
const kept = <T extends THREE.BufferGeometry>(shape: T): T => { shape.userData.kept = true; return shape; };
const DART = kept(new THREE.OctahedronGeometry(0.13).scale(0.7, 0.7, 2.4)), DART_GLOW = kept(new THREE.OctahedronGeometry(0.24).scale(0.7, 0.7, 2.2));
const FLAME = kept(new THREE.IcosahedronGeometry(0.15, 1).scale(0.85, 1.35, 0.85)), FLAME_GLOW = kept(new THREE.IcosahedronGeometry(0.27, 1).scale(0.9, 1.25, 0.9));
const RAY = kept(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.5)), RING = kept(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2));
const HEAD = kept(new THREE.IcosahedronGeometry(0.17, 1)), TAIL = kept(new THREE.ConeGeometry(0.15, 0.5, 7).rotateX(Math.PI / 2).translate(0, 0, 0.27)), EYE = kept(new THREE.IcosahedronGeometry(0.034, 0));
/** A piece of a ring as wide as the bell is heard, open towards -z. */
const ARC = kept(new THREE.RingGeometry(0.9, 1, 30, 1, Math.PI / 2 - (RING_DEGREES * Math.PI) / 360, (RING_DEGREES * Math.PI) / 180).rotateX(-Math.PI / 2));
const ROOT = kept(new THREE.ConeGeometry(0.17, 1.5, 5).translate(0, 0.55, 0));

/** A crescent that lies flat and opens to -z. It is drawn from one end to the other, so it can be swept out. */
function crescent(inner: number): THREE.BufferGeometry {
  const steps = 28, spots: number[] = [], index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, a = (t - 0.5) * SWEEP_WIDE, thick = Math.sin(t * Math.PI) ** 0.7, from = SWEEP_REACH - (SWEEP_REACH - inner) * thick;
    spots.push(Math.sin(a) * from, 0, -Math.cos(a) * from, Math.sin(a) * SWEEP_REACH, 0, -Math.cos(a) * SWEEP_REACH);
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  shape.setAttribute('normal', new THREE.Float32BufferAttribute(spots.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); // without them it would be a kind of surface of its own
  shape.setIndex(index);
  return shape;
}

/** A stray soul: a round head with a tail behind it, and two eyes. */
function ghost(color: number, size: number) {
  const root = new THREE.Group(), head = part(HEAD, WHITE, 0.95), tail = part(TAIL, color, 0.6), glow = part(HEAD, color, 0.3);
  glow.scale.setScalar(1.9);
  root.add(head, tail, glow, part(EYE, 0x3a2c5c, 1, -0.06, 0.02, -0.15), part(EYE, 0x3a2c5c, 1, 0.06, 0.02, -0.15));
  root.scale.setScalar(size);
  return { root, tail };
}

interface Shown { root: THREE.Object3D; stage: number; /** Moves it each frame. */ update(s: Strike, dt: number): void; /** What it leaves behind when it is gone. */ last?(): void }
interface Fade { root: THREE.Object3D; age: number; life: number; update(t: number): void }

/** Draws everything that weapons send out. */
export class StrikeView {
  readonly root = new THREE.Group();
  private readonly shown = new Map<number, Shown>();
  private fades: Fade[] = [];

  /** `band` gives the colour of a wizard's seat. */
  constructor(private readonly dust: SpellView, private readonly band: (id: number) => number) {}

  draw(w: World, dt: number): void {
    for (const s of w.strikes) {
      if (s.age < 0) continue;
      let look = this.shown.get(s.id);
      if (!look) {
        this.shown.set(s.id, look = this.make(s, seenBy(w, s)));
        this.root.add(look.root);
      }
      look.root.position.set(s.x, look.root.position.y, s.z);
      look.root.rotation.y = -s.angle;
      look.update(s, dt);
      look.stage = s.stage;
    }
    for (const [id, look] of this.shown) {
      if (w.strikes.some(s => s.id === id)) continue;
      this.shown.delete(id);
      this.drop(look.root);
      look.last?.();
    }
    this.fades = this.fades.filter(f => {
      f.age += dt;
      if (f.age < f.life) { f.update(f.age / f.life); return true; }
      this.drop(f.root);
      return false;
    });
  }

  /** Sable's three orbs have all hit, and stand in a row for a moment. */
  react(events: GameEvent[], w: World): void {
    const g = w.golem;
    if (!g) return;
    for (const e of events) if (e.type === 'aligned') {
      const root = new THREE.Group(), rings = [0, 1, 2].map(i => part(RING, [0xd8c8ff, 0xffffff, 0x9fd0ff][i], 0.9, 0, 0.5 + i * 0.9));
      root.add(...rings);
      this.leave(root, g.x, 0, g.z, 0.9, t => rings.forEach((r, i) => { r.scale.setScalar(3.4 - burst(t) * (1.3 + i * 0.35)); r.material.opacity = 0.9 * (1 - t); r.rotation.y = t * 3 * (i % 2 ? 1 : -1); }));
      this.dust.scatter(g.x, 2, g.z, 60, { colors: [0xd8c8ff, 0xffffff], width: 3, speed: 3, size: 0.12, life: 0.9, pull: -0.6 });
    }
    for (const e of events) {
      const x = Number(e.x), z = Number(e.z);
      if (e.type === 'knell') this.spark(x, z, 0xffe3a0, 1.3, 1.2);
      if (e.type === 'kinship') { // the one who stepped in is seen for a moment longer, in front of the wizard, and then rests
        const p = w.players.find(q => q.id === e.who), ghost = new THREE.Mesh(relative(0), spirit()), ring = part(RING, 0xc9f2d8, 0.9, 0, 0.1), both = new THREE.Group(), at = p ?? { x, z }, way = p ? angleTo(p, g) : 0, before = ahead(at, way, 0.8);
        ghost.rotation.y = -way;
        both.add(ghost, ring);
        this.leave(both, before.x, 0, before.z, 0.9, t => { ghost.position.y = burst(t) * 0.9; ghost.scale.setScalar(1 + t * 0.15); ghost.material.opacity = 0.85 * (1 - t); ring.scale.setScalar(0.5 + burst(t) * 1.6); ring.material.opacity = 0.9 * (1 - t); });
        this.dust.scatter(before.x, 1.1, before.z, 40, { colors: [0xc9f2d8, 0xf2b93c], width: 1.2, speed: 2, size: 0.12, life: 1, pull: 0.8 });
      }
      if (e.type === 'bone') { // it turns over and over on its way to the boss
        const bone = new THREE.Mesh(oneBone(), ivory()), far = distance({ x, z }, g), way = angleTo({ x, z }, g), all = new THREE.Group();
        all.add(bone);
        all.rotation.y = -way;
        this.leave(all, x, 0, z, 0.38, t => { bone.position.set(0, 1.4 + Math.sin(t * Math.PI) * 1.2, -t * far); bone.rotation.x = -t * 14; });
      }
    }
  }

  private leave(root: THREE.Object3D, x: number, y: number, z: number, life: number, update: (t: number) => void) {
    root.position.set(x, y, z);
    this.root.add(root);
    this.fades.push({ root, age: 0, life, update });
    update(0);
  }
  private drop(root: THREE.Object3D) {
    root.removeFromParent();
    root.traverse(o => {
      const { geometry, material } = o as THREE.Mesh;
      if (geometry && !geometry.userData.kept) geometry.dispose();
      (material as THREE.Material | undefined)?.dispose();
    });
  }
  /** Sparks and a ring of light where something has hit. */
  private spark(x: number, z: number, color: number, size: number, y = UP) {
    const flash = part(HEAD, WHITE, 0.9), shell = part(HEAD, color, 0.6), both = new THREE.Group();
    both.add(flash, shell);
    this.leave(both, x, y, z, 0.24, t => { flash.scale.setScalar(size * (1 + t * 2)); shell.scale.setScalar(size * (1.5 + burst(t) * 3.5)); flash.material.opacity = 0.9 * (1 - t); shell.material.opacity = 0.5 * (1 - t); });
    this.dust.scatter(x, y, z, 12 * size, { colors: [color, color, WHITE], width: 0.4, speed: 5, size: 0.1, life: 0.4, pull: -4 });
  }
  private trail(s: Strike, y: number, color: number, rate: number, size = 0.12) {
    this.dust.scatter(s.x, y, s.z, rate, { colors: [color], width: 0.16, speed: 0.4, size, life: 0.35, pull: 0.3 });
  }

  private make(s: Strike, w: World): Shown {
    const color = shade(s.element), root = new THREE.Group(), blank = { root, stage: 0 };
    root.position.y = UP;
    switch (s.kind) {
      case 'bolt': case 'echo': {
        const echo = s.kind === 'echo', dart = part(DART, WHITE), glow = part(DART_GLOW, color, 0.55), seal = magicCircle(echo ? (['star', 'orrery', 'compass'] as const)[s.slot] : 'star', color, echo ? 0.36 : 0.5);
        root.add(dart, glow);
        if (echo) { // the circle itself comes along, down from where it hung
          root.add(seal);
          glow.scale.setScalar(1.3);
        } else { // the circle opens where the bolt leaves, and stays there
          const p = w.players.find(q => q.id === s.by) ?? s, at = ahead(p, s.angle, 1);
          const holder = new THREE.Group();
          holder.rotation.y = -s.angle;
          holder.add(seal);
          this.leave(holder, at.x, UP + 0.05, at.z, 0.42, t => { seal.scale.setScalar(0.3 + burst(t * 2.4) * 0.8); seal.rotation.z = t * 2.6; seal.material.opacity = Math.min(1, (1 - t) * 1.6); });
        }
        return { ...blank, update: (f, dt) => {
          root.position.y = UP + (echo ? Math.max(0, 1 - f.age * 5) * (0.5 + s.slot * 0.2) : 0);
          if (echo) { seal.rotation.z = f.age * 9; seal.scale.setScalar(0.8 + Math.min(1, f.age * 4) * 0.4); }
          this.trail(f, root.position.y, color, (echo ? 80 : 60) * dt);
        }, last: () => this.spark(root.position.x, root.position.z, color, echo ? 1.4 : 1) };
      }
      case 'beam': { // three circles one behind the other, each larger, and light through the middle
        const g = w.golem, long = g && distance(s, g) < BEAM_LONG ? distance(s, g) : BEAM_LONG;
        const seals = (['star', 'orrery', 'compass'] as const).map((name, i) => { const m = magicCircle(name, color, 0.5 + i * 0.24); m.position.z = -0.9 - i * 0.55; return m; });
        const core = part(RAY, WHITE), shell = part(RAY, color, 0.45), all = new THREE.Group();
        core.position.z = shell.position.z = -0.8;
        all.add(...seals, core, shell);
        all.rotation.y = -s.angle;
        this.leave(all, s.x, UP + 0.05, s.z, 0.6, t => {
          seals.forEach((m, i) => { m.scale.setScalar(0.4 + burst(t * 4 - i * 0.25) * 0.7); m.rotation.z = (i % 2 ? -1 : 1) * t * 3.4; m.material.opacity = Math.min(1, (1 - t) * 2); });
          const wide = Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI);
          core.scale.set(0.07 * wide + 0.001, 0.07 * wide + 0.001, long - 0.6);
          shell.scale.set(0.2 * wide + 0.001, 0.2 * wide + 0.001, long - 0.6);
          shell.material.opacity = 0.5 * (1 - t);
        });
        const end = ahead(s, s.angle, long);
        this.dust.scatter(end.x, UP, end.z, 46, { colors: [color, WHITE], width: 0.8, speed: 6, size: 0.14, life: 0.5, pull: -3 });
        return { ...blank, update: () => {} };
      }
      case 'moon': {
        const moon = makeMoon(s.element, this.band(s.by));
        root.add(moon.root);
        moon.halo.scale.setScalar(1.5);
        return { root, stage: 0, update: (f, dt) => {
          root.position.y = 1.05 + Math.min(1, f.age * 6) * 0.1;
          moon.root.rotation.set(-0.5, f.age * 13, 0);
          if (f.stage && !root.userData.hit) {
            root.userData.hit = true;
            if (w.golem && f.seeks) this.spark(f.x, f.z, color, 1.2);
          }
          moon.halo.material.opacity = f.stage ? 0.2 : 0.42;
          this.trail(f, root.position.y, color, (f.stage ? 34 : 90) * dt, 0.14);
        } };
      }
      case 'sweep': {
        const outer = part(crescent(2.05), color, 0.75), inner = part(crescent(2.9), WHITE, 0.95), side = s.slot % 2 ? -1 : 1, both = new THREE.Group();
        inner.position.y = 0.02;
        both.add(outer, inner);
        both.rotation.set(0, -s.angle, 0);
        both.scale.x = -side; // from one side, and the next from the other
        const wrap = new THREE.Group();
        wrap.add(both);
        this.leave(wrap, s.x, UP - 0.1, s.z, 0.42, t => {
          const p = w.players.find(q => q.id === s.by);
          if (p) wrap.position.set(p.x, UP - 0.1, p.z);
          for (const m of [outer, inner]) {
            const all = m.geometry.index!.count, head = Math.min(1, t * 2.8), tail = Math.max(0, (t - 0.3) * 1.45);
            m.geometry.setDrawRange(Math.floor((all / 6) * tail) * 6, Math.ceil((all / 6) * Math.max(0, head - tail)) * 6);
          }
          outer.material.opacity = 0.75 * (1 - t);
          inner.material.opacity = Math.min(1, (1 - t) * 1.6);
        });
        for (let i = 0; i < 5; i++) {
          const a = s.angle + (i / 4 - 0.5) * SWEEP_WIDE * 0.9, at = ahead(s, a, SWEEP_REACH * 0.85);
          this.dust.scatter(at.x, UP, at.z, 4, { colors: [0x9bdc5c, color, 0x6fb547], width: 0.7, speed: 2, size: 0.13, life: 0.7, pull: -1.6, vx: Math.sin(a) * 2, vz: -Math.cos(a) * 2 });
        }
        return { ...blank, update: () => {} };
      }
      case 'pound': return { ...blank, update: f => {
        if (!f.stage || root.userData.hit) return;
        root.userData.hit = true;
        const at = f, wave = part(RING, color, 0.95), front = part(RING, WHITE, 0.8), all = new THREE.Group();
        const roots = Array.from({ length: 13 }, (_, i) => {
          const a = (i / 13) * Math.PI * 2 + (i % 3) * 0.12, far = 1.5 + (i % 4) * 0.95, m = new THREE.Mesh(ROOT, new THREE.MeshLambertMaterial({ color: i % 2 ? 0x7a5236 : 0x8a6340, emissive: color, emissiveIntensity: 0.22, flatShading: true }));
          m.position.set(Math.sin(a) * far, 0, Math.cos(a) * far);
          m.rotation.set(Math.cos(a) * 0.55, i, -Math.sin(a) * 0.55);
          return { m, far, size: 0.65 + (i % 3) * 0.25 };
        });
        wave.position.y = 0.09;
        front.position.y = 0.11;
        all.add(wave, front, ...roots.map(r => r.m));
        this.leave(all, at.x, 0, at.z, 0.85, t => {
          wave.scale.setScalar(0.4 + burst(t * 1.7) * (POUND_REACH - 0.4));
          front.scale.setScalar(0.3 + burst(t * 1.5) * (POUND_REACH - 1));
          wave.material.opacity = 0.95 * (1 - t);
          front.material.opacity = 0.7 * Math.max(0, 1 - t * 1.6);
          for (const r of roots) r.m.scale.setScalar(Math.max(0.001, r.size * burst(t * 7 - r.far * 0.35) * Math.min(1, (1 - t) * 3.2)));
        });
        this.dust.scatter(at.x, 0.3, at.z, 70, { colors: [0xc9ab8d, 0x9bdc5c, color], width: 4.5, speed: 4, size: 0.18, life: 0.8, pull: -4 });
      } };
      case 'ring': case 'toll': { // sound running out over the ground, in one wave or three
        const toll = s.kind === 'toll', waves = (toll ? [0, 0.16, 0.32] : [0, 0.2]).map((late, i) => ({ late, m: part(ARC, i % 2 ? WHITE : color, 0.9, 0, i * 0.03) })), all = new THREE.Group();
        all.add(...waves.map(v => v.m));
        all.rotation.y = -s.angle;
        this.leave(all, s.x, toll ? 0.5 : UP - 0.25, s.z, toll ? 0.75 : 0.42, t => {
          for (const { late, m } of waves) {
            const k = Math.max(0, (t - late) / (1 - late));
            m.scale.setScalar(0.4 + burst(k * 1.2) * (RING_REACH - 0.2));
            m.material.opacity = k ? (toll ? 0.95 : 0.7) * (1 - k) : 0;
          }
        });
        if (toll) { const at = ahead(s, s.angle, 1); this.dust.scatter(at.x, 1.1, at.z, 34, { colors: [color, 0xf2b93c], width: 1, speed: 3, size: 0.12, life: 0.7, pull: -0.8 }); }
        return { ...blank, update: () => {} };
      }
      case 'flame': {
        const fire = part(FLAME, WHITE), glow = part(FLAME_GLOW, color, 0.5), soul = ghost(SOUL, 0.8);
        soul.root.visible = false;
        root.add(fire, glow, soul.root);
        return { ...blank, update: (f, dt) => {
          const back = f.stage > 0;
          if (back && !soul.root.visible) this.spark(f.x, f.z, color, 1);
          fire.visible = glow.visible = !back;
          soul.root.visible = back;
          root.position.y = UP + 0.1 + Math.sin(f.age * 7 + f.slot * 2) * 0.14;
          glow.scale.setScalar(1 + Math.sin(f.age * 38) * 0.14);
          soul.tail.rotation.y = Math.sin(f.age * 15) * 0.4;
          this.trail(f, root.position.y, back ? SOUL : color, (back ? 40 : 70) * dt, back ? 0.1 : 0.15);
        } };
      }
      case 'spirit': {
        const soul = ghost(color, 1.45);
        root.add(soul.root);
        return { ...blank, update: (f, dt) => {
          root.position.y = UP + 0.3 + Math.sin(f.age * 8 + f.slot * 2.1) * 0.25;
          soul.root.rotation.z = Math.sin(f.age * 9 + f.slot) * 0.3;
          soul.tail.rotation.y = Math.sin(f.age * 13 + f.slot) * 0.5;
          this.trail(f, root.position.y, color, 90 * dt, 0.16);
        }, last: () => this.spark(root.position.x, root.position.z, color, 1.8) };
      }
    }
  }
}
