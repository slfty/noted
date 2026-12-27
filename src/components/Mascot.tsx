import { RiCloseLine, RiSendPlaneLine } from '@remixicon/react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { InputBase } from '@/components/base/input/input';
import { toast } from '@/components/base/toast/toast';
import { api, errorText } from '../api';
import { about, type Answer, answer, greeting, promptFor, topics } from '../lib/mascot';
import { useSettings } from '../lib/settings';
import type { Note, Project } from '../types';
import { ListRow } from './ListRow';
import { MascotFace } from './MascotFace';
import { StatusIcon } from './StatusPicker';

interface Props {
  project: Project;
  notes: Note[];
  onOpen: (note: Note) => void;
}

interface Turn extends Answer {
  question: string;
}

/** Puff answers from the notes on this computer. It is not an AI, but it can hand a question to one. */
export function Mascot({ project, notes, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const { aiEdits } = useSettings();
  const face = useRef<HTMLButtonElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const hello = greeting(notes, aiEdits);
  const kept = notes.filter((note) => !note.pending);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [turns]);

  function close() {
    setOpen(false);
    face.current?.focus();
  }

  function ask(event: FormEvent) {
    event.preventDefault();
    const asked = question.trim();
    if (!asked) return;
    setTurns((old) => [...old, { question: asked, ...answer(asked, kept) }]);
    setQuestion('');
  }

  async function copyFor(asked: string) {
    try {
      await api.copy(promptFor(asked, project));
      toast('Copied. Paste it into your connected AI.');
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <div className="fixed right-5 bottom-5 z-30 flex flex-col items-end gap-2">
      {open && (
        <section
          role="dialog"
          aria-label="Ask Puff"
          className="flex max-h-[min(520px,calc(100vh-8rem))] w-84 flex-col overflow-hidden rounded-3xl border border-border-button-default bg-background-primary-default shadow-xl"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            close();
          }}
        >
          <header className="flex items-center gap-2 py-2.5 pr-2.5 pl-4">
            <div className="min-w-0 flex-1">
              <h2 className="text-body-semibold">Puff</h2>
              <p className="truncate text-body-2-regular text-text-secondary">Searches {project.name} on this computer</p>
            </div>
            <Button variant="ghost" size="small" iconOnly leadingIcon={RiCloseLine} aria-label="Close" onClick={close} />
          </header>
          <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-3 overflow-y-auto px-4 pb-3" aria-live="polite">
            <p className="text-body-regular">{hello.text}</p>
            {turns.map((turn, index) => (
              <div key={index} className="grid grid-cols-1 gap-2">
                <p className="max-w-[85%] justify-self-end rounded-2xl bg-accent-500 px-3 py-1.5 text-body-regular text-on-accent wrap-anywhere">
                  {turn.question}
                </p>
                <p className="text-body-regular">{turn.text}</p>
                {turn.notes.map((note) => (
                  <ListRow
                    key={note.id}
                    className="rounded-xl bg-background-secondary-default px-3 py-2 hover:bg-background-secondary-hover"
                    onClick={() => onOpen(note)}
                  >
                    <StatusIcon status={note.status} />
                    <span className="min-w-0 flex-1 truncate">{note.title}</span>
                  </ListRow>
                ))}
                {project.access === 'private' ? (
                  index === turns.length - 1 && (
                    <p className="text-body-2-regular text-text-secondary">
                      This project is private, so your AI can't read it. You can change that under AI access.
                    </p>
                  )
                ) : (
                  <Button
                    variant="secondary"
                    size="small"
                    className="justify-self-start"
                    onClick={() => void copyFor(turn.question)}
                  >
                    Copy for my AI
                  </Button>
                )}
              </div>
            ))}
            <div ref={end} />
          </div>
          <div className="flex flex-wrap gap-1.5 px-4 pb-2.5">
            {topics.map((topic) => (
              <Button
                key={topic}
                variant="secondary"
                size="xs"
                onClick={() => setTurns((old) => [...old, { question: topic, ...about(topic, kept) }])}
              >
                {topic}
              </Button>
            ))}
          </div>
          <form onSubmit={ask} className="flex items-center gap-2 px-4 pb-4 *:first:flex-1">
            <InputBase
              autoFocus
              aria-label="Ask about your notes"
              placeholder="Have I tried…"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
            />
            <Button type="submit" iconOnly leadingIcon={RiSendPlaneLine} aria-label="Ask" disabled={!question.trim()} />
          </form>
        </section>
      )}
      <button
        ref={face}
        type="button"
        aria-label="Ask Puff about your notes"
        aria-expanded={open}
        title={open ? undefined : hello.text}
        className="mascot relative size-16 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        onClick={() => (open ? close() : setOpen(true))}
      >
        <MascotFace mood={hello.mood} className="size-full drop-shadow-md" />
      </button>
    </div>
  );
}
