import { expect, test } from 'bun:test';
import { fence, readRequest, recognize } from './paste';

const request = 'POST /login HTTP/1.1\r\nHost: a.test\r\nX-Time: 10:30\r\n\r\n{"a":1}\r\n\r\nlast';

test('a request keeps its headers and body', () => {
  const pasted = recognize(request);
  expect(pasted?.kind).toBe('request');
  const parsed = readRequest(`${pasted?.text}\n\nmy comment`);
  expect(parsed).toMatchObject({ method: 'POST', target: '/login', host: 'a.test', rest: 'my comment' });
  expect(parsed?.headers).toContainEqual(['X-Time', '10:30']);
  expect(parsed?.body).toBe('{"a":1}\n\nlast');
});

test('common developer text is recognized', () => {
  expect(recognize('curl https://a.test')?.label).toBe('curl command');
  expect(recognize('{"a":1}')?.text).toContain('"a": 1');
  expect(recognize('diff --git a/x b/x')?.label).toBe('diff');
  expect(recognize('TypeError: no\n    at run (app.js:3:1)')?.kind).toBe('output');
  expect(recognize('Traceback:\n  File "a.py", line 3')?.kind).toBe('output');
});

test('normal writing is left alone', () => {
  for (const text of [
    'Hello there',
    'GET some rest',
    'look at this\nand at that',
    '[a link](https://a.test)',
    '{not json}',
    '',
  ]) {
    expect(recognize(text)).toBeNull();
  }
});

test('big ids in json are not changed', () => {
  expect(recognize('{"id":12345678901234567890}')?.text).toContain('12345678901234567890');
});

test('a fence survives backticks inside', () => {
  expect(fence('http', 'a ``` b').startsWith('````http')).toBe(true);
});

test('an ordinary note is not a request', () => {
  expect(readRequest('```js\nlet a\n```')).toBeNull();
  expect(readRequest('```http\nnonsense\n```')).toBeNull();
});
