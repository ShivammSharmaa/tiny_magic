import { expect, test } from 'vitest';
import { MOST_BONUS, bonusFor } from '../src/game/boons';
import { angleTo } from '../src/game/combat';
import { DOOM_MOST } from '../src/game/signatures';
import { BOSS_LIST } from '../src/game/elements';
import { healthFor } from '../src/game/golem';
import { KITS, loadout } from '../src/game/loadout';
import { STAFF_SLOTS, cast, createTeamWorld, stepTeam, type Act, type World } from '../src/game/world';

const seeded = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** What is wrong just now, if anything. Checked thousands of times, so without `expect`. */
function wrong(w: World): string | null {
  for (const p of w.players) {
    const l = loadout(p.kit)!, who = l.character.name;
    if (!Number.isFinite(p.hp + p.mana + p.ward + p.x + p.z + p.castPause + p.dodge.left)) return `${who} has a number that is none`;
    if (p.hp > l.maxHp + 1e-6 || p.mana > l.mana + 1e-6 || p.mana < 0 || p.ward > 20) return `${who} is past a limit: ${JSON.stringify([p.hp, p.mana, p.ward])}`;
    if (p.staff.length > STAFF_SLOTS || p.staff.some(s => bonusFor(w, p, s) > MOST_BONUS)) return `${who} holds too much`;
  }
  const g = w.golem!;
  if (!Number.isFinite(g.hp + g.x + g.z + g.timer)) return 'the boss has a number that is none';
  if (w.effects.length >= 300) return `${w.effects.length} effects`; // from some 80 spells a second, far more than anyone can cast
  const odd = w.effects.find(e => !Number.isFinite(e.x + e.z + e.age + e.life + e.power));
  return odd ? `${odd.kind} has a number that is none` : null;
}

/** Half the health of the weakest boss: more than any one blow may do, even great, charged and merged, with every bonus there is. */
const HARDEST = Math.min(...BOSS_LIST.map(b => healthFor(1, b))) / 2;

test('all 175 builds can cast everything at once, and nothing leaves its limits, piles up or goes on for ever', () => {
  let hardest = 0, casts = 0;
  for (let round = 0; round < Math.ceil(KITS / 4); round++) {
    const random = seeded(round + 1), boss = BOSS_LIST[round % BOSS_LIST.length], about = `round ${round}, ${boss}`;
    const w = createTeamWorld('fight', [0, 1, 2, 3].map(slot => ({ id: slot + 1, slot, name: '', kit: (slot * Math.ceil(KITS / 4) + round) % KITS })), boss);
    w.golem!.hp = w.golem!.maxHp = 1e7;
    for (let i = 0; i < 400; i++) {
      const acts = new Map<number, Act>();
      for (const p of w.players) {
        Object.assign(p, { ready: {}, castPause: 0, down: false, hp: Math.max(p.hp, 20) }); // no waiting, and nobody stays down
        if (i % 10 === 0) p.mana = loadout(p.kit)!.mana;
        const { spells } = loadout(p.kit)!, before = p.mana;
        const { outcome } = cast(w, { kind: 'judged', spell: spells[Math.floor(random() * spells.length)].id, quality: 0.6 + random() * 0.4, mix: null, great: random() < 0.2, hits: [], swapped: [] }, random, p);
        if (outcome) casts++;
        if (p.mana > before) expect.fail(`${about}: a cast gave mana`);
        acts.set(p.id, { aim: angleTo(p, w.golem!) + (random() - 0.5) * 0.4, release: random() < 0.5, releaseAll: random() < 0.3 });
      }
      for (const e of stepTeam(w, 0.05, acts, random)) if (e.type === 'golem-hit' && !e.steady) hardest = Math.max(hardest, e.amount as number);
      const problem = wrong(w);
      if (problem) expect.fail(`${about}, step ${i}: ${problem}`);
    }
    for (const p of w.players) p.staff = [];
    for (let i = 0; i < 900; i++) { for (const p of w.players) Object.assign(p, { down: false, hp: 50 }); stepTeam(w, 0.05, new Map(), random); }
    expect(w.effects.map(e => `${e.kind} ${e.age.toFixed(1)} of ${e.life.toFixed(1)}`), `${about}: all of it ends`).toEqual([]);
  }
  expect(casts).toBeGreaterThan(20_000);
  expect(hardest).toBeGreaterThan(DOOM_MOST); // it did hit hard
  expect(hardest).toBeLessThan(HARDEST);
}, 30_000);
