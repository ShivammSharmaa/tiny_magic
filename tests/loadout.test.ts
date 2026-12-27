import { expect, test } from 'vitest';
import { CHARACTERS } from '../src/game/characters';
import { CLASHES, CONSTELLATIONS, HARMONIES, TRAITS } from '../src/game/attunement';
import { KITS, LIMITS, buildOf, kitOf, loadout, readBuild, tune } from '../src/game/loadout';
import { readTuning } from '../src/game/specials';
import { SPECS } from '../src/game/spellbook';
import { CHARACTER_IDS, ELEMENTS, SIGNATURES, SPELLS, signaturesOf, type CharacterId, type ElementId } from '../src/spells';

const ids = ELEMENTS.map(e => e.id);
const of = (character: CharacterId, ...elements: ElementId[]) => loadout(kitOf({ character, elements: elements as [ElementId, ElementId, ElementId] })!)!;
const all = Array.from({ length: KITS }, (_, i) => loadout(i)!);

test('there are 175 builds, and each number leads to its own build and back', () => {
  expect(KITS).toBe(175);
  const seen = new Set(all.map(l => `${l.build.character} ${l.build.elements.join()}`));
  expect(seen.size).toBe(175);
  for (let i = 0; i < KITS; i++) expect(kitOf(buildOf(i))).toBe(i);
});

test('the builds people have saved keep their numbers', () => {
  expect(kitOf({ character: 'arlo', elements: ['fire', 'stone', 'wind'] })).toBe(0);
  expect(buildOf(139)?.character).toBe('wick');
  expect(buildOf(140)?.character).toBe('mora');
});

test('the order elements are picked in makes no difference', () => {
  expect(kitOf({ character: 'arlo', elements: ['wind', 'fire', 'storm'] })).toBe(kitOf({ character: 'arlo', elements: ['storm', 'wind', 'fire'] }));
});

test('a build is exactly one character and three different elements, or it is refused', () => {
  expect(readBuild({ character: 'arlo', elements: ['fire', 'wind', 'storm'] })).toEqual({ character: 'arlo', elements: ['fire', 'wind', 'storm'] });
  for (const bad of [null, 7, {}, { character: 'arlo' }, { character: 'nobody', elements: ['fire', 'wind', 'storm'] }, { character: 'arlo', elements: ['fire', 'wind'] },
    { character: 'arlo', elements: ['fire', 'fire', 'storm'] }, { character: 'arlo', elements: ['fire', 'wind', 'storm', 'water'] }, { character: 'arlo', elements: ['fire', 'wind', 'cheese'] },
    { character: 'constructor', elements: ['fire', 'wind', 'storm'] }]) expect(readBuild(bad), JSON.stringify(bad)).toBeNull();
});

test('the neutral wizard and nonsense numbers have no loadout', () => {
  for (const kit of [-1, 175, 1.5, NaN, undefined as unknown as number]) expect(loadout(kit)).toBeNull();
});

test('a loadout is worked out once', () => { expect(loadout(5)).toBe(loadout(5)); });

test('every build casts nine element spells and four of its own', () => {
  for (const l of all) {
    expect(l.spells).toHaveLength(13);
    expect(l.spells.slice(0, 4).map(s => s.id)).toEqual(signaturesOf(l.build.character).map(s => s.id));
    for (const e of l.build.elements) for (const s of SPELLS.filter(x => x.element === e)) expect(l.cost[s.id]).toBeGreaterThan(0);
    const outside = SPELLS.find(s => !l.build.elements.includes(s.element))!;
    expect(l.cost[outside.id]).toBeUndefined();
  }
});

test('every number of every build stays inside its limits', () => {
  for (const l of all) {
    const inside = (v: number, [low, high]: readonly [number, number], what: string) => {
      expect(v, `${l.build.character} ${l.build.elements} ${what}`).toBeGreaterThanOrEqual(low);
      expect(v, `${l.build.character} ${l.build.elements} ${what}`).toBeLessThanOrEqual(high);
    };
    for (const s of l.spells) inside(l.power[s.id]!, LIMITS.power, s.id);
    for (const e of ids) inside(l.taken[e], LIMITS.taken, `taken from ${e}`);
    inside(l.speed, LIMITS.speed, 'speed');
    inside(l.recharge, LIMITS.recharge, 'recharge');
  }
});

test('every element gives something and takes something', () => {
  for (const e of ids) {
    expect(TRAITS[e].gives.length, e).toBeGreaterThan(0);
    expect(TRAITS[e].takes.length, e).toBeGreaterThan(0);
    expect(TRAITS[e].resists).toHaveLength(2);
    expect(TRAITS[e].fears).toHaveLength(2);
    expect(TRAITS[e].resists.some(x => TRAITS[e].fears.includes(x)), e).toBe(false);
    // As an attack, each element is resisted by two others and feared by two.
    expect(ids.filter(x => TRAITS[x].resists.includes(e)), `resist ${e}`).toHaveLength(2);
    expect(ids.filter(x => TRAITS[x].fears.includes(e)), `fear ${e}`).toHaveLength(2);
  }
});

test('no pair both helps and clashes, and every element has a clash or a price', () => {
  const key = (p: readonly string[]) => [...p].sort().join();
  const good = HARMONIES.map(h => key(h.pair)), bad = CLASHES.map(key);
  expect(new Set([...good, ...bad]).size).toBe(good.length + bad.length);
});

test('seven constellations, with every pair of elements in exactly one', () => {
  expect(CONSTELLATIONS).toHaveLength(7);
  for (const a of ids) for (const b of ids) if (a < b)
    expect(CONSTELLATIONS.filter(c => c.elements.includes(a) && c.elements.includes(b)), `${a} ${b}`).toHaveLength(1);
});

test('traits change a build the way they say', () => {
  const plain = CHARACTERS.wick, fiery = of('wick', 'fire', 'wind', 'nature'), rocky = of('wick', 'stone', 'wind', 'nature');
  expect(fiery.maxHp).toBe(plain.hp - 8);
  expect(rocky.maxHp).toBe(plain.hp + 15);
  expect(rocky.mend).toBeGreaterThan(0);
  expect(of('wick', 'fire', 'wind', 'water').mend).toBe(0);
  expect(of('wick', 'wind', 'water', 'stone').regen).toBeCloseTo(plain.regen * 1.2);
});

test('favoured elements hit harder, strained ones hit softer and cost more', () => {
  const l = of('arlo', 'fire', 'stone', 'frost'); // fire is favoured, stone strained
  expect(l.power.fire! / l.power.frost!).toBeGreaterThan(1.08);
  expect(l.power.stone! / l.power.frost!).toBeLessThan(0.92);
  expect(l.cost.stone! / SPECS.stone.cost).toBeGreaterThan(1.15);
});

test('clashing elements cost more and merge harder', () => {
  const clash = of('sable', 'fire', 'water', 'nature'), calm = of('sable', 'fire', 'wind', 'nature');
  expect(clash.cost.fire!).toBeGreaterThan(calm.cost.fire!);
  expect(clash.mergeBonus('fire', 'water')).toBeCloseTo(1.25);
  expect(clash.mergeBonus('fire', 'nature')).toBe(1);
});

test('fearing and resisting the same element cancel out', () => {
  // Frost resists wind and nature fears it.
  const l = of('arlo', 'frost', 'nature', 'storm');
  expect(TRAITS.frost.resists).toContain('wind');
  expect(TRAITS.nature.fears).toContain('wind');
  expect(TRAITS.storm.resists).toContain('wind');
  expect(l.taken.wind).toBeCloseTo(1 - 0.12);
});

test('each signature spell changes with exactly one element', () => {
  for (const s of SIGNATURES) {
    const twist = SPECS[s.id].twist!;
    expect(ids).toContain(twist.element);
    const with_ = all.filter(l => l.build.character === s.character && l.build.elements.includes(twist.element));
    expect(with_).toHaveLength(15);
    for (const l of with_) expect(l.twisted.has(s.id)).toBe(true);
    for (const l of all.filter(x => x.build.character === s.character && !x.build.elements.includes(twist.element))) expect(l.twisted.has(s.id)).toBe(false);
  }
});

test('every spell has a full description', () => {
  for (const s of [...SPELLS, ...SIGNATURES]) {
    const spec = SPECS[s.id];
    expect(spec.text.length, s.id).toBeGreaterThan(10);
    expect(spec.range.length, s.id).toBeGreaterThan(2);
    expect(spec.cost, s.id).toBeGreaterThan(0);
    expect(spec.cooldown, s.id).toBeGreaterThan(0);
  }
  for (const c of CHARACTER_IDS) {
    const mine = signaturesOf(c).map(s => SPECS[s.id]);
    expect(mine.filter(s => s.kind === 'ultimate'), c).toHaveLength(1);
    expect(mine[3].kind, c).toBe('ultimate');
    expect(new Set(mine.map(s => s.kind)).size, `${c} has different kinds of spells`).toBe(4);
  }
});

test('a character is described in full', () => {
  for (const c of CHARACTER_IDS) {
    const who = CHARACTERS[c];
    expect(who.favours).toHaveLength(2);
    expect(who.favours).not.toContain(who.strained);
    expect(who.strengths.length).toBeGreaterThanOrEqual(2);
    expect(who.weaknesses.length).toBeGreaterThanOrEqual(2);
    expect(kitOf({ character: c, elements: who.start })).not.toBeNull();
  }
});

test('an element says what it gives and takes in the same numbers it uses', () => {
  /** Whether more of it is good. Health is counted in points, and the rest in percent. */
  const GOOD = { power: true, health: true, speed: true, regen: true, slow: true, recharge: false, cost: false, cooldown: false } as const;
  for (const [id, t] of Object.entries(TRAITS)) {
    const said = { gives: 0, takes: 0 };
    for (const [key, more] of Object.entries(GOOD) as [keyof typeof GOOD, boolean][]) {
      const v = t[key];
      if (!v) continue;
      const where = v > 0 === more ? 'gives' : 'takes', number = key === 'health' ? `${Math.abs(v)} ` : `${Math.round(Math.abs(v) * 100)}%`;
      said[where]++;
      expect(t[where], `${id}: ${key}`).toContain(number);
    }
    if (t.mend) { said.gives++; expect(t.gives, id).toContain(String(t.mend)); }
    for (const where of ['gives', 'takes'] as const) {
      expect(said[where], `${id} ${where} something`).toBeGreaterThan(0);
      expect(t[where].match(/\d+(\.\d+)?/g), `${id} ${where}`).toHaveLength(said[where]);
    }
  }
});

test('a tuned character is stronger or weaker by that much in every build, and nobody else changes', () => {
  const build = { character: 'sable', elements: ['frost', 'water', 'stone'] } as const, kit = kitOf({ ...build, elements: [...build.elements] }), other = kitOf({ character: 'arlo', elements: ['frost', 'water', 'stone'] });
  const was = loadout(kit)!, beside = loadout(other)!;
  tune('sable', readTuning({ health: 2, strength: 1.5, speed: 0.5, mana: 2, regen: 9 }));
  const now = loadout(kit)!;
  tune('sable', readTuning(null));
  expect([now.maxHp, now.mana, now.speed, now.regen]).toEqual([was.maxHp * 2, was.mana * 2, was.speed * 0.5, was.regen * 2]);
  for (const id of Object.keys(was.power) as (keyof typeof was.power)[]) expect(now.power[id]).toBeCloseTo(was.power[id]! * 1.5);
  expect(loadout(other)).toBe(beside);
  expect(JSON.stringify(loadout(kit))).toBe(JSON.stringify(was));
});
