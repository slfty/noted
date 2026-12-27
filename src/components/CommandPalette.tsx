import { RiFileTextLine, type RemixiconComponentType } from '@remixicon/react';
import { useEffect, useState } from 'react';
import {
  CommandPaletteItem,
  CommandPaletteSection,
  CommandPalette as Palette,
} from '@/components/base/command-palette/command-palette';
import { api, errorText } from '../api';
import { afterClosing } from '../lib/afterClosing';
import type { Note, Project } from '../types';
import { folderIcons } from './ProjectIcon';
import { StatusIcon } from './StatusPicker';

export interface Action {
  label: string;
  icon: RemixiconComponentType;
  run: () => void;
  shortcut?: string;
  /** Other words people may type for this. */
  words?: string;
}

interface Props {
  actions: Action[];
  projects: Project[];
  recent: Note[];
  onProject: (id: string) => void;
  onNote: (note: Note) => void;
  onClose: () => void;
  onError: (message: string) => void;
}

const matches = (text: string, query: string) =>
  query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.toLowerCase().includes(word));

export function CommandPalette({ actions, projects, recent, onProject, onNote, onClose, onError }: Props) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Note[]>([]);
  const search = query.trim();

  useEffect(() => {
    if (!search) {
      setFound([]);
      return;
    }
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const notes = await api.search(search);
        if (current) setFound(notes);
      } catch (error) {
        onError(errorText(error));
      }
    }, 80);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [search, onError]);

  const notes = search ? found.slice(0, 20) : recent;
  const shownActions = actions.filter((action) => matches(`${action.label} ${action.words ?? ''}`, search));
  const shownProjects = projects.filter((project) => matches(project.name, search));
  const projectName = (id: string) => projects.find((project) => project.id === id)?.name ?? id;

  const noteGroup = notes.length > 0 && (
    <CommandPaletteSection title={search ? 'Notes' : 'Recent notes'}>
      {notes.map((note) => (
        <CommandPaletteItem
          key={`${note.project}/${note.id}`}
          icon={RiFileTextLine}
          textValue={note.title}
          description={projectName(note.project)}
          onAction={afterClosing(() => onNote(note))}
        >
          <span className="truncate">{note.title}</span>
          <StatusIcon status={note.status} />
        </CommandPaletteItem>
      ))}
    </CommandPaletteSection>
  );

  return (
    <Palette
      isOpen
      shortcut={false}
      filter={null}
      placeholder="Search notes or type a command"
      emptyState="Nothing found."
      inputValue={query}
      onInputChange={setQuery}
      onOpenChange={(open) => !open && onClose()}
    >
      {!search && noteGroup}
      {shownActions.length > 0 && (
        <CommandPaletteSection title="Actions">
          {shownActions.map(({ label, icon, shortcut, run }) => (
            <CommandPaletteItem key={label} icon={icon} shortcut={shortcut} onAction={afterClosing(run)}>
              {label}
            </CommandPaletteItem>
          ))}
        </CommandPaletteSection>
      )}
      {shownProjects.length > 0 && (
        <CommandPaletteSection title="Projects">
          {shownProjects.map((project) => (
            <CommandPaletteItem
              key={project.id}
              icon={folderIcons[project.color]}
              onAction={afterClosing(() => onProject(project.id))}
            >
              {project.name}
            </CommandPaletteItem>
          ))}
        </CommandPaletteSection>
      )}
      {search && noteGroup}
    </Palette>
  );
}
