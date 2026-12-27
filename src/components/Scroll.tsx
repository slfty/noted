import type { ComponentProps } from 'react';
import { ScrollFade, useScrollFade } from '@/components/foundations/scroll-fade/scroll-fade';
import { cx } from '@/utils/cx';

/** A scrolling area that fades out at the top. */
export function Scroll({ className, surface, ...props }: ComponentProps<'div'> & { surface?: string }) {
  const fade = useScrollFade();
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className={cx('min-h-0 flex-1 overflow-y-auto', className)} onScroll={fade.onScroll} {...props} />
      <ScrollFade progress={fade.progress} surfaceClassName={surface ?? 'from-background-full'} />
    </div>
  );
}
