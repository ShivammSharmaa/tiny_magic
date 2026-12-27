export type ElementId = 'fire' | 'stone' | 'wind' | 'frost' | 'storm' | 'water' | 'nature';
/** Each element's first spell shares the element's id. */
export type SpellId = ElementId
  | 'wisps' | 'phoenix' | 'boulder' | 'quake' | 'tailwind' | 'windblade' | 'icelance' | 'snowman'
  | 'orb' | 'overcharge' | 'bubble' | 'jet' | 'bloom' | 'sprout';
export type MixId =
  | 'steam' | 'lavawall' | 'firewhirl' | 'blast' | 'icewall'
  | 'blizzard' | 'hail' | 'sandstorm' | 'rocks' | 'tornado'
  | 'geyser' | 'glacier' | 'mudpit' | 'waterspout' | 'thunderstorm'
  | 'wildfire' | 'thornwall' | 'petalstorm' | 'winterrose' | 'stormbees' | 'raingarden';
export type CharacterId = 'arlo' | 'sable' | 'linden' | 'wick' | 'mora';
/** Spells that belong to one character, whatever their elements. */
export type SignatureId =
  | 'dash' | 'volley' | 'parry' | 'runestorm'
  | 'stillness' | 'doom' | 'rewind' | 'eclipse'
  | 'stag' | 'barkskin' | 'tether' | 'heartwood'
  | 'lantern' | 'flare' | 'mine' | 'lighthouse'
  | 'ancestor' | 'bonewall' | 'whisper' | 'procession';
/** Anything with a chant and a rune of its own. */
export type CastId = SpellId | SignatureId;
export type SpellKind = CastId | MixId;
export type RuneId =
  | 'triangle' | 'circle' | 'wave' | 'star' | 'zigzag' | 'spiral' | 'snake'
  | 'loops' | 'wings' | 'roll' | 'battlement' | 'arrow' | 'boomerang' | 'spear' | 'eight'
  | 'six' | 'up' | 'cup' | 'hook' | 'heart' | 'seedling'
  | 'slash' | 'blades' | 'loop' | 'infinity' | 'sigma' | 'eye' | 'back' | 'crescent'
  | 'antlers' | 'stairs' | 'gate' | 'pine' | 'lamp' | 'down' | 'maze' | 'corner'
  | 'ghost' | 'bone' | 'ear' | 'road';

export interface Castable { id: CastId; name: string; chant: string[]; rune: RuneId }
export interface Spell extends Castable { id: SpellId; element: ElementId }
export interface Signature extends Castable { id: SignatureId; character: CharacterId }
export interface Element { id: ElementId; name: string }

export const ELEMENTS: Element[] = [
  { id: 'fire', name: 'Fire' }, { id: 'stone', name: 'Stone' }, { id: 'wind', name: 'Wind' }, { id: 'frost', name: 'Frost' },
  { id: 'storm', name: 'Lightning' }, { id: 'water', name: 'Water' }, { id: 'nature', name: 'Nature' },
];
/** How many spells each element has. */
export const SPELLS_EACH = 3;

const spell = (id: SpellId, element: ElementId, name: string, chant: string, rune: RuneId): Spell => ({ id, element, name, chant: chant.split(' '), rune });
/**
 * Three spells for each element. The first of each is learned first in practice.
 * No word but "and" is in two chants, so any word heard points at one spell.
 */
export const SPELLS: Spell[] = [
  spell('fire', 'fire', 'Fireball', 'rise bright flame and burn', 'triangle'),
  spell('wisps', 'fire', 'Fire wisps', 'dance little ember and chase', 'loops'),
  spell('phoenix', 'fire', 'Phoenix', 'awaken golden phoenix and soar', 'wings'),
  spell('stone', 'stone', 'Shield', 'stand strong stone and guard', 'circle'),
  spell('boulder', 'stone', 'Boulder', 'roll heavy boulder and crush', 'roll'),
  spell('quake', 'stone', 'Quake', 'shake ancient mountain and crumble', 'battlement'),
  spell('wind', 'wind', 'Wind', 'blow wild wind and push', 'wave'),
  spell('tailwind', 'wind', 'Tailwind', 'run nimble arrow and hurry', 'arrow'),
  spell('windblade', 'wind', 'Wind blade', 'spin silver feather and return', 'boomerang'),
  spell('frost', 'frost', 'Frost', 'fall cold frost and freeze', 'star'),
  spell('icelance', 'frost', 'Ice lance', 'throw crystal icicle and pierce', 'spear'),
  spell('snowman', 'frost', 'Snowman', 'build jolly snowman and laugh', 'eight'),
  spell('storm', 'storm', 'Lightning', 'strike swift storm and break', 'zigzag'),
  spell('orb', 'storm', 'Ball lightning', 'float humming thunder and crackle', 'six'),
  spell('overcharge', 'storm', 'Overcharge', 'gather restless power and unleash', 'up'),
  spell('water', 'water', 'Surf', 'pour deep water and drown', 'spiral'),
  spell('bubble', 'water', 'Bubble', 'drift gentle bubble and protect', 'cup'),
  spell('jet', 'water', 'Water jet', 'spray mighty river and splash', 'hook'),
  spell('nature', 'nature', 'Thorn vines', 'climb tangled ivy and grip', 'snake'),
  spell('bloom', 'nature', 'Healing bloom', 'open tender blossom and heal', 'heart'),
  spell('sprout', 'nature', 'Sprout', 'plant tiny acorn and flourish', 'seedling'),
];
export const SPELL_IDS = SPELLS.map(s => s.id);

/** The order is part of each build's number, so a new character goes at the end. Special characters, which `SPECIAL` in game/specials.ts names too, come after the ones for everyone. */
export const CHARACTER_IDS: CharacterId[] = ['arlo', 'sable', 'linden', 'wick', 'mora'];
const signature = (id: SignatureId, character: CharacterId, name: string, chant: string, rune: RuneId): Signature => ({ id, character, name, chant: chant.split(' '), rune });
/** Four for each character, the last being the ultimate. */
export const SIGNATURES: Signature[] = [
  signature('dash', 'arlo', 'Blade dash', 'leap fearless falcon and slash', 'slash'),
  signature('volley', 'arlo', 'Rune volley', 'carve seven letters and scatter', 'blades'),
  signature('parry', 'arlo', 'Parry', 'lift clever mirror and answer', 'loop'),
  signature('runestorm', 'arlo', 'Runestorm', 'become endless shadow and vanish', 'infinity'),
  signature('stillness', 'sable', 'Still hour', 'stop weary minute and linger', 'sigma'),
  signature('doom', 'sable', 'Doom mark', 'mark hidden enemy and remember', 'eye'),
  signature('rewind', 'sable', 'Rewind', 'borrow younger morning and repeat', 'back'),
  signature('eclipse', 'sable', 'Eclipse', 'swallow lonely sunlight and silence', 'crescent'),
  signature('stag', 'linden', 'Stag spirit', 'summon noble deer and charge', 'antlers'),
  signature('barkskin', 'linden', 'Bark skin', 'wear rugged bark and endure', 'stairs'),
  signature('tether', 'linden', 'Life tether', 'join hungry roots and drink', 'gate'),
  signature('heartwood', 'linden', 'Heart of the forest', 'welcome sacred forest and embrace', 'pine'),
  signature('lantern', 'wick', 'Lantern turret', 'place faithful lantern and watch', 'lamp'),
  signature('flare', 'wick', 'Blinding flare', 'snap sudden candle and blind', 'down'),
  signature('mine', 'wick', 'Clockwork mine', 'hide copper engine and explode', 'maze'),
  signature('lighthouse', 'wick', 'Great lighthouse', 'shine tallest beacon and reveal', 'corner'),
  signature('ancestor', 'mora', 'Call ancestor', 'invite patient grandmother and follow', 'ghost'),
  signature('bonewall', 'mora', 'Bone wall', 'stack hollow bones and shelter', 'bone'),
  signature('whisper', 'mora', 'Grave whisper', 'hush buried voices and listen', 'ear'),
  signature('procession', 'mora', 'Night procession', 'guide midnight family and sing', 'road'),
];
const BY_ID = new Map<string, Spell>(SPELLS.map(s => [s.id, s]));
const SIGNATURE_BY_ID = new Map<string, Signature>(SIGNATURES.map(s => [s.id, s]));
export const spellOf = (id: SpellId): Spell => BY_ID.get(id)!;
/** Any spell with a chant and rune of its own, whether it belongs to an element or a character. */
export const castOf = (id: CastId): Castable => BY_ID.get(id) ?? SIGNATURE_BY_ID.get(id)!;
export const isSignature = (kind: string): kind is SignatureId => SIGNATURE_BY_ID.has(kind);
export const signaturesOf = (character: CharacterId): Signature[] => SIGNATURES.filter(s => s.character === character);
/** Whether this is a spell of one element, and not a mixed spell. */
export const isSpell = (kind: SpellKind): kind is SpellId => BY_ID.has(kind);
export const spellsOf = (element: ElementId): Spell[] => SPELLS.filter(s => s.element === element);
export const elementName = (id: ElementId): string => ELEMENTS.find(e => e.id === id)!.name;

export const MIX_NAMES: Record<MixId, string> = {
  steam: 'Steam cloud', lavawall: 'Lava wall', firewhirl: 'Fire whirl', blast: 'Blast', icewall: 'Ice wall',
  blizzard: 'Blizzard', hail: 'Hail', sandstorm: 'Sandstorm', rocks: 'Falling rocks', tornado: 'Tornado',
  geyser: 'Geyser', glacier: 'Glacier', mudpit: 'Mud pit', waterspout: 'Waterspout', thunderstorm: 'Thunderstorm',
  wildfire: 'Wildfire', thornwall: 'Thorn wall', petalstorm: 'Petal storm', winterrose: 'Winter rose', stormbees: 'Storm bees', raingarden: 'Rain garden',
};

/** The two elements behind each mix, in alphabetical order. */
export const MIX_PAIRS: Record<MixId, [ElementId, ElementId]> = {
  steam: ['fire', 'frost'], lavawall: ['fire', 'stone'], firewhirl: ['fire', 'wind'], blast: ['fire', 'storm'],
  icewall: ['frost', 'stone'], blizzard: ['frost', 'wind'], hail: ['frost', 'storm'],
  sandstorm: ['stone', 'wind'], rocks: ['stone', 'storm'], tornado: ['storm', 'wind'],
  geyser: ['fire', 'water'], glacier: ['frost', 'water'], mudpit: ['stone', 'water'], thunderstorm: ['storm', 'water'], waterspout: ['water', 'wind'],
  wildfire: ['fire', 'nature'], thornwall: ['nature', 'stone'], petalstorm: ['nature', 'wind'], winterrose: ['frost', 'nature'], stormbees: ['nature', 'storm'], raingarden: ['nature', 'water'],
};

export const MIX_IDS = Object.keys(MIX_NAMES) as MixId[];

/** What two spells become together. It depends only on their elements, and two of the same element don't mix. */
export function mixOf(a: SpellId, b: SpellId): MixId | null {
  const [x, y] = [spellOf(a).element, spellOf(b).element].sort();
  return MIX_IDS.find(m => MIX_PAIRS[m][0] === x && MIX_PAIRS[m][1] === y) ?? null;
}
const NONE: ElementId[] = [];
const MADE_OF = new Map<SpellKind, ElementId[]>([...SPELLS.map((s): [SpellKind, ElementId[]] => [s.id, [s.element]]), ...MIX_IDS.map((m): [SpellKind, ElementId[]] => [m, MIX_PAIRS[m]])]);
/** The elements a spell is made of: one, two for a mixed spell, or none for a character's own. */
export const elementsOf = (kind: SpellKind): ElementId[] => MADE_OF.get(kind) ?? NONE;

export const nameOf = (kind: SpellKind): string => MIX_NAMES[kind as MixId] ?? castOf(kind as CastId).name;

/** The words to listen for, given the spells a wizard has, and `more`. */
export const wordsFor = (spells: readonly Castable[], more: readonly string[] = []): string[] => [...new Set([...spells.flatMap(s => s.chant), 'great', ...more])];
export const VOCAB: string[] = wordsFor(SPELLS);
