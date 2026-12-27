import { type ClipboardEvent, type KeyboardEvent, type RefObject, useContext, useRef, useState } from 'react';
import { LinkButton } from '@/components/base/buttons/link-button';
import { cx } from '@/utils/cx';
import { caretPlace } from '../lib/caret';
import { continueList, type Edit, type Format, format, indent } from '../lib/format';
import { linkName, suggestNotes, unfinishedLink } from '../lib/links';
import { NotesContext } from '../lib/noteContext';
import { picturesIn } from '../lib/pictures';
import { useSettings } from '../lib/settings';
import { type Pasted, recognize } from '../paste';
import type { Kind, Note } from '../types';
import { LinkSuggestions } from './NoteLinks';

const shortcuts: Record<string, Format> = {
  KeyH: 'heading',
  KeyB: 'bold',
  KeyI: 'italic',
  KeyE: 'code',
};
const shiftShortcuts: Record<string, Format> = {
  KeyX: 'strike',
  KeyE: 'block',
  KeyK: 'link',
  Digit7: 'numbers',
  Digit8: 'bullets',
  Digit9: 'tasks',
};

/** Types the change into the field, so undo works like with any other typing. */
export function applyEdit(area: HTMLTextAreaElement, edit: Edit) {
  area.focus();
  area.setSelectionRange(edit.start, edit.end);
  if (edit.text) document.execCommand('insertText', false, edit.text);
  else if (edit.start < edit.end) document.execCommand('delete');
  area.setSelectionRange(...edit.select);
}

/** Puts text on lines of its own at the cursor. */
export function insertBlock(area: HTMLTextAreaElement, text: string) {
  const { value, selectionStart: start, selectionEnd: end } = area;
  const before = value.slice(0, start);
  const gap = !before.trim() || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const block = `${gap}${text}${value.slice(end).startsWith('\n') ? '\n' : '\n\n'}`;
  applyEdit(area, { start, end, text: block, select: [start + block.length, start + block.length] });
}

export function formatText(area: HTMLTextAreaElement, kind: Format) {
  applyEdit(area, format(area.value, area.selectionStart, area.selectionEnd, kind));
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  onKind?: (kind: Kind) => void;
  onPictures: (files: File[]) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  label: string;
  /** The note this text belongs to, which should not link to itself. */
  noteId?: string;
  className?: string;
  placeholder?: string;
  autoFocus?: boolean;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
}

/** A growing text field that formats pasted requests, code and logs. */
export function PasteArea({
  value,
  onChange,
  onKind,
  onPictures,
  onSubmit,
  onCancel,
  label,
  noteId,
  placeholder,
  autoFocus,
  inputRef,
  className,
}: Props) {
  const { smartPaste, spelling } = useSettings();
  const own = useRef<HTMLTextAreaElement>(null);
  const area = inputRef ?? own;
  const [pasted, setPasted] = useState<(Pasted & { raw: string }) | null>(null);

  const { notes } = useContext(NotesContext);
  const [link, setLink] = useState<{ typed: string; end: number; active: number } | null>(null);
  const suggested = link ? suggestNotes(notes, link.typed).filter(({ id }) => id !== noteId) : [];

  /** Looks for an unfinished link whenever the cursor moves. */
  function followCursor({ value, selectionStart, selectionEnd }: HTMLTextAreaElement) {
    const typed = selectionStart === selectionEnd ? unfinishedLink(value, selectionStart) : null;
    if (typed === null) return setLink(null);
    setLink((old) => (old?.typed === typed && old.end === selectionStart ? old : { typed, end: selectionStart, active: 0 }));
  }

  function addLink({ title }: Note) {
    if (!link || !area.current) return;
    const text = `[[${linkName(title)}]]`;
    const start = link.end - link.typed.length - 2;
    const end = value.startsWith(']]', link.end) ? link.end + 2 : link.end;
    applyEdit(area.current, { start, end, text, select: [start + text.length, start + text.length] });
    setLink(null);
  }

  /** Keys for the list of notes. Returns false when they are meant for the text. */
  function chooseLink(event: KeyboardEvent) {
    if (!link || !suggested.length || event.ctrlKey || event.metaKey) return false;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) setLink({ ...link, active: (link.active + step + suggested.length) % suggested.length });
    else if (event.key === 'Enter' || event.key === 'Tab') addLink(suggested[link.active]);
    else if (event.key === 'Escape') setLink(null);
    else return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  function paste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const raw = event.clipboardData.getData('text/plain');
    const pictures = picturesIn(event.clipboardData);
    // some apps add a picture of copied text, and then the text is what people want
    if (pictures.length && !raw) {
      event.preventDefault();
      return onPictures(pictures);
    }
    const found = smartPaste ? recognize(raw) : null;
    if (!found) return;

    event.preventDefault();
    const { selectionStart, selectionEnd } = event.currentTarget;
    const before = value.slice(0, selectionStart);
    const after = value.slice(selectionEnd);
    const gap = before && !before.endsWith('\n') ? '\n\n' : '';
    onChange(`${before}${gap}${found.text}\n${after}`);
    if (!before.trim()) onKind?.(found.kind);
    setPasted({ ...found, raw });
  }

  function keepPlain() {
    if (!pasted) return;
    onChange(value.replace(pasted.text, () => pasted.raw));
    onKind?.('note');
    setPasted(null);
  }

  function edit(event: KeyboardEvent, change: Edit | null) {
    if (!change || !area.current) return;
    event.preventDefault();
    applyEdit(area.current, change);
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (chooseLink(event)) return;
    const { selectionStart, selectionEnd } = event.currentTarget;
    const control = (event.ctrlKey || event.metaKey) && !event.altKey;
    const kind = control && (event.shiftKey ? shiftShortcuts : shortcuts)[event.code];
    if (kind) return edit(event, format(value, selectionStart, selectionEnd, kind));
    if (event.key === 'Tab' && !control)
      return edit(event, indent(value, selectionStart, selectionEnd, event.shiftKey));

    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      setPasted(null);
      onSubmit();
    } else if (event.key === 'Escape' && onCancel) {
      event.stopPropagation();
      onCancel();
    } else if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      if (selectionStart === selectionEnd) edit(event, continueList(value, selectionStart));
    }
  }

  return (
    <div className="relative">
      <textarea
        className={cx(
          'field-sizing-content w-full resize-none bg-transparent font-(family-name:--note-font) text-(length:--note-size) leading-[1.65] outline-none placeholder:text-text-tertiary',
          className,
        )}
        ref={area}
        rows={1}
        value={value}
        aria-label={label}
        placeholder={placeholder}
        autoFocus={autoFocus}
        spellCheck={spelling}
        onChange={(event) => {
          onChange(event.target.value);
          followCursor(event.target);
        }}
        onPaste={paste}
        onKeyDown={keyDown}
        onSelect={(event) => followCursor(event.currentTarget)}
        onBlur={() => setLink(null)}
      />
      {link && area.current && suggested.length > 0 && (
        <LinkSuggestions
          notes={suggested}
          active={link.active}
          place={caretPlace(area.current, link.end - link.typed.length)}
          onPick={addLink}
        />
      )}
      {pasted && value.includes(pasted.text) && (
        <p className="pt-2 text-body-2-regular text-text-secondary">
          Formatted as {pasted.label}.{' '}
          <LinkButton size="small" onClick={keepPlain}>
            Keep as plain text
          </LinkButton>
        </p>
      )}
    </div>
  );
}
