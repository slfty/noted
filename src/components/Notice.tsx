import type { ReactNode } from 'react';

/** A message above a note that needs an answer. */
export function Notice({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div
      role="alert"
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-background-secondary-default py-2.5 pr-2.5 pl-4 text-body-medium"
    >
      {text}
      <span className="flex gap-2">{children}</span>
    </div>
  );
}
