import { useEffect, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/base/modal/modal';
import { api, errorText } from '../api';
import { diffLines } from '../lib/diff';
import { fence } from '../paste';
import type { Note } from '../types';
import { Markdown } from './Markdown';

interface Props {
  note: Note;
  onSettle: (keep: boolean) => void;
  onClose: () => void;
}

const facts = (note: Note) =>
  [
    ['Title', note.title],
    ['Status', note.status],
    ['Plan', note.plan],
    ['Due', note.due],
    ['Vulnerability', note.weakness],
    ['Severity', note.severity],
    ['Report', note.report],
    ['Report link', note.report_link],
    ['Reported on', note.reported],
    ['Bounty', note.bounty],
    ['Reminder', note.remind],
    ['Pinned', note.pinned],
  ]
    .map(([name, value]) => `${name}: ${value || 'none'}`)
    .join('\n');

/** What an AI changed in a note since the person last looked. */
export function ChangesDialog({ note, onSettle, onClose }: Props) {
  const [changes, setChanges] = useState<string | null>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    api.earlier(note.project, note.id).then(
      (earlier) => {
        const parts = [diffLines(facts(earlier), facts(note), 0), diffLines(earlier.body, note.body)];
        setChanges(parts.filter(Boolean).join('\n\n') || '  Nothing is different.');
      },
      (error) => setProblem(errorText(error)),
    );
  }, []);

  return (
    <Modal isOpen size="xl" onOpenChange={(open) => !open && onClose()}>
      <ModalHeader
        title={`Changes by ${note.changed_by}`}
        description="Undo brings back the earlier note. The changed one goes to the trash."
      />
      <ModalBody>
        {problem}
        {changes !== null && (
          <Markdown className="text-text-primary [&_pre]:max-h-[50vh]" text={fence('diff', changes)} />
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" disabled={changes === null} onClick={() => onSettle(false)}>
          Undo changes
        </Button>
        <Button onClick={() => onSettle(true)}>Keep</Button>
      </ModalFooter>
    </Modal>
  );
}
