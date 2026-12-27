export type Point = [number, number];
export type Tool = 'pen' | 'line' | 'arrow' | 'box' | 'circle' | 'text';
export type Ink = 'ink' | 'red' | 'amber' | 'green' | 'blue';

export interface Shape {
  tool: Tool;
  ink: Ink;
  width: number;
  /** All points of a pen line. Other shapes have a start and an end. */
  points: Point[];
  text?: string;
}

export const size = { width: 960, height: 540 };

/** Colors for the saved file. In the app, ink follows the theme. */
export const inks: Record<Ink, string> = {
  ink: '#111111',
  red: '#dc2626',
  amber: '#d97706',
  green: '#16a34a',
  blue: '#2563eb',
};

const tools: Tool[] = ['pen', 'line', 'arrow', 'box', 'circle', 'text'];
const round = (value: number) => Math.round(value * 10) / 10;
const at = ([x, y]: Point) => `${round(x)} ${round(y)}`;

export const fontSize = (shape: Shape) => 14 + shape.width * 3;

/** The line to draw for a shape. */
export function outline({ tool, points, width }: Shape) {
  const start = points[0];
  const end = points[points.length - 1];
  const [x1, y1] = start;
  const [x2, y2] = end;

  if (tool === 'pen') {
    if (points.length < 3) return `M${at(start)} L${at(end)}`;
    // curves through the middle of each step look smoother than straight lines
    const curves = points.slice(1, -1).map((point, index) => {
      const next = points[index + 2];
      return `Q${at(point)} ${at([(point[0] + next[0]) / 2, (point[1] + next[1]) / 2])}`;
    });
    return `M${at(start)} ${curves.join(' ')} L${at(end)}`;
  }
  if (tool === 'box') return `M${at(start)} H${round(x2)} V${round(y2)} H${round(x1)} Z`;
  if (tool === 'circle') {
    const rx = Math.abs(x2 - x1) / 2;
    const ry = Math.abs(y2 - y1) / 2;
    const y = (y1 + y2) / 2;
    const arc = `A${round(rx)} ${round(ry)} 0 1 0`;
    return `M${at([x1, y])} ${arc} ${at([x2, y])} ${arc} ${at([x1, y])} Z`;
  }
  const line = `M${at(start)} L${at(end)}`;
  if (tool !== 'arrow') return line;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const length = 8 + width * 3;
  const side = (turn: number): Point => [x2 - length * Math.cos(angle + turn), y2 - length * Math.sin(angle + turn)];
  return `${line} M${at(side(0.5))} L${at(end)} L${at(side(-0.5))}`;
}

export function moveShape(shape: Shape, x: number, y: number): Shape {
  return { ...shape, points: shape.points.map(([left, top]) => [left + x, top + y]) };
}

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const unescape = (text: string) =>
  text.replaceAll('&quot;', '"').replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&amp;', '&');

/** A normal picture for other apps. The shapes are kept inside, so it can be edited again. */
export function toSvg(shapes: Shape[]) {
  const drawn = shapes.map((shape) => {
    const color = inks[shape.ink];
    if (shape.tool === 'text') {
      const [x, y] = shape.points[0];
      const place = `x="${round(x)}" y="${round(y)}" font-size="${fontSize(shape)}"`;
      return `<text ${place} font-family="sans-serif" fill="${color}">${escape(shape.text ?? '')}</text>`;
    }
    return `<path d="${outline(shape)}" stroke="${color}" stroke-width="${shape.width}"/>`;
  });
  const saved = shapes.map((shape) => ({ ...shape, points: shape.points.map(([x, y]) => [round(x), round(y)]) }));
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size.width} ${size.height}">`,
    `<metadata>${escape(JSON.stringify(saved))}</metadata>`,
    '<rect width="100%" height="100%" fill="#ffffff"/>',
    '<g fill="none" stroke-linecap="round" stroke-linejoin="round">',
    ...drawn,
    '</g>',
    '</svg>',
    '',
  ].join('\n');
}

function isShape(value: any): value is Shape {
  return (
    tools.includes(value?.tool) &&
    value.ink in inks &&
    Number.isFinite(value.width) &&
    Array.isArray(value.points) &&
    value.points.length > 0 &&
    value.points.every(
      (point: unknown) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite),
    ) &&
    (value.tool !== 'text' || typeof value.text === 'string')
  );
}

/** Reads only the saved shapes, so nothing else in the file can run or load. */
export function fromSvg(svg: string): Shape[] {
  const found = svg.match(/<metadata>([\s\S]*?)<\/metadata>/);
  try {
    const shapes: unknown = JSON.parse(unescape(found?.[1] ?? ''));
    return Array.isArray(shapes) ? shapes.filter(isShape) : [];
  } catch {
    return [];
  }
}

export const sketchLink = (id: string) => `![Sketch](../.sketches/${id}.svg)`;

export function sketchId(address: string) {
  return address.match(/^\.\.\/\.sketches\/([\w-]+)\.svg$/)?.[1] ?? null;
}
