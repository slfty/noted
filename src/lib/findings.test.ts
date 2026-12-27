import { expect, test } from 'bun:test';
import type { Note } from '../types';
import { findingText, groupFindings, isUnanswered, reportChange } from './findings';

const finding = (title: string, more: Partial<Note>) =>
  ({ title, weakness: 'XSS', severity: '', report: '', remind: '', reported: '', created: '1', ...more }) as Note;

test('what still needs a report comes first, the worst on top', () => {
  const groups = groupFindings([
    finding('sent', { report: 'reported', severity: 'critical' }),
    finding('unknown', {}),
    finding('low', { severity: 'low' }),
    finding('high', { severity: 'high' }),
  ]);
  expect(groups.map(({ report, notes }) => [report, ...notes.map(({ title }) => title)])).toEqual([
    ['', 'high', 'low', 'unknown'],
    ['reported', 'sent'],
  ]);
});

test('only sent reports wait for an answer', () => {
  expect(isUnanswered({ report: 'reported', remind: '2026-12-20' }, '2026-12-20')).toBe(true);
  expect(isUnanswered({ report: 'reported', remind: '2026-12-21' }, '2026-12-20')).toBe(false);
  expect(isUnanswered({ report: 'confirmed', remind: '2026-12-01' }, '2026-12-20')).toBe(false);
  expect(isUnanswered({ report: 'reported', remind: '' }, '2026-12-20')).toBe(false);
});

test('sending a report sets its days, and an answer ends the reminder', () => {
  const sent = reportChange('reported', { reported: '' });
  expect(sent.remind! > sent.reported!).toBe(true);
  expect(reportChange('reported', { reported: '2026-01-02' }).reported).toBe('2026-01-02');
  expect(reportChange('confirmed', { reported: '2026-01-02' })).toEqual({ report: 'confirmed', remind: '' });
});

test('findings read like a sentence', () => {
  expect(findingText(finding('a', { severity: 'high', report: 'fixed' }))).toBe('High XSS, fixed');
  expect(findingText(finding('a', { weakness: '' }))).toBe('not reported');
});
