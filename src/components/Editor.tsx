import {
  RiCheckLine,
  RiMoreLine,
  RiPencilLine,
  RiPushpinFill,
  RiPushpinLine,
  RiSendPlaneLine,
} from '@remixicon/react';
import {
  type DragEvent,
  type FocusEvent,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { Chip } from '@/components/base/badges/chip';
import { Button } from '@/components/base/buttons/button';
import { cx } from '@/utils/cx';
import { api, errorText } from '../api';
import { longDate } from '../lib/dates';
import { countWords, type Format } from '../lib/format';
import { picturesIn, pictureTypes, savePictures } from '../lib/pictures';
import { useSettings } from '../lib/settings';
import { sketchLink } from '../lib/sketch';
import { splitTitle } from '../lib/text';
import type { Note, Template } from '../types';
import { FindingPicker } from './FindingPicker';
import { FormatBar } from './FormatBar';
import { ButtonMenu, type MenuEntry } from './Menu';
import { NoteBody } from './NoteBody';
import { LinkedFrom } from './NoteLinks';
import { Notice } from './Notice';
import { Page } from './Page';
import { formatText, insertBlock, PasteArea } from './PasteArea';
import { PlanPicker } from './PlanPicker';
import { SketchDialog } from './SketchDialog';
import { StatusPicker } from './StatusPicker';
import { Tip } from './Tip';
import { quiet, Toolbar } from './Toolbar';

export type Draft = Pick<
  Note,
  | 'title'
  | 'body'
  | 'kind'
  | 'status'
  | 'pinned'
  | 'plan'
  | 'due'
  | 'weakness'
  | 'severity'
  | 'report'
  | 'report_link'
  | 'reported'
  | 'bounty'
  | 'remind'
>;

/** What menus and the command palette can do with the open note. */
export interface EditorHandle {
  change: (part: Partial<Draft>) => void;
  /** Saves everything typed so far. */
  finish: () => Promise<Note | null>;
  /** Starts writing, or stops when already doing so. */
  edit: () => void;
  sketch: () => void;
  picture: () => void;
}

interface Props {
  ref?: Ref<EditorHandle>;
  project: string;
  /** The note to open, or null for a new one. */
  note: Note | null;
  /** What a new note starts with. */
  template?: Template;
  /** The same note as it is on disk right now. */
  onDisk?: Note;
  menu: MenuEntry[];
  onSaved: (note: Note) => void;
  /** Other notes have new text, because this one got a new title. */
  onLinksChanged: () => void;
  /** Opens what an AI changed. */
  onReview: (note: Note) => void;
  onSend: (id: string) => void;
  onError: (message: string) => void;
}

const pause = 700;

const draftOf = (note: Note | null, template?: Template): Draft => ({
  title: note?.title ?? '',
  body: (note ?? template)?.body.trimEnd() ?? '',
  kind: note?.kind ?? 'note',
  status: note?.status ?? 'none',
  pinned: note?.pinned ?? false,
  plan: note?.plan ?? 'none',
  due: note?.due ?? '',
  weakness: note?.weakness ?? '',
  severity: note?.severity ?? '',
  report: note?.report ?? '',
  report_link: note?.report_link ?? '',
  reported: note?.reported ?? '',
  bounty: note?.bounty ?? '',
  remind: note?.remind ?? '',
});

const changedAt = (note: Note) => Number(note.rev.split('-')[0]);

/** Shows one note and saves it while you type. */
export function Editor({
  ref,
  project,
  note,
  template,
  onDisk,
  menu,
  onSaved,
  onLinksChanged,
  onReview,
  onSend,
  onError,
}: Props) {
  const [draft, setDraft] = useState(() => draftOf(note, template));
  const [writing, setWriting] = useState(!note);
  const [conflict, setConflict] = useState(false);
  /** The open sketch. Its id is null while it is new. */
  const [sketch, setSketch] = useState<{ id: string | null } | null>(null);
  const { formatBar, wordCount, aiEdits, research } = useSettings();

  const picker = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  /** Counted from the end, because the first line can still become the title. */
  const cursor = useRef(0);

  const current = useRef(draft);
  const saved = useRef(note);
  /** The title that links in other notes use. */
  const linked = useRef(note?.title);
  const dirty = useRef(false);
  const blocked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const queue = useRef(Promise.resolve());

  function show(next: Draft) {
    current.current = next;
    setDraft(next);
  }

  function change(part: Partial<Draft>) {
    show({ ...current.current, ...part });
    dirty.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, pause);
  }

  async function write() {
    const next = current.current;
    if (!dirty.current || blocked.current || !(next.title.trim() || next.body.trim())) return;
    dirty.current = false;
    try {
      const title = next.title.trim() ? next.title : (template?.name ?? '');
      saved.current = await api.save({ ...saved.current, ...next, title, project });
      onSaved(saved.current);
    } catch (error) {
      dirty.current = true;
      if (errorText(error) === 'conflict') {
        blocked.current = true;
        setConflict(true);
      } else {
        onError(errorText(error));
      }
    }
  }

  // one save at a time, so each one knows the version before it
  function flush() {
    clearTimeout(timer.current);
    queue.current = queue.current.then(write);
    return queue.current;
  }

  async function updateLinks() {
    const old = linked.current;
    const now = saved.current;
    linked.current = now?.title;
    if (!now || !old || old === now.title) return;
    try {
      await api.renameLinks(project, now.id, old);
      onLinksChanged();
    } catch (error) {
      onError(errorText(error));
    }
  }

  async function finish() {
    // an untouched template is not worth a note
    if (!saved.current && !dirty.current) return null;
    if (!current.current.title.trim() && current.current.body.trim()) {
      const split = template ? { title: template.name } : splitTitle(current.current.body);
      show({ ...current.current, ...split, title: split.title || saved.current?.title || '' });
      dirty.current = true;
    }
    await flush();
    await updateLinks();
    return saved.current;
  }

  useEffect(() => () => void finish(), []);

  // take over changes made in another app, unless there is unsaved text here
  useEffect(() => {
    if (!onDisk || !saved.current || dirty.current) return;
    if (changedAt(onDisk) <= changedAt(saved.current)) return;
    saved.current = onDisk;
    linked.current = onDisk.title;
    show(draftOf(onDisk));
    onSaved(onDisk);
  }, [onDisk]);

  function resolve(keepMine: boolean) {
    if (onDisk) saved.current = onDisk;
    if (!keepMine) show(draftOf(saved.current));
    dirty.current = keepMine;
    blocked.current = false;
    setConflict(false);
    void flush();
  }

  function leaveText(event: FocusEvent<HTMLDivElement>) {
    // switching to another app should not end the edit
    if (!document.hasFocus() || event.currentTarget.contains(event.relatedTarget)) return;
    void finish();
  }

  function stopWriting() {
    setWriting(false);
    void finish();
  }

  function startWriting() {
    flushSync(() => setWriting(true));
    // stay at the place that was being read
    area.current?.focus({ preventScroll: true });
  }

  const edit = () => (writing ? stopWriting() : startWriting());

  function applyFormat(kind: Format) {
    if (area.current) formatText(area.current, kind);
  }

  function rememberCursor() {
    const { length } = current.current.body;
    cursor.current = length - (area.current?.selectionStart ?? length);
  }

  function insertAtCursor(text: string) {
    const { body } = current.current;
    const place = Math.max(body.length - cursor.current, 0);
    const before = body.slice(0, place).trimEnd();
    const after = body.slice(place).trimStart();
    change({ body: [before, text, after].filter(Boolean).join('\n\n') });
  }

  async function addPictures(files: File[]) {
    try {
      const links = await savePictures(files);
      if (area.current) insertBlock(area.current, links);
      else insertAtCursor(links);
    } catch (error) {
      onError(errorText(error));
    }
  }

  function pickPicture() {
    rememberCursor();
    picker.current?.click();
  }

  function drop(event: DragEvent) {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    const pictures = picturesIn(event.dataTransfer);
    if (!pictures.length) return onError('Only PNG, JPEG, GIF and WebP pictures can be added.');
    rememberCursor();
    void addPictures(pictures);
  }

  function startSketch() {
    rememberCursor();
    setSketch({ id: null });
  }

  function saveSketch(id: string) {
    const { body } = current.current;
    const old = sketch?.id;
    setSketch(null);
    if (old) return change({ body: body.replaceAll(sketchLink(old), () => sketchLink(id)) });
    insertAtCursor(sketchLink(id));
    setWriting(false);
  }

  async function review() {
    await finish();
    if (saved.current && !dirty.current) onReview(saved.current);
  }

  async function send() {
    await finish();
    if (saved.current && !dirty.current) onSend(saved.current.id);
  }

  useImperativeHandle(ref, () => ({ change, finish, edit, sketch: startSketch, picture: pickPicture }));

  const empty = !draft.title.trim() && !draft.body.trim();

  return (
    <>
      <Toolbar label={note ? longDate(note.created) : 'New note'}>
        <Tip label={writing ? 'Finish writing' : 'Edit this note'} keys="Ctrl Enter">
          <Button
            variant={writing ? 'primary' : 'secondary'}
            size="small"
            leadingIcon={writing ? RiCheckLine : RiPencilLine}
            className={cx('shrink-0', !writing && quiet)}
            onClick={edit}
          >
            {writing ? 'Done' : 'Edit'}
          </Button>
        </Tip>
        <Tip label={draft.pinned ? 'Remove from the top' : 'Pin to the top'}>
          <Button
            variant="secondary"
            size="small"
            iconOnly
            className={quiet}
            leadingIcon={draft.pinned ? RiPushpinFill : RiPushpinLine}
            aria-label="Pin to the top"
            aria-pressed={draft.pinned}
            disabled={empty}
            onClick={() => change({ pinned: !draft.pinned })}
          />
        </Tip>
        <Tip label="Send to AI">
          <Button
            variant="secondary"
            size="small"
            leadingIcon={RiSendPlaneLine}
            className={cx('shrink-0', quiet)}
            aria-label="Send to AI"
            disabled={empty}
            onClick={send}
          >
            <span className="hidden @lg:inline">Send to AI</span>
          </Button>
        </Tip>
        <ButtonMenu entries={menu}>
          <Button
            variant="secondary"
            size="small"
            iconOnly
            className={quiet}
            leadingIcon={RiMoreLine}
            aria-label="More actions"
            disabled={!note}
          />
        </ButtonMenu>
      </Toolbar>
      <Page>
        <textarea
          className="field-sizing-content w-full resize-none bg-transparent text-title-1-semibold outline-none placeholder:text-text-tertiary"
          rows={1}
          aria-label="Title"
          placeholder="Title"
          autoFocus={!!template && !note}
          readOnly={!writing}
          value={draft.title}
          onChange={(event) => change({ title: event.target.value.replace(/\s*\n\s*/g, ' ') })}
          onBlur={flush}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            area.current?.focus();
          }}
        />
        <div className="@container mt-3 mb-5 flex flex-wrap items-center gap-x-3 gap-y-2">
          <StatusPicker value={draft.status} onChange={(status) => change({ status })} />
          <PlanPicker value={draft} onChange={change} />
          {research && <FindingPicker value={draft} onChange={change} />}
          {aiEdits && note && note.author !== 'me' && <Chip variant="caption">From {note.author}</Chip>}
        </div>
        {conflict && (
          <Notice text="This note was also changed somewhere else.">
            <Button size="small" onClick={() => resolve(true)}>
              Keep mine
            </Button>
            <Button size="small" variant="secondary" onClick={() => resolve(false)}>
              Use the other one
            </Button>
          </Notice>
        )}
        {aiEdits && note?.changed_by && !conflict && (
          <Notice text={`${note.changed_by} changed this note.`}>
            <Button size="small" onClick={review}>
              See changes
            </Button>
          </Notice>
        )}
        {writing && formatBar && <FormatBar onFormat={applyFormat} onPicture={pickPicture} onSketch={startSketch} />}
        <input
          ref={picker}
          type="file"
          accept={pictureTypes}
          multiple
          hidden
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            if (files.length) void addPictures(files);
          }}
        />
        {writing ? (
          <div onBlur={leaveText} onDrop={drop}>
            <PasteArea
              inputRef={area}
              className="min-h-[40vh]"
              autoFocus={!note && !template}
              label="Note text"
              noteId={note?.id}
              placeholder="Start writing, or paste a request, code or log"
              value={draft.body}
              onChange={(body) => change({ body })}
              onKind={(kind) => change({ kind })}
              onPictures={(files) => {
                rememberCursor();
                void addPictures(files);
              }}
              onSubmit={stopWriting}
              onCancel={stopWriting}
            />
          </div>
        ) : (
          <div className="min-h-[40vh]" onDrop={drop}>
            {draft.body.trim() ? (
              <NoteBody note={draft} onChange={(body) => change({ body })} onSketch={(id) => setSketch({ id })} />
            ) : (
              <p className="text-body-regular text-text-tertiary">Nothing written yet</p>
            )}
          </div>
        )}
        {note && !writing && <LinkedFrom note={note} />}
        {wordCount && !empty && <WordCount text={draft.body} />}
      </Page>
      {sketch && <SketchDialog id={sketch.id} onSaved={saveSketch} onClose={() => setSketch(null)} onError={onError} />}
    </>
  );
}

function WordCount({ text }: { text: string }) {
  const words = countWords(text);
  return (
    <p className="mt-6 text-body-2-regular text-text-tertiary tabular-nums">
      {words} {words === 1 ? 'word' : 'words'}
    </p>
  );
}
