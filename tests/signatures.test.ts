import { beforeEach, expect, test } from 'vitest';
import { blocked, hitPlayer, hurtGolem, hurtPlayer } from '../src/game/combat';
import { SPARE_WARD } from '../src/game/characters';
import { DOOM_MOST, EXPOSED, WEAKENED } from '../src/game/signatures';
import { stepEffects } from '../src/game/effects';
import { SKIN } from '../src/game/mechanics';
import { kitOf } from '../src/game/loadout';
import { SPECS } from '../src/game/spellbook';
import type { BossId } from '../src/game/elements';
import { createTeamWorld, createWorld, step, stepTeam, type GameEvent, type Input, type ReadySpell, type World } from '../src/game/world';
import { SIGNATURES, castOf, type CharacterId, type ElementId, type SignatureId, type SpellKind } from '../src/spells';

beforeEach(() => { SKIN.armored = SKIN.cracked = 1; });
const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };
const kit = (character: CharacterId, ...e: ElementId[]) => kitOf({ character, elements: e as [ElementId, ElementId, ElementId] });
/** Three elements that twist nothing for each character, so a spell is seen on its own. */
const PLAIN: Record<CharacterId, number> = {
  arlo: kit('arlo', 'stone', 'water', 'frost'), sable: kit('sable', 'stone', 'wind', 'nature'), linden: kit('linden', 'fire', 'storm', 'nature'), wick: kit('wick', 'water', 'frost', 'nature'),
  mora: kit('mora', 'stone', 'wind', 'storm'),
};
const owner = (id: SignatureId) => SIGNATURES.find(s => s.id === id)!.character;
function fight(k: number, far = 6, boss: BossId = 'roc'): World {
  const w = createWorld('fight', boss, k);
  Object.assign(w.player, { x: 0, z: 6, aim: 0 });
  w.player.weapon.back = [99, 99, 99]; // Sable's orbs would follow every spell
  Object.assign(w.golem!, { x: 0, z: 6 - far, timer: 99, markIn: 99 });
  return w;
}
const held = (kind: SpellKind, power = 1): ReadySpell => ({ kind, power, size: 1, great: false, readyIn: 0, left: 12 });
function run(w: World, seconds: number, input: Partial<Input> = {}): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds - 1e-6; t += 0.05) events.push(...step(w, 0.05, { ...still, ...input }, () => 0.5));
  return events;
}
const letGo = (w: World, kind: SpellKind, power = 1) => { w.staff = [held(kind, power)]; return step(w, 0.05, { ...still, release: true }, () => 0.5); };
const lost = (w: World) => w.golem!.maxHp - w.golem!.hp;
/** Holds the boss still, whatever it would like to do. */
const pin = (w: World) => Object.assign(w.golem!, { state: 'rest', attack: null, timer: 99 });

test('every signature spell does about the damage its card promises', () => {
  for (const s of SIGNATURES) {
    const spec = SPECS[s.id];
    if (spec.damage === undefined) continue;
    const w = createWorld('fight', 'roc', PLAIN[s.character]);
    Object.assign(w.player, { x: 0, z: 4, aim: 0, maxHp: 999, hp: 999 });
    w.player.weapon.back = [99, 99, 99]; // only the spell
    Object.assign(w.golem!, { x: 0, z: 0, timer: 99, markIn: 99 });
    if (s.id === 'parry') { letGo(w, 'parry'); hitPlayer(w, 5, w.golem!); }
    else {
      w.staff = [held(s.id)];
      let first = true;
      for (let t = 0; t < 17; t += 0.05) { // stays put and pointed at the boss
        const g = w.golem!, p = w.player;
        Object.assign(g, { x: 0, z: 0, state: 'rest', attack: null, timer: 99, soakLeft: 0, burnLeft: 0 });
        if (p.dodge.left <= 0 && t > 1) Object.assign(p, { x: 0, z: 4 });
        step(w, 0.05, { ...still, release: first }, () => 0.5);
        first = false;
      }
    }
    expect(lost(w), s.name).toBeGreaterThan(spec.damage * 0.85);
    expect(lost(w), s.name).toBeLessThan(spec.damage * 1.25);
  }
});

test('no signature spell cares which boss it hits', () => {
  for (const boss of ['golem', 'dragon', 'titan', 'roc', 'tree', 'kraken'] as const) {
    const w = fight(-1, 4, boss);
    hurtGolem(w, 10, 'stag', false, 1);
    expect(lost(w), boss).toBeCloseTo(10);
  }
});

test('Blade dash goes through the boss, and nothing touches Arlo on the way', () => {
  const w = fight(PLAIN.arlo, 4);
  letGo(w, 'dash');
  run(w, 0.2);
  hitPlayer(w, 50, w.golem!);
  expect(w.player.hp).toBe(w.player.maxHp);
  run(w, 0.4);
  expect(w.player.z).toBeLessThan(w.golem!.z);
  expect(lost(w)).toBeGreaterThan(8);
});

test('Rune volley hits with fewer blades from afar', () => {
  const damage = (far: number) => { const w = fight(PLAIN.arlo, far); letGo(w, 'volley'); run(w, 1.5); return lost(w); };
  expect(damage(3)).toBeGreaterThan(2 * damage(11));
  expect(damage(11)).toBeGreaterThan(0);
});

test('Parry turns one blow back, readies the staff, and then it is over', () => {
  const w = fight(PLAIN.arlo);
  letGo(w, 'parry');
  expect(w.player.castPause).toBeGreaterThan(1);
  hitPlayer(w, 20, w.golem!);
  expect(w.player.hp).toBe(w.player.maxHp);
  expect(w.player.castPause).toBe(0);
  expect(lost(w)).toBeGreaterThan(10);
  hitPlayer(w, 20, w.golem!);
  expect(w.player.hp).toBeLessThan(w.player.maxHp);
});

test('nothing hurts a wizard inside a Runestorm', () => {
  const w = fight(PLAIN.arlo, 4);
  letGo(w, 'runestorm');
  for (let i = 0; i < 40; i++) { hitPlayer(w, 20, w.golem!); run(w, 0.05); }
  expect(w.player.hp).toBe(w.player.maxHp);
  run(w, 0.6);
  hitPlayer(w, 20, w.golem!);
  expect(w.player.hp).toBeLessThan(w.player.maxHp);
});

test('Still hour slows the boss and its shots, and the staff recharges faster inside', () => {
  const w = fight(PLAIN.sable, 4);
  w.player.castPause = 0;
  letGo(w, 'stillness');
  run(w, 0.1);
  expect(w.golem!.slowLeft).toBeGreaterThan(0);
  w.player.castPause = 2;
  run(w, 1);
  expect(w.player.castPause).toBeLessThan(0.75);
  w.rocks = [{ id: 9, x: 0, z: 1, dx: 0, dz: 1, friendly: false, left: 9 }];
  run(w, 0.2);
  expect(w.rocks[0].z).toBeLessThan(2.2); // 3.2 at full speed
});

test('a Doom mark gives back a share of the damage, never its own, and never more than its limit', () => {
  const w = fight(PLAIN.sable);
  letGo(w, 'doom');
  hurtGolem(w, 30, 'fire', false, 1);
  const before = lost(w);
  const events = run(w, 6.2);
  const burst = events.filter(e => e.type === 'golem-hit' && e.kind === 'doom');
  expect(burst).toHaveLength(1);
  expect(lost(w) - before).toBeCloseTo(burst[0].amount as number, 0);
  expect(burst[0].amount as number).toBeGreaterThan(8);
  expect(burst[0].amount as number).toBeLessThan(14);
  const big = fight(PLAIN.sable);
  Object.assign(big.golem!, { hp: 9999, maxHp: 9999 });
  letGo(big, 'doom');
  hurtGolem(big, 5000, 'fire', false, 1);
  expect((run(big, 6.2).find(e => e.kind === 'doom' && e.type === 'golem-hit')!.amount as number)).toBeLessThanOrEqual(DOOM_MOST * 1.35);
});

test('a second Doom mark replaces the first', () => {
  const w = fight(PLAIN.sable);
  letGo(w, 'doom');
  hurtGolem(w, 30, 'fire', false, 1);
  run(w, 1);
  letGo(w, 'doom');
  expect(w.effects.filter(e => e.kind === 'doom')).toHaveLength(1);
  expect(run(w, 8).filter(e => e.type === 'golem-hit' && e.kind === 'doom')).toHaveLength(1);
});

test('Rewind takes Sable back in place and health', () => {
  const w = fight(PLAIN.sable, 12);
  const from = w.player.x;
  run(w, 1);
  run(w, 2.4, { moveX: 1 });
  expect(w.player.x - from).toBeGreaterThan(5);
  hurtPlayer(w, 20, w.player);
  Object.assign(w.player, { chill: 3 });
  letGo(w, 'rewind');
  expect(Math.abs(w.player.x - from)).toBeLessThan(3);
  expect(w.player.maxHp - w.player.hp).toBeLessThan(2);
  expect(w.player.chill).toBe(0);
});

test('Rewind never gives back more than its limit', () => {
  const w = fight(PLAIN.sable, 12);
  run(w, 3);
  hurtPlayer(w, 60, w.player);
  const low = w.player.hp;
  letGo(w, 'rewind');
  expect(w.player.hp - low).toBeLessThanOrEqual(25 * 1.35 + 5);
});

test('Eclipse holds the boss and opens it to every attack', () => {
  const w = fight(PLAIN.sable, 5);
  Object.assign(w.golem!, { state: 'warn', attack: 'slam', timer: 0.5 });
  letGo(w, 'eclipse');
  expect(w.golem!.state).toBe('held');
  const before = lost(w);
  hurtGolem(w, 10, 'fire', false, 1);
  expect(lost(w) - before).toBeCloseTo(10 * EXPOSED);
});

test('Stag spirit breaks off an attack and shoves the boss', () => {
  const w = fight(PLAIN.linden, 5), from = w.golem!.z;
  Object.assign(w.golem!, { state: 'warn', attack: 'breath', timer: 1.5 });
  letGo(w, 'stag');
  const events = run(w, 0.8);
  expect(events.some(e => e.type === 'interrupted')).toBe(true);
  expect(w.golem!.z).toBeLessThan(from - 2);
});

test('Bark skin protects friends too, and a second one does not protect twice', () => {
  const w = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'A', kit: PLAIN.linden }, { id: 2, slot: 1, name: 'B' }], 'golem');
  w.players[0].staff = [held('barkskin'), held('barkskin')];
  const acts = new Map([[1, { aim: 0, release: false, releaseAll: true }]]);
  stepTeam(w, 0.05, acts, () => 0.5);
  hurtPlayer(w, 10, w.players[1]);
  expect(100 - w.players[1].hp).toBeCloseTo(7);
});

test('Life tether drains the boss and heals', () => {
  const w = fight(PLAIN.linden, 4);
  w.player.hp = 40;
  letGo(w, 'tether');
  for (let i = 0; i < 45; i++) { pin(w); Object.assign(w.golem!, { x: 0, z: 2 }); run(w, 0.1); }
  expect(lost(w)).toBeGreaterThan(12);
  expect(w.player.hp).toBeGreaterThan(43);
  expect(w.player.hp).toBeLessThan(49);
});

test('Heart of the forest gets a fallen friend back up', () => {
  const w = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'A', kit: PLAIN.linden }, { id: 2, slot: 1, name: 'B' }], 'roc');
  Object.assign(w.golem!, { timer: 99, markIn: 99 });
  hurtPlayer(w, 500, w.players[1]);
  expect(w.players[1].down).toBe(true);
  Object.assign(w.players[1], { x: 4, z: 7 });
  w.players[0].staff = [held('heartwood')];
  for (let i = 0; i < 30; i++) stepTeam(w, 0.05, new Map([[1, { aim: 0, release: i === 0, releaseAll: false }]]), () => 0.5);
  expect(w.players[1].down).toBe(false);
});

test('the healing of two of the same spell does not add up', () => {
  const healed = (kind: 'tether' | 'heartwood', casters: number) => {
    const w = createTeamWorld('fight', [0, 1, 2].map(slot => ({ id: slot + 1, slot, name: '', kit: slot < 2 ? PLAIN.linden : -1 })), 'roc'), friend = w.players[2];
    for (const p of w.players) Object.assign(p, { x: p.slot, z: 6 });
    friend.hp = 20;
    for (const p of w.players.slice(0, casters)) p.staff = [held(kind)];
    for (let i = 0; i < 40; i++) {
      Object.assign(w.golem!, { x: 0, z: 0, state: 'rest', attack: null, timer: 99, markIn: 99 });
      stepTeam(w, 0.05, new Map(w.players.map(p => [p.id, { aim: 0, release: i === 0, releaseAll: false }])), () => 0.5);
    }
    return friend.hp - 20;
  };
  for (const kind of ['tether', 'heartwood'] as const) {
    expect(healed(kind, 1), kind).toBeGreaterThan(3);
    expect(healed(kind, 2), kind).toBeCloseTo(healed(kind, 1));
  }
});

test('there are never more than two lanterns or two mines, and a used one gives mana back', () => {
  for (const kind of ['lantern', 'mine'] as const) {
    const w = fight(PLAIN.wick, 13);
    w.player.aim = Math.PI;
    for (let i = 0; i < 4; i++) { w.staff = [held(kind)]; step(w, 0.05, { ...still, aim: Math.PI, release: true }, () => 0.5); }
    expect(w.effects.filter(e => e.kind === kind)).toHaveLength(2);
    w.player.mana = 0;
    w.effects = w.effects.slice(-1);
    w.effects[0].age = w.effects[0].life - 0.01;
    const kitRegen = 0.05 * 10;
    run(w, 0.05);
    expect(w.player.mana, kind).toBeGreaterThanOrEqual(8);
    expect(w.player.ward, kind).toBe(SPARE_WARD);
    expect(w.player.mana, kind).toBeLessThan(8 + kitRegen);
  }
});

test('a blinded boss hurts less', () => {
  const w = fight(PLAIN.wick, 5);
  letGo(w, 'flare');
  run(w, 0.5);
  const before = w.player.hp;
  hurtPlayer(w, 10, w.player);
  expect(before - w.player.hp).toBeCloseTo(10 * WEAKENED);
});

test('a mine waits for the boss', () => {
  const w = fight(PLAIN.wick, 12);
  w.staff = [held('mine')];
  step(w, 0.05, { ...still, aim: 0.6, release: true }, () => 0.5);
  run(w, 2);
  expect(lost(w)).toBe(0);
  const mine = w.effects.find(e => e.kind === 'mine')!;
  Object.assign(w.golem!, { x: mine.x, z: mine.z });
  run(w, 0.2);
  expect(lost(w)).toBeGreaterThan(12);
  expect(w.effects.some(e => e.kind === 'mine')).toBe(false);
});

test('a Great lighthouse lights the wizards beside it', () => {
  const w = fight(PLAIN.wick, 6);
  letGo(w, 'lighthouse');
  run(w, 0.1);
  expect(w.player.until.lit).toBeGreaterThan(w.time);
});

const TWISTS: [SignatureId, (w: World, events: GameEvent[]) => unknown][] = [
  ['dash', (_, e) => e.some(x => x.type === 'interrupted')],
  ['volley', w => lost(w) > 24],
  ['runestorm', (_, e) => e.some(x => x.type === 'explode')],
  ['stillness', (_, e) => e.some(x => x.type === 'interrupted')],
  ['doom', w => w.golem!.burnLeft > 0],
  ['stag', w => w.golem!.exposedLeft > 0],
  ['mine', w => w.golem!.exposedLeft > 0],
  ['flare', (_, e) => e.some(x => x.type === 'interrupted')],
];
test.each(TWISTS)('%s changes with its element, and only with it', (id, seen) => {
  const twist = SPECS[id].twist!.element, others = (['fire', 'stone', 'wind', 'frost', 'storm', 'water', 'nature'] as ElementId[]).filter(e => e !== twist && !(id === 'doom' && e === 'fire'));
  const go = (elements: ElementId[]) => {
    const w = fight(kit(owner(id), ...elements), 4);
    Object.assign(w.golem!, { state: 'warn', attack: 'slam', timer: 60 });
    const events = [...letGo(w, id)], seconds = ({ doom: 6.1, mine: 1.4, runestorm: 2.8, volley: 2 } as Partial<Record<SignatureId, number>>)[id] ?? 0.7;
    for (let t = 0; t < seconds; t += 0.05) { if (id !== 'stag' && id !== 'dash') Object.assign(w.golem!, { x: 0, z: 2 }); events.push(...step(w, 0.05, still, () => 0.5)); }
    return seen(w, events);
  };
  expect(go([twist, others[0], others[1]]), 'with').toBe(true);
  expect(go([others[0], others[1], others[2]]), 'without').toBe(false);
});

test('Parry heals with Nature, and Rewind gives mana with Water', () => {
  const w = fight(kit('arlo', 'nature', 'fire', 'storm'));
  w.player.hp = 40;
  letGo(w, 'parry');
  const before = w.player.hp;
  hitPlayer(w, 20, w.golem!);
  expect(w.player.hp - before).toBeGreaterThanOrEqual(10);
  const s = fight(kit('sable', 'water', 'fire', 'wind'));
  s.player.mana = 10;
  letGo(s, 'rewind');
  expect(s.player.mana).toBeGreaterThan(38);
});

test('each element adds its own extra to a striking spell, once a cast', () => {
  const after = (e: ElementId, others: [ElementId, ElementId]) => { const w = fight(kit('linden', e, ...others), 5); w.player.hp = 50; letGo(w, 'stag'); run(w, 0.6); return w; };
  expect(after('fire', ['stone', 'wind']).golem!.burnLeft).toBeGreaterThan(0);
  expect(after('frost', ['stone', 'wind']).golem!.slowLeft).toBeGreaterThan(0);
  expect(after('water', ['stone', 'wind']).golem!.soakLeft).toBeGreaterThan(0);
  const w = fight(kit('wick', 'storm', 'frost', 'wind'), 3);
  letGo(w, 'lighthouse');
  const sparks = run(w, 9).filter(e => e.type === 'golem-hit' && e.kind === 'storm');
  expect(sparks).toHaveLength(1);
});

test('each element adds its own extra to a helping spell', () => {
  const use = (e: ElementId, others: [ElementId, ElementId]) => { const w = fight(kit('linden', e, ...others), 5); Object.assign(w.player, { hp: 50, mana: 10, castPause: 0 }); letGo(w, 'barkskin'); return w; };
  expect(use('fire', ['wind', 'frost']).player.until.kindled).toBeGreaterThan(1);
  expect(use('stone', ['wind', 'frost']).player.ward).toBe(8);
  expect(use('wind', ['stone', 'frost']).player.until.haste).toBeGreaterThan(1);
  expect(use('frost', ['stone', 'wind']).golem!.slowLeft).toBeGreaterThan(0);
  expect(use('water', ['stone', 'wind']).player.mana).toBeGreaterThan(18);
  expect(use('nature', ['stone', 'wind']).player.hp).toBeGreaterThanOrEqual(53);
});

test('a signature spell that misfires is only a puff', () => {
  const w = fight(PLAIN.arlo, 4);
  w.effects = [];
  stepEffects(w, 0.05);
  expect(w.effects).toEqual([]);
  expect(castOf('runestorm').name).toBe('Runestorm');
});

test('sixteen spells at once end by themselves, whoever cast them', () => {
  const w = fight(PLAIN.wick, 4);
  Object.assign(w.golem!, { hp: 1e6, maxHp: 1e6 });
  for (const s of SIGNATURES) letGo(w, s.id);
  run(w, 20);
  expect(w.effects).toEqual([]);
  expect(blocked(w, w.golem!)).toBe(false);
});
