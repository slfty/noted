export type Kind = 'note' | 'request' | 'code' | 'output';
export type Status = 'none' | 'next' | 'worked' | 'dead-end';

export type Plan = 'none' | 'todo' | 'doing' | 'done';

export interface Note {
  project: string;
  id: string;
  title: string;
  kind: Kind;
  status: Status;
  author: string;
  pending: boolean;
  /** The AI that changed this note since the person last looked, or empty. */
  changed_by: string;
  pinned: boolean;
  plan: Plan;
  /** A day like 2026-12-31, or empty. */
  due: string;
  created: string;
  updated: string;
  body: string;
  rev: string;
}

export type NoteDraft = Pick<Note, 'project' | 'body' | 'kind' | 'status'> & Partial<Note>;

export type ProjectColor = '' | 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue' | 'violet' | 'pink';

/** What AIs may do in a project. */
export type Access = 'private' | 'read' | 'edit';

export interface Project {
  id: string;
  name: string;
  access: Access;
  color: ProjectColor;
  notes: number;
  /** Suggestions by an AI. */
  pending: number;
  /** Notes an AI changed. */
  changed: number;
  updated: string;
}

/** Text to start a note with. */
export interface Template {
  name: string;
  body: string;
}

/** A deleted note or project. The key brings it back. */
export interface Trashed {
  key: string;
  title: string;
  project: string;
  is_project: boolean;
}

export interface Handoff {
  text: string;
  masked: number;
}

export interface Setup {
  /** The program that AI apps start. */
  program: string;
  folder: string;
  shortcut: string | null;
}

export const accessLabels: Record<Access, string> = {
  private: 'Private',
  read: 'Read and suggest',
  edit: 'Read and edit',
};

export const statusLabels: Record<Status, string> = {
  none: 'None',
  next: 'Next step',
  worked: 'Worked',
  'dead-end': 'Dead end',
};

export const projectColors: Record<ProjectColor, string> = {
  '': 'None',
  red: 'Red',
  orange: 'Orange',
  yellow: 'Yellow',
  green: 'Green',
  teal: 'Teal',
  blue: 'Blue',
  violet: 'Violet',
  pink: 'Pink',
};

export const planLabels: Record<Plan, string> = {
  none: 'Not planned',
  todo: 'To do',
  doing: 'Doing',
  done: 'Done',
};
