import { useEffect, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/base/modal/modal';
import { SegmentedControl, SegmentedControlItem } from '@/components/base/segmented-control/segmented-control';
import { api, errorText } from '../api';
import { buildReport, forWebsite, leftToFill, picturesOf } from '../lib/report';
import { splitTitle } from '../lib/text';
import type { Handoff, Note } from '../types';
import { Markdown } from './Markdown';

interface Props {
  project: string;
  notes: Note[];
  onClose: () => void;
  onSaved: (note: Note) => void;
  onExported: (folder: string) => void;
  onError: (message: string) => void;
}

/** Drafts a bug report from notes, to finish here and hand in. */
export function ReportDialog({ project, notes, onClose, onSaved, onExported, onError }: Props) {
  const [draft, setDraft] = useState<Handoff | null>(null);
  const [text, setText] = useState('');
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const [copied, setCopied] = useState(false);

  // only once, so later changes to the notes don't replace the draft
  useEffect(() => {
    api.mask(buildReport(notes)).then(
      (masked) => {
        setDraft(masked);
        setText(masked.text);
      },
      (error) => {
        onError(errorText(error));
        onClose();
      },
    );
  }, []);

  async function attempt(action: () => Promise<void>) {
    try {
      await action();
    } catch (error) {
      onError(errorText(error));
    }
  }

  const copy = () =>
    attempt(async () => {
      await api.copy(forWebsite(text));
      setCopied(true);
    });

  const save = () =>
    attempt(async () => {
      const { title, body } = splitTitle(text);
      onSaved(await api.save({ project, title: `Report: ${title}`, body, kind: 'note', status: 'none' }));
    });

  const exportFiles = () => attempt(async () => onExported(await api.exportReport(text)));

  const edited = !!draft && text !== draft.text;
  const left = leftToFill(text);
  const pictures = picturesOf(text).length;
  const masked = draft?.masked
    ? `${draft.masked} ${draft.masked === 1 ? 'secret was' : 'secrets were'} hidden. Unusual ones can be missed.`
    : 'No secrets were recognized. Unusual ones can be missed.';

  return (
    <Modal
      isOpen
      size="xl"
      // a click next to the window should not throw away edits
      isDismissable={!edited}
      isKeyboardDismissDisabled={edited}
      onOpenChange={(open) => !open && onClose()}
    >
      <ModalHeader
        title="Bug report"
        description={pictures ? `${masked} Check the pictures yourself, nothing in them is hidden.` : masked}
      />
      <ModalBody className="grid gap-3">
        <SegmentedControl
          aria-label="View"
          className="w-max"
          selectedKeys={[view]}
          onSelectionChange={(keys) => setView([...keys][0] as typeof view)}
        >
          <SegmentedControlItem id="edit">Edit</SegmentedControlItem>
          <SegmentedControlItem id="preview">Preview</SegmentedControlItem>
        </SegmentedControl>
        {view === 'edit' ? (
          <textarea
            className="h-[50vh] min-h-32 resize-none rounded-2xl bg-background-secondary-default p-4 font-mono text-[13px] leading-relaxed text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-inset"
            aria-label="Bug report"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setCopied(false);
            }}
          />
        ) : (
          <div className="h-[50vh] min-h-32 overflow-y-auto rounded-2xl bg-background-secondary-default p-5 [&_pre]:bg-background-tertiary-default text-text-primary select-text">
            <Markdown text={text} />
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        <p className="mr-auto text-body-2-regular text-text-secondary" role="status">
          {left > 0 ? `${left} ${left === 1 ? 'part' : 'parts'} to fill in` : 'Nothing left to fill in'}
        </p>
        <Button variant="secondary" disabled={!text.trim()} onClick={save}>
          Save as note
        </Button>
        <Button variant="secondary" disabled={!text.trim()} title="The report and its pictures" onClick={exportFiles}>
          Save to Downloads
        </Button>
        <Button disabled={!text.trim()} onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
