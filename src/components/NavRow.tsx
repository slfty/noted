import type { RemixiconComponentType } from '@remixicon/react';
import type { ComponentProps } from 'react';
import { cx } from '@/utils/cx';

interface Props extends ComponentProps<'button'> {
  icon: RemixiconComponentType;
  selected?: boolean;
}

/** A row of a sidebar. The open one is filled. */
export function NavRow({ icon: Icon, selected, className, children, ...props }: Props) {
  return (
    <button
      type="button"
      aria-current={selected}
      className={cx(
        'flex w-full items-center gap-2 rounded-2lg p-2 text-start text-body-medium outline-none',
        'focus-visible:ring-2 focus-visible:ring-border-focus-ring',
        selected
          ? 'bg-accent-500 text-on-accent'
          : 'text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary',
        className,
      )}
      {...props}
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      <span className="flex min-w-0 flex-1 items-center gap-2 truncate">{children}</span>
    </button>
  );
}
