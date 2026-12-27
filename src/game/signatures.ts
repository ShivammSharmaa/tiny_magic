import type { SignatureId } from '../spells';
import { grant, shield, dodged } from './boons';
import { SPARE_PARTS, SPARE_WARD } from './characters';
import { ahead, angleTo, distance, end, heal, hurtGolem, interrupt, pushGolem, standing, turnBetween, wearing } from './combat';
import { WALL_WIDTH, ignite, root, slow, smash, soak, toGolem, touchesWall, type Effect } from './effects';
import { alliesOf, rivals } from './duel';
import { ROCK_SPEED, WARNING } from './golem';
import { loadout } from './loadout';
import { aside } from './places';
import { ARENA_RADIUS, getUp, keepInside, type Player, type World } from './world';

/** Seconds each lasts at full strength. */
export const SIGNATURE_LIFE: Record<SignatureId, number> = {
  dash: 0.6, volley: 1.6, parry: 1.3, runestorm: 2.45,
  stillness: 6, doom: 6.6, rewind: 0.8, eclipse: 5,
  stag: 1.4, barkskin: 6, tether: 4, heartwood: 7,
  lantern: 14, flare: 0.8, mine: 15, lighthouse: 10.2,
  ancestor: 14, bonewall: 6, whisper: 8, procession: 8,
};

/** How much more an open boss takes, how much of a blinded boss's blows gets through, and how much bark lets through. */
export const EXPOSED = 1.2, WEAKENED = 0.65, BARKED = 0.7;
export const DASH_SECONDS = 0.4;
/** Online, the dash protects a little longer, to cover the time it takes to reach the player's own computer. */
const DASH_GRACE = 0.2;
const DASH_CUT = 15, DASH_REACH = 1.2;
const BLADES = 5, BLADE = 4, BLADE_FAN = 0.17, BLADE_SPEED = 20, BLADE_RANGE = 14, RETURNS = 0.5;
const PARRY = 15, PARRY_HEALS = 10;
export const RUNESTORM_RADIUS = 7;
export const CUT_GAP = 0.3;
const CUTS = 8, CUT = 5, LAST_BURST = 12;
export const STILL_RADIUS = 4.5;
const STILL_SHOTS = 0.35, FREEZES = 1.2;
export const DOOM_SECONDS = 6;
const DOOM_AIM = 0.45, DOOM_RANGE = 15;
/** The share of the damage a marked boss takes that strikes again, and the least and the most that can be. */
export const DOOM_SHARE = 0.4, DOOM_LEAST = 10, DOOM_MOST = 36;
export const REWIND_HEALS = 30;
const REWIND_SECONDS = 3, REWIND_MANA = 25, TRAIL_EVERY = 0.25;
export const ECLIPSE_RADIUS = 6;
const ECLIPSE_HOLDS = 1.5, ECLIPSE_WEARS = 7, BOLTS = 3, BOLT = 5;
export const BOLT_GAP = 1.5;
const STAG_SPEED = 13, STAG = 14, STAG_PUSH = 4, OPENED = 4;
const BARK_RADIUS = 8;
export const TETHER_RANGE = 9, TETHER_FAR = 13;
const TETHER_LONG = 6, TETHER = 3.6, TETHER_HEALS = 2.2;
export const FOREST_RADIUS = 6;
const FOREST_HEALS = 3, FOREST_TEARS = 4, FOREST_ROOTS = 2, FOREST_LIFTS = 1;
export const SHOT_EVERY = 1.7;
const MOST_DEVICES = 2, SHOT = 2.7, SHOT_BURNS = 1.2;
export const LANTERN_RANGE = 11;
const FLARE_SPEED = 22, FLARE = 10, BLINDS = 5, STUNS = 1;
const MINE_THROW = 8, MINE = 19;
export const MINE_RADIUS = 3, MINE_ARMS = 0.8, MINE_FEELS = 1.8;
export const BEAM_RANGE = 12, LIT_RADIUS = 7;
/** One turn of the beam, and with Wind. */
export const BEAM_TURN = 2, BEAM_FAST = 1.33;
export const BEAM_FIRST = 1;
const BEAM = 6.4;
/** An ancestor: how fast it walks, how close it stands to the boss and still reaches it, and how often it strikes. */
const ANCESTOR_SPEED = 5, ANCESTOR_STANDS = 0.9, ANCESTOR = 2.9, ANCESTOR_LONG = 20, ANCESTOR_BODY = 0.4, /** How far apart two of them stand. */ ANCESTOR_APART = 1.4;
export const ANCESTOR_REACH = 2, ANCESTOR_EVERY = 1.6;
/** The share of a blow that still gets through when an ancestor steps in, and the smallest blow they get up for. */
export const KINSHIP = 0.5, KINSHIP_LEAST = 4;
export const BONE = 5, BONES = 3;
const BONES_AHEAD = 3, BONES_HEAL = 2, BONES_SHELTER = 5;
const WHISPER = 10, HUSHED_FOR = 1;
/** How far into its warning an attack gets before a whisper breaks it off. */
export const HUSHED_AFTER = 0.4;
/** Seven of them, how long each takes to reach the boss, and how far behind each other they are. */
export const WALKERS = 7, WALK_SECONDS = 1.4, WALK_GAP = 0.9;
export const PROCESSION_GUARDS = 3;
const WALKER = 5.5, PROCESSION_RANGE = 16, PROCESSION_BEHIND = 2, LANTERNS_BURN = 2;

/** Someone from Mora's family takes a part of a blow that is about to land. Gives whether anyone did. A procession goes before her own ancestors, who would have to leave for it. */
export function stepsIn(w: World, p: Player, amount: number): boolean {
  if (amount < KINSHIP_LEAST) return false;
  const walk = w.effects.find(e => e.kind === 'procession' && e.age < e.life && (e.guards ?? 0) > 0 && !rivals(w, e.by, p.id));
  const near = walk ?? w.effects.filter(e => e.kind === 'ancestor' && e.by === p.id && e.age < e.life).sort((a, b) => distance(a, p) - distance(b, p))[0];
  if (!near) return false;
  if (walk) walk.guards!--; else end(w, near);
  w.events.push({ type: 'kinship', who: p.id, kind: near.kind, x: near.x, z: near.z });
  return true;
}

/** A Bone wall has stopped something, and throws a bone back at whoever stands where the boss would. */
export function throwBone(w: World, e: Effect): void {
  w.events.push({ type: 'blocked' });
  if (e.stage >= BONES) return;
  e.stage++;
  w.events.push({ type: 'bone', x: e.x, z: e.z });
  hurtGolem(w, BONE * e.power, 'bonewall', false, e.by);
}

/** A blow that comes in while Parry is up goes back at the boss. Gives whether there was one. */
export function turnBack(w: World, p: Player): boolean {
  const guard = wearing(w, p, 'parry');
  if (!guard) return false;
  end(w, guard);
  w.events.push({ type: 'parried', who: p.id });
  p.castPause = 0;
  strike(w, guard, PARRY);
  if (guard.twist) heal(p, PARRY_HEALS);
  return true;
}

/** Remembers where Sable was, for Rewind. */
export function remember(w: World, p: Player): void {
  const last = p.trail[p.trail.length - 1];
  if (last && w.time - last.t < TRAIL_EVERY) return;
  p.trail.push({ t: w.time, x: p.x, z: p.z, hp: p.hp });
  if (p.trail.length > REWIND_SECONDS / TRAIL_EVERY + 1) p.trail.shift();
}

/** Hits the boss, and lets the caster's elements add what they add. */
function strike(w: World, e: Effect, amount: number, steady = false) {
  hurtGolem(w, amount * e.power, e.kind, steady, e.by);
  land(w, e);
}

/** What the caster's three elements add to a spell that lands. Once for each cast, however often it hits. Stone's share is in the spell's strength. */
function land(w: World, e: Effect) {
  if (e.landed) return;
  e.landed = true;
  for (const other of w.effects) if (other.cast === e.cast) other.landed = true;
  const p = w.players.find(q => q.id === e.by), kit = p && loadout(p.kit);
  if (!p || !kit) return;
  const { has } = kit;
  if (has.water) soak(w, 2);
  if (has.fire) ignite(w, 2, p.id);
  if (has.frost) slow(w, 1.5, p.id);
  if (has.storm) hurtGolem(w, 2, 'storm', false, p.id);
  if (has.wind) pushGolem(w, p, 1.5);
  if (has.nature) heal(p, 2);
}

/** What the caster's three elements add to a spell that helps. */
function aid(w: World, p: Player) {
  const kit = loadout(p.kit);
  if (!kit) return;
  const { has } = kit;
  if (has.fire) grant(w, p, 'kindled', 8);
  if (has.stone) shield(p, 8);
  if (has.wind) grant(w, p, 'haste', 3);
  if (has.frost && w.golem && distance(p, w.golem) <= 8) slow(w, 1.5, p.id);
  if (has.storm) p.castPause = Math.max(0, p.castPause - 0.8);
  if (has.water) p.mana = Math.min(kit.mana, p.mana + 8);
  if (has.nature) heal(p, 3);
}

/** Stops the boss dead for a moment. */
function hold(w: World, seconds: number) {
  const g = w.golem;
  if (!g || g.dummy) return;
  interrupt(w);
  Object.assign(g, { state: 'held', attack: null, timer: seconds });
}
const expose = (w: World, seconds: number) => { if (w.golem) w.golem.exposedLeft = Math.max(w.golem.exposedLeft, seconds); };

/** Wick can have two of each device, and Mora two ancestors. The oldest makes room for a new one. */
function makeRoom(w: World, e: Effect) {
  const mine = w.effects.filter(o => o.kind === e.kind && o.by === e.by);
  for (const old of mine.slice(0, Math.max(0, mine.length - MOST_DEVICES))) end(w, old);
}
/** Whether an earlier spell of the same kind already does this. The healing of several never adds up. */
const already = (w: World, e: Effect, does: (o: Effect) => boolean) => w.effects.some(o => o.kind === e.kind && o.id < e.id && o.age < o.life && does(o));
/** A device that is used up gives back some mana, and parts that take a little damage. */
function spent(w: World, e: Effect) {
  const p = w.players.find(q => q.id === e.by), kit = p && loadout(p.kit);
  if (p && kit) { p.mana = Math.min(kit.mana, p.mana + SPARE_PARTS); shield(p, SPARE_WARD); }
}

/** Starts a character's own spell. It is already among the effects. */
export function beginSignature(w: World, e: Effect): void {
  const p = w.players.find(q => q.id === e.by), g = w.golem;
  e.cast = e.id;
  if (!p) return;
  if (loadout(p.kit)?.twisted.has(e.kind as SignatureId)) e.twist = true;
  switch (e.kind as SignatureId) {
    case 'dash':
      p.dodge = { x: Math.sin(e.angle), z: -Math.cos(e.angle), left: DASH_SECONDS + (w.online ? DASH_GRACE : 0) };
      w.events.push({ type: 'dash', who: p.id, aim: e.angle });
      dodged(w, p);
      break;
    case 'volley':
      for (let i = 1; i < BLADES; i++) w.effects.push({ ...e, id: w.nextId++, angle: e.angle + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * BLADE_FAN });
      break;
    case 'stillness': aid(w, p); break;
    case 'doom':
      w.effects = w.effects.filter(o => o === e || o.kind !== 'doom' || (w.duel && o.by !== e.by));
      if (!g || distance(p, g) > DOOM_RANGE || turnBetween(angleTo(p, g), e.angle) > DOOM_AIM) { e.age = e.life; if (g) g.doomHeld = null; break; } // nothing there to mark
      Object.assign(e, { x: g.x, z: g.z });
      g.doomHeld = 0;
      w.events.push({ type: 'doomed', who: p.id });
      land(w, e);
      break;
    case 'rewind': {
      const then = p.trail[0], from = { x: p.x, z: p.z };
      if (then) {
        Object.assign(p, { x: then.x, z: then.z });
        if (then.hp > p.hp) p.hp = Math.min(p.maxHp, p.hp + Math.min(REWIND_HEALS * e.power, then.hp - p.hp));
      }
      Object.assign(p, { chill: 0, frozen: 0, heat: 0, trail: [] });
      Object.assign(p.dodge, { left: 0 });
      Object.assign(e, from); // a shadow stays behind
      if (e.twist) p.mana = Math.min(loadout(p.kit)!.mana, p.mana + REWIND_MANA);
      aid(w, p);
      w.events.push({ type: 'rewind', who: p.id, x: p.x, z: p.z });
      break;
    }
    case 'barkskin':
      for (const q of alliesOf(w, p.id)) {
        if (q === p || !standing(q) || distance(p, q) > BARK_RADIUS) continue;
        w.effects = w.effects.filter(o => o.kind !== 'barkskin' || o.by !== q.id);
        w.effects.push({ ...e, id: w.nextId++, by: q.id, x: q.x, z: q.z, angle: q.aim });
      }
      aid(w, p);
      break;
    case 'tether': if (e.twist) e.life = TETHER_LONG; break;
    case 'heartwood': aid(w, p); break;
    case 'lantern':
      Object.assign(e, ahead(p, e.angle + 0.5, 2.2));
      keepInside(e, 1);
      makeRoom(w, e);
      break;
    case 'mine': {
      const far = g && turnBetween(angleTo(p, g), e.angle) <= DOOM_AIM ? Math.min(MINE_THROW, distance(p, g)) : MINE_THROW;
      Object.assign(e, ahead(p, g && far < MINE_THROW ? angleTo(p, g) : e.angle, far));
      keepInside(e, 1);
      makeRoom(w, e);
      break;
    }
    case 'lighthouse':
      Object.assign(e, ahead(p, e.angle - 0.9, 2.4));
      keepInside(e, 1.5);
      break;
    case 'ancestor':
      Object.assign(e, ahead(p, e.angle - 0.8, 1.6));
      keepInside(e, 1);
      if (e.twist) e.life = ANCESTOR_LONG;
      makeRoom(w, e);
      break;
    case 'bonewall':
      Object.assign(e, ahead(p, e.angle, BONES_AHEAD));
      aid(w, p);
      break;
    case 'whisper':
      if (!g || distance(p, g) > DOOM_RANGE || turnBetween(angleTo(p, g), e.angle) > DOOM_AIM) { e.age = e.life; break; } // nobody there to call
      Object.assign(e, { x: g.x, z: g.z });
      strike(w, e, WHISPER);
      if (g.rival === undefined) break;
      hush(w, e); // a wizard has no attack to wait for
      break;
    case 'procession':
      Object.assign(e, ahead(p, e.angle, -PROCESSION_BEHIND));
      keepInside(e, 0.5);
      e.guards = PROCESSION_GUARDS;
      break;
  }
}
/** The whisper breaks off what the boss is doing, and is used up. */
function hush(w: World, e: Effect) {
  e.stage = 1;
  e.life = e.age + 0.6;
  interrupt(w);
  if (e.twist) hold(w, HUSHED_FOR);
  w.events.push({ type: 'hushed', x: e.x, z: e.z });
}

/** An ancestor walks up to the boss, and round a column in the way. */
function follow(w: World, e: Effect, g: { x: number; z: number }, dt: number) {
  const gap = toGolem(w, e) - ANCESTOR_STANDS;
  e.angle = angleTo(e, g);
  if (gap <= 0.01) { // the one who came later goes round the boss until there is room
    if (!w.effects.some(o => o.kind === 'ancestor' && o.id < e.id && distance(o, e) < ANCESTOR_APART)) return;
    const next = ahead(e, e.angle + Math.PI / 2, ANCESTOR_SPEED * 0.5 * dt);
    aside(w.land, next, ANCESTOR_BODY);
    Object.assign(e, { x: next.x, z: next.z });
    return;
  }
  const far = Math.min(gap, ANCESTOR_SPEED * dt), to = ahead(e, e.angle, far);
  if (aside(w.land, to, ANCESTOR_BODY)) {
    const back = distance(e, to), side = Math.sin(angleTo(e, to) - e.angle) < 0 ? -1 : 1; // the way it is already turning
    if (back < far) Object.assign(to, ahead(to, e.angle + (side * Math.PI) / 2, far - back));
    aside(w.land, to, ANCESTOR_BODY);
  }
  Object.assign(e, { x: to.x, z: to.z });
}
/** Whether someone stands in the shelter of a Bone wall, on the side it was cast from. */
function behind(e: Effect, p: { x: number; z: number }): boolean {
  const dx = p.x - e.x, dz = p.z - e.z, sin = Math.sin(e.angle), cos = Math.cos(e.angle), off = dx * sin - dz * cos;
  return off < 0 && off > -BONES_SHELTER && Math.abs(dx * cos + dz * sin) <= (WALL_WIDTH * e.size) / 2;
}

/** Moves a character's own spell on. */
export function moveSignature(w: World, e: Effect, dt: number): void {
  const g = w.golem, near = toGolem(w, e);
  switch (e.kind as SignatureId) {
    case 'dash':
      if (e.stage || near > DASH_REACH) break;
      e.stage = 1;
      if (e.twist) interrupt(w);
      strike(w, e, DASH_CUT);
      break;
    case 'volley': { // stage 1: it has cut on the way out, and 2: on the way back
      const back = e.age * BLADE_SPEED >= BLADE_RANGE, p = w.players.find(q => q.id === e.by);
      if (back && (!e.twist || !p)) { e.age = e.life; break; }
      if (back && p) {
        const far = distance(e, p);
        Object.assign(e, ahead(e, e.angle = angleTo(e, p), Math.min(far, BLADE_SPEED * dt)));
        if (far < 0.6) e.age = e.life;
      } else Object.assign(e, ahead(e, e.angle, BLADE_SPEED * dt));
      const pass = back ? 2 : 1;
      if (toGolem(w, e) > 0.35 * e.size || e.stage & pass) break;
      e.stage |= pass;
      strike(w, e, back ? BLADE * RETURNS : BLADE);
      if (!e.twist) e.age = e.life;
      break;
    }
    case 'runestorm':
      while (e.stage < CUTS && e.age >= (e.stage + 1) * CUT_GAP) {
        e.stage++;
        if (near <= RUNESTORM_RADIUS * e.size) strike(w, e, CUT);
        if (e.stage < CUTS || !e.twist) continue;
        w.events.push({ type: 'explode', kind: 'runestorm', x: e.x, z: e.z });
        if (near <= RUNESTORM_RADIUS * e.size) { strike(w, e, LAST_BURST); ignite(w, 3, e.by); }
      }
      break;
    case 'stillness': {
      const radius = STILL_RADIUS * e.size;
      if (near <= radius) {
        slow(w, 0.2);
        if (e.twist && !e.stage) { e.stage = 1; hold(w, FREEZES); }
      }
      for (const rock of w.rocks) if (!rock.friendly && distance(rock, e) <= radius) { // take back most of the way it is about to fly
        rock.x -= rock.dx * ROCK_SPEED * dt * (1 - STILL_SHOTS);
        rock.z -= rock.dz * ROCK_SPEED * dt * (1 - STILL_SHOTS);
        rock.left += dt * (1 - STILL_SHOTS);
      }
      for (const p of alliesOf(w, e.by)) if (distance(p, e) <= radius) grant(w, p, 'quick', 0.15);
      break;
    }
    case 'doom':
      if (!g) break;
      Object.assign(e, { x: g.x, z: g.z });
      if (e.stage || e.age < DOOM_SECONDS) break;
      e.stage = 1;
      w.events.push({ type: 'explode', kind: 'doom', x: e.x, z: e.z });
      { const held = Math.max(DOOM_LEAST, g.doomHeld ?? 0); g.doomHeld = null; hurtGolem(w, held * e.power, 'doom', false, e.by); }
      if (e.twist) ignite(w, 5, e.by);
      break;
    case 'eclipse': // stage 1: the boss is caught, and one more for each bolt
      if (near > ECLIPSE_RADIUS * e.size) break;
      if (!e.stage) { e.stage = 1; hold(w, ECLIPSE_HOLDS); }
      expose(w, 0.2);
      strike(w, e, ECLIPSE_WEARS * dt, true);
      while (e.twist && e.stage <= BOLTS && e.age >= e.stage * BOLT_GAP) {
        e.stage++;
        w.events.push({ type: 'explode', kind: 'eclipse', x: e.x, z: e.z });
        hurtGolem(w, BOLT * e.power, 'storm', false, e.by);
      }
      break;
    case 'stag':
      Object.assign(e, ahead(e, e.angle, STAG_SPEED * dt));
      smash(w, e, 1.4 * e.size);
      if (Math.hypot(e.x, e.z) > ARENA_RADIUS + 1) e.age = e.life;
      if (e.stage || toGolem(w, e) > 0.9 * e.size) break;
      e.stage = 1;
      e.life = Math.min(e.life, e.age + 0.35); // it leaps on and fades
      interrupt(w);
      strike(w, e, STAG);
      pushGolem(w, ahead(e, e.angle, -3), STAG_PUSH);
      if (e.twist) expose(w, OPENED);
      break;
    case 'tether': {
      const holds = (o: Effect) => toGolem(w, o) <= (o.twist ? TETHER_FAR : TETHER_RANGE);
      if (!holds(e)) break;
      strike(w, e, TETHER * dt, true);
      const p = w.players.find(q => q.id === e.by)!;
      let weakest: Player | null = null;
      for (const q of alliesOf(w, e.by)) if (q !== p && standing(q) && (!weakest || q.hp / q.maxHp < weakest.hp / weakest.maxHp)) weakest = q;
      heal(p, (TETHER_HEALS / 2) * e.power * dt);
      if (weakest && !already(w, e, o => o.by !== weakest!.id && holds(o))) heal(weakest, TETHER_HEALS * e.power * dt);
      break;
    }
    case 'heartwood': {
      if (e.twist) { const p = w.players.find(q => q.id === e.by); if (p && standing(p)) Object.assign(e, { x: p.x, z: p.z }); }
      const radius = FOREST_RADIUS * e.size;
      for (const p of alliesOf(w, e.by)) {
        if (distance(p, e) > radius) continue;
        if (p.down && !p.away && e.age >= FOREST_LIFTS) getUp(w, p, e.by);
        if (!already(w, e, o => distance(p, o) <= FOREST_RADIUS * o.size)) heal(p, FOREST_HEALS * e.power * dt);
      }
      if (toGolem(w, e) > radius) break;
      if (!e.stage) { e.stage = 1; root(w, FOREST_ROOTS); }
      strike(w, e, FOREST_TEARS * dt, true);
      break;
    }
    case 'lantern':
      while (e.age >= (e.stage + 1) * SHOT_EVERY) {
        e.stage++;
        if (near > LANTERN_RANGE || !g) continue;
        w.events.push({ type: 'zap', x: e.x, z: e.z });
        strike(w, e, SHOT);
        if (e.twist) ignite(w, SHOT_BURNS, e.by);
      }
      if (e.age >= e.life) spent(w, e);
      break;
    case 'flare':
      for (let i = 0; i < 2 && !e.stage; i++) { // two short hops, so it can't pass through the boss
        Object.assign(e, ahead(e, e.angle, (FLARE_SPEED * dt) / 2));
        if (!g || toGolem(w, e) > 0.4 * e.size) continue;
        e.stage = 1;
        e.life = e.age + 0.3;
        strike(w, e, FLARE);
        g.weakLeft = Math.max(g.weakLeft, BLINDS);
        w.events.push({ type: 'blinded' });
        if (e.twist) hold(w, STUNS);
      }
      break;
    case 'mine':
      if (e.age >= MINE_ARMS && near <= MINE_FEELS) {
        w.events.push({ type: 'explode', kind: 'mine', x: e.x, z: e.z });
        if (g!.attack === 'charge' || g!.attack === 'breach') interrupt(w);
        if (near <= MINE_RADIUS * e.size) strike(w, e, MINE);
        if (e.twist) expose(w, OPENED);
        e.age = e.life;
      }
      if (e.age >= e.life) spent(w, e);
      break;
    case 'lighthouse':
      while (e.age >= BEAM_FIRST + e.stage * (e.twist ? BEAM_FAST : BEAM_TURN)) {
        e.stage++;
        if (near <= BEAM_RANGE) strike(w, e, BEAM);
      }
      for (const p of alliesOf(w, e.by)) if (distance(p, e) <= LIT_RADIUS) grant(w, p, 'lit', 0.15);
      break;
    case 'ancestor':
      if (g && near < Infinity) follow(w, e, g, dt);
      while (e.age >= (e.stage + 1) * ANCESTOR_EVERY) {
        e.stage++;
        if (toGolem(w, e) <= ANCESTOR_REACH) strike(w, e, ANCESTOR);
      }
      break;
    case 'bonewall':
      w.rocks = w.rocks.filter(rock => {
        if (rock.friendly || !touchesWall(e, rock, 0.5)) return true;
        throwBone(w, e);
        return false;
      });
      if (e.twist) for (const p of alliesOf(w, e.by)) if (behind(e, p) && !already(w, e, o => o.twist === true && behind(o, p))) heal(p, BONES_HEAL * e.power * dt);
      break;
    case 'whisper':
      if (!g || e.stage || g.rival !== undefined) break;
      Object.assign(e, { x: g.x, z: g.z });
      if (g.state === 'warn' && g.attack && g.timer <= WARNING[g.attack] - HUSHED_AFTER) hush(w, e);
      break;
    case 'procession':
      while (e.stage < WALKERS && e.age >= WALK_SECONDS + e.stage * WALK_GAP) {
        e.stage++;
        if (near > PROCESSION_RANGE) continue;
        strike(w, e, WALKER);
        if (e.twist) ignite(w, LANTERNS_BURN, e.by);
      }
      break;
  }
}
