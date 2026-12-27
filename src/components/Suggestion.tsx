import { Button } from '@/components/base/buttons/button';
import { longDate } from '../lib/dates';
import { type Note, statusLabels } from '../types';
import { NoteBody } from './NoteBody';
import { Notice } from './Notice';
import { Page } from './Page';
import { StatusIcon } from './StatusPicker';
import { Toolbar } from './Toolbar';

interface Props {
  note: Note;
  onKeep: () => void;
  onDiscard: () => void;
}

/** A note from an AI that still needs a yes or no. */
export function Suggestion({ note, onKeep, onDiscard }: Props) {
  return (
    <>
      <Toolbar label={longDate(note.created)} />
      <Page>
        <Notice text={`${note.author} suggested this note.`}>
          <Button size="small" onClick={onKeep}>
            Keep
          </Button>
          <Button size="small" variant="secondary" onClick={onDiscard}>
            Discard
          </Button>
        </Notice>
        <h1 className="text-title-1-semibold text-balance">{note.title}</h1>
        <div className="mt-4 mb-6 flex items-center gap-4 text-body-medium">
          {note.status !== 'none' && (
            <span className="flex items-center gap-1.5">
              <StatusIcon status={note.status} /> {statusLabels[note.status]}
            </span>
          )}
        </div>
        <NoteBody note={note} />
      </Page>
    </>
  );
}
