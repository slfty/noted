import { RiArrowDownSLine, RiArrowRightSLine } from '@remixicon/react';
import { Fragment, useState } from 'react';
import { Chip } from '@/components/base/badges/chip';
import { Button } from '@/components/base/buttons/button';
import { fence, readRequest, requestText } from '../paste';
import type { Note } from '../types';
import { CopyButton } from './CopyButton';
import { Markdown } from './Markdown';

interface Props {
  note: Pick<Note, 'kind' | 'body'>;
  onChange?: (body: string) => void;
  onSketch?: (id: string) => void;
}

export function NoteBody({ note, onChange, onSketch }: Props) {
  const request = note.kind === 'request' ? readRequest(note.body) : null;
  if (!request) return <Markdown text={note.body} onChange={onChange} onSketch={onSketch} />;

  const language = /^\s*[[{]/.test(request.body) ? 'json' : 'text';
  return (
    <>
      <div className="relative mb-5 rounded-2xl bg-background-secondary-default p-4">
        <CopyButton
          className="absolute top-3 right-3 z-1"
          label="Copy the whole request"
          text={() => requestText(note.body)}
        />
        <code className="block pr-9 break-all">
          <Chip variant="caption" color="gray" className="mr-2 bg-background-tertiary-default font-mono">
            {request.method}
          </Chip>
          <span className="text-text-secondary">{request.host}</span>
          {request.target}
        </code>
        {request.headers.length > 0 && <Headers headers={request.headers} />}
        {request.body && (
          <Markdown className="mt-3 [&_pre]:bg-transparent [&_pre]:p-0" text={fence(language, request.body)} />
        )}
      </div>
      {request.rest && (
        <Markdown
          text={request.rest}
          onChange={onChange && ((rest) => onChange(note.body.replace(request.rest, () => rest)))}
          onSketch={onSketch}
        />
      )}
    </>
  );
}

function Headers({ headers }: { headers: [string, string][] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="xs"
        leadingIcon={open ? RiArrowDownSLine : RiArrowRightSLine}
        className="mt-1.5 -ml-1.5 flex"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {`${headers.length} ${headers.length === 1 ? 'header' : 'headers'}`}
      </Button>
      {open && (
        <dl className="grid grid-cols-[minmax(90px,30%)_minmax(0,1fr)] gap-x-3 py-1 font-mono text-xs leading-relaxed">
          {headers.map(([name, value], index) => (
            <Fragment key={index}>
              <dt className="break-words text-text-secondary">{name}</dt>
              <dd className="break-all">{value}</dd>
            </Fragment>
          ))}
        </dl>
      )}
    </>
  );
}
