import { expect, test } from 'bun:test';
import type { Note, Project } from '../types';
import { about, answer, greeting, promptFor, related } from './mascot';

const note = (title: string, fields: Partial<Note> = {}) =>
  ({ title, body: '', weakness: '', status: 'none', plan: 'none', due: '', pending: false, changed_by: '', updated: '', ...fields }) as Note;

const team = note('Changing the team id in the URL', { status: 'dead-end' });
const invite = note('How invites are supposed to work');
const feed = note('The live feed', { body: 'Join a team first.' });

test('finds close notes without needing every word', () => {
  expect(related('Did I try changing ids on teams?', [feed, invite, team])).toEqual([team, feed]);
  expect(related('expired invite', [team, invite])).toEqual([invite]);
  expect(related('did I try this?', [team, invite])).toEqual([]);
});

test('warns about dead ends', () => {
  expect(answer('team id', [team]).text).toContain('dead end');
  expect(answer('invite', [invite]).text).not.toContain('dead end');
  expect(answer('sql injection', [team]).notes).toEqual([]);
});

test('answers the fixed questions', () => {
  expect(about('What failed?', [team, invite]).notes).toEqual([team]);
  expect(about('What worked?', [team]).notes).toEqual([]);
});

test('says the most important thing first', () => {
  expect(greeting([]).mood).toBe('sleepy');
  expect(greeting([note('a', { pending: true })]).text).toBe('Your AI left you 1 note to review.');
  expect(greeting([note('a', { changed_by: 'Codex' })], false).mood).toBe('calm');
  expect(greeting([note('a', { due: '2020-01-01' })]).text).toBe('1 note is due.');
  expect(greeting([note('a', { status: 'worked' })]).mood).toBe('happy');
});

test('the prompt names the project', () => {
  expect(promptFor('What now?', { id: 'acme' } as Project)).toContain('"acme"');
});
