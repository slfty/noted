import type { Note, Project } from '../types';
import { dueText } from './dates';

export type Mood = 'calm' | 'happy' | 'curious' | 'sleepy';

export interface Answer {
  text: string;
  notes: Note[];
}

// words that say nothing about what a note is about
const filler = new Set(
  'a an and any are at be been can could did do does for from had has have how i if in is it its me my not of on or should so that the then there this to tried try trying was we were what when where which who why will with would you your'.split(
    ' ',
  ),
);

/** Short forms, so "invites" finds "invite" and "changing" finds "changed". */
const stem = (word: string) => (word.length > 4 ? word.replace(/(ing|ed|es|e|s)$/, '') : word);

export const wordsOf = (text: string) => [
  ...new Set(
    (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => word.length > 1 && !filler.has(word)).map(stem),
  ),
];

/** Notes that share words with the question, the closest first. Not every word has to match. */
export function related(question: string, notes: Note[], most = 4) {
  const asked = wordsOf(question);
  return notes
    .map((note) => {
      const title = new Set(wordsOf(note.title));
      const body = new Set(wordsOf(`${note.body} ${note.weakness}`));
      const score = asked.reduce((sum, word) => sum + (title.has(word) ? 3 : body.has(word) ? 1 : 0), 0);
      return { note, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, most)
    .map(({ note }) => note);
}

export function answer(question: string, notes: Note[]): Answer {
  const found = related(question, notes);
  if (!found.length) return { text: "I can't find anything like that in this project.", notes: [] };
  const failed = found.filter((note) => note.status === 'dead-end').length;
  if (failed) return { text: 'Careful, something close to this was a dead end.', notes: found };
  return { text: found.length === 1 ? 'This note looks close.' : 'These notes look close.', notes: found };
}

export const topics = ['Where was I?', 'What failed?', 'What worked?'] as const;
export type Topic = (typeof topics)[number];

export function about(topic: Topic, notes: Note[]): Answer {
  const pick = (status: Note['status']) =>
    notes.filter((note) => note.status === status).sort((a, b) => b.updated.localeCompare(a.updated));
  const say = (found: Note[], some: string, none: string) => ({ text: found.length ? some : none, notes: found.slice(0, 5) });
  if (topic === 'What failed?') return say(pick('dead-end'), "Don't try these again:", 'No dead ends so far.');
  if (topic === 'What worked?') return say(pick('worked'), 'These worked:', 'Nothing is marked as worked yet.');
  return say(pick('next'), 'You wanted to do this next:', 'No next steps yet. Mark a note as one and I will remember it.');
}

const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** What the mascot says first, and how it looks while it does. */
export function greeting(notes: Note[], aiEdits = true): { text: string; mood: Mood } {
  const kept = notes.filter((note) => !note.pending);
  const waiting = notes.filter((note) => note.pending || (aiEdits && note.changed_by)).length;
  if (waiting) return { text: `Your AI left you ${count(waiting, 'note', 'notes')} to review.`, mood: 'curious' };
  if (!kept.length) return { text: "It's quiet here. Write a note and I'll remember it.", mood: 'sleepy' };
  const late = kept.filter((note) => note.due && note.plan !== 'done' && dueText(note.due).days <= 0).length;
  if (late) return { text: `${count(late, 'note is', 'notes are')} due.`, mood: 'curious' };
  if (kept.some((note) => note.status === 'worked')) return { text: 'Some things worked here. What are you trying next?', mood: 'happy' };
  return { text: 'What are you trying next?', mood: 'calm' };
}

/** Text for a connected AI. It has to look things up itself, so nothing from the notes is in it. */
export const promptFor = (question: string, project: Project) =>
  `Use the Noted tools. Call where_was_i for the project "${project.id}", then search and read the notes that matter for this question:

${question}

Tell me which dead ends are close to it, and suggest what to try that I haven't tried yet.`;
