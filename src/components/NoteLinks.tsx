import { RiFileTextLine, RiLinkM } from '@remixicon/react';
import { useContext } from 'react';
import { MENU_POPOVER_SURFACE } from '@/components/base/dropdown/menu-styles';
import { cx } from '@/utils/cx';
import { findNote, linkedFrom } from '../lib/links';
import { NotesContext } from '../lib/noteContext';
import type { Note } from '../types';
import { ListRow } from './ListRow';
import { StatusIcon } from './StatusPicker';

/** A [[title]] in a note. It stays plain text when no note has this title. */
export function NoteLink({ title }: { title: string }) {
  const { notes, open } = useContext(NotesContext);
  const note = findNote(notes, title);
  if (!note) return `[[${title}]]`;
  return (
    <a
      href="#"
      title="Open this note"
      onClick={(event) => {
        event.preventDefault();
        open(note);
      }}
    >
      {note.title}
    </a>
  );
}

export function LinkedFrom({ note }: { note: Note }) {
  const { notes, open } = useContext(NotesContext);
  const from = linkedFrom(notes, note);
  if (!from.length) return null;
  return (
    <section className="mt-8">
      <h2 className="flex items-center gap-1.5 pb-1.5 text-body-2-medium text-text-tertiary">
        <RiLinkM className="size-4" aria-hidden /> Linked from
      </h2>
      <ul className="-mx-3 grid">
        {from.map((other) => (
          <li key={other.id}>
            <ListRow onClick={() => open(other)}>
              <RiFileTextLine className="size-4 shrink-0 text-foreground-icon-secondary" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{other.title}</span>
              <StatusIcon status={other.status} />
            </ListRow>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface SuggestionsProps {
  notes: Note[];
  active: number;
  place: { left: number; top: number };
  onPick: (note: Note) => void;
}

/** The notes to choose from while a link is typed. */
export function LinkSuggestions({ notes, active, place, onPick }: SuggestionsProps) {
  return (
    <div
      role="listbox"
      aria-label="Link to a note"
      className={cx(MENU_POPOVER_SURFACE, 'absolute z-20 w-72 p-1')}
      style={{ top: place.top, left: `min(${place.left}px, 100% - 18rem)` }}
      // keeps the cursor in the text
      onMouseDown={(event) => event.preventDefault()}
    >
      {notes.map((note, index) => (
        <ListRow
          key={note.id}
          role="option"
          tabIndex={-1}
          aria-selected={index === active}
          className={cx(index === active && 'bg-background-secondary-hover')}
          onClick={() => onPick(note)}
        >
          <span className="min-w-0 flex-1 truncate">{note.title}</span>
          <StatusIcon status={note.status} />
        </ListRow>
      ))}
    </div>
  );
}
