import { elementsOf, isSignature, isSpell, mixOf, type CastId, type SpellKind } from '../spells';
import { ahead, angleTo, distance, evading, standing, turnBetween } from './combat';
import { nearestFoe, rivals } from './duel';
import { BLIZZARD_RADIUS, GEYSER_RADIUS, GLACIER_RADIUS, HAIL_RADIUS, MUD_RADIUS, ORB_RADIUS, PETAL_RADIUS, ROCKS_RADIUS, ROSE_RADIUS, STORM_RADIUS, VINE_RADIUS, WHIRL_RADIUS, WILDFIRE_RADIUS, WORN } from './effects';
import { loadout, type Loadout } from './loadout';
import { STAR_REACH, covered, solidsOf } from './places';
import { ECLIPSE_RADIUS, FOREST_RADIUS, MINE_RADIUS, RUNESTORM_RADIUS, STILL_RADIUS } from './signatures';
import { SPECS } from './spellbook';
import { SPELLS } from '../spells';
import { RING_REACH, SWEEP_REACH } from './weapons';
import { cast, refusal, type Input, type Player, type World } from './world';

export type ShadowSkill = 'gentle' | 'fair' | 'fierce';
interface Level {
  id: ShadowSkill; name: string; text: string;
  /** How accurately it casts, and the seconds between two casts. */
  quality: number; every: number;
  /** The share of what comes at it that it sees coming, of the time that it uses its weapon, and of the pairs of spells it merges. */
  sees: number; strikes: number; merges: number;
  /** How far its aim wanders, and how quickly it turns, in radians. */
  wanders: number; turns: number;
}
export const SHADOW_SKILLS: readonly Level[] = [
  { id: 'gentle', name: 'Gentle', text: 'Casts slowly and seldom dodges.', quality: 0.68, every: 6, sees: 0.25, strikes: 0.35, merges: 0, wanders: 0.16, turns: 2.5 },
  { id: 'fair', name: 'Fair', text: 'Plays like someone who knows their spells.', quality: 0.8, every: 4.3, sees: 0.5, strikes: 0.6, merges: 0.3, wanders: 0.08, turns: 4 },
  { id: 'fierce', name: 'Fierce', text: 'Casts fast, dodges most things and takes the star.', quality: 0.9, every: 3, sees: 0.8, strikes: 0.85, merges: 0.6, wanders: 0.03, turns: 7 },
];

/** How near to be for a spell that doesn't reach far. The rest are cast from about eight steps away. */
const CLOSE: Partial<Record<SpellKind, number>> = { quake: 6, runestorm: 5.5, dash: 6, volley: 5, wind: 7, frost: 8, tether: 8, jet: 8, heartwood: 5, mine: 7, sandstorm: 6, petalstorm: 3.5 };
/** What is best let go only when something is about to hit. */
const SAVED: ReadonlySet<SpellKind> = new Set(['parry', 'stone', 'bubble', 'bonewall']);
/** What doesn't have to be aimed. */
const UNAIMED: ReadonlySet<SpellKind> = new Set(['phoenix', 'tailwind', 'snowman', 'overcharge', 'bubble', 'bloom', 'sprout', 'wisps', 'barkskin', 'rewind', 'lantern', 'lighthouse', 'ancestor', 'procession', 'petalstorm', 'raingarden', 'steam', 'heartwood', 'quake', 'runestorm']);
/** What to walk out of, and how wide it is. */
const ZONES: Partial<Record<SpellKind, number>> = {
  blizzard: BLIZZARD_RADIUS, hail: HAIL_RADIUS, rocks: ROCKS_RADIUS, geyser: GEYSER_RADIUS, glacier: GLACIER_RADIUS, mudpit: MUD_RADIUS, thunderstorm: STORM_RADIUS, nature: VINE_RADIUS,
  wildfire: WILDFIRE_RADIUS, winterrose: ROSE_RADIUS, stillness: STILL_RADIUS, eclipse: ECLIPSE_RADIUS, orb: ORB_RADIUS, heartwood: FOREST_RADIUS, petalstorm: PETAL_RADIUS, runestorm: RUNESTORM_RADIUS, firewhirl: WHIRL_RADIUS + 1, mine: MINE_RADIUS,
};
const KEEPS_AWAY = 8, NOTICES = 0.7, MISSES = 1.7, LAST_MOMENT = 0.22, CHANTS = 1.8, HURT = 0.4;

type Spot = { x: number; z: number };
/** Something of a rival's that flies this way: how soon it is here, and which way to step. */
interface Threat { soon: number; way: number }

/** A wizard that the game plays itself, for a duel with nobody else around. It sees, moves and casts like a player, and obeys the same rules. */
export class Shadow {
  private readonly level: Level;
  private aim: number | null = null;
  private nextCast = 2;
  /** Whether it is using its weapon, which way it circles, and when it thinks about both again. */
  private strikes = false;
  private circles = 1;
  private thinks = 0;
  private heldSince = 0;
  /** Where everything that flies was a moment ago, and whether the shadow has noticed it. */
  private flying = new Map<number, Spot & { time: number; seen: boolean }>();

  constructor(skill: ShadowSkill, private readonly random: () => number) { this.level = SHADOW_SKILLS.find(s => s.id === skill)!; }

  /** What it does now. It casts by itself. */
  play(w: World, p: Player): Input {
    const foe = nearestFoe(w, p), { level } = this;
    if (!foe || !standing(p)) return { ...STILL, aim: p.aim };
    const since = Math.min(0.1, w.time - (this.last ?? w.time)), far = distance(p, foe), held = p.staff[0], threat = this.threat(w, p);
    this.last = w.time;
    if (w.time >= this.thinks) {
      this.strikes = loadout(p.kit) !== null && this.random() < level.strikes;
      if (this.random() < 0.4) this.circles *= -1;
      this.thinks = w.time + 1 + this.random();
    }
    this.turn(p, foe, since, w.time);
    const hidden = covered(w.land, p, foe), hurt = p.hp < p.maxHp * HURT, striking = this.strikes && !hidden;
    const way = this.walk(w, p, foe, { far, hidden, threat, striking, hurt });
    const dodge = threat !== null && threat.soon <= LAST_MOMENT && p.dodgeWait <= 0 && !evading(w, p);
    const input: Input = {
      ...STILL, aim: this.aim!, dodge, strike: striking && !held, chanting: w.time > this.nextCast - CHANTS,
      moveX: way.x * Math.cos(this.aim!) + way.z * Math.sin(this.aim!), moveZ: way.x * Math.sin(this.aim!) - way.z * Math.cos(this.aim!),
    };
    if (w.time >= this.nextCast && p.castPause <= 0 && p.frozen <= 0 && p.staff.length < 2) this.cast(w, p, foe);
    if (held) this.release(w, p, foe, input, { far, hidden, threat });
    return input;
  }
  private last: number | null = null;

  /** Its eyes follow the rival, a little late and never perfectly. */
  private turn(p: Player, foe: Player, dt: number, time: number) {
    const { wanders, turns } = this.level, to = angleTo(p, foe) + Math.sin(time * 1.3) * wanders + Math.sin(time * 2.9) * wanders * 0.5;
    this.aim ??= p.aim;
    const off = Math.atan2(Math.sin(to - this.aim), Math.cos(to - this.aim));
    this.aim += Math.sign(off) * Math.min(Math.abs(off), turns * dt);
  }

  /** The soonest thing that is about to hit it, if it has noticed. Speeds are judged by watching, as a player does. */
  private threat(w: World, p: Player): Threat | null {
    let first: Threat | null = null;
    const now = new Map<number, Spot & { time: number; seen: boolean }>();
    for (const e of [...w.effects, ...w.strikes]) {
      if (!rivals(w, e.by, p.id) || WORN.has(e.kind as SpellKind)) continue;
      const was = this.flying.get(e.id), seen = was?.seen ?? this.random() < this.level.sees, dt = was ? w.time - was.time : 0;
      now.set(e.id, { x: e.x, z: e.z, time: w.time, seen });
      if (!was || !seen || dt <= 0) continue;
      const vx = (e.x - was.x) / dt, vz = (e.z - was.z) / dt, speed = Math.hypot(vx, vz), dx = p.x - e.x, dz = p.z - e.z;
      if (speed < 2) continue;
      const along = (dx * vx + dz * vz) / speed, aside = (dx * vz - dz * vx) / speed, soon = along / speed;
      if (along < 0 || Math.abs(aside) > MISSES || soon > NOTICES || (first && first.soon <= soon)) continue;
      const side = Math.abs(aside) > 0.3 ? Math.sign(aside) : this.circles;
      first = { soon, way: Math.atan2(vz * side, vx * side) }; // straight across its path, on the side it would miss anyway
    }
    this.flying = now;
    return first;
  }

  /** Which way to walk, as a direction in the arena. The first thing that matters decides. */
  private walk(w: World, p: Player, foe: Player, now: { far: number; hidden: boolean; threat: Threat | null; striking: boolean; hurt: boolean }): Spot {
    const to = (s: Spot, away = 1): Spot => { const d = distance(p, s) || 1; return { x: ((s.x - p.x) / d) * away, z: ((s.z - p.z) / d) * away }; };
    const centre = Math.hypot(p.x, p.z);
    if (centre > w.land.safe - 1) return to({ x: 0, z: 0 });
    if (now.threat) return { x: Math.cos(now.threat.way), z: Math.sin(now.threat.way) };
    const zone = w.effects.find(e => rivals(w, e.by, p.id) && ZONES[e.kind] !== undefined && this.flying.get(e.id)?.seen !== false && distance(e, p) < ZONES[e.kind]! * e.size + 0.3);
    if (zone) return this.inside(w, p, to(zone, -1));
    if (now.hurt && p.castPause > 0.6 && this.level.sees > 0.4 && !now.hidden) { // behind a stone while the staff recharges
      const stones = solidsOf(w.land).filter(s => !s.low).map(s => ahead(s, angleTo(foe, s), s.r + 1)).filter(s => Math.hypot(s.x, s.z) < w.land.safe - 1);
      const near = stones.sort((a, b) => distance(a, p) - distance(b, p))[0];
      if (near && distance(near, p) < 6) return distance(near, p) > 0.4 ? to(near) : { x: 0, z: 0 };
    }
    if (now.hidden) { // round the stone that is in the way
      const stone = solidsOf(w.land).filter(s => !s.low).sort((a, b) => distance(a, p) - distance(b, p))[0], a = angleTo(p, stone), side = Math.sin(angleTo(p, foe) - a) >= 0 ? 1 : -1;
      const turn = distance(p, stone) < stone.r + 1.2 ? 1.6 : 0.9;
      return this.inside(w, p, { x: Math.sin(a + side * turn), z: -Math.cos(a + side * turn) });
    }
    const held = p.staff[0]?.kind, who = loadout(p.kit)?.character.id, closeUp = now.striking && who === 'linden', keeps = now.striking && who === 'mora' ? RING_REACH - 0.5 : KEEPS_AWAY;
    if (this.level.id === 'fierce' && !closeUp && !(held && CLOSE[held]) && now.far < 10 && centre > STAR_REACH * 0.7 && centre < 7 && Math.hypot(foe.x, foe.z) > STAR_REACH && !now.hurt) return to({ x: 0, z: 0 });
    const want = held && CLOSE[held] ? CLOSE[held]! - 0.8 : closeUp ? SWEEP_REACH - 0.6 : keeps, ahead1 = to(foe), forward = now.far > want ? 1 : now.far < want - 2 ? -0.8 : 0;
    const round = 0.55 * this.circles;
    return this.inside(w, p, { x: ahead1.x * forward - ahead1.z * round, z: ahead1.z * forward + ahead1.x * round });
  }

  /** Bends a way that leads to the edge back along it. */
  private inside(w: World, p: Player, way: Spot): Spot {
    const r = Math.hypot(p.x, p.z), out = r ? (way.x * p.x + way.z * p.z) / r : 0;
    if (r < w.land.safe - 2.5 || out <= 0) return way;
    if (Math.abs(way.x * p.z - way.z * p.x) / r < 0.2) this.circles *= -1;
    return { x: way.x - (p.x / r) * out * 1.3, z: way.z - (p.z / r) * out * 1.3 };
  }

  private cast(w: World, p: Player, foe: Player) {
    const spell = this.choose(w, p, foe), { quality, every, id } = this.level;
    if (!spell) { this.nextCast = w.time + 0.5; return; }
    this.nextCast = w.time + every * (0.8 + this.random() * 0.4);
    this.heldSince = w.time;
    const accuracy = Math.max(0.4, Math.min(1, quality + (this.random() - 0.5) * 0.24));
    cast(w, { kind: 'judged', spell, quality: accuracy, mix: null, great: id === 'fierce' && this.random() < 0.15, hits: [], swapped: [] }, this.random, p);
  }

  private choose(w: World, p: Player, foe: Player): CastId | null {
    const l = loadout(p.kit), first = p.staff[0]?.kind, spells = l?.spells ?? SPELLS;
    let best: CastId | null = null, most = -Infinity;
    for (const { id } of spells) {
      if (refusal(w, p, id) || first === id) continue;
      const v = this.worth(w, p, foe, id, l) + this.random() * 7;
      if (v > most) { most = v; best = id; }
    }
    return best;
  }

  /** What a spell is worth now, counted in damage. */
  private worth(w: World, p: Player, foe: Player, id: CastId, l: Loadout | null): number {
    const missing = p.maxHp - p.hp, care = p.hp < p.maxHp * 0.45 ? 2 : 1, on = (kind: SpellKind) => w.effects.filter(e => e.kind === kind && e.by === p.id).length, body = foe.body!;
    const made = elementsOf(id), theirs = loadout(foe.kit), taken = theirs && made.length ? made.reduce((s, e) => s + theirs.taken[e], 0) / made.length : 1;
    const hurts = (SPECS[id].damage ?? 0) * (l?.power[id] ?? 1) * taken, chase = CLOSE[id] ? Math.max(0, distance(p, foe) - CLOSE[id]) * 1.5 : 0; // someone who runs is hard to get close to
    const value = hurts - (l?.cost[id] ?? 0) * 0.12 - chase;
    if (on(id) && (id === 'lantern' || id === 'mine' || id === 'ancestor' ? on(id) > 1 : WORN.has(id) || id === 'bonewall' || id === 'snowman' || id === 'sprout' || id === 'doom')) return -9;
    switch (id) {
      case 'frost': case 'nature': return value + 4;
      case 'storm': case 'orb': return value + (body.soakLeft > 1 ? 6 : 0);
      case 'icelance': return value + (body.slowLeft > 1 ? hurts * 0.9 : 0);
      case 'water': return value + 2;
      case 'overcharge': return value + 10;
      case 'tailwind': return value + 9;
      case 'snowman': case 'bubble': case 'barkskin': return value + 7 * care;
      case 'stone': return value + 5 * care;
      case 'parry': return 5 * care; // its damage only comes if something hits it
      case 'phoenix': return value + (care > 1 ? 26 : 4);
      case 'bloom': return value + Math.min(15, missing) * care;
      case 'tether': return value + Math.min(5, missing) * care;
      case 'heartwood': return value + Math.min(21, missing) * care;
      case 'rewind': return value + Math.max(0, Math.min(25, (p.trail[0]?.hp ?? 0) - p.hp)) * 1.3;
      case 'dash': return value + 3 * care;
      case 'flare': return value + 5;
      case 'stillness': return value + 9;
      case 'doom': return value + 6;
      case 'eclipse': case 'lighthouse': case 'procession': return value + 8;
      case 'ancestor': case 'bonewall': return value + 6 * care;
      case 'whisper': return value + 4;
      default: return value + (isSignature(id) ? 2 : 0);
    }
  }

  /** Lets go what it holds, once that is worth it. */
  private release(w: World, p: Player, foe: Player, input: Input, now: { far: number; hidden: boolean; threat: Threat | null }) {
    const [held, second] = p.staff, waited = w.time - this.heldSince, off = turnBetween(this.aim!, angleTo(p, foe));
    if (held.readyIn > 0) return;
    const merged = second && second.readyIn <= 0 && isSpell(held.kind) && isSpell(second.kind) && mixOf(held.kind, second.kind);
    const reach = CLOSE[held.kind] ?? 13;
    if (SAVED.has(held.kind)) { input.release = (now.threat !== null && now.threat.soon < 0.45) || waited > 4 || !!second; return; }
    if (held.kind === 'dash' && now.threat && now.threat.soon < 0.3) { input.release = true; input.dodge = false; return; }
    if (!UNAIMED.has(held.kind) && (now.hidden || off > 0.25 || now.far > reach)) return;
    if (UNAIMED.has(held.kind) && reach < 13 && now.far > reach) return;
    if (evading(w, foe) && waited < 6) return; // it would go right through
    if (merged && this.random() < this.level.merges) input.releaseAll = true;
    else input.release = true;
  }
}

const STILL: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, strike: false, chanting: false, drawing: false };
