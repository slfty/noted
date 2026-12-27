import { useRef, useState } from 'react';
import { type LayoutChangedMeta, usePanelRef } from 'react-resizable-panels';

const normal = { projects: 220, notes: 300, hidden: false };

function load(): typeof normal {
  try {
    return { ...normal, ...JSON.parse(localStorage.getItem('columns') ?? '{}') };
  } catch {
    return normal;
  }
}

/** Remembers how wide the columns are, in pixels, so a different window size does not change them. */
export function useColumns() {
  const [start] = useState(load);
  const saved = useRef(start);
  const projects = usePanelRef();
  const notes = usePanelRef();

  function save(change: Partial<typeof normal>) {
    saved.current = { ...saved.current, ...change };
    localStorage.setItem('columns', JSON.stringify(saved.current));
  }

  /** The open note gives or takes the space, not the list. */
  function keepNotes() {
    notes.current?.resize(saved.current.notes);
  }

  function showProjects() {
    if (!projects.current?.isCollapsed()) return;
    projects.current.resize(saved.current.projects);
    keepNotes();
    save({ hidden: false });
  }

  function toggleProjects() {
    if (projects.current?.isCollapsed()) return showProjects();
    projects.current?.collapse();
    keepNotes();
    save({ hidden: true });
  }

  function reset() {
    projects.current?.resize(normal.projects);
    notes.current?.resize(normal.notes);
    save(normal);
  }

  /** Only a drag counts. A smaller window may squeeze the columns for a while. */
  function onLayoutChanged(_: unknown, { isUserInteraction }: LayoutChangedMeta) {
    if (!isUserInteraction || !projects.current) return;
    const hidden = projects.current.isCollapsed();
    save({
      hidden,
      projects: hidden ? saved.current.projects : projects.current.getSize().inPixels,
      notes: notes.current?.getSize().inPixels ?? saved.current.notes,
    });
  }

  return {
    projects: { panelRef: projects, defaultSize: start.hidden ? 0 : start.projects },
    notes: { panelRef: notes, defaultSize: start.notes },
    onLayoutChanged,
    showProjects,
    toggleProjects,
    reset,
  };
}
