import type { Kind } from './types';

export interface Pasted {
  kind: Kind;
  label: string;
  text: string;
}

export interface HttpMessage {
  method: string;
  target: string;
  host: string;
  headers: [name: string, value: string][];
  body: string;
  rest: string;
}

const requestLine = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\S+)\s+HTTP\/[\d.]+$/;
const stackLine = /^\s*(at .+[:(]\d+|File ".+", line \d+|\d+: 0x[\da-f]+)/m;

/** Uses a longer fence when the text already contains one. */
export function fence(language: string, text: string) {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const marks = '`'.repeat(longest + 1);
  return `${marks}${language}\n${text}\n${marks}`;
}

function prettyJson(text: string) {
  if (!/^[[{]/.test(text)) return null;
  try {
    JSON.parse(text);
  } catch {
    return null;
  }
  // big numbers lose digits when they are parsed, so keep those as pasted
  if (/\d{16,}/.test(text)) return text;
  return JSON.stringify(JSON.parse(text), null, 2);
}

/** Recognizes pasted text. Returns null when it is just writing. */
export function recognize(raw: string): Pasted | null {
  const text = raw.replace(/\r\n/g, '\n').trim();
  const firstLine = text.split('\n', 1)[0].trim();

  if (requestLine.test(firstLine)) {
    return { kind: 'request', label: 'HTTP request', text: fence('http', text) };
  }
  if (/^curl\s/.test(text)) {
    return { kind: 'code', label: 'curl command', text: fence('bash', text) };
  }
  if (/^(diff --git |--- .+\n\+\+\+ )/.test(text)) {
    return { kind: 'code', label: 'diff', text: fence('diff', text) };
  }
  const json = prettyJson(text);
  if (json) {
    return { kind: 'code', label: 'JSON', text: fence('json', json) };
  }
  if (text.includes('\n') && stackLine.test(text)) {
    return { kind: 'output', label: 'stack trace', text: fence('text', text) };
  }
  return null;
}

/** The request of a note the way it was pasted. */
export const requestText = (note: string) =>
  note.replace(/\r\n/g, '\n').match(/^\s*(`{3,})http\n([\s\S]*?)\n\1/)?.[2] ?? note;

/** Splits a note that starts with an http block into its parts. */
export function readRequest(note: string): HttpMessage | null {
  const block = note.replace(/\r\n/g, '\n').match(/^\s*(`{3,})http\n([\s\S]*?)\n\1[ \t]*(?:\n|$)([\s\S]*)$/);
  if (!block) return null;

  const [head, ...bodyParts] = block[2].split('\n\n');
  const [first, ...lines] = head.split('\n');
  const start = first.trim().match(requestLine);
  if (!start) return null;

  const headers = lines
    .filter((line) => line.includes(':'))
    .map((line): [string, string] => {
      const colon = line.indexOf(':');
      return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
    });

  return {
    method: start[1],
    target: start[2],
    host: headers.find(([name]) => name.toLowerCase() === 'host')?.[1] ?? '',
    headers,
    body: bodyParts.join('\n\n'),
    rest: block[3].trim(),
  };
}
