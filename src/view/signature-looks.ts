import * as THREE from 'three';
import { RUNE_SHAPES } from '../casting/rune';
import { angleTo, distance } from '../game/combat';
import { WALL_WIDTH, type Effect } from '../game/effects';
import { BEAM_FAST, BEAM_FIRST, BEAM_RANGE, BEAM_TURN, BOLT_GAP, CUT_GAP, DOOM_SECONDS, ECLIPSE_RADIUS, FOREST_RADIUS, LANTERN_RANGE, LIT_RADIUS, ANCESTOR_EVERY, MINE_ARMS, MINE_FEELS, RUNESTORM_RADIUS, SHOT_EVERY, STILL_RADIUS, TETHER_FAR, TETHER_RANGE, WALKERS, WALK_GAP, WALK_SECONDS } from '../game/signatures';
import type { RuneId, SignatureId } from '../spells';
import { boneWall, ivory, relative, spirit, walker } from './family';
import { burst, circle, fadeEnds, part, solid, spread, sway, swirl, UP, type Look } from './look';
import { colorOf } from './spell-colors';

const BRASS = 0xc98f4e, DARK = 0x4a3a44, CREAM = 0xfff0d2;

/** A straight stick between two places. */
function stick(from: [number, number, number], to: [number, number, number], thick: number, end = thick): THREE.BufferGeometry {
  const a = new THREE.Vector3(...from), way = new THREE.Vector3(...to).sub(a), long = way.length();
  return new THREE.CylinderGeometry(end, thick, long, 5).translate(0, long / 2, 0)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())).translate(a.x, a.y, a.z);
}
/** A rune from the spell book drawn in light, standing up. */
function rune(id: RuneId, size: number, thick: number): THREE.BufferGeometry {
  const points = RUNE_SHAPES[id], xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = size / Math.max(x1 - x0, y1 - y0);
  const line = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3((x - (x0 + x1) / 2) * k, -(y - (y0 + y1) / 2) * k, 0)), false, 'catmullrom', 0);
  return new THREE.TubeGeometry(line, Math.min(90, points.length * 4), thick, 4);
}
/** A jagged line of light from high up to the ground. */
function bolt(high: number, seed: number, thick: number): THREE.BufferGeometry {
  const at = spread(9).map(i => new THREE.Vector3(i % 8 ? Math.sin(i * 12.9 + seed) * 0.6 : 0, high * (1 - i / 8), i % 8 ? Math.cos(i * 7.7 + seed) * 0.6 : 0));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at, false, 'catmullrom', 0), 32, thick, 4);
}
/** Seconds of light left after something flashed `since` seconds ago, from 1 to 0. */
const flash = (since: number, length = 0.18) => (since < 0 ? 0 : Math.max(0, 1 - since / length));

/** Builds the look of a character's own spell, centred on its position and facing -z. */
export function signatureLook(kind: SignatureId, e: Effect): Look {
  const root = new THREE.Group(), color = colorOf(kind);
  const add = <T extends THREE.Object3D>(o: T) => { root.add(o); return o; };
  switch (kind) {
    case 'dash': { // ribbons left hanging behind, and one crescent cut in front
      const ribbons = spread(4).map(i => add(part(new THREE.ConeGeometry(0.16 - i * 0.02, 3.2 - i * 0.4, 3).rotateX(Math.PI / 2).translate(0, 0, 1.7), i % 2 ? CREAM : color, 0.7, (i - 1.5) * 0.24, 0.5 + i * 0.38)));
      const cut = add(part(swirl(1.3, 0.07, 4, 24, Math.PI * 0.9).rotateX(Math.PI / 2).rotateY(Math.PI * 0.05), CREAM, 0.9, 0, 1.05));
      return { root, update(f, t) {
        ribbons.forEach((r, i) => { r.scale.z = 0.3 + burst(t * 4) * (1 - t * 0.6); r.material.opacity = (0.75 - i * 0.08) * (1 - t); });
        cut.rotation.y = 1.2 - burst(t * 2.5) * 2.4;
        cut.material.opacity = 0.9 * (1 - t) * (f.twist ? 1 : 0.75);
      } };
    }
    case 'volley': {
      const blade = add(part(new THREE.OctahedronGeometry(1).scale(0.17, 0.06, 1.05), CREAM, 1, 0, UP)), halo = add(part(new THREE.OctahedronGeometry(1).scale(0.36, 0.13, 1.35), color, 0.5, 0, UP));
      const guard = add(part(new THREE.BoxGeometry(0.62, 0.07, 0.1), color, 0.95, 0, UP, 0.6));
      return { root, update(f, t) {
        const bright = Math.min(1, (1 - t) * 8);
        for (const p of [blade, halo, guard]) p.rotation.z = f.age * 9;
        blade.material.opacity = bright; halo.material.opacity = 0.5 * bright; guard.material.opacity = 0.9 * bright;
      } };
    }
    case 'parry': { // a turning rune held up in front, which shrinks as its time runs out
      const g = add(new THREE.Group()), rim = part(new THREE.TorusGeometry(0.85, 0.05, 5, 32), color, 0.95), pane = part(new THREE.CircleGeometry(0.85, 32), color, 0.16), sign = part(rune('loop', 1.05, 0.045), CREAM, 1);
      const left = part(new THREE.TorusGeometry(1.02, 0.025, 4, 32), CREAM, 0.8);
      g.position.set(0, 1.1, -0.95);
      g.add(rim, pane, sign, left);
      return { root, update(f, t) {
        g.scale.setScalar(0.4 + burst(t * 8) * 0.6);
        left.scale.setScalar(1.5 - t * 0.5);
        left.material.opacity = 0.8 * (1 - t);
        rim.rotation.z = f.age * 3;
        for (const p of [rim, sign]) p.material.opacity = Math.min(1, (1 - t) * 6);
        pane.material.opacity = 0.18 * Math.min(1, (1 - t) * 6);
      } };
    }
    case 'runestorm': {
      const ids: RuneId[] = ['slash', 'blades', 'loop', 'infinity', 'star', 'zigzag', 'triangle', 'spiral'];
      const runes = ids.map((id, i) => add(part(rune(id, 0.95, 0.045), i % 2 ? CREAM : color, 1)));
      const cuts = spread(3).map(i => add(part(swirl(RUNESTORM_RADIUS * (0.4 + i * 0.2), 0.09, 4, 36, Math.PI * 0.8).rotateX(Math.PI / 2), i % 2 ? color : CREAM, 0.8, 0, 0.7 + i * 0.5)));
      const edge = add(circle(RUNESTORM_RADIUS, color)), wave = add(part(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), 0xff7a3d, 0, 0, 0.2));
      return { root, update(f, t) {
        const since = f.age - f.stage * CUT_GAP, beat = flash(since, CUT_GAP), out = Math.min(1, t * 6, (1 - t) * 8);
        runes.forEach((r, i) => {
          const a = f.age * 5 + (i / runes.length) * Math.PI * 2, far = 1.5 + burst(t * 3) * 1.6 + beat * 0.7;
          r.position.set(Math.sin(a) * far, 1.2 + Math.sin(f.age * 6 + i) * 0.35, Math.cos(a) * far);
          r.rotation.y = a;
          r.material.opacity = out;
        });
        cuts.forEach((c, i) => { c.rotation.y = -f.age * (11 - i * 2) + i * 2; c.material.opacity = (0.25 + beat * 0.7) * out; });
        edge.material.opacity = 0.6 * out;
        const end = f.twist ? Math.max(0, f.age - 8 * CUT_GAP) * 14 : 0;
        wave.scale.setScalar(0.1 + burst(end) * RUNESTORM_RADIUS);
        wave.material.opacity = end ? 0.95 * (1 - Math.min(1, end)) : 0;
      } };
    }
    case 'stillness': { // a clock on the ground whose hands hardly move
      const face = add(part(new THREE.CircleGeometry(STILL_RADIUS, 48).rotateX(-Math.PI / 2), color, 0.2, 0, 0.05)), rim = add(circle(STILL_RADIUS, color));
      const ticks = spread(12).map(i => {
        const a = (i / 12) * Math.PI * 2, m = add(part(new THREE.BoxGeometry(i % 3 ? 0.08 : 0.16, 0.02, i % 3 ? 0.4 : 0.75), CREAM, 0.85, Math.sin(a) * (STILL_RADIUS - 0.6), 0.09, -Math.cos(a) * (STILL_RADIUS - 0.6)));
        m.rotation.y = -a;
        return m;
      });
      const hands = [[3.3, 0.1], [2.1, 0.17]].map(([long, wide]) => add(part(new THREE.BoxGeometry(wide, 0.03, long).translate(0, 0, -long / 2), CREAM, 0.95, 0, 0.12)));
      const dome = add(part(new THREE.SphereGeometry(STILL_RADIUS, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), color, 0.08));
      const motes = spread(18).map(i => add(part(new THREE.OctahedronGeometry(0.07), CREAM, 0.9, Math.sin(i * 2.4) * STILL_RADIUS * 0.85 * ((i * 0.618) % 1), 0.5 + ((i * 0.37) % 1) * 2.4, Math.cos(i * 2.4) * STILL_RADIUS * 0.85 * ((i * 0.618) % 1))));
      return { root, update(f, t) {
        const open = burst(t * 9), seen = fadeEnds(t), tick = Math.floor(f.age / 1.2) + Math.min(1, ((f.age / 1.2) % 1) * 9);
        root.scale.multiplyScalar(open);
        hands[0].rotation.y = -tick * (Math.PI / 6); hands[1].rotation.y = -1 - tick * 0.05;
        for (const m of [...ticks, ...hands, ...motes]) m.material.opacity = 0.9 * seen;
        face.material.opacity = 0.2 * seen; rim.material.opacity = 0.85 * seen; dome.material.opacity = 0.09 * seen;
        motes.forEach((m, i) => { m.position.y += Math.sin(f.age * 0.7 + i) * 0.0009; });
      } };
    }
    case 'doom': { // an hourglass over the boss, and a ring that closes in on it
      const glass = add(new THREE.Group()), tip = () => new THREE.ConeGeometry(0.62, 0.9, 5);
      const top = part(tip().rotateX(Math.PI).translate(0, 0.45, 0), color, 0.8), low = part(tip().translate(0, -0.45, 0), color, 0.8), sign = [-1, 1].map(s => part(new THREE.CylinderGeometry(0.72, 0.72, 0.09, 6), CREAM, 1, 0, s * 0.95));
      const ring = add(part(new THREE.RingGeometry(0.93, 1, 40).rotateX(-Math.PI / 2), color, 0.9, 0, 0.12)), blast = add(part(new THREE.IcosahedronGeometry(1, 2), color, 0, 0, 1.6));
      glass.position.y = 5;
      glass.add(top, low, ...sign);
      for (const p of [top, low, ...sign]) { p.material.depthTest = false; p.renderOrder = 5; } // it can be seen through the boss
      return { root, update(f, t) {
        const run = Math.min(1, f.age / DOOM_SECONDS), hot = 1 + (run > 0.75 ? Math.sin(f.age * 22) * 0.12 : 0), after = f.stage ? (f.age - DOOM_SECONDS) / Math.max(0.1, f.life - DOOM_SECONDS) : 0;
        root.scale.setScalar(1);
        root.rotation.y = 0;
        glass.rotation.y = f.age * 1.6;
        glass.position.y = 5 - after * 3.2;
        glass.scale.setScalar(burst(t * 12) * hot * (1 - after));
        top.scale.set(1 - run * 0.85, 1 - run * 0.85, 1 - run * 0.85); low.scale.setScalar(0.15 + run * 0.85); // it runs through
        ring.scale.setScalar(f.stage ? 1 + burst(after) * 4 : 3.4 - run * 2.4);
        ring.material.opacity = 0.9 * (1 - after);
        blast.scale.setScalar(0.1 + burst(after * 1.5) * 2.6);
        blast.material.opacity = f.stage ? 0.6 * (1 - after) : 0;
      } };
    }
    case 'rewind': { // a pale shape stays where you were, while its clock runs backwards
      const ghost = add(new THREE.Group()), shapes = [part(new THREE.ConeGeometry(0.42, 1.25, 8).translate(0, 0.62, 0), color, 0.5), part(new THREE.IcosahedronGeometry(0.23, 1).translate(0, 1.42, 0), CREAM, 0.6)];
      ghost.add(...shapes);
      const rings = [0.75, 1.1, 1.45].map((r, i) => add(part(swirl(r, 0.03, 4, 30, Math.PI * 1.6).rotateX(Math.PI / 2), i % 2 ? CREAM : color, 0.9, 0, 0.2 + i * 0.6)));
      return { root, update(f, t) {
        ghost.scale.set(1 - t * 0.5, 1 + t * 0.8, 1 - t * 0.5);
        for (const s of shapes) s.material.opacity = 0.55 * (1 - t);
        rings.forEach((r, i) => { r.rotation.y = f.age * (9 + i * 4); r.scale.setScalar(1.3 - t * 1.1); r.material.opacity = 0.9 * (1 - t); });
      } };
    }
    case 'eclipse': {
      const shade = add(part(new THREE.CircleGeometry(ECLIPSE_RADIUS, 48).rotateX(-Math.PI / 2), 0x0d0620, 0.6, 0, 0.05)), rim = add(circle(ECLIPSE_RADIUS, color));
      const moon = add(new THREE.Group()), black = part(new THREE.CircleGeometry(1.7, 40), 0x0b0518, 1), corona = part(new THREE.RingGeometry(1.68, 1.95, 48), CREAM, 1), halo = part(new THREE.RingGeometry(1.9, 3, 48), color, 0.35);
      const rays = spread(12).map(i => part(new THREE.ConeGeometry(0.1, i % 2 ? 1.3 : 2, 3).translate(0, 2.7, 0).rotateZ((i / 12) * Math.PI * 2), color, 0.7));
      moon.position.y = 7.4;
      moon.add(halo, ...rays, black, corona);
      const pillar = add(part(new THREE.CylinderGeometry(1.7, ECLIPSE_RADIUS, 7.4, 24, 1, true).translate(0, 3.7, 0), 0x1a0b3a, 0.3));
      const bolts = spread(3).map(i => add(part(bolt(7.4, i * 5 + 1, 0.12), 0xfff6a8, 0, Math.sin(i * 2.1) * 0.8, 0, Math.cos(i * 2.1) * 0.8)));
      return { root, update(f, t) {
        const seen = fadeEnds(t);
        moon.scale.setScalar(burst(t * 8) * Math.min(1, (1 - t) * 6));
        rays.forEach((r, i) => { r.scale.y = 1 + Math.sin(f.age * 5 + i * 1.7) * 0.12; });
        shade.material.opacity = 0.62 * seen; rim.material.opacity = 0.85 * seen; pillar.material.opacity = 0.3 * seen;
        bolts.forEach((b, i) => { b.material.opacity = f.twist && f.stage >= i + 2 ? flash(f.age - (i + 1) * BOLT_GAP, 0.35) : 0; });
      } };
    }
    case 'stag': {
      const deer = add(new THREE.Group()), hide = (g: THREE.BufferGeometry, tint = color, shine = 0.55) => { const m = solid(g, tint, shine); m.material.transparent = true; return m; };
      const pieces = [
        hide(new THREE.IcosahedronGeometry(0.6, 1).scale(0.72, 0.8, 1.35).translate(0, 1.5, 0.1)),
        hide(stick([0, 1.7, -0.6], [0, 2.45, -1.05], 0.3, 0.2)),
        hide(new THREE.IcosahedronGeometry(0.27, 1).scale(0.8, 0.85, 1.4).translate(0, 2.5, -1.25)),
        hide(new THREE.ConeGeometry(0.13, 0.4, 4).rotateX(1.2).translate(0, 1.8, 0.95), CREAM),
        ...[-1, 1].flatMap(s => [
          stick([s * 0.1, 2.7, -1.1], [s * 0.55, 3.3, -0.95], 0.07, 0.05), stick([s * 0.55, 3.3, -0.95], [s * 0.6, 4, -1.25], 0.05, 0.015),
          stick([s * 0.4, 3.1, -1], [s * 0.35, 3.6, -1.45], 0.045, 0.012), stick([s * 0.56, 3.35, -0.95], [s * 1.05, 3.75, -1.05], 0.045, 0.012), stick([s * 0.58, 3.65, -1.1], [s * 0.95, 4.15, -1.35], 0.04, 0.01),
        ].map(g => hide(g, CREAM, 0.8))),
      ];
      const legs = [[-0.27, -0.55], [0.27, -0.55], [-0.27, 0.65], [0.27, 0.65]].map(([x, z]) => { const l = hide(new THREE.CylinderGeometry(0.11, 0.06, 1.3, 5).translate(0, -0.65, 0)); l.position.set(x, 1.3, z); return l; });
      deer.add(...pieces, ...legs);
      return { root, update(f, t) {
        const run = f.age * 13, seen = Math.min(1, t * 10, (1 - t) * 5);
        deer.position.y = Math.abs(Math.sin(run * 0.5)) * 0.35;
        deer.rotation.x = Math.sin(run * 0.5) * 0.12 - (f.stage ? 0.25 : 0);
        legs.forEach((l, i) => { l.rotation.x = Math.sin(run + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.5) * 0.85; });
        for (const p of [...pieces, ...legs]) p.material.opacity = 0.92 * seen;
      } };
    }
    case 'barkskin': {
      const plates = spread(9).map(i => {
        const m = add(solid(new THREE.CylinderGeometry(0.62, 0.66, 0.36 + (i % 3) * 0.08, 3, 1, true, 0, 0.6), i % 2 ? 0xa87648 : 0x80563a, 0.35));
        m.material.side = THREE.DoubleSide;
        m.position.y = 0.42 + (i % 3) * 0.42;
        m.rotation.y = i * 2.4;
        return m;
      });
      const leaves = spread(8).map(i => { const m = add(solid(new THREE.OctahedronGeometry(0.12).scale(0.6, 0.25, 1.1), 0x8fcf66, 0.5)); m.position.set(Math.sin(i * 2.4) * 0.85, 0.4 + ((i * 0.37) % 1) * 1.5, Math.cos(i * 2.4) * 0.85); m.rotation.set(i, i * 2, 0); return m; });
      const frost = e.twist ? add(part(new THREE.TorusGeometry(0.95, 0.035, 4, 26).rotateX(Math.PI / 2), 0xbfeaff, 0.8, 0, 0.35)) : null;
      return { root, update(f, t) {
        const on = burst(t * 14) * Math.min(1, (1 - t) * 12), blink = f.life - f.age < 1 && Math.sin(f.age * 25) > 0 ? 0.9 : 1;
        root.scale.setScalar(1);
        plates.forEach((p, i) => { p.scale.setScalar(Math.max(0.01, on) * blink); p.rotation.y = i * 2.4 + f.age * 0.35; });
        for (const l of leaves) l.scale.setScalar(Math.max(0.01, on));
        if (frost) frost.rotation.y = f.age;
      } };
    }
    case 'tether': { // a root from the wizard to the boss, with life running back along it
      const LINKS = 16, links = spread(LINKS).map(i => add(solid(new THREE.CylinderGeometry(0.11 + (i % 3) * 0.02, 0.12, 1, 5).rotateX(Math.PI / 2), i % 3 === 2 ? 0x9be36f : 0x8a6242, 0.5)));
      const beads = spread(5).map(i => add(part(new THREE.IcosahedronGeometry(0.2, 1), i % 2 ? CREAM : color, 0.95)));
      const spot = (k: number, far: number, age: number) => new THREE.Vector3((1.5 + Math.sin(k * 7 + age * 3) * 0.3) * Math.sin(k * Math.PI), 0.9 + Math.sin(k * Math.PI * 2) * 0.5 + k * 0.5, -k * far);
      return { root, update(f, t, w) {
        const g = w.golem, far = g ? distance(f, g) : 0, near = !!g && far <= (f.twist ? TETHER_FAR : TETHER_RANGE) + 1.6, reach = (near ? far : 3) * burst(t * 10);
        root.scale.setScalar(1);
        if (g) root.rotation.y = -angleTo(f, g);
        links.forEach((l, i) => {
          const a = spot(i / LINKS, reach, f.age), b = spot((i + 1) / LINKS, reach, f.age);
          l.position.copy(a).add(b).multiplyScalar(0.5);
          l.scale.z = Math.max(0.01, a.distanceTo(b) * 1.12);
          l.rotation.set(-Math.asin(Math.max(-1, Math.min(1, (a.y - b.y) / Math.max(0.01, a.distanceTo(b))))), Math.atan2(a.x - b.x, a.z - b.z), 0, 'YXZ');
          l.visible = t < 0.97;
        });
        beads.forEach((b, i) => { b.visible = near; b.position.copy(spot(1 - ((f.age * 0.9 + i / beads.length) % 1), reach, f.age)); b.material.opacity = 0.95 * fadeEnds(t); });
      } };
    }
    case 'heartwood': { // it leaves the side towards the camera open
      const trees = spread(11).map(i => {
        const g = add(new THREE.Group()), a = -1.95 + (i / 10) * 3.9, far = FOREST_RADIUS * (0.78 + ((i * 0.618) % 1) * 0.2), tall = 1 + Math.abs(Math.sin(a)) * 1.3 + ((i * 0.37) % 1) * 0.4; // low in front, so the boss can be seen
        g.add(solid(new THREE.CylinderGeometry(0.1, 0.17, tall * 0.55, 5).translate(0, tall * 0.27, 0), 0x8a6242, 0.15));
        for (const k of [0, 1, 2]) g.add(solid(new THREE.ConeGeometry((0.42 - k * 0.1) * tall ** 0.6 * 1.3, tall * 0.42, 6).translate(0, tall * (0.6 + k * 0.24), 0), k === 1 ? 0x4fae6a : i % 3 ? 0x5fc47a : 0x9adf6a, 0.4));
        g.position.set(Math.sin(a) * far, 0, -Math.cos(a) * far);
        g.rotation.y = i;
        return g;
      });
      const ground = add(part(new THREE.CircleGeometry(FOREST_RADIUS, 48).rotateX(-Math.PI / 2), color, 0.2, 0, 0.05)), rim = add(circle(FOREST_RADIUS, color));
      return { root, update(f, t) {
        trees.forEach((g, i) => { g.scale.setScalar(Math.max(0.01, burst((f.age - i * 0.05) * 2.4) * Math.min(1, (1 - t) * 9))); g.rotation.z = Math.sin(f.age * 1.6 + i) * 0.05; });
        ground.material.opacity = 0.2 * fadeEnds(t); rim.material.opacity = 0.75 * fadeEnds(t);
      } };
    }
    case 'lantern': {
      const lamp = add(new THREE.Group()), light = solid(new THREE.IcosahedronGeometry(0.26, 1), f3(e.twist), 1.2), halo = part(new THREE.IcosahedronGeometry(0.42, 2), f3(e.twist), 0.24);
      add(solid(stick([0, 0, 0], [0, 2.1, 0], 0.08, 0.055), DARK, 0.1)); add(solid(stick([0, 2.05, 0], [0, 2.3, -0.5], 0.05, 0.035), BRASS, 0.2));
      for (const a of [0, 2.1, 4.2]) add(solid(stick([0, 0.45, 0], [Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5], 0.04), DARK, 0.1));
      lamp.position.set(0, 2.25, -0.5);
      const cage = solid(new THREE.CylinderGeometry(0.33, 0.33, 0.07, 6), BRASS, 0.2), foot = cage.clone(), roof = solid(new THREE.ConeGeometry(0.36, 0.26, 6), BRASS, 0.2);
      cage.position.y = -0.18; roof.position.y = -0.03; foot.position.y = -0.85; light.position.y = halo.position.y = -0.5;
      lamp.add(cage, foot, roof, light, halo, ...[0, 1, 2, 3].map(i => solid(stick([Math.sin(i * 1.571) * 0.29, -0.85, Math.cos(i * 1.571) * 0.29], [Math.sin(i * 1.571) * 0.29, -0.18, Math.cos(i * 1.571) * 0.29], 0.025), DARK, 0.1)));
      const shot = add(part(new THREE.CylinderGeometry(0.09, 0.05, 1, 5).rotateX(Math.PI / 2).translate(0, 0, -0.5), f3(e.twist), 0));
      shot.rotation.order = 'YXZ';
      return { root, update(f, t, w) {
        const g = w.golem, since = f.age - f.stage * SHOT_EVERY, on = f.stage ? flash(since) : 0, up = burst(t * 20) * Math.min(1, (1 - t) * 14);
        root.rotation.y = 0;
        root.scale.setScalar(Math.max(0.01, up));
        lamp.rotation.set(Math.sin(f.age * 2) * 0.1, 0, Math.cos(f.age * 1.7) * 0.1);
        halo.scale.setScalar(1 + on * 0.8 + Math.sin(f.age * 7) * 0.06 + Math.max(0, since / SHOT_EVERY) * 0.25); // it swells before each shot
        shot.material.opacity = 0;
        if (!g || !on || distance(f, g) > LANTERN_RANGE + 1.6) return;
        const far = distance(f, g);
        shot.position.set(0, 1.75, 0);
        shot.rotation.set(Math.atan2(-0.3, far), -angleTo(f, g), 0);
        shot.scale.set(1, 1, far);
        shot.material.opacity = on;
      } };
    }
    case 'flare': {
      const star = add(new THREE.Group()), rays = spread(4).map(i => part(new THREE.OctahedronGeometry(1).scale(0.09, i % 2 ? 0.6 : 0.95, 0.09).rotateZ((i * Math.PI) / 4), i % 2 ? color : 0xffffff, 1)), ball = part(new THREE.IcosahedronGeometry(0.24, 1), 0xffffff, 1);
      star.position.y = UP + 0.3;
      star.add(ball, ...rays);
      const pop = add(part(new THREE.IcosahedronGeometry(1, 2), 0xffffff, 0, 0, 2));
      return { root, update(f, t) {
        const after = f.stage ? 1 - (f.life - f.age) / 0.3 : 0;
        star.rotation.z = f.age * 14;
        star.scale.setScalar(f.stage ? 1 - after : 1 + Math.sin(f.age * 60) * 0.15);
        for (const r of [...rays, ball]) r.material.opacity = Math.min(1, (1 - t) * 8);
        pop.scale.setScalar(0.2 + burst(after * 1.4) * 3.4);
        pop.material.opacity = f.stage ? 0.75 * (1 - after) : 0;
      } };
    }
    case 'mine': {
      const box = add(new THREE.Group()), bulb = solid(new THREE.IcosahedronGeometry(0.13, 1).translate(0, 0.72, 0), 0xff5a3a, 1);
      box.add(solid(new THREE.CylinderGeometry(0.42, 0.52, 0.34, 8).translate(0, 0.17, 0), DARK, 0.1), solid(new THREE.SphereGeometry(0.36, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.34, 0), BRASS, 0.25), bulb,
        ...spread(6).map(i => solid(new THREE.ConeGeometry(0.07, 0.24, 4).rotateX(Math.PI / 2).translate(0, 0.2, 0.55).rotateY((i / 6) * Math.PI * 2), BRASS, 0.2)));
      const ring = add(circle(MINE_FEELS, color));
      return { root, update(f, t, w) {
        const armed = f.age >= MINE_ARMS, far = w.golem ? distance(f, w.golem) : 99, quick = armed ? 5 + Math.max(0, 12 - far) * 1.4 : 0;
        box.position.y = armed ? 0 : (1 - f.age / MINE_ARMS) ** 2 * 1.4;
        box.rotation.y = armed ? 0 : (MINE_ARMS - f.age) * 5;
        bulb.material.emissiveIntensity = armed ? (Math.sin(f.age * quick) > 0 ? 1.6 : 0.1) : 0;
        ring.material.opacity = armed ? (0.4 + Math.sin(f.age * 4) * 0.15) * Math.min(1, (1 - t) * 14) : 0;
      } };
    }
    case 'lighthouse': {
      const tower = add(new THREE.Group()), wall = (low: number, high: number, r1: number, r2: number, tint: number, shine = 0.2) => tower.add(solid(new THREE.CylinderGeometry(r2, r1, high - low, 9).translate(0, (high + low) / 2, 0), tint, shine));
      for (const i of spread(4)) wall(i * 0.85, (i + 1) * 0.85, 0.78 - i * 0.1, 0.68 - i * 0.1, i % 2 ? 0xb5533c : CREAM);
      wall(3.4, 3.52, 0.62, 0.62, BRASS); wall(4.2, 4.28, 0.42, 0.42, BRASS);
      tower.add(solid(new THREE.ConeGeometry(0.5, 0.5, 9).translate(0, 4.53, 0), 0xb5533c, 0.2), solid(new THREE.BoxGeometry(0.34, 0.6, 0.06).translate(0, 0.3, 0.77), DARK, 0));
      const lamp = solid(new THREE.IcosahedronGeometry(0.3, 1).translate(0, 3.86, 0), color, 1.4);
      tower.add(lamp);
      const beam = add(new THREE.Group()), cone = part(new THREE.ConeGeometry(1.5, BEAM_RANGE, 12, 1, true).translate(0, -BEAM_RANGE / 2, 0).rotateX(Math.PI / 2), color, 0.3), core = part(new THREE.ConeGeometry(0.6, BEAM_RANGE, 8, 1, true).translate(0, -BEAM_RANGE / 2, 0).rotateX(Math.PI / 2), 0xffffff, 0.35);
      beam.position.y = 3.86;
      beam.rotation.order = 'YXZ';
      beam.add(cone, core);
      const rim = add(circle(LIT_RADIUS, color)), pool = add(part(new THREE.CircleGeometry(LIT_RADIUS, 40).rotateX(-Math.PI / 2), color, 0.1, 0, 0.05));
      return { root, update(f, t, w) {
        const g = w.golem, turn = f.twist ? BEAM_FAST : BEAM_TURN, wait = (BEAM_FIRST + f.stage * turn - f.age) / turn, on = f.stage ? flash(f.age - BEAM_FIRST - (f.stage - 1) * turn, 0.3) : 0;
        const up = burst(t * 12) * Math.min(1, (1 - t) * 12);
        root.rotation.y = 0;
        root.scale.setScalar(1);
        tower.scale.set(1, Math.max(0.01, up), 1);
        beam.visible = up > 0.9;
        beam.rotation.set(-0.22, -(g ? angleTo(f, g) : 0) + wait * Math.PI * 2, 0); // it points at the boss each time it strikes
        cone.material.opacity = 0.2 + on * 0.45; core.material.opacity = 0.25 + on * 0.6;
        rim.material.opacity = 0.6 * fadeEnds(t); pool.material.opacity = 0.1 * fadeEnds(t);
      } };
    }
    case 'ancestor': { // one of the family, with a light where the heart is
      const body = add(new THREE.Mesh(relative(e.id), spirit())), heart = add(part(new THREE.IcosahedronGeometry(0.2, 1), 0xffe3a0, 0, 0, 0.95));
      return { root, update(f) {
        const since = f.age - f.stage * ANCESTOR_EVERY, leap = f.stage ? Math.sin(Math.min(1, since / 0.42) * Math.PI) : 0, seen = Math.min(1, f.age * 2.2, (f.life - f.age) * 1.4);
        root.scale.setScalar(1);
        body.position.set(0, 0.12 + Math.sin(f.age * 2.6 + f.id) * 0.1 * sway.much + (1 - burst(f.age * 1.6)) * -0.6, -leap * 0.55);
        body.rotation.set(-leap * 0.4, 0, Math.sin(f.age * 1.7 + f.id) * 0.07 * sway.much);
        body.material.opacity = 0.9 * seen;
        heart.position.set(0, body.position.y + 0.85, body.position.z);
        heart.scale.setScalar(1 + leap * 0.9);
        heart.material.opacity = (0.35 + leap * 0.4) * seen;
      } };
    }
    case 'bonewall': {
      const wall = add(new THREE.Mesh(boneWall(WALL_WIDTH), ivory())), line = e.twist ? add(part(new THREE.PlaneGeometry(WALL_WIDTH, 2.4).rotateX(-Math.PI / 2).translate(0, 0.07, 1.6), 0x9be36f, 0.25)) : null;
      wall.castShadow = true;
      let hits = e.stage, shook = 9;
      return { root, update(f, t) {
        if (f.stage !== hits) { hits = f.stage; shook = f.age; }
        const jolt = f.age >= shook ? flash(f.age - shook, 0.3) : 0, up = burst(f.age * 3.4) * Math.min(1, (1 - t) * 9);
        wall.scale.set(1, Math.max(0.01, up), 1);
        wall.position.set(Math.sin(f.age * 60) * 0.05 * jolt * sway.much, 0, jolt * 0.12);
        if (line) line.material.opacity = 0.25 * fadeEnds(t);
      } };
    }
    case 'whisper': { // rings of breath round the boss's head, that close when it is broken off
      const rings = spread(3).map(i => add(part(swirl(1.6 + i * 0.45, 0.075, 4, 40, Math.PI * 1.7).rotateX(Math.PI / 2), i === 1 ? CREAM : color, 0.9)));
      const wave = add(part(new THREE.RingGeometry(0.88, 1, 40).rotateX(-Math.PI / 2), color, 0, 0, 0.14));
      for (const r of rings) { r.material.depthTest = false; r.renderOrder = 5; } // they can be seen through the boss
      return { root, update(f, t) {
        const after = f.stage ? 1 - Math.max(0, f.life - f.age) / 0.6 : 0, open = burst(f.age * 2);
        root.scale.setScalar(1);
        root.rotation.y = 0;
        rings.forEach((r, i) => {
          r.rotation.y = f.age * (1.1 + i * 0.5) * (i % 2 ? -1 : 1);
          r.rotation.x = 0.42 - i * 0.2; r.rotation.z = (i - 1) * 0.16; // tipped, so that they show from the front
          r.position.y = 2.5 + i * 0.5 + Math.sin(f.age * 1.8 + i) * 0.12 * sway.much;
          r.scale.setScalar((2 - open) * (f.stage ? 1 - burst(after) * 0.75 : 1));
          r.material.opacity = f.stage ? 1 - after : 0.72 * Math.min(1, open, (1 - t) * 8);
        });
        wave.scale.setScalar(0.5 + burst(f.stage ? after : f.age * 1.6) * 3.4);
        wave.material.opacity = 0.8 * (f.stage ? 1 - after : Math.max(0, 1 - f.age * 1.6));
      } };
    }
    case 'procession': { // each walks from behind her through the boss, and fades beyond it
      const shape = walker(), family = spread(WALKERS).map(() => add(new THREE.Mesh(shape, spirit()))), road = add(part(new THREE.PlaneGeometry(1.5, 1).rotateX(-Math.PI / 2).translate(0, 0.07, -0.5), color, 0));
      return { root, update(f, t, w) {
        const g = w.golem, way = g ? angleTo(f, g) : f.angle, far = g ? distance(f, g) : 10, seen = fadeEnds(t);
        root.scale.setScalar(1);
        root.rotation.y = -way;
        road.scale.z = far * burst(f.age * 0.9);
        road.material.opacity = 0.2 * seen;
        family.forEach((m, i) => {
          const k = (f.age - i * WALK_GAP) / WALK_SECONDS;
          m.visible = k > 0 && k < 1.45;
          m.position.set((i % 2 ? 0.55 : -0.55) * Math.max(0, 1 - k * 0.7), 0.1 + Math.sin(f.age * 3.2 + i * 1.7) * 0.1 * sway.much, -k * far);
          m.rotation.z = Math.sin(f.age * 2.2 + i) * 0.08 * sway.much;
          m.material.opacity = 0.92 * Math.min(1, k * 5, (1.45 - k) * 2.6) * Math.min(1, (1 - t) * 8);
        });
      } };
    }
  }
}
/** A lantern's light, redder when Fire has changed it. */
const f3 = (hot?: boolean) => (hot ? 0xff8a3d : 0xffd97a);

interface Dust { around(n: number, radius: number, high: number, speed: number, big: number, life: number, pull: number, tint?: number): void; spray(n: number, speed: number, wide: number, big: number, pull: number): void }
/** Particles that come off a character's own spell while it lasts. */
export function shedSignature(kind: SignatureId, e: Effect, dt: number, fresh: boolean, { around, spray }: Dust): void {
  switch (kind) {
    case 'dash': around(180 * dt, 0.5, 1.8, 0.6, 0.11, 0.45, 0.4); break;
    case 'volley': around(50 * dt, 0.15, 1.3, 0.4, 0.08, 0.3, 0); break;
    case 'parry': around(30 * dt, 1, 2, 0.4, 0.07, 0.4, 0.8); break;
    case 'runestorm': around(170 * dt, RUNESTORM_RADIUS * 0.7, 2.2, 2.4, 0.11, 0.5, 1); if (e.twist && e.age >= 8 * CUT_GAP && e.age - dt < 8 * CUT_GAP) around(140, RUNESTORM_RADIUS * 0.6, 1, 8, 0.24, 0.8, -4, 0xff8a3d); break;
    case 'stillness': around(20 * dt, STILL_RADIUS, 2.4, 0.05, 0.08, 1.4, 0.05); if (fresh && e.twist) around(90, STILL_RADIUS, 1.5, 1, 0.13, 1, -1, 0xd5f2ff); break;
    case 'doom': around(18 * dt, 1.6, 4, 0.3, 0.1, 0.9, 1.2); if (e.stage && e.age - DOOM_SECONDS <= dt * 1.5) around(130, 1.2, 3, 7, 0.2, 0.8, -3, e.twist ? 0xff8a3d : undefined); break;
    case 'rewind': around(120 * dt, 0.9, 2, 0.8, 0.1, 0.6, 1.5); break;
    case 'eclipse': around(60 * dt, ECLIPSE_RADIUS, 0.5, 0.3, 0.13, 1.4, 2.4); break;
    case 'stag': around(90 * dt, 0.8, 0.6, 1.2, 0.13, 0.6, 0.5); if (fresh) spray(40, 9, 0.8, 0.14, -2); break;
    case 'barkskin': if (fresh) around(40, 0.9, 1.8, 2, 0.12, 0.6, -3, 0x8a5f3c); else around(5 * dt, 0.8, 1.8, 0.3, 0.09, 0.9, -0.5, 0x8fcf66); break;
    case 'tether': around(16 * dt, 0.5, 1.6, 0.4, 0.09, 0.7, 1); break;
    case 'heartwood': around(60 * dt, FOREST_RADIUS, 1.8, 0.3, 0.1, 1.3, 0.8); if (fresh) around(90, FOREST_RADIUS, 0.4, 3.5, 0.18, 0.7, -5, 0x8a6a45); break;
    case 'lantern': around(8 * dt, 0.4, 2, 0.3, 0.07, 0.9, 0.9); break;
    case 'flare': around(130 * dt, 0.3, 1.6, 1, 0.09, 0.4, -1); break;
    case 'mine': if (fresh) around(16, 0.4, 0.4, 1.5, 0.09, 0.4, -3); break;
    case 'lighthouse': if (fresh) around(60, 1, 0.6, 3, 0.2, 0.7, -4, 0xc9ab8d); around(20 * dt, LIT_RADIUS, 2.5, 0.2, 0.07, 1.1, 0.5); break;
    case 'ancestor': if (fresh) around(34, 0.6, 1.6, 1.2, 0.12, 0.8, 1.2); around(5 * dt, 0.5, 1.2, 0.2, 0.08, 1.1, 0.5); break;
    case 'bonewall': if (fresh) around(50, WALL_WIDTH / 2, 0.5, 3, 0.16, 0.6, -5, 0xc9ab8d); else if (e.twist) around(14 * dt, WALL_WIDTH / 2, 0.8, 0.3, 0.09, 1.1, 0.8, 0x9be36f); break;
    case 'whisper': around((e.stage ? 160 : 12) * dt, 1.5, 3.4, 0.5, 0.1, 0.9, 0.6); break;
    case 'procession': around(26 * dt, 1.4, 2, 0.4, 0.11, 1.4, -0.7, 0xf2b93c); break;
  }
}
