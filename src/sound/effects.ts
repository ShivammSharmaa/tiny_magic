import type { Outcome } from '../casting/odds';
import type { StrikeKind } from '../game/weapons';
import type { SpellKind } from '../spells';
import { hiss, playLayers, tone, type Layer } from './layers';
import { Score, type Scene } from './score';

export type SoundName = SpellKind | StrikeKind | Outcome | 'retry' | 'warn' | 'hit' | 'win' | 'lose' | 'slam' | 'dodge' | 'blocked' | 'explode' | 'thud' | 'roar' | 'breath'
  | 'roots' | 'breach' | 'planted' | 'trampled' | 'tide' | 'zap' | 'attuned' | 'cooling' | 'tap' | 'aligned'
  | 'clay' | 'wood' | 'pebble' | 'ice' | 'soft' | 'smash';

const BOOM = [hiss(900, 70, 0.7, 0, 0.9), tone('sine', 120, 35, 0.6, 0, 0.7)];
const GUST = hiss(300, 1600, 0.7, 0, 0.6, 0.2);
const CHIME = [tone('triangle', 1320, 1320, 0.5, 0, 0.14), tone('triangle', 1980, 1980, 0.6, 0.06, 0.1), tone('triangle', 2640, 2640, 0.7, 0.12, 0.07)];

/** Every sound is made here in code, so there is nothing to download and nothing borrowed. */
const SOUNDS: Record<SoundName, Layer[]> = {
  fire: [hiss(500, 1800, 0.45, 0, 0.6, 0.05), tone('sawtooth', 110, 220, 0.3, 0, 0.1)],
  stone: [tone('triangle', 196, 196, 0.6, 0, 0.35), tone('triangle', 294, 294, 0.6, 0.05, 0.25), hiss(200, 120, 0.25, 0, 0.5)],
  wind: [GUST, hiss(1400, 400, 0.6, 0.25, 0.4, 0.1)],
  frost: [...CHIME, hiss(5000, 2500, 0.4, 0, 0.2)],
  storm: [hiss(6000, 300, 0.35, 0, 0.9, 0.002), tone('square', 1800, 60, 0.18, 0, 0.16), hiss(250, 60, 0.9, 0.1, 0.6)],
  steam: [hiss(3500, 1200, 1.3, 0, 0.35, 0.1)],
  lavawall: [hiss(180, 420, 0.8, 0, 0.9, 0.1), tone('sawtooth', 60, 95, 0.7, 0, 0.16)],
  firewhirl: [GUST, tone('sawtooth', 90, 260, 0.8, 0, 0.1)],
  blast: [...BOOM, hiss(4000, 200, 0.3, 0, 0.6, 0.002)],
  icewall: [...CHIME, hiss(300, 900, 0.5, 0, 0.5)],
  blizzard: [hiss(1800, 2600, 1.3, 0, 0.4, 0.4), tone('triangle', 1760, 1480, 1, 0, 0.06)],
  hail: CHIME,
  sandstorm: [hiss(700, 2400, 0.9, 0, 0.7, 0.15)],
  rocks: [hiss(90, 160, 1.3, 0, 0.9, 0.6)],
  tornado: [hiss(250, 900, 1.6, 0, 0.8, 0.5), tone('sine', 70, 140, 1.5, 0, 0.3)],
  water: [hiss(300, 1800, 1.1, 0, 0.8, 0.3), tone('sine', 120, 260, 1.0, 0, 0.3), hiss(2500, 900, 0.7, 0.3, 0.35, 0.1)], // a swelling wave
  geyser: [hiss(300, 1800, 0.9, 0, 0.8, 0.15), tone('sine', 90, 40, 0.7, 0, 0.5)],
  glacier: [...CHIME, tone('sine', 220, 70, 0.6, 0, 0.35), hiss(2500, 400, 0.4, 0, 0.3)],
  mudpit: [hiss(200, 110, 1, 0, 0.7, 0.2), tone('sine', 80, 55, 0.8, 0, 0.3)],
  waterspout: [hiss(500, 1800, 1.4, 0, 0.7, 0.4), tone('sine', 300, 600, 1.2, 0, 0.12)],
  thunderstorm: [hiss(2200, 250, 1.2, 0, 0.7, 0.1), tone('square', 1600, 50, 0.2, 0.1, 0.15), hiss(250, 60, 1, 0.3, 0.8), hiss(250, 60, 0.9, 0.8, 0.6)],
  wisps: [0, 1, 2].map(i => tone('triangle', 700 + i * 180, 1100 + i * 180, 0.22, i * 0.1, 0.13)),
  phoenix: [hiss(400, 2400, 0.8, 0, 0.5, 0.2), tone('triangle', 440, 1320, 0.7, 0, 0.22), tone('triangle', 880, 1760, 0.6, 0.2, 0.12)],
  boulder: [hiss(90, 180, 1.1, 0, 0.9, 0.1), tone('sine', 70, 50, 1, 0, 0.4)],
  quake: [hiss(160, 60, 1, 0, 1, 0.02), tone('sine', 60, 32, 0.9, 0, 0.7)],
  tailwind: [hiss(600, 2600, 0.5, 0, 0.4, 0.15), tone('triangle', 587, 1175, 0.35, 0.05, 0.12)],
  windblade: [hiss(1800, 4200, 0.3, 0, 0.5, 0.03), hiss(4200, 1500, 0.4, 0.35, 0.35, 0.1)],
  icelance: [tone('triangle', 2400, 1200, 0.25, 0, 0.16), hiss(5200, 1800, 0.25, 0, 0.45, 0.005)],
  snowman: [tone('triangle', 659, 659, 0.12, 0, 0.2), tone('triangle', 784, 784, 0.12, 0.12, 0.2), tone('triangle', 988, 988, 0.3, 0.24, 0.2), hiss(900, 500, 0.3, 0, 0.3)],
  orb: [tone('sawtooth', 110, 130, 0.9, 0, 0.1), tone('sine', 660, 720, 0.9, 0, 0.12), hiss(5000, 3000, 0.5, 0.1, 0.15)],
  overcharge: [tone('sawtooth', 80, 640, 0.6, 0, 0.12), tone('triangle', 320, 1280, 0.6, 0, 0.18), hiss(3000, 7000, 0.4, 0.3, 0.25, 0.1)],
  bubble: [tone('sine', 320, 900, 0.18, 0, 0.35), tone('sine', 480, 1250, 0.2, 0.12, 0.2)],
  jet: [hiss(1200, 2600, 1.6, 0, 0.6, 0.1), tone('sine', 180, 240, 1.4, 0, 0.12)],
  nature: [hiss(260, 700, 0.6, 0, 0.6, 0.05), tone('sawtooth', 98, 196, 0.5, 0, 0.1), tone('triangle', 392, 523, 0.4, 0.15, 0.16)],
  bloom: [tone('triangle', 523, 523, 0.5, 0, 0.18), tone('triangle', 659, 659, 0.5, 0.12, 0.18), tone('triangle', 784, 784, 0.7, 0.24, 0.18)],
  sprout: [tone('sine', 260, 620, 0.2, 0, 0.3), tone('triangle', 784, 880, 0.2, 0.2, 0.14)],
  wildfire: [hiss(300, 1500, 1.2, 0, 0.8, 0.2), tone('sawtooth', 98, 160, 0.9, 0, 0.12)],
  thornwall: [hiss(220, 600, 0.7, 0, 0.8, 0.05), tone('triangle', 147, 220, 0.6, 0, 0.3)],
  petalstorm: [GUST, tone('triangle', 784, 1175, 0.6, 0.1, 0.1), tone('triangle', 988, 1480, 0.6, 0.25, 0.07)],
  winterrose: [...CHIME, tone('triangle', 392, 784, 0.8, 0.2, 0.16)],
  stormbees: [tone('sawtooth', 210, 250, 1.1, 0, 0.12), tone('sawtooth', 223, 236, 1.1, 0, 0.12), hiss(3000, 5000, 0.5, 0, 0.15)],
  raingarden: [hiss(2600, 1800, 1.4, 0, 0.35, 0.3), tone('triangle', 659, 659, 0.6, 0.1, 0.14), tone('triangle', 880, 880, 0.7, 0.35, 0.12)],
  dash: [hiss(700, 3600, 0.22, 0, 0.7, 0.02), tone('triangle', 392, 988, 0.18, 0, 0.2), hiss(4200, 1400, 0.2, 0.16, 0.4, 0.005)],
  volley: [0, 1, 2, 3, 4].map(i => tone('triangle', 1400 + i * 170, 700 + i * 90, 0.16, i * 0.035, 0.12)).concat(hiss(3200, 1400, 0.3, 0, 0.4, 0.01)),
  parry: [tone('triangle', 1175, 1175, 0.5, 0, 0.18), tone('triangle', 1760, 1760, 0.6, 0.03, 0.12), hiss(5200, 3800, 0.15, 0, 0.35, 0.002)], // a blade drawn
  runestorm: [0, 1, 2, 3, 4, 5, 6, 7].flatMap(i => [hiss(2400, 5200, 0.16, i * 0.3, 0.4, 0.02), tone('triangle', [392, 494, 587, 784][i % 4], [784, 988, 1175, 1568][i % 4], 0.2, i * 0.3, 0.12)]),
  stillness: [tone('sine', 660, 165, 1.4, 0, 0.3), tone('triangle', 1760, 1760, 0.05, 0.3, 0.2), tone('triangle', 1760, 1760, 0.05, 0.8, 0.16), tone('triangle', 1760, 1760, 0.05, 1.5, 0.12)], // a clock running down
  doom: [tone('sawtooth', 65, 49, 1.3, 0, 0.18), tone('sine', 98, 92, 1.5, 0, 0.45), tone('triangle', 311, 294, 1.2, 0.1, 0.12)],
  rewind: [hiss(500, 5000, 0.55, 0, 0.4, 0.45), tone('triangle', 330, 1320, 0.5, 0, 0.16), tone('triangle', 1320, 1320, 0.3, 0.5, 0.12)],
  eclipse: [tone('sine', 220, 41, 2.2, 0, 0.6), tone('sawtooth', 110, 52, 2, 0, 0.12), hiss(900, 120, 2, 0, 0.5, 0.6), tone('triangle', 622, 587, 1.5, 0.4, 0.08)],
  stag: [hiss(200, 120, 0.12, 0, 0.8), hiss(200, 120, 0.12, 0.17, 0.8), hiss(200, 120, 0.12, 0.34, 0.8), tone('sawtooth', 196, 330, 0.5, 0, 0.14), tone('triangle', 392, 587, 0.5, 0.05, 0.18)],
  barkskin: [hiss(700, 220, 0.4, 0, 0.7, 0.02), tone('triangle', 165, 131, 0.35, 0, 0.35), hiss(500, 180, 0.3, 0.2, 0.5, 0.02)],
  tether: [hiss(300, 900, 0.5, 0, 0.5, 0.1), tone('sine', 196, 262, 1.4, 0, 0.25), tone('triangle', 392, 523, 1.2, 0.2, 0.1)],
  heartwood: [hiss(160, 700, 1.4, 0, 0.7, 0.5), ...[262, 330, 392, 523, 659].map((n, i) => tone('triangle', n, n, 1.1, 0.15 + i * 0.14, 0.15))],
  lantern: [tone('triangle', 880, 880, 0.08, 0, 0.2), tone('triangle', 1319, 1319, 0.4, 0.1, 0.16), hiss(1200, 2400, 0.3, 0.05, 0.25, 0.05)],
  flare: [hiss(1200, 6000, 0.3, 0, 0.6, 0.05), tone('triangle', 988, 2637, 0.25, 0, 0.18), tone('sine', 3136, 3136, 0.8, 0.22, 0.07)],
  mine: [tone('square', 1200, 1200, 0.04, 0, 0.1), tone('square', 1200, 1200, 0.04, 0.22, 0.1), tone('square', 1200, 1200, 0.04, 0.44, 0.1), hiss(300, 180, 0.12, 0, 0.5)],
  lighthouse: [tone('sawtooth', 131, 131, 1.6, 0, 0.14), tone('sawtooth', 132.5, 132.5, 1.6, 0, 0.14), tone('sine', 65, 65, 1.8, 0, 0.4), tone('triangle', 1047, 1047, 1, 0.5, 0.12)], // a foghorn, then the lamp
  ancestor: [tone('sine', 294, 294, 0.5, 0, 0.26, 0.08), tone('sine', 392, 392, 0.8, 0.38, 0.26, 0.08), tone('triangle', 588, 588, 0.6, 0.4, 0.05, 0.1)], // someone hums two notes
  bonewall: [0, 1, 2, 3, 4, 5].map(i => tone('triangle', [420, 520, 380, 610, 460, 560][i], [360, 450, 330, 520, 400, 480][i], 0.1, i * 0.055, 0.2, 0.002)).concat(hiss(260, 140, 0.35, 0, 0.6, 0.02)), // wood that rattles
  whisper: [hiss(1500, 700, 0.9, 0, 0.35, 0.3), hiss(2600, 1300, 0.7, 0.25, 0.2, 0.25), tone('sine', 220, 196, 1, 0.1, 0.1, 0.3)],
  procession: [523, 440, 392, 440, 587].flatMap((n, i) => [tone('sine', n, n, 1, i * 0.42, 0.2, 0.004), tone('triangle', n * 2.76, n * 2.76, 0.4, i * 0.42, 0.04, 0.002)]), // a slow tune of five bells
  // Weapons. They are heard often, so they are short and soft.
  ring: [tone('sine', 880, 878, 0.4, 0, 0.13, 0.003), tone('sine', 2429, 2420, 0.16, 0, 0.035, 0.002)],
  toll: [tone('sine', 330, 328, 1.2, 0, 0.3, 0.004), tone('sine', 660, 657, 0.8, 0, 0.12, 0.004), tone('triangle', 911, 905, 0.5, 0, 0.05, 0.002), tone('sine', 165, 164, 1, 0, 0.2, 0.01)],
  bolt: [tone('triangle', 988, 1480, 0.09, 0, 0.1), hiss(2600, 5200, 0.12, 0, 0.16, 0.01)], // a pen stroke
  beam: [tone('triangle', 494, 494, 0.4, 0, 0.12), tone('triangle', 740, 740, 0.4, 0.05, 0.12), tone('triangle', 988, 988, 0.4, 0.1, 0.12), hiss(1800, 4600, 0.4, 0.08, 0.35, 0.05)],
  echo: [tone('triangle', 1480, 988, 0.12, 0, 0.1)],
  moon: [tone('sine', 392, 587, 0.22, 0, 0.16), tone('triangle', 1175, 1568, 0.16, 0, 0.05)],
  sweep: [hiss(500, 1500, 0.2, 0, 0.45, 0.06)],
  pound: [hiss(500, 90, 0.4, 0.22, 0.8, 0.005), tone('sine', 110, 42, 0.4, 0.22, 0.6), hiss(400, 1000, 0.22, 0, 0.3, 0.12)],
  flame: [hiss(700, 1900, 0.24, 0, 0.26, 0.04), tone('triangle', 330, 440, 0.16, 0, 0.08)],
  spirit: [0, 1, 2].map(i => tone('sine', 440 + i * 110, 660 + i * 165, 0.5, i * 0.09, 0.13)).concat(hiss(900, 2200, 0.6, 0, 0.2, 0.2)),
  tap: [tone('sine', 210, 110, 0.09, 0, 0.16), hiss(900, 350, 0.06, 0, 0.14)],
  aligned: [659, 831, 988].map((n, i) => tone('triangle', n, n, 0.5, i * 0.06, 0.11)).concat(tone('sine', 330, 165, 0.7, 0.1, 0.2)),
  zap: [hiss(3000, 1200, 0.1, 0, 0.3, 0.003), tone('triangle', 1568, 784, 0.12, 0, 0.12)],
  attuned: [523, 659, 784, 1047, 1319].map((n, i) => tone('triangle', n, n, 0.5, i * 0.07, 0.16)),
  cooling: [tone('sine', 247, 220, 0.16, 0, 0.22)],
  roar: [tone('sawtooth', 75, 40, 1.5, 0, 0.55), hiss(350, 110, 1.4, 0, 0.9, 0.2), tone('square', 120, 55, 1.3, 0.1, 0.18), tone('sawtooth', 160, 70, 1.0, 0.25, 0.15)],
  breath: [hiss(400, 1500, 1.2, 0, 0.9, 0.15), tone('sawtooth', 90, 190, 1.1, 0, 0.2), hiss(2500, 500, 0.9, 0.1, 0.4)],
  roots: [hiss(140, 420, 0.7, 0, 1, 0.02), tone('sawtooth', 55, 120, 0.5, 0, 0.25), hiss(900, 200, 0.4, 0.1, 0.5)], // wood tearing up through the ground
  breach: [hiss(300, 2200, 0.9, 0, 0.9, 0.05), tone('sine', 60, 170, 0.5, 0, 0.6), hiss(2600, 500, 1, 0.25, 0.5, 0.1)],
  planted: [tone('triangle', 196, 294, 0.3, 0, 0.25), tone('triangle', 247, 370, 0.35, 0.14, 0.22), hiss(500, 900, 0.4, 0, 0.25, 0.1)],
  trampled: [hiss(1200, 300, 0.22, 0, 0.6), tone('triangle', 330, 150, 0.2, 0, 0.25)],
  tide: [hiss(180, 900, 2.2, 0, 0.8, 1), tone('sine', 55, 95, 2, 0, 0.4), hiss(2400, 1100, 1.4, 0.8, 0.3, 0.5)],
  work: [tone('triangle', 523, 523, 0.14), tone('triangle', 784, 784, 0.35, 0.1)],
  altered: [tone('triangle', 523, 523, 0.13), tone('triangle', 698, 698, 0.13, 0.1), tone('triangle', 988, 1047, 0.5, 0.2)],
  weak: [tone('triangle', 523, 494, 0.3, 0, 0.2)],
  misfire: [...BOOM, tone('square', 240, 90, 0.3, 0, 0.1)],
  fizzle: [hiss(2200, 300, 0.45, 0, 0.35), tone('sine', 330, 120, 0.4, 0, 0.2)],
  retry: [tone('sine', 440, 440, 0.1, 0, 0.2), tone('sine', 440, 440, 0.1, 0.16, 0.2)],
  warn: [tone('sawtooth', 98, 131, 0.55, 0, 0.2), hiss(200, 350, 0.5, 0, 0.4, 0.2)],
  hit: [tone('square', 180, 55, 0.25, 0, 0.22), hiss(800, 120, 0.2, 0, 0.6)],
  win: [0, 1, 2, 3].map(i => tone('triangle', [523, 659, 784, 1047][i], [523, 659, 784, 1047][i], i === 3 ? 0.9 : 0.2, i * 0.14)),
  lose: [0, 1, 2].map(i => tone('triangle', [392, 330, 262][i], [392, 330, 247][i], i === 2 ? 1 : 0.3, i * 0.24)),
  slam: BOOM, explode: BOOM,
  dodge: [hiss(900, 2200, 0.2, 0, 0.3, 0.05)],
  blocked: [tone('triangle', 294, 196, 0.3, 0, 0.4), hiss(1200, 300, 0.12, 0, 0.5)],
  // Loose things that are knocked about.
  clay: [tone('triangle', 920, 860, 0.13, 0, 0.16, 0.002), tone('sine', 1480, 1400, 0.09, 0, 0.09, 0.002), hiss(2400, 1200, 0.04, 0, 0.25, 0.001)],
  wood: [tone('triangle', 330, 250, 0.1, 0, 0.34, 0.002), tone('sine', 560, 470, 0.06, 0, 0.16, 0.002), hiss(900, 500, 0.05, 0, 0.35, 0.001)],
  pebble: [hiss(2600, 1500, 0.05, 0, 0.5, 0.001), tone('triangle', 640, 520, 0.05, 0, 0.14, 0.001)],
  ice: [tone('sine', 2350, 2300, 0.2, 0, 0.1, 0.002), tone('triangle', 3300, 3240, 0.12, 0, 0.05, 0.002), hiss(5200, 3600, 0.04, 0, 0.2, 0.001)],
  soft: [tone('sine', 140, 80, 0.12, 0, 0.45, 0.004), hiss(420, 200, 0.1, 0, 0.3, 0.004)],
  smash: [hiss(3600, 900, 0.28, 0, 0.6, 0.001), tone('triangle', 1250, 900, 0.1, 0, 0.15, 0.001), tone('triangle', 980, 760, 0.12, 0.05, 0.12, 0.001), tone('triangle', 1610, 1300, 0.09, 0.11, 0.08, 0.001), hiss(2600, 1500, 0.12, 0.12, 0.25, 0.002)],
  thud: [tone('sine', 150, 60, 0.18, 0, 0.5), hiss(500, 150, 0.12, 0, 0.4)],
};

/** How loud the music and the surroundings are next to the spells, with their sliders at 1. */
const MUSIC = 1.4, AROUND = 3;
/** The loudest anything may get, in decibels, and what the browser then adds by itself, which is taken off again. */
const CEILING = -5, ADDED = 0.6 * (CEILING - CEILING / 20);
/** What has to be heard over the music, how far the music steps back for it, and for how long. */
const OVER_MUSIC: Partial<Record<SoundName, [left: number, seconds: number]>> = { warn: [0.5, 0.7], roar: [0.35, 1.4], breath: [0.5, 1], tide: [0.5, 1.8], win: [0.06, 1.5], lose: [0.06, 1.8] };

let context: AudioContext | null = null, out: GainNode, behind: GainNode, back: GainNode, score: Score, loud = { volume: 0.6, music: 0.6, around: 0.6 }, quiet = false;

/** Turns sound on. Browsers allow it only after a click or key press. */
export function startSound(): void {
  if (!context) {
    try { context = new AudioContext(); } catch { return; }
    out = context.createGain();
    const limit = context.createDynamicsCompressor(), even = context.createGain();
    limit.threshold.value = CEILING;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.002;
    limit.release.value = 0.12;
    even.gain.value = 10 ** (ADDED / 20);
    limit.connect(even).connect(context.destination);
    out.connect(context.createDynamicsCompressor()).connect(limit);
    behind = context.createGain();
    back = context.createGain();
    back.connect(behind).connect(limit); // past the first compressor, which would make the music pump with every spell
    score = new Score(context, back);
    level();
  }
  if (context.state !== 'running') void context.resume();
}
/** Everything, and then the music and the sounds of a place by themselves. Each is from 0 to 1. */
export function setVolume(volume: number, music: number, around: number): void { loud = { volume, music, around }; level(); }
/** Turns the game down while the player speaks, so the microphone hears them and not the speakers. */
export function setQuiet(on: boolean): void { if (quiet !== on) { quiet = on; level(); } }

function level() {
  if (!context) return;
  const now = context.currentTime, all = loud.volume ** 2;
  out.gain.setTargetAtTime(all * (quiet ? 0.15 : 1), now, 0.03);
  behind.gain.setTargetAtTime(document.hidden ? 0 : all * (quiet ? 0.06 : 1), now, quiet ? 0.03 : 0.15); // nobody wants music from a tab they can't see
  score.level(loud.music ** 2 * MUSIC, loud.around ** 2 * AROUND);
}

/** Goes on with the music and the sounds of the place on screen. Call this for every picture. */
export function playScene(now: Scene): void {
  if (context?.state === 'running' && loud.volume && (loud.music || loud.around)) score.step(now);
}

/** `strong` makes it softer, from 0 to 1. */
export function playSound(name: SoundName, strong = 1, pitch = 1): void {
  if (!context || context.state !== 'running' || !loud.volume) return;
  const layers = SOUNDS[name];
  playLayers(context, out, strong === 1 ? layers : layers.map(l => ({ ...l, loud: Math.max(0.0002, (l.loud ?? 0.3) * strong) })), undefined, pitch);
  const over = OVER_MUSIC[name], now = context.currentTime;
  if (!over) return;
  back.gain.cancelScheduledValues(now);
  back.gain.setTargetAtTime(over[0], now, 0.04);
  back.gain.setTargetAtTime(1, now + over[1], 0.5);
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', level);
