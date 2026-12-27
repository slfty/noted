import type { RemixiconComponentType } from '@remixicon/react';
import type { ComponentProps } from 'react';
import { cx } from '@/utils/cx';

interface Props extends ComponentProps<'button'> {
  icon: RemixiconComponentType;
  selected?: boolean;
  /** Shows only the icon. The label is then read out and appears on hover. */
  folded?: string | false;
}

/** A row of a sidebar. The open one is filled. */
export function NavRow({ icon: Icon, selected, folded, className, children, ...props }: Props) {
  return (
    <button
      type="button"
      aria-current={selected}
      aria-label={folded || undefined}
      title={folded || undefined}
      className={cx(
        'flex w-full items-center gap-2 rounded-2lg p-2 text-start text-body-medium outline-none',
        'focus-visible:ring-2 focus-visible:ring-border-focus-ring',
        selected
          ? 'bg-accent-500 text-on-accent'
          : 'text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary',
        className,
        folded && 'w-9 pr-2',
      )}
      {...props}
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      {!folded && <span className="flex min-w-0 flex-1 items-center gap-2 truncate">{children}</span>}
    </button>
  );
}
