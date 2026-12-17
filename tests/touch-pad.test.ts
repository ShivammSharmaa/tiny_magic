import { expect, test } from 'vitest';
import type { Point } from '../src/casting/rune';
import { TouchPad } from '../src/touch/pad';

const pad = () => new TouchPad(() => ({ width: 900, height: 400 }));

test('a finger on the left third becomes the joystick', () => {
  const p = pad();
  p.down({ id: 1, x: 100, y: 300 });
  p.move({ id: 1, x: 160, y: 300 });
  const s = p.stick();
  expect(s.x).toBeCloseTo(1);
  expect(s.z).toBeCloseTo(0);
  expect(s.centre).toEqual([100, 300]);
});

test('dragging up moves forward, beyond the radius stays at 1', () => {
  const p = pad();
  p.down({ id: 1, x: 100, y: 300 });
  p.move({ id: 1, x: 100, y: 100 });
  const s = p.stick();
  expect(s.z).toBeCloseTo(1);
  expect(s.x).toBeCloseTo(0);
  expect(s.knob).toEqual([100, 240]);
});

test('inside the dead zone there is no movement', () => {
  const p = pad();
  p.down({ id: 1, x: 100, y: 300 });
  p.move({ id: 1, x: 110, y: 300 });
  expect(p.stick()).toMatchObject({ x: 0, z: 0 });
});

test('lifting the joystick finger stops movement', () => {
  const p = pad();
  p.down({ id: 1, x: 100, y: 300 });
  p.move({ id: 1, x: 100, y: 200 });
  p.up(1);
  expect(p.stick()).toEqual({ x: 0, z: 0, centre: null, knob: null });
});

test('a finger on the right is aim', () => {
  const p = pad();
  p.down({ id: 2, x: 600, y: 200 });
  p.move({ id: 2, x: 650, y: 180 });
  expect(p.takeTurn()).toEqual([50, -20]);
  expect(p.takeTurn()).toEqual([0, 0]);
  expect(p.stick().centre).toBeNull();
});

test('two fingers move and aim at once', () => {
  const p = pad();
  p.down({ id: 1, x: 100, y: 300 });
  p.down({ id: 2, x: 600, y: 200 });
  p.move({ id: 1, x: 100, y: 200 });
  p.move({ id: 2, x: 630, y: 200 });
  expect(p.stick().z).toBeCloseTo(1);
  expect(p.takeTurn()).toEqual([30, 0]);
});

test('in drawing mode the next finger draws a rune, anywhere', () => {
  const p = pad();
  const drawn: Point[][] = [];
  p.onStroke = s => drawn.push(s);
  p.drawing = true;
  p.down({ id: 3, x: 300, y: 200 });
  p.move({ id: 3, x: 340, y: 200 });
  p.move({ id: 3, x: 340, y: 240 });
  expect(p.stroke()).toEqual([[0, 0], [40, 0], [40, 40]]);
  expect(p.strokeOrigin()).toEqual([-150, 0]);
  expect(p.stick().centre).toBeNull();
  expect(p.takeTurn()).toEqual([0, 0]);
  p.up(3);
  expect(drawn).toEqual([[[0, 0], [40, 0], [40, 40]]]);
  expect(p.drawing).toBe(false);
  expect(p.stroke()).toBeNull();
});

test('a second finger while drawing is ignored', () => {
  const p = pad();
  p.drawing = true;
  p.down({ id: 3, x: 300, y: 200 });
  p.down({ id: 4, x: 700, y: 200 });
  p.move({ id: 4, x: 750, y: 200 });
  p.move({ id: 3, x: 320, y: 200 });
  expect(p.takeTurn()).toEqual([0, 0]);
  expect(p.stroke()).toEqual([[0, 0], [20, 0]]);
});

test('a finger that does not move adds no point', () => {
  const p = pad();
  p.drawing = true;
  p.down({ id: 3, x: 300, y: 200 });
  p.move({ id: 3, x: 300, y: 200 });
  expect(p.stroke()).toEqual([[0, 0]]);
});

test('clear forgets every finger and any stroke without casting', () => {
  const p = pad();
  let calls = 0;
  p.onStroke = () => calls++;
  p.down({ id: 1, x: 100, y: 300 });
  p.move({ id: 1, x: 100, y: 200 });
  p.drawing = true;
  p.down({ id: 3, x: 500, y: 200 });
  p.clear();
  p.up(3);
  expect(calls).toBe(0);
  expect(p.stroke()).toBeNull();
  expect(p.stick().centre).toBeNull();
  expect(p.drawing).toBe(false);
});

test('cancelDraw drops the rune being drawn without casting and ends drawing', () => {
  const p = pad();
  let calls = 0;
  p.onStroke = () => calls++;
  p.drawing = true;
  p.down({ id: 3, x: 300, y: 200 });
  p.move({ id: 3, x: 340, y: 200 });
  p.down({ id: 1, x: 100, y: 300 });
  p.cancelDraw();
  p.up(3);
  p.move({ id: 1, x: 100, y: 200 });
  expect(calls).toBe(0);
  expect(p.drawing).toBe(false);
  expect(p.stroke()).toBeNull();
  expect(p.stick().centre).toBeNull();
});
