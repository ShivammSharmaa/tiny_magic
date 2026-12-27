import type { ElementId, SpellKind } from '../spells';
import { HASTE, blessed } from './boons';
import { OVERGROWTH_WARD } from './characters';
import { WIELDS, multiplier } from './elements';
import { SLOWED, checkSettled, hurtRival, jolt, saved, shove } from './duel';
import { WADING, chill, defence, flooded } from './mechanics';
import { GOLEM_BODY, rooted, type Golem } from './golem';
import { rebirth, slow, type Effect } from './effects';
import { loadout } from './loadout';
import { BARKED, DOOM_MOST, DOOM_SHARE, EXPOSED, KINSHIP, WEAKENED, stepsIn, turnBack } from './signatures';
import { beside } from './places';
import { keepInside, type Player, type World } from './world';

interface Spot { x: number; z: number }

const SHIELD_HALF_ANGLE = Math.PI / 3;
const STAGGER_SECONDS = 1.2;
/** What a Shield throws back at the boss each time it stops an attack, before the boss's weakness to stone. */
export const SHIELD_REBOUND = 5;
/** Lightning hits a soaked boss this much harder. */
export const SOAKED_LIGHTNING = 1.5;
/** How long a blow waits online, to make up for the time messages take. */
const HIT_GRACE = 0.2;

export const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
export const ahead = (p: Spot, angle: number, far: number): Spot => ({ x: p.x + Math.sin(angle) * far, z: p.z - Math.cos(angle) * far });
export const angleTo = (from: Spot, to: Spot) => Math.atan2(to.x - from.x, from.z - to.z);
/** The smallest turn between two directions, from 0 to π. */
export const turnBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Whether a wizard can act, be hit and be followed. */
export const standing = (p: Player) => !p.down && !p.away;

/** A lasting spell a wizard has on them, such as a Bubble. */
export const wearing = (w: Pick<World, 'effects'>, p: Player, kind: SpellKind): Effect | undefined => w.effects.find(e => e.kind === kind && e.by === p.id);
export const end = (w: World, e: Effect) => { w.effects = w.effects.filter(other => other !== e); };

/** How much faster a wizard moves with a Tailwind, which also carries them over the kraken's tide, or slower wading through it. */
const TAILWIND = 1.4;
export const swiftness = (w: Pick<World, 'effects' | 'golem' | 'time' | 'land'>, p: Player) =>
  (wearing(w, p, 'tailwind') ? TAILWIND : flooded(w.golem) && beside(w, p, 'plinth') < 0 ? WADING : 1) * (loadout(p.kit)?.speed ?? 1) * (blessed(w, p, 'haste') ? HASTE : 1) *
  (p.body ? (p.body.rootLeft > 0 ? 0 : p.body.slowLeft > 0 ? SLOWED : 1) : 1);
/** Whether light feet dodge twice as often. */
export const nimble = (w: Pick<World, 'effects'>, p: Player) => wearing(w, p, 'tailwind') !== undefined;

/** Gives back health, up to the wizard's most. Linden keeps the rest as a ward. */
export function heal(p: Player, amount: number): void {
  if (!standing(p)) return;
  const kit = loadout(p.kit), given = amount * (kit?.healing ?? 1), room = Math.max(0, p.maxHp - p.hp);
  p.hp += Math.min(room, given);
  if (given > room && kit?.character.id === 'linden') p.ward = Math.max(p.ward, Math.min(OVERGROWTH_WARD, p.ward + given - room));
}

/** Whether nothing can touch a wizard just now: while dodging, or inside a Runestorm. */
export const evading = (w: Pick<World, 'effects'>, p: Player) => p.dodge.left > 0 || wearing(w, p, 'runestorm') !== undefined;
/** Parry or a Bubble takes a blow that would land. */
export const spared = (w: World, p: Player) => turnBack(w, p) || popBubble(w, p);

/** A Bubble takes one blow, whatever its size or side. Gives whether there was one. */
export function popBubble(w: World, p: Player): boolean {
  const bubble = wearing(w, p, 'bubble');
  if (!bubble) return false;
  end(w, bubble);
  w.events.push({ type: 'popped', who: p.id });
  return true;
}

/** Whether a wizard's own Shield stops something coming from this spot. */
export function blocked(w: World, from: Spot, p = w.player): boolean {
  return wearing(w, p, 'stone') !== undefined && turnBetween(angleTo(p, from), p.aim) <= SHIELD_HALF_ANGLE;
}

/** Hurts a wizard unless they are dodging or shielded from that side. Online, the blow waits a moment for an answer already on its way. */
export function hitPlayer(w: World, amount: number, from: Spot, p = w.player): void {
  if (w.phase === 'won' || w.phase === 'lost' || !standing(p) || avoided(w, from, p)) return;
  const element = w.golem ? WIELDS[w.golem.boss][w.golem.attack === 'breath' ? 'breath' : 'blows'] : undefined;
  if (w.online) w.blows.push({ who: p.id, amount, x: from.x, z: from.z, wait: HIT_GRACE, element });
  else land(w, amount, p, element);
}

/** A blow that nothing stopped. The titan's cold comes with every one, and frozen bark slows the boss that strikes it. */
function land(w: World, amount: number, p: Player, element?: ElementId) {
  const bark = wearing(w, p, 'barkskin');
  hurtPlayer(w, amount, p, w.golem?.boss === 'titan' && !w.golem.dummy, element, undefined, eased(w, p, amount));
  if (bark?.twist) slow(w, 3, p.id);
}

function avoided(w: World, from: Spot, p: Player): boolean {
  const how = evading(w, p) ? 'dodged' : blocked(w, from, p) ? 'blocked' : null;
  if (how) w.events.push({ type: how, who: p.id });
  if (how === 'blocked') hurtGolem(w, SHIELD_REBOUND, 'stone', false, p.id); // so a boss weak to stone really is
  return how !== null || spared(w, p);
}

/** Lands the blows whose time is up, unless they were dodged or blocked while they waited. */
export function stepBlows(w: World, dt: number): void {
  const coming = w.blows;
  w.blows = [];
  for (const blow of coming) {
    const p = w.players.find(q => q.id === blow.who);
    if (!p || !standing(p) || w.phase === 'won' || w.phase === 'lost') continue;
    const from = w.duel && w.players.find(q => q.id === blow.by);
    if (w.duel ? saved(w, p, from ?? undefined) : avoided(w, blow, p)) continue;
    if ((blow.wait -= dt) > 0) w.blows.push(blow);
    else if (w.duel) hurtPlayer(w, blow.amount, p, false, undefined, from?.body ?? null, eased(w, p, blow.amount));
    else land(w, blow.amount, p, blow.element);
  }
}

/** The least of any blow that gets through, however many things soften it. */
const LEAST_THROUGH = 0.4;
/** How much of one blow is left once someone from Mora's family has stepped in. */
export const eased = (w: World, p: Player, amount: number) => (stepsIn(w, p, amount) ? KINSHIP : 1);
/** How much of a boss's harm reaches a wizard: their elements, bark, a boss that can't see, and what already softened this blow. */
const through = (w: World, p: Player, element: ElementId | undefined, dealer: Golem | null, softened: number) => Math.max(LEAST_THROUGH,
  ((element && loadout(p.kit)?.taken[element]) || 1) * (wearing(w, p, 'barkskin') ? BARKED : 1) * (dealer && dealer.weakLeft > 0 ? WEAKENED : 1) * softened);

/** Takes health from a wizard, with no dodge or Shield check. The caller has done what it needs to. A ward goes first. */
export function hurtPlayer(w: World, amount: number, p: Player, cold = false, element?: ElementId, dealer: Golem | null = w.duel ? null : w.golem, softened = 1) {
  amount *= through(w, p, element, dealer, softened);
  if (p.ward > 0) {
    const taken = Math.min(p.ward, amount);
    p.ward -= taken;
    amount -= taken;
    if (amount <= 0) { w.events.push({ type: 'warded', who: p.id }); return; }
  }
  p.hp = Math.max(w.phase === 'practice' ? Math.min(1, p.hp) : 0, p.hp - amount); // nobody falls in practice
  w.events.push({ type: 'player-hit', amount, who: p.id });
  if (cold && p.hp > 0) chill(w, p);
  if (p.hp > 0 || rebirth(w, p)) return;
  p.down = true;
  p.help = 0;
  if (!checkLost(w)) {
    p.staff = [];
    w.events.push({ type: 'down', who: p.id });
  }
}

/** The team has lost once everyone is down. Someone who has dropped out may still come back. */
export function checkLost(w: World): boolean {
  if (w.phase === 'won' || w.phase === 'lost') return false;
  if (w.duel) return checkSettled(w);
  if (!w.players.every(p => p.down)) return false;
  w.phase = 'lost';
  w.events.push({ type: 'lost' });
  return true;
}

/** Lightning that a soaked boss feels more. */
const CONDUCTS: ReadonlySet<string> = new Set(['storm', 'thunderstorm', 'orb', 'stormbees']);

/** `steady` is damage over time, which the game shows without a hit reaction each frame. `by` is the wizard who did it, and `weapon` says it was not a spell. */
export function hurtGolem(w: World, amount: number, kind: SpellKind | 'rock', steady = false, by?: number, weapon = false): void {
  const g = w.golem;
  if (!g || w.phase === 'won' || w.phase === 'lost') return;
  const wet = g.soakLeft > 0 && CONDUCTS.has(kind), doom = kind === 'doom'; // a Doom mark repeats harm that has been worked out already
  const kit = by === undefined || doom ? null : loadout(w.players.find(p => p.id === by)?.kit ?? -1);
  const conducts = wet ? SOAKED_LIGHTNING + (kit?.conducts ?? 0) : 1;
  if (g.rival !== undefined) return hurtRival(w, g, amount, kind, conducts, steady, by, weapon);
  const scale = multiplier(g.boss, kind) * conducts;
  if (!doom) {
    amount *= scale * defence(g) * (g.exposedLeft > 0 ? EXPOSED : 1);
    if (kit?.finisher && g.hp < g.maxHp / 2) amount *= 1 + kit.finisher;
    if (g.doomHeld !== null) g.doomHeld = Math.min(DOOM_MOST, g.doomHeld + amount * DOOM_SHARE);
  }
  g.hp = Math.max(g.dummy ? 1 : 0, g.hp - amount);
  g.sinceHit = 0;
  if (by !== undefined && !steady) g.hurtBy = by; // a lasting spell doesn't hold its attention
  w.events.push({ type: 'golem-hit', amount, kind, steady, scale, armored: g.boss === 'golem' && !g.dummy && g.crackedLeft <= 0, ...(weapon && { weapon }), ...(by !== undefined && { by }) });
  if (g.hp === 0) {
    w.phase = 'won';
    w.events.push({ type: 'won' });
  }
}

/** Breaks off whatever the golem is preparing or doing. */
export function interrupt(w: World): void {
  const g = w.golem;
  if (g?.rival !== undefined) return jolt(w, g);
  if (!g || !g.attack) return;
  g.state = 'rest';
  g.attack = null;
  g.timer = STAGGER_SECONDS;
  w.events.push({ type: 'interrupted' });
}

/** Moves the golem directly away from a spot. The arena's edge stops it. A rooted boss stays put. */
export function pushGolem(w: World, from: Spot, far: number): void {
  const g = w.golem;
  if (g?.rival !== undefined) return shove(w, g, angleTo(from, g), far);
  if (!g || g.dummy || rooted(g.boss)) return;
  const to = ahead(g, angleTo(from, g), far);
  g.x = to.x;
  g.z = to.z;
  if (keepInside(g, GOLEM_BODY)) interrupt(w);
}
