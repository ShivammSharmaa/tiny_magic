import { elementsOf, isSignature, isSpell, mixOf, type MixId, type SpellId, type SpellKind } from '../spells';
import { loadout } from './loadout';
import { SIGNATURE_LIFE, beginSignature, moveSignature, throwBone } from './signatures';
import { ahead, angleTo, distance, end, heal, hurtGolem, interrupt, pushGolem, standing, turnBetween, wearing } from './combat';
import { BREACH_RADIUS, GOLEM_BODY, inLanes, rooted, slamRadius, type Golem } from './golem';
import { crack, freezeTide } from './mechanics';
import { covered, solidAt } from './places';
import { against, alliesOf, goesFor, nearestFoe, rivals, stepDuel, untouchable } from './duel';
import { ARENA_RADIUS, keepInside, type Player, type World } from './world';

export interface Effect {
  id: number; kind: SpellKind; x: number; z: number; angle: number; age: number; life: number; power: number; size: number;
  /** How far the effect has got: 1 once fire has exploded or rocks have landed, or the number of hailstones so far. */
  stage: number;
  /** The wizard who cast it. */
  by: number;
  /** A Sprout that water has turned into a tree. */
  grown?: boolean;
  /** A character's own spell: whether an element has changed it, which cast it came from, and whether that cast has landed. */
  twist?: boolean; cast?: number; landed?: boolean;
  /** In a duel, the rival it was sent at. */
  on?: number;
  /** How many more blows a procession takes the edge off. */
  guards?: number;
}

/** Seconds each spell lasts at full power. Instant spells stay briefly so they can be seen. */
const LIFE: Record<SpellKind, number> = {
  fire: 2.5, stone: 5, wind: 0.6, frost: 0.7, storm: 0.35,
  steam: 6, lavawall: 6, firewhirl: 5, blast: 0.6, icewall: 6,
  blizzard: 5, hail: 2.4, sandstorm: 0.8, rocks: 2.2, tornado: 4,
  water: 1.2, geyser: 1.4, glacier: 1.1, mudpit: 6, waterspout: 4, thunderstorm: 3.4,
  wisps: 6, phoenix: 15, boulder: 2.2, quake: 0.8, tailwind: 8, windblade: 2.4, icelance: 0.7, snowman: 8,
  orb: 5.6, overcharge: 10, bubble: 12, jet: 2.2, nature: 3.4, bloom: 6, sprout: 12.4,
  wildfire: 5, thornwall: 6, petalstorm: 6, winterrose: 2, stormbees: 5.5, raingarden: 6,
  ...SIGNATURE_LIFE,
};
/** Spells whose length depends on how well they were cast. */
const LASTING: ReadonlySet<SpellKind> = new Set(['stone', 'steam', 'lavawall', 'firewhirl', 'icewall', 'blizzard', 'mudpit', 'phoenix', 'tailwind', 'snowman', 'bubble', 'wildfire', 'thornwall', 'stillness', 'barkskin', 'bonewall']);
/** Things to stand behind, which some builds make last longer. */
const WALLS: ReadonlySet<SpellKind> = new Set(['stone', 'icewall', 'lavawall', 'thornwall', 'bonewall']);
/** Spells that stay on a wizard and move with them. A second one of a kind replaces the first. */
export const WORN: ReadonlySet<SpellKind> = new Set(['stone', 'phoenix', 'tailwind', 'overcharge', 'bubble', 'jet', 'petalstorm', 'dash', 'parry', 'runestorm', 'barkskin', 'tether']);
const ONE_EACH: ReadonlySet<SpellKind> = new Set([...WORN, 'snowman', 'sprout']);
/** Spells for the wizards and not against the boss. A friend's attack never swallows one in a team combo. */
const HELPS: ReadonlySet<SpellKind> = new Set(['phoenix', 'tailwind', 'snowman', 'overcharge', 'bubble', 'bloom', 'sprout']);
const AT_A_DISTANCE: ReadonlySet<SpellKind> = new Set(['blizzard', 'hail', 'rocks', 'tornado', 'geyser', 'glacier', 'mudpit', 'thunderstorm', 'nature', 'wildfire', 'winterrose', 'stillness', 'eclipse']);

export const EXPLOSION = 2.5, STEAM_RADIUS = 5, WHIRL_RADIUS = 2, BLIZZARD_RADIUS = 6, HAIL_RADIUS = 4, ROCKS_RADIUS = 3;
/** Surf, the wave Water makes: how fast its front rolls, how wide it is on each side, and how far it goes. */
export const SURF_SPEED = 24, SURF_HALF = 3.5, SURF_RANGE = 14;
export const GEYSER_RADIUS = 3, GLACIER_RADIUS = 4, MUD_RADIUS = 4, SPOUT_RADIUS = 2, STORM_RADIUS = 4, GEYSER_DELAY = 1, GLACIER_DELAY = 0.5;
export const WALL_WIDTH = 6, WALL_AHEAD = 4, TORNADO_RADIUS = 7, ROCKS_DELAY = 1.5, TORNADO_PULL_SECONDS = 3;
const FIRE_SPEED = 16, EXPLOSION_SECONDS = 0.6, BURN_SECONDS = 3, BURN_DAMAGE = 2;
/** A soaked boss is slowed this much longer. */
const SOAKED_FROST = 1.5;
const SLOW_SECONDS = 4, CASTING_RANGE = 14, DEFAULT_REACH = 8, AIM_HELP = Math.PI / 9;
/** What each element does to a boss it is neither strong nor weak against. Fire also burns for a while, and a Shield only throws a little back. */
export const DAMAGE = {
  fire: 12, storm: 13, water: 13, frost: 13, wind: 13,
  /** For each of three wisps, each way of the blade, each zap, each second of the jet, and each acorn. */
  wisps: 4, windblade: 8, orb: 3, jet: 7, sprout: 3,
  boulder: 15, quake: 16, icelance: 10, phoenix: 10,
  /** Vines: once as they burst out, then each second. */
  nature: 5, thorns: 2.8,
};
export const VINE_RADIUS = 2.5, QUAKE_RADIUS = 6.5, ORB_RADIUS = 5, JET_RANGE = 10, BLOOM_RADIUS = 3.5, BLADE_RANGE = 12, HEARTH_RADIUS = 4;
export const WILDFIRE_RADIUS = 3.5, PETAL_RADIUS = 4.5, ROSE_RADIUS = 3.5, GARDEN_RADIUS = 5, ROSE_DELAY = 1.2;
export const WISPS = 3, WISP_GAP = 0.3, ACORN_EVERY = 1.6, ACORN_FLIGHT = 0.5;
/** How much more the spell after an Overcharge does. */
export const OVERCHARGED = 1.75;
/** An Ice lance through a slowed boss shatters the frost for this much more. */
export const SHATTER = 1.9;
/** Friends this close share a Tailwind or an Overcharge. */
export const SHARE_RADIUS = 6;
const VINE_DELAY = 0.3, ROOT_SECONDS = 3;
const WISP_SPEED = 9, BOULDER_SPEED = 8, BLADE_SPEED = 12, LANCE_SPEED = 30, ORB_SPEED = 2, BEE_SPEED = 8, ORB_GAP = 0.8;
const BLOOM_HEALS = 2.5, GARDEN_HEALS = 4, PETALS_HEAL = 2.5, REBIRTH_HEALTH = 35, REBIRTH_IN_DUELS = 20, GROWTH = 1.8, SNOWMAN_LAST = 0.4;
/** Team combos: how long after one release another may join it, how near they must land, and the bonus for working together. */
export const COMBO_WINDOW = 1.2, COMBO_RADIUS = 4.5, COMBO_AIM = Math.PI / 6;
/** How much stronger two spells are when they become one, whether from one wizard or two. */
export const MERGE_BONUS = 1.5;
/** A merged Blast goes off this far short of the boss, instead of right in front of the caster. */
const BLAST_SHORT = 2;
const STRIKES = 4, STRIKE_GAP = 0.8, SOAK_SECONDS = 5, SPOUT_SPEED = 3.5;
const HAILSTONES = 6, HAIL_SECONDS = 2, WHIRL_SPEED = 4, WHIRL_CAUGHT = 3.4, TORNADO_SPEED = 4, HOLD_SECONDS = 1;
const DUMMY_RECOVERS_AFTER = 2;

type NewEffect = Pick<Effect, 'kind' | 'x' | 'z' | 'angle' | 'power' | 'size' | 'by'>;

/** Sends a held spell out along `aim`: the oldest one, unless another is given. */
export function release(w: World, aim: number, spell = w.staff[0], p = w.player): void {
  if (!spell) return;
  p.staff = p.staff.filter(s => s !== spell);
  w.recent = w.recent.filter(r => w.time - r.time <= COMBO_WINDOW);
  const mine = isSpell(spell.kind) && !HELPS.has(spell.kind) ? landing(w, aim, p) : null;
  const partner = mine && w.recent.find(r => r.by !== p.id && !rivals(w, r.by, p.id) && isSpell(r.kind) && isSpell(spell.kind) && mixOf(r.kind, spell.kind) && distance(r, mine) <= COMBO_RADIUS && standing(w.players.find(q => q.id === r.by)!));
  if (!partner || !mine) {
    const effect = send(w, spell.kind, spell.power, spell.size, aim, p);
    if (mine) w.recent.push({ kind: spell.kind, by: p.id, x: mine.x, z: mine.z, time: w.time, power: spell.power, size: spell.size, effect: effect.id });
    return;
  }
  // Two wizards' different elements landing together make a mixed spell, and a stronger one than either alone.
  w.recent = w.recent.filter(r => r !== partner);
  w.effects = w.effects.filter(e => e.id !== partner.effect);
  const kind = mixOf(partner.kind as SpellId, spell.kind as SpellId)!;
  merge(w, kind, partner, spell, aim, p);
  w.events.push({ type: 'combo', kind, by: p.id, with: partner.by });
}

type Part = { power: number; size: number };
/** Sends out two spells as one mixed spell, stronger than their average. `clash` is a build's own bonus for two elements that fight each other. */
export function merge(w: World, kind: MixId, a: Part, b: Part, aim: number, p: Player, clash = 1): void {
  const effect = { kind, power: ((a.power + b.power) / 2) * MERGE_BONUS * clash, size: Math.max(a.size, b.size) };
  if (kind !== 'blast') { send(w, kind, effect.power, effect.size, aim, p); return; }
  const to = target(w, aim, p), at = ahead(p, aim, Math.max(0, distance(p, to) - BLAST_SHORT));
  begin(w, { ...effect, angle: aim, x: at.x, z: at.z, by: p.id });
}

/** Puts a spell where its kind goes: a long way off, in a wall ahead, or where the caster stands. */
function send(w: World, kind: SpellKind, power: number, size: number, aim: number, p: Player): Effect {
  const at = AT_A_DISTANCE.has(kind) ? target(w, aim, p) : kind.endsWith('wall') ? ahead(p, aim, WALL_AHEAD) : p;
  return begin(w, { kind, power, size, angle: aim, x: at.x, z: at.z, by: p.id });
}

/** Where a single element lands: on the boss if it points roughly at it, and otherwise a fixed way ahead. */
function landing(w: World, aim: number, p: Player): { x: number; z: number } {
  const g = w.golem;
  if (g && distance(p, g) <= CASTING_RANGE && turnBetween(angleTo(p, g), aim) <= COMBO_AIM) return { x: g.x, z: g.z };
  return ahead(p, aim, DEFAULT_REACH);
}

/** A spell that goes wrong and goes off where its caster stands. */
export function misfire(w: World, kind: SpellKind, power: number, p = w.player): void {
  if (isSignature(kind)) return void w.events.push({ type: 'explode', kind, x: p.x, z: p.z }); // only a puff: a stray ultimate would be a gift
  const e = begin(w, { kind, power, size: power, angle: p.aim, x: p.x, z: p.z, by: p.id });
  if (kind === 'fire') explode(w, e);
}

/** Area spells land on the golem when their caster is looking roughly at it, and otherwise a fixed way ahead. */
function target(w: World, aim: number, p: Player) {
  const g = w.golem;
  if (g && distance(p, g) <= CASTING_RANGE && turnBetween(angleTo(p, g), aim) <= AIM_HELP) return { x: g.x, z: g.z };
  const at = ahead(p, aim, DEFAULT_REACH);
  keepInside(at, 1);
  return at;
}

function begin(w: World, e: NewEffect): Effect {
  const kit = WALLS.has(e.kind) ? loadout(w.players.find(q => q.id === e.by)?.kit ?? -1) : null;
  const effect: Effect = { id: w.nextId++, age: 0, stage: 0, life: LIFE[e.kind] * (LASTING.has(e.kind) ? e.power : 1) * (kit?.walls ?? 1), ...e, ...(w.golem?.rival !== undefined && { on: w.golem.rival }) };
  if (ONE_EACH.has(e.kind)) w.effects = w.effects.filter(other => other.kind !== e.kind || other.by !== e.by);
  if (elementsOf(e.kind).includes('water')) grow(w);
  if (elementsOf(e.kind).includes('frost')) freezeTide(w);
  w.effects.push(effect);
  if (isSignature(e.kind)) { beginSignature(w, effect); return effect; }
  const { power, size } = e;
  switch (e.kind) {
    case 'storm':
      if (inLine(w, effect, 14 * size, 0.8 * size)) { hurtGolem(w, DAMAGE.storm * power, 'storm', false, e.by); interrupt(w); }
      break;
    case 'frost':
      if (inCone(w, effect, 9 * size, 40)) {
        hurtGolem(w, DAMAGE.frost * power, 'frost', false, e.by);
        slow(w, SLOW_SECONDS * power * (w.golem!.soakLeft > 0 ? SOAKED_FROST : 1), e.by);
        if (w.golem!.attack === 'charge' || w.golem!.attack === 'breach') interrupt(w);
      }
      break;
    case 'wind':
      if (inCone(w, effect, 8 * size, 60)) {
        if ((w.golem!.attack === 'throw' || w.golem!.attack === 'breath') && w.golem!.state === 'warn') interrupt(w);
        hurtGolem(w, DAMAGE.wind * power, 'wind', false, e.by);
        pushGolem(w, effect, 5 * power);
      }
      break;
    case 'sandstorm':
      if (inCone(w, effect, 8 * size, 60)) { interrupt(w); pushGolem(w, effect, 4 * power); }
      break;
    case 'quake':
      if (toGolem(w, effect) <= QUAKE_RADIUS * size) {
        if (['slam', 'charge', 'roots'].includes(w.golem!.attack!)) interrupt(w); // it loses its footing
        hurtGolem(w, DAMAGE.quake * power, 'quake', false, e.by);
      }
      break;
    case 'tailwind': case 'overcharge': // friends standing close get one too
      for (const q of alliesOf(w, e.by)) {
        if (q.id === e.by || !standing(q) || distance(q, e) > SHARE_RADIUS) continue;
        const theirs = wearing(w, q, e.kind);
        if (theirs) end(w, theirs);
        w.effects.push({ ...effect, id: w.nextId++, by: q.id, x: q.x, z: q.z, angle: q.aim });
      }
      break;
    case 'snowman': case 'sprout': // beside the caster, out of the way
      Object.assign(effect, ahead(e, e.angle + (e.kind === 'sprout' ? -Math.PI / 2 : Math.PI / 3), e.kind === 'sprout' ? 2 : 3.5));
      keepInside(effect, 1);
      break;
    case 'blast':
      if (inCone(w, effect, 4 * size, 180)) hurtGolem(w, 22 * power, 'blast', false, e.by);
      break;
  }
  return effect;
}

type Aimed = Pick<Effect, 'x' | 'z' | 'angle'>;
/** Distance from a spot to the golem's surface. */
export const toGolem = (w: World, from: { x: number; z: number }) => (w.golem && !untouchable(w, w.golem) ? Math.max(0, distance(from, w.golem) - bodyOf(w.golem)) : Infinity);
/** How wide what a spell goes for is. A wizard in a duel is far thinner than a boss. */
const bodyOf = (g: Golem) => (g.rival === undefined ? GOLEM_BODY : RIVAL_BODY);
const RIVAL_BODY = 0.6;

/** Whether the boss is inside a cone, or on a line, that starts here. */
export function inCone(w: World, e: Aimed, range: number, degrees: number): boolean {
  if (toGolem(w, e) > range || covered(w.land, e, w.golem!) || walled(w, e, w.golem!)) return false;
  const nearby = Math.asin(Math.min(1, bodyOf(w.golem!) / Math.max(bodyOf(w.golem!), distance(e, w.golem!)))); // the body is wider when close
  return turnBetween(angleTo(e, w.golem!), e.angle) <= (degrees / 2) * (Math.PI / 180) + nearby;
}
export function inLine(w: World, e: Aimed, range: number, halfWidth: number): boolean {
  if (toGolem(w, e) > range || covered(w.land, e, w.golem!) || walled(w, e, w.golem!)) return false;
  const turn = turnBetween(angleTo(e, w.golem!), e.angle);
  return turn < Math.PI / 2 && Math.sin(turn) * distance(e, w.golem!) <= halfWidth + bodyOf(w.golem!);
}
/** Whether something this wide touches a wall. */
export function touchesWall(e: Effect, p: { x: number; z: number }, radius: number): boolean {
  const dx = p.x - e.x, dz = p.z - e.z, sin = Math.sin(e.angle), cos = Math.cos(e.angle);
  return Math.abs(dx * cos + dz * sin) <= (WALL_WIDTH * e.size) / 2 + radius && Math.abs(dx * sin - dz * cos) <= 0.5 + radius;
}

/** Whether a wall of the other side stands between someone's spell and the rival it goes for. */
function walled(w: World, from: { x: number; z: number }, g: Golem): boolean {
  return g.rival !== undefined && w.effects.some(e => {
    if (!WALLS.has(e.kind) || e.kind === 'stone' || rivals(w, e.by, g.rival!)) return false;
    return between(e, from, g);
  });
}
/** Whether a wall crosses the straight line from one spot to another. */
function between(e: Effect, from: { x: number; z: number }, to: { x: number; z: number }): boolean {
  const sin = Math.sin(e.angle), cos = Math.cos(e.angle), off = (p: { x: number; z: number }) => (p.x - e.x) * sin - (p.z - e.z) * cos, along = (p: { x: number; z: number }) => (p.x - e.x) * cos + (p.z - e.z) * sin;
  const a = off(from), b = off(to);
  return a * b < 0 && Math.abs(along(from) + ((along(to) - along(from)) * a) / (a - b)) <= (WALL_WIDTH * e.size) / 2;
}
/** The Bone wall that shelters a wizard from what comes from a spot, if one does. */
export const boned = (w: World, p: Player, from: { x: number; z: number }): Effect | undefined => w.effects.find(e => e.kind === 'bonewall' && !rivals(w, e.by, p.id) && between(e, from, p));
/** Whether a shot in a duel meets a wall or a Snowman of the other side. A Snowman bursts. */
export function inWay(w: World, shot: { x: number; z: number; by: number }): boolean {
  if (!w.duel) return false;
  const e = w.effects.find(o => rivals(w, o.by, shot.by) && (o.kind === 'snowman' ? !o.stage && distance(o, shot) <= 0.9 : WALLS.has(o.kind) && o.kind !== 'stone' && touchesWall(o, shot, 0.1)));
  if (e?.kind === 'snowman') burstSnow(w, e);
  if (e?.kind === 'bonewall') against(w, w.players.find(p => p.id === shot.by) ?? null, () => throwBone(w, e));
  return !!e;
}
function burstSnow(w: World, e: Effect) {
  e.stage = 1;
  e.life = e.age + SNOWMAN_LAST;
  w.events.push({ type: 'explode', kind: 'snowman', x: e.x, z: e.z });
  if (toGolem(w, e) <= 4) slow(w, SLOW_SECONDS * e.power, e.by);
}

/** Wets the boss, which puts out any fire on it. */
export function soak(w: World, seconds: number) {
  const g = w.golem;
  if (!g) return;
  g.soakLeft = Math.max(g.soakLeft, seconds);
  g.burnLeft = 0;
}

/** `by` is the wizard whose build may make it last longer. */
export function slow(w: World, seconds: number, by?: number) {
  if (w.golem) w.golem.slowLeft = Math.max(w.golem.slowLeft, seconds * (kitOfCaster(w, by)?.slow ?? 1));
}

/** Sets the boss alight, unless it is too wet. */
export function ignite(w: World, seconds: number, by?: number) {
  const g = w.golem;
  if (!g || g.soakLeft > 0) return;
  g.burnLeft = Math.max(g.burnLeft, seconds * (kitOfCaster(w, by)?.burn ?? 1));
  g.burnPower = BURN_DAMAGE;
}
const kitOfCaster = (w: World, by?: number) => (by === undefined ? null : loadout(w.players.find(p => p.id === by)?.kit ?? -1));

export function root(w: World, seconds: number) {
  const g = w.golem;
  if (!g || g.dummy) return;
  g.rootLeft = Math.max(g.rootLeft, seconds);
  if (g.attack === 'charge' || g.attack === 'breach') interrupt(w);
}

/** Water turns every Sprout into a small tree that throws harder. */
function grow(w: World) {
  for (const e of w.effects) {
    if (e.kind !== 'sprout' || e.grown) continue;
    Object.assign(e, { grown: true, power: e.power * GROWTH, size: e.size * 1.5 });
    w.events.push({ type: 'grown', who: e.by });
  }
}

/** A wizard with a Phoenix who would fall gets back up in a burst of fire instead. */
export function rebirth(w: World, p: Player): boolean {
  const bird = wearing(w, p, 'phoenix');
  if (!bird) return false;
  end(w, bird);
  p.hp = Math.min(p.maxHp, (w.duel ? REBIRTH_IN_DUELS : REBIRTH_HEALTH) * bird.power);
  w.events.push({ type: 'reborn', who: p.id }, { type: 'explode', kind: 'phoenix', x: p.x, z: p.z });
  against(w, w.duel && nearestFoe(w, p), () => { if (toGolem(w, p) <= HEARTH_RADIUS) hurtGolem(w, DAMAGE.phoenix * bird.power, 'phoenix', false, p.id); });
  return true;
}

/** Flies towards the boss. Gives true once it is there. */
function chase(w: World, e: Effect, speed: number, dt: number): boolean {
  if (!w.golem) return false;
  const gap = toGolem(w, e);
  if (gap > 0.3) Object.assign(e, ahead(e, e.angle = angleTo(e, w.golem), Math.min(gap, speed * dt)));
  return toGolem(w, e) <= 0.5;
}

/** Breaks the boss's rocks near a spot. */
export function smash(w: World, e: Effect, radius: number) {
  w.rocks = w.rocks.filter(rock => {
    if (rock.friendly || distance(rock, e) > radius) return true;
    w.events.push({ type: 'blocked' });
    return false;
  });
}

function explode(w: World, e: Effect) {
  e.stage = 1;
  e.age = 0;
  e.life = EXPLOSION_SECONDS;
  w.events.push({ type: 'explode', kind: 'fire', x: e.x, z: e.z });
  if (toGolem(w, e) > EXPLOSION * e.size) return;
  hurtGolem(w, DAMAGE.fire * e.power, 'fire', false, e.by);
  ignite(w, BURN_SECONDS * e.power, e.by);
}

export function stepEffects(w: World, dt: number): void {
  for (const e of w.effects) {
    const before = e.age;
    e.age += dt;
    against(w, w.duel && goesFor(w, e), () => {
      move(w, e, before, dt);
      if (SHOTS.has(e.kind) && !e.stage && e.age < e.life && (solidAt(w.land, e) || inWay(w, e))) stop(w, e);
    });
  }
  w.effects = w.effects.filter(e => e.age < e.life);
  if (w.duel) stepDuel(w, dt); else if (w.golem) settleGolem(w, dt);
}

/** Spells that fly through the air in one piece, and so end at a column. */
const SHOTS: ReadonlySet<SpellKind> = new Set(['fire', 'wisps', 'boulder', 'windblade', 'icelance', 'stormbees', 'volley', 'flare']);
/** A shot meets something solid. */
function stop(w: World, e: Effect) {
  if (e.kind === 'fire') return explode(w, e);
  e.age = e.life;
  w.events.push({ type: 'chipped', x: e.x, z: e.z });
}

function move(w: World, e: Effect, before: number, dt: number) {
  const g = w.golem;
  if (WORN.has(e.kind)) {
    const p = w.players.find(q => q.id === e.by);
    if (!p || p.down) { e.age = e.life; return; }
    Object.assign(e, { x: p.x, z: p.z, angle: p.aim });
  }
  if (e.cast !== undefined) return moveSignature(w, e, dt);
  switch (e.kind) {
    case 'wisps':
      if (!chase(w, e, WISP_SPEED, dt)) break;
      if (!e.stage) { e.stage = 1; e.age = 0; e.life = WISPS * WISP_GAP + 0.1; } // now they strike, one after another
      while (e.stage <= WISPS && e.age >= e.stage * WISP_GAP) {
        e.stage++;
        hurtGolem(w, DAMAGE.wisps * e.power, 'wisps', false, e.by);
        ignite(w, 2 * e.power, e.by);
      }
      break;
    case 'boulder':
      Object.assign(e, ahead(e, e.angle, BOULDER_SPEED * dt));
      smash(w, e, 1.4 * e.size);
      if (toGolem(w, e) <= 0.7 * e.size) {
        crack(w, 5);
        hurtGolem(w, DAMAGE.boulder * e.power, 'boulder', false, e.by);
        pushGolem(w, e, 3 * e.power);
        w.events.push({ type: 'explode', kind: 'boulder', x: e.x, z: e.z });
        e.age = e.life;
      } else if (Math.hypot(e.x, e.z) > ARENA_RADIUS) e.age = e.life;
      break;
    case 'windblade': { // out and back again, cutting each way
      const p = w.players.find(q => q.id === e.by), turned = e.age * BLADE_SPEED >= BLADE_RANGE;
      if (turned && p) {
        const home = angleTo(e, p), far = distance(e, p);
        Object.assign(e, ahead(e, home, Math.min(far, BLADE_SPEED * dt)));
        if (far < 0.6) e.age = e.life;
      } else Object.assign(e, ahead(e, e.angle, BLADE_SPEED * dt));
      smash(w, e, 1.2 * e.size);
      const pass = turned ? 2 : 1;
      if (toGolem(w, e) <= 0.8 * e.size && !(e.stage & pass)) {
        e.stage |= pass;
        hurtGolem(w, DAMAGE.windblade * e.power, 'windblade', false, e.by);
      }
      break;
    }
    case 'icelance': {
      const steps = Math.max(1, Math.ceil((LANCE_SPEED * dt) / 0.8)); // short hops, so it can't pass through the boss
      for (let i = 0; i < steps && !e.stage; i++) {
        Object.assign(e, ahead(e, e.angle, (LANCE_SPEED * dt) / steps));
        if (!g || toGolem(w, e) > 0.3 * e.size) continue;
        e.stage = 1;
        const brittle = g.slowLeft > 0;
        if (brittle) { g.slowLeft = 0; w.events.push({ type: 'shattered', who: e.by }); }
        hurtGolem(w, DAMAGE.icelance * e.power * (brittle ? SHATTER : 1), 'icelance', false, e.by);
        e.age = Math.max(e.age, e.life - 0.3);
      }
      break;
    }
    case 'snowman': {
      if (e.stage || !g || g.dummy) break;
      const near = distance(e, g), hit = g.state === 'attack' && (g.attack === 'slam' ? near <= slamRadius(g.boss) : g.attack === 'charge' ? near <= 2.4 : g.attack === 'breach' ? near <= BREACH_RADIUS : g.attack === 'roots' ? inLanes(g, e, 0.5) : g.attack === 'breath');
      if (!hit && !w.rocks.some(rock => !rock.friendly && distance(rock, e) < 1.2)) break;
      burstSnow(w, e);
      break;
    }
    case 'orb':
      Object.assign(e, ahead(e, e.angle, ORB_SPEED * dt));
      keepInside(e, 1);
      while (e.age >= (e.stage + 1) * ORB_GAP) {
        e.stage++;
        if (toGolem(w, e) <= ORB_RADIUS * e.size) hurtGolem(w, DAMAGE.orb * e.power, 'orb', false, e.by);
      }
      break;
    case 'jet':
      if (!g || !inLine(w, e, JET_RANGE * e.size, 0.6 * e.size)) break;
      hurtGolem(w, DAMAGE.jet * e.power * dt, 'jet', true, e.by);
      soak(w, 3);
      pushGolem(w, e, 1.2 * dt);
      if (g.attack === 'breath' && g.state === 'warn') interrupt(w);
      break;
    case 'nature':
      if (e.age < VINE_DELAY || toGolem(w, e) > VINE_RADIUS * e.size) break;
      if (!e.stage) {
        e.stage = 1;
        hurtGolem(w, DAMAGE.nature * e.power, 'nature', false, e.by);
        root(w, ROOT_SECONDS * e.power);
      }
      hurtGolem(w, DAMAGE.thorns * e.power * dt, 'nature', true, e.by);
      break;
    case 'bloom':
      for (const p of alliesOf(w, e.by)) if (distance(p, e) <= BLOOM_RADIUS * e.size) heal(p, BLOOM_HEALS * e.power * dt);
      break;
    case 'sprout':
      while (e.age >= (e.stage + 1) * ACORN_EVERY + ACORN_FLIGHT) {
        e.stage++;
        hurtGolem(w, DAMAGE.sprout * e.power, 'sprout'); // the boss never turns on it, so nobody is blamed
      }
      break;
    case 'wildfire':
      if (toGolem(w, e) > WILDFIRE_RADIUS * e.size) break;
      hurtGolem(w, 4 * e.power * dt, 'wildfire', true, e.by);
      ignite(w, 1, e.by);
      break;
    case 'thornwall':
      if (g && touchesWall(e, g, bodyOf(g))) { hurtGolem(w, 6 * e.power * dt, 'thornwall', true, e.by); slow(w, 0.2); }
      w.rocks = w.rocks.filter(rock => {
        if (rock.friendly || !touchesWall(e, rock, 0.5)) return true;
        w.events.push({ type: 'blocked' });
        return false;
      });
      break;
    case 'petalstorm': {
      const p = w.players.find(q => q.id === e.by)!;
      heal(p, PETALS_HEAL * e.power * dt);
      if (toGolem(w, e) <= PETAL_RADIUS * e.size) hurtGolem(w, 4 * e.power * dt, 'petalstorm', true, e.by);
      break;
    }
    case 'winterrose':
      if (e.stage || e.age < ROSE_DELAY) break;
      e.stage = 1;
      w.events.push({ type: 'explode', kind: 'winterrose', x: e.x, z: e.z });
      if (toGolem(w, e) > ROSE_RADIUS * e.size) break;
      hurtGolem(w, 20 * e.power, 'winterrose', false, e.by);
      slow(w, SLOW_SECONDS * e.power, e.by);
      root(w, 1.5 * e.power);
      break;
    case 'stormbees':
      if (!chase(w, e, BEE_SPEED, dt)) break;
      if (!e.stage) { e.stage = 1; interrupt(w); }
      hurtGolem(w, 5 * e.power * dt, 'stormbees', true, e.by);
      break;
    case 'raingarden':
      for (const p of alliesOf(w, e.by)) if (distance(p, e) <= GARDEN_RADIUS * e.size) heal(p, GARDEN_HEALS * e.power * dt);
      if (toGolem(w, e) <= GARDEN_RADIUS * e.size) soak(w, 1);
      break;
    case 'fire':
      if (e.stage) break;
      Object.assign(e, ahead(e, e.angle, FIRE_SPEED * dt));
      if (toGolem(w, e) <= 0.4 || Math.hypot(e.x, e.z) > ARENA_RADIUS + 1) explode(w, e);
      break;
    case 'wind':
      for (const rock of w.rocks) {
        if (rock.friendly || distance(e, rock) > 8 * e.size || turnBetween(angleTo(e, rock), e.angle) > Math.PI / 6) continue;
        const way = angleTo(rock, g ?? ahead(rock, e.angle, 1));
        Object.assign(rock, { friendly: true, dx: Math.sin(way), dz: -Math.cos(way), left: 3, by: e.by });
        w.events.push({ type: 'deflected', who: e.by });
      }
      break;
    case 'lavawall':
      if (g && touchesWall(e, g, bodyOf(g))) hurtGolem(w, 8 * e.power * dt, 'lavawall', true, e.by);
      break;
    case 'icewall':
      if (g && touchesWall(e, g, bodyOf(g))) slow(w, 0.2);
      w.rocks = w.rocks.filter(rock => {
        if (rock.friendly || !touchesWall(e, rock, 0.5)) return true;
        w.events.push({ type: 'blocked' });
        return false;
      });
      break;
    case 'firewhirl':
      if (!e.stage && w.golem && rooted(w.golem.boss) && toGolem(w, e) <= 0.5) Object.assign(e, { stage: 1, life: Math.min(e.life, e.age + WHIRL_CAUGHT) }); // the tree's branches catch it
      if (!e.stage) Object.assign(e, ahead(e, e.angle, WHIRL_SPEED * dt));
      keepInside(e, 1);
      if (toGolem(w, e) <= WHIRL_RADIUS * e.size) hurtGolem(w, 6 * e.power * dt, 'firewhirl', true, e.by);
      break;
    case 'blizzard':
      if (toGolem(w, e) > BLIZZARD_RADIUS * e.size) break;
      hurtGolem(w, 2 * e.power * dt, 'blizzard', true, e.by);
      slow(w, 0.2);
      break;
    case 'hail':
      while (e.stage < HAILSTONES && e.age >= ((e.stage + 1) * HAIL_SECONDS) / HAILSTONES) {
        e.stage++;
        w.events.push({ type: 'explode', kind: 'hail', x: e.x, z: e.z });
        if (toGolem(w, e) <= HAIL_RADIUS * e.size) hurtGolem(w, 4 * e.power, 'hail', false, e.by);
      }
      break;
    case 'rocks':
      if (e.stage || e.age < ROCKS_DELAY) break;
      e.stage = 1;
      w.events.push({ type: 'explode', kind: 'rocks', x: e.x, z: e.z });
      if (toGolem(w, e) <= ROCKS_RADIUS * e.size) hurtGolem(w, 28 * e.power, 'rocks', false, e.by);
      break;
    case 'water': { // Surf: a wave rolls out from the caster, hits the boss once as it passes, and washes enemy rocks and fireballs away
      const reach = Math.min(SURF_RANGE * e.size, SURF_SPEED * e.age), wide = SURF_HALF * e.size, sin = Math.sin(e.angle), cos = Math.cos(e.angle);
      const inWave = (p: { x: number; z: number }, radius: number) => {
        const dx = p.x - e.x, dz = p.z - e.z, along = dx * sin - dz * cos, across = Math.abs(dx * cos + dz * sin);
        return along > 0 && along - radius <= reach && across <= wide + radius;
      };
      w.rocks = w.rocks.filter(rock => {
        if (rock.friendly || !inWave(rock, 0.5)) return true;
        w.events.push({ type: 'blocked' });
        return false;
      });
      if (g && !e.stage && inWave(g, bodyOf(g)) && !untouchable(w, g)) {
        e.stage = 1;
        hurtGolem(w, DAMAGE.water * e.power, 'water', false, e.by);
        soak(w, SOAK_SECONDS * e.power);
        pushGolem(w, e, 3 * e.power);
        if (g.attack === 'breath' && g.state === 'warn') interrupt(w); // the wave puts out the fire in its throat
      }
      break;
    }
    case 'geyser':
      if (e.stage || e.age < GEYSER_DELAY) break;
      e.stage = 1;
      w.events.push({ type: 'explode', kind: 'geyser', x: e.x, z: e.z });
      if (toGolem(w, e) <= GEYSER_RADIUS * e.size) { hurtGolem(w, 24 * e.power, 'geyser', false, e.by); soak(w, SOAK_SECONDS * e.power); }
      break;
    case 'glacier':
      if (e.stage || e.age < GLACIER_DELAY) break;
      e.stage = 1;
      w.events.push({ type: 'explode', kind: 'glacier', x: e.x, z: e.z });
      if (g && toGolem(w, e) <= GLACIER_RADIUS * e.size) {
        hurtGolem(w, 18 * e.power, 'glacier', false, e.by);
        if (!g.dummy) { interrupt(w); Object.assign(g, { state: 'held', attack: null, timer: HOLD_SECONDS * 1.5 * e.power }); }
      }
      break;
    case 'mudpit':
      if (toGolem(w, e) > MUD_RADIUS * e.size) break;
      slow(w, 0.2);
      soak(w, 1);
      break;
    case 'waterspout':
      Object.assign(e, ahead(e, e.angle, SPOUT_SPEED * dt));
      keepInside(e, 1);
      if (toGolem(w, e) <= SPOUT_RADIUS * e.size) {
        hurtGolem(w, 4 * e.power * dt, 'waterspout', true, e.by);
        soak(w, 1);
        pushGolem(w, e, 1.5 * dt);
      }
      break;
    case 'thunderstorm':
      if (toGolem(w, e) <= STORM_RADIUS * e.size) soak(w, 1); // the rain comes first
      while (e.stage < STRIKES && e.age >= (e.stage + 1) * STRIKE_GAP) {
        e.stage++;
        w.events.push({ type: 'explode', kind: 'thunderstorm', x: e.x, z: e.z });
        if (toGolem(w, e) <= STORM_RADIUS * e.size) hurtGolem(w, 5 * e.power, 'thunderstorm', false, e.by);
      }
      break;
    case 'tornado': {
      if (!g || toGolem(w, e) > TORNADO_RADIUS * e.size) break;
      const from = distance(e, g);
      if (e.age < TORNADO_PULL_SECONDS && !g.dummy) {
        interrupt(w);
        if (g.rival !== undefined) slow(w, 0.3); // a person is held up, not dragged about
        else if (!rooted(g.boss)) Object.assign(g, ahead(g, angleTo(g, e), Math.min(from, TORNADO_SPEED * dt)));
      } else if (before < TORNADO_PULL_SECONDS && e.age >= TORNADO_PULL_SECONDS) {
        hurtGolem(w, 8 * e.power, 'tornado', false, e.by);
        if (!g.dummy) Object.assign(g, { state: 'held', attack: null, timer: HOLD_SECONDS * e.power });
      }
      break;
    }
  }
}

/** Burning, slowing, being held, and the practice dummy's recovery. */
export function settleGolem(w: World, dt: number) {
  const g = w.golem!;
  g.sinceHit += dt;
  if (g.burnLeft > 0) {
    hurtGolem(w, g.burnPower * Math.min(dt, g.burnLeft), 'fire', true);
    g.burnLeft -= dt;
  }
  g.soakLeft = Math.max(0, g.soakLeft - dt);
  g.speedScale = g.slowLeft > 0 ? 0.5 : 1;
  g.slowLeft = Math.max(0, g.slowLeft - dt);
  g.rootLeft = Math.max(0, g.rootLeft - dt);
  g.exposedLeft = Math.max(0, g.exposedLeft - dt);
  g.weakLeft = Math.max(0, g.weakLeft - dt);
  if (g.state === 'held' && (g.timer -= dt) <= 0) Object.assign(g, { state: 'rest', timer: 0.5 });
  if (g.dummy && g.sinceHit >= DUMMY_RECOVERS_AFTER) g.hp = g.maxHp;
}
