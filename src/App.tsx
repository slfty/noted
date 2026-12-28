import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  RiAddLine,
  RiArrowRightCircleLine,
  RiBugLine,
  RiCheckboxCircleLine,
  RiDeleteBinLine,
  RiFileCopy2Line,
  RiFileCopyLine,
  RiFileList3Line,
  RiFileUploadLine,
  RiFolderAddLine,
  RiFolderOpenLine,
  RiForbid2Line,
  RiHistoryLine,
  RiImageAddLine,
  RiKanbanView,
  RiKeyboardLine,
  RiLinksLine,
  RiMoonLine,
  RiPencilRuler2Line,
  RiPushpinLine,
  RiRestartLine,
  RiSendPlaneLine,
  RiSettings3Line,
  RiShareLine,
  RiSideBarLine,
  RiZoomInLine,
  RiZoomOutLine,
} from '@remixicon/react';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { Button } from '@/components/base/buttons/button';
import { toast, Toaster } from '@/components/base/toast/toast';
import { api, errorText, inApp } from './api';
import { cx } from '@/utils/cx';
import { Board } from './components/Board';
import { ChangesDialog } from './components/ChangesDialog';
import { type Action, CommandPalette } from './components/CommandPalette';
import { type Draft, Editor, type EditorHandle } from './components/Editor';
import { EmptyState } from './components/EmptyState';
import { Findings, loadFindings } from './components/Findings';
import { ImportDialog } from './components/ImportDialog';
import { Mascot } from './components/Mascot';
import { ButtonMenu, type MenuEntry } from './components/Menu';
import { NoteList, type View } from './components/NoteList';
import { Overview } from './components/Overview';
import { ProjectSidebar } from './components/ProjectSidebar';
import { ReportDialog } from './components/ReportDialog';
import { SendDialog } from './components/SendDialog';
import { SettingsDialog, type SettingsTab } from './components/SettingsDialog';
import { SetupDialog } from './components/SetupDialog';
import { Suggestion } from './components/Suggestion';
import { Toolbar } from './components/Toolbar';
import { TrashDialog } from './components/TrashDialog';
import { WindowButtons } from './components/WindowButtons';
import { useColumns } from './lib/columns';
import { isUnanswered } from './lib/findings';
import { NotesContext } from './lib/noteContext';
import { readRequests, requestNotes, type SavedRequest } from './lib/requests';
import { changeSettings, defaults, getSettings, resizeText, useSettings } from './lib/settings';
import { allTemplates } from './lib/templates';
import { findUpdate, findUpdateNow } from './lib/updates';
import { type NoteActions, noteMenu } from './noteMenu';
import type { Access, Note, NoteDraft, Plan, Project, Section, Template } from './types';

/** An open note. The note is null until a new one is saved for the first time. */
interface Opened {
  key: number;
  note: Note | null;
  template?: Template;
}

// thin to look at, wider to grab
const divider =
  'relative w-px bg-separator-border outline-none after:absolute after:inset-y-0 after:-inset-x-1 focus-visible:bg-border-focus-ring data-[separator=active]:bg-border-button-active';

// reading a bigger file would freeze the window
const longestImport = 100_000_000;

const showError = (message: string) => void toast.error(message);

export function App() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [current, setCurrent] = useState<string | null>(() => localStorage.getItem('project'));
  const [notes, setNotes] = useState<Note[]>([]);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [sending, setSending] = useState<string[] | null>(null);
  const [reporting, setReporting] = useState<Note[] | null>(null);
  const [reviewing, setReviewing] = useState<Note | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [dialog, setDialog] = useState<'commands' | 'setup' | 'trash' | null>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);
  const [view, setView] = useState<View>('overview');
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState<SavedRequest[] | null>(null);
  const { sidebar, research, mascot } = useSettings();
  const floating = sidebar === 'floating';
  const columns = useColumns(floating);
  const importFile = useRef<HTMLInputElement>(null);
  const editor = useRef<EditorHandle>(null);
  const loads = useRef(0);
  const keys = useRef(0);
  const savingSections = useRef<Promise<unknown>>(Promise.resolve());

  const project = projects?.find((item) => item.id === current) ?? null;
  const kept = notes.filter((note) => !note.pending);
  const openNote = opened?.note ?? null;

  const load = useCallback(async () => {
    const turn = ++loads.current;
    try {
      const found = await api.projects();
      const open = found.find((item) => item.id === current) ?? found[0];
      const [list, saved, groups] = await Promise.all([
        open ? api.notes(open.id) : [],
        api.templates(),
        // the projects are still useful without them
        api.sections().catch((error) => {
          showError(errorText(error));
          return [];
        }),
      ]);
      // a slower, older load must not replace a newer one
      if (turn !== loads.current) return;
      setProjects(found);
      setNotes(list);
      setTemplates(saved);
      setSections(groups);
      setCurrent(open?.id ?? null);
    } catch (error) {
      setProjects((old) => old ?? []);
      showError(errorText(error));
    }
  }, [current]);

  useEffect(() => {
    void load();
    return api.onChange(load);
  }, [load]);

  // a slow disk must not keep the window open
  const saveAll = () => Promise.race([editor.current?.finish(), new Promise((done) => setTimeout(done, 2000))]);

  useEffect(() => {
    // being offline is no reason to complain
    const look = () => void (getSettings().updates && findUpdate(saveAll).catch(() => {}));
    const every = () => {
      look();
      void lookForFindings().catch(() => {});
    };
    every();
    const timer = setInterval(every, 6 * 60 * 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const { shortcut, background } = getSettings();
    api.setShortcut(shortcut).catch((error) => showError(errorText(error)));
    api.setBackground(background).catch((error) => showError(errorText(error)));
    if (!inApp) return;

    const app = getCurrentWindow();
    const stops = [
      app.onCloseRequested(async (event) => {
        const stay = getSettings().background;
        if (stay) event.preventDefault();
        await saveAll();
        if (stay) await app.hide();
      }),
      listen('quit', async () => {
        await saveAll();
        await app.destroy();
      }),
    ];
    return () => stops.forEach((stop) => void stop.then((off) => off()));
  }, []);

  useEffect(() => {
    if (current) localStorage.setItem('project', current);
  }, [current]);

  useEffect(() => {
    function keyDown(event: KeyboardEvent) {
      // text fields and open windows handle their own keys first
      if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      const busy = dialog || settingsTab || sending || reporting || reviewing || importing;
      if (key === 'k' && !event.shiftKey) setDialog((old) => (old === 'commands' ? null : 'commands'));
      else if (key === '+' || key === '=') resizeText(1);
      else if (key === '-') resizeText(-1);
      else if (key === '0') changeSettings({ textSize: defaults.textSize });
      else if (busy) return;
      else if (key === 'n' && project) open(null);
      else if (key === 'enter' && editor.current) editor.current.edit();
      else if (key === 'd') openNote && !openNote.pending && actions.duplicate(openNote);
      else if (key === 'b' && event.shiftKey) columns.toggleProjects();
      else if (key === ',') setSettingsTab('general');
      else return;
      event.preventDefault();
    }
    window.addEventListener('keydown', keyDown);
    return () => window.removeEventListener('keydown', keyDown);
  });

  function open(note: Note | null, template?: Template) {
    setSelected([]);
    setOpened({ key: ++keys.current, note, template });
  }

  function startProject() {
    columns.showProjects();
    setCreating(true);
  }

  function show(next: View) {
    setSelected([]);
    setOpened(null);
    setView(next);
  }

  /** Turns security research on for people who already have findings, and says once a day which reports have no answer. */
  async function lookForFindings() {
    const today = new Date().toDateString();
    if (getSettings().research === false) return;
    if (getSettings().research && localStorage.getItem('reminded') === today) return;
    const findings = await loadFindings(await api.projects());
    if (getSettings().research === null) changeSettings({ research: findings.length > 0 });
    if (localStorage.getItem('reminded') === today) return;
    const waiting = findings.filter((note) => isUnanswered(note));
    if (!waiting.length) return;
    localStorage.setItem('reminded', today);
    toast(waiting.length === 1 ? 'A report has no answer yet' : `${waiting.length} reports have no answer yet`, {
      description: waiting.length === 1 ? waiting[0].title : 'It may be time to ask again.',
      id: 'reminder',
      duration: 15_000,
      actions: [{ label: 'Show', onClick: () => show('findings') }],
    });
  }

  function openFrom(note: Note) {
    if (note.project !== current) openProject(note.project);
    open(note);
  }

  async function readImport(file: File) {
    await attempt(async () => {
      if (file.size > longestImport) throw new Error('This file is larger than 100 MB. Save fewer requests.');
      const requests = readRequests(await file.text());
      if (!requests.length) throw new Error('There are no requests in this file.');
      setImporting(requests);
    });
  }

  const importRequests = (requests: SavedRequest[]) =>
    attempt(async () => {
      for (const note of requestNotes(requests)) await api.save({ ...note, project: project!.id });
      setImporting(null);
      toast(requests.length === 1 ? 'Imported 1 request.' : `Imported ${requests.length} requests.`);
    });

  /** Runs something that can fail and shows why it did. */
  async function attempt(action: () => Promise<unknown>) {
    try {
      await action();
      return true;
    } catch (error) {
      showError(errorText(error));
      return false;
    }
  }

  function openProject(id: string) {
    show(id === current || view === 'findings' ? 'overview' : view);
    if (id === current) return;
    setNotes([]);
    setCurrent(id);
  }

  const create = (name: string) => attempt(async () => openProject((await api.createProject(name)).id));

  const setAccess = (id: string, access: Access) =>
    attempt(async () => {
      await api.setAccess(id, access);
      await load();
    });

  /** Shows the change at once and saves it. One after the other, so the last one wins. */
  function changeSections(next: Section[]) {
    // a load that already started would bring the old ones back
    loads.current++;
    setSections(next);
    const save = savingSections.current.then(() => attempt(() => api.saveSections(next)));
    savingSections.current = save.then((saved) => (saved ? undefined : load()));
  }

  function undoToast(message: string, keys: string[]) {
    toast(message, {
      actions: [{ label: 'Undo', onClick: () => void attempt(() => Promise.all(keys.map(api.restore))) }],
    });
  }

  const trashProject = ({ id, name }: Project) =>
    attempt(async () => {
      if (id === current) await leave(notes);
      undoToast(`${name} is in the trash.`, [await api.trashProject(id)]);
    });

  /** Saves and closes the open note, if it is one of these. */
  async function leave(leaving: Note[]) {
    if (!openNote || !leaving.some((note) => note.id === openNote.id)) return;
    await editor.current?.finish();
    setOpened(null);
  }

  /** The newest text, even while someone is still typing. */
  async function latest(note: Note) {
    return (note.id === openNote?.id && (await editor.current?.finish())) || note;
  }

  /** Changes a note that is not open. The list can be a moment behind, so this starts from the file. */
  async function patch(note: Note, part: Partial<Note>) {
    const saved = await api.notes(note.project);
    return api.save({ ...(saved.find((item) => item.id === note.id) ?? note), ...part });
  }

  const actions: NoteActions = {
    change(note, part: Partial<Draft>) {
      if (note.id === openNote?.id && editor.current) editor.current.change(part);
      else void attempt(() => patch(note, part));
    },
    send: (note) =>
      attempt(async () => {
        await latest(note);
        setSending([note.id]);
      }),
    report: research
      ? (note) =>
          attempt(async () => {
            await latest(note);
            await report([note.id]);
          })
      : undefined,
    saveTemplate: (note) =>
      attempt(async () => {
        const { title, body } = await latest(note);
        const name = await api.saveTemplate(title, body);
        await load();
        toast(`Saved as the template “${name}”.`);
      }),
    copy: (note) =>
      attempt(async () => {
        const { title, body } = await latest(note);
        await api.copy(`# ${title}\n\n${body}`);
        toast('Copied as Markdown.');
      }),
    duplicate: (note) =>
      attempt(async () => {
        const { title, body, kind, status, plan, due, weakness, severity } = await latest(note);
        const copy = { title: `${title} (copy)`, body, kind, status, plan, due, weakness, severity };
        open(await api.save({ project: note.project, ...copy }));
      }),
    move: (moving, to) =>
      attempt(async () => {
        await leave(moving);
        for (const note of moving) await api.move(note.project, note.id, to.id);
        setSelected([]);
        toast(moving.length === 1 ? `Moved to ${to.name}.` : `Moved ${moving.length} notes to ${to.name}.`);
      }),
    trash: (leaving) =>
      attempt(async () => {
        await leave(leaving);
        const keys = [];
        for (const note of leaving) keys.push(await api.trash(note.project, note.id));
        setSelected([]);
        undoToast(
          leaving.length === 1 ? 'Note moved to the trash.' : `${leaving.length} notes moved to the trash.`,
          keys,
        );
      }),
    keep: (note) => attempt(async () => open(await patch(note, { pending: false }))),
    discard: (note) =>
      attempt(async () => {
        await leave([note]);
        undoToast('Suggestion discarded.', [await api.trash(note.project, note.id)]);
      }),
  };

  async function report(ids: string[]) {
    // the list can be a moment behind the files
    const saved = await api.notes(project!.id);
    setReporting(saved.filter((note) => ids.includes(note.id)));
  }

  /** The open note, or else what worked in this project. */
  function reportable() {
    if (openNote) return openNote.pending ? [] : [openNote];
    const worked = kept.filter((note) => note.status === 'worked');
    return worked.length ? worked : kept.filter((note) => note.status !== 'dead-end');
  }

  const deleteTemplate = ({ name, body }: Template) =>
    attempt(async () => {
      await api.deleteTemplate(name);
      await load();
      const undo = () => attempt(async () => (await api.saveTemplate(name, body), await load()));
      toast(`Template “${name}” deleted.`, { actions: [{ label: 'Undo', onClick: () => void undo() }] });
    });

  const templateMenu: MenuEntry[] = [
    ...allTemplates(templates, !!research).map((template) => ({
      label: template.name,
      icon: RiFileList3Line,
      run: () => open(null, template),
    })),
    ...(research
      ? [
          'line' as const,
          { label: 'Import from Burp or HAR', icon: RiFileUploadLine, run: () => importFile.current?.click() },
        ]
      : []),
    ...(templates.length
      ? [
          'line' as const,
          {
            label: 'Delete a template',
            icon: RiDeleteBinLine,
            items: templates.map((template) => ({ label: template.name, run: () => deleteTemplate(template) })),
          },
        ]
      : []),
  ];

  const menuFor = (note: Note) => noteMenu(note, projects ?? [], actions);

  function plan(id: string, plan: Plan) {
    const note = notes.find((item) => item.id === id);
    if (note && note.plan !== plan) actions.change(note, { plan });
  }

  const addTask = (title: string, plan: Plan) =>
    attempt(() => api.save({ project: project!.id, title, body: '', kind: 'note', status: 'none', plan } as NoteDraft));

  function toggleSelected(id: string) {
    // the open note counts as the first one, like in a file list
    const start = selected.length === 0 && openNote && !openNote.pending ? [openNote.id] : selected;
    setSelected(start.includes(id) ? start.filter((item) => item !== id) : [...start, id]);
    setOpened(null);
  }

  function commands(): Action[] {
    const list: Action[] = [];
    if (project)
      list.push({ label: 'New note', icon: RiAddLine, shortcut: 'Ctrl N', words: 'add write', run: () => open(null) });
    if (project) {
      for (const template of allTemplates(templates, !!research)) {
        list.push({
          label: `New from template: ${template.name}`,
          icon: RiFileList3Line,
          words: 'note add',
          run: () => open(null, template),
        });
      }
    }
    if (project && research) {
      list.push(
        {
          label: 'Import from Burp or HAR',
          icon: RiFileUploadLine,
          words: 'requests file browser proxy',
          run: () => importFile.current?.click(),
        },
        { label: 'Findings', icon: RiBugLine, words: 'vulnerabilities reports bounty', run: () => show('findings') },
      );
    }
    if (project && opened && !openNote?.pending) {
      list.push({
        label: 'Add a sketch',
        icon: RiPencilRuler2Line,
        words: 'draw drawing',
        run: () => editor.current?.sketch(),
      });
      list.push({
        label: 'Add a picture',
        icon: RiImageAddLine,
        words: 'screenshot image photo',
        run: () => editor.current?.picture(),
      });
    }
    if (openNote && !openNote.pending) {
      const mark = (status: Note['status']) => () => editor.current?.change({ status });
      list.push(
        { label: 'Send this note to AI', icon: RiSendPlaneLine, words: 'copy', run: () => actions.send(openNote) },
        {
          label: openNote.pinned ? 'Unpin this note' : 'Pin this note',
          icon: RiPushpinLine,
          words: 'top favorite',
          run: () => actions.change(openNote, { pinned: !openNote.pinned }),
        },
        { label: 'Copy this note as Markdown', icon: RiFileCopyLine, run: () => actions.copy(openNote) },
        {
          label: 'Duplicate this note',
          icon: RiFileCopy2Line,
          shortcut: 'Ctrl D',
          words: 'copy',
          run: () => actions.duplicate(openNote),
        },
        { label: 'Mark as next step', icon: RiArrowRightCircleLine, words: 'status todo', run: mark('next') },
        { label: 'Mark as worked', icon: RiCheckboxCircleLine, words: 'status done', run: mark('worked') },
        { label: 'Mark as dead end', icon: RiForbid2Line, words: 'status failed', run: mark('dead-end') },
        {
          label: 'Move this note to trash',
          icon: RiDeleteBinLine,
          words: 'delete remove',
          run: () => actions.trash([openNote]),
        },
      );
    }
    if (project) {
      list.push(
        { label: 'Where was I?', icon: RiHistoryLine, words: 'overview home', run: () => show('overview') },
        { label: 'Plan', icon: RiKanbanView, words: 'board tasks todo kanban', run: () => show('board') },
        {
          label: project.access === 'private' ? 'Let AIs read this project' : 'Make this project private',
          icon: RiShareLine,
          words: 'share claude chatgpt access stop',
          run: () => setAccess(project.id, project.access === 'private' ? 'read' : 'private'),
        },
      );
    }
    const evidence = reportable();
    if (research && evidence.length > 0) {
      list.push({
        label: 'Write a bug report',
        icon: RiBugLine,
        words: 'finding vulnerability draft',
        run: () => void (openNote ? actions.report?.(openNote) : attempt(() => report(evidence.map((note) => note.id)))),
      });
    }
    if (kept.length > 0) {
      list.push({
        label: 'Send all notes to AI',
        icon: RiSendPlaneLine,
        words: 'copy',
        run: () => setSending(kept.map((note) => note.id)),
      });
    }
    list.push(
      { label: 'New project', icon: RiFolderAddLine, words: 'create add', run: startProject },
      {
        label: 'Show or hide projects',
        icon: RiSideBarLine,
        shortcut: 'Ctrl Shift B',
        words: 'sidebar panel',
        run: columns.toggleProjects,
      },
      {
        label: 'Larger text',
        icon: RiZoomInLine,
        shortcut: 'Ctrl +',
        words: 'zoom font size',
        run: () => resizeText(1),
      },
      {
        label: 'Smaller text',
        icon: RiZoomOutLine,
        shortcut: 'Ctrl -',
        words: 'zoom font size',
        run: () => resizeText(-1),
      },
      {
        label: 'Reset sizes',
        icon: RiRestartLine,
        words: 'default columns text',
        run: () => {
          columns.reset();
          changeSettings({ textSize: defaults.textSize });
        },
      },
      {
        label: 'Switch between light and dark',
        icon: RiMoonLine,
        words: 'theme black white mode',
        run: () => changeSettings({ theme: document.documentElement.classList.contains('dark') ? 'light' : 'dark' }),
      },
      {
        label: 'Settings',
        icon: RiSettings3Line,
        shortcut: 'Ctrl ,',
        words: 'options preferences',
        run: () => setSettingsTab('general'),
      },
      { label: 'Keyboard shortcuts', icon: RiKeyboardLine, words: 'keys help', run: () => setSettingsTab('keys') },
      { label: 'Open trash', icon: RiDeleteBinLine, words: 'deleted restore', run: () => setDialog('trash') },
      {
        label: 'Connect AI',
        icon: RiLinksLine,
        words: 'setup mcp claude chatgpt codex cursor gemini',
        run: () => setDialog('setup'),
      },
      {
        label: 'Open notes folder',
        icon: RiFolderOpenLine,
        words: 'files explorer',
        run: () => void api.openFolder().catch((error) => showError(errorText(error))),
      },
    );
    return list;
  }

  function detail() {
    if (!project) return null;
    if (selected.length > 0) {
      const chosen = notes.filter((note) => selected.includes(note.id));
      return (
        <EmptyState title={selected.length === 1 ? '1 note selected' : `${selected.length} notes selected`}>
          <Button onClick={() => setSending(selected)}>Send to AI</Button>
          {research && (
            <Button variant="secondary" onClick={() => attempt(() => report(selected))}>
              Write a bug report
            </Button>
          )}
          {projects!.length > 1 && (
            <ButtonMenu
              entries={projects!
                .filter((item) => item.id !== project.id)
                .map((item) => ({ label: item.name, run: () => actions.move(chosen, item) }))}
            >
              <Button variant="secondary">Move to</Button>
            </ButtonMenu>
          )}
          <Button variant="secondary" onClick={() => actions.trash(chosen)}>
            Move to trash
          </Button>
          <Button variant="ghost" onClick={() => setSelected([])}>
            Clear
          </Button>
        </EmptyState>
      );
    }
    if (openNote?.pending) {
      return (
        <Suggestion note={openNote} onKeep={() => actions.keep(openNote)} onDiscard={() => actions.discard(openNote)} />
      );
    }
    if (opened) {
      return (
        <Editor
          key={opened.key}
          ref={editor}
          project={project.id}
          note={openNote}
          template={opened.template}
          onDisk={notes.find((note) => note.id === openNote?.id)}
          menu={openNote ? menuFor(openNote) : []}
          onSaved={(note) => setOpened((old) => (old?.key === opened.key ? { ...old, note } : old))}
          onLinksChanged={load}
          onReview={setReviewing}
          onSend={(id) => setSending([id])}
          onError={showError}
        />
      );
    }
    if (view === 'findings' && research) {
      return (
        <>
          <Toolbar label="All projects" />
          <Findings projects={projects!} onOpen={openFrom} onError={showError} />
        </>
      );
    }
    if (view === 'board') {
      return (
        <>
          <Toolbar label="Plan" />
          <Board notes={kept} menu={menuFor} onOpen={open} onPlan={plan} onAdd={addTask} />
        </>
      );
    }
    return (
      <>
        <Toolbar label="Overview" />
        <Overview
          project={project}
          notes={kept}
          onOpen={open}
          onNew={() => open(null)}
          onAccess={(access) => setAccess(project.id, access)}
          onSendAll={() => setSending(kept.map((note) => note.id))}
        />
      </>
    );
  }

  const shown = view === 'findings' && !research ? 'overview' : view;
  const page = !opened && selected.length === 0 ? shown : null;
  const links = useMemo(() => ({ notes, open: (note: Note) => open(note) }), [notes]);

  return (
    <div className="h-full select-none">
      {projects && (
        // the notes column only exists with a project, so the panels start over when one appears
        <Group key={project ? 'project' : 'welcome'} onLayoutChanged={columns.onLayoutChanged}>
          <Panel
            id="projects"
            {...columns.projects}
            collapsible
            minSize={170}
            maxSize={360}
            groupResizeBehavior="preserve-pixel-size"
          >
            <div className={cx('h-full', floating && 'p-2')}>
              <ProjectSidebar
                projects={projects ?? []}
                sections={sections}
                onSections={changeSections}
                current={current}
                creating={creating}
                onCreating={(on) => (on ? startProject() : setCreating(false))}
                onOpen={openProject}
                onCreate={create}
                onSearch={() => setDialog('commands')}
                onRename={(id, name) => attempt(() => api.renameProject(id, name))}
                onColor={(id, color) => attempt(() => api.setColor(id, color))}
                onAccess={setAccess}
                onTrash={trashProject}
                findings={page === 'findings'}
                onFindings={research ? () => show('findings') : undefined}
                floating={floating}
                folded={columns.folded}
                onToggle={columns.toggleProjects}
                onSetup={() => setDialog('setup')}
                onSettings={() => setSettingsTab('general')}
                onOpenTrash={() => setDialog('trash')}
              />
            </div>
          </Panel>
          <Separator className={cx(divider, floating && 'bg-transparent')} />
          {project && (
            <>
              <Panel
                id="notes"
                {...columns.notes}
                minSize={220}
                maxSize={560}
                groupResizeBehavior="preserve-pixel-size"
              >
                <NoteList
                  project={project}
                  notes={notes}
                  openId={openNote?.id ?? null}
                  view={page}
                  selected={selected}
                  onOpen={open}
                  menu={menuFor}
                  onView={show}
                  onTrash={(note) => (note.pending ? actions.discard(note) : actions.trash([note]))}
                  onSelect={toggleSelected}
                  onNew={() => open(null)}
                  templates={templateMenu}
                  onToggleProjects={floating ? undefined : columns.toggleProjects}
                />
              </Panel>
              <Separator className={divider} />
            </>
          )}
          <Panel id="note" minSize={380}>
            <main className="flex h-full min-w-0 flex-col">
              <NotesContext value={links}>{detail()}</NotesContext>
              {projects?.length === 0 && (
                <EmptyState title="Welcome to Noted" text="Create a project for each app, target or idea you work on.">
                  <Button onClick={startProject}>Create a project</Button>
                </EmptyState>
              )}
            </main>
          </Panel>
        </Group>
      )}
      <WindowButtons />
      {mascot && project && <Mascot key={project.id} project={project} notes={notes} onOpen={openFrom} />}
      <input
        ref={importFile}
        type="file"
        accept=".har,.json,.xml"
        aria-label="File with requests"
        hidden
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          event.target.value = '';
          if (file) void readImport(file);
        }}
      />

      {dialog === 'commands' && (
        <CommandPalette
          actions={commands()}
          projects={projects ?? []}
          recent={notes.toSorted((a, b) => b.updated.localeCompare(a.updated)).slice(0, 4)}
          onProject={openProject}
          onNote={openFrom}
          onClose={() => setDialog(null)}
          onError={showError}
        />
      )}
      {dialog === 'setup' && <SetupDialog onClose={() => setDialog(null)} onError={showError} />}
      {dialog === 'trash' && (
        <TrashDialog projects={projects ?? []} onClose={() => setDialog(null)} onError={showError} />
      )}
      {settingsTab && (
        <SettingsDialog
          tab={settingsTab}
          onClose={() => setSettingsTab(null)}
          onResetColumns={columns.reset}
          onUpdate={() => findUpdateNow(saveAll)}
          onError={showError}
        />
      )}
      {importing && project && (
        <ImportDialog
          requests={importing}
          project={project.name}
          onImport={importRequests}
          onClose={() => setImporting(null)}
        />
      )}
      {sending && project && (
        <SendDialog
          project={project.id}
          isPrivate={project.access === 'private'}
          ids={sending}
          onClose={() => setSending(null)}
          onError={showError}
          onSent={() => {
            setSending(null);
            setSelected([]);
            toast('Copied. Paste it into a chat.');
          }}
        />
      )}
      {reviewing && (
        <ChangesDialog
          note={reviewing}
          onClose={() => setReviewing(null)}
          onSettle={(keep) => {
            setReviewing(null);
            void attempt(async () => open(await api.settle(reviewing.project, reviewing.id, keep)));
          }}
        />
      )}
      {reporting && project && (
        <ReportDialog
          project={project.id}
          notes={reporting}
          onClose={() => setReporting(null)}
          onError={showError}
          onSaved={(note) => {
            setReporting(null);
            open(note);
          }}
          onExported={(folder) => {
            setReporting(null);
            toast('The report is in your Downloads.', {
              actions: [{ label: 'Open folder', onClick: () => void attempt(() => api.openReport(folder)) }],
            });
          }}
        />
      )}
      <Toaster position="bottom-center" />
    </div>
  );
}
