import type { Point } from './casting/rune';
import type { Input } from './game/world';
import { TouchPad } from './touch/pad';

const LOOK = 0.0023, TOUCH_LOOK = 0.006, HIGHEST = 0.35, LOWEST = -0.5;
const MOVES: Record<string, [number, number]> = {
  KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0],
  ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
};

const LOCK_LIMIT_MS = 1500;
export type TouchButton = 'release' | 'releaseAll' | 'dodge' | 'pause';

/**
 * Turns the mouse and keyboard, or fingers on a touch screen, into game input.
 * With a mouse it only listens while the mouse is captured by the game; with touch, while a game is being played.
 */
export class Controls {
  aim = 0;
  pitch = 0;
  /** Mouse or finger speed, 1 is normal. */
  speed = 1;
  /** Called when the game should pause: Esc, a hidden tab or a lost window. */
  onPause: () => void = () => {};
  onBook: () => void = () => {};
  onEnter: () => void = () => {};
  /** Fingers, on phones and tablets. */
  readonly touch: boolean;
  readonly pad = new TouchPad(() => ({ width: window.innerWidth, height: window.innerHeight }));

  /** In touch mode, a game is being played: the stand-in for the captured mouse. */
  private playing = false;
  private held = new Set<string>();
  private dodge = false;
  private releasing = false;
  private releasingAll = false;
  private stroke: Point[] | null = null;
  private chanting = false;
  private finishStroke: (s: Point[]) => void = () => {};
  private startChant = () => {};
  private stopChant: (cancelled: boolean) => void = () => {};

  constructor(private readonly canvas: HTMLCanvasElement, o: { touch?: boolean } = {}) {
    this.touch = !!o.touch;
    this.pad.onStroke = s => this.finishStroke(s);
    document.addEventListener('keydown', e => this.keyDown(e));
    document.addEventListener('keyup', e => {
      this.held.delete(e.code);
      if (e.code === 'KeyE') this.endChant(false);
    });
    document.addEventListener('mousedown', e => {
      if (!this.active || this.touch) return;
      if (e.button === 0) this.releasing = true;
      if (e.button === 2 && !this.chanting) this.stroke = [[0, 0]];
    });
    document.addEventListener('mouseup', e => {
      if (e.button !== 2 || !this.stroke || this.touch) return;
      const stroke = this.stroke;
      this.stroke = null;
      this.finishStroke(stroke);
    });
    document.addEventListener('mousemove', e => this.mouseMove(e));
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { if (!this.active) this.letGo(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.letGo(); });
    window.addEventListener('blur', () => this.letGo());
  }

  get active(): boolean { return this.touch ? this.playing : document.pointerLockElement === this.canvas; }

  /**
   * Captures the mouse. Browsers refuse for about a second after Esc, so a refusal is tried once more.
   * With touch there is nothing to capture: the game fills the screen, sideways where the browser allows it.
   */
  async capture(): Promise<boolean> {
    if (this.touch) {
      this.playing = true;
      fillScreen();
      return true;
    }
    for (const wait of [0, 1300]) {
      if (wait) await new Promise(r => setTimeout(r, wait));
      if (await this.lock()) return true;
    }
    return false;
  }

  /** Gives the mouse back, or stops taking fingers, for a menu. Anything held is let go. */
  giveBack(): void {
    if (!this.touch) return document.exitPointerLock();
    this.playing = false;
    this.letGo();
  }

  /** Asks for the mouse once. Some browsers answer only with an event, so the answer is always what actually happened. */
  private lock(): Promise<boolean> {
    if (this.active) return Promise.resolve(true);
    return new Promise(done => {
      const answer = () => {
        clearTimeout(timer);
        document.removeEventListener('pointerlockchange', answer);
        document.removeEventListener('pointerlockerror', answer);
        done(this.active);
      };
      const timer = setTimeout(answer, LOCK_LIMIT_MS);
      document.addEventListener('pointerlockchange', answer);
      document.addEventListener('pointerlockerror', answer);
      try {
        Promise.resolve(this.canvas.requestPointerLock()).catch(answer);
      } catch {
        answer();
      }
    });
  }

  /** What the player is doing now. Dodge and release are reported once per press. */
  read(): Input {
    let moveX = 0, moveZ = 0;
    for (const key of this.held) if (MOVES[key]) { moveX += MOVES[key][0]; moveZ += MOVES[key][1]; }
    moveX = Math.sign(moveX);
    moveZ = Math.sign(moveZ);
    if (this.touch) {
      const stick = this.pad.stick(), [dx, dy] = this.pad.takeTurn();
      moveX += stick.x;
      moveZ += stick.z;
      const size = Math.hypot(moveX, moveZ);
      if (size > 1) { moveX /= size; moveZ /= size; }
      this.turn(dx, dy, TOUCH_LOOK);
    }
    const input = {
      moveX, moveZ, aim: this.aim,
      dodge: this.dodge, release: this.releasing, releaseAll: this.releasingAll, chanting: this.chanting, drawing: this.drawingNow,
    };
    this.dodge = this.releasing = this.releasingAll = false;
    return input;
  }

  onStroke(fn: (s: Point[]) => void): void { this.finishStroke = fn; }
  onChant(start: () => void, stop: (cancelled: boolean) => void): void { this.startChant = start; this.stopChant = stop; }
  /** The unfinished stroke, in pixels from where it started. */
  strokeSoFar(): Point[] { return (this.touch ? this.pad.stroke() : this.stroke) ?? []; }
  /** Where the unfinished stroke started, in pixels from the middle of the screen. */
  strokeOrigin(): [number, number] { return this.touch ? this.pad.strokeOrigin() : [0, 0]; }

  private get drawingNow(): boolean { return this.touch ? this.pad.drawing : this.stroke !== null; }
  /** Whether a chant is being held. */
  get chantingNow(): boolean { return this.chanting; }

  /** A touch button was pressed. */
  press(button: TouchButton): void {
    if (!this.active) return;
    if (button === 'release') this.releasing = true;
    if (button === 'releaseAll') this.releasingAll = true;
    if (button === 'dodge') this.dodge = true;
    if (button === 'pause') this.letGo();
  }

  /** The Chant button was pressed or let go. A touch the system took away (`cancelled`) casts nothing. */
  chant(on: boolean, cancelled = false): void {
    if (!on) return this.endChant(cancelled);
    if (!this.active || this.chanting || this.pad.drawing) return;
    this.chanting = true;
    this.startChant();
  }

  /** The Draw button: the next finger draws a rune. Tapped again, drawing is given up. */
  toggleDraw(): void {
    if (this.pad.drawing) return this.pad.cancelDraw();
    if (this.active && !this.chanting) this.pad.drawing = true;
  }

  /** Breaks off a chant or rune in progress, as when Lightning strikes in a duel. Nothing is cast. */
  cancel(): void {
    this.stroke = null;
    this.pad.cancelDraw();
    this.endChant(true);
  }

  /** Drops everything being held, so nothing stays stuck, and asks for a pause. */
  letGo(): void {
    this.held.clear();
    this.stroke = null;
    this.pad.clear();
    this.dodge = this.releasing = this.releasingAll = false;
    this.endChant(true);
    this.onPause();
  }

  private endChant(cancelled: boolean) {
    if (!this.chanting) return;
    this.chanting = false;
    this.stopChant(cancelled);
  }

  private keyDown(e: KeyboardEvent) {
    if (!this.active) return;
    if (e.code in MOVES || e.code === 'Tab' || e.code === 'Space' || e.code === 'Escape') e.preventDefault();
    if (e.repeat) return;
    this.held.add(e.code);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.dodge = true;
    if (e.code === 'Space') this.releasingAll = true;
    if (e.code === 'Tab') this.onBook();
    if (e.code === 'Enter') this.onEnter();
    if (e.code === 'Escape') this.letGo();
    if (e.code === 'KeyE' && !this.stroke) {
      this.chanting = true;
      this.startChant();
    }
  }

  private mouseMove(e: MouseEvent) {
    if (!this.active || this.touch) return;
    if (this.stroke) {
      const [x, y] = this.stroke[this.stroke.length - 1];
      if (e.movementX || e.movementY) this.stroke.push([x + e.movementX, y + e.movementY]);
      return;
    }
    this.turn(e.movementX, e.movementY, LOOK);
  }

  private turn(dx: number, dy: number, look: number) {
    this.aim += dx * look * this.speed;
    this.pitch = Math.max(LOWEST, Math.min(HIGHEST, this.pitch - dy * look * this.speed));
  }
}

/** Asks for the whole screen, held sideways. Browsers that can't, such as Safari on iPhone, keep the page as it is. */
function fillScreen() {
  const page = document.documentElement;
  if (document.fullscreenElement || !page.requestFullscreen) return;
  page.requestFullscreen({ navigationUI: 'hide' })
    .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
    .catch(() => {});
}
