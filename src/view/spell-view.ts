import * as THREE from 'three';
import { ahead, angleTo, distance, turnBetween } from '../game/combat';
import { ACORN_EVERY, ACORN_FLIGHT, BLIZZARD_RADIUS, BLOOM_RADIUS, EXPLOSION, GARDEN_RADIUS, GEYSER_DELAY, GEYSER_RADIUS, GLACIER_DELAY, GLACIER_RADIUS, HAIL_RADIUS, MUD_RADIUS, JET_RANGE, ORB_RADIUS, PETAL_RADIUS, QUAKE_RADIUS, ROCKS_DELAY, ROCKS_RADIUS, ROSE_DELAY, ROSE_RADIUS, STEAM_RADIUS, STORM_RADIUS, SURF_HALF, SURF_RANGE, SURF_SPEED, TORNADO_RADIUS, VINE_RADIUS, WALL_WIDTH, WHIRL_RADIUS, WILDFIRE_RADIUS, WISPS, WISP_GAP, type Effect } from '../game/effects';
import { seenBy } from '../game/duel';
import type { Player, World } from '../game/world';
import { isSignature, type SpellKind } from '../spells';
import { burst, circle, fadeEnds, part, solid, spread, swirl, UP, type Look } from './look';
import { boulder } from './models';
import { Particles } from './particles';
import { shedSignature, signatureLook } from './signature-looks';
import { colorOf } from './spell-colors';

/** A flower of flat petals around a bright middle, facing up. */
function flower(petals: number, size: number, color: number, middle: number): THREE.Group {
  const g = new THREE.Group();
  for (const i of spread(petals)) {
    const p = solid(new THREE.SphereGeometry(size * 0.5, 6, 4).scale(0.62, 0.2, 1).translate(0, 0, -size * 0.55), color, 0.45);
    p.rotation.set(0.35, (i / petals) * Math.PI * 2, 0, 'YXZ');
    g.add(p);
  }
  g.add(solid(new THREE.IcosahedronGeometry(size * 0.28, 0), middle, 0.7));
  return g;
}
/** A thorny vine: a curling stem that leans as it climbs. */
function vine(tall: number, lean: number, color: number, seed: number): THREE.Mesh {
  const line = new THREE.CatmullRomCurve3(spread(6).map(i => new THREE.Vector3(Math.sin(i * 1.9 + seed) * 0.22 + lean * (i / 5) ** 2, (tall * i) / 5, Math.cos(i * 1.7 + seed) * 0.22)));
  return solid(new THREE.TubeGeometry(line, 14, 0.13, 5), color, 0.3);
}

/** Builds the look of a spell, centred on its position and facing -z. */
function build(kind: SpellKind, e: Effect, w: World): Look {
  if (isSignature(kind)) return signatureLook(kind, e);
  const root = new THREE.Group(), color = colorOf(kind);
  const add = <T extends THREE.Object3D>(o: T) => { root.add(o); return o; };
  switch (kind) {
    case 'fire': {
      const core = add(part(new THREE.IcosahedronGeometry(0.28, 1), 0xfff0b8, 1, 0, UP)), shell = add(part(new THREE.IcosahedronGeometry(0.45, 2), 0xff5a14, 0.8, 0, UP));
      core.renderOrder = 1; // its bright heart shows through
      const tails = [[0.44, 1.7, 0xff5a14, 0.8], [0.26, 1.15, 0xffe07a, 1]].map(([r, long, tint, o]) => add(part(new THREE.ConeGeometry(r, long, 7, 3, true).rotateX(Math.PI / 2).translate(0, 0, long / 2), tint, o, 0, UP)));
      return { root, update(f, t) {
        tails.forEach((tail, i) => { tail.visible = !f.stage; tail.scale.set(1, 1, 0.8 + Math.sin(f.age * 34 + i * 2) * 0.2); tail.rotation.z = f.age * 9; });
        if (!f.stage) return void shell.scale.setScalar(1 + Math.sin(f.age * 40) * 0.1);
        const size = burst(t * 1.6) * EXPLOSION;
        shell.scale.setScalar(size / 0.45);
        core.scale.setScalar((size * 0.6) / 0.28);
        shell.material.opacity = 0.65 * (1 - t);
        core.material.opacity = 1 - t;
      } };
    }
    case 'stone': {
      const shape = new THREE.SphereGeometry(1.7, 10, 6, Math.PI * 1.5 - Math.PI / 3, (Math.PI * 2) / 3, Math.PI * 0.2, Math.PI * 0.45).rotateY(Math.PI);
      const face = add(part(shape, color, 0.4, 0, 0.5));
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(shape, 1), new THREE.LineBasicMaterial({ color, transparent: true }));
      edges.position.y = 0.5;
      root.add(edges);
      face.rotation.y = edges.rotation.y = Math.PI;
      return { root, update(f, t) {
        const left = f.life - f.age, blink = left < 1 ? 0.55 + 0.45 * Math.sin(f.age * 25) : 1; // warns before it ends
        face.material.opacity = 0.36 * fadeEnds(t) * blink;
        edges.material.opacity = 0.9 * fadeEnds(t) * blink;
      } };
    }
    case 'wind': case 'sandstorm': {
      const arcs = spread(5).map(i => add(part(swirl(1, 0.05 + 0.02 * (i % 2), 4, 18, Math.PI * 0.6).rotateX(Math.PI / 2).rotateY(Math.PI * 0.8), color, 0.8, 0, 0.5 + (i % 3) * 0.55)));
      return { root, update(_, t) {
        arcs.forEach((arc, i) => {
          const far = Math.max(0.01, burst(t * 1.3 - i * 0.09) * (8 - i * 0.9));
          arc.scale.set(far * 0.75, 1, far);
          arc.material.opacity = 0.85 * (1 - t);
        });
      } };
    }
    case 'frost': {
      const spikes = spread(13).map(i => {
        const far = 1.6 + i * 0.58, a = ((i * 0.618) % 1 - 0.5) * 0.6, spike = add(solid(new THREE.ConeGeometry(0.2 + far * 0.03, 1 + far * 0.1, 5), color, 0.5));
        spike.position.set(Math.sin(a) * far, 0, -Math.cos(a) * far);
        spike.rotation.set(-0.5, a, 0);
        return { spike, far };
      });
      return { root, update(_, t) {
        for (const { spike, far } of spikes) spike.scale.setScalar(Math.max(0.01, burst(t * 4 - far * 0.2) * Math.min(1, (1 - t) * 4)));
      } };
    }
    case 'storm': {
      const g = w.golem, seen = g && turnBetween(angleTo(e, g), e.angle) < 0.4, far = seen ? Math.min(14, distance(e, g)) : 14;
      const bend = seen ? angleTo(e, g) - e.angle : 0;
      const path = (wild: number, seed: number) => spread(13).map(i => new THREE.Vector3(
        i % 12 ? Math.sin(i * 12.9 + seed) * wild : 0, UP + 0.4 + (i % 12 ? Math.cos(i * 7.7 + seed) * wild : 0), (-far * i) / 12));
      const bolts = [[0.45, 0.07, 1], [0.8, 0.025, 4], [0.7, 0.025, 8]].map(([wild, thick, seed]) => {
        const line = new THREE.CatmullRomCurve3(path(wild, seed), false, 'catmullrom', 0);
        return add(part(new THREE.TubeGeometry(line, 48, thick, 4), thick > 0.05 ? 0xffffff : color));
      });
      bolts.push(add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path(0.45, 1), false, 'catmullrom', 0), 48, 0.2, 5), color, 0.4)));
      root.userData.bend = bend;
      return { root, update(_, t) { for (const b of bolts) b.material.opacity = (b === bolts[3] ? 0.45 : 1) * (1 - t); } };
    }
    case 'steam': {
      const puffs = spread(16).map(i => {
        const a = i * 2.4, far = STEAM_RADIUS * (0.45 + 0.5 * ((i * 0.618) % 1));
        return add(part(new THREE.IcosahedronGeometry(1.2 + (i % 3) * 0.35, 1), color, 0.2, Math.sin(a) * far, 0.7 + (i % 4) * 0.3, Math.cos(a) * far));
      });
      add(circle(STEAM_RADIUS, color));
      return { root, update(f, t) {
        puffs.forEach((p, i) => {
          p.scale.setScalar(burst(t * 6) * (1 + Math.sin(f.age * 1.5 + i) * 0.12));
          p.material.opacity = 0.2 * fadeEnds(t);
        });
      } };
    }
    case 'lavawall': case 'icewall': {
      const lava = kind === 'lavawall';
      const blocks = spread(9).map(i => {
        const tall = 1.7 + ((i * 0.618) % 1) * 1, shape = lava ? boulder(0.55, 0.5, i).scale(0.85, tall, 0.8) : new THREE.ConeGeometry(0.46, tall * 1.6, 5);
        const b = add(solid(shape, lava ? (i % 2 ? 0xff6a2a : 0x7a3340) : color, lava ? 0.75 : 0.4));
        b.position.set(((i - 4) / 8) * (WALL_WIDTH - 0.7), tall * 0.5, (i % 2) * 0.35 - 0.17);
        b.rotation.y = i;
        return b;
      });
      return { root, update(_, t) { root.scale.y = Math.max(0.01, burst(t * 14) * Math.min(1, (1 - t) * 10)); for (const b of blocks) b.visible = t < 1; } };
    }
    case 'firewhirl': case 'tornado': case 'waterspout': {
      const tall = kind === 'tornado' ? 6.5 : kind === 'waterspout' ? 4.6 : 3.8, wide = kind === 'tornado' ? 2.4 : kind === 'waterspout' ? 1.5 : WHIRL_RADIUS * 0.8;
      const rings = spread(10).map(i => {
        const up = i / 9, r = add(part(swirl(0.3 + up ** 1.3 * wide, 0.1 + up * 0.09, 5, 16, Math.PI * 1.55).rotateX(Math.PI / 2), i % 3 ? color : 0xfff1d0, 0.7, 0, 0.15 + up * tall));
        return r;
      });
      if (kind === 'tornado') add(circle(TORNADO_RADIUS, color));
      return { root, update(f, t) {
        rings.forEach((r, i) => {
          r.rotation.y = -f.age * (13 - i * 0.7) + i;
          r.position.x = Math.sin(f.age * 4 + i * 0.5) * i * 0.03;
          r.position.z = Math.cos(f.age * 4 + i * 0.5) * i * 0.03;
          r.material.opacity = 0.7 * fadeEnds(t);
        });
      } };
    }
    case 'blast': {
      const ball = add(part(new THREE.IcosahedronGeometry(1, 2), color, 0.6, 0, 0.9, -2)), core = add(part(new THREE.IcosahedronGeometry(0.7, 1), 0xfff6d8, 1, 0, 0.9, -2));
      const wave = add(part(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2), 0xfff1d0, 0.9, 0, 0.1, -1));
      return { root, update(_, t) {
        ball.scale.setScalar(0.1 + burst(t * 1.5) * 2.7);
        core.scale.setScalar(0.1 + burst(t * 2) * 1.8);
        wave.scale.setScalar(0.1 + burst(t) * 5);
        ball.material.opacity = 0.6 * (1 - t);
        core.material.opacity = Math.max(0, 1 - t * 2);
        wave.material.opacity = 0.9 * (1 - t);
      } };
    }
    case 'blizzard': {
      const ground = add(part(new THREE.CircleGeometry(BLIZZARD_RADIUS, 40).rotateX(-Math.PI / 2), color, 0.22, 0, 0.06)), edge = add(circle(BLIZZARD_RADIUS, color));
      return { root, update(_, t) { ground.material.opacity = 0.28 * fadeEnds(t); edge.material.opacity = 0.8 * fadeEnds(t); } };
    }
    case 'hail': {
      add(circle(HAIL_RADIUS, color));
      const stones = spread(6).map(i => {
        const a = i * 2.4, s = add(solid(new THREE.OctahedronGeometry(0.45), color, 0.6));
        s.position.set(Math.sin(a) * (i % 3) * 1.1, 0, Math.cos(a) * (i % 3) * 1.1);
        return s;
      });
      return { root, update(f) {
        stones.forEach((s, i) => {
          const wait = (i + 1) / 3 - f.age; // each lands a third of a second after the last
          s.visible = wait > -0.15 && wait < 0.5;
          s.position.y = Math.max(0.2, wait * 22);
          s.rotation.set(f.age * 9, f.age * 7, 0);
        });
      } };
    }
    case 'water': { // Surf: a curling wall of water that rolls forward
      const crest = add(new THREE.Group());
      const cols = spread(11).map(i => {
        const x = ((i - 5) / 5) * SURF_HALF, edge = 1 - Math.abs(i - 5) / 6;
        const body = part(new THREE.CylinderGeometry(0.55, 0.7, 1, 8, 1, true), color, 0.55, x, 0, 0);
        const foam = part(new THREE.IcosahedronGeometry(0.5, 0), 0xf0fbff, 0.9, x, 0, -0.2);
        crest.add(body, foam);
        return { body, foam, x, edge };
      });
      return { root, update(f, t) {
        const d = Math.min(SURF_RANGE, (SURF_SPEED * f.age) / Math.max(0.45, f.size)); // the whole look is scaled by the spell's size
        crest.position.z = -d;
        cols.forEach(({ body, foam, edge }, i) => {
          const height = (1.3 + edge * 1.5 + Math.sin(f.age * 9 + i) * 0.25) * Math.min(1, f.age * 8);
          body.scale.set(1, Math.max(0.01, height), 1);
          body.position.y = height / 2;
          foam.position.y = height + 0.1;
          foam.scale.setScalar(0.8 + Math.sin(f.age * 12 + i * 2) * 0.2);
          body.material.opacity = 0.55 * Math.min(1, (1 - t) * 3);
          foam.material.opacity = 0.9 * Math.min(1, (1 - t) * 3);
        });
      } };
    }
    case 'geyser': {
      add(circle(GEYSER_RADIUS, color));
      const column = add(part(new THREE.CylinderGeometry(0.9, 1.4, 6, 12, 1, true), color, 0.6, 0, 3));
      const core = add(part(new THREE.CylinderGeometry(0.4, 0.7, 6.5, 8, 1, true), 0xf0fbff, 0.8, 0, 3.2));
      return { root, update(f, t) {
        const up = f.stage ? burst((f.age - GEYSER_DELAY) * 5) : 0.01;
        column.scale.set(1, Math.max(0.01, up), 1);
        core.scale.set(1, Math.max(0.01, up), 1);
        column.position.y = 3 * up;
        core.position.y = 3.2 * up;
        column.material.opacity = f.stage ? 0.6 * (1 - t) : 0;
        core.material.opacity = f.stage ? 0.8 * (1 - t) : 0;
        root.children[0].scale.setScalar(f.stage ? 1 : 0.85 + 0.15 * Math.sin(f.age * 18));
      } };
    }
    case 'glacier': {
      add(circle(GLACIER_RADIUS, color));
      const shards = spread(14).map(i => {
        const a = i * 2.4, far = (i % 4) * 0.9 + (i ? 0.4 : 0), tall = 1.6 + ((i * 0.618) % 1) * 2.2;
        const shard = add(solid(new THREE.ConeGeometry(0.4 + (i % 3) * 0.1, tall, 5), i % 3 ? color : 0xeaffff, 0.5));
        shard.position.set(Math.sin(a) * far, tall / 2, Math.cos(a) * far);
        shard.rotation.set(Math.sin(i) * 0.25, 0, Math.cos(i) * 0.25);
        return shard;
      });
      return { root, update(f, t) {
        const up = f.stage ? burst((f.age - GLACIER_DELAY) * 7) : 0.01;
        shards.forEach((s, i) => s.scale.setScalar(Math.max(0.01, up * Math.min(1, (1 - t) * 4 + (i % 2) * 0.1))));
      } };
    }
    case 'mudpit': {
      const pit = add(part(new THREE.CircleGeometry(MUD_RADIUS, 32).rotateX(-Math.PI / 2), 0x5b4128, 0.8, 0, 0.05));
      const wet = add(part(new THREE.CircleGeometry(MUD_RADIUS * 0.8, 32).rotateX(-Math.PI / 2), color, 0.35, 0, 0.07));
      add(circle(MUD_RADIUS, color));
      return { root, update(f, t) { pit.material.opacity = 0.8 * fadeEnds(t); wet.material.opacity = (0.3 + Math.sin(f.age * 3) * 0.08) * fadeEnds(t); } };
    }
    case 'thunderstorm': {
      add(circle(STORM_RADIUS, color));
      const cloud = add(part(new THREE.SphereGeometry(1, 10, 7).scale(STORM_RADIUS * 0.95, 0.8, STORM_RADIUS * 0.95), 0x3a3f6b, 0.85, 0, 6.5));
      const bolt = add(part(new THREE.CylinderGeometry(0.06, 0.2, 6.2, 5), 0xffffff, 1, 0, 3.2));
      return { root, update(f, t) {
        cloud.material.opacity = 0.85 * fadeEnds(t);
        const since = f.age - f.stage * 0.8; // a flash for a moment after each strike
        bolt.visible = f.stage > 0 && since < 0.18;
        bolt.position.x = Math.sin(f.stage * 4.1) * 1.8;
        bolt.position.z = Math.cos(f.stage * 2.7) * 1.8;
      } };
    }
    case 'wisps': {
      const sparks = spread(WISPS).map(() => { const s = add(new THREE.Group()); s.add(part(new THREE.IcosahedronGeometry(0.16, 1), 0xfff3c4), part(new THREE.IcosahedronGeometry(0.32, 1), color, 0.55)); return s; });
      return { root, update(f) {
        sparks.forEach((s, i) => {
          const a = f.age * 7 + (i / WISPS) * Math.PI * 2, dive = f.stage ? Math.max(0, 1 - Math.max(0, f.age - i * WISP_GAP) / WISP_GAP) : 1; // each darts in to strike
          s.position.set(Math.sin(a) * 0.75 * dive, UP + 0.3 + Math.sin(f.age * 5 + i * 2) * 0.35, Math.cos(a) * 0.75 * dive);
          s.visible = dive > 0;
        });
      } };
    }
    case 'phoenix': {
      const bird = add(new THREE.Group()); // circles over its wizard
      const wings = [-1, 1].map(side => { const w1 = part(new THREE.CircleGeometry(0.75, 3).scale(1, 0.55, 1).rotateX(-Math.PI / 2).translate(side * 0.55, 0, 0), color, 0.9); bird.add(w1); return { w1, side }; });
      bird.add(part(new THREE.ConeGeometry(0.16, 0.9, 5).rotateX(-Math.PI / 2), 0xfff0b8), part(new THREE.ConeGeometry(0.22, 0.9, 4).rotateX(Math.PI / 2).translate(0, 0, 0.7), 0xff6a3d, 0.8));
      return { root, update(f, t) {
        const a = f.age * 2.2;
        bird.position.set(Math.sin(a) * 1.5, 2.9 + Math.sin(f.age * 3) * 0.15, Math.cos(a) * 1.5);
        bird.rotation.y = a - Math.PI / 2;
        for (const { w1, side } of wings) w1.rotation.z = side * (0.25 + Math.sin(f.age * 9) * 0.5);
        bird.scale.setScalar(Math.max(0.01, 0.8 * burst(t * 20) * Math.min(1, (1 - t) * 12)));
      } };
    }
    case 'boulder': {
      const rock = add(solid(boulder(0.85, 0.3, 4), 0xa98a6a, 0.12));
      rock.position.y = 0.85;
      return { root, update(f) { rock.rotation.x = -f.age * 9; } };
    }
    case 'quake': {
      const rings = spread(3).map(i => add(part(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), color, 0.9, 0, 0.08 + i * 0.02)));
      const slabs = spread(18).map(i => { const a = (i / 18) * Math.PI * 2, far = QUAKE_RADIUS * (0.45 + 0.5 * ((i * 0.618) % 1)), s = add(solid(boulder(0.5, 0.45, i), 0xa98a6a, 0.12)); s.position.set(Math.sin(a) * far, 0, Math.cos(a) * far); return { s, far }; });
      return { root, update(_, t) {
        rings.forEach((ring, i) => { ring.scale.setScalar(Math.max(0.01, burst(t * 1.4 - i * 0.15) * QUAKE_RADIUS)); ring.material.opacity = 0.9 * (1 - t); });
        for (const { s, far } of slabs) { const at = Math.max(0, Math.min(1, t * 1.8 - (far / QUAKE_RADIUS) * 0.7)); s.position.y = Math.sin(at * Math.PI) * 1.3 - 0.4; }
      } };
    }
    case 'tailwind': {
      const bands = spread(3).map(i => add(part(swirl(0.6 + i * 0.12, 0.04, 4, 20, Math.PI * 1.2).rotateX(Math.PI / 2), color, 0.7, 0, 0.25 + i * 0.4)));
      return { root, update(f, t) { bands.forEach((b, i) => { b.rotation.y = f.age * (8 - i) + i * 2; b.material.opacity = 0.6 * fadeEnds(t); }); } };
    }
    case 'windblade': {
      const blade = add(new THREE.Group());
      blade.add(part(swirl(0.95, 0.12, 4, 16, Math.PI * 0.85).rotateX(Math.PI / 2), 0xf2fffb), part(swirl(0.8, 0.26, 4, 16, Math.PI * 0.85).rotateX(Math.PI / 2), color, 0.5));
      blade.position.y = UP;
      return { root, update(f) { blade.rotation.y = -f.age * 22; } };
    }
    case 'icelance': {
      const lance = add(solid(new THREE.ConeGeometry(0.2, 2.6, 6).rotateX(-Math.PI / 2), color, 0.7));
      const shards = spread(9).map(i => { const s = add(solid(new THREE.OctahedronGeometry(0.22), 0xf0fbff, 0.7)); return { s, a: i * 2.4 }; });
      lance.position.y = UP + 0.2;
      return { root, update(f) {
        lance.visible = !f.stage;
        const out = f.stage ? 1 - (f.life - f.age) / 0.3 : 0;
        for (const { s, a } of shards) { s.visible = f.stage > 0; s.position.set(Math.sin(a) * out * 2.2, UP + 0.4 + Math.sin(a * 3) * out, Math.cos(a) * out * 2.2); s.scale.setScalar(Math.max(0.01, 1 - out)); }
      } };
    }
    case 'snowman': {
      const man = add(new THREE.Group()), snow = (r: number, y: number) => { const b = solid(new THREE.IcosahedronGeometry(r, 1), 0xf4faff, 0.25); b.position.y = y; man.add(b); };
      snow(0.75, 0.6); snow(0.5, 1.55); snow(0.36, 2.2);
      const bit = (shape: THREE.BufferGeometry, tint: number, x: number, y: number, z: number) => { const b = solid(shape, tint, 0.15); b.position.set(x, y, z); man.add(b); return b; };
      bit(new THREE.ConeGeometry(0.08, 0.4, 5).rotateX(-Math.PI / 2), 0xff8a3a, 0, 2.2, -0.5);
      for (const x of [-0.13, 0.13]) bit(new THREE.IcosahedronGeometry(0.05, 0), 0x2b2257, x, 2.32, -0.32);
      bit(new THREE.CylinderGeometry(0.42, 0.42, 0.07, 10), 0x3a2c66, 0, 2.5, 0); bit(new THREE.CylinderGeometry(0.27, 0.3, 0.42, 10), 0x3a2c66, 0, 2.72, 0);
      bit(new THREE.TorusGeometry(0.38, 0.09, 5, 12).rotateX(Math.PI / 2), 0xff6a5c, 0, 1.92, 0);
      for (const side of [-1, 1]) bit(new THREE.CylinderGeometry(0.035, 0.05, 0.9, 4), 0x6b4a3a, side * 0.75, 1.75, 0).rotation.z = -side * 1.1;
      return { root, update(f, t) {
        const gone = f.stage ? Math.max(0.01, (f.life - f.age) / 0.4) : Math.max(0.01, burst(t * 18));
        man.scale.set(1, gone, 1);
        man.rotation.z = Math.sin(f.age * 4) * 0.07; // it waves about to be noticed
      } };
    }
    case 'orb': {
      const core = add(part(new THREE.IcosahedronGeometry(0.4, 1), 0xffffff, 1, 0, UP + 0.4)), shell = add(part(new THREE.IcosahedronGeometry(0.7, 1), color, 0.45, 0, UP + 0.4));
      add(circle(ORB_RADIUS, color));
      const arc = add(part(new THREE.CylinderGeometry(0.07, 0.07, 1, 4).rotateX(Math.PI / 2).translate(0, 0, -0.5), 0xffffff));
      arc.position.y = UP + 0.4;
      return { root, update(f, t) {
        shell.scale.setScalar(1 + Math.sin(f.age * 31) * 0.14);
        shell.rotation.set(f.age * 5, f.age * 7, 0);
        core.material.opacity = Math.min(1, (1 - t) * 8);
        const g = w.golem, near = g && distance(f, g) - 1.2 <= ORB_RADIUS * f.size;
        arc.visible = !!near && f.stage > 0 && f.age - f.stage * 0.8 < 0.16;
        if (g) { arc.rotation.y = f.angle - angleTo(f, g); arc.scale.z = distance(f, g); }
      } };
    }
    case 'overcharge': {
      const sparks = spread(6).map(i => { const s = add(part(new THREE.OctahedronGeometry(0.13).scale(0.6, 1.8, 0.6), i % 2 ? color : 0xffffff)); return { s, i }; });
      return { root, update(f, t) {
        for (const { s, i } of sparks) { const a = f.age * 5 + i * 1.047; s.position.set(Math.sin(a) * 0.85, 0.5 + ((f.age * 1.3 + i * 0.4) % 1.9), Math.cos(a) * 0.85); s.material.opacity = Math.min(1, (1 - t) * 8); }
      } };
    }
    case 'bubble': {
      const skin = add(part(new THREE.SphereGeometry(1.35, 20, 14), color, 0.18, 0, UP)), rim = add(part(new THREE.TorusGeometry(1.35, 0.035, 5, 40), 0xeafaff, 0.6, 0, UP));
      const shine = add(part(new THREE.SphereGeometry(0.2, 8, 6).scale(1.5, 0.8, 0.5), 0xffffff, 0.7, -0.6, UP + 0.75, 0.85));
      return { root, update(f, t) {
        const left = f.life - f.age, blink = left < 2 ? 0.6 + 0.4 * Math.sin(f.age * 18) : 1;
        skin.scale.set(1 + Math.sin(f.age * 3) * 0.03, 1 - Math.sin(f.age * 3) * 0.03, 1);
        skin.material.opacity = 0.18 * blink * Math.min(1, t * 40);
        rim.material.opacity = shine.material.opacity = 0.6 * blink;
      } };
    }
    case 'jet': {
      const stream = add(part(new THREE.CylinderGeometry(0.5, 0.16, JET_RANGE, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -JET_RANGE / 2), color, 0.6, 0, UP + 0.2));
      const core = add(part(new THREE.CylinderGeometry(0.22, 0.07, JET_RANGE, 6, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -JET_RANGE / 2), 0xf0fbff, 0.8, 0, UP + 0.2));
      return { root, update(f, t) {
        const g = w.golem, far = g && turnBetween(angleTo(f, g), f.angle) < 0.3 ? Math.min(1, distance(f, g) / JET_RANGE) : 1;
        for (const s of [stream, core]) { s.scale.set(1 + Math.sin(f.age * 40) * 0.12, 1, far * burst(t * 8)); s.rotation.z = f.age * 12; }
        stream.material.opacity = 0.55 * Math.min(1, (1 - t) * 8);
        core.material.opacity = 0.8 * Math.min(1, (1 - t) * 8);
      } };
    }
    case 'nature': {
      add(circle(VINE_RADIUS, color));
      const vines = spread(9).map(i => {
        const a = (i / 9) * Math.PI * 2, v = add(new THREE.Group()), stem = vine(2 + ((i * 0.618) % 1) * 1.4, -0.8, i % 2 ? 0x4f9a48 : color, i);
        v.add(stem);
        for (const k of [1, 2, 3]) { const thorn = solid(new THREE.ConeGeometry(0.09, 0.36, 4), 0xe8f5b0, 0.4); thorn.position.set(0.15 * (k % 2 ? 1 : -1), k * 0.55, 0); thorn.rotation.z = k % 2 ? -1.2 : 1.2; v.add(thorn); }
        v.position.set(Math.sin(a) * 1.7, 0, Math.cos(a) * 1.7);
        v.rotation.y = a - Math.PI / 2; // each leans in to grip
        return v;
      });
      return { root, update(f, t) { vines.forEach((v, i) => { v.scale.set(1, Math.max(0.01, burst(t * 9 - i * 0.05) * Math.min(1, (1 - t) * 7)), 1); v.rotation.x = Math.sin(f.age * 5 + i) * 0.06; }); } };
    }
    case 'bloom': case 'raingarden': {
      const wide = kind === 'bloom' ? BLOOM_RADIUS : GARDEN_RADIUS;
      add(circle(wide, color));
      const ground = add(part(new THREE.CircleGeometry(wide, 36).rotateX(-Math.PI / 2), kind === 'bloom' ? 0x9be88a : color, 0.2, 0, 0.05));
      const flowers = spread(kind === 'bloom' ? 7 : 12).map(i => {
        const main = kind === 'bloom' && i === 0, a = i * 2.4, far = main ? 0 : wide * (0.45 + 0.45 * ((i * 0.618) % 1)), f1 = add(flower(main ? 8 : 5, main ? 1.1 : 0.42, i % 3 ? color : 0xfff1f8, 0xffe27a));
        f1.position.set(Math.sin(a) * far, main ? 0.3 : 0.18, Math.cos(a) * far);
        return f1;
      });
      return { root, update(f, t) {
        ground.material.opacity = 0.22 * fadeEnds(t);
        flowers.forEach((x, i) => { x.scale.setScalar(Math.max(0.01, burst(t * 9 - i * 0.12) * Math.min(1, (1 - t) * 8))); x.rotation.y = i + f.age * 0.4; });
      } };
    }
    case 'sprout': {
      const plant = add(new THREE.Group());
      const stem = solid(new THREE.CylinderGeometry(0.09, 0.14, 0.9, 6).translate(0, 0.45, 0), 0x8a6a45, 0.1), leaves = new THREE.Group(), crown = new THREE.Group();
      for (const side of [-1, 1]) { const leaf = solid(new THREE.SphereGeometry(0.34, 7, 5).scale(1, 0.28, 0.6).translate(side * 0.36, 0.95, 0), color, 0.35); leaf.rotation.z = side * 0.3; leaves.add(leaf); }
      for (const i of spread(4)) { const ball = solid(new THREE.IcosahedronGeometry(0.42, 0), i % 2 ? color : 0x6fbf52, 0.25); ball.position.set(Math.sin(i * 1.57) * 0.3, 1.05 + (i % 2) * 0.3, Math.cos(i * 1.57) * 0.3); crown.add(ball); }
      const face = [-0.09, 0.09].map(x => { const eye = solid(new THREE.IcosahedronGeometry(0.035, 0), 0x2b2257, 0); eye.position.set(x, 0.62, -0.13); return eye; });
      plant.add(stem, leaves, crown, ...face);
      const acorn = add(new THREE.Group()), nut = solid(new THREE.IcosahedronGeometry(0.17, 0), 0xb9803f, 0.35), cap = solid(new THREE.SphereGeometry(0.18, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0x6b4a2a, 0.2);
      acorn.add(nut, cap);
      return { root, update(f, t) {
        crown.visible = !!f.grown;
        leaves.visible = !f.grown;
        const flight = (f.age % ACORN_EVERY) / ACORN_FLIGHT, thrown = f.age >= ACORN_EVERY && flight < 1, g = w.golem;
        plant.scale.setScalar(Math.max(0.01, burst(t * 16) * Math.min(1, (1 - t) * 16)));
        plant.rotation.x = thrown ? -0.35 * (1 - flight) : Math.sin(f.age * 3) * 0.08;
        acorn.visible = thrown && !!g;
        if (!g) return;
        plant.rotation.y = f.angle - angleTo(f, g);
        const way = f.angle - angleTo(f, g), far = (distance(f, g) * flight) / f.size;
        acorn.position.set(-Math.sin(way) * far, 1 + Math.sin(flight * Math.PI) * 1.6, -Math.cos(way) * far);
        acorn.rotation.x = f.age * 12;
      } };
    }
    case 'wildfire': {
      add(circle(WILDFIRE_RADIUS, color));
      const flames = spread(20).map(i => {
        const a = i * 2.4, far = WILDFIRE_RADIUS * Math.sqrt(i / 20), brush = i % 3 === 0, m = add(solid(new THREE.ConeGeometry(0.3 + (i % 3) * 0.1, brush ? 0.8 : 1.5, 5).translate(0, brush ? 0.4 : 0.75, 0), brush ? 0x4f8a3e : i % 2 ? color : 0xffd36a, brush ? 0.1 : 0.9));
        m.position.set(Math.sin(a) * far, 0, Math.cos(a) * far);
        return { m, far, brush };
      });
      return { root, update(f, t) { flames.forEach(({ m, far, brush }, i) => { const up = burst(t * 6 - far * 0.2) * Math.min(1, (1 - t) * 6); m.scale.set(1, Math.max(0.01, up * (brush ? 1 : 0.8 + Math.sin(f.age * 13 + i * 2) * 0.35)), 1); }); } };
    }
    case 'thornwall': {
      const stems = spread(11).map(i => {
        const v = add(new THREE.Group()), x = ((i - 5) / 10) * (WALL_WIDTH - 0.5);
        v.add(vine(2 + ((i * 0.618) % 1) * 0.9, i % 2 ? 0.7 : -0.7, i % 2 ? 0x4f9a48 : color, i));
        for (const k of [1, 2, 3, 4]) { const thorn = solid(new THREE.ConeGeometry(0.1, 0.5, 4), 0xe8f5b0, 0.4); thorn.position.set((k % 2 ? 0.2 : -0.2), k * 0.45, (k % 3) * 0.12 - 0.12); thorn.rotation.set(-1.1, 0, k % 2 ? -0.9 : 0.9); v.add(thorn); }
        v.position.set(x, 0, (i % 2) * 0.3 - 0.15);
        return v;
      });
      return { root, update(_, t) { stems.forEach((v, i) => { v.scale.y = Math.max(0.01, burst(t * 14 - (i % 4) * 0.15) * Math.min(1, (1 - t) * 10)); }); } };
    }
    case 'petalstorm': {
      add(circle(PETAL_RADIUS, color));
      const petals = spread(34).map(i => ({ m: add(part(new THREE.CircleGeometry(0.2, 5).scale(1, 0.6, 1), i % 4 ? color : 0xfff1f8, 0.95)), i, far: PETAL_RADIUS * (0.35 + 0.6 * ((i * 0.618) % 1)) }));
      return { root, update(f, t) {
        for (const { m, i, far } of petals) {
          const a = f.age * (3.4 - far * 0.35) + i * 2.4;
          m.position.set(Math.sin(a) * far, 0.4 + ((i * 0.37) % 1) * 2.4 + Math.sin(f.age * 3 + i) * 0.2, Math.cos(a) * far);
          m.rotation.set(f.age * 5 + i, a, f.age * 3);
          m.material.opacity = 0.9 * fadeEnds(t);
        }
      } };
    }
    case 'winterrose': {
      add(circle(ROSE_RADIUS, color));
      const rose = add(new THREE.Group());
      for (const [n, size, tilt, up] of [[7, 1.9, 0.25, 0.2], [6, 1.4, 0.7, 0.5], [4, 0.9, 1.1, 0.8]]) for (const i of spread(n)) {
        const p = solid(new THREE.SphereGeometry(size * 0.5, 6, 4).scale(0.65, 0.16, 1).translate(0, 0, -size * 0.5), up > 0.6 ? 0xffffff : color, 0.55);
        p.rotation.set(tilt, (i / n) * Math.PI * 2 + up, 0, 'YXZ');
        p.position.y = up;
        rose.add(p);
      }
      return { root, update(f) {
        const after = f.age - ROSE_DELAY; // closed, then open, then it bursts outwards
        rose.scale.setScalar(Math.max(0.01, f.stage ? (1.1 + burst(after * 3) * 0.7) * Math.max(0, 1 - after / 0.8) : burst(f.age * 1.4)));
        rose.rotation.y = f.age * (f.stage ? 5 : 1.2);
      } };
    }
    case 'stormbees': {
      const bees = spread(12).map(i => {
        const b = add(new THREE.Group()), body = solid(new THREE.SphereGeometry(0.17, 6, 5).scale(0.8, 0.8, 1.35), i % 2 ? color : 0xffc23a, 0.6), band = solid(new THREE.TorusGeometry(0.135, 0.045, 4, 8), 0x2b2257, 0);
        const wings = [-1, 1].map(side => part(new THREE.CircleGeometry(0.17, 6).scale(1, 0.55, 1).rotateX(-Math.PI / 2).translate(side * 0.18, 0.14, 0), 0xf4fbff, 0.7));
        b.add(body, band, ...wings);
        return { b, wings, i };
      });
      return { root, update(f, t) {
        for (const { b, wings, i } of bees) {
          const a = f.age * (4 + (i % 3)) + i * 2.1, far = (0.7 + (i % 4) * 0.35) * (f.stage ? 1.25 : 0.8);
          b.position.set(Math.sin(a) * far, 1.3 + Math.sin(f.age * 6 + i * 1.3) * 0.7, Math.cos(a) * far);
          b.rotation.y = a + Math.PI / 2;
          wings.forEach((x, k) => { x.rotation.z = (k ? -1 : 1) * Math.sin(f.age * 50 + i) * 0.6; });
          b.visible = t < 0.96;
        }
      } };
    }
    case 'rocks': {
      const mark = add(part(new THREE.CircleGeometry(ROCKS_RADIUS, 36).rotateX(-Math.PI / 2), color, 0.3, 0, 0.06));
      add(circle(ROCKS_RADIUS, color));
      const stones = spread(6).map(i => {
        const a = i * 2.4, far = i ? 0.8 + (i % 3) * 0.6 : 0, s = add(solid(boulder(i ? 0.6 : 1, 0.4, i), 0xb09078, 0.15));
        s.position.set(Math.sin(a) * far, 0, Math.cos(a) * far);
        return s;
      });
      return { root, update(f) {
        const wait = ROCKS_DELAY - f.age;
        mark.material.opacity = 0.15 + Math.min(0.4, f.age * 0.25);
        stones.forEach((s, i) => { s.position.y = Math.max(0.3, wait * 26 + i * 0.5 * Math.max(0, wait * 4)); s.visible = wait < 0.7; s.rotation.x = Math.max(0, wait) * 5 + i; });
      } };
    }
  }
}

/** Lasting spells that glow only a little. */
const SOFT: ReadonlySet<SpellKind> = new Set(['stone', 'steam', 'phoenix', 'tailwind', 'overcharge', 'bubble', 'bloom', 'sprout', 'snowman', 'raingarden', 'petalstorm',
  'stillness', 'doom', 'eclipse', 'barkskin', 'tether', 'heartwood', 'lantern', 'mine', 'lighthouse', 'parry', 'ancestor', 'bonewall', 'whisper', 'procession']);

/** Draws every spell in the world: one look per spell, plus shared particles and one shared light. */
export class SpellView {
  readonly root = new THREE.Group();
  private readonly looks = new Map<number, Look>();
  private readonly dust = new Particles();
  private boss: World['golem'] = null;
  private readonly light = new THREE.PointLight(0xffffff, 0, 16, 1.4);

  constructor() { this.root.add(this.dust.points, this.light); }

  /** How many spells are drawn, and how many particles are alive. */
  get count(): number { return this.looks.size; }
  get particles(): number { return this.dust.alive; }
  set density(v: number) { this.dust.density = v; }

  draw(w: World, dt: number): void {
    let flare = 0;
    for (const e of w.effects) {
      const seen = seenBy(w, e);
      let look = this.looks.get(e.id);
      this.boss = seen.golem;
      if (!look) {
        look = build(e.kind, e, seen);
        this.looks.set(e.id, look);
        this.root.add(look.root);
      }
      look.root.position.set(e.x, 0, e.z);
      look.root.rotation.y = -e.angle - ((look.root.userData.bend as number) ?? 0);
      look.root.scale.setScalar(Math.max(0.45, e.size));
      look.update(e, Math.min(1, e.age / e.life), seen);
      if (!w.paused) this.shed(e, dt);
      const bright = SOFT.has(e.kind) ? 3 : 13 * Math.max(0.15, 1 - e.age / Math.min(e.life, 1.2));
      if (bright > flare) {
        flare = bright;
        this.light.color.setHex(colorOf(e.kind));
        this.light.position.set(e.x, 2, e.z);
      }
    }
    this.light.intensity = flare;
    const alive = new Set(w.effects.map(e => e.id));
    for (const [id, look] of this.looks) if (!alive.has(id)) this.remove(id, look);
    if (!w.paused) this.dust.step(dt);
  }

  /** Breath pouring out of a mouth. It falls to the ground anywhere from near its feet to the end of its `reach`, so it fills all of the ground it hurts. */
  flame(from: { x: number; y: number; z: number }, angle: number, reach: number, dt: number, look: { colors?: [number, number]; spread?: number } = {}): void {
    const [c1, c2] = look.colors ?? [0xff7a1a, 0xffd36a], spread = look.spread ?? 0.7;
    for (let i = this.dust.howMany(520 * dt); i > 0; i--) {
      const a = angle + (Math.random() - 0.5) * spread, v = 15 * (0.5 + Math.random() * 0.7), y = from.y + (Math.random() - 0.5) * 0.7;
      const lands = reach * (0.3 + Math.random() * 0.7) / v; // seconds until it touches the ground
      this.dust.add(from.x, y, from.z, i % 3 ? c1 : c2, 0.8, 0.4, 0.75, -1.2, Math.sin(a) * v, (0.3 - y) / lands + 0.6 * lands, -Math.cos(a) * v);
    }
  }

  /** Specks thrown out around a spot, such as leaves, foam or splinters. `n` may be a rate times the frame's length. */
  scatter(x: number, y: number, z: number, n: number, look: { colors: number[]; width: number; speed: number; size: number; life: number; pull: number; vx?: number; vy?: number; vz?: number }): void {
    const { colors, width, speed, size, life, pull, vx = 0, vy = 0, vz = 0 } = look, off = () => (Math.random() - 0.5) * width;
    for (let i = this.dust.howMany(n); i > 0; i--) this.dust.add(x + off(), y + off() * 0.4, z + off(), colors[i % colors.length], speed, size, life, pull, vx, vy, vz);
  }

  /** Embers drifting up around somewhere hot. */
  embers(x: number, z: number, dt: number): void {
    for (let i = this.dust.howMany(34 * dt); i > 0; i--)
      this.dust.add(x + (Math.random() - 0.5) * 6, 0.5 + Math.random() * 2, z + (Math.random() - 0.5) * 6, i % 2 ? 0xff8a2a : 0xffc060, 0.5, 0.1, 1.6, 1.6);
  }

  /** Sparks from a wizard's hand when a spell becomes ready, or grey smoke when it fizzles. */
  puff(p: Player, kind: SpellKind | null): void {
    const at = ahead(p, p.aim + 0.9, 0.6);
    for (let i = 0; i < 26; i++)
      this.dust.add(at.x, 1.8, at.z, kind ? colorOf(kind) : 0x8d86a0, kind ? 2.6 : 1, kind ? 0.09 : 0.2, kind ? 0.6 : 1, kind ? -2 : 0.8);
  }

  private remove(id: number, { root }: Look) {
    this.looks.delete(id);
    this.root.remove(root);
    root.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
  }

  /** Particles that come off a spell while it lasts. */
  private shed(e: Effect, dt: number) {
    const color = colorOf(e.kind), size = Math.max(0.45, e.size), fresh = e.age <= dt * 1.5;
    const around = (n: number, radius: number, high: number, speed: number, big: number, life: number, pull: number, tint = color) => {
      for (let i = this.dust.howMany(n); i > 0; i--) {
        const a = Math.random() * Math.PI * 2, far = Math.sqrt(Math.random()) * radius * size;
        this.dust.add(e.x + Math.sin(a) * far, Math.random() * high + 0.1, e.z + Math.cos(a) * far, tint, speed, big, life, pull);
      }
    };
    /** A spray inside the cone in front of the spell. */
    const spray = (n: number, speed: number, wide: number, big: number, pull: number) => {
      for (let i = this.dust.howMany(n); i > 0; i--) {
        const a = e.angle + (Math.random() - 0.5) * wide, v = speed * (0.4 + Math.random() * 0.6);
        this.dust.add(e.x + Math.sin(a), UP * Math.random() + 0.4, e.z - Math.cos(a), color, 0.8, big, 0.55, pull, Math.sin(a) * v, Math.random(), -Math.cos(a) * v);
      }
    };
    if (isSignature(e.kind)) return shedSignature(e.kind, e, dt, fresh, { around, spray });
    switch (e.kind) {
      case 'fire':
        if (!e.stage) around(130 * dt, 0.3, 1.4, 0.8, 0.22, 0.4, 1.5);
        else if (e.age <= dt * 1.5) { around(90, 1, 1.6, 8, 0.2, 0.7, -6); around(30, 1, 1.5, 2.5, 0.5, 0.9, 1.5, 0x6b4a5e); }
        break;
      case 'stone': around(14 * dt, 1.5, 1.8, 0.2, 0.07, 0.8, 0.8); break;
      case 'wind': if (fresh) spray(80, 17, 1, 0.1, 0); break;
      case 'sandstorm': if (e.age < 0.4) spray(700 * dt, 15, 1.1, 0.16, -1); break;
      case 'frost': if (fresh) spray(110, 15, 0.75, 0.13, -3); break;
      case 'water': { // spray thrown up along the front of the wave
        const d = Math.min(SURF_RANGE * size, SURF_SPEED * e.age), sin = Math.sin(e.angle), cos = Math.cos(e.angle);
        for (let i = this.dust.howMany(260 * dt); i > 0; i--) {
          const lateral = (Math.random() - 0.5) * 2 * SURF_HALF * size;
          this.dust.add(e.x + sin * d + cos * lateral, 0.6 + Math.random() * 1.8, e.z - cos * d + sin * lateral, i % 3 ? color : 0xf0fbff, 1.4, 0.16, 0.6, -5);
        }
        break;
      }
      case 'wisps': around(46 * dt, 0.8, 1.8, 0.5, 0.12, 0.5, 0.6); break;
      case 'phoenix': around(20 * dt, 1.4, 2.8, 0.4, 0.1, 0.8, 1); break;
      case 'boulder': around(60 * dt, 0.7, 0.4, 1.5, 0.2, 0.6, -1, 0xc9ab8d); break;
      case 'quake': if (fresh) around(150, QUAKE_RADIUS, 0.4, 4, 0.22, 0.8, -6, 0xc9ab8d); break;
      case 'tailwind': around(26 * dt, 0.8, 1.2, 0.8, 0.07, 0.5, 0.5); break;
      case 'windblade': around(80 * dt, 0.7, 1.4, 1, 0.09, 0.35, 0); break;
      case 'icelance': around(e.stage ? 160 * dt : 120 * dt, e.stage ? 1.4 : 0.3, 1.8, e.stage ? 5 : 0.5, 0.11, 0.5, -3); break;
      case 'snowman': if (e.stage) around(500 * dt, 1, 2.4, 6, 0.16, 0.7, -6); else around(12 * dt, 1.1, 2.6, 0.3, 0.07, 1, -0.8); break;
      case 'orb': around(50 * dt, 0.9, 2, 2.5, 0.07, 0.3, 0); break;
      case 'overcharge': around(34 * dt, 0.9, 2, 1.2, 0.07, 0.35, 2); break;
      case 'bubble': around(9 * dt, 1.3, 2, 0.3, 0.09, 1, 0.9); break;
      case 'jet': { // spray where the stream lands
        const g = this.boss, far = g && turnBetween(angleTo(e, g), e.angle) < 0.3 ? Math.min(JET_RANGE, distance(e, g) - 0.8) : JET_RANGE, at = ahead(e, e.angle, far);
        for (let i = this.dust.howMany(200 * dt); i > 0; i--) this.dust.add(at.x, UP + 0.2, at.z, i % 3 ? color : 0xf0fbff, 4, 0.14, 0.5, -6);
        break;
      }
      case 'nature': if (fresh) around(80, VINE_RADIUS, 0.6, 4, 0.16, 0.7, -5, 0x8a6a45); else around(24 * dt, VINE_RADIUS, 2.2, 0.6, 0.1, 0.8, -0.6); break;
      case 'bloom': around(34 * dt, BLOOM_RADIUS, 0.4, 0.3, 0.12, 1.3, 1.3, Math.random() < 0.5 ? color : 0xb6f59a); break;
      case 'sprout': around(6 * dt, 0.5, 1.2, 0.4, 0.09, 0.9, -0.5); break;
      case 'wildfire': around(120 * dt, WILDFIRE_RADIUS, 1.2, 1, 0.18, 0.6, 2.6, Math.random() < 0.7 ? color : 0xffd36a); break;
      case 'thornwall':
        for (let i = this.dust.howMany(30 * dt); i > 0; i--) {
          const along = (Math.random() - 0.5) * WALL_WIDTH * size;
          this.dust.add(e.x + Math.cos(e.angle) * along, Math.random() * 1.8, e.z + Math.sin(e.angle) * along, color, 0.5, 0.12, 0.8, -0.8);
        }
        break;
      case 'petalstorm': around(50 * dt, PETAL_RADIUS, 2.4, 1.2, 0.1, 0.8, 0.3); break;
      case 'winterrose': if (e.stage && e.age - ROSE_DELAY <= dt * 1.5) around(130, ROSE_RADIUS * 0.6, 1.6, 7, 0.15, 0.8, -4); else around(30 * dt, ROSE_RADIUS, 1, 0.4, 0.09, 0.8, 0.8); break;
      case 'stormbees': around(50 * dt, 1.3, 2.2, 1.5, 0.06, 0.3, 0); break;
      case 'raingarden': around(130 * dt, GARDEN_RADIUS, 5, 0.3, 0.07, 0.6, -10, 0x9fdcff); break;
      case 'geyser':
        if (e.stage) around(220 * dt, GEYSER_RADIUS * 0.4, 6, 3, 0.18, 0.7, -3);
        else around(40 * dt, GEYSER_RADIUS, 0.3, 0.8, 0.1, 0.6, 1);
        break;
      case 'glacier': if (e.stage && e.age - GLACIER_DELAY <= dt * 1.5) around(100, GLACIER_RADIUS, 2, 5, 0.14, 0.9, -2); break;
      case 'mudpit': around(24 * dt, MUD_RADIUS, 0.4, 0.4, 0.14, 0.9, 1.2, 0x7a5a3a); break;
      case 'waterspout': around(160 * dt, 1.1, 3.5, 2, 0.14, 0.6, 3); break;
      case 'thunderstorm': around(120 * dt, STORM_RADIUS, 6, 0.5, 0.07, 0.5, -12); if (e.stage && e.age - e.stage * 0.8 <= dt * 1.5) around(60, 1.2, 4, 7, 0.16, 0.5, -1, 0xfff6a8); break;
      case 'storm': if (fresh) spray(50, 24, 0.12, 0.1, -2); break;
      case 'blast': if (fresh) spray(160, 12, 2.6, 0.22, -7); break;
      case 'steam': around(26 * dt, 4.6, 0.6, 0.3, 0.4, 1.8, 0.8); break;
      case 'firewhirl': around(150 * dt, 1.2, 3, 2, 0.2, 0.6, 4); break;
      case 'tornado': around(110 * dt, 3, 4.5, 2.5, 0.12, 0.9, 3); break;
      case 'blizzard': around(230 * dt, BLIZZARD_RADIUS, 4.5, 1.6, 0.11, 1, -4.5); break;
      case 'hail': around(26 * dt, HAIL_RADIUS, 1, 2.5, 0.09, 0.5, -4); break;
      case 'lavawall': case 'icewall':
        for (let i = this.dust.howMany(60 * dt); i > 0; i--) {
          const along = (Math.random() - 0.5) * WALL_WIDTH * size;
          this.dust.add(e.x + Math.cos(e.angle) * along, Math.random() * 1.6, e.z + Math.sin(e.angle) * along, color, 0.5, 0.15, 0.8, e.kind === 'lavawall' ? 2.5 : -0.6);
        }
        break;
      case 'rocks':
        if (e.stage && e.age - ROCKS_DELAY <= dt * 1.5) around(110, 2.4, 0.6, 6, 0.28, 0.9, -7, 0xc9ab8d);
        else if (!e.stage) around(22 * dt, ROCKS_RADIUS, 0.3, 0.6, 0.09, 0.6, 1);
        break;
    }
  }
}
