import { expect, test } from 'bun:test';
import type { Note } from '../types';
import { buildReport, forWebsite, leftToFill, picturesOf } from './report';
import { allTemplates } from './templates';

const note = (title: string, body: string, more: Partial<Note> = {}) =>
  ({ title, body, kind: 'note', status: 'none', ...more }) as Note;

const request = '```http\nPOST /teams HTTP/1.1\nHost: app.test\n\n{}\n```';

test('notes become steps, a summary and proof', () => {
  const report = buildReport([
    note('Create two accounts', ''),
    note('Members join at once', `${request}\n\nThe member is added right away.\n\n![Screenshot](../.images/a-1.png)`, {
      kind: 'request',
      status: 'worked',
    }),
    note('Server log', '```text\nadded\n```', { kind: 'output' }),
  ]);
  expect(report).toStartWith('# Members join at once\n\n- **Target:** app.test');
  expect(report).toContain('## Summary\n\nThe member is added right away.');
  expect(report).toContain('1. **Create two accounts**\n\n2. **Send this request**\n\n   ```http\n   POST /teams');
  expect(report).toContain('## Proof\n\n**Server log**\n\n```text\nadded\n```\n\n![Screenshot](../.images/a-1.png)');
  expect(report.match(/right away/g)).toHaveLength(1);
  expect(leftToFill(report)).toBe(2);
});

test('headings of a finding are used as they are', () => {
  const report = buildReport([
    note(
      'IDOR',
      '## Summary\n\nWrong.\n\n## Steps to reproduce\n\n1. Log in\n2. Open it\n\n## Impact\n\nAll data.\n\n## Fix\n\nCheck it.',
    ),
  ]);
  expect(report).toContain('## Steps to reproduce\n\n1. Log in\n2. Open it\n\n## Impact\n\nAll data.');
  expect(report).toContain('## Suggested fix\n\nCheck it.');
});

test('type and severity come from the chips, and links become plain titles', () => {
  const report = buildReport([note('Leak', 'See [[Login token]].', { weakness: 'XSS', severity: 'high' })]);
  expect(report).toContain('- **Type:** XSS\n- **Severity:** High\n\n## Summary\n\nSee Login token.');
});

test('an untouched template leaves everything to fill in', () => {
  const finding = allTemplates([]).find((template) => template.name === 'Finding')!;
  expect(leftToFill(buildReport([note('Empty', finding.body)]))).toBe(6);
});

test('code that looks like headings or pictures stays in its block', () => {
  const code = '```bash\n# Impact\n\n![x](../.images/a.png)\n```';
  const report = buildReport([note('Script', code)]);
  expect(report).toContain('   # Impact\n\n   ![x](../.images/a.png)');
  expect(report).toContain('## Impact\n\nTo fill in:');
});

test('local pictures become attachments', () => {
  const text = '![Screenshot](../.images/a-1.png) ![Sketch](../.sketches/b.svg) ![x](https://a.test/x.png)';
  expect(picturesOf(text)).toHaveLength(2);
  expect(forWebsite(text)).toBe('(See attachment a-1.png) (See attachment b.svg) ![x](https://a.test/x.png)');
});

test('a saved template replaces the built-in one', () => {
  const saved = { name: 'finding', body: 'mine' };
  const names = allTemplates([saved]).map((template) => template.name);
  expect(names).toEqual(['New target', 'Reverse engineering a function', 'finding']);
  expect(allTemplates([saved], false)).toEqual([saved]);
});
