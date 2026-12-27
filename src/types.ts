export type Kind = 'note' | 'request' | 'code' | 'output';
export type Status = 'none' | 'next' | 'worked' | 'dead-end';

export type Plan = 'none' | 'todo' | 'doing' | 'done';

export type Severity = '' | 'critical' | 'high' | 'medium' | 'low';

/** What happened to the report of a vulnerability. Empty means not reported. */
export type Report = '' | 'reported' | 'confirmed' | 'fixed' | 'declined' | 'duplicate';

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
  /** The kind of vulnerability, like XSS, or empty. */
  weakness: string;
  severity: Severity;
  report: Report;
  /** Web address of the report, or empty. */
  report_link: string;
  /** The day it was sent, or empty. */
  reported: string;
  bounty: string;
  /** The day to ask again when nobody answered, or empty. */
  remind: string;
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

/** A group of projects in the sidebar. */
export interface Section {
  id: string;
  name: string;
  folded: boolean;
  /** Ids in the order they are shown. Some can be in the trash. */
  projects: string[];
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

/** An answer from the AI behind Puff. */
export interface PuffReply {
  text: string;
  masked: number;
}

/** How Puff uses Claude Code. */
export interface PuffOptions {
  /** Empty for the one Claude Code picks. */
  model: string;
  writes: boolean;
  detailed: boolean;
}

export interface Setup {
  /** The program that AI apps start. */
  program: string;
  folder: string;
  version: string;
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

export const weaknesses = [
  'XSS',
  'CSRF',
  'SSRF',
  'IDOR',
  'Broken access control',
  'Account takeover',
  'Login bypass',
  'SQL injection',
  'Code execution',
  'Path traversal',
  'Open redirect',
  'Information leak',
  'Race condition',
  'Business logic',
];

/** The worst first. */
export const severityLabels: Record<Exclude<Severity, ''>, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const reportLabels: Record<Report, string> = {
  '': 'Not reported',
  reported: 'Reported',
  confirmed: 'Confirmed',
  fixed: 'Fixed',
  declined: 'Declined',
  duplicate: 'Duplicate',
};

export const planLabels: Record<Plan, string> = {
  none: 'Not planned',
  todo: 'To do',
  doing: 'Doing',
  done: 'Done',
};
