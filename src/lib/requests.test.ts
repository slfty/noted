import { expect, test } from 'bun:test';
import { readRequest } from '../paste';
import { isAsset, readRequests, requestNotes } from './requests';

const entry = (url: string, more: object = {}, response: object = {}) => ({
  request: { method: 'GET', url, httpVersion: 'h2', headers: [{ name: ':path', value: '/' }], ...more },
  response: { status: 200, statusText: 'OK', httpVersion: 'h2', headers: [], content: {}, ...response },
});
const har = (...entries: object[]) => JSON.stringify({ log: { entries } });

test('a har file becomes notes the app can show as requests', () => {
  const post = { method: 'POST', postData: { text: '{"a":1}' } };
  const answer = { content: { text: btoa('hello'), encoding: 'base64' } };
  const [found] = readRequests(har(entry('https://app.test/teams?x=1', post, answer)));
  const [note] = requestNotes([found]);
  expect(note.title).toBe('POST /teams');
  const request = readRequest(note.body)!;
  expect(request).toMatchObject({ method: 'POST', target: '/teams?x=1', host: 'app.test', body: '{"a":1}' });
  expect(request.headers).toEqual([['Host', 'app.test']]);
  expect(request.rest).toBe('**Response**\n\n```http\nHTTP/2 200 OK\n\nhello\n```');
});

test('binary and very long bodies stay out', () => {
  const [binary, long] = readRequests(
    har(
      entry('https://app.test/a', {}, { content: { text: btoa('\x89PNG\0\xff'), encoding: 'base64' } }),
      entry('https://app.test/b', {}, { content: { text: 'x'.repeat(50_000) } }),
    ),
  );
  expect(binary.response).toEndWith('(binary data left out)');
  expect(long.response.length).toBeLessThan(21_000);
  expect(long.response).toEndWith('(shortened)');
});

test('the same request twice gets two titles', () => {
  const notes = requestNotes(readRequests(har(entry('https://app.test/a'), entry('https://app.test/a?b'))));
  expect(notes.map(({ title }) => title)).toEqual(['GET /a', 'GET /a (2)']);
});

test('pictures and scripts are recognized', () => {
  const found = readRequests(har(entry('https://app.test/x/logo.PNG?v=1'), entry('https://app.test/api.json')));
  expect(found.map(isAsset)).toEqual([true, false]);
});

test('other files are refused in plain words', () => {
  for (const text of ['', 'hello', '{}', '[1]']) expect(() => readRequests(text)).toThrow('not a HAR file');
});
