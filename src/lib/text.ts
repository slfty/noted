import type { Note } from '../types';

/** Uses a short first line as the title and keeps the rest as text. */
export function splitTitle(text: string) {
  const [first, ...rest] = text.trimStart().split('\n');
  const title = first.replace(/^#+\s*/, '').trim();
  if (!title || /^(```|!\[)/.test(title) || title.length > 90) return { title: '', body: text };
  return { title, body: rest.join('\n').trimStart() };
}

/** One line of plain text for the note list. Code only shows when there is nothing else. */
export function snippet(note: Note) {
  const words = note.body.replace(/^(`{3,}).*\n[\s\S]*?^\1$/gm, '');
  const text = (words.trim() ? words : note.body)
    .replace(/^`{3,}.*$/gm, '')
    .replace(/^\s*(#+|>|[-*+]( \[[ xX]\])?|\d+\.)\s+/gm, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const rest = text.startsWith(note.title) ? text.slice(note.title.length).trim() : text;
  return rest.slice(0, 120);
}
