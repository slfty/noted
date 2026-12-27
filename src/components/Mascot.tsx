import { RiCloseLine, RiSendPlaneLine } from '@remixicon/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { InputBase } from '@/components/base/input/input';
import { toast } from '@/components/base/toast/toast';
import { cx } from '@/utils/cx';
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

// the panel starts and ends as a spot hidden behind Puff
const small = 'inset(calc(100% - 50px) 13px 14px calc(100% - 51px) round 18px)';
const full = 'inset(0px 0px 0px 0px round 24px)';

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
  const still = useReducedMotion();
  const move = still ? { duration: 0 } : { duration: 0.42, ease: [0.3, 1.2, 0.4, 1] as const };
  const fade = still ? { duration: 0 } : { duration: 0.24, delay: 0.12 };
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
    <div className="fixed right-5 bottom-5 z-30">
      <AnimatePresence>
        {open && (
          <div className="drop-shadow-xl" key="panel">
            <motion.section
              role="dialog"
              aria-label="Ask Puff"
              className="relative flex max-h-[min(520px,calc(100vh-4rem))] w-84 flex-col overflow-hidden rounded-3xl border border-border-button-default bg-background-primary-default"
              initial={{ clipPath: small }}
              animate={{ clipPath: full }}
              exit={{ clipPath: small }}
              transition={move}
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return;
                event.preventDefault();
                close();
              }}
            >
              <header className="flex items-center gap-2 py-2.5 pr-2.5 pl-15">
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
              <motion.div
                className="pointer-events-none absolute inset-0 bg-[#474dff]"
                initial={{ opacity: 1 }}
                animate={{ opacity: 0, transition: fade }}
                exit={{ opacity: 1, transition: { duration: still ? 0 : 0.16 } }}
                aria-hidden
              />
            </motion.section>
          </div>
        )}
      </AnimatePresence>
      <motion.button
        ref={face}
        type="button"
        layout
        layoutDependency={open}
        transition={move}
        aria-label="Ask Puff about your notes"
        aria-expanded={open}
        title={open ? 'Close' : hello.text}
        className={cx(
          'mascot absolute rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring',
          open ? 'top-2.5 left-3 size-10' : 'right-0 bottom-0 size-16',
        )}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <MascotFace mood={hello.mood} className={cx('size-full', !open && 'drop-shadow-md')} />
      </motion.button>
    </div>
  );
}
