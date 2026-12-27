import { expect, test } from 'bun:test';
import { cloud } from './cloud';

const points = (path: string) =>
  path
    .slice(1, -1)
    .split('L')
    .map((point) => point.split(' ').map(Number));

test('the cloud fills its box and never leaves it', () => {
  for (const [width, height] of [
    [400, 520],
    [600, 300],
  ]) {
    const all = points(cloud(width, height));
    const xs = all.map(([x]) => x);
    const ys = all.map(([, y]) => y);
    expect(Math.min(...xs, ...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThanOrEqual(width);
    expect(Math.max(...ys)).toBeLessThanOrEqual(height);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(width - 20);
  }
});

test('both sides look the same', () => {
  const all = points(cloud(400, 520));
  all.slice(1).forEach(([x, y], index) => {
    const [otherX, otherY] = all[all.length - 1 - index];
    expect(x + otherX).toBeCloseTo(400, 0);
    expect(y).toBeCloseTo(otherY, 0);
  });
});
