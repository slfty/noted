import { expect, test } from 'bun:test';
import { fromSvg, moveShape, outline, type Shape, sketchId, sketchLink, toSvg } from './sketch';

const shapes: Shape[] = [
  {
    tool: 'pen',
    ink: 'ink',
    width: 3,
    points: [
      [0, 0],
      [5, 5],
      [10, 0],
    ],
  },
  {
    tool: 'arrow',
    ink: 'red',
    width: 2,
    points: [
      [10, 10],
      [100, 10],
    ],
  },
  { tool: 'text', ink: 'blue', width: 3, points: [[20, 40]], text: '<b>"a" & b</b>' },
];

test('a saved sketch opens again with the same shapes', () => {
  const svg = toSvg(shapes);
  expect(fromSvg(svg)).toEqual(shapes);
  expect(svg).not.toContain('<b>');
});

test('damaged or foreign files give an empty sketch', () => {
  expect(fromSvg('<svg></svg>')).toEqual([]);
  expect(fromSvg('<svg><metadata>[{"tool":"script","points":[]}]</metadata></svg>')).toEqual([]);
});

test('shapes have an outline and can be moved', () => {
  expect(
    outline({
      tool: 'box',
      ink: 'ink',
      width: 2,
      points: [
        [1, 2],
        [5, 8],
      ],
    }),
  ).toBe('M1 2 H5 V8 H1 Z');
  expect(moveShape(shapes[1], 5, -5).points).toEqual([
    [15, 5],
    [105, 5],
  ]);
});

test('only our own sketches are loaded', () => {
  expect(sketchId(sketchLink('20261227-101500123').slice(10, -1))).toBe('20261227-101500123');
  expect(sketchId('https://a.test/.sketches/x.svg')).toBeNull();
  expect(sketchId('../.sketches/../x.svg')).toBeNull();
});
