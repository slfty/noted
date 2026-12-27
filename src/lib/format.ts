export type Format =
  | 'heading'
  | 'bold'
  | 'italic'
  | 'strike'
  | 'bullets'
  | 'numbers'
  | 'tasks'
  | 'quote'
  | 'code'
  | 'block'
  | 'link'
  | 'table'
  | 'line';

/** Replaces the text from start to end, then selects a part of the result. */
export interface Edit {
  start: number;
  end: number;
  text: string;
  select: [number, number];
}

const marks = { bold: '**', italic: '_', strike: '~~', code: '`' };
const prefix = /^(\s*)(- \[[ xX]\] |[-*+] |\d+\. |> )/;

const lists = {
  bullets: { test: /^\s*[-*+] (?!\[[ xX]\] )/, make: () => '- ' },
  numbers: { test: /^\s*\d+\. /, make: (index: number) => `${index + 1}. ` },
  tasks: { test: /^\s*- \[[ xX]\] /, make: () => '- [ ] ' },
  quote: { test: /^\s*> /, make: () => '> ' },
};

function wrap(value: string, start: number, end: number, mark: string): Edit {
  const size = mark.length;
  // spaces at the edges would break the markup
  while (start < end && /\s/.test(value[start])) start++;
  while (end > start && /\s/.test(value[end - 1])) end--;
  const text = value.slice(start, end);

  if (value.slice(start - size, start) === mark && value.slice(end, end + size) === mark) {
    return { start: start - size, end: end + size, text, select: [start - size, end - size] };
  }
  if (text.length > size * 2 && text.startsWith(mark) && text.endsWith(mark)) {
    return { start, end, text: text.slice(size, -size), select: [start, end - size * 2] };
  }
  return { start, end, text: mark + text + mark, select: [start + size, end + size] };
}

function wholeLines(value: string, start: number, end: number) {
  const next = value.indexOf('\n', end);
  return { start: value.lastIndexOf('\n', start - 1) + 1, end: next < 0 ? value.length : next };
}

/** Changes whole lines. One line keeps the cursor behind it, several stay selected. */
function changeLines(value: string, from: number, to: number, change: (lines: string[]) => string[]): Edit {
  const { start, end } = wholeLines(value, from, to);
  const lines = value.slice(start, end).split('\n');
  const text = change(lines).join('\n');
  const last = start + text.length;
  return { start, end, text, select: [lines.length > 1 ? start : last, last] };
}

function list(value: string, start: number, end: number, kind: keyof typeof lists) {
  const { test, make } = lists[kind];
  return changeLines(value, start, end, (lines) => {
    const filled = lines.filter((line) => line.trim());
    const remove = filled.length > 0 && filled.every((line) => test.test(line));
    let index = 0;
    return lines.map((line) => {
      if (!line.trim() && lines.length > 1) return line;
      const plain = line.replace(prefix, '$1');
      if (remove) return plain;
      const space = plain.match(/^\s*/)![0];
      return space + make(index++) + plain.slice(space.length);
    });
  });
}

function heading(value: string, start: number, end: number) {
  return changeLines(value, start, end, (lines) =>
    lines.map((line) => {
      const [, signs = '', text] = line.match(/^(#{1,6})?\s*(.*)$/)!;
      return signs.length >= 3 ? text : `${'#'.repeat(signs.length + 1)} ${text}`;
    }),
  );
}

/** Puts something on lines of its own. */
function insertBlock(value: string, start: number, end: number, text: string, select: [number, number]): Edit {
  const before = value.slice(0, start);
  const gap = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const after = value.slice(end).startsWith('\n') ? '\n' : '\n\n';
  const offset = start + gap.length;
  return { start, end, text: gap + text + after, select: [offset + select[0], offset + select[1]] };
}

export function format(value: string, start: number, end: number, kind: Format): Edit {
  const text = value.slice(start, end);
  switch (kind) {
    case 'bold':
    case 'italic':
    case 'strike':
    case 'code':
      return wrap(value, start, end, marks[kind]);
    case 'heading':
      return heading(value, start, end);
    case 'block':
      return insertBlock(value, start, end, `\`\`\`\n${text}\n\`\`\``, [4, 4 + text.length]);
    case 'link': {
      if (/^https?:\/\/\S+$/.test(text)) {
        return { start, end, text: `[](${text})`, select: [start + 1, start + 1] };
      }
      const address = start + text.length + 3;
      return { start, end, text: `[${text}](https://)`, select: [address, address + 8] };
    }
    case 'table':
      return insertBlock(value, start, end, '| Name | Value |\n| --- | --- |\n|  |  |', [2, 6]);
    case 'line':
      return insertBlock(value, start, end, '---', [5, 5]);
    default:
      return list(value, start, end, kind);
  }
}

const inCode = (before: string) => (before.match(/^\s*(```|~~~)/gm)?.length ?? 0) % 2 === 1;

/** Enter in a list starts the next item. On an empty item it ends the list. */
export function continueList(value: string, position: number): Edit | null {
  const start = value.lastIndexOf('\n', position - 1) + 1;
  const found = value.slice(start, position).match(prefix);
  if (!found || inCode(value.slice(0, start))) return null;

  const [whole, space, sign] = found;
  const { end } = wholeLines(value, position, position);
  if (!value.slice(start + whole.length, end).trim()) {
    return { start, end, text: '', select: [start, start] };
  }
  const number = sign.match(/^\d+/);
  const next = number ? `${Number(number[0]) + 1}. ` : sign.replace(/\[[xX]\]/, '[ ]');
  const text = `\n${space}${next}`;
  return { start: position, end: position, text, select: [position + text.length, position + text.length] };
}

/** Tab moves list items in, Shift+Tab moves them out. */
export function indent(value: string, start: number, end: number, out: boolean): Edit | null {
  const line = wholeLines(value, start, start);
  if (!prefix.test(value.slice(line.start, line.end))) return null;
  return changeLines(value, start, end, (lines) =>
    lines.map((item) => (out ? item.replace(/^ {1,2}/, '') : `  ${item}`)),
  );
}

/** Ticks or clears the checkbox on a line. Lines count from 1. */
export function toggleTask(text: string, line: number) {
  const lines = text.split('\n');
  lines[line - 1] = lines[line - 1]?.replace(/\[([ xX])\]/, (_, mark) => (mark === ' ' ? '[x]' : '[ ]')) ?? '';
  return lines.join('\n');
}

export function countWords(text: string) {
  const words = text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, (link, label) => (link.startsWith('!') ? '' : label));
  return words.match(/[\p{L}\p{N}]+(?:['’._-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}
