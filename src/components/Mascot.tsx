import { RiCloseLine, RiSendPlaneLine } from '@remixicon/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { toast } from '@/components/base/toast/toast';
import { cx } from '@/utils/cx';
import { api, errorText } from '../api';
import { cloud } from '../lib/cloud';
import { about, type Answer, answer, greeting, promptFor, topics } from '../lib/mascot';
import { changeSettings, useSettings } from '../lib/settings';
import type { Note, Project } from '../types';
import { ListRow } from './ListRow';
import { MascotFace } from './MascotFace';
import { StatusIcon } from './StatusPicker';

interface Props {
  project: Project;
  notes: Note[];
  onOpen: (note: Note) => void;
}

const shape = cloud(400, 500);
// closed, the cloud is exactly as big as Puff
const small = { top: 'calc(100% - 54px)', left: 'calc(100% - 61px)', right: '3px', bottom: '10px' };
const full = { top: 'calc(0% - 0px)', left: 'calc(0% - 0px)', right: '0px', bottom: '0px' };

const faceSmall = { top: 'calc(100% - 64px)', left: 'calc(100% - 64px)', width: 64, height: 64 };
const faceFull = { top: 'calc(0% - 8px)', left: 'calc(50% - 80px)', width: 160, height: 160 };

// buttons on Puff's blue
const soft = 'border-0 bg-white/18 text-white shadow-none hover:bg-white/28 active:bg-white/35';
const solid = 'border-0 bg-white text-puff shadow-none hover:bg-white/90 active:bg-white/80';

interface Turn extends Answer {
  id: number;
  question: string;
  /** Missing when only the notes on this computer were searched. */
  ai?: { state: 'waiting' | 'done' | 'failed'; text: string };
}

/** Open, the chat is Puff itself: the same cloud, only bigger. It searches the notes on this computer. With Claude Code turned on, that answers too, and does what you ask with the tools of the MCP server. */
export function Mascot({ project, notes, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [ready, setReady] = useState(false);
  const { aiEdits, puffAi } = useSettings();
  const shared = project.access !== 'private';
  const thinks = puffAi && ready && shared;
  const waiting = turns.some((turn) => turn.ai?.state === 'waiting');
  const ids = useRef(0);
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

  useEffect(() => {
    if (open) api.puffReady().then(setReady, () => setReady(false));
  }, [open]);

  function close() {
    setOpen(false);
    face.current?.focus();
  }

  function ask(event: FormEvent) {
    event.preventDefault();
    const asked = question.trim();
    if (!asked || waiting) return;
    const turn: Turn = { id: ++ids.current, question: asked, ...answer(asked, kept) };
    if (thinks) turn.ai = { state: 'waiting', text: '' };
    setTurns((old) => [...old, turn]);
    setQuestion('');
    if (thinks) void think(turn);
  }

  async function think({ id, question, notes }: Turn) {
    const settle = (ai: Turn['ai']) => setTurns((old) => old.map((turn) => (turn.id === id ? { ...turn, ai } : turn)));
    const earlier = turns.flatMap(({ question, ai }) => (ai?.state === 'done' ? [{ question, reply: ai.text }] : []));
    try {
      const close = notes.map((note) => note.id);
      const { text } = await api.askPuff(project.id, question, close, earlier);
      settle({ state: 'done', text });
    } catch (error) {
      settle({ state: 'failed', text: errorText(error) });
    }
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
          <section
            key="chat"
            role="dialog"
            aria-label="Ask Puff"
            className="relative flex max-h-[min(600px,calc(100vh-4rem))] min-h-90 w-100 max-w-[calc(100vw-2.5rem)] flex-col text-white"
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.preventDefault();
              close();
            }}
          >
            <motion.div
              className="absolute -z-10"
              initial={small}
              animate={full}
              exit={{ ...small, transition: { ...move, ease: 'easeInOut', duration: still ? 0 : 0.3 } }}
              transition={move}
              aria-hidden
            >
              <svg viewBox="0 0 400 500" preserveAspectRatio="none" className="puff-breath size-full drop-shadow-xl">
                <path d={shape} fill="var(--puff)" />
              </svg>
            </motion.div>
            {/* clicks above the text reach the face behind it */}
            <motion.div
              className="pointer-events-none z-10 flex min-h-0 flex-1 flex-col px-9 pt-29 pb-8 *:pointer-events-auto"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: fade }}
              exit={{ opacity: 0, transition: { duration: still ? 0 : 0.08 } }}
            >
              <Button
                variant="ghost"
                size="small"
                iconOnly
                leadingIcon={RiCloseLine}
                aria-label="Close"
                className="absolute top-8 right-8 rounded-full text-white hover:bg-white/18 active:bg-white/28"
                onClick={close}
              />
              <div
                className="grid min-h-0 flex-1 grid-cols-1 content-start gap-3 overflow-y-auto pb-3 [scrollbar-color:rgb(255_255_255/0.4)_transparent]"
                aria-live="polite"
              >
                <p className="text-center text-body-medium">{hello.text}</p>
                {ready && shared && !puffAi && (
                  <div className="grid gap-2 rounded-2xl bg-white/15 p-3">
                    <p className="text-body-2-regular">
                      You have Claude Code. With it, Puff can answer, write and change notes, and create projects. Your
                      question and notes from projects you shared then go to Anthropic, with known secrets hidden.
                      Private projects are never sent.
                    </p>
                    <Button
                      size="small"
                      className={cx('justify-self-start', solid)}
                      onClick={() => changeSettings({ puffAi: true })}
                    >
                      Turn on
                    </Button>
                  </div>
                )}
                {turns.map((turn, index) => (
                  <div key={turn.id} className="grid grid-cols-1 gap-2">
                    <p className="max-w-[85%] justify-self-end rounded-2xl bg-white px-3 py-1.5 text-body-regular text-puff wrap-anywhere">
                      {turn.question}
                    </p>
                    {turn.ai?.state === 'waiting' && (
                      <p className="animate-pulse text-body-regular">Puff is thinking…</p>
                    )}
                    {/* plain text, so an answer cannot bring links or pictures along */}
                    {turn.ai?.state === 'done' && (
                      <p className="text-body-regular whitespace-pre-wrap wrap-anywhere select-text">{turn.ai.text}</p>
                    )}
                    {turn.ai?.state === 'failed' && (
                      <p className="text-body-2-medium whitespace-pre-wrap wrap-anywhere select-text">{turn.ai.text}</p>
                    )}
                    {/* nothing found is only worth saying when that is the whole answer */}
                    {(!turn.ai || turn.notes.length > 0) && (
                      <p className={turn.ai ? 'text-body-2-regular' : 'text-body-regular'}>{turn.text}</p>
                    )}
                    {turn.notes.map((note) => (
                      <ListRow
                        key={note.id}
                        className="rounded-xl bg-white/15 hover:bg-white/25 focus-visible:ring-white"
                        onClick={() => onOpen(note)}
                      >
                        {note.status !== 'none' && (
                          // white behind it, because the colors are hard to see on blue
                          <span className="rounded-full bg-white p-0.5 scheme-light">
                            <StatusIcon status={note.status} />
                          </span>
                        )}
                        <span className="min-w-0 flex-1 truncate">{note.title}</span>
                      </ListRow>
                    ))}
                    {!shared && index === turns.length - 1 && (
                      <p className="text-body-2-regular">
                        This project is private, so your AI can't read it. You can change that under AI access.
                      </p>
                    )}
                    {shared && !turn.ai && (
                      <Button
                        variant="secondary"
                        size="small"
                        className={cx('justify-self-start', soft)}
                        onClick={() => void copyFor(turn.question)}
                      >
                        Copy for my AI
                      </Button>
                    )}
                  </div>
                ))}
                <div ref={end} />
              </div>
              <div className="flex shrink-0 flex-wrap justify-center gap-1.5 pt-1 pb-3">
                {topics.map((topic) => (
                  <Button
                    key={topic}
                    variant="secondary"
                    size="xs"
                    className={cx('rounded-full', soft)}
                    onClick={() =>
                      setTurns((old) => [...old, { id: ++ids.current, question: topic, ...about(topic, kept) }])
                    }
                  >
                    {topic}
                  </Button>
                ))}
              </div>
              <form
                onSubmit={ask}
                className="flex shrink-0 items-center gap-1 rounded-full bg-white py-1 pr-1 pl-4 focus-within:ring-2 focus-within:ring-white/50"
              >
                <input
                  autoFocus
                  aria-label="Ask about your notes"
                  placeholder={thinks ? 'Ask, or tell me what to do…' : 'Have I tried…'}
                  className="min-w-0 flex-1 bg-transparent text-body-regular text-neutral-900 outline-none placeholder:text-neutral-500"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                />
                <Button
                  type="submit"
                  size="small"
                  iconOnly
                  leadingIcon={RiSendPlaneLine}
                  aria-label="Ask"
                  disabled={!question.trim() || waiting}
                  className="rounded-full border-0 bg-puff bg-none text-white shadow-none hover:bg-puff/90 active:bg-puff/80 disabled:bg-puff/30 disabled:text-white"
                />
              </form>
              <p className="shrink-0 truncate pt-2 pb-0.5 text-center text-caption-1-medium">
                {thinks ? 'Answers with Claude Code' : `Searches ${project.name} on this computer`}
              </p>
            </motion.div>
          </section>
        )}
      </AnimatePresence>
      <motion.button
        ref={face}
        type="button"
        initial={false}
        animate={open ? faceFull : faceSmall}
        transition={move}
        aria-label="Ask Puff about your notes"
        aria-expanded={open}
        tabIndex={open ? -1 : 0}
        title={open ? 'Close' : hello.text}
        className="mascot absolute rounded-2xl outline-none aria-[expanded=false]:focus-visible:ring-2 aria-[expanded=false]:focus-visible:ring-border-focus-ring"
        onClick={() => (open ? close() : setOpen(true))}
      >
        <MascotFace mood={waiting ? 'curious' : hello.mood} className={cx('size-full', !open && 'drop-shadow-md')} />
      </motion.button>
    </div>
  );
}
