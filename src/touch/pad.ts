import type { Point } from '../casting/rune';

export interface Finger { id: number; x: number; y: number }
type Role = 'stick' | 'aim' | 'draw';
interface Held { role: Role; x: number; y: number; startX: number; startY: number }

/** How far the joystick can be pushed, in pixels. */
export const STICK_RADIUS = 60;
/** Pushed less than this share of the radius, the stick does nothing. */
export const DEAD_ZONE = 0.2;
/** The share of the screen, from the left, where a finger becomes the joystick. */
export const STICK_SHARE = 1 / 3;

/**
 * Turns fingers on the screen into movement, aim and runes. Each finger keeps the role it got when it touched down:
 * the joystick on the left, aim on the right, or, after Draw was tapped, a rune anywhere.
 */
export class TouchPad {
  /** Set by the Draw button. The next finger down draws a rune, and lifting it ends drawing. */
  drawing = false;
  onStroke: (points: Point[]) => void = () => {};

  private fingers = new Map<number, Held>();
  private turn: [number, number] = [0, 0];
  private points: Point[] | null = null;
  private origin: [number, number] = [0, 0];

  constructor(private readonly size: () => { width: number; height: number }) {}

  down(f: Finger): void {
    if (this.fingers.has(f.id)) return;
    const roles = [...this.fingers.values()].map(h => h.role);
    let role: Role | null;
    if (this.drawing) role = roles.includes('draw') ? null : 'draw';
    else role = f.x < this.size().width * STICK_SHARE ? 'stick' : 'aim';
    if (!role || (role !== 'draw' && roles.includes(role))) return;
    this.fingers.set(f.id, { role, x: f.x, y: f.y, startX: f.x, startY: f.y });
    if (role === 'draw') {
      const { width, height } = this.size();
      this.points = [[0, 0]];
      this.origin = [f.x - width / 2, f.y - height / 2];
    }
  }

  move(f: Finger): void {
    const held = this.fingers.get(f.id);
    if (!held || (f.x === held.x && f.y === held.y)) return;
    if (held.role === 'aim') {
      this.turn[0] += f.x - held.x;
      this.turn[1] += f.y - held.y;
    }
    if (held.role === 'draw') this.points?.push([f.x - held.startX, f.y - held.startY]);
    held.x = f.x;
    held.y = f.y;
  }

  up(id: number): void {
    const held = this.fingers.get(id);
    if (!held) return;
    this.fingers.delete(id);
    if (held.role !== 'draw' || !this.points) return;
    const points = this.points;
    this.points = null;
    this.drawing = false;
    this.onStroke(points);
  }

  /** Ends drawing. A rune being drawn is dropped, not cast, and its finger does nothing more. */
  cancelDraw(): void {
    for (const [id, held] of this.fingers) if (held.role === 'draw') this.fingers.delete(id);
    this.points = null;
    this.drawing = false;
  }

  /** Forgets every finger and any unfinished rune, which is not cast. */
  clear(): void {
    this.fingers.clear();
    this.points = null;
    this.drawing = false;
    this.turn = [0, 0];
  }

  /** The joystick: x right and z forward, each -1 to 1, and where its centre and knob are on the screen. */
  stick(): { x: number; z: number; centre: [number, number] | null; knob: [number, number] | null } {
    const held = [...this.fingers.values()].find(h => h.role === 'stick');
    if (!held) return { x: 0, z: 0, centre: null, knob: null };
    const dx = held.x - held.startX, dy = held.y - held.startY, length = Math.hypot(dx, dy);
    const reach = Math.min(length, STICK_RADIUS), scale = length ? reach / length : 0;
    const centre: [number, number] = [held.startX, held.startY], knob: [number, number] = [held.startX + dx * scale, held.startY + dy * scale];
    if (reach / STICK_RADIUS < DEAD_ZONE) return { x: 0, z: 0, centre, knob };
    return { x: (dx * scale) / STICK_RADIUS, z: (-dy * scale) / STICK_RADIUS, centre, knob };
  }

  /** Pixels the aim finger has moved since the last call. */
  takeTurn(): [number, number] {
    const turn = this.turn;
    this.turn = [0, 0];
    return turn;
  }

  /** The rune being drawn, in pixels from where the finger touched down. */
  stroke(): Point[] | null { return this.points; }
  /** Where the rune started, in pixels from the middle of the screen. */
  strokeOrigin(): [number, number] { return this.origin; }
}
