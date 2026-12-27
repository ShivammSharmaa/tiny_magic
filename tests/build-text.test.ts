import { expect, test } from 'vitest';
import { CHARACTERS } from '../src/game/characters';
import { KITS, buildOf, kitOf, loadout, type Build } from '../src/game/loadout';
import { SPECS } from '../src/game/spellbook';
import { CHARACTER_IDS, isSignature } from '../src/spells';
import { WEAPONS } from '../src/game/weapons';
import { createWorld } from '../src/game/world';
import { bonds, choose, guards, listed, numbers, statsOf, weaponNow } from '../src/ui/build-text';

const build = (character: Build['character'], ...elements: Build['elements']): Build => ({ character, elements });
const kit = (b: Build) => loadout(kitOf(b))!;

test('elements are added until there are three, and pressing one again takes it out', () => {
  expect(choose([], 'fire')).toEqual(['fire']);
  expect(choose(['fire', 'wind'], 'storm')).toEqual(['fire', 'wind', 'storm']);
  expect(choose(['fire', 'wind', 'storm'], 'wind')).toEqual(['fire', 'storm']);
});

test('a fourth element takes the place of the one chosen first', () => {
  expect(choose(['fire', 'wind', 'storm'], 'nature')).toEqual(['wind', 'storm', 'nature']);
});

test('the numbers show what the elements change about a character', () => {
  const stats = statsOf(kit(build('arlo', 'fire', 'stone', 'wind')));
  const health = stats.find(s => s.name === 'Health')!, speed = stats.find(s => s.name === 'Speed')!, strength = stats.find(s => s.name === 'Spell strength')!;
  expect([health.value, health.change, health.good]).toEqual(['97', '+7', true]); // 90, less 8 and plus 15
  expect([speed.value, speed.good]).toEqual(['114%', true]);
  expect([strength.value, strength.change]).toEqual(['105%', '+5%']);
});

test('a slower recharge is shown as worse, though its number is higher', () => {
  const slow = statsOf(kit(build('sable', 'frost', 'stone', 'nature'))).find(s => s.name === 'Recharge')!;
  expect(slow.good).toBe(false);
  expect(slow.change.startsWith('+')).toBe(true);
});

test('what hurts less and more adds up over the three elements', () => {
  const { less, more } = guards(kit(build('arlo', 'wind', 'water', 'fire'))); // wind and water both fear storm and frost, fire resists frost
  expect(more).toContainEqual({ element: 'storm', by: 24 });
  expect(more).toContainEqual({ element: 'frost', by: 12 });
  expect(less).toContainEqual({ element: 'stone', by: 24 });
});

test('every build says how its three elements get on, whatever they are', () => {
  for (let k = 0; k < KITS; k++) {
    const l = loadout(k)!, says = bonds(l);
    expect(says.length).toBe(l.harmonies.length + l.clashes.length + 1);
    expect(says.at(-1)!.kind).toBe(l.constellation ? 'constellation' : 'chain');
    for (const s of says) expect(s.text).not.toMatch(/undefined|NaN/);
  }
});

test('the numbers of a spell are those of this build', () => {
  const l = kit(build('linden', 'fire', 'storm', 'nature'));
  expect(numbers('fire', l)).toContain(`${l.cost.fire} mana`);
  expect(l.cost.fire).not.toBe(SPECS.fire.cost);
  expect(numbers('fire')).toContain(`${SPECS.fire.cost} mana`);
  expect(numbers('barkskin', l)).not.toContain('damage,'); // it does none
});

test('the list has the character’s own four first, with one spell of each element, and the rest after', () => {
  for (let k = 0; k < KITS; k++) {
    const l = loadout(k)!, [first, second, ...none] = listed(l);
    expect(none).toEqual([]);
    expect(first.map(s => isSignature(s.id))).toEqual([true, true, true, true, false, false, false]);
    expect(second).toHaveLength(6);
    expect(new Set([...first, ...second].map(s => s.id)).size).toBe(13);
    expect(buildOf(k).elements.every(e => [...first, ...second].some(s => s.element === e))).toBe(true);
  }
});

test('every character says what they are good and bad at', () => {
  for (const c of Object.values(CHARACTERS)) expect([c.strengths.length, c.weaknesses.length, c.story.length > 20, c.style.length > 10]).toEqual([3, 3, true, true]);
});

test('the weapon line shows how many of its three steps are filled, and what that is good for', () => {
  const now = (who: Build['character'], more: object) => { const w = createWorld('fight', 'kraken', kitOf(build(who, 'fire', 'wind', 'storm'))); w.time = 50; Object.assign(w.player.weapon, more); return weaponNow(w.player, w.time)!; };
  expect(now('arlo', {})).toEqual({ filled: 0, next: 0, text: 'Grimoire', ready: false });
  expect(now('arlo', { count: 1, turn: 1 })).toEqual({ filled: 1, next: 1, text: 'Cast through your circle', ready: false });
  expect(now('arlo', { count: 3 })).toMatchObject({ filled: 3, text: 'Cast through your circles', ready: true });
  expect(now('arlo', { count: 1, charged: 51 })).toMatchObject({ text: 'Attack now for a beam', ready: true });
  expect(now('sable', { count: 2 })).toMatchObject({ filled: 2, text: 'Orbs', ready: false });
  expect(now('linden', { count: 1 })).toMatchObject({ filled: 1, text: 'Staff', ready: false });
  expect(now('linden', { count: 2 })).toMatchObject({ filled: 2, text: 'Next, a ground slam', ready: true });
  expect(now('linden', { charged: 51 })).toMatchObject({ text: 'Next, a ground slam', ready: true });
  expect(now('mora', { count: 2, until: 52 })).toMatchObject({ filled: 2, text: 'Next, a deep toll', ready: true });
  expect(now('mora', { count: 2, until: 49 })).toMatchObject({ text: 'Bell', ready: false }); // too late, it starts over
  expect(now('wick', { count: 3 })).toMatchObject({ filled: 3, text: 'Attack to free the souls', ready: true });
});

test('a wizard without a build has no weapon to show', () => {
  expect(weaponNow(createWorld('fight').player, 0)).toBeNull();
});

test('every weapon says what it does, in numbers that are the ones the fight uses', () => {
  for (const id of CHARACTER_IDS) for (const text of [WEAPONS[id].attack, WEAPONS[id].three, WEAPONS[id].spell]) {
    expect(text).toMatch(/^[A-Z].*\.$/);
    expect(text).not.toMatch(/undefined|NaN|\d\.\d{3}/);
  }
});
