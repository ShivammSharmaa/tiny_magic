import * as THREE from 'three';
import { loadout } from '../game/loadout';
import type { StrikeKind } from '../game/weapons';
import { HELP_RANGE, type Player } from '../game/world';
import type { CharacterId, ElementId } from '../spells';
import { ROBES } from './models';
import { gait, stretch } from './motion';
import { PLAIN, swell, type SpellGlow, type Stance } from './weapons/held';
import { Wizard } from './wizard';

const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));

export interface WizardLook { who: CharacterId; /** The colour of their cloth. */ accent: number; /** The colour on their weapon, which in a team is the seat's. */ band: number }
/** What a wizard looks like next to these others. A second friend with the same character wears the colour of their seat. */
export function lookOf(p: Pick<Player, 'kit' | 'slot'>, players: Pick<Player, 'kit' | 'slot'>[]): WizardLook {
  const who = loadout(p.kit)?.character, seat = ROBES[p.slot];
  if (!who) return { who: 'arlo', accent: seat, band: seat };
  const own = parseInt(who.color.slice(1), 16), twin = players.some(q => q.slot < p.slot && loadout(q.kit)?.character === who);
  return { who: who.id, accent: twin ? seat : own, band: players.length > 1 ? seat : own };
}

/** Seconds that each attack moves the body for. */
const MOVES: Record<StrikeKind, number> = { bolt: 0.36, beam: 0.55, echo: 0.3, moon: 0.36, sweep: 0.44, pound: 0.72, flame: 0.42, spirit: 0.6, ring: 0.42, toll: 0.72 };
/** What is known about a wizard besides their own state. */
export interface Around {
  /** Shows the colour of the seat on the ground. */
  team?: boolean;
  /** Leaves only the spells. */
  hidden?: boolean;
  elements?: readonly ElementId[];
  /** Which of Sable's orbs are on their way. */
  out?: readonly number[];
  /** The time on the world's clock. */
  time?: number;
  /** In a duel: whether this one is a rival, and whether the game plays them. */
  rival?: boolean; shadow?: boolean;
  /** How much the body may stretch and squash, from 0 to 1. */
  motion?: number;
}

const NO_DYE = new THREE.Color(1, 1, 1), SHADE = new THREE.Color(0x6a5a9c), RIVAL = 0xff5a3c;
const SHADOW_SHINE = new THREE.Color(0x4a1f8c), FROZEN = new THREE.Color(0x7fd0ff), SLOWED = new THREE.Color(0x2f6fd0), BURNS = new THREE.Color(0xd04a10), SOAKED = new THREE.Color(0x1f86a8), HURT = new THREE.Color(0xb03020);

/** Draws one wizard: walking, dodging, casting, fighting, holding spells, and lying down. */
export class WizardView {
  readonly root = new THREE.Group();
  private readonly wizard: Wizard;
  /** Shows how close a friend must stand to help. */
  private readonly circle = new THREE.Mesh(new THREE.RingGeometry(HELP_RANGE - 0.12, HELP_RANGE, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x9ad3a4, transparent: true, opacity: 0.8, depthWrite: false }));
  /** The colour of the wizard's seat, on the ground, when there are friends to tell apart. */
  private readonly mark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private castSwing = 0;
  private castColor = PLAIN;
  private struck: Pick<Stance, 'strike' | 'kind' | 'slot'> = { strike: 1, kind: 'bolt', slot: 0 };
  private stride = 0;
  private fallen = 0;
  /** Smoothed speed ahead and to the right, so steps, leaning and the cape never jump. */
  private ahead = 0;
  private right = 0;
  private turn = 0;
  private dash = 0;
  /** How much a landing still shows. */
  private landed = 0;
  private rolling = false;
  private last: { x: number; z: number } | null = null;
  /** How much a hit still shows, and the health they had. */
  private hurt = 0;
  private hp = 0;

  constructor(readonly look: WizardLook) {
    this.wizard = new Wizard(look.who, look.accent, look.band);
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: look.band, transparent: true, opacity: 0.85, depthWrite: false }));
    this.root.add(this.wizard.body, this.circle, this.mark);
    if (this.wizard.weapon.ground) this.root.add(this.wizard.weapon.ground);
  }

  /** The light of the spells they hold. */
  get glow(): SpellGlow { return this.wizard.weapon.glow; }
  /** Lets a spell go, in this colour. */
  swing(color = PLAIN): void { this.castSwing = 1; this.castColor = color; }
  /** Attacks with the weapon. */
  strike(kind: StrikeKind, slot: number): void { this.struck = { strike: 0, kind, slot }; }

  draw(p: Player, dt: number, clock: number, { team = false, hidden = false, elements = [], out = [], time = 0, rival = false, shadow = false, motion = 1 }: Around = {}): void {
    const { body, hips, torso, head, legs, weapon } = this.wizard, { struck } = this;
    const vx = (p.x - (this.last ?? p).x) / Math.max(dt, 1e-3), vz = (p.z - (this.last ?? p).z) / Math.max(dt, 1e-3);
    this.last = { x: p.x, z: p.z };
    const cap = Math.min(1, 8 / Math.max(8, Math.hypot(vx, vz))); // being put somewhere else is not running
    this.ahead = ease(this.ahead, (vx * Math.sin(p.aim) - vz * Math.cos(p.aim)) * cap, 14, dt);
    this.right = ease(this.right, (vx * Math.cos(p.aim) + vz * Math.sin(p.aim)) * cap, 14, dt);
    const speed = Math.hypot(this.ahead, this.right), run = Math.min(1, speed / 4.5), step = gait(this.ahead, this.right);
    this.turn = ease(this.turn, step.turn, 12, dt);
    this.stride += speed * dt * 2.9 * step.way;
    this.fallen = ease(this.fallen, p.down ? 1 : 0, 9, dt);
    this.dash = ease(this.dash, p.dodge.left > 0 ? 1 : 0, 22, dt);
    if (this.rolling && p.dodge.left <= 0) this.landed = 1;
    this.rolling = p.dodge.left > 0;
    this.landed = Math.max(0, this.landed - dt * 4.5);
    this.castSwing = Math.max(0, this.castSwing - dt * 3.5);
    struck.strike = Math.min(1, struck.strike + dt / MOVES[struck.kind]);
    const up = 1 - this.fallen, wave = Math.sin(this.stride), cast = Math.sin(this.castSwing * Math.PI), breath = Math.sin(clock * 2.1);
    const hit = struck.strike < 1 ? swell(struck.strike) : 0, wide = struck.kind === 'sweep' ? (struck.slot % 2 ? -1 : 1) * Math.cos(struck.strike * Math.PI) * -0.75 : 0.16, bow = struck.kind === 'pound' ? Math.sin(struck.strike * Math.PI * 2 - 0.6) * 0.3 : -0.06; // the body goes along with an attack
    const leanAhead = Math.max(-1, Math.min(1, this.ahead / 5)), leanRight = Math.max(-1, Math.min(1, this.right / 5));

    body.position.set(p.x, (Math.abs(Math.cos(this.stride)) * 0.055 * run - this.dash * 0.12) * up + this.fallen * 0.2, p.z);
    body.rotation.set(-(0.09 + this.dash * 0.4) * leanAhead * up - this.fallen * 1.5, -p.aim, -(0.05 + this.dash * 0.4) * leanRight * up, 'YXZ');
    hips.rotation.y = -this.turn * up;
    torso.rotation.set(-0.05 * run - cast * 0.12 + bow * hit, (wave * 0.09 * run - this.turn * 0.25) * up + cast * 0.22 + wide * hit, 0);
    torso.position.y = 0.62 + breath * 0.006 * (1 - run);
    head.rotation.set(this.fallen * 0.25, this.turn * 0.25 * up - cast * 0.2 + this.fallen * 0.9, 0);
    legs.forEach(({ thigh, shin }, i) => {
      const phase = this.stride + i * Math.PI, tuck = this.dash * (i ? 0.75 : -0.35);
      thigh.rotation.set((Math.sin(phase) * 0.8 * run + 0.08 * run + tuck) * up, 0, (i ? 0.07 : -0.07) * (1 - run * 0.7) + (i ? 0.12 : -0.12) * this.fallen);
      shin.rotation.x = -(0.05 + (0.25 + Math.max(0, Math.cos(phase)) * 1.05) * run + this.dash * 0.7) * up;
    });
    this.circle.visible = p.down;
    this.circle.position.set(p.x, 0.08, p.z);
    this.mark.visible = team && !p.down;
    this.mark.position.set(p.x, 0.07, p.z);
    this.mark.material.color.setHex(rival ? RIVAL : this.look.band);
    this.mark.scale.setScalar(rival ? 1.45 + 0.08 * Math.sin(clock * 4) : 1);
    this.shine(p, dt, clock, shadow);
    const shape = stretch(this.dash * motion, Math.sin(this.landed * Math.PI) * motion, leanAhead, leanRight);
    if (hidden) body.scale.setScalar(1e-4); else body.scale.set(shape.x, shape.y, shape.z);

    // The weapon says where the hands go.
    const hands = weapon.draw(p, { cast, ...struck, run, fallen: this.fallen, dash: this.dash, wave, breath, ahead: leanAhead, right: leanRight, color: this.castColor, clock, dt, time, elements, out });
    this.wizard.hand(0, hands.left);
    this.wizard.hand(1, hands.right);
    if (weapon.ground) {
      weapon.ground.position.set(p.x, 0.075, p.z);
      weapon.ground.visible &&= !hidden;
    }
    this.wizard.blow({ stream: Math.min(1, Math.max(0, leanAhead) * 0.62 + Math.abs(leanRight) * 0.2 + this.dash * 0.3) * up, side: -leanRight * 0.45 * up, flap: Math.min(1, run * 0.7 + this.dash * 0.3) * up, clock });
  }

  /** In a duel, a wizard shines in the colour of what is on them, as a boss does. A shadow is dark, with a cold light inside. */
  private shine(p: Player, dt: number, clock: number, shadow: boolean) {
    this.hurt = p.body && p.hp < this.hp - 0.8 ? 1 : Math.max(0, this.hurt - dt * 4);
    this.hp = p.hp;
    const g = p.body, on = !g ? null : p.frozen > 0 ? FROZEN : g.slowLeft > 0 || g.rootLeft > 0 ? SLOWED : g.burnLeft > 0 ? BURNS : g.soakLeft > 0 ? SOAKED : null;
    if (this.hurt > 0.05) this.wizard.tint(shadow ? SHADE : NO_DYE, HURT, this.hurt);
    else if (on) this.wizard.tint(shadow ? SHADE : NO_DYE, on, on === FROZEN ? 0.8 : 0.55 + 0.1 * Math.sin(clock * 9));
    else this.wizard.tint(shadow ? SHADE : NO_DYE, SHADOW_SHINE, shadow ? 0.75 + 0.15 * Math.sin(clock * 2.3) : 0);
  }

  dispose(): void {
    this.wizard.dispose();
    for (const o of [this.circle, this.mark, this.wizard.weapon.ground as THREE.Mesh<THREE.BufferGeometry, THREE.Material> | undefined]) { o?.geometry.dispose(); o?.material.dispose(); }
  }
}
