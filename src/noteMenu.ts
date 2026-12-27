import {
  RiArrowRightCircleLine,
  RiBugLine,
  RiCheckLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiFileCopy2Line,
  RiFileCopyLine,
  RiFolderTransferLine,
  RiFileList3Line,
  RiKanbanView,
  RiPushpinLine,
  RiSendPlaneLine,
  RiUnpinLine,
} from '@remixicon/react';

import type { Draft } from './components/Editor';
import type { MenuEntry } from './components/Menu';
import { type Note, type Plan, planLabels, type Project, type Status, statusLabels } from './types';

export interface NoteActions {
  change: (note: Note, part: Partial<Draft>) => void;
  send: (note: Note) => void;
  /** Missing when security research is off. */
  report?: (note: Note) => void;
  copy: (note: Note) => void;
  saveTemplate: (note: Note) => void;
  duplicate: (note: Note) => void;
  move: (notes: Note[], to: Project) => void;
  trash: (notes: Note[]) => void;
  keep: (note: Note) => void;
  discard: (note: Note) => void;
}

/** Everything a note can do, for right clicks and the menu above the note. */
export function noteMenu(note: Note, projects: Project[], act: NoteActions): MenuEntry[] {
  if (note.pending) {
    return [
      { label: 'Keep', icon: RiCheckLine, run: () => act.keep(note) },
      { label: 'Discard', icon: RiCloseLine, danger: true, run: () => act.discard(note) },
    ];
  }
  const others = projects.filter((project) => project.id !== note.project);
  const move: MenuEntry = {
    label: 'Move to',
    icon: RiFolderTransferLine,
    items: others.map((project) => ({ label: project.name, run: () => act.move([note], project) })),
  };
  const { report } = act;
  return [
    {
      label: note.pinned ? 'Unpin' : 'Pin to the top',
      icon: note.pinned ? RiUnpinLine : RiPushpinLine,
      run: () => act.change(note, { pinned: !note.pinned }),
    },
    {
      label: 'Mark as',
      icon: RiArrowRightCircleLine,
      items: (Object.keys(statusLabels) as Status[]).map((status) => ({
        label: statusLabels[status],
        checked: note.status === status,
        run: () => act.change(note, { status }),
      })),
    },
    {
      label: 'Plan',
      icon: RiKanbanView,
      items: (Object.keys(planLabels) as Plan[]).map((plan) => ({
        label: planLabels[plan],
        checked: note.plan === plan,
        run: () => act.change(note, plan === 'none' ? { plan, due: '' } : { plan }),
      })),
    },
    'line',
    { label: 'Send to AI', icon: RiSendPlaneLine, run: () => act.send(note) },
    ...(report ? [{ label: 'Write a bug report', icon: RiBugLine, run: () => report(note) }] : []),
    { label: 'Copy as Markdown', icon: RiFileCopyLine, run: () => act.copy(note) },
    { label: 'Duplicate', icon: RiFileCopy2Line, run: () => act.duplicate(note) },
    { label: 'Save as template', icon: RiFileList3Line, run: () => act.saveTemplate(note) },
    ...(others.length ? [move] : []),
    'line',
    { label: 'Move to trash', icon: RiDeleteBinLine, danger: true, run: () => act.trash([note]) },
  ];
}
