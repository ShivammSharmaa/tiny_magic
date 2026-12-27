import type { Effect } from '../game/effects';
import { BREACH_RADIUS, GOLEM_BODY, breathOf, slamRadius } from '../game/golem';
import type { BossId } from '../game/elements';
import { WALL_WIDTH } from '../game/effects';
import type { GameEvent, World } from '../game/world';
import type { SpellKind } from '../spells';
import type { Blast, Push, Swirl } from './tumble';

/** Something that is left on the ground. Each amount runs from 0 to 1. */
export interface Stamp { x: number; z: number; r: number; angle: number; press: number; scorch: number; frost: number; /** How much it still smoulders. */ heat: number; shape: 'soft' | 'rough' | 'foot' }
/** All that loose things and the ground feel in one frame. */
export interface Felt { pushes: Push[]; blasts: Blast[]; swirls: Swirl[]; stamps: Stamp[] }

type Mark = Pick<Stamp, 'press' | 'scorch' | 'frost' | 'heat'>;
const mark = (press: number, scorch = 0, frost = 0, heat = 0): Mark => ({ press, scorch, frost, heat });
const BURN = mark(0.5, 0.95, 0, 1), SINGE = mark(0, 0.35, 0, 0.7), ZAP = mark(0, 0.7, 0, 1), ICE = mark(0.2, 0, 1), RIME = mark(0, 0, 0.35), DENT = mark(1);

/**
 * What a spell does to things: how far it reaches, how hard it throws and how much of that goes up. `half` makes it go
 * only the way it was cast, and `wall` across that. `spin`, `pull` and `rise` are for winds that last.
 */
interface Act { r: number; power?: number; lift?: number; half?: number; wall?: boolean; spin?: number; pull?: number; rise?: number; mark?: Mark; /** It pushes like a solid thing as it moves. */ solid?: boolean; /** It rolls forward this fast. */ rolls?: number }
/** `start` is when it is cast, `boom` each time it goes off, and `live` all the time it lasts. */
interface Touch { start?: Act; boom?: Act; live?: Act }
const TOUCH: Record<SpellKind, Touch> = {
  fire: { boom: { r: 3.4, power: 8, lift: 0.8, mark: BURN } }, wisps: {}, phoenix: { boom: { r: 4, power: 7, lift: 0.8, mark: BURN } },
  stone: { start: { r: 2.4, power: 3, lift: 0.5, mark: DENT } }, boulder: { live: { r: 0.9, solid: true, mark: DENT }, boom: { r: 3.4, power: 8, lift: 0.9, mark: DENT } }, quake: { start: { r: 7, power: 6, lift: 1.4, mark: DENT } },
  wind: { start: { r: 9, power: 10, lift: 0.45, half: 0.9 } }, tailwind: { start: { r: 2.6, power: 3, lift: 0.4 } }, windblade: { live: { r: 1.6, spin: 7, pull: 0, rise: 1.5 } },
  frost: { start: { r: 8, power: 4, lift: 0.4, half: 0.45, mark: ICE } }, icelance: { boom: { r: 2.4, power: 5, lift: 0.6, mark: ICE } }, snowman: { start: { r: 1.7, mark: ICE }, boom: { r: 3.4, power: 6, lift: 0.7, mark: ICE } },
  storm: { start: { r: 13, power: 4, lift: 0.6, half: 0.14, mark: ZAP } }, orb: { live: { r: 0.8, mark: SINGE } }, overcharge: { start: { r: 2.2, power: 3, lift: 0.3 } },
  water: { live: { r: 3.2, solid: true, rolls: 24 } }, bubble: { start: { r: 2.2, power: 2.5, lift: 0.4 } }, jet: { live: { r: 10, power: 9, lift: 0.15, half: 0.2 } },
  nature: { start: { r: 2.8, power: 5, lift: 1, mark: DENT } }, bloom: { start: { r: 3.5, power: 1.5, lift: 0.5 } }, sprout: { start: { r: 1.2, power: 2, lift: 0.6, mark: DENT } },
  steam: { start: { r: 5, power: 3, lift: 0.2 } }, lavawall: { start: { r: 1.5, power: 5, lift: 1, wall: true, mark: BURN } }, icewall: { start: { r: 1.5, power: 4, lift: 0.8, wall: true, mark: ICE } }, thornwall: { start: { r: 1.5, power: 4, lift: 0.8, wall: true, mark: DENT } },
  firewhirl: { live: { r: 3, spin: 7, pull: 2, rise: 3.5, mark: BURN } }, blast: { start: { r: 6.5, power: 12, lift: 0.8, mark: BURN } },
  blizzard: { live: { r: 6, spin: 3, pull: 0, rise: 0.4, mark: RIME } }, hail: { boom: { r: 2.6, power: 3, lift: 0.8, mark: ICE } }, sandstorm: { start: { r: 9.5, power: 9, lift: 0.4, half: 1.1 } },
  rocks: { boom: { r: 4, power: 9, lift: 1.1, mark: DENT } }, tornado: { live: { r: 7, spin: 9, pull: 4, rise: 6, mark: mark(0.25) } },
  geyser: { boom: { r: 3.6, power: 8, lift: 1.5, mark: DENT } }, glacier: { boom: { r: 4.6, power: 6, lift: 0.9, mark: ICE } }, mudpit: { start: { r: 4, mark: DENT } }, waterspout: { live: { r: 2.8, spin: 8, pull: 2, rise: 4 } },
  thunderstorm: { boom: { r: 2.4, power: 5, lift: 0.8, mark: ZAP } }, wildfire: { live: { r: 3.4, mark: BURN } }, petalstorm: { live: { r: 4.5, spin: 5, pull: 0, rise: 1.5 } }, winterrose: { boom: { r: 4, power: 6, lift: 0.8, mark: ICE } }, stormbees: {}, raingarden: {},
  dash: { live: { r: 0.7, solid: true } }, volley: {}, parry: {}, runestorm: { live: { r: 4.5, spin: 6, pull: 0, rise: 1 } },
  stillness: { start: { r: 4.5, power: 1.2, lift: 0.4 } }, doom: { boom: { r: 3.6, power: 9, lift: 1, mark: ZAP } }, rewind: { start: { r: 2.2, power: 3, lift: 0.4 } }, eclipse: { live: { r: 6, spin: 3, pull: 3, rise: 1.5 }, boom: { r: 3, power: 6, lift: 0.8, mark: ZAP } },
  stag: { live: { r: 1.2, solid: true, mark: DENT } }, barkskin: { start: { r: 2, power: 2.5, lift: 0.5, mark: DENT } }, tether: {}, heartwood: { start: { r: 6, power: 4, lift: 0.8, mark: DENT } },
  lantern: { start: { r: 1.2, power: 2, lift: 0.3 } }, flare: { boom: { r: 3.4, power: 6, lift: 0.6 } }, mine: { boom: { r: 3.6, power: 10, lift: 1, mark: BURN } }, lighthouse: { start: { r: 2.4, power: 4, lift: 0.5, mark: DENT } },
  ancestor: { start: { r: 1.6, power: 1.5, lift: 0.4 } }, bonewall: { start: { r: 1.5, power: 4, lift: 0.8, wall: true, mark: DENT } }, whisper: { start: { r: 2.4, power: 2, lift: 0.3 } }, procession: { start: { r: 2.6, power: 2, lift: 0.4 } },
};
/** What the breath of each boss leaves behind. */
const BREATHS: Partial<Record<BossId, Mark>> = { dragon: BURN, titan: ICE, roc: ZAP };

/** Steps between footprints, for a wizard and for a boss. */
const STRIDE = 0.62, BIG_STRIDE = 1.5, FOOT = 0.13;
/** Faster than this is a jump from one place to another, not a movement. */
const LEAP = 40;
/** About how fast the shots of weapons fly. */
const SHOT = 9;
/** Seconds between the marks of a spell that lasts. */
const DRIPS = 0.12;

interface Walker { x: number; z: number; vx: number; vz: number; walked: number; left: boolean }

/** Turns what happens in the game into what things and the ground feel of it. It only looks at the game and never changes it. */
export class Forces {
  private readonly walkers = new Map<string, Walker>();
  private seen = new Set<number>();
  private drip = 0;

  feel(w: World, events: GameEvent[], dt: number): Felt {
    const felt: Felt = { pushes: [], blasts: [], swirls: [], stamps: [] };
    for (const p of w.players) if (!p.away && !p.down) this.walk(felt, `wizard${p.id}`, p, 0.45, dt, STRIDE);
    const g = w.golem;
    if (g && !g.dummy && !w.duel) this.walk(felt, g.boss, g, GOLEM_BODY, dt, g.boss === 'roc' || g.boss === 'kraken' ? Infinity : BIG_STRIDE);
    for (const r of w.rocks) felt.pushes.push({ x: r.x, z: r.z, r: 0.35, vx: r.dx * 9, vz: r.dz * 9 });
    this.drip += dt;
    const drips = this.drip >= DRIPS, seen = new Set<number>();
    if (drips) this.drip = 0;
    for (const e of w.effects) {
      const { start, live } = TOUCH[e.kind], fresh = !this.seen.has(e.id);
      seen.add(e.id);
      if (start && fresh) this.act(felt, start, e, e.size);
      if (live) this.last(felt, live, e, dt, drips);
    }
    for (const id of this.seen) if (!seen.has(id)) this.walkers.delete(`spell${id}`);
    this.seen = seen;
    for (const s of w.strikes) if (s.age >= 0 && !s.stage) felt.pushes.push({ x: s.x, z: s.z, r: 0.25, vx: Math.sin(s.angle) * SHOT, vz: -Math.cos(s.angle) * SHOT });
    for (const e of events) this.happen(felt, e, w);
    return felt;
  }

  private walk(felt: Felt, id: string, { x, z }: { x: number; z: number }, r: number, dt: number, stride: number) {
    const was = this.walkers.get(id) ?? { x, z, vx: 0, vz: 0, walked: 0, left: false }, dx = x - was.x, dz = z - was.z, far = Math.hypot(dx, dz), leapt = far > LEAP * Math.max(dt, 1 / 120);
    // Smoothed, because the game moves on by whole steps and a frame can hold none or two.
    const k = 1 - Math.exp(-30 * dt), vx = leapt || !dt ? 0 : was.vx + (dx / dt - was.vx) * k, vz = leapt || !dt ? 0 : was.vz + (dz / dt - was.vz) * k;
    let { walked, left } = was;
    walked += leapt ? 0 : far;
    if (walked >= stride) {
      walked = 0;
      left = !left;
      const side = (left ? -1 : 1) * (r > 1 ? 0.55 : FOOT), nx = dx / (far || 1), nz = dz / (far || 1);
      felt.stamps.push({ x: x - nz * side, z: z + nx * side, r: r > 1 ? 0.75 : 0.17, angle: Math.atan2(nx, -nz), ...mark(r > 1 ? 1 : 0.8), shape: r > 1 ? 'soft' : 'foot' });
    }
    this.walkers.set(id, { x, z, vx, vz, walked, left });
    felt.pushes.push({ x, z, r, vx, vz });
  }

  /** Something that happens at once. */
  private act({ blasts, stamps }: Felt, act: Act, { x, z, angle = 0 }: { x: number; z: number; angle?: number }, size = 1) {
    const { half, wall, mark, power = 0, lift = 0 } = act, r = act.r * (half ? 1 : size), ax = Math.sin(angle), az = -Math.cos(angle);
    const leave = (x: number, z: number, r: number) => { if (mark) stamps.push({ x, z, r, angle: angle + x * 3 + z, ...mark, shape: 'rough' }); };
    if (wall) {
      const many = 5;
      for (let i = 0; i < many; i++) { const off = ((i / (many - 1)) * 2 - 1) * (WALL_WIDTH / 2 - 0.5), wx = x - az * off, wz = z + ax * off; leave(wx, wz, 0.95); if (power) blasts.push({ x: wx, z: wz, r, power, lift }); }
      return;
    }
    if (power) blasts.push({ x, z, r, power, lift, ...(half && { angle, half }) });
    if (!half) return leave(x, z, r * 0.72);
    for (let far = 1.2; far < r; far += Math.max(0.7, far * half * 1.1)) leave(x + ax * far, z + az * far, Math.max(0.35, far * half * 0.8));
  }

  /** Something that goes on for a while. */
  private last(felt: Felt, act: Act, e: Effect, dt: number, drips: boolean) {
    const rolled = act.rolls ? Math.min(14, e.age * act.rolls) : 0, x = e.x + Math.sin(e.angle) * rolled, z = e.z - Math.cos(e.angle) * rolled, r = act.r * e.size;
    if (act.spin) felt.swirls.push({ x, z, r, spin: act.spin, pull: act.pull ?? 0, lift: act.rise ?? 0 });
    if (act.power) felt.blasts.push({ x, z, r: act.r, power: act.power * dt * 4, lift: act.lift ?? 0, angle: e.angle, half: act.half });
    if (act.solid && !(act.rolls && rolled >= 14)) this.walk(felt, `spell${e.id}`, { x, z }, r * 0.8, dt, Infinity);
    if (act.mark && drips) felt.stamps.push({ x, z, r: r * 0.8, angle: e.age * 5, press: act.mark.press * 0.5, scorch: act.mark.scorch * 0.3, frost: act.mark.frost * 0.3, heat: act.mark.heat * 0.4, shape: 'rough' });
  }

  private happen(felt: Felt, e: GameEvent, w: World) {
    const boss = w.golem?.boss ?? 'golem', at = { x: Number(e.x), z: Number(e.z) }, known = Number.isFinite(at.x) && Number.isFinite(at.z);
    if (e.type === 'enrage' && w.golem) return this.act(felt, { r: 9, power: 6, lift: 0.7 }, w.golem);
    if (!known) return;
    switch (e.type) {
      case 'explode': { const { boom } = TOUCH[e.kind as SpellKind] ?? {}; if (boom) this.act(felt, boom, at); break; }
      case 'slam': this.act(felt, { r: slamRadius(boss) * 1.4, power: 9, lift: 1, mark: DENT }, at); break;
      case 'breach': this.act(felt, { r: BREACH_RADIUS * 1.5, power: 10, lift: 1.2, mark: DENT }, at); break;
      case 'roots': this.act(felt, { r: 9, power: 5, lift: 1, mark: DENT }, at); break;
      case 'breath': { const { range, half } = breathOf(boss); if (range) this.act(felt, { r: range, half, power: 8, lift: 0.4, mark: BREATHS[boss] ?? DENT }, { ...at, angle: w.golem?.angle }); break; }
      case 'bolt': this.act(felt, { r: 2.8, power: 7, lift: 0.9, mark: ZAP }, at); break;
      case 'toppled': this.act(felt, { r: 4.5, power: 7, lift: 0.9, mark: DENT }, at); break;
      case 'trampled': this.act(felt, { r: 1.4, power: 3, lift: 0.5 }, at); break;
      case 'chipped': this.act(felt, { r: 1.2, power: 2, lift: 0.6 }, at); break;
      case 'rewind': this.act(felt, { r: 2.2, power: 3, lift: 0.4 }, at); break;
    }
  }
}
