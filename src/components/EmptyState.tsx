import type { ReactNode } from 'react';

interface Props {
  title: string;
  text?: string;
  children: ReactNode;
}

export function EmptyState({ title, text, children }: Props) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1.5 p-8 text-center">
      <h1 className="text-title-2-semibold">{title}</h1>
      {text && <p className="text-body-regular text-text-secondary">{text}</p>}
      <div className="flex flex-wrap justify-center gap-2 pt-4">{children}</div>
    </div>
  );
}
