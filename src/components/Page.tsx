import type { ReactNode } from 'react';

/** A scrolling page with a comfortable line length. */
export function Page({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto select-text">
      <article className="mx-auto max-w-(--page-width) px-6 pt-8 pb-16 lg:px-10">{children}</article>
    </div>
  );
}
