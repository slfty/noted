import {
  RiBold,
  RiCodeBlock,
  RiCodeLine,
  RiDoubleQuotesL,
  RiHeading,
  RiImageAddLine,
  RiItalic,
  RiLink,
  RiListCheck2,
  RiListOrdered,
  RiListUnordered,
  RiPencilRuler2Line,
  RiSeparator,
  RiStrikethrough,
  RiTableLine,
  type RemixiconComponentType,
} from '@remixicon/react';
import { Button } from '@/components/base/buttons/button';
import type { Format } from '../lib/format';
import { Tip } from './Tip';

interface Tool {
  format: Format;
  label: string;
  icon: RemixiconComponentType;
  keys?: string;
}

const groups: Tool[][] = [
  [
    { format: 'heading', label: 'Heading', icon: RiHeading, keys: 'Ctrl H' },
    { format: 'bold', label: 'Bold', icon: RiBold, keys: 'Ctrl B' },
    { format: 'italic', label: 'Italic', icon: RiItalic, keys: 'Ctrl I' },
    { format: 'strike', label: 'Strikethrough', icon: RiStrikethrough, keys: 'Ctrl Shift X' },
  ],
  [
    { format: 'bullets', label: 'Bullet list', icon: RiListUnordered, keys: 'Ctrl Shift 8' },
    { format: 'numbers', label: 'Numbered list', icon: RiListOrdered, keys: 'Ctrl Shift 7' },
    { format: 'tasks', label: 'Checklist', icon: RiListCheck2, keys: 'Ctrl Shift 9' },
    { format: 'quote', label: 'Quote', icon: RiDoubleQuotesL },
  ],
  [
    { format: 'code', label: 'Code', icon: RiCodeLine, keys: 'Ctrl E' },
    { format: 'block', label: 'Code block', icon: RiCodeBlock, keys: 'Ctrl Shift E' },
    { format: 'link', label: 'Link', icon: RiLink, keys: 'Ctrl Shift K' },
  ],
  [
    { format: 'table', label: 'Table', icon: RiTableLine },
    { format: 'line', label: 'Dividing line', icon: RiSeparator },
  ],
];

interface Props {
  onFormat: (format: Format) => void;
  onPicture: () => void;
  onSketch: () => void;
}

export function FormatBar({ onFormat, onPicture, onSketch }: Props) {
  return (
    <div
      role="toolbar"
      aria-label="Text formatting"
      className="sticky top-0 z-10 mb-4 flex flex-wrap items-center gap-0.5 rounded-xl bg-background-secondary-default p-1"
      // the text keeps its focus and selection
      onMouseDown={(event) => event.preventDefault()}
    >
      {groups.map((tools, index) => (
        <div
          key={index}
          className="flex items-center gap-0.5 after:mx-1 after:h-4 after:w-px after:bg-separator-border"
        >
          {tools.map(({ format, label, icon, keys }) => (
            <Tip key={format} label={label} keys={keys}>
              <Button
                variant="ghost"
                size="small"
                iconOnly
                leadingIcon={icon}
                className="size-7"
                aria-label={label}
                onClick={() => onFormat(format)}
              />
            </Tip>
          ))}
        </div>
      ))}
      <Tip label="Add a picture, or just paste one">
        <Button
          variant="ghost"
          size="small"
          iconOnly
          leadingIcon={RiImageAddLine}
          className="size-7"
          aria-label="Add a picture"
          onClick={onPicture}
        />
      </Tip>
      <Tip label="Add a sketch">
        <Button
          variant="ghost"
          size="small"
          iconOnly
          leadingIcon={RiPencilRuler2Line}
          className="size-7"
          aria-label="Add a sketch"
          onClick={onSketch}
        />
      </Tip>
    </div>
  );
}
