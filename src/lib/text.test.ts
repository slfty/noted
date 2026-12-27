import { expect, test } from 'bun:test';
import type { Note } from '../types';
import { snippet, splitTitle } from './text';

test('a short first line becomes the title', () => {
  expect(splitTitle('# Login works\n\nWith both accounts')).toEqual({
    title: 'Login works',
    body: 'With both accounts',
  });
  expect(splitTitle('Just one line')).toEqual({ title: 'Just one line', body: '' });
});

test('code and long lines stay in the text', () => {
  const code = '```http\nGET / HTTP/1.1\n```';
  const long = 'word '.repeat(40);
  expect(splitTitle(code)).toEqual({ title: '', body: code });
  expect(splitTitle(long)).toEqual({ title: '', body: long });
});

test('the list shows plain text without repeating the title', () => {
  const note = { title: 'Login works', body: 'Login works\n\n- use `admin` and **[docs](https://a.test)**' } as Note;
  expect(snippet(note)).toBe('use admin and docs');
  const tasks = { title: 'Plan', body: '- [ ] one\n- [x] two\n\n![Sketch](../.sketches/1.svg)' } as Note;
  expect(snippet(tasks)).toBe('one two');
  const request = { title: 'Invite', body: '```http\nAuthorization: secret\n```\n\nIt worked' } as Note;
  expect(snippet(request)).toBe('It worked');
});
