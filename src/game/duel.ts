import { elementsOf, type CharacterId, type SpellKind } from '../spells';
import { grant } from './boons';
import { angleTo, blocked, distance, eased, evading, hurtPlayer, spared, standing, turnBetween } from './combat';
import { STEAM_RADIUS, settleGolem } from './effects';
import { createGolem, type Golem } from './golem';
import { loadout } from './loadout';
import { STAR_REACH } from './places';
import { EXPOSED, DOOM_MOST, DOOM_SHARE } from './signatures';
import { ARENA_RADIUS, type Player, type World } from './world';

/**
 * Wizards against wizards. All the spells are written to be cast at `world.golem`, and in a duel that is a stand-in for the
 * rival a spell is going for: it stands where they stand, and holds what a boss would have on it, such as frost or fire.
 * `against` puts it there while a spell or a weapon does its work. What happens to it becomes something fair for a person here.
 */
export interface Duel {
  /** 0 for everyone alone, or which of the three ways four wizards make two pairs. */
  format: number;
  /** The side that has won, or null while they fight and when nobody is left. */
  winner: number | null;
}
export const FORMATS = 4;
/** How much of a spell's strength against a boss reaches a wizard. */
export const DUEL_POWER = 0.72;
/** How much of a weapon's hit counts, by character. The ones that find a rival by themselves count for less. */
const DUEL_WEAPON: Record<CharacterId, number> = { arlo: 0.7, sable: 0.36, linden: 0.42, wick: 0.28, mora: 0.8 };
/** Spells that need no aim, or that go on hurting, are worth more against someone who runs than against a boss, so they hit softer here. */
const SOFTER: Partial<Record<SpellKind | 'rock', number>> = { lantern: 0.65, lighthouse: 0.75, mine: 0.85, orb: 0.8, wisps: 0.85, fire: 0.9, ancestor: 0.72, procession: 0.85 };
/** What stands between a wizard and a hit: a rebound from their Shield, or half of it inside their own steam. */
const REBOUND = 5, HIDDEN = 0.5;
export const SLOWED = 0.65;
const LONGEST_SLOW = 3, LONGEST_ROOT = 1.8, LONGEST_HOLD = 1.5;
const JOLT = 0.6, JOLT_RESTS = 3;
/** Pushes shorter than this come from something steady, which only slows. */
const LEAST_SHOVE = 0.5;
export const SHOVE_SECONDS = 0.3;
/** How long to wait before a hit counts online, so that a dodge on its way still saves them. */
const GRACE = 0.2;
/** Harm that adds up over time is taken in bites of this size. */
const BITE = 2;
/** When the ring of fire starts to close, how long it takes, how small it gets, and when even the middle burns. */
export const RING_FIRST = 70, RING_LEAST = 4.5;
const RING_SECONDS = 50, RING_BURNS = 6, NOWHERE_SAFE = 170;
const FADES = 6;

/** Which side each of them is on. Only four can make pairs. */
export function sidesFor(wizards: number, format: number): number[] {
  if (wizards === 4 && format > 0) return [[0, 0, 1, 1], [0, 1, 0, 1], [0, 1, 1, 0]][format - 1];
  return Array.from({ length: wizards }, (_, i) => i);
}

/** What stands in for a wizard while a spell goes for them. */
export const bodyFor = (p: Player): Golem => ({ ...createGolem(false), rival: p.id, x: p.x, z: p.z, angle: p.aim, hp: p.hp, maxHp: p.maxHp });

const START = 11, APART = 0.24;
/** Puts everyone at their place, looking at the middle. */
export function takePlaces(players: Player[], format: number): void {
  const sides = sidesFor(players.length, format), many = new Set(sides).size;
  players.forEach((p, i) => {
    const pairs = many < players.length, first = sides.indexOf(sides[i]) === i, a = (sides[i] / many) * Math.PI * 2 + (pairs ? (first ? -APART : APART) : 0);
    Object.assign(p, { side: sides[i], x: Math.sin(a) * START, z: Math.cos(a) * START, aim: -Math.atan2(Math.sin(a), Math.cos(a)) });
    p.body = bodyFor(p);
  });
}

const find = (w: Pick<World, 'players'>, id: number | undefined) => w.players.find(p => p.id === id);
export const foesOf = (w: Pick<World, 'players'>, p: Player): Player[] => w.players.filter(q => q.side !== p.side && standing(q));
/** Everyone a wizard's helping spells are for. Against a boss that is the whole team. */
export const alliesOf = (w: Pick<World, 'players' | 'duel'>, by: number): Player[] => {
  if (!w.duel) return w.players;
  const side = find(w, by)?.side;
  return w.players.filter(p => p.side === side);
};
export const rivals = (w: Pick<World, 'players' | 'duel'>, a: number, b: number): boolean => !!w.duel && find(w, a)?.side !== find(w, b)?.side;

const nearest = (foes: Player[], to: { x: number; z: number }): Player | null => foes.reduce<Player | null>((best, q) => (!best || distance(q, to) < distance(best, to) ? q : best), null);
/** The rival a wizard is aiming at: the one nearest the line, and of two on it the closer. */
export function aimedAt(w: Pick<World, 'players'>, p: Player, aim = p.aim): Player | null {
  const off = (q: Player) => turnBetween(angleTo(p, q), aim) + distance(p, q) * 0.02;
  return foesOf(w, p).reduce<Player | null>((best, q) => (!best || off(q) < off(best) ? q : best), null);
}

/** What keeps to the rival it was sent at. Everything else goes for whoever is nearest to it. */
const KEEPS: ReadonlySet<string> = new Set(['wisps', 'stormbees', 'doom', 'sprout', 'beam', 'sweep', 'moon', 'flame', 'spirit', 'ring', 'toll', 'whisper']);
interface Sent { kind: string; by: number; on?: number; x: number; z: number; angle: number }
export function goesFor(w: Pick<World, 'players'>, s: Sent): Player | null {
  const p = find(w, s.by);
  if (!p) return null;
  const foes = foesOf(w, p), kept = KEEPS.has(s.kind) ? foes.find(q => q.id === s.on) : undefined;
  if (s.kind === 'jet') return aimedAt(w, p, s.angle);
  return kept ?? (s.kind === 'doom' ? null : nearest(foes, s));
}
/** The world as one spell or weapon sees it: the rival it goes for stands where a boss would. Only for drawing. */
export const seenBy = (w: World, s: Sent): World => (w.duel ? Object.create(w, { golem: { get: () => goesFor(w, s)?.body ?? null } }) : w);
export const nearestFoe = (w: Pick<World, 'players'>, p: Player): Player | null => nearest(foesOf(w, p), p);

/** Puts a rival's stand-in where a boss would be while something is done to them. Against a boss it does nothing. */
export function against<T>(w: World, foe: Player | null, run: () => T): T {
  if (!w.duel) return run();
  const was = w.golem;
  w.golem = foe && standIn(foe);
  try { return run(); } finally {
    if (foe) settle(w, foe);
    w.golem = was;
  }
}
const standIn = (p: Player): Golem => Object.assign(p.body!, { x: p.x, z: p.z, angle: p.aim, hp: p.hp, maxHp: p.maxHp });

/** Turns what a boss would suffer into what a wizard does. */
function settle(w: World, p: Player): void {
  const g = p.body!;
  g.slowLeft = Math.min(g.slowLeft, LONGEST_SLOW);
  g.rootLeft = Math.min(g.rootLeft, LONGEST_ROOT);
  if (g.state !== 'held') return;
  g.state = 'rest';
  if (p.frozen > 0) return; // one hold after another doesn't add up
  p.frozen = Math.min(LONGEST_HOLD, g.timer);
  w.events.push({ type: 'frozen', who: p.id });
}

/** Shows the wizard on this computer the rival they look at where a boss would be. */
export function facing(w: World): void {
  const me = find(w, w.me) ?? w.players[0];
  if (!w.duel || !me) return;
  const seen = aimedAt(w, me) ?? w.players.find(p => p.side !== me.side) ?? me;
  w.golem = standIn(seen);
}

/** Whether nothing can touch the rival a spell goes for. */
export function untouchable(w: World, g: Golem): boolean {
  if (g.rival === undefined) return false;
  const p = find(w, g.rival);
  return !p || !standing(p) || evading(w, p);
}

/** How much a kind of harm hurts someone who carries these three elements. */
function taken(p: Player, kind: SpellKind | 'rock'): number {
  const kit = loadout(p.kit), made = kind === 'rock' ? [] : elementsOf(kind);
  return kit && made.length ? made.reduce((s, e) => s + (kit.taken[e] ?? 1), 0) / made.length : 1;
}

/** Hurts the rival that stands where a boss would. `scale` is what the spell itself adds, such as lightning through water. */
export function hurtRival(w: World, g: Golem, amount: number, kind: SpellKind | 'rock', scale: number, steady: boolean, by?: number, weapon = false): void {
  const p = find(w, g.rival), from = find(w, by), kit = from && loadout(from.kit), feels = kind === 'doom' ? 1 : taken(p!, kind);
  if (!p || !standing(p) || evading(w, p)) return;
  if (kind !== 'doom') {
    amount *= scale * feels * (weapon ? DUEL_WEAPON[kit?.character.id ?? 'arlo'] : DUEL_POWER * (SOFTER[kind] ?? 1)) * (g.exposedLeft > 0 ? EXPOSED : 1);
    if (kit?.finisher && p.hp < p.maxHp / 2) amount *= 1 + kit.finisher;
    if (g.doomHeld !== null) g.doomHeld = Math.min(DOOM_MOST, g.doomHeld + amount * DOOM_SHARE);
  }
  if (w.effects.some(e => e.kind === 'steam' && !rivals(w, e.by, p.id) && distance(e, p) <= STEAM_RADIUS * e.size)) amount *= HIDDEN;
  g.sinceHit = 0;
  if (steady) return ache(w, p, amount, from);
  if (from) w.events.push({ type: 'struck', who: from.id, on: p.id, amount, kind, scale: scale * feels, ...(weapon && { weapon }) });
  if (w.online) w.blows.push({ who: p.id, amount, x: from?.x ?? p.x, z: from?.z ?? p.z, wait: GRACE, by });
  else if (!saved(w, p, from)) hurtPlayer(w, amount, p, false, undefined, from?.body ?? null, eased(w, p, amount));
}

/** Harm over time, taken a bite at a time so that it doesn't jolt them in every frame. */
export function ache(w: World, p: Player, amount: number, from?: Player): void {
  p.sore += amount;
  if (p.sore < BITE) return;
  const bite = p.sore;
  p.sore = 0;
  hurtPlayer(w, bite, p, false, undefined, from?.body ?? null);
}

/** Whether something saves a wizard from a rival's hit. A Shield and Parry strike back. */
export function saved(w: World, p: Player, from?: Player): boolean {
  if (evading(w, p)) { w.events.push({ type: 'dodged', who: p.id }); return true; }
  if (from && blocked(w, from, p)) {
    w.events.push({ type: 'blocked', who: p.id });
    hurtPlayer(w, REBOUND * DUEL_POWER, from, false, undefined, p.body);
    return true;
  }
  return against(w, from ?? null, () => spared(w, p));
}

/** A rival's chant is thrown off. */
export function jolt(w: World, g: Golem): void {
  const p = find(w, g.rival);
  if (!p || w.time < p.joltedUntil) return;
  p.castPause += JOLT;
  p.joltedUntil = w.time + JOLT_RESTS;
  w.events.push({ type: 'jolted', who: p.id });
}

/** Pushes a rival away. Each wizard's own computer moves them, so it is told. */
export function shove(w: World, g: Golem, angle: number, far: number): void {
  const p = find(w, g.rival);
  if (!p) return;
  if (far < LEAST_SHOVE) { g.slowLeft = Math.max(g.slowLeft, 0.2); return; }
  shoved(p, angle, far);
  w.events.push({ type: 'shoved', who: p.id, angle, far });
}
export function shoved(p: Player, angle: number, far: number): void {
  p.shove = { x: (Math.sin(angle) * far) / SHOVE_SECONDS, z: (-Math.cos(angle) * far) / SHOVE_SECONDS, left: SHOVE_SECONDS };
}

/** How far from the middle the ground is still safe. */
export const stormRadius = (time: number): number => ARENA_RADIUS - (ARENA_RADIUS - RING_LEAST) * Math.max(0, Math.min(1, (time - RING_FIRST) / RING_SECONDS));

/** Everything in a duel that isn't a spell: what wizards have on them, the ring of fire and the star in the middle. */
export function stepDuel(w: World, dt: number): void {
  if (w.phase !== 'fight') return;
  const before = w.land.safe;
  w.land.safe = stormRadius(w.time);
  if (before === ARENA_RADIUS && w.land.safe < before) w.events.push({ type: 'closing' });
  for (const p of w.players) {
    p.frozen = Math.max(0, p.frozen - dt);
    p.shove.left = w.online ? Math.max(0, p.shove.left - dt) : p.shove.left; // online, their own computer moves them
    if (p.down) continue;
    against(w, p, () => settleGolem(w, dt));
    if (p.away) ache(w, p, FADES * dt); // someone who has left can't be hit, so they fade
    else if (Math.hypot(p.x, p.z) > w.land.safe || w.time > NOWHERE_SAFE) ache(w, p, RING_BURNS * dt);
    if (w.phase !== 'fight') return;
  }
  const near = w.players.filter(p => standing(p) && Math.hypot(p.x, p.z) <= STAR_REACH);
  if (new Set(near.map(p => p.side)).size === 1) for (const p of near) grant(w, p, 'lit', 0.3);
}

/** A duel is over once only one side has anyone left. */
export function checkSettled(w: World): boolean {
  const left = new Set(w.players.filter(p => !p.down).map(p => p.side));
  if (left.size > 1) return false;
  w.phase = 'won';
  w.duel!.winner = left.size ? [...left][0] : null;
  w.events.push({ type: 'settled', side: w.duel!.winner });
  return true;
}
