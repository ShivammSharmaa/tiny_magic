import { scoreChant, type HeardWord } from '../../src/casting/chant';
import { RUNE_SHAPES, scoreRune, type Point } from '../../src/casting/rune';
import { angleTo } from '../../src/game/combat';
import { cast, createTeamWorld, createWorld, refusal, step, stepTeam, type Act, type Input, type World } from '../../src/game/world';
import { KITS, loadout } from '../../src/game/loadout';
import { release } from '../../src/game/effects';
import { STEPS } from '../../src/game/weapons';
import { CHARACTER_IDS, type Castable, type CastId, type SpellKind } from '../../src/spells';
import { seeded } from '../balance/bot';

/** Milliseconds. `each` is the average, and the rest are single casts. */
export interface Row { name: string; runs: number; each: number; middle: number; p95: number; p99: number; most: number }

const FRAME = 1 / 60, IDLE: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };

/** The last result, kept so that the engine can't leave the work out. */
export let kept: unknown;
/** Times something many times over. `prepare` is not counted. */
function time<T>(name: string, runs: number, prepare: (i: number) => T, run: (t: T) => unknown): Row {
  const took = new Float64Array(runs);
  for (let i = -Math.min(300, runs); i < runs; i++) { // the first 300 are for the engine to warm up
    const t = prepare(i + 300), from = performance.now();
    kept = run(t);
    if (i >= 0) took[i] = performance.now() - from;
  }
  took.sort();
  const at = (share: number) => took[Math.min(runs - 1, Math.floor(runs * share))];
  return { name, runs, each: took.reduce((a, b) => a + b, 0) / runs, middle: at(0.5), p95: at(0.95), p99: at(0.99), most: took[runs - 1] };
}

/** A rune as a slightly shaky hand draws it: about 90 points on a 300 pixel square. */
function drawn(spell: Castable, random: () => number): Point[] {
  const shape = RUNE_SHAPES[spell.rune], points: Point[] = [], parts = Math.ceil(90 / (shape.length - 1));
  for (let i = 1; i < shape.length; i++) for (let k = 0; k < parts; k++) {
    const t = k / parts, [a, b] = [shape[i - 1], shape[i]];
    points.push([(a[0] + (b[0] - a[0]) * t) * 300 + random() * 6 + 400, (a[1] + (b[1] - a[1]) * t) * 300 + random() * 6 + 300]);
  }
  return points;
}
const spoken = (spell: Castable): HeardWord[] => spell.chant.map(word => ({ word, conf: 0.95 }));
const judged = (spell: CastId) => ({ kind: 'judged' as const, spell, quality: 1, mix: null, great: false, hits: [], swapped: [] });

/** A wizard with everything ready and a full weapon, in front of a boss that is awake. */
function fighter(kit: number): World {
  const w = createWorld('fight', 'golem', kit);
  Object.assign(w.player, { ready: {}, mana: 999, z: 5 });
  Object.assign(w.player.weapon, { count: STEPS, until: 1e9 }); // so the spell also sends out circles, orbs or a soul
  w.golem!.hp = w.golem!.maxHp = 1e9;
  return w;
}

const LASTING: SpellKind[] = ['blizzard', 'tornado', 'firewhirl', 'wildfire', 'petalstorm', 'stormbees', 'thunderstorm', 'nature', 'steam', 'orb', 'sprout', 'raingarden', 'stillness', 'eclipse', 'heartwood', 'lantern', 'lighthouse', 'mine', 'tether', 'doom', 'ancestor', 'bonewall', 'whisper', 'procession'];
/** The choices of elements for one character. */
const EACH = KITS / CHARACTER_IDS.length;
/** Four wizards, each another character, with every lasting spell and every weapon going on at once. */
function battle(random: () => number): World {
  const w = createTeamWorld('fight', [0, 1, 2, 3].map(i => ({ id: i + 1, slot: i, name: '', kit: i * EACH + Math.floor(random() * EACH) })), 'dragon');
  w.golem!.hp = w.golem!.maxHp = 1e9;
  for (const p of w.players) {
    Object.assign(p, { ready: {}, mana: 999, z: 4 + p.slot });
    for (const kind of LASTING) {
      release(w, angleTo(p, w.golem!), { kind, power: 1, size: 1, great: false, readyIn: 0, left: 9 }, p);
      w.recent = []; // so nothing joins up
    }
  }
  const attack = new Map<number, Act>(w.players.map(p => [p.id, { aim: angleTo(p, w.golem!), release: false, releaseAll: false, strike: true }]));
  for (let i = 0; i < 20; i++) {
    for (const p of w.players) Object.assign(p.weapon, { next: 0, count: STEPS, until: 1e9 });
    stepTeam(w, 0.01, attack, random);
  }
  return w;
}

export function bench(scale = 1): Row[] {
  const random = seeded(7), n = (runs: number) => Math.max(50, Math.round(runs * scale));
  const kits = Array.from({ length: KITS }, (_, i) => loadout(i)!), pick = (i: number) => { const l = kits[Math.abs(i * 37) % KITS]; return { l, spell: l.spells[Math.abs(i) % l.spells.length] }; };
  const kitNumber = (i: number) => Math.abs(i * 37) % KITS;
  const strokes = Array.from({ length: 400 }, (_, i) => { const { l, spell } = pick(i); return { l, spell, stroke: drawn(spell, random) }; });
  const press = (w: World): Input => ({ ...IDLE, aim: angleTo(w.player, w.golem!), release: true });

  return [
    time('Read a drawn rune', n(8000), i => strokes[i % 400], s => scoreRune(s.stroke, 720, s.l.spells)),
    time('Read a spoken chant', n(8000), i => ({ ...pick(i), heard: spoken(pick(i).spell) }), s => scoreChant(s.heard, 9, s.l.spells)),
    time('Check the cast, roll its odds, pay for it', n(8000), i => ({ w: fighter(kitNumber(i)), spell: pick(i).spell.id }), ({ w, spell }) => { if (!refusal(w, w.player, spell)) cast(w, judged(spell), random); }),
    time('Let it go: bonuses, elements, hits and one step', n(8000), i => { const w = fighter(kitNumber(i)); cast(w, judged(pick(i).spell.id), () => 0); return { w, input: press(w) }; }, ({ w, input }) => step(w, FRAME, input, random)),
    time('All of it, from a drawn rune to its effect', n(8000), i => { const w = fighter(kitNumber(i)); return { w, s: strokes[i % 400], l: kits[kitNumber(i)], input: press(w) }; }, ({ w, s, l, input }) => {
      const score = scoreRune(s.stroke, 720, l.spells);
      if (score.kind === 'judged' && !refusal(w, w.player, score.spell)) cast(w, score, random);
      return step(w, FRAME, input, random);
    }),
    time('All of it, from the words of a chant to its effect', n(8000), i => { const w = fighter(kitNumber(i)); return { w, heard: spoken(pick(i).spell), l: kits[kitNumber(i)], input: press(w) }; }, ({ w, heard, l, input }) => {
      const score = scoreChant(heard, 9, l.spells);
      if (score.kind === 'judged' && !refusal(w, w.player, score.spell)) cast(w, score, random);
      return step(w, FRAME, input, random);
    }),
    time('Attack with the weapon, and one step', n(8000), i => { const w = fighter(kitNumber(i)); return { w, input: { ...IDLE, aim: angleTo(w.player, w.golem!), strike: true } }; }, ({ w, input }) => step(w, FRAME, input, random)),
    time('Heavy battle: one step, nobody casting', n(2000), () => battle(random), w => stepTeam(w, FRAME, new Map(), random)),
    time('Heavy battle: four wizards each cast and let go two spells at once', n(2000), () => {
      const w = battle(random), acts = new Map<number, Act>(w.players.map(p => [p.id, { aim: angleTo(p, w.golem!), release: false, releaseAll: true }]));
      return { w, acts, spells: w.players.map(p => { const all = loadout(p.kit)!.spells, a = Math.floor(random() * all.length); return [all[a].id, all[(a + 1 + Math.floor(random() * (all.length - 1))) % all.length].id]; }) };
    }, ({ w, acts, spells }) => {
      w.players.forEach((p, i) => { for (const s of spells[i]) cast(w, judged(s), random, p); });
      return stepTeam(w, FRAME, acts, random);
    }),
  ];
}
