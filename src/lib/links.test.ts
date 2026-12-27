import { expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Note } from '../types';
import { findNote, linkedFrom, linkName, remarkNotes, suggestNotes, unfinishedLink, withoutLinks } from './links';
import { remarkPaths } from './paths';

const note = (id: string, title: string, body = '') => ({ id, title, body, updated: id }) as Note;

const html = (text: string) =>
  renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm, remarkPaths, remarkNotes] }, text));

const titles = ['The `publishTeam` *feed*', 'https://a.test/x [draft] | b_c', 'POST /api/teams (2)', 'Größe von @me'];

test('every title can be linked and found again', () => {
  const notes = titles.map((title, index) => note(String(index), title));
  for (const [index, title] of titles.entries()) {
    const name = linkName(title);
    expect(html(`See [[${name}]].`)).toBe(`<p>See <a href="#" data-note="${name}">${name}</a>.</p>`);
    expect(findNote(notes, name)?.id).toBe(String(index));
  }
});

test('code and shell tests are not links', () => {
  expect(html('`[[a]]` and [[ -f x ]] and [[]]')).toBe('<p><code>[[a]]</code> and [[ -f x ]] and [[]]</p>');
  expect(html('```\n[[a]]\n```')).not.toContain('<a');
});

test('links work next to paths', () => {
  expect(html('C:\\a\\b.js and [[x]]')).toBe(
    '<p><a href="#" data-path="C:\\a\\b.js">C:\\a\\b.js</a> and <a href="#" data-note="x">x</a></p>',
  );
});

test('knows which notes link here', () => {
  const target = note('1', 'Login token');
  const notes = [target, note('2', 'a', 'see [[login TOKEN]]'), note('3', 'b', 'login token')];
  expect(linkedFrom(notes, target).map(({ id }) => id)).toEqual(['2']);
});

test('suggests notes while a link is typed', () => {
  expect(unfinishedLink('see [[log', 9)).toBe('log');
  expect(unfinishedLink('see [[log]] x', 13)).toBeNull();
  const notes = [note('1', 'Login token'), note('2', 'Token leak'), note('3', 'Other')];
  expect(suggestNotes(notes, 'tok').map(({ id }) => id)).toEqual(['2', '1']);
  expect(suggestNotes(notes, 'tok log').map(({ id }) => id)).toEqual(['1']);
  expect(suggestNotes(notes, '')).toHaveLength(3);
});

test('text that leaves the app keeps only the titles', () => {
  expect(withoutLinks('see [[Login token]]')).toBe('see Login token');
});
