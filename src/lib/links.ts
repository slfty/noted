import type { Note } from '../types';

const links = /\[\[(?!\s)([^[\]|\n]+)\]\]/g;

/** Links find a note even when marks or capitals in its title differ. */
export const linkKey = (title: string) =>
  title
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(' ');

/** A title without the characters that mean something in Markdown or in a link. */
export const linkName = (title: string) =>
  title
    .replaceAll('://', ' ')
    .replaceAll('www.', 'www ')
    .replace(/[[\]|*_`~<>\\@]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function findNote(notes: Note[], title: string) {
  const key = linkKey(title);
  return key ? notes.find((note) => !note.pending && linkKey(note.title) === key) : undefined;
}

/** Notes with a link to this one. */
export function linkedFrom(notes: Note[], note: Note) {
  const key = linkKey(note.title);
  if (!key) return [];
  return notes.filter(
    (other) => other.id !== note.id && [...other.body.matchAll(links)].some(([, title]) => linkKey(title) === key),
  );
}

/** Keeps only the titles, for text that leaves the app. */
export const withoutLinks = (text: string) => text.replace(links, '$1');

/** The words after [[ when the cursor is inside an unfinished link. */
export const unfinishedLink = (text: string, cursor: number) =>
  text.slice(0, cursor).match(/\[\[([^[\]|\n]{0,80})$/)?.[1] ?? null;

/** Notes to suggest while a link is typed. The words can be anywhere in the title. */
export function suggestNotes(notes: Note[], typed: string) {
  const words = linkKey(typed).split(' ');
  return notes
    .filter((note) => !note.pending && linkKey(note.title))
    .filter((note) => words.every((word) => linkKey(note.title).includes(word)))
    .toSorted((a, b) => b.updated.localeCompare(a.updated))
    .slice(0, 6);
}

interface Node {
  type: string;
  value?: string;
  children?: Node[];
  url?: string;
  data?: object;
}

function split(text: string): Node[] {
  const nodes: Node[] = [];
  let end = 0;
  for (const match of text.matchAll(links)) {
    if (match.index > end) nodes.push({ type: 'text', value: text.slice(end, match.index) });
    nodes.push({
      type: 'link',
      url: '#',
      data: { hProperties: { dataNote: match[1] } },
      children: [{ type: 'text', value: match[1] }],
    });
    end = match.index + match[0].length;
  }
  if (end < text.length) nodes.push({ type: 'text', value: text.slice(end) });
  return nodes;
}

/** Turns [[title]] into links. Code stays as it is. */
export function remarkNotes() {
  const visit = (parent: Node) => {
    parent.children = parent.children?.flatMap((node) => {
      if (node.type === 'link' || node.type === 'linkReference') return [node];
      if (node.type === 'text') return split(node.value!);
      visit(node);
      return [node];
    });
  };
  return visit;
}
