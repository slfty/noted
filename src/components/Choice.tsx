import { Select, SelectItem } from '@/components/base/select/select';

interface Props<T extends string> {
  label: string;
  value: T;
  options: Record<T, string>;
  onChange: (value: T) => void;
  className?: string;
}

/** A short list to pick one thing from. */
export function Choice<T extends string>({ label, value, options, onChange, className = 'w-44' }: Props<T>) {
  return (
    <Select
      size="sm"
      className={className}
      aria-label={label}
      selectedKey={value}
      onSelectionChange={(next) => onChange(next as T)}
    >
      {(Object.entries(options) as [T, string][]).map(([key, text]) => (
        <SelectItem key={key} id={key}>
          {text}
        </SelectItem>
      ))}
    </Select>
  );
}
