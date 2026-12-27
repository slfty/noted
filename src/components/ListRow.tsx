import type { ComponentProps } from 'react';
import { cx } from '@/utils/cx';

/** A quiet row in a list. The open one stays gray. */
export function ListRow({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cx(
        'flex w-full items-center gap-2 rounded-2lg px-3 py-2 text-start text-body-medium outline-none',
        'transition-colors duration-150 hover:bg-background-secondary-default',
        'focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-inset',
        'aria-[current=true]:bg-background-tertiary-default',
        className,
      )}
      {...props}
    />
  );
}
