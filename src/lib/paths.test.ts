import { expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { findPaths, remarkPaths } from './paths';

const found = (text: string) => findPaths(text).flatMap(({ path }) => path ?? []);

const html = (text: string) =>
  renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm, remarkPaths] }, text));

test('finds paths with and without quotes', () => {
  expect(found('"C:\\Users\\Me\\My notes\\poc.js"')).toEqual(['C:\\Users\\Me\\My notes\\poc.js']);
  expect(found('See C:\\tools\\a-b.js, then (D:/data/x.txt).')).toEqual(['C:\\tools\\a-b.js', 'D:/data/x.txt']);
  expect(found('It is in C:\\tools\\a.js.')).toEqual(['C:\\tools\\a.js']);
  expect(found('C:\\src\\main.ts:42')).toEqual(['C:\\src\\main.ts']);
});

test('leaves web addresses, network shares and other text alone', () => {
  expect(found('https://a.test/x http://c:/x \\\\server\\share\\x.js note: a/b C: D:\\')).toEqual([]);
});

test('keeps backslashes that markdown would drop', () => {
  expect(html('Open C:\\work\\.git\\_x\\config now\\!')).toBe(
    '<p>Open <a href="#" data-path="C:\\work\\.git\\_x\\config">C:\\work\\.git\\_x\\config</a> now!</p>',
  );
});

test('works in lists, quotes and inline code, but not in code blocks or links', () => {
  expect(html('> first\n> C:\\a\\b.js')).toContain('first\n<a href="#" data-path="C:\\a\\b.js">');
  expect(html('- [ ] run `C:\\a\\b.js`')).toContain('<a href="#" data-path="C:\\a\\b.js"><code>');
  expect(html('```\nC:\\a\\b.js\n```')).not.toContain('data-path');
  expect(html('[C:\\a\\b.js](https://a.test)')).not.toContain('data-path');
});
