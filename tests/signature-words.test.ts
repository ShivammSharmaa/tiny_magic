import { expect, test } from 'vitest';
import { scoreChant } from '../src/casting/chant';
import { RUNE_SHAPES, scoreRune, type Point } from '../src/casting/rune';
import { CHARACTER_IDS, SIGNATURES, SPELLS, castOf, elementsOf, isSignature, isSpell, nameOf, signaturesOf, wordsFor, type Castable } from '../src/spells';
import { seeded } from './helpers';

const say = (text: string, among?: readonly Castable[]) => scoreChant(text.split(' ').map(word => ({ word, conf: 1 })), 10, among);
/** What a wizard of each character can cast at most: every element spell and their own four. */
const among = (c: (typeof CHARACTER_IDS)[number]): Castable[] => [...SPELLS, ...signaturesOf(c)];

test('there are five characters with four spells of their own', () => {
  expect(CHARACTER_IDS).toHaveLength(5);
  expect(SIGNATURES).toHaveLength(20);
  for (const c of CHARACTER_IDS) expect(signaturesOf(c)).toHaveLength(4);
});

test('no word but “and” is in two chants, and no two runes are the same', () => {
  const all = [...SPELLS, ...SIGNATURES], words = all.flatMap(s => s.chant).filter(x => x !== 'and');
  for (const s of all) expect(s.chant, s.id).toHaveLength(5);
  expect(new Set(words).size).toBe(words.length);
  expect(new Set(all.map(s => s.rune)).size).toBe(all.length);
});

test('a signature spell belongs to no element', () => {
  for (const s of SIGNATURES) {
    expect(isSignature(s.id)).toBe(true);
    expect(isSpell(s.id)).toBe(false);
    expect(elementsOf(s.id)).toEqual([]);
    expect(nameOf(s.id)).toBe(s.name);
    expect(castOf(s.id)).toBe(s);
  }
});

test.each(SIGNATURES)('the chant for $name is heard as $id', s => {
  expect(say(s.chant.join(' '), among(s.character))).toMatchObject({ kind: 'judged', spell: s.id, quality: 1, mix: null });
});

test('without its character, a signature chant is not a spell', () => {
  expect(say(SIGNATURES[0].chant.join(' '))).toMatchObject({ kind: 'retry' });
});

test('a word of an element inside a signature chant is only a wrong word', () => {
  const [verb, adjective, , , last] = signaturesOf('arlo')[0].chant;
  expect(say(`${verb} ${adjective} flame and ${last}`, among('arlo'))).toMatchObject({ spell: signaturesOf('arlo')[0].id, mix: null });
});

test('only the spells a wizard has can be read from a chant or a rune', () => {
  const few = SPELLS.filter(s => s.element === 'fire');
  expect(say('strike swift storm and break', few)).toMatchObject({ kind: 'retry' });
  expect(scoreRune(draw('zigzag'), 720, few)).not.toMatchObject({ spell: 'storm' });
});

test('the words to listen for are only those of the spells given', () => {
  const words = wordsFor(SPELLS.filter(s => s.element === 'fire'));
  expect(words).toContain('flame');
  expect(words).toContain('great');
  expect(words).not.toContain('storm');
});

/** A rune 200 pixels wide, as 120 even points. */
function draw(rune: Castable['rune']): Point[] {
  const shape = RUNE_SHAPES[rune], at = [0];
  for (let i = 1; i < shape.length; i++) at.push(at[i - 1] + Math.hypot(shape[i][0] - shape[i - 1][0], shape[i][1] - shape[i - 1][1]));
  const xs = shape.map(p => p[0]), scale = 200 / (Math.max(...xs) - Math.min(...xs));
  return Array.from({ length: 120 }, (_, k) => {
    const d = (at[at.length - 1] * k) / 119;
    let i = 1;
    while (i < shape.length - 1 && at[i] < d) i++;
    const t = (d - at[i - 1]) / (at[i] - at[i - 1]);
    return [(shape[i - 1][0] + t * (shape[i][0] - shape[i - 1][0])) * scale, (shape[i - 1][1] + t * (shape[i][1] - shape[i - 1][1])) * scale];
  });
}
function wobble(p: Point[], size: number, random: () => number): Point[] {
  const waves = [0, 1].map(() => [1, 2, 3].map(f => ({ f: f + random(), phase: random() * 7, amp: (random() * size * 200) / f })));
  return p.map((q, i) => q.map((v, axis) => v + waves[axis].reduce((s, w) => s + w.amp * Math.sin(w.phase + (w.f * 2 * Math.PI * i) / p.length), 0)) as Point);
}

test.each(SIGNATURES)('the rune for $name is read cleanly, backwards, and with a light or heavy wobble', s => {
  const set = among(s.character), p = draw(s.rune), random = seeded(5);
  const reads = (stroke: Point[]) => { const r = scoreRune(stroke, 5000, set); return r.kind === 'judged' ? r : null; };
  for (const way of [p, [...p].reverse()]) expect(reads(way)).toMatchObject({ spell: s.id, mix: null });
  expect(reads(p)!.quality).toBeGreaterThanOrEqual(0.97);
  expect(Array.from({ length: 40 }, () => reads(wobble(p, 0.06, random))!.spell).filter(x => x === s.id)).toHaveLength(40);
  expect(Array.from({ length: 40 }, () => reads(wobble(p, 0.15, random))!.spell).filter(x => x === s.id).length).toBeGreaterThanOrEqual(30);
});
