import { type Note, severityLabels } from '../types';
import { withoutLinks } from './links';
import { pictureName } from './pictures';
import { sketchId } from './sketch';

type Part = 'summary' | 'steps' | 'impact' | 'proof' | 'fix';
type Source = Pick<Note, 'title' | 'body' | 'kind' | 'status'> & Partial<Pick<Note, 'weakness' | 'severity'>>;

const names: Record<Part, RegExp> = {
  summary: /^(summary|description|overview)$/i,
  steps: /^(steps|steps to reproduce|reproduction|how to reproduce)$/i,
  impact: /^impact$/i,
  proof: /^(proof|proof of concept|poc|evidence)$/i,
  fix: /^((suggested )?fix|remediation|recommendation)$/i,
};

const missing = 'To fill in:';
const picture = /!\[[^\]]*\]\(([^)\s]+)\)/g;

/** Splits Markdown at blank lines, but keeps code blocks whole. */
function blocks(text: string) {
  const found: string[] = [];
  let lines: string[] = [];
  let fence = '';
  const close = () => {
    if (lines.length) found.push(lines.join('\n'));
    lines = [];
  };
  for (const line of text.split('\n')) {
    const marks = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if (!fence && marks) {
      close();
      fence = marks;
      lines.push(line);
    } else if (fence) {
      lines.push(line);
      if (line.trim().startsWith(fence) && !line.trim().replaceAll(fence[0], '')) {
        fence = '';
        close();
      }
    } else if (/^#{1,6} /.test(line)) {
      close();
      found.push(line);
    } else if (line.trim()) {
      lines.push(line);
    } else {
      close();
    }
  }
  close();
  return found;
}

const isEmpty = (text: string) => !text.replace(/^\s*(\d+\.|[-*+]( \[[ xX]\])?)?\s*$/gm, '').trim();

const isPlain = (block: string) => !/^\s*(`{3}|~{3}|#|>|\||!\[|[-*+] |\d+\. )/.test(block);

/** Sorts the text of a note by its headings. Everything else ends up in rest. */
function read(note: Source) {
  const parts: Record<Part, string[]> = { summary: [], steps: [], impact: [], proof: [], fix: [] };
  const rest: string[] = [];
  let open: { part: Part; level: number } | null = null;

  for (const block of blocks(note.body)) {
    const heading = block.match(/^(#{1,6}) +(.*?)[ #:]*$/);
    if (heading) {
      const level = heading[1].length;
      const part = (Object.keys(names) as Part[]).find((key) => names[key].test(heading[2]));
      if (part) {
        open = { part, level };
        continue;
      }
      if (open && level <= open.level) open = null;
    }
    // the report has its own headings
    const plain = heading ? `**${heading[2]}**` : block;
    const text = /^\s*(`{3}|~{3})/.test(plain) ? plain : withoutLinks(plain);
    if (open) parts[open.part].push(text);
    else rest.push(text);
  }
  const text = (part: Part) => (isEmpty(parts[part].join('\n')) ? '' : parts[part].join('\n\n'));
  return { note, rest, text };
}

function takePictures(found: string[], into: string[]) {
  return found
    .map((block) => {
      if (/^\s*(`{3}|~{3})/.test(block)) return block;
      into.push(...(block.match(picture) ?? []));
      return block.replace(picture, '').trim();
    })
    .filter(Boolean);
}

/** The host of the first request in these notes. */
const target = (notes: Source[]) =>
  notes.map(({ body }) => body.match(/^```+http\n[\s\S]*?^host:[ \t]*(\S+)/im)?.[1]).find(Boolean);

function numbered(steps: { title: string; text: string }[]) {
  return steps
    .map(({ title, text }, index) => {
      const mark = `${index + 1}. `;
      const indented = text.replace(/^(?=.)/gm, ' '.repeat(mark.length));
      return `${mark}**${title}**${text ? `\n\n${indented}` : ''}`;
    })
    .join('\n\n');
}

/** Turns notes into the draft of a bug report. What the notes don't say is left to fill in. */
export function buildReport(notes: Source[]) {
  const all = notes.map(read);
  const main =
    all.find(({ note }) => note.status === 'worked') ??
    all.find(({ text }) => text('summary') || text('steps')) ??
    all[0];
  const join = (part: Part) =>
    all
      .map(({ text }) => text(part))
      .filter(Boolean)
      .join('\n\n');

  const pictures: string[] = [];
  const logs: string[] = [];
  const steps: { title: string; text: string }[] = [];
  let summary = join('summary');

  for (const { note, rest, text } of all) {
    let left = takePictures(rest, pictures);
    if (note === main.note && !summary) {
      summary = left.find(isPlain) ?? '';
      left = left.filter((block) => block !== summary);
    }
    const words = [...left, text('steps')].filter(Boolean).join('\n\n');
    if (note.kind === 'output' && !text('steps')) {
      if (words) logs.push(`**${note.title}**\n\n${words}`);
    } else if (words || (note !== main.note && !note.body.trim())) {
      // the main note already gave the report its title
      const title = note === main.note && note.kind === 'request' ? 'Send this request' : note.title;
      steps.push({ title, text: words });
    }
  }

  const own = steps.length === 1 && main.text('steps') === steps[0].text;
  const proof = [join('proof'), ...logs, ...pictures].filter(Boolean).join('\n\n');
  const fix = join('fix');
  const weakness = main.note.weakness || notes.find((note) => note.weakness)?.weakness;
  const severity = main.note.severity || notes.find((note) => note.severity)?.severity;
  const facts = [
    `**Target:** ${target(notes) ?? `${missing} where the problem is.`}`,
    weakness && `**Type:** ${weakness}`,
    `**Severity:** ${severity ? severityLabels[severity] : `${missing} low, medium, high or critical.`}`,
  ];
  const section = (title: string, text: string, hint: string) => `## ${title}\n\n${text || `${missing} ${hint}`}`;

  return [
    `# ${main.note.title}`,
    facts
      .filter(Boolean)
      .map((fact) => `- ${fact}`)
      .join('\n'),
    section('Summary', summary, 'what is wrong, in one or two sentences.'),
    section('Steps to reproduce', own ? steps[0].text : numbered(steps), 'every step, starting from a new account.'),
    section('Impact', join('impact'), 'what an attacker can do with this, and to whom.'),
    section('Proof', proof, 'a request, log or screenshot.'),
    ...(fix ? [section('Suggested fix', fix, '')] : []),
  ].join('\n\n');
}

export const leftToFill = (report: string) => report.split(missing).length - 1;

const pictureFile = (address: string) => {
  const sketch = sketchId(address);
  return sketch ? `${sketch}.svg` : pictureName(address);
};

export const picturesOf = (report: string) =>
  [...report.matchAll(picture)].filter(([, address]) => pictureFile(address));

/** Links to local pictures don't work on a website, so they become names of files to attach. */
export const forWebsite = (report: string) =>
  report.replace(picture, (link, address) => {
    const file = pictureFile(address);
    return file ? `(See attachment ${file})` : link;
  });
