import type { SpellKind } from '../spells';

/** Bright enough to read as text on the dusk sky. */
export const SPELL_COLORS: Record<SpellKind, number> = {
  fire: 0xff7a3d, stone: 0xe0b862, wind: 0x8ff0c8, frost: 0x8fd4ff, storm: 0xffe45c,
  steam: 0xeee4f5, lavawall: 0xff8f3a, firewhirl: 0xffa24d, blast: 0xffb83d, icewall: 0xa5e0f5,
  blizzard: 0xbdf3f5, hail: 0xd3e8ff, sandstorm: 0xecd58a, rocks: 0xdfb583, tornado: 0xc4f5ae,
  water: 0x4aa8ff, geyser: 0x7fd0ff, glacier: 0x9fe8ff, mudpit: 0xb08a5a, waterspout: 0x5fc0ff, thunderstorm: 0xa9b4ff,
  wisps: 0xff9a5c, phoenix: 0xffb04d, boulder: 0xcfa56a, quake: 0xd9b27c, tailwind: 0xb8ffe0, windblade: 0xa6f5e0,
  icelance: 0xb5e6ff, snowman: 0xe6f5ff, orb: 0xfff08a, overcharge: 0xffd84a, bubble: 0x86d3ff, jet: 0x5cb8ff,
  nature: 0x7ddb6a, bloom: 0xff9ecb, sprout: 0xa8e05f,
  wildfire: 0xff8f45, thornwall: 0x8fcf66, petalstorm: 0xffb3d6, winterrose: 0xc9d8ff, stormbees: 0xffdf57, raingarden: 0x7fe3b4,
  dash: 0xffc27a, volley: 0xffeab0, parry: 0xffd76a, runestorm: 0xffa04d,
  stillness: 0x8fe6e0, doom: 0xd08bff, rewind: 0x9cc9ff, eclipse: 0xb49bff,
  stag: 0xb9f28c, barkskin: 0xd0a66c, tether: 0x9be36f, heartwood: 0x74d98e,
  lantern: 0xffcf66, flare: 0xfff3c4, mine: 0xff9b63, lighthouse: 0xffe08f,
  ancestor: 0xc9f2d8, bonewall: 0xf3e6c8, whisper: 0xc3b1ea, procession: 0xffd98a,
};
export const colorOf = (kind: SpellKind): number => SPELL_COLORS[kind];
export const cssColor = (kind: SpellKind) => `#${colorOf(kind).toString(16).padStart(6, '0')}`;
