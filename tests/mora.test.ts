import { beforeEach, describe, expect, test } from 'vitest';
import { ache, against } from '../src/game/duel';
import { hitPlayer, hurtPlayer } from '../src/game/combat';
import { release } from '../src/game/effects';
import type { BossId } from '../src/game/elements';
import type { Attack } from '../src/game/golem';
import { SKIN } from '../src/game/mechanics';
import { kitOf } from '../src/game/loadout';
import { solidsOf } from '../src/game/places';
import { BONE, KINSHIP, KINSHIP_LEAST, PROCESSION_GUARDS } from '../src/game/signatures';
import { KNELL, RING, TOLL } from '../src/game/weapons';
import { createDuel, createTeamWorld, createWorld, step, stepTeam, type GameEvent, type Input, type Player, type ReadySpell, type World } from '../src/game/world';
import type { ElementId, SpellKind } from '../src/spells';
import { still } from './helpers';

beforeEach(() => { SKIN.armored = SKIN.cracked = 1; });
const kit = (...e: ElementId[]) => kitOf({ character: 'mora', elements: e as [ElementId, ElementId, ElementId] });
/** Changes none of her spells. Wind and Lightning only show when a spell lands. */
const PLAIN = kit('stone', 'wind', 'storm');
const held = (kind: SpellKind): ReadySpell => ({ kind, power: 1, size: 1, great: false, readyIn: 0, left: 12 });
/** The boss stands `far` steps ahead of her and does nothing by itself. */
function fight(far = 6, k = PLAIN, boss: BossId = 'roc'): World {
  const w = createWorld('fight', boss, k);
  Object.assign(w.player, { x: 0, z: 6, aim: 0 });
  Object.assign(w.golem!, { x: 0, z: 6 - far, timer: 99, markIn: 99, plantIn: 99, tideIn: 99 });
  return w;
}
function run(w: World, seconds: number, input: Partial<Input> = {}): GameEvent[] {
  const all: GameEvent[] = [];
  for (let t = 0; t < seconds - 1e-6; t += 0.05) all.push(...step(w, 0.05, { ...still, ...input }, () => 0.5));
  return all;
}
const letGo = (w: World, kind: SpellKind) => { w.staff = [held(kind)]; return step(w, 0.05, { ...still, release: true }, () => 0.5); };
const lost = (w: World) => w.golem!.maxHp - w.golem!.hp;
const mine = (w: World, kind: SpellKind) => w.effects.filter(e => e.kind === kind && e.by === w.me);
const missing = (p: Player) => p.maxHp - p.hp;
/** What a blow of this size does to her with nobody there to help. */
const plainly = (amount: number, k = PLAIN) => { const w = fight(6, k); hitPlayer(w, amount, w.golem!); return missing(w.player); };

describe('Call ancestor', () => {
  test('two of them make room for each other beside the boss, and both still reach it', () => {
    const w = fight(6);
    letGo(w, 'ancestor');
    letGo(w, 'ancestor');
    run(w, 4);
    const [a, b] = mine(w, 'ancestor'), g = w.golem!, before = lost(w);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.3);
    for (const e of [a, b]) expect(Math.hypot(e.x - g.x, e.z - g.z)).toBeLessThan(3.6);
    const still = [a.x, a.z, b.x, b.z];
    run(w, 1);
    expect([a.x, a.z, b.x, b.z]).toEqual(still); // they don't jitter
    run(w, 1);
    expect(lost(w)).toBeGreaterThan(before);
  });

  test('walks up to a boss that is far away, and strikes it for 14 seconds', () => {
    const w = fight(10);
    letGo(w, 'ancestor');
    run(w, 13);
    expect(lost(w)).toBeGreaterThan(14);
    expect(mine(w, 'ancestor')).toHaveLength(1);
    run(w, 1.5);
    expect(mine(w, 'ancestor')).toHaveLength(0);
  });
  test('follows a boss that moves away', () => {
    const w = fight(4);
    letGo(w, 'ancestor');
    run(w, 3);
    w.golem!.x = 8;
    run(w, 3);
    expect(Math.hypot(mine(w, 'ancestor')[0].x - 8, mine(w, 'ancestor')[0].z - w.golem!.z)).toBeLessThan(4);
  });
  test('two at once, and the oldest makes room for a third', () => {
    const w = fight();
    letGo(w, 'ancestor');
    const [first] = mine(w, 'ancestor');
    letGo(w, 'ancestor');
    letGo(w, 'ancestor');
    expect(mine(w, 'ancestor')).toHaveLength(2);
    expect(mine(w, 'ancestor')).not.toContain(first);
  });
  test('with Water they stay for 20 seconds', () => {
    const w = fight(6, kit('water', 'stone', 'wind'));
    letGo(w, 'ancestor');
    run(w, 18);
    expect(mine(w, 'ancestor')).toHaveLength(1);
    run(w, 3);
    expect(mine(w, 'ancestor')).toHaveLength(0);
  });
  test('finds a way round a column', () => {
    const w = createWorld('fight', 'golem', PLAIN), column = solidsOf(w.land).find(s => !s.low)!, a = Math.atan2(column.x, column.z);
    Object.assign(w.player, { x: column.x + Math.sin(a) * 2, z: column.z + Math.cos(a) * 2, aim: -a });
    Object.assign(w.golem!, { x: 0, z: 0, timer: 99 });
    letGo(w, 'ancestor');
    run(w, 10);
    expect(lost(w)).toBeGreaterThan(2);
  });
  test.each(['golem', 'dragon', 'titan', 'roc', 'tree', 'kraken'] as const)('reaches the %s', boss => {
    const w = fight(6, PLAIN, boss);
    letGo(w, 'ancestor');
    run(w, 5);
    expect(lost(w)).toBeGreaterThan(1);
  });
  test('reaches the practice target, and stops when the boss has fallen', () => {
    const p = createWorld('practice', 'golem', PLAIN);
    letGo(p, 'ancestor');
    expect(run(p, 5).some(e => e.type === 'golem-hit')).toBe(true);
    const w = fight(3);
    letGo(w, 'ancestor');
    w.golem!.hp = 1;
    expect(() => run(w, 5)).not.toThrow();
    expect(w.phase).toBe('won');
  });
});

describe('Kinship', () => {
  const called = (n: number) => { const w = fight(); for (let i = 0; i < n; i++) letGo(w, 'ancestor'); return w; };
  test('an ancestor takes half of a blow, and goes to rest', () => {
    const w = called(1);
    hitPlayer(w, 20, w.golem!);
    expect(missing(w.player)).toBeCloseTo(plainly(20) * KINSHIP);
    expect(mine(w, 'ancestor')).toHaveLength(0);
    expect(w.events).toContainEqual(expect.objectContaining({ type: 'kinship', who: 1 }));
  });
  test('of two blows at once, one ancestor softens one', () => {
    const w = called(1);
    hitPlayer(w, 20, w.golem!);
    hitPlayer(w, 20, w.golem!);
    expect(missing(w.player)).toBeCloseTo(plainly(20) * (1 + KINSHIP));
  });
  test('the nearest one goes, and the other stays', () => {
    const w = called(2), [a, b] = mine(w, 'ancestor');
    Object.assign(a, { x: 9, z: 6 });
    Object.assign(b, { x: 1, z: 6 });
    hitPlayer(w, 20, w.golem!);
    expect(mine(w, 'ancestor')).toEqual([a]);
  });
  test('a dodge or a Shield keeps them', () => {
    const w = called(1);
    w.player.dodge.left = 1;
    hitPlayer(w, 20, w.golem!);
    w.player.dodge.left = 0;
    letGo(w, 'stone');
    hitPlayer(w, 20, w.golem!);
    expect(missing(w.player)).toBe(0);
    expect(mine(w, 'ancestor')).toHaveLength(1);
  });
  test('harm over time and small hits use none up', () => {
    const w = called(1);
    hurtPlayer(w, 5, w.player);
    hitPlayer(w, KINSHIP_LEAST - 1, w.golem!);
    expect(mine(w, 'ancestor')).toHaveLength(1);
  });
  test('at least 40% of a blow gets through, however much softens it', () => {
    const w = called(1);
    w.golem!.weakLeft = 5;
    w.effects.push({ ...mine(w, 'ancestor')[0], id: 999, kind: 'barkskin' });
    hitPlayer(w, 20, w.golem!);
    expect(missing(w.player)).toBeCloseTo(8);
  });
  test('an ancestor steps in for nobody but the one who called', () => {
    const w = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'a', kit: PLAIN }, { id: 2, slot: 1, name: 'b', kit: PLAIN }], 'roc');
    release(w, 0, held('ancestor'), w.players[0]);
    w.online = false;
    hitPlayer(w, 20, w.golem!, w.players[1]);
    expect(missing(w.players[1])).toBeCloseTo(plainly(20));
    expect(w.effects).toHaveLength(1);
  });
  test('works with friends online too, where blows wait a moment', () => {
    const w = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'a', kit: PLAIN }], 'roc');
    Object.assign(w.golem!, { timer: 99, markIn: 99 });
    release(w, 0, held('ancestor'), w.players[0]);
    hitPlayer(w, 20, w.golem!, w.players[0]);
    for (let i = 0; i < 8; i++) stepTeam(w, 0.05, new Map(), () => 0.5);
    expect(missing(w.players[0])).toBeCloseTo(plainly(20) * KINSHIP);
    expect(w.effects).toHaveLength(0);
  });
});

/** Has the boss make this attack at her now. */
const attacks = (w: World, attack: Attack) => { Object.assign(w.golem!, { state: 'warn', attack, timer: 0.01, target: 1, angle: Math.PI }); return run(w, 0.1); };

describe('Bone wall', () => {
  test('shelters whoever is behind it from breath, and nobody beside it', () => {
    const w = fight(7, PLAIN, 'dragon');
    w.golem!.soakLeft = 99; // no scorching heat
    letGo(w, 'bonewall');
    attacks(w, 'breath');
    expect(missing(w.player)).toBe(0);
    expect(lost(w)).toBeCloseTo(BONE);
    const beside = fight(7, PLAIN, 'dragon');
    beside.golem!.soakLeft = 99;
    letGo(beside, 'bonewall');
    beside.effects[0].x = 8;
    attacks(beside, 'breath');
    expect(missing(beside.player)).toBeGreaterThan(5);
  });
  test('stops rocks, and throws back three bones and no more', () => {
    const w = fight(9);
    letGo(w, 'bonewall');
    const wall = mine(w, 'bonewall')[0];
    for (let i = 0; i < 5; i++) w.rocks.push({ id: 100 + i, x: wall.x + i * 0.2, z: wall.z - 1, dx: 0, dz: 1, friendly: false, left: 3 });
    run(w, 0.4);
    expect(w.rocks).toHaveLength(0);
    expect(missing(w.player)).toBe(0);
    expect(lost(w)).toBeCloseTo(3 * BONE);
  });
  test('does not stop a slam', () => {
    const w = fight(4);
    letGo(w, 'bonewall');
    w.player.ward = 0; // from Stone
    attacks(w, 'slam');
    expect(missing(w.player)).toBeGreaterThan(5);
  });
  test('with Nature it heals wizards behind it, and not those in front', () => {
    const heals = (k: number, z: number) => { const w = fight(12, k); letGo(w, 'bonewall'); Object.assign(w.player, { hp: 50, z }); run(w, 3); return w.player.hp - 50; };
    const nature = kit('nature', 'wind', 'storm');
    expect(heals(nature, 6)).toBeGreaterThan(5);
    expect(heals(nature, 0)).toBeLessThan(1); // only what Nature always gives
    expect(heals(PLAIN, 6)).toBe(0);
  });
});

describe('Grave whisper', () => {
  /** Lets the boss begin an attack, and gives what happens over the next second. */
  const begins = (w: World, attack: Attack) => { Object.assign(w.golem!, { state: 'warn', attack, timer: 1.7, spot: { x: 0, z: 6 } }); return run(w, 1); };
  test.each([['slam', 'golem'], ['throw', 'golem'], ['charge', 'golem'], ['breath', 'dragon'], ['roots', 'tree'], ['breach', 'kraken']] as [Attack, BossId][])('breaks off a %s by itself', (attack, boss) => {
    const w = fight(6, PLAIN, boss);
    letGo(w, 'whisper');
    run(w, 2);
    expect(begins(w, attack).filter(e => e.type === 'interrupted')).toHaveLength(1);
    expect(w.golem!.attack).toBeNull();
  });
  test('breaks off one attack and not the next', () => {
    const w = fight();
    letGo(w, 'whisper');
    begins(w, 'throw');
    expect(begins(w, 'throw').some(e => e.type === 'interrupted')).toBe(false);
  });
  test('does nothing more once 8 seconds are over', () => {
    const w = fight();
    letGo(w, 'whisper');
    expect(run(w, 8.2).some(e => e.type === 'interrupted')).toBe(false);
    expect(begins(w, 'throw').some(e => e.type === 'interrupted')).toBe(false);
  });
  test('needs the boss in front and in reach', () => {
    for (const change of [(w: World) => { w.golem!.z = 12; }, (w: World) => { Object.assign(w.player, { z: 13 }); w.golem!.z = -12; }]) {
      const w = fight();
      change(w);
      letGo(w, 'whisper');
      expect(lost(w)).toBe(0);
      run(w, 0.1);
      expect(mine(w, 'whisper')).toHaveLength(0);
    }
  });
  test('with Frost the boss stands still for a second as well', () => {
    const w = fight(6, kit('frost', 'stone', 'wind'));
    letGo(w, 'whisper');
    Object.assign(w.golem!, { state: 'warn', attack: 'throw', timer: 1.7 });
    for (let i = 0; i < 40 && w.golem!.state === 'warn'; i++) run(w, 0.05);
    expect(w.golem!.state).toBe('held');
  });
});

describe('Night procession', () => {
  test('seven of them pass through the boss, and it is over in 8 seconds', () => {
    const w = fight();
    letGo(w, 'procession');
    expect(run(w, 8.1).filter(e => e.type === 'golem-hit' && e.kind === 'procession')).toHaveLength(7);
    expect(w.effects).toHaveLength(0);
  });
  test('softens three blows on anyone in the team, and spares her ancestors', () => {
    const w = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'a', kit: PLAIN }, { id: 2, slot: 1, name: 'b', kit: PLAIN }], 'roc'), [a, b] = w.players;
    w.online = false;
    release(w, 0, held('ancestor'), a);
    release(w, 0, held('procession'), a);
    const one = plainly(20);
    for (let i = 0; i < PROCESSION_GUARDS; i++) hitPlayer(w, 20, w.golem!, i % 2 ? a : b);
    expect(missing(a) + missing(b)).toBeCloseTo(3 * one * KINSHIP);
    hitPlayer(w, 20, w.golem!, b);
    expect(missing(a) + missing(b)).toBeCloseTo(3 * one * KINSHIP + one);
    expect(w.effects.filter(e => e.kind === 'ancestor')).toHaveLength(1);
  });
  test('with Fire it sets the boss alight, again and again', () => {
    const w = fight(6, kit('fire', 'stone', 'wind'));
    letGo(w, 'procession');
    run(w, 6.5);
    expect(w.golem!.burnLeft).toBeGreaterThan(0);
  });
});

describe('the Evening Bell', () => {
  const weapon = (events: GameEvent[]) => events.filter(e => e.type === 'golem-hit' && e.weapon).map(e => e.amount as number);
  const quiet = (far: number) => { const w = fight(far, kit('stone', 'wind', 'frost'), 'kraken'); Object.assign(w.golem!, { dummy: true }); return w; };
  test('two rings and then a toll', () => {
    const events = run(quiet(4), 1.75, { strike: true });
    expect(events.filter(e => e.type === 'strike').map(e => e.kind)).toEqual(['ring', 'ring', 'toll']);
    expect(weapon(events)).toEqual([RING, RING, TOLL].map(n => expect.closeTo(n)));
  });
  test('misses a boss too far away or behind her', () => {
    expect(weapon(run(quiet(9), 1, { strike: true }))).toEqual([]);
    expect(weapon(run(quiet(4), 1, { strike: true, aim: Math.PI }))).toEqual([]);
  });
  test('the toll makes every ancestor by the boss strike', () => {
    const w = quiet(4);
    letGo(w, 'ancestor');
    letGo(w, 'ancestor');
    run(w, 1);
    Object.assign(w.player.weapon, { count: 2, until: 99, next: 0 });
    expect(weapon(run(w, 0.4, { strike: true }))).toEqual([TOLL, KNELL, KNELL].map(n => expect.closeTo(n)));
  });
  test('a spell counts as a hit', () => {
    const w = quiet(4);
    letGo(w, 'stone');
    expect(w.player.weapon.count).toBe(1);
  });
});

describe('in a duel', () => {
  function pair(a = PLAIN, b = PLAIN) {
    const w = createDuel([{ id: 1, slot: 0, name: 'a', kit: a }, { id: 2, slot: 1, name: 'b', kit: b }], 0), [p, q] = w.players;
    Object.assign(p, { x: 0, z: 6, aim: 0 });
    Object.assign(q, { x: 0, z: 0, aim: Math.PI });
    return { w, p, q };
  }
  const cast = (w: World, p: Player, kind: SpellKind) => against(w, w.players.find(q => q !== p)!, () => release(w, p.aim, held(kind), p));
  const go = (w: World, seconds: number) => { const all: GameEvent[] = []; for (let t = 0; t < seconds; t += 0.05) all.push(...stepTeam(w, 0.05, new Map(), () => 0.5)); return all; };
  test('an ancestor goes for the rival, and never for her', () => {
    const { w, p, q } = pair();
    cast(w, p, 'ancestor');
    go(w, 5);
    expect(missing(q)).toBeGreaterThan(0);
    expect(missing(p)).toBe(0);
  });
  test('Grave whisper throws off a chant at once', () => {
    const { w, p, q } = pair();
    cast(w, p, 'whisper');
    expect(q.castPause).toBeGreaterThan(0);
    expect(w.events).toContainEqual(expect.objectContaining({ type: 'jolted', who: 2 }));
  });
  test('Bone wall stops a shot from the other side, and answers it', () => {
    const { w, p, q } = pair();
    cast(w, p, 'bonewall');
    cast(w, q, 'fire');
    go(w, 1.5);
    expect(missing(p)).toBe(0);
    expect(missing(q)).toBeGreaterThan(0);
  });
  test('Kinship softens a rival’s hit, and not the ring of fire', () => {
    const { w, p, q } = pair();
    cast(w, q, 'ancestor');
    ache(w, q, 6);
    expect(w.effects).toHaveLength(1);
    cast(w, p, 'storm');
    go(w, 0.5);
    expect(w.effects.filter(e => e.kind === 'ancestor')).toHaveLength(0);
  });
  test('a rival who leaves is no trouble', () => {
    const { w, p } = pair();
    cast(w, p, 'ancestor');
    cast(w, p, 'procession');
    w.players = [p];
    expect(() => go(w, 9)).not.toThrow();
  });
});
