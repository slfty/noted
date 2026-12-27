import { RiAddLine } from '@remixicon/react';
import { type DragEvent, type FormEvent, useState } from 'react';
import { Chip } from '@/components/base/badges/chip';
import { InputBase } from '@/components/base/input/input';
import { cx } from '@/utils/cx';
import { type Note, type Plan, planLabels } from '../types';
import { type MenuEntry, RightClickMenu } from './Menu';
import { ListRow } from './ListRow';
import { DueBadge } from './PlanPicker';
import { Scroll } from './Scroll';
import { StatusIcon } from './StatusPicker';

const columns: Exclude<Plan, 'none'>[] = ['todo', 'doing', 'done'];
const card =
  'flex-col items-start rounded-xl border border-border-button-default bg-background-primary-default p-3 shadow-xs hover:border-border-button-hover hover:bg-background-primary-default active:cursor-grabbing';
const dragType = 'application/x-noted-note';

export function dragNote(event: DragEvent, note: Note) {
  event.dataTransfer.setData(dragType, note.id);
  event.dataTransfer.effectAllowed = 'move';
}

// the next day to act on comes first, notes without a day follow
const order = (a: Note, b: Note) =>
  (a.due || '9999').localeCompare(b.due || '9999') || b.updated.localeCompare(a.updated);

interface Props {
  notes: Note[];
  menu: (note: Note) => MenuEntry[];
  onOpen: (note: Note) => void;
  onPlan: (id: string, plan: Plan) => void;
  onAdd: (title: string, plan: Plan) => Promise<boolean>;
}

export function Board({ notes, menu, onOpen, onPlan, onAdd }: Props) {
  const [target, setTarget] = useState<Plan | null>(null);

  function drop(event: DragEvent, plan: Plan) {
    event.preventDefault();
    setTarget(null);
    const id = event.dataTransfer.getData(dragType);
    if (id) onPlan(id, plan);
  }

  return (
    <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto p-4">
      {columns.map((plan) => {
        const own = notes.filter((note) => note.plan === plan).sort(order);
        return (
          <section
            key={plan}
            aria-label={planLabels[plan]}
            className={cx(
              'flex min-w-52 flex-1 flex-col rounded-2-5xl bg-background-secondary-default ring-2 ring-transparent transition-shadow ring-inset',
              target === plan && 'ring-border-button-active',
            )}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes(dragType)) return;
              event.preventDefault();
              setTarget(plan);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTarget(null);
            }}
            onDrop={(event) => drop(event, plan)}
          >
            <h2 className="flex items-center gap-2 px-4 pt-3.5 pb-2 text-body-semibold">
              {planLabels[plan]} <Chip variant="caption">{own.length}</Chip>
            </h2>
            <Scroll surface="from-background-secondary-default">
              <ul className="grid grid-cols-1 gap-2 px-2 pb-2">
                {own.map((note) => (
                  <li key={note.id}>
                    <RightClickMenu entries={menu(note)}>
                      <ListRow
                        className={card}
                        draggable
                        onDragStart={(event) => dragNote(event, note)}
                        onClick={() => onOpen(note)}
                      >
                        <span className={cx('wrap-anywhere', plan === 'done' && 'text-text-secondary')}>
                          {note.title}
                        </span>
                        {(note.due || note.status !== 'none') && (
                          <span className="flex items-center gap-2">
                            <StatusIcon status={note.status} />
                            <DueBadge note={note} />
                          </span>
                        )}
                      </ListRow>
                    </RightClickMenu>
                  </li>
                ))}
              </ul>
            </Scroll>
            <NewCard plan={plan} onAdd={onAdd} />
          </section>
        );
      })}
    </div>
  );
}

function NewCard({ plan, onAdd }: { plan: Plan; onAdd: Props['onAdd'] }) {
  const [title, setTitle] = useState('');

  async function add(event: FormEvent) {
    event.preventDefault();
    if (title.trim() && (await onAdd(title, plan))) setTitle('');
  }

  return (
    <form className="p-2" onSubmit={add}>
      <InputBase
        size="small"
        leadingIcon={RiAddLine}
        fieldClassName="bg-transparent hover:bg-background-tertiary-default"
        aria-label={`Add to ${planLabels[plan]}`}
        placeholder="Add a task"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
    </form>
  );
}
