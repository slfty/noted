/** The outline of a soft cloud: a rounded box made of round puffs, like Puff itself. */
export function cloud(width: number, height: number, { corner = 84, puffs = 12, depth = 3 } = {}) {
  const right = width - depth;
  const bottom = height - depth;
  const turn = (Math.PI / 2) * corner;
  const middle = width / 2;

  // clockwise from the middle of the top, so both sides look the same
  const straight = (x: number, y: number, dx: number, dy: number, length: number) => ({
    length,
    at: (way: number) => ({ x: x + dx * way, y: y + dy * way, out: { x: dy, y: -dx } }),
  });
  const round = (x: number, y: number, start: number) => ({
    length: turn,
    at: (way: number) => {
      const angle = start + way / corner;
      const out = { x: Math.cos(angle), y: Math.sin(angle) };
      return { x: x + corner * out.x, y: y + corner * out.y, out };
    },
  });
  const across = right - depth - 2 * corner;
  const down = bottom - depth - 2 * corner;
  const near = depth + corner;
  const parts = [
    straight(middle, depth, 1, 0, across / 2),
    round(right - corner, near, -Math.PI / 2),
    straight(right, near, 0, 1, down),
    round(right - corner, bottom - corner, 0),
    straight(right - corner, bottom, -1, 0, across),
    round(near, bottom - corner, Math.PI / 2),
    straight(depth, bottom - corner, 0, -1, down),
    round(near, near, Math.PI),
    straight(near, depth, 1, 0, across / 2),
  ];
  const total = parts.reduce((sum, part) => sum + part.length, 0);

  const steps = 240;
  const points = Array.from({ length: steps }, (_, step) => {
    let way = (total * step) / steps;
    const part = parts.find(({ length }) => way < length || ((way -= length), false)) ?? parts[0];
    const { x, y, out } = part.at(way);
    // round outside, with a shallow dent between two puffs
    const wave = Math.cos((Math.PI * puffs * step) / steps);
    const push = depth * (2 * Math.sqrt((wave * wave + 0.15) / 1.15) - 1);
    return `${(x + out.x * push).toFixed(1)} ${(y + out.y * push).toFixed(1)}`;
  });
  return `M${points.join('L')}Z`;
}
