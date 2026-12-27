import { angleTo, distance } from '../../src/game/combat';
import { multiplier } from '../../src/game/elements';
import type { Golem } from '../../src/game/golem';
import { loadout, type Loadout } from '../../src/game/loadout';
import { SPECS } from '../../src/game/spellbook';
import { cast, refusal, type Input, type Player, type World } from '../../src/game/world';
import { SPELLS, elementsOf, isSignature, isSpell, spellOf, type CastId } from '../../src/spells';

/** How well someone plays: how accurately they cast, how often, and how many of the blows they see coming. */
export interface Skill { quality: number; every: number; dodge: number; /** The share of the time between spells in which they remember their weapon. */ strikes: number; /** Holds two spells and merges them when they mix. */ merges?: boolean; /** Added to what these spells are thought to be worth, to try one out: 99 for whenever it is ready, and -99 for never. */ bias?: Partial<Record<CastId, number>> }
/** Someone who chants, someone new to it, and someone who draws fast and seldom gets hit. */
export const MIDDLING: Skill = { quality: 0.8, every: 4.5, dodge: 0.6, strikes: 0.6 };
export const SKILLS: Record<string, Skill> = { middling: MIDDLING, new: { quality: 0.7, every: 5.5, dodge: 0.35, strikes: 0.35 }, quick: { quality: 0.88, every: 2.7, dodge: 0.75, strikes: 0.8 }, merging: { ...MIDDLING, merges: true } };

export const seeded = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** How close to be for a spell that doesn't reach far. The rest are cast from 6 to 8 steps away. */
const CLOSE: Partial<Record<CastId, number>> = { quake: 6, runestorm: 6, dash: 6, volley: 5, wind: 7, frost: 8, tether: 8, jet: 8, heartwood: 5.5, mine: 7 };

/** Someone who plays sensibly: picks the spell that is worth most now, keeps their distance, and sometimes sees a blow coming. */
export class Bot {
  casts: Partial<Record<CastId, number>> = {};
  private next = 2;
  private seen = false;
  private step = false;
  private heldSince = 0;
  /** Whether they are attacking with their weapon, and when they think about it again. */
  private strikes = false;
  private thinks = 0;

  constructor(private readonly skill: Skill, private readonly random: () => number) {}

  /** Tells the bot what happened, so it can react to it, or fail to. */
  hear(events: { type: string }[]): void {
    for (const e of events) {
      if (e.type === 'warn') this.seen = this.random() < this.skill.dodge;
      if (e.type === 'marked') this.step = this.random() < this.skill.dodge;
    }
  }

  play(w: World, p: Player): Input {
    const g = w.golem!, far = distance(p, g), aim = angleTo(p, g), who = loadout(p.kit)?.character.id, held = p.staff[0], { skill } = this;
    const threat = g.state === 'warn' || g.state === 'attack' || w.rocks.some(k => !k.friendly);
    const inward = p.x * Math.cos(aim) + p.z * Math.sin(aim) > 0 ? -1 : 1, striking = this.strikes && !held;
    if (w.time >= this.thinks) { this.strikes = who !== undefined && this.random() < this.skill.strikes; this.thinks = w.time + 1.5; }
    const want = held && isIn(CLOSE, held.kind) ? CLOSE[held.kind as CastId]! : striking && who === 'linden' && !(threat && this.seen) ? 4 : striking && who === 'mora' ? 6.5 : 8;
    const lands = (['slam', 'breath', 'roots', 'breach'].includes(g.attack!) && g.state === 'warn' && g.timer < 0.12) || (g.attack === 'charge' && g.state === 'attack' && far < 4.5) || w.rocks.some(k => !k.friendly && distance(k, p) < 2.5);
    const guarded = w.effects.some(e => e.by === p.id && (e.kind === 'parry' || e.kind === 'runestorm')); // a dodge would only waste it
    const bolt = g.marks.some(m => m.t < 0.12 && m.t > 0 && distance(m, p) < 2.4);
    const input: Input = { aim, moveX: inward * (threat && this.seen ? 1 : 0.4), moveZ: far > want ? 1 : far < want - 2 ? -1 : 0, dodge: !guarded && ((this.seen && lands) || (this.step && bolt)), release: false, releaseAll: false, strike: striking, chanting: w.time > this.next - 2, drawing: false };
    const sap = [...g.saplings].sort((a, b) => distance(a, p) - distance(b, p))[0], fallen = w.players.find(q => q.down && q !== p);
    const go = fallen && !(threat && this.seen) ? fallen : sap && !threat ? sap : null;
    if (go && distance(p, go) > 0.8) { const way = angleTo(p, go) - aim; input.moveX = Math.sin(way); input.moveZ = Math.cos(way); }

    if (w.time >= this.next && p.castPause <= 0 && p.frozen <= 0 && p.staff.length < 2) {
      const spell = this.choose(w, p, g);
      if (spell) {
        this.next = w.time + skill.every;
        this.casts[spell] = (this.casts[spell] ?? 0) + 1;
        cast(w, { kind: 'judged', spell, quality: skill.quality, mix: null, great: false, hits: [], swapped: [] }, this.random, p);
        this.heldSince = w.time;
      }
    }
    if (held) {
      const reaches = far < (isIn(CLOSE, held.kind) ? want + 0.7 : 13), full = p.staff.length > 1;
      const patient = who === 'sable' ? skill.every - 2.7 : 0; // a held spell grows, and there is time for it before the next one
      let now = reaches && w.time - this.heldSince >= patient;
      if (held.kind === 'parry') now = (g.state === 'warn' && g.timer < 1) || w.rocks.some(k => !k.friendly && distance(k, p) < 7) || held.left < 4; // kept for a blow
      if (held.kind === 'bonewall') now = (g.state === 'warn' && (g.attack === 'throw' || g.attack === 'breath')) || w.rocks.some(k => !k.friendly && distance(k, p) < 8) || held.left < 4; // the things it stops
      if (held.kind === 'dash') now = (now && !threat) || lands; // through the boss, or out of the way
      if (skill.merges) now = now && (full || !isSpell(held.kind) || held.left < 4);
      if (now && who === 'arlo' && p.dodgeWait <= 0 && p.until.momentum <= w.time && !threat) { input.dodge = true; now = false; } // a dodge first makes it stronger
      if (now && skill.merges && full) input.releaseAll = true; else input.release = now;
    }
    return input;
  }

  private choose(w: World, p: Player, g: Golem): CastId | null {
    const l = loadout(p.kit) ?? PLAIN, first = p.staff[0]?.kind;
    let best: CastId | null = null, most = -Infinity;
    for (const { id } of l.spells) {
      if (refusal(w, p, id) || first === id) continue;
      let v = this.worth(w, p, g, id);
      if (this.skill.merges && first && isSpell(first)) { if (!isSpell(id) || spellOf(id).element === spellOf(first).element) continue; v += 6; }
      if (v > most) { most = v; best = id; }
    }
    return best;
  }

  /** What a spell is worth now, counted in damage. */
  private worth(w: World, p: Player, g: Golem, id: CastId): number {
    const l = loadout(p.kit) ?? PLAIN, missing = p.maxHp - p.hp, low = p.hp < p.maxHp * 0.45, far = distance(p, g);
    const mends = (n: number) => Math.min(n, missing) * (low ? 2 : 1), guards = low ? 2 : 1, on = (kind: string) => w.effects.some(e => e.kind === kind && e.by === p.id);
    const hurts = (SPECS[id].damage ?? 0) * l.power[id]! * multiplier(g.boss, id), made = elementsOf(id)[0];
    let v = hurts - l.cost[id]! * 0.12 + (this.skill.bias?.[id] ?? 0);
    if (isSignature(id)) v += (l.has.fire ? (g.soakLeft > 0 ? 0 : 3) : 0) + (l.has.storm ? 2 : 0) + (l.has.nature ? 1.5 : 0) + (l.has.frost ? 1.5 : 0) + (l.has.water ? 1 : 0) + (l.twisted.has(id) ? 3 : 0); // what the elements add to it
    switch (id) {
      case 'frost': case 'nature': v += 4; break;
      case 'storm': case 'orb': v += g.soakLeft > 1 ? 6 : 0; break;
      case 'icelance': v += g.slowLeft > 1 ? hurts * 0.9 : 0; break;
      case 'water': v += l.has.storm ? 4 : 1; break;
      case 'overcharge': v += on(id) ? -9 : 12; break;
      case 'tailwind': v += on(id) ? -9 : 3; break;
      case 'snowman': v += on(id) ? -9 : 9 * guards; break;
      case 'bubble': v += on(id) ? -9 : 9 * guards; break;
      case 'stone': v += on(id) ? -9 : 6 * guards; break;
      case 'phoenix': v += on(id) ? -9 : low ? 28 : 3; break;
      case 'bloom': v += mends(15); break;
      case 'quake': v -= far > 10 ? 4 : 0; break;
      case 'dash': v += 3 * guards; break;
      case 'parry': v += on(id) ? -9 : 3 * guards; break;
      case 'stillness': v += 18; break;
      case 'doom': v += on(id) ? -20 : 12; break;
      case 'rewind': v += mends(Math.max(0, Math.min(25, (p.trail[0]?.hp ?? 0) - p.hp))) * 1.3; break;
      case 'eclipse': v += 14; break;
      case 'stag': v += 4; break;
      case 'barkskin': v += on(id) ? -9 : 10 * guards; break;
      case 'tether': v += mends(5); break;
      case 'heartwood': v += mends(21) + (w.players.some(q => q.down) ? 40 : 0); break;
      case 'lantern': v -= w.effects.filter(e => e.kind === id && e.by === p.id).length > 1 ? 14 : 0; break;
      case 'flare': v += 8 * guards; break;
      case 'mine': v -= w.effects.filter(e => e.kind === id && e.by === p.id).length > 1 ? 14 : 0; break;
      case 'lighthouse': v += 8; break;
      case 'ancestor': v += w.effects.filter(e => e.kind === id && e.by === p.id).length > 1 ? -14 : 5 * guards; break;
      case 'bonewall': v += on(id) ? -9 : 7 * guards; break;
      case 'whisper': v += on(id) ? -20 : 8; break;
      case 'procession': v += 8 * guards; break;
    }
    if (l !== PLAIN && made && w.time >= p.chainRests && !(w.time <= p.chainUntil && p.chain.includes(made))) v += 3;
    if (!isSignature(id) && !made) v = -99;
    return v;
  }
}

/** The wizard from before there were characters: every element spell, and no mana. */
const PLAIN = {
  spells: SPELLS, power: Object.fromEntries(SPELLS.map(s => [s.id, 1])), cost: Object.fromEntries(SPELLS.map(s => [s.id, 0])),
  has: { fire: false, stone: false, wind: false, frost: false, storm: true, water: false, nature: false }, twisted: new Set(),
} as unknown as Loadout;
const isIn = (o: object, k: string): boolean => k in o;
