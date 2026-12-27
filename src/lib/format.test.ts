import { expect, test } from 'bun:test';
import { continueList, countWords, type Edit, type Format, format, indent, toggleTask } from './format';

const apply = (value: string, edit: Edit) => value.slice(0, edit.start) + edit.text + value.slice(edit.end);

/** Formats the part between the two bars and marks the new selection the same way. */
function run(marked: string, kind: Format) {
  const start = marked.indexOf('|');
  const end = marked.lastIndexOf('|') - 1;
  const value = marked.replaceAll('|', '');
  const edit = format(value, start, end, kind);
  const result = apply(value, edit);
  const [from, to] = edit.select;
  return `${result.slice(0, from)}|${result.slice(from, to)}|${result.slice(to)}`;
}

test('bold, italic and code switch on and off', () => {
  expect(run('a |word| here', 'bold')).toBe('a **|word|** here');
  expect(run('a **|word|** here', 'bold')).toBe('a |word| here');
  expect(run('a |**word**| here', 'bold')).toBe('a |word| here');
  expect(run('a |word |here', 'italic')).toBe('a _|word|_ here');
  expect(run('||', 'code')).toBe('`||`');
});

test('lists change whole lines and switch off again', () => {
  expect(run('|one\ntwo|', 'bullets')).toBe('|- one\n- two|');
  expect(run('|- one\n- two|', 'numbers')).toBe('|1. one\n2. two|');
  expect(run('|1. one\n2. two|', 'tasks')).toBe('|- [ ] one\n- [ ] two|');
  expect(run('|- [ ] one\n- [x] two|', 'bullets')).toBe('|- one\n- two|');
  expect(run('|- one\n- two|', 'bullets')).toBe('|one\ntwo|');
  expect(run('||', 'tasks')).toBe('- [ ] ||');
});

test('headings go through three sizes', () => {
  expect(run('||Title', 'heading')).toBe('# Title||');
  expect(run('## Title||', 'heading')).toBe('### Title||');
  expect(run('### Title||', 'heading')).toBe('Title||');
});

test('blocks get their own lines and links select the address', () => {
  expect(run('text||', 'line')).toBe('text\n\n---\n\n||');
  expect(run('|x = 1|', 'block')).toBe('```\n|x = 1|\n```\n\n');
  expect(run('see |docs|', 'link')).toBe('see [docs](|https://|)');
  expect(run('|https://a.test|', 'link')).toBe('[||](https://a.test)');
});

test('enter continues a list and ends it on an empty item', () => {
  const next = (value: string) => {
    const edit = continueList(value, value.length);
    return edit && apply(value, edit);
  };
  expect(next('- one')).toBe('- one\n- ');
  expect(next('  9. nine')).toBe('  9. nine\n  10. ');
  expect(next('- [x] done')).toBe('- [x] done\n- [ ] ');
  expect(next('- one\n- ')).toBe('- one\n');
  expect(next('plain')).toBeNull();
  expect(next('```diff\n- old')).toBeNull();
});

test('tab moves list items', () => {
  expect(apply('- one', indent('- one', 5, 5, false)!)).toBe('  - one');
  expect(apply('  - one', indent('  - one', 7, 7, true)!)).toBe('- one');
  expect(indent('plain', 0, 0, false)).toBeNull();
});

test('tasks can be ticked and words counted', () => {
  expect(toggleTask('a\n- [ ] b\n- [x] c', 2)).toBe('a\n- [x] b\n- [x] c');
  expect(toggleTask('- [x] c', 1)).toBe('- [ ] c');
  expect(countWords("It's a `test` über 12.5 things")).toBe(6);
  expect(countWords('see [the docs](https://a.test/x) ![Sketch](../.sketches/1.svg)')).toBe(3);
});
