import type { Api } from './api';
import { toSvg } from './lib/sketch';
import type { Note, Project, Section, Template, Trashed } from './types';

const minutes = (n: number) => new Date(Date.now() - n * 60_000).toISOString();

const day = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toISOString().slice(0, 10);

const request = `\`\`\`http
POST /api/teams/42/members HTTP/1.1
Host: app.acme.test
Authorization: Bearer demo-token-1234
Content-Type: application/json

{"email": "second@acme.test", "role": "viewer"}
\`\`\`

The second account shows up in the team right away. It never had to accept anything. Compare it with [[How invites are supposed to work]].`;

function note(id: number, age: number, fields: Partial<Note>): Note {
  const time = minutes(age);
  return {
    project: 'acme-teams',
    id: `demo-${id}`,
    title: '',
    kind: 'note',
    status: 'none',
    author: 'me',
    pending: false,
    changed_by: '',
    pinned: false,
    plan: 'none',
    due: '',
    weakness: '',
    severity: '',
    report: '',
    report_link: '',
    reported: '',
    bounty: '',
    remind: '',
    created: time,
    updated: time,
    body: '',
    rev: '1',
    ...fields,
  };
}

const earlierBody = 'Every read endpoint checks the owner.\n\nStill to try: the export.';

let notes: Note[] = [
  note(1, 1720, {
    title: 'How invites are supposed to work',
    pinned: true,
    plan: 'doing',
    due: day(1),
    body: `Owner sends an invite, the other person gets a mail and clicks **accept**.

- [x] Create two test accounts
- [ ] Try an expired invite
- [ ] Try the same link twice

![Sketch](../.sketches/demo-1.svg)`,
  }),
  note(2, 1650, {
    title: 'Changing the team id in the URL',
    status: 'dead-end',
    changed_by: 'Codex',
    body: 'Every read endpoint checks the owner. Tried 12 of them and always got a `403`.',
  }),
  note(3, 95, {
    title: 'Members can be added without accepting',
    kind: 'request',
    status: 'worked',
    plan: 'done',
    weakness: 'Broken access control',
    severity: 'high',
    report: 'reported',
    report_link: 'https://example.com/reports/1042',
    reported: day(-20),
    remind: day(-6),
    body: request,
  }),
  note(6, 80, {
    project: 'login-service',
    title: 'Reset links can be used twice',
    status: 'worked',
    weakness: 'Login bypass',
    severity: 'medium',
    body: 'The link from the password mail still works after the password was changed.',
  }),
  note(7, 9000, {
    project: 'login-service',
    title: 'The error page shows the redirect address as HTML',
    status: 'worked',
    weakness: 'XSS',
    severity: 'low',
    report: 'fixed',
    reported: day(-60),
    bounty: '150 €',
    body: 'Fixed after four days.',
  }),
  note(4, 60, {
    title: 'What does the team feed send to members?',
    status: 'next',
    plan: 'todo',
    due: day(-1),
    body: 'Join as the second account, then watch the live updates while the first one edits their profile.',
  }),
  note(5, 12, {
    title: 'The feed may include whole user records',
    author: 'Claude',
    pending: true,
    status: 'next',
    body: '`publishTeam()` returns `Users.find({ teamId })` without a field list. Compare the first response with later updates.',
  }),
];

let projects: Project[] = [
  {
    id: 'acme-teams',
    name: 'Acme Teams',
    access: 'edit',
    color: 'violet',
    notes: 0,
    pending: 0,
    changed: 0,
    updated: minutes(12),
  },
  {
    id: 'login-service',
    name: 'Login service',
    access: 'private',
    color: 'teal',
    notes: 0,
    pending: 0,
    changed: 0,
    updated: minutes(4000),
  },
];

const sketches = new Map([
  [
    'demo-1',
    toSvg([
      {
        tool: 'box',
        ink: 'ink',
        width: 4,
        points: [
          [90, 200],
          [290, 320],
        ],
      },
      { tool: 'text', ink: 'ink', width: 4, points: [[150, 270]], text: 'Owner' },
      {
        tool: 'arrow',
        ink: 'blue',
        width: 4,
        points: [
          [310, 260],
          [590, 260],
        ],
      },
      { tool: 'text', ink: 'blue', width: 4, points: [[400, 235]], text: 'invite' },
      {
        tool: 'box',
        ink: 'ink',
        width: 4,
        points: [
          [610, 200],
          [830, 320],
        ],
      },
      { tool: 'text', ink: 'ink', width: 4, points: [[670, 270]], text: 'Member' },
    ]),
  ],
]);

const images = new Map<string, Blob>();
let templates: Template[] = [];

function mask(text: string) {
  const masked = text.replace(/Bearer [^\s[]+/g, 'Bearer [MASKED_CREDENTIAL_1]');
  return { text: masked, masked: masked === text ? 0 : 1 };
}

const trash = new Map<string, { item: Trashed; restore: () => void }>();

function throwAway(item: Omit<Trashed, 'key'>, restore: () => void) {
  const key = `${item.project}/${trash.size}-${Date.now()}`;
  trash.set(key, { item: { ...item, key }, restore });
  changed();
  return key;
}

let sections: Section[] = [{ id: 'demo', name: 'Clients', folded: false, projects: ['acme-teams'] }];

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((callback) => callback());
const copyOf = (list: Note[]) => list.map((item) => ({ ...item }));

export const demo: Api = {
  async projects() {
    return projects.map((project) => {
      const own = notes.filter((item) => item.project === project.id);
      return {
        ...project,
        notes: own.length,
        pending: own.filter((item) => item.pending).length,
        changed: own.filter((item) => item.changed_by).length,
      };
    });
  },
  async sections() {
    return sections;
  },
  async saveSections(next) {
    sections = next;
    changed();
  },
  async createProject(name) {
    const project = {
      id: `demo-${Date.now()}`,
      name,
      access: 'private',
      color: '',
      notes: 0,
      pending: 0,
      changed: 0,
      updated: minutes(0),
    } as const;
    projects.unshift({ ...project });
    changed();
    return project;
  },
  async renameProject(id, name) {
    const project = projects.find((item) => item.id === id);
    if (project) project.name = name.trim();
    changed();
  },
  async setAccess(id, access) {
    const project = projects.find((item) => item.id === id);
    if (project) project.access = access;
    changed();
  },
  async setColor(id, color) {
    const project = projects.find((item) => item.id === id);
    if (project) project.color = color;
    changed();
  },
  async earlier(_project, id) {
    const found = notes.find((item) => item.id === id)!;
    return { ...found, status: 'none', body: earlierBody };
  },
  async settle(_project, id, keep) {
    const found = notes.find((item) => item.id === id)!;
    Object.assign(found, { changed_by: '', rev: String(Date.now()) }, keep ? {} : { body: earlierBody });
    changed();
    return { ...found };
  },
  async renameLinks(project, id, old) {
    const title = notes.find((item) => item.id === id)!.title;
    for (const item of notes) {
      if (item.project === project) item.body = item.body.replaceAll(`[[${old}]]`, () => `[[${title}]]`);
    }
    changed();
  },
  async notes(project) {
    return copyOf(notes.filter((item) => item.project === project));
  },
  async save(draft) {
    const old = notes.find((item) => item.id === draft.id);
    if (old && old.rev !== draft.rev) throw new Error('conflict');
    const firstLine = draft.body.split('\n').find((line) => line.trim() && !/^(```|!\[)/.test(line));
    const saved: Note = {
      ...note(Date.now(), 0, {}),
      ...old,
      ...draft,
      title: draft.title?.trim() || firstLine?.slice(0, 90) || 'Untitled',
      updated: minutes(0),
      rev: String(Date.now()),
    };
    notes = old ? notes.map((item) => (item.id === old.id ? saved : item)) : [...notes, saved];
    changed();
    return saved;
  },
  async move(_project, id, to) {
    const found = notes.find((item) => item.id === id)!;
    found.project = to;
    changed();
    return { ...found };
  },
  async trash(project, id) {
    const found = notes.find((item) => item.id === id)!;
    notes = notes.filter((item) => item !== found);
    return throwAway({ title: found.title, project, is_project: false }, () => notes.push(found));
  },
  async trashProject(id) {
    const found = projects.find((item) => item.id === id)!;
    projects = projects.filter((item) => item !== found);
    return throwAway({ title: found.name, project: id, is_project: true }, () => projects.push(found));
  },
  async trashed() {
    return [...trash.values()].map(({ item }) => item).reverse();
  },
  async restore(key) {
    trash.get(key)?.restore();
    trash.delete(key);
    changed();
  },
  async emptyTrash() {
    trash.clear();
  },
  async sketch(id) {
    const svg = sketches.get(id);
    if (!svg) throw new Error('This sketch is missing.');
    return svg;
  },
  async saveSketch(svg) {
    const id = `demo-${Date.now()}`;
    sketches.set(id, svg);
    return id;
  },
  async image(name) {
    const image = images.get(name);
    if (!image) throw new Error('This picture is missing.');
    return image;
  },
  async saveImage(image) {
    const name = `demo-${Date.now()}-${images.size}.png`;
    images.set(name, image);
    return name;
  },
  async templates() {
    return templates;
  },
  async saveTemplate(name, body) {
    templates = [...templates.filter((template) => template.name !== name), { name, body }];
    return name;
  },
  async deleteTemplate(name) {
    templates = templates.filter((template) => template.name !== name);
  },
  async search(query) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return copyOf(
      notes.filter((item) => words.every((word) => `${item.title} ${item.body}`.toLowerCase().includes(word))),
    );
  },
  async preview(_project, ids) {
    const text = notes
      .filter((item) => ids.includes(item.id))
      .map((item) => `## ${item.title}\n\n${item.body}\n`)
      .join('\n');
    return mask(text);
  },
  async send() {},
  async mask(text) {
    return mask(text);
  },
  async exportReport() {
    return 'report';
  },
  async openReport() {},
  async copy(text) {
    await navigator.clipboard.writeText(text);
  },
  async puffReady() {
    return true;
  },
  async askPuff() {
    await new Promise((done) => setTimeout(done, 1600));
    return { text: 'This is only a preview, so no AI is connected. In the app, your own AI answers here.', masked: 0 };
  },
  async setup() {
    return {
      program: 'C:\\Program Files\\Noted\\noted.exe',
      folder: 'Documents\\Noted',
      version: '0.4.0',
      shortcut: 'Ctrl+Shift+Space',
    };
  },
  async openFolder() {},
  async showFile() {},
  async setShortcut() {},
  async setBackground() {},
  async startsWithWindows() {
    return false;
  },
  async setStartWithWindows() {},
  async checkUpdate() {
    return null;
  },
  async downloadUpdate() {},
  async installUpdate() {},
  onChange(callback) {
    listeners.add(callback);
    return () => listeners.delete(callback);
  },
};
