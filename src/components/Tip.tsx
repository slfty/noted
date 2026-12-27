import type { ReactElement } from 'react';
import { Focusable } from 'react-aria-components';
import { Kbd } from '@/components/base/kbd/kbd';
import { Tooltip, TooltipTrigger } from '@/components/base/tooltip/tooltip';

interface TipTextProps {
  label: string;
  keys?: string;
}

export function TipText({ label, keys }: TipTextProps) {
  return (
    <Tooltip placement="bottom" offset={8}>
      <span className="flex items-center gap-2">
        {label}
        {keys && <Kbd className="px-1.5">{keys}</Kbd>}
      </span>
    </Tooltip>
  );
}

/** Explains an icon button when the mouse rests on it. */
export function Tip({ children, ...text }: TipTextProps & { children: ReactElement<Record<string, unknown>, string> }) {
  return (
    <TooltipTrigger delay={400}>
      <Focusable>{children}</Focusable>
      <TipText {...text} />
    </TooltipTrigger>
  );
}
