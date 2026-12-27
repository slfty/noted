import { expect, test } from 'bun:test';
import { diffLines } from './diff';

test('shows changed lines with a little text around them', () => {
  expect(diffLines('1\n2\n3\n4\n5\n6', '1\n2\n3\nfour\n5\n6\n')).toBe('  …\n  2\n  3\n- 4\n+ four\n  5\n  6');
});

test('finds several changes', () => {
  expect(diffLines('a\nb\nc', 'b\nx\nc\nd')).toBe('- a\n  b\n+ x\n  c\n+ d');
});

test('is empty when nothing changed', () => {
  expect(diffLines('a\nb', 'a\nb\n')).toBe('');
});
