// a path may contain spaces only when it has quotes around it
const paths =
  /"([a-z]:[\\/][^"<>|?*:\n]+)"|'([a-z]:[\\/][^'"<>|?*:\n]+)'|(?<![\w/\\])([a-z]:[\\/][^\s"'`<>|?*:,;()[\]]+)/gi;

type Piece = { text: string; path?: string };

/** Splits text into plain parts and Windows paths. */
export function findPaths(text: string): Piece[] {
  const pieces: Piece[] = [];
  let end = 0;
  for (const match of text.matchAll(paths)) {
    const found = match[1] ?? match[2] ?? match[3].replace(/[.!]+$/, '');
    const start = match.index + (match[3] ? 0 : 1);
    if (start > end) pieces.push({ text: text.slice(end, start) });
    pieces.push({ text: found, path: found });
    end = start + found.length;
  }
  if (end < text.length) pieces.push({ text: text.slice(end) });
  return pieces;
}

const unescape = (text: string) => text.replace(/\\([!-/:-@[-`{-~])/g, '$1');

interface Node {
  type: string;
  value?: string;
  children?: Node[];
  url?: string;
  data?: object;
  position?: { start: { offset?: number }; end: { offset?: number } };
}

const link = (path: string, child: Node): Node => ({
  type: 'link',
  url: '#',
  data: { hProperties: { dataPath: path } },
  children: [child],
});

/** Markdown drops some backslashes, so lines with a path are read from the source. */
function linkText(node: Node, source: string): Node[] {
  const shown = node.value!.split('\n');
  const raw = source.slice(node.position?.start.offset ?? 0, node.position?.end.offset ?? 0).split('\n');
  const pieces = shown.flatMap((line, index) => {
    const original = raw.length === shown.length ? raw[index].replace(/^[\s>]+/, index ? '' : '$&') : line;
    const found = findPaths(original);
    const parts = found.some(({ path }) => path)
      ? found.map((piece) => (piece.path ? piece : { text: unescape(piece.text) }))
      : [{ text: line }];
    return index ? [{ text: '\n' }, ...parts] : parts;
  });
  return pieces.map(({ text, path }: Piece) => {
    const child = { type: 'text', value: text };
    return path ? link(path, child) : child;
  });
}

/** Turns paths in normal text and in inline code into links. */
export function remarkPaths() {
  return (tree: Node, file: { value: unknown }) => {
    const source = String(file.value);
    const visit = (parent: Node) => {
      parent.children = parent.children?.flatMap((node) => {
        if (node.type === 'link' || node.type === 'linkReference') return [node];
        if (node.type === 'text') return linkText(node, source);
        if (node.type === 'inlineCode') {
          const [only, more] = findPaths(node.value!);
          return [only?.path && !more ? link(only.path, node) : node];
        }
        visit(node);
        return [node];
      });
    };
    visit(tree);
  };
}
