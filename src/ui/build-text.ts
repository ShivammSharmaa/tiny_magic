import { BASE_RECHARGE, type Player } from '../game/world';
import { ATTUNED_PLAIN, ATTUNED_POWER, ATTUNED_SECONDS, CHAIN_SECONDS, CLASH_COST, CLASH_MERGE, FAVOURED, STRAINED, STRAINED_COST, TRAITS } from '../game/attunement';
import type { Character } from '../game/characters';
import { loadout, type Loadout } from '../game/loadout';
import { SPECS } from '../game/spellbook';
import { STEPS, WEAPONS } from '../game/weapons';
import { ELEMENTS, elementName, spellsOf, type CastId, type Castable, type ElementId } from '../spells';

/** What to say about a character with three elements, worked out from the same numbers the fight uses. */

const percent = (v: number) => `${Math.round(v * 100)}%`;
const signed = (v: number, unit = '') => (Math.round(v) ? `${v > 0 ? '+' : '−'}${Math.abs(Math.round(v))}${unit}` : '');
const plain = (v: number) => String(+v.toFixed(2));

/** Chooses an element, or takes it back if it was chosen. A fourth takes the place of the one chosen first. */
export function choose(elements: readonly ElementId[], id: ElementId): ElementId[] {
  return elements.includes(id) ? elements.filter(e => e !== id) : [...elements, id].slice(-3);
}

/** `change` is what the elements did to the character's own number, and `good` whether that helps. */
export interface Stat { name: string; value: string; change: string; good: boolean }
export function statsOf(l: Loadout): Stat[] {
  const c = l.character, traits = l.build.elements.map(e => TRAITS[e]);
  const sum = (key: 'power' | 'cost' | 'cooldown') => traits.reduce((s, t) => s + (t[key] ?? 0), 0);
  const stat = (name: string, value: string, by: number, unit = '%', lower = false): Stat => ({ name, value, change: signed(by, unit), good: lower ? by <= 0 : by >= 0 });
  return [
    stat('Health', String(l.maxHp), l.maxHp - c.hp, ''),
    stat('Speed', percent(l.speed), (l.speed - c.speed) * 100),
    stat('Spell strength', percent(c.power * (1 + sum('power'))), c.power * sum('power') * 100),
    stat('Mana', String(l.mana), l.mana - c.mana, ''),
    stat('Mana each second', plain(l.regen), (l.regen / c.regen - 1) * 100),
    stat('Recharge', `${plain(BASE_RECHARGE * l.recharge)} s`, (l.recharge - 1) * 100, '%', true),
    stat('Spell cost', percent(1 + sum('cost')), sum('cost') * 100, '%', true),
    stat('Cooldowns', percent(1 + sum('cooldown')), sum('cooldown') * 100, '%', true),
  ];
}

/** A wizard's weapon right now: how many of its three steps are filled, which one goes next, and what to do with it. */
export interface WeaponNow { filled: number; next: number; text: string; /** Whether something special is waiting. */ ready: boolean }
export function weaponNow({ kit, weapon: a }: Player, time: number): WeaponNow | null {
  const who = loadout(kit)?.character.id;
  if (!who) return null;
  const { word } = WEAPONS[who], charged = a.charged > time, name = word[0].toUpperCase() + word.slice(1);
  const say = (text = name, ready = false): WeaponNow => ({ filled: a.count, next: a.turn, text, ready });
  if (who === 'arlo') return charged ? say('Attack now for a beam', true) : a.count ? say(`Cast through your ${a.count > 1 ? 'circles' : 'circle'}`, a.count === STEPS) : say();
  if (who === 'linden' && (charged || a.count === STEPS - 1)) return say('Next, a ground slam', true);
  if (who === 'mora' && a.count === STEPS - 1 && a.until > time) return say('Next, a deep toll', true);
  if (who === 'wick' && a.count === STEPS) return say('Attack to free the souls', true);
  return say();
}

export interface Guard { element: ElementId; /** In percent. */ by: number }
/** Attacks of which elements hurt less, and which more. The largest come first. */
export function guards(l: Loadout): { less: Guard[]; more: Guard[] } {
  const all = ELEMENTS.map(({ id }) => ({ element: id, by: Math.round((l.taken[id] - 1) * 100) })).sort((a, b) => Math.abs(b.by) - Math.abs(a.by));
  return { less: all.filter(g => g.by < 0).map(g => ({ ...g, by: -g.by })), more: all.filter(g => g.by > 0) };
}

export interface Bond { kind: 'harmony' | 'clash' | 'constellation' | 'chain'; name: string; text: string }
/** How the three elements get on, ending with what letting go all three in a row does. */
export function bonds(l: Loadout): Bond[] {
  const { constellation } = l, seconds = constellation ? ATTUNED_SECONDS : ATTUNED_PLAIN;
  const attuned = `Let go spells of all three elements within ${CHAIN_SECONDS} seconds, and your spells hit ${percent(ATTUNED_POWER)} harder for ${seconds} seconds.`;
  return [
    ...l.harmonies.map((h): Bond => ({ kind: 'harmony', name: `${h.name}: ${h.pair.map(elementName).join(' and ')}`, text: h.text })),
    ...l.clashes.map((pair): Bond => ({
      kind: 'clash', name: `${pair.map(elementName).join(' and ')} clash`,
      text: `Both cost ${percent(CLASH_COST)} more mana, but the two merged hit ${percent(CLASH_MERGE - 1)} harder.`,
    })),
    constellation ? { kind: 'constellation', name: constellation.name, text: `${attuned} ${constellation.text}` } : { kind: 'chain', name: 'All three in a row', text: attuned },
  ];
}

/** Whether an element suits a character, in words. */
export function fit(c: Character, e: ElementId): { suits: boolean; text: string } | null {
  if (c.favours.includes(e)) return { suits: true, text: `Suits ${c.name}: ${percent(FAVOURED)} stronger` };
  return c.strained === e ? { suits: false, text: `Hard for ${c.name}: ${percent(-STRAINED)} weaker and ${percent(STRAINED_COST)} more mana` } : null;
}

/** What one spell does and costs, for this build or before there is one. */
export function numbers(id: CastId, l?: Loadout | null): string {
  const { damage, cost, cooldown } = SPECS[id];
  const hurts = damage === undefined ? '' : `${Math.round(damage * (l?.power[id] ?? 1))} damage, `;
  return `${hurts}${l?.cost[id] ?? cost} mana, again after ${plain(l?.cooldown[id] ?? cooldown)} seconds`;
}

/** The two pages of the spell list: their own four with the first spell of each element, then the rest. */
export function listed(l: Loadout): (Castable & { element?: ElementId })[][] {
  const own = l.spells.slice(0, 4), each = l.build.elements.map(spellsOf);
  return [[...own, ...each.map(s => s[0])], each.flatMap(s => s.slice(1))];
}
