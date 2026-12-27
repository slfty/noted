import { RiArrowRightSLine } from '@remixicon/react';
import { SettingsCard, SettingsRow } from '@/components/application/settings/settings-rows';
import { Chip } from '@/components/base/badges/chip';
import { Button } from '@/components/base/buttons/button';
import { type Access, accessLabels, type Note, type Project, type Status } from '../types';
import { Choice } from './Choice';
import { ListRow } from './ListRow';
import { Page } from './Page';
import { dueText } from '../lib/dates';
import { isUnanswered } from '../lib/findings';
import { useSettings } from '../lib/settings';
import { DueBadge } from './PlanPicker';
import { StatusIcon } from './StatusPicker';

interface Props {
  project: Project;
  notes: Note[];
  onOpen: (note: Note) => void;
  onNew: () => void;
  onAccess: (access: Access) => void;
  onSendAll: () => void;
}

const marks: { status: Status; title: string }[] = [
  { status: 'next', title: 'Do next' },
  { status: 'worked', title: 'What worked' },
  { status: 'dead-end', title: "Don't try again" },
];

const accessNotes: Record<Access, string> = {
  private: 'Connected AIs cannot see this project.',
  read: 'Connected AIs can read these notes. You accept what they suggest.',
  edit: 'Connected AIs can also write, change and trash notes. You can undo it.',
};

function Heading({ children, count }: { children: string; count?: number }) {
  return (
    <h2 className="flex items-center gap-2 pt-8 pb-2.5 text-body-semibold">
      {children}
      {count !== undefined && <Chip variant="caption">{count}</Chip>}
    </h2>
  );
}

/** The first thing to read after a break. */
export function Overview({ project, notes, onOpen, onNew, onAccess, onSendAll }: Props) {
  const due = notes
    .filter((note) => note.due && note.plan !== 'done' && dueText(note.due).days <= 7)
    .sort((a, b) => a.due.localeCompare(b.due));
  const { research } = useSettings();
  const unanswered = notes.filter((note) => research && isUnanswered(note) && !due.includes(note));
  const shown = [...due, ...unanswered];
  const marked = [
    { title: 'Due soon', notes: due },
    { title: 'No answer to your report yet', notes: unanswered },
    ...marks.map(({ status, title }) => ({
      title,
      notes: notes.filter((note) => note.status === status && !shown.includes(note)).reverse(),
    })),
  ].filter((mark) => mark.notes.length > 0);

  return (
    <Page>
      <h1 className="text-title-1-semibold">Where was I?</h1>
      <p className="mt-1 text-body-regular text-text-secondary">Pick up {project.name} where you left off.</p>

      {marked.map((mark) => (
        <section key={mark.title}>
          <Heading count={mark.notes.length}>{mark.title}</Heading>
          <ul className="grid gap-1.5">
            {mark.notes.map((note) => (
              <li key={note.id}>
                <ListRow
                  className="rounded-xl bg-background-secondary-default px-4 py-3 hover:bg-background-secondary-hover"
                  onClick={() => onOpen(note)}
                >
                  <StatusIcon status={note.status} />
                  <span className="min-w-0 flex-1 truncate">{note.title}</span>
                  <DueBadge note={note} />
                  <RiArrowRightSLine className="size-5 text-foreground-icon-tertiary" aria-hidden />
                </ListRow>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {marked.length === 0 && (
        <section className="grid justify-items-start gap-5 pt-6">
          <p className="max-w-[52ch] text-body-regular text-text-secondary">
            {notes.length
              ? 'Open a note and mark it as a next step, worked or dead end. It then shows up here.'
              : 'Write down what you look at, or paste a request. Mark what failed, so nobody tries it twice.'}
          </p>
          {notes.length === 0 && <Button onClick={onNew}>Write a note</Button>}
        </section>
      )}

      <section>
        <Heading>AI</Heading>
        <SettingsCard className="*:border-b-0">
          <SettingsRow label="AI access" description={accessNotes[project.access]}>
            <Choice label="AI access" value={project.access} options={accessLabels} onChange={onAccess} />
          </SettingsRow>
          {notes.length > 0 && (
            <SettingsRow label="Send all notes" description="To send only some, hold Ctrl and click them in the list.">
              <Button variant="secondary" size="small" onClick={onSendAll}>
                Send
              </Button>
            </SettingsRow>
          )}
        </SettingsCard>
      </section>
    </Page>
  );
}
