import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { openUrl } from '@tauri-apps/plugin-opener';
import { demo } from './demo';
import type {
  Access,
  Handoff,
  Note,
  NoteDraft,
  Project,
  ProjectColor,
  PuffOptions,
  PuffReply,
  Section,
  Setup,
  Template,
  Trashed,
} from './types';

export interface Api {
  projects(): Promise<Project[]>;
  /** The sections of the sidebar, from top to bottom. */
  sections(): Promise<Section[]>;
  saveSections(sections: Section[]): Promise<void>;
  createProject(name: string): Promise<Project>;
  renameProject(project: string, name: string): Promise<void>;
  setAccess(project: string, access: Access): Promise<void>;
  /** The note from before an AI changed it. */
  earlier(project: string, id: string): Promise<Note>;
  /** Keeps what an AI changed, or goes back to the earlier note. */
  settle(project: string, id: string, keep: boolean): Promise<Note>;
  /** Changes links to a note in the other notes, after it got a new title. */
  renameLinks(project: string, id: string, old: string): Promise<void>;
  setColor(project: string, color: ProjectColor): Promise<void>;
  notes(project: string): Promise<Note[]>;
  save(note: NoteDraft): Promise<Note>;
  move(project: string, id: string, to: string): Promise<Note>;
  /** Returns a key that brings the note back. */
  trash(project: string, id: string): Promise<string>;
  trashProject(project: string): Promise<string>;
  trashed(): Promise<Trashed[]>;
  restore(key: string): Promise<void>;
  emptyTrash(): Promise<void>;
  sketch(id: string): Promise<string>;
  saveSketch(svg: string): Promise<string>;
  image(name: string): Promise<Blob>;
  /** Returns the name of the new file. */
  saveImage(image: Blob): Promise<string>;
  templates(): Promise<Template[]>;
  saveTemplate(name: string, body: string): Promise<string>;
  deleteTemplate(name: string): Promise<void>;
  search(query: string): Promise<Note[]>;
  preview(project: string, ids: string[]): Promise<Handoff>;
  send(project: string, text: string): Promise<void>;
  mask(text: string): Promise<Handoff>;
  /** Saves a report with its pictures and returns the name of the folder. */
  exportReport(text: string): Promise<string>;
  openReport(name: string): Promise<void>;
  copy(text: string): Promise<void>;
  /** Whether Claude Code is installed, so Puff can answer with it. */
  puffReady(): Promise<boolean>;
  /** Asks the user's own Claude Code. The ids are the closest notes. */
  askPuff(
    project: string,
    question: string,
    ids: string[],
    earlier: { question: string; reply: string }[],
    options: PuffOptions,
  ): Promise<PuffReply>;
  setup(): Promise<Setup>;
  openFolder(): Promise<void>;
  /** Selects a file in Explorer without opening it. */
  showFile(path: string): Promise<void>;
  setShortcut(shortcut: string): Promise<void>;
  setBackground(enabled: boolean): Promise<void>;
  startsWithWindows(): Promise<boolean>;
  setStartWithWindows(enabled: boolean): Promise<void>;
  /** Returns the newer version, if there is one. */
  checkUpdate(): Promise<string | null>;
  downloadUpdate(): Promise<void>;
  /** Closes the app, updates it and opens it again. */
  installUpdate(): Promise<void>;
  onChange(callback: () => void): () => void;
}

const desktop: Api = {
  projects: () => invoke('list_projects'),
  sections: () => invoke('list_sections'),
  saveSections: (sections) => invoke('save_sections', { sections }),
  createProject: (name) => invoke('create_project', { name }),
  renameProject: (project, name) => invoke('rename_project', { project, name }),
  setAccess: (project, access) => invoke('set_access', { project, access }),
  earlier: (project, id) => invoke('earlier_note', { project, id }),
  settle: (project, id, keep) => invoke('settle_note', { project, id, keep }),
  renameLinks: (project, id, old) => invoke('rename_links', { project, id, old }),
  setColor: (project, color) => invoke('set_color', { project, color }),
  notes: (project) => invoke('list_notes', { project }),
  save: (note) => invoke('save_note', { note }),
  move: (project, id, to) => invoke('move_note', { project, id, to }),
  trashProject: (project) => invoke('trash_project', { project }),
  trashed: () => invoke('list_trash'),
  restore: (key) => invoke('restore', { key }),
  emptyTrash: () => invoke('empty_trash'),
  sketch: (id) => invoke('read_sketch', { id }),
  saveSketch: (svg) => invoke('save_sketch', { svg }),
  image: async (name) => new Blob([await invoke<ArrayBuffer>('read_image', { name })]),
  saveImage: async (image) => invoke('save_image', new Uint8Array(await image.arrayBuffer())),
  templates: () => invoke('list_templates'),
  saveTemplate: (name, body) => invoke('save_template', { name, body }),
  deleteTemplate: (name) => invoke('delete_template', { name }),
  trash: (project, id) => invoke('trash_note', { project, id }),
  search: (query) => invoke('search', { query }),
  preview: (project, ids) => invoke('preview_handoff', { project, ids }),
  send: (project, text) => invoke('send_handoff', { project, text }),
  mask: (text) => invoke('mask_text', { text }),
  exportReport: (text) => invoke('export_report', { text }),
  openReport: (name) => invoke('open_report', { name }),
  copy: (text) => invoke('copy_text', { text }),
  puffReady: () => invoke('puff_ready'),
  askPuff: (project, question, ids, earlier, options) =>
    invoke('ask_puff', { project, question, ids, earlier, options }),
  setup: () => invoke('setup_info'),
  openFolder: () => invoke('open_folder'),
  showFile: (path) => invoke('show_file', { path }),
  setShortcut: (shortcut) => invoke('set_shortcut', { shortcut }),
  setBackground: (enabled) => invoke('set_background', { enabled }),
  startsWithWindows: () => invoke('starts_with_windows'),
  setStartWithWindows: (enabled) => invoke('set_start_with_windows', { enabled }),
  checkUpdate: () => invoke('check_update'),
  downloadUpdate: () => invoke('download_update'),
  installUpdate: () => invoke('install_update'),
  onChange: (callback) => subscribe('vault-changed', callback),
};

export const inApp = isTauri();

// in a plain browser the interface runs on sample notes
export const api: Api = inApp ? desktop : demo;

export function subscribe(event: string, callback: () => void) {
  if (!inApp) return () => {};
  const stop = listen(event, callback);
  return () => void stop.then((off) => off());
}

export function windowName() {
  if (inApp) return getCurrentWindow().label;
  return location.hash === '#capture' ? 'capture' : 'main';
}

export function openLink(url: string) {
  if (!/^https?:\/\//i.test(url)) return;
  if (inApp) void openUrl(url);
  else window.open(url, '_blank', 'noopener');
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
