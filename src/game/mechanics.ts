import { distance, eased, evading, hurtPlayer, spared, standing } from './combat';
import type { SpellKind } from '../spells';
import { BOSSES } from './bosses';
import { WIELDS } from './elements';
import { healthFor, type Golem } from './golem';
import { beside, grounded, warmed } from './places';
import type { World } from './world';

/**
 * What makes each boss play differently, beyond its attacks. Each is a rule of its own:
 * - the golem wears stoneskin that halves damage until a rock turned back at it cracks the skin
 * - the dragon's heat burns anyone close, until water has soaked it
 * - the titan's frostbite freezes a wizard it hits twice in a row, so they cannot cast
 * - the roc marks where each wizard stands, and a bolt falls there a moment later
 * - the tree plants saplings that heal it, until they are trampled, hit or the tree is burning
 * - the kraken brings the tide in, which slows every wizard and carries lightning, until frost freezes it
 */
/** The golem's stoneskin: how much damage gets through, and how much once cracked. Kept in a table so tests can set it to 1. */
export const SKIN = { armored: 0.6, cracked: 1.25 };
export const CRACKED_SECONDS = 10;
export const HEAT_RADIUS = 4.5, ENRAGED_HEAT_RADIUS = 6, HEAT_PER_SECOND = 2;
export const CHILL_SECONDS = 6, FREEZE_SECONDS = 2;
export const MARK_EVERY = 8, ENRAGED_MARK_EVERY = 5.5, MARK_WARNING = 1.6, MARK_RADIUS = 2.2, MARK_DAMAGE = 10, MARK_AFTER = 0.3;

/** A spot the roc has marked, which counts down to a bolt. `t` runs from MARK_WARNING down to -MARK_AFTER, when it is gone. */
export interface Mark { x: number; z: number; t: number; struck: boolean }

/** The tree's saplings: how often it plants, how long they take to root, and the health each gives it a second against one wizard. */
export const PLANT_EVERY = 12, SAPLING_ROOTS = 2, SAPLING_HEALS = 0.6, MOST_SAPLINGS = 6;
const PLANTS = 2, ENRAGED_PLANTS = 3, TRAMPLE = 1.3, GOLDEN_ANGLE = 2.4;
export interface Sapling { id: number; x: number; z: number; age: number }
/** Spells that clear a sapling, and how near they must come. */
const CLEARS: Partial<Record<SpellKind, number>> = { fire: 1.2, boulder: 1.5, windblade: 1.4, quake: 6.5, firewhirl: 2, wildfire: 3.5, blast: 4 };

/** The kraken's tide: how often it comes, how long it takes to rise and how long it stays. Wizards wade at this share of their speed. */
export const TIDE_EVERY = 14, ENRAGED_TIDE_EVERY = 10, TIDE_RISES = 1.6, TIDE_SECONDS = 7, WADING = 0.6;
/** Whether the water is in. While it is still rising it slows nobody. */
export const flooded = (g: Pick<Golem, 'tide'> | null) => !!g && g.tide > 0 && g.tide <= TIDE_SECONDS;

export const emptyMechanics = (): Pick<Golem, 'crackedLeft' | 'marks' | 'markIn' | 'saplings' | 'plantIn' | 'planted' | 'tide' | 'tideIn'> =>
  ({ crackedLeft: 0, marks: [], markIn: MARK_EVERY, saplings: [], plantIn: PLANT_EVERY, planted: 0, tide: 0, tideIn: TIDE_EVERY });

/** How much damage the boss takes before its weakness to the element. */
export function defence(g: Golem): number {
  if (g.boss !== 'golem' || g.dummy) return 1;
  return g.crackedLeft > 0 ? SKIN.cracked : SKIN.armored;
}

/** A rock thrown back at the golem, or a Boulder, splits its skin for a while. */
export function crack(w: World, seconds = CRACKED_SECONDS): void {
  const g = w.golem;
  if (!g || g.boss !== 'golem' || g.dummy || g.rival !== undefined) return;
  g.crackedLeft = Math.max(g.crackedLeft, seconds);
  w.events.push({ type: 'cracked' });
}

/** The titan's cold: a first hit chills, and a second while still chilled freezes. Gives whether this one froze them. */
export function chill(w: World, p: World['players'][number]): void {
  if (warmed(w, p)) return;
  if (p.chill > 0) {
    p.chill = 0;
    p.frozen = FREEZE_SECONDS;
    w.events.push({ type: 'frozen', who: p.id });
  } else {
    p.chill = CHILL_SECONDS;
    w.events.push({ type: 'chilled', who: p.id });
  }
}

export const frozen = (p: { frozen: number }) => p.frozen > 0;

export function stepMechanics(w: World, g: Golem, dt: number): void {
  for (const p of w.players) { // these run down for everyone, whichever boss is left
    p.chill = Math.max(0, p.chill - dt);
    p.frozen = Math.max(0, p.frozen - dt);
  }
  if (g.dummy || w.phase === 'won' || w.phase === 'lost') return;
  g.crackedLeft = Math.max(0, g.crackedLeft - dt);
  if (g.boss === 'dragon') heat(w, g, dt);
  if (g.boss === 'roc') marks(w, g, dt);
  if (g.boss === 'tree') grove(w, g, dt);
  if (g.boss === 'kraken') sea(w, g, dt);
}

/** The dragon burns whoever stands close, a little at a time. Soaking it puts the fire out. */
function heat(w: World, g: Golem, dt: number): void {
  if (g.soakLeft > 0 || g.state === 'held') return;
  const radius = g.enraged ? ENRAGED_HEAT_RADIUS : HEAT_RADIUS;
  for (const p of w.players) {
    if (!standing(p) || evading(w, p) || distance(p, g) > radius || beside(w, p, 'pool') >= 0) { p.heat = Math.max(0, p.heat - dt); continue; }
    p.heat += HEAT_PER_SECOND * dt;
    if (p.heat >= 1) { const burn = Math.floor(p.heat); p.heat -= burn; hurtPlayer(w, burn, p, false, WIELDS[g.boss].breath); }
  }
}

/** The roc marks each wizard's spot, and a moment later a bolt lands there. Moving out of the ring, or dodging, is the answer. */
function marks(w: World, g: Golem, dt: number): void {
  if (g.state !== 'held' && (g.markIn -= dt * (g.slowLeft > 0 ? g.speedScale : 1)) <= 0) {
    g.markIn = g.enraged ? ENRAGED_MARK_EVERY : MARK_EVERY;
    for (const p of w.players) if (standing(p)) g.marks.push({ x: p.x, z: p.z, t: MARK_WARNING, struck: false });
    if (g.marks.length) w.events.push({ type: 'marked' });
  }
  for (const m of g.marks) {
    m.t -= dt;
    if (m.t > 0 || m.struck) continue;
    m.struck = true;
    w.events.push({ type: 'bolt', x: m.x, z: m.z });
    for (const p of w.players) if (standing(p) && !evading(w, p) && distance(p, m) <= MARK_RADIUS && !grounded(w, p) && !spared(w, p)) hurtPlayer(w, MARK_DAMAGE, p, false, WIELDS[g.boss].breath, undefined, eased(w, p, MARK_DAMAGE));
  }
  g.marks = g.marks.filter(m => m.t > -MARK_AFTER);
}

/** Crushes the saplings this near a spot. */
export function crush(w: World, spot: { x: number; z: number }, near: number): void {
  const g = w.golem;
  if (!g) return;
  for (const s of g.saplings) if (distance(spot, s) <= near) w.events.push({ type: 'trampled', x: s.x, z: s.z });
  g.saplings = g.saplings.filter(s => distance(spot, s) > near);
}

/** The tree plants saplings in a ring around itself. Once rooted, each heals it, unless it is burning. */
function grove(w: World, g: Golem, dt: number): void {
  if (g.state !== 'held' && (g.plantIn -= dt * (g.slowLeft > 0 ? g.speedScale : 1)) <= 0) {
    g.plantIn = PLANT_EVERY;
    const room = Math.min(g.enraged ? ENRAGED_PLANTS : PLANTS, MOST_SAPLINGS - g.saplings.length);
    for (let i = 0; i < room; i++) {
      const way = ++g.planted * GOLDEN_ANGLE, far = g.planted % 2 ? 9 : 11;
      g.saplings.push({ id: g.planted, x: g.x + Math.sin(way) * far, z: g.z - Math.cos(way) * far, age: 0 });
    }
    if (room > 0) w.events.push({ type: 'planted' });
  }
  g.saplings = g.saplings.filter(s => {
    s.age += dt;
    const gone = w.players.some(p => standing(p) && distance(p, s) <= TRAMPLE)
      || w.effects.some(e => { const near = CLEARS[e.kind]; return near !== undefined && distance(e, s) <= near * e.size; });
    if (gone) w.events.push({ type: 'trampled', x: s.x, z: s.z });
    return !gone;
  });
  if (g.burnLeft > 0) return;
  const rooted = g.saplings.filter(s => s.age >= SAPLING_ROOTS).length;
  g.hp = Math.min(g.maxHp, g.hp + rooted * SAPLING_HEALS * (healthFor(w.players.length, 'tree') / BOSSES.tree.health) * dt); // a team's tree is bigger, and heals as fast for its size
}

/** The kraken's tide comes in, stays a while and goes out. While it is in, the kraken is always wet. */
function sea(w: World, g: Golem, dt: number): void {
  g.tide = Math.max(0, g.tide - dt);
  if (g.tide <= 0 && g.state !== 'held' && (g.tideIn -= dt) <= 0) {
    g.tideIn = g.enraged ? ENRAGED_TIDE_EVERY : TIDE_EVERY;
    g.tide = TIDE_SECONDS + TIDE_RISES;
    w.events.push({ type: 'tide' });
  }
  if (flooded(g)) Object.assign(g, { soakLeft: Math.max(g.soakLeft, 0.2), burnLeft: 0 });
}

/** Any Frost spell freezes the tide, which ends it. */
export function freezeTide(w: World): void {
  const g = w.golem;
  if (!g || g.tide <= 0) return;
  g.tide = 0;
  w.events.push({ type: 'tidefrozen' });
}
