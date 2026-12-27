import { RiCheckLine, RiFileCopyLine } from '@remixicon/react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { toast } from '@/components/base/toast/toast';
import { cx } from '@/utils/cx';
import { api, errorText } from '../api';

interface Props {
  /** Asked for on the click, so it is always the current text. */
  text: () => string;
  label?: string;
  className?: string;
}

/** Copies something and shows a check for a moment. */
export function CopyButton({ text, label = 'Copy', className }: Props) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <Button
      variant="ghost"
      size="xs"
      iconOnly
      leadingIcon={copied ? RiCheckLine : RiFileCopyLine}
      className={cx('bg-background-tertiary-default', className)}
      aria-label={copied ? 'Copied' : label}
      title={label}
      onClick={() => {
        api.copy(text()).then(
          () => setCopied(true),
          (error) => toast.error(errorText(error)),
        );
      }}
    />
  );
}
