import { useSyncExternalStore } from 'react';

/** White text stays readable on each of these. */
export const accents = {
  black: null,
  blue: '#2563eb',
  violet: '#7c3aed',
  pink: '#be185d',
  orange: '#c2410c',
  teal: '#0f766e',
};
export type Accent = keyof typeof accents;

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  accent: Accent;
  /** The floating one folds to icons instead of hiding. */
  sidebar: 'simple' | 'floating';
  font: 'sans' | 'serif' | 'mono';
  textSize: number;
  /** Puff, the character in the corner. */
  mascot: boolean;
  /** Puff answers with the user's own Claude Code. Off until they turn it on. */
  puffAi: boolean;
  /** The chat is a blue cloud, or a normal panel in the colors of the app. */
  puffStyle: 'cloud' | 'panel';
  puffModel: 'auto' | 'haiku' | 'sonnet' | 'opus';
  /** Puff may change notes and create projects, where the access of the project allows it. */
  puffWrites: boolean;
  puffLength: 'short' | 'detailed';
  pageWidth: 'normal' | 'wide' | 'full';
  sort: 'created' | 'updated' | 'title';
  formatBar: boolean;
  smartPaste: boolean;
  spelling: boolean;
  wordCount: boolean;
  /** Point out which notes an AI wrote or changed. */
  aiEdits: boolean;
  /** Keep running without a window, so the quick note shortcut still works. */
  background: boolean;
  /** Look for a new version now and then. */
  updates: boolean;
  shortcut: string;
  /** Findings, bug reports and imported requests. Null until the first start has looked for findings. */
  research: boolean | null;
}

export const defaults: Settings = {
  theme: 'system',
  accent: 'black',
  sidebar: 'simple',
  font: 'sans',
  textSize: 15,
  mascot: true,
  puffAi: false,
  puffStyle: 'cloud',
  puffModel: 'auto',
  puffWrites: true,
  puffLength: 'short',
  pageWidth: 'normal',
  sort: 'created',
  formatBar: true,
  smartPaste: true,
  spelling: false,
  wordCount: true,
  aiEdits: true,
  background: false,
  updates: true,
  shortcut: 'Ctrl+Shift+Space',
  research: null,
};

export const textSizes = { min: 12, max: 24 };

const fonts = {
  sans: 'var(--font-sans)',
  serif: "Charter, 'Iowan Old Style', Cambria, Georgia, serif",
  mono: 'var(--font-mono)',
};
const widths = { normal: '48rem', wide: '64rem', full: '100%' };

function load(): Settings {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem('settings') ?? '{}') };
  } catch {
    return defaults;
  }
}

let settings = load();
const listeners = new Set<() => void>();
const systemDark = matchMedia('(prefers-color-scheme: dark)');

function show() {
  const { theme, accent, font, textSize, pageWidth } = settings;
  const root = document.documentElement;
  const dark = theme === 'dark' || (theme === 'system' && systemDark.matches);
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
  const color = accents[accent];
  root.toggleAttribute('data-accent', !!color);
  root.style.setProperty('--accent', color ?? '');
  root.style.setProperty('--note-size', `${textSize}px`);
  root.style.setProperty('--note-font', fonts[font]);
  root.style.setProperty('--page-width', widths[pageWidth]);
}

function apply(next: Settings) {
  settings = next;
  show();
  listeners.forEach((listener) => listener());
}

export function changeSettings(change: Partial<Settings>) {
  const next = { ...settings, ...change };
  localStorage.setItem('settings', JSON.stringify(next));
  apply(next);
}

export function resizeText(step: number) {
  const { min, max } = textSizes;
  changeSettings({ textSize: Math.min(Math.max(settings.textSize + step, min), max) });
}

export const getSettings = () => settings;

function listen(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useSettings = () => useSyncExternalStore(listen, getSettings);

show();
systemDark.addEventListener('change', show);
// the quick note window follows changes made in the main one
window.addEventListener('storage', (event) => event.key === 'settings' && apply(load()));
