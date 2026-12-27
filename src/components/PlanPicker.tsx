import { parseDate } from '@internationalized/date';
import { RiCalendarLine, RiKanbanView } from '@remixicon/react';
import { Chip } from '@/components/base/badges/chip';
import { CloseButton } from '@/components/base/buttons/close-button';
import { DatePicker } from '@/components/base/date-picker/date-picker';
import { Select, SelectItem } from '@/components/base/select/select';
import { cx } from '@/utils/cx';
import { dueText } from '../lib/dates';
import { type Note, type Plan, planLabels } from '../types';
import { quiet } from './Toolbar';

type Planned = Pick<Note, 'plan' | 'due'>;

/** Puts a note on the board, with an optional last day. */
export function PlanPicker({ value, onChange }: { value: Planned; onChange: (change: Partial<Planned>) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Select
        className="*:h-9"
        triggerClassName={quiet}
        aria-label="Plan"
        selectedKey={value.plan}
        onSelectionChange={(plan) => onChange(plan === 'none' ? { plan, due: '' } : { plan: plan as Plan })}
        renderValue={
          <>
            <RiKanbanView className="size-4 text-foreground-icon-secondary" aria-hidden />
            {planLabels[value.plan]}
          </>
        }
      >
        {(Object.keys(planLabels) as Plan[]).map((plan) => (
          <SelectItem key={plan} id={plan}>
            {planLabels[plan]}
          </SelectItem>
        ))}
      </Select>
      {value.plan !== 'none' && (
        <DatePicker
          aria-label="Due day"
          className={cx('h-9 [&_svg]:size-4', quiet)}
          value={value.due ? parseDate(value.due) : null}
          onChange={(day) => onChange({ due: day?.toString() ?? '' })}
        />
      )}
      {value.due && <CloseButton aria-label="Remove the due day" onClick={() => onChange({ due: '' })} />}
    </div>
  );
}

export function DueBadge({ note }: { note: Planned }) {
  if (!note.due) return null;
  const { text, late } = dueText(note.due);
  return (
    <Chip variant="caption" color={late && note.plan !== 'done' ? 'rose' : 'neutral'} className="gap-1">
      <RiCalendarLine className="size-3.5" aria-hidden /> {text}
    </Chip>
  );
}
