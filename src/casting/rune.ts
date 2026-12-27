import { SPELLS, isSpell, mixOf, type Castable, type RuneId } from '../spells';
import type { CastScore } from './chant';

export type Point = [number, number];

const COUNT = 64;
const TILTS = [-20, -15, -10, -5, 0, 5, 10, 15, 20].map(d => (d * Math.PI) / 180);
const STARTS = 16;
const MIN_POINTS = 8, MIN_LENGTH = 80;
/** Below this share of the ideal line's length, part of the rune is missing, so the score drops quickly. */
const ENOUGH_LINE = 0.75;
/** Average distance from the ideal line, as a share of the rune's size. */
const CAREFUL = 0.03, UNREADABLE = 0.25;

const dist = (a: Point, b: Point) => { const x = a[0] - b[0], y = a[1] - b[1]; return Math.sqrt(x * x + y * y); };
const lengthOf = (p: Point[]) => p.reduce((sum, q, i) => (i ? sum + dist(p[i - 1], q) : 0), 0);

/** A ring of straight sides starting at the top. `skip` 2 draws a star. */
const ring = (sides: number, skip = 1): Point[] => Array.from({ length: sides + 1 }, (_, i) => {
  const a = -Math.PI / 2 + (i * skip * 2 * Math.PI) / sides;
  return [Math.cos(a), Math.sin(a)];
});

/** `count` points along a curve, where `at` takes 0 to 1. */
const curve = (count: number, at: (t: number) => Point): Point[] => Array.from({ length: count + 1 }, (_, i) => at(i / count));
const TURN = 2 * Math.PI;

/** Every rune is one stroke, and looks a little like what it does. */
export const RUNE_SHAPES: Record<RuneId, Point[]> = {
  triangle: ring(3),
  circle: ring(48),
  star: ring(5, 2),
  wave: Array.from({ length: 81 }, (_, i) => [i / 32, -0.5 * Math.sin((i / 40) * 2 * Math.PI)]),
  zigzag: [[0, 0], [1, 0], [0, 1], [1, 1]],
  // An inward spiral, one and a half turns, so nothing else is easily mistaken for it.
  spiral: Array.from({ length: 73 }, (_, i) => {
    const t = i / 72, a = t * 3 * Math.PI, r = 1 - 0.8 * t;
    return [Math.cos(a) * r, Math.sin(a) * r];
  }),
  // A vine climbing a wall.
  snake: curve(60, t => [0.7 * Math.sin(t * TURN), t * 2 - 1]),
  // Three wisps in a row.
  loops: curve(120, t => [t * 2.6 - 0.42 * Math.sin(t * 3 * TURN), 0.5 * Math.cos(t * 3 * TURN)]),
  // A bird with its wings up.
  wings: [[0, 1], [0.25, 0], [0.5, 0.65], [0.75, 0], [1, 1]],
  // A boulder rolling along the ground.
  roll: curve(60, t => [t * 2 - 0.62 * Math.sin(t * TURN), 0.5 * Math.cos(t * TURN)]),
  // Ground broken into blocks.
  battlement: [[0, 0.6], [0, 0], [0.5, 0], [0.5, 0.6], [1, 0.6], [1, 0], [1.5, 0], [1.5, 0.6]],
  arrow: [[0, 0.4], [1.3, 0.4], [0.8, 0], [1.3, 0.4], [0.8, 0.8]],
  boomerang: [[0, 0], [0.8, 0.5], [0, 1]],
  spear: [[0, 1], [0.4, 0], [0.8, 1]],
  // A snowman's two balls of snow.
  eight: curve(80, t => [0.5 * Math.sin(2 * t * TURN), -Math.cos(t * TURN)]),
  // A ball with a spark trailing off it.
  six: curve(80, t => {
    if (t < 0.35) return [0.55 - 0.9 * Math.sin((t / 0.35) * (TURN / 4)), -1.2 + 1.5 * (t / 0.35)];
    const a = Math.PI - ((t - 0.35) / 0.65) * TURN * 0.95;
    return [0.1 + 0.45 * Math.cos(a), 0.3 + 0.45 * Math.sin(a)];
  }),
  up: [[0.5, 1.4], [0.5, 0], [0, 0.5], [0.5, 0], [1, 0.5]],
  cup: curve(40, t => [(t * 2 - 1) * 0.75, -(Math.abs(t * 2 - 1) ** 3) * 1.1]),
  // A tap.
  hook: [...curve(24, t => [0.4 - 0.4 * Math.cos(Math.PI * t), -0.4 * Math.sin(Math.PI * t)]), [0.8, 1.2]],
  heart: curve(80, t => {
    const a = t * TURN;
    return [Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16];
  }),
  seedling: [[0.5, 1.2], [0.5, 0.5], [0, 0], [0.5, 0.5], [1, 0]],
  // The characters' own spells. Arlo: a cut, five blades, a turn aside, and one stroke without an end.
  slash: [[0, 0.6], [0.4, 1], [1.2, 0]],
  blades: [[0, 0], [0.3, 1], [0.6, 0], [0.9, 1], [1.2, 0], [1.5, 1]],
  loop: [[-0.9, 0.6], [-0.2, 0.6], ...curve(40, t => [0.45 * Math.cos(TURN / 4 - t * TURN), 0.15 + 0.45 * Math.sin(TURN / 4 - t * TURN)]), [0.9, 0.6]],
  infinity: curve(80, t => [1.1 * Math.sin(t * TURN), 0.5 * Math.sin(2 * t * TURN)]),
  // Sable: half an hourglass, an eye, the way back, and the moon over the sun.
  sigma: [[0.9, 0], [0, 0], [0.5, 0.6], [0, 1.2], [0.9, 1.2]],
  eye: [[-0.6, 0.9], ...curve(40, t => {
    const a = (0.28 - 1.56 * t) * Math.PI;
    return [0.55 * Math.cos(a), 0.55 * Math.sin(a) - 0.2];
  }), [0.6, 0.9]],
  back: [[1.3, 0.4], [0, 0.4], [0.5, 0], [0, 0.4], [0.5, 0.8]],
  crescent: [...curve(40, t => [Math.cos(-(0.35 + 1.3 * t) * Math.PI), Math.sin(-(0.35 + 1.3 * t) * Math.PI)]),
    ...curve(30, t => [0.62 + 0.675 * Math.cos((0.42 + 1.16 * t) * Math.PI), 0.88 * Math.sin((0.42 + 1.16 * t) * Math.PI)])],
  // Linden: antlers, ridges of bark, two posts tied together, and a pine.
  antlers: [[0, 0], [0.25, 1], [0.5, 0.35], [0.75, 1], [1, 0]],
  stairs: [[0, 1.2], [0, 0.8], [0.4, 0.8], [0.4, 0.4], [0.8, 0.4], [0.8, 0], [1.2, 0]],
  gate: [[0, 1], [0, 0], [0.8, 1], [0.8, 0]],
  pine: [[0.5, 1.6], [0.5, 1], [0, 1], [0.5, 0], [1, 1], [0.5, 1]],
  // Wick: a lamp on its post, a falling light, clockwork, and the corner of a tower.
  lamp: [...curve(40, t => [0.42 * Math.cos(TURN / 4 + t * TURN), -0.6 + 0.42 * Math.sin(TURN / 4 + t * TURN)]), [0, 0.9], [0.4, 0.9]],
  down: [[0.5, 0], [0.5, 1.4], [0, 0.9], [0.5, 1.4], [1, 0.9]],
  maze: [[0.1, 1], [1, 1], [1, 0], [0, 0], [0, 0.68], [0.68, 0.68], [0.68, 0.34], [0.34, 0.34]],
  corner: [[0, 0], [0, 1], [0.8, 1]],
  // Mora: a ghost with a wavy hem, a bone, an ear that listens, and the road the family walks.
  ghost: [[-0.5, 0.9], [-0.5, 0], ...curve(24, t => [-0.5 * Math.cos(Math.PI * t), -0.5 * Math.sin(Math.PI * t)]), [0.5, 0.9], [0.25, 0.6], [0, 0.9], [-0.25, 0.6], [-0.5, 0.9]],
  bone: [[0, 0], [0.3, 0.3], [0, 0.6], [0.3, 0.3], [1.5, 0.3], [1.8, 0], [1.5, 0.3], [1.8, 0.6]],
  ear: [...curve(40, t => [0.5 * Math.cos(Math.PI + t * 1.5 * Math.PI), 0.5 * Math.sin(Math.PI + t * 1.5 * Math.PI)]), [0, 1.1]],
  road: [[0, 1], [0.5, 1], [0.5, 0.5], [1, 0.5], [1, 0], [0.5, 0]],
};
const CLOSED: ReadonlySet<RuneId> = new Set(['triangle', 'circle', 'star', 'eight', 'heart', 'infinity', 'crescent', 'ghost']);

/** Points spread evenly along a line. */
function resample(p: Point[], count = COUNT): Point[] {
  const at = [0];
  for (let i = 1; i < p.length; i++) at.push(at[i - 1] + dist(p[i - 1], p[i]));
  const total = at[at.length - 1];
  let i = 1;
  return Array.from({ length: count }, (_, k) => {
    const d = (total * k) / (count - 1);
    while (i < p.length - 1 && at[i] < d) i++;
    const gap = at[i] - at[i - 1], t = gap ? Math.min(1, (d - at[i - 1]) / gap) : 0;
    return [p[i - 1][0] + t * (p[i][0] - p[i - 1][0]), p[i - 1][1] + t * (p[i][1] - p[i - 1][1])];
  });
}

function bounds(p: Point[]) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, y0, width: x1 - x0, height: y1 - y0 };
}

/** Centred, with the longer side equal to 1. */
function normalise(p: Point[]): Point[] {
  const { x0, y0, width, height } = bounds(p), size = Math.max(width, height) || 1;
  return p.map(([x, y]) => [(x - x0 - width / 2) / size, (y - y0 - height / 2) / size]);
}

/** Evens out a shaky hand, which would otherwise bunch points together. */
const smooth = (p: Point[]): Point[] => p.map((_, i) => {
  const near = p.slice(Math.max(0, i - 2), i + 3);
  return [near.reduce((s, q) => s + q[0], 0) / near.length, near.reduce((s, q) => s + q[1], 0) / near.length];
});

/** A line as x, y, x, y, … so comparing two needs no small arrays. */
type Flat = Float64Array;
const flat = (p: Point[]): Flat => Float64Array.from(p.flat());

/** One rune in both directions and, for closed shapes, from many starting points. */
function template(rune: RuneId) {
  const shape = resample(smooth(resample(RUNE_SHAPES[rune], 128)));
  const ways = [shape, [...shape].reverse()].flatMap(way => {
    if (!CLOSED.has(rune)) return [flat(normalise(way))];
    const loop = way.slice(0, COUNT - 1);
    return Array.from({ length: STARTS }, (_, k) => {
      const from = Math.round((k * (COUNT - 1)) / STARTS);
      return flat(normalise(resample([...loop.slice(from), ...loop.slice(0, from), loop[from]])));
    });
  });
  return { ways, length: lengthOf(normalise(shape)) };
}
const TEMPLATES = Object.fromEntries((Object.keys(RUNE_SHAPES) as RuneId[]).map(r => [r, template(r)])) as Record<RuneId, ReturnType<typeof template>>;

/** The stroke at each tilt, kept between casts so that reading one makes no garbage. */
const tilted: Flat[] = TILTS.map(() => new Float64Array(COUNT * 2));
/** Upright first: a good match early on lets every worse one stop early. */
const NEAREST_FIRST = TILTS.map((_, i) => i).sort((a, b) => Math.abs(TILTS[a]) - Math.abs(TILTS[b]));

/** Turns a line, then centres it with its longer side equal to 1. */
function tilt(line: Point[], angle: number, into: Flat): void {
  const sin = Math.sin(angle), cos = Math.cos(angle);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < COUNT; i++) {
    const [px, py] = line[i], x = px * cos - py * sin, y = px * sin + py * cos;
    into[2 * i] = x;
    into[2 * i + 1] = y;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  const size = Math.max(x1 - x0, y1 - y0) || 1, midX = (x0 + x1) / 2, midY = (y0 + y1) / 2;
  for (let i = 0; i < COUNT; i++) {
    into[2 * i] = (into[2 * i] - midX) / size;
    into[2 * i + 1] = (into[2 * i + 1] - midY) / size;
  }
}

/** The average distance to the closest way of drawing a rune. Anything past UNREADABLE scores nothing, so it stops there. */
function offBy(ways: Flat[]): number {
  let least = UNREADABLE * COUNT;
  for (const k of NEAREST_FIRST) {
    const p = tilted[k];
    for (const way of ways) {
      let sum = 0;
      for (let i = 0; i < COUNT * 2 && sum < least; i += 2) {
        const x = p[i] - way[i], y = p[i + 1] - way[i + 1];
        sum += Math.sqrt(x * x + y * y);
      }
      if (sum < least) least = sum;
    }
  }
  return least / COUNT;
}

/** Reads a stroke as one of the spells in `among`: those the wizard has. */
export function scoreRune(stroke: Point[], screenHeight: number, among: readonly Castable[] = SPELLS): CastScore {
  if (stroke.length < MIN_POINTS || lengthOf(stroke) < MIN_LENGTH) return { kind: 'retry', reason: 'too-short' };
  const line = resample(smooth(resample(stroke, 128)));
  for (let i = 0; i < TILTS.length; i++) tilt(line, TILTS[i], tilted[i]);
  const length = lengthOf(normalise(line));
  let best = among[0], quality = -1, next = among[0], nextQuality = -1;
  for (const spell of among) {
    const t = TEMPLATES[spell.rune], complete = Math.min(1, length / t.length / ENOUGH_LINE) ** 3;
    if (complete <= nextQuality) continue; // even a perfect match could not come second
    const q = complete * Math.min(1, Math.max(0, 1 - (offBy(t.ways) - CAREFUL) / (UNREADABLE - CAREFUL)));
    if (q > quality) { next = best; nextQuality = quality; best = spell; quality = q; }
    else if (q > nextQuality) { next = spell; nextQuality = q; }
  }
  const between = quality < 0.9 && nextQuality > 0.3 && quality - nextQuality < 0.12;
  return {
    kind: 'judged', spell: best.id, quality, mix: between && isSpell(best.id) && isSpell(next.id) ? mixOf(best.id, next.id) : null,
    great: bounds(stroke).height > screenHeight / 2, hits: [], swapped: [],
  };
}
