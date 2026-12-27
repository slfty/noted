import type { ComponentProps } from 'react';
import { cx } from '@/utils/cx';
import { inApp } from '../api';

/** Filled like the status buttons, without a border. */
export const quiet =
  'border-transparent bg-segmented-control-background shadow-none hover:border-transparent hover:bg-background-secondary-hover active:border-transparent disabled:border-transparent';

/** The top strip of the open note. It also moves the window. */
export function Toolbar({ label, className, children, ...props }: ComponentProps<'div'> & { label: string }) {
  return (
    <div
      data-tauri-drag-region
      className={cx('@container flex h-14 shrink-0 items-center gap-2 px-6', inApp && 'pr-36', className)}
      {...props}
    >
      <span className="mr-auto truncate text-body-medium text-text-secondary" data-tauri-drag-region>
        {label}
      </span>
      {children}
    </div>
  );
}
