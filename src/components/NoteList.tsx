import {
  RiAddLine,
  RiArrowDownSLine,
  RiCircleFill,
  RiFilter3Line,
  RiHistoryLine,
  RiKanbanView,
  RiPushpinFill,
  RiSideBarLine,
} from '@remixicon/react';
import { type KeyboardEvent, type MouseEvent, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { LinkButton } from '@/components/base/buttons/link-button';
import { period, shortDate } from '../lib/dates';
import { findingText, isFinding } from '../lib/findings';
import { changeSettings, type Settings, useSettings } from '../lib/settings';
import { snippet } from '../lib/text';
import { type Note, type Project, type Status, statusLabels } from '../types';
import { dragNote } from './Board';
import { ListRow } from './ListRow';
import { ButtonMenu, type MenuEntry, RightClickMenu } from './Menu';
import { Scroll } from './Scroll';
import { StatusIcon } from './StatusPicker';
import { Tip } from './Tip';

export type View = 'overview' | 'board' | 'findings';

interface Props {
  project: Project;
  notes: Note[];
  openId: string | null;
  /** The page that is open instead of a note. */
  view: View | null;
  selected: string[];
  onOpen: (note: Note) => void;
  menu: (note: Note) => MenuEntry[];
  onView: (view: View) => void;
  onTrash: (note: Note) => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  templates: MenuEntry[];
  /** Missing when the sidebar has its own button for this. */
  onToggleProjects?: () => void;
}

const sorts: Record<Settings['sort'], string> = {
  created: 'Newest first',
  updated: 'Last edited',
  title: 'Title',
};

const views: { view: View; label: string; icon: typeof RiAddLine }[] = [
  { view: 'overview', label: 'Where was I?', icon: RiHistoryLine },
  { view: 'board', label: 'Plan', icon: RiKanbanView },
];

/** Groups in the order they show. Suggestions and pinned notes come first. */
function groupNotes(notes: Note[], { sort, aiEdits }: Settings) {
  const sorted = notes.toSorted((a, b) =>
    sort === 'title' ? a.title.localeCompare(b.title) : b[sort].localeCompare(a[sort]),
  );
  const groups = new Map<string, Note[]>([
    ['To review', []],
    ['Pinned', []],
  ]);
  for (const note of sorted) {
    const place = sort === 'title' ? 'Notes' : period(note[sort]);
    const review = note.pending || (aiEdits && note.changed_by);
    const name = review ? 'To review' : note.pinned ? 'Pinned' : place;
    groups.set(name, [...(groups.get(name) ?? []), note]);
  }
  return [...groups].filter(([, entries]) => entries.length > 0);
}

function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step) return;
  const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
  const next = rows[rows.indexOf(document.activeElement as HTMLButtonElement) + step];
  if (!next) return;
  event.preventDefault();
  next.focus();
}

export function NoteList({
  project,
  notes,
  openId,
  view,
  selected,
  onOpen,
  menu,
  onView,
  onTrash,
  onSelect,
  onNew,
  templates,
  onToggleProjects,
}: Props) {
  const settings = useSettings();
  const { sort } = settings;
  const [filter, setFilter] = useState<Status>('none');
  const groups = groupNotes(filter === 'none' ? notes : notes.filter((note) => note.status === filter), settings);

  const filterMenu: MenuEntry[] = [
    ...(Object.keys(statusLabels) as Status[]).map((status) => ({
      label: status === 'none' ? 'All notes' : statusLabels[status],
      checked: filter === status,
      run: () => setFilter(status),
    })),
    'line',
    ...(Object.keys(sorts) as Settings['sort'][]).map((key) => ({
      label: sorts[key],
      checked: sort === key,
      run: () => changeSettings({ sort: key }),
    })),
  ];

  function click(event: MouseEvent, note: Note) {
    if ((event.ctrlKey || event.metaKey) && !note.pending) onSelect(note.id);
    else onOpen(note);
  }

  return (
    <section className="flex h-full flex-col" aria-label="Notes">
      <header className="flex h-14 shrink-0 items-center gap-1 px-3" data-tauri-drag-region>
        {onToggleProjects && (
          <Tip label="Show or hide projects" keys="Ctrl Shift B">
            <Button
              variant="ghost"
              size="small"
              iconOnly
              leadingIcon={RiSideBarLine}
              aria-label="Show or hide projects"
              onClick={onToggleProjects}
            />
          </Tip>
        )}
        {project.color && (
          <RiCircleFill data-color={project.color} className="ml-1 size-2.5 shrink-0 text-(--project)" aria-hidden />
        )}
        <h1 className="flex-1 truncate px-1 text-body-semibold" data-tauri-drag-region>
          {project.name}
        </h1>
        <ButtonMenu entries={filterMenu}>
          <Button
            variant={filter === 'none' ? 'ghost' : 'secondary'}
            size="small"
            iconOnly
            leadingIcon={RiFilter3Line}
            aria-label="Filter and sort"
            title="Filter and sort"
          />
        </ButtonMenu>
        <Tip label="New note" keys="Ctrl N">
          <Button
            size="small"
            iconOnly
            leadingIcon={RiAddLine}
            className="ml-1"
            aria-label="New note"
            onClick={onNew}
          />
        </Tip>
        {templates.length > 0 && (
          <ButtonMenu entries={templates}>
            <Button
              variant="ghost"
              size="small"
              iconOnly
              leadingIcon={RiArrowDownSLine}
              aria-label="New note from a template"
              title="New note from a template"
            />
          </ButtonMenu>
        )}
      </header>
      <Scroll className="px-2 pt-2 pb-4" onKeyDown={moveFocus}>
        {views.map(({ view: name, label, icon: Icon }) => (
          <ListRow key={name} aria-current={view === name} onClick={() => onView(name)}>
            <Icon className="size-5 text-foreground-icon-secondary" aria-hidden />
            {label}
          </ListRow>
        ))}
        {groups.length === 0 && filter !== 'none' && (
          <p className="px-3 pt-5 text-body-2-regular text-text-secondary">
            No notes are marked “{statusLabels[filter]}”.{' '}
            <LinkButton size="small" onClick={() => setFilter('none')}>
              Show all
            </LinkButton>
          </p>
        )}
        {groups.map(([name, entries]) => (
          <section key={name}>
            <h2 className="px-3 pt-5 pb-1.5 text-body-2-medium text-text-tertiary">{name}</h2>
            <div role="list" className="grid grid-cols-1 gap-0.5">
              {entries.map((note) => (
                <div key={note.id} role="listitem">
                  <RightClickMenu entries={menu(note)}>
                    <ListRow
                      className="flex-col items-stretch gap-0.5"
                      draggable={!note.pending}
                      onDragStart={(event) => dragNote(event, note)}
                      onKeyDown={(event) => event.key === 'Delete' && onTrash(note)}
                      aria-current={note.id === openId || selected.includes(note.id)}
                      onClick={(event) => click(event, note)}
                    >
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate">{note.title}</span>
                        {note.pinned && (
                          <RiPushpinFill className="size-3.5 text-foreground-icon-secondary" aria-label="Pinned" />
                        )}
                        <StatusIcon status={note.status} />
                      </span>
                      <span className="truncate text-body-2-regular text-text-secondary">
                        <time className="mr-1.5 tabular-nums" dateTime={note.created}>
                          {shortDate(sort === 'updated' ? note.updated : note.created)}
                        </time>
                        {settings.research && isFinding(note) && (
                          <span className="mr-1.5 text-text-primary">{findingText(note)}</span>
                        )}
                        {snippet(note)}
                      </span>
                    </ListRow>
                  </RightClickMenu>
                </div>
              ))}
            </div>
          </section>
        ))}
      </Scroll>
    </section>
  );
}
