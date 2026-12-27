import { fence } from '../paste';
import type { NoteDraft } from '../types';

/** A request saved by Burp or a browser. */
export interface SavedRequest {
  method: string;
  url: string;
  status: number;
  request: string;
  response: string;
  comment: string;
}

const longestBody = 20_000;
const assets = /\.(png|jpe?g|gif|svg|webp|avif|ico|css|m?js|map|woff2?|ttf|otf|eot|mp[34]|webm)$/i;

/** Pictures, styles and scripts are rarely worth a note. */
export const isAsset = ({ url }: SavedRequest) => assets.test(URL.parse(url)?.pathname ?? url);

const bytesOf = (base64: string) => Uint8Array.from(atob(base64.replace(/\s/g, '')), (char) => char.charCodeAt(0));

const decode = (base64: string) => new TextDecoder().decode(bytesOf(base64));

/** Leaves out what nobody can read, and shortens the rest. */
function readable(body: string) {
  if (/[\0\uFFFD]/.test(body)) return '(binary data left out)';
  return body.length > longestBody ? `${body.slice(0, longestBody)}\n(shortened)` : body;
}

function message(head: string, body: string) {
  const text = readable(body.replace(/\r\n/g, '\n').trimEnd());
  return `${head.replace(/\r\n/g, '\n').trimEnd()}${text ? `\n\n${text}` : ''}`;
}

/** Splits a raw message where its headers end. */
function rawMessage(raw: string) {
  const end = raw.match(/\r?\n\r?\n/);
  return end ? message(raw.slice(0, end.index), raw.slice(end.index! + end[0].length)) : message(raw, '');
}

interface HarHeader {
  name: string;
  value: string;
}

interface HarEntry {
  comment?: string;
  request: {
    method: string;
    url: string;
    httpVersion?: string;
    headers?: HarHeader[];
    postData?: { text?: string; params?: { name: string; value?: string }[] };
  };
  response?: {
    status: number;
    statusText?: string;
    httpVersion?: string;
    headers?: HarHeader[];
    content?: { text?: string; encoding?: string };
  };
}

function version(name = '') {
  const number = name.match(/([123])(\.\d)?$/);
  if (!number) return 'HTTP/1.1';
  return number[1] === '1' ? `HTTP/${number[0]}` : `HTTP/${number[1]}`;
}

// browsers add lines like ":path" that were never sent as text
const headerLines = (headers: HarHeader[] = []) =>
  headers.filter(({ name }) => !name.startsWith(':')).map(({ name, value }) => `${name}: ${value}`);

function fromHar({ request, response, comment }: HarEntry): SavedRequest {
  const { host, pathname, search } = new URL(request.url);
  const headers = headerLines(request.headers);
  if (!headers.some((line) => /^host:/i.test(line))) headers.unshift(`Host: ${host}`);
  const { text, params } = request.postData ?? {};
  const form = params?.map(({ name, value = '' }) => `${name}=${value}`).join('&');
  const content = response?.content;
  const answer = content?.encoding === 'base64' ? decode(content.text ?? '') : (content?.text ?? '');
  const start = `${version(response?.httpVersion)} ${response?.status} ${response?.statusText ?? ''}`.trim();
  return {
    method: request.method,
    url: request.url,
    status: response?.status ?? 0,
    request: message(
      [`${request.method} ${pathname}${search} ${version(request.httpVersion)}`, ...headers].join('\n'),
      text || form || '',
    ),
    response: response?.status ? message([start, ...headerLines(response.headers)].join('\n'), answer) : '',
    comment: comment ?? '',
  };
}

function readHar(text: string) {
  const entries: unknown = JSON.parse(text)?.log?.entries;
  if (!Array.isArray(entries)) throw new Error();
  return (entries as HarEntry[]).filter(({ request }) => /^https?:/i.test(request?.url)).map(fromHar);
}

function readBurp(text: string): SavedRequest[] {
  const xml = new DOMParser().parseFromString(text, 'application/xml');
  if (xml.querySelector('parsererror') || xml.documentElement.nodeName !== 'items') throw new Error();
  return [...xml.querySelectorAll('items > item')].map((item) => {
    const value = (name: string) => item.querySelector(`:scope > ${name}`)?.textContent ?? '';
    const raw = (name: string) => {
      const encoded = item.querySelector(`:scope > ${name}`)?.getAttribute('base64') === 'true';
      return rawMessage(encoded ? decode(value(name)) : value(name));
    };
    return {
      method: value('method'),
      url: value('url'),
      status: Number(value('status')) || 0,
      request: raw('request'),
      response: raw('response'),
      comment: value('comment'),
    };
  });
}

/** Reads a HAR file, or items saved in Burp with "Save items". */
export function readRequests(text: string) {
  const clean = text.replace(/^\uFEFF/, '').trimStart();
  try {
    return clean.startsWith('<') ? readBurp(clean) : readHar(clean);
  } catch {
    throw new Error('This is not a HAR file or a file from “Save items” in Burp.');
  }
}

/** Text for one note per request. Titles that occur twice get a number, so links stay clear. */
export function requestNotes(requests: SavedRequest[]): Omit<NoteDraft, 'project'>[] {
  const used = new Map<string, number>();
  return requests.map(({ method, url, request, response, comment }) => {
    const name = `${method} ${URL.parse(url)?.pathname ?? url}`.slice(0, 90);
    const count = (used.get(name) ?? 0) + 1;
    used.set(name, count);
    const parts = [fence('http', request), comment, response && `**Response**\n\n${fence('http', response)}`];
    return {
      title: count > 1 ? `${name} (${count})` : name,
      body: parts.filter(Boolean).join('\n\n'),
      kind: 'request',
      status: 'none',
    };
  });
}
