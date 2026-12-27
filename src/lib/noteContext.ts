import { createContext } from 'react';
import type { Note } from '../types';

/** The notes that links can point to. Without a provider, links stay plain text. */
export const NotesContext = createContext<{ notes: Note[]; open: (note: Note) => void }>({
  notes: [],
  open: () => {},
});
