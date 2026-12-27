import { elementsOf, type CharacterId, type ElementId, type SpellKind } from '../spells';
import { inWay, slow, toGolem, inCone, inLine } from './effects';
import { ahead, angleTo, distance, heal, hurtGolem, standing, turnBetween, wearing } from './combat';
import { loadout } from './loadout';
import { crush } from './mechanics';
import { solidAt } from './places';
import { ANCESTOR_REACH } from './signatures';
import { against, alliesOf, goesFor } from './duel';
import type { Player, World } from './world';

/**
 * What each character fights with between spells. An attack costs no mana, and takes the next of their three elements.
 * Each weapon has three steps to fill.
 * Spells and weapons help each other: `follow` says what a spell that was let go does to the weapon.
 */
export interface Weapon { name: string; /** What to call it in the game. */ word: string; story: string; /** Seconds between attacks. */ every: number; range: string; attack: string; three: string; spell: string }

export const BOLT = 1.2, BEAM = 3, ECHO = 2.2, MOON = 1.6, SWEEP = 2.4, POUND = 4, FLAME = 1.2, SPIRIT = 2.2, RING = 1.5, TOLL = 2.4, KNELL = 1.6;
export const POUND_HEALS = 1.5, SPIRIT_MANA = 6;
/** How much harder a weapon hits for each accurate cast in a row. */
export const STREAK_HONES = 0.1;
/** Seconds that Arlo's circles hang, Linden's swings count as one after another, and Sable's three orbs have to hit in. */
export const CIRCLES_LAST = 8;
const SWINGS_LAST = 2.5, ALIGN_WITHIN = 4, ALIGN_SLOWS = 1.5;
const BEAM_AFTER_DODGE = 2, POUND_AFTER_SPELL = 4;
/** A click this much too early still counts. */
const EARLY = 0.25;
const BOLT_SPEED = 20, BOLT_RANGE = 9, ECHO_RANGE = 13, BEAM_RANGE = 12;
const MOON_SPEED = 15, MOON_RANGE = 10, MOON_SEES = 14, MOON_RESTS = 1.4;
export const SWEEP_REACH = 3.6, POUND_REACH = 5;
const SWEEP_LANDS = 0.12, POUND_LANDS = 0.24, POUND_RESTS = 1, POUND_CARES = 6;
const FLAME_SPEED = 10, SOUL_SPEED = 16, SPIRIT_SPEED = 11, SPIRIT_FANS = 0.25;
export const RING_REACH = 6, RING_DEGREES = 100;
const RING_LANDS = 0.12, RINGS_LAST = 4;
/** How far off a boss may be and still draw in an orb or an echo. */
const AIM_HELP = Math.PI / 3;
/** The most of anything a weapon can fill up with: circles, orbs, swings or souls. */
export const STEPS = 3;

export const WEAPONS: Record<CharacterId, Weapon> = {
  arlo: {
    name: 'Grimoire of Lost Letters', word: 'grimoire', every: 0.55, range: '9 steps', story: 'Every letter they never managed to deliver, bound into one book. The circles draw themselves.',
    attack: `Opens a magic circle that fires a quick bolt for ${BOLT} damage. Right after a dodge it is a beam through three circles, for ${BEAM}.`,
    three: 'Each hit leaves a circle hanging in the air, up to three.',
    spell: `Your next spell flies through the circles, and each fires after it for ${ECHO} damage in that spell’s element.`,
  },
  sable: {
    name: 'Three Moons', word: 'orbs', every: 0.4, range: '14 steps', story: 'Three orbs that have circled Sable since the eye was covered, one for each element you choose.',
    attack: `Sends the next orb to the boss and back, for ${MOON} damage. The closer you are, the sooner it returns.`,
    three: `When all three have hit within ${ALIGN_WITHIN} seconds, the boss is slowed for ${ALIGN_SLOWS}.`,
    spell: 'Letting go of a spell sends every orb at hand after it.',
  },
  linden: {
    name: 'Elderbough', word: 'staff', every: 0.8, range: '3.6 steps', story: 'The oldest wood let go of one branch, and Linden was standing under it. It still grows a little.',
    attack: `A wide swing for ${SWEEP} damage. You have to be close.`,
    three: `Every third hit in a row is a ground slam for ${POUND} damage, 5 steps around, that heals you and friends close by for ${POUND_HEALS} and crushes saplings.`,
    spell: 'The swing after a spell is a ground slam at once.',
  },
  wick: {
    name: 'Moth Lanterns', word: 'lanterns', every: 0.75, range: 'Finds the boss', story: 'Three cage lanterns on chains. Stray souls come to the light like moths, and work off their stay.',
    attack: `The lanterns take turns to throw a flame that finds the boss by itself, for ${FLAME} damage.`,
    three: `Each hit brings a soul back. With three, the next attack lets them all loose for ${SPIRIT} damage each, and gives you ${SPIRIT_MANA} mana.`,
    spell: 'Every spell you let go catches a soul too.',
  },
  mora: {
    name: 'Evening Bell', word: 'bell', every: 0.7, range: `${RING_REACH} steps, wide`, story: 'Rung every evening at the same time, so that nobody out there feels forgotten.',
    attack: `A ring of sound in front of you for ${RING} damage.`,
    three: `Every third hit is a deep toll for ${TOLL} damage, and each ancestor beside the boss strikes at once for ${KNELL}.`,
    spell: 'Every spell you let go counts as a hit.',
  },
};

/** A wizard's weapon. The times are on the world's clock. */
export interface Armed {
  /** When it can attack again, and until when a click that came too early counts. */
  next: number; asked: number;
  /** Steps filled, and when they are lost. */
  count: number; until: number;
  /** Until when the next attack is a beam (Arlo, after a dodge) or a ground slam (Linden, after a spell). */
  charged: number;
  /** Which circle, orb or lantern goes next, and so which element. */
  turn: number;
  /** When each orb is ready again, and when it last hit. */
  back: number[]; hit: number[];
}
export const unused = (): Armed => ({ next: 0, asked: -1, count: 0, until: 0, charged: 0, turn: 0, back: [0, 0, 0], hit: [-99, -99, -99] });

export type StrikeKind = 'bolt' | 'beam' | 'echo' | 'moon' | 'sweep' | 'pound' | 'flame' | 'spirit' | 'ring' | 'toll';
/** Something a weapon has sent out. It is not a spell, but it hurts a boss as its element does. */
export interface Strike {
  id: number; kind: StrikeKind; by: number; x: number; z: number; angle: number;
  /** Below zero it still waits to be sent. */
  age: number; life: number; power: number;
  /** Which circle, orb or lantern it came from. */
  slot: number; element: ElementId;
  /** 0 on its way, and 1 once it has hit or turned back. */
  stage: number;
  /** Turns towards the boss by itself. */
  seeks: boolean;
  /** In a duel, the rival it was sent at. */
  on?: number;
}

const FLIES: Record<StrikeKind, number> = { bolt: BOLT_RANGE / BOLT_SPEED, beam: 0.45, echo: ECHO_RANGE / BOLT_SPEED, moon: 4, sweep: 0.36, pound: 0.7, flame: 2.6, spirit: 3, ring: 0.45, toll: 0.8 };
/** Attacks that begin at the wizard, and not a little ahead. */
const FROM_THEM: ReadonlySet<StrikeKind> = new Set(['sweep', 'pound', 'beam', 'ring', 'toll']);

function send(w: World, p: Player, kind: StrikeKind, slot: number, angle: number, more: Partial<Strike> = {}): void {
  const from = FROM_THEM.has(kind) ? p : ahead(p, angle, 0.6);
  w.strikes.push({ id: w.nextId++, kind, by: p.id, x: from.x, z: from.z, angle, age: 0, life: FLIES[kind], power: 1 + STREAK_HONES * p.streak, slot, element: loadout(p.kit)!.build.elements[slot], stage: 0, seeks: false, ...(w.golem?.rival !== undefined && { on: w.golem.rival }), ...more });
}

/** Whether the boss is roughly where a wizard is aiming. */
function sees(w: World, p: Player, aim: number): boolean {
  const g = w.golem;
  return !!g && distance(p, g) <= MOON_SEES && turnBetween(angleTo(p, g), aim) <= AIM_HELP;
}
/** The orbs that are with their wizard and rested. */
const atHand = (w: World, p: Player) => [0, 1, 2].filter(slot => p.weapon.back[slot] <= w.time && !w.strikes.some(s => s.kind === 'moon' && s.by === p.id && s.slot === slot));
const throwMoon = (w: World, p: Player, slot: number, aim: number, wait = 0) =>
  send(w, p, 'moon', slot, aim, { seeks: sees(w, p, aim), age: -wait });
const fill = (w: World, a: Armed, lasts: number) => { a.count = Math.min(STEPS, a.count + 1); a.until = w.time + lasts; };
/** Souls stay until they are let loose. */
const FOR_GOOD = 1e6;

/** Attacks if the weapon can now. Gives what it did, or null. */
function attack(w: World, p: Player, aim: number, who: CharacterId): StrikeKind | null {
  const a = p.weapon;
  let kind: StrikeKind, rest = WEAPONS[who].every, slot = a.turn;
  switch (who) {
    case 'arlo':
      kind = a.charged > w.time ? 'beam' : 'bolt';
      a.charged = 0;
      send(w, p, kind, slot, aim);
      break;
    case 'sable': {
      const free = atHand(w, p), next = [0, 1, 2].map(i => (a.turn + i) % 3).find(i => free.includes(i));
      if (next === undefined) return null;
      slot = next;
      kind = 'moon';
      throwMoon(w, p, slot, aim);
      break;
    }
    case 'linden':
      kind = a.charged > w.time || a.count >= STEPS - 1 ? 'pound' : 'sweep';
      if (kind === 'pound') { a.charged = a.count = 0; rest = POUND_RESTS; }
      send(w, p, kind, slot, aim);
      break;
    case 'wick':
      kind = a.count >= STEPS ? 'spirit' : 'flame';
      if (kind === 'spirit') {
        a.count = 0;
        p.mana = Math.min(loadout(p.kit)!.mana, p.mana + SPIRIT_MANA);
        for (const each of [0, 1, 2]) send(w, p, kind, each, aim + (each - 1) * 0.9, { seeks: true });
      } else send(w, p, kind, slot, aim + (slot - 1) * 0.5, { seeks: true });
      break;
    case 'mora':
      kind = a.count >= STEPS - 1 ? 'toll' : 'ring';
      if (kind === 'toll') a.count = 0;
      send(w, p, kind, slot, aim);
      break;
  }
  a.turn = (slot + 1) % 3;
  a.next = w.time + rest;
  a.asked = -1;
  w.events.push({ type: 'strike', who: p.id, kind, slot });
  return kind;
}

/** Moves a wizard's weapon on. `press` is a click with no spell held, and `hold` a button kept down. */
export function stepWeapon(w: World, p: Player, aim: number, press: boolean, hold: boolean): void {
  const who = loadout(p.kit)?.character.id, a = p.weapon;
  if (!who) return;
  if (who === 'sable') a.count = a.hit.filter(t => w.time - t <= ALIGN_WITHIN).length;
  else if (w.time > a.until) a.count = 0;
  if (press) a.asked = w.time + EARLY;
  if (!hold && a.asked < w.time) return;
  if (w.time < a.next || p.frozen > 0 || !standing(p) || wearing(w, p, 'runestorm')) return;
  attack(w, p, aim, who);
}

/** Arlo's next attack after a dodge is a beam. */
export function primed(w: World, p: Player): void { p.weapon.charged = w.time + BEAM_AFTER_DODGE; }

/** What letting go of a spell does to the weapon. */
export function follow(w: World, p: Player, kind: SpellKind, aim: number): void {
  const a = p.weapon;
  switch (loadout(p.kit)?.character.id) {
    case 'arlo': {
      const at = sees(w, p, aim) ? angleTo(p, w.golem!) : aim, element = elementsOf(kind)[0]; // a spell of their own has none
      for (let slot = 0; slot < a.count; slot++) send(w, p, 'echo', slot, at, { ...(element && { element }), age: -0.1 * (slot + 1) });
      a.count = 0;
      break;
    }
    case 'sable': atHand(w, p).forEach((slot, i) => throwMoon(w, p, slot, aim, i * 0.09)); break;
    case 'linden': a.charged = w.time + POUND_AFTER_SPELL; break;
    case 'wick': fill(w, a, FOR_GOOD); break;
    case 'mora': fill(w, a, RINGS_LAST); break;
  }
}

const hits = (w: World, s: Strike, amount: number) => hurtGolem(w, amount * s.power, s.element, false, s.by, true);
/** Flies ahead in short hops, so nothing passes through the boss. Gives true when it touches. */
function fly(w: World, s: Strike, speed: number, dt: number, touch = 0.35): boolean {
  for (let left = speed * dt; left > 0; left -= 0.5) {
    if (s.seeks && w.golem) s.angle = angleTo(s, w.golem);
    Object.assign(s, ahead(s, s.angle, Math.min(0.5, left)));
    if (toGolem(w, s) <= touch) return true;
  }
  return false;
}
/** Flies back to its wizard. Gives true when it is there. */
function home(s: Strike, p: Player, speed: number, dt: number): boolean {
  const far = distance(s, p);
  Object.assign(s, ahead(s, s.angle = angleTo(s, p), Math.min(far, speed * dt)));
  return far <= 0.7;
}

const FLYING: ReadonlySet<StrikeKind> = new Set(['bolt', 'echo', 'moon', 'flame', 'spirit']);
/** Moves everything that weapons have sent out. */
export function stepStrikes(w: World, dt: number): void {
  if (!w.strikes.length) return;
  for (const s of w.strikes) {
    const p = w.players.find(q => q.id === s.by), was = s.age;
    s.age += dt;
    if (!p) { s.age = s.life; continue; }
    if (s.age < 0) continue;
    against(w, w.duel && goesFor(w, s), () => move(w, s, p, was, s.age - Math.max(0, was)));
    if (FLYING.has(s.kind) && !s.stage && s.age < s.life && (solidAt(w.land, s) || inWay(w, s))) { // a column or a wall
      if (s.kind === 'moon') s.stage = 1; else s.age = s.life;
      w.events.push({ type: 'chipped', x: s.x, z: s.z });
    }
  }
  w.strikes = w.strikes.filter(s => s.age < s.life);
}

function move(w: World, s: Strike, p: Player, was: number, dt: number) {
  const a = p.weapon, gone = () => { s.age = s.life; };
  switch (s.kind) {
    case 'bolt':
      if (!fly(w, s, BOLT_SPEED, dt)) break;
      hits(w, s, BOLT);
      fill(w, a, CIRCLES_LAST);
      gone();
      break;
    case 'echo':
      if (fly(w, s, BOLT_SPEED, dt)) { hits(w, s, ECHO); gone(); }
      break;
    case 'beam':
      if (was <= 0 && inLine(w, s, BEAM_RANGE, 0.5)) { hits(w, s, BEAM); fill(w, a, CIRCLES_LAST); }
      break;
    case 'moon': {
      if (!s.stage) {
        const met = fly(w, s, MOON_SPEED, dt, 0.4);
        if (met) {
          hits(w, s, MOON);
          a.hit[s.slot] = w.time;
          if (a.hit.every(t => w.time - t <= ALIGN_WITHIN)) {
            a.hit = [-99, -99, -99];
            slow(w, ALIGN_SLOWS, p.id);
            w.events.push({ type: 'aligned', who: p.id });
          }
        }
        if (met || (!s.seeks && s.age * MOON_SPEED >= MOON_RANGE)) s.stage = 1;
      } else if (home(s, p, MOON_SPEED * 1.15, dt)) gone();
      if (s.age >= s.life) a.back[s.slot] = w.time + MOON_RESTS;
      break;
    }
    case 'sweep':
      Object.assign(s, { x: p.x, z: p.z });
      if (s.stage || s.age < SWEEP_LANDS) break;
      s.stage = 1;
      if (inCone(w, s, SWEEP_REACH, 130)) { hits(w, s, SWEEP); fill(w, a, SWINGS_LAST); }
      break;
    case 'pound':
      if (s.stage || s.age < POUND_LANDS) break;
      s.stage = 1;
      crush(w, s, POUND_REACH);
      if (toGolem(w, s) > POUND_REACH) break;
      hits(w, s, POUND);
      for (const q of alliesOf(w, p.id)) if (distance(q, s) <= POUND_CARES) heal(q, POUND_HEALS);
      break;
    case 'flame': // it comes back with a soul
      if (s.stage) { if (home(s, p, SOUL_SPEED, dt)) gone(); break; }
      if (!fly(w, s, FLAME_SPEED, dt)) break;
      hits(w, s, FLAME);
      fill(w, a, FOR_GOOD);
      s.stage = 1;
      break;
    case 'spirit':
      s.seeks = s.age > SPIRIT_FANS;
      if (fly(w, s, SPIRIT_SPEED, dt)) { hits(w, s, SPIRIT); gone(); }
      break;
    case 'ring': case 'toll':
      if (s.stage || s.age < RING_LANDS) break;
      s.stage = 1;
      if (inCone(w, s, RING_REACH, RING_DEGREES)) { hits(w, s, s.kind === 'toll' ? TOLL : RING); if (s.kind === 'ring') fill(w, a, RINGS_LAST); }
      if (s.kind === 'toll') for (const e of w.effects) if (e.kind === 'ancestor' && e.by === p.id && toGolem(w, e) <= ANCESTOR_REACH) { hits(w, s, KNELL); w.events.push({ type: 'knell', x: e.x, z: e.z }); }
      break;
  }
}
