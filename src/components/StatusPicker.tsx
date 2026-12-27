import {
  RiArrowRightCircleLine,
  RiCheckboxCircleLine,
  RiForbid2Line,
  type RemixiconComponentType,
} from '@remixicon/react';
import { SegmentedControl, SegmentedControlItem } from '@/components/base/segmented-control/segmented-control';
import { cx } from '@/utils/cx';
import { type Status, statusLabels } from '../types';

const looks: Record<Exclude<Status, 'none'>, { icon: RemixiconComponentType; color: string }> = {
  next: { icon: RiArrowRightCircleLine, color: 'text-next' },
  worked: { icon: RiCheckboxCircleLine, color: 'text-worked' },
  'dead-end': { icon: RiForbid2Line, color: 'text-dead-end' },
};

export function StatusIcon({ status }: { status: Status }) {
  if (status === 'none') return null;
  const { icon: Icon, color } = looks[status];
  return <Icon className={cx('size-4 shrink-0', color)} role="img" aria-label={statusLabels[status]} />;
}

interface Props {
  value: Status;
  onChange: (status: Status) => void;
}

/** In a narrow space only the active status shows its name. */
export function StatusPicker({ value, onChange }: Props) {
  return (
    <SegmentedControl
      aria-label="Status"
      selectedKeys={[value]}
      onSelectionChange={(keys) => onChange([...keys][0] as Status)}
    >
      {(Object.keys(statusLabels) as Status[]).map((status) => {
        const look = status === 'none' ? null : looks[status];
        return (
          <SegmentedControlItem key={status} id={status} aria-label={statusLabels[status]} className="gap-1.5">
            {look && <look.icon className={cx('size-4', value === status && look.color)} aria-hidden />}
            <span className={cx(look && value !== status && 'hidden @md:inline')}>{statusLabels[status]}</span>
          </SegmentedControlItem>
        );
      })}
    </SegmentedControl>
  );
}
