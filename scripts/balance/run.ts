import { BOSS_LIST, type BossId } from '../../src/game/elements';
import { keepApart } from '../../src/game/golem';
import { nimble, standing, swiftness } from '../../src/game/combat';
import { KITS, NEUTRAL, buildOf, loadout } from '../../src/game/loadout';
import { createTeamWorld, createWorld, movePlayer, step, stepTeam, type Act } from '../../src/game/world';
import { dodged } from '../../src/game/boons';
import { DASH_SECONDS } from '../../src/game/signatures';
import { CHARACTER_IDS, SIGNATURES, SPELLS } from '../../src/spells';
import { Bot, MIDDLING, SKILLS, seeded, type Skill } from './bot';

const STEP = 0.02, LONGEST = 300;
/** `margin` runs from -1 to 1: the share of health left after a win, or the share the boss had left after a loss, below zero. */
export interface Fight { won: boolean; margin: number; time: number; /** Health left, as a share. */ hp: number; dealt: Record<string, number>; casts: Record<string, number>; falls: number }

export function solo(kit: number, boss: BossId, seed: number, skill: Skill = MIDDLING): Fight {
  const random = seeded(seed * 7919 + 17), w = createWorld('fight', boss, kit), bot = new Bot(skill, random), dealt: Record<string, number> = {};
  while (w.phase === 'fight' && w.time < LONGEST) {
    const events = step(w, STEP, bot.play(w, w.player), random);
    bot.hear(events);
    for (const e of events) if (e.type === 'golem-hit') { const kind = e.weapon ? 'weapon' : e.kind as string; dealt[kind] = (dealt[kind] ?? 0) + (e.amount as number); }
  }
  const won = w.phase === 'won', hp = Math.max(0, w.player.hp) / w.player.maxHp;
  return { won, margin: won ? hp : -w.golem!.hp / w.golem!.maxHp, time: w.time, hp, dealt, casts: bot.casts as Record<string, number>, falls: 0 };
}

/** Several at once, who help each other up. */
export function team(kits: number[], boss: BossId, seed: number, skill: Skill = MIDDLING): Fight {
  const random = seeded(seed * 104729 + 5), w = createTeamWorld('fight', kits.map((kit, i) => ({ id: i + 1, slot: i, name: '', kit })), boss), bots = kits.map(() => new Bot(skill, random));
  let falls = 0;
  while (w.phase === 'fight' && w.time < LONGEST) {
    const acts = new Map<number, Act>();
    w.players.forEach((p, i) => {
      if (!standing(p)) return;
      const input = bots[i].play(w, p);
      if (movePlayer(p, STEP, input, true, swiftness(w, p), nimble(w, p))) dodged(w, p);
      keepApart(p, w.golem!);
      acts.set(p.id, input);
    });
    const events = stepTeam(w, STEP, acts, random);
    for (const b of bots) b.hear(events);
    for (const e of events) {
      if (e.type === 'down') falls++;
      if (e.type === 'dash') { const p = w.players.find(q => q.id === e.who)!; p.dodge = { x: Math.sin(e.aim as number), z: -Math.cos(e.aim as number), left: DASH_SECONDS }; }
    }
  }
  const won = w.phase === 'won', hp = w.players.reduce((s, p) => s + Math.max(0, p.hp) / p.maxHp, 0) / kits.length;
  return { won, margin: won ? hp : -w.golem!.hp / w.golem!.maxHp, time: w.time, hp, dealt: {}, casts: {}, falls };
}

const mean = (list: number[]) => list.reduce((s, v) => s + v, 0) / (list.length || 1);
/** A line of JSON about some fights of one kind. */
function tell(about: object, all: Fight[]) {
  const won = all.filter(f => f.won);
  const add = (key: 'dealt' | 'casts') => { const s: Record<string, number> = {}; for (const f of all) for (const [k, v] of Object.entries(f[key])) s[k] = (s[k] ?? 0) + v / all.length; return s; };
  console.log(JSON.stringify({ ...about, won: won.length / all.length, margin: mean(all.map(f => f.margin)), time: mean(won.map(f => f.time)), hp: mean(won.map(f => f.hp)), falls: mean(all.map(f => f.falls)), dealt: add('dealt'), casts: add('casts') }));
}
const times = <T>(n: number, run: (i: number) => T) => Array.from({ length: n }, (_, i) => run(i));

/** Several of these run side by side: which part, of how many, how many fights of each kind, and the skill. */
const [mode, part, parts, fights, extra] = process.argv.slice(2), skill = SKILLS[extra] ?? { ...MIDDLING, ...JSON.parse(extra ?? '{}') }, n = Number(fights), TRIOS = KITS / CHARACTER_IDS.length;
const mine = (i: number) => i % Number(parts) === Number(part);
if (mode === 'solo') {
  BOSS_LIST.forEach((boss, i) => { if (mine(i)) tell({ kit: NEUTRAL, who: 'nobody', elements: [], boss }, times(n * TRIOS, k => solo(NEUTRAL, boss, k + 1, skill))); }); // to compare with
  for (const kit of times(KITS, i => i).filter(mine)) for (const boss of BOSS_LIST) {
    const b = buildOf(kit);
    tell({ kit, who: b.character, elements: b.elements, boss }, times(n, i => solo(kit, boss, i + 1, skill)));
  }
}
if (mode === 'team') { // every party of two, three and four, each with elements drawn by lot
  [2, 3, 4].flatMap(size => BOSS_LIST.map(boss => ({ size, boss }))).forEach(({ size, boss }, i) => { if (mine(i)) tell({ party: Array.from({ length: size }, () => 'nobody'), boss }, times(n * 4, k => team(Array.from({ length: size }, () => NEUTRAL), boss, k + 1, skill))); });
  [2, 3, 4].flatMap(size => combos(size)).forEach((party, i) => {
    if (mine(i)) for (const boss of BOSS_LIST)
      tell({ party: party.map(c => CHARACTER_IDS[c]), boss }, times(n, k => team(party.map((c, at) => c * TRIOS + Math.floor(seeded(i * 977 + k * 31 + at * 7 + c)() * TRIOS)), boss, k + 1, skill)));
  });
}
if (mode === 'spells') // each spell cast whenever it is ready, against never, in the same fights
  [...SIGNATURES, ...SPELLS].forEach(({ id }, i) => {
    if (!mine(i)) return;
    const kits = times(KITS, k => k).filter(k => loadout(k)!.cost[id] !== undefined), some = times(6, k => kits[Math.floor(((k + 0.5) / 6) * kits.length)]);
    for (const often of [true, false]) for (const boss of BOSS_LIST)
      tell({ spell: id, often, boss }, times(n, k => solo(some[k % 6], boss, k + 1, { ...skill, bias: { [id]: often ? 99 : -99 } })));
  });
function combos(size: number, from = 0): number[][] {
  if (!size) return [[]];
  return CHARACTER_IDS.map((_, c) => c).filter(c => c >= from).flatMap(c => combos(size - 1, c).map(rest => [c, ...rest]));
}
